<script setup lang="ts">
import {
  type ClockTime,
  dayNormMinutes,
  eachDate,
  type EntryInput,
  formatMinutes,
  monthBounds,
  resolveBreakMinutes,
  spanMinutes,
  weekdayOf,
} from "@monoprojects/tid-schema";
import { Button, Notice, TimeInput } from "@monoprojects/ui";
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { RouterLink, useRoute } from "vue-router";

import MonthGrid from "../components/month/MonthGrid.vue";
import { useDaySession } from "../composables/useDaySession";
import { breakRuleOn, gridDefaults } from "../lib/grid";
import { useDatabaseStore } from "../stores/db";

const route = useRoute();
const store = useDatabaseStore();
const session = useDaySession();

const year = computed(() => Number(route.params.year));
const month = computed(() => Number(route.params.month));

const monthIsReal = computed(
  () =>
    Number.isInteger(year.value) &&
    Number.isInteger(month.value) &&
    month.value >= 1 &&
    month.value <= 12,
);

const heading = computed(() => {
  if (!monthIsReal.value) return "Unknown month";

  return new Intl.DateTimeFormat("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year.value, month.value - 1, 1)));
});

function monthLink(offset: number): string {
  const index = year.value * 12 + (month.value - 1) + offset;
  const nextYear = Math.floor(index / 12);
  const nextMonth = (index % 12) + 1;

  return `/month/${nextYear}/${String(nextMonth).padStart(2, "0")}`;
}

// ── fill weekdays ──────────────────────────────────────────
const fillStart = ref<ClockTime>("08:00");
const fillEnd = ref<ClockTime>("16:00");
const fillMessage = ref("");
const fillTone = ref<"success" | "danger">("success");

const fillPreview = computed(() => {
  const start = fillStart.value;
  const end = fillEnd.value;
  const database = store.database;

  if (!database || !start || !end) return "";

  const span = spanMinutes(start, end);

  if (span === 0) return "Give an end after the start.";

  const rule = breakRuleOn(
    database.settings,
    `${year.value}-${String(month.value).padStart(2, "0")}-01`,
  );
  const breakMinutes = resolveBreakMinutes(rule, span, true);

  return `${formatMinutes(span - breakMinutes)} a day after the break.`;
});

function fillWeekdays(): void {
  const database = store.database;
  if (!database || !monthIsReal.value) return;

  const defaults = gridDefaults(database);

  if (!defaults.projectId) {
    fillTone.value = "danger";
    fillMessage.value = "Add a project first — a work day needs one.";
    return;
  }

  const start = fillStart.value;
  const end = fillEnd.value;

  if (!start || !end) {
    fillTone.value = "danger";
    fillMessage.value = "Give both a start and an end.";
    return;
  }

  const span = spanMinutes(start, end);

  if (span === 0) {
    fillTone.value = "danger";
    fillMessage.value = "The end has to be after the start.";
    return;
  }

  const { first, last } = monthBounds(year.value, month.value);
  const changes = new Map<string, EntryInput>();
  let kept = 0;

  for (const date of eachDate(first, last)) {
    const weekday = weekdayOf(date);

    if (weekday === 0 || weekday === 6) continue;
    if (dayNormMinutes(database.settings, date, database.holidays) === 0) continue;

    if (session.entryFor(date) !== null) {
      kept += 1;
      continue;
    }

    const rule = breakRuleOn(database.settings, date);

    changes.set(date, {
      kind: "work",
      date,
      segments: [
        {
          order: 0,
          officeId: defaults.officeId,
          transport: "none",
          start,
          end,
          minutes: null,
          projectId: defaults.projectId,
          taskTypeId: defaults.taskTypeId,
        },
      ],
      breakTaken: true,
      breakMinutes: resolveBreakMinutes(rule, span, true),
      note: "",
    });
  }

  session.editMany(`Fill ${changes.size} weekdays`, changes);
  fillTone.value = changes.size > 0 ? "success" : "danger";
  fillMessage.value =
    changes.size > 0
      ? `Filled ${changes.size} weekday${changes.size === 1 ? "" : "s"}${kept > 0 ? `, left ${kept} with an entry alone` : ""}.`
      : kept > 0
        ? `Nothing to fill: all ${kept} weekdays already have an entry.`
        : "No weekdays to fill in this month.";
}

// ── undo / redo ────────────────────────────────────────────
function onKeydown(event: KeyboardEvent): void {
  if (!(event.ctrlKey || event.metaKey) || event.repeat) return;

  const target = event.target instanceof HTMLElement ? event.target : null;

  if (target?.closest("[role=dialog]")) return;

  // A text field outside the sheet keeps its own undo; inside a cell the sheet
  // owns Ctrl+Z, which is what the README promises.
  const editable = target?.closest("input, textarea, [contenteditable]");
  if (editable && !editable.closest("[data-grid]")) return;

  const key = event.key.toLowerCase();

  if (key === "z") {
    event.preventDefault();
    void (event.shiftKey ? session.redo() : session.undo());
  }

  if (key === "y") {
    event.preventDefault();
    void session.redo();
  }
}

onMounted(() => {
  window.addEventListener("keydown", onKeydown);
  void store.load();
});

onBeforeUnmount(() => {
  window.removeEventListener("keydown", onKeydown);
  session.flush();
});

watch(
  () => [year.value, month.value],
  () => {
    fillMessage.value = "";
  },
);
</script>

<template>
  <section class="flex flex-col gap-4">
    <div class="flex flex-wrap items-center gap-3">
      <h1 class="text-2xl font-semibold tracking-tight">{{ heading }}</h1>
      <div class="flex items-center gap-1">
        <RouterLink
          :to="monthLink(-1)"
          class="rounded-[var(--ui-radius)] px-2 py-1 text-sm font-medium text-[var(--ui-muted)] hover:bg-[var(--ui-bg)] hover:text-[var(--ui-fg)]"
        >
          ← Previous
        </RouterLink>
        <RouterLink
          :to="monthLink(1)"
          class="rounded-[var(--ui-radius)] px-2 py-1 text-sm font-medium text-[var(--ui-muted)] hover:bg-[var(--ui-bg)] hover:text-[var(--ui-fg)]"
        >
          Next →
        </RouterLink>
      </div>
      <div class="ml-auto flex items-center gap-2">
        <span class="text-xs text-[var(--ui-muted)]">
          {{ session.saving.value ? "Saving…" : "All changes saved" }}
        </span>
        <Button
          size="sm"
          variant="secondary"
          :disabled="!session.canUndo.value"
          title="Undo the last grid edit (Ctrl+Z)"
          @click="session.undo()"
        >
          Undo
        </Button>
        <Button
          size="sm"
          variant="secondary"
          :disabled="!session.canRedo.value"
          title="Redo (Ctrl+Shift+Z)"
          @click="session.redo()"
        >
          Redo
        </Button>
      </div>
    </div>

    <div
      class="flex flex-wrap items-end gap-3 rounded-[var(--ui-radius)] border border-[var(--ui-border)] bg-[var(--ui-surface)] px-3 py-2"
    >
      <div class="w-28">
        <TimeInput v-model="fillStart" aria-label="Fill start" />
      </div>
      <div class="w-28">
        <TimeInput v-model="fillEnd" aria-label="Fill end" />
      </div>
      <Button size="sm" @click="fillWeekdays">Fill weekdays</Button>
      <span class="text-xs text-[var(--ui-muted)]">
        {{ fillPreview }} Leaves days that already have an entry alone.
      </span>
    </div>

    <Notice v-if="fillMessage" :tone="fillTone" :message="fillMessage" />
    <Notice v-if="session.error.value" tone="danger" :message="session.error.value" />

    <p v-if="!monthIsReal" class="text-sm text-[var(--ui-danger)]">
      That is not a month. Use <code>/month/2026/09</code>.
    </p>

    <p v-else-if="!store.loaded" class="text-sm text-[var(--ui-muted)]">Loading the month…</p>

    <p v-else-if="store.error" class="text-sm text-[var(--ui-danger)]">{{ store.error }}</p>

    <MonthGrid v-else-if="store.database" :year="year" :month="month" :session="session" />
  </section>
</template>

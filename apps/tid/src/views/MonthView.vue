<script setup lang="ts">
import {
  type ClockTime,
  dayNormMinutes,
  eachDate,
  type EntryInput,
  formatMinutes,
  isWeekend,
  monthBounds,
  resolveBreakMinutes,
  spanMinutes,
} from "@monoprojects/tid-schema";
import { Button, Notice, TimeInput } from "@monoprojects/ui";
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { RouterLink, useRoute } from "vue-router";

import MonthGrid from "../components/month/MonthGrid.vue";
import { useDaySession } from "../composables/useDaySession";
import { t } from "../i18n";
import { breakRuleOn } from "../lib/calc";
import { formatMonth } from "../lib/format";
import { gridDefaults } from "../lib/grid";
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

const heading = computed(() =>
  monthIsReal.value ? formatMonth(year.value, month.value) : t("month.unknown"),
);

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

  if (span === 0) return t("month.fillNeedsEnd");

  const rule = breakRuleOn(
    database.settings,
    `${year.value}-${String(month.value).padStart(2, "0")}-01`,
  );
  const breakMinutes = resolveBreakMinutes(rule, span, true);

  return t("month.fillPreview", { minutes: formatMinutes(span - breakMinutes) });
});

function fillWeekdays(): void {
  const database = store.database;
  if (!database || !monthIsReal.value) return;

  const defaults = gridDefaults(database);

  if (!defaults.projectId) {
    fillTone.value = "danger";
    fillMessage.value = t("month.fillNoProject");
    return;
  }

  const start = fillStart.value;
  const end = fillEnd.value;

  if (!start || !end) {
    fillTone.value = "danger";
    fillMessage.value = t("month.fillBoth");
    return;
  }

  const span = spanMinutes(start, end);

  if (span === 0) {
    fillTone.value = "danger";
    fillMessage.value = t("month.fillEndAfter");
    return;
  }

  const { first, last } = monthBounds(year.value, month.value);
  const changes = new Map<string, EntryInput>();
  let kept = 0;

  for (const date of eachDate(first, last)) {
    if (isWeekend(date)) continue;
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
          km: null,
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

  if (changes.size === 0) {
    fillMessage.value = kept > 0 ? t("month.fillNothing", { count: kept }) : t("month.fillEmpty");
    return;
  }

  fillMessage.value =
    kept > 0
      ? t("month.fillDoneKept", { count: changes.size, kept })
      : t("month.fillDone", { count: changes.size });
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
          {{ t("month.previous") }}
        </RouterLink>
        <RouterLink
          :to="monthLink(1)"
          class="rounded-[var(--ui-radius)] px-2 py-1 text-sm font-medium text-[var(--ui-muted)] hover:bg-[var(--ui-bg)] hover:text-[var(--ui-fg)]"
        >
          {{ t("month.next") }}
        </RouterLink>
      </div>
      <div class="ml-auto flex items-center gap-2">
        <span class="text-xs text-[var(--ui-muted)]">
          {{ session.saving.value ? t("month.saving") : t("month.saved") }}
        </span>
        <Button
          size="sm"
          variant="secondary"
          :disabled="!session.canUndo.value"
          :title="t('month.undoTitle')"
          @click="session.undo()"
        >
          {{ t("month.undo") }}
        </Button>
        <Button
          size="sm"
          variant="secondary"
          :disabled="!session.canRedo.value"
          :title="t('month.redoTitle')"
          @click="session.redo()"
        >
          {{ t("month.redo") }}
        </Button>
      </div>
    </div>

    <div
      class="flex flex-wrap items-end gap-3 rounded-[var(--ui-radius)] border border-[var(--ui-border)] bg-[var(--ui-surface)] px-3 py-2"
    >
      <div class="w-28">
        <TimeInput v-model="fillStart" :aria-label="t('month.fillStart')" />
      </div>
      <div class="w-28">
        <TimeInput v-model="fillEnd" :aria-label="t('month.fillEnd')" />
      </div>
      <Button size="sm" @click="fillWeekdays">{{ t("month.fill") }}</Button>
      <span class="text-xs text-[var(--ui-muted)]">
        {{ fillPreview }} {{ t("month.fillHint") }}
      </span>
    </div>

    <Notice v-if="fillMessage" :tone="fillTone" :message="fillMessage" />
    <Notice v-if="session.error.value" tone="danger" :message="session.error.value" />

    <p v-if="!monthIsReal" class="text-sm text-[var(--ui-danger)]">
      {{ t("month.invalid", { example: "/month/2026/09" }) }}
    </p>

    <p v-else-if="!store.loaded" class="text-sm text-[var(--ui-muted)]">{{ t("month.loading") }}</p>

    <p v-else-if="store.error" class="text-sm text-[var(--ui-danger)]">{{ store.error }}</p>

    <MonthGrid v-else-if="store.database" :year="year" :month="month" :session="session" />
  </section>
</template>

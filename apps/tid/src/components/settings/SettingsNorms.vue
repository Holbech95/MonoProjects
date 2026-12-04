<script setup lang="ts">
import { computed, ref } from "vue";

import { ruleAt, sortByEffectiveFrom } from "@monoprojects/tid-schema";
import { Badge, Button, Card, DurationInput, Field, Notice } from "@monoprojects/ui";

import { useWriteStatus } from "../../composables/useWriteStatus";
import { useDatabaseStore } from "../../stores/db";

interface NormDraft {
  effectiveFrom: string;
  weekdays: (number | null)[];
}

interface BreakDraft {
  effectiveFrom: string;
  defaultMinutes: number | null;
  thresholdMinutes: number | null;
}

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];

const store = useDatabaseStore();
const settings = computed(() => store.database!.settings);

/** Local calendar date, not UTC — a CET evening must not look like tomorrow. */
function todayISO(): string {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

const today = todayISO();

const normRows = ref<NormDraft[]>(
  settings.value.norms.map((rule) => ({
    effectiveFrom: rule.effectiveFrom,
    weekdays: [...rule.weekdayMinutes],
  })),
);

const breakRows = ref<BreakDraft[]>(
  settings.value.breaks.map((rule) => ({
    effectiveFrom: rule.effectiveFrom,
    defaultMinutes: rule.defaultMinutes,
    thresholdMinutes: rule.thresholdMinutes,
  })),
);

const { message: normMessage, tone: normTone, run: runNorms } = useWriteStatus();
const { message: breakMessage, tone: breakTone, run: runBreaks } = useWriteStatus();
const normProblem = ref("");
const breakProblem = ref("");

const currentNorm = computed(() => ruleStateOf(settings.value.norms, today));
const currentBreak = computed(() => ruleStateOf(settings.value.breaks, today));

interface RuleState<T> {
  rule: T | null;
  inForce: boolean;
}

/**
 * `ruleAt` refuses to guess when the whole schedule starts in the future. The
 * tab still has to render, so it seeds "add rule effective today" from the
 * earliest rule and warns instead of blanking.
 */
function ruleStateOf<T extends { effectiveFrom: string }>(rules: T[], date: string): RuleState<T> {
  const earliest = sortByEffectiveFrom(rules)[0] ?? null;

  if (!earliest) return { rule: null, inForce: false };

  try {
    return { rule: ruleAt(rules, date), inForce: true };
  } catch {
    return { rule: earliest, inForce: false };
  }
}

function isNormDirty(row: NormDraft): boolean {
  const stored = settings.value.norms.find((rule) => rule.effectiveFrom === row.effectiveFrom);

  if (!stored) return true;

  return stored.weekdayMinutes.some((minutes, index) => minutes !== row.weekdays[index]);
}

function isBreakDirty(row: BreakDraft): boolean {
  const stored = settings.value.breaks.find((rule) => rule.effectiveFrom === row.effectiveFrom);

  if (!stored) return true;

  return (
    stored.defaultMinutes !== row.defaultMinutes || stored.thresholdMinutes !== row.thresholdMinutes
  );
}

const normHistoryAtRisk = computed(() =>
  normRows.value.some((row) => row.effectiveFrom < today && isNormDirty(row)),
);

const breakHistoryAtRisk = computed(() =>
  breakRows.value.some((row) => row.effectiveFrom < today && isBreakDirty(row)),
);

function addNormRule() {
  normProblem.value = "";

  if (normRows.value.some((row) => row.effectiveFrom === today)) {
    normProblem.value = "A norm rule already starts today — edit that row instead.";
    return;
  }

  normRows.value = sortByEffectiveFrom([
    ...normRows.value,
    {
      effectiveFrom: today,
      weekdays: [...(currentNorm.value.rule?.weekdayMinutes ?? [0, 0, 0, 0, 0])],
    },
  ]);
}

function addBreakRule() {
  breakProblem.value = "";

  if (breakRows.value.some((row) => row.effectiveFrom === today)) {
    breakProblem.value = "A break rule already starts today — edit that row instead.";
    return;
  }

  breakRows.value = sortByEffectiveFrom([
    ...breakRows.value,
    {
      effectiveFrom: today,
      defaultMinutes: currentBreak.value.rule?.defaultMinutes ?? 0,
      thresholdMinutes: currentBreak.value.rule?.thresholdMinutes ?? 0,
    },
  ]);
}

async function saveNorms() {
  normProblem.value = "";

  if (normRows.value.some((row) => row.weekdays.some((minutes) => minutes === null))) {
    normProblem.value = "Every weekday needs a duration.";
    return;
  }

  const norms = normRows.value.map((row) => ({
    effectiveFrom: row.effectiveFrom,
    weekdayMinutes: row.weekdays.map((minutes) => minutes ?? 0) as [
      number,
      number,
      number,
      number,
      number,
    ],
  }));

  const saved = await runNorms(() => store.saveSettings({ norms }), "Norm rules saved.");

  if (saved) {
    normRows.value = store.database!.settings.norms.map((rule) => ({
      effectiveFrom: rule.effectiveFrom,
      weekdays: [...rule.weekdayMinutes],
    }));
  }
}

async function saveBreaks() {
  breakProblem.value = "";

  if (breakRows.value.some((row) => row.defaultMinutes === null || row.thresholdMinutes === null)) {
    breakProblem.value = "Both the default break and the threshold are required.";
    return;
  }

  const breaks = breakRows.value.map((row) => ({
    effectiveFrom: row.effectiveFrom,
    defaultMinutes: row.defaultMinutes ?? 0,
    thresholdMinutes: row.thresholdMinutes ?? 0,
  }));

  const saved = await runBreaks(() => store.saveSettings({ breaks }), "Break rules saved.");

  if (saved) {
    breakRows.value = store.database!.settings.breaks.map((rule) => ({
      effectiveFrom: rule.effectiveFrom,
      defaultMinutes: rule.defaultMinutes,
      thresholdMinutes: rule.thresholdMinutes,
    }));
  }
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <Card title="Norm">
      <p class="mb-3 text-sm text-[var(--ui-muted)]">
        Minutes expected per weekday. Editing the rule that starts in the past changes historical
        norms and balances; a new rule only affects days from its start date.
      </p>

      <Notice
        v-if="!currentNorm.inForce"
        class="mb-3"
        tone="warning"
        :message="`No norm rule is in force today yet; the earliest starts ${settings.norms[0]?.effectiveFrom ?? 'later'}. Add a rule effective today.`"
      />

      <div class="flex flex-col gap-3">
        <div
          v-for="(row, index) in normRows"
          :key="row.effectiveFrom"
          class="rounded-[var(--ui-radius)] border border-[var(--ui-border)] p-3"
        >
          <div class="mb-2 flex flex-wrap items-center gap-2">
            <span class="text-sm font-medium tabular-nums">{{ row.effectiveFrom }}</span>
            <Badge v-if="row.effectiveFrom === today" tone="accent">Today</Badge>
            <Badge v-else-if="row.effectiveFrom < today">Past</Badge>
            <Badge v-else tone="success">Future</Badge>
            <span
              v-if="row.effectiveFrom < today && isNormDirty(row)"
              class="text-xs text-[var(--ui-warning)]"
            >
              Unsaved change to a past rule
            </span>
          </div>

          <div class="grid grid-cols-2 gap-2 sm:grid-cols-5">
            <Field
              v-for="(day, dayIndex) in WEEKDAYS"
              :key="day"
              :label="day"
              :html-for="`norm-${index}-${day}`"
            >
              <DurationInput :id="`norm-${index}-${day}`" v-model="row.weekdays[dayIndex]" />
            </Field>
          </div>
        </div>
      </div>

      <Notice
        v-if="normHistoryAtRisk"
        class="mt-3"
        tone="warning"
        message="A rule that starts before today has unsaved changes. Saving recalculates historical norms and balances."
      />
      <Notice v-if="normProblem" class="mt-3" tone="danger" :message="normProblem" />
      <Notice v-if="normMessage" class="mt-3" :tone="normTone" :message="normMessage" />

      <template #footer>
        <div class="flex flex-wrap gap-2">
          <Button @click="saveNorms">Save norms</Button>
          <Button variant="secondary" @click="addNormRule">Add rule effective today</Button>
        </div>
      </template>
    </Card>

    <Card title="Break">
      <p class="mb-3 text-sm text-[var(--ui-muted)]">
        The break is deducted from a work day once its span exceeds the threshold. Both numbers are
        effective-dated like the norms.
      </p>

      <Notice
        v-if="!currentBreak.inForce"
        class="mb-3"
        tone="warning"
        :message="`No break rule is in force today yet; the earliest starts ${settings.breaks[0]?.effectiveFrom ?? 'later'}. Add a rule effective today.`"
      />

      <div class="flex flex-col gap-3">
        <div
          v-for="(row, index) in breakRows"
          :key="row.effectiveFrom"
          class="rounded-[var(--ui-radius)] border border-[var(--ui-border)] p-3"
        >
          <div class="mb-2 flex flex-wrap items-center gap-2">
            <span class="text-sm font-medium tabular-nums">{{ row.effectiveFrom }}</span>
            <Badge v-if="row.effectiveFrom === today" tone="accent">Today</Badge>
            <Badge v-else-if="row.effectiveFrom < today">Past</Badge>
            <Badge v-else tone="success">Future</Badge>
            <span
              v-if="row.effectiveFrom < today && isBreakDirty(row)"
              class="text-xs text-[var(--ui-warning)]"
            >
              Unsaved change to a past rule
            </span>
          </div>

          <div class="grid gap-2 sm:grid-cols-2">
            <Field label="Default break" :html-for="`break-default-${index}`">
              <DurationInput :id="`break-default-${index}`" v-model="row.defaultMinutes" />
            </Field>
            <Field label="Deduct when the day exceeds" :html-for="`break-threshold-${index}`">
              <DurationInput :id="`break-threshold-${index}`" v-model="row.thresholdMinutes" />
            </Field>
          </div>
        </div>
      </div>

      <Notice
        v-if="breakHistoryAtRisk"
        class="mt-3"
        tone="warning"
        message="A break rule that starts before today has unsaved changes. Saving recalculates historical hours."
      />
      <Notice v-if="breakProblem" class="mt-3" tone="danger" :message="breakProblem" />
      <Notice v-if="breakMessage" class="mt-3" :tone="breakTone" :message="breakMessage" />

      <template #footer>
        <div class="flex flex-wrap gap-2">
          <Button @click="saveBreaks">Save break rules</Button>
          <Button variant="secondary" @click="addBreakRule">Add rule effective today</Button>
        </div>
      </template>
    </Card>
  </div>
</template>

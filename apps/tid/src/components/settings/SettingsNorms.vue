<script setup lang="ts">
import { computed, ref } from "vue";

import { ruleAt, sortByEffectiveFrom } from "@monoprojects/tid-schema";
import { Badge, Button, Card, DurationInput, Field, Notice } from "@monoprojects/ui";

import { useWriteStatus } from "../../composables/useWriteStatus";
import { t } from "../../i18n";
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

const store = useDatabaseStore();
const settings = computed(() => store.database!.settings);

const WEEKDAYS = computed(() => [
  t("weekday.mon"),
  t("weekday.tue"),
  t("weekday.wed"),
  t("weekday.thu"),
  t("weekday.fri"),
]);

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
    normProblem.value = t("norms.alreadyToday");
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
    breakProblem.value = t("break.alreadyToday");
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
    normProblem.value = t("norms.weekdayRequired");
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

  const saved = await runNorms(() => store.saveSettings({ norms }), t("norms.saved"));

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
    breakProblem.value = t("break.required");
    return;
  }

  const breaks = breakRows.value.map((row) => ({
    effectiveFrom: row.effectiveFrom,
    defaultMinutes: row.defaultMinutes ?? 0,
    thresholdMinutes: row.thresholdMinutes ?? 0,
  }));

  const saved = await runBreaks(() => store.saveSettings({ breaks }), t("break.saved"));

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
    <Card :title="t('norms.card')">
      <p class="mb-3 text-sm text-[var(--ui-muted)]">{{ t("norms.intro") }}</p>

      <Notice
        v-if="!currentNorm.inForce"
        class="mb-3"
        tone="warning"
        :message="t('norms.noRule', { date: settings.norms[0]?.effectiveFrom ?? t('norms.later') })"
      />

      <div class="flex flex-col gap-3">
        <div
          v-for="(row, index) in normRows"
          :key="row.effectiveFrom"
          class="rounded-[var(--ui-radius)] border border-[var(--ui-border)] p-3"
        >
          <div class="mb-2 flex flex-wrap items-center gap-2">
            <span class="text-sm font-medium tabular-nums">{{ row.effectiveFrom }}</span>
            <Badge v-if="row.effectiveFrom === today" tone="accent">{{
              t("norms.badgeToday")
            }}</Badge>
            <Badge v-else-if="row.effectiveFrom < today">{{ t("norms.badgePast") }}</Badge>
            <Badge v-else tone="success">{{ t("norms.badgeFuture") }}</Badge>
            <span
              v-if="row.effectiveFrom < today && isNormDirty(row)"
              class="text-xs text-[var(--ui-warning)]"
            >
              {{ t("norms.unsavedPast") }}
            </span>
          </div>

          <div class="grid grid-cols-2 gap-2 sm:grid-cols-5">
            <Field
              v-for="(day, dayIndex) in WEEKDAYS"
              :key="day"
              :label="day"
              :html-for="`norm-${index}-${dayIndex}`"
            >
              <DurationInput :id="`norm-${index}-${dayIndex}`" v-model="row.weekdays[dayIndex]" />
            </Field>
          </div>
        </div>
      </div>

      <Notice
        v-if="normHistoryAtRisk"
        class="mt-3"
        tone="warning"
        :message="t('norms.historyAtRisk')"
      />
      <Notice v-if="normProblem" class="mt-3" tone="danger" :message="normProblem" />
      <Notice v-if="normMessage" class="mt-3" :tone="normTone" :message="normMessage" />

      <template #footer>
        <div class="flex flex-wrap gap-2">
          <Button @click="saveNorms">{{ t("norms.save") }}</Button>
          <Button variant="secondary" @click="addNormRule">{{ t("norms.addRule") }}</Button>
        </div>
      </template>
    </Card>

    <Card :title="t('break.card')">
      <p class="mb-3 text-sm text-[var(--ui-muted)]">{{ t("break.intro") }}</p>

      <Notice
        v-if="!currentBreak.inForce"
        class="mb-3"
        tone="warning"
        :message="
          t('break.noRule', { date: settings.breaks[0]?.effectiveFrom ?? t('norms.later') })
        "
      />

      <div class="flex flex-col gap-3">
        <div
          v-for="(row, index) in breakRows"
          :key="row.effectiveFrom"
          class="rounded-[var(--ui-radius)] border border-[var(--ui-border)] p-3"
        >
          <div class="mb-2 flex flex-wrap items-center gap-2">
            <span class="text-sm font-medium tabular-nums">{{ row.effectiveFrom }}</span>
            <Badge v-if="row.effectiveFrom === today" tone="accent">{{
              t("norms.badgeToday")
            }}</Badge>
            <Badge v-else-if="row.effectiveFrom < today">{{ t("norms.badgePast") }}</Badge>
            <Badge v-else tone="success">{{ t("norms.badgeFuture") }}</Badge>
            <span
              v-if="row.effectiveFrom < today && isBreakDirty(row)"
              class="text-xs text-[var(--ui-warning)]"
            >
              {{ t("norms.unsavedPast") }}
            </span>
          </div>

          <div class="grid gap-2 sm:grid-cols-2">
            <Field :label="t('break.default')" :html-for="`break-default-${index}`">
              <DurationInput :id="`break-default-${index}`" v-model="row.defaultMinutes" />
            </Field>
            <Field :label="t('break.threshold')" :html-for="`break-threshold-${index}`">
              <DurationInput :id="`break-threshold-${index}`" v-model="row.thresholdMinutes" />
            </Field>
          </div>
        </div>
      </div>

      <Notice
        v-if="breakHistoryAtRisk"
        class="mt-3"
        tone="warning"
        :message="t('break.historyAtRisk')"
      />
      <Notice v-if="breakProblem" class="mt-3" tone="danger" :message="breakProblem" />
      <Notice v-if="breakMessage" class="mt-3" :tone="breakTone" :message="breakMessage" />

      <template #footer>
        <div class="flex flex-wrap gap-2">
          <Button @click="saveBreaks">{{ t("break.save") }}</Button>
          <Button variant="secondary" @click="addBreakRule">{{ t("break.addRule") }}</Button>
        </div>
      </template>
    </Card>
  </div>
</template>

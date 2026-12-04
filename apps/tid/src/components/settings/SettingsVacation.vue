<script setup lang="ts">
import { computed, ref } from "vue";

import {
  Button,
  Card,
  Field,
  Notice,
  NumberInput,
  Select,
  Table,
  TableCell,
  TableHeader,
  TableRow,
  TextInput,
} from "@monoprojects/ui";

import { useWriteStatus } from "../../composables/useWriteStatus";
import { t } from "../../i18n";
import { formatMonthName } from "../../lib/format";
import { useDatabaseStore } from "../../stores/db";

interface OverrideRow {
  id: number;
  month: string;
  days: number | null;
}

const MONTH_KEY = /^\d{4}-(0[1-9]|1[0-2])$/;

const store = useDatabaseStore();
const vacation = store.database!.settings.vacation;

const accrualStartMonth = ref(String(vacation.accrualStartMonth));
const accrualMonths = ref<number | null>(vacation.accrualMonths);
const windowMonths = ref<number | null>(vacation.windowMonths);
const statutoryDaysPerYear = ref<number | null>(vacation.statutoryDaysPerYear);
const specialDaysPerYear = ref<number | null>(vacation.specialDaysPerYear);
const carryOverMaxDays = ref<number | null>(vacation.carryOverMaxDays);

let nextOverrideId = 0;

const overrides = ref<OverrideRow[]>(
  Object.entries(vacation.monthlyDayOverrides).map(([month, days]) => ({
    id: nextOverrideId++,
    month,
    days,
  })),
);

const { message, tone, run } = useWriteStatus();
const problem = ref("");

/** The month names come from `Intl`, so they flip with the language too. */
const monthOptions = computed(() =>
  Array.from({ length: 12 }, (_, index) => ({
    value: String(index + 1),
    label: formatMonthName(index + 1),
  })),
);

const fallbackMonth = computed(() => t("vacationSettings.fallbackMonth"));

function addOverride() {
  overrides.value.push({ id: nextOverrideId++, month: "", days: null });
}

function removeOverride(row: OverrideRow) {
  overrides.value = overrides.value.filter((existing) => existing.id !== row.id);
}

function validateOverrides(): string {
  const seen = new Set<string>();

  for (const row of overrides.value) {
    const month = row.month.trim();

    if (!MONTH_KEY.test(month)) return t("vacationSettings.badMonth", { month: row.month });
    if (seen.has(month)) return t("vacationSettings.duplicateMonth", { month });
    if (row.days === null) return t("vacationSettings.monthDaysRequired", { month });

    seen.add(month);
  }

  return "";
}

async function save() {
  problem.value = "";

  if (
    accrualMonths.value === null ||
    windowMonths.value === null ||
    statutoryDaysPerYear.value === null ||
    specialDaysPerYear.value === null ||
    carryOverMaxDays.value === null
  ) {
    problem.value = t("vacationSettings.numbersRequired");
    return;
  }

  const overrideProblem = validateOverrides();

  if (overrideProblem) {
    problem.value = overrideProblem;
    return;
  }

  const monthlyDayOverrides: Record<string, number> = {};

  for (const row of overrides.value) {
    monthlyDayOverrides[row.month.trim()] = row.days ?? 0;
  }

  await run(
    () =>
      store.saveSettings({
        vacation: {
          accrualStartMonth: Number(accrualStartMonth.value),
          accrualMonths: accrualMonths.value ?? 0,
          windowMonths: windowMonths.value ?? 0,
          statutoryDaysPerYear: statutoryDaysPerYear.value ?? 0,
          specialDaysPerYear: specialDaysPerYear.value ?? 0,
          carryOverMaxDays: carryOverMaxDays.value ?? 0,
          monthlyDayOverrides,
        },
      }),
    t("vacationSettings.saved"),
  );
}
</script>

<template>
  <Card :title="t('vacationSettings.card')">
    <p class="mb-4 text-sm text-[var(--ui-muted)]">{{ t("vacationSettings.intro") }}</p>

    <div class="grid gap-4 sm:grid-cols-2">
      <Field :label="t('vacationSettings.startMonth')" html-for="vacation-start-month">
        <Select id="vacation-start-month" v-model="accrualStartMonth" :options="monthOptions" />
      </Field>

      <Field
        :label="t('vacationSettings.accrualMonths')"
        :hint="t('vacationSettings.accrualMonthsHint')"
        html-for="vacation-accrual-months"
      >
        <NumberInput id="vacation-accrual-months" v-model="accrualMonths" :min="1" :max="24" />
      </Field>

      <Field
        :label="t('vacationSettings.windowMonths')"
        :hint="t('vacationSettings.windowMonthsHint')"
        html-for="vacation-window-months"
      >
        <NumberInput id="vacation-window-months" v-model="windowMonths" :min="1" :max="36" />
      </Field>

      <Field :label="t('vacationSettings.statutory')" html-for="vacation-statutory">
        <NumberInput
          id="vacation-statutory"
          v-model="statutoryDaysPerYear"
          :min="0"
          :max="366"
          :step="0.5"
        />
      </Field>

      <Field
        :label="t('vacationSettings.special')"
        :hint="t('vacationSettings.specialHint')"
        html-for="vacation-special"
      >
        <NumberInput
          id="vacation-special"
          v-model="specialDaysPerYear"
          :min="0"
          :max="366"
          :step="0.5"
        />
      </Field>

      <Field :label="t('vacationSettings.carryMax')" html-for="vacation-carry">
        <NumberInput
          id="vacation-carry"
          v-model="carryOverMaxDays"
          :min="0"
          :max="366"
          :step="0.5"
        />
      </Field>
    </div>

    <h3 class="mt-6 text-sm font-semibold">{{ t("vacationSettings.overrides") }}</h3>
    <p class="mb-2 text-xs text-[var(--ui-muted)]">{{ t("vacationSettings.overridesHint") }}</p>

    <Table v-if="overrides.length > 0">
      <thead>
        <tr>
          <TableHeader>{{ t("common.month") }}</TableHeader>
          <TableHeader numeric>{{ t("common.days") }}</TableHeader>
          <TableHeader><span class="sr-only">{{ t("common.actions") }}</span></TableHeader>
        </tr>
      </thead>
      <tbody>
        <TableRow v-for="row in overrides" :key="row.id">
          <TableCell>
            <TextInput
              v-model="row.month"
              placeholder="2026-09"
              :aria-label="t('vacationSettings.monthAria', { month: row.month || fallbackMonth })"
            />
          </TableCell>
          <TableCell numeric>
            <NumberInput
              v-model="row.days"
              :min="0"
              :max="31"
              :step="0.01"
              :aria-label="t('vacationSettings.daysAria', { month: row.month || fallbackMonth })"
            />
          </TableCell>
          <TableCell>
            <div class="flex justify-end">
              <Button size="sm" variant="danger" @click="removeOverride(row)">
                {{ t("common.remove") }}
              </Button>
            </div>
          </TableCell>
        </TableRow>
      </tbody>
    </Table>

    <p v-else class="text-sm text-[var(--ui-muted)]">{{ t("vacationSettings.noOverrides") }}</p>

    <Button class="mt-2" size="sm" variant="secondary" @click="addOverride">
      {{ t("vacationSettings.addOverride") }}
    </Button>

    <Notice v-if="problem" class="mt-3" tone="danger" :message="problem" />

    <template #footer>
      <div class="flex flex-wrap items-center gap-3">
        <Button @click="save">{{ t("vacationSettings.save") }}</Button>
        <Notice v-if="message" :tone="tone" :message="message" />
      </div>
    </template>
  </Card>
</template>

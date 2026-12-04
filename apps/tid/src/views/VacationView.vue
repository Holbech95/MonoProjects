<script setup lang="ts">
import { formatMinutes, type AbsenceEntry, type ISODate } from "@monoprojects/tid-schema";
import {
  Card,
  EmptyState,
  Notice,
  Select,
  Table,
  TableCell,
  TableHeader,
  TableRow,
  Tabs,
} from "@monoprojects/ui";
import { computed, ref, watch } from "vue";

import VacationYearPanel from "../components/vacation/VacationYearPanel.vue";
import { t, tKind } from "../i18n";
import { currentVacationYear, vacationYearContaining } from "../lib/calc";
import { formatDays } from "../lib/days";
import { formatDate } from "../lib/format";
import { localToday } from "../lib/today";
import { toEntryInput } from "../lib/grid";
import { useDatabaseStore } from "../stores/db";

const store = useDatabaseStore();
const today = localToday();
const selectedId = ref("");
const overrideError = ref("");

const db = computed(() => store.database);

const years = computed(() =>
  [...(db.value?.vacationYears ?? [])].sort((left, right) =>
    right.startsOn.localeCompare(left.startsOn),
  ),
);

const current = computed(() => (db.value ? currentVacationYear(db.value, today) : null));

// The tabs need a value that exists; the newest started window is the default.
watch(
  years,
  (list) => {
    if (list.some((year) => year.id === selectedId.value)) return;

    selectedId.value = current.value?.id ?? list[0]?.id ?? "";
  },
  { immediate: true },
);

const tabs = computed(() => years.value.map((year) => ({ value: year.id, label: year.id })));

interface SpendRow {
  date: ISODate;
  kind: AbsenceEntry["kind"];
  days: number;
  costMinutes: number;
  note: string;
  lot: string;
  lotId: string | null;
  lotOptions: { value: string; label: string }[];
  yearId: string;
  /** A closed window's spend is frozen, so its lot cannot move. */
  lotLocked: boolean;
  entry: AbsenceEntry;
}

/** Every vacation and special booking, newest first — one row per day spent. */
const history = computed<SpendRow[]>(() => {
  const database = db.value;
  if (!database) return [];

  const lots = new Map(database.vacationLots.map((lot) => [lot.id, lot]));

  return database.entries
    .filter(
      (entry): entry is AbsenceEntry =>
        entry.deletedAt === null && (entry.kind === "vacation" || entry.kind === "special_leave"),
    )
    .map((entry) => {
      const lot = entry.lotId === null ? null : (lots.get(entry.lotId) ?? null);
      // A manual override may only point at a lot in the window that covers
      // this day, which is what the server checks too.
      const window = vacationYearContaining(database, entry.date);
      const lotOptions = database.vacationLots
        .filter((row) => row.yearId === window?.id)
        .sort((left, right) => left.id.localeCompare(right.id))
        .map((row) => ({ value: row.id, label: `${row.label} · ${row.yearId}` }));

      return {
        date: entry.date,
        kind: entry.kind,
        days: entry.fraction,
        costMinutes: entry.costMinutes,
        note: entry.note,
        lot: lot?.label ?? t("vacation.unassigned"),
        lotId: entry.lotId,
        lotOptions,
        yearId: lot?.yearId ?? "—",
        lotLocked: window !== null && window.closedAt !== null,
        entry,
      };
    })
    .sort((left, right) => right.date.localeCompare(left.date));
});

/** Store a manual lot override; the server refuses one in a closed window. */
async function reassign(row: SpendRow, lotId: string | null): Promise<void> {
  overrideError.value = "";
  const input = toEntryInput(row.entry);

  if (input.kind === "work") return;

  try {
    await store.patchEntry(row.date, { ...input, lotId });
  } catch (cause) {
    overrideError.value = (cause as Error).message;
  }
}
</script>

<template>
  <section class="flex flex-col gap-6">
    <header>
      <h1 class="text-2xl font-semibold tracking-tight">{{ t("vacation.title") }}</h1>
      <p class="mt-1 text-sm text-[var(--ui-muted)]">{{ t("vacation.subtitle") }}</p>
    </header>

    <p v-if="store.error" class="text-sm text-[var(--ui-danger)]" role="alert">{{ store.error }}</p>

    <EmptyState
      v-else-if="!store.loaded"
      :title="t('common.loading')"
      :description="t('vacation.loading')"
    />

    <template v-else-if="db && tabs.length > 0">
      <Tabs v-model="selectedId" :tabs="tabs" :aria-label="t('vacation.years')">
        <template v-for="tab in tabs" :key="tab.value" #[tab.value]>
          <VacationYearPanel :year-id="tab.value" />
        </template>
      </Tabs>

      <Card :title="t('vacation.history')">
        <p v-if="history.length === 0" class="text-sm text-[var(--ui-muted)]">
          {{ t("vacation.noSpend") }}
        </p>

        <template v-else>
          <Notice v-if="overrideError" tone="danger" :message="overrideError" class="mb-3" />

          <Table>
            <thead>
              <TableRow>
                <TableHeader>{{ t("common.date") }}</TableHeader>
                <TableHeader>{{ t("common.type") }}</TableHeader>
                <TableHeader>{{ t("common.year") }}</TableHeader>
                <TableHeader>{{ t("vacation.lot") }}</TableHeader>
                <TableHeader numeric>{{ t("common.days") }}</TableHeader>
                <TableHeader numeric>{{ t("vacation.cost") }}</TableHeader>
                <TableHeader>{{ t("common.note") }}</TableHeader>
              </TableRow>
            </thead>
            <tbody>
              <TableRow v-for="row in history" :key="`${row.date}-${row.kind}`">
                <TableCell>{{ formatDate(row.date) }}</TableCell>
                <TableCell>{{ tKind(row.kind) }}</TableCell>
                <TableCell>{{ row.yearId }}</TableCell>
                <TableCell>
                  <Select
                    :model-value="row.lotId"
                    :options="row.lotOptions"
                    dense
                    :disabled="row.lotLocked"
                    :aria-label="t('vacation.lotAria', { date: row.date })"
                    @update:model-value="reassign(row, $event)"
                  />
                </TableCell>
                <TableCell numeric>{{ formatDays(row.days) }}</TableCell>
                <TableCell numeric>{{ formatMinutes(row.costMinutes) }}</TableCell>
                <TableCell>{{ row.note }}</TableCell>
              </TableRow>
            </tbody>
          </Table>
        </template>
      </Card>
    </template>

    <EmptyState
      v-else-if="db"
      :title="t('vacation.noYearTitle')"
      :description="t('vacation.noYearBody')"
    />
  </section>
</template>

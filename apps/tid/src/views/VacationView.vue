<script setup lang="ts">
import { formatMinutes, type AbsenceEntry, type ISODate } from "@monoprojects/tid-schema";
import {
  Badge,
  Button,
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

import YearCloseDialog from "../components/vacation/YearCloseDialog.vue";
import { vacationStatus, vacationYearContaining } from "../lib/calc";
import { formatDate, formatDays, localToday } from "../lib/format";
import { toEntryInput } from "../lib/grid";
import { useDatabaseStore } from "../stores/db";

const store = useDatabaseStore();
const today = localToday();
const selectedId = ref("");
const closeOpen = ref(false);
const overrideError = ref("");

const db = computed(() => store.database);

const years = computed(() =>
  [...(db.value?.vacationYears ?? [])].sort((left, right) =>
    right.startsOn.localeCompare(left.startsOn),
  ),
);

const current = computed(() =>
  db.value ? (vacationYearContaining(db.value, today) ?? null) : null,
);

// The tabs need a value that exists; the newest started window is the default.
watch(
  years,
  (list) => {
    if (list.some((year) => year.id === selectedId.value)) return;

    selectedId.value = current.value?.id ?? list[0]?.id ?? "";
  },
  { immediate: true },
);

const active = computed(
  () => years.value.find((year) => year.id === selectedId.value) ?? years.value[0] ?? null,
);

const status = computed(() =>
  db.value && active.value ? vacationStatus(db.value, active.value.id, today) : null,
);

const tabs = computed(() => years.value.map((year) => ({ value: year.id, label: year.id })));

interface SpendRow {
  date: ISODate;
  kind: string;
  days: number;
  costMinutes: number;
  note: string;
  lot: string;
  lotId: string | null;
  lotOptions: { value: string; label: string }[];
  yearId: string;
  entry: AbsenceEntry;
}

/** Every vacation and special booking, newest first — one row per day spent. */
const history = computed<SpendRow[]>(() => {
  if (!db.value) return [];

  const lots = new Map(db.value.vacationLots.map((lot) => [lot.id, lot]));

  return db.value.entries
    .filter(
      (entry): entry is AbsenceEntry =>
        entry.deletedAt === null && (entry.kind === "vacation" || entry.kind === "special_leave"),
    )
    .map((entry) => {
      const lot = entry.lotId === null ? null : (lots.get(entry.lotId) ?? null);
      // A manual override may only point at a lot in the window that covers
      // this day, which is what the server checks too.
      const window = vacationYearContaining(db.value!, entry.date);
      const lotOptions = db
        .value!.vacationLots.filter((row) => row.yearId === window?.id)
        .sort((left, right) => left.id.localeCompare(right.id))
        .map((row) => ({ value: row.id, label: `${row.label} · ${row.yearId}` }));

      return {
        date: entry.date,
        kind: entry.kind,
        days: entry.fraction,
        costMinutes: entry.costMinutes,
        note: entry.note,
        lot: lot?.label ?? "Unassigned",
        lotId: entry.lotId,
        lotOptions,
        yearId: lot?.yearId ?? "—",
        entry,
      };
    })
    .sort((left, right) => right.date.localeCompare(left.date));
});

/** Store a manual lot override; `null` lets the server resolve it again. */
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
    <header class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-2xl font-semibold tracking-tight">Vacation</h1>
        <p class="mt-1 text-sm text-[var(--ui-muted)]">
          Lots, expiry and every day spent. A close carries what the cap allows into the next
          window.
        </p>
      </div>
      <Button
        v-if="active && active.startsOn <= today"
        variant="secondary"
        size="sm"
        :disabled="active.closedAt !== null"
        @click="closeOpen = true"
      >
        {{ active.closedAt === null ? `Close ${active.id}` : "Year closed" }}
      </Button>
    </header>

    <p v-if="store.error" class="text-sm text-[var(--ui-danger)]" role="alert">{{ store.error }}</p>

    <EmptyState
      v-else-if="!store.loaded"
      title="Loading"
      description="Reading the vacation ledger."
    />

    <template v-else-if="db && active && status">
      <Tabs v-if="tabs.length > 0" v-model="selectedId" :tabs="tabs" aria-label="Vacation years" />

      <Card :title="`Vacation year ${active.id}`">
        <template #header>
          <div class="flex items-center gap-2">
            <Badge :tone="active.closedAt === null ? 'accent' : 'neutral'">
              {{ active.closedAt === null ? "Open" : "Closed" }}
            </Badge>
            <span class="text-xs text-[var(--ui-muted)]">
              {{ formatDate(active.startsOn) }} – {{ formatDate(active.expiresOn) }}
            </span>
          </div>
        </template>

        <dl class="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
          <div>
            <dt class="text-xs font-medium uppercase tracking-wide text-[var(--ui-muted)]">
              Earned
            </dt>
            <dd class="mt-1 text-xl font-semibold tabular-nums">
              {{ formatDays(status.earnedDays) }} d
            </dd>
          </div>
          <div>
            <dt class="text-xs font-medium uppercase tracking-wide text-[var(--ui-muted)]">Used</dt>
            <dd class="mt-1 text-xl font-semibold tabular-nums">
              {{ formatDays(status.usedDays) }} d
            </dd>
          </div>
          <div>
            <dt class="text-xs font-medium uppercase tracking-wide text-[var(--ui-muted)]">
              Scheduled
            </dt>
            <dd class="mt-1 text-xl font-semibold tabular-nums">
              {{ formatDays(status.scheduledDays) }} d
            </dd>
          </div>
          <div>
            <dt class="text-xs font-medium uppercase tracking-wide text-[var(--ui-muted)]">
              Remaining
            </dt>
            <dd class="mt-1 text-xl font-semibold tabular-nums">
              {{ formatDays(status.remainingDays) }} d
            </dd>
          </div>
        </dl>
      </Card>

      <Card title="Lots">
        <Table>
          <thead>
            <TableRow>
              <TableHeader>Lot</TableHeader>
              <TableHeader>Kind</TableHeader>
              <TableHeader numeric>Granted</TableHeader>
              <TableHeader numeric>Used</TableHeader>
              <TableHeader numeric>Scheduled</TableHeader>
              <TableHeader numeric>Remaining</TableHeader>
              <TableHeader>Expires</TableHeader>
            </TableRow>
          </thead>
          <tbody>
            <TableRow v-for="row in status.lots" :key="row.lot.id">
              <TableCell>{{ row.lot.label }}</TableCell>
              <TableCell>
                <Badge :tone="row.lot.kind === 'special' ? 'accent' : 'neutral'">
                  {{ row.lot.kind }}
                </Badge>
              </TableCell>
              <TableCell numeric>{{ formatDays(row.lot.grantedDays) }}</TableCell>
              <TableCell numeric>{{ formatDays(row.usedDays) }}</TableCell>
              <TableCell numeric>{{ formatDays(row.scheduledDays) }}</TableCell>
              <TableCell numeric>{{ formatDays(row.remainingDays) }}</TableCell>
              <TableCell>
                <span :class="row.expired || row.closed ? 'text-[var(--ui-muted)]' : ''">
                  {{ formatDate(row.lot.expiresOn) }}
                </span>
                <Badge v-if="row.closed" tone="neutral">closed</Badge>
                <Badge v-else-if="row.expired" tone="neutral">expired</Badge>
              </TableCell>
            </TableRow>
          </tbody>
        </Table>
      </Card>

      <Card title="At risk">
        <p v-if="status.atRisk.length === 0" class="text-sm text-[var(--ui-muted)]">
          Nothing is expiring with days left on it.
        </p>

        <ul v-else class="flex flex-col divide-y divide-[var(--ui-border)]">
          <li
            v-for="row in status.atRisk"
            :key="row.lot.id"
            class="flex flex-wrap items-center justify-between gap-2 py-2 text-sm first:pt-0 last:pb-0"
          >
            <span>
              <span class="font-medium">{{ formatDays(row.remainingDays) }} d</span>
              of {{ row.lot.label }}
              {{ row.expired ? "expired" : "expire" }}
              {{ formatDate(row.lot.expiresOn) }}
            </span>
            <Badge :tone="row.expired ? 'danger' : 'warning'">
              {{ row.expired ? "Expired" : `${row.expiresInDays} days` }}
            </Badge>
          </li>
        </ul>
      </Card>

      <Card title="Spend history">
        <p v-if="history.length === 0" class="text-sm text-[var(--ui-muted)]">
          No vacation or special days booked yet.
        </p>

        <template v-else>
          <Notice v-if="overrideError" tone="danger" :message="overrideError" class="mb-3" />

          <Table>
            <thead>
              <TableRow>
                <TableHeader>Date</TableHeader>
                <TableHeader>Type</TableHeader>
                <TableHeader>Year</TableHeader>
                <TableHeader>Lot</TableHeader>
                <TableHeader numeric>Days</TableHeader>
                <TableHeader numeric>Cost</TableHeader>
                <TableHeader>Note</TableHeader>
              </TableRow>
            </thead>
            <tbody>
              <TableRow v-for="row in history" :key="`${row.date}-${row.kind}`">
                <TableCell>{{ formatDate(row.date) }}</TableCell>
                <TableCell>{{
                  row.kind === "special_leave" ? "special leave" : row.kind
                }}</TableCell>
                <TableCell>{{ row.yearId }}</TableCell>
                <TableCell>
                  <Select
                    :model-value="row.lotId"
                    :options="row.lotOptions"
                    dense
                    :aria-label="`Lot for ${row.date}`"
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

      <YearCloseDialog v-model:open="closeOpen" :year-id="active.id" />
    </template>
  </section>
</template>

<script setup lang="ts">
import { formatMinutes } from "@monoprojects/tid-schema";
import { Badge, Card, EmptyState, Table, TableCell, TableHeader, TableRow } from "@monoprojects/ui";
import { computed } from "vue";
import { RouterLink, useRoute } from "vue-router";

import { daysBetween, yearSummary } from "../lib/calc";
import { formatDate, formatDays, formatMonth, localToday } from "../lib/format";
import { useDatabaseStore } from "../stores/db";

const route = useRoute();
const store = useDatabaseStore();
const today = localToday();

const year = computed(() => Number(route.params.year));
const valid = computed(
  () => Number.isInteger(year.value) && year.value >= 1900 && year.value <= 2200,
);

const db = computed(() => store.database);
const summary = computed(() =>
  db.value && valid.value ? yearSummary(db.value, year.value, today) : null,
);

const totals = computed(() => {
  const rows = summary.value?.months ?? [];
  const range = summary.value?.totals;

  return {
    worked: range?.worked ?? 0,
    norm: range?.norm ?? 0,
    balance: range?.balance ?? 0,
    earned: rows.reduce((total, row) => total + row.earnedDays, 0),
    used: rows.reduce((total, row) => total + row.usedDays, 0),
    remaining: summary.value?.vacation.remainingDays ?? 0,
    sick: range?.sickDays ?? 0,
    km: range?.km ?? 0,
  };
});

/** An expiry bar needs the window's own span, not the calendar year's. */
function expiryPercent(expiresOn: string, startsOn: string | undefined, asOf: string): number {
  if (!startsOn) return 0;

  const span = daysBetween(startsOn, expiresOn);
  if (span <= 0) return 0;

  const left = daysBetween(asOf, expiresOn);
  return Math.max(0, Math.min(100, Math.round((left / span) * 100)));
}

function barTone(percent: number): string {
  if (percent <= 15) return "bg-[var(--ui-danger)]";
  if (percent <= 35) return "bg-[var(--ui-warning)]";
  return "bg-[var(--ui-success)]";
}

/** Lot rows with their bar already computed, so the template walks nothing. */
const lotRows = computed(() =>
  (summary.value?.lots ?? []).map((row) => {
    const startsOn = db.value?.vacationYears.find((item) => item.id === row.lot.yearId)?.startsOn;
    const percent = expiryPercent(row.lot.expiresOn, startsOn, today);

    return { row, percent, bar: barTone(percent) };
  }),
);
</script>

<template>
  <section class="flex flex-col gap-6">
    <header class="flex flex-wrap items-center justify-between gap-3">
      <h1 class="text-2xl font-semibold tracking-tight">
        {{ valid ? year : "Unknown year" }}
      </h1>
      <div v-if="valid" class="flex items-center gap-1 text-sm">
        <RouterLink
          :to="`/year/${year - 1}`"
          class="rounded-[var(--ui-radius)] px-2 py-1 font-medium text-[var(--ui-muted)] hover:bg-[var(--ui-bg)] hover:text-[var(--ui-fg)]"
        >
          ← {{ year - 1 }}
        </RouterLink>
        <RouterLink
          :to="`/year/${year + 1}`"
          class="rounded-[var(--ui-radius)] px-2 py-1 font-medium text-[var(--ui-muted)] hover:bg-[var(--ui-bg)] hover:text-[var(--ui-fg)]"
        >
          {{ year + 1 }} →
        </RouterLink>
      </div>
    </header>

    <p v-if="!valid" class="text-sm text-[var(--ui-danger)]">
      That is not a year. Use <code>/year/2026</code>.
    </p>

    <EmptyState v-else-if="!store.loaded" title="Loading" description="Reading the year." />

    <p v-else-if="store.error" class="text-sm text-[var(--ui-danger)]" role="alert">
      {{ store.error }}
    </p>

    <template v-else-if="summary">
      <Card title="Months" padded>
        <Table>
          <thead>
            <TableRow>
              <TableHeader>Month</TableHeader>
              <TableHeader numeric>Worked</TableHeader>
              <TableHeader numeric>Norm</TableHeader>
              <TableHeader numeric>Balance</TableHeader>
              <TableHeader numeric>Earned</TableHeader>
              <TableHeader numeric>Used</TableHeader>
              <TableHeader numeric>Left</TableHeader>
              <TableHeader numeric>Sick</TableHeader>
              <TableHeader numeric>Km</TableHeader>
            </TableRow>
          </thead>
          <tbody>
            <TableRow v-for="month in summary.months" :key="month.month">
              <TableCell>
                <RouterLink
                  :to="`/month/${year}/${String(month.month).padStart(2, '0')}`"
                  class="font-medium hover:text-[var(--ui-accent)]"
                >
                  {{ formatMonth(year, month.month) }}
                </RouterLink>
              </TableCell>
              <TableCell numeric>{{ formatMinutes(month.worked) }}</TableCell>
              <TableCell numeric>{{ formatMinutes(month.norm) }}</TableCell>
              <TableCell numeric>{{ formatMinutes(month.balance) }}</TableCell>
              <TableCell numeric>{{ formatDays(month.earnedDays) }}</TableCell>
              <TableCell numeric>{{ formatDays(month.usedDays) }}</TableCell>
              <TableCell numeric>{{ formatDays(month.remainingDays) }}</TableCell>
              <TableCell numeric>{{ formatDays(month.sickDays) }}</TableCell>
              <TableCell numeric>{{ month.km }}</TableCell>
            </TableRow>
            <TableRow variant="summary">
              <TableCell>Year</TableCell>
              <TableCell numeric>{{ formatMinutes(totals.worked) }}</TableCell>
              <TableCell numeric>{{ formatMinutes(totals.norm) }}</TableCell>
              <TableCell numeric>{{ formatMinutes(totals.balance) }}</TableCell>
              <TableCell numeric>{{ formatDays(totals.earned) }}</TableCell>
              <TableCell numeric>{{ formatDays(totals.used) }}</TableCell>
              <TableCell numeric>{{ formatDays(totals.remaining) }}</TableCell>
              <TableCell numeric>{{ formatDays(totals.sick) }}</TableCell>
              <TableCell numeric>{{ totals.km }}</TableCell>
            </TableRow>
          </tbody>
        </Table>
      </Card>

      <Card title="Vacation lots">
        <p v-if="summary.lots.length === 0" class="text-sm text-[var(--ui-muted)]">
          No lots touch this year.
        </p>

        <ul v-else class="flex flex-col gap-3">
          <li v-for="item in lotRows" :key="item.row.lot.id" class="flex flex-col gap-1">
            <div class="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span class="flex items-center gap-2">
                <Badge :tone="item.row.lot.kind === 'special' ? 'accent' : 'neutral'">
                  {{ item.row.lot.kind }}
                </Badge>
                <span class="font-medium">{{ item.row.lot.label }}</span>
                <Badge v-if="item.row.closed" tone="neutral">closed</Badge>
              </span>
              <span class="text-[var(--ui-muted)]">
                {{ formatDays(item.row.remainingDays) }} of
                {{ formatDays(item.row.lot.grantedDays) }} d · expires
                {{ formatDate(item.row.lot.expiresOn) }}
              </span>
            </div>
            <div class="h-2 w-full overflow-hidden rounded-full bg-[var(--ui-bg)]">
              <div
                class="h-full rounded-full"
                :class="item.bar"
                :style="{ width: `${item.percent}%` }"
              />
            </div>
          </li>
        </ul>
      </Card>
    </template>
  </section>
</template>

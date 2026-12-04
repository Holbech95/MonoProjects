<script setup lang="ts">
import { addDays, eachDate, formatMinutes, type ISODate } from "@monoprojects/tid-schema";
import { Badge, Button, Card, EmptyState } from "@monoprojects/ui";
import { computed, ref } from "vue";
import { RouterLink } from "vue-router";

import YearCloseDialog from "../components/vacation/YearCloseDialog.vue";
import {
  dayNorm,
  flexBalance,
  liveEntry,
  minutesToDays,
  sickStats,
  vacationStatus,
  vacationWindowSummary,
  vacationYearContaining,
} from "../lib/calc";
import { formatDate, formatDays, localToday } from "../lib/format";
import { useDatabaseStore } from "../stores/db";

const store = useDatabaseStore();
const today = localToday();
const closeOpen = ref(false);

const db = computed(() => store.database);

/** The newest window that covers today; the list is sorted oldest first. */
const currentYear = computed(() => {
  if (!db.value) return null;

  return (
    vacationYearContaining(db.value, today) ??
    [...db.value.vacationYears]
      .sort((left, right) => left.startsOn.localeCompare(right.startsOn))
      .at(-1) ??
    null
  );
});

const status = computed(() =>
  db.value && currentYear.value ? vacationStatus(db.value, currentYear.value.id, today) : null,
);

const windowSummary = computed(() =>
  db.value && currentYear.value
    ? vacationWindowSummary(db.value, currentYear.value.id, today)
    : null,
);

const flexMinutes = computed(() => (db.value ? flexBalance(db.value, today) : 0));

const flexDays = computed(() =>
  db.value ? minutesToDays(flexMinutes.value, db.value.settings, today) : 0,
);

const sickDays = computed(() =>
  db.value ? sickStats(db.value, Number(today.slice(0, 4))).days : 0,
);

const previous = computed(() => {
  if (!db.value) return [];

  return [...db.value.vacationYears]
    .filter((year) => year.id !== currentYear.value?.id && year.startsOn <= today)
    .sort((left, right) => right.startsOn.localeCompare(left.startsOn))
    .map((year) => ({
      year,
      status: vacationStatus(db.value!, year.id, today),
      summary: vacationWindowSummary(db.value!, year.id, today),
    }));
});

/** Rule 5 read the other way: counted weekdays with nothing on them. */
const unlogged = computed<ISODate[]>(() => {
  if (!db.value) return [];

  return eachDate(addDays(today, -13), today).filter(
    (date) => dayNorm(db.value!, date) > 0 && liveEntry(db.value!, date) === null,
  );
});

interface Attention {
  key: string;
  tone: "warning" | "danger" | "neutral";
  text: string;
  to: string;
}

const attention = computed<Attention[]>(() => {
  const items: Attention[] = [];
  const monthLink = `/month/${today.slice(0, 4)}/${today.slice(5, 7)}`;

  if (unlogged.value.length > 0) {
    items.push({
      key: "unlogged",
      tone: "warning",
      text: `${unlogged.value.length} weekday${unlogged.value.length === 1 ? "" : "s"} without an entry in the last 14 days.`,
      to: monthLink,
    });
  }

  if (!db.value) return items;

  const cap = db.value.settings.vacation.carryOverMaxDays;

  // Every window that has started and is still open: a previous one can expire
  // with days left on it too, and a future window's grant is not a warning.
  for (const year of db.value.vacationYears) {
    if (year.closedAt !== null || year.startsOn > today) continue;

    const yearStatus = vacationStatus(db.value, year.id, today);
    const soon = yearStatus.expiringSoon;

    if (soon.length > 0) {
      const days = soon.reduce((total, lot) => total + lot.remainingDays, 0);
      const expiresOn = soon.map((lot) => lot.lot.expiresOn).sort()[0] ?? year.expiresOn;
      const daysLeft = soon.find((lot) => lot.lot.expiresOn === expiresOn)?.expiresInDays ?? null;

      items.push({
        key: `expiring-${year.id}`,
        tone: daysLeft !== null && daysLeft <= 30 ? "danger" : "warning",
        text: `${formatDays(days)} d across ${year.id} expire on ${formatDate(expiresOn)} — ${daysLeft} days.`,
        to: "/vacation",
      });
    }

    if (yearStatus.statutoryRemainingDays > cap) {
      items.push({
        key: `carry-cap-${year.id}`,
        tone: "warning",
        text: `${formatDays(yearStatus.statutoryRemainingDays)} d of statutory leave left in ${year.id} — only ${formatDays(cap)} can carry into the next year.`,
        to: "/vacation",
      });
    }
  }

  return items;
});
</script>

<template>
  <section class="flex flex-col gap-6">
    <header class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-2xl font-semibold tracking-tight">This vacation year</h1>
        <p v-if="currentYear" class="mt-1 text-sm text-[var(--ui-muted)]">
          {{ currentYear.id }} · {{ formatDate(currentYear.startsOn) }} –
          {{ formatDate(currentYear.expiresOn) }}
        </p>
      </div>
      <Button
        v-if="currentYear"
        variant="secondary"
        size="sm"
        :disabled="currentYear.closedAt !== null"
        @click="closeOpen = true"
      >
        {{ currentYear.closedAt === null ? "Close the year" : "Year closed" }}
      </Button>
    </header>

    <p v-if="store.error" class="text-sm text-[var(--ui-danger)]" role="alert">{{ store.error }}</p>

    <EmptyState
      v-else-if="!store.loaded"
      title="Loading"
      description="Reading the database through /api/db."
    />

    <template v-else-if="db && currentYear && status && windowSummary">
      <Card :title="`Vacation year ${currentYear.id}`">
        <template #header>
          <Badge :tone="currentYear.closedAt === null ? 'accent' : 'neutral'">
            {{ currentYear.closedAt === null ? "Current" : "Closed" }}
          </Badge>
        </template>

        <dl class="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3">
          <div>
            <dt class="text-xs font-medium uppercase tracking-wide text-[var(--ui-muted)]">
              Worked
            </dt>
            <dd class="mt-1 text-2xl font-semibold tabular-nums">
              {{ formatMinutes(windowSummary.totals.worked) }}
            </dd>
            <p class="text-xs text-[var(--ui-muted)]">since {{ formatDate(windowSummary.from) }}</p>
          </div>
          <div>
            <dt class="text-xs font-medium uppercase tracking-wide text-[var(--ui-muted)]">Norm</dt>
            <dd class="mt-1 text-2xl font-semibold tabular-nums">
              {{ formatMinutes(windowSummary.totals.norm) }}
            </dd>
            <p class="text-xs text-[var(--ui-muted)]">expected in the same window</p>
          </div>
          <div>
            <dt class="text-xs font-medium uppercase tracking-wide text-[var(--ui-muted)]">Flex</dt>
            <dd class="mt-1 text-2xl font-semibold tabular-nums">
              {{ formatMinutes(flexMinutes) }}
            </dd>
            <p class="text-xs text-[var(--ui-muted)]">≈ {{ formatDays(flexDays) }} days</p>
          </div>
          <div>
            <dt class="text-xs font-medium uppercase tracking-wide text-[var(--ui-muted)]">
              Vacation left
            </dt>
            <dd class="mt-1 text-2xl font-semibold tabular-nums">
              {{ formatDays(status.remainingDays) }} d
            </dd>
            <p class="text-xs text-[var(--ui-muted)]">
              of {{ formatDays(status.earnedDays) }} earned
            </p>
          </div>
          <div>
            <dt class="text-xs font-medium uppercase tracking-wide text-[var(--ui-muted)]">
              Sick days
            </dt>
            <dd class="mt-1 text-2xl font-semibold tabular-nums">{{ formatDays(sickDays) }}</dd>
            <p class="text-xs text-[var(--ui-muted)]">this calendar year</p>
          </div>
          <div>
            <dt class="text-xs font-medium uppercase tracking-wide text-[var(--ui-muted)]">
              Head-office trips
            </dt>
            <dd class="mt-1 text-2xl font-semibold tabular-nums">
              {{ windowSummary.totals.trips }}
            </dd>
            <p class="text-xs text-[var(--ui-muted)]">
              {{ windowSummary.totals.headOfficeDays }} of them not driven
            </p>
          </div>
        </dl>

        <template #footer>
          <div class="flex flex-wrap items-center gap-4 text-sm">
            <RouterLink to="/vacation" class="font-medium text-[var(--ui-accent)] hover:underline">
              Lots and history →
            </RouterLink>
            <RouterLink
              :to="`/year/${currentYear.startsOn.slice(0, 4)}`"
              class="font-medium text-[var(--ui-accent)] hover:underline"
            >
              Year view →
            </RouterLink>
          </div>
        </template>
      </Card>

      <Card title="Needs attention">
        <ul v-if="attention.length > 0" class="flex flex-col divide-y divide-[var(--ui-border)]">
          <li
            v-for="item in attention"
            :key="item.key"
            class="flex flex-wrap items-center justify-between gap-2 py-2 text-sm first:pt-0 last:pb-0"
          >
            <span>{{ item.text }}</span>
            <span class="flex items-center gap-2">
              <Badge :tone="item.tone">{{ item.tone === "danger" ? "Act" : "Watch" }}</Badge>
              <RouterLink :to="item.to" class="text-[var(--ui-accent)] hover:underline">
                Open
              </RouterLink>
            </span>
          </li>
        </ul>
        <p v-else class="text-sm text-[var(--ui-muted)]">
          Nothing pressing: every recent weekday is logged and no lot is close to expiry.
        </p>
      </Card>

      <section v-if="previous.length > 0" class="flex flex-col gap-3">
        <h2 class="text-sm font-semibold uppercase tracking-wide text-[var(--ui-muted)]">
          Previous years
        </h2>
        <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Card
            v-for="entry in previous"
            :key="entry.year.id"
            :title="`Vacation year ${entry.year.id}`"
          >
            <template #header>
              <Badge :tone="entry.year.closedAt === null ? 'warning' : 'neutral'">
                {{ entry.year.closedAt === null ? "Open" : "Closed" }}
              </Badge>
            </template>
            <dl class="grid grid-cols-2 gap-3 text-sm">
              <div>
                <dt class="text-[var(--ui-muted)]">Worked</dt>
                <dd class="font-medium tabular-nums">
                  {{ formatMinutes(entry.summary.totals.worked) }}
                </dd>
              </div>
              <div>
                <dt class="text-[var(--ui-muted)]">Norm</dt>
                <dd class="font-medium tabular-nums">
                  {{ formatMinutes(entry.summary.totals.norm) }}
                </dd>
              </div>
              <div>
                <dt class="text-[var(--ui-muted)]">Vacation left</dt>
                <dd class="font-medium tabular-nums">
                  {{ formatDays(entry.status.remainingDays) }} d
                </dd>
              </div>
              <div>
                <dt class="text-[var(--ui-muted)]">Sick</dt>
                <dd class="font-medium tabular-nums">
                  {{ formatDays(entry.summary.totals.sickDays) }} d
                </dd>
              </div>
            </dl>
            <template #footer>
              <RouterLink
                :to="`/year/${entry.year.startsOn.slice(0, 4)}`"
                class="text-sm font-medium text-[var(--ui-accent)] hover:underline"
              >
                Year view →
              </RouterLink>
            </template>
          </Card>
        </div>
      </section>

      <YearCloseDialog
        v-model:open="closeOpen"
        :year-id="currentYear.id"
        :year-label="currentYear.id"
      />
    </template>

    <EmptyState
      v-else-if="db"
      title="No vacation year yet"
      description="Save the vacation settings once and the ledger is materialised for the current window."
    />
  </section>
</template>

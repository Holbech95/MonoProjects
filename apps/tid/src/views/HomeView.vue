<script setup lang="ts">
import { addDays, formatMinutes } from "@monoprojects/tid-schema";
import { Badge, Button, Card, EmptyState } from "@monoprojects/ui";
import { computed, ref } from "vue";
import { RouterLink } from "vue-router";

import YearCloseDialog from "../components/vacation/YearCloseDialog.vue";
import { t } from "../i18n";
import {
  currentVacationYear,
  flexBalance,
  minutesToDays,
  rangeSummary,
  vacationStatus,
  vacationWindowSummary,
} from "../lib/calc";
import { formatDays } from "../lib/days";
import { formatDate, formatDaysUnit } from "../lib/format";
import { localToday } from "../lib/today";
import { useDatabaseStore } from "../stores/db";

const store = useDatabaseStore();
const today = localToday();
const closeOpen = ref(false);

const db = computed(() => store.database);

/** The newest window that covers today, or the newest one there is. */
const currentYear = computed(() => (db.value ? currentVacationYear(db.value, today) : null));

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

/** Rule 5 read the other way, over the last two weeks. */
const unlogged = computed(() =>
  db.value ? rangeSummary(db.value, addDays(today, -13), today, today).unloggedDays : 0,
);

interface Attention {
  key: string;
  tone: "warning" | "danger" | "neutral";
  text: string;
  to: string;
}

const attention = computed<Attention[]>(() => {
  const items: Attention[] = [];
  const monthLink = `/month/${today.slice(0, 4)}/${today.slice(5, 7)}`;

  if (unlogged.value > 0) {
    items.push({
      key: "unlogged",
      tone: "warning",
      text: t("home.unlogged", { count: unlogged.value }),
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
        text: t("home.expiring", {
          days: formatDays(days),
          year: year.id,
          date: formatDate(expiresOn),
          daysLeft: daysLeft ?? 0,
        }),
        to: "/vacation",
      });
    }

    if (yearStatus.statutoryRemainingDays > cap) {
      items.push({
        key: `carry-cap-${year.id}`,
        tone: "warning",
        text: t("home.carryCap", {
          days: formatDays(yearStatus.statutoryRemainingDays),
          year: year.id,
          cap: formatDays(cap),
        }),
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
        <h1 class="text-2xl font-semibold tracking-tight">{{ t("home.title") }}</h1>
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
        {{ currentYear.closedAt === null ? t("home.closeYear") : t("home.yearClosed") }}
      </Button>
    </header>

    <p v-if="store.error" class="text-sm text-[var(--ui-danger)]" role="alert">{{ store.error }}</p>

    <EmptyState
      v-else-if="!store.loaded"
      :title="t('common.loading')"
      :description="t('home.loading')"
    />

    <template v-else-if="db && currentYear && status && windowSummary">
      <Card :title="t('home.vacationYear', { id: currentYear.id })">
        <template #header>
          <Badge :tone="currentYear.closedAt === null ? 'accent' : 'neutral'">
            {{ currentYear.closedAt === null ? t("home.current") : t("home.closed") }}
          </Badge>
        </template>

        <dl class="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3">
          <div>
            <dt class="text-xs font-medium uppercase tracking-wide text-[var(--ui-muted)]">
              {{ t("home.worked") }}
            </dt>
            <dd class="mt-1 text-2xl font-semibold tabular-nums">
              {{ formatMinutes(windowSummary.totals.worked) }}
            </dd>
            <p class="text-xs text-[var(--ui-muted)]">
              {{ t("home.since", { date: formatDate(windowSummary.from) }) }}
            </p>
          </div>
          <div>
            <dt class="text-xs font-medium uppercase tracking-wide text-[var(--ui-muted)]">
              {{ t("home.norm") }}
            </dt>
            <dd class="mt-1 text-2xl font-semibold tabular-nums">
              {{ formatMinutes(windowSummary.totals.norm) }}
            </dd>
            <p class="text-xs text-[var(--ui-muted)]">{{ t("home.expected") }}</p>
          </div>
          <div>
            <dt class="text-xs font-medium uppercase tracking-wide text-[var(--ui-muted)]">
              {{ t("home.flex") }}
            </dt>
            <dd class="mt-1 text-2xl font-semibold tabular-nums">
              {{ formatMinutes(flexMinutes) }}
            </dd>
            <p class="text-xs text-[var(--ui-muted)]">
              {{ t("home.flexDays", { days: formatDays(flexDays) }) }}
            </p>
          </div>
          <div>
            <dt class="text-xs font-medium uppercase tracking-wide text-[var(--ui-muted)]">
              {{ t("home.vacationLeft") }}
            </dt>
            <dd class="mt-1 text-2xl font-semibold tabular-nums">
              {{ formatDaysUnit(status.remainingDays) }}
            </dd>
            <p class="text-xs text-[var(--ui-muted)]">
              {{ t("home.ofEarned", { days: formatDays(status.earnedDays) }) }}
            </p>
          </div>
          <div>
            <dt class="text-xs font-medium uppercase tracking-wide text-[var(--ui-muted)]">
              {{ t("home.sickDays") }}
            </dt>
            <dd class="mt-1 text-2xl font-semibold tabular-nums">
              {{ formatDays(windowSummary.totals.sickDays) }}
            </dd>
            <p class="text-xs text-[var(--ui-muted)]">{{ t("home.inThisWindow") }}</p>
          </div>
          <div>
            <dt class="text-xs font-medium uppercase tracking-wide text-[var(--ui-muted)]">
              {{ t("home.trips") }}
            </dt>
            <dd class="mt-1 text-2xl font-semibold tabular-nums">
              {{ windowSummary.totals.trips }}
            </dd>
            <p class="text-xs text-[var(--ui-muted)]">
              {{ t("home.notDriven", { count: windowSummary.totals.headOfficeDays }) }}
            </p>
          </div>
        </dl>

        <template #footer>
          <div class="flex flex-wrap items-center gap-4 text-sm">
            <RouterLink to="/vacation" class="font-medium text-[var(--ui-accent)] hover:underline">
              {{ t("home.lotsLink") }}
            </RouterLink>
            <RouterLink
              :to="`/year/${currentYear.startsOn.slice(0, 4)}`"
              class="font-medium text-[var(--ui-accent)] hover:underline"
            >
              {{ t("home.yearLink") }}
            </RouterLink>
            <RouterLink to="/skat" class="font-medium text-[var(--ui-accent)] hover:underline">
              {{ t("nav.skat") }} →
            </RouterLink>
          </div>
        </template>
      </Card>

      <Card :title="t('home.attention')">
        <ul v-if="attention.length > 0" class="flex flex-col divide-y divide-[var(--ui-border)]">
          <li
            v-for="item in attention"
            :key="item.key"
            class="flex flex-wrap items-center justify-between gap-2 py-2 text-sm first:pt-0 last:pb-0"
          >
            <span>{{ item.text }}</span>
            <span class="flex items-center gap-2">
              <Badge :tone="item.tone">{{
                item.tone === "danger" ? t("home.act") : t("home.watch")
              }}</Badge>
              <RouterLink :to="item.to" class="text-[var(--ui-accent)] hover:underline">
                {{ t("home.openLink") }}
              </RouterLink>
            </span>
          </li>
        </ul>
        <p v-else class="text-sm text-[var(--ui-muted)]">{{ t("home.nothingPressing") }}</p>
      </Card>

      <section v-if="previous.length > 0" class="flex flex-col gap-3">
        <h2 class="text-sm font-semibold uppercase tracking-wide text-[var(--ui-muted)]">
          {{ t("home.previousYears") }}
        </h2>
        <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Card
            v-for="entry in previous"
            :key="entry.year.id"
            :title="t('home.vacationYear', { id: entry.year.id })"
          >
            <template #header>
              <Badge :tone="entry.year.closedAt === null ? 'warning' : 'neutral'">
                {{ entry.year.closedAt === null ? t("home.open") : t("home.closed") }}
              </Badge>
            </template>
            <dl class="grid grid-cols-2 gap-3 text-sm">
              <div>
                <dt class="text-[var(--ui-muted)]">{{ t("home.worked") }}</dt>
                <dd class="font-medium tabular-nums">
                  {{ formatMinutes(entry.summary.totals.worked) }}
                </dd>
              </div>
              <div>
                <dt class="text-[var(--ui-muted)]">{{ t("home.norm") }}</dt>
                <dd class="font-medium tabular-nums">
                  {{ formatMinutes(entry.summary.totals.norm) }}
                </dd>
              </div>
              <div>
                <dt class="text-[var(--ui-muted)]">{{ t("home.vacationLeft") }}</dt>
                <dd class="font-medium tabular-nums">
                  {{ formatDaysUnit(entry.status.remainingDays) }}
                </dd>
              </div>
              <div>
                <dt class="text-[var(--ui-muted)]">{{ t("year.sick") }}</dt>
                <dd class="font-medium tabular-nums">
                  {{ formatDaysUnit(entry.summary.totals.sickDays) }}
                </dd>
              </div>
            </dl>
            <template #footer>
              <RouterLink
                :to="`/year/${entry.year.startsOn.slice(0, 4)}`"
                class="text-sm font-medium text-[var(--ui-accent)] hover:underline"
              >
                {{ t("home.yearLink") }}
              </RouterLink>
            </template>
          </Card>
        </div>
      </section>

      <YearCloseDialog v-model:open="closeOpen" :year-id="currentYear.id" />
    </template>

    <EmptyState v-else-if="db" :title="t('home.noYearTitle')" :description="t('home.noYearBody')" />
  </section>
</template>

<script setup lang="ts">
import {
  Card,
  EmptyState,
  Select,
  Table,
  TableCell,
  TableHeader,
  TableRow,
} from "@monoprojects/ui";
import { computed, ref } from "vue";
import { useRoute, useRouter } from "vue-router";

import { t } from "../i18n";
import { kmTotals, skatYear } from "../lib/calc";
import { formatMonth, formatMonthShort } from "../lib/format";
import { isYear, localToday } from "../lib/today";
import { useDatabaseStore } from "../stores/db";

const store = useDatabaseStore();
const route = useRoute();
const router = useRouter();

const db = computed(() => store.database);

/**
 * The years worth offering: every year a live entry touches, plus this one so an
 * empty year is still reachable. A deleted entry cannot contribute (rule 12),
 * so it must not advertise a year whose days are all gone.
 */
const years = computed(() => {
  const set = new Set<number>([Number(localToday().slice(0, 4))]);

  for (const entry of db.value?.entries ?? []) {
    if (entry.deletedAt === null) set.add(Number(entry.date.slice(0, 4)));
  }

  return [...set].filter(isYear).sort((left, right) => right - left);
});

const requested = Number(route.query.year);
const year = ref(
  isYear(requested) ? requested : (years.value[0] ?? Number(localToday().slice(0, 4))),
);

const yearOptions = computed(() =>
  years.value.map((value) => ({ value: String(value), label: String(value) })),
);

function pickYear(value: string | null): void {
  const next = Number(value);

  if (!Number.isInteger(next)) return;

  year.value = next;
  // Keep the year in the URL so a reload — or a link — lands on the same answer.
  void router.replace({ query: { ...route.query, year: String(next) } });
}

const skat = computed(() => (db.value ? skatYear(db.value, year.value) : null));
const km = computed(() => (db.value ? kmTotals(db.value, year.value) : null));

/**
 * A trip is either a non-driven day or a driven one, and a driven trip always
 * opens a km row — even at 0 km, when its office has no distance yet.
 */
const hasTravel = computed(
  () => (skat.value?.notDrivenDays ?? 0) > 0 || (km.value?.offices.length ?? 0) > 0,
);

/** Offices driven to with no distance configured: their km reads 0 until one is set. */
const missingDistance = computed(() =>
  (km.value?.offices ?? []).filter((office) => office.total === 0),
);
</script>

<template>
  <section class="flex flex-col gap-6">
    <header class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-2xl font-semibold tracking-tight">{{ t("nav.skat") }}</h1>
        <p class="mt-1 text-sm text-[var(--ui-muted)]">{{ t("skat.subtitle") }}</p>
      </div>
      <div class="w-28">
        <Select
          :options="yearOptions"
          :model-value="String(year)"
          :aria-label="t('common.year')"
          @update:model-value="pickYear"
        />
      </div>
    </header>

    <p v-if="store.error" class="text-sm text-[var(--ui-danger)]" role="alert">{{ store.error }}</p>

    <EmptyState
      v-else-if="!store.loaded"
      :title="t('common.loading')"
      :description="t('skat.loading')"
    />

    <template v-else-if="skat && km">
      <Card :title="t('skat.befordring', { year })">
        <Table>
          <thead>
            <tr>
              <TableHeader>{{ t("common.month") }}</TableHeader>
              <TableHeader numeric>{{ t("skat.daysNotDriven") }}</TableHeader>
            </tr>
          </thead>
          <tbody>
            <TableRow
              v-for="row in skat.months"
              :key="row.month"
              :variant="hasTravel ? 'default' : 'muted'"
            >
              <TableCell>{{ formatMonth(year, row.month) }}</TableCell>
              <TableCell numeric>{{ row.notDrivenDays }}</TableCell>
            </TableRow>
            <TableRow variant="summary">
              <TableCell>{{ t("common.year") }}</TableCell>
              <TableCell numeric>{{ skat.notDrivenDays }}</TableCell>
            </TableRow>
          </tbody>
        </Table>

        <p v-if="!hasTravel" class="mt-3 text-sm text-[var(--ui-muted)]">
          {{ t("skat.noTravel", { year }) }}
        </p>
      </Card>

      <Card :title="t('skat.kmTitle', { year })">
        <p v-if="km.offices.length === 0" class="text-sm text-[var(--ui-muted)]">
          {{ t("skat.noKm") }}
        </p>

        <Table v-else>
          <thead>
            <tr>
              <TableHeader>{{ t("skat.office") }}</TableHeader>
              <TableHeader v-for="row in skat.months" :key="row.month" numeric>
                {{ formatMonthShort(year, row.month) }}
              </TableHeader>
              <TableHeader numeric>{{ t("common.total") }}</TableHeader>
            </tr>
          </thead>
          <tbody>
            <TableRow v-for="office in km.offices" :key="office.officeId">
              <TableCell>{{ office.officeName }}</TableCell>
              <TableCell v-for="(kmValue, index) in office.months" :key="index" numeric>
                {{ kmValue === 0 ? "" : kmValue }}
              </TableCell>
              <TableCell numeric>{{ office.total }}</TableCell>
            </TableRow>
            <TableRow variant="summary">
              <TableCell>{{ t("skat.allOffices") }}</TableCell>
              <TableCell v-for="(kmValue, index) in km.months" :key="index" numeric>
                {{ kmValue === 0 ? "" : kmValue }}
              </TableCell>
              <TableCell numeric>{{ km.total }}</TableCell>
            </TableRow>
          </tbody>
        </Table>

        <p v-if="missingDistance.length > 0" class="mt-3 text-sm text-[var(--ui-warning)]">
          {{
            t("skat.missingDistance", {
              offices: missingDistance.map((office) => office.officeName).join(", "),
            })
          }}
        </p>
      </Card>
    </template>
  </section>
</template>

<script setup lang="ts">
import { formatMinutes } from "@monoprojects/tid-schema";
import {
  Badge,
  Button,
  Card,
  Notice,
  Table,
  TableCell,
  TableHeader,
  TableRow,
} from "@monoprojects/ui";
import { computed, ref } from "vue";

import { t, tLotKind } from "../../i18n";
import { vacationStatus } from "../../lib/calc";
import { formatDays } from "../../lib/days";
import { formatDate, formatDaysUnit } from "../../lib/format";
import { localDateOf, localToday } from "../../lib/today";
import { useDatabaseStore } from "../../stores/db";
import YearCloseDialog from "./YearCloseDialog.vue";

/**
 * One vacation year: the summary, its lots, what is about to expire, and the
 * close entry point. It is rendered inside that year's tab, so the tab panel
 * owns the content its `aria-controls` points at.
 */

const props = defineProps<{ yearId: string }>();

const store = useDatabaseStore();
const today = localToday();
const closeOpen = ref(false);

const db = computed(() => store.database);
const active = computed(
  () => db.value?.vacationYears.find((year) => year.id === props.yearId) ?? null,
);
const status = computed(() =>
  db.value && active.value ? vacationStatus(db.value, active.value.id, today) : null,
);

/** The record the close wrote, so forfeited days are visible after the fact. */
const closeRecord = computed(
  () => db.value?.yearCloses.find((row) => row.vacationYearId === props.yearId) ?? null,
);
</script>

<template>
  <div v-if="active && status" class="flex flex-col gap-6">
    <Card :title="t('home.vacationYear', { id: active.id })">
      <template #header>
        <div class="flex flex-wrap items-center gap-2">
          <Badge :tone="active.closedAt === null ? 'accent' : 'neutral'">
            {{ active.closedAt === null ? t("home.open") : t("home.closed") }}
          </Badge>
          <span class="text-xs text-[var(--ui-muted)]">
            {{ formatDate(active.startsOn) }} – {{ formatDate(active.expiresOn) }}
          </span>
          <Button
            v-if="active.startsOn <= today"
            size="sm"
            variant="secondary"
            :disabled="active.closedAt !== null"
            @click="closeOpen = true"
          >
            {{
              active.closedAt === null
                ? t("panel.closeYear", { id: active.id })
                : t("home.yearClosed")
            }}
          </Button>
        </div>
      </template>

      <dl class="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
        <div>
          <dt class="text-xs font-medium uppercase tracking-wide text-[var(--ui-muted)]">
            {{ t("panel.earned") }}
          </dt>
          <dd class="mt-1 text-xl font-semibold tabular-nums">
            {{ formatDaysUnit(status.earnedDays) }}
          </dd>
        </div>
        <div>
          <dt class="text-xs font-medium uppercase tracking-wide text-[var(--ui-muted)]">
            {{ t("panel.used") }}
          </dt>
          <dd class="mt-1 text-xl font-semibold tabular-nums">
            {{ formatDaysUnit(status.usedDays) }}
          </dd>
        </div>
        <div>
          <dt class="text-xs font-medium uppercase tracking-wide text-[var(--ui-muted)]">
            {{ t("panel.scheduled") }}
          </dt>
          <dd class="mt-1 text-xl font-semibold tabular-nums">
            {{ formatDaysUnit(status.scheduledDays) }}
          </dd>
        </div>
        <div>
          <dt class="text-xs font-medium uppercase tracking-wide text-[var(--ui-muted)]">
            {{ t("panel.remaining") }}
          </dt>
          <dd class="mt-1 text-xl font-semibold tabular-nums">
            {{ formatDaysUnit(status.remainingDays) }}
          </dd>
        </div>
      </dl>

      <Notice
        v-if="closeRecord"
        class="mt-4"
        tone="neutral"
        :message="
          t('panel.closedNote', {
            date: formatDate(localDateOf(closeRecord.closedAt)),
            carried: formatDays(closeRecord.carriedDays),
            forfeited: formatDays(closeRecord.forfeitedDays),
            flex: formatMinutes(closeRecord.flexCarriedMinutes),
          })
        "
      />
    </Card>

    <Card :title="t('panel.lots')">
      <Table>
        <thead>
          <TableRow>
            <TableHeader>{{ t("vacation.lot") }}</TableHeader>
            <TableHeader>{{ t("panel.kind") }}</TableHeader>
            <TableHeader numeric>{{ t("panel.granted") }}</TableHeader>
            <TableHeader numeric>{{ t("panel.used") }}</TableHeader>
            <TableHeader numeric>{{ t("panel.scheduled") }}</TableHeader>
            <TableHeader numeric>{{ t("panel.remaining") }}</TableHeader>
            <TableHeader>{{ t("panel.expires") }}</TableHeader>
          </TableRow>
        </thead>
        <tbody>
          <TableRow v-for="row in status.lots" :key="row.lot.id">
            <TableCell>{{ row.lot.label }}</TableCell>
            <TableCell>
              <Badge :tone="row.lot.kind === 'special' ? 'accent' : 'neutral'">
                {{ tLotKind(row.lot.kind) }}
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
              <Badge v-if="row.closed" tone="neutral">{{ t("panel.closed") }}</Badge>
              <Badge v-else-if="row.expired" tone="neutral">{{ t("panel.expired") }}</Badge>
            </TableCell>
          </TableRow>
        </tbody>
      </Table>
    </Card>

    <Card :title="t('panel.atRisk')">
      <p v-if="status.atRisk.length === 0" class="text-sm text-[var(--ui-muted)]">
        {{ t("panel.nothingAtRisk") }}
      </p>

      <ul v-else class="flex flex-col divide-y divide-[var(--ui-border)]">
        <li
          v-for="row in status.atRisk"
          :key="row.lot.id"
          class="flex flex-wrap items-center justify-between gap-2 py-2 text-sm first:pt-0 last:pb-0"
        >
          <span>
            {{
              row.expired
                ? t("panel.expiredOn", {
                    remaining: formatDays(row.remainingDays),
                    lot: row.lot.label,
                    date: formatDate(row.lot.expiresOn),
                  })
                : t("panel.expiring", {
                    remaining: formatDays(row.remainingDays),
                    lot: row.lot.label,
                    date: formatDate(row.lot.expiresOn),
                  })
            }}
          </span>
          <Badge :tone="row.expired ? 'danger' : 'warning'">
            {{
              row.expired
                ? t("panel.expiredBadge")
                : t("panel.daysLeft", { count: row.expiresInDays ?? 0 })
            }}
          </Badge>
        </li>
      </ul>
    </Card>

    <YearCloseDialog v-model:open="closeOpen" :year-id="active.id" />
  </div>
</template>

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

import { vacationStatus } from "../../lib/calc";
import { formatDate, formatDays, localDateOf, localToday } from "../../lib/format";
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
    <Card :title="`Vacation year ${active.id}`">
      <template #header>
        <div class="flex flex-wrap items-center gap-2">
          <Badge :tone="active.closedAt === null ? 'accent' : 'neutral'">
            {{ active.closedAt === null ? "Open" : "Closed" }}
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
            {{ active.closedAt === null ? `Close ${active.id}` : "Year closed" }}
          </Button>
        </div>
      </template>

      <dl class="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
        <div>
          <dt class="text-xs font-medium uppercase tracking-wide text-[var(--ui-muted)]">Earned</dt>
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

      <Notice
        v-if="closeRecord"
        class="mt-4"
        tone="neutral"
        :message="`Closed ${formatDate(localDateOf(closeRecord.closedAt))} — carried ${formatDays(closeRecord.carriedDays)} d, forfeited ${formatDays(closeRecord.forfeitedDays)} d, flex ${formatMinutes(closeRecord.flexCarriedMinutes)}.`"
      />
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

    <YearCloseDialog v-model:open="closeOpen" :year-id="active.id" />
  </div>
</template>

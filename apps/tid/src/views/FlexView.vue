<script setup lang="ts">
import { formatMinutes } from "@monoprojects/tid-schema";
import {
  Button,
  Card,
  DurationInput,
  EmptyState,
  Field,
  Notice,
  Table,
  TableCell,
  TableHeader,
  TableRow,
  TextInput,
} from "@monoprojects/ui";
import { computed, reactive } from "vue";

import { useWriteStatus } from "../composables/useWriteStatus";
import { flexBalance, minutesToDays } from "../lib/calc";
import { formatDate, formatDays, localToday } from "../lib/format";
import { useDatabaseStore } from "../stores/db";

const store = useDatabaseStore();
const { message, tone, run } = useWriteStatus();
const today = localToday();

const db = computed(() => store.database);

const form = reactive({
  effectiveOn: today,
  minutes: null as number | null,
  reason: "",
});

const balance = computed(() => (db.value ? flexBalance(db.value, today) : 0));
const balanceDays = computed(() =>
  db.value ? minutesToDays(balance.value, db.value.settings, today) : 0,
);

/** Newest first, each row showing the balance as of its own date. */
const rows = computed(() => {
  if (!db.value) return [];

  return [...db.value.flexAdjustments]
    .sort((left, right) => right.effectiveOn.localeCompare(left.effectiveOn))
    .map((adjustment) => ({
      ...adjustment,
      runningBalance: flexBalance(db.value!, adjustment.effectiveOn),
    }));
});

async function submit(): Promise<void> {
  const date = form.effectiveOn.trim();
  const minutes = form.minutes;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    tone.value = "danger";
    message.value = "Use a date as YYYY-MM-DD.";
    return;
  }

  if (minutes === null || minutes === 0) {
    tone.value = "danger";
    message.value = "Enter a non-zero correction, e.g. 0:45 or -1:30.";
    return;
  }

  const saved = await run(
    () => store.createFlexAdjustment({ effectiveOn: date, minutes, reason: form.reason.trim() }),
    `Correction of ${formatMinutes(minutes)} added.`,
  );

  if (saved) {
    form.minutes = null;
    form.reason = "";
  }
}
</script>

<template>
  <section class="flex flex-col gap-6">
    <header>
      <h1 class="text-2xl font-semibold tracking-tight">Flex corrections</h1>
      <p class="mt-1 text-sm text-[var(--ui-muted)]">
        A dated adjustment folds into the running balance from that day on; months before it keep
        their number.
      </p>
    </header>

    <p v-if="store.error" class="text-sm text-[var(--ui-danger)]" role="alert">{{ store.error }}</p>

    <EmptyState
      v-else-if="!store.loaded"
      title="Loading"
      description="Reading the flex corrections."
    />

    <template v-else-if="db">
      <Card title="Running balance">
        <p class="text-3xl font-semibold tabular-nums">{{ formatMinutes(balance) }}</p>
        <p class="text-sm text-[var(--ui-muted)]">≈ {{ formatDays(balanceDays) }} days</p>
      </Card>

      <Card title="Add a correction">
        <form class="grid gap-4 sm:grid-cols-3" @submit.prevent="submit">
          <Field label="Effective on" html-for="flex-date" hint="The day the change applies.">
            <TextInput id="flex-date" v-model="form.effectiveOn" type="date" />
          </Field>

          <Field label="Amount" html-for="flex-minutes" hint="Signed h:mm, e.g. 0:45 or -1:30.">
            <DurationInput id="flex-minutes" v-model="form.minutes" :min="-1440" :max="1440" />
          </Field>

          <Field label="Reason" html-for="flex-reason">
            <TextInput id="flex-reason" v-model="form.reason" placeholder="Shift swap, overtime…" />
          </Field>

          <div class="flex items-center gap-3 sm:col-span-3">
            <Button type="submit">Add correction</Button>
            <Notice v-if="message" :tone="tone" :message="message" />
          </div>
        </form>
      </Card>

      <Card title="Corrections">
        <p v-if="rows.length === 0" class="text-sm text-[var(--ui-muted)]">
          No corrections yet. The balance is worked minus norm until one is added.
        </p>

        <Table v-else>
          <thead>
            <TableRow>
              <TableHeader>Effective</TableHeader>
              <TableHeader numeric>Amount</TableHeader>
              <TableHeader>Reason</TableHeader>
              <TableHeader numeric>Balance then</TableHeader>
            </TableRow>
          </thead>
          <tbody>
            <TableRow v-for="row in rows" :key="row.id">
              <TableCell>{{ formatDate(row.effectiveOn) }}</TableCell>
              <TableCell numeric>{{ formatMinutes(row.minutes) }}</TableCell>
              <TableCell>{{ row.reason || "—" }}</TableCell>
              <TableCell numeric>{{ formatMinutes(row.runningBalance) }}</TableCell>
            </TableRow>
          </tbody>
        </Table>
      </Card>
    </template>
  </section>
</template>

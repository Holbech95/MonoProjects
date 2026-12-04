<script setup lang="ts">
import { formatMinutes, isISODate } from "@monoprojects/tid-schema";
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
import { t } from "../i18n";
import { flexBalance, minutesToDays } from "../lib/calc";
import { formatDays } from "../lib/days";
import { formatDate } from "../lib/format";
import { localToday } from "../lib/today";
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

  if (!isISODate(date)) {
    tone.value = "danger";
    message.value = t("flex.badDate");
    return;
  }

  if (minutes === null || minutes === 0) {
    tone.value = "danger";
    message.value = t("flex.badMinutes");
    return;
  }

  const saved = await run(
    () => store.createFlexAdjustment({ effectiveOn: date, minutes, reason: form.reason.trim() }),
    t("flex.added", { minutes: formatMinutes(minutes) }),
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
      <h1 class="text-2xl font-semibold tracking-tight">{{ t("flex.title") }}</h1>
      <p class="mt-1 text-sm text-[var(--ui-muted)]">{{ t("flex.subtitle") }}</p>
    </header>

    <p v-if="store.error" class="text-sm text-[var(--ui-danger)]" role="alert">{{ store.error }}</p>

    <EmptyState
      v-else-if="!store.loaded"
      :title="t('common.loading')"
      :description="t('flex.loading')"
    />

    <template v-else-if="db">
      <Card :title="t('flex.running')">
        <p class="text-3xl font-semibold tabular-nums">{{ formatMinutes(balance) }}</p>
        <p class="text-sm text-[var(--ui-muted)]">
          {{ t("home.flexDays", { days: formatDays(balanceDays) }) }}
        </p>
      </Card>

      <Card :title="t('flex.addCard')">
        <form class="grid gap-4 sm:grid-cols-3" @submit.prevent="submit">
          <Field
            :label="t('flex.effectiveOn')"
            html-for="flex-date"
            :hint="t('flex.effectiveHint')"
          >
            <TextInput id="flex-date" v-model="form.effectiveOn" type="date" />
          </Field>

          <Field :label="t('flex.amount')" :hint="t('flex.amountHint')" html-for="flex-minutes">
            <DurationInput id="flex-minutes" v-model="form.minutes" :min="-1440" :max="1440" />
          </Field>

          <Field :label="t('common.reason')" html-for="flex-reason">
            <TextInput
              id="flex-reason"
              v-model="form.reason"
              :placeholder="t('flex.reasonPlaceholder')"
            />
          </Field>

          <div class="flex items-center gap-3 sm:col-span-3">
            <Button type="submit">{{ t("flex.add") }}</Button>
            <Notice v-if="message" :tone="tone" :message="message" />
          </div>
        </form>
      </Card>

      <Card :title="t('flex.corrections')">
        <p v-if="rows.length === 0" class="text-sm text-[var(--ui-muted)]">
          {{ t("flex.empty") }}
        </p>

        <Table v-else>
          <thead>
            <TableRow>
              <TableHeader>{{ t("flex.effective") }}</TableHeader>
              <TableHeader numeric>{{ t("flex.amount") }}</TableHeader>
              <TableHeader>{{ t("common.reason") }}</TableHeader>
              <TableHeader numeric>{{ t("flex.balanceThen") }}</TableHeader>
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

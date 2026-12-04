<script setup lang="ts">
import { computed, reactive, ref } from "vue";

import type { Holiday } from "@monoprojects/tid-schema";
import {
  Badge,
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

import { useRowFeedback } from "../../composables/useRowFeedback";
import { t } from "../../i18n";
import { useDatabaseStore, type HolidayInput } from "../../stores/db";

interface HolidayRow {
  id: string;
  date: string;
  name: string;
  norm: number | null;
  source: Holiday["source"];
}

const store = useDatabaseStore();
const database = store.database!;

const rows = ref<HolidayRow[]>(
  database.holidays.map((holiday) => ({
    id: holiday.id,
    date: holiday.date,
    name: holiday.name,
    norm: holiday.normMinutes,
    source: holiday.source,
  })),
);

const { feedback, report, attempt, armed, arm } = useRowFeedback();

const fallbackName = computed(() => t("holidays.fallbackName"));

const groups = computed(() => {
  const byYear = new Map<string, HolidayRow[]>();

  for (const row of rows.value) {
    const year = row.date.slice(0, 4) || "—";
    byYear.set(year, [...(byYear.get(year) ?? []), row]);
  }

  return [...byYear.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([year, items]) => ({
      year,
      items: [...items].sort((a, b) => a.date.localeCompare(b.date)),
    }));
});

function toInput(row: HolidayRow): HolidayInput {
  return { date: row.date, name: row.name.trim(), normMinutes: row.norm ?? 0 };
}

async function save(row: HolidayRow) {
  if (!row.date || !row.name.trim()) {
    report(row.id, "danger", t("holidays.dateAndName"));
    return;
  }

  await attempt(row.id, () => store.updateHoliday(row.id, toInput(row)), t("common.saved"));
}

async function remove(row: HolidayRow) {
  if (!arm(row.id)) return;

  if (await attempt(row.id, () => store.deleteHoliday(row.id), t("common.deleted"))) {
    rows.value = rows.value.filter((existing) => existing.id !== row.id);
  }
}

const draft = reactive<{ date: string; name: string; norm: number | null }>({
  date: "",
  name: "",
  norm: 0,
});
const addError = ref("");
const adding = ref(false);

async function add() {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.date)) {
    addError.value = t("holidays.dateRequired");
    return;
  }

  if (!draft.name.trim()) {
    addError.value = t("holidays.nameRequired");
    return;
  }

  adding.value = true;

  try {
    const created = await store.createHoliday({
      date: draft.date,
      name: draft.name.trim(),
      normMinutes: draft.norm ?? 0,
    });

    rows.value.push({
      id: created.id,
      date: created.date,
      name: created.name,
      norm: created.normMinutes,
      source: created.source,
    });

    draft.date = "";
    draft.name = "";
    draft.norm = 0;
    addError.value = "";
  } catch (error) {
    addError.value = (error as Error).message;
  } finally {
    adding.value = false;
  }
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <Card :title="t('holidays.card')">
      <p class="mb-3 text-sm text-[var(--ui-muted)]">{{ t("holidays.intro") }}</p>

      <EmptyState
        v-if="groups.length === 0"
        :title="t('holidays.emptyTitle')"
        :description="t('holidays.emptyBody')"
      />

      <div v-for="group in groups" :key="group.year" class="mb-4 last:mb-0">
        <h3 class="mb-2 text-sm font-semibold">{{ group.year }}</h3>

        <Table>
          <thead>
            <tr>
              <TableHeader>{{ t("common.date") }}</TableHeader>
              <TableHeader>{{ t("common.name") }}</TableHeader>
              <TableHeader numeric>{{ t("holidays.normHeader") }}</TableHeader>
              <TableHeader>{{ t("holidays.source") }}</TableHeader>
              <TableHeader><span class="sr-only">{{ t("common.actions") }}</span></TableHeader>
            </tr>
          </thead>
          <tbody>
            <template v-for="row in group.items" :key="row.id">
              <TableRow>
                <TableCell>
                  <TextInput
                    v-model="row.date"
                    type="date"
                    :disabled="row.source === 'generated'"
                    :aria-label="t('holidays.dateAria', { name: row.name || fallbackName })"
                  />
                </TableCell>
                <TableCell>
                  <TextInput
                    v-model="row.name"
                    :disabled="row.source === 'generated'"
                    :aria-label="t('holidays.nameAria', { date: row.date })"
                  />
                </TableCell>
                <TableCell numeric>
                  <DurationInput
                    v-model="row.norm"
                    :disabled="row.source === 'generated'"
                    :aria-label="t('holidays.normAria', { name: row.name || fallbackName })"
                  />
                </TableCell>
                <TableCell>
                  <Badge :tone="row.source === 'generated' ? 'neutral' : 'accent'">
                    {{
                      row.source === "generated" ? t("holidays.generated") : t("holidays.manual")
                    }}
                  </Badge>
                </TableCell>
                <TableCell>
                  <div v-if="row.source === 'manual'" class="flex justify-end gap-1">
                    <Button size="sm" @click="save(row)">{{ t("common.save") }}</Button>
                    <Button size="sm" variant="danger" @click="remove(row)">
                      {{ armed(row.id) ? t("common.confirm") : t("common.delete") }}
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
              <TableRow v-if="feedback[row.id]">
                <TableCell :colspan="5">
                  <Notice
                    :tone="feedback[row.id]?.tone ?? 'neutral'"
                    :message="feedback[row.id]?.message ?? ''"
                  />
                </TableCell>
              </TableRow>
            </template>
          </tbody>
        </Table>
      </div>
    </Card>

    <Card :title="t('holidays.addCard')">
      <div class="grid gap-4 sm:grid-cols-3">
        <Field :label="t('common.date')" required html-for="new-holiday-date">
          <TextInput id="new-holiday-date" v-model="draft.date" type="date" />
        </Field>
        <Field :label="t('common.name')" required html-for="new-holiday-name">
          <TextInput
            id="new-holiday-name"
            v-model="draft.name"
            :placeholder="t('holidays.namePlaceholder')"
          />
        </Field>
        <Field
          :label="t('holidays.norm')"
          :hint="t('holidays.normHint')"
          html-for="new-holiday-norm"
        >
          <DurationInput id="new-holiday-norm" v-model="draft.norm" />
        </Field>
      </div>

      <Notice v-if="addError" class="mt-3" tone="danger" :message="addError" />

      <template #footer>
        <Button :disabled="adding" @click="add">{{ t("holidays.add") }}</Button>
      </template>
    </Card>
  </div>
</template>

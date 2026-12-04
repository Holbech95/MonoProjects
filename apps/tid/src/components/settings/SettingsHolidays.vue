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
    report(row.id, "danger", "A holiday needs a date and a name.");
    return;
  }

  await attempt(row.id, () => store.updateHoliday(row.id, toInput(row)));
}

async function remove(row: HolidayRow) {
  if (!arm(row.id)) return;

  if (await attempt(row.id, () => store.deleteHoliday(row.id), "Deleted.")) {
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
    addError.value = "Pick a date (YYYY-MM-DD).";
    return;
  }

  if (!draft.name.trim()) {
    addError.value = "A holiday needs a name.";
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
    <Card title="Holidays">
      <p class="mb-3 text-sm text-[var(--ui-muted)]">
        A holiday overrides a weekday's norm. Allow 0 for a free day, or half a day. Generated
        holidays become editable when the generator ships (M5).
      </p>

      <EmptyState
        v-if="groups.length === 0"
        title="No holidays"
        description="Add company days by hand; Danish public holidays are generated in M5."
      />

      <div v-for="group in groups" :key="group.year" class="mb-4 last:mb-0">
        <h3 class="mb-2 text-sm font-semibold">{{ group.year }}</h3>

        <Table>
          <thead>
            <tr>
              <TableHeader>Date</TableHeader>
              <TableHeader>Name</TableHeader>
              <TableHeader numeric>Norm (h:mm)</TableHeader>
              <TableHeader>Source</TableHeader>
              <TableHeader><span class="sr-only">Actions</span></TableHeader>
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
                    :aria-label="`Date of ${row.name || 'holiday'}`"
                  />
                </TableCell>
                <TableCell>
                  <TextInput
                    v-model="row.name"
                    :disabled="row.source === 'generated'"
                    :aria-label="`Name of holiday on ${row.date}`"
                  />
                </TableCell>
                <TableCell numeric>
                  <DurationInput
                    v-model="row.norm"
                    :disabled="row.source === 'generated'"
                    :aria-label="`Norm for ${row.name || 'holiday'}`"
                  />
                </TableCell>
                <TableCell>
                  <Badge :tone="row.source === 'generated' ? 'neutral' : 'accent'">
                    {{ row.source === "generated" ? "Generated" : "Manual" }}
                  </Badge>
                </TableCell>
                <TableCell>
                  <div v-if="row.source === 'manual'" class="flex justify-end gap-1">
                    <Button size="sm" @click="save(row)">Save</Button>
                    <Button size="sm" variant="danger" @click="remove(row)">
                      {{ armed(row.id) ? "Confirm" : "Delete" }}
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

    <Card title="Add a holiday">
      <div class="grid gap-4 sm:grid-cols-3">
        <Field label="Date" required html-for="new-holiday-date">
          <TextInput id="new-holiday-date" v-model="draft.date" type="date" />
        </Field>
        <Field label="Name" required html-for="new-holiday-name">
          <TextInput id="new-holiday-name" v-model="draft.name" placeholder="Christmas Eve" />
        </Field>
        <Field label="Norm" hint="0:00 for a free day." html-for="new-holiday-norm">
          <DurationInput id="new-holiday-norm" v-model="draft.norm" />
        </Field>
      </div>

      <Notice v-if="addError" class="mt-3" tone="danger" :message="addError" />

      <template #footer>
        <Button :disabled="adding" @click="add">Add holiday</Button>
      </template>
    </Card>
  </div>
</template>

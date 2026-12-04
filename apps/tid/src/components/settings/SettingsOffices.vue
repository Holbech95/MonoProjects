<script setup lang="ts">
import { reactive, ref } from "vue";

import { MAX_KM, type Office } from "@monoprojects/tid-schema";
import {
  Button,
  Card,
  Checkbox,
  EmptyState,
  Field,
  Notice,
  NumberInput,
  Select,
  Table,
  TableCell,
  TableHeader,
  TableRow,
  TextInput,
} from "@monoprojects/ui";

import { useRowFeedback } from "../../composables/useRowFeedback";
import { useDatabaseStore, type OfficeInput } from "../../stores/db";

interface OfficeRow {
  id: string;
  name: string;
  kind: Office["kind"];
  distance: number | null;
  travelRelevant: boolean;
  active: boolean;
}

const store = useDatabaseStore();
const database = store.database!;

const kindOptions = [
  { value: "home", label: "Home" },
  { value: "primary", label: "Primary" },
  { value: "head", label: "Head office" },
  { value: "secondary", label: "Secondary" },
];

const rows = ref<OfficeRow[]>(
  database.offices.map((office) => ({
    id: office.id,
    name: office.name,
    kind: office.kind,
    distance: office.distanceFromHomeKm,
    travelRelevant: office.travelRelevant,
    active: office.active,
  })),
);

const { feedback, report, attempt, armed, arm } = useRowFeedback();

function toInput(row: OfficeRow): OfficeInput {
  return {
    name: row.name.trim(),
    kind: row.kind,
    distanceFromHomeKm: row.distance,
    travelRelevant: row.travelRelevant,
    active: row.active,
  };
}

async function save(row: OfficeRow) {
  if (!row.name.trim()) {
    report(row.id, "danger", "An office needs a name.");
    return;
  }

  await attempt(row.id, () => store.updateOffice(row.id, toInput(row)));
}

async function remove(row: OfficeRow) {
  if (!arm(row.id)) return;

  if (await attempt(row.id, () => store.deleteOffice(row.id), "Deleted.")) {
    rows.value = rows.value.filter((existing) => existing.id !== row.id);
  }
}

const draft = reactive<OfficeInput>({
  name: "",
  kind: "secondary",
  distanceFromHomeKm: null,
  travelRelevant: false,
  active: true,
});
const addError = ref("");
const adding = ref(false);

async function add() {
  if (!draft.name.trim()) {
    addError.value = "An office needs a name.";
    return;
  }

  adding.value = true;

  try {
    const created = await store.createOffice({ ...draft, name: draft.name.trim() });

    rows.value.push({
      id: created.id,
      name: created.name,
      kind: created.kind,
      distance: created.distanceFromHomeKm,
      travelRelevant: created.travelRelevant,
      active: created.active,
    });

    draft.name = "";
    draft.kind = "secondary";
    draft.distanceFromHomeKm = null;
    draft.travelRelevant = false;
    draft.active = true;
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
    <Card title="Offices">
      <EmptyState
        v-if="rows.length === 0"
        title="No offices"
        description="Add the places you work — home, the primary office, a client site."
      />

      <Table v-else>
        <thead>
          <tr>
            <TableHeader>Name</TableHeader>
            <TableHeader>Kind</TableHeader>
            <TableHeader numeric>Distance (km)</TableHeader>
            <TableHeader>Travel relevant</TableHeader>
            <TableHeader>Active</TableHeader>
            <TableHeader><span class="sr-only">Actions</span></TableHeader>
          </tr>
        </thead>
        <tbody>
          <template v-for="row in rows" :key="row.id">
            <TableRow>
              <TableCell>
                <TextInput v-model="row.name" :aria-label="`Name of ${row.name || 'office'}`" />
              </TableCell>
              <TableCell>
                <Select
                  v-model="row.kind"
                  :options="kindOptions"
                  :aria-label="`Kind of ${row.name || 'office'}`"
                />
              </TableCell>
              <TableCell numeric>
                <NumberInput
                  v-model="row.distance"
                  :min="0"
                  :max="MAX_KM"
                  :step="0.5"
                  :aria-label="`Distance from home for ${row.name || 'office'}`"
                />
              </TableCell>
              <TableCell>
                <Checkbox
                  v-model="row.travelRelevant"
                  :label="`Travel relevant for ${row.name || 'office'}`"
                />
              </TableCell>
              <TableCell>
                <Checkbox v-model="row.active" :label="`Active for ${row.name || 'office'}`" />
              </TableCell>
              <TableCell>
                <div class="flex justify-end gap-1">
                  <Button size="sm" @click="save(row)">Save</Button>
                  <Button size="sm" variant="danger" @click="remove(row)">
                    {{ armed(row.id) ? "Confirm" : "Delete" }}
                  </Button>
                </div>
              </TableCell>
            </TableRow>
            <TableRow v-if="feedback[row.id]">
              <TableCell :colspan="6">
                <Notice
                  :tone="feedback[row.id]?.tone ?? 'neutral'"
                  :message="feedback[row.id]?.message ?? ''"
                />
              </TableCell>
            </TableRow>
          </template>
        </tbody>
      </Table>

      <p class="mt-3 text-xs text-[var(--ui-muted)]">
        Deleting an office that live entries use is refused — deactivate it instead. The head office
        is the travel-relevant one by convention.
      </p>
    </Card>

    <Card title="Add an office">
      <div class="grid gap-4 sm:grid-cols-2">
        <Field label="Name" required html-for="new-office-name">
          <TextInput id="new-office-name" v-model="draft.name" placeholder="Client site" />
        </Field>
        <Field label="Kind" html-for="new-office-kind">
          <Select id="new-office-kind" v-model="draft.kind" :options="kindOptions" />
        </Field>
        <Field
          label="Distance from home (km)"
          hint="Prices km on drove trips."
          html-for="new-office-distance"
        >
          <NumberInput
            id="new-office-distance"
            v-model="draft.distanceFromHomeKm"
            :min="0"
            :max="MAX_KM"
            :step="0.5"
          />
        </Field>
        <div class="flex items-end gap-6">
          <Checkbox v-model="draft.travelRelevant" label="Travel relevant" />
          <Checkbox v-model="draft.active" label="Active" />
        </div>
      </div>

      <Notice v-if="addError" tone="danger" :message="addError" class="mt-3" />

      <template #footer>
        <Button :disabled="adding" @click="add">Add office</Button>
      </template>
    </Card>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from "vue";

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
import { t } from "../../i18n";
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

const kindOptions = computed(() => [
  { value: "home", label: t("offices.kind.home") },
  { value: "primary", label: t("offices.kind.primary") },
  { value: "head", label: t("offices.kind.head") },
  { value: "secondary", label: t("offices.kind.secondary") },
]);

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

const fallbackName = computed(() => t("offices.fallbackName"));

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
    report(row.id, "danger", t("offices.nameRequired"));
    return;
  }

  await attempt(row.id, () => store.updateOffice(row.id, toInput(row)), t("common.saved"));
}

async function remove(row: OfficeRow) {
  if (!arm(row.id)) return;

  if (await attempt(row.id, () => store.deleteOffice(row.id), t("common.deleted"))) {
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
    addError.value = t("offices.nameRequired");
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
    <Card :title="t('offices.card')">
      <EmptyState
        v-if="rows.length === 0"
        :title="t('offices.emptyTitle')"
        :description="t('offices.emptyBody')"
      />

      <Table v-else>
        <thead>
          <tr>
            <TableHeader>{{ t("common.name") }}</TableHeader>
            <TableHeader>{{ t("offices.kind") }}</TableHeader>
            <TableHeader numeric>{{ t("offices.distance") }}</TableHeader>
            <TableHeader>{{ t("offices.travelRelevant") }}</TableHeader>
            <TableHeader>{{ t("common.active") }}</TableHeader>
            <TableHeader><span class="sr-only">{{ t("common.actions") }}</span></TableHeader>
          </tr>
        </thead>
        <tbody>
          <template v-for="row in rows" :key="row.id">
            <TableRow>
              <TableCell>
                <TextInput
                  v-model="row.name"
                  :aria-label="t('offices.nameAria', { name: row.name || fallbackName })"
                />
              </TableCell>
              <TableCell>
                <Select
                  v-model="row.kind"
                  :options="kindOptions"
                  :aria-label="t('offices.kindAria', { name: row.name || fallbackName })"
                />
              </TableCell>
              <TableCell numeric>
                <NumberInput
                  v-model="row.distance"
                  :min="0"
                  :max="MAX_KM"
                  :step="0.5"
                  :aria-label="t('offices.distanceAria', { name: row.name || fallbackName })"
                />
              </TableCell>
              <TableCell>
                <Checkbox
                  v-model="row.travelRelevant"
                  :label="t('offices.travelAria', { name: row.name || fallbackName })"
                />
              </TableCell>
              <TableCell>
                <Checkbox
                  v-model="row.active"
                  :label="t('offices.activeAria', { name: row.name || fallbackName })"
                />
              </TableCell>
              <TableCell>
                <div class="flex justify-end gap-1">
                  <Button size="sm" @click="save(row)">{{ t("common.save") }}</Button>
                  <Button size="sm" variant="danger" @click="remove(row)">
                    {{ armed(row.id) ? t("common.confirm") : t("common.delete") }}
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

      <p class="mt-3 text-xs text-[var(--ui-muted)]">{{ t("offices.deleteHint") }}</p>
    </Card>

    <Card :title="t('offices.addCard')">
      <div class="grid gap-4 sm:grid-cols-2">
        <Field :label="t('common.name')" required html-for="new-office-name">
          <TextInput
            id="new-office-name"
            v-model="draft.name"
            :placeholder="t('offices.namePlaceholder')"
          />
        </Field>
        <Field :label="t('offices.kind')" html-for="new-office-kind">
          <Select id="new-office-kind" v-model="draft.kind" :options="kindOptions" />
        </Field>
        <Field
          :label="t('offices.distance')"
          :hint="t('offices.distanceHint')"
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
          <Checkbox v-model="draft.travelRelevant" :label="t('offices.travelRelevant')" />
          <Checkbox v-model="draft.active" :label="t('common.active')" />
        </div>
      </div>

      <Notice v-if="addError" tone="danger" :message="addError" class="mt-3" />

      <template #footer>
        <Button :disabled="adding" @click="add">{{ t("offices.add") }}</Button>
      </template>
    </Card>
  </div>
</template>

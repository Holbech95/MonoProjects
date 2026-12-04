<script setup lang="ts">
import { computed, reactive, ref } from "vue";

import {
  Button,
  Card,
  Checkbox,
  ColourInput,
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
import { useDatabaseStore, type ProjectInput } from "../../stores/db";

interface ProjectRow {
  id: string;
  number: string;
  name: string;
  colour: string;
  active: boolean;
}

const store = useDatabaseStore();
const database = store.database!;

const rows = ref<ProjectRow[]>(
  database.projects.map((project) => ({
    id: project.id,
    number: project.number,
    name: project.name,
    colour: project.colour,
    active: project.active,
  })),
);

const sorted = computed(() =>
  [...rows.value].sort((a, b) => a.number.localeCompare(b.number, undefined, { numeric: true })),
);

const { feedback, report, attempt, armed, arm } = useRowFeedback();

const fallbackNumber = computed(() => t("projects.fallbackNumber"));

function numberProblem(row: ProjectRow): string {
  const number = row.number.trim();

  if (!number) return t("projects.numberRequired");

  const clash = rows.value.find((other) => other.id !== row.id && other.number.trim() === number);

  return clash ? t("projects.duplicate", { number }) : "";
}

function toInput(row: ProjectRow): ProjectInput {
  return {
    number: row.number.trim(),
    name: row.name.trim(),
    colour: row.colour,
    active: row.active,
  };
}

async function save(row: ProjectRow) {
  const problem = numberProblem(row);

  if (problem) {
    report(row.id, "danger", problem);
    return;
  }

  await attempt(row.id, () => store.updateProject(row.id, toInput(row)), t("common.saved"));
}

async function remove(row: ProjectRow) {
  if (!arm(row.id)) return;

  if (await attempt(row.id, () => store.deleteProject(row.id), t("common.deleted"))) {
    rows.value = rows.value.filter((existing) => existing.id !== row.id);
  }
}

const draft = reactive<ProjectInput>({ number: "", name: "", colour: "#0f766e", active: true });
const addError = ref("");
const adding = ref(false);

const draftProblem = computed(() => {
  const number = draft.number.trim();

  if (!number) return t("projects.numberRequired");
  if (rows.value.some((row) => row.number.trim() === number)) {
    return t("projects.duplicate", { number });
  }

  return "";
});

async function add() {
  if (draftProblem.value) {
    addError.value = draftProblem.value;
    return;
  }

  adding.value = true;

  try {
    const created = await store.createProject({
      number: draft.number.trim(),
      name: draft.name.trim(),
      colour: draft.colour,
      active: draft.active,
    });

    rows.value.push({
      id: created.id,
      number: created.number,
      name: created.name,
      colour: created.colour,
      active: created.active,
    });

    draft.number = "";
    draft.name = "";
    draft.colour = "#0f766e";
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
    <Card :title="t('projects.card')">
      <EmptyState
        v-if="rows.length === 0"
        :title="t('projects.emptyTitle')"
        :description="t('projects.emptyBody')"
      />

      <Table v-else>
        <thead>
          <tr>
            <TableHeader>{{ t("common.number") }}</TableHeader>
            <TableHeader>{{ t("common.name") }}</TableHeader>
            <TableHeader>{{ t("common.colour") }}</TableHeader>
            <TableHeader>{{ t("common.active") }}</TableHeader>
            <TableHeader><span class="sr-only">{{ t("common.actions") }}</span></TableHeader>
          </tr>
        </thead>
        <tbody>
          <template v-for="row in sorted" :key="row.id">
            <TableRow>
              <TableCell>
                <TextInput
                  v-model="row.number"
                  :invalid="Boolean(numberProblem(row))"
                  :aria-label="t('projects.numberAria', { number: row.number || fallbackNumber })"
                />
                <p
                  v-if="numberProblem(row)"
                  class="mt-1 text-xs text-[var(--ui-danger)]"
                  role="alert"
                >
                  {{ numberProblem(row) }}
                </p>
              </TableCell>
              <TableCell>
                <TextInput
                  v-model="row.name"
                  :placeholder="t('common.optional')"
                  :aria-label="t('projects.nameAria', { number: row.number || fallbackNumber })"
                />
              </TableCell>
              <TableCell>
                <div class="min-w-44">
                  <ColourInput
                    v-model="row.colour"
                    :aria-label="t('projects.colourAria', { number: row.number || fallbackNumber })"
                  />
                </div>
              </TableCell>
              <TableCell>
                <Checkbox
                  v-model="row.active"
                  :label="t('projects.activeAria', { number: row.number || fallbackNumber })"
                />
              </TableCell>
              <TableCell>
                <div class="flex justify-end gap-1">
                  <Button size="sm" :disabled="Boolean(numberProblem(row))" @click="save(row)">
                    {{ t("common.save") }}
                  </Button>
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

      <p class="mt-3 text-xs text-[var(--ui-muted)]">{{ t("projects.deleteHint") }}</p>
    </Card>

    <Card :title="t('projects.addCard')">
      <div class="grid gap-4 sm:grid-cols-3">
        <Field :label="t('common.number')" required html-for="new-project-number">
          <TextInput id="new-project-number" v-model="draft.number" placeholder="2412" />
        </Field>
        <Field
          :label="t('common.name')"
          :hint="`${t('common.optional')}.`"
          html-for="new-project-name"
        >
          <TextInput id="new-project-name" v-model="draft.name" />
        </Field>
        <Field :label="t('common.colour')" html-for="new-project-colour">
          <ColourInput id="new-project-colour" v-model="draft.colour" />
        </Field>
      </div>

      <Notice v-if="addError" tone="danger" :message="addError" class="mt-3" />

      <template #footer>
        <div class="flex items-center gap-3">
          <Button :disabled="adding" @click="add">{{ t("projects.add") }}</Button>
          <Checkbox v-model="draft.active" :label="t('common.active')" />
        </div>
      </template>
    </Card>
  </div>
</template>

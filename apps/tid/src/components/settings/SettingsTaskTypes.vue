<script setup lang="ts">
import { computed, reactive, ref } from "vue";

import {
  Button,
  Card,
  Checkbox,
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
import { useDatabaseStore, type TaskTypeInput } from "../../stores/db";

interface TaskTypeRow {
  id: string;
  name: string;
  active: boolean;
}

const store = useDatabaseStore();
const database = store.database!;

const rows = ref<TaskTypeRow[]>(
  database.taskTypes.map((taskType) => ({
    id: taskType.id,
    name: taskType.name,
    active: taskType.active,
  })),
);

const { feedback, report, attempt, armed, arm } = useRowFeedback();

const fallbackName = computed(() => t("taskTypes.fallbackName"));

async function save(row: TaskTypeRow) {
  if (!row.name.trim()) {
    report(row.id, "danger", t("taskTypes.nameRequired"));
    return;
  }

  await attempt(
    row.id,
    () => store.updateTaskType(row.id, { name: row.name.trim(), active: row.active }),
    t("common.saved"),
  );
}

async function remove(row: TaskTypeRow) {
  if (!arm(row.id)) return;

  if (await attempt(row.id, () => store.deleteTaskType(row.id), t("common.deleted"))) {
    rows.value = rows.value.filter((existing) => existing.id !== row.id);
  }
}
const draft = reactive<TaskTypeInput>({ name: "", active: true });
const addError = ref("");
const adding = ref(false);

async function add() {
  if (!draft.name.trim()) {
    addError.value = t("taskTypes.nameRequired");
    return;
  }

  adding.value = true;

  try {
    const created = await store.createTaskType({ ...draft, name: draft.name.trim() });

    rows.value.push({ id: created.id, name: created.name, active: created.active });

    draft.name = "";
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
    <Card :title="t('taskTypes.card')">
      <EmptyState
        v-if="rows.length === 0"
        :title="t('taskTypes.emptyTitle')"
        :description="t('taskTypes.emptyBody')"
      />

      <Table v-else>
        <thead>
          <tr>
            <TableHeader>{{ t("common.name") }}</TableHeader>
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
                  :aria-label="t('taskTypes.nameAria', { name: row.name || fallbackName })"
                />
              </TableCell>
              <TableCell>
                <Checkbox
                  v-model="row.active"
                  :label="t('taskTypes.activeAria', { name: row.name || fallbackName })"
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
              <TableCell :colspan="3">
                <Notice
                  :tone="feedback[row.id]?.tone ?? 'neutral'"
                  :message="feedback[row.id]?.message ?? ''"
                />
              </TableCell>
            </TableRow>
          </template>
        </tbody>
      </Table>

      <p class="mt-3 text-xs text-[var(--ui-muted)]">{{ t("taskTypes.deleteHint") }}</p>
    </Card>

    <Card :title="t('taskTypes.addCard')">
      <div class="flex flex-wrap items-end gap-4">
        <Field :label="t('common.name')" required html-for="new-task-name" class="min-w-48">
          <TextInput
            id="new-task-name"
            v-model="draft.name"
            :placeholder="t('taskTypes.namePlaceholder')"
          />
        </Field>
        <Checkbox v-model="draft.active" :label="t('common.active')" />
      </div>

      <Notice v-if="addError" tone="danger" :message="addError" class="mt-3" />

      <template #footer>
        <Button :disabled="adding" @click="add">{{ t("taskTypes.add") }}</Button>
      </template>
    </Card>
  </div>
</template>

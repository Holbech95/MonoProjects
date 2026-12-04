<script setup lang="ts">
import { reactive, ref } from "vue";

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

async function save(row: TaskTypeRow) {
  if (!row.name.trim()) {
    report(row.id, "danger", "A task type needs a name.");
    return;
  }

  await attempt(row.id, () =>
    store.updateTaskType(row.id, { name: row.name.trim(), active: row.active }),
  );
}

async function remove(row: TaskTypeRow) {
  if (!arm(row.id)) return;

  if (await attempt(row.id, () => store.deleteTaskType(row.id), "Deleted.")) {
    rows.value = rows.value.filter((existing) => existing.id !== row.id);
  }
}
const draft = reactive<TaskTypeInput>({ name: "", active: true });
const addError = ref("");
const adding = ref(false);

async function add() {
  if (!draft.name.trim()) {
    addError.value = "A task type needs a name.";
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
    <Card title="Task types">
      <EmptyState
        v-if="rows.length === 0"
        title="No task types"
        description="Optional labels for what a segment was — development, meeting, support."
      />

      <Table v-else>
        <thead>
          <tr>
            <TableHeader>Name</TableHeader>
            <TableHeader>Active</TableHeader>
            <TableHeader><span class="sr-only">Actions</span></TableHeader>
          </tr>
        </thead>
        <tbody>
          <template v-for="row in rows" :key="row.id">
            <TableRow>
              <TableCell>
                <TextInput v-model="row.name" :aria-label="`Name of ${row.name || 'task type'}`" />
              </TableCell>
              <TableCell>
                <Checkbox v-model="row.active" :label="`Active for ${row.name || 'task type'}`" />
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

      <p class="mt-3 text-xs text-[var(--ui-muted)]">
        A task type a live entry uses cannot be deleted — deactivate it instead.
      </p>
    </Card>

    <Card title="Add a task type">
      <div class="flex flex-wrap items-end gap-4">
        <Field label="Name" required html-for="new-task-name" class="min-w-48">
          <TextInput id="new-task-name" v-model="draft.name" placeholder="Development" />
        </Field>
        <Checkbox v-model="draft.active" label="Active" />
      </div>

      <Notice v-if="addError" tone="danger" :message="addError" class="mt-3" />

      <template #footer>
        <Button :disabled="adding" @click="add">Add task type</Button>
      </template>
    </Card>
  </div>
</template>

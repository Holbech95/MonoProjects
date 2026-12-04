<script setup lang="ts">
import { computed, ref } from "vue";

import { Button, Card, Field, Notice, Select } from "@monoprojects/ui";

import { useWriteStatus } from "../../composables/useWriteStatus";
import { useDatabaseStore } from "../../stores/db";

const store = useDatabaseStore();
const database = store.database!;
const settings = computed(() => store.database!.settings);

const NONE = "__none__";

const locale = ref(settings.value.locale);
const defaultOfficeId = ref(settings.value.defaultOfficeId ?? NONE);
const defaultProjectId = ref(settings.value.defaultProjectId ?? NONE);
const defaultTaskTypeId = ref(settings.value.defaultTaskTypeId ?? NONE);

const { message, tone, run } = useWriteStatus();

const localeOptions = [
  { value: "en", label: "English" },
  { value: "da", label: "Dansk" },
];

const officeOptions = computed(() => [
  { value: NONE, label: "None" },
  ...database.offices.map((office) => ({
    value: office.id,
    label: office.active ? office.name : `${office.name} (inactive)`,
  })),
]);

const projectOptions = computed(() => [
  { value: NONE, label: "None" },
  ...database.projects
    .slice()
    .sort((a, b) => a.number.localeCompare(b.number, undefined, { numeric: true }))
    .map((project) => ({
      value: project.id,
      label: `${project.number}${project.name ? ` · ${project.name}` : ""}${
        project.active ? "" : " (inactive)"
      }`,
    })),
]);

const taskTypeOptions = computed(() => [
  { value: NONE, label: "None" },
  ...database.taskTypes.map((taskType) => ({
    value: taskType.id,
    label: taskType.active ? taskType.name : `${taskType.name} (inactive)`,
  })),
]);

function idOrNull(value: string): string | null {
  return value === NONE ? null : value;
}

async function save() {
  await run(
    () =>
      store.saveSettings({
        locale: locale.value,
        defaultOfficeId: idOrNull(defaultOfficeId.value),
        defaultProjectId: idOrNull(defaultProjectId.value),
        defaultTaskTypeId: idOrNull(defaultTaskTypeId.value),
      }),
    "General settings saved.",
  );
}
</script>

<template>
  <Card title="General">
    <div class="grid gap-4 sm:grid-cols-2">
      <Field
        label="Language"
        hint="Danish strings arrive in M5; the choice is stored now."
        html-for="settings-locale"
      >
        <Select id="settings-locale" v-model="locale" :options="localeOptions" />
      </Field>

      <Field
        label="Default office"
        hint="Pre-filled when a new segment is added."
        html-for="settings-default-office"
      >
        <Select id="settings-default-office" v-model="defaultOfficeId" :options="officeOptions" />
      </Field>

      <Field
        label="Default project"
        hint="Inherited by the next segment; optional."
        html-for="settings-default-project"
      >
        <Select
          id="settings-default-project"
          v-model="defaultProjectId"
          :options="projectOptions"
        />
      </Field>

      <Field
        label="Default task type"
        hint="Optional — a segment can have no task type."
        html-for="settings-default-task"
      >
        <Select id="settings-default-task" v-model="defaultTaskTypeId" :options="taskTypeOptions" />
      </Field>
    </div>

    <template #footer>
      <div class="flex flex-wrap items-center gap-3">
        <Button @click="save">Save general</Button>
        <Notice v-if="message" :tone="tone" :message="message" />
      </div>
    </template>
  </Card>
</template>

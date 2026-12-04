<script setup lang="ts">
import { computed, ref } from "vue";

import { Button, Card, Field, Notice, Select } from "@monoprojects/ui";

import { useLocale } from "../../composables/useLocale";
import { useWriteStatus } from "../../composables/useWriteStatus";
import type { Locale } from "../../i18n";
import { t } from "../../i18n";
import { useDatabaseStore } from "../../stores/db";

const store = useDatabaseStore();
const database = store.database!;
const settings = computed(() => store.database!.settings);

const NONE = "__none__";

const { locale, switchTo } = useLocale();
const defaultOfficeId = ref(settings.value.defaultOfficeId ?? NONE);
const defaultProjectId = ref(settings.value.defaultProjectId ?? NONE);
const defaultTaskTypeId = ref(settings.value.defaultTaskTypeId ?? NONE);

const { message, tone, run } = useWriteStatus();

const localeOptions = computed(() => [
  { value: "en", label: t("language.en") },
  { value: "da", label: t("language.da") },
]);

const inactive = computed(() => t("general.inactive"));

const officeOptions = computed(() => [
  { value: NONE, label: t("common.none") },
  ...database.offices.map((office) => ({
    value: office.id,
    label: office.active ? office.name : `${office.name}${inactive.value}`,
  })),
]);

const projectOptions = computed(() => [
  { value: NONE, label: t("common.none") },
  ...database.projects
    .slice()
    .sort((a, b) => a.number.localeCompare(b.number, undefined, { numeric: true }))
    .map((project) => ({
      value: project.id,
      label: `${project.number}${project.name ? ` · ${project.name}` : ""}${
        project.active ? "" : inactive.value
      }`,
    })),
]);

const taskTypeOptions = computed(() => [
  { value: NONE, label: t("common.none") },
  ...database.taskTypes.map((taskType) => ({
    value: taskType.id,
    label: taskType.active ? taskType.name : `${taskType.name}${inactive.value}`,
  })),
]);

function idOrNull(value: string): string | null {
  return value === NONE ? null : value;
}

/** The language takes effect at once; the rest of the card is saved on click. */
function pickLocale(value: string | null): void {
  if (value === "en" || value === "da") void switchTo(value as Locale);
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
    t("general.saved"),
  );
}
</script>

<template>
  <Card :title="t('general.card')">
    <div class="grid gap-4 sm:grid-cols-2">
      <Field
        :label="t('general.language')"
        :hint="t('general.languageHint')"
        html-for="settings-locale"
      >
        <Select
          id="settings-locale"
          :model-value="locale"
          :options="localeOptions"
          @update:model-value="pickLocale"
        />
      </Field>

      <Field
        :label="t('general.defaultOffice')"
        :hint="t('general.defaultOfficeHint')"
        html-for="settings-default-office"
      >
        <Select id="settings-default-office" v-model="defaultOfficeId" :options="officeOptions" />
      </Field>

      <Field
        :label="t('general.defaultProject')"
        :hint="t('general.defaultProjectHint')"
        html-for="settings-default-project"
      >
        <Select
          id="settings-default-project"
          v-model="defaultProjectId"
          :options="projectOptions"
        />
      </Field>

      <Field
        :label="t('general.defaultTask')"
        :hint="t('general.defaultTaskHint')"
        html-for="settings-default-task"
      >
        <Select id="settings-default-task" v-model="defaultTaskTypeId" :options="taskTypeOptions" />
      </Field>
    </div>

    <template #footer>
      <div class="flex flex-wrap items-center gap-3">
        <Button @click="save">{{ t("general.save") }}</Button>
        <Notice v-if="message" :tone="tone" :message="message" />
      </div>
    </template>
  </Card>
</template>

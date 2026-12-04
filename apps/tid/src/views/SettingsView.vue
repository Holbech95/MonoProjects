<script setup lang="ts">
import { computed, ref } from "vue";

import { EmptyState, Notice, Tabs } from "@monoprojects/ui";

import SettingsFlex from "../components/settings/SettingsFlex.vue";
import SettingsGeneral from "../components/settings/SettingsGeneral.vue";
import SettingsHolidays from "../components/settings/SettingsHolidays.vue";
import SettingsNorms from "../components/settings/SettingsNorms.vue";
import SettingsOffices from "../components/settings/SettingsOffices.vue";
import SettingsProjects from "../components/settings/SettingsProjects.vue";
import SettingsTaskTypes from "../components/settings/SettingsTaskTypes.vue";
import SettingsVacation from "../components/settings/SettingsVacation.vue";
import { useDatabaseStore } from "../stores/db";

const store = useDatabaseStore();

const tab = ref("general");
const tabs = [
  { value: "general", label: "General" },
  { value: "offices", label: "Offices" },
  { value: "projects", label: "Projects" },
  { value: "taskTypes", label: "Task types" },
  { value: "norms", label: "Norms & break" },
  { value: "flex", label: "Flex" },
  { value: "vacation", label: "Vacation" },
  { value: "holidays", label: "Holidays" },
];

const ready = computed(() => store.loaded && store.database !== null);
</script>

<template>
  <section class="flex flex-col gap-6">
    <header>
      <h1 class="text-2xl font-semibold tracking-tight">Settings</h1>
      <p class="mt-1 text-sm text-[var(--ui-muted)]">
        Catalogues, effective-dated norms and vacation rules. Every write is validated and logged.
      </p>
    </header>

    <Notice v-if="store.error" tone="danger" :message="store.error" />

    <EmptyState
      v-else-if="!ready"
      title="Loading settings"
      description="Reading settings, catalogues and holidays through /api/db."
    />

    <Tabs v-else v-model="tab" :tabs="tabs" aria-label="Settings sections">
      <template #general><SettingsGeneral /></template>
      <template #offices><SettingsOffices /></template>
      <template #projects><SettingsProjects /></template>
      <template #taskTypes><SettingsTaskTypes /></template>
      <template #norms><SettingsNorms /></template>
      <template #flex><SettingsFlex /></template>
      <template #vacation><SettingsVacation /></template>
      <template #holidays><SettingsHolidays /></template>
    </Tabs>
  </section>
</template>

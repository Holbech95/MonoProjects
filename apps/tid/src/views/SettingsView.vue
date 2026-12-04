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
import { t } from "../i18n";
import { useDatabaseStore } from "../stores/db";

const store = useDatabaseStore();

const tab = ref("general");
const tabs = computed(() => [
  { value: "general", label: t("settings.tab.general") },
  { value: "offices", label: t("settings.tab.offices") },
  { value: "projects", label: t("settings.tab.projects") },
  { value: "taskTypes", label: t("settings.tab.taskTypes") },
  { value: "norms", label: t("settings.tab.norms") },
  { value: "flex", label: t("settings.tab.flex") },
  { value: "vacation", label: t("settings.tab.vacation") },
  { value: "holidays", label: t("settings.tab.holidays") },
]);

const ready = computed(() => store.loaded && store.database !== null);
</script>

<template>
  <section class="flex flex-col gap-6">
    <header>
      <h1 class="text-2xl font-semibold tracking-tight">{{ t("settings.title") }}</h1>
      <p class="mt-1 text-sm text-[var(--ui-muted)]">{{ t("settings.subtitle") }}</p>
    </header>

    <Notice v-if="store.error" tone="danger" :message="store.error" />

    <EmptyState
      v-else-if="!ready"
      :title="t('settings.loadingTitle')"
      :description="t('settings.loadingBody')"
    />

    <Tabs v-else v-model="tab" :tabs="tabs" :aria-label="t('settings.sections')">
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

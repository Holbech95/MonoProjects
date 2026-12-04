<script setup lang="ts">
import { computed } from "vue";
import { useRoute } from "vue-router";

import { t } from "../i18n";

const route = useRoute();
const title = computed(() =>
  t("week.title", { week: String(route.params.week), year: String(route.params.year) }),
);
</script>

<template>
  <section class="flex flex-col gap-2">
    <h1 class="text-2xl font-semibold tracking-tight">{{ title }}</h1>
    <p class="text-sm text-[var(--ui-muted)]">{{ t("week.body") }}</p>
  </section>
</template>

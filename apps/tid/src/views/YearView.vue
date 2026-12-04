<script setup lang="ts">
import { computed } from "vue";
import { useRoute } from "vue-router";

const route = useRoute();
const heading = computed(() => `Year ${route.params.year}`);
</script>

<template>
  <section class="flex flex-col gap-2">
    <h1 class="text-2xl font-semibold tracking-tight">{{ heading }}</h1>
    <p class="text-sm text-[var(--ui-muted)]">Month totals, vacation and km arrive in ticket 04.</p>
  </section>
</template>

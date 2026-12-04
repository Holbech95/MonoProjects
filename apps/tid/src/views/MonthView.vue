<script setup lang="ts">
import { computed } from "vue";
import { useRoute } from "vue-router";

const route = useRoute();
const heading = computed(() => `Month ${route.params.year}-${route.params.month}`);
</script>

<template>
  <section class="flex flex-col gap-2">
    <h1 class="text-2xl font-semibold tracking-tight">{{ heading }}</h1>
    <p class="text-sm text-[var(--ui-muted)]">The month grid arrives in ticket 03.</p>
  </section>
</template>

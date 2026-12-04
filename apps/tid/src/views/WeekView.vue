<script setup lang="ts">
import { computed } from "vue";
import { useRoute } from "vue-router";

const route = useRoute();
const heading = computed(() => `Week ${route.params.week}, ${route.params.year}`);
</script>

<template>
  <section class="flex flex-col gap-2">
    <h1 class="text-2xl font-semibold tracking-tight">{{ heading }}</h1>
    <p class="text-sm text-[var(--ui-muted)]">
      The week view is the month grid filtered to one ISO week.
    </p>
  </section>
</template>

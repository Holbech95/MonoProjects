<script setup lang="ts">
withDefaults(
  defineProps<{
    title: string;
    description?: string;
  }>(),
  { description: "" },
);
</script>

<template>
  <div
    class="flex flex-col items-center gap-2 rounded-[var(--ui-radius)] border border-dashed border-[var(--ui-border)] bg-[var(--ui-surface)] px-6 py-10 text-center"
  >
    <slot name="icon" />
    <p class="text-sm font-semibold text-[var(--ui-fg)]">{{ title }}</p>
    <p v-if="description" class="max-w-sm text-sm text-[var(--ui-muted)]">{{ description }}</p>
    <div v-if="$slots.default" class="mt-2">
      <slot />
    </div>
  </div>
</template>

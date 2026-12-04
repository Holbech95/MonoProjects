<script setup lang="ts">
withDefaults(
  defineProps<{
    title?: string;
    padded?: boolean;
  }>(),
  { title: "", padded: true },
);
</script>

<template>
  <section
    class="rounded-[var(--ui-radius)] border border-[var(--ui-border)] bg-[var(--ui-surface)] text-[var(--ui-fg)]"
    :class="padded ? 'p-4' : ''"
  >
    <header v-if="title || $slots.header" class="mb-3 flex items-center justify-between gap-2">
      <h2 v-if="title" class="text-sm font-semibold tracking-tight">{{ title }}</h2>
      <slot name="header" />
    </header>
    <slot />
    <footer v-if="$slots.footer" class="mt-4 border-t border-[var(--ui-border)] pt-3">
      <slot name="footer" />
    </footer>
  </section>
</template>

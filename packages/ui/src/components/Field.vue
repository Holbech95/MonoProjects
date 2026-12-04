<script setup lang="ts">
withDefaults(
  defineProps<{
    label?: string;
    hint?: string;
    error?: string | null;
    htmlFor?: string;
    required?: boolean;
  }>(),
  { label: "", hint: "", error: null, htmlFor: undefined, required: false },
);
</script>

<template>
  <div class="flex flex-col gap-1">
    <label v-if="label" :for="htmlFor" class="text-sm font-medium text-[var(--ui-fg)]">
      {{ label }}
      <span v-if="required" class="text-[var(--ui-danger)]" aria-hidden="true">*</span>
    </label>
    <slot />
    <p v-if="error" class="text-xs text-[var(--ui-danger)]" role="alert">{{ error }}</p>
    <p v-else-if="hint" class="text-xs text-[var(--ui-muted)]">{{ hint }}</p>
  </div>
</template>

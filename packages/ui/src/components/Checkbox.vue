<script setup lang="ts">
import { CheckboxIndicator, CheckboxRoot } from "reka-ui";
import { useId } from "vue";

const model = defineModel<boolean>({ default: false });

withDefaults(
  defineProps<{
    id?: string;
    label?: string;
    disabled?: boolean;
    /** For a checkbox whose label is the column header, not visible text. */
    ariaLabel?: string;
  }>(),
  { id: undefined, label: "", disabled: false, ariaLabel: undefined },
);

const fallbackId = useId();
</script>

<template>
  <div class="flex items-center gap-2">
    <CheckboxRoot
      :id="id ?? fallbackId"
      v-model="model"
      :disabled="disabled"
      :aria-label="ariaLabel"
      class="flex h-4 w-4 shrink-0 items-center justify-center rounded-[calc(var(--ui-radius)*0.5)] border border-[var(--ui-border)] bg-[var(--ui-surface)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ui-accent)] data-[state=checked]:border-[var(--ui-accent)] data-[state=checked]:bg-[var(--ui-accent)] disabled:cursor-not-allowed disabled:opacity-50"
    >
      <CheckboxIndicator class="text-[var(--ui-accent-fg)]">
        <svg width="10" height="10" viewBox="0 0 12 12" aria-hidden="true">
          <path d="M2 6l3 3 5-6" fill="none" stroke="currentColor" stroke-width="2" />
        </svg>
      </CheckboxIndicator>
    </CheckboxRoot>
    <label v-if="label" :for="id ?? fallbackId" class="text-sm text-[var(--ui-fg)]">
      {{ label }}
    </label>
  </div>
</template>

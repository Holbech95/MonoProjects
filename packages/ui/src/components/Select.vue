<script setup lang="ts">
import {
  SelectContent,
  SelectIcon,
  SelectItem,
  SelectItemIndicator,
  SelectItemText,
  SelectPortal,
  SelectRoot,
  SelectTrigger,
  SelectViewport,
} from "reka-ui";
import { computed } from "vue";

const model = defineModel<string | null>({ default: null });

const props = withDefaults(
  defineProps<{
    options: { value: string; label: string }[];
    id?: string;
    name?: string;
    placeholder?: string;
    disabled?: boolean;
  }>(),
  { id: undefined, name: undefined, placeholder: "Select…", disabled: false },
);

// Reka's SelectValue reads the label off mounted items, which only exist while
// the menu is open, so the trigger label is resolved from `options` instead.
const selectedLabel = computed(
  () => props.options.find((option) => option.value === model.value)?.label ?? props.placeholder,
);
</script>

<template>
  <SelectRoot v-model="model" :disabled="disabled" :name="name">
    <SelectTrigger
      :id="id"
      class="flex h-10 w-full items-center justify-between gap-2 rounded-[var(--ui-radius)] border border-[var(--ui-border)] bg-[var(--ui-surface)] px-3 text-left text-sm text-[var(--ui-fg)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ui-accent)] disabled:cursor-not-allowed disabled:opacity-60"
    >
      <span :class="model === null ? 'text-[var(--ui-muted)]' : ''">{{ selectedLabel }}</span>
      <SelectIcon class="text-[var(--ui-muted)]">
        <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
          <path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.5" />
        </svg>
      </SelectIcon>
    </SelectTrigger>
    <SelectPortal>
      <SelectContent
        position="popper"
        :side-offset="4"
        class="z-50 min-w-[var(--reka-select-trigger-width)] rounded-[var(--ui-radius)] border border-[var(--ui-border)] bg-[var(--ui-surface)] shadow-lg"
      >
        <SelectViewport class="p-1">
          <SelectItem
            v-for="option in options"
            :key="option.value"
            :value="option.value"
            class="flex cursor-pointer items-center justify-between gap-2 rounded-[calc(var(--ui-radius)*0.75)] px-2 py-1.5 text-sm text-[var(--ui-fg)] outline-none data-[highlighted]:bg-[var(--ui-bg)] data-[state=checked]:font-medium"
          >
            <SelectItemText>{{ option.label }}</SelectItemText>
            <SelectItemIndicator class="text-[var(--ui-accent)]">
              <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                <path d="M2 6l3 3 5-6" fill="none" stroke="currentColor" stroke-width="1.5" />
              </svg>
            </SelectItemIndicator>
          </SelectItem>
        </SelectViewport>
      </SelectContent>
    </SelectPortal>
  </SelectRoot>
</template>

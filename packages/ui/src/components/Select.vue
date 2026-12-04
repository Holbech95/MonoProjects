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
import { computed, ref } from "vue";

const model = defineModel<string | null>({ default: null });

const props = withDefaults(
  defineProps<{
    options: { value: string; label: string }[];
    id?: string;
    name?: string;
    placeholder?: string;
    disabled?: boolean;
    dense?: boolean;
    /** Adds a last row that emits `create` instead of choosing an option. */
    createLabel?: string;
    /** The trigger has no visible label in a dense cell; this names it. */
    ariaLabel?: string;
  }>(),
  {
    id: undefined,
    name: undefined,
    placeholder: "Select…",
    disabled: false,
    dense: false,
    createLabel: undefined,
    ariaLabel: undefined,
  },
);

const emit = defineEmits<{ create: [] }>();

const open = ref(false);

// Reka's SelectValue reads the label off mounted items, which only exist while
// the menu is open, so the trigger label is resolved from `options` instead.
const selectedLabel = computed(
  () => props.options.find((option) => option.value === model.value)?.label ?? props.placeholder,
);

/**
 * Reka reserves `""` for "cleared", so the create row cannot be a plain button
 * inside the listbox (the roving focus would never reach it). It is a real
 * `SelectItem` with an internal value that is intercepted before it can reach
 * the model.
 */
const CREATE = "__ui_select_create__";

function pick(value: string | null) {
  if (value === CREATE) {
    open.value = false;
    emit("create");
    return;
  }

  model.value = value;
}
</script>

<template>
  <SelectRoot
    :model-value="model"
    v-model:open="open"
    :disabled="disabled"
    :name="name"
    @update:model-value="pick"
  >
    <SelectTrigger
      :id="id"
      :aria-label="ariaLabel"
      class="flex w-full items-center justify-between gap-2 rounded-[var(--ui-radius)] border border-[var(--ui-border)] bg-[var(--ui-surface)] text-left text-sm text-[var(--ui-fg)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ui-accent)] disabled:cursor-not-allowed disabled:opacity-60"
      :class="dense ? 'h-8 px-1.5' : 'h-10 px-3'"
    >
      <span class="truncate" :class="model === null ? 'text-[var(--ui-muted)]' : ''">
        {{ selectedLabel }}
      </span>
      <SelectIcon class="shrink-0 text-[var(--ui-muted)]">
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
          <SelectItem
            v-if="createLabel"
            :value="CREATE"
            class="mt-1 flex cursor-pointer items-center gap-1 rounded-[calc(var(--ui-radius)*0.75)] border-t border-[var(--ui-border)] px-2 pt-2 pb-1 text-left text-sm font-medium text-[var(--ui-accent)] outline-none hover:underline data-[highlighted]:bg-[var(--ui-bg)]"
          >
            <span aria-hidden="true">＋</span>{{ createLabel }}
          </SelectItem>
        </SelectViewport>
      </SelectContent>
    </SelectPortal>
  </SelectRoot>
</template>

<script setup lang="ts">
import { computed } from "vue";

const model = defineModel<number | null>({ default: null });

const props = withDefaults(
  defineProps<{
    id?: string;
    name?: string;
    min?: number;
    max?: number;
    step?: number;
    placeholder?: string;
    disabled?: boolean;
    invalid?: boolean;
    /** A compact field for a table cell. */
    dense?: boolean;
  }>(),
  {
    id: undefined,
    name: undefined,
    min: undefined,
    max: undefined,
    step: 1,
    placeholder: "",
    disabled: false,
    invalid: false,
    dense: false,
  },
);

const classes = computed(() => [
  "w-full rounded-[var(--ui-radius)] border bg-[var(--ui-surface)] text-sm text-[var(--ui-fg)] placeholder:text-[var(--ui-muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ui-accent)] disabled:cursor-not-allowed disabled:opacity-60",
  props.dense ? "h-8 px-1.5" : "h-10 px-3",
  props.invalid ? "border-[var(--ui-danger)]" : "border-[var(--ui-border)]",
]);

function onInput(event: Event) {
  const raw = (event.target as HTMLInputElement).value;
  model.value = raw === "" ? null : Number(raw);
}
</script>

<template>
  <input
    :id="id"
    :name="name"
    type="number"
    inputmode="decimal"
    :value="model ?? ''"
    :min="min"
    :max="max"
    :step="step"
    :placeholder="placeholder"
    :disabled="disabled"
    :aria-invalid="invalid || undefined"
    :class="classes"
    @input="onInput"
  />
</template>

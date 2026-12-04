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
  },
);

const classes = computed(() => [
  "h-10 w-full rounded-[var(--ui-radius)] border bg-[var(--ui-surface)] px-3 text-sm text-[var(--ui-fg)] placeholder:text-[var(--ui-muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ui-accent)] disabled:cursor-not-allowed disabled:opacity-60",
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
    inputmode="numeric"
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

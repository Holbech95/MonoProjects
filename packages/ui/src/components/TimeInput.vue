<script setup lang="ts">
import { computed } from "vue";

const model = defineModel<string | null>({ default: null });

const props = withDefaults(
  defineProps<{
    id?: string;
    name?: string;
    disabled?: boolean;
    invalid?: boolean;
    /** Fits a table cell: shorter, tighter padding, same behaviour. */
    dense?: boolean;
  }>(),
  { id: undefined, name: undefined, disabled: false, invalid: false, dense: false },
);

const classes = computed(() => [
  "w-full rounded-[var(--ui-radius)] border bg-[var(--ui-surface)] text-sm text-[var(--ui-fg)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ui-accent)] disabled:cursor-not-allowed disabled:opacity-60",
  props.dense ? "h-8 px-1.5" : "h-10 px-3",
  props.invalid ? "border-[var(--ui-danger)]" : "border-[var(--ui-border)]",
]);

function onChange(event: Event) {
  const raw = (event.target as HTMLInputElement).value;
  model.value = raw === "" ? null : raw;
}
</script>

<template>
  <input
    :id="id"
    :name="name"
    type="time"
    step="60"
    :value="model ?? ''"
    :disabled="disabled"
    :aria-invalid="invalid || undefined"
    :class="classes"
    @change="onChange"
    @input="onChange"
  />
</template>

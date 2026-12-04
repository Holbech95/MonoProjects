<script setup lang="ts">
import { computed } from "vue";

const model = defineModel<string>({ default: "" });

const props = withDefaults(
  defineProps<{
    id?: string;
    name?: string;
    type?: string;
    placeholder?: string;
    autocomplete?: string;
    disabled?: boolean;
    invalid?: boolean;
    dense?: boolean;
  }>(),
  {
    id: undefined,
    name: undefined,
    type: "text",
    placeholder: "",
    autocomplete: undefined,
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
</script>

<template>
  <input
    :id="id"
    v-model="model"
    :name="name"
    :type="type"
    :placeholder="placeholder"
    :autocomplete="autocomplete"
    :disabled="disabled"
    :aria-invalid="invalid || undefined"
    :class="classes"
  />
</template>

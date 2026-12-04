<script setup lang="ts">
import { computed } from "vue";

const props = withDefaults(
  defineProps<{
    label: string;
    variant?: "ghost" | "secondary";
    size?: "sm" | "md";
    type?: "button" | "submit" | "reset";
    disabled?: boolean;
  }>(),
  { variant: "ghost", size: "md", type: "button", disabled: false },
);

const base =
  "inline-flex items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ui-accent)] disabled:cursor-not-allowed disabled:opacity-50";

const variants = {
  ghost: "text-[var(--ui-muted)] hover:bg-[var(--ui-bg)] hover:text-[var(--ui-fg)]",
  secondary:
    "border border-[var(--ui-border)] bg-[var(--ui-surface)] text-[var(--ui-fg)] hover:bg-[var(--ui-bg)]",
} as const;

const sizes = {
  sm: "h-7 w-7 rounded-[calc(var(--ui-radius)*0.625)]",
  md: "h-9 w-9 rounded-[var(--ui-radius)]",
} as const;

const classes = computed(() => [base, variants[props.variant], sizes[props.size]]);
</script>

<template>
  <button :type="type" :aria-label="label" :title="label" :disabled="disabled" :class="classes">
    <slot />
  </button>
</template>

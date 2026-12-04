<script setup lang="ts">
import { computed } from "vue";

const props = withDefaults(
  defineProps<{
    variant?: "primary" | "secondary" | "ghost" | "danger";
    size?: "sm" | "md";
    type?: "button" | "submit" | "reset";
    disabled?: boolean;
    block?: boolean;
  }>(),
  { variant: "primary", size: "md", type: "button", disabled: false, block: false },
);

const base =
  "inline-flex items-center justify-center gap-2 font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ui-accent)] disabled:cursor-not-allowed disabled:opacity-50";

const variants = {
  primary: "bg-[var(--ui-accent)] text-[var(--ui-accent-fg)] hover:opacity-90",
  secondary:
    "border border-[var(--ui-border)] bg-[var(--ui-surface)] text-[var(--ui-fg)] hover:bg-[var(--ui-bg)]",
  ghost: "text-[var(--ui-fg)] hover:bg-[var(--ui-bg)]",
  danger:
    "border border-[var(--ui-danger)] bg-transparent text-[var(--ui-danger)] hover:bg-[var(--ui-bg)]",
} as const;

const sizes = {
  sm: "h-8 rounded-[calc(var(--ui-radius)*0.75)] px-3 text-sm",
  md: "h-10 rounded-[var(--ui-radius)] px-4 text-sm",
} as const;

const classes = computed(() => [
  base,
  variants[props.variant],
  sizes[props.size],
  props.block ? "w-full" : "",
]);
</script>

<template>
  <button :type="type" :disabled="disabled" :class="classes">
    <slot />
  </button>
</template>

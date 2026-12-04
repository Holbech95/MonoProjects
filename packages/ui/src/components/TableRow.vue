<script setup lang="ts">
import { computed } from "vue";

const props = withDefaults(
  defineProps<{
    /** `summary` is a subtotal line, `muted` a weekend or holiday. */
    variant?: "default" | "summary" | "muted";
  }>(),
  { variant: "default" },
);

const variants = {
  default: "hover:bg-[var(--ui-bg)]",
  summary: "bg-[var(--ui-bg)] font-medium",
  muted: "text-[var(--ui-muted)]",
} as const;

const classes = computed(() => [
  "border-b border-[var(--ui-border)] last:border-b-0",
  variants[props.variant],
]);
</script>

<template>
  <tr :class="classes">
    <slot />
  </tr>
</template>

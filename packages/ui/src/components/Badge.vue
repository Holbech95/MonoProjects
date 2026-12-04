<script setup lang="ts">
import { computed } from "vue";

const props = withDefaults(
  defineProps<{
    tone?: "neutral" | "accent" | "success" | "warning" | "danger";
  }>(),
  { tone: "neutral" },
);

const variants = {
  neutral: "border-[var(--ui-border)] text-[var(--ui-muted)]",
  accent: "border-[var(--ui-accent)] text-[var(--ui-accent)]",
  success: "border-[var(--ui-success)] text-[var(--ui-success)]",
  warning: "border-[var(--ui-warning)] text-[var(--ui-warning)]",
  danger: "border-[var(--ui-danger)] text-[var(--ui-danger)]",
} as const;

const classes = computed(() => [
  "inline-flex items-center gap-1 rounded-full border bg-[var(--ui-bg)] px-2 py-0.5 text-xs font-medium uppercase tracking-wide",
  variants[props.tone],
]);
</script>

<template>
  <span :class="classes"><slot /></span>
</template>

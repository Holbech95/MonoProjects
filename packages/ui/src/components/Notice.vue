<script setup lang="ts">
import { computed } from "vue";

const props = withDefaults(
  defineProps<{
    tone?: "neutral" | "success" | "warning" | "danger";
    message?: string;
  }>(),
  { tone: "neutral", message: "" },
);

const variants = {
  neutral: "border-[var(--ui-border)] text-[var(--ui-muted)]",
  success: "border-[var(--ui-success)] text-[var(--ui-success)]",
  warning: "border-[var(--ui-warning)] text-[var(--ui-warning)]",
  danger: "border-[var(--ui-danger)] text-[var(--ui-danger)]",
} as const;

const classes = computed(() => [
  "rounded-[var(--ui-radius)] border bg-[var(--ui-surface)] px-3 py-2 text-sm",
  variants[props.tone],
]);
</script>

<template>
  <div :class="classes" :role="tone === 'danger' ? 'alert' : 'status'">
    <slot>{{ message }}</slot>
  </div>
</template>

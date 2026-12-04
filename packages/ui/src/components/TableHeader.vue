<script setup lang="ts">
withDefaults(
  defineProps<{
    scope?: "col" | "row";
    numeric?: boolean;
    colspan?: number;
  }>(),
  { scope: "col", numeric: false, colspan: undefined },
);
</script>

<template>
  <th
    :scope="scope"
    :colspan="colspan"
    class="border-b border-[var(--ui-border)] bg-[var(--ui-bg)] px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-[var(--ui-muted)]"
    :class="numeric ? 'text-right' : ''"
  >
    <slot />
  </th>
</template>

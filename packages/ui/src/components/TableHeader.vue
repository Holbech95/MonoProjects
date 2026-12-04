<script setup lang="ts">
withDefaults(
  defineProps<{
    scope?: "col" | "row";
    numeric?: boolean;
    colspan?: number;
    dense?: boolean;
  }>(),
  { scope: "col", numeric: false, colspan: undefined, dense: false },
);
</script>

<template>
  <th
    :scope="scope"
    :colspan="colspan"
    class="border-b border-[var(--ui-border)] bg-[var(--ui-bg)] text-left text-xs font-semibold uppercase tracking-wide text-[var(--ui-muted)]"
    :class="[dense ? 'px-2 py-1' : 'px-3 py-2', numeric ? 'text-right' : '']"
  >
    <slot />
  </th>
</template>

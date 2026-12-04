<script setup lang="ts">
withDefaults(
  defineProps<{
    numeric?: boolean;
    colspan?: number;
  }>(),
  { numeric: false, colspan: undefined },
);
</script>

<template>
  <td
    :colspan="colspan"
    class="px-3 py-2 align-top"
    :class="numeric ? 'text-right tabular-nums' : ''"
  >
    <slot />
  </td>
</template>

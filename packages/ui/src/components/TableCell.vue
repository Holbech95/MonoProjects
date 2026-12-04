<script setup lang="ts">
withDefaults(
  defineProps<{
    numeric?: boolean;
    colspan?: number;
    dense?: boolean;
  }>(),
  { numeric: false, colspan: undefined, dense: false },
);
</script>

<template>
  <td
    :colspan="colspan"
    class="align-top"
    :class="[dense ? 'px-2 py-1' : 'px-3 py-2', numeric ? 'text-right tabular-nums' : '']"
  >
    <slot />
  </td>
</template>

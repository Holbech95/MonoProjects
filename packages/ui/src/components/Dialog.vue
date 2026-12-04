<script setup lang="ts">
import {
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle,
} from "reka-ui";

const open = defineModel<boolean>("open", { default: false });

withDefaults(
  defineProps<{
    title: string;
    description?: string;
    closeLabel?: string;
  }>(),
  { description: "", closeLabel: "Close" },
);
</script>

<template>
  <DialogRoot v-model:open="open">
    <DialogPortal>
      <DialogOverlay class="fixed inset-0 z-40 bg-[var(--ui-fg)] opacity-30" />
      <DialogContent
        class="fixed left-1/2 top-1/2 z-50 w-[min(28rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-[var(--ui-radius)] border border-[var(--ui-border)] bg-[var(--ui-surface)] p-5 text-[var(--ui-fg)] shadow-xl focus:outline-none"
      >
        <DialogTitle class="text-base font-semibold">{{ title }}</DialogTitle>
        <DialogDescription v-if="description" class="mt-1 text-sm text-[var(--ui-muted)]">
          {{ description }}
        </DialogDescription>
        <div class="mt-4">
          <slot />
        </div>
        <div class="mt-5 flex justify-end gap-2">
          <slot name="footer">
            <DialogClose
              class="inline-flex h-9 items-center rounded-[var(--ui-radius)] border border-[var(--ui-border)] bg-[var(--ui-surface)] px-3 text-sm font-medium hover:bg-[var(--ui-bg)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ui-accent)]"
            >
              {{ closeLabel }}
            </DialogClose>
          </slot>
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>

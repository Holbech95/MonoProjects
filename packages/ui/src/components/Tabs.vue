<script setup lang="ts">
import { TabsContent, TabsList, TabsRoot, TabsTrigger } from "reka-ui";

const model = defineModel<string>({ required: true });

withDefaults(
  defineProps<{
    tabs: { value: string; label: string }[];
    ariaLabel?: string;
  }>(),
  { ariaLabel: "Tabs" },
);
</script>

<template>
  <TabsRoot v-model="model" class="flex flex-col gap-4">
    <TabsList :aria-label="ariaLabel" class="flex gap-1 border-b border-[var(--ui-border)]">
      <TabsTrigger
        v-for="tab in tabs"
        :key="tab.value"
        :value="tab.value"
        class="-mb-px border-b-2 border-transparent px-3 py-2 text-sm font-medium text-[var(--ui-muted)] hover:text-[var(--ui-fg)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ui-accent)] data-[state=active]:border-[var(--ui-accent)] data-[state=active]:text-[var(--ui-fg)]"
      >
        {{ tab.label }}
      </TabsTrigger>
    </TabsList>
    <TabsContent
      v-for="tab in tabs"
      :key="tab.value"
      :value="tab.value"
      class="focus-visible:outline-none"
    >
      <slot :name="tab.value" />
    </TabsContent>
  </TabsRoot>
</template>

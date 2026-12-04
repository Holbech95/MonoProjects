<script setup lang="ts">
import { computed, onMounted } from "vue";
import { RouterLink, RouterView, useRoute } from "vue-router";

import { Badge, Button } from "@monoprojects/ui";

import { useDatabaseStore } from "./stores/db";
import { colourMode, cycleColourMode } from "./theme";

const store = useDatabaseStore();
const route = useRoute();

const now = new Date();
const monthLink = `/month/${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, "0")}`;
const yearLink = `/year/${now.getFullYear()}`;

const isMock = computed(() => store.mode === "mock");
// The month grid is thirteen columns wide; the other screens stay a column.
const wide = computed(() => route.meta.wide === true);
const modeLabel = computed(
  () => ({ system: "System", light: "Light", dark: "Dark" })[colourMode.value],
);

const links = [
  { to: "/", label: "Home" },
  { to: monthLink, label: "Month" },
  { to: yearLink, label: "Year" },
  { to: "/vacation", label: "Vacation" },
  { to: "/flex", label: "Flex" },
  { to: "/skat", label: "SKAT" },
  { to: "/settings", label: "Settings" },
];

onMounted(() => {
  void store.load();
});
</script>

<template>
  <div class="min-h-screen">
    <header
      class="border-b border-[var(--ui-border)] bg-[var(--ui-surface)]"
      :class="isMock ? 'border-t-4 border-t-[var(--ui-warning)]' : ''"
    >
      <div class="mx-auto flex max-w-5xl flex-wrap items-center gap-4 px-6 py-3">
        <RouterLink to="/" class="text-lg font-bold tracking-tight text-[var(--ui-fg)]">
          tid
        </RouterLink>
        <Badge v-if="isMock" tone="warning">Mock data</Badge>
        <nav aria-label="Main navigation" class="flex flex-wrap gap-1">
          <RouterLink
            v-for="link in links"
            :key="link.to"
            :to="link.to"
            class="rounded-[var(--ui-radius)] px-3 py-2 text-sm font-medium text-[var(--ui-muted)] hover:bg-[var(--ui-bg)] hover:text-[var(--ui-fg)]"
            active-class="bg-[var(--ui-bg)] text-[var(--ui-fg)]"
          >
            {{ link.label }}
          </RouterLink>
        </nav>
        <div class="ml-auto">
          <Button variant="secondary" size="sm" @click="cycleColourMode()">
            {{ modeLabel }}
          </Button>
        </div>
      </div>
    </header>
    <main class="mx-auto px-6 py-8" :class="wide ? 'max-w-[1600px]' : 'max-w-5xl'">
      <RouterView />
    </main>
  </div>
</template>

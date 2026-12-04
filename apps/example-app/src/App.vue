<script setup lang="ts">
import { computed } from "vue";
import { RouterLink, RouterView } from "vue-router";

import { Button } from "@monoprojects/ui";

import { colourMode, cycleColourMode } from "./theme";

const LABELS = { system: "System", light: "Light", dark: "Dark" } as const;
const modeLabel = computed(() => LABELS[colourMode.value]);
</script>

<template>
  <div class="min-h-screen px-6 py-12 text-[var(--ui-fg)]">
    <div class="mx-auto max-w-4xl">
      <header class="mb-10 flex flex-wrap items-center justify-between gap-4">
        <RouterLink class="text-lg font-bold tracking-tight" to="/">MonoProjects</RouterLink>
        <div class="flex items-center gap-3">
          <nav aria-label="Main navigation" class="flex gap-1">
            <RouterLink
              class="rounded-[var(--ui-radius)] px-3 py-2 text-sm font-medium text-[var(--ui-muted)] hover:bg-[var(--ui-surface)] hover:text-[var(--ui-fg)]"
              to="/"
            >
              Home
            </RouterLink>
            <RouterLink
              class="rounded-[var(--ui-radius)] px-3 py-2 text-sm font-medium text-[var(--ui-muted)] hover:bg-[var(--ui-surface)] hover:text-[var(--ui-fg)]"
              to="/about"
            >
              About
            </RouterLink>
          </nav>
          <Button variant="secondary" size="sm" @click="cycleColourMode()">
            {{ modeLabel }}
          </Button>
        </div>
      </header>
      <main>
        <RouterView />
      </main>
    </div>
  </div>
</template>

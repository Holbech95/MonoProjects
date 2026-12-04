<script setup lang="ts">
import { storeToRefs } from "pinia";

import { createGreeting } from "@monoprojects/example-lib";
import { Button } from "@monoprojects/ui";

import { useCounterStore } from "../stores/counter";

const counter = useCounterStore();
const { count, doubled } = storeToRefs(counter);
const greeting = createGreeting("Ada");
</script>

<template>
  <section
    class="mx-auto max-w-2xl rounded-2xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-8 shadow-sm"
  >
    <p class="text-sm font-semibold uppercase tracking-[0.2em] text-[var(--ui-accent)]">
      Vue 3 · Vite+
    </p>
    <h1 class="mt-3 text-4xl font-bold tracking-tight">A monorepo starter</h1>
    <p class="mt-4 text-lg leading-8 text-[var(--ui-muted)]">
      {{ greeting.message }} Tailwind styles the app, Reka UI provides unstyled accessible
      primitives, and shared TypeScript utilities live in a workspace package. The button below
      comes from <code>@monoprojects/ui</code>, documented in Storybook.
    </p>
    <div class="mt-8 flex items-center gap-4">
      <Button @click="counter.increment()">Count: {{ count }}</Button>
      <span class="text-sm text-[var(--ui-muted)]">Doubled: {{ doubled }}</span>
    </div>
  </section>
</template>

<script setup lang="ts">
import { storeToRefs } from "pinia";
import { createGreeting } from "@monoprojects/example-lib";
import { useCounterStore } from "../stores/counter";

const counter = useCounterStore();
const { count, doubled } = storeToRefs(counter);
const greeting = createGreeting("Ada");
</script>

<template>
  <section class="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
    <p class="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-700">Vue 3 · Vite+</p>
    <h1 class="mt-3 text-4xl font-bold tracking-tight text-slate-950">A monorepo starter</h1>
    <p class="mt-4 text-lg leading-8 text-slate-600">
      {{ greeting.message }} Tailwind styles the app, Reka UI provides unstyled accessible
      primitives, and shared TypeScript utilities live in a workspace package.
    </p>
    <div class="mt-8 flex items-center gap-4">
      <button
        class="rounded-lg bg-emerald-700 px-4 py-2 font-semibold text-white transition hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
        type="button"
        @click="counter.increment()"
      >
        Count: {{ count }}
      </button>
      <span class="text-sm text-slate-600">Doubled: {{ doubled }}</span>
    </div>
  </section>
</template>

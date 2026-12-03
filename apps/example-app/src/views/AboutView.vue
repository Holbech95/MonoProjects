<script setup lang="ts">
import { createGreeting } from "@monoprojects/example-lib";

const greeting = createGreeting("Vue developer");
</script>

<template>
  <section class="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
    <p class="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-700">
      About this starter
    </p>
    <h1 class="mt-3 text-4xl font-bold tracking-tight text-slate-950">
      Small pieces, one workspace
    </h1>
    <p class="mt-4 text-lg leading-8 text-slate-600">
      {{ greeting.message }} The app uses Vue Router for navigation, Pinia for state, Tailwind CSS
      for styling, and Reka UI for unstyled accessible components.
    </p>
    <p class="mt-4 text-slate-600">
      The shared package is framework-independent TypeScript, so any workspace app can use it.
    </p>
  </section>
</template>

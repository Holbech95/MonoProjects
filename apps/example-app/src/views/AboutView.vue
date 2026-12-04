<script setup lang="ts">
import { createGreeting } from "@monoprojects/example-lib";

const greeting = createGreeting("Vue developer");
</script>

<template>
  <section
    class="mx-auto max-w-2xl rounded-2xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-8 shadow-sm"
  >
    <p class="text-sm font-semibold uppercase tracking-[0.2em] text-[var(--ui-accent)]">
      About this starter
    </p>
    <h1 class="mt-3 text-4xl font-bold tracking-tight">Small pieces, one workspace</h1>
    <p class="mt-4 text-lg leading-8 text-[var(--ui-muted)]">
      {{ greeting.message }} The app uses Vue Router for navigation, Pinia for state, Tailwind CSS
      for styling, and Reka UI for unstyled accessible components.
    </p>
    <p class="mt-4 text-[var(--ui-muted)]">
      The shared package is framework-independent TypeScript, so any workspace app can use it.
      Interface components come from <code>@monoprojects/ui</code>, which owns both light and dark
      tokens.
    </p>
  </section>
</template>

<script setup lang="ts">
import { RouterLink, RouterView } from "vue-router";
</script>

<template>
  <div class="min-h-screen bg-slate-50 px-6 py-12 text-slate-900">
    <div class="mx-auto max-w-4xl">
      <header class="mb-10 flex flex-wrap items-center justify-between gap-4">
        <RouterLink class="text-lg font-bold tracking-tight" to="/">MonoProjects</RouterLink>
        <nav aria-label="Main navigation" class="flex gap-2">
          <RouterLink
            class="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-white hover:text-slate-950"
            to="/"
          >
            Home
          </RouterLink>
          <RouterLink
            class="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-white hover:text-slate-950"
            to="/about"
          >
            About
          </RouterLink>
        </nav>
      </header>
      <main>
        <RouterView />
      </main>
    </div>
  </div>
</template>

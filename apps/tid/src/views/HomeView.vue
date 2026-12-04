<script setup lang="ts">
import { Card, EmptyState } from "@monoprojects/ui";

import { useDatabaseStore } from "../stores/db";

const store = useDatabaseStore();
</script>

<template>
  <section class="flex flex-col gap-6">
    <header>
      <h1 class="text-2xl font-semibold tracking-tight">This vacation year</h1>
      <p class="mt-1 text-sm text-[var(--ui-muted)]">
        The scaffold from ticket 01. Hours, balances and the grid land in later tickets.
      </p>
    </header>

    <p v-if="store.error" class="text-sm text-[var(--ui-danger)]" role="alert">
      {{ store.error }}
    </p>

    <EmptyState
      v-else-if="!store.loaded"
      title="Loading"
      description="Reading the database through /api/db."
    />

    <Card v-else title="Database">
      <dl class="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
        <div>
          <dt class="text-[var(--ui-muted)]">Mode</dt>
          <dd class="font-medium capitalize">{{ store.mode }}</dd>
        </div>
        <div>
          <dt class="text-[var(--ui-muted)]">Schema</dt>
          <dd class="font-medium tabular-nums">{{ store.database?.schemaVersion ?? "—" }}</dd>
        </div>
        <div>
          <dt class="text-[var(--ui-muted)]">Entries</dt>
          <dd class="font-medium tabular-nums">{{ store.database?.entries.length ?? 0 }}</dd>
        </div>
        <div>
          <dt class="text-[var(--ui-muted)]">Offices</dt>
          <dd class="font-medium tabular-nums">{{ store.database?.offices.length ?? 0 }}</dd>
        </div>
      </dl>
    </Card>
  </section>
</template>

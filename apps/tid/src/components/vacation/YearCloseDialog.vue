<script setup lang="ts">
import { formatMinutes, type VacationClosePreview } from "@monoprojects/tid-schema";
import { Button, Dialog, Field, Notice, TextInput } from "@monoprojects/ui";
import { ref, watch } from "vue";

import { formatDate, formatDays } from "../../lib/format";
import { useDatabaseStore } from "../../stores/db";

/**
 * The confirm step of a year close (spec §4 rule 8). The preview is the
 * server's own arithmetic, not the page's, so what you confirm is what will be
 * written; the page never recomputes the carry it is about to ask for.
 */

const open = defineModel<boolean>("open", { default: false });

const props = defineProps<{ yearId: string }>();
const emit = defineEmits<{ closed: [string] }>();

const store = useDatabaseStore();
const preview = ref<VacationClosePreview | null>(null);
const note = ref("");
const error = ref("");
const busy = ref(false);

async function load(): Promise<void> {
  preview.value = null;
  error.value = "";

  try {
    preview.value = await store.closePreview(props.yearId);
  } catch (cause) {
    error.value = (cause as Error).message;
  }
}

async function confirm(): Promise<void> {
  busy.value = true;
  error.value = "";

  try {
    await store.closeVacationYear(props.yearId, note.value);
    emit("closed", props.yearId);
    open.value = false;
  } catch (cause) {
    error.value = (cause as Error).message;
  } finally {
    busy.value = false;
  }
}

watch(
  [open, () => props.yearId],
  () => {
    if (open.value) void load();
  },
  { immediate: true },
);
</script>

<template>
  <Dialog
    v-model:open="open"
    :title="`Close ${yearId}`"
    description="Carries what the cap allows into the next vacation year and records everything else as forfeited. Nothing is deleted."
  >
    <Notice v-if="error" tone="danger" :message="error" />

    <p v-else-if="!preview" class="text-sm text-[var(--ui-muted)]">Reading the ledger…</p>

    <div v-else class="flex flex-col gap-3 text-sm">
      <Notice
        v-if="preview.alreadyClosed"
        tone="warning"
        message="This window is already closed. A second close is refused."
      />

      <dl class="grid grid-cols-2 gap-2">
        <dt class="text-[var(--ui-muted)]">Expiring</dt>
        <dd class="text-right tabular-nums">{{ formatDays(preview.expiringDays) }} d</dd>

        <dt class="text-[var(--ui-muted)]">Statutory left</dt>
        <dd class="text-right tabular-nums">{{ formatDays(preview.statutoryLeftoverDays) }} d</dd>

        <dt class="text-[var(--ui-muted)]">Carried into {{ preview.next.id }}</dt>
        <dd class="text-right font-medium tabular-nums">
          {{ formatDays(preview.proposedCarriedDays) }} d
        </dd>

        <dt class="text-[var(--ui-muted)]">Forfeited</dt>
        <dd class="text-right font-medium tabular-nums">
          {{ formatDays(preview.forfeitedDays) }} d
        </dd>

        <dt class="text-[var(--ui-muted)]">Flex carried</dt>
        <dd class="text-right font-medium tabular-nums">
          {{ formatMinutes(preview.flexBalanceMinutes) }}
        </dd>
      </dl>

      <p class="text-xs text-[var(--ui-muted)]">
        The new lot expires on {{ formatDate(preview.next.expiresOn) }}. Forfeited covers special
        and carried leftovers too: neither can follow you into the next window.
      </p>

      <Field label="Note" html-for="close-note" hint="Kept on the close record.">
        <TextInput id="close-note" v-model="note" placeholder="Optional" />
      </Field>
    </div>

    <template #footer>
      <div class="flex justify-end gap-2">
        <Button variant="secondary" @click="open = false">Cancel</Button>
        <Button
          :disabled="busy || !preview || preview.alreadyClosed"
          :variant="preview?.alreadyClosed ? 'secondary' : 'primary'"
          @click="confirm"
        >
          {{ busy ? "Closing…" : "Close the year" }}
        </Button>
      </div>
    </template>
  </Dialog>
</template>

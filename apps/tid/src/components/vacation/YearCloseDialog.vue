<script setup lang="ts">
import { formatMinutes, type ISODate } from "@monoprojects/tid-schema";
import { Button, Dialog, Field, Notice, TextInput } from "@monoprojects/ui";
import { ref, watch } from "vue";

import { formatDate, formatDays } from "../../lib/format";
import { useDatabaseStore } from "../../stores/db";

/**
 * The confirm step of a year close (spec §4 rule 8). The preview is the
 * server's own arithmetic, not the page's, so what you confirm is what will be
 * written; the page never recomputes the carry it is about to ask for.
 */

interface ClosePreview {
  statutoryLeftoverDays: number;
  proposedCarriedDays: number;
  forfeitedDays: number;
  flexBalanceMinutes: number;
  alreadyClosed: boolean;
  next: { id: string; startsOn: ISODate; expiresOn: ISODate };
}

const open = defineModel<boolean>("open", { default: false });

const props = defineProps<{ yearId: string; yearLabel: string }>();
const emit = defineEmits<{ closed: [string] }>();

const store = useDatabaseStore();
const preview = ref<ClosePreview | null>(null);
const note = ref("");
const error = ref("");
const busy = ref(false);

async function load(): Promise<void> {
  preview.value = null;
  error.value = "";

  try {
    const response = await fetch(
      `/api/vacation/close-preview?year=${encodeURIComponent(props.yearId)}`,
    );
    const payload = (await response.json()) as { preview?: ClosePreview; error?: string };

    if (!response.ok || !payload.preview) {
      throw new Error(payload.error ?? `Preview failed with ${response.status}`);
    }

    preview.value = payload.preview;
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
    :title="`Close ${yearLabel}`"
    description="Carries what the cap allows into the next vacation year and records the rest as forfeited. Nothing is deleted."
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
        <dt class="text-[var(--ui-muted)]">Statutory left</dt>
        <dd class="text-right tabular-nums">{{ formatDays(preview.statutoryLeftoverDays) }} d</dd>

        <dt class="text-[var(--ui-muted)]">Carried into {{ preview.next.id }}</dt>
        <dd class="text-right font-medium tabular-nums">
          {{ formatDays(preview.proposedCarriedDays) }} d
        </dd>

        <dt class="text-[var(--ui-muted)]">Forfeited</dt>
        <dd class="text-right tabular-nums">{{ formatDays(preview.forfeitedDays) }} d</dd>

        <dt class="text-[var(--ui-muted)]">Flex carried</dt>
        <dd class="text-right font-medium tabular-nums">
          {{ formatMinutes(preview.flexBalanceMinutes) }}
        </dd>
      </dl>

      <p class="text-xs text-[var(--ui-muted)]">
        The new lot expires on {{ formatDate(preview.next.expiresOn) }}.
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

<script setup lang="ts">
import { formatMinutes, type VacationClosePreview } from "@monoprojects/tid-schema";
import { Button, Dialog, Field, Notice, TextInput } from "@monoprojects/ui";
import { ref, watch } from "vue";

import { t } from "../../i18n";
import { formatDate, formatDaysUnit } from "../../lib/format";
import { useDatabaseStore } from "../../stores/db";

/**
 * The confirm step of a year close (spec §4 rule 8). The preview is the
 * server's own arithmetic, not the page's, so what you confirm is what will be
 * written; the page never recomputes the carry it is about to ask for.
 */

const open = defineModel<boolean>("open", { default: false });

const props = defineProps<{ yearId: string }>();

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
    :title="t('close.year.title', { id: yearId })"
    :description="t('close.description')"
  >
    <Notice v-if="error" tone="danger" :message="error" />

    <p v-else-if="!preview" class="text-sm text-[var(--ui-muted)]">{{ t("close.reading") }}</p>

    <div v-else class="flex flex-col gap-3 text-sm">
      <Notice v-if="preview.alreadyClosed" tone="warning" :message="t('close.alreadyClosed')" />

      <dl class="grid grid-cols-2 gap-2">
        <dt class="text-[var(--ui-muted)]">{{ t("close.expiring") }}</dt>
        <dd class="text-right tabular-nums">{{ formatDaysUnit(preview.expiringDays) }}</dd>

        <dt class="text-[var(--ui-muted)]">{{ t("close.statutoryLeft") }}</dt>
        <dd class="text-right tabular-nums">{{ formatDaysUnit(preview.statutoryLeftoverDays) }}</dd>

        <dt class="text-[var(--ui-muted)]">
          {{ t("close.carriedInto", { id: preview.next.id }) }}
        </dt>
        <dd class="text-right font-medium tabular-nums">
          {{ formatDaysUnit(preview.proposedCarriedDays) }}
        </dd>

        <dt class="text-[var(--ui-muted)]">{{ t("close.forfeited") }}</dt>
        <dd class="text-right font-medium tabular-nums">
          {{ formatDaysUnit(preview.forfeitedDays) }}
        </dd>

        <dt class="text-[var(--ui-muted)]">{{ t("close.flexCarried") }}</dt>
        <dd class="text-right font-medium tabular-nums">
          {{ formatMinutes(preview.flexBalanceMinutes) }}
        </dd>
      </dl>

      <p class="text-xs text-[var(--ui-muted)]">
        {{ t("close.footnote", { date: formatDate(preview.next.expiresOn) }) }}
      </p>

      <Field :label="t('common.note')" html-for="close-note" :hint="t('close.noteHint')">
        <TextInput id="close-note" v-model="note" :placeholder="t('close.notePlaceholder')" />
      </Field>
    </div>

    <template #footer>
      <div class="flex justify-end gap-2">
        <Button variant="secondary" @click="open = false">{{ t("common.cancel") }}</Button>
        <Button
          :disabled="busy || !preview || preview.alreadyClosed"
          :variant="preview?.alreadyClosed ? 'secondary' : 'primary'"
          @click="confirm"
        >
          {{ busy ? t("close.busy") : t("close.confirm") }}
        </Button>
      </div>
    </template>
  </Dialog>
</template>

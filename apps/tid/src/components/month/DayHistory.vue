<script setup lang="ts">
import type {
  AbsenceEntry,
  ChangeRecord,
  Entry,
  EntryInput,
  ISODate,
} from "@monoprojects/tid-schema";
import { Badge, Button, Dialog, EmptyState } from "@monoprojects/ui";
import { onMounted, ref } from "vue";

import { localeTag, t, tKind, type MessageKey } from "../../i18n";
import { toEntryInput } from "../../lib/grid";
import { ApiFailure, useDatabaseStore } from "../../stores/db";

const props = defineProps<{ date: ISODate }>();

const emit = defineEmits<{
  close: [];
  restore: [entry: EntryInput | null];
  restored: [];
}>();

const store = useDatabaseStore();
const records = ref<ChangeRecord[]>([]);
const loading = ref(true);
const error = ref("");

const entryDate = (record: ChangeRecord): ISODate | null => {
  const after = record.after as Partial<Entry> | null;
  const before = record.before as Partial<Entry> | null;
  return after?.date ?? before?.date ?? null;
};

onMounted(async () => {
  await store.load();

  records.value = (store.database?.changeLog ?? []).filter(
    (record) => record.entity === "entry" && entryDate(record) === props.date,
  );
  loading.value = false;
});

function describe(record: ChangeRecord): string {
  const subject = ((record.after ?? record.before) as Partial<Entry> | null) ?? null;
  if (!subject) return t("history.entry");

  if (subject.kind === "work") {
    return t("history.workDay", { count: subject.segments?.length ?? 0 });
  }

  const absence = subject as Partial<AbsenceEntry>;
  return t("history.ofDay", {
    kind: tKind(absence.kind ?? t("history.entry")),
    fraction: absence.fraction ?? 1,
  });
}

function actionLabel(action: ChangeRecord["action"]): string {
  return t(`history.action.${action}` as MessageKey);
}

function stamp(at: string): string {
  return new Intl.DateTimeFormat(localeTag(), {
    dateStyle: "short",
    timeStyle: "medium",
  }).format(new Date(at));
}

async function restore(record: ChangeRecord): Promise<void> {
  const before = record.before as Entry | null;

  // A delete is reversible in place: the row is soft-deleted, so bring the
  // same id back instead of quietly creating a copy of it. When a newer entry
  // has taken the date since, the server refuses that restore — then this
  // version wins by being written over the current one.
  if (record.action === "delete" && before) {
    try {
      await store.restoreEntry(before.id);
      emit("restored");
      emit("close");
      return;
    } catch (cause) {
      // A 409 means a newer entry took the date, so restoring this version has
      // to overwrite it. Any other failure is a real error, not an invitation
      // to write a whole new day.
      if (!(cause instanceof ApiFailure) || cause.status !== 409) {
        error.value = (cause as Error).message;
        return;
      }
    }
  }

  emit("restore", before ? toEntryInput(before) : null);
  emit("close");
}
</script>

<template>
  <Dialog
    :open="true"
    :title="t('history.title', { date })"
    :description="t('history.description')"
    :close-label="t('common.close')"
    @update:open="(open: boolean) => !open && emit('close')"
  >
    <div class="flex max-h-[60vh] flex-col gap-2 overflow-y-auto">
      <p v-if="error" class="text-sm text-[var(--ui-danger)]" role="alert">{{ error }}</p>

      <p v-if="loading" class="text-sm text-[var(--ui-muted)]">{{ t("history.loading") }}</p>

      <EmptyState
        v-else-if="records.length === 0"
        :title="t('history.emptyTitle')"
        :description="t('history.emptyBody')"
      />

      <div
        v-for="record in records"
        :key="record.id"
        class="flex items-center justify-between gap-3 rounded-[var(--ui-radius)] border border-[var(--ui-border)] px-3 py-2"
      >
        <div class="flex min-w-0 flex-col">
          <span class="flex items-center gap-2 text-sm">
            <Badge
              :tone="
                record.action === 'delete'
                  ? 'danger'
                  : record.action === 'create'
                    ? 'success'
                    : 'neutral'
              "
            >
              {{ actionLabel(record.action) }}
            </Badge>
            <span class="truncate">{{ describe(record) }}</span>
          </span>
          <span class="text-xs text-[var(--ui-muted)]">{{ stamp(record.at) }}</span>
        </div>
        <Button size="sm" variant="secondary" @click="restore(record)">
          {{ record.action === "create" ? t("history.undoCreate") : t("history.restore") }}
        </Button>
      </div>
    </div>
  </Dialog>
</template>

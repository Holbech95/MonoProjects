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

const ENTITY_DATE = (record: ChangeRecord): ISODate | null => {
  const after = record.after as Partial<Entry> | null;
  const before = record.before as Partial<Entry> | null;
  return after?.date ?? before?.date ?? null;
};

onMounted(async () => {
  await store.load();

  records.value = (store.database?.changeLog ?? []).filter(
    (record) => record.entity === "entry" && ENTITY_DATE(record) === props.date,
  );
  loading.value = false;
});

function describe(record: ChangeRecord): string {
  const subject = ((record.after ?? record.before) as Partial<Entry> | null) ?? null;
  if (!subject) return "Entry";

  if (subject.kind === "work") {
    const count = subject.segments?.length ?? 0;
    return count === 1 ? "Work day, 1 segment" : `Work day, ${count} segments`;
  }

  const labels: Record<string, string> = {
    vacation: "Vacation",
    special_leave: "Special leave",
    sick: "Sick",
    flex_off: "Flex off",
  };

  const absence = subject as Partial<AbsenceEntry>;
  return `${labels[absence.kind ?? ""] ?? absence.kind} (${absence.fraction ?? 1} of the day)`;
}

function stamp(at: string): string {
  return new Intl.DateTimeFormat("en-GB", {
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
    :title="`History of ${date}`"
    description="Every change the log kept for this day. Restoring writes the day back."
    @update:open="(open: boolean) => !open && emit('close')"
  >
    <div class="flex max-h-[60vh] flex-col gap-2 overflow-y-auto">
      <p v-if="error" class="text-sm text-[var(--ui-danger)]" role="alert">{{ error }}</p>

      <p v-if="loading" class="text-sm text-[var(--ui-muted)]">Reading the change log…</p>

      <EmptyState
        v-else-if="records.length === 0"
        title="No changes yet"
        description="The log is written by the server on every save, so a day that was never edited has nothing to show."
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
              {{ record.action }}
            </Badge>
            <span class="truncate">{{ describe(record) }}</span>
          </span>
          <span class="text-xs text-[var(--ui-muted)]">{{ stamp(record.at) }}</span>
        </div>
        <Button size="sm" variant="secondary" @click="restore(record)">
          {{ record.action === "create" ? "Undo create" : "Restore" }}
        </Button>
      </div>
    </div>
  </Dialog>
</template>

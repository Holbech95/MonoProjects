<script setup lang="ts">
import {
  absenceCreditMinutes,
  type AbsenceKind,
  type BreakRule,
  type EntryInput,
  formatMinutes,
  isoWeek,
  type ISODate,
  type Minutes,
  type WorkEntryInput,
} from "@monoprojects/tid-schema";
import {
  Badge,
  Button,
  Checkbox,
  ColourInput,
  Dialog,
  DurationInput,
  Field,
  IconButton,
  NumberInput,
  Select,
  TableCell,
  TableRow,
  TextInput,
  TimeInput,
} from "@monoprojects/ui";
import { computed, reactive, ref } from "vue";

import {
  addSegment,
  dayWorked,
  type GridColumn,
  type GridDefaults,
  officeOf,
  removeSegment,
  differingSegments,
  segmentWorked,
  shownKm,
  writeCell,
} from "../../lib/grid";
import { formatDay } from "../../lib/format";
import { useDatabaseStore } from "../../stores/db";

const props = defineProps<{
  date: ISODate;
  entry: EntryInput | null;
  norm: Minutes;
  breakRule: BreakRule;
  holidayName: string | null;
  today: ISODate;
  inMonth: boolean;
  mainRow: number;
  expanded: boolean;
  defaults: GridDefaults;
  selection: { row: number; column: number; to: number } | null;
}>();

const emit = defineEmits<{
  edit: [entry: EntryInput | null];
  toggle: [];
  expand: [];
  remove: [];
  history: [];
}>();

const store = useDatabaseStore();

// ── catalogues ─────────────────────────────────────────────
const projectOptions = computed(() =>
  (store.database?.projects ?? [])
    .filter((project) => project.active)
    .map((project) => ({
      value: project.id,
      label: project.name ? `${project.number} · ${project.name}` : project.number,
    }))
    .sort((left, right) => left.label.localeCompare(right.label, undefined, { numeric: true })),
);
const officeOptions = computed(() =>
  (store.database?.offices ?? [])
    .filter((office) => office.active)
    .map((office) => ({ value: office.id, label: office.name })),
);
/**
 * Reka refuses a `SelectItem` whose value is `""` — that string means "cleared"
 * to a Select. So "no task" travels as a sentinel and becomes `null` on write.
 */
const TASK_NONE = "__none__";

const taskOptions = computed(() => [
  { value: TASK_NONE, label: "No task" },
  ...(store.database?.taskTypes ?? [])
    .filter((task) => task.active)
    .map((task) => ({ value: task.id, label: task.name })),
]);

const TYPE_OPTIONS = [
  { value: "work", label: "Work" },
  { value: "vacation", label: "Vacation" },
  { value: "special_leave", label: "Special leave" },
  { value: "sick", label: "Sick" },
  { value: "flex_off", label: "Flex off" },
];

const TRANSPORT_OPTIONS = [
  { value: "none", label: "None" },
  { value: "drove", label: "Drove" },
  { value: "colleague", label: "Colleague" },
  { value: "bike", label: "Bike" },
  { value: "public", label: "Transit" },
  { value: "walk", label: "Walk" },
];

const FRACTION_OPTIONS = [
  { value: "0.25", label: "¼" },
  { value: "0.5", label: "½" },
  { value: "0.75", label: "¾" },
  { value: "1", label: "1" },
];

// ── derived ────────────────────────────────────────────────
const work = computed<WorkEntryInput | null>(() =>
  props.entry?.kind === "work" ? props.entry : null,
);

const absence = computed(() => (props.entry && props.entry.kind !== "work" ? props.entry : null));

const planned = computed(() => props.entry !== null && props.date > props.today);

const dayLabel = computed(() => formatDay(props.date));

const weekNumber = computed(() => isoWeek(props.date).week);

const mainStart = computed(() => work.value?.segments[0]?.start ?? null);
const mainEnd = computed(() => work.value?.segments.at(-1)?.end ?? null);
const worked = computed(() => (work.value ? dayWorked(work.value) : 0));

/** What the Hours column shows: worked minutes, override or not. */
const mainHours = computed(() => {
  const current = work.value;
  if (!current) return 0;

  const minutes = current.segments[0]?.minutes ?? null;
  if (minutes === null) return dayWorked(current);

  return minutes - (current.breakTaken ? current.breakMinutes : 0);
});

const canSplit = computed(() => (work.value?.segments.length ?? 0) < 4);
const showSegments = computed(() => props.expanded && work.value !== null);
const breakTaken = computed(() => work.value?.breakTaken ?? false);
const overridden = computed(() => work.value?.segments[0]?.minutes != null);

// ── cell plumbing ──────────────────────────────────────────
const offices = computed(() => store.database?.offices ?? []);

/** Rule 10: transport exists only where the trip is recorded, and km only when driven. */
function travelOffice(index: number): boolean {
  return officeOf(work.value?.segments[index], offices.value)?.travelRelevant === true;
}

function kmOf(index: number): number | null {
  const segment = work.value?.segments[index];
  return segment ? shownKm(segment, offices.value) : null;
}

function setting(column: GridColumn, value: string | number | null, segment = 0): void {
  emit(
    "edit",
    writeCell(props.entry, segment, column, value, {
      date: props.date,
      norm: props.norm,
      break: props.breakRule,
      defaults: props.defaults,
      offices: offices.value,
    }),
  );
}

function setCell(segment: number, column: GridColumn, value: string | number | null): void {
  setting(column, value, segment);
}

function setType(kind: string | null): void {
  setting("type", kind === "work" ? "work" : ((kind ?? "work") as AbsenceKind));
}

/**
 * Rule 3: `breakTaken: false` excludes the deduction, so the flag alone decides
 * the arithmetic (rule 2 ignores `breakMinutes` when it is false). The stored
 * number is left alone, which is what makes unticking and reticking lossless —
 * zeroing it here is how the deduction used to be lost for good.
 */
function setBreakTaken(taken: boolean): void {
  if (!work.value) return;

  emit("edit", { ...work.value, breakTaken: taken });
}

/**
 * Typing the computed total back in clears the override instead of pinning it.
 * A row with no times keeps a number (0 at worst): `{ start: null, end: null,
 * minutes: null }` is the one shape the server refuses.
 */
function setMainHours(minutes: number | null): void {
  const current = work.value;
  if (!current) return;

  const segment = current.segments[0]!;
  const timed = segment.start !== null && segment.end !== null;
  const breakMinutes = current.breakTaken ? current.breakMinutes : 0;

  // `minutes` is a gross span to rule 2, so a worked number is stored with the
  // break added back — otherwise the cell and the week subtotal disagree.
  //
  // "Typing the computed total clears the override" has to compare against the
  // day as it would be *without* the override: the displayed value already
  // includes it, so comparing with `dayWorked(current)` would clear the number
  // the user just confirmed. An emptied duration-only day stores the break, so
  // its worked total is 0 rather than -break.
  const plain = dayWorked({
    ...current,
    segments: current.segments.map((row, index) => (index === 0 ? { ...row, minutes: null } : row)),
  });

  const override =
    minutes === null || minutes === plain
      ? timed
        ? null
        : breakMinutes
      : Math.min(24 * 60, minutes + breakMinutes);

  const entry = current;

  emit("edit", {
    ...entry,
    segments: entry.segments.map((row, index) =>
      index === 0 ? { ...row, minutes: override } : row,
    ),
  });
}

function setSegmentHours(index: number, minutes: number | null): void {
  const current = work.value;
  if (!current) return;

  const row = current.segments[index]!;
  const timed = row.start !== null && row.end !== null;

  const override =
    minutes === null || minutes === segmentWorked(current, index) ? (timed ? null : 0) : minutes;

  emit("edit", {
    ...current,
    segments: current.segments.map((item, at) =>
      at === index ? { ...item, minutes: override } : item,
    ),
  });
}

/** Splitting opens the sub-rows: a new segment the user cannot see is a bug. */
function split(index: number): void {
  if (!work.value) return;

  emit("edit", addSegment(work.value, index));
  emit("expand");
}

function dropSegment(index: number): void {
  if (!work.value) return;

  const next = removeSegment(work.value, index);
  if (next === null) {
    emit("remove");
    return;
  }

  emit("edit", next);
}

/** `+1`, `+2`… on a day whose other segments differ from the first on `key`. */
function marker(key: "projectId" | "taskTypeId" | "officeId"): string {
  if (!work.value) return "";

  const differing = differingSegments(work.value, key);
  return differing > 0 ? `+${differing}` : "";
}

function isSelected(row: number, column: number): boolean {
  const selection = props.selection;
  if (!selection || selection.column !== column) return false;

  const from = Math.min(selection.row, selection.to);
  const to = Math.max(selection.row, selection.to);

  return row >= from && row <= to;
}

function cellClass(row: number, column: number): string {
  return isSelected(row, column)
    ? "bg-[var(--ui-bg)] outline outline-1 -outline-offset-1 outline-[var(--ui-accent)]"
    : "";
}

// ── inline project creation ────────────────────────────────
const projectDialogOpen = ref(false);
const projectDraft = reactive({ number: "", name: "", colour: "#0f766e" });
const projectError = ref("");
const creatingProject = ref(false);

function openProjectDialog(): void {
  projectDraft.number = "";
  projectDraft.name = "";
  projectDraft.colour = "#0f766e";
  projectError.value = "";
  projectDialogOpen.value = true;
}

async function createProject(): Promise<void> {
  const number = projectDraft.number.trim();

  if (!number) {
    projectError.value = "A project needs a number.";
    return;
  }

  creatingProject.value = true;

  try {
    const project = await store.createProject({
      number,
      name: projectDraft.name.trim(),
      colour: projectDraft.colour,
      active: true,
    });

    setting("project", project.id);
    projectDialogOpen.value = false;
  } catch (error) {
    projectError.value = (error as Error).message;
  } finally {
    creatingProject.value = false;
  }
}
</script>

<template>
  <TableRow :class="[inMonth ? '' : 'text-[var(--ui-muted)]', planned ? 'italic' : '']">
    <TableCell dense :class="cellClass(mainRow, 0)">
      <div class="flex items-center gap-1.5">
        <span class="whitespace-nowrap font-medium">{{ dayLabel }}</span>
        <Badge v-if="planned" tone="accent">planned</Badge>
        <span v-if="holidayName" class="truncate text-xs text-[var(--ui-muted)]">
          {{ holidayName }}
        </span>
      </div>
    </TableCell>

    <TableCell dense numeric>
      <span class="text-xs text-[var(--ui-muted)]">{{ weekNumber }}</span>
    </TableCell>

    <template v-if="absence">
      <TableCell :data-r="mainRow" :data-c="2" dense :class="cellClass(mainRow, 2)">
        <Select
          dense
          :options="FRACTION_OPTIONS"
          :model-value="String(absence.fraction)"
          :aria-label="`Fraction of ${date}`"
          @update:model-value="setting('fraction', Number($event))"
        />
      </TableCell>
      <TableCell :data-r="mainRow" :data-c="3" dense :colspan="2" :class="cellClass(mainRow, 3)">
        <TextInput
          dense
          placeholder="Reason"
          :model-value="absence.reason"
          :aria-label="`Reason for ${date}`"
          @update:model-value="setting('reason', $event)"
        />
      </TableCell>
      <TableCell
        dense
        numeric
        :title="`${absence.kind} · ${absence.fraction} of the day, as recorded`"
      >
        <span class="tabular-nums">{{ formatMinutes(absenceCreditMinutes(absence, norm)) }}</span>
      </TableCell>
      <TableCell :data-r="mainRow" :data-c="6" dense :class="cellClass(mainRow, 6)">
        <Select
          dense
          :options="TYPE_OPTIONS"
          :model-value="absence.kind"
          :aria-label="`Type for ${date}`"
          @update:model-value="setType"
        />
      </TableCell>
      <TableCell dense></TableCell>
      <TableCell dense></TableCell>
      <TableCell dense></TableCell>
      <TableCell dense></TableCell>
      <TableCell :data-r="mainRow" :data-c="11" dense :class="cellClass(mainRow, 11)">
        <TextInput
          dense
          placeholder="Note"
          :model-value="absence.note"
          :aria-label="`Note for ${date}`"
          @update:model-value="setting('note', $event)"
        />
      </TableCell>
    </template>

    <template v-else>
      <TableCell :data-r="mainRow" :data-c="2" dense :class="cellClass(mainRow, 2)">
        <TimeInput
          dense
          :model-value="mainStart"
          :aria-label="`Start on ${date}`"
          @update:model-value="setCell(0, 'start', $event)"
        />
      </TableCell>

      <TableCell :data-r="mainRow" :data-c="3" dense :class="cellClass(mainRow, 3)">
        <TimeInput
          dense
          :model-value="mainEnd"
          :aria-label="`End on ${date}`"
          @update:model-value="setCell(work ? work.segments.length - 1 : 0, 'end', $event)"
        />
      </TableCell>

      <TableCell :data-r="mainRow" :data-c="4" dense :class="cellClass(mainRow, 4)">
        <div class="flex items-center gap-1">
          <Checkbox
            :model-value="breakTaken"
            :disabled="!work"
            :aria-label="`Break taken on ${date}`"
            @update:model-value="setBreakTaken($event)"
          />
          <div class="w-16">
            <DurationInput
              dense
              :model-value="breakTaken && work ? work.breakMinutes : 0"
              :min="0"
              :disabled="!work || !breakTaken"
              :aria-label="`Break minutes on ${date}`"
              @update:model-value="setCell(0, 'break', $event ?? 0)"
            />
          </div>
        </div>
      </TableCell>

      <TableCell :data-r="mainRow" :data-c="5" dense :class="cellClass(mainRow, 5)">
        <div class="flex items-center gap-1">
          <div class="w-20">
            <DurationInput
              v-if="work && work.segments.length === 1"
              dense
              :model-value="mainHours"
              :aria-label="`Hours on ${date}`"
              @update:model-value="setMainHours"
            />
            <span
              v-else
              class="tabular-nums"
              :title="`Sum of ${work?.segments.length ?? 0} segments minus break`"
            >
              {{ formatMinutes(worked) }}
            </span>
          </div>
          <IconButton
            v-if="overridden"
            label="Clear the hours override"
            size="sm"
            @click="setSegmentHours(0, null)"
          >
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
              <path
                d="M2 6a4 4 0 1 0 1.2-2.8M2 2v2.5h2.5"
                fill="none"
                stroke="currentColor"
                stroke-width="1.3"
              />
            </svg>
          </IconButton>
        </div>
      </TableCell>

      <TableCell :data-r="mainRow" :data-c="6" dense :class="cellClass(mainRow, 6)">
        <Select
          dense
          :options="TYPE_OPTIONS"
          :model-value="work ? 'work' : ''"
          placeholder="Empty"
          :aria-label="`Type for ${date}`"
          @update:model-value="setType"
        />
      </TableCell>

      <TableCell :data-r="mainRow" :data-c="7" dense :class="cellClass(mainRow, 7)">
        <div class="flex items-center gap-1">
          <Select
            dense
            :options="projectOptions"
            :model-value="work?.segments[0]?.projectId ?? null"
            placeholder="Project"
            create-label="New project"
            :aria-label="`Project for ${date}`"
            @update:model-value="setCell(0, 'project', $event)"
            @create="openProjectDialog"
          />
          <span
            v-if="marker('projectId')"
            class="shrink-0 text-xs text-[var(--ui-muted)]"
            :title="`${marker('projectId')} more segment(s) on another project`"
            >{{ marker("projectId") }}</span
          >
        </div>
      </TableCell>

      <TableCell :data-r="mainRow" :data-c="8" dense :class="cellClass(mainRow, 8)">
        <div class="flex items-center gap-1">
          <Select
            dense
            :options="taskOptions"
            :model-value="work?.segments[0]?.taskTypeId ?? TASK_NONE"
            placeholder="Task"
            :aria-label="`Task for ${date}`"
            @update:model-value="setCell(0, 'task', $event === TASK_NONE ? null : $event)"
          />
          <span
            v-if="marker('taskTypeId')"
            class="shrink-0 text-xs text-[var(--ui-muted)]"
            :title="`${marker('taskTypeId')} more segment(s) with another task`"
            >{{ marker("taskTypeId") }}</span
          >
        </div>
      </TableCell>

      <TableCell :data-r="mainRow" :data-c="9" dense :class="cellClass(mainRow, 9)">
        <div class="flex items-center gap-1">
          <Select
            dense
            :options="officeOptions"
            :model-value="work?.segments[0]?.officeId ?? null"
            placeholder="Office"
            :aria-label="`Office for ${date}`"
            @update:model-value="setCell(0, 'office', $event)"
          />
          <span
            v-if="marker('officeId')"
            class="shrink-0 text-xs text-[var(--ui-muted)]"
            :title="`${marker('officeId')} more segment(s) at another place`"
            >{{ marker("officeId") }}</span
          >
        </div>
      </TableCell>

      <TableCell :data-r="mainRow" :data-c="10" dense :class="cellClass(mainRow, 10)">
        <div v-if="travelOffice(0)" class="flex items-center gap-1">
          <div class="min-w-0 flex-1">
            <Select
              dense
              :options="TRANSPORT_OPTIONS"
              :model-value="work?.segments[0]?.transport ?? 'none'"
              :aria-label="`Transport for ${date}`"
              @update:model-value="setCell(0, 'transport', $event)"
            />
          </div>
          <div v-if="work?.segments[0]?.transport === 'drove'" class="w-16 shrink-0">
            <NumberInput
              dense
              :model-value="kmOf(0)"
              :min="0"
              :max="10000"
              :step="0.1"
              placeholder="km"
              :aria-label="`Km driven on ${date}`"
              @update:model-value="setCell(0, 'km', $event)"
            />
          </div>
        </div>
        <span
          v-else
          class="text-xs text-[var(--ui-muted)]"
          :title="`Transport is recorded at an office flagged for SKAT only`"
          >—</span
        >
      </TableCell>

      <TableCell :data-r="mainRow" :data-c="11" dense :class="cellClass(mainRow, 11)">
        <TextInput
          dense
          placeholder="Note"
          :model-value="work?.note ?? ''"
          :aria-label="`Note for ${date}`"
          @update:model-value="setCell(0, 'note', $event)"
        />
      </TableCell>
    </template>

    <TableCell dense>
      <div class="flex items-center justify-end gap-0.5">
        <IconButton
          v-if="work"
          label="Add a segment"
          size="sm"
          :disabled="!canSplit"
          @click="split(work.segments.length - 1)"
        >
          <span aria-hidden="true" class="text-sm leading-none">＋</span>
        </IconButton>
        <IconButton
          v-if="work && work.segments.length > 1"
          :label="expanded ? 'Collapse segments' : 'Expand segments'"
          size="sm"
          @click="emit('toggle')"
        >
          <span aria-hidden="true" class="text-sm leading-none">{{ expanded ? "▴" : "▾" }}</span>
        </IconButton>
        <IconButton label="History" size="sm" @click="emit('history')">
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
            <circle cx="6" cy="6" r="4.4" fill="none" stroke="currentColor" stroke-width="1.2" />
            <path d="M6 3.4V6l1.8 1.1" fill="none" stroke="currentColor" stroke-width="1.2" />
          </svg>
        </IconButton>
        <IconButton v-if="entry" label="Delete the day" size="sm" @click="emit('remove')">
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
            <path d="M3 3l6 6M9 3l-6 6" fill="none" stroke="currentColor" stroke-width="1.3" />
          </svg>
        </IconButton>
      </div>
    </TableCell>
  </TableRow>

  <template v-if="showSegments && work">
    <TableRow v-for="(segment, index) in work.segments" :key="`${date}-${index}`" variant="muted">
      <TableCell dense>
        <span class="text-xs">↳ {{ index + 1 }}</span>
      </TableCell>
      <TableCell dense></TableCell>

      <TableCell :data-r="mainRow + 1 + index" :data-c="2" dense>
        <TimeInput
          dense
          :model-value="segment.start"
          :aria-label="`Segment ${index + 1} start on ${date}`"
          @update:model-value="setCell(index, 'start', $event)"
        />
      </TableCell>
      <TableCell :data-r="mainRow + 1 + index" :data-c="3" dense>
        <TimeInput
          dense
          :model-value="segment.end"
          :aria-label="`Segment ${index + 1} end on ${date}`"
          @update:model-value="setCell(index, 'end', $event)"
        />
      </TableCell>
      <TableCell dense></TableCell>
      <TableCell :data-r="mainRow + 1 + index" :data-c="5" dense>
        <DurationInput
          dense
          :model-value="segment.minutes ?? segmentWorked(work, index)"
          :aria-label="`Segment ${index + 1} hours on ${date}`"
          :title="'Segment minutes; the day break is deducted once, on the day row'"
          @update:model-value="setSegmentHours(index, $event)"
        />
      </TableCell>
      <TableCell dense></TableCell>

      <TableCell :data-r="mainRow + 1 + index" :data-c="7" dense>
        <Select
          dense
          :options="projectOptions"
          :model-value="segment.projectId"
          :aria-label="`Segment ${index + 1} project on ${date}`"
          @update:model-value="setCell(index, 'project', $event)"
        />
      </TableCell>
      <TableCell :data-r="mainRow + 1 + index" :data-c="8" dense>
        <Select
          dense
          :options="taskOptions"
          :model-value="segment.taskTypeId ?? TASK_NONE"
          :aria-label="`Segment ${index + 1} task on ${date}`"
          @update:model-value="setCell(index, 'task', $event === TASK_NONE ? null : $event)"
        />
      </TableCell>
      <TableCell :data-r="mainRow + 1 + index" :data-c="9" dense>
        <Select
          dense
          :options="officeOptions"
          :model-value="segment.officeId"
          :aria-label="`Segment ${index + 1} office on ${date}`"
          @update:model-value="setCell(index, 'office', $event)"
        />
      </TableCell>
      <TableCell :data-r="mainRow + 1 + index" :data-c="10" dense>
        <div v-if="travelOffice(index)" class="flex items-center gap-1">
          <div class="min-w-0 flex-1">
            <Select
              dense
              :options="TRANSPORT_OPTIONS"
              :model-value="segment.transport"
              :aria-label="`Segment ${index + 1} transport on ${date}`"
              @update:model-value="setCell(index, 'transport', $event)"
            />
          </div>
          <div v-if="segment.transport === 'drove'" class="w-16 shrink-0">
            <NumberInput
              dense
              :model-value="kmOf(index)"
              :min="0"
              :max="10000"
              :step="0.1"
              placeholder="km"
              :aria-label="`Segment ${index + 1} km on ${date}`"
              @update:model-value="setCell(index, 'km', $event)"
            />
          </div>
        </div>
        <span
          v-else
          class="text-xs text-[var(--ui-muted)]"
          :title="`Transport is recorded at an office flagged for SKAT only`"
          >—</span
        >
      </TableCell>
      <TableCell dense></TableCell>

      <TableCell dense>
        <div class="flex justify-end">
          <IconButton label="Remove this segment" size="sm" @click="dropSegment(index)">
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
              <path d="M3 3l6 6M9 3l-6 6" fill="none" stroke="currentColor" stroke-width="1.3" />
            </svg>
          </IconButton>
        </div>
      </TableCell>
    </TableRow>
  </template>

  <Dialog
    v-model:open="projectDialogOpen"
    title="New project"
    description="It is created and picked for this cell."
  >
    <div class="flex flex-col gap-3">
      <Field label="Number" required html-for="grid-project-number">
        <TextInput id="grid-project-number" v-model="projectDraft.number" placeholder="2412" />
      </Field>
      <Field label="Name" hint="Optional." html-for="grid-project-name">
        <TextInput id="grid-project-name" v-model="projectDraft.name" />
      </Field>
      <Field label="Colour" html-for="grid-project-colour">
        <ColourInput id="grid-project-colour" v-model="projectDraft.colour" />
      </Field>
      <p v-if="projectError" class="text-sm text-[var(--ui-danger)]" role="alert">
        {{ projectError }}
      </p>
    </div>
    <template #footer>
      <div class="flex justify-end gap-2">
        <Button variant="secondary" @click="projectDialogOpen = false">Cancel</Button>
        <Button :disabled="creatingProject" @click="createProject">Create and pick</Button>
      </div>
    </template>
  </Dialog>
</template>

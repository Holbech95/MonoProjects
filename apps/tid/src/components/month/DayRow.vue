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
  Select,
  TableCell,
  TableRow,
  TextInput,
  TimeInput,
} from "@monoprojects/ui";
import { computed, reactive, ref } from "vue";

import {
  ABSENCE_COLUMN,
  addSegment,
  dayWorked,
  GRID_COLUMN,
  type GridColumn,
  type GridDefaults,
  removeSegment,
  differingSegments,
  segmentWorked,
  withKm,
  writeCell,
} from "../../lib/grid";
import { absenceKinds, t, tKind } from "../../i18n";
import { formatDay } from "../../lib/format";
import { useDatabaseStore } from "../../stores/db";
import TravelCell from "./TravelCell.vue";

const props = defineProps<{
  date: ISODate;
  entry: EntryInput | null;
  norm: Minutes;
  breakRule: BreakRule;
  holidayName: string | null;
  today: ISODate;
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
  { value: TASK_NONE, label: t("grid.noTask") },
  ...(store.database?.taskTypes ?? [])
    .filter((task) => task.active)
    .map((task) => ({ value: task.id, label: task.name })),
]);

const typeOptions = computed(() =>
  absenceKinds.map((kind) => ({ value: kind, label: tKind(kind) })),
);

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

function setKm(index: number, value: number | null): void {
  if (!work.value) return;

  emit("edit", withKm(work.value, index, value, offices.value));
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
    projectError.value = t("grid.projectNumberRequired");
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
  <TableRow :class="planned ? 'italic' : ''">
    <TableCell dense :class="cellClass(mainRow, 0)">
      <div class="flex items-center gap-1.5">
        <span class="whitespace-nowrap font-medium">{{ dayLabel }}</span>
        <Badge v-if="planned" tone="accent">{{ t("grid.planned") }}</Badge>
        <span v-if="holidayName" class="truncate text-xs text-[var(--ui-muted)]">
          {{ holidayName }}
        </span>
      </div>
    </TableCell>

    <TableCell dense numeric>
      <span class="text-xs text-[var(--ui-muted)]">{{ weekNumber }}</span>
    </TableCell>

    <template v-if="absence">
      <TableCell
        :data-r="mainRow"
        :data-c="ABSENCE_COLUMN.type"
        dense
        :class="cellClass(mainRow, ABSENCE_COLUMN.type)"
      >
        <Select
          dense
          :options="typeOptions"
          :model-value="absence.kind"
          :aria-label="t('grid.typeAria', { date })"
          @update:model-value="setType"
        />
      </TableCell>
      <TableCell
        :data-r="mainRow"
        :data-c="ABSENCE_COLUMN.fraction"
        dense
        :class="cellClass(mainRow, ABSENCE_COLUMN.fraction)"
      >
        <Select
          dense
          :options="FRACTION_OPTIONS"
          :model-value="String(absence.fraction)"
          :aria-label="t('grid.fractionAria', { date })"
          @update:model-value="setting('fraction', Number($event))"
        />
      </TableCell>
      <TableCell
        :data-r="mainRow"
        :data-c="ABSENCE_COLUMN.reason"
        dense
        :colspan="2"
        :class="cellClass(mainRow, ABSENCE_COLUMN.reason)"
      >
        <TextInput
          dense
          :placeholder="t('common.reason')"
          :model-value="absence.reason"
          :aria-label="t('grid.reasonAria', { date })"
          @update:model-value="setting('reason', $event)"
        />
      </TableCell>
      <TableCell
        :data-r="mainRow"
        :data-c="GRID_COLUMN.hours"
        dense
        numeric
        :title="t('grid.absenceTitle', { kind: tKind(absence.kind), fraction: absence.fraction })"
      >
        <span class="tabular-nums">{{ formatMinutes(absenceCreditMinutes(absence, norm)) }}</span>
      </TableCell>
      <TableCell dense></TableCell>
      <TableCell dense></TableCell>
      <TableCell dense></TableCell>
      <TableCell dense></TableCell>
      <TableCell
        :data-r="mainRow"
        :data-c="ABSENCE_COLUMN.note"
        dense
        :class="cellClass(mainRow, ABSENCE_COLUMN.note)"
      >
        <TextInput
          dense
          :placeholder="t('common.note')"
          :model-value="absence.note"
          :aria-label="t('grid.noteAria', { date })"
          @update:model-value="setting('note', $event)"
        />
      </TableCell>
    </template>

    <template v-else>
      <TableCell
        :data-r="mainRow"
        :data-c="GRID_COLUMN.type"
        dense
        :class="cellClass(mainRow, GRID_COLUMN.type)"
      >
        <Select
          dense
          :options="typeOptions"
          :model-value="work ? 'work' : ''"
          :placeholder="t('common.empty')"
          :aria-label="t('grid.typeAria', { date })"
          @update:model-value="setType"
        />
      </TableCell>

      <TableCell
        :data-r="mainRow"
        :data-c="GRID_COLUMN.start"
        dense
        :class="cellClass(mainRow, GRID_COLUMN.start)"
      >
        <TimeInput
          dense
          :model-value="mainStart"
          :aria-label="t('grid.startAria', { date })"
          @update:model-value="setCell(0, 'start', $event)"
        />
      </TableCell>

      <TableCell
        :data-r="mainRow"
        :data-c="GRID_COLUMN.end"
        dense
        :class="cellClass(mainRow, GRID_COLUMN.end)"
      >
        <TimeInput
          dense
          :model-value="mainEnd"
          :aria-label="t('grid.endAria', { date })"
          @update:model-value="setCell(work ? work.segments.length - 1 : 0, 'end', $event)"
        />
      </TableCell>

      <TableCell
        :data-r="mainRow"
        :data-c="GRID_COLUMN.break"
        dense
        :class="cellClass(mainRow, GRID_COLUMN.break)"
      >
        <div class="flex items-center gap-1">
          <Checkbox
            :model-value="breakTaken"
            :disabled="!work"
            :aria-label="t('grid.breakAria', { date })"
            @update:model-value="setBreakTaken($event)"
          />
          <div class="w-16">
            <DurationInput
              dense
              :model-value="breakTaken && work ? work.breakMinutes : 0"
              :min="0"
              :disabled="!work || !breakTaken"
              :aria-label="t('grid.breakMinutesAria', { date })"
              @update:model-value="setCell(0, 'break', $event ?? 0)"
            />
          </div>
        </div>
      </TableCell>

      <TableCell
        :data-r="mainRow"
        :data-c="GRID_COLUMN.hours"
        dense
        :class="cellClass(mainRow, GRID_COLUMN.hours)"
      >
        <div class="flex items-center gap-1">
          <div class="w-20">
            <DurationInput
              v-if="work && work.segments.length === 1"
              dense
              :model-value="mainHours"
              :aria-label="t('grid.hoursAria', { date })"
              @update:model-value="setMainHours"
            />
            <span
              v-else
              class="tabular-nums"
              :title="t('grid.hoursSumTitle', { count: work?.segments.length ?? 0 })"
            >
              {{ formatMinutes(worked) }}
            </span>
          </div>
          <IconButton
            v-if="overridden"
            :label="t('grid.clearOverride')"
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

      <TableCell
        :data-r="mainRow"
        :data-c="GRID_COLUMN.project"
        dense
        :class="cellClass(mainRow, GRID_COLUMN.project)"
      >
        <div class="flex items-center gap-1">
          <Select
            dense
            :options="projectOptions"
            :model-value="work?.segments[0]?.projectId ?? null"
            :placeholder="t('grid.projectPlaceholder')"
            :create-label="t('grid.newProject')"
            :aria-label="t('grid.projectAria', { date })"
            @update:model-value="setCell(0, 'project', $event)"
            @create="openProjectDialog"
          />
          <span
            v-if="marker('projectId')"
            class="shrink-0 text-xs text-[var(--ui-muted)]"
            :title="t('grid.moreProjects', { count: marker('projectId') })"
            >{{ marker("projectId") }}</span
          >
        </div>
      </TableCell>

      <TableCell
        :data-r="mainRow"
        :data-c="GRID_COLUMN.task"
        dense
        :class="cellClass(mainRow, GRID_COLUMN.task)"
      >
        <div class="flex items-center gap-1">
          <Select
            dense
            :options="taskOptions"
            :model-value="work?.segments[0]?.taskTypeId ?? TASK_NONE"
            :placeholder="t('grid.taskPlaceholder')"
            :aria-label="t('grid.taskAria', { date })"
            @update:model-value="setCell(0, 'task', $event === TASK_NONE ? null : $event)"
          />
          <span
            v-if="marker('taskTypeId')"
            class="shrink-0 text-xs text-[var(--ui-muted)]"
            :title="t('grid.moreTasks', { count: marker('taskTypeId') })"
            >{{ marker("taskTypeId") }}</span
          >
        </div>
      </TableCell>

      <TableCell
        :data-r="mainRow"
        :data-c="GRID_COLUMN.office"
        dense
        :class="cellClass(mainRow, GRID_COLUMN.office)"
      >
        <div class="flex items-center gap-1">
          <Select
            dense
            :options="officeOptions"
            :model-value="work?.segments[0]?.officeId ?? null"
            :placeholder="t('grid.officePlaceholder')"
            :aria-label="t('grid.officeAria', { date })"
            @update:model-value="setCell(0, 'office', $event)"
          />
          <span
            v-if="marker('officeId')"
            class="shrink-0 text-xs text-[var(--ui-muted)]"
            :title="t('grid.morePlaces', { count: marker('officeId') })"
            >{{ marker("officeId") }}</span
          >
        </div>
      </TableCell>

      <TableCell
        :data-r="mainRow"
        :data-c="GRID_COLUMN.transport"
        dense
        :class="cellClass(mainRow, GRID_COLUMN.transport)"
      >
        <TravelCell
          :segment="work?.segments[0] ?? null"
          :offices="offices"
          :label="t('grid.transportAria', { date })"
          @transport="setCell(0, 'transport', $event)"
          @km="setKm(0, $event)"
        />
      </TableCell>

      <TableCell
        :data-r="mainRow"
        :data-c="GRID_COLUMN.note"
        dense
        :class="cellClass(mainRow, GRID_COLUMN.note)"
      >
        <TextInput
          dense
          :placeholder="t('common.note')"
          :model-value="work?.note ?? ''"
          :aria-label="t('grid.noteAria', { date })"
          @update:model-value="setCell(0, 'note', $event)"
        />
      </TableCell>
    </template>

    <TableCell dense>
      <div class="flex items-center justify-end gap-0.5">
        <IconButton
          v-if="work"
          :label="t('grid.addSegment')"
          size="sm"
          :disabled="!canSplit"
          @click="split(work.segments.length - 1)"
        >
          <span aria-hidden="true" class="text-sm leading-none">＋</span>
        </IconButton>
        <IconButton
          v-if="work && work.segments.length > 1"
          :label="expanded ? t('grid.collapseSegments') : t('grid.expandSegments')"
          size="sm"
          @click="emit('toggle')"
        >
          <span aria-hidden="true" class="text-sm leading-none">{{ expanded ? "▴" : "▾" }}</span>
        </IconButton>
        <IconButton :label="t('grid.history')" size="sm" @click="emit('history')">
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
            <circle cx="6" cy="6" r="4.4" fill="none" stroke="currentColor" stroke-width="1.2" />
            <path d="M6 3.4V6l1.8 1.1" fill="none" stroke="currentColor" stroke-width="1.2" />
          </svg>
        </IconButton>
        <IconButton v-if="entry" :label="t('grid.deleteDay')" size="sm" @click="emit('remove')">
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
      <TableCell dense></TableCell>

      <TableCell :data-r="mainRow + 1 + index" :data-c="GRID_COLUMN.start" dense>
        <TimeInput
          dense
          :model-value="segment.start"
          :aria-label="t('grid.segmentStartAria', { n: index + 1, date })"
          @update:model-value="setCell(index, 'start', $event)"
        />
      </TableCell>
      <TableCell :data-r="mainRow + 1 + index" :data-c="GRID_COLUMN.end" dense>
        <TimeInput
          dense
          :model-value="segment.end"
          :aria-label="t('grid.segmentEndAria', { n: index + 1, date })"
          @update:model-value="setCell(index, 'end', $event)"
        />
      </TableCell>
      <TableCell dense></TableCell>
      <TableCell :data-r="mainRow + 1 + index" :data-c="GRID_COLUMN.hours" dense>
        <DurationInput
          dense
          :model-value="segment.minutes ?? segmentWorked(work, index)"
          :aria-label="t('grid.segmentHoursAria', { n: index + 1, date })"
          :title="t('grid.segmentHoursTitle')"
          @update:model-value="setSegmentHours(index, $event)"
        />
      </TableCell>

      <TableCell :data-r="mainRow + 1 + index" :data-c="GRID_COLUMN.project" dense>
        <Select
          dense
          :options="projectOptions"
          :model-value="segment.projectId"
          :aria-label="t('grid.segmentProjectAria', { n: index + 1, date })"
          @update:model-value="setCell(index, 'project', $event)"
        />
      </TableCell>
      <TableCell :data-r="mainRow + 1 + index" :data-c="GRID_COLUMN.task" dense>
        <Select
          dense
          :options="taskOptions"
          :model-value="segment.taskTypeId ?? TASK_NONE"
          :aria-label="t('grid.segmentTaskAria', { n: index + 1, date })"
          @update:model-value="setCell(index, 'task', $event === TASK_NONE ? null : $event)"
        />
      </TableCell>
      <TableCell :data-r="mainRow + 1 + index" :data-c="GRID_COLUMN.office" dense>
        <Select
          dense
          :options="officeOptions"
          :model-value="segment.officeId"
          :aria-label="t('grid.segmentOfficeAria', { n: index + 1, date })"
          @update:model-value="setCell(index, 'office', $event)"
        />
      </TableCell>
      <TableCell :data-r="mainRow + 1 + index" :data-c="GRID_COLUMN.transport" dense>
        <TravelCell
          :segment="segment"
          :offices="offices"
          :label="t('grid.segmentTransportAria', { n: index + 1, date })"
          @transport="setCell(index, 'transport', $event)"
          @km="setKm(index, $event)"
        />
      </TableCell>
      <TableCell dense></TableCell>

      <TableCell dense>
        <div class="flex justify-end">
          <IconButton :label="t('grid.removeSegment')" size="sm" @click="dropSegment(index)">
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
    :title="t('grid.newProjectTitle')"
    :description="t('grid.newProjectDescription')"
  >
    <div class="flex flex-col gap-3">
      <Field :label="t('common.number')" required html-for="grid-project-number">
        <TextInput id="grid-project-number" v-model="projectDraft.number" placeholder="2412" />
      </Field>
      <Field
        :label="t('common.name')"
        :hint="t('common.optionalHint')"
        html-for="grid-project-name"
      >
        <TextInput id="grid-project-name" v-model="projectDraft.name" />
      </Field>
      <Field :label="t('common.colour')" html-for="grid-project-colour">
        <ColourInput id="grid-project-colour" v-model="projectDraft.colour" />
      </Field>
      <p v-if="projectError" class="text-sm text-[var(--ui-danger)]" role="alert">
        {{ projectError }}
      </p>
    </div>
    <template #footer>
      <div class="flex justify-end gap-2">
        <Button variant="secondary" @click="projectDialogOpen = false">{{
          t("common.cancel")
        }}</Button>
        <Button :disabled="creatingProject" @click="createProject">{{
          t("grid.createAndPick")
        }}</Button>
      </div>
    </template>
  </Dialog>
</template>

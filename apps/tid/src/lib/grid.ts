import {
  type AbsenceEntryInput,
  type AbsenceKind,
  type BreakRule,
  type ClockTime,
  type Database,
  clockToMinutes,
  daySpanMinutes,
  MAX_KM,
  type Entry,
  type EntryInput,
  type ISODate,
  type Minutes,
  minutesToClock,
  type Office,
  resolveBreakMinutes,
  segmentMinutes,
  spanMinutes,
  storedKm,
  type Transport,
  workEntryWorkedMinutes,
  type WorkEntryInput,
  type WorkSegment,
} from "@monoprojects/tid-schema";

import type { MessageKey } from "../i18n";

/**
 * The grid's cell model: everything the month table does to one day's entry.
 *
 * These are pure functions over `EntryInput`, which is what the client edits
 * and sends. `null` means "no live entry on that date" — the only difference
 * between an empty row and a row that was never created.
 */

export interface GridDefaults {
  officeId: string;
  projectId: string;
  taskTypeId: string | null;
}

export interface GridContext {
  date: ISODate;
  /** The day's norm, used to size a fresh day and to cost an absence. */
  norm: Minutes;
  break: BreakRule;
  defaults: GridDefaults;
  /** The offices, so a driven trip can be priced at the cell that chose it. */
  offices: readonly Office[];
}

/**
 * The table's editable columns. `Date` and `Week` are read-only, and an absence
 * row puts its fraction and reason where a work row keeps its start and end.
 */
export type GridColumn =
  | "type"
  | "start"
  | "end"
  | "break"
  | "hours"
  | "project"
  | "task"
  | "office"
  | "transport"
  | "note"
  | "fraction"
  | "reason";

/** A column that renders a cell. `fraction` and `reason` reuse another column's slot. */
export type GridCellColumn = Exclude<GridColumn, "fraction" | "reason">;

export type GridHeaderColumn = "date" | "week" | GridCellColumn;

export interface GridHeaderCell {
  column: GridHeaderColumn;
  label: MessageKey;
  numeric?: boolean;
}

/**
 * One row's columns in the order they render. The header prints this list in
 * order, and every cell's `data-c` and the keyboard's index→column map take
 * their index from it, so a column's header and its cells cannot disagree. The
 * cells themselves are still written in template order: this list fixes the
 * index each one uses, not the number of `<TableCell>`s a row renders.
 *
 * `Type` comes before the times because it decides what the rest of the row
 * means: switching it re-shapes only the cells to its right.
 */
export const GRID_HEADER: readonly GridHeaderCell[] = [
  { column: "date", label: "grid.date" },
  { column: "week", label: "grid.week", numeric: true },
  { column: "type", label: "grid.chipType" },
  { column: "start", label: "grid.start" },
  { column: "end", label: "grid.end" },
  { column: "break", label: "grid.break" },
  { column: "hours", label: "grid.hours", numeric: true },
  { column: "project", label: "grid.project" },
  { column: "task", label: "grid.task" },
  { column: "office", label: "grid.location" },
  { column: "transport", label: "grid.transport" },
  { column: "note", label: "grid.note" },
];

/** The header's columns per data column; a cell and its header share an index. */
export const GRID_COLUMN = Object.fromEntries(
  GRID_HEADER.map((cell, index) => [cell.column, index]),
) as Record<GridHeaderColumn, number>;

/** Data columns, excluding the unlabelled actions column. */
export const GRID_COLUMN_COUNT = GRID_HEADER.length;

/** Date and Wk print no cell: they are read, never edited. */
function isReadOnly(column: GridHeaderColumn): column is "date" | "week" {
  return column === "date" || column === "week";
}

/** The leading read-only columns a week band's label spans. */
export const GRID_READONLY_COUNT = GRID_HEADER.filter((cell) => isReadOnly(cell.column)).length;

/**
 * An absence row keeps the work row's slots, named for what they hold there:
 * the type in the Type column, the fraction where Start is, the reason across
 * End and Break, the note where it always was.
 */
export const ABSENCE_COLUMN: Record<"type" | "fraction" | "reason" | "note", number> = {
  type: GRID_COLUMN.type,
  fraction: GRID_COLUMN.start,
  reason: GRID_COLUMN.end,
  note: GRID_COLUMN.note,
};

/** `ABSENCE_COLUMN` reversed: the column an absence row renders at an index. */
const ABSENCE_COLUMN_AT = Object.fromEntries(
  Object.entries(ABSENCE_COLUMN).map(([column, index]) => [index, column]),
) as Partial<Record<number, GridColumn>>;

export function cellColumn(index: number, kind: "work" | "absence" | null): GridColumn | null {
  if (kind === "absence") return ABSENCE_COLUMN_AT[index] ?? null;

  const cell = GRID_HEADER[index];
  if (cell === undefined || isReadOnly(cell.column)) return null;

  return cell.column;
}

/** The settings' defaults, falling back to the first active row of each kind. */
export function gridDefaults(database: Database): GridDefaults {
  return {
    projectId:
      database.settings.defaultProjectId ??
      database.projects.find((project) => project.active)?.id ??
      "",
    officeId:
      database.settings.defaultOfficeId ??
      database.offices.find((office) => office.active)?.id ??
      "",
    taskTypeId: database.settings.defaultTaskTypeId,
  };
}

// ── building a day ─────────────────────────────────────────
const DAY_START = 8 * 60;
const QUARTER = 15;

/**
 * A fresh work day sized to the norm: 08:00 plus the norm plus the default
 * break, so `worked` lands on the norm before anyone touches a cell.
 */
export function blankWorkEntry(context: GridContext): WorkEntryInput {
  // Only pad the day by the break when the rule would actually deduct one:
  // a half-day holiday (3:30) must not open at 4:00.
  const deducts = context.norm + context.break.defaultMinutes > context.break.thresholdMinutes;
  const padding = deducts ? context.break.defaultMinutes : 0;
  const end = context.norm > 0 ? DAY_START + context.norm + padding : 16 * 60;
  const start: ClockTime = minutesToClock(DAY_START);
  const endTime = minutesToClock(end);

  return {
    kind: "work",
    date: context.date,
    segments: [
      {
        order: 0,
        officeId: context.defaults.officeId,
        transport: "none",
        start,
        end: endTime,
        minutes: null,
        km: null,
        projectId: context.defaults.projectId,
        taskTypeId: context.defaults.taskTypeId,
      },
    ],
    breakTaken: true,
    breakMinutes: resolveBreakMinutes(context.break, end - DAY_START, true),
    note: "",
  };
}

const SICK: AbsenceKind = "sick";

export function blankAbsenceEntry(context: GridContext, kind: AbsenceKind): AbsenceEntryInput {
  return {
    kind,
    date: context.date,
    fraction: 1,
    lotId: null,
    costMinutes: context.norm,
    sickCategory: kind === SICK ? "own" : null,
    reason: "",
    note: "",
  };
}

/** Type switch. The note survives it; the times do not, by definition. */
export function withKind(
  entry: EntryInput | null,
  kind: AbsenceKind | "work",
  context: GridContext,
): EntryInput {
  const note = entry?.note ?? "";

  if (kind === "work") {
    if (entry?.kind === "work") return entry;
    return { ...blankWorkEntry(context), note };
  }

  if (entry && entry.kind === kind) return entry;

  const absence = blankAbsenceEntry(context, kind);
  const previous = entry && entry.kind !== "work" ? entry : null;

  if (!previous) return { ...absence, note };

  return {
    ...absence,
    fraction: previous.fraction,
    costMinutes: previous.costMinutes,
    // A lot belongs to the booking it was resolved for. Changing the kind lets
    // the server resolve again (special first, then statutory), because a
    // statutory lot chosen for a vacation day is not the right lot for special
    // leave — and a manual override for the old kind would be a lie.
    lotId: null,
    sickCategory: kind === "sick" ? (previous.sickCategory ?? absence.sickCategory) : null,
    reason: previous.reason,
    note,
  };
}

// ── reading and writing one cell ───────────────────────────
function segmentOf(entry: WorkEntryInput, index: number): WorkSegment {
  return entry.segments[Math.min(index, entry.segments.length - 1)]!;
}

function withSegment(
  entry: WorkEntryInput,
  index: number,
  patch: Partial<WorkSegment>,
): WorkEntryInput {
  const segments = entry.segments.map((segment, at) =>
    at === Math.min(index, entry.segments.length - 1) ? { ...segment, ...patch } : segment,
  );

  return { ...entry, segments };
}

export function readCell(entry: EntryInput | null, segment: number, column: GridColumn): unknown {
  if (!entry) return null;

  if (entry.kind !== "work") {
    switch (column) {
      case "type":
        return entry.kind;
      case "fraction":
        return entry.fraction;
      case "reason":
        return entry.reason;
      case "note":
        return entry.note;
      default:
        return null;
    }
  }

  if (column === "break") return entry.breakMinutes;
  if (column === "type") return "work";
  if (column === "note") return entry.note;
  if (column === "hours") {
    // One segment: the cell is the day's worked total. Several: it is the
    // segment's own minutes, because the day's break cannot be split between
    // them.
    return entry.segments.length === 1
      ? dayWorked(entry)
      : segmentMinutes(segmentOf(entry, segment));
  }

  const source = segmentOf(entry, segment);

  switch (column) {
    case "start":
      return source.start;
    case "end":
      return source.end;
    case "project":
      return source.projectId;
    case "task":
      return source.taskTypeId;
    case "office":
      return source.officeId;
    case "transport":
      return source.transport;
    default:
      return null;
  }
}

/** The office a segment sits at, or undefined for a missing id. */
export function officeOf(
  segment: Pick<WorkSegment, "officeId"> | null | undefined,
  offices: readonly Office[],
): Office | undefined {
  return segment === null || segment === undefined
    ? undefined
    : offices.find((row) => row.id === segment.officeId);
}

/**
 * Break resolution (rule 3) after a change: an untouched day follows the rule,
 * a day whose break was set by hand keeps the number the user chose.
 */
export function withBreakResolved(
  next: WorkEntryInput,
  previous: EntryInput | null,
  rule: BreakRule,
): WorkEntryInput {
  const span = daySpanMinutes(next.segments);

  if (previous?.kind !== "work") {
    return { ...next, breakMinutes: resolveBreakMinutes(rule, span, next.breakTaken) };
  }

  const wasOverridden =
    previous.breakMinutes !==
    resolveBreakMinutes(rule, daySpanMinutes(previous.segments), previous.breakTaken);

  if (wasOverridden) return next;

  return { ...next, breakMinutes: resolveBreakMinutes(rule, span, next.breakTaken) };
}

export function writeCell(
  entry: EntryInput | null,
  segment: number,
  column: GridColumn,
  value: string | number | null,
  context: GridContext,
): EntryInput {
  // Anything but "type" on an empty row starts from a day sized to the norm.
  const current = entry ?? blankWorkEntry(context);

  if (column === "type") {
    // `null` is "no entry on that date", not a type: there is nothing to set,
    // and a row whose kind is null is one the server refuses. A caller with no
    // row at all gets the blank day it would have written, never a null kind.
    if (typeof value !== "string" || value === "") return current;

    return withKind(current, value as AbsenceKind | "work", context);
  }

  if (current.kind !== "work") {
    const absence = current;

    switch (column) {
      case "fraction":
        return {
          ...absence,
          fraction: Number(value),
          costMinutes: Math.round(context.norm * Number(value)),
        };
      case "reason":
        return { ...absence, reason: String(value ?? "") };
      case "note":
        return { ...absence, note: String(value ?? "") };
      default:
        return absence;
    }
  }

  switch (column) {
    case "start":
      return retimed(withTime(current, segment, "start", asTime(value)), current, context);
    case "end":
      return retimed(withTime(current, segment, "end", asTime(value)), current, context);
    case "hours": {
      const row = current.segments[Math.min(segment, current.segments.length - 1)]!;
      // One segment: the cell carries the day's worked total, so the break is
      // part of the number. Several: each row carries its own minutes and the
      // day's break is subtracted once, on the day row.
      const single = current.segments.length === 1;
      const breakMinutes = single && current.breakTaken ? current.breakMinutes : 0;
      const minutes =
        value === null
          ? row.start === null
            ? breakMinutes
            : null
          : Math.min(24 * 60, Number(value) + breakMinutes);

      return {
        ...current,
        segments: withMinutes(current.segments, segment, minutes),
      };
    }
    case "break":
      return { ...current, breakMinutes: Number(value ?? 0) };
    case "project":
      return withSegment(current, segment, { projectId: String(value ?? "") });
    case "task":
      return withSegment(current, segment, { taskTypeId: value === null ? null : String(value) });
    case "office": {
      const office = officeOf({ officeId: String(value ?? "") }, context.offices);
      const row = segmentOf(current, segment);
      // A place change re-answers how you got there: an unflagged office has no
      // transport, and any km override belonged to the old place.
      const transport: Transport = office?.travelRelevant ? row.transport : "none";

      return withSegment(current, segment, {
        officeId: String(value ?? ""),
        transport,
        km: null,
      });
    }
    case "transport": {
      const row = segmentOf(current, segment);
      const transport = (value ?? "none") as Transport;

      // Re-picking the mode you already have is not a change: the control emits
      // for the selected item too, and nulling km here would silently wipe a
      // typed override. A real mode change drops it — `drove` prices the day
      // from the office's distance, and any other mode has no km at all.
      if (transport === row.transport) return current;

      return withSegment(current, segment, { transport, km: null });
    }
    case "note":
      return { ...current, note: String(value ?? "") };
    default:
      return current;
  }
}

/**
 * The km override on one segment. It is not a table column: the transport cell
 * carries it, so it is written through this rather than `writeCell`. Only the
 * chosen number is stored (`storedKm`); clearing the field stores null, which
 * lets the office's distance price the day — and keeps following that distance
 * if it is corrected later. The server settles it the same way on save.
 */
export function withKm(
  entry: WorkEntryInput,
  index: number,
  value: number | null,
  offices: readonly Office[],
): WorkEntryInput {
  const segment = segmentOf(entry, index);
  const km =
    value === null || !Number.isFinite(value) ? null : Math.min(MAX_KM, Math.max(0, value));

  return withSegment(entry, index, {
    km: storedKm(officeOf(segment, offices), { transport: segment.transport, km }),
  });
}

/**
 * One side of a time pair changed. A pair is all-or-nothing to the server, so:
 *
 * - both sides present → the row is timed (a duration override is dropped,
 *   because the times now carry it);
 * - a side cleared → the row becomes duration-only holding what it had, gross
 *   span or override, so the worked total does not move;
 * - a side typed into an empty row → the other side is derived from the
 *   duration, so the pair completes instead of overwriting itself.
 */
function withTime(
  entry: WorkEntryInput,
  index: number,
  side: "start" | "end",
  value: ClockTime | null,
): WorkEntryInput {
  const at = Math.min(index, entry.segments.length - 1);
  const duration = segmentMinutes(entry.segments[at]!);

  const applied = entry.segments.map((item, position) =>
    position === at ? { ...item, [side]: value, minutes: null } : item,
  );
  const row = applied[at]!;

  if (row.start !== null && row.end !== null) return { ...entry, segments: applied };

  if (value === null) {
    return {
      ...entry,
      segments: applied.map((item, position) =>
        position === at ? { ...item, start: null, end: null, minutes: duration } : item,
      ),
    };
  }

  // Typing a bare time into a duration-only row rebuilds the other side.
  const length = duration > 0 ? duration : 60;

  return {
    ...entry,
    segments: applied.map((item, position) => {
      if (position !== at) return item;

      return side === "start"
        ? { ...item, end: minutesToClock((clockToMinutes(item.start ?? "08:00") ?? 0) + length) }
        : { ...item, start: minutesToClock((clockToMinutes(item.end ?? "16:00") ?? 0) - length) };
    }),
  };
}

function retimed(
  next: WorkEntryInput,
  previous: WorkEntryInput,
  context: GridContext,
): WorkEntryInput {
  // Rule 3 keys the break on the day's span, so it is the day that decides
  // whether there is a span to resolve against — not the row that changed.
  if (daySpanMinutes(next.segments) === 0) return next;

  return withBreakResolved(next, previous, context.break);
}

function asTime(value: unknown): ClockTime | null {
  return typeof value === "string" && value !== "" ? value : null;
}

function withMinutes(
  segments: WorkSegment[],
  index: number,
  minutes: Minutes | null,
): WorkSegment[] {
  const at = Math.min(index, segments.length - 1);
  return segments.map((segment, position) => (position === at ? { ...segment, minutes } : segment));
}

// ── segments ───────────────────────────────────────────────
export function addSegment(entry: WorkEntryInput, index: number): WorkEntryInput {
  if (entry.segments.length >= 4) return entry;

  const at = Math.min(index, entry.segments.length - 1);
  const source = entry.segments[at]!;
  const others = entry.segments.filter((_, position) => position !== at);
  // A split is two blocks of one day at one place, not two trips. Only a driven
  // segment can be double-counted by rule 10 (two `drove` rows at a flagged
  // office pay two distances), so the second half starts untravelled and the
  // user re-answers transport if it really moved somewhere else.
  const secondTravel: Partial<WorkSegment> =
    source.transport === "drove" ? { transport: "none", km: null } : {};

  // Split the chosen segment so the day's total is unchanged: the new row is
  // the other half of it, ready to edit. A duration override is divided between
  // the halves rather than copied onto both (rule 2 would count it twice) or
  // dropped (the total would jump).
  if (source.start !== null && source.end !== null) {
    const start = clockToMinutes(source.start) ?? 0;
    const span = spanMinutes(source.start, source.end);

    if (span < 2 * QUARTER) return entry;

    const middle =
      start +
      Math.min(span - QUARTER, Math.max(QUARTER, Math.round(span / (QUARTER * 2)) * QUARTER));

    const [firstMinutes, secondMinutes] =
      source.minutes === null
        ? [null, null]
        : [Math.round(source.minutes / 2), source.minutes - Math.round(source.minutes / 2)];

    const first: WorkSegment = {
      ...source,
      end: minutesToClock(middle),
      minutes: firstMinutes,
    };
    const second: WorkSegment = {
      ...source,
      ...secondTravel,
      start: minutesToClock(middle),
      end: source.end,
      minutes: secondMinutes,
    };

    return renumber({
      ...entry,
      segments: [...others.slice(0, at), first, second, ...others.slice(at)],
    });
  }

  // Duration-only segment: no times to divide, so the duration is divided.
  const half = Math.round((source.minutes ?? 60) / 2);
  const first: WorkSegment = { ...source, minutes: half };
  const second: WorkSegment = {
    ...source,
    ...secondTravel,
    minutes: (source.minutes ?? 60) - half,
  };

  return renumber({
    ...entry,
    segments: [...others.slice(0, at), first, second, ...others.slice(at)],
  });
}

export function removeSegment(entry: WorkEntryInput, index: number): WorkEntryInput | null {
  if (entry.segments.length <= 1) return null;

  return renumber({
    ...entry,
    segments: entry.segments.filter((_, position) => position !== index),
  });
}

function renumber(entry: WorkEntryInput): WorkEntryInput {
  return { ...entry, segments: entry.segments.map((segment, order) => ({ ...segment, order })) };
}

// ── derived values for the row ─────────────────────────────
/** Rule 2, straight from the schema package — the grid never re-implements it. */
export function dayWorked(entry: WorkEntryInput): Minutes {
  return workEntryWorkedMinutes(entry);
}

export function segmentWorked(entry: WorkEntryInput, index: number): Minutes {
  return segmentMinutes(segmentOf(entry, index));
}

/**
 * How many of the *other* segments differ from the first on `key`. The day row
 * shows this as `+N`: `+1` for the ordinary two-place day, and a truthful count
 * when a day was split three ways.
 */
export function differingSegments(
  entry: WorkEntryInput,
  key: "projectId" | "taskTypeId" | "officeId",
): number {
  const [first, ...rest] = entry.segments;
  if (!first) return 0;

  return rest.filter((segment) => segment[key] !== first[key]).length;
}

// ── wire conversion ────────────────────────────────────────
/** Server entry → editable input. The four owned fields never travel back. */
export function toEntryInput(entry: Entry): EntryInput {
  if (entry.kind === "work") {
    return {
      kind: "work",
      date: entry.date,
      segments: entry.segments.map((segment) => ({ ...segment })),
      breakTaken: entry.breakTaken,
      breakMinutes: entry.breakMinutes,
      note: entry.note,
    };
  }

  return {
    kind: entry.kind,
    date: entry.date,
    fraction: entry.fraction,
    lotId: entry.lotId,
    costMinutes: entry.costMinutes,
    sickCategory: entry.sickCategory,
    reason: entry.reason,
    note: entry.note,
  };
}

/** Key-order-insensitive, so "unchanged" really means unchanged. */
export function canonical(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";

  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;

  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();

  return `{${keys.map((key) => `${JSON.stringify(key)}:${canonical(record[key])}`).join(",")}}`;
}

export function sameInput(left: EntryInput | null, right: EntryInput | null): boolean {
  return canonical(left) === canonical(right);
}

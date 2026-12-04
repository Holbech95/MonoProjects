export type ISODate = string; // "2026-09-01"
export type ClockTime = string; // "08:00"
export type Instant = string; // ISO 8601 with offset
export type Minutes = number; // integer

// ── catalogues ─────────────────────────────────────────────
export type OfficeKind = "home" | "primary" | "head" | "secondary";

export interface Office {
  id: string;
  name: string;
  kind: OfficeKind;
  distanceFromHomeKm: number | null; // used to fill km when transport === 'drove'
  travelRelevant: boolean; // trips here appear on the SKAT page
  active: boolean;
}

export interface Project {
  id: string;
  number: string; // "2412" — what you type in the grid
  name: string; // optional free text, may be ''
  colour: string;
  active: boolean;
}

export interface TaskType {
  id: string;
  name: string;
  active: boolean;
}

export interface Holiday {
  id: string;
  date: ISODate;
  name: string;
  normMinutes: Minutes; // 0 = free day; a half day is expressible
  source: "generated" | "manual"; // generated = from the holiday skill
}

// ── entries ────────────────────────────────────────────────
export type Transport = "drove" | "colleague" | "bike" | "public" | "walk" | "none";

export interface WorkSegment {
  order: number; // 0..3
  officeId: string;
  transport: Transport;
  start: ClockTime | null; // null when only a duration is known
  end: ClockTime | null;
  minutes: Minutes | null; // set only to override the start/end span
  km: number | null; // driven km at a travel-relevant office; null = the office's distance
  projectId: string;
  taskTypeId: string | null;
}

export interface WorkEntry {
  id: string;
  kind: "work";
  date: ISODate;
  segments: WorkSegment[]; // 1..4, ordered
  breakTaken: boolean;
  breakMinutes: Minutes; // resolved deduction for this day, editable
  note: string;
  createdAt: Instant;
  updatedAt: Instant;
  deletedAt: Instant | null; // soft delete
}

export type AbsenceKind = "vacation" | "special_leave" | "sick" | "flex_off";
export type SickCategory = "own" | "child_first_day" | "care_day" | "other";

export interface AbsenceEntry {
  id: string;
  kind: AbsenceKind;
  date: ISODate;
  fraction: number; // 0.25 | 0.5 | 0.75 | 1 of the day's norm
  lotId: string | null; // vacation / special_leave only, resolved at save
  costMinutes: Minutes; // snapshot of what it consumed
  sickCategory: SickCategory | null;
  reason: string;
  note: string;
  createdAt: Instant;
  updatedAt: Instant;
  deletedAt: Instant | null;
}

export type Entry = WorkEntry | AbsenceEntry;

/**
 * What a client sends to create or replace a day's entry. The server owns `id`,
 * the three timestamps and the soft-delete mark, so they are never on the wire.
 */
export type WorkEntryInput = Omit<WorkEntry, "id" | "createdAt" | "updatedAt" | "deletedAt">;
export type AbsenceEntryInput = Omit<AbsenceEntry, "id" | "createdAt" | "updatedAt" | "deletedAt">;
export type EntryInput = WorkEntryInput | AbsenceEntryInput;

// ── settings ───────────────────────────────────────────────
export interface NormRule {
  effectiveFrom: ISODate;
  weekdayMinutes: [Minutes, Minutes, Minutes, Minutes, Minutes]; // Mon..Fri
}

export interface BreakRule {
  effectiveFrom: ISODate;
  defaultMinutes: Minutes; // 30 — unpaid
  thresholdMinutes: Minutes; // 330 — deduct only when the day's span exceeds this
}

export type FlexReset = "never" | "monthly" | "quarterly" | "calendar_year" | "vacation_year";

export interface VacationConfig {
  accrualStartMonth: number; // 9
  accrualMonths: number; // 12
  windowMonths: number; // 16  (start + 16 months → last day of that month)
  statutoryDaysPerYear: number; // 25
  specialDaysPerYear: number; // 5
  carryOverMaxDays: number; // 5
  monthlyDayOverrides: Record<string, number>; // "2026-09": 2.08
}

export interface Settings {
  locale: "en" | "da";
  norms: NormRule[];
  breaks: BreakRule[];
  flex: { reset: FlexReset; carryOver: boolean; targetMinutes: Minutes | null };
  vacation: VacationConfig;
  defaultProjectId: string | null;
  defaultTaskTypeId: string | null;
  defaultOfficeId: string | null;
}

// ── vacation ledger ────────────────────────────────────────
export interface VacationYear {
  id: string; // "2026-27"
  startsOn: ISODate; // 2026-09-01
  expiresOn: ISODate; // 2027-12-31
  closedAt: Instant | null;
}

export interface VacationLot {
  id: string;
  yearId: string;
  kind: "statutory" | "special" | "carried";
  label: string; // "Sep 2026", "Special 2026/27", "Carried from 2025/26"
  grantedDays: number;
  expiresOn: ISODate;
}

// ── adjustments & history ──────────────────────────────────
export interface FlexAdjustment {
  id: string;
  effectiveOn: ISODate;
  minutes: number;
  reason: string;
  createdAt: Instant;
}

export interface YearClose {
  id: string;
  vacationYearId: string;
  closedAt: Instant;
  carriedDays: number;
  forfeitedDays: number; // recorded, never silent
  flexCarriedMinutes: number;
  note: string;
}

export interface ChangeRecord {
  id: string;
  at: Instant;
  entity:
    | "entry"
    | "project"
    | "office"
    | "taskType"
    | "holiday"
    | "settings"
    | "flex"
    | "vacation";
  entityId: string;
  action: "create" | "update" | "delete";
  // oxlint-disable-next-line typescript/no-redundant-type-constituents -- `unknown | null` is spec §3 verbatim
  before: unknown | null;
  // oxlint-disable-next-line typescript/no-redundant-type-constituents -- `unknown | null` is spec §3 verbatim
  after: unknown | null;
}

// ── root ───────────────────────────────────────────────────
export interface Database {
  schemaVersion: number;
  settings: Settings;
  offices: Office[];
  projects: Project[];
  taskTypes: TaskType[];
  holidays: Holiday[];
  entries: Entry[];
  vacationYears: VacationYear[];
  vacationLots: VacationLot[];
  flexAdjustments: FlexAdjustment[];
  yearCloses: YearClose[];
  changeLog: ChangeRecord[]; // capped, newest first
}

// ── API payloads ───────────────────────────────────────────
/**
 * The wire contract for catalogue create/update and the partial settings
 * write. The server validates these with zod in `apps/tid/server/inputs.ts`;
 * both sides import the types from here so the two copies cannot drift.
 */
export type OfficeInput = Pick<
  Office,
  "name" | "kind" | "distanceFromHomeKm" | "travelRelevant" | "active"
>;

export type ProjectInput = Pick<Project, "number" | "name" | "colour" | "active">;

export type TaskTypeInput = Pick<TaskType, "name" | "active">;

export type HolidayInput = Pick<Holiday, "date" | "name" | "normMinutes">;

/** `PUT /api/settings` — any slice, or any field within one. */
export interface SettingsPatch {
  locale?: Settings["locale"];
  norms?: NormRule[];
  breaks?: BreakRule[];
  flex?: Partial<Settings["flex"]>;
  vacation?: Partial<VacationConfig>;
  defaultProjectId?: string | null;
  defaultTaskTypeId?: string | null;
  defaultOfficeId?: string | null;
}

/**
 * `GET /api/vacation/close-preview` and the confirm step share this shape: the
 * dialog shows the server's own arithmetic, so what you confirm is what will be
 * written. `forfeitedDays` is everything still left on the window's lots that
 * the carry does not rescue — statutory, special and carried alike.
 */
export interface VacationClosePreview {
  year: VacationYear;
  next: Pick<VacationYear, "id" | "startsOn" | "expiresOn">;
  expiringDays: number;
  statutoryLeftoverDays: number;
  proposedCarriedDays: number;
  forfeitedDays: number;
  flexBalanceMinutes: number;
  alreadyClosed: boolean;
  carriedLotId: string;
}

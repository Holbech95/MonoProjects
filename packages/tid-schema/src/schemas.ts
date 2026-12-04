import { z } from "zod";

import { MAX_KM } from "./travel.ts";
import type { Database } from "./types.ts";

/**
 * Zod mirrors of the interfaces in `./types.ts`.
 *
 * `DatabaseDriftCheck` (bottom of this file) compares the schema's inferred
 * output with the hand-written interface, so a field added to one and not the
 * other is a compile error rather than a runtime surprise.
 */

export const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date as YYYY-MM-DD")
  .refine((value) => {
    const parsed = new Date(`${value}T00:00:00Z`);
    // Date.parse rolls 2026-02-31 over to March; only a round-trip proves the
    // calendar date exists as written.
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
  }, "Use a real date (YYYY-MM-DD)");
const clockTimeSchema = z.string();
const instantSchema = z.string();
const minutesSchema = z.number().int();

// ── catalogues ─────────────────────────────────────────────
export const officeKindSchema = z.enum(["home", "primary", "head", "secondary"]);

export const officeSchema = z.object({
  id: z.string(),
  name: z.string(),
  kind: officeKindSchema,
  distanceFromHomeKm: z.number().nullable(),
  travelRelevant: z.boolean(),
  active: z.boolean(),
});

export const projectSchema = z.object({
  id: z.string(),
  number: z.string(),
  name: z.string(),
  colour: z.string(),
  active: z.boolean(),
});

export const taskTypeSchema = z.object({
  id: z.string(),
  name: z.string(),
  active: z.boolean(),
});

export const holidaySchema = z.object({
  id: z.string(),
  date: isoDateSchema,
  name: z.string(),
  normMinutes: minutesSchema,
  source: z.enum(["generated", "manual"]),
});

// ── entries ────────────────────────────────────────────────
export const transportSchema = z.enum(["drove", "colleague", "bike", "public", "walk", "none"]);

export const workSegmentSchema = z.object({
  order: z.number().int(),
  officeId: z.string(),
  transport: transportSchema,
  start: clockTimeSchema.nullable(),
  end: clockTimeSchema.nullable(),
  minutes: minutesSchema.nullable(),
  // A distance, not a clock: fractional and optional. `default` lets a file
  // written before rule 10 existed still load; the next write fills it in.
  km: z.number().min(0).max(MAX_KM).nullable().default(null),
  projectId: z.string(),
  taskTypeId: z.string().nullable(),
});

export const workEntrySchema = z.object({
  id: z.string(),
  kind: z.literal("work"),
  date: isoDateSchema,
  segments: z.array(workSegmentSchema),
  breakTaken: z.boolean(),
  breakMinutes: minutesSchema,
  note: z.string(),
  createdAt: instantSchema,
  updatedAt: instantSchema,
  deletedAt: instantSchema.nullable(),
});

export const absenceKindSchema = z.enum(["vacation", "special_leave", "sick", "flex_off"]);
export const sickCategorySchema = z.enum(["own", "child_first_day", "care_day", "other"]);

export const absenceEntrySchema = z.object({
  id: z.string(),
  kind: absenceKindSchema,
  date: isoDateSchema,
  fraction: z.number(),
  lotId: z.string().nullable(),
  costMinutes: minutesSchema,
  sickCategory: sickCategorySchema.nullable(),
  reason: z.string(),
  note: z.string(),
  createdAt: instantSchema,
  updatedAt: instantSchema,
  deletedAt: instantSchema.nullable(),
});

export const entrySchema = z.discriminatedUnion("kind", [workEntrySchema, absenceEntrySchema]);

// ── settings ───────────────────────────────────────────────
export const normRuleSchema = z.object({
  effectiveFrom: isoDateSchema,
  weekdayMinutes: z.tuple([
    minutesSchema,
    minutesSchema,
    minutesSchema,
    minutesSchema,
    minutesSchema,
  ]),
});

export const breakRuleSchema = z.object({
  effectiveFrom: isoDateSchema,
  defaultMinutes: minutesSchema,
  thresholdMinutes: minutesSchema,
});

export const flexResetSchema = z.enum([
  "never",
  "monthly",
  "quarterly",
  "calendar_year",
  "vacation_year",
]);

export const vacationConfigSchema = z.object({
  accrualStartMonth: z.number().int().min(1).max(12),
  accrualMonths: z.number().int().min(1).max(24),
  windowMonths: z.number().int().min(1).max(36),
  statutoryDaysPerYear: z.number().min(0).max(366),
  specialDaysPerYear: z.number().min(0).max(366),
  carryOverMaxDays: z.number().min(0).max(366),
  monthlyDayOverrides: z.record(
    z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Use a month as YYYY-MM"),
    z.number().min(0).max(31),
  ),
});

export const settingsSchema = z.object({
  locale: z.enum(["en", "da"]),
  norms: z.array(normRuleSchema),
  breaks: z.array(breakRuleSchema),
  flex: z.object({
    reset: flexResetSchema,
    carryOver: z.boolean(),
    targetMinutes: minutesSchema.nullable(),
  }),
  vacation: vacationConfigSchema,
  defaultProjectId: z.string().nullable(),
  defaultTaskTypeId: z.string().nullable(),
  defaultOfficeId: z.string().nullable(),
});

// ── vacation ledger ────────────────────────────────────────
export const vacationYearSchema = z.object({
  id: z.string(),
  startsOn: isoDateSchema,
  expiresOn: isoDateSchema,
  closedAt: instantSchema.nullable(),
});

export const vacationLotSchema = z.object({
  id: z.string(),
  yearId: z.string(),
  kind: z.enum(["statutory", "special", "carried"]),
  label: z.string(),
  grantedDays: z.number(),
  expiresOn: isoDateSchema,
});

// ── adjustments & history ──────────────────────────────────
export const flexAdjustmentSchema = z.object({
  id: z.string(),
  effectiveOn: isoDateSchema,
  minutes: z.number(),
  reason: z.string(),
  createdAt: instantSchema,
});

export const yearCloseSchema = z.object({
  id: z.string(),
  vacationYearId: z.string(),
  closedAt: instantSchema,
  carriedDays: z.number(),
  forfeitedDays: z.number(),
  flexCarriedMinutes: z.number(),
  note: z.string(),
});

export const changeRecordSchema = z.object({
  id: z.string(),
  at: instantSchema,
  entity: z.enum([
    "entry",
    "project",
    "office",
    "taskType",
    "holiday",
    "settings",
    "flex",
    "vacation",
  ]),
  entityId: z.string(),
  action: z.enum(["create", "update", "delete"]),
  before: z.unknown().nullable(),
  after: z.unknown().nullable(),
});

// ── root ───────────────────────────────────────────────────
export const databaseSchema = z.object({
  schemaVersion: z.number().int(),
  settings: settingsSchema,
  offices: z.array(officeSchema),
  projects: z.array(projectSchema),
  taskTypes: z.array(taskTypeSchema),
  holidays: z.array(holidaySchema),
  entries: z.array(entrySchema),
  vacationYears: z.array(vacationYearSchema),
  vacationLots: z.array(vacationLotSchema),
  flexAdjustments: z.array(flexAdjustmentSchema),
  yearCloses: z.array(yearCloseSchema),
  changeLog: z.array(changeRecordSchema),
});

/** Parse untrusted JSON into a `Database`, throwing a `ZodError` on drift. */
export function parseDatabase(input: unknown): Database {
  return databaseSchema.parse(input) as Database;
}

type Assert<T extends true> = T;

/**
 * Compile-time proof that the schema and `Database` describe the same shape:
 * each side must be assignable to the other. If either drifts,
 * `pnpm --filter @monoprojects/tid-schema typecheck` fails here.
 */
export type DatabaseDriftCheck = [
  Assert<z.infer<typeof databaseSchema> extends Database ? true : false>,
  Assert<Database extends z.infer<typeof databaseSchema> ? true : false>,
];

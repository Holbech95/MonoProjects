import {
  absenceKindSchema,
  breakRuleSchema,
  flexResetSchema,
  isoDateSchema,
  MAX_KM,
  normRuleSchema,
  officeKindSchema,
  sickCategorySchema,
  transportSchema,
  vacationConfigSchema,
  type EntryInput,
  type SettingsPatch,
} from "@monoprojects/tid-schema";
import { z } from "zod";

/**
 * Request payloads. They are deliberately separate from the stored schemas in
 * `@monoprojects/tid-schema`: a create has no id yet, a patch is partial, and
 * `source` on a holiday is the server's decision, never the client's.
 *
 * Create and patch schemas are built from the same `*Fields` object. Applying
 * defaults on a create schema and then `.partial()` would be wrong: zod still
 * fills a default for an absent key, so an empty PATCH would silently reset
 * every field to its default instead of being rejected as empty.
 */

const minutes = z
  .number()
  .int()
  .min(0, "Minutes cannot be negative")
  .max(24 * 60);
const days = z.number().min(0, "Days cannot be negative").max(31);
const monthKey = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Use a month as YYYY-MM");

// ── catalogues ─────────────────────────────────────────────
const officeFields = {
  name: z.string().trim().min(1, "An office needs a name").max(80),
  kind: officeKindSchema,
  distanceFromHomeKm: z.number().min(0).max(MAX_KM).nullable(),
  travelRelevant: z.boolean(),
  active: z.boolean(),
};

export const officeCreateSchema = z.object({
  ...officeFields,
  kind: officeFields.kind.default("secondary"),
  distanceFromHomeKm: officeFields.distanceFromHomeKm.default(null),
  travelRelevant: officeFields.travelRelevant.default(false),
  active: officeFields.active.default(true),
});

export const officePatchSchema = z.object(officeFields).partial();

const projectFields = {
  number: z.string().trim().min(1, "A project needs a number").max(40),
  name: z.string().trim().max(200),
  colour: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a colour as #rrggbb"),
  active: z.boolean(),
};

export const projectCreateSchema = z.object({
  ...projectFields,
  name: projectFields.name.default(""),
  colour: projectFields.colour.default("#0f766e"),
  active: projectFields.active.default(true),
});

export const projectPatchSchema = z.object(projectFields).partial();

const taskTypeFields = {
  name: z.string().trim().min(1, "A task type needs a name").max(80),
  active: z.boolean(),
};

export const taskTypeCreateSchema = z.object({
  ...taskTypeFields,
  active: taskTypeFields.active.default(true),
});

export const taskTypePatchSchema = z.object(taskTypeFields).partial();

const holidayFields = {
  date: isoDateSchema,
  name: z.string().trim().min(1, "A holiday needs a name").max(120),
  normMinutes: minutes,
};

export const holidayCreateSchema = z.object({
  ...holidayFields,
  normMinutes: holidayFields.normMinutes.default(0),
});

export const holidayPatchSchema = z.object(holidayFields).partial();

// ── entries ────────────────────────────────────────────────
// A day is replaced wholesale, never patched field by field: the grid owns the
// whole row, and half an entry (times without a break, a segment without its
// project) is not a state it can render. The server therefore validates the
// complete input and keeps `id`, the timestamps and `deletedAt` for itself.
const clockTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use a time as HH:MM");

const segmentFields = {
  order: z.number().int().min(0).max(3),
  officeId: z.string().min(1),
  transport: transportSchema,
  start: clockTime.nullable(),
  end: clockTime.nullable(),
  minutes: z
    .number()
    .int()
    .min(0)
    .max(24 * 60)
    .nullable(),
  km: z.number().min(0).max(MAX_KM).nullable().default(null),
  projectId: z.string().min(1),
  taskTypeId: z.string().min(1).nullable(),
};

const FRACTIONS = [0.25, 0.5, 0.75, 1];

const absenceFields = {
  date: isoDateSchema,
  fraction: z.number().refine((value) => FRACTIONS.includes(value), "Use 0.25, 0.5, 0.75 or 1"),
  lotId: z.string().min(1).nullable(),
  costMinutes: z
    .number()
    .int()
    .min(0)
    .max(24 * 60),
  sickCategory: sickCategorySchema.nullable(),
  reason: z.string().trim().max(500),
  note: z.string().max(2000),
};

export const entryInputSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("work"),
    date: isoDateSchema,
    segments: z
      .array(z.object(segmentFields))
      .min(1, "A work day needs at least one segment")
      .max(4, "A day has at most four segments"),
    breakTaken: z.boolean(),
    breakMinutes: z
      .number()
      .int()
      .min(0)
      .max(24 * 60),
    note: z.string().max(2000),
  }),
  z.object({
    kind: absenceKindSchema,
    ...absenceFields,
  }),
]);

/**
 * The wire payload and the shared `EntryInput` must stay one shape, so the app
 * cannot send a field the server drops (or the server demand one the app omits).
 */
export type EntryInputDriftCheck = [
  Assert<z.infer<typeof entryInputSchema> extends EntryInput ? true : false>,
  Assert<EntryInput extends z.infer<typeof entryInputSchema> ? true : false>,
];

/** `POST /api/flex/adjustments` — a dated correction, signed and non-zero. */
export const flexAdjustmentCreateSchema = z.object({
  effectiveOn: isoDateSchema,
  minutes: z
    .number()
    .int()
    .min(-24 * 60)
    .max(24 * 60)
    .refine((value) => value !== 0, "A correction needs a non-zero amount"),
  reason: z.string().trim().max(500),
});

/** `POST /api/vacation/close-year` — the id names the window, the note is free text. */
export const closeRequestSchema = z.object({
  vacationYearId: z.string().min(1),
  note: z.string().max(500).default(""),
});

// ── settings ───────────────────────────────────────────────
const vacationPatchSchema = vacationConfigSchema
  .omit({ monthlyDayOverrides: true })
  .extend({ monthlyDayOverrides: z.record(monthKey, days) })
  .partial();

export const settingsPatchSchema = z
  .object({
    locale: z.enum(["en", "da"]).optional(),
    norms: z.array(normRuleSchema).max(200).optional(),
    breaks: z.array(breakRuleSchema).max(200).optional(),
    flex: z
      .object({
        reset: flexResetSchema,
        carryOver: z.boolean(),
        // A flex balance is routinely negative, so this one is signed.
        targetMinutes: z
          .number()
          .int()
          .min(-24 * 60)
          .max(24 * 60)
          .nullable(),
      })
      .partial()
      .optional(),
    vacation: vacationPatchSchema.optional(),
    defaultProjectId: z.string().nullable().optional(),
    defaultTaskTypeId: z.string().nullable().optional(),
    defaultOfficeId: z.string().nullable().optional(),
  })
  .strict();

type Assert<T extends true> = T;

/**
 * Compile-time proof that the zod payload and the shared `SettingsPatch` type
 * describe the same shape, so the app and the server cannot drift apart.
 */
export type SettingsPatchDriftCheck = [
  Assert<z.infer<typeof settingsPatchSchema> extends SettingsPatch ? true : false>,
  Assert<SettingsPatch extends z.infer<typeof settingsPatchSchema> ? true : false>,
];

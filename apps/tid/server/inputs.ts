import {
  breakRuleSchema,
  flexResetSchema,
  isoDateSchema,
  normRuleSchema,
  officeKindSchema,
  vacationConfigSchema,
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
  distanceFromHomeKm: z.number().min(0).max(10_000).nullable(),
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

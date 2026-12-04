import {
  breakRuleSchema,
  flexResetSchema,
  normRuleSchema,
  officeKindSchema,
  vacationConfigSchema,
} from "@monoprojects/tid-schema";
import { z } from "zod";

/**
 * Request payloads. They are deliberately separate from the stored schemas in
 * `@monoprojects/tid-schema`: a create has no id yet, a patch is partial, and
 * `source` on a holiday is the server's decision, never the client's.
 */

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date as YYYY-MM-DD")
  .refine((value) => !Number.isNaN(Date.parse(value)), "Use a real date (YYYY-MM-DD)");

const minutes = z
  .number()
  .int()
  .min(0, "Minutes cannot be negative")
  .max(24 * 60);
const days = z.number().min(0, "Days cannot be negative").max(366);
const monthKey = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Use a month as YYYY-MM");

// ── catalogues ─────────────────────────────────────────────
export const officeCreateSchema = z.object({
  name: z.string().trim().min(1, "An office needs a name").max(80),
  kind: officeKindSchema.default("secondary"),
  distanceFromHomeKm: z.number().min(0).max(10_000).nullable().default(null),
  travelRelevant: z.boolean().default(false),
  active: z.boolean().default(true),
});

export const officePatchSchema = officeCreateSchema.partial();

export const projectCreateSchema = z.object({
  number: z.string().trim().min(1, "A project needs a number").max(40),
  name: z.string().trim().max(200).default(""),
  colour: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, "Use a colour as #rrggbb")
    .default("#0f766e"),
  active: z.boolean().default(true),
});

export const projectPatchSchema = projectCreateSchema.partial();

export const taskTypeCreateSchema = z.object({
  name: z.string().trim().min(1, "A task type needs a name").max(80),
  active: z.boolean().default(true),
});

export const taskTypePatchSchema = taskTypeCreateSchema.partial();

export const holidayCreateSchema = z.object({
  date: isoDate,
  name: z.string().trim().min(1, "A holiday needs a name").max(120),
  normMinutes: minutes.default(0),
});

export const holidayPatchSchema = holidayCreateSchema.partial();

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
        targetMinutes: minutes.nullable(),
      })
      .partial()
      .optional(),
    vacation: vacationPatchSchema.optional(),
    defaultProjectId: z.string().nullable().optional(),
    defaultTaskTypeId: z.string().nullable().optional(),
    defaultOfficeId: z.string().nullable().optional(),
  })
  .strict();

export type SettingsPatch = z.infer<typeof settingsPatchSchema>;

import {
  settingsSchema,
  sortByEffectiveFrom,
  type Database,
  type Settings,
  type SettingsPatch,
} from "@monoprojects/tid-schema";

import { ApiError, describeZodError } from "./errors.ts";

/**
 * The settings write path: a partial patch is merged over the stored settings
 * and the result is validated as a whole, so a patch can never leave the file
 * in a state the rest of the app cannot read.
 */
export function mergeSettings(current: Settings, patch: SettingsPatch): Settings {
  return {
    locale: patch.locale ?? current.locale,
    norms: patch.norms ?? current.norms,
    breaks: patch.breaks ?? current.breaks,
    flex: { ...current.flex, ...patch.flex },
    vacation: {
      ...current.vacation,
      ...patch.vacation,
      // A record is a value, not a namespace: a sent map replaces the old one,
      // so removing an override is expressible over the API.
      monthlyDayOverrides:
        patch.vacation?.monthlyDayOverrides ?? current.vacation.monthlyDayOverrides,
    },
    defaultProjectId:
      patch.defaultProjectId === undefined ? current.defaultProjectId : patch.defaultProjectId,
    defaultTaskTypeId:
      patch.defaultTaskTypeId === undefined ? current.defaultTaskTypeId : patch.defaultTaskTypeId,
    defaultOfficeId:
      patch.defaultOfficeId === undefined ? current.defaultOfficeId : patch.defaultOfficeId,
  };
}

function assertMinutes(value: number, where: string): void {
  if (!Number.isInteger(value) || value < 0 || value > 24 * 60) {
    throw new ApiError(400, `${where}: minutes must be a whole number between 0 and 1440.`);
  }
}

function assertUniqueEffectiveDates(rules: { effectiveFrom: string }[], label: string): void {
  const seen = new Set<string>();

  for (const rule of rules) {
    if (seen.has(rule.effectiveFrom)) {
      throw new ApiError(
        400,
        `${label}: more than one rule starts on ${rule.effectiveFrom}. Keep one per date.`,
      );
    }

    seen.add(rule.effectiveFrom);
  }
}

/** Validate a merged settings block against the schema and the catalogues. */
export function validateSettings(db: Database, settings: Settings): Settings {
  const parsed = settingsSchema.safeParse(settings);

  if (!parsed.success) {
    throw new ApiError(400, describeZodError(parsed.error), { issues: parsed.error.issues });
  }

  const value = parsed.data as Settings;

  if (value.norms.length === 0) throw new ApiError(400, "At least one norm rule is required.");
  if (value.breaks.length === 0) throw new ApiError(400, "At least one break rule is required.");

  assertUniqueEffectiveDates(value.norms, "Norm rules");
  assertUniqueEffectiveDates(value.breaks, "Break rules");

  for (const rule of value.norms) {
    for (const minutes of rule.weekdayMinutes) {
      assertMinutes(minutes, `Norm rule ${rule.effectiveFrom}`);
    }
  }

  for (const rule of value.breaks) {
    assertMinutes(rule.defaultMinutes, `Break rule ${rule.effectiveFrom}`);
    assertMinutes(rule.thresholdMinutes, `Break rule ${rule.effectiveFrom}`);
  }

  if (value.defaultOfficeId && !db.offices.some((office) => office.id === value.defaultOfficeId)) {
    throw new ApiError(400, "The default office does not exist.");
  }

  if (
    value.defaultProjectId &&
    !db.projects.some((project) => project.id === value.defaultProjectId)
  ) {
    throw new ApiError(400, "The default project does not exist.");
  }

  if (
    value.defaultTaskTypeId &&
    !db.taskTypes.some((taskType) => taskType.id === value.defaultTaskTypeId)
  ) {
    throw new ApiError(400, "The default task type does not exist.");
  }

  return {
    ...value,
    norms: sortByEffectiveFrom(value.norms),
    breaks: sortByEffectiveFrom(value.breaks),
  };
}

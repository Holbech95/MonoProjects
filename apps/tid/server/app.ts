import { randomUUID } from "node:crypto";

import {
  settingsSchema,
  sortByEffectiveFrom,
  type ChangeRecord,
  type Database,
  type Holiday,
  type Office,
  type Project,
  type Settings,
  type TaskType,
  type WorkEntry,
} from "@monoprojects/tid-schema";
import { Hono, type Context } from "hono";
import { ZodError, type ZodType, type z } from "zod";

import { ApiError, describeZodError } from "./errors.ts";
import {
  holidayCreateSchema,
  holidayPatchSchema,
  officeCreateSchema,
  officePatchSchema,
  projectCreateSchema,
  projectPatchSchema,
  settingsPatchSchema,
  taskTypeCreateSchema,
  taskTypePatchSchema,
  type SettingsPatch,
} from "./inputs.ts";
import { currentMode, readDatabase, resolveDataDir, type TidMode } from "./store.ts";
import { appendChange, mutate, type DataContext } from "./write.ts";

export interface TidApi {
  app: Hono;
  mode: TidMode;
  dataDir: string;
}

// ── request plumbing ───────────────────────────────────────
async function readJson(context: Context): Promise<unknown> {
  try {
    return await context.req.json();
  } catch {
    throw new ApiError(400, "The request body must be valid JSON.");
  }
}

async function payload<S extends ZodType>(context: Context, schema: S): Promise<z.output<S>> {
  const parsed = schema.safeParse(await readJson(context));

  if (!parsed.success) {
    throw new ApiError(400, describeZodError(parsed.error), { issues: parsed.error.issues });
  }

  return parsed.data;
}

// ── catalogues ─────────────────────────────────────────────
interface CatalogueConfig<T extends { id: string }, C extends object, P extends object> {
  /** URL segment: `offices`, `projects`, `taskTypes`, `holidays`. */
  path: string;
  entity: ChangeRecord["entity"];
  noun: string;
  collection: (db: Database) => T[];
  createSchema: ZodType<C>;
  patchSchema: ZodType<P>;
  make: (input: C, id: string) => T;
  apply: (current: T, input: P) => T;
  checkWrite?: (db: Database, row: T) => void;
  checkDelete?: (db: Database, row: T) => void;
  afterDelete?: (db: Database, row: T) => void;
}

/**
 * POST / PATCH /:id / DELETE /:id for one catalogue. Every branch goes through
 * `mutate` + `appendChange`, so a catalogue edit can never skip the change log.
 * Responses carry the whole settings block as well, because deleting a row can
 * clear a default that pointed at it.
 */
function registerCatalogue<T extends { id: string }, C extends object, P extends object>(
  app: Hono,
  context: DataContext,
  config: CatalogueConfig<T, C, P>,
): void {
  const items = `/api/${config.path}`;
  const missing = (id: string) =>
    new ApiError(404, `No ${config.noun.toLowerCase()} with id ${id}.`);

  app.post(items, async (request) => {
    const input = await payload(request, config.createSchema);

    const item = mutate(context, (db) => {
      const created = config.make(input, `${config.entity}-${randomUUID()}`);
      config.checkWrite?.(db, created);
      config.collection(db).push(created);
      appendChange(db, {
        entity: config.entity,
        entityId: created.id,
        action: "create",
        before: null,
        after: created,
      });
      return created;
    });

    return request.json({ item }, 201);
  });

  app.patch(`${items}/:id`, async (request) => {
    const id = request.req.param("id");
    const input = await payload(request, config.patchSchema);

    const item = mutate(context, (db) => {
      const rows = config.collection(db);
      const index = rows.findIndex((row) => row.id === id);

      if (index === -1) throw missing(id);

      const before = rows[index]!;
      const after = config.apply(before, input);
      config.checkWrite?.(db, after);

      rows[index] = after;
      appendChange(db, { entity: config.entity, entityId: id, action: "update", before, after });
      return after;
    });

    return request.json({ item });
  });

  app.delete(`${items}/:id`, (request) => {
    const id = request.req.param("id");

    const result = mutate(context, (db) => {
      const rows = config.collection(db);
      const index = rows.findIndex((row) => row.id === id);

      if (index === -1) throw missing(id);

      const row = rows[index]!;
      config.checkDelete?.(db, row);

      rows.splice(index, 1);
      appendChange(db, {
        entity: config.entity,
        entityId: id,
        action: "delete",
        before: row,
        after: null,
      });
      config.afterDelete?.(db, row);

      return { id, settings: db.settings };
    });

    return request.json(result);
  });
}

type DefaultField = "defaultOfficeId" | "defaultProjectId" | "defaultTaskTypeId";

/** A row that was somebody's default cannot leave a dangling reference. */
function clearDefault(db: Database, field: DefaultField, id: string): void {
  if (db.settings[field] !== id) return;

  const before = db.settings;
  const after: Settings = { ...db.settings, [field]: null };

  db.settings = after;
  appendChange(db, {
    entity: "settings",
    entityId: "settings",
    action: "update",
    before,
    after,
  });
}

function countLiveEntries(db: Database, matches: (entry: WorkEntry) => boolean): number {
  return db.entries.filter(
    (entry) => entry.kind === "work" && entry.deletedAt === null && matches(entry),
  ).length;
}

function duplicateProjectNumber(db: Database, project: Project): void {
  const clash = db.projects.find(
    (existing) => existing.id !== project.id && existing.number === project.number,
  );

  if (clash) {
    throw new ApiError(
      409,
      `Project number ${project.number} already exists (${clash.name || "no name"}).`,
      { projectId: clash.id },
    );
  }
}

function duplicateHolidayDate(db: Database, holiday: Holiday): void {
  const clash = db.holidays.find(
    (existing) => existing.id !== holiday.id && existing.date === holiday.date,
  );

  if (clash) {
    throw new ApiError(409, `${holiday.date} already has a holiday: ${clash.name}.`, {
      holidayId: clash.id,
    });
  }
}

// ── settings ───────────────────────────────────────────────
function mergeSettings(current: Settings, patch: SettingsPatch): Settings {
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

function validateSettings(db: Database, settings: Settings): Settings {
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

/**
 * Resolving the directory (and reading the file once) happens at module load so
 * a bad path or corrupt JSON fails at boot rather than on the first request.
 */
export function createApi(): TidApi {
  const mode = currentMode();
  const dataDir = resolveDataDir(mode);

  readDatabase(dataDir, mode); // fail loudly at boot

  const context: DataContext = { dataDir, mode };
  const app = new Hono();

  app.onError((error, request) => {
    if (error instanceof ApiError) {
      return request.json({ error: error.message, ...error.details }, error.status);
    }

    if (error instanceof ZodError) {
      return request.json({ error: describeZodError(error) }, 400);
    }

    console.error("tid api:", error);
    return request.json({ error: "The server could not complete that write." }, 500);
  });

  app.get("/api/health", (request) => request.json({ ok: true, mode }));

  app.get("/api/db", (request) => request.json({ mode, database: readDatabase(dataDir, mode) }));

  // ── settings ─────────────────────────────────────────────
  app.get("/api/settings", (request) =>
    request.json({ settings: readDatabase(dataDir, mode).settings }),
  );

  app.put("/api/settings", async (request) => {
    const patch = await payload(request, settingsPatchSchema);

    const settings = mutate(context, (db) => {
      const before = db.settings;
      const after = validateSettings(db, mergeSettings(before, patch));

      db.settings = after;
      appendChange(db, {
        entity: "settings",
        entityId: "settings",
        action: "update",
        before,
        after,
      });

      return after;
    });

    return request.json({ settings });
  });

  // ── catalogues ───────────────────────────────────────────
  registerCatalogue<
    Office,
    z.output<typeof officeCreateSchema>,
    z.output<typeof officePatchSchema>
  >(app, context, {
    path: "offices",
    entity: "office",
    noun: "Office",
    collection: (db) => db.offices,
    createSchema: officeCreateSchema,
    patchSchema: officePatchSchema,
    make: (input, id) => ({ id, ...input }),
    apply: (current, input) => ({ ...current, ...input }),
    checkDelete: (db, office) => {
      const count = countLiveEntries(db, (entry) =>
        entry.segments.some((segment) => segment.officeId === office.id),
      );

      if (count > 0) {
        throw new ApiError(
          409,
          `Cannot delete "${office.name}": ${count} live ${
            count === 1 ? "entry uses" : "entries use"
          } it. Deactivate it instead.`,
          { count },
        );
      }
    },
    afterDelete: (db, office) => clearDefault(db, "defaultOfficeId", office.id),
  });

  registerCatalogue<
    Project,
    z.output<typeof projectCreateSchema>,
    z.output<typeof projectPatchSchema>
  >(app, context, {
    path: "projects",
    entity: "project",
    noun: "Project",
    collection: (db) => db.projects,
    createSchema: projectCreateSchema,
    patchSchema: projectPatchSchema,
    make: (input, id) => ({ id, ...input }),
    apply: (current, input) => ({ ...current, ...input }),
    checkWrite: duplicateProjectNumber,
    checkDelete: (db, project) => {
      const count = countLiveEntries(db, (entry) =>
        entry.segments.some((segment) => segment.projectId === project.id),
      );

      if (count > 0) {
        throw new ApiError(
          409,
          `Cannot delete project ${project.number}: ${count} live ${
            count === 1 ? "entry uses" : "entries use"
          } it. Deactivate it instead.`,
          { count },
        );
      }
    },
    afterDelete: (db, project) => clearDefault(db, "defaultProjectId", project.id),
  });

  registerCatalogue<
    TaskType,
    z.output<typeof taskTypeCreateSchema>,
    z.output<typeof taskTypePatchSchema>
  >(app, context, {
    path: "taskTypes",
    entity: "taskType",
    noun: "Task type",
    collection: (db) => db.taskTypes,
    createSchema: taskTypeCreateSchema,
    patchSchema: taskTypePatchSchema,
    make: (input, id) => ({ id, ...input }),
    apply: (current, input) => ({ ...current, ...input }),
    checkDelete: (db, taskType) => {
      const count = countLiveEntries(db, (entry) =>
        entry.segments.some((segment) => segment.taskTypeId === taskType.id),
      );

      if (count > 0) {
        throw new ApiError(
          409,
          `Cannot delete "${taskType.name}": ${count} live ${
            count === 1 ? "entry uses" : "entries use"
          } it. Deactivate it instead.`,
          { count },
        );
      }
    },
    afterDelete: (db, taskType) => clearDefault(db, "defaultTaskTypeId", taskType.id),
  });

  registerCatalogue<
    Holiday,
    z.output<typeof holidayCreateSchema>,
    z.output<typeof holidayPatchSchema>
  >(app, context, {
    path: "holidays",
    entity: "holiday",
    noun: "Holiday",
    collection: (db) => db.holidays,
    createSchema: holidayCreateSchema,
    patchSchema: holidayPatchSchema,
    make: (input, id) => ({ id, ...input, source: "manual" }),
    apply: (current, input) => {
      if (current.source === "generated") {
        throw new ApiError(
          409,
          `"${current.name}" was generated by the holiday import; generated holidays are read-only.`,
        );
      }

      return { ...current, ...input };
    },
    checkWrite: duplicateHolidayDate,
    checkDelete: (_db, holiday) => {
      if (holiday.source === "generated") {
        throw new ApiError(
          409,
          `"${holiday.name}" was generated by the holiday import; generated holidays are read-only.`,
        );
      }
    },
  });

  return { app, mode, dataDir };
}

export const api = createApi();

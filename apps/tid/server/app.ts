import { randomUUID } from "node:crypto";

import {
  type ChangeRecord,
  type Database,
  type FlexAdjustment,
  type Holiday,
  type Office,
  type Project,
  type Settings,
  type TaskType,
  type WorkEntry,
} from "@monoprojects/tid-schema";
import { Hono } from "hono";
import { ZodError, type ZodType, type z } from "zod";

import { ApiError, describeZodError } from "./errors.ts";
import { registerEntries } from "./entries.ts";
import { readPayload } from "./request.ts";
import {
  closeRequestSchema,
  flexAdjustmentCreateSchema,
  holidayCreateSchema,
  holidayPatchSchema,
  officeCreateSchema,
  officePatchSchema,
  projectCreateSchema,
  projectPatchSchema,
  settingsPatchSchema,
  taskTypeCreateSchema,
  taskTypePatchSchema,
} from "./inputs.ts";
import { mergeSettings, validateSettings } from "./settings.ts";
import { currentMode, readDatabase, resolveDataDir, writeDatabase, type TidMode } from "./store.ts";
import { localToday } from "../src/lib/format.ts";
import { closePreview, closeVacationYear, currentWindow, materializeLedger } from "./vacation.ts";
import { appendChange, mutate, type DataContext } from "./write.ts";

export interface TidApi {
  app: Hono;
  mode: TidMode;
  dataDir: string;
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
    const input = await readPayload(request, config.createSchema);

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
    const input = await readPayload(request, config.patchSchema);
    assertHasFields(input);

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

interface ReferenceCount {
  total: number;
  deleted: number;
}

/**
 * Every entry that points at a catalogue row, live or soft-deleted. Deleted
 * entries are restorable (spec §4.12), so a catalogue delete that ignores
 * them would leave a restore pointing at nothing.
 */
function countReferencingEntries(
  db: Database,
  matches: (entry: WorkEntry) => boolean,
): ReferenceCount {
  let total = 0;
  let deleted = 0;

  for (const entry of db.entries) {
    if (entry.kind !== "work" || !matches(entry)) continue;

    total += 1;
    if (entry.deletedAt !== null) deleted += 1;
  }

  return { total, deleted };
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

// ── write guards ───────────────────────────────────────────
function assertHasFields(input: object): void {
  if (Object.keys(input).length === 0) {
    throw new ApiError(400, "Nothing to update: send at least one field.");
  }
}

/** One 409 shape for every catalogue that an entry still points at. */
function refuseDeleteWhenReferenced(what: string, count: ReferenceCount): void {
  if (count.total === 0) return;

  const restorable = count.deleted > 0 ? ` (${count.deleted} of them deleted but restorable)` : "";

  throw new ApiError(
    409,
    `Cannot delete ${what}: ${count.total} ${
      count.total === 1 ? "entry uses" : "entries use"
    } it${restorable}. Deactivate it instead.`,
    { count: count.total, deleted: count.deleted },
  );
}

/**
 * Materialise the vacation ledger at boot. It is derived data, so it does not
 * go through the change log; a conflict here means a config edit rewrote rows
 * that already carry spend, which is a warning rather than a refusal to start.
 */
function syncLedger(dataDir: string, mode: TidMode): void {
  const db = readDatabase(dataDir, mode);
  const result = materializeLedger(db, localToday());
  const changed =
    result.createdYears.length > 0 ||
    result.createdLots > 0 ||
    result.updatedLots > 0 ||
    result.removedLots > 0;

  if (changed) writeDatabase(dataDir, db, mode);

  for (const conflict of result.conflicts) console.warn(`tid: ${conflict}`);
}

/**
 * Resolving the directory (and reading the file once) happens at module load so
 * a bad path or corrupt JSON fails at boot rather than on the first request.
 */
export function createApi(): TidApi {
  const mode = currentMode();
  const dataDir = resolveDataDir(mode);

  readDatabase(dataDir, mode); // fail loudly at boot
  syncLedger(dataDir, mode);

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
    const patch = await readPayload(request, settingsPatchSchema);
    assertHasFields(patch);

    const settings = mutate(context, (db) => {
      const before = db.settings;
      const after = validateSettings(db, mergeSettings(before, patch));

      db.settings = after;

      // The ledger is derived from these settings: rebuild it in the same write,
      // and refuse the change when it would rewrite lots that already carry spend.
      const ledger = materializeLedger(db, localToday());

      if (ledger.conflicts.length > 0) {
        throw new ApiError(409, ledger.conflicts.join(" "));
      }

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

  // ── vacation close ───────────────────────────────────────
  app.get("/api/vacation/close-preview", (request) => {
    const db = readDatabase(dataDir, mode);
    const today = localToday();
    const yearId = request.req.query("year") ?? currentWindow(db, today).id;

    return request.json({ preview: closePreview(db, yearId, today) });
  });

  app.post("/api/vacation/close-year", async (request) => {
    const input = await readPayload(request, closeRequestSchema);
    const today = localToday();

    const result = mutate(context, (db) => {
      const closed = closeVacationYear(db, input.vacationYearId, today, input.note);

      appendChange(db, {
        entity: "vacation",
        entityId: closed.close.id,
        action: "create",
        before: null,
        after: closed.close,
      });

      return closed;
    });

    return request.json(result, 201);
  });

  // ── flex corrections ─────────────────────────────────────
  app.post("/api/flex/adjustments", async (request) => {
    const input = await readPayload(request, flexAdjustmentCreateSchema);

    const adjustment = mutate(context, (db) => {
      const created: FlexAdjustment = {
        id: `flex-${randomUUID()}`,
        ...input,
        createdAt: new Date().toISOString(),
      };

      db.flexAdjustments.push(created);
      appendChange(db, {
        entity: "flex",
        entityId: created.id,
        action: "create",
        before: null,
        after: created,
      });

      return created;
    });

    return request.json({ adjustment }, 201);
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
    checkDelete: (db, office) =>
      refuseDeleteWhenReferenced(
        `"${office.name}"`,
        countReferencingEntries(db, (entry) =>
          entry.segments.some((segment) => segment.officeId === office.id),
        ),
      ),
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
    checkDelete: (db, project) =>
      refuseDeleteWhenReferenced(
        `project ${project.number}`,
        countReferencingEntries(db, (entry) =>
          entry.segments.some((segment) => segment.projectId === project.id),
        ),
      ),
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
    checkDelete: (db, taskType) =>
      refuseDeleteWhenReferenced(
        `"${taskType.name}"`,
        countReferencingEntries(db, (entry) =>
          entry.segments.some((segment) => segment.taskTypeId === taskType.id),
        ),
      ),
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

  // ── entries ──────────────────────────────────────────────
  registerEntries(app, context);

  return { app, mode, dataDir };
}

export const api = createApi();

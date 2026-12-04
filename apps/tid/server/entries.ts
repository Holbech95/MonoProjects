import { randomUUID } from "node:crypto";

import {
  type AbsenceEntry,
  type Database,
  dayNormMinutes,
  type Entry,
  type EntryInput,
  type ISODate,
  type WorkEntry,
  type WorkSegment,
} from "@monoprojects/tid-schema";
import type { Hono } from "hono";

import { ApiError } from "./errors.ts";
import { entryInputSchema } from "./inputs.ts";
import { readPayload } from "./request.ts";
import { resolveLotId } from "./vacation.ts";
import { appendChange, mutate, type DataContext } from "./write.ts";
import { liveEntry, vacationYearContaining } from "../src/lib/calc.ts";

/**
 * The entry endpoints (spec §6): one live entry per date, replaced wholesale,
 * soft-deleted, restorable. Every branch reads fresh inside `mutate` and logs a
 * change record, so the per-day history drawer can replay any of them.
 */

/**
 * A vacation or special booking spends a lot at save time (rule 7), and every
 * absence records what it cost at the norm in force that day — so a day logged
 * under last year's schedule keeps its own number. The server owns both, which
 * is why a lot override is the only part of this the client can send.
 *
 * A closed window is spent out: its leftovers were carried or forfeited, so a
 * new booking there (or a change of lot on an old one) is refused. Editing the
 * note, reason or fraction of a booking that keeps its lot still works.
 */
function withAbsenceCost(db: Database, input: EntryInput): EntryInput {
  if (input.kind === "work") return input;

  const spends = input.kind === "vacation" || input.kind === "special_leave";
  const window = spends ? vacationYearContaining(db, input.date) : null;

  if (window !== null && window.closedAt !== null) {
    const existing = liveEntry(db, input.date);
    const keepsLot =
      existing !== null &&
      existing.kind !== "work" &&
      existing.kind === input.kind &&
      existing.lotId !== null &&
      existing.lotId === input.lotId;

    if (!keepsLot) {
      throw new ApiError(
        409,
        `The ${window.id} vacation year is closed; book the day in a window that is still open.`,
      );
    }
  }

  const costMinutes = Math.round(
    dayNormMinutes(db.settings, input.date, db.holidays) * input.fraction,
  );

  if (input.kind === "sick" || input.kind === "flex_off") {
    return { ...input, costMinutes, lotId: null };
  }

  return { ...input, costMinutes, lotId: resolveLotId(db, input.date, input.lotId) };
}

/** Store order as 0..n-1 whatever order the client sent them in. */
function normaliseSegments(segments: WorkSegment[]): WorkSegment[] {
  return [...segments]
    .sort((left, right) => left.order - right.order)
    .map((segment, index) => ({ ...segment, order: index }));
}

function assertReferences(db: Database, input: EntryInput): void {
  if (input.kind !== "work") return;

  const offices = new Set(db.offices.map((office) => office.id));
  const projects = new Set(db.projects.map((project) => project.id));
  const taskTypes = new Set(db.taskTypes.map((taskType) => taskType.id));

  input.segments.forEach((segment, index) => {
    const at = `segments.${index}`;

    if (!offices.has(segment.officeId)) {
      throw new ApiError(400, `${at}: no office with id ${segment.officeId}.`);
    }

    if (!projects.has(segment.projectId)) {
      throw new ApiError(400, `${at}: no project with id ${segment.projectId}.`);
    }

    if (segment.taskTypeId !== null && !taskTypes.has(segment.taskTypeId)) {
      throw new ApiError(400, `${at}: no task type with id ${segment.taskTypeId}.`);
    }

    if ((segment.start === null) !== (segment.end === null)) {
      throw new ApiError(400, `${at}: give both a start and an end, or neither.`);
    }

    if (segment.start === null && segment.minutes === null) {
      throw new ApiError(400, `${at}: a segment needs times or a duration.`);
    }
  });
}

/** Where an entry sits in the store, or a 404 the API can show. */
function indexOfEntry(db: Database, id: string): number {
  const index = db.entries.findIndex((entry) => entry.id === id);

  if (index === -1) {
    throw new ApiError(404, `No entry with id ${id}.`);
  }

  return index;
}

interface EntryMetadata {
  id: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

function withMetadata(input: EntryInput, metadata: EntryMetadata): Entry {
  if (input.kind === "work") {
    return {
      ...input,
      segments: normaliseSegments(input.segments),
      ...metadata,
    } satisfies WorkEntry;
  }

  return { ...input, ...metadata } satisfies AbsenceEntry;
}

export function registerEntries(app: Hono, context: DataContext): void {
  app.post("/api/entries", async (request) => {
    const input = await readPayload(request, entryInputSchema);

    const entry = mutate(context, (db) => {
      const prepared = withAbsenceCost(db, input);
      assertReferences(db, prepared);

      const occupant = liveEntry(db, prepared.date);
      if (occupant) {
        throw new ApiError(409, `${prepared.date} already has an entry. Edit it instead.`, {
          entryId: occupant.id,
        });
      }

      const now = new Date().toISOString();
      const created = withMetadata(prepared, {
        id: `entry-${randomUUID()}`,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      });

      db.entries.push(created);
      appendChange(db, {
        entity: "entry",
        entityId: created.id,
        action: "create",
        before: null,
        after: created,
      });

      return created;
    });

    return request.json({ entry }, 201);
  });

  app.patch("/api/entries/:date", async (request) => {
    const date = request.req.param("date");
    const input = await readPayload(request, entryInputSchema);

    if (input.date !== date) {
      throw new ApiError(400, `The body is for ${input.date} but the URL names ${date}.`);
    }

    const entry = mutate(context, (db) => {
      const prepared = withAbsenceCost(db, input);
      assertReferences(db, prepared);

      const occupant = liveEntry(db, date);
      if (!occupant) {
        throw new ApiError(404, `No live entry on ${date}. Create one first.`);
      }

      const index = db.entries.findIndex((row) => row.id === occupant.id);
      const before = db.entries[index]!;
      const after = withMetadata(prepared, {
        id: before.id,
        createdAt: before.createdAt,
        updatedAt: new Date().toISOString(),
        deletedAt: before.deletedAt,
      });

      db.entries[index] = after;
      appendChange(db, {
        entity: "entry",
        entityId: before.id,
        action: "update",
        before,
        after,
      });

      return after;
    });

    return request.json({ entry });
  });

  app.delete("/api/entries/:id", (request) => {
    const id = request.req.param("id");

    const entry = mutate(context, (db) => {
      const index = indexOfEntry(db, id);
      const before = db.entries[index]!;

      if (before.deletedAt !== null) {
        throw new ApiError(409, `Entry ${id} is already deleted. Restore it instead.`);
      }

      const after: Entry = { ...before, deletedAt: new Date().toISOString() };
      db.entries[index] = after;
      appendChange(db, {
        entity: "entry",
        entityId: id,
        action: "delete",
        before,
        after: null,
      });

      return after;
    });

    return request.json({ entry });
  });

  app.post("/api/entries/:id/restore", (request) => {
    const id = request.req.param("id");

    const entry = mutate(context, (db) => {
      const index = indexOfEntry(db, id);
      const before = db.entries[index]!;

      if (before.deletedAt === null) {
        throw new ApiError(409, `Entry ${id} is not deleted, so there is nothing to restore.`);
      }

      const occupant = liveEntry(db, before.date);
      if (occupant) {
        throw new ApiError(
          409,
          `${before.date} already has a live entry, so this one cannot come back.`,
          { entryId: occupant.id },
        );
      }

      const after: Entry = { ...before, deletedAt: null, updatedAt: new Date().toISOString() };
      db.entries[index] = after;
      appendChange(db, {
        entity: "entry",
        entityId: id,
        action: "update",
        before,
        after,
      });

      return after;
    });

    return request.json({ entry });
  });
}

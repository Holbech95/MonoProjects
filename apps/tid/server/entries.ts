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

interface SpendSnapshot {
  kind: "vacation" | "special_leave";
  lotId: string | null;
  fraction: number;
}

/** The spend a booking represents, or null for a work day or a non-lot absence. */
function spendOf(entry: Entry | EntryInput | null): SpendSnapshot | null {
  if (entry === null) return null;
  if (entry.kind !== "vacation" && entry.kind !== "special_leave") return null;

  return { kind: entry.kind, lotId: entry.lotId, fraction: entry.fraction };
}

function sameSpend(before: SpendSnapshot | null, after: SpendSnapshot | null): boolean {
  if (before === null || after === null) return before === after;

  return (
    before.kind === after.kind && before.lotId === after.lotId && before.fraction === after.fraction
  );
}

/**
 * A vacation or special booking spends a lot at save time (rule 7), and every
 * absence records what it cost at the norm in force that day — so a day logged
 * under last year's schedule keeps its own number. The server owns both, which
 * is why a lot override is the only part of this the client can send.
 *
 * A closed window is spent out: its leftovers were carried or forfeited, so its
 * spend is frozen. A booking there can change its note or reason, but not its
 * lot, fraction or kind, and it cannot be created, deleted or restored; a work
 * day cannot be turned into spend either. Refusing the frame and not its undo
 * is the trap — the whole shape changes or none of it does.
 */
function withAbsenceCost(db: Database, input: EntryInput): EntryInput {
  const existing = liveEntry(db, input.date);
  const window = vacationYearContaining(db, input.date);
  const before = spendOf(existing);
  const after = spendOf(input);

  if (window !== null && window.closedAt !== null && !sameSpend(before, after)) {
    throw new ApiError(
      409,
      `The ${window.id} vacation year is closed; its days cannot be booked, changed or removed.`,
    );
  }

  if (input.kind === "work") return input;

  // What a day consumed is its date and fraction. A lot or kind change does not
  // re-consume it, so the stored snapshot survives a reassignment; only a new
  // day or a different fraction is costed against the norm in force now.
  const keepsCost =
    existing !== null && existing.kind !== "work" && existing.fraction === input.fraction;
  const costMinutes = keepsCost
    ? existing.costMinutes
    : Math.round(dayNormMinutes(db.settings, input.date, db.holidays) * input.fraction);

  if (input.kind === "sick" || input.kind === "flex_off") {
    return { ...input, costMinutes, lotId: null };
  }

  return { ...input, costMinutes, lotId: resolveLotId(db, input.date, input.lotId) };
}

/**
 * Store order as 0..n-1 whatever order the client sent them in, and settle the
 * saved km (rule 10): a driven segment at a flagged office carries a number —
 * the one sent, else the office's distance — and nothing else carries km. A
 * client that omits km (an older row, or a fill that only wrote transport)
 * therefore cannot leave the record disagreeing with the SKAT page.
 */
function normaliseSegments(db: Database, segments: WorkSegment[]): WorkSegment[] {
  return [...segments]
    .sort((left, right) => left.order - right.order)
    .map((segment, index) => {
      const office = db.offices.find((row) => row.id === segment.officeId);
      const drove = office?.travelRelevant === true && segment.transport === "drove";

      return {
        ...segment,
        order: index,
        km: drove ? (segment.km ?? office?.distanceFromHomeKm ?? 0) : null,
      };
    });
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

/** A closed window's spend is frozen: a booking there cannot leave or come back. */
function assertSpendNotFrozen(db: Database, entry: Entry): void {
  if (entry.kind !== "vacation" && entry.kind !== "special_leave") return;

  const window = vacationYearContaining(db, entry.date);

  if (window !== null && window.closedAt !== null) {
    throw new ApiError(
      409,
      `The ${window.id} vacation year is closed; its days cannot be booked, changed or removed.`,
    );
  }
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

function withMetadata(db: Database, input: EntryInput, metadata: EntryMetadata): Entry {
  if (input.kind === "work") {
    return {
      ...input,
      segments: normaliseSegments(db, input.segments),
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
      const created = withMetadata(db, prepared, {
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
      const after = withMetadata(db, prepared, {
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

      assertSpendNotFrozen(db, before);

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

      assertSpendNotFrozen(db, before);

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

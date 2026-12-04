import { randomUUID } from "node:crypto";

import type { ChangeRecord, Database } from "@monoprojects/tid-schema";

import { readDatabase, writeDatabase, type TidMode } from "./store.ts";

export interface DataContext {
  dataDir: string;
  mode: TidMode;
}

/** Newest first, capped — the history drawer never reads the whole book. */
const CHANGE_LOG_LIMIT = 500;

/** The one place a `ChangeRecord` is built, so no write can bypass history. */
export function appendChange(db: Database, change: Omit<ChangeRecord, "id" | "at">): void {
  db.changeLog.unshift({
    id: randomUUID(),
    at: new Date().toISOString(),
    ...change,
  });

  if (db.changeLog.length > CHANGE_LOG_LIMIT) {
    db.changeLog.length = CHANGE_LOG_LIMIT;
  }
}

/**
 * Read–modify–write one mutation. Reading fresh inside the request means a
 * second tab's edit is never clobbered by a stale in-memory copy; a throw
 * before {@link writeDatabase} leaves the file exactly as it was.
 */
export function mutate<T>(context: DataContext, apply: (db: Database) => T): T {
  const db = readDatabase(context.dataDir, context.mode);
  const result = apply(db);
  writeDatabase(context.dataDir, db, context.mode);
  return result;
}

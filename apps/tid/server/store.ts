import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { createEmptyDatabase, databaseSchema, type Database } from "@monoprojects/tid-schema";

export type TidMode = "real" | "mock";

const serverDir = dirname(fileURLToPath(import.meta.url));

/** `apps/tid/server` → repo root. */
export const REPO_ROOT = resolve(serverDir, "../../..");
export const REAL_DATA_DIR = join(REPO_ROOT, "apps/tid/data");
export const MOCK_DATA_DIR = join(REPO_ROOT, "apps/tid/data-mock");

const DB_FILE = "db.json";
const BACKUP_DIR = "backups";
const BACKUPS_KEPT = 30;

export function currentMode(): TidMode {
  return process.env.TID_MODE === "mock" ? "mock" : "real";
}

/**
 * Realpath of `path`, tolerating segments that do not exist yet — the guard has
 * to answer before anything is created, so it resolves the deepest existing
 * ancestor and re-appends the rest.
 */
function canonical(path: string): string {
  let current = resolve(path);
  const tail: string[] = [];

  while (!existsSync(current)) {
    const parent = dirname(current);
    if (parent === current) break;
    tail.unshift(current.slice(parent.length + 1));
    current = parent;
  }

  return join(realpathSync(current), ...tail);
}

function isInside(child: string, parent: string): boolean {
  return child === parent || child.startsWith(`${parent}/`);
}

function refuse(message: string): never {
  console.error(`tid: ${message}`);
  process.exit(1);
}

/**
 * The two data directories must never be the same directory, in either
 * direction: mock mode writing into the real file (or a `TID_DATA_DIR` pointing
 * real mode at the fixtures) would either lose real hours or make mock data
 * look real. Checked with `realpath`, before any file is opened.
 */
function assertDirectoriesDisjoint(mode: TidMode, target: string): void {
  const real = canonical(REAL_DATA_DIR);
  const mock = canonical(MOCK_DATA_DIR);
  const actual = canonical(target);

  if (mode === "mock" && isInside(actual, real)) {
    refuse(
      `mock mode refuses ${actual}: that is the real data directory (${real}). Mock data lives in ${mock}.`,
    );
  }

  if (mode === "real" && isInside(actual, mock)) {
    refuse(
      `real mode refuses ${actual}: that is inside the mock data directory (${mock}). Refusing to write real hours into fixtures.`,
    );
  }

  // Spec §8 rule 2: mock mode writes only inside `data-mock/`. A TID_DATA_DIR
  // pointing anywhere else is refused rather than trusted.
  if (mode === "mock" && !isInside(actual, mock)) {
    refuse(`mock mode refuses ${actual}: mock data is confined to ${mock} (spec §8 rule 2).`);
  }
}

/** The data file must be gitignored, or real hours end up in a commit. */
function assertGitIgnored(dir: string): void {
  const dbPath = join(dir, DB_FILE);

  try {
    execFileSync("git", ["check-ignore", "-q", "--", dbPath], {
      cwd: REPO_ROOT,
      stdio: "ignore",
    });
  } catch {
    refuse(
      `refusing to start: ${dbPath} is not gitignored. Add it to .gitignore (and apps/tid/data/.gitignore) first.`,
    );
  }
}

/**
 * Resolve the data directory for `mode`, or exit non-zero before touching disk.
 * `TID_DATA_DIR` is relative to `process.cwd()`; otherwise the mode's default.
 */
export function resolveDataDir(mode: TidMode = currentMode()): string {
  const fallback = mode === "mock" ? MOCK_DATA_DIR : REAL_DATA_DIR;
  const configured = process.env.TID_DATA_DIR;
  const dir = configured ? resolve(process.cwd(), configured) : fallback;

  assertDirectoriesDisjoint(mode, dir);
  assertGitIgnored(dir);

  return dir;
}

export function databasePath(dir: string): string {
  return join(dir, DB_FILE);
}

/** Read + validate. Throws with the offending path rather than half-loading. */
export function readDatabase(dir: string, mode: TidMode = currentMode()): Database {
  const path = databasePath(dir);

  if (!existsSync(path)) {
    const empty = createEmptyDatabase();
    writeDatabase(dir, empty, mode);
    return empty;
  }

  let raw: unknown;

  try {
    raw = JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    refuse(`corrupt database at ${path}: ${(error as Error).message}`);
  }

  const parsed = databaseSchema.safeParse(raw);

  if (!parsed.success) {
    refuse(
      `database at ${path} does not match the schema:\n${JSON.stringify(parsed.error.issues, null, 2)}`,
    );
  }

  return parsed.data as Database;
}

/**
 * Write atomically: a temp file in the same directory, then `rename`. A crash
 * mid-write leaves the previous `db.json` intact instead of a truncated one.
 * Backups rotate once per day and are never taken in mock mode.
 */
export function writeDatabase(dir: string, db: Database, mode: TidMode = currentMode()): void {
  const path = databasePath(dir);
  const validated = databaseSchema.parse(db) as Database;

  mkdirSync(dir, { recursive: true });

  if (mode === "real" && existsSync(path)) {
    rotateBackup(dir, path);
  }

  const tempPath = join(dir, `.${DB_FILE}.${process.pid}.tmp`);
  writeFileSync(tempPath, `${JSON.stringify(validated, null, 2)}\n`, "utf8");
  renameSync(tempPath, path);
}

/** One copy per day, keeping the newest {@link BACKUPS_KEPT}. */
function rotateBackup(dir: string, dbPath: string): void {
  const backupDir = join(dir, BACKUP_DIR);
  const today = new Date().toISOString().slice(0, 10);
  const target = join(backupDir, `${today}.json`);

  mkdirSync(backupDir, { recursive: true });

  if (!existsSync(target)) {
    writeFileSync(target, readFileSync(dbPath, "utf8"), "utf8");
  }

  const backups = readdirSync(backupDir)
    .filter((name) => name.endsWith(".json"))
    .sort();

  for (const name of backups.slice(0, Math.max(0, backups.length - BACKUPS_KEPT))) {
    rmSync(join(backupDir, name), { force: true });
  }
}

/**
 * Hand-check tool, not a test — ticket 04's truth rail.
 *
 *   pnpm --filter @monoprojects/tid sanity              # current window
 *   pnpm --filter @monoprojects/tid sanity 2026-27      # one window
 *   TID_DATA_DIR=./data-mock pnpm --filter @monoprojects/tid sanity --as-of 2026-12-15
 *
 * Prints, for one vacation year: every lot (granted / used / remaining /
 * expiry) and each month's worked / norm / balance. It reads `TID_DATA_DIR`
 * so it can run against the mock fixture, and it recomputes everything from the
 * stored JSON through `src/lib/calc.ts` — the same functions the app renders.
 */
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  databaseSchema,
  type Database,
  formatMinutes,
  type ISODate,
} from "@monoprojects/tid-schema";

import {
  monthSummary,
  vacationStatus,
  vacationWindowSummary,
  vacationYearContaining,
} from "../src/lib/calc.ts";
import { formatDays } from "../src/lib/format.ts";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const appRoot = resolve(scriptDir, "..");

function argValue(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  return index === -1 ? undefined : process.argv[index + 1];
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function localToday(): ISODate {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

const mode = process.env.TID_MODE === "mock" ? "mock" : "real";
const dataDir = process.env.TID_DATA_DIR
  ? resolve(process.cwd(), process.env.TID_DATA_DIR)
  : join(appRoot, mode === "mock" ? "data-mock" : "data");
const path = join(dataDir, "db.json");

let raw: unknown;

try {
  raw = JSON.parse(readFileSync(path, "utf8"));
} catch (error) {
  console.error(`tid sanity: cannot read ${path}: ${(error as Error).message}`);
  process.exit(1);
}

const parsed = databaseSchema.safeParse(raw);

if (!parsed.success) {
  console.error(`tid sanity: ${path} does not match the schema:`);
  console.error(JSON.stringify(parsed.error.issues, null, 2));
  process.exit(1);
}

const db = parsed.data as Database;
const asOf = argValue("--as-of") ?? localToday();

const positional: string[] = [];
const argv = process.argv.slice(2);

for (let index = 0; index < argv.length; index += 1) {
  const arg = argv[index]!;

  if (arg === "--as-of") {
    index += 1; // skip the flag's value
    continue;
  }

  if (!arg.startsWith("--")) positional.push(arg);
}

const requestedId = positional[0];
const year =
  (requestedId !== undefined ? db.vacationYears.find((row) => row.id === requestedId) : null) ??
  vacationYearContaining(db, asOf) ??
  [...db.vacationYears].sort((left, right) => left.startsOn.localeCompare(right.startsOn)).at(-1) ??
  null;

if (!year) {
  console.error(`tid sanity: no vacation year to report. Ledger rows: ${db.vacationYears.length}.`);
  process.exit(1);
}

const status = vacationStatus(db, year.id, asOf);
const window = vacationWindowSummary(db, year.id, asOf);

console.log(`tid sanity — ${path}`);
console.log(`as of ${asOf} · vacation year ${year.id} (${year.startsOn} → ${year.expiresOn})`);
console.log(
  `window worked ${formatMinutes(window.totals.worked)} · norm ${formatMinutes(window.totals.norm)} · balance ${formatMinutes(window.totals.balance)}`,
);
console.log("");

// ── lots ───────────────────────────────────────────────────
console.log("Lots");
console.log(
  `  ${"kind".padEnd(10)}${"label".padEnd(18)}${"granted".padStart(9)}${"used".padStart(8)}${"remaining".padStart(11)}  expires`,
);

for (const row of status.lots) {
  console.log(
    `  ${row.lot.kind.padEnd(10)}${row.lot.label.padEnd(18)}${formatDays(row.lot.grantedDays).padStart(9)}${formatDays(row.usedDays).padStart(8)}${formatDays(row.remainingDays).padStart(11)}  ${row.lot.expiresOn}${row.expired ? " (expired)" : ""}`,
  );
}

console.log(
  `  ${"total".padEnd(10)}${"".padEnd(18)}${formatDays(status.earnedDays).padStart(9)}${formatDays(status.usedDays).padStart(8)}${formatDays(status.remainingDays).padStart(11)}  `,
);
console.log(
  `  scheduled ${formatDays(status.scheduledDays)} d · special ${formatDays(status.specialRemainingDays)} d · carried ${formatDays(status.carriedRemainingDays)} d`,
);
console.log("");

// ── months ─────────────────────────────────────────────────
console.log("Months");
console.log(
  `  ${"month".padEnd(9)}${"worked".padStart(9)}${"norm".padStart(9)}${"balance".padStart(10)}`,
);

let cursorYear = Number(year.startsOn.slice(0, 4));
let cursorMonth = Number(year.startsOn.slice(5, 7));
const lastMonth = year.expiresOn.slice(0, 7);

while (`${cursorYear}-${pad(cursorMonth)}` <= lastMonth) {
  const summary = monthSummary(db, cursorYear, cursorMonth, asOf);

  console.log(
    `  ${`${cursorYear}-${pad(cursorMonth)}`.padEnd(9)}${formatMinutes(summary.totals.worked).padStart(9)}${formatMinutes(summary.totals.norm).padStart(9)}${formatMinutes(summary.totals.balance).padStart(10)}`,
  );

  cursorMonth += 1;
  if (cursorMonth > 12) {
    cursorMonth = 1;
    cursorYear += 1;
  }
}

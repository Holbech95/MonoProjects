/**
 * Hand-check tool, not a test — ticket 04's truth rail.
 *
 *   pnpm --filter @monoprojects/tid sanity              # current window
 *   pnpm --filter @monoprojects/tid sanity 2026-27      # one window
 *   TID_MODE=mock TID_DATA_DIR=./data-mock pnpm --filter @monoprojects/tid sanity \
 *     --as-of 2026-12-15
 *
 * Prints, for one vacation year: every lot (granted / used / remaining /
 * expiry), each month's worked / norm / balance, and the travel figures rule 10
 * derives from it — trips, non-driven head-office days and km by office. It
 * reads `TID_DATA_DIR` so it can run against the mock fixture, and it recomputes
 * everything from the stored JSON through `src/lib/calc.ts` — the same functions
 * the app renders.
 */
import { existsSync } from "node:fs";

import { type Database, formatMinutes } from "@monoprojects/tid-schema";

import { databasePath, readDatabase, resolveDataDir } from "../server/store.ts";
import {
  currentVacationYear,
  kmTotals,
  monthSummary,
  skatYear,
  tripsForMonth,
  vacationStatus,
  vacationWindowSummary,
} from "../src/lib/calc.ts";
import { formatDays } from "../src/lib/days.ts";
import { localToday } from "../src/lib/today.ts";

function argValue(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  return index === -1 ? undefined : process.argv[index + 1];
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

const mode = process.env.TID_MODE === "mock" ? "mock" : "real";
// The same resolver the server uses: the mock/real path guard runs before
// anything is opened, so this tool cannot read the wrong year by accident.
const dataDir = resolveDataDir(mode);
const path = databasePath(dataDir);

if (!existsSync(path)) {
  console.error(`tid sanity: no database at ${path}. Seed it first.`);
  process.exit(1);
}

const db: Database = readDatabase(dataDir, mode);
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
  currentVacationYear(db, asOf);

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
  `  ${"month".padEnd(9)}${"worked".padStart(9)}${"norm".padStart(9)}${"balance".padStart(10)}${"trips".padStart(7)}${"not drv".padStart(9)}${"km".padStart(8)}`,
);

let cursorYear = Number(year.startsOn.slice(0, 4));
let cursorMonth = Number(year.startsOn.slice(5, 7));
const lastMonth = year.expiresOn.slice(0, 7);

while (`${cursorYear}-${pad(cursorMonth)}` <= lastMonth) {
  const summary = monthSummary(db, cursorYear, cursorMonth, asOf);
  const trips = tripsForMonth(db, cursorYear, cursorMonth);
  const notDriven = trips.filter((trip) => trip.notDriven).length;
  const km = trips.reduce((total, trip) => total + trip.km, 0);

  console.log(
    `  ${`${cursorYear}-${pad(cursorMonth)}`.padEnd(9)}${formatMinutes(summary.totals.worked).padStart(9)}${formatMinutes(summary.totals.norm).padStart(9)}${formatMinutes(summary.totals.balance).padStart(10)}${String(trips.length).padStart(7)}${String(notDriven).padStart(9)}${String(km).padStart(8)}`,
  );

  cursorMonth += 1;
  if (cursorMonth > 12) {
    cursorMonth = 1;
    cursorYear += 1;
  }
}

// ── km by office ───────────────────────────────────────────
// One table per calendar year the window touches, because the SKAT page answers
// per year and a window can straddle two.
for (const travelYear of new Set([
  Number(year.startsOn.slice(0, 4)),
  Number(year.expiresOn.slice(0, 4)),
])) {
  const totals = kmTotals(db, travelYear);

  console.log("");
  console.log(
    `Travel ${travelYear}: not driven ${skatYear(db, travelYear).notDrivenDays} d · km ${totals.total}`,
  );

  for (const office of totals.offices) {
    console.log(
      `  ${office.officeName.padEnd(20)}${office.months.map((value) => String(value).padStart(5)).join("")}  = ${office.total}`,
    );
  }
}

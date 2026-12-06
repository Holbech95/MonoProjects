/**
 * Deterministic mock database generator — spec §8 rule 4.
 *
 * Same seed and range in, byte-identical `db.json` out, so a balance bug found
 * on fixtures can be reproduced exactly. No network, no reads of the real file,
 * and no clock beyond `--from`/`--to` (every timestamp in the output is derived
 * from the entry's own date, never from `Date.now()`).
 *
 *   node scripts/mock-db.ts                 # seed if the file is missing
 *   node scripts/mock-db.ts --reset         # delete and reseed
 *   node scripts/mock-db.ts --seed 7 --from 2025-01-01 --to 2026-12-31
 */
import { existsSync, rmSync } from "node:fs";

import type {
  AbsenceEntry,
  Database,
  FlexAdjustment,
  Holiday,
  Office,
  Project,
  Settings,
  TaskType,
  VacationLot,
  VacationYear,
  WorkEntry,
  WorkSegment,
} from "@monoprojects/tid-schema";
import { createEmptyDatabase, databaseSchema } from "@monoprojects/tid-schema";

import {
  currentMode,
  databasePath,
  readDatabase,
  resolveDataDir,
  writeDatabase,
} from "../server/store.ts";

// ── arguments ──────────────────────────────────────────────
interface Options {
  seed: number;
  from: string;
  to: string;
  reset: boolean;
  ifEmpty: boolean;
}

const args = process.argv.slice(2);

function argValue(name: string): string | undefined {
  const index = args.indexOf(name);
  return index === -1 ? undefined : args[index + 1];
}

const today = new Date();
const options: Options = {
  seed: Number(argValue("--seed") ?? 42),
  from: argValue("--from") ?? iso(startOfMonth(addMonths(today, -14))),
  to: argValue("--to") ?? iso(endOfMonth(addMonths(today, 2))),
  reset: args.includes("--reset"),
  ifEmpty: args.includes("--if-empty"),
};

// ── seeded PRNG (mulberry32) ───────────────────────────────
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const random = mulberry32(options.seed);
const chance = (probability: number) => random() < probability;
const pick = <T>(items: readonly T[]): T => items[Math.floor(random() * items.length)] as T;

// ── date helpers (all UTC, all deterministic) ──────────────
function iso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function parseIso(value: string): Date {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(Date.UTC(year as number, (month as number) - 1, day as number));
}

function addMonths(date: Date, months: number): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1));
}

function startOfMonth(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
}

function endOfMonth(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0));
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 86_400_000);
}

function weekday(date: Date): number {
  return date.getUTCDay(); // 0 = Sunday
}

function isoWeek(date: Date): number {
  const target = new Date(date.getTime());
  const day = (weekday(target) + 6) % 7;
  target.setUTCDate(target.getUTCDate() - day + 3);
  const firstThursday = new Date(Date.UTC(target.getUTCFullYear(), 0, 4));
  const offset = (weekday(firstThursday) + 6) % 7;
  firstThursday.setUTCDate(firstThursday.getUTCDate() - offset + 3);
  return 1 + Math.round((target.getTime() - firstThursday.getTime()) / (7 * 86_400_000));
}

function* daysBetween(from: Date, to: Date): Generator<Date> {
  for (let cursor = new Date(from.getTime()); cursor <= to; cursor = addDays(cursor, 1)) {
    yield new Date(cursor.getTime());
  }
}

// ── Danish public holidays (Easter computed, not tabulated) ─
function easterSunday(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(year, month - 1, day));
}

function holidaysFor(years: number[]): Holiday[] {
  // Keyed by date, so an overlapping or repeated year cannot emit the same
  // public holiday (and the same id) twice.
  const byDate = new Map<string, Holiday>();

  const add = (date: Date, name: string) => {
    const key = iso(date);

    if (!byDate.has(key)) {
      byDate.set(key, {
        id: `holiday-${key}`,
        date: key,
        name,
        normMinutes: 0,
        source: "generated",
      });
    }
  };

  for (const year of years) {
    const easter = easterSunday(year);
    add(new Date(Date.UTC(year, 0, 1)), "Nytårsdag");
    add(addDays(easter, -3), "Skærtorsdag");
    add(addDays(easter, -2), "Langfredag");
    add(easter, "Påskedag");
    add(addDays(easter, 1), "2. påskedag");
    // Store bededag is deliberately excluded — it is no longer a public holiday.
    add(addDays(easter, 39), "Kristi himmelfartsdag");
    add(addDays(easter, 49), "Pinsedag");
    add(addDays(easter, 50), "2. pinsedag");
    add(new Date(Date.UTC(year, 11, 25)), "Juledag");
    add(new Date(Date.UTC(year, 11, 26)), "2. juledag");
  }

  return [...byDate.values()].sort((left, right) => left.date.localeCompare(right.date));
}

/** Every calendar year the range touches, so no year in the middle is skipped. */
function yearsBetween(from: Date, to: Date): number[] {
  const years: number[] = [];

  for (let year = from.getUTCFullYear(); year <= to.getUTCFullYear(); year += 1) {
    years.push(year);
  }

  return years;
}

// ── catalogues ─────────────────────────────────────────────
// Offices, norms, the break rule and the vacation config come from
// `createEmptyDatabase()`, so changing a default in tid-schema moves the
// fixtures with it instead of leaving two copies to drift. The date is pinned
// to the range so the effective-dated rules stay deterministic.
const base = createEmptyDatabase(parseIso(options.from));

const offices: Office[] = [
  ...base.offices,
  {
    id: "office-secondary",
    name: "Aarhus office",
    kind: "secondary",
    distanceFromHomeKm: 190,
    travelRelevant: false,
    active: true,
  },
];

const settings: Settings = {
  ...base.settings,
  defaultProjectId: "project-2412",
  defaultTaskTypeId: "task-development",
  defaultOfficeId: "office-primary",
};

/** Mon..Fri (1..5) → that weekday's norm, straight from the settings. */
function weekdayNorm(dayOfWeek: number): number {
  return settings.norms[0]?.weekdayMinutes[dayOfWeek - 1] ?? 0;
}

const projects: Project[] = [
  { id: "project-2412", number: "2412", name: "Fjord portal", colour: "#0f766e", active: true },
  { id: "project-2418", number: "2418", name: "Internal tools", colour: "#b45309", active: true },
  { id: "project-2431", number: "2431", name: "Data platform", colour: "#1d4ed8", active: true },
  { id: "project-2447", number: "2447", name: "Onboarding", colour: "#7c3aed", active: true },
  { id: "project-1020", number: "1020", name: "Overhead", colour: "#64748b", active: true },
];

const taskTypes: TaskType[] = [
  { id: "task-development", name: "Development", active: true },
  { id: "task-review", name: "Review", active: true },
  { id: "task-meeting", name: "Meeting", active: true },
  { id: "task-support", name: "Support", active: true },
  { id: "task-admin", name: "Administration", active: true },
];

// ── vacation ledger ────────────────────────────────────────
function vacationWindow(startYear: number): { startsOn: string; expiresOn: string } {
  const startsOn = new Date(Date.UTC(startYear, 8, 1));
  const expiresOn = endOfMonth(addMonths(startsOn, 15)); // 16 months inclusive
  return { startsOn: iso(startsOn), expiresOn: iso(expiresOn) };
}

function yearId(startYear: number): string {
  return `${startYear}-${String((startYear + 1) % 100).padStart(2, "0")}`;
}

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function buildVacationLedger(currentStartYear: number): {
  years: VacationYear[];
  lots: VacationLot[];
} {
  const years: VacationYear[] = [];
  const lots: VacationLot[] = [];

  // Boot materialises the current window *and the one after it*, so the fixture
  // is generated in that same shape: seeding then starting the server rewrites
  // nothing. A carried lot only exists once its own window has closed, so the
  // window that has not started yet gets none.
  for (const startYear of [currentStartYear - 1, currentStartYear, currentStartYear + 1]) {
    const id = yearId(startYear);
    const { startsOn, expiresOn } = vacationWindow(startYear);
    years.push({ id, startsOn, expiresOn, closedAt: null });

    for (let month = 0; month < 12; month += 1) {
      const at = new Date(Date.UTC(startYear, 8 + month, 1));
      const key = iso(at).slice(0, 7);

      // The id, label and amount follow the ledger materialiser's own shape, so
      // booting the server over these fixtures changes nothing (spec §8.5).
      lots.push({
        id: `lot-${id}-stat-${key}`,
        yearId: id,
        kind: "statutory",
        label: `${MONTH_NAMES[at.getUTCMonth()]} ${at.getUTCFullYear()}`,
        grantedDays: Number((25 / 12).toFixed(4)),
        expiresOn,
      });
    }

    lots.push({
      id: `lot-${id}-special`,
      yearId: id,
      kind: "special",
      label: `Special ${id}`,
      grantedDays: 5,
      expiresOn,
    });

    if (startYear <= currentStartYear) {
      lots.push({
        id: `lot-${id}-carried`,
        yearId: id,
        kind: "carried",
        label: `Carried from ${yearId(startYear - 1)}`,
        grantedDays: startYear === currentStartYear ? 3 : 4,
        expiresOn,
      });
    }
  }

  return { years, lots };
}

// ── entries ────────────────────────────────────────────────
function segment(
  order: number,
  officeId: string,
  transport: WorkSegment["transport"],
  start: string,
  end: string,
  projectId: string,
  taskTypeId: string | null,
): WorkSegment {
  // The fixture records no per-segment km override, exactly as a save with none
  // does: rule 10 prices the day from the office's distance, so correcting that
  // distance would move these days too.
  return {
    order,
    officeId,
    transport,
    start,
    end,
    minutes: null,
    km: null,
    projectId,
    taskTypeId,
  };
}

function workEntry(
  date: string,
  segments: WorkSegment[],
  breakTaken: boolean,
  breakMinutes: number,
  note = "",
): WorkEntry {
  return {
    id: `entry-work-${date}`,
    kind: "work",
    date,
    segments,
    breakTaken,
    breakMinutes,
    note,
    createdAt: `${date}T08:00:00.000Z`,
    updatedAt: `${date}T17:00:00.000Z`,
    deletedAt: null,
  };
}

function absenceEntry(
  date: string,
  kind: AbsenceEntry["kind"],
  normMinutes: number,
  lotId: string | null,
  extra: { sickCategory?: AbsenceEntry["sickCategory"]; reason?: string; note?: string } = {},
): AbsenceEntry {
  return {
    id: `entry-${kind}-${date}`,
    kind,
    date,
    fraction: 1,
    lotId,
    costMinutes: normMinutes,
    sickCategory: extra.sickCategory ?? null,
    reason: extra.reason ?? "",
    note: extra.note ?? "",
    createdAt: `${date}T07:30:00.000Z`,
    updatedAt: `${date}T07:30:00.000Z`,
    deletedAt: null,
  };
}

function build(): Database {
  const from = parseIso(options.from);
  const to = parseIso(options.to);
  const holidays = holidaysFor(yearsBetween(from, to));
  const holidayDates = new Set(holidays.map((holiday) => holiday.date));

  // The vacation year that covers the end of the range.
  const currentStartYear = to.getUTCMonth() >= 8 ? to.getUTCFullYear() : to.getUTCFullYear() - 1;
  const ledger = buildVacationLedger(currentStartYear);

  const lotsByYear = new Map<string, VacationLot[]>();
  for (const lot of ledger.lots) {
    lotsByYear.set(lot.yearId, [...(lotsByYear.get(lot.yearId) ?? []), lot]);
  }

  // The fixture spends lots the way a person would: never below zero. Without
  // this a busy month could book three days out of a 2.08-day lot.
  const remainingDays = new Map(ledger.lots.map((lot) => [lot.id, lot.grantedDays]));

  const spend = (lot: VacationLot) => {
    remainingDays.set(lot.id, (remainingDays.get(lot.id) ?? 0) - 1);
  };

  /** The year window a date falls in, preferring the newest one that contains it. */
  const yearFor = (date: string): VacationYear | undefined =>
    [...ledger.years].reverse().find((year) => date >= year.startsOn && date <= year.expiresOn);

  const entries: Database["entries"] = [];
  const weeksWithTrip = new Set<string>();
  let tripsTaken = 0;
  let breakOverrideUsed = false;
  // Gaps go in the 14 days before today (not before `to`), so the "needs
  // attention" strip has something to report. Clamped to the generated range.
  const gapEnd = new Date(Math.min(parseIso(iso(today)).getTime(), to.getTime()));
  const gapStart = new Date(Math.max(addDays(gapEnd, -14).getTime(), from.getTime()));

  for (const date of daysBetween(from, to)) {
    const day = iso(date);
    const dayOfWeek = weekday(date);

    if (dayOfWeek === 0 || dayOfWeek === 6) continue;
    if (holidayDates.has(day)) continue;

    const normMinutes = weekdayNorm(dayOfWeek);

    // Deliberate gaps in the last two weeks so the "needs attention" strip has work.
    if (date >= gapStart && chance(0.5) && (dayOfWeek === 2 || dayOfWeek === 4)) continue;

    const roll = random();
    const vacationYear = yearFor(day);
    const yearLots = vacationYear ? (lotsByYear.get(vacationYear.id) ?? []) : [];
    const statutoryLots = yearLots.filter((lot) => lot.kind === "statutory");
    const specialLot = yearLots.find((lot) => lot.kind === "special") ?? null;

    // Spend the lot accrued for that month, not an arbitrary one: a February
    // booking cannot consume the August lot before it has accrued.
    const monthIndex = vacationYear
      ? date.getUTCFullYear() * 12 +
        date.getUTCMonth() -
        (Number(vacationYear.startsOn.slice(0, 4)) * 12 +
          Number(vacationYear.startsOn.slice(5, 7)) -
          1)
      : 0;
    const vacationLot =
      statutoryLots[Math.min(Math.max(monthIndex, 0), statutoryLots.length - 1)] ?? null;
    const usableVacation =
      vacationLot !== null && (remainingDays.get(vacationLot.id) ?? 0) >= 1
        ? vacationLot
        : (statutoryLots.find((lot) => (remainingDays.get(lot.id) ?? 0) >= 1) ?? null);
    const usableSpecial =
      specialLot !== null && (remainingDays.get(specialLot.id) ?? 0) >= 1 ? specialLot : null;

    if (roll < 0.055 && usableVacation) {
      spend(usableVacation);
      entries.push(absenceEntry(day, "vacation", normMinutes, usableVacation.id));
      continue;
    }

    if (roll < 0.085 && usableSpecial) {
      spend(usableSpecial);
      entries.push(
        absenceEntry(day, "special_leave", normMinutes, usableSpecial.id, {
          reason: "Child's first day at school",
        }),
      );
      continue;
    }

    if (roll < 0.115) {
      entries.push(
        absenceEntry(day, "sick", normMinutes, null, {
          sickCategory: pick(["own", "child_first_day", "care_day"] as const),
          reason: "Reported to the manager",
        }),
      );
      continue;
    }

    if (roll < 0.135) {
      entries.push(absenceEntry(day, "flex_off", normMinutes, null, { note: "Flex day off" }));
      continue;
    }

    // ── a work day ─────────────────────────────────────────
    const weekKey = `${date.getUTCFullYear()}-${isoWeek(date)}`;
    const isTripDay = dayOfWeek === 1 && !weeksWithTrip.has(weekKey);
    if (isTripDay) {
      weeksWithTrip.add(weekKey);
      tripsTaken += 1;
    }

    const officeId = isTripDay ? "office-head" : chance(0.25) ? "office-home" : "office-primary";
    const transport: WorkSegment["transport"] = isTripDay
      ? tripsTaken % 2 === 0
        ? "colleague"
        : "drove"
      : officeId === "office-home"
        ? "none"
        : chance(0.4)
          ? "bike"
          : "public";
    const projectId = pick(projects).id;

    // ~10% of days are split across two offices and two projects.
    const segments: WorkSegment[] =
      chance(0.1) && !isTripDay
        ? [
            segment(0, officeId, transport, "08:00", "12:00", projectId, pick(taskTypes).id),
            segment(
              1,
              officeId === "office-primary" ? "office-home" : "office-primary",
              officeId === "office-primary" ? "none" : transport,
              "12:30",
              "16:00",
              pick(projects).id,
              pick(taskTypes).id,
            ),
          ]
        : [segment(0, officeId, transport, "08:00", "16:00", projectId, pick(taskTypes).id)];

    // Exactly one day without a break, so the override has something to show.
    let breakTaken = true;
    if (!breakOverrideUsed && dayOfWeek === 3 && chance(0.5)) {
      breakTaken = false;
      breakOverrideUsed = true;
    }

    entries.push(
      workEntry(day, segments, breakTaken, breakTaken ? 30 : 0, isTripDay ? "Head office day" : ""),
    );
  }

  const flexAdjustment: FlexAdjustment = {
    id: `flex-${iso(addMonths(from, 6))}`,
    effectiveOn: iso(addDays(addMonths(from, 6), 9)),
    minutes: 45,
    reason: "Manual correction after a shift swap",
    createdAt: `${iso(addMonths(from, 6))}T12:00:00.000Z`,
  };

  return {
    schemaVersion: 1,
    settings,
    offices,
    projects,
    taskTypes,
    holidays,
    entries,
    vacationYears: ledger.years,
    vacationLots: ledger.lots,
    flexAdjustments: [flexAdjustment],
    yearCloses: [],
    changeLog: [],
  };
}

// ── run ────────────────────────────────────────────────────
const mode = currentMode();

if (mode !== "mock") {
  console.error(
    "tid: mock-db.ts only writes mock data. Run it with TID_MODE=mock (pnpm tid:mock:reset).",
  );
  process.exit(1);
}

const dataDir = resolveDataDir(mode);
const target = databasePath(dataDir);

if (options.reset && existsSync(target)) {
  rmSync(target, { force: true });
}

if (options.ifEmpty && existsSync(target)) {
  console.log(`tid: ${target} already exists, leaving it alone (use --reset to reseed).`);
  process.exit(0);
}

const database = databaseSchema.parse(build()) as Database;
writeDatabase(dataDir, database, mode);

console.log(
  `tid: seeded ${database.entries.length} entries, ${database.holidays.length} holidays, ${database.vacationLots.length} lots ` +
    `(seed ${options.seed}, ${options.from} → ${options.to}) into ${dataDir}`,
);
console.log(`tid: read it back with ${readDatabase(dataDir, mode).entries.length} entries.`);

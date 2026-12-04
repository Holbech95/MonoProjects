import {
  addDays,
  type BreakRule,
  type Database,
  dayNormMinutes,
  dayTotals,
  eachDate,
  type Entry,
  entryWorkedMinutes,
  type ISODate,
  type Minutes,
  monthBounds,
  ruleAt,
  type Settings,
  sortByEffectiveFrom,
  startOfISOWeek,
  travelDay,
  type TravelDay,
  type VacationLot,
  type VacationYear,
} from "@monoprojects/tid-schema";

/**
 * The arithmetic behind every figure the app shows — spec §4 rules 1–5, 8–10.
 *
 * Pure by construction: no Vue, no fetch, no clock. Anything that depends on
 * "today" takes it as an argument, so the same month can be recomputed for a
 * past date by the sanity script and the year close can preview a window that
 * has already ended.
 *
 * Nothing here is cached into `db.json`: a balance is what the stored entries
 * and settings say it is, read fresh.
 */

const EPSILON = 0.0001;

/** The break rule in force on a date, falling back to the earliest known one. */
export function breakRuleOn(settings: Settings, date: ISODate): BreakRule {
  try {
    return ruleAt(settings.breaks, date);
  } catch {
    return sortByEffectiveFrom(settings.breaks)[0]!;
  }
}

/** The one live entry for a date; soft-deleted rows never count. */
export function liveEntry(db: Database, date: ISODate): Entry | null {
  return db.entries.find((entry) => entry.date === date && entry.deletedAt === null) ?? null;
}

/** Rule 1: holiday override → weekday norm → 0 at the weekend. */
export function dayNorm(db: Database, date: ISODate): Minutes {
  return dayNormMinutes(db.settings, date, db.holidays);
}

/**
 * Rule 2 for a stored entry: segment minutes minus the day's break, straight
 * from the schema package. `breakMinutes` is the resolved deduction the grid
 * wrote (and the user can edit), so the break rule is not re-applied here — a
 * day the user cleared to 0 deducts 0, and `breakTaken: false` deducts nothing
 * whatever number is stored.
 */
export function dayWorked(entry: Entry | null): Minutes {
  return entry === null ? 0 : entryWorkedMinutes(entry);
}

/**
 * Rule 4 for one date, from the schema package's `dayTotals`: work → worked −
 * norm, vacation/special/sick → norm × fraction − norm, flex off → −norm,
 * nothing logged → −norm.
 *
 * This is date-local. Whether the date counts at all is {@link countsTowardBalance}.
 */
export function dayContribution(db: Database, date: ISODate): Minutes {
  return dayTotals(liveEntry(db, date), dayNorm(db, date)).balance;
}

/**
 * Rule 5: a date counts when it is on or before `today`, or when it carries a
 * live entry. A future vacation day therefore counts today; a future empty day
 * does not.
 */
export function countsTowardBalance(db: Database, date: ISODate, today: ISODate): boolean {
  return date <= today || liveEntry(db, date) !== null;
}

// ── one day, one range ─────────────────────────────────────
export interface DaySummary {
  date: ISODate;
  norm: Minutes;
  worked: Minutes;
  balance: Minutes;
  counted: boolean;
  kind: Entry["kind"] | "empty";
  vacationDays: number;
  specialDays: number;
  sickDays: number;
  flexOffDays: number;
  km: number;
  /** The day touched an office whose trips are for SKAT. */
  travelRelevant: boolean;
  /** One of those travel-relevant segments was driven. */
  drove: boolean;
}

/** Rule 10: the day's travel-relevant segments, or null when it has none. */
function dayTravel(db: Database, entry: Entry | null): TravelDay | null {
  if (entry === null || entry.kind !== "work") return null;

  const day = travelDay(entry.segments, db.offices);

  return day.travelled ? day : null;
}

export function daySummary(db: Database, date: ISODate, today: ISODate): DaySummary {
  const entry = liveEntry(db, date);
  const travel = dayTravel(db, entry);

  return {
    date,
    norm: dayNorm(db, date),
    worked: dayWorked(entry),
    balance: dayContribution(db, date),
    counted: countsTowardBalance(db, date, today),
    kind: entry?.kind ?? "empty",
    vacationDays: entry?.kind === "vacation" ? entry.fraction : 0,
    specialDays: entry?.kind === "special_leave" ? entry.fraction : 0,
    sickDays: entry?.kind === "sick" ? entry.fraction : 0,
    flexOffDays: entry?.kind === "flex_off" ? entry.fraction : 0,
    km: travel?.km ?? 0,
    travelRelevant: travel !== null,
    drove: travel?.drove ?? false,
  };
}

export interface RangeSummary {
  worked: Minutes;
  /** Every day's norm in the range, future dates included — what the range expects. */
  norm: Minutes;
  /** Only counted days contribute, per rule 5. */
  balance: Minutes;
  countedDays: number;
  /** Counted weekdays with no entry: the "needs attention" number. */
  unloggedDays: number;
  vacationDays: number;
  specialDays: number;
  sickDays: number;
  flexOffDays: number;
  km: number;
  /** Non-driven days at a travel-relevant office (rule 10). */
  headOfficeDays: number;
  /** Any day with a travel-relevant segment. */
  trips: number;
}

function emptyRange(): RangeSummary {
  return {
    worked: 0,
    norm: 0,
    balance: 0,
    countedDays: 0,
    unloggedDays: 0,
    vacationDays: 0,
    specialDays: 0,
    sickDays: 0,
    flexOffDays: 0,
    km: 0,
    headOfficeDays: 0,
    trips: 0,
  };
}

export function rangeSummary(
  db: Database,
  from: ISODate,
  to: ISODate,
  today: ISODate,
): RangeSummary {
  const totals = emptyRange();

  for (const date of eachDate(from, to)) {
    const day = daySummary(db, date, today);

    totals.worked += day.worked;
    totals.norm += day.norm;
    totals.vacationDays += day.vacationDays;
    totals.specialDays += day.specialDays;
    totals.sickDays += day.sickDays;
    totals.flexOffDays += day.flexOffDays;
    totals.km += day.km;

    if (day.travelRelevant) totals.trips += 1;
    if (day.travelRelevant && !day.drove) totals.headOfficeDays += 1;

    if (!day.counted) continue;

    totals.countedDays += 1;
    totals.balance += day.balance;

    if (day.kind === "empty" && day.norm > 0) totals.unloggedDays += 1;
  }

  return totals;
}

export interface MonthSummary {
  year: number;
  month: number;
  first: ISODate;
  last: ISODate;
  days: DaySummary[];
  totals: RangeSummary;
}

export function monthSummary(
  db: Database,
  year: number,
  month: number,
  today: ISODate,
): MonthSummary {
  const { first, last } = monthBounds(year, month);

  return {
    year,
    month,
    first,
    last,
    days: eachDate(first, last).map((date) => daySummary(db, date, today)),
    totals: rangeSummary(db, first, last, today),
  };
}

export interface WeekSummary {
  year: number;
  week: number;
  first: ISODate;
  last: ISODate;
  totals: RangeSummary;
}

export function weekSummary(db: Database, year: number, week: number, today: ISODate): WeekSummary {
  const first = addDays(startOfISOWeek(`${year}-01-04`), (week - 1) * 7);
  const last = addDays(first, 6);

  return { year, week, first, last, totals: rangeSummary(db, first, last, today) };
}

// ── flex ───────────────────────────────────────────────────
/**
 * Where a running balance starts: the first day the app tracked anything — an
 * entry or a correction. The earliest norm rule says what the expectation was,
 * not when the record begins, so starting there would invent months of deficit
 * before the first day anyone wrote down.
 */
function earliestKnownDate(db: Database, asOf: ISODate): ISODate {
  const dates: ISODate[] = [
    ...db.flexAdjustments.map((adjustment) => adjustment.effectiveOn),
    ...db.entries.filter((entry) => entry.deletedAt === null).map((entry) => entry.date),
  ];

  return dates.sort()[0] ?? asOf;
}

function latestEntryDate(db: Database): ISODate | null {
  return (
    db.entries
      .filter((entry) => entry.deletedAt === null)
      .map((entry) => entry.date)
      .sort()
      .at(-1) ?? null
  );
}

/** The window a reset setting opens at `asOf`; `never` starts at the first known date. */
function flexWindowStart(db: Database, asOf: ISODate): ISODate {
  const { reset } = db.settings.flex;
  const year = asOf.slice(0, 4);
  const month = Number(asOf.slice(5, 7));

  switch (reset) {
    case "monthly":
      return `${year}-${String(month).padStart(2, "0")}-01`;
    case "quarterly":
      return `${year}-${String(Math.floor((month - 1) / 3) * 3 + 1).padStart(2, "0")}-01`;
    case "calendar_year":
      return `${year}-01-01`;
    case "vacation_year": {
      const window = vacationYearContaining(db, asOf);
      return window?.startsOn ?? earliestKnownDate(db, asOf);
    }
    default:
      return earliestKnownDate(db, asOf);
  }
}

/** The window that starts right after this one, if it has been materialised. */
function nextVacationYear(db: Database, year: VacationYear): VacationYear | null {
  return (
    db.vacationYears
      .filter((row) => row.startsOn > year.startsOn)
      .sort((left, right) => left.startsOn.localeCompare(right.startsOn))[0] ?? null
  );
}

/**
 * The days a window owns alone: its start to the day before the next window
 * starts (or its expiry, if that comes first). Windows overlap by design — 16
 * months of validity starting every 12 — so the shared months count once, in
 * the later window, and a carried balance can never count them twice.
 */
function ownWindowEnd(db: Database, year: VacationYear): ISODate {
  const next = nextVacationYear(db, year);
  const end = next === null ? year.expiresOn : addDays(next.startsOn, -1);

  return end < year.expiresOn ? end : year.expiresOn;
}

/**
 * Rule 9 for one vacation year: the contributions in the window's own part of
 * the calendar, the corrections dated in it, and — when `carry` is on — the
 * carry of every earlier close whose target window is this one. This is the
 * number a close records and the number a vacation-year reset shows, so a chain
 * of closes keeps the balance instead of dropping or doubling a carry.
 */
export function windowFlexBalance(
  db: Database,
  yearId: string,
  asOf: ISODate,
  carry = true,
): Minutes {
  const year = db.vacationYears.find((row) => row.id === yearId);

  if (!year) return 0;

  const boundary = ownWindowEnd(db, year);
  const to = asOf < boundary ? asOf : boundary;

  if (to < year.startsOn) return 0;

  // A future entry inside the window still counts (rule 5); one past the
  // boundary belongs to the next window and is not this window's number.
  const latest = latestEntryDate(db);
  const end = latest !== null && latest > to && latest <= boundary ? latest : to;
  let total = 0;

  for (const date of eachDate(year.startsOn, end)) {
    if (!countsTowardBalance(db, date, asOf)) continue;
    total += dayContribution(db, date);
  }

  for (const adjustment of db.flexAdjustments) {
    if (adjustment.effectiveOn < year.startsOn || adjustment.effectiveOn > to) continue;
    total += adjustment.minutes;
  }

  if (!carry) return total;

  for (const close of db.yearCloses) {
    if (close.closedAt.slice(0, 10) > asOf) continue;

    const closed = db.vacationYears.find((row) => row.id === close.vacationYearId);

    if (!closed || nextVacationYear(db, closed)?.id !== yearId) continue;

    total += close.flexCarriedMinutes;
  }

  return total;
}

/**
 * Rule 9: Σ day contributions over counted days, plus corrections dated within
 * the window, folded into the running balance.
 *
 * Future dates that carry an entry are counted (rule 5): a planned day off
 * draws today's balance down by its norm, while a future empty day does not
 * count at all. A booked vacation day is counted but balance-neutral (rule 4),
 * so it changes the ledger without moving the total.
 *
 * A vacation-year reset hands the month to `windowFlexBalance`, which is the
 * only place a carried balance is added; every other reset sums from its own
 * boundary and never carries.
 */
export function flexBalance(db: Database, asOf: ISODate): Minutes {
  const { reset, carryOver } = db.settings.flex;

  if (reset === "vacation_year") {
    const current = vacationYearContaining(db, asOf);

    if (current) return windowFlexBalance(db, current.id, asOf, carryOver);
  }

  const windowStart = flexWindowStart(db, asOf);
  // A balance is only defined from `asOf` at the latest: on a record whose
  // earliest row is in the future, starting there would skip today's own norm
  // and read a smaller (or larger) balance than the same record without it.
  const start = windowStart > asOf ? asOf : windowStart;
  const latest = latestEntryDate(db);
  const end = latest !== null && latest > asOf ? latest : asOf;
  let total = 0;

  for (const date of eachDate(start, end)) {
    if (!countsTowardBalance(db, date, asOf)) continue;
    total += dayContribution(db, date);
  }

  for (const adjustment of db.flexAdjustments) {
    if (adjustment.effectiveOn < start || adjustment.effectiveOn > asOf) continue;
    total += adjustment.minutes;
  }

  return total;
}

/** The mean weekday norm of the rule in force — one "flex day" for display. */
function averageDayNorm(settings: Settings, date: ISODate): Minutes {
  let rule: Settings["norms"][number];

  try {
    rule = ruleAt(settings.norms, date);
  } catch {
    rule = sortByEffectiveFrom(settings.norms)[0]!;
  }

  const working = rule.weekdayMinutes.filter((minutes) => minutes > 0);

  if (working.length === 0) return 0;

  return Math.round(working.reduce((total, minutes) => total + minutes, 0) / working.length);
}

/** Minutes → days at the in-force daily norm; 0 when there is no norm to divide by. */
export function minutesToDays(minutes: Minutes, settings: Settings, date: ISODate): number {
  const day = averageDayNorm(settings, date);

  return day === 0 ? 0 : minutes / day;
}

// ── vacation ledger ────────────────────────────────────────
export interface LotStatus {
  lot: VacationLot;
  usedDays: number;
  scheduledDays: number;
  /** Granted − used − scheduled; 0 once the window is closed. */
  remainingDays: number;
  expired: boolean;
  /** The window was closed, so nothing on this lot is available any more. */
  closed: boolean;
  /** Days until expiry from `asOf`; null once expired. */
  expiresInDays: number | null;
}

export interface VacationStatus {
  year: VacationYear | null;
  lots: LotStatus[];
  earnedDays: number;
  usedDays: number;
  scheduledDays: number;
  remainingDays: number;
  statutoryRemainingDays: number;
  specialRemainingDays: number;
  carriedRemainingDays: number;
  /** Remaining lots expiring within 90 days of `asOf`. */
  expiringSoon: LotStatus[];
  /** Remaining lots that have expired or are expiring within 90 days. */
  atRisk: LotStatus[];
}

const KIND_ORDER: Record<VacationLot["kind"], number> = { special: 0, statutory: 1, carried: 2 };

/** Days between two ISO dates, signed. */
export function daysBetween(from: ISODate, to: ISODate): number {
  const day = 86_400_000;
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / day);
}

/**
 * The accrual month a statutory lot was granted for. The id the ledger writes
 * carries it (`…-stat-2026-09`); a lot seeded by older fixture code carries the
 * full date instead. Null for special and carried lots.
 */
export function lotAccrualMonth(lot: VacationLot): string | null {
  if (lot.kind !== "statutory") return null;
  const match = /(\d{4}-\d{2})(?:-\d{2})?$/.exec(lot.id);
  return match?.[1] ?? null;
}

/** Spend per lot, live entries only: past dates are used, future dates scheduled. */
function lotSpend(db: Database, asOf: ISODate): Map<string, { used: number; scheduled: number }> {
  const spend = new Map<string, { used: number; scheduled: number }>();

  for (const entry of db.entries) {
    if (entry.deletedAt !== null) continue;
    if (entry.kind !== "vacation" && entry.kind !== "special_leave") continue;
    if (entry.lotId === null) continue;

    const bucket = spend.get(entry.lotId) ?? { used: 0, scheduled: 0 };

    if (entry.date <= asOf) bucket.used += entry.fraction;
    else bucket.scheduled += entry.fraction;

    spend.set(entry.lotId, bucket);
  }

  return spend;
}

export function vacationStatus(db: Database, yearId: string, asOf: ISODate): VacationStatus {
  const year = db.vacationYears.find((row) => row.id === yearId) ?? null;
  const spend = lotSpend(db, asOf);
  // A closed window has no days left: the carry moved what survived into the
  // next window and the rest was recorded as forfeited. Its lots stay for
  // history, not for spending.
  const closed = year !== null && year.closedAt !== null && year.closedAt.slice(0, 10) <= asOf;

  const lots = db.vacationLots
    .filter((lot) => lot.yearId === yearId)
    .map<LotStatus>((lot) => {
      const bucket = spend.get(lot.id) ?? { used: 0, scheduled: 0 };
      const remainingDays = closed ? 0 : lot.grantedDays - bucket.used - bucket.scheduled;
      const expired = lot.expiresOn < asOf;

      return {
        lot,
        usedDays: bucket.used,
        scheduledDays: bucket.scheduled,
        remainingDays,
        expired,
        closed,
        expiresInDays: expired ? null : daysBetween(asOf, lot.expiresOn),
      };
    })
    .sort(
      (left, right) =>
        KIND_ORDER[left.lot.kind] - KIND_ORDER[right.lot.kind] ||
        (lotAccrualMonth(left.lot) ?? "").localeCompare(lotAccrualMonth(right.lot) ?? "") ||
        left.lot.expiresOn.localeCompare(right.lot.expiresOn),
    );

  const sumLots = (
    kind: VacationLot["kind"] | "all",
    field: "grantedDays" | "usedDays" | "scheduledDays" | "remainingDays",
  ): number =>
    lots
      .filter((row) => kind === "all" || row.lot.kind === kind)
      .reduce(
        (total, row) => total + (field === "grantedDays" ? row.lot.grantedDays : row[field]),
        0,
      );

  const atRisk = lots.filter(
    (row) =>
      row.remainingDays > EPSILON &&
      (row.expired || (row.expiresInDays !== null && row.expiresInDays <= 90)),
  );

  return {
    year,
    lots,
    earnedDays: sumLots("all", "grantedDays"),
    usedDays: sumLots("all", "usedDays"),
    scheduledDays: sumLots("all", "scheduledDays"),
    remainingDays: sumLots("all", "remainingDays"),
    statutoryRemainingDays: sumLots("statutory", "remainingDays"),
    specialRemainingDays: sumLots("special", "remainingDays"),
    carriedRemainingDays: sumLots("carried", "remainingDays"),
    expiringSoon: atRisk.filter((row) => !row.expired),
    atRisk,
  };
}

/** The vacation window containing a date, preferring the newest one that does. */
export function vacationYearContaining(db: Database, date: ISODate): VacationYear | null {
  return (
    [...db.vacationYears]
      .filter((year) => date >= year.startsOn && date <= year.expiresOn)
      .sort((left, right) => left.startsOn.localeCompare(right.startsOn))
      .at(-1) ?? null
  );
}

/**
 * The window to show for "now": the one containing today, else the newest one
 * that has started, else the newest in the ledger. Every screen reads it from
 * here so they cannot disagree about which year they mean.
 */
export function currentVacationYear(db: Database, today: ISODate): VacationYear | null {
  const years = [...db.vacationYears].sort((left, right) =>
    left.startsOn.localeCompare(right.startsOn),
  );

  return (
    vacationYearContaining(db, today) ??
    years.filter((year) => year.startsOn <= today).at(-1) ??
    years.at(-1) ??
    null
  );
}

export interface VacationWindowSummary {
  year: VacationYear | null;
  from: ISODate;
  to: ISODate;
  totals: RangeSummary;
}

/** A vacation year's range up to today (and never past its expiry). */
export function vacationWindowSummary(
  db: Database,
  yearId: string,
  today: ISODate,
): VacationWindowSummary {
  const year = db.vacationYears.find((row) => row.id === yearId) ?? null;

  if (!year) {
    return { year: null, from: today, to: today, totals: emptyRange() };
  }

  const to = today < year.expiresOn ? today : year.expiresOn;

  return {
    year,
    from: year.startsOn,
    to,
    totals: rangeSummary(db, year.startsOn, to, today),
  };
}

export interface SickStats {
  year: number;
  /** Fraction-weighted days, e.g. two half days = 1. */
  days: number;
  occurrences: number;
  byCategory: Record<string, number>;
}

export function sickStats(db: Database, year: number): SickStats {
  const prefix = `${year}-`;
  const stats: SickStats = { year, days: 0, occurrences: 0, byCategory: {} };

  for (const entry of db.entries) {
    if (entry.deletedAt !== null || entry.kind !== "sick") continue;
    if (!entry.date.startsWith(prefix)) continue;

    const category = entry.sickCategory ?? "own";
    stats.days += entry.fraction;
    stats.occurrences += 1;
    stats.byCategory[category] = (stats.byCategory[category] ?? 0) + entry.fraction;
  }

  return stats;
}

/** One date with at least one travel-relevant segment. */
export interface TripDay extends TravelDay {
  date: ISODate;
}

/** Rule 10 for one date: every travel-relevant segment, with its office and km. */
export function tripOn(db: Database, date: ISODate): TripDay | null {
  const day = dayTravel(db, liveEntry(db, date));

  return day === null ? null : { ...day, date };
}

/**
 * Every trip in a month, one entry per date — the SKAT page and the km table
 * both read this, so a day with two segments at the head office is one row.
 */
export function tripsForMonth(db: Database, year: number, month: number): TripDay[] {
  const { first, last } = monthBounds(year, month);
  const trips: TripDay[] = [];

  for (const date of eachDate(first, last)) {
    const trip = tripOn(db, date);
    if (trip !== null) trips.push(trip);
  }

  return trips;
}

export interface KmOfficeRow {
  officeId: string;
  officeName: string;
  /** Index 0 = January. */
  months: number[];
  total: number;
}

export interface KmTotals {
  year: number;
  /** One row per office that had a driven trip this year, by name. */
  offices: KmOfficeRow[];
  /** Twelve monthly totals, index 0 = January. */
  months: number[];
  total: number;
}

/** Rule 10: km driven, by office and by month. */
export function kmTotals(db: Database, year: number): KmTotals {
  const rows = new Map<string, KmOfficeRow>();
  const months = Array.from({ length: 12 }, () => 0);

  for (let month = 1; month <= 12; month += 1) {
    for (const trip of tripsForMonth(db, year, month)) {
      for (const segment of trip.segments) {
        if (segment.km === 0) continue;

        const row = rows.get(segment.officeId) ?? {
          officeId: segment.officeId,
          officeName: segment.officeName,
          months: Array.from({ length: 12 }, () => 0),
          total: 0,
        };

        row.months[month - 1] = (row.months[month - 1] ?? 0) + segment.km;
        row.total += segment.km;
        months[month - 1] = (months[month - 1] ?? 0) + segment.km;
        rows.set(segment.officeId, row);
      }
    }
  }

  const offices = [...rows.values()].sort((left, right) =>
    left.officeName.localeCompare(right.officeName),
  );

  return { year, offices, months, total: months.reduce((total, km) => total + km, 0) };
}

export interface SkatMonthRow {
  year: number;
  month: number;
  /** Days at a travel-relevant office where nothing was driven — the SKAT day. */
  days: number;
  /** Days with any travel-relevant segment. */
  trips: number;
  km: number;
}

export interface SkatYear {
  year: number;
  months: SkatMonthRow[];
  days: number;
  trips: number;
  km: number;
}

/**
 * The befordring answer for a calendar year: how many days each month had a
 * travel-relevant office with no driving, beside the km actually driven.
 */
export function skatYear(db: Database, year: number): SkatYear {
  const months: SkatMonthRow[] = [];

  for (let month = 1; month <= 12; month += 1) {
    const trips = tripsForMonth(db, year, month);

    months.push({
      year,
      month,
      days: trips.filter((trip) => trip.headOffice).length,
      trips: trips.length,
      km: trips.reduce((total, trip) => total + trip.km, 0),
    });
  }

  return {
    year,
    months,
    days: months.reduce((total, row) => total + row.days, 0),
    trips: months.reduce((total, row) => total + row.trips, 0),
    km: months.reduce((total, row) => total + row.km, 0),
  };
}

/** Rule 10: days at a travel-relevant office that were not driven — the SKAT day. */
export function headOfficeDays(db: Database, year: number): number {
  return skatYear(db, year).days;
}

// ── year view ──────────────────────────────────────────────
export interface YearMonthRow {
  year: number;
  month: number;
  worked: Minutes;
  norm: Minutes;
  balance: Minutes;
  earnedDays: number;
  usedDays: number;
  remainingDays: number;
  sickDays: number;
  km: number;
}

export interface YearSummary {
  year: number;
  months: YearMonthRow[];
  totals: RangeSummary;
  vacation: { earnedDays: number; usedDays: number; remainingDays: number };
  lots: LotStatus[];
}

/** Statutory lots accrue one per accrual month; special is granted at the start. */
function earnedInMonth(db: Database, monthKey: string): number {
  return db.vacationLots
    .filter((lot) => lotAccrualMonth(lot) === monthKey)
    .reduce((total, lot) => total + lot.grantedDays, 0);
}

export function yearSummary(db: Database, year: number, today: ISODate): YearSummary {
  const months: YearMonthRow[] = [];
  let earned = 0;
  let used = 0;
  let lastRemaining = 0;

  for (let month = 1; month <= 12; month += 1) {
    const { first, last } = monthBounds(year, month);
    const key = `${year}-${String(month).padStart(2, "0")}`;
    const totals = rangeSummary(db, first, last, today);

    // Special leave is one lot granted at the window start, so it earns in that
    // month rather than accruing monthly.
    const specialHere = db.vacationLots
      .filter((lot) => lot.kind === "special")
      .filter((lot) =>
        db.vacationYears.some(
          (window) => window.id === lot.yearId && window.startsOn.startsWith(key),
        ),
      )
      .reduce((total, lot) => total + lot.grantedDays, 0);

    const earnedDays = earnedInMonth(db, key) + specialHere;
    const usedDays = totals.vacationDays + totals.specialDays;
    const window = vacationYearContaining(db, last);
    const remainingDays = window ? vacationStatus(db, window.id, last).remainingDays : 0;

    earned += earnedDays;
    used += usedDays;
    lastRemaining = remainingDays;

    months.push({
      year,
      month,
      worked: totals.worked,
      norm: totals.norm,
      balance: totals.balance,
      earnedDays,
      usedDays,
      remainingDays,
      sickDays: totals.sickDays,
      km: totals.km,
    });
  }

  const first = `${year}-01-01`;
  const last = `${year}-12-31`;
  const statusByYear = new Map<string, LotStatus[]>();
  const lots = [...db.vacationLots]
    .filter((lot) => {
      const window = db.vacationYears.find((row) => row.id === lot.yearId);
      return window !== undefined && window.startsOn <= last && window.expiresOn >= first;
    })
    .flatMap((lot) => {
      if (!statusByYear.has(lot.yearId)) {
        statusByYear.set(lot.yearId, vacationStatus(db, lot.yearId, last).lots);
      }

      return (statusByYear.get(lot.yearId) ?? []).filter((row) => row.lot.id === lot.id);
    });

  return {
    year,
    months,
    totals: rangeSummary(db, first, last, today),
    vacation: { earnedDays: earned, usedDays: used, remainingDays: lastRemaining },
    lots,
  };
}

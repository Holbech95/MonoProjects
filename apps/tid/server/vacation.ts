import { randomUUID } from "node:crypto";

import {
  addDays,
  type Database,
  type ISODate,
  type VacationClosePreview,
  type VacationConfig,
  type VacationLot,
  type VacationYear,
  type YearClose,
} from "@monoprojects/tid-schema";

import {
  lotAccrualMonth,
  vacationStatus,
  vacationYearContaining,
  windowFlexBalance,
} from "../src/lib/calc.ts";
import { ApiError } from "./errors.ts";

/**
 * The vacation ledger (spec §4 rules 6–8): materialise `VacationYear` and
 * `VacationLot` rows from the configuration, resolve the lot a booking spends,
 * and close a window.
 *
 * Materialising is idempotent: every row is derived from the settings plus the
 * window it belongs to, so running it on every boot either changes nothing or
 * fills in a window that has not been written yet. A lot that already has spend
 * against it is never rewritten — the conflict is surfaced instead.
 */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Today in local time — the server and the SPA must agree on which day it is. */
export function serverToday(): ISODate {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

/** First day of the month `months` after `date`, UTC. */
function addMonths(date: ISODate, months: number): ISODate {
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  const shifted = new Date(Date.UTC(year, month - 1 + months, 1));

  return shifted.toISOString().slice(0, 10);
}

/** Last day of the month `months - 1` after `start`'s month (window inclusive). */
function windowExpiry(startsOn: ISODate, windowMonths: number): ISODate {
  const year = Number(startsOn.slice(0, 4));
  const month = Number(startsOn.slice(5, 7));
  const last = new Date(Date.UTC(year, month - 1 + windowMonths, 0));

  return last.toISOString().slice(0, 10);
}

function yearIdFor(startsOn: ISODate): string {
  const year = Number(startsOn.slice(0, 4));
  return `${year}-${pad((year + 1) % 100)}`;
}

interface WindowSpec {
  id: string;
  startsOn: ISODate;
  expiresOn: ISODate;
}

function windowSpec(startsOn: ISODate, config: VacationConfig): WindowSpec {
  return {
    id: yearIdFor(startsOn),
    startsOn,
    expiresOn: windowExpiry(startsOn, config.windowMonths),
  };
}

/** The newest window whose accrual start has arrived. */
export function currentWindowStart(today: ISODate, config: VacationConfig): ISODate {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  const startYear = month >= config.accrualStartMonth ? year : year - 1;

  return `${startYear}-${pad(config.accrualStartMonth)}-01`;
}

export function currentWindow(db: Database, today: ISODate): WindowSpec {
  return windowSpec(currentWindowStart(today, db.settings.vacation), db.settings.vacation);
}

export function nextWindow(db: Database, yearId: string): WindowSpec | null {
  const year = db.vacationYears.find((row) => row.id === yearId);

  if (!year) return null;

  return windowSpec(
    addMonths(year.startsOn, db.settings.vacation.accrualMonths),
    db.settings.vacation,
  );
}

/** One round of 25/12, the same precision the fixtures use. */
function monthlyAmount(config: VacationConfig, key: string): number {
  const override = config.monthlyDayOverrides[key];

  if (override !== undefined) return override;

  return Number((config.statutoryDaysPerYear / config.accrualMonths).toFixed(4));
}

function desiredLots(spec: WindowSpec, config: VacationConfig): VacationLot[] {
  const lots: VacationLot[] = [];

  for (let index = 0; index < config.accrualMonths; index += 1) {
    const at = addMonths(spec.startsOn, index);
    const key = at.slice(0, 7);

    lots.push({
      id: `lot-${spec.id}-stat-${key}`,
      yearId: spec.id,
      kind: "statutory",
      label: `${MONTHS[Number(at.slice(5, 7)) - 1]} ${at.slice(0, 4)}`,
      grantedDays: monthlyAmount(config, key),
      expiresOn: spec.expiresOn,
    });
  }

  lots.push({
    id: `lot-${spec.id}-special`,
    yearId: spec.id,
    kind: "special",
    label: `Special ${spec.id}`,
    grantedDays: config.specialDaysPerYear,
    expiresOn: spec.expiresOn,
  });

  return lots;
}

/** Any entry — live or restorable — that points at this lot. */
function lotHasSpend(db: Database, lotId: string): boolean {
  return db.entries.some((entry) => entry.kind !== "work" && entry.lotId === lotId);
}

function yearHasSpend(db: Database, yearId: string): boolean {
  return db.vacationLots
    .filter((lot) => lot.yearId === yearId)
    .some((lot) => lotHasSpend(db, lot.id));
}

export interface LedgerResult {
  createdYears: string[];
  createdLots: number;
  updatedLots: number;
  removedLots: number;
  conflicts: string[];
}

/**
 * Materialise the current window and the one after it. Config changes that
 * would rewrite a lot with spend against it come back as `conflicts`, and the
 * caller refuses the write rather than destroying the history.
 */
export function materializeLedger(db: Database, today: ISODate): LedgerResult {
  const config = db.settings.vacation;
  const result: LedgerResult = {
    createdYears: [],
    createdLots: 0,
    updatedLots: 0,
    removedLots: 0,
    conflicts: [],
  };

  const current = windowSpec(currentWindowStart(today, config), config);
  const following = windowSpec(addMonths(current.startsOn, config.accrualMonths), config);

  for (const spec of [current, following]) {
    const existing = db.vacationYears.find((year) => year.id === spec.id);

    if (!existing) {
      db.vacationYears.push({ ...spec, closedAt: null });
      result.createdYears.push(spec.id);
    } else if (existing.startsOn !== spec.startsOn || existing.expiresOn !== spec.expiresOn) {
      if (yearHasSpend(db, spec.id) || existing.closedAt !== null) {
        result.conflicts.push(
          `The ${spec.id} vacation year already has days spent against it, so its dates cannot move.`,
        );
        continue;
      }

      existing.startsOn = spec.startsOn;
      existing.expiresOn = spec.expiresOn;
      result.updatedLots += 1;
    }

    const wanted = desiredLots(spec, config);
    const wantedIds = new Set(wanted.map((lot) => lot.id));

    for (const lot of wanted) {
      const stored = db.vacationLots.find((row) => row.id === lot.id);

      if (!stored) {
        db.vacationLots.push(lot);
        result.createdLots += 1;
        continue;
      }

      if (stored.grantedDays === lot.grantedDays && stored.expiresOn === lot.expiresOn) continue;

      if (lotHasSpend(db, stored.id)) {
        result.conflicts.push(
          `The ${stored.label} lot already has days spent against it, so its grant cannot change.`,
        );
        continue;
      }

      Object.assign(stored, lot);
      result.updatedLots += 1;
    }

    // A shortened accrual period or a moved start leaves stale statutory lots
    // behind. Free ones go; one with spend stays and is reported above.
    const stale = db.vacationLots.filter(
      (lot) =>
        lot.yearId === spec.id &&
        (lot.kind === "statutory" || lot.kind === "special") &&
        !wantedIds.has(lot.id),
    );

    for (const lot of stale) {
      if (lotHasSpend(db, lot.id)) {
        result.conflicts.push(
          `The ${lot.label} lot no longer belongs to ${spec.id} but has spend.`,
        );
        continue;
      }

      db.vacationLots = db.vacationLots.filter((row) => row.id !== lot.id);
      result.removedLots += 1;
    }
  }

  db.vacationYears.sort((left, right) => left.startsOn.localeCompare(right.startsOn));

  return result;
}

/**
 * Rule 7: special first (it cannot carry), then statutory by nearest expiry —
 * which for one window means the earliest accrual month. A manual override is
 * accepted as long as it belongs to the window that covers the date.
 */
export function resolveLotId(db: Database, date: ISODate, requested: string | null): string | null {
  const window = vacationYearContaining(db, date);

  if (!window) return null;

  if (requested !== null) {
    const lot = db.vacationLots.find((row) => row.id === requested);

    if (!lot || lot.yearId !== window.id) {
      throw new ApiError(400, `${requested} is not a lot in the ${window.id} vacation year.`);
    }

    return lot.id;
  }

  // A closed window cannot take new spend: its lots were carried or forfeited.
  if (window.closedAt !== null) {
    throw new ApiError(
      409,
      `The ${window.id} vacation year is closed; book the day in a window that is still open.`,
    );
  }

  // The day before the booking, so an entry already on this date does not
  // consume the very day it is about to be recomputed for.
  const status = vacationStatus(db, window.id, addDays(date, -1));
  const special = status.lots.find((row) => row.lot.kind === "special" && row.remainingDays > 0);

  if (special) return special.lot.id;

  const statutory = status.lots
    .filter((row) => row.lot.kind === "statutory" && row.remainingDays > 0)
    .sort(
      (left, right) =>
        left.lot.expiresOn.localeCompare(right.lot.expiresOn) ||
        (lotAccrualMonth(left.lot) ?? "").localeCompare(lotAccrualMonth(right.lot) ?? ""),
    );

  return (
    statutory[0]?.lot.id ?? status.lots.find((row) => row.lot.kind === "statutory")?.lot.id ?? null
  );
}

export type ClosePreview = VacationClosePreview;

function roundDays(value: number): number {
  return Number(value.toFixed(4));
}

export function closePreview(db: Database, yearId: string, today: ISODate): ClosePreview {
  const year = db.vacationYears.find((row) => row.id === yearId);

  if (!year) {
    throw new ApiError(404, `No vacation year with id ${yearId}.`);
  }

  if (year.startsOn > today) {
    throw new ApiError(
      409,
      `The ${yearId} vacation year starts on ${year.startsOn}; there is nothing to close yet.`,
    );
  }

  const next = nextWindow(db, yearId);

  if (!next) {
    throw new ApiError(409, `The window after ${yearId} could not be resolved from the settings.`);
  }

  const status = vacationStatus(db, yearId, today);
  // Every day still on any of the window's lots dies at the close; the carry
  // rescues only statutory days, so special and carried leftovers are forfeited
  // too and must not disappear without a number.
  const expiringDays = roundDays(Math.max(0, status.remainingDays));
  const statutoryLeftoverDays = roundDays(Math.max(0, status.statutoryRemainingDays));
  const proposedCarriedDays = roundDays(
    Math.min(statutoryLeftoverDays, db.settings.vacation.carryOverMaxDays),
  );

  return {
    year,
    next,
    expiringDays,
    statutoryLeftoverDays,
    proposedCarriedDays,
    forfeitedDays: roundDays(Math.max(0, expiringDays - proposedCarriedDays)),
    flexBalanceMinutes: windowFlexBalance(db, yearId, today),
    alreadyClosed: year.closedAt !== null,
    carriedLotId: `lot-${next.id}-carried-${yearId}`,
  };
}

export interface CloseResult {
  close: YearClose;
  lot: VacationLot;
  next: VacationYear;
}

/**
 * Rule 8, destructive half: a `carried` lot in the new window, a `YearClose`
 * record that names what was forfeited, and the flex balance written down. The
 * closed window keeps every lot and every booking it had.
 */
export function closeVacationYear(
  db: Database,
  yearId: string,
  today: ISODate,
  note: string,
): CloseResult {
  const preview = closePreview(db, yearId, today);

  if (preview.alreadyClosed) {
    throw new ApiError(409, `The ${yearId} vacation year is already closed.`);
  }

  if (db.yearCloses.some((row) => row.vacationYearId === yearId)) {
    throw new ApiError(409, `A close for ${yearId} already exists.`);
  }

  // The target window must exist before a lot can point at it.
  materializeLedger(db, today);

  let next = db.vacationYears.find((row) => row.id === preview.next.id);

  if (!next) {
    next = { ...preview.next, closedAt: null };
    db.vacationYears.push(next);
  }

  if (db.vacationLots.some((row) => row.id === preview.carriedLotId)) {
    throw new ApiError(409, `A carried lot from ${yearId} already exists in ${next.id}.`);
  }

  const lot: VacationLot = {
    id: preview.carriedLotId,
    yearId: next.id,
    kind: "carried",
    label: `Carried from ${yearId}`,
    grantedDays: preview.proposedCarriedDays,
    expiresOn: next.expiresOn,
  };

  const close: YearClose = {
    id: `close-${yearId}-${randomUUID()}`,
    vacationYearId: yearId,
    closedAt: new Date().toISOString(),
    carriedDays: preview.proposedCarriedDays,
    forfeitedDays: preview.forfeitedDays,
    flexCarriedMinutes: preview.flexBalanceMinutes,
    note,
  };

  const year = db.vacationYears.find((row) => row.id === yearId);
  if (year) year.closedAt = close.closedAt;

  db.vacationLots.push(lot);
  db.yearCloses.push(close);

  return { close, lot, next };
}

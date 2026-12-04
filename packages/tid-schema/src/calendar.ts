import type { ISODate } from "./types.ts";

/**
 * Calendar math on `ISODate` strings.
 *
 * Everything here runs in UTC: a date is a calendar day, not an instant, so
 * local time and daylight saving must never shift it. Dates are the unit the
 * grid renders, the server keys entries by, and the change log records.
 */

const DAY_MS = 86_400_000;
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** `2026-09-01` → a UTC midnight `Date`. Throws on anything else. */
export function parseISODate(date: ISODate): Date {
  const match = ISO_DATE.exec(date);

  if (!match) {
    throw new Error(`Not a date as YYYY-MM-DD: ${date}`);
  }

  const parsed = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));

  // Date.UTC rolls 2026-02-31 into March; only a round trip proves the day exists.
  if (toISODate(parsed) !== date) {
    throw new Error(`No such calendar date: ${date}`);
  }

  return parsed;
}

/** A `Date` → its UTC calendar day. */
export function toISODate(date: Date): ISODate {
  return date.toISOString().slice(0, 10);
}

export function isISODate(value: string): boolean {
  try {
    parseISODate(value);
    return true;
  } catch {
    return false;
  }
}

export function addDays(date: ISODate, days: number): ISODate {
  return toISODate(new Date(parseISODate(date).getTime() + days * DAY_MS));
}

/** 0 = Sunday … 6 = Saturday, matching `Date.getUTCDay()`. */
export function weekdayOf(date: ISODate): number {
  return parseISODate(date).getUTCDay();
}

/** Saturday or Sunday — the one place that decides what a weekend is. */
export function isWeekend(date: ISODate): boolean {
  const weekday = weekdayOf(date);
  return weekday === 0 || weekday === 6;
}

/** The Monday on or before `date`. ISO weeks start on Monday. */
export function startOfISOWeek(date: ISODate): ISODate {
  const offset = (weekdayOf(date) + 6) % 7;
  return addDays(date, -offset);
}

export interface IsoWeek {
  year: number;
  week: number;
}

/**
 * ISO-8601 week and week-year. A week belongs to the year that owns its
 * Thursday, which is why 2026-12-31 and 2027-01-01 are both week 53 of 2026.
 */
export function isoWeek(date: ISODate): IsoWeek {
  const thursday = addDays(startOfISOWeek(date), 3);
  const year = Number(thursday.slice(0, 4));
  const firstThursday = addDays(startOfISOWeek(`${year}-01-04`), 3);
  const weeks = Math.round(
    (parseISODate(thursday).getTime() - parseISODate(firstThursday).getTime()) / (7 * DAY_MS),
  );

  return { year, week: 1 + weeks };
}

/** Inclusive list of dates from `from` to `to`; empty when `to` is earlier. */
export function eachDate(from: ISODate, to: ISODate): ISODate[] {
  const dates: ISODate[] = [];

  for (let cursor = from; cursor <= to; cursor = addDays(cursor, 1)) {
    dates.push(cursor);
  }

  return dates;
}

/** `month` is 1–12, as in the route `/month/:year/:month`. */
export function monthBounds(year: number, month: number): { first: ISODate; last: ISODate } {
  const first = `${year}-${String(month).padStart(2, "0")}-01`;
  const last = toISODate(new Date(Date.UTC(year, month, 0)));

  return { first, last };
}

/**
 * The dates the month grid renders: whole ISO weeks, from the Monday on or
 * before the 1st to the Sunday on or after the last. A week subtotal needs all
 * seven of its days to mean anything.
 */
export function monthGridRange(year: number, month: number): { first: ISODate; last: ISODate } {
  const { first, last } = monthBounds(year, month);

  return {
    first: startOfISOWeek(first),
    last: addDays(startOfISOWeek(last), 6),
  };
}

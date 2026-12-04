import type { ISODate } from "@monoprojects/tid-schema";

/**
 * Calendar-date helpers with no locale and no Vue, so the server and the
 * hand-check script can read "today" without loading the app's i18n layer.
 */

/** An instant → its calendar day in local time. */
export function localDateOf(instant: string): ISODate {
  const date = new Date(instant);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

/** Today as a calendar date in local time — `toISOString` would be yesterday in Jutland. */
export function localToday(): ISODate {
  return localDateOf(new Date().toISOString());
}

/**
 * A plausible calendar year: an integer between 1900 and 2200. One predicate, so
 * a route param and a hand-typed `?year=` cannot disagree about what a year is.
 */
export function isYear(value: number): boolean {
  return Number.isInteger(value) && value >= 1900 && value <= 2200;
}

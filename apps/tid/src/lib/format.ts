import type { ISODate } from "@monoprojects/tid-schema";

/**
 * Date and number labels for the views. One place, so a day reads the same in
 * the header column, a row and a week range — and one place to teach a locale
 * later.
 */

const DAY = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

const SHORT = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

const LONG = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

const MONTH = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

const MONTH_SHORT = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" });

const utc = (date: ISODate) => new Date(`${date}T00:00:00Z`);

/** `Tue 8 Sept` */
export function formatDay(date: ISODate): string {
  return DAY.format(utc(date));
}

/** `31 Aug` */
export function formatShortDay(date: ISODate): string {
  return SHORT.format(utc(date));
}

/** `8 September 2026` */
export function formatDate(date: ISODate): string {
  return LONG.format(utc(date));
}

/** `2026-09` → `September 2026`. */
export function formatMonth(year: number, month: number): string {
  return MONTH.format(new Date(Date.UTC(year, month - 1, 1)));
}

/** `2026-09` → `Sep`. */
export function formatMonthShort(month: number): string {
  return MONTH_SHORT.format(new Date(Date.UTC(2000, month - 1, 1)));
}

/** `2.08`, `5`, `0.5` — days are fractional, never a clock string. */
export function formatDays(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded)
    ? String(rounded)
    : rounded.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
}

/** Today as a calendar date in local time — `toISOString` would be yesterday in Jutland. */
export function localToday(): ISODate {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

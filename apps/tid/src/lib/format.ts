import type { ISODate } from "@monoprojects/tid-schema";

/**
 * Date labels for the grid. One place, so a day reads the same in the header
 * column, a row and a week range — and one place to teach a locale later.
 */

const DAY = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

const SHORT = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

const utc = (date: ISODate) => new Date(`${date}T00:00:00Z`);

/** `Tue 8 Sept` */
export function formatDay(date: ISODate): string {
  return DAY.format(utc(date));
}

/** `31 Aug` */
export function formatShortDay(date: ISODate): string {
  return SHORT.format(utc(date));
}

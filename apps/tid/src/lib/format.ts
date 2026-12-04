import type { ISODate } from "@monoprojects/tid-schema";

import { localeTag, t } from "../i18n";
import { formatDays } from "./days";

/**
 * Date and number labels for the views. One place, so a day reads the same in
 * the header column, a row and a week range — and the formatters are rebuilt
 * per locale, so a language switch flips the month and weekday names too.
 */

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const tag = localeTag();
  const key = `${tag}:${JSON.stringify(options)}`;
  const cached = formatters.get(key);

  if (cached) return cached;

  const created = new Intl.DateTimeFormat(tag, { ...options, timeZone: "UTC" });
  formatters.set(key, created);
  return created;
}

const utc = (date: ISODate) => new Date(`${date}T00:00:00Z`);

/** `Tue 8 Sept` */
export function formatDay(date: ISODate): string {
  return formatter({ weekday: "short", day: "numeric", month: "short" }).format(utc(date));
}

/** `31 Aug` */
export function formatShortDay(date: ISODate): string {
  return formatter({ day: "numeric", month: "short" }).format(utc(date));
}

/** `8 September 2026` */
export function formatDate(date: ISODate): string {
  return formatter({ day: "numeric", month: "long", year: "numeric" }).format(utc(date));
}

/** `2026-09` → `September 2026`. */
export function formatMonth(year: number, month: number): string {
  return formatter({ month: "long", year: "numeric" }).format(
    new Date(Date.UTC(year, month - 1, 1)),
  );
}

/** A month's name alone, for a picker: `September` / `september`. */
export function formatMonthName(month: number): string {
  return formatter({ month: "long" }).format(new Date(Date.UTC(2026, month - 1, 1)));
}

/** `Sep` / `sept.` — the narrow column headers of the SKAT km table. */
export function formatMonthShort(year: number, month: number): string {
  return formatter({ month: "short" }).format(new Date(Date.UTC(year, month - 1, 1)));
}

/** `12 d` — the unit comes from the dictionary, so it is not glued on twice. */
export function formatDaysUnit(value: number): string {
  return `${formatDays(value)} ${t("common.dayUnit")}`;
}

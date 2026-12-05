import { isWeekend, weekdayOf } from "./calendar.ts";
import { ruleAt, sortByEffectiveFrom } from "./rules.ts";
import type {
  BreakRule,
  ClockTime,
  EntryInput,
  Holiday,
  ISODate,
  Minutes,
  Settings,
  WorkEntryInput,
  WorkSegment,
} from "./types.ts";

/**
 * Spec §4 rules 1–4 as pure functions. Nothing here reads a store or a clock's
 * "now": a date and the day's entry are all a number needs.
 *
 * The two break numbers live on the rule, but the deduction that actually
 * applies is `entry.breakMinutes` — that field is the resolved value the grid
 * writes when a day's times change, and it is what rule 2 subtracts.
 */

const DAY_MINUTES = 24 * 60;
const CLOCK_TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** `08:00` → 480. Null when the string is not a clock time. */
export function clockToMinutes(value: ClockTime): Minutes | null {
  const match = CLOCK_TIME.exec(value);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

/** 480 → `08:00`. Wraps past midnight, so 1440 → `00:00`. */
export function minutesToClock(value: Minutes): ClockTime {
  const wrapped = ((value % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES;
  const hours = Math.floor(wrapped / 60);
  return `${String(hours).padStart(2, "0")}:${String(wrapped % 60).padStart(2, "0")}`;
}

/** 450 → `7:30`, −90 → `-1:30`. The display form for every hours cell. */
export function formatMinutes(value: Minutes): string {
  const sign = value < 0 ? "-" : "";
  const absolute = Math.abs(value);
  return `${sign}${Math.floor(absolute / 60)}:${String(absolute % 60).padStart(2, "0")}`;
}

/** `end − start`, midnight-crossing allowed. 0 when either time is missing. */
export function spanMinutes(start: ClockTime | null, end: ClockTime | null): Minutes {
  const from = start === null ? null : clockToMinutes(start);
  const to = end === null ? null : clockToMinutes(end);

  if (from === null || to === null) return 0;

  return (to - from + DAY_MINUTES) % DAY_MINUTES;
}

/** Rule 2: the segment's own minutes, or its span. A duration override wins. */
export function segmentMinutes(segment: WorkSegment): Minutes {
  return segment.minutes ?? spanMinutes(segment.start, segment.end);
}

/** First start → last end, gaps included (rule 3). */
export function daySpanMinutes(segments: WorkSegment[]): Minutes {
  const first = segments.find((segment) => segment.start !== null);
  const last = [...segments].reverse().find((segment) => segment.end !== null);

  if (!first || !last) return 0;

  return spanMinutes(first.start, last.end);
}

/** Rule 3: deduct the default only past the threshold, and never when untaken. */
export function resolveBreakMinutes(
  rule: Pick<BreakRule, "defaultMinutes" | "thresholdMinutes">,
  span: Minutes,
  breakTaken: boolean,
): Minutes {
  if (!breakTaken) return 0;
  return span > rule.thresholdMinutes ? rule.defaultMinutes : 0;
}

/**
 * Rule 2: segment minutes minus the day's break. Rule 3 makes `breakTaken` the
 * authority: a day whose break was not taken deducts nothing, whatever number
 * is stored on it (the number is kept so unticking and reticking is lossless).
 */
export function workEntryWorkedMinutes(entry: WorkEntryInput): Minutes {
  const gross = entry.segments.reduce((total, segment) => total + segmentMinutes(segment), 0);
  const deduction = entry.breakTaken ? entry.breakMinutes : 0;

  return gross - deduction;
}

/** An absence is not work: the Hours column shows its credit, not a total. */
export function entryWorkedMinutes(entry: EntryInput): Minutes {
  return entry.kind === "work" ? workEntryWorkedMinutes(entry) : 0;
}

/**
 * Rule 1: holiday override → weekday norm → 0 at the weekend.
 *
 * Throws on a malformed date: every stored date is schema-validated, so one
 * that is not a date is a bug worth surfacing rather than a silent 0 that
 * quietly changes a balance.
 */
export function dayNormMinutes(settings: Settings, date: ISODate, holidays: Holiday[]): Minutes {
  const holiday = holidays.find((row) => row.date === date);

  if (holiday) return holiday.normMinutes;

  if (isWeekend(date)) return 0;

  const weekday = weekdayOf(date);

  // A date older than every rule (the week view still renders whole ISO weeks,
  // and stored entries can predate the earliest schedule) falls back to that
  // earliest schedule rather than throwing inside a render and blanking the
  // screen.
  let rule;
  try {
    rule = ruleAt(settings.norms, date);
  } catch {
    rule = sortByEffectiveFrom(settings.norms)[0]!;
  }

  return rule.weekdayMinutes[weekday - 1] ?? 0;
}

/**
 * What an absence credits back. Flex-off credits 0 (rule 4) and a work day is
 * not an absence. The stored `costMinutes` is the snapshot taken when the day
 * was recorded, so a day logged under last year's norm keeps its own number;
 * the norm is only the fallback for a row with no snapshot (a 0-cost day).
 */
export function absenceCreditMinutes(entry: EntryInput, normMinutes: Minutes): Minutes {
  if (entry.kind === "work" || entry.kind === "flex_off") return 0;
  return entry.costMinutes > 0 ? entry.costMinutes : Math.round(normMinutes * entry.fraction);
}

export interface DayTotals {
  worked: Minutes;
  norm: Minutes;
  balance: Minutes;
}

/**
 * Rule 4: work → worked − norm, vacation/special/sick → their credit − norm,
 * flex-off → no credit (so it draws the balance down), nothing logged → −norm.
 *
 * The absence credit is `norm × fraction` rather than the stored snapshot: a
 * half day of leave must leave half the norm on the balance, and a full day
 * must stay balance-neutral even after a retroactive norm change. The snapshot
 * on the entry is what the day consumed for display (`absenceCreditMinutes`),
 * not what the balance credits.
 */
export function dayTotals(entry: EntryInput | null, normMinutes: Minutes): DayTotals {
  const worked = entry === null ? 0 : entryWorkedMinutes(entry);

  let balance: Minutes;
  if (entry === null) {
    balance = -normMinutes;
  } else if (entry.kind === "work") {
    balance = worked - normMinutes;
  } else if (entry.kind === "flex_off") {
    balance = -normMinutes;
  } else {
    balance = Math.round(normMinutes * entry.fraction) - normMinutes;
  }

  return { worked, norm: normMinutes, balance };
}

export function sumTotals(days: DayTotals[]): DayTotals {
  return days.reduce<DayTotals>(
    (total, day) => ({
      worked: total.worked + day.worked,
      norm: total.norm + day.norm,
      balance: total.balance + day.balance,
    }),
    { worked: 0, norm: 0, balance: 0 },
  );
}

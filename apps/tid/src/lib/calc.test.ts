import {
  type AbsenceEntry,
  createEmptyDatabase,
  type Database,
  type DayTotals,
  type ISODate,
  isoWeek,
  monthDates,
  sumTotals,
  type WorkEntry,
  type WorkSegment,
} from "@monoprojects/tid-schema";
import { describe, expect, it } from "vitest";

import { dayContribution, dayNorm, dayWorked, liveEntry, monthSummary } from "./calc";

/**
 * Unit tests over `lib/calc.ts` — the stored-day arithmetic behind every figure
 * the app shows. Pure modules only: no component, no mount, no DOM. Component
 * behaviour stays with the browser walk until the repo grows a DOM harness,
 * which the spec does not ask for.
 *
 * The cases are the three the grid reviews kept getting wrong: what a split
 * does to the total, what a cell override counts as, and whether the week bands
 * and the month read the same days.
 */

const STAMP = "2026-11-01T09:00:00+01:00";

function segment(overrides: Partial<WorkSegment> = {}): WorkSegment {
  return {
    order: 0,
    officeId: "office-primary",
    transport: "none",
    start: "08:00",
    end: "16:00",
    minutes: null,
    km: null,
    projectId: "project-2412",
    taskTypeId: null,
    ...overrides,
  };
}

function workEntry(
  id: string,
  date: ISODate,
  segments: WorkSegment[],
  overrides: Partial<WorkEntry> = {},
): WorkEntry {
  return {
    id,
    kind: "work",
    date,
    segments: segments.map((item, order) => ({ ...item, order })),
    breakTaken: true,
    breakMinutes: 30,
    note: "",
    createdAt: STAMP,
    updatedAt: STAMP,
    deletedAt: null,
    ...overrides,
  };
}

function vacationEntry(id: string, date: ISODate, fraction = 1): AbsenceEntry {
  return {
    id,
    kind: "vacation",
    date,
    fraction,
    lotId: null,
    costMinutes: 450,
    sickCategory: null,
    reason: "",
    note: "",
    createdAt: STAMP,
    updatedAt: STAMP,
    deletedAt: null,
  };
}

/** The seeded settings (Mon–Thu 450, Fri 420, break 30 past 330) plus entries. */
function database(entries: Database["entries"] = []): Database {
  return { ...createEmptyDatabase(new Date("2026-01-01T00:00:00.000Z")), entries };
}

describe("dayWorked", () => {
  it("leaves the day total unchanged when the day is split in two", () => {
    // Rule 2/3 arithmetic: the day's break is deducted once, not once per
    // segment. `addSegment` performs the split; this is the total it must not
    // move — two halves of the same span read what the one span read.
    const whole = workEntry("e-whole", "2026-11-02", [segment()]);
    const split = workEntry("e-split", "2026-11-02", [
      segment({ start: "08:00", end: "12:00" }),
      segment({ start: "12:00", end: "16:00" }),
    ]);

    expect(dayWorked(whole)).toBe(450);
    expect(dayWorked(split)).toBe(450);
  });

  it("counts an overridden cell as only the override", () => {
    // Rule 2: a segment's `minutes` is the stored override and wins over its
    // span, so a day whose hours cell was set to 5:00 totals 5:00 − the 30
    // minute break, not the 8:00 the times still span.
    const entry = workEntry("e-override", "2026-11-02", [segment({ minutes: 300 })]);

    expect(dayWorked(entry)).toBe(270);
  });
});

describe("monthSummary", () => {
  it("has its week bands sum to the month's days", () => {
    // The bands and the month are two traversals of the same dates: every date
    // belongs to exactly one band, so the sums must agree even with unlogged
    // days, a short day and a half vacation in the month.
    const db = database([
      workEntry("e-mon", "2026-11-02", [segment()]),
      workEntry("e-tue", "2026-11-03", [segment({ end: "12:00" })], { breakMinutes: 0 }),
      vacationEntry("e-wed", "2026-11-04", 0.5),
    ]);
    const today = "2026-11-30";

    const bands = new Map<string, DayTotals[]>();
    for (const date of monthDates(2026, 11)) {
      const { year, week } = isoWeek(date);
      const key = `${year}-${week}`;
      const days = bands.get(key) ?? [];
      days.push({
        worked: dayWorked(liveEntry(db, date)),
        norm: dayNorm(db, date),
        balance: dayContribution(db, date),
      });
      bands.set(key, days);
    }

    const byWeeks = sumTotals([...bands.values()].map((days) => sumTotals(days)));
    const month = monthSummary(db, 2026, 11, today).totals;

    expect(byWeeks).toEqual({ worked: month.worked, norm: month.norm, balance: month.balance });
  });
});

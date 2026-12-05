import { describe, expect, it } from "vitest";

import {
  addDays,
  eachDate,
  isoWeek,
  isISODate,
  monthBounds,
  monthDates,
  parseISODate,
  startOfISOWeek,
  weekdayOf,
} from "./calendar.ts";

describe("parseISODate", () => {
  it("reads a date as UTC midnight, so no timezone can shift the day", () => {
    const parsed = parseISODate("2026-09-01");

    expect(parsed.toISOString()).toBe("2026-09-01T00:00:00.000Z");
  });

  it("rejects a day the calendar does not have", () => {
    expect(() => parseISODate("2026-02-31")).toThrow(/2026-02-31/);
  });

  it("rejects anything that is not YYYY-MM-DD", () => {
    expect(() => parseISODate("1.9.2026")).toThrow();
    expect(isISODate("2026-9-1")).toBe(false);
    expect(isISODate("2026-09-01")).toBe(true);
  });
});

describe("addDays", () => {
  it("crosses a month boundary", () => {
    expect(addDays("2026-09-30", 1)).toBe("2026-10-01");
  });

  it("crosses a year boundary backwards", () => {
    expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
  });

  it("survives a daylight-saving change because it works in UTC", () => {
    expect(addDays("2026-10-24", 1)).toBe("2026-10-25");
    expect(addDays("2026-03-28", 1)).toBe("2026-03-29");
  });
});

describe("weekdayOf", () => {
  it("is 0 on Sunday and 6 on Saturday", () => {
    expect(weekdayOf("2026-09-06")).toBe(0);
    expect(weekdayOf("2026-09-05")).toBe(6);
    expect(weekdayOf("2026-09-01")).toBe(2);
  });
});

describe("startOfISOWeek", () => {
  it("returns the Monday of the week, and the date itself when it is one", () => {
    expect(startOfISOWeek("2026-09-01")).toBe("2026-08-31");
    expect(startOfISOWeek("2026-09-07")).toBe("2026-09-07");
  });

  it("treats Sunday as the last day of the ISO week", () => {
    expect(startOfISOWeek("2026-09-06")).toBe("2026-08-31");
  });
});

describe("isoWeek", () => {
  it("numbers weeks the ISO-8601 way", () => {
    expect(isoWeek("2026-01-01")).toEqual({ year: 2026, week: 1 });
    expect(isoWeek("2026-09-01")).toEqual({ year: 2026, week: 36 });
    expect(isoWeek("2026-09-07")).toEqual({ year: 2026, week: 37 });
    expect(isoWeek("2026-12-31")).toEqual({ year: 2026, week: 53 });
  });

  it("gives a week to the year that owns its Thursday", () => {
    expect(isoWeek("2025-12-29")).toEqual({ year: 2026, week: 1 });
    expect(isoWeek("2027-01-01")).toEqual({ year: 2026, week: 53 });
  });
});

describe("monthBounds", () => {
  it("handles a leap February", () => {
    expect(monthBounds(2028, 2)).toEqual({ first: "2028-02-01", last: "2028-02-29" });
  });

  it("ends a 30-day month on the 30th", () => {
    expect(monthBounds(2026, 9)).toEqual({ first: "2026-09-01", last: "2026-09-30" });
  });
});

describe("monthDates", () => {
  it("walks December from the 1st to the 31st", () => {
    const dates = monthDates(2026, 12);

    expect(dates).toHaveLength(31);
    expect(dates[0]).toBe("2026-12-01");
    expect(dates.at(-1)).toBe("2026-12-31");
  });

  it("carries the leap day of a February", () => {
    const dates = monthDates(2028, 2);

    expect(dates).toHaveLength(29);
    expect(dates.at(-1)).toBe("2028-02-29");
  });
});

describe("eachDate", () => {
  it("is inclusive on both ends", () => {
    expect(eachDate("2026-09-01", "2026-09-03")).toEqual([
      "2026-09-01",
      "2026-09-02",
      "2026-09-03",
    ]);
  });

  it("is empty when the range is inverted", () => {
    expect(eachDate("2026-09-03", "2026-09-01")).toEqual([]);
  });
});

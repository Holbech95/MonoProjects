import { describe, expect, it } from "vitest";

import { createEmptyDatabase } from "./defaults.ts";
import {
  absenceCreditMinutes,
  clockToMinutes,
  dayNormMinutes,
  daySpanMinutes,
  dayTotals,
  entryWorkedMinutes,
  formatMinutes,
  minutesToClock,
  resolveBreakMinutes,
  segmentMinutes,
  spanMinutes,
  sumTotals,
  workEntryWorkedMinutes,
} from "./entry-math.ts";
import type { AbsenceEntry, WorkEntry, WorkSegment } from "./types.ts";

const database = createEmptyDatabase(new Date("2026-01-01T00:00:00.000Z"));
const breakRule = database.settings.breaks[0]!;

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

function workEntry(overrides: Partial<WorkEntry> = {}): WorkEntry {
  return {
    id: "entry-1",
    kind: "work",
    date: "2026-09-01",
    segments: [segment()],
    breakTaken: true,
    breakMinutes: 30,
    note: "",
    createdAt: "2026-09-01T08:00:00.000Z",
    updatedAt: "2026-09-01T08:00:00.000Z",
    deletedAt: null,
    ...overrides,
  };
}

function absenceEntry(overrides: Partial<AbsenceEntry> = {}): AbsenceEntry {
  return {
    id: "entry-2",
    kind: "vacation",
    date: "2026-09-02",
    fraction: 1,
    lotId: null,
    costMinutes: 450,
    sickCategory: null,
    reason: "",
    note: "",
    createdAt: "2026-09-02T08:00:00.000Z",
    updatedAt: "2026-09-02T08:00:00.000Z",
    deletedAt: null,
    ...overrides,
  };
}

describe("clock parsing", () => {
  it("reads and writes a clock time", () => {
    expect(clockToMinutes("08:00")).toBe(480);
    expect(clockToMinutes("00:00")).toBe(0);
    expect(clockToMinutes("23:59")).toBe(1439);
    expect(minutesToClock(480)).toBe("08:00");
    expect(minutesToClock(0)).toBe("00:00");
  });

  it("refuses a nonsense clock value rather than guessing", () => {
    expect(clockToMinutes("8:00")).toBeNull();
    expect(clockToMinutes("24:00")).toBeNull();
    expect(clockToMinutes("08:60")).toBeNull();
    expect(clockToMinutes("")).toBeNull();
  });

  it("wraps past midnight", () => {
    expect(minutesToClock(1440)).toBe("00:00");
  });
});

describe("formatMinutes", () => {
  it("prints hours and minutes, and keeps the sign", () => {
    expect(formatMinutes(450)).toBe("7:30");
    expect(formatMinutes(0)).toBe("0:00");
    expect(formatMinutes(-30)).toBe("-0:30");
    expect(formatMinutes(600)).toBe("10:00");
  });
});

describe("spanMinutes", () => {
  it("measures a normal day", () => {
    expect(spanMinutes("08:00", "16:00")).toBe(480);
  });

  it("allows a shift that crosses midnight", () => {
    expect(spanMinutes("22:00", "02:00")).toBe(240);
  });

  it("is 0 when either end is missing", () => {
    expect(spanMinutes(null, "16:00")).toBe(0);
    expect(spanMinutes("08:00", null)).toBe(0);
  });
});

describe("segmentMinutes", () => {
  it("uses the span when there is no override", () => {
    expect(segmentMinutes(segment())).toBe(480);
  });

  it("lets a duration override win", () => {
    expect(segmentMinutes(segment({ minutes: 240 }))).toBe(240);
  });

  it("reads a duration-only segment", () => {
    expect(segmentMinutes(segment({ start: null, end: null, minutes: 90 }))).toBe(90);
  });
});

describe("daySpanMinutes", () => {
  it("runs from the first start to the last end, gaps included", () => {
    const segments = [
      segment({ order: 0, start: "08:00", end: "12:00" }),
      segment({ order: 1, start: "12:30", end: "16:00" }),
    ];

    expect(daySpanMinutes(segments)).toBe(480);
  });

  it("is 0 when no segment carries times", () => {
    expect(daySpanMinutes([segment({ start: null, end: null, minutes: 60 })])).toBe(0);
  });
});

describe("resolveBreakMinutes", () => {
  it("deducts the default past the threshold", () => {
    expect(resolveBreakMinutes(breakRule, 480, true)).toBe(30);
  });

  it("deducts nothing at or below the threshold", () => {
    expect(resolveBreakMinutes(breakRule, 330, true)).toBe(0);
    expect(resolveBreakMinutes(breakRule, 300, true)).toBe(0);
  });

  it("deducts nothing when the break was not taken", () => {
    expect(resolveBreakMinutes(breakRule, 480, false)).toBe(0);
  });
});

describe("worked minutes", () => {
  it("reads 08:00–16:00 as 7:30", () => {
    expect(workEntryWorkedMinutes(workEntry())).toBe(450);
  });

  it("reads 08:00–13:00 as 5:00 with no deduction", () => {
    const shortDay = workEntry({
      segments: [segment({ end: "13:00" })],
      breakMinutes: resolveBreakMinutes(breakRule, 300, true),
    });

    expect(workEntryWorkedMinutes(shortDay)).toBe(300);
  });

  it("subtracts the stored break, not a recomputed one", () => {
    expect(workEntryWorkedMinutes(workEntry({ breakMinutes: 45 }))).toBe(435);
  });

  it("deducts nothing when the break was not taken, whatever number is stored", () => {
    expect(workEntryWorkedMinutes(workEntry({ breakTaken: false, breakMinutes: 30 }))).toBe(480);
  });

  it("counts an absence as zero worked", () => {
    expect(entryWorkedMinutes(absenceEntry())).toBe(0);
  });
});

describe("dayNormMinutes", () => {
  const holidays = [
    {
      id: "h1",
      date: "2026-09-03",
      name: "Company day",
      normMinutes: 0,
      source: "manual" as const,
    },
    { id: "h2", date: "2026-09-04", name: "Half day", normMinutes: 210, source: "manual" as const },
  ];

  it("uses the weekday schedule", () => {
    expect(dayNormMinutes(database.settings, "2026-09-01", [])).toBe(450); // Tuesday
    expect(dayNormMinutes(database.settings, "2026-09-04", [])).toBe(420); // Friday
  });

  it("is 0 at the weekend", () => {
    expect(dayNormMinutes(database.settings, "2026-09-05", [])).toBe(0);
    expect(dayNormMinutes(database.settings, "2026-09-06", [])).toBe(0);
  });

  it("lets a holiday override the weekday", () => {
    expect(dayNormMinutes(database.settings, "2026-09-03", holidays)).toBe(0);
    expect(dayNormMinutes(database.settings, "2026-09-04", holidays)).toBe(210);
  });

  it("falls back to the earliest schedule for a date before every rule", () => {
    // The week view renders whole ISO weeks, so January 2026 starts in December
    // 2025, which predates the 2026-effective rule this database was created with.
    expect(dayNormMinutes(database.settings, "2025-12-29", [])).toBe(450);
  });
});

describe("absenceCreditMinutes", () => {
  it("credits what the absence recorded, not today's norm", () => {
    const halfDay = absenceEntry({ fraction: 0.5, costMinutes: 225 });

    expect(absenceCreditMinutes(halfDay, 450)).toBe(225);
  });

  it("keeps the stored cost when the norm has changed since", () => {
    const loggedUnderAnOlderNorm = absenceEntry({ fraction: 1, costMinutes: 420 });

    expect(absenceCreditMinutes(loggedUnderAnOlderNorm, 450)).toBe(420);
  });

  it("falls back to norm × fraction for a row with no cost snapshot", () => {
    expect(absenceCreditMinutes(absenceEntry({ fraction: 0.5, costMinutes: 0 }), 450)).toBe(225);
  });

  it("credits nothing for a flex day", () => {
    expect(absenceCreditMinutes(absenceEntry({ kind: "flex_off" }), 450)).toBe(0);
  });
});

describe("dayTotals", () => {
  it("counts a logged day as worked minus norm", () => {
    expect(dayTotals(workEntry(), 450)).toEqual({ worked: 450, norm: 450, balance: 0 });
  });

  it("counts an empty day as its negative norm", () => {
    expect(dayTotals(null, 450)).toEqual({ worked: 0, norm: 450, balance: -450 });
  });

  it("keeps a full vacation day balance-neutral", () => {
    expect(dayTotals(absenceEntry(), 450)).toEqual({ worked: 0, norm: 450, balance: 0 });
  });

  it("leaves the unworked half of a half-day absence on the balance", () => {
    expect(dayTotals(absenceEntry({ fraction: 0.5, costMinutes: 225 }), 450)).toEqual({
      worked: 0,
      norm: 450,
      balance: -225,
    });
  });

  it("credits the current norm, not the snapshot, when the norm changed since", () => {
    // Logged under a 420 norm, read under 450: a full day still covers 450.
    expect(dayTotals(absenceEntry({ costMinutes: 420 }), 450).balance).toBe(0);
  });

  it("draws the balance down for a flex day", () => {
    expect(dayTotals(absenceEntry({ kind: "flex_off" }), 450)).toEqual({
      worked: 0,
      norm: 450,
      balance: -450,
    });
  });
});

describe("sumTotals", () => {
  it("adds worked, norm and balance", () => {
    const totals = sumTotals([dayTotals(workEntry(), 450), dayTotals(null, 450)]);

    expect(totals).toEqual({ worked: 450, norm: 900, balance: -450 });
  });

  it("is zero for no days", () => {
    expect(sumTotals([])).toEqual({ worked: 0, norm: 0, balance: 0 });
  });
});

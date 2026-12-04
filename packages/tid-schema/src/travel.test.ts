import { describe, expect, it } from "vitest";

import { createEmptyDatabase } from "./defaults.ts";
import { drivenKm, storedKm, travelDay } from "./travel.ts";
import type { Office, WorkSegment } from "./types.ts";

const database = createEmptyDatabase(new Date("2026-01-01T00:00:00.000Z"));
const offices = database.offices;
const head = offices.find((office) => office.id === "office-head")!;
const primary = offices.find((office) => office.id === "office-primary")!;
/** Flagged, but nobody has filled in how far away it is yet. */
const unreachable: Office = { ...head, id: "office-head-nodist", distanceFromHomeKm: null };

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

describe("drivenKm", () => {
  it("is the office distance for a driven trip with no override", () => {
    expect(drivenKm(head, { transport: "drove", km: null })).toBe(46);
  });

  it("lets the segment's own km win, including 0", () => {
    expect(drivenKm(head, { transport: "drove", km: 12.5 })).toBe(12.5);
    expect(drivenKm(head, { transport: "drove", km: 0 })).toBe(0);
  });

  it("stays null when the flagged office has no distance", () => {
    // Not 0: a 0 would be an override, and a distance filled in later would
    // never reach the day.
    expect(drivenKm(unreachable, { transport: "drove", km: null })).toBeNull();
  });

  it("is null for an unflagged office, driven or not", () => {
    expect(drivenKm(primary, { transport: "drove", km: 9 })).toBeNull();
    expect(drivenKm(undefined, { transport: "drove", km: 9 })).toBeNull();
  });

  it("is null for a trip that was not driven", () => {
    expect(drivenKm(head, { transport: "colleague", km: 20 })).toBeNull();
    expect(drivenKm(head, { transport: "bike", km: null })).toBeNull();
  });
});

describe("storedKm", () => {
  it("keeps a typed override, including 0", () => {
    expect(storedKm(head, { transport: "drove", km: 12.5 })).toBe(12.5);
    expect(storedKm(head, { transport: "drove", km: 0 })).toBe(0);
  });

  it("stores nothing when the trip has no override, so the office distance stays live", () => {
    // Storing the resolved 46 here would turn every save into an override, and a
    // corrected office distance would never reach these days.
    expect(storedKm(head, { transport: "drove", km: null })).toBeNull();
  });

  it("stores nothing for an unflagged office or a trip that was not driven", () => {
    expect(storedKm(primary, { transport: "drove", km: 9 })).toBeNull();
    expect(storedKm(undefined, { transport: "drove", km: 9 })).toBeNull();
    expect(storedKm(head, { transport: "bike", km: 20 })).toBeNull();
  });
});

describe("travelDay", () => {
  it("has no trip on a day whose offices are not flagged", () => {
    const day = travelDay([segment({ officeId: primary.id, transport: "drove" })], offices);

    expect(day.travelled).toBe(false);
    expect(day.notDriven).toBe(false);
    expect(day.km).toBe(0);
    expect(day.segments).toEqual([]);
  });

  it("counts a driven head-office day as a trip but not as a SKAT day", () => {
    const day = travelDay([segment({ officeId: head.id, transport: "drove" })], offices);

    expect(day.travelled).toBe(true);
    expect(day.drove).toBe(true);
    expect(day.notDriven).toBe(false);
    expect(day.km).toBe(46);
  });

  it("counts a bike or a lift as a non-driven head-office day", () => {
    for (const transport of ["bike", "colleague", "public", "walk", "none"] as const) {
      const day = travelDay([segment({ officeId: head.id, transport })], offices);

      expect(day.notDriven).toBe(true);
      expect(day.km).toBe(0);
    }
  });

  it("names the office on every travel-relevant segment", () => {
    const second: Office = { ...head, id: "office-head-2", name: "Head office north" };
    const day = travelDay(
      [
        segment({ officeId: head.id, transport: "bike" }),
        segment({ order: 1, officeId: second.id, transport: "public" }),
      ],
      [...offices, second],
    );

    expect(day.segments.map((row) => row.officeName)).toEqual(["Head office", "Head office north"]);
  });

  it("treats a two-segment day (home, then head office) as one day", () => {
    const day = travelDay(
      [
        segment({ officeId: "office-home", transport: "walk" }),
        segment({ order: 1, officeId: head.id, transport: "bike" }),
      ],
      offices,
    );

    expect(day.segments).toHaveLength(1);
    expect(day.notDriven).toBe(true);
    expect(day.km).toBe(0);
  });

  it("does not call a day head-office when any segment was driven", () => {
    const day = travelDay(
      [
        segment({ officeId: head.id, transport: "bike" }),
        segment({ order: 1, officeId: head.id, transport: "drove" }),
      ],
      offices,
    );

    expect(day.drove).toBe(true);
    expect(day.notDriven).toBe(false);
    expect(day.km).toBe(46);
  });
});

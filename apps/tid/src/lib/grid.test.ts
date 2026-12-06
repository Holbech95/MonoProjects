import type { BreakRule, ISODate, Office, WorkEntryInput } from "@monoprojects/tid-schema";
import { describe, expect, it } from "vitest";

import { cellColumn } from "../components/month/columns";
import {
  blankWorkEntry,
  type FillRow,
  type GridContext,
  planFill,
  readCell,
  sameInput,
  writeCell,
} from "./grid";

/**
 * Unit tests over `lib/grid.ts` — the cell model and the Ctrl+Enter fill, with
 * no component, no mount and no DOM. Component behaviour (focus, keyboard
 * routing, the history drawer) stays with the browser walk until the repo grows
 * a DOM harness, which the spec does not ask for.
 *
 * Each case says which level owns the rule it pins: the pure model, or the fill
 * that drives it.
 */

const BREAK: BreakRule = {
  effectiveFrom: "2026-01-01",
  defaultMinutes: 30,
  thresholdMinutes: 330,
};

const OFFICES: Office[] = [
  {
    id: "office-primary",
    name: "Primary office",
    kind: "primary",
    distanceFromHomeKm: 12,
    travelRelevant: false,
    active: true,
  },
];

/** A Monday in the fixture month: norm 450, so a blank day is 08:00–16:00. */
const MONDAY = "2026-11-02";

function context(date: ISODate): GridContext {
  return {
    date,
    norm: 450,
    break: BREAK,
    defaults: { officeId: "office-primary", projectId: "project-2412", taskTypeId: null },
    offices: OFFICES,
  };
}

/** A logged day: a task to clear, a note and a clock to keep. */
function logged(date: ISODate): WorkEntryInput {
  const blank = blankWorkEntry(context(date));

  return {
    ...blank,
    note: "keep",
    segments: [{ ...blank.segments[0]!, taskTypeId: "task-9" }],
  };
}

/** Row numbers in render order, each editing segment 0 of its date. */
function rowAtBy(...dates: ISODate[]): (row: number) => FillRow | undefined {
  const rows = dates.map((date) => ({ date, segment: 0 }));

  return (row) => rows[row];
}

describe("planFill", () => {
  it("writes no day when a null value is filled over unlogged rows", () => {
    // The rule is owned by `planFill`, not by `writeCell`: the cell model seeds
    // a full day from nothing (asserted first), so only the fill's caller can
    // know that "clear" on an unlogged row must leave it unlogged.
    const seeded = writeCell(null, 0, "task", null, context(MONDAY));
    expect(sameInput(seeded, null)).toBe(false);

    const plan = planFill(
      0,
      2,
      rowAtBy(MONDAY, "2026-11-03", "2026-11-04"),
      () => null,
      "task",
      null,
      context,
    );

    expect([...plan.keys()], "a null fill over unlogged rows must not create days").toEqual([]);
  });

  it("clears the filled cell on a logged day and leaves every other cell alone", () => {
    // Owned by `planFill`, like the case above: unlike those unlogged rows, a
    // logged row is a real edit, and the write touches one cell of one segment.
    // The task is set in the fixture, so an identity write cannot pass this case.
    const first = logged(MONDAY);
    const second = logged("2026-11-03");

    const plan = planFill(
      0,
      1,
      rowAtBy(MONDAY, "2026-11-03"),
      (date) => (date === MONDAY ? first : second),
      "task",
      null,
      context,
    );

    expect(plan.size).toBe(2);
    expect(sameInput(plan.get(MONDAY) ?? null, first), "the day must change").toBe(false);
    // The whole entry, compared exactly: only the segment's task changes.
    expect(plan.get(MONDAY)).toEqual({
      ...first,
      segments: [{ ...first.segments[0]!, taskTypeId: null }],
    });
    expect(readCell(plan.get(MONDAY) ?? null, 0, "task")).toBeNull();
    expect(readCell(plan.get(MONDAY) ?? null, 0, "start")).toBe("08:00");
    expect(readCell(plan.get(MONDAY) ?? null, 0, "note")).toBe("keep");
  });

  it("writes both segments of a split day from one plan entry", () => {
    // Owned by `planFill`'s `working.has(date)` short-circuit: two rows share a
    // date, and the second must build on the first row's write. Re-reading the
    // stored entry instead would silently drop segment A's edit.
    const blank = blankWorkEntry(context(MONDAY));
    const split: WorkEntryInput = {
      ...blank,
      segments: [blank.segments[0]!, { ...blank.segments[0]!, taskTypeId: "task-1" }],
    };
    const rows: FillRow[] = [
      { date: MONDAY, segment: 0 },
      { date: MONDAY, segment: 1 },
    ];

    const plan = planFill(
      0,
      1,
      (row) => rows[row],
      () => split,
      "task",
      "task-9",
      context,
    );

    expect(plan.size, "two rows of one day are one map entry").toBe(1);
    expect(readCell(plan.get(MONDAY) ?? null, 0, "task")).toBe("task-9");
    expect(readCell(plan.get(MONDAY) ?? null, 1, "task")).toBe("task-9");
  });
});

describe("writeCell", () => {
  it("re-shapes only the cells to the right of Type", () => {
    // Owned by `writeCell` and `withKind`: Date and Week take no editable cell
    // (`cellColumn` is null for them), so a type change rewrites the Type cell
    // and every editable column after it — and the note, the rightmost column,
    // is the one cell that survives.
    const typeIndex = [0, 1, 2, 3].find((index) => cellColumn(index, "work") === "type")!;
    expect(typeIndex).toBe(2);
    expect(cellColumn(typeIndex + 1, "work")).toBe("start");
    for (let index = 0; index < typeIndex; index += 1) {
      expect(cellColumn(index, "work")).toBeNull();
    }

    const before = logged(MONDAY);
    const after = writeCell(before, 0, "type", "vacation", context(MONDAY));

    expect(readCell(after, 0, "type")).toBe("vacation");
    // The Start and End slots now hold the absence's own fields …
    expect(readCell(after, 0, "fraction")).toBe(1);
    expect(readCell(after, 0, "reason")).toBe("");
    // … and the work-only cells read empty.
    for (const column of [
      "start",
      "end",
      "hours",
      "project",
      "task",
      "office",
      "transport",
    ] as const) {
      expect(readCell(after, 0, column)).toBeNull();
    }
    expect(readCell(after, 0, "note")).toBe("keep");
  });
});

describe("sameInput", () => {
  it("treats no entry and a blank day as different states", () => {
    // Owned by `sameInput`: a blank day is a live entry that books the norm, so
    // it is not the same as `null` (nothing logged). Folding the two together
    // would let a save drop a real day or a fill skip one that exists.
    expect(sameInput(null, blankWorkEntry(context(MONDAY)))).toBe(false);
    expect(sameInput(blankWorkEntry(context(MONDAY)), blankWorkEntry(context(MONDAY)))).toBe(true);
  });
});

# 07 — The month grid shows only the viewed month's days

Status: open
Type: task
Blocked by: none

_Source: `.scratch/tid/notes/2026-12-04-first-use.md` §1._

## Read first

`.scratch/tid/spec.md` — §5 (`/month` row, "Grid behaviour"), and issue 03, which
built the grid. `packages/tid-schema/src/calendar.ts`: `monthBounds` and
`monthGridRange`, whose docstring ("a week subtotal needs all seven of its days
to mean anything") is the design this ticket overturns.

## Goal

Opening a month shows that month. The first row is the 1st, the last is the last
day, and paging month to month never re-shows days registered in the neighbour.

## Build

1. **Range.** `MonthGrid`'s `days` computed uses `monthBounds(year, month)`
   instead of `monthGridRange`. `monthGridRange` stays only if something else
   needs whole weeks — nothing does today, so delete it and its tests rather than
   leaving a second range helper behind.
   - _Done when_ December 2026 renders 31 rows, Tue 1 Dec – Thu 31 Dec.

2. **Week groups.** The grouping loop already builds groups from the days it is
   given, so the first and last group simply carry fewer days. The subtotal band
   names the days it covers (`Week 49 · 1 – 6 Dec`) and sums only those, so a
   partial week reads as a partial week.
   - _Accepted trade-off:_ the edge weeks' Norm is no longer the settings' week
     norm. The sheet is a month; the month's own numbers must add up.
   - Rule 5 is untouched: a future date with nothing on it keeps its norm and
     contributes no balance.

3. **Dead props.** `in-month` and the muted row class go, along with the
   `monthPrefix` computed that fed them; `DayRow` loses the prop.

4. **Edges.** Ctrl+D on the 1st has no in-month previous day and does nothing
   (it already returns early when there is no previous row). "Fill weekdays"
   already works per month and needs no change.

## Acceptance

- December 2026 shows 31 day rows and no November or January rows; its first band
  reads `Week 49 · 1 Dec – 6 Dec` and its last `Week 53 · 28 Dec – 31 Dec`.
- Its subtotals sum to the December figures the sanity script prints
  (`worked 104:30 · norm 163:30 · balance -14:00` on the seeded fixture).
- Paging November → December → January shows each month once, with no
  neighbouring days; every month renders its own day count (30, 31, 28/29).
- `pnpm test` passes with the range tests updated; `pnpm check` passes.

## Out of scope

Column order, project allocations, styling, responsive layout — tickets 08–11.

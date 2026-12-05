# 08 — Type comes before the times it governs

Status: open
Type: task
Blocked by: none

_Source: `.scratch/tid/notes/2026-12-04-first-use.md` §2._

## Read first

`.scratch/tid/spec.md` §5 (the `/month` column list), `apps/tid/src/lib/grid.ts`
(`GridColumn`, `WORK_COLUMNS`, `ABSENCE_COLUMNS`, `cellColumn`), and
`apps/tid/src/components/month/DayRow.vue`.

## Goal

The column that decides what the rest of the row means is the first one you
reach: `Type` sits where the row starts, and switching it re-shapes cells to its
right, never to its left.

## Build

1. **Header order.** `Date · Wk · Type · Start · End · Break · Hours · Project ·
   Task · Location · Transport · Note`, with the actions column last and
   unlabelled as now.
2. **Column map.** Every `data-c` index in `DayRow.vue` shifts with it, and the
   `colspans` on the thin (weekend/holiday) and summary rows are recomputed to
   the same total. `grid.ts`'s two index→column maps follow the header, so focus,
   ↑/↓, range extend, Ctrl+Enter and Ctrl+D keep working through the map rather
   than through hard-coded numbers.
3. **Absence rows.** The fraction and reason keep their current columns for this
   ticket (they are 10's problem) — their slots, since every index shifts: the
   fraction under Start, the reason across End and Break. Only the Type cell
   moves to the front. An absence row must still be fully editable and reachable
   by keyboard after the shift.
4. **Spec.** §5's column list is amended to the order above.

## Acceptance

- At any width, Type is the third column and the first editable cell of a row;
  Tab from the date lands on Type.
- Changing Type work → vacation re-shapes only cells to the right of the cursor.
- Absence rows: fraction, reason, type and note all editable; Ctrl+Enter down the
  Type column sets the type on every selected day.
- The thin rows and summary bands still span the full table (no ragged right
  edge at any width).
- `pnpm check` passes.

## Out of scope

Absence-row alignment and the rest of the visual pass (10); project allocations
(09); responsive layout (11).

# 09 — Several projects on one day, each with its minutes

Status: open
Type: task
Blocked by: none

_Order: land after 08, so the allocation block is designed in the final column
order._

_Source: `.scratch/tid/notes/2026-12-04-first-use.md` §3, and the request that
this be easy to see and do rather than discoverable only by trying icons._

## Read first

`.scratch/tid/spec.md` §3 (`WorkEntry`/`WorkSegment`) and §5 (the month grid,
two-place days). `apps/tid/src/components/month/DayRow.vue` (segments, `＋`,
`marker()`), `apps/tid/src/lib/grid.ts` (`GridColumn`, `writeCell`),
`server/entries.ts` and `packages/tid-schema/src/entry-math.ts`.

## Goal

A day is a list of (project, minutes) lines. Two projects on one day is picking
both and typing 2:00 and 5:30 — no invented clock times, no hidden icons, and the
allocation is readable on the row itself.

## Model — no schema change

`WorkSegment.start`/`end` are already nullable ("null when only a duration is
known") and `minutes` is the duration override (`segmentMinutes`). An allocation
line is therefore a normal segment with `start: null, end: null, minutes: <n>`.
Nothing in `packages/tid-schema` needs to move; the server already stores and
settles this shape.

## Build

1. **Allocation block.** Under a work day's row, one line per segment:
   `project · task · minutes` (minutes as `DurationInput`, the same control the
   Hours cell uses), with `×` to remove and a labelled `＋ Add project` control
   where the next line goes. A new line inherits the previous line's office and
   task and starts at 0:00. Max four lines, as today's segments.
2. **Visible without a hover.** The block is always shown on a day that has more
   than one line, and a single-line day shows that line in the block too — no
   `+1` glyph, no tooltip-only affordance, no expand step. Nothing in the
   allocation path may be reachable only by an icon with no text.
3. **Totals.** The day's Hours is the sum of the lines' minutes plus anything
   unallocated (a timed segment with no `minutes` counts its span), minus the
   day-level break, exactly as `workEntryWorkedMinutes` already computes it. The
   collapsed row keeps showing the day total; the week subtotal is unchanged.
4. **Guards.** Allocated minutes may not exceed the day's worked minutes when the
   day also has times (a line is clamped or refused with the existing inline
   error, not silently written); break (rule 2) stays a day deduction, never per
   line; office/transport/travel km stay per line, so a split day at two places
   still prices its trips.
5. **Everything else keeps working.** Inline `＋ new project` creation from a
   line, undo/redo over allocation edits, the per-day history drawer, and Ctrl+D
   copying a day's full allocation.
6. **Spec.** §5 records the allocation block and §3 the "one project per line"
   phrasing for a day.

## Acceptance

- On the mock fixture, one day carries Fjord portal 2:00 and Data platform 5:30:
  the row shows both, Hours reads 7:30 minus break, the day survives a reload,
  and the week and month totals agree with `sanity.ts`.
- A day with times plus an allocation (08:00–16:00, 5:30 on one project and 2:00
  on another) refuses or clamps the over-allocation visibly.
- Undo reverts an allocation edit; the history drawer lists it.
- Both lines and `＋ Add project` are visible without hovering, opening a menu,
  or expanding anything.
- Keyboard: Tab reaches each line's project, task, minutes and remove control in
  order.
- `pnpm test` and `pnpm check` pass.

## Out of scope

Changing how a day is costed for vacation or flex; per-line breaks; the visual
hierarchy of the block beyond "visible and labelled" (10); responsive layout (11).

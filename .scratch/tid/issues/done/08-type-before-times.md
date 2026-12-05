# 08 — Type comes before the times it governs

Status: done
Type: task
Blocked by: none

_Delivered in `c1558b1` (Type third, one ordered `GRID_HEADER` — now in
`components/month/columns.ts` — behind header, cells and keyboard map), with
review fixes in `dfb616b`, `06cc4e9` and `35b77b8`. Acceptance ran against the
mock fixture (`apps/tid/data-mock`, never `data/`) through a dev server on 4318 —
the systemd service on 4317 was left untouched — and the fixture was reset
before and after; its writes were Type
changes, fills, a task cleared to "No task", one reason/note edit and a Ctrl+D,
all undone or re-seeded._

_Header read `Date · Wk · Type · Start · End · Break · Hours · Project · Task ·
Location · Transport · Note` in English and `Dato · Uge · Type · …` in Danish,
at 1600 px and at 800 px. Type is the first focusable cell of every day row (the
Date cell holds no control, so the row's first tab stop is Type), and Tab from a
row's last action lands on the next row's Type. Switching Tue 1 Dec
work → vacation left date and week untouched, dropped every time input to its
right, and stored `kind: vacation, costMinutes: 450` — the switch sends
`lotId: null`, so the server resolved and stored the lot. Absence rows took
typed reason and note text through to `/api/db`; ↓ from a reason cell reached
the next work row's End, ↑ returned._

_Ctrl+Enter filled Vacation down a two-row Type range from a populated anchor,
and from an empty anchor it neither writes nor errors. A type fill materialises
an unlogged day at its norm — the same row `＋ Log time` and a single Type pick
create — while a cleared value (a null) leaves it unlogged. Clearing "No task"
down a range cleared the stored `taskTypeId`s and left an unlogged day
unlogged; the same range with "Support" still creates the day. Ctrl+D then
Ctrl+Z round-tripped a copied day, Ctrl+D inside the history drawer does
nothing, and thin rows and week bands each sum to the 13 columns the header
prints._

_Review: five two-axis rounds. Applied from the first four: Ctrl+D copied onto
the range's anchor instead of the focused cell; an empty-anchor Type fill posted
`kind: null` and was refused with a 400; the capture-phase shortcuts fired from
the week toggle and the thin rows' `＋`; `GRID_COLUMN` was typed as total while
`fraction` and `reason` have no index; and a null fill seeded 08:00–16:00 days
on unlogged rows. Applied from the fifth, docs and naming only: the README's
Ctrl+Enter clause, an honest claim for `GRID_HEADER` (it fixes each cell's
index, not how many cells a row renders), one `isReadOnly` behind both the band
count and `cellColumn`, the absence map's inverse renamed `ABSENCE_COLUMN_AT`,
and a dead absence `hours` read removed. Declined with reasons: a type fill
that materialises unlogged days at their norm — the acceptance asks for the type
on every selected day, and that is exactly the row a single Type pick creates —
and moving the header labels out of `grid.ts`, which would split order from copy
again. The fifth round left no behaviour change._

_Noted, not fixed: the repo has no app-level test harness (root `test.include`
is `packages/**/*.test.ts`), so the column model is covered by a probe against
`cellColumn` and the browser walk above, not a committed test. A Type or
fraction fill over a closed vacation window can still take a 409 mid-range and
leave the fill partly applied — pre-existing, and not this ticket's surface.
The absence row's Hours cell still aligns by position, which ticket 10 owns._

_Conflict on record: the untracked `.scratch/tid/signoff-grid-day-model.md`
(another session, unsigned) rebuilds the month grid as a row plus panel and
deletes this ticket — "there is no column order". That design has not been
signed off and spec §5 still describes the column table, so this delivery
stands; if the rebuild is signed off, these commits go with it._

_Storybook: no `packages/ui` export changed — `MonthGrid` and `DayRow` are
app-local by the split test — so no story was due, and `check:stories` (20/20)
runs inside the gate. The Storybook skills were absent at delivery (install:
`pnpm --filter @monoprojects/ui exec storybook automigrate skills`) and have
since been installed under `.agents/skills/`, read by file rather than as a `/`
command — see `AGENTS.md`. Use the /ui-review skill to see the changed
components in Storybook._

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

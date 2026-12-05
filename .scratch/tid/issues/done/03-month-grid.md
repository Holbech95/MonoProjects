# 03 — The month grid

Status: done
Type: task
Blocked by: 02

_Delivered in `a7ec59a` with review fixes in `67e0b40`, `d7e8a6c`, `a5aa5fd` and `88519ad`. The acceptance month was run against the mock fixture (never `data/`), including the hand-calculated week subtotals; see the commits for the deviations and the follow-ups._

## Read first

`.scratch/tid/spec.md` — §4 rules 1–3 and 12 (day norm, worked minutes, break, soft delete), §5 month grid and grid behaviour.

This is the product. Everything else exists to serve it.

## Goal

A month renders as a spreadsheet you can fill in a sitting: one row per day, ISO week numbers, week subtotals, ordered segments for the rare two-place day, and edits that persist per day.

## Build

1. **Grid data** — load entries for the visible month ± 1 week via `GET /api/db` (fine at this size) and select in the client. Saving a day is one `PATCH /api/entries/:date` with the day's full entry, debounced ~400 ms, optimistic in the UI with a rollback on error. `POST /api/entries` and `DELETE /api/entries/:id` (soft delete) round it out; `POST /api/entries/:id/restore` undoes a delete.
   - _Done when_ every cell edit reaches `db.json` and survives a reload.

2. **Rows** — one row per date: `Date · ISO week · Start · End · Break · Hours · Type · Project · Task · Location · Transport · Note`, per spec §5. Weekends and holidays render collapsed into one thin row unless they carry an entry. Absence days replace the time/segment columns with `Type` + `fraction` (0.25/0.5/0.75/1) + reason. (Ticket 08 later moved `Type` to the third column; spec §5 is the current order.)
   - Hours are computed (`end − start − break`) and read-only unless the cell is explicitly overridden with a duration.
   - A `＋` on the day expands ordered sub-rows (max 4), each with its own office, transport, times, project, task; a new sub-row inherits the previous one's project/task/office.
   - The day row shows the first segment's project/task/location with `+1` when segments differ.
   - _Done when_ a day with two segments on two projects shows both totals correctly in the day's Hours cell.

3. **Break** — resolved per day from the break rule: deduct `defaultMinutes` when the day's span (first start → last end) exceeds `thresholdMinutes`; `breakTaken: false` excludes it; a manual override writes `breakMinutes` on the entry. Absence days never take a break.
   - _Done when_ a 08:00–16:00 day reads 7:30 and a 08:00–13:00 day reads 5:00 with no deduction.

4. **Fill aids** — Tab/Enter/arrow navigation cell-to-cell; Ctrl+D copy previous row; fill a selected range with one value; apply a value to every weekday of the displayed month; `＋ new project` inline in the project cell creating a project without leaving the page.
   - _Done when_ a whole empty month can be filled with 08:00/16:00 in one action and then adjusted row by row.

5. **Undo & history** — an in-memory undo/redo stack per session (50 steps, Ctrl+Z / Ctrl+Shift+Z) over grid edits, plus a per-day history drawer rendering the `changeLog` records for that date, each restorable.
   - _Done when_ ten edits can be undone and redone, and the drawer lists them with timestamps.

6. **Components** — the grid is assembled from `@monoprojects/ui`: `Table` primitives for rows and subtotals, `TimeInput` for start/end, `Select` for project/task/office, `Badge` for the planned marker, `Button`/`IconButton` for `＋` and split controls. `MonthGrid` and `DayRow` stay app-local because they read the month model; anything in them that turns out to be domain-free moves into the package as part of this ticket, with a story and both modes verified.

## Acceptance

- Work in mock mode (`pnpm tid:mock`) — never against `data/`. There is a full month of fixture data to edit.
- Fill September 2026 end to end: weekdays 08:00–16:00, one Friday half day, one two-segment day (office morning, home afternoon), one vacation day, one sick day. Every row's Hours and the week subtotal rows match a hand calculation.
- Reload → identical. Restart the server → identical.
- Undo the last five edits → the sheet and `db.json` both revert.
- `pnpm check` passes.

## Out of scope

Balance arithmetic, vacation lots, the home page, the SKAT page, holiday generation.

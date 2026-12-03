# 05 — Travel, km and the SKAT page

Status: open
Type: task
Blocked by: 04

## Read first

`.scratch/tid/spec.md` — §4 rule 10 (travel), §5 (`/skat`), and the vocabulary entry for _travel-relevant office_.

## Goal

Trips to flagged offices are recorded with km when you drove, and `/skat` answers one question per month: **how many days did I go to the head office without driving** — the number you need to claim befordring.

## Build

1. **Office flags** — `travelRelevant` and `distanceFromHomeKm` are already in settings (M2). On the grid, choosing a `travelRelevant` office reveals the transport control; choosing `drove` fills km from the office distance, editable per segment.
   - _Done when_ a segment at a flagged office with `drove` carries km, and a segment at an unflagged office carries none.

2. **Derivation** in `calc.ts`:
   - `tripsForMonth(year, month): TripDay[]` — per date, every segment at a travel-relevant office, with `drove`, km, and the office name.
   - A date counts as a _non-driven head-office day_ when it has at least one travel-relevant segment and **none** of them is `drove`.
   - `kmTotals(year)` — km by office and by month.
   - _Done when_ the rules are exported and covered by the sanity script.

3. **`/skat`** — year picker, one row per month: month name, a single count column (days at the head office not driven), and a year total underneath. A secondary table lists km driven per office per month, for your own record. No colleague names, no DKK, no export buttons. Built from the package `Table`, `Select` and `Card`; any new primitive ships a story and works in both modes.
   - _Done when_ the page's monthly counts equal the underlying trip data for a filled year.

4. **Home page hook** — the head-office trip figure on `/` comes from the same derivation.

## Acceptance

- Enter a month with four head-office days: three `drove`, one `colleague` → `/skat` shows 1 for that month, and km totals equal 3 × distance.
- A day with two segments, one at home and one at the head office, counts once.
- A day at the head office with `bike` counts as a non-driven day.
- `pnpm check` passes.

## Out of scope

Money, rates, reimbursement, exports, colleague attribution.

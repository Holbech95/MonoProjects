# 05 — Travel, km and the SKAT page

Status: done
Type: task
Blocked by: 04

_Delivered in `9aaeb26`, with review fixes in `429fa6a`, `6277a2f` and
`74c35df`. Acceptance ran against the mock fixture (`data-mock/`, never `data/`),
reseeded before and after; the real file was only parsed, never written._

_Hand-check, sanity output vs an independent Python recomputation from
`data-mock/db.json` (no import of `calc.ts`): every 2026 month's trips /
non-driven days / km matched digit for digit, e.g. September `4 / 2 / 92`,
October `3 / 2 / 46`, and the year `43 / 22 / 966` with one office row
(Head office, 966 km)._

_Acceptance on the fixture: four December head-office days, three `drove` and
one `colleague`, gave `1` for December with `km 138 = 3 × 46`. Adding a split
day (home + head office by bike) and a head-office `bike` day moved the count
1 → 3, so the two-segment day counted once and a bike counts as not driven; the
km stayed 138 because a bike pays nothing. Splitting a driven segment left the
day at 46 km (the second block starts untravelled), not 92. Each step was
checked against the stored JSON by the same Python script._

_Review round, fixed in `429fa6a`: the server priced km with its own copy of
rule 10 (now `drivenKm`, shared with the grid); a flagged office with no
distance stored a fake `0` override (now `null`, so a distance entered later
prices its past days — the fixture's no-distance office was probed: stored
`km: null`, no SKAT day, no fake km); the transport+km cell was pasted twice
(now one `TravelCell`); `km` sat in `GridColumn` with no column (now
`withKm`); `isYear` was duplicated; `README.md` failed `vp check`._

_Second round, fixed in `6277a2f`: `withKm` now settles through `drivenKm` as
the server does, `kmTotals` keeps a row for an office driven to with no
distance (total 0) instead of hiding the trip, `isYear` is shared by `/year` and
`/skat`, `TravelCell` has one root, and `spec.md` states the no-distance km, the
split-transport reset and what `pnpm check` vs `pnpm test` run._

_Third round (the two-axis review of the whole change set), fixed in `74c35df`
and its own audit follow-up: `travel.ts` now splits `storedKm` (the override
worth saving) from `drivenKm` (what rule 10 charges) — the server and the grid
persist only a typed override, so the office's distance keeps pricing its days
instead of being frozen into each one. This reverses the first round's "settle
km on every save": that pinned history, and §3's `km: null` never survived a
save. Probed on the fixture: head-office distance 46 → 60 moved 2026 km
966 → 1260 without rewriting an entry, a single 50 km override on 14 Sep stayed
1250 (and 96 for September), and restoring 46 gave 970; the `/skat` page matched
the independent Python recomputation at each step. Also: one `MAX_KM`
replacing four `10000` literals; `TravelCell` emits `Transport`; the km cell
stores nothing when re-picking the mode it already has (the control emits for
the selected item, and nulling km there wiped a typed override); `tripsOfYear`
gives `skatYear` and `kmTotals` one month walk; `SkatMonthRow`/`SkatYear` keep
only the count they are for (`notDrivenDays`); `headOfficeDays` is removed in
favour of `skatYear().notDrivenDays`; a driven office with no distance now says
so under the km table instead of a silent 0 row._

_Known caveat, recorded rather than migrated: rows saved between `9aaeb26` and
`74c35df` hold the resolved distance as if it were a typed override, so they do
not reprice. The real `data/db.json` held no entries, and `data-mock/` was
reseeded, so no stored number is affected._

_Declined, with reasons: `transport: 'none'` counts as not driven — rule 10 says
"none of them is `drove`", and the ticket's bike example is one instance of it;
`SkatMonthRow`/`SkatYear` live in `calc.ts` like `DaySummary`/`WeekSummary`
(§3 lists derived names, not a package home); the Home "SKAT →" link is a
navigation aid, and step 4 is met by the shared `travel.ts` derivation;
`NumberInput`'s `inputmode="decimal"` is right for both km and the existing
office distance; the segment shape living in `schemas.ts` and `server/inputs.ts`
is the zod mirror, guarded by the drift check; a `drove` segment "carrying km"
(build 1) is met by the derivation — `TravelDay.segments[].km` is the priced
distance — while the record holds only a typed override, which is what lets a
corrected office distance reach old days._

_Note: the dev server must be restarted after a schema change — a stale Vite
middleware answered 500 with the old module graph; a fresh process returned
200, so that was environmental, not a code defect._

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

# 12 — An unanswered transport is not a SKAT day

Status: open
Type: task
Blocked by: 05

_Source: ticket 05's review rounds (both the standards and the spec pass flagged
it). Rule 10 counts "none of them is `drove`", and `blankWorkEntry` starts every
fresh segment at `transport: "none"` — so picking the head office and not
answering the transport control silently adds a befordring day._

## Read first

`.scratch/tid/spec.md` — §2 vocabulary (_travel-relevant office_), §4 rule 10,
§5 (grid behaviour, `/skat`). `packages/tid-schema/src/travel.ts` (`travelDay`,
`drivenKm`, `storedKm`), `apps/tid/src/lib/grid.ts` (`blankWorkEntry`),
`apps/tid/src/components/month/TravelCell.vue`, `apps/tid/src/lib/calc.ts`
(`skatYear`).

## Goal

"I did not drive" and "I have not said yet" are different answers. A head-office
row nobody has answered must not count as a non-driven day, and an explicit
`none` must keep counting as one.

## Build

1. **A third state.** `transport` gains an unanswered value — either
   `Transport | null` on the segment or an `"unknown"` member, whichever keeps
   the stored schema simplest. `null` is the better fit: the field already has a
   nullable precedent (`start`, `end`, `minutes`, `km`) and an explicit `none`
   stays a real answer.
   - Existing rows keep `"none"`: they were answered, and reclassifying them
     would move a year's befordring count without anyone touching it.

2. **Derivation.** `travelDay` skips an unanswered segment: it is not a trip
   yet, prices no km, and cannot make a day a SKAT day. A day whose only
   travel-relevant segment is unanswered contributes nothing.
   - `drivenKm`/`storedKm` return `null` for it, so the grid shows an empty km
     cell rather than a number rule 10 would not charge.

3. **The cell.** `TravelCell` renders "Not answered" as the select's
   placeholder, keeps the row visually neutral (not the `—` that means
   "unflagged office"), and picking any mode records it. A head-office row left
   unanswered gets the same subtle marker `DayRow` uses for planned days.
   - _Done when_ a fresh day at the head office shows "Not answered" and the
     SKAT page does not move.

4. **A way to audit it.** The sanity script prints unanswered travel days per
   month beside trips / not driven / km, so a year can be checked for gaps.

## Acceptance

- A new day at a flagged office, saved with no transport answer, leaves
  `/skat` unchanged (0 days, 0 km); the row reads "Not answered".
- Choosing `bike` turns it into one non-driven day; `drove` gives km = the
  office's distance (or a typed override); `colleague` one non-driven day;
  `none` one non-driven day — the explicit "I went, I didn't drive".
- A pre-existing `none` row still counts after the change (no silent
  reclassification in the fixture).
- `pnpm test` and `pnpm check` pass; the fixture seeds one unanswered day so the
  state is visible.

## Out of scope

Colleague attribution, money, a prompt that blocks saving, the Home "needs
attention" strip.

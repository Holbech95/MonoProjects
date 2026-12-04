# 04 — Balance arithmetic, home, year view, vacation, year close

Status: done
Type: task
Blocked by: 03

_Delivered in `581f5ed`. Acceptance ran against the mock fixture (`data-mock/`,
never `data/`), which is disposable and was reseeded afterwards._

_Hand-check, sanity output vs an independent Python recomputation from
`data-mock/db.json` (no import of `calc.ts`): every month of the window matched
digit for digit, e.g. November 2026 `worked 119:00 · norm 155:30 · balance
-6:30`, and the window 2026-09-01 → 2026-12-04 `worked 440:00 · norm 510:30 ·
balance -18:00`. Lot rows matched too, at the two decimals the tool prints
(`2.08` shown for a stored `25/12 = 2.0833`)._

_Close of 2026-27 on the fixture: statutory leftover 17.9996 → carried 5,
forfeited 12.9996, `yearCloses` record with `flexCarriedMinutes = -3555`, old
year stamped `closedAt`, a `carried` lot of 5 d in 2027-28 expiring 2028-12-31,
and the flex balance unchanged (delta 0). A settings change that would move a
lot with spend (25 → 30 statutory days) was refused 409 with the conflicting
lots named. A correction dated 2026-11-15 moved today's balance by +60 and left
the balance as of 2026-10-31 untouched._

_Deviation worth naming: under rule 4 a vacation day is balance-neutral, so the
"future vacation entry counts in the balance today" acceptance moves the
ledger, not the total — `countsTowardBalance` flips false → true and
remaining/scheduled move by one day, while a future flex-off of the same shape
moves today's total by −7:30. The fixture was also changed to spend lots by
their accrual month and never below zero, and `calc.ts` starts a running
balance at the first tracked day (a norm rule's start date is an expectation,
not the beginning of the record). Ledger materialisation is derived data and
does not append to the change log; the close does (see the review round below)._

_Review round, fixed in `dcb85e6`: (1) rule 2 now reads the stored break, so a
day whose break cell is 0 deducts 0 instead of the rule default; (2) rule 4
lives only in `dayTotals`, where a half day of leave leaves half the norm on the
balance and a full day stays neutral — the grid subtotal and the screens agree;
(3) the close forfeits every day left on the window's lots that the carry does
not rescue (special and carried included), a closed year reports 0 remaining,
and a window that has not started cannot be closed; (4) flex carry adds only a
close belonging to a window that has since been replaced, so closing the current
one no longer doubles the balance; (5) flex and year-close writes append change
records (`ChangeRecord.entity` gains `flex` and `vacation`). Re-measured on the
fixture: close shows expiring 24 d, statutory 18 d, carried 5 d, forfeited 19 d;
the stored close says 18.9996 and the flex delta is 0. The spend-history lot
cell now edits the override: moving the 11 Feb 2027 booking to the Oct 2026 lot
stored `lot-2026-27-stat-2026-10` with cost still 7:30 and moved one used day
between the lots. Declined: the preview route and `/flex` are not in spec §5/§6
but both are required by this ticket's own text; 12 × 2.0833 = 24.9996 is the
4-dp grant convention, displayed at 2 dp; the server importing
`src/lib/calc.ts` is documented in the app README (pure, schema-only, loads
under Node type stripping)._

_Second review round, fixed in `7eb30d1` and `5c7cc0e`: the carry now lives in
`windowFlexBalance` — a window's own part of the calendar (start to the day
before the next window starts, so the 16-vs-12-month overlap counts once), its
dated corrections, and the carry of every close whose target window is this one.
A synthetic record holding 1:40 in A, 3:20 in B and 6:40 in C proves the chain:
A closes 1:40, B reads 5:00, B closes 5:00 (not its 3:20 alone), C reads 11:40;
closing the current window leaves its own balance unchanged. On the fixture the
close records the window's own −22:30 while the page's continuous balance stays
−52:45, a vacation booking into the closed 2026-27 window is refused 409, and
the close's change record holds the `YearClose`. Also fixed: a record whose
earliest row is in the future no longer skips today's norm. Half-day absences
draw half a norm because one entry per date cannot also record the worked half —
the ticket's "vacation/special/sick → `norm × fraction`" reads as the
contribution, but rule 4's "balance-neutral" only holds at fraction 1; the
credit is `norm × fraction` and the contribution is credit − norm. Remaining
judgement calls, not defects: `Tabs` on `/vacation` still drives content outside
its (empty) panels, and a second preview of a closed year shows zeros — the UI
disables that button._

_Third review round, fixed in `15ec748`: the closed-window guard sat after the
requested-lot early return, so the spend-history lot selector (which always
sends a `lotId`) could still create or move spend in a closed year. The guard now
runs where the input is prepared — a new booking or a lot change is 409, while
editing a note or reason that keeps the lot still works, because a full-replace
PATCH of a historical day must not be blocked (probed: 409/409/200/409, and the
page shows the server's message). `/vacation` renders each year inside its own
`Tabs` panel, so `aria-controls` points at real content, and each panel shows the
`YearClose` record (carried, forfeited, flex) so the lost days stay visible after
the fact. `spec.md` now lists `/flex`, the close-preview endpoint, the
`flex`/`vacation` change entities and the panel's name. Also collapsed: one
`localToday`, one `liveEntry`, one `currentVacationYear`, no `breakRuleOn`
re-export, no unused `closed` emit or `Context` import. Declined with reasons:
corrections dropped at a monthly reset are correct (the reset zeroes the
running balance at its boundary, so last month's correction belongs to last
month's number); `costMinutes` is recomputed on save because the ticket says to
store it then; up-front accrual is the spec's "one lot per accrual month" read
literally; the stat grids are markup rather than a props/emits component, so the
package split test does not apply; the close dialog reads the store and is
app-local, so it ships no story._

_Fourth round, fixed in `32823e5` (auditing the fix itself): the guard admitted
a frame whose undo it refused — a kind switch and a lotless restore replay both
409'd, and DELETE/`restore` bypassed the guard, so a closed year could still gain
spend while an undo step was silently popped. Spend is now compared whole
(`sameSpend`: kind, lot, fraction) before and after every write: in a closed
window a booking may edit its note or reason, keeping its stored `costMinutes`
and lot so a moved norm cannot re-cost history, but it cannot be created,
deleted, restored, or change lot, fraction or kind; a work day cannot become
spend or the reverse. Probed after closing on the fixture — 409 for a new
booking, restore, delete, lot change, fraction change, vacation→sick,
sick→vacation, work→vacation, vacation→work; 200 for a same-lot note edit (cost
450 and the lot unchanged), a sick note edit and deleting a sick day. The spend
history's lot selector is disabled on closed rows, and the close record's date
is the local day rather than the UTC slice. `spec.md` rule 8 now states the
frozen-spend rule._

_Fifth round, fixed in `c133aff`: `costMinutes` was recomputed on every save, so
reassigning a lot re-costed the day under the norm in force now — not the
snapshot the spec describes. A day consumed its date and fraction; a lot, kind
or note change consumes nothing new, so the stored `costMinutes` survives any
edit that keeps the day and its fraction, and only a new day or a changed
fraction is costed fresh. Probed with a retroactive 480-minute norm: lot change
200 with cost still 450, note edit still 450, fraction 0.5 recomputed to 240._

## Read first

`.scratch/tid/spec.md` — §4 rules 4–9 (contribution, counted days, accrual, spend, close, corrections) and §5 (home, year, vacation, close screens).

## Goal

The numbers. Every figure on the home page, the year view and the vacation page computes from the same pure functions, and the year-end close moves days and flex forward without destroying anything.

## Build

1. **`apps/tid/src/lib/calc.ts`** — pure, no Vue, no fetch:
   - `dayNorm(db, date): Minutes` — holiday override, else weekday norm via `ruleAt`, else 0.
   - `dayWorked(entry, rules): Minutes` — segment minutes minus break, absence days yield 0.
   - `dayContribution(db, date): Minutes` — work → worked − norm; vacation/special/sick → `norm × fraction`; flex_off → 0; empty workday → −norm.
   - `countsTowardBalance(db, date, today): boolean` — `date <= today || hasLiveEntry(date)`.
   - `monthSummary`, `weekSummary`, `yearSummary`, `flexBalance(asOf)`, `vacationStatus(yearId)`, `sickStats(year)`, `headOfficeDays(year)`.
   - All of it derived on read; nothing cached into `db.json`.
   - _Done when_ the functions are importable from a plain `node --experimental-strip-types` script with no DOM.

2. **Vacation ledger** — on first run and whenever the vacation config changes, materialise `VacationYear` + `VacationLot` rows for the current window and forward one window: statutory split monthly across `accrualMonths` with `monthlyDayOverrides` applied, one special lot at the window start, expiry on the last day of `start + windowMonths`. Never rewrite lots that already have spend against them; surface the conflict instead.
   Spending: on saving a vacation/special entry, resolve the lot (special first, then statutory by nearest expiry), store `lotId` + `costMinutes` on the entry, and allow a manual lot override that is also stored.
   _Done when_ a booked vacation shows in the intended lot and the remaining numbers move.

3. **Screens**
   - `/` Home — current vacation year as the hero (hours, norm, flex in `h:m` **and** days, vacation remaining, sick days, head-office trips), previous years as compact cards, and a "needs attention" strip: unlogged days in the last 14, days expiring within 90, statutory leftovers above the carry cap.
   - `/year/:year` — one row per month with worked / norm / balance / vacation earned, used, remaining / sick days / km, plus year totals and the running lot table with expiry bars.
   - `/vacation` — lots with earned/used/scheduled/remaining and expiry, at-risk list, full spend history, entry point to close.
   - **Year close** (from Home and Vacation) — preview expiring days, propose `min(statutory leftover, carryOverMaxDays)`, require confirm; writes a `carried` lot into the new window, a `YearClose` record with `forfeitedDays` and `flexCarriedMinutes`, and carries flex.
   - `/flex` corrections — a dated `FlexAdjustment` form (amount, reason) and the list, with the running balance recomputed.
   - Build these from `Card`, `Badge`, `Tabs`, `Dialog` and `Button` in `@monoprojects/ui`. The domain views (`FlexSummary`, `VacationLots`, `YearCloseDialog`) stay app-local; the primitives they sit in do not. Any new primitive ships a story, and every screen has to read correctly in light and dark — no fixed colours, tokens only.

4. **Sanity script** — `apps/tid/scripts/sanity.ts` run via a new `pnpm --filter @monoprojects/tid sanity` script: prints, for one vacation year, the lots (granted/used/remaining/expiry) and each month's worked/norm/balance, reading `TID_DATA_DIR` so it can run against the mock fixture. It is a hand-check tool, not a test suite.

## Acceptance

- Hand-verify one month and one window against the sanity script output and paste both into the completion note. They must agree digit for digit.
- A future vacation entry (next March) counts in the balance today; a future empty day does not.
- Close the current window: carried = `min(leftover, 5)`, forfeited recorded, new lot appears with the next window's expiry, flex unchanged except for the carry.
- Apply a flex correction dated last month → this month's balance moves, last month's display does not.
- `pnpm check` passes.

## Out of scope

Travel km and the SKAT page, DANISH strings, backups.

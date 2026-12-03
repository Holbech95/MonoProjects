# 04 — Balance arithmetic, home, year view, vacation, year close

Status: open
Type: task
Blocked by: 03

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

# 03 — The app's pure logic is under test, not just probed

Status: open
Type: task
Blocked by: none

_Source: the `tid` sessions of 2026-12-05, ticket 08. One function — the grid's
Ctrl+Enter fill — cost four two-axis review rounds. Round 2 found the null guard cleared a
task that should have been left alone; round 3 found the round-2 guard over-reached and a
null fill *created* 08:00–16:00 days on unlogged rows; round 4 verified the third fix. Each
round is two subagents and 2–5 minutes, and the only thing that ever caught these was a
reviewer reading the code, because nothing executes it: `vite.config.ts`'s `test.include`
is `packages/**/*.test.ts`, so `apps/tid` has no test file, and `apps/tid/src/lib/grid.ts`
(688 lines) and `calc.ts` (858 lines) are pure modules — no Vue, no fetch, no clock —
covered only by hand probes and the browser walk. The ticket 08 delivery note records the
gap in its own words: "no app-level test harness … not a committed test"._

## Read first

`vite.config.ts` (`test.include`, and the `test` script at the root), `apps/tid/src/lib/
grid.ts` (`readCell`, `writeCell`, `sameInput`, `cellColumn`, `blankWorkEntry`),
`apps/tid/src/lib/calc.ts`, `apps/tid/src/components/month/MonthGrid.vue` around
`fillSelection` (the caller-level guard the review rounds kept moving), and
`.scratch/tid/spec.md` §1 Tests row — "deliberately small" stays true; this ticket adds
one file per module, not a harness.

A probe already proved the wiring: a test under `packages/` imported
`../../../apps/tid/src/lib/grid.ts` and drove the cell model in 250 ms under
`vp test run`, with no config change. The include glob is the only thing excluding it.

## Build

1. **Widen the include, once.** `test.include: ["packages/**/*.test.ts",
   "apps/**/*.test.ts"]` in the root `vite.config.ts`. No per-app config.
2. **Pin the fill contract where it lives.** `apps/tid/src/lib/grid.test.ts`:
   - a null value written into a null entry does not produce a day (today
     `sameInput(writeCell(null, 0, "task", null, ctx), null)` is `false` — the model seeds
     a blank day and the caller guards it; the test pins whichever level owns the rule, and
     the comment says which);
   - a null value written into a logged day clears that cell and nothing else;
   - changing `type` re-shapes only cells to the right (indices from `cellColumn`);
   - `sameInput` treats "no entry" and "a blank day" as different, with the reason.
3. **Pin the arithmetic the reviews kept finding.** `apps/tid/src/lib/calc.test.ts`, three
   or four cases only: a split leaves the day total unchanged; an overridden cell stores
   only the override; a month's bands sum to the month's days. No fixture files, no DOM.
4. **Say what these are not.** A header comment in each file: unit tests over pure
   modules; component behaviour stays with the browser walk until the repo grows a DOM
   harness, which the spec does not ask for.

## Acceptance

- [ ] `pnpm test` runs the two new files and the 80 existing tests, all green, in under
      3 s.
- [ ] Removing the caller guard in `MonthGrid.vue:fillSelection` turns at least one test
      red — the failure names the fill behaviour, not an import.
- [ ] Deleting one assertion from each new file makes that file the only failure, so the
      tests fail for their own reason.
- [ ] `apps/tid/src/lib/grid.test.ts` imports `grid.ts` directly (no Vue component, no
      mount), and the whole file runs in under 300 ms.
- [ ] `pnpm check` green once ticket 02 lands; otherwise `pnpm test` green.

## Out of scope

- Component/DOM tests, `@vue/test-utils`, a browser-mode harness.
- Coverage numbers or thresholds.
- Rewriting `grid.ts` or `calc.ts` to be testable — they already are pure.
- Tests for the server routes; that surface was not the source of the review rounds.

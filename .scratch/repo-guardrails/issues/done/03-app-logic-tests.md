# 03 — The app's pure logic is under test, not just probed

Status: done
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

- [x] `pnpm test` runs the two new files and the 80 existing tests, all green, in under
      3 s.
- [x] Removing the caller guard in `MonthGrid.vue:fillSelection` turns at least one test
      red — the failure names the fill behaviour, not an import. _(The guard now lives in
      `planFill`, which is where the test can reach it; see the note.)_
- [x] Deleting one assertion from each new file makes that file the only failure, so the
      tests fail for their own reason. _(Probed by mutating one assertion per file; deleting
      an assertion can only remove a check, not make one fail.)_
- [x] `apps/tid/src/lib/grid.test.ts` imports `grid.ts` directly (no Vue component, no
      mount), and the whole file runs in under 300 ms.
- [x] `pnpm check` green once ticket 02 lands; otherwise `pnpm test` green.

## Out of scope

- Component/DOM tests, `@vue/test-utils`, a browser-mode harness.
- Coverage numbers or thresholds.
- Rewriting `grid.ts` or `calc.ts` to be testable — they already are pure.
- Tests for the server routes; that surface was not the source of the review rounds.

## Delivery note

Commits `21de173` (tests + the fill's relocation) → `546a24c`, `dd9f836` (review round).

### What shipped

- `vite.config.ts` — `test.include` is `["packages/**/*.test.ts", "apps/**/*.test.ts"]`.
- `apps/tid/package.json` + `pnpm-lock.yaml` — `vitest` 5.1.1 in the app, the same pin as
  `packages/tid-schema`; importer entry only.
- `apps/tid/src/lib/grid.test.ts` — five cases in three describes: `planFill` (null over
  unlogged rows writes no day; a null fill clears a logged day's cell and leaves the rest;
  a split day's two rows write one map entry with both segments), `writeCell` (a type change
  re-shapes only the cells to the right), `sameInput` (no entry ≠ a blank day).
- `apps/tid/src/lib/calc.test.ts` — the split total, the duration override, and the
  month/week band sum.
- `apps/tid/src/lib/grid.ts` — `planFill`, the Ctrl+Enter loop moved verbatim out of
  `MonthGrid.vue` (same order, same `working.has(date)` short-circuit, same skip, same
  `writeCell` arguments), plus the exported `FillRow`.
- `apps/tid/src/components/month/MonthGrid.vue` — `fillSelection` gathers `rowPlan`,
  `entryFor` and the per-date `GridContext`, calls `planFill`, then `editMany`; `rowPlan` is
  typed with `FillRow`.

### Acceptance — claim, then the probe

| Claim                                       | Probe and result                                                                                                                                                                                    |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The suite runs both files, green, under 3 s | `time pnpm test` → `Test Files 8 passed (8)`, `Tests 88 passed (88)`, runner `298 ms`, wall `real 0m1.7s`                                                                                           |
| Removing the guard reddens a fill test      | deleting `if (current === null && value === null) continue;` from `planFill` → `FAIL … > planFill > writes no day when a null value is filled over unlogged rows`, `1 failed \| 4 passed`; restored |
| The split-day rule is pinned                | deleting `working.has(plan.date)` (always re-reading the stored entry) → `FAIL … > planFill > writes both segments of a split day from one plan entry`, `1 failed \| 4 passed`; restored            |
| Each file fails for its own reason          | mutating one assertion per file made each file the sole failure (`1 failed \| 7 passed` both times); restored                                                                                       |
| `grid.test.ts` is pure and fast             | imports `./grid` and `cellColumn` only — no `.vue`, no mount; `✓ apps/tid/src/lib/grid.test.ts (5 tests)`, run 281 ms                                                                               |
| `pnpm check` green                          | exit 0 — `pass: All 205 files are correctly formatted`, `0 errors and 1 warning` (the pre-existing unused `ZodError`, present in the baseline), stories 20/20, `Tests 88 passed (88)`               |
| The fill still works in the app             | real browser on the fixture server: Note column filled down rows 1–5 with one undoable change, `All changes saved`; fixture reseeded afterwards to its original sha256 `b430253f…3547`              |

### Review — two rounds

1. **Standards + Spec on `21de173`.** Two real defects, both in the new tests: the
   "clears a logged day's cell" case built its fixture with `taskTypeId` already `null`, so
   a null→null write satisfied every assertion; and `planFill`'s `working.has(date)`
   short-circuit — the split-day composition — had no case, so deleting it kept the suite
   green. Fixed in `546a24c`, each fix proven by the mutation probe above. The same round
   also corrected `planFill`'s docstring (it claimed the table owned the row numbers),
   moved two non-fill cases into their own describes, and typed `rowPlan` with `FillRow`.
2. **Single pass on `546a24c`.** Converged: both findings closed, one stale comment
   reference left; fixed in `dd9f836`. No further code finding.

### Open, and conflicts on record

- **Acceptance bullet 2's wording no longer matches the tree.** "Removing the caller guard
  in `MonthGrid.vue:fillSelection`" described where the guard _was_. The ticket's parenthetical
  ("the test pins whichever level owns the rule, and the comment says which") is what made
  the relocation legitimate: the rule now lives in `planFill`, and removing it there reddens
  a test. Nothing in `fillSelection` is left unguarded except the "empty anchor day has
  nothing to spread" early return, which has no pure seam and stays with the browser walk.
- **Not verified:** keyboard routing and focus behaviour beyond the one path driven (click
  anchor → shift-click last row → Ctrl+Enter). No DOM harness, by the ticket's out of scope.
- **Conflict:** `.scratch/tid/signoff-grid-day-model.md` (uncommitted, unsigned) would delete
  range fill and Ctrl+Enter — exactly the surface this ticket now pins. The spec and the
  open queue were treated as the authority, so the tests and `planFill` stand; if that
  redesign is signed off, this ticket's `grid.test.ts` fill cases and `planFill` go with it.

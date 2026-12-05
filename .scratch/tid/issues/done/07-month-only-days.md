# 07 — The month grid shows only the viewed month's days

Status: done
Type: task
Blocked by: none

_Delivered in `84af3bc` (range swap, dead prop and computed gone), with review
fixes in `925c8b9` and `e49f26b`. Acceptance ran against the mock fixture
(`apps/tid/data-mock/`, never `data/`) through a dev server on 4318; the
fixture was only read — the Ctrl+D probe wrote nothing — and the real database
was never opened._

_December 2026 rendered 31 day rows, Tue 1 Dec – Thu 31 Dec, with no November
or January rows. Its bands read `Week 49 · 1 Dec – 6 Dec` through
`Week 53 · 28 Dec – 31 Dec`, and their totals summed to worked 104:30 · norm
163:30 · balance −14:00 — the figures `sanity` prints for 2026-12 with its
default as-of (2026-12-05). Paging November → December → January showed 30,
31 and 31 day rows, each month's own days only, and leap February 2028 showed
29 (1–29). A one-day edge band names its day once (`Week 44 · 1 Nov`,
`Week 49 · 30 Nov`) after the first review round. Ctrl+D at row 0 of
December left `/api/db` byte-identical, and the page logged no console
errors._

_Gate: `pnpm test` 79/79; all four typechecks pass (`tid-schema`, `example-app`,
`tid`, and `packages/ui`'s `check`, which runs the story gate then `vue-tsc`);
`pnpm build` is 5/5; and `vp check` over all 246 tracked files reports 0 errors
(one pre-existing `no-unused-vars` warning in `server/request.ts`, untouched).
Repo-wide `pnpm check` still fails on six untracked scratch files another
session wrote (five `.scratch/tid/prototypes/*.html` plus
`.scratch/tid/signoff-grid-day-model.md`); they were left alone and are outside
this ticket._

_Review: round 1 (Standards + Spec) found the whole-ISO-week claim still
asserted in the README, spec §5/§8 and the `dayNormMinutes` fallback's
rationale, and one-day bands reading `1 Nov – 1 Nov`. Round 2, over the fixes
as their own diff, found the new rationale pointing at `WeekView`, which is a
stub, and a formatting break in the spec table; both fixed. Round 3 found the
delivery note claiming a fallback probe at `/month/2025/11`, which is after
the fixture's only norm rule (effective 2025-01-01) and so never reaches the
`catch`. The path was then driven for real: `/month/2024/12` rendered 31 day
rows with weekday norms although `ruleAt` throws for every date in it, so the
render can only come through the `catch`._

_Storybook: no `packages/ui` export changed — `MonthGrid` and `DayRow` are
app-local by the split test — so no story was due, and `check:stories` covers
the package. The Storybook skills (`/component-docs`, `/write-stories`,
`/ui-review`) are not installed in this workspace
(`pnpm --filter @monoprojects/ui exec storybook automigrate skills` installs
them). Use the /ui-review skill to see the changed components in Storybook._

_Source: `.scratch/tid/notes/2026-12-04-first-use.md` §1._

## Read first

`.scratch/tid/spec.md` — §5 (`/month` row, "Grid behaviour"), and issue 03, which
built the grid. `packages/tid-schema/src/calendar.ts`: `monthBounds` and
`monthGridRange`, whose docstring ("a week subtotal needs all seven of its days
to mean anything") is the design this ticket overturns.

## Goal

Opening a month shows that month. The first row is the 1st, the last is the last
day, and paging month to month never re-shows days registered in the neighbour.

## Build

1. **Range.** `MonthGrid`'s `days` computed uses `monthBounds(year, month)`
   instead of `monthGridRange`. `monthGridRange` stays only if something else
   needs whole weeks — nothing does today, so delete it and its tests rather than
   leaving a second range helper behind.
   - _Done when_ December 2026 renders 31 rows, Tue 1 Dec – Thu 31 Dec.

2. **Week groups.** The grouping loop already builds groups from the days it is
   given, so the first and last group simply carry fewer days. The subtotal band
   names the days it covers (`Week 49 · 1 – 6 Dec`) and sums only those, so a
   partial week reads as a partial week.
   - _Accepted trade-off:_ the edge weeks' Norm is no longer the settings' week
     norm. The sheet is a month; the month's own numbers must add up.
   - Rule 5 is untouched: a future date with nothing on it keeps its norm and
     contributes no balance.

3. **Dead props.** `in-month` and the muted row class go, along with the
   `monthPrefix` computed that fed them; `DayRow` loses the prop.

4. **Edges.** Ctrl+D on the 1st has no in-month previous day and does nothing
   (it already returns early when there is no previous row). "Fill weekdays"
   already works per month and needs no change.

## Acceptance

- December 2026 shows 31 day rows and no November or January rows; its first band
  reads `Week 49 · 1 Dec – 6 Dec` and its last `Week 53 · 28 Dec – 31 Dec`.
- Its subtotals sum to the December figures the sanity script prints
  (`worked 104:30 · norm 163:30 · balance -14:00` on the seeded fixture).
- Paging November → December → January shows each month once, with no
  neighbouring days; every month renders its own day count (30, 31, 28/29).
- `pnpm test` passes with the range tests updated; `pnpm check` passes.

## Out of scope

Column order, project allocations, styling, responsive layout — tickets 08–11.

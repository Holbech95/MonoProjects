# 10 — The month grid reads at a glance

Status: open
Type: task
Blocked by: none

_Its blockers are delivered: 07 changed the days on screen, 08 the column
order. 08's delivery note sits in `issues/done/08-type-before-times.md`._

_Source: `.scratch/tid/notes/2026-12-04-first-use.md` §4–§8._

## Read first

`.scratch/tid/spec.md` §5 (the three day states, both themes), issue 03, and the
UI primitives in `packages/ui` (`Table`, `TableCell`, `Badge`, `Field`,
`Notice`). Storybook runs from that package; a component that looks right in the
app but wrong there is a theming bug.

## Goal

Registering an ordinary day takes a glance and a couple of keystrokes: the eye
lands on today, on the row being edited, and on that row's totals — not on forty
rows of identical bordered boxes.

## What is wrong today

Eleven columns of the same boxed control; ten focusable controls per logged row;
Hours and the week's Balance styled like the six dropdowns around them; `Project`
/ `No task` / `Office` placeholders reading as data on unlogged rows; a `planned`
badge on every future row; absence rows whose fraction and reason sit under the
wrong headers; no marker for today; the table 1571 px wide, so it clips even at 1600.

## Build

1. **Today.** Accent left edge, bold date, a small `Today` label — and nothing
   else in the month shouting. Today's own totals use the same colour rules as
   the week band.
2. **One hierarchy, three voices.** Dates and week numbers are text; editable
   values are quiet fields (border on hover/focus, not at rest); totals — day
   hours, week worked/norm/balance — are the loudest, tabular, right-aligned.
   Column groups get a subtle separator: time · place/project · note · actions.
   Row hover highlights the whole row so a day's cells read as one line.
3. **Unlogged days look unlogged.** No placeholder farm: a single `＋ Log
   08:00–16:00` affordance per empty weekday (the defaults explain themselves) and
   the Type cell. Hours shows `—`, not `0:00`.
4. **Planned days.** One small mark (a dot or the italic date), not a badge per
   row. Planned still means "future-dated entry" per §5, and is still visible in
   both themes.
5. **Absence rows keep the column rhythm.** The fraction and its credit share one
   cell spanning Start..Hours — `Full day ▾ · 7:30` — and the reason spans
   project..location, so no cell sits under a header that describes something
   else.
6. **Fit 1366 without page scroll.** Break as one compact control (toggle plus
   minutes), transport as one select with the km as a suffix, note last and
   flexible, and the four row icons collapsed into one `⋯` menu that opens on
   hover, focus and tap (11 owns the responsive bands; this ticket owns the
   width).
7. **Both themes.** Every change checked in dark and light; tokens only, no
   hardcoded colours; the `MOCK DATA` badge keeps reading.

## Acceptance

- At 1366 × 768 nothing is clipped: Task, Location, Transport, Note and the row
  menu are all reachable with no horizontal scroll.
- An unlogged December weekday reads as empty at a glance; a logged day reads as
  a line with a total; today is unmistakable.
- Hours and the week's Balance are the visually dominant numbers in their rows
  and bands.
- Week bands are distinguishable from day rows without reading the text.
- Every absence cell sits under a header that describes it.
- Dark and light both pass a contrast check on the values that carry meaning.
- `pnpm check` passes; new or changed `@monoprojects/ui` components have stories.

## Out of scope

Behaviour changes (07–09), responsive breakpoints and touch sizing (11), the
Danish dictionary (06).

# 11 — The grid scales to the screen it is on

Status: open
Type: task
Blocked by: 10

_The visual hierarchy has to exist before it can be made fluid._

_Source: `.scratch/tid/notes/2026-12-04-first-use.md` §9._

## Read first

`.scratch/tid/spec.md` §5 and the theming section; `apps/tid/src/App.vue` (page
shell, `wide` max-width, nav), `src/views/MonthView.vue` and
`src/components/month/MonthGrid.vue`.

## Goal

The month reads and edits at the width the user actually has — a 13" laptop, a
split window, a tablet — and at 110–125 % browser zoom, without horizontal page
scroll, clipped values, or controls too small to hit.

## What is wrong today

No breakpoint exists anywhere: one `max-w` in `App.vue` and fixed layouts under
it. Content is 1470 px wide at 1024, 1280, 1366 and 1440 alike, so the page
scrolls sideways; cells are 14 px text in 32 px controls on 41 px rows; under
~1100 px the time inputs clip their own value to `08:00 P`; at 390 px the header
grows to 197 px and the nav takes three lines.

## Build

1. **Breakpoints, three bands.**
   - **≥ 1440:** today's full column set.
   - **1024–1440:** compact set — Wk folded into the date (`Thu 3 · 49`), break as
     one chip, transport select with the km as a suffix, note clipped with a
     title until the row is focused — and the date and actions columns sticky so
     the day and its total never scroll out of view.
   - **≤ 1024:** a day is a block — date, type, totals, then the project lines —
     which is the shape ticket 09's allocation block already has. No horizontal
     scrolling at all; week bands stay as section headers.
     All three bands are one set of components with responsive props/classes, not a
     second grid. `packages/ui` grows a `useBreakpoint`/container-query helper if
     that is what keeps the logic out of `DayRow`.
2. **Fluid sizing.** Column widths, paddings and label sizes in rem/relative
   units and a container query on the grid wrapper, so a 110–125 % browser zoom
   reflows the same way a narrower window does instead of clipping.
3. **Inputs never clip their value.** The time input gets enough width at every
   band (and shows 24-hour text, which is what the app stores), so no width from
   390 to 1600 renders `08:00 P`. Same check for the break minutes and Hours
   cells.
4. **Touch and focus.** At ≤ 1024 controls are at least 36 px tall (44 px for the
   add/remove/menu controls on touch), input text is 16 px so mobile Safari does
   not zoom the page, and everything hover-only in 10's `⋯` menu opens on tap and
   on keyboard focus.
5. **Header.** The nav gets a compact form below 1024 (menu or icon row) so 390 px
   does not produce a three-line, 197 px header. Phone is not a target, but it
   must not break.
6. **Verification in the browser.** Check 1600, 1440, 1366, 1280, 1024, 820 and
   390 in both themes, at 100 % and 110 % zoom, with the console clean.

## Acceptance

- No horizontal page scroll at 1024–1600; the note column and row menu are
  reachable at every one of those widths.
- At 1280 the compact set is in force and the date/actions columns stay pinned
  while the middle scrolls.
- At 1024 and below the day renders as a block, one column wide, no sideways
  scroll.
- No cell or input clips its own value at 390–1600 px, or at 110 % and 125 %
  browser zoom, in dark or light.
- Every interactive control is ≥ 36 px tall at ≤ 1024, and nothing needs a hover.
- `pnpm check` passes; any new `@monoprojects/ui` helper has a story and is
  correct in every palette × mode.

## Out of scope

The visual hierarchy itself (10), behaviour and column order (07–09), Storybook
chrome.

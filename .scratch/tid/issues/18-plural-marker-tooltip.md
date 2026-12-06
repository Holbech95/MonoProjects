# 18 — The "more segments" marker shows a raw i18n key as its tooltip

Status: open
Type: task
Blocked by: none

_Source: the `repo-guardrails` ticket 01 session of 2026-12-06, while the fixture
server's console was being read: every render of an open month logs
`i18n: missing key "grid.moreProjects"` (and `.moreTasks`, `.morePlaces`). The
row's `+N` marker renders correctly, so the defect is only in its tooltip — which
says `grid.moreProjects` instead of "{count} more segments on another project"._

## Why it happens

Three pieces disagree about what `count` is:

- `apps/tid/src/components/month/DayRow.vue:266` — `marker()` returns a **string**
  (`"+3"` or `""`), not a number.
- `DayRow.vue:550` (and the task/office twins beside it) — `:title="t('grid.moreProjects',
  { count: marker('projectId') })"` passes that string as `count`.
- `apps/tid/src/i18n/index.ts:87-90` — the plural form is only built when
  `typeof params.count === "number"`, so the lookup falls through to the bare
  `grid.moreProjects`, which no dictionary has (only `.one` / `.other`, `en.ts:303`,
  `da.ts:303`). `i18n/index.ts:96-98` then warns in dev and returns the key.

So the count is computed, formatted, and discarded; the tooltip is the key. The
type checker accepts it because `t`'s `params` is `Record<string, string | number>`.

## Build

1. Decide where the count belongs: the visible `+N` is layout, the sentence is
   copy. Either `marker()` returns the number and the span renders `+${count}`,
   or the three call sites pass the number to `t` and render the span from the
   same value — one source, not a `"+3"` parsed back.
2. Keep the plural lookup honest: `t('grid.moreProjects', { count })` must resolve
   `.one` for 1 and `.other` for the rest, in both `en` and `da`.
3. A check, not a promise: `t`'s `params` should not accept a string `count`, or a
   unit test over `t` pins `{ count: 1 }` → the `.one` sentence and `{ count: 3 }`
   → the `.other` sentence. The `i18n` module is pure, so it fits the
   `apps/**/*.test.ts` include ticket 03 widened.

## Acceptance

- [ ] An open month renders no `i18n: missing key` warning in the browser console.
- [ ] Hovering a `+3` marker shows "3 more segments on another project" in English
      and the Danish sentence in `da`.
- [ ] A single differing segment reads as the `.one` sentence, not `.other`.

## Out of scope

- The month grid's visual design; only the marker's tooltip and the count's type.
- Other strings that log a missing key — none did in that session.

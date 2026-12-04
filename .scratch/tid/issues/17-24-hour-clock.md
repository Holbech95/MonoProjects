# 17 — Times read as a 24-hour clock, never AM/PM

Status: open
Type: task
Blocked by: none

_Source: using the app on 2026-12-04. The month grid, its segment sub-rows and the
fill bar show `08:00 AM` / `04:00 PM`, because `TimeInput` is a native
`<input type="time">` and the browser formats it by its own locale, not by the
app's language. The stored value is already 24-hour (`ClockTime` is `"08:00"`),
so only the control disagrees with the data — and with the rest of the UI, which
prints `16:00`, `7:30` and `-1:30` in 24-hour form everywhere else._

## Read first

`packages/ui/src/components/TimeInput.vue` (the native control and its props) and
`TimeInput.stories.ts`. `apps/tid/src/components/month/DayRow.vue` (the start/end
cells of a row and of each segment) and `apps/tid/src/views/MonthView.vue` (the
fill bar). `apps/tid/src/components/month/MonthGrid.vue` — the grid's keyboard
model (Enter/Tab/arrows move between cells, Ctrl+D copies the previous day), which
the field's arrow keys must not fight. `packages/tid-schema/src/calendar.ts` or
`types.ts` for `ClockTime` (`"HH:MM"`, minutes past midnight implied).
`AGENTS.md` — a package component owes its stories, and `check:stories` gates it.

Do not try to fix this with `lang` on the input or a CSS trick: the native control
renders in the browser's locale, and Chrome ignores the document language for it.
The control has to be ours.

## Build

1. **A 24-hour time field in `packages/ui`.** Replace the native input's
   presentation while keeping its contract: `v-model` is `ClockTime | null`
   (`"08:00"`, nullable so an end can be unset), and the existing props
   (`dense`, `invalid`, `id`, `name`, `disabled`, `aria-label`) keep working.
   The rendered text is always `HH:MM` between `00:00` and `23:59` — no AM/PM,
   in both languages and on any browser locale.

2. **Typing is forgiving, the value is strict.** Accept what a person types —
   `8`, `800`, `08:00`, `8.00`, `8,00` — and normalise to `08:00` on blur or
   Enter. `23:59` is valid; `24:00`, `12:60` and letters are refused with the
   `invalid` state and leave the model unchanged (the cell keeps the text so the
   typo can be fixed). Clearing the field sets `null`.

3. **Stepping without a mouse.** Arrow Up/Down changes the minute, Shift+Arrow
   changes it in 15-minute steps, and the field must not swallow the grid's own
   keys: the grid keeps Enter, Tab, Left/Right and Ctrl+D, and the field owns
   Up/Down. Verify no key is handled twice.

4. **One control, every time cell.** The month grid's start/end cells, the
   per-segment start/end cells and the fill bar's start/end all use it; nothing
   keeps a native `type="time"`. On touch, `inputmode="numeric"` gives a number
   pad (a native picker is not required).

5. **Stories.** Default, dense, invalid, disabled, empty, and a variants story
   with the 24-hour rule stated in the `Usage` block; `check:stories` must pass.

## Acceptance

- [ ] In Chrome whose UI language is English (the case that shows AM/PM today),
      every time cell in the month grid, the segment sub-rows and the fill bar
      reads `08:00` / `16:00` — with the app in English and in Danish.
- [ ] Typing `8`, `800`, `08:00`, `8.00` and blurring yields `08:00`;
      `23:59` is accepted; `24:00` and `12:60` show the invalid state and leave
      the stored value untouched.
- [ ] Up/Down steps a minute, Shift+Up/Down steps 15, and neither moves the
      grid's cell selection; Enter/Tab/Left/Right and Ctrl+D behave exactly as
      before.
- [ ] An empty end stays `null`; an empty start is still refused on save with
      the existing message.
- [ ] `pnpm check` green, `check:stories` green, and the Storybook build passes.

## Out of scope

- `DurationInput` — `0:45`, `-1:30` and `7:30` are durations, not clock times,
  and already read in 24-hour style.
- Changing the stored format: `ClockTime` stays `"HH:MM"`.
- A custom time-picker popover, and native-picker parity on touch devices.
- Locale-dependent time formats (e.g. `8.00`) as a stored or displayed format.

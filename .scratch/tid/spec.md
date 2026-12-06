# Time registration (working name: `tid`)

Local, single-user time registration for one person's work hours. Vue 3 SPA + a small Node server + one JSON file on disk. No auth, no cloud, no multi-user.

Status: **partly built.** Tickets 01–08 are delivered and sit in [`issues/done/`](issues/done/) — scaffold, settings, the month grid, arithmetic and views, travel and SKAT, Danish rules with the holiday generator and the Drive backup, month-only days, Type before times; 09–18 are open in [`issues/`](issues/). The boot unit from 06 runs the built app on 4317.

Diagrams of the runtime flow: [`data-flow.md`](data-flow.md).

---

## 1. Shape of the thing

| Piece          | Decision                                                                                                                                                                                                                                                   |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Location       | `apps/tid` in MonoProjects, plus `packages/tid-schema` and `packages/ui`                                                                                                                                                                                   |
| Framework      | Vue 3 + Vite (vite-plus) + Tailwind 4 + Reka UI + Pinia + Vue Router, mirroring `apps/example-app`                                                                                                                                                         |
| UI components  | `packages/ui` (`@monoprojects/ui`) — every reusable component is authored there and consumed by both apps, never copied into an app. See the component policy in §5.                                                                                       |
| Component docs | Storybook runs out of `packages/ui`. Every exported component ships a story with usage docs, and the toolbar switches palette and light/dark so both modes get reviewed rather than assumed.                                                               |
| Server         | One Node process. Serves the built SPA and `/api` on the same port. In dev, the API runs as Vite middleware so `pnpm dev` is one process.                                                                                                                  |
| Storage        | `apps/tid/data/db.json`, atomic writes (temp + rename), rotating daily backups in `apps/tid/data/backups/` (30 kept)                                                                                                                                       |
| Types          | `packages/tid-schema` exports zod schemas → TS types, plus derived view-model interfaces. Server validates on read and write; corrupt JSON fails loudly at boot, not halfway through the grid.                                                             |
| UI language    | English by default, with a DA/EN switch. All strings go through a `t()` composable from day one (two plain dictionaries, selected locale kept in `localStorage`). No i18n library.                                                                         |
| Boot           | Shipped with ticket 06: `tid.service` runs the built app on `127.0.0.1:4317`, enabled at login with `Restart=always`; `pnpm --filter @monoprojects/tid dev` is the dev path on the same port.                                                              |
| Tests          | Deliberately small: the pure arithmetic in `tid-schema` (calendar, entry math, travel, rules, schemas) is unit-tested. `pnpm check` is the gate (build, format, lint, typechecks, stories) and runs the suite at the end; `pnpm test` runs just the suite. |

Git safety: `apps/tid/data/` is gitignored, and the server refuses to start if git tracks `db.json`.

---

## 2. Vocabulary

| Term                       | Meaning                                                                                                                                                                       |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Entry**                  | One day's record. Either a work day (1–4 ordered segments) or an absence day (vacation, special leave, sick, flex-off).                                                       |
| **Segment**                | An ordered block within a day: office, transport, times, project, task.                                                                                                       |
| **Norm**                   | The minutes you are expected to work on a given date, from the per-weekday schedule, overridden by holidays. Weekends and holidays are 0.                                     |
| **Flex balance**           | Σ worked − Σ norm over counted days, plus dated corrections.                                                                                                                  |
| **Vacation year**          | A window with a start month and a length in months. All days accrued in it expire on its last day. Example: start Sep 2026, 16 months → 31 Dec 2027.                          |
| **Lot**                    | A bucket of vacation days with one expiry date: `statutory` (accrues monthly), `special` (5/year, granted at window start), `carried` (rescue from the previous year, max 5). |
| **Travel-relevant office** | An office flagged so that trips to it are recorded for SKAT/befordring. Only the head office pays, so only it is flagged by default.                                          |

---

## 3. Data model (`packages/tid-schema`)

```ts
export type ISODate = string; // "2026-09-01"
export type ClockTime = string; // "08:00"
export type Instant = string; // ISO 8601 with offset
export type Minutes = number; // integer

// ── catalogues ─────────────────────────────────────────────
export type OfficeKind = "home" | "primary" | "head" | "secondary";

export interface Office {
  id: string;
  name: string;
  kind: OfficeKind;
  distanceFromHomeKm: number | null; // prices a driven trip to this office
  travelRelevant: boolean; // trips here appear on the SKAT page
  active: boolean;
}

export interface Project {
  id: string;
  number: string; // "2412" — what you type in the grid
  name: string; // optional free text, may be ''
  colour: string;
  active: boolean;
}

export interface TaskType {
  id: string;
  name: string;
  active: boolean;
}

export interface Holiday {
  id: string;
  date: ISODate;
  name: string;
  normMinutes: Minutes; // 0 = free day; a half day is expressible
  source: "generated" | "manual"; // generated = from the holiday skill
}

// ── entries ────────────────────────────────────────────────
export type Transport = "drove" | "colleague" | "bike" | "public" | "walk" | "none";

export interface WorkSegment {
  order: number; // 0..3
  officeId: string;
  transport: Transport;
  start: ClockTime | null; // null when only a duration is known
  end: ClockTime | null;
  minutes: Minutes | null; // set only to override the start/end span
  km: number | null; // driven km at a travel-relevant office; null = the office's distance
  projectId: string;
  taskTypeId: string | null;
}

export interface WorkEntry {
  id: string;
  kind: "work";
  date: ISODate;
  segments: WorkSegment[]; // 1..4, ordered
  breakTaken: boolean;
  breakMinutes: Minutes; // resolved deduction for this day, editable
  note: string;
  createdAt: Instant;
  updatedAt: Instant;
  deletedAt: Instant | null; // soft delete
}

export type AbsenceKind = "vacation" | "special_leave" | "sick" | "flex_off";
export type SickCategory = "own" | "child_first_day" | "care_day" | "other";

export interface AbsenceEntry {
  id: string;
  kind: AbsenceKind;
  date: ISODate;
  fraction: number; // 0.25 | 0.5 | 0.75 | 1 of the day's norm
  lotId: string | null; // vacation / special_leave only, resolved at save
  costMinutes: Minutes; // snapshot of what it consumed
  sickCategory: SickCategory | null;
  reason: string;
  note: string;
  createdAt: Instant;
  updatedAt: Instant;
  deletedAt: Instant | null;
}

export type Entry = WorkEntry | AbsenceEntry;

// ── settings ───────────────────────────────────────────────
export interface NormRule {
  effectiveFrom: ISODate;
  weekdayMinutes: [Minutes, Minutes, Minutes, Minutes, Minutes]; // Mon..Fri
}

export interface BreakRule {
  effectiveFrom: ISODate;
  defaultMinutes: Minutes; // 30 — unpaid
  thresholdMinutes: Minutes; // 330 — deduct only when the day's span exceeds this
}

export type FlexReset = "never" | "monthly" | "quarterly" | "calendar_year" | "vacation_year";

export interface VacationConfig {
  accrualStartMonth: number; // 9
  accrualMonths: number; // 12
  windowMonths: number; // 16  (start + 16 months → last day of that month)
  statutoryDaysPerYear: number; // 25
  specialDaysPerYear: number; // 5
  carryOverMaxDays: number; // 5
  monthlyDayOverrides: Record<string, number>; // "2026-09": 2.08
}

export interface Settings {
  locale: "en" | "da";
  norms: NormRule[];
  breaks: BreakRule[];
  flex: { reset: FlexReset; carryOver: boolean; targetMinutes: Minutes | null };
  vacation: VacationConfig;
  defaultProjectId: string | null;
  defaultTaskTypeId: string | null;
  defaultOfficeId: string | null;
}

// ── vacation ledger ────────────────────────────────────────
export interface VacationYear {
  id: string; // "2026-27"
  startsOn: ISODate; // 2026-09-01
  expiresOn: ISODate; // 2027-12-31
  closedAt: Instant | null;
}

export interface VacationLot {
  id: string;
  yearId: string;
  kind: "statutory" | "special" | "carried";
  label: string; // "Sep 2026", "Special 2026/27", "Carried from 2025/26"
  grantedDays: number;
  expiresOn: ISODate;
}

// ── adjustments & history ──────────────────────────────────
export interface FlexAdjustment {
  id: string;
  effectiveOn: ISODate;
  minutes: number;
  reason: string;
  createdAt: Instant;
}

export interface YearClose {
  id: string;
  vacationYearId: string;
  closedAt: Instant;
  carriedDays: number;
  forfeitedDays: number; // recorded, never silent
  flexCarriedMinutes: number;
  note: string;
}

export interface ChangeRecord {
  id: string;
  at: Instant;
  entity:
    | "entry"
    | "project"
    | "office"
    | "taskType"
    | "holiday"
    | "settings"
    | "flex"
    | "vacation";
  entityId: string;
  action: "create" | "update" | "delete";
  before: unknown | null;
  after: unknown | null;
}

// ── root ───────────────────────────────────────────────────
export interface Database {
  schemaVersion: number;
  settings: Settings;
  offices: Office[];
  projects: Project[];
  taskTypes: TaskType[];
  holidays: Holiday[];
  entries: Entry[];
  vacationYears: VacationYear[];
  vacationLots: VacationLot[];
  flexAdjustments: FlexAdjustment[];
  yearCloses: YearClose[];
  changeLog: ChangeRecord[]; // capped, newest first
}
```

Derived (computed, never stored): `DayRow`, `WeekSummary`, `MonthSummary`, `YearSummary`, `FlexBalance`, `VacationStatus`, `SickStats`, `SkatMonthRow`.

---

## 4. The rules that determine every number

1. **Day norm** = holiday override → weekday norm → 0 for Sat/Sun.
2. **Day worked** = Σ segment minutes − `breakMinutes`. Segment minutes come from `start`/`end` (midnight-crossing allowed) unless `minutes` is overridden.
3. **Break** (unpaid): default 30 min deducted when the day's span (first start → last end) exceeds 5 h 30, only for `work` days, never for absences. `breakTaken: false` on the day excludes it. Both numbers and the threshold are settings with effective dates.
4. **Balance contribution**: work → worked − norm. Vacation / special / sick → + norm × fraction (balance-neutral). Flex-off → 0 credit, so it deducts the norm and draws the balance down.
5. **Counted days**: a date counts toward the balance when it is on or before today, **or** it has any live entry (planned vacation, planned day off, logged time). Future dates with nothing on them do not count.
6. **Vacation accrual**: `statutoryDaysPerYear` (25) split evenly across `accrualMonths`, one lot per accrual month, all sharing the window's expiry. `monthlyDayOverrides` can replace a month's amount. `special` is granted as one lot of 5 at the window start.
7. **Vacation spend**: cost = day norm × fraction, expressed in days = fraction. Lot chosen at save time: special first (it can't carry), then statutory by nearest expiry; manual override allowed and stored on the entry.
8. **Year-end close** (manual, per vacation year): preview shows expiring days; carry = `min(statutory leftover, 5)`; confirming writes a `carried` lot into the new window, records `forfeitedDays`, and carries the flex balance. Nothing is destroyed silently. A closed window's spend is frozen: a booking there can edit its note or reason, but not its lot, fraction or kind, and it cannot be created, deleted or restored — a manual lot override applies to open windows.
9. **Flex corrections**: dated `FlexAdjustment` rows fold into the running balance. Months before the correction date keep their old number.
10. **Travel**: a segment at a `travelRelevant` office is a trip. km = the segment's own `km` when it has one, else `office.distanceFromHomeKm`, and only when `transport === 'drove'`. A stored `km` is an override the person typed; without one the office's distance is read at display time, so correcting that distance moves the days that rely on it, and a flagged office with no distance prices at 0 until one is entered. A segment at an unflagged office carries no km. A day counts as a _non-driven head-office day_ when it has at least one travel-relevant segment and none of them is `drove`.
11. **Holidays**: Danish public holidays generated for 2025–2035 (Easter computed, not tabulated), editable per year, Store Bededag excluded by default, plus manual company days with a custom `normMinutes`.
12. **Delete** = `deletedAt` (soft), restorable; the change log keeps the before/after.

---

## 5. Screens

| Route                            | Contents                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `/` Home                         | Current vacation year as the hero: hours, norm, flex (h:m **and** days), vacation remaining, sick days, head-office trips. Compact cards for previous years. A "needs attention" strip: unlogged days in the last 14, vacation expiring within 90 days, statutory leftovers over the 5-day cap.                                                                                                                                                                                |
| `/month/:year/:month` Month grid | The product. One row per day from the 1st to the month's last day: Date · ISO week · Type · Start · End · Break · Hours · Project · Task · Location · Transport · Note. Week subtotal rows after each week's last day in the month (worked / norm / balance), collapsible; an edge week's band covers only the month's own days. Weekends collapsed unless they carry data. Two-place days expand into ordered sub-rows. Row = day, each segment carries its own project/task. |
| `/week/:year/:week` Week view    | Same grid filtered to one ISO week, with its subtotal and the balance as of that week.                                                                                                                                                                                                                                                                                                                                                                                         |
| `/year/:year` Year view          | One row per month: worked, norm, balance, vacation earned/used/remaining, sick days, km. Year totals. Running vacation lots with expiry bars.                                                                                                                                                                                                                                                                                                                                  |
| `/vacation` Vacation             | Lots with expiry, earned/used/scheduled/remaining, at-risk list, year-close entry point, full history.                                                                                                                                                                                                                                                                                                                                                                         |
| `/flex` Flex corrections         | A dated correction (amount, reason) and the list, each row showing the running balance as of its own date.                                                                                                                                                                                                                                                                                                                                                                     |
| `/skat` SKAT                     | Months of a chosen year as rows; one column = days at the head office where you did **not** drive; year total. No colleague data, no money.                                                                                                                                                                                                                                                                                                                                    |
| `/settings` Settings             | Tabs: General & language · Offices · Projects · Task types · Norms & break · Flex · Vacation · Holidays · Data & backup.                                                                                                                                                                                                                                                                                                                                                       |
| Year close                       | A screen reached from Home/Vacation once per vacation year, with the preview and confirm step.                                                                                                                                                                                                                                                                                                                                                                                 |

Grid behaviour: start/end in two columns typed as `8:00` / `16:00`; Tab/Enter move cell-to-cell; copy previous row; fill a value across a selected range; apply to all weekdays in the month; `＋` inside a day adds a segment and inherits the previous project — a segment split off a row that was driven starts untravelled (`transport: 'none'`, no km), because the distance belongs to the trip, not to each block of time; an inline `＋ new project` creates one without leaving the page. Ctrl+Z / Ctrl+Shift+Z undo/redo over the session (~50 steps), plus a per-entry history drawer fed by the change log.

Days render in one of three states: **logged**, **planned** (future-dated entry, subtle marker), **empty** (blank = 0 h = the day's negative balance, per your rule).

### Component policy

Reusable UI lives in `packages/ui` (`@monoprojects/ui`); the app keeps only what knows about `tid`'s data.

- **The split test.** A component that takes props and emits events — no `Database`, no `fetch`, no Pinia, no route — belongs in `packages/ui`, with domain-free props. A component that carries a `tid` domain type (`WorkSegment`, an `Office`, a `VacationLot`) stays in `apps/tid/src/components/` even when it has no store, because the package takes no domain types. Composition happens in the app; primitives come from the package.
- **Authored in the package from the start.** `MonthGrid` is app code, but the `Table`, `TimeInput`, `Select` and `Badge` it is built from are package code. A component that starts app-local and turns out to be generic moves into the package in the same ticket that revealed it, not a later cleanup.
- **No copies.** The same button imported from two different places is the failure this exists to prevent. A domain-free component belongs in the package even when only one app uses it yet.
- **Exports.** `@monoprojects/ui` points at `./src/index.ts`, like `tid-schema`, so Vite and `vue-tsc` read source. Tailwind only generates the classes it can see, so every consuming app adds `@source "../../../packages/ui/src";` to its `style.css` after `@import "tailwindcss";`.
- **Naming.** Package components keep plain names (`Button`, `Select`, `Table`, `Field`); app compositions keep domain names (`MonthGrid`, `VacationYearPanel`, `SkatMonthTable`).
- **Contract.** Props plus typed emits, slots only where layout genuinely varies. No global state, no side effects, no formatting of business rules inside a presentational component.
- **Storybook is the package's front door.** `pnpm --filter @monoprojects/ui storybook` runs it, `build-storybook` must pass, and it compiles Tailwind itself through `viteFinal` — a component that looks right in the app but wrong in Storybook is a theming bug, not a Storybook bug.
- **Every export has a story.** `Button.stories.ts` sits next to `Button.vue`: autodocs on, a `Usage` block saying when to reach for it and when not to, a control for every prop, and at least a default plus a variants story. `pnpm --filter @monoprojects/ui check:stories` fails the build when an export has no story file.
- **A story is a theming test.** Every story must be correct in every palette × mode combination, because the preview root carries the same attributes the app does.
- **example-app stays a consumer.** When the package gains a major primitive, `example-app` adopts it, so reuse is exercised rather than asserted.

### Theming — light and dark are both first-class

- **Tokens only.** `packages/ui/src/styles/tokens.css` defines CSS custom properties on `[data-palette][data-mode]`: `--ui-bg`, `--ui-surface`, `--ui-fg`, `--ui-muted`, `--ui-border`, `--ui-accent`, `--ui-accent-fg`, `--ui-danger`, `--ui-success`, `--ui-warning`, `--ui-radius`. Components use those tokens (or Tailwind classes built from them); a hardcoded hex value anywhere in the package is a bug.
- **Two independent axes on `<html>`**: `data-mode` (`light \| dark \| system`) and `data-palette` (a named palette set, `default` to start). Light and dark both meet WCAG AA contrast against `--ui-surface` — the a11y panel in Storybook is there to catch the dark-mode failures.
- **The app owns the switch.** Every app gets a light/dark/system toggle in its header, persisted in `localStorage`, defaulting to `prefers-color-scheme`. An inline snippet in `index.html` applies the stored value before first paint so the page never flashes the wrong theme.
- **Storybook owns the review.** A preview decorator reads two toolbar globals and sets the same attributes on the preview root; every story is therefore one click from light to dark and from palette to palette.
- **Mock mode stays visible.** The `MOCK DATA` badge has to read in both modes; it uses `--ui-warning`, never a fixed colour.

---

## 6. API

`GET /api/db` (whole file, the app is one user and a few MB), `PATCH /api/entries/:date`, `POST /api/entries`, `DELETE /api/entries/:id`, `POST /api/entries/:id/restore`, `GET/PUT /api/settings`, CRUD for offices / projects / task types / holidays, `GET /api/vacation/close-preview?year=:id`, `POST /api/vacation/close-year`, `POST /api/flex/adjustments`, `GET /api/backup/export`.

All writes: validate with zod → apply → atomic write → append change record.

---

## 7. Milestones

Each milestone is a handoff-ready ticket under `.scratch/tid/issues/`. Build them in order; a ticket that disagrees with this spec is a bug in the ticket.

| #   | Ticket                                                                             | Delivers                                                                                                                                      |
| --- | ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | [`issues/done/01-scaffold.md`](issues/done/01-scaffold.md)                         | workspace + shared UI packages, schema types, dev server, JSON store, mock data, Storybook with themed stories, light/dark toggle, boot guard |
| 2   | [`issues/done/02-settings.md`](issues/done/02-settings.md)                         | catalogues, effective-dated norms and break rule, vacation config, settings UI                                                                |
| 3   | [`issues/done/03-month-grid.md`](issues/done/03-month-grid.md)                     | the month grid, segments, break resolution, fill aids, undo, change log                                                                       |
| 4   | [`issues/done/04-arithmetic-and-views.md`](issues/done/04-arithmetic-and-views.md) | balance arithmetic, vacation ledger and year close, home, year, vacation screens                                                              |
| 5   | [`issues/done/05-travel-and-skat.md`](issues/done/05-travel-and-skat.md)           | travel flags, km, the SKAT page                                                                                                               |
| 6   | [`issues/done/06-danish-backup-boot.md`](issues/done/06-danish-backup-boot.md)     | Danish dictionary, holiday generator skill, Drive backup, systemd unit                                                                        |

Delivered tickets move to `issues/done/`, so what sits in `issues/` is the work still open; a ticket's delivery note and review rounds travel with it.

Backup and boot are last on purpose: they need the data file to have stopped changing shape.

---

## 8. Mock data server

The grid, the balances and the SKAT page need a filled year to be worth looking at, and none of that belongs in the real `db.json`. Mock mode is the _same_ server and the _same_ app pointed at a different data directory — not a second app, not a fixture inside the real file.

| Piece     | Behaviour                                                                                                                                                                              |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Commands  | `pnpm tid:mock` (dev server + API against mock data), `pnpm tid:mock:seed`, `pnpm tid:mock:reset`                                                                                      |
| Data      | `apps/tid/data-mock/db.json`, gitignored alongside `data/`                                                                                                                             |
| Generator | `apps/tid/scripts/mock-db.ts` — deterministic, seeded PRNG (default seed `42`), no network, no clock dependence beyond a `--from`/`--to` range                                         |
| Mode flag | `TID_MODE=real \| mock`; the switch is the data directory and nothing else                                                                                                             |
| Identity  | `GET /api/db` reports `mode`; in mock mode the SPA renders a persistent `MOCK DATA` badge in the header and tints the top bar so a screenshot can never be mistaken for your real year |
| Backups   | disabled in mock mode — no rotation, no rclone, ever                                                                                                                                   |

Rules:

1. **Path guard.** The real data directory is resolved once from the repo root. Mock mode resolves its own directory, then compares the two after `realpath`; equal paths is a hard exit with a message, before any file is opened. The reverse also holds: real mode refuses to run with `TID_DATA_DIR` inside `data-mock/`.
2. **Containment.** Mock mode writes only inside `data-mock/`. Deleting that directory is always safe; nothing else depends on it.
3. **Determinism.** Same seed in, byte-identical `db.json` out — so a balance bug found on mock data can be re-created exactly. `mock:reset` deletes and reseeds; `mock:seed` seeds only when empty.
4. **The fixture is realistic, not random noise.** Four offices (`home`, `primary`, `head` with `travelRelevant: true`, one `secondary`), five projects, five task types, Danish holidays for the covered years, and entries spanning the previous 14 months plus 2 ahead:
   - weekdays 08:00–16:00 with the 30-minute break applied;
   - ~10% of days split into two segments at different offices and projects;
   - vacation and special days, sick days with a reason, a few flex-off days;
   - one head-office trip per week, alternating `drove` (priced from the office's distance) and `colleague`;
   - deliberate gaps in the last two weeks and one day with no break taken, so the "needs attention" strip and the break override have something to show;
   - a vacation year with earned, spent, expiring and a carried lot, plus one dated flex correction.
5. **Identical behaviour.** Validation, change log, soft delete, undo — all of it runs in mock mode exactly as in real mode. The only difference is the path.
6. **Nothing in this section is production behaviour.** The badge is the only UI mock mode adds.

Acceptance: `pnpm tid:mock:reset && pnpm tid:mock` shows the badge, September renders a full month with subtotals correct for the days each band shows, and `sha256sum apps/tid/data/db.json` is unchanged before and after the session.

---

## 9. Assumptions to sign off

- Norms default to **Mon–Thu 7 h 30, Fri 7 h 00** (from your 0 h = −7:30 / −7:00 answer), editable with effective dates.
- Vacation defaults: **25 statutory / 5 special / window starts September / 16 months / carry max 5 / expiry last day of the window's final month**.
- Package names `@monoprojects/tid` and `@monoprojects/tid-schema`; port **4317**; data at `apps/tid/data/db.json`.
- i18n is a 40-line `t()` composable, not `vue-i18n`.
- This spec lives at `.scratch/tid/spec.md` **in MonoProjects** (the owning repo), following the same convention as the home repo.
- Tests cover the pure arithmetic in `tid-schema` and the app's pure modules (`lib/grid.ts`, `lib/calc.ts`, and the §5 column order); no component or end-to-end suite in v1.

Out of scope for v1: PWA/mobile, CSV/PDF anywhere, DKK amounts, multi-user, auth — the systemd boot service left this list with ticket 06.

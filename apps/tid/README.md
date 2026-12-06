# `tid` — time registration

Local, single-user time registration: a Vue 3 SPA plus one small Node process
serving `/api` and the built app from the same port, backed by one JSON file on
disk. No auth, no cloud, no multi-user.

Design and milestones live in the owning repo: `.scratch/tid/spec.md` and
`.scratch/tid/issues/`. Ticket 01 delivered the scaffold, 02 the settings
catalogues and effective-dated rules, 03 the month grid, 04 the balance
arithmetic and the home, year, vacation and flex screens, 05 the travel km and
the SKAT page, 06 the Danish dictionary, the holiday generator, the Drive backup
and the boot unit.

## Balances, vacation and corrections

Every number is derived on read from `src/lib/calc.ts` (pure: no Vue, no fetch,
no clock — "today" is an argument), so the same month can be recomputed for any
date. The server and the sanity script import the same file; it depends only on
`@monoprojects/tid-schema`, so Node's type stripping loads it with no DOM and
there is one implementation of each rule, not a server copy.

- `/` — the current vacation year as the hero (worked, norm, flex in `h:mm` and
  days, vacation left, sick days, head-office trips), previous years, and a
  "needs attention" strip (unlogged weekdays, lots expiring within 90 days,
  statutory leftovers above the carry cap).
- `/year/:year` — one row per month (worked, norm, balance, vacation
  earned/used/left, sick, km), year totals, and the running lot table with
  expiry bars.
- `/vacation` — lots with granted/used/scheduled/remaining and expiry, the
  at-risk list, and the full spend history.
- `/flex` — dated corrections; each row shows the running balance as of its own
  date, so a correction moves this month and leaves last month alone.
- `/skat` — one row per month of a chosen year: days at a travel-relevant office
  that were not driven (the befordring number), with a year total, plus the km
  driven per office per month for your own record. No colleague names, no money.
- Close a vacation year from Home or Vacation: the dialog previews
  `min(statutory leftover, carryOverMaxDays)`, records every day still on the
  window's lots that the carry does not rescue as forfeited, adds a `carried`
  lot to the next window and writes the flex balance down.

The vacation ledger is materialised from the settings on boot and after a
settings write (`server/vacation.ts`): one lot per accrual month plus the
special grant, for the current window and the next. A lot that already has days
spent against it is never rewritten — the settings write is refused with the
conflict instead. Saving a vacation or special day resolves its lot (special
first, then statutory by nearest expiry) and stores `lotId` + `costMinutes` on
the entry.

## Hand-checking the numbers

```sh
pnpm --filter @monoprojects/tid sanity                  # current window, real data
TID_MODE=mock TID_DATA_DIR=./data-mock \
  pnpm --filter @monoprojects/tid sanity 2026-27 --as-of 2026-12-04
```

It prints every lot (granted/used/remaining/expiry), each month's
worked/norm/balance and its travel figures (trips, non-driven head-office days,
km), and the km by office for each year the window touches. It is a hand-check
tool, not a test: recompute the same rows a second way and compare them digit
for digit.

## Travel and SKAT

Rule 10 is a pure function in `@monoprojects/tid-schema` (`travel.ts`): a
segment at a `travelRelevant` office is a trip, and a driven trip costs the
segment's own `km` when you typed one, else the office's `distanceFromHomeKm`.
The grid reveals the transport control only at a flagged office, shows the
office's distance beside `drove` and lets you override it per segment; only the
typed override is stored (`storedKm`), so correcting an office's distance prices
its recorded days again instead of being frozen into each row. A date counts as
a _non-driven head-office day_ — the SKAT column — when it has a travel-relevant
segment and none of them was driven, so a day split between home and the head
office counts once and a bike counts as not driven.

## The month grid

`/month/:year/:month` renders the viewed month: one row per day from the 1st
to the last, a subtotal row after each week's last day in it, weekends and
holidays thin until they carry time, and two segments per day when a day was
spent in two places. Every edit is written per day: 400 ms after you stop
typing, one `PATCH /api/entries/:date` (or a `POST` when the day is new),
optimistic in the table and rolled back if the server refuses.

| Keys                   | What it does                                                                                         |
| ---------------------- | ---------------------------------------------------------------------------------------------------- |
| Tab / Shift+Tab        | next / previous cell, browser order                                                                  |
| Enter, ↑ ↓             | same column, next / previous row                                                                     |
| ← →                    | previous / next cell (not inside a time or text caret)                                               |
| Ctrl+D                 | copy the previous day's row onto this date                                                           |
| Shift+click, Shift+↑ ↓ | select a range down one column                                                                       |
| Ctrl+Enter             | fill the selected range with the anchor cell's value (an empty anchor has none, so it fills nothing) |
| Ctrl+Z / Ctrl+Shift+Z  | undo / redo the last 50 grid edits of this session                                                   |

"Fill weekdays" writes 08:00–16:00 (or whatever the two time fields say) into
every weekday of the month that has no entry yet, holidays and weekends
excluded, as one undoable step. The clock button on a row opens its change-log
history; the `＋` in the project cell creates a project without leaving the page.

## Run

```sh
pnpm tid                 # real data on http://127.0.0.1:4317 — the boot unit's port
pnpm tid:mock            # fixtures on http://127.0.0.1:4318, beside the unit
pnpm tid:mock --reset    # reseed the fixtures, then start
pnpm tid:mock:seed       # seed only when data-mock/db.json is missing
pnpm tid:mock:reset      # (re)seed deterministic fixtures only
```

4317 belongs to `tid.service`, the boot unit, so real-data dev cannot borrow it:
`pnpm tid` names the unit's pid and exits instead of killing a live app. Stop the
unit for real-data dev (`systemctl --user stop tid`); the fixture has a port of
its own, 4318, and `pnpm tid:mock` runs beside the unit. Real-data dev is pinned
to 4317 and ignores `PORT` — two writers on one `data/db.json` is corruption, not
convenience — while the fixture takes `PORT` for a one-off
(`PORT=4319 pnpm tid:mock`). `pnpm tid:mock` waits for `/api/health` to answer
before it prints `tid (mock) on http://127.0.0.1:4318`. If 4318 is taken, it
fails with the pid holding it rather than a Vite stack trace, and it never
touches 4317.

Production:

```sh
pnpm --filter @monoprojects/tid build
pnpm --filter @monoprojects/tid start   # node server/index.ts
```

This entry is the boot unit's and always serves 4317. `PORT` is validated first: a
typo or a blank value exits with one `tid:` line, and a valid but different port is
reported and ignored — one `data/db.json` has one writer, so a second production
server beside the unit is corruption, not convenience. A 4317 that is already taken
exits with a `tid:` line naming the rule instead of a stack trace.

## Language

English and Danish, switched from the header or Settings → General. Every string
lives in `src/i18n/en.ts`; `da.ts` is typed as `Record<keyof typeof en, string>`,
so a key without a Danish translation does not compile. `t(key, params?)` reads
the `locale` ref, which starts from the browser's `localStorage` override and
falls back to `settings.locale`; switching writes both, and `localeTag()` keeps
`Intl` dates and month names in step. Danish terms with no clean translation stay
Danish: _ferieår_, _feriefridage_, _afspadsering_, _befordring_, _normtid_.

Public holidays are not typed in by hand: the `tid-holidays` skill in the home
repo generates them into `db.json` (`source: 'generated'`), and a manual row on
the same date wins.

## Run as a systemd user service

`deploy/tid.service` serves the built app on `127.0.0.1:4317` and restarts it if
it dies. It owns 4317: while it runs, `pnpm tid` (real-data dev) says so and
exits, and `pnpm tid:mock` runs beside it on 4318. Build first — the unit serves
`dist/`, not the dev server. The entry pins 4317 itself, so the unit's
`Environment=PORT=4317` declares that port rather than setting it.

```sh
pnpm --filter @monoprojects/tid build
mkdir -p ~/.config/systemd/user
cp apps/tid/deploy/tid.service ~/.config/systemd/user/tid.service
systemctl --user daemon-reload
systemctl --user enable --now tid
systemctl --user status tid
curl -sI http://127.0.0.1:4317 | head -1
```

The unit spells the checkout as `%h/Work/MonoProjects/...`; edit the two paths if
it lives elsewhere. It runs `server/index.ts` directly, so it needs Node 22.18+
(type stripping) — on an older node the process exits at once and `Restart=always`
keeps retrying. `WantedBy=default.target` starts it at login; for a start at
boot with no login, `loginctl enable-linger "$USER"`. Logs are in
`journalctl --user -u tid`; after a rebuild run `systemctl --user restart tid`.

Backups to Drive are a separate timer from the home repo's `tid-backup` skill —
the server's own `data/backups/` rotation stays local to the machine.

## Data

- `data/db.json` — real hours. Gitignored; the server refuses to start if git
  would track it, and refuses to run against `data-mock/`.
- `data/backups/YYYY-MM-DD.json` — one snapshot per day, 30 kept, real mode only.
- `data-mock/db.json` — generated by `scripts/mock-db.ts` from a seeded PRNG.
  Same seed and range in, byte-identical file out. Deleting the directory is
  always safe.

`TID_MODE` picks `real` or `mock`; `TID_DATA_DIR` overrides the directory
(relative to the working directory). The two directories are compared after
`realpath` and the process exits before opening a file if they collide.

## Layout

| Path                        | What                                                          |
| --------------------------- | ------------------------------------------------------------- |
| `src/`                      | Vue app: router, views, Pinia store for `/api/db`             |
| `src/components/month/`     | `MonthGrid`, `DayRow`, `TravelCell`, `DayHistory`             |
| `src/lib/grid.ts`           | the cell model: blank/split days, cell read/write, break rule |
| `src/lib/calc.ts`           | every derived figure: balances, lots, trips, km, SKAT months  |
| `src/composables/`          | settings form status, the grid's edit session and undo stack  |
| `server/store.ts`           | Path guard, validated read, atomic write, backup rotation     |
| `server/app.ts`             | Hono app: `GET /api/db`, settings, catalogues, close, flex    |
| `server/entries.ts`         | Entry writes: create, replace, soft delete, restore           |
| `server/vacation.ts`        | Ledger materialisation, lot resolution, the year close        |
| `server/dev-plugin.ts`      | Mounts the API as Vite middleware so dev is one process       |
| `server/index.ts`           | Production entry: `/api` + static `dist/` with SPA fallback   |
| `scripts/dev.ts`            | Real-data dev: refuses 4317 while `tid.service` holds it      |
| `scripts/mock-dev.ts`       | Fixture entry: seeds, starts, waits for `/api/health`         |
| `scripts/port-preflight.ts` | Who holds a port, and whether `tid.service` owns it           |
| `scripts/ports.ts`          | The two ports, and each entry point's rule for reading them   |
| `scripts/mock-db.ts`        | Deterministic fixture generator                               |
| `scripts/sanity.ts`         | Hand-check: one window's lots and months from the JSON file   |
| `deploy/tid.service`        | systemd user unit that serves `dist/` on 4317                 |
| `src/i18n/`                 | `en.ts` (source of keys), `da.ts`, the `t()` composable       |

Schemas and types come from `@monoprojects/tid-schema`; interface primitives come
from `@monoprojects/ui`.

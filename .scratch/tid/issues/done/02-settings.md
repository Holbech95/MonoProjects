# 02 — Settings: catalogues, norms, vacation config

Status: done
Type: task
Blocked by: 01

## Read first

`.scratch/tid/spec.md` — §3 (settings, catalogues, effective-dated rules) and §5 (settings screen).

## Goal

Everything the grid later needs as seed data is editable and persisted: offices, projects, task types, holiday list, norms, break rule, flex settings, vacation config — through validated API endpoints and a real settings UI.

## Build

1. **API** in `apps/tid/server/app.ts`:
   - `PUT /api/settings` — accepts a partial `Settings`, deep-merges, validates, writes.
   - CRUD for `/api/offices`, `/api/projects`, `/api/taskTypes`, `/api/holidays` — `POST` create, `PATCH /:id`, `DELETE /:id`.
   - Every write appends a `ChangeRecord` (`before`, `after`) through one helper, so M2's history drawer gets catalogue edits for free.
   - Reject deletions that something references: an office, project or task type used by a live entry returns 409 with the count.
   - _Done when_ every endpoint round-trips through `curl` and an invalid payload returns 400 with a readable message.

2. **Effective-dated rules** — `packages/tid-schema/src/rules.ts` with `ruleAt<T extends { effectiveFrom: ISODate }>(rules: T[], date: ISODate): T` (latest rule whose `effectiveFrom <= date`). Norms and break rules are edited by _adding_ a rule effective today; editing a past rule shows a warning that historical balances will change. Used by M3, built here.
   - _Done when_ `ruleAt` is unit-simple and exported, and the settings form can add a new effective-dated norm without touching the old row.

3. **Settings UI** at `/settings`, tabs: General · Offices · Projects · Task types · Norms & break · Flex · Vacation · Holidays.
   - General: locale switch (wired but only English exists until M5), default project/task/office.
   - Offices: name, kind (`home|primary|head|secondary`), `distanceFromHomeKm`, `travelRelevant`, `active`.
   - Projects: `number` (required) + `name` (optional) + colour + active; list sorted by number; inline validation that the number is unique.
   - Task types: name + active.
   - Norms & break: five weekday minute inputs rendering as `h:mm` (e.g. `7:30`), break default and threshold, and a history list of past rules with effective dates.
   - Flex: reset period, carry-over toggle, target.
   - Vacation: accrual start month, accrual months, window months, statutory days/year, special days/year, carry max, per-month overrides.
   - Holidays: grouped by year, manual add/edit (`date`, `name`, `normMinutes`), delete; generated entries are read-only until M5.
   - _Done when_ every field in `Settings` has a control and a save path.
   - Every control comes from `@monoprojects/ui`. If one is missing, add it to the package (props in, typed emits out) rather than growing a local copy in the settings view — and it ships a `.stories.ts` with a usage note and both modes verified, or it does not ship.

## Acceptance

- Change Friday's norm to `7:00`, reload the page, and the value is still there and present in `db.json`.
- Add a project `2412` with an empty name, add a second `2412` → rejected with a visible message.
- Set vacation accrual start to September, window to 16 months, reload → persists.
- Add a holiday `2026-12-24` with `normMinutes: 0`, then delete it.
- `pnpm check` passes.

## Out of scope

Generating holidays, any grid, any balance computation, the DA dictionary.

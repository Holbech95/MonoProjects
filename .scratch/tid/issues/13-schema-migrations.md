# 13 — A schema change ships its own migration

Status: open
Type: task
Blocked by: none

_Source: ticket 05 added `WorkSegment.km` and relied on a zod `.default(null)`
to load older files; `schemaVersion` is written on every save and read by
nothing. Rows saved between `9aaeb26` and `74c35df` hold a resolved distance as
if it were a typed override, and no code can tell them apart._

## Read first

`.scratch/tid/spec.md` — §1 (storage; corrupt JSON fails loudly at boot), §3
(root `schemaVersion`), §6 (writes). `apps/tid/server/store.ts`
(`readDatabase`, `writeDatabase`, `rotateBackup`),
`packages/tid-schema/src/schemas.ts` (the zod mirror),
`packages/tid-schema/src/defaults.ts`.

## Goal

The file on disk moves forward by itself. A field that appears, vanishes or
changes meaning gets a numbered step that runs once, on boot, with the previous
file kept — instead of a parse-time default that hides the change or a hand edit
of `db.json`.

## Build

1. **The version is read before the shape.** `CURRENT_SCHEMA_VERSION` lives in
   `tid-schema`; `readDatabase` compares the raw `schemaVersion` with it before
   `databaseSchema.parse`, so an old file is migrated rather than rejected. A
   file newer than the code is refused with both numbers named — a downgrade
   must not silently drop fields.

2. **A ladder, not a pile.** `server/migrations.ts` exports
   `migrations: { to: number; apply(raw: unknown): unknown }[]`, applied in
   order until the file reaches `CURRENT_SCHEMA_VERSION`, then validated once.
   Each step is pure and tested against a fixture of the shape it upgrades.
   Real mode takes its usual daily backup before the write; mock mode never
   backs up (spec §8).

3. **One honest first step.** Bump the shape to 2 for `WorkSegment.km`: a v1
   file has segments with no `km`, and the step writes `km: null`. Say in the
   ladder's comment that the override-vs-resolved distinction of ticket 05 is
   _not_ recoverable from a stored number — the step versions the shape, it
   cannot un-freeze a value. Anyone who ran the intermediate build against real
   data fixes it by hand; the real file here held no entries, which is why this
   ships as a note rather than a fix-up.

4. **Spec sync.** §1 gains one sentence: a file whose `schemaVersion` is below
   the code's is migrated on boot, above it is refused; §3's root comment names
   the current version.

## Acceptance

- A v1 fixture (segments without `km`) boots, migrates, and the rewritten file
  is v2 with `km: null` on every segment; the entries themselves are unchanged.
- A second boot does not rewrite the file (version already current).
- A file claiming version 99 is refused with a message naming 2 and 99, and the
  file is left untouched.
- Corrupt JSON still fails loudly before any migration runs.
- Real mode writes a backup before migrating; mock mode does not.
- `pnpm test` covers the ladder (v1 → v2, no-op, too-new); `pnpm check` passes.

## Out of scope

A second data format (CSV/SQLite), auth, multi-user, repairing already-frozen km
values, an index for `liveEntry` (measured at 14 ms for 1303 entries — worth a
look only if the file grows by an order of magnitude).

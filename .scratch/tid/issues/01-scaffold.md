# 01 — Scaffold `apps/tid` and `packages/tid-schema`

Status: open
Type: task
Blocked by: —

## Read first

`.scratch/tid/spec.md` — §1 (shape), §3 (data model), §7 M0. That file is the master spec; if anything here contradicts it, the spec wins and you should fix this ticket instead of guessing.

Repo: `/home/mhj/Work/MonoProjects`. pnpm workspaces over `apps/*` and `packages/*`, Node 26, `vite-plus` (`vp`) for dev/build/lint. `apps/example-app` is the reference for a Vue app; `packages/example-lib` for a package.

## Goal

Two workspace packages exist and do nothing useful yet, except that `pnpm tid` serves the SPA on port 4317 and `GET /api/db` returns a seeded, validated database persisted at `apps/tid/data/db.json`.

## Build

1. **`packages/tid-schema`** — `package.json` (`@monoprojects/tid-schema`, `type: module`), `tsconfig.json`, and `src/` with:
   - `types.ts`: every interface in spec §3, verbatim.
   - `schemas.ts`: zod schemas mirroring the types; `export const databaseSchema`; parse output typed as `Database` so drift is a compile error.
   - `defaults.ts`: `createEmptyDatabase(): Database` seeding `schemaVersion: 1`, default settings (norms Mon–Thu 450 min, Fri 420 min, effective from this year's 1 Jan; break 30 min at a 330 min threshold; flex `never`, no carry, no target; vacation 9 / 12 / 16 / 25 / 5 / 5), three offices (`Home` kind `home`, `Primary office` kind `primary`, `Head office` kind `head` with `travelRelevant: true`), no projects, no task types, no holidays, empty ledgers.
   - `index.ts` re-exporting all three.
   - `exports` points at `./src/index.ts` so Vite and `vue-tsc` consume source directly; keep `"build": "vp pack"` only for root build consistency. Add `zod` as a real dependency.
   - _Done when_ `pnpm --filter @monoprojects/tid-schema build` succeeds and `tsc --noEmit` over the package is clean.

2. **`apps/tid`** — mirror `apps/example-app`'s config: `package.json` (`@monoprojects/tid`, deps `vue`, `vue-router`, `pinia`, `reka-ui`, `@monoprojects/tid-schema` via `workspace:*`, `hono`, `@hono/node-server`; devDeps `@vitejs/plugin-vue`, `@tailwindcss/vite`, `typescript`, `vite`, `vite-plus`, `vue-tsc`), `vite.config.ts` with `vue()` + `tailwindcss()`, `tsconfig.json`, `index.html`, `src/{main.ts,App.vue,style.css,router/index.ts,shims-vue.d.ts,vite-env.d.ts}`, and placeholder routes for `/`, `/month/:year/:month`, `/year/:year`, `/vacation`, `/skat`, `/settings` rendering a heading each.
   - _Done when_ the app typechecks and renders the nav.

3. **Server** — `apps/tid/server/`:
   - `store.ts`: resolve the data dir from `TID_DATA_DIR` (default `<repo>/apps/tid/data`), read+parse with `databaseSchema`, create on first run, write atomically (temp file + `rename`), and rotate a daily copy into `data/backups/YYYY-MM-DD.json` (keep 30). Refuse to start if `git check-ignore -q` fails for `data/db.json`.
   - `app.ts`: Hono app exposing `GET /api/health` and `GET /api/db`.
   - `dev-plugin.ts`: a Vite plugin whose `configureServer` mounts the Hono app at `/api` via `getRequestListener` from `@hono/node-server` — one process for `pnpm dev`.
   - `index.ts`: production entry — `createServer` serving `/api` through the same app and static files from `dist/` (SPA fallback to `index.html`).
   - _Done when_ both dev and `node server/index.ts` answer `/api/db` identically.

4. **Repo wiring** — add `apps/tid/data/` and `apps/tid/data-mock/` to the root `.gitignore` (plus a `data/.gitignore` and `data-mock/.gitignore` each containing `*`), add `"tid": "vp -C apps/tid dev"` to the root `package.json` scripts, and add `apps/tid/**/*.vue` to the `lint.overrides` in the root `vite.config.ts` so the Vue plugin applies (it currently names only `apps/example-app`).

5. **Mock data server** — spec §8. Build it here so every later ticket has a safe place to work.
   - `apps/tid/scripts/mock-db.ts`: deterministic generator (seeded PRNG, default `42`, `--seed`, `--from`, `--to`) producing the fixture described in spec §8 rule 4.
   - `apps/tid/server/store.ts` takes `TID_MODE` (`real | mock`) and resolves the directory per mode; `realpath`-compare against the real directory and exit non-zero _before opening any file_ when the two collide in either direction. Backups are skipped in mock mode.
   - `GET /api/db` returns `{ mode, database }`; the SPA header renders a `MOCK DATA` badge when `mode === 'mock'`.
   - Package scripts: `mock` (`TID_MODE=mock TID_DATA_DIR=./data-mock vp dev`), `mock:seed` (seed only when empty), `mock:reset` (delete + reseed). Root aliases `tid:mock`, `tid:mock:seed`, `tid:mock:reset`.
   - _Done when_ `mock:reset` twice produces byte-identical `db.json`, and the app started in real mode cannot be pointed at `data-mock/` without exiting.

## Acceptance

- `pnpm install` then `pnpm tid` serves `http://127.0.0.1:4317`, the SPA loads, and `curl -s localhost:4317/api/db | jq .schemaVersion` prints `1` (the payload is `{ mode, database }`, so `jq .database.schemaVersion`).
- `apps/tid/data/db.json` exists and `git status --short` does not mention it.
- Stop the server, restart, and a hand-edited `db.json` value survives — i.e. the file is read, not overwritten on boot.
- `pnpm tid:mock:reset` then `pnpm tid:mock` shows the badge; `sha256sum apps/tid/data/db.json` is identical before and after.
- `pnpm tid:mock:reset` run twice yields the same sha256 for `data-mock/db.json`.
- `pnpm check` passes with the new packages included.

## Out of scope

Any grid, any settings form, any balance arithmetic, any i18n dictionary, the systemd unit. Do not commit.

# 01 — Scaffold `apps/tid` and `packages/tid-schema`

Status: done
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

6. **`packages/ui`** — spec §5, component policy. Create it here so the grid and settings never grow app-local duplicates of a button.
   - `package.json` (`@monoprojects/ui`, `type: module`, `exports` → `./src/index.ts`, deps `vue` + `reka-ui` as peers, `tailwindcss` as a dev dep), `tsconfig.json`, `src/index.ts` re-exporting everything.
   - Ship the first primitives the later tickets need: `Button`, `IconButton`, `Field` (label + hint + error wrapper), `TextInput`, `NumberInput`, `TimeInput`, `Select`, `Checkbox`, `Badge`, `Card`, `Tabs`, `Dialog`, `Table` primitives (`Table`, `TableRow`, `TableCell`, `TableHeader`), `EmptyState`. Reka UI underneath where it earns it (Select, Tabs, Dialog, Checkbox); plain semantic HTML otherwise.
   - Styling: Tailwind utility classes on the components, and each consuming app adds `@source "../../../packages/ui/src";` to its `style.css` after `@import "tailwindcss";` so the package's classes are generated.
   - No Pinia, no `fetch`, no router, no `Database` types inside the package — props in, events out.
   - `apps/example-app` adopts exactly one primitive (its `Button` in `HomeView`) to prove the wiring end to end.
   - _Done when_ `pnpm --filter @monoprojects/ui build` succeeds, `example-app` renders its button from the package, and no component in `packages/ui` imports from an app.

7. **Storybook and theming** — spec §5, _Theming_. Both are must-haves, not polish.
   - `packages/ui/.storybook/main.ts`: `@storybook/vue3-vite` framework, `stories: ["../src/**/*.stories.@(ts|mdx)"]`, addons `docs`, `a11y`, `controls`, `actions`; `viteFinal` adds `@tailwindcss/vite`.
   - `.storybook/preview.ts`: imports `src/styles/preview.css` (`@import "tailwindcss"; @source "../src";` + `tokens.css`), enables autodocs, and declares two toolbar globals — `mode` (`light | dark | system`) and `palette` (`default`, plus one second palette to prove the axis is real). A decorator writes `data-mode` + `data-palette` onto the preview root and sets the preview background from `--ui-bg`.
   - `src/styles/tokens.css`: the token set from spec §5 for every palette × mode pair, with the dark values chosen for contrast rather than inversion.
   - One story per exported primitive (14-ish), each with autodocs, a `Usage` note (when to use it, when not to), a control per prop, and default + variants stories. The `Usage` text doubles as the package's documentation.
   - `scripts/check-stories.ts` + `check:stories` script: walk the exports in `src/index.ts`, assert each has a sibling `.stories.ts`, exit non-zero naming the missing ones. Wire it into the package's `check` — the rule only holds if it fails the build.
   - `apps/example-app`: `data-mode` on `<html>` applied before paint by an inline script, plus a light/dark/system toggle in its header using the package `Button`, persisted in `localStorage`.
   - _Done when_ `storybook` opens with every story, the toolbar flips every story between light and dark without a reload, `build-storybook` succeeds, and deleting one story file makes `check:stories` fail with its name.

## Acceptance

- `pnpm install` then `pnpm tid` serves `http://127.0.0.1:4317`, the SPA loads, and `curl -s localhost:4317/api/db | jq .schemaVersion` prints `1` (the payload is `{ mode, database }`, so `jq .database.schemaVersion`).
- `apps/tid/data/db.json` exists and `git status --short` does not mention it.
- Stop the server, restart, and a hand-edited `db.json` value survives — i.e. the file is read, not overwritten on boot.
- `pnpm tid:mock:reset` then `pnpm tid:mock` shows the badge; `sha256sum apps/tid/data/db.json` is identical before and after.
- `pnpm tid:mock:reset` run twice yields the same sha256 for `data-mock/db.json`.
- `pnpm --filter @monoprojects/ui storybook` opens with a story for every export; the toolbar flips each story between light and dark without a reload; `build-storybook` succeeds.
- `pnpm --filter @monoprojects/ui check:stories` passes, and renaming one `*.stories.ts` makes it fail naming that component.
- The `example-app` header toggle switches light/dark/system, survives a reload, and the page paints in the stored mode with no flash.
- `pnpm check` passes with the new packages included.

## Out of scope

Any grid, any settings form, any balance arithmetic, any i18n dictionary, the systemd unit. Do not commit.

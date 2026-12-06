# 01 — The mock server never takes the boot unit's port

Status: done
Type: task
Blocked by: none

_Source: the `tid` sessions of 2026-12-04/05. Ticket 06 installed `tid.service` (enabled
at login, `Restart=always`), which holds `127.0.0.1:4317` permanently. `apps/tid`'s Vite
config pins 4317 with `strictPort` for dev and preview, and `pnpm tid:mock` runs `vp dev`
with no port of its own — so the fixture server the acceptance walks use cannot start
while the unit runs. The sessions paid for it every time: 9 `Port 4317 is already in
use`, 4 `EADDRINUSE`, and 37 kill/port-clear commands across the five feature sessions,
including `fuser -k 4317/tcp` while the unit was live._

## Read first

`apps/tid/vite.config.ts` (the pinned port and `strictPort`), `apps/tid/server/index.ts:10`
(`PORT ?? 4317`), `apps/tid/deploy/tid.service` (`Environment=PORT=4317`), the scripts in
`apps/tid/package.json` (`dev`, `mock`, `mock:seed`, `mock:reset`), and `docs/vp.md` §Ports
(4317 is documented as tid's dev port, with `fuser -k 4317/tcp` as the fix).

## Build

1. **The fixture owns a port of its own.** Mock mode listens on 4318 — in
   `vite.config.ts` (derive it from `TID_MODE`, with `PORT` still winning) and in the
   `mock` script, so neither path can silently fall back to 4317. Real-data dev stays on
   4317, because that is the port the unit and the README both name.
2. **Starting the fixture is one command that waits and reports.** A script (extend
   `mock` or add `scripts/mock-dev.ts`) reseeds when asked, starts the server, polls
   `/api/health` until it answers, then prints `tid (mock) on http://127.0.0.1:4318`.
   If 4318 is taken it fails with the pid holding it, and it never clears 4317.
3. **The docs say which port belongs to whom.** `apps/tid/README.md` and `docs/vp.md`:
   4317 = the boot unit (stop it with `systemctl --user stop tid` for real-data dev),
   4318 = the fixture, and no `fuser -k 4317` anywhere. The troubleshooting row that
   recommends it is the bug.

## Acceptance

- [x] With `tid.service` active, `pnpm tid:mock` answers on
      `http://127.0.0.1:4318/api/health` and `/api/db` serves `apps/tid/data-mock`.
- [x] During and after that run, `systemctl --user status tid` is still `active
      (running)` and 4317 still answers — nothing in the walk killed the unit.
- [x] A second `pnpm tid:mock` while the first runs fails with the pid and the port,
      not a Vite stack trace.
- [x] `pnpm tid` with the unit running says the port belongs to the unit and exits
      without killing anything.
- [x] `grep -rn "fuser -k 4317" apps docs README.md` is empty.
- [x] The fixture's `db.json` sha256 is unchanged by a start-and-stop with no writes.

## Out of scope

- Moving real-data dev off 4317, or letting it share the port with the unit: two writers
  on one `db.json` is a corruption risk, not a convenience.
- The systemd unit's own configuration.
- Renumbering any other port (Storybook 6006, Vite defaults).

## Delivery note

Commits `28f2fe3` (the port split) → `510ac7b`, `53f8c9a`, `8c9b1e6` (two review
rounds). `tid.service` was active (MainPID 1245) for every probe below; nothing in this
change stopped, restarted or reconfigured it.

### What shipped

- `apps/tid/scripts/ports.ts` — `UNIT_PORT` 4317, `FIXTURE_PORT` 4318, `FIXTURE_ENV`,
  and `resolvePort` (blank/unset → the mode's port; a non-port throws). One home for the
  numbers `vite.config.ts`, `dev.ts` and `mock-dev.ts` all read.
- `apps/tid/vite.config.ts` — the port is `FIXTURE_PORT`/`PORT` in mock mode and
  `UNIT_PORT` in real mode; `preview` follows the same value.
- `apps/tid/scripts/port-preflight.ts` — who holds a port (`ss`, `lsof`) and whether
  `tid.service` owns that pid (`MainPID`, then the unit's cgroup against `/proc/<pid>`).
- `apps/tid/scripts/mock-dev.ts` — the fixture entry: refuses 4317 and a taken port,
  seeds (`--reset` / `--if-empty`), starts, polls `/api/health`, prints
  `tid (mock) on http://127.0.0.1:4318`.
- `apps/tid/scripts/dev.ts` — real-data entry: pinned to 4317, names the unit when it
  holds the port, names every env var it ignores.
- `apps/tid/scripts/vp-dev.ts` — the spawn/shutdown block both entries share; SIGKILL/OOM
  now reads as a failure, not a clean Ctrl-C.
- Root `package.json` (`tid`, `tid:mock`), `apps/tid/package.json` (`dev`, `mock`),
  `README.md`, `apps/tid/README.md`, `docs/vp.md` — commands, the port map, and no
  `fuser -k 4317`.

### Acceptance — claim, then the probe that produced it

| Claim                                              | Probe and result                                                                                                                                                                                                                              |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The fixture answers on 4318 and serves `data-mock` | `pnpm tid:mock` → `tid (mock) on http://127.0.0.1:4318`; `curl -s http://127.0.0.1:4318/api/health` → `{"ok":true,"mode":"mock"}`; `/api/db` → `mode: "mock"`, payload hash `63d7d90a…69fc`, equal to `jq -S -c . apps/tid/data-mock/db.json` |
| The unit survived                                  | `systemctl --user is-active tid` → `active` (pid 1245) before, during and after; `curl -o /dev/null -w %{http_code} 127.0.0.1:4317/api/health` → `200` each time                                                                              |
| A second start names the holder                    | second `pnpm tid:mock` → `tid (mock): port 4318 is already held by pid 163900 (node-MainThread)…`, exit 1, no `EADDRINUSE`                                                                                                                    |
| `pnpm tid` blames the unit                         | `pnpm tid` → `tid: port 4317 belongs to tid.service (the boot unit).` + holder pid, exit 1, nothing signalled                                                                                                                                 |
| No `fuser -k 4317`                                 | `grep -rn "fuser -k 4317" apps docs README.md` → exit 1, no output                                                                                                                                                                            |
| The fixture is byte-identical across start/stop    | sha256 `b430253f…3547` after `mock:reset`, while running, and after SIGINT                                                                                                                                                                    |

### Behaviour the review rounds added (all probed)

`PORT= pnpm tid:mock` → 4318 (was 0/ephemeral). `PORT=4319 pnpm tid:mock` → 4319.
`PORT=4317 pnpm tid:mock` → refused. `PORT=4319 pnpm tid` → `real-data dev is pinned;
PORT=4319 is ignored`, then the unit-holds-4317 exit, nothing bound on 4319.
`TID_DATA_DIR=… TID_MODE=mock pnpm tid` → both named as ignored, and the directory was
not created.

### Review — three rounds, two axes

1. **Standards + Spec, on `28f2fe3`.** Two real defects: `vite.config.ts`'s `??` made
   `PORT=""` bind port 0 while the preflight checked 4317; real-data dev honoured `PORT`,
   so `PORT=4319 pnpm tid` started a second writer beside the unit — the Out-of-scope
   hazard. Plus root `README.md` still describing the old behaviour. Fixed in `510ac7b`.
2. **Standards + Spec, on the fix (`510ac7b`).** Two more: `PORT=4317 pnpm tid:mock` still
   bound the unit's port when the unit was stopped (so "never touches 4317" was false);
   `dev.ts` deleted `TID_MODE`/`TID_DATA_DIR` silently though the README documents the
   latter. Fixed in `53f8c9a`. The `server/index.ts` `PORT` copy was called a follow-up,
   not a blocker — filed as ticket 05.
3. **Single pass on the round-2 fix (`53f8c9a`).** Two text corrections only (the
   `resolvePort` comment, and `docs/vp.md`'s `--port` recipe without the shared-`db.json`
   warning); no code finding. Fixed in `8c9b1e6`. **Converged: round 3 returned no code
   defect.**

Gate after the last fix: `pnpm check` exit 0 — `pass: All 200 files are correctly
formatted`, `Found 0 errors and 1 warning in 133 files` (the pre-existing unused
`ZodError` import in `apps/tid/server/request.ts`, untouched), story gate `20 exports, all
documented`, `vp run: 2/2 successful`. `pnpm --filter @monoprojects/tid build` and
`typecheck` pass.

### Open, and conflicts on record

- **A fixture directory written before this change** lacks the window that boot
  materialises, so the first start appends it (28 → 41 lots) and the sha256 bullet holds
  only from a fixture the current seeder wrote. Run `pnpm tid:mock:reset` once.
- **`scripts/mock-db.ts` shipped a second change** in `28f2fe3`, undisclosed by the first
  note: the seeded three-window ledger carries no "carried" lot for the window that has
  not started yet — the shape `desiredLots` produces. Not needed for the sha256 bullet;
  correct against `server/vacation.ts`.
- **`apps/tid/server/index.ts:10`** still resolves `Number(process.env.PORT ?? 4317)`, a
  third copy of the number, and `PORT= pnpm start` yields 0. Production-start surface, so
  it stayed out of this ticket: **ticket 05**.
- **Raw `vp dev apps/tid --port 4319`** in real mode is still a second writer on
  `apps/tid/data/db.json`; the preflight guards the two `pnpm` entries only. Documented in
  `docs/vp.md` §4 and §6 as the unguarded path, not guarded.
- **Judgement calls left on record:** the 4317 refusal lives in `mock-dev.ts` rather than
  `ports.ts` (a raw `TID_MODE=mock vp dev` can still bind 4317); `dev.ts`'s `pinned` list
  predicts `store.ts`'s defaults instead of forcing them; `FIXTURE_ENV` sits in a file named
  for ports.
- **A contradiction on record for the queue:** `.scratch/tid/signoff-grid-day-model.md`
  (uncommitted, unsigned) deletes the per-cell fill and the column order that tickets 03
  and 04 pin. It does not touch this ticket's surface; 03 and 04 are therefore built
  against the spec, and each records this in its own note.

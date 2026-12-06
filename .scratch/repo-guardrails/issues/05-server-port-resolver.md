# 05 — The production entry is the fourth copy of the port rule

Status: open
Type: task
Blocked by: none

_Source: ticket 01's review round 2 (2026-12-06). Ticket 01 gave `vite.config.ts`, `dev.ts`
and `mock-dev.ts` one resolver, `scripts/ports.ts`. `apps/tid/server/index.ts:10` still
reads `Number(process.env.PORT ?? 4317)` — a bare copy of the number that ignores the
resolver, so `PORT=` (set but empty) yields `0` and the unit serves an ephemeral port while
logging that it started. The unit pins `Environment=PORT=4317`, which is why nobody has
seen it yet; the dev path never loads this file._

## Read first

`apps/tid/server/index.ts` (the port and host at the top), `apps/tid/scripts/ports.ts`
(`resolvePort`, `UNIT_PORT`), `apps/tid/deploy/tid.service` (`Environment=PORT=4317`),
and `apps/tid/README.md` §Production (how `start` is documented).

## Build

1. **`index.ts` reads the resolver.** `resolvePort(process.env.PORT, UNIT_PORT)`, with the
   thrown message printed as one `tid:` line and a non-zero exit — no stack trace, no port 0.
2. **Do not let it move real data beside the unit.** The ticket-01 rule is that one
   `db.json` has one writer; a production server started on another port beside the unit
   is the same hazard. Either pin `UNIT_PORT` or refuse when the unit already holds it,
   and say which in the delivery note.

## Acceptance

- [ ] `PORT= pnpm --filter @monoprojects/tid start` prints a `tid:` message and exits
      non-zero; nothing binds an ephemeral port.
- [ ] `PORT=4319 pnpm --filter @monoprojects/tid start` does what the decision in Build 2
      says, and the message names the rule.
- [ ] `PORT` unset still serves `dist/` and `/api` on `127.0.0.1:4317`.
- [ ] `systemctl --user restart tid` afterwards serves `/api/health` 200 on 4317.

## Out of scope

- The unit file's own configuration.
- Touching `data/` — any probe runs against a scratch copy or `data-mock/`.

# 05 — The production entry is the fourth copy of the port rule

Status: done — delivered 2026-12-06; see the delivery note.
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

- [x] `PORT= pnpm --filter @monoprojects/tid start` prints a `tid:` message and exits
      non-zero; nothing binds an ephemeral port.
- [x] `PORT=4319 pnpm --filter @monoprojects/tid start` does what the decision in Build 2
      says, and the message names the rule.
- [x] `PORT` unset still serves `dist/` and `/api` on `127.0.0.1:4317`.
- [x] `systemctl --user restart tid` afterwards serves `/api/health` 200 on 4317.

## Out of scope

- The unit file's own configuration.
- Touching `data/` — any probe runs against a scratch copy or `data-mock/`.

## Delivery note

### What shipped

- `apps/tid/server/index.ts` — the entry validates `PORT` through `unitPortNotes`, serves
  `UNIT_PORT` and nothing else, and turns a taken port into `tid:` lines through the
  listener's `error` handler instead of an `EADDRINUSE` stack trace. `app.ts` is imported
  dynamically after that check, so a refused boot cannot read or rewrite `data/db.json`.
- `apps/tid/scripts/ports.ts` — `unitPortNotes(raw)` owns the blank/invalid/pinned rule
  beside `resolvePort`, which keeps its documented blank-to-fallback contract for the
  fixture; the header names the three readers again, correctly.
- `apps/tid/scripts/ports.test.ts` — six cases over both functions.
- Docs — `apps/tid/README.md` §Production, §Run as a systemd user service (the unit's
  `Environment=PORT=4317` is now a declaration), §Layout (`scripts/ports.ts`);
  `docs/vp.md` §6 (table row and the refuse-instead-of-kill list), §8 (the `start`
  messages).
- Commits `0541ee7`, `b37b941`, `64b971c`.

### Acceptance

- `PORT= ... start` → exit 1, `tid: PORT is set but empty; this entry serves 4317 (one
  db.json, one writer).` Nothing binds.
- `PORT=4319 ... start` → exit 1, `tid: PORT=4319 is ignored: this entry serves the unit's
  port 4317 (one db.json, one writer).`, then the taken-port lines naming the rule and the
  `ss -ltnp` lookup.
- `PORT` unset, unit stopped, `TID_MODE=mock` (so real `data/` is untouched) → `GET /`
  200 `text/html`, `GET /api/health` 200 `{"ok":true,"mode":"mock"}` on 127.0.0.1:4317.
- `systemctl --user restart tid` → `active`; `GET /api/health` 200
  `{"ok":true,"mode":"real"}` on 4317.
- Also probed: `PORT=abc` → exit 1 `tid: PORT must be a TCP port number, got "abc".`;
  `data/db.json`'s mtime is unchanged across all three refusals, and
  `PORT= TID_DATA_DIR=/nonexistent/tid-order-probe` prints only the blank-`PORT` line,
  which is the ordering proof that the API module no longer loads first.
- Gate: `pnpm check` exit 0 at 15296 ms, 10 test files / 95 tests.

### Decision (Build 2)

Pinned to `UNIT_PORT`. The question of what a non-4317 `PORT` should do was asked and the
prompt timed out, so the ticket's first-listed option and `pnpm tid`'s existing rule
decided it: a production server beside the unit is the corruption the port rule exists to
prevent. Price: the production build cannot be served on another port without editing the
entry. A blank `PORT` is refused rather than treated as unset — the stricter reading
Acceptance bullet 1 asks for.

### Review

- Round 1 (two reviewers): standards returned 11 findings, spec 6. The real one was an
  ordering defect: a static `./app.ts` import ran `createApi()` (and its `readDatabase` /
  `syncLedger` writes) before the port check. Also: the blank rule had two owners, the
  `ports.ts` header claimed the server binds what Vite binds, five print-and-exit copies,
  and EADDRINUSE advice that told every caller to stop the unit. Fixed in `b37b941`.
- Round 2 (fix pass): 9 of 9 round-1 findings converged; 6 new small ones (a doc claim the
  message does not back, a missing §8 case, a message asserting who holds the port, a
  structured alias of the constant, an unguarded dynamic import, no test). Fixed in
  `64b971c`; the new test was mutation-checked — disabling the blank rule gives
  `1 failed | 5 passed`, red on "refuses a blank PORT instead of falling back".
- Declined, with reasons: sharing `store.ts`'s `refuse` or `mock-dev.ts`'s `fail` (they sit
  in the data and dev layers; importing either into the entry would undo the ordering this
  ticket fixed); moving `scripts/ports.ts` into `server/` (the ticket frames the entry as
  reading that resolver, and §Layout now lists it); a pre-bind `port-preflight` probe in
  production (the entry would shell out to `ss`/`systemctl` just to word a message; the
  `error` handler keeps the race and names the lookup).
- Standing after the fixes: one rule with one owner, tested, and a refused boot cannot
  touch data.

### Open / conflicts on record

- The unit file's `Environment=PORT=4317` is inert now that the entry pins the port. The
  unit's own configuration is this ticket's out-of-scope, so it stays; README §Run as a
  systemd user service says it is a declaration, not the knob.
- `repo-guardrails` 06 is the remaining open ticket in this tracker.

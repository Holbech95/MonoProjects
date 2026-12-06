# 01 — The gate never builds

Status: open — one Build step (the `AGENTS.md` §Gates clause) is pending a protected-file
approval; every acceptance bullet is met. See the delivery note.

Type: task
Blocked by: none

_Source: the `repo-guardrails` session, 2026-12-06. `AGENTS.md` §Gates says "Keep
`pnpm build` green", and nothing else does: `check` builds only `@monoprojects/example-lib`
(its exports point at `dist/`, so the type-aware `tsc` needs it), then formats, lints,
typechecks, checks stories and runs the suite. The pre-commit hook and `.github/workflows/check.yml`
both run that same `check`. This session changed `apps/tid/vite.config.ts` and added three
entry scripts — a production-build break would have passed every gate it ran. Measured:
`pnpm check` 14.9 s warm, `pnpm build` (`vp run -r build`, 5/5) 2.4 s._

## Read first

`package.json` (`check`, `test`, `build`), `AGENTS.md` §Gates, `docs/vp.md` §5 (the two-gates
table), `.github/workflows/check.yml`, and `vite.config.ts` (the `pack` block the library
build uses).

## Build

1. **Build the workspace inside the gate.** Lead `check` with `vp run -r build` in place of
   the `--filter @monoprojects/example-lib build` step: dependency order builds the library
   first anyway, so the filter step becomes redundant, and every app's production build is
   now part of the gate. Keep `vp test run` last.
2. **Say it in one place.** Add the build row to `docs/vp.md` §5's table and one clause to
   `AGENTS.md` §Gates. If `AGENTS.md` still carries uncommitted edits from another session at
   the time, land the clause with that work rather than in the gate's commit.
3. **CI needs no change** — it runs `pnpm check`, so it inherits the build. Say so in the
   delivery note rather than editing the workflow.

## Acceptance

- [x] `pnpm check` exits 0 and its output names the workspace build (`vp run: 5/5` or the
      per-package `vp build` lines), with the suite still last.
- [x] A build break that types miss reddens the gate: add `import "./missing.css"` to
      `apps/example-app/src/main.ts` (a CSS import is typed by `vite/client`, so `tsc`
      passes and `vite build` fails) → `pnpm check` exits non-zero naming the build step;
      revert and it is green again.
- [x] `pnpm check` stays under 20 s warm (14.9 s + 2.4 s measured today).
- [x] `pnpm --filter @monoprojects/example-lib build` is gone from `check`, or a comment says
      why it stays.

## Out of scope

- A dev-server smoke test, bundle-size budgets, or checking the build's output.
- The gate's other holes — `--filter` matching nothing, the hook gating the checkout, the
  shared `dist/` — which are ticket 06 in `repo-guardrails`.

## Delivery note

### What shipped

- `package.json` — `check` leads with `vp run -r build`: every package's build in
  dependency order replaces the filtered `example-lib` step, so a broken production build
  reddens the gate.
- `docs/vp.md` §5 — the build row in the two-gates table, and prose that names the step
  once ("workspace build"), gives the ordering reason and says what the build closes; §10's
  quick reference follows.
- `README.md`, `.githooks/pre-commit` — the two other places that listed `check`'s steps now
  say the workspace build (every doc that lists what a changed command runs is a copy of
  it).
- Commits `76c25a4`, `433edad`, `c7087e8`, `62cfc08`.

### Acceptance

- Workspace build named, suite last — `pnpm check` → `exit 0, 15225 ms`,
  `vp run: 5/5 successful`, closing with `Test Files 9 passed (9)` / `Tests 89 passed
  (89)`; after the doc fixes `exit 0, 15961 ms` and `16170 ms`.
- Build break that types miss — `import "./missing.css"` added to
  `apps/example-app/src/main.ts` → `pnpm check` `exit 1` after `1482 ms` with
  `[UNRESOLVED_IMPORT] Could not resolve './missing.css' in src/main.ts` and
  `vp run: 3/5 successful`; `pnpm --filter @monoprojects/example-app typecheck` alone
  `exit 0`; import reverted → `exit 0, 15225 ms`. Caveat: the failing run stops at the
  first broken build (`3/5`), so one probe does not vet every package's build — the green
  run's `5/5` is what does.
- Under 20 s warm — `15225 ms` against `14529 ms` before the change (build 2.4 s).
- Filtered build gone from `check` — `rg "example-lib build" package.json` finds it only in
  `test`, which is not the gate; `check` reads `vp run -r build`.
- CI inherited it — `.github/workflows/check.yml` untouched, still `- run: pnpm check`.

### Review

- Round 1 (two reviewers, standards + spec). Standards: 0 hard violations, 9 judgement
  calls — duplicated build command, one step under several names, README and `docs/vp.md`
  disagreeing on which packages are typechecked, "every package's production build"
  overstating `packages/ui`'s walk-only build. Spec: 4 findings — the missing `AGENTS.md`
  clause (below), one unsupported claim (the commit body named a delivery note that did not
  exist yet), and two scope-creep notes on the README and hook-comment edits. Applied in
  `433edad`; the two scope-creep notes are declined (a doc that lists a changed command is
  false until edited).
- Round 2 (fix pass over `433edad`), a fresh reviewer: 3 inaccuracies the fix itself
  introduced and one finding not converged (the missing "that", which `433edad`'s message
  wrongly claimed). Applied in `c7087e8` and `62cfc08`; re-checked on the final tree with
  `rg` — "vue-tsc per app" gone, "member" gone, "production bundles" gone, and "an import
  that `vite/client` types" present.
- Declined, with reasons: inlining `pnpm build` in `check` (the ticket names
  `vp run -r build`, and `test` already mirrors that shape); the five-site doc churn (each
  site lists what `check` runs); the five `dist/` trees per commit and the
  build-by-recursion / typecheck-by-filter holes — `repo-guardrails` ticket 06 owns them.
- Standing after the fixes: `package.json`, `docs/vp.md`, `README.md` and the hook comment
  agree on what `check` runs, and every acceptance bullet has a command behind it.

### Open / conflicts on record

- Open — `AGENTS.md` §Gates still reads "the `@monoprojects/example-lib` build". That file
  is a protected agent-instruction file: the write's approval prompt timed out, and a chat
  follow-up asking whether to retry also went unanswered. The clause to insert, replacing
  §Gates' first sentence: "`pnpm check` is the gate: the workspace build (`vp run -r build`:
  every package's production build in dependency order, which also puts
  `@monoprojects/example-lib`'s `dist/` exports in place for the type-aware `tsc`), `vp
  check` (oxfmt + oxlint + type-aware `tsc`), `vue-tsc` per app, `check:stories`, then `vp
  test run`." `AGENTS.md`'s next sentence, "Keep `pnpm build` green", is now implied by the
  gate's first step and can go with it.
- Open — `dist/` output and zero-match filters: `repo-guardrails/issues/06-gate-verdict.md`.

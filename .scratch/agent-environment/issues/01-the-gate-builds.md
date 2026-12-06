# 01 — The gate never builds

Status: open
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

- [ ] `pnpm check` exits 0 and its output names the workspace build (`vp run: 5/5` or the
      per-package `vp build` lines), with the suite still last.
- [ ] A build break that types miss reddens the gate: add `import "./missing.css"` to
      `apps/example-app/src/main.ts` (a CSS import is typed by `vite/client`, so `tsc`
      passes and `vite build` fails) → `pnpm check` exits non-zero naming the build step;
      revert and it is green again.
- [ ] `pnpm check` stays under 20 s warm (14.9 s + 2.4 s measured today).
- [ ] `pnpm --filter @monoprojects/example-lib build` is gone from `check`, or a comment says
      why it stays.

## Out of scope

- A dev-server smoke test, bundle-size budgets, or checking the build's output.
- The gate's other holes — `--filter` matching nothing, the hook gating the checkout, the
  shared `dist/` — which are ticket 06 in `repo-guardrails`.

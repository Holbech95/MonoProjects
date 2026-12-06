# 02 — The gate runs the suite, and a commit runs the gate

Status: open
Type: task
Blocked by: none

_Source: the `tid` sessions. Root `check` is `vp check` + three typechecks +
`check:stories`; its output contains no `RUN  v`, so the 80 tests in `packages/` never
run as part of the gate (`pnpm test` is 1.7 s). There is no `.github/`, no `.husky` and no
`.git/hooks/pre-commit`, so nothing runs either command automatically: whether the suite
ran at all depended on the session, and a docs edit made after a green run re-opened the
gate silently — the `implement` skill carries a paragraph of prose policing exactly that.
The spec's §1 row records the omission as deliberate; the consequence (no automated check
ever executes) is what this ticket fixes._

## Read first

`package.json` (root `check`, `test`), `vite.config.ts` (`test.include`), `AGENTS.md`
§Gates, `.scratch/tid/spec.md` §1 Tests row, and `.gitignore`.

## Build

1. **The gate runs the suite.** Append `vp test run` to root `check`, after the
   typechecks and `check:stories`, so one command proves format, lint, types, stories and
   behaviour. Measured cost today: 13 s + 1.7 s.
2. **A commit runs the gate.** A committed `.githooks/pre-commit` running `pnpm check`
   (scripts are tracked; wire it with `git config core.hooksPath .githooks`, and record
   that one-liner in `README.md` §Getting started). `git commit --no-verify` stays the
   escape hatch for a WIP commit; the hook is a guardrail, not a lock.
3. **CI is the second guardrail, and a decision this ticket records.** Add
   `.github/workflows/check.yml` (`pnpm install --frozen-lockfile && pnpm check` on push
   and PR) unless the user prefers hook-only; if it is skipped, say so in the delivery
   note rather than leaving the repo looking CI-covered.

## Acceptance

- [ ] Add a failing assertion to any test file: `pnpm check` exits non-zero and names the
      failing test. Revert it and the gate is green again.
- [ ] With that same failing test, `git commit` is blocked by the hook; `git commit
      --no-verify` succeeds.
- [ ] A clean `pnpm check` prints the test summary (`Test Files 6 passed` or more).
- [ ] If the workflow is added: a pushed red commit shows a failed run; the workflow runs
      the same command as the hook, not a second variant of it.
- [ ] `README.md` names the hook wiring command, and `git config --get core.hooksPath`
      prints `.githooks` after following it.

## Out of scope

- Widening what the suite covers — that is ticket 03.
- Coverage thresholds, mutation testing, or a CI matrix across Node versions.
- Any change to what `vp check` itself lints or formats.

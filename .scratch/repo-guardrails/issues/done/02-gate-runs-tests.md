# 02 — The gate runs the suite, and a commit runs the gate

Status: done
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

- [x] Add a failing assertion to any test file: `pnpm check` exits non-zero and names the
      failing test. Revert it and the gate is green again.
- [x] With that same failing test, `git commit` is blocked by the hook; `git commit
      --no-verify` succeeds.
- [x] A clean `pnpm check` prints the test summary (`Test Files 6 passed` or more).
- [x] If the workflow is added: a pushed red commit shows a failed run; the workflow runs
      the same command as the hook, not a second variant of it. _(The pushed red run is the
      one part not verified — nothing was pushed; see the note.)_
- [x] `README.md` names the hook wiring command, and `git config --get core.hooksPath`
      prints `.githooks` after following it.

## Out of scope

- Widening what the suite covers — that is ticket 03.
- Coverage thresholds, mutation testing, or a CI matrix across Node versions.
- Any change to what `vp check` itself lints or formats.

## Delivery note

Commits `17358cf` (gate + hook + CI) → `3dfe2e8` (docs and CI dedupe) → `1f0182e`
(trigger revert). The user's answer to Build 3's open question was **add the CI
workflow**; hook-only was not chosen.

### What shipped

- `package.json` `check`:
  `vp run --filter @monoprojects/example-lib build && vp check && vp run --filter
  @monoprojects/tid-schema typecheck && … example-app … && … tid … && vp run --filter
  @monoprojects/ui check && vp test run`.
- `.githooks/pre-commit` — `#!/bin/sh`, `set -e`, `pnpm check`; mode `100755` in the index,
  so a fresh clone can run it. Wired on this checkout (`core.hooksPath = .githooks`).
- `.github/workflows/check.yml` — `push` + `pull_request`, `contents: read`, concurrency
  `check-${{ github.head_ref || github.ref_name }}` with `cancel-in-progress`,
  `timeout-minutes: 15`; checkout → pnpm (version from `packageManager`) → node 24 with the
  pnpm cache → `pnpm install --frozen-lockfile` → `pnpm check`.
- Docs: `README.md` §Getting started (the wiring one-liner, the `--no-verify` hatch, the CI
  pointer), `docs/vp.md` §5 (gate table + why the build leads), `.scratch/tid/spec.md` §1
  (the Tests row no longer says the gate skips the suite), and `AGENTS.md` §Gates.

### Acceptance — claim, then the probe

| Claim                                               | Probe and result                                                                                                                                                                                                            |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A failing test reddens the gate, and is named       | `Hello, Ada!` → `Hello, Grace!` in `packages/example-lib/src/index.test.ts`; `pnpm check` → `exit=1`, `FAIL packages/example-lib/src/index.test.ts > createGreeting > greets the provided name`; reverted, `git diff` empty |
| The hook blocks that commit; `--no-verify` does not | with the failure staged, `git commit` → `exit=1`, `Test Files 1 failed \| 5 passed (6)`, HEAD unmoved; `git commit --no-verify` → `exit=0` (probe commit removed with `reset --soft`)                                       |
| A clean gate prints the summary                     | `pnpm check` → `exit=0`, `pass: All 203 files are correctly formatted`, `Test Files 6 passed (6)`, `Tests 80 passed (80)`                                                                                                   |
| The hook runs the gate in real life                 | the three commits above were each gated by `.githooks/pre-commit`; its output is in the commit invocations                                                                                                                  |
| CI runs the same command                            | workflow parsed (`python3` + PyYAML): one job, five steps, last two `pnpm install --frozen-lockfile`, `pnpm check` — the hook's exact string                                                                                |
| Wiring documented and applied                       | `git config --get core.hooksPath` → `.githooks`; the one-liner is in `README.md` §Getting started                                                                                                                           |

**Not verified:** a pushed red commit producing a failed run. Nothing was pushed, so the
workflow has never executed.

### Review — two rounds, two axes, plus a re-read

1. **Standards + Spec on `17358cf`.** The deviation from Build 1 (the `example-lib` build
   leads the gate) was judged justified and disclosed: the package's exports point at
   `dist/`, so a literal append reddens the gate on every clean tree and on the first CI
   run. Real doc defects were found: the quick-reference block still described `pnpm check`
   as "vue-tsc + check:stories", `README.md` described `pnpm test` without its build, the
   gate table pinned "(80 tests)", the hook comment omitted the build, and the workflow
   fired both events on a PR branch. Fixed in `3dfe2e8`.
2. **Single pass on `3dfe2e8`.** The CI narrowing (`push: branches: [main]`) had falsified
   `README.md`'s "on every push and pull request" and dropped branch pushes with no PR.
   Reverted to the unfiltered triggers; the duplicate run is collapsed by the concurrency
   key instead (`1f0182e`, verified by parsing and reading, not by a pushed run).
3. **Converged:** the remaining items are judgement calls, recorded below and in ticket 06.

### Open, and conflicts on record

- **`AGENTS.md` §Gates is patched in the working tree but not committed.** The file carries
  another session's uncommitted Storybook-skills edit; committing it would fold that work
  into this ticket's commit. The §Gates paragraph (build → `vp check` → typechecks →
  stories → tests, plus hook and CI) lands with that session's commit.
- **Ticket 06** carries the two structural findings this ticket surfaced and did not fix:
  `vp run --filter`/`pnpm --filter` exit 0 when nothing matches (a renamed package silently
  drops a typecheck), and the hook gates the working tree rather than the index (partial
  staging commits unchecked work). It also records that the gate writes
  `packages/example-lib/dist/` on every commit.
- **Judgement calls left on record:** `check` re-spells `test`'s build instead of ending in
  `&& pnpm test`; the seven-step `&&` chain is dense; the gate's composition is transcribed
  in six places (hook comment, README, `docs/vp.md` ×2, AGENTS.md, the script itself);
  `docs/vp.md`'s gate table names `pnpm test`, which the gate never invokes; CI hardcodes
  Node 24 while this machine runs 26 and the root has no `engines`.

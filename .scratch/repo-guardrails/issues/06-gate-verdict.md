# 06 — The gate can be green about a tree nobody commits

Status: open — AGENTS.md gate paragraph
Type: task
Blocked by: none

_Source: ticket 02's review rounds (2026-12-06). Ticket 02 made `pnpm check` the one
command the hook and CI both run. Two holes sit underneath that guarantee, and one cost:

1. **A filter that matches nothing is a silent pass.** `vp run --filter
   @monoprojects/does-not-exist typecheck` prints `No packages matched the filter` and
   **exits 0**; `pnpm --filter … run typecheck` is silent too. Four of `check`'s five
   filter steps have no downstream step that would notice. Rename `@monoprojects/tid` and
   `pnpm check` stays green while `apps/tid` stops being typechecked — a gate that quietly
   tests less than it claims is worse than none, because it is trusted.
2. **The hook gates the checkout, not the commit.** `.githooks/pre-commit` runs `pnpm check`
   over the working tree. With `git add -p` (or one file staged out of two), the commit can
   contain work the gate never saw; `README.md` promises "a red gate blocks the commit".
3. **The gate mutates the tree it guards.** The `example-lib` build leads `check` and writes
   gitignored `packages/example-lib/dist/` on every commit — shared state between the hook,
   a developer's `pnpm test` and any second agent. Two gates in parallel race on it (it is
   why ticket 02's reviewers were told not to run the gate).

## Read first

`package.json` (`check`, `test`), `.githooks/pre-commit`, `.github/workflows/check.yml`,
`vite.config.ts` (`test.include`), `docs/vp.md` §5 (the two gates), and the `--filter`
behaviour of `vp run` and `pnpm --filter` on this version (`vp --version`, `pnpm --version`).

## Build

1. **Make a zero-match filter fail.** Either drop the filter token (one `vp run -r
   typecheck`-shaped step, so there is no name to get wrong) or add a check that asserts each
   filter resolved at least one package (a small `scripts/check.ts` iterating
   `pnpm-workspace.yaml`, or `pnpm ls --filter <name> --depth -1` fed into `grep -q .`).
   Prove it: rename a package in the manifest and the gate must go red, naming the step.
2. **Decide what the hook promises, and say it.** Either gate the index (`git stash push
   --keep-index --include-untracked` around the run, with the failure path unhooking the
   stash) or re-word `README.md` to "a red gate blocks a whole-file commit" and keep the
   simple hook. Do not leave the promise in one state and the behaviour in the other.
3. **Decide about `dist/`.** A per-run output directory (`vp pack --out-dir` keyed on pid or
   tmp) removes the race; if the race is acceptable, say so where `check` is documented.

## Acceptance

- [ ] A package renamed/manipulated in the manifest reddens `pnpm check` with the step named.
- [ ] The README sentence and the hook's actual guarantee agree, and a partial-staging probe
      (stage one of two changed files, with the staged half broken) does what the sentence says.
- [ ] Two `pnpm check` runs started together both finish green, or the docs state the cost.
- [ ] `pnpm check` stays under 30 s on a warm tree.

## Out of scope

- Coverage thresholds, mutation testing, a CI matrix.
- Changing what `vp check` itself lints or formats.

## Delivery note

The build is complete and gated. The one step left is the approval-gated `AGENTS.md`
sentence under **Open**.

### What shipped

- `package.json` — `check` and `test` run under `scripts/gate-lock.sh`; the gate's
  typechecks and story gate are `vp run -r` steps with no package name in them.
- `scripts/gate-lock.sh` — one `flock` on the git directory's `gate.lock`; a second run
  waits up to fifteen minutes, then exits 75.
- `scripts/assert-typechecks.mjs` — a package holding a `tsconfig.json` with no `typecheck`
  script reddens the gate in its first step.
- `.githooks/pre-commit` — refuses a commit that leaves part of the working tree out, and
  lists the files.
- `README.md`, `docs/vp.md` — the command, the recursion rule, the lock, the hook's refusal,
  and the one race left.
- Commits `30036bd`, `e1284cc`, `c94e253`, `bbe85a4`, `bc76c17`.

Build item 3 (the `dist/` race) is answered by the lock on `check` and `test` plus the
sentence in `docs/vp.md` naming what stays unlocked: `pnpm build` and a bare
`vp run -r build`, which is one race and costs a red gate that passes on the next run.
Locking the build itself deadlocks — the root's `build` script is `vp run -r build`, which
the workspace run invokes.

### Acceptance

- A package renamed/manipulated in the manifest reddens `pnpm check` with the step named —
  `apps/tid` renamed to `@monoprojects/tid-renamed` plus one broken SFC: the old step printed
  `No packages matched the filter: @monoprojects/tid` and exited 0, while `pnpm check`
  reddened `3/4 successful` naming `~/apps/tid$ vue-tsc`. The rename alone correctly stays
  green, because nothing shrank; deleting that package's `typecheck` script reddens the first
  step: `assert-typechecks: … has no \`typecheck\` script: - apps/tid`, exit 1.
- The README sentence and the hook's guarantee agree, and a partial-staging probe does what
  the sentence says — one of two changed files staged: `pre-commit: these files are not in
  this commit: docs/vp.md`, exit 1; `git commit -m x -- README.md` with `docs/vp.md` also
  modified: refused, same list; `git commit -am` with the tree staged into the commit:
  accepted, gate runs; whole tree staged by hand: accepted. All five commits above landed
  through this hook.
- Two `pnpm check` runs started together both finish green — both exit 0; suite start times
  22:13:25 and 22:13:38, the second waiting on the lock. `pnpm test` takes the same lock.
- `pnpm check` stays under 30 s on a warm tree — 12.6 s and 14.0 s on the final tree; 16.7 s
  on the tree before the change.

### Review

- Round 1 (gate, behaviour, two reviewers — Standards and Spec in parallel, over
  `e13cc9e..30036bd`): applied `test:steps` (`vp run -r build`), the README
  workspace-command list, the false "the story gate reads `dist/`" sentence, and the flock
  release wording. Declined, with reasons: repeating the dist rationale in three docs (each
  has to stand alone); the lock wrapper's argument list (it validates argv, not the step
  list); the `check:steps` naming (it holds the steps); CI's 15-minute timeout (one
  uncontended run, where exit 75 is unreachable but harmless).
- Round 2 (convergence over the fix diff): the real-index comparison added in `c94e253`
  refused every `git commit -a`; reverted in `bbe85a4`, with the reason written in the hook.
  Also fixed there: `docs/vp.md` called the build the first step, and the assertion printed
  "1 packages".
- Round 3 (convergence over `bbe85a4`): all three converged; two wording defects found — the
  refusal described as "unstaged or untracked" (false under `-a`) and a staged-excluded file
  labelled "untracked" — fixed in `bc76c17`, with the three probes re-run.
- Standing after the fixes: no open reviewer finding other than the `AGENTS.md` sentence.

### Open / conflicts on record

- Open — `AGENTS.md`'s "Gates" paragraph still reads `vue-tsc` per app, `check:stories`. The
  write is approval-gated and the gate refused it twice without a response, so the file is
  unchanged and this ticket stays open. Exact replacement for that paragraph:

  ```
  `pnpm check` is the gate: the workspace build (`vp run -r build`: every package's
  production build in dependency order, which also puts `@monoprojects/example-lib`'s `dist/`
  exports in place for the type-aware `tsc`), `vp check` (oxfmt + oxlint + type-aware `tsc`),
  a `typecheck` in every package that has one, every package's `check:stories`, then
  `vp test run`. Both of those are `vp run -r` steps, never a package filter: a `--filter`
  that matches nothing exits 0, so a renamed package would shrink the gate silently.
  `vp check` alone cannot read `.vue` files, so it is the fast loop, not the gate.
  `.githooks/pre-commit` runs the gate on every commit and refuses a commit that leaves part
  of the working tree out (wire it once with `git config core.hooksPath .githooks`), and
  `.github/workflows/check.yml` runs the same command on push and PR.
  ```

- Conflict: none — no signoff or redesign note in this tracker names ticket 06.
- Recorded: round 1's pathspec finding was reported as a hole; probing showed that `git diff`
  against the commit's own index was right and the real-index "fix" refused every
  `git commit -a`, so it was reverted (`bbe85a4`).

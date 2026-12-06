# 06 — The gate can be green about a tree nobody commits

Status: open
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

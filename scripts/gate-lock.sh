#!/bin/sh
# One gate at a time. The build step, `vp run -r build`, writes
# `packages/example-lib/dist/`, which the type-aware `tsc` and the suite read through that
# package's `exports` — so two runs on one tree tear each other's output and a clean tree
# comes back red. `flock` takes the lock in the kernel and releases it when the last
# process holding the descriptor exits, so a killed run leaves nothing to clean up.
#
# Usage: `sh scripts/gate-lock.sh check|test` runs the `check:steps` / `test:steps`
# script of the same name under the lock; those hold the commands, this only serializes
# them. `pnpm build` and a bare `vp run -r build` are deliberately not wrapped: the root's
# `build` script is itself `vp run -r build`, so locking it deadlocks on its own recursion.
# The lock file lives in the git directory, so each worktree gets its own.
set -eu

name=${1:-}
case $name in
check | test) ;;
*)
	echo "gate-lock.sh: expected 'check' or 'test', got '$name'" >&2
	exit 2
	;;
esac

gitdir=$(git rev-parse --absolute-git-dir)
lockfile=$gitdir/gate.lock

exec 9>"$lockfile"
if ! flock -w 900 -E 75 9; then
	echo "gate-lock.sh: another pnpm run has held $lockfile for 15 minutes; stop it, or remove the file if its holder is gone" >&2
	exit 75
fi

exec pnpm run --silent "$name:steps"

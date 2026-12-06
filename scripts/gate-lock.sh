#!/bin/sh
# One gate at a time. The first step, `vp run -r build`, writes
# `packages/example-lib/dist/`, which the type-aware `tsc`, the story gate and the suite
# all read through that package's `exports` — so two runs on one tree tear each other's
# output and a clean tree comes back red. `flock` holds the lock in the kernel and drops
# it when the holder exits, so a killed run leaves nothing to clean up.
#
# Usage: `sh scripts/gate-lock.sh check|test` runs the `check:steps` / `test:steps`
# script of the same name under the lock. The lock file lives in the git directory, so
# each worktree gets its own.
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
	echo "gate-lock.sh: another pnpm $name has held $lockfile for 15 minutes; stop it, or remove the file if its holder is gone" >&2
	exit 75
fi

exec pnpm run --silent "$name:steps"

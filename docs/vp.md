# Using bare `vp` in MonoProjects

`vite-plus` (`vp`) is the whole toolchain here: dev server, build, library pack,
formatter, linter, type check, tests, task runner, and the package-manager shim.
Bare `vp` covers everything that is workspace-wide; the commands that act on a
single package want that package named, and this file is the map for both.

Everything below was verified against the copy your shell actually runs
(`mise`-installed `vite-plus@1.8.0`), not against a one-off in a different
environment.

---

## 1. Which `vp` you are running

There are two copies on this machine:

| Copy        | Where                                                       | Used when                                  |
| ----------- | ----------------------------------------------------------- | ------------------------------------------ |
| Global      | `~/.local/share/mise/shims/vp` (mise `npm:vite-plus@1.8.0`) | you type `vp`                              |
| Repo-pinned | `node_modules/.bin/vp` (`vite-plus` devDependency)          | a npm script calls `vp`, or `vp exec vp …` |

The global CLI finds the repo's `vite.config.ts` and reads it (statically — it does
not execute it), so `defaultPackage` and every lint/fmt/pack default below apply to
bare commands too. To see what is actually wired up:

```sh
vp toolchain     # the version tree in use, and whether it is local or global
vp --help        # every built-in command
```

---

## 2. Five ways to invoke it

| Form                             | What it does                                                                          |
| -------------------------------- | ------------------------------------------------------------------------------------- |
| `vp <builtin>`                   | Vite+ built-in (`dev`, `build`, `check`, `lint`, `fmt`, `test`, `pack`, `preview`, …) |
| `vpr <script>`                   | runs the **npm script** of that name instead of the built-in                          |
| `vp run <task>`                  | task runner: `-r` all packages, `-F <filter>`, `-t` transitive deps, `-w` root        |
| `vp exec <cmd>`                  | runs a binary from the local `node_modules/.bin`                                      |
| `vp -C <dir> …` / `vp dev <dir>` | acts in another package without changing directory                                    |

The first two are easy to confuse, and the CLI tells you when you have crossed them:

```
note: You are running `vp check` as a Vite+ built-in command.
      If you meant to run the check npm script, use `vpr check` instead.
```

Built-in = the tool's own implementation. Script = whatever `package.json` says,
which here is often a chain (the full gate, for example).

---

## 3. What bare `vp` targets

There is deliberately **no `defaultPackage`** in the root `vite.config.ts`: the app you
want is not always the same one, so `vp` asks rather than guessing. Name the target
yourself.

| Command                              | Acts on                         | Notes                                                                   |
| ------------------------------------ | ------------------------------- | ----------------------------------------------------------------------- |
| `vp dev` / `build` / `preview`       | the package you name            | with no target: picker (TTY), or an error listing the packages (no TTY) |
| `vp dev apps/tid`                    | that app                        | positional root argument                                                |
| `vp -C apps/tid dev`                 | same, positional-free form      | what `pnpm dev` uses for the starter                                    |
| `vp check` / `lint` / `fmt` / `test` | whole workspace                 | no target needed                                                        |
| `vp run -r build`                    | every package, dependency order |                                                                         |
| `vp pack`                            | root `pack` config              | library builds — see §7, prefer pnpm                                    |
| `vp install`                         | whole workspace                 | package-manager commands live here too                                  |

Without a target, and without a terminal to pick from, `vp dev` fails with something you
can act on rather than hanging:

```
error: `vp dev` at the workspace root needs a target package.

  Packages in this workspace:
    @monoprojects/example-app  apps/example-app
    @monoprojects/tid          apps/tid
    @monoprojects/ui           packages/ui
    @monoprojects/example-lib  packages/example-lib
    @monoprojects/tid-schema   packages/tid-schema
    monoprojects               .

  Pass a directory:  vp -C apps/example-app dev
  Or run every package's dev script:  vp run -r dev
```

---

## 4. Everyday recipes

```sh
# the app under development
vp dev apps/tid                     # → http://127.0.0.1:4317
# raw `vp dev` is the unguarded path: it skips the preflight, `--port` really does
# move it, and a second real-data server writes the same `apps/tid/data/db.json`
# use `pnpm tid` / `pnpm tid:mock` whenever the unit may be holding 4317

# any other app, without changing directory
vp dev apps/example-app             # the Vue starter → http://localhost:5173
vp dev apps/example-app --port 5199 # explicit port wins over the app's own config
vp -C apps/example-app dev          # same thing via the positional-free form

# mock data (same app, different data directory)
pnpm tid:mock                       # TID_MODE=mock, data-mock/, :4318, MOCK DATA badge

# component package: vp dev launches Storybook for you
vp dev packages/ui                  # starts Storybook on :6006 (+ a note on :5173)
pnpm --filter @monoprojects/ui dev  # the same, via the npm script

# workspace-wide
vp run -r build                     # every package, dependency order (what `pnpm build` runs)
pnpm check                          # the full gate (see §5)
```

`apps/tid` pins its port with `strictPort`, so a taken port fails loudly instead of
silently moving. Real-data dev is 4317, the port `tid.service` owns; the fixture
pins 4318. Every other app lets Vite bump the port — if you see
`Port 5173 is in use, trying another one…`, something older is still running.

---

## 5. Two gates, and when to use which

|                                            | `vp check` | `pnpm check`    |
| ------------------------------------------ | ---------- | --------------- |
| tsconfig → `typecheck` assertion           | ❌         | ✅ (first step) |
| workspace build (`vp run -r build`)        | ❌         | ✅              |
| oxfmt formatting                           | ✅         | ✅ (`vp check`) |
| oxlint + type-aware `tsc`                  | ✅         | ✅              |
| `typecheck` in every package that has one  | ❌         | ✅              |
| `check:stories` (every export has a story) | ❌         | ✅              |
| `pnpm test` / `vp test run` (the suite)    | ❌         | ✅              |

`vp check` is the fast loop: it cannot read SFCs, so it will not catch a Vue typing
error. `pnpm check` is the gate that has to pass before you call work done — it asserts
that every package with a `tsconfig.json` declares a `typecheck`
(`scripts/assert-typechecks.mjs`), then runs the workspace build (`vp run -r build`),
`vp check`, a `typecheck` for every package that has one, every package's `check:stories`,
and finally the suite (`vp test run`).

Every step names a script or a workspace-wide run, never a package. `vp run --filter <name>`
and `pnpm --filter <name> run` both print "No packages matched" and **exit 0**, so one
renamed package would shrink the gate without reddening it. `vp run -r <script>` runs the
script wherever it exists, in dependency order, and fails when it exists nowhere
(`error: Task "<script>" not found`); a script that survives in one package but not another
is what the tsconfig assertion above catches.

The gate is serialized, and so is `pnpm test`. The workspace build writes
`packages/example-lib/dist/`, which the type-aware `tsc` and the suite read through that
package's `exports`, so two runs on one tree tear each other's output and a clean tree comes
back red. `pnpm check` and `pnpm test` take a `flock` on the git directory's `gate.lock`
through `scripts/gate-lock.sh`; a second run waits up to fifteen minutes for the first, and
a run that waits longer exits 75 instead of racing. The lock file needs no ignore entry — it
lives in `.git/` — and each worktree gets its own. The build alone is not locked: the root's
`build` script is itself `vp run -r build`, so wrapping it deadlocks on its own recursion.
A bare `vp run -r build` or `pnpm build` beside a running gate is therefore the one race
left, and the cost is a red gate that passes on the next run.

At commit time `.githooks/pre-commit` runs `pnpm check` and refuses a commit that leaves part
of the working tree out — a changed file it does not include, or an untracked one: the gate
read the tree, and the committed half can depend on the half left out.

The workspace build runs before `vp check`, the typechecks and the suite because two parts
of the gate resolve
`@monoprojects/example-lib` through its `exports`, which points at `dist/`: the type-aware
`tsc` inside `vp check` (a clean tree reports `TS2307: Cannot find module
'@monoprojects/example-lib'`) and `packages/example-lib/src/index.test.ts`; on a tree with
no `dist/`, bare `vp test run` fails the same way. Having it in the gate also closes a hole
the typecheck leaves open: for example a broken `vite.config.ts`, or an import that
`vite/client` types but `vite build` cannot resolve, reddens the gate. `pnpm test` is the
library build followed by `vp test run`, for running the suite on its own.

Same pattern elsewhere: `vp fmt` / `vp lint` / `vp test` are the built-ins;
`vpr fmt`, `vpr lint`, `vpr test` run the repo's scripts.

---

## 6. Ports in this repo

| Port | What                                                            | Started by                                                   |
| ---- | --------------------------------------------------------------- | ------------------------------------------------------------ |
| 4317 | `tid.service` (boot unit), `apps/tid` real-data dev and `start` | systemd, `pnpm tid`, `pnpm --filter @monoprojects/tid start` |
| 4318 | `apps/tid` fixture                                              | `pnpm tid:mock`                                              |
| 5173 | `apps/example-app` dev                                          | `vp dev apps/example-app`, `pnpm dev`                        |
| 6006 | Storybook (`packages/ui`)                                       | `pnpm --filter @monoprojects/ui dev`                         |

Find who is holding a port before blaming the config:

```sh
ss -ltnp | grep -E ':(4317|4318|5173|6006)\b'
```

4317 belongs to the boot unit, real-data dev and the production entry; 4318 belongs to
the fixture. Do not kill a port by its number: 4317 is a live app, and clearing it that
way takes the unit down with the leftover server. The `tid` entry points refuse instead
of killing:

- `pnpm tid` with the unit running names its pid and exits;
  `systemctl --user stop tid` is how 4317 is freed for real-data dev. Real-data
  dev is pinned to 4317 and ignores `PORT`.
- `pnpm --filter @monoprojects/tid start` (the unit's own entry) serves 4317 and only
  4317: a `PORT` that asks for another port is reported and ignored, a blank or invalid
  one exits, and a taken 4317 exits with the one-writer rule and the command that names
  the holder.
- `pnpm tid:mock` with another fixture run live names that pid and exits; stop
  that pid, or give this run another port (`PORT=4319 pnpm tid:mock`). `PORT`
  moves the fixture only.

Kill by pid, not by port: `vp dev` runs the server in a child process, so killing the
`vp` wrapper alone can leave the port held. And never `pkill -f <path>` — the pattern
matches the shell's own command line.

---

## 7. The one thing bare `vp` cannot do: `pack` with type declarations

```
$ vp pack                       # inside packages/tid-schema
error: TypeScript is not installed. Please install the `typescript` package
       (v7.0 is not yet supported), or enable `isolatedDeclarations` …
```

The globally installed `vite-plus` resolves `typescript` from its own install tree,
not from the workspace, so it cannot emit `.d.ts` even though the repo has
TypeScript. Installing a global `typescript` does not help either.

Use the repo-pinned copy — either through the global CLI:

```sh
vp exec vp pack                 # from inside a package — runs node_modules/.bin/vp
```

or through pnpm, which is what the scripts already do:

```sh
pnpm --filter @monoprojects/tid-schema build
pnpm build                      # every package, in dependency order
```

---

## 8. Troubleshooting

| Symptom                                                                                                                 | Cause / fix                                                                                                                                                                                                                |
| ----------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Interactive package list instead of a dev server                                                                        | Expected: there is no `defaultPackage`, so `vp` asks. Pick one, or pass a path (`vp dev apps/tid`)                                                                                                                         |
| `vp dev packages/ui` serves a page instead of Storybook                                                                 | It does not: the dev server launches Storybook on :6006 and serves a note pointing there. If Storybook is missing, check that port 6006 is free and `pnpm install` has run                                                 |
| `Port 5173 is in use, trying another one…`                                                                              | An older dev server is alive — stop the pid `ss` prints (§6)                                                                                                                                                               |
| `tid: port 4317 belongs to tid.service` (from `pnpm tid`)                                                               | Expected while the boot unit runs: real-data dev needs that port, so stop the unit with `systemctl --user stop tid`, or use the fixture on 4318. A raw `vp dev apps/tid` hits Vite's `Port 4317 is already in use` instead |
| `tid: PORT is set but empty` / `tid: PORT must be a TCP port number` / `tid: port 4317 is already taken` (from `start`) | The production entry serves 4317 and nothing else: unset or fix the bad `PORT`, or free 4317. `ss -ltnp \| grep :4317` names the holder; stop that pid or the unit, never the port — 4317 is a live app                    |
| `tid (mock): port 4318 is already held by pid N`                                                                        | Another `pnpm tid:mock` is live. Stop that pid, or pick a free port: `PORT=<free port> pnpm tid:mock`. Nothing was killed                                                                                                  |
| `Can't resolve 'tailwindcss' in apps/<app>/src`                                                                         | The app imports Tailwind in CSS but does not declare `tailwindcss`; it is not the plugin's job to expose its own copy                                                                                                      |
| `vp: command not found` / `pnpm: command not found`                                                                     | Your shell finds tools through mise: `mise use -g npm:vite-plus@1.8.0`, `mise use -g npm:pnpm@12.15.0`                                                                                                                     |
| `Re-optimizing dependencies because vite config has changed`                                                            | Harmless, one-time after a config or dependency change; `vp dev --force` to force it                                                                                                                                       |
| `pnpm` complains about the version on every script                                                                      | `packageManager` in the root `package.json` is `pnpm@<version>`; the shimmed pnpm must match it                                                                                                                            |

---

## 9. If you ever want a default package

The repo leaves `defaultPackage` out on purpose. If one app becomes the thing you start
every day, it is a one-key change — values must be plain string literals relative to the
config file, because `vp` reads the file without executing it (a variable or computed
path silently does nothing):

```ts
defaultPackage: {
  dev: "apps/tid",     // vp dev now starts tid, no picker
  build: "apps/tid",
  preview: "apps/tid",
},
```

Unset keys keep falling through to the picker, and commands run _inside_ a package with
its own `vite.config.ts` are unaffected — which is why `vp build` in `apps/example-app`
always builds that app.

---

## 10. Quick reference

```sh
vp dev apps/tid               # tid               :4317
pnpm tid:mock                 # tid fixture       :4318
vp dev apps/example-app       # starter           :5173
vp build apps/tid             # that app → dist/
vp run -r build               # every package
vp check                      # fast gate
pnpm check                    # full gate (workspace build, typechecks, stories, tests)
vp fmt --check                # formatting only, no writes
vp test                       # vitest, workspace-wide
vp exec vp pack               # library build with .d.ts, repo-pinned vp
vp toolchain                  # what is actually installed
vp --help                     # the full command list
```

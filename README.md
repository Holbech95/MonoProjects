# MonoProjects

MonoProjects is a personal monorepo for runnable apps, reusable packages, prototypes, and ideas. It uses pnpm workspaces and Vite+ for a shared JavaScript toolchain, with Vue 3 as the primary app framework.

## Repository layout

- `apps/` — runnable workspace applications. Each app owns its framework-specific Vite config.
- `packages/` — reusable workspace packages, imported by package name and public entry point.
- `vite.config.ts` — root Vite+ lint, type-aware checks, tests, and package-build defaults.

## Getting started

Use Node.js `^22.18.0 || ^24.11.0 || >=26.0.0` and pnpm. Then run:

```sh
pnpm install
git config core.hooksPath .githooks
pnpm tid
```

The second line is the one-off that wires the committed pre-commit hook: from then on
`git commit` runs `pnpm check` over the working tree. A red gate blocks the commit, and so
does a commit that leaves part of that tree out — a changed file it does not include, or an
untracked one — because the committed half can depend on the half left out. `git commit
--no-verify` skips it for a WIP commit. The same command runs in CI
(`.github/workflows/check.yml`) on every push and pull request.

## Bare `vp` at the root

`vite-plus` is installed globally (via mise), so `vp` runs from the repo root. There is
deliberately no `defaultPackage`: commands that act on one package ask which, so name it
instead of guessing.

| Command                                    | Acts on                                             |
| ------------------------------------------ | --------------------------------------------------- |
| `vp dev apps/tid`                          | that app (`vp -C apps/tid dev` is the same thing)   |
| `vp check`, `vp lint`, `vp fmt`, `vp test` | the whole workspace — no target needed              |
| `vp run -r build`                          | every package, in dependency order                  |
| `vpr <script>`                             | the npm script of that name instead of the built-in |

Bare `vp dev` / `build` / `preview` still work — they show a picker in a terminal, and
print the package list with the two ways to name one when there is no TTY.

`vp check` is the fast gate (format + lint + `tsc`); `pnpm check` is the full one, adding
the workspace build (`vp run -r build`), a `typecheck` in every package that has one, every
package's `check:stories`, and the test suite. Its steps are recursive, never filtered by
package name: a `--filter` that matches nothing exits 0, so one renamed package would
quietly shrink the gate. Library builds with type
declarations must use `pnpm build` or `vp exec vp pack` — the global `vite-plus` cannot
resolve the workspace's `typescript`.

Full guide, including ports, the `pack` limitation and troubleshooting:
**[`docs/vp.md`](docs/vp.md)**.

## Workspace commands

- `pnpm dev` starts `apps/example-app`.
- `pnpm tid` starts `apps/tid` (time registration) on http://127.0.0.1:4317 — real data, on the port the boot unit `tid.service` owns, so with the unit running it names the unit and exits.
- `pnpm tid:mock`, `pnpm tid:mock:seed`, `pnpm tid:mock:reset` run the same app against deterministic fixtures in `apps/tid/data-mock/`; the fixture serves on http://127.0.0.1:4318 and runs beside the unit.
- `pnpm build` builds packages in workspace dependency order.
- `pnpm test` builds the workspace (`vp run -r build`, which puts `example-lib`'s `dist/`
  in place for its `exports`) and then runs Vitest through Vite+ (`vp test run`); test APIs
  are imported from `vite-plus/test`.
- `pnpm lint` runs root Oxlint checks.
- `pnpm check` runs the workspace build (`vp run -r build`, every package's build in
  dependency order), `vp check` (format, lint, type-aware `tsc`), a `typecheck` in every
  package that has a tsconfig, every package's `check:stories`, then `vp test run`. A
  package with a tsconfig but no `typecheck` script reddens the gate before it starts.

Use `pnpm --filter <workspace-name> <command>` to target a package. The Vue starter includes Vue Router, Pinia, Tailwind CSS, and Reka UI, an accessible unstyled component primitive library. Reusable components live in `packages/ui` and are documented with Storybook, where the toolbar switches palette and light/dark.

## Building UI: use the Storybook skills

Storybook 11 ships official **skills** — short instruction files the agent loads before it
touches UI — and this repo's rule is that UI work goes through them. A component that
already exists is reused, a component that changes gets a story, and the change is looked
at in Storybook instead of in a diff.

Installing them is a one-off, from `packages/ui` (that is where `.storybook/` lives):

```sh
pnpm --filter @monoprojects/ui exec storybook automigrate skills
```

It writes the skills to `.claude/skills/` and `.agents/skills/`, a `skills-lock.json`, and
a `## Storybook` section into `AGENTS.md` (creating the file if the repo has none).
Commit all of it: the skills are pinned to the Storybook version, so everyone — human or
agent — gets the same instructions. Vue 3 (`vue3-vite`) is a supported renderer.

For any change to how the UI looks, in this order and **before** editing a file:

| Skill             | What it means here                                                                                                                              |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `/component-docs` | look up the component you are about to use or change, with its props — `packages/ui` already exports 17 primitives, so a new one needs a reason |
| `/write-stories`  | a story beside the component in `src/components/<Name>.stories.ts`, with the `Usage` note this package expects                                  |
| `/test-stories`   | runs the stories as tests with accessibility checks — needs `@storybook/addon-vitest`, which is not installed yet                               |
| `/ui-review`      | groups the stories a change touches so you can see the result in Storybook                                                                      |

Two rules the skills do not replace, because they are enforced in code:

1. Every export in `packages/ui/src/index.ts` needs a `.stories.ts` sibling —
   `pnpm --filter @monoprojects/ui check:stories` fails the build otherwise, and it runs
   inside `pnpm check`.
2. Components use design tokens only, and every story has to be correct in both modes and
   both palettes — a story is a theming test, not decoration.

The same workflow is written into [`AGENTS.md`](AGENTS.md), which is what coding agents load
before they start: it carries Storybook's own marked section (so `storybook upgrade` can
update it) plus the repo-specific parts — where stories live, the `check:stories` gate, and
the fact that `/test-stories` needs `@storybook/addon-vitest`, which is not installed yet.

## Adding a project

1. Add its folder under `apps/` or `packages/` and a `package.json` with a unique workspace name.
2. Add project-specific dependencies and scripts to that package manifest.
3. Add a README explaining purpose, public entry points (for packages), and usage.
4. Declare internal dependencies with the `workspace:` protocol.
5. Run `pnpm install`, then the relevant root checks and builds.

## License

Where applicable, packages include their own license files. If the repository gains a top-level license, it will be noted here.

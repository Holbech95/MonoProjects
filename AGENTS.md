# MonoProjects — agent instructions

A pnpm workspace driven by `vite-plus` (`vp`). Vue 3 apps under `apps/`, shared packages
under `packages/`. The one real product so far is `apps/tid` (local time registration).

| Where             | What                                                              |
| ----------------- | ----------------------------------------------------------------- |
| `README.md`       | commands, layout, the bare-`vp` rule, how to build UI             |
| `docs/vp.md`      | full `vp` guide: targets vs picker, ports, gates, troubleshooting |
| `.scratch/tid/`   | the `tid` spec and its numbered tickets — implement them in order |
| `.agents/skills/` | shared skills; load the one that fits before you start            |

## Gates

`pnpm check` is the gate: the workspace build (`vp run -r build`: every package's
production build in dependency order, which also puts `@monoprojects/example-lib`'s `dist/`
exports in place for the type-aware `tsc`), `vp check` (oxfmt + oxlint + type-aware `tsc`),
`vue-tsc` per app, `check:stories`, then `vp test run`. `vp check` alone cannot read `.vue`
files, so it is the fast loop, not the gate. `.githooks/pre-commit` runs the gate on every
commit (wire it once with `git config core.hooksPath .githooks`), and
`.github/workflows/check.yml` runs the same command on push and PR.

Library builds that emit `.d.ts` must go through pnpm (`pnpm build`,
`pnpm --filter <pkg> build`) or `vp exec vp pack` — the globally installed `vp pack`
cannot resolve the workspace's `typescript`.

`apps/tid/data/` and `apps/tid/data-mock/` hold real hours and fixtures. They are
gitignored, and the server refuses to start if git would track them: never commit them,
never print their contents into a chat or a log.

## Storybook UI workflow — use the skills

The Storybook 11 skills are installed in this repo (`.agents/skills/<name>/SKILL.md`,
mirrored to `.claude/skills/` and tracked by `skills-lock.json`). Hermes does not index a
repo's `.agents/skills`, so reach them by opening the file — not as a `/` command. Read
each one at its step, for every change to how the UI looks (you create, change or delete a
component, story, style, theme or design token):

| Step | Open                                     | When                                                                                                   |
| ---- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| 1    | `.agents/skills/component-docs/SKILL.md` | before you edit any file — look up the components to reuse, with their props and usage examples        |
| 2    | `.agents/skills/write-stories/SKILL.md`  | every component you create or change gets stories, written for this Storybook version and this project |
| 3    | `.agents/skills/ui-review/SKILL.md`      | after a change the user can see — then tell the user: "Use /ui-review to see the changed components"   |

Story testing (`npx storybook tools test run`) is the step this repo cannot run yet: it
needs `@storybook/addon-vitest`, which is not installed. Do not claim a story-test run
that did not happen; `check:stories` is the story gate that does run.

### What that means in this repo

- **Refresh the skills after a Storybook upgrade**: `pnpm --filter @monoprojects/ui exec
  storybook automigrate skills --yes`. Storybook lives in `packages/ui`, and Vue 3
  (`vue3-vite`) is a supported renderer.
- **Reusable UI is authored in `packages/ui`** and imported by name. A component that takes
  props and emits events belongs in the package, never copied into an app; anything that
  reads a store, computes a month, or knows about a `Database` stays in the app.
- **Stories sit beside the component**: `packages/ui/src/components/<Name>.stories.ts`, with
  autodocs, a `Usage` note (when to reach for it, when not to), a control per prop, and a
  default plus a variants story.
- **The story gate is code, not advice**: every export in `packages/ui/src/index.ts` needs a
  `.stories.ts` sibling, or `pnpm --filter @monoprojects/ui check:stories` fails — and that
  runs inside `pnpm check`.
- **Tokens only.** Components use the custom properties in `packages/ui/src/styles/tokens.css`;
  a hardcoded colour is a bug. Every story has to be correct in both `data-mode` values
  (`light`, `dark`, and `system` following the OS) and both palettes.
- **Storybook is the only thing that renders the package.** `vp dev packages/ui` launches it
  on :6006; a library has no dev app of its own.
- **Step 3 needs `@storybook/addon-vitest`**, which this repo does not have yet: `/ui-review`
  works today, `/test-stories` does not. Do not claim a test run that did not happen.

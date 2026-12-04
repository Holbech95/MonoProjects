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

`pnpm check` is the gate: `vp check` (oxfmt + oxlint + type-aware `tsc`), then `vue-tsc`
per app, then `check:stories`. `vp check` alone cannot read `.vue` files, so it is the
fast loop, not the gate. Keep `pnpm build` green.

Library builds that emit `.d.ts` must go through pnpm (`pnpm build`,
`pnpm --filter <pkg> build`) or `vp exec vp pack` — the globally installed `vp pack`
cannot resolve the workspace's `typescript`.

`apps/tid/data/` and `apps/tid/data-mock/` hold real hours and fixtures. They are
gitignored, and the server refuses to start if git would track them: never commit them,
never print their contents into a chat or a log.

## Storybook UI workflow — use the skills

<!-- BEGIN:storybook-skills -->
<!-- Storybook updates this section on upgrade.
Remove both markers to keep your own edits.
-->

## Storybook

For every change to how the UI looks (you create, change, or delete a component, story, style, theme, or design token), follow these steps in order.
First invoke the Storybook skills of steps 1 and 2, before you edit any file.
Then follow each skill at its step.

1. `/component-docs`: look up the components to reuse, with their props and usage examples, before you edit any file.
2. `/write-stories`: every component you create or change gets stories, written with the current best practices for this Storybook version and this project.
3. To test stories in the CLI run:

   ```sh
   npx storybook tools test run [files...]
   # every story, or these story files
   npx storybook tools test run --changed # the stories your changes affect
   ```

4. ALWAYS inform the user about the `/ui-review` skill after a change the user can see: "Use the /ui-review skill to see the changed components in Storybook"

<!-- END:storybook-skills -->

### What that means in this repo

- **Install once** before the skills exist: `pnpm --filter @monoprojects/ui exec storybook
  automigrate skills`. Storybook lives in `packages/ui`, and Vue 3 (`vue3-vite`) is a
  supported renderer.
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

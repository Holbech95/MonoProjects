# `@monoprojects/ui`

Interface primitives shared by every app in the workspace. Props in, events out:
no stores, no `fetch`, no router, no domain types. Anything that knows about a
`Database` belongs in the app.

Consumed as source (`exports` → `src/index.ts`). Consumers must let Tailwind see
the classes:

```css
@import "tailwindcss";
@import "@monoprojects/ui/styles/tokens.css";

@source "../../../packages/ui/src";
```

## Primitives

`Badge` · `Button` · `Card` · `Checkbox` · `Dialog` · `EmptyState` · `Field` ·
`IconButton` · `NumberInput` · `Select` · `Table` · `TableCell` · `TableHeader` ·
`TableRow` · `Tabs` · `TextInput` · `TimeInput`

Reka UI supplies Select, Checkbox, Tabs and Dialog; the rest are semantic HTML
with Tailwind classes. Every class is built from a design token — a hardcoded
colour in this package is a bug.

## Theming

`src/styles/tokens.css` defines eleven custom properties per palette, resolved
from two attributes on `<html>`:

| Attribute      | Values                    |
| -------------- | ------------------------- |
| `data-palette` | `default`, `sand`         |
| `data-mode`    | `light`, `dark`, `system` |

Apps own the switch (a persisted `localStorage` value applied by an inline
script before first paint); Storybook owns the review.

## Storybook

Storybook is this package's front door: every export ships a sibling
`*.stories.ts` with autodocs, a `Usage` note, a control per prop, and the toolbar
switches palette and mode so both are reviewed rather than assumed.

```sh
pnpm --filter @monoprojects/ui dev                # same as storybook, on http://127.0.0.1:6006
pnpm --filter @monoprojects/ui storybook          # http://127.0.0.1:6006
pnpm --filter @monoprojects/ui build-storybook
pnpm --filter @monoprojects/ui check:stories      # fails when an export has no story
pnpm --filter @monoprojects/ui check              # check:stories + typecheck
```

There is no single-page app to build here: the package ships source, so `vp build` only
produces the library bundle. `vp dev` in this directory launches Storybook (the dev server
exists to start it, and serves a note explaining that on its own port).

`check:stories` walks `src/index.ts`, so the rule holds for what the package
actually exports. It runs as part of the root `pnpm check`, which means a
primitive without a story fails the build.

### Build UI through the Storybook skills

Storybook's official skills are the workflow for anything that changes how the UI looks.
Install once from this directory:

```sh
pnpm --filter @monoprojects/ui exec storybook automigrate skills
```

Then, before editing a file: `/component-docs` (find the primitive and its props — this
package already exports 17, so a new one needs a reason), `/write-stories` (a story beside
the component, with the `Usage` note), `/ui-review` (look at the result). `/test-stories`
needs `@storybook/addon-vitest`, which is not installed yet.

`check:stories` enforces the story half of that rule; the review and the two-mode check
are what it cannot enforce.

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
pnpm dev
```

## Workspace commands

- `pnpm dev` starts `apps/example-app`.
- `pnpm build` builds packages in workspace dependency order.
- `pnpm test` runs Vitest through Vite+ (`vp test`); test APIs are imported from `vite-plus/test`.
- `pnpm lint` runs root Oxlint checks.
- `pnpm check` runs Vite+ lint, formatting, and type-aware checks.

Use `pnpm --filter <workspace-name> <command>` to target a package. The Vue starter includes Vue Router, Pinia, Tailwind CSS, and Reka UI, an accessible unstyled component primitive library. Reusable components live in `packages/ui` and are documented with Storybook, where the toolbar switches palette and light/dark.

## Adding a project

1. Add its folder under `apps/` or `packages/` and a `package.json` with a unique workspace name.
2. Add project-specific dependencies and scripts to that package manifest.
3. Add a README explaining purpose, public entry points (for packages), and usage.
4. Declare internal dependencies with the `workspace:` protocol.
5. Run `pnpm install`, then the relevant root checks and builds.

## License

Where applicable, packages include their own license files. If the repository gains a top-level license, it will be noted here.

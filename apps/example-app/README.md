# example-app

A Vue 3 + TypeScript single-page application starter for this monorepo. It uses Vue Router, Pinia, Tailwind CSS, Reka UI's unstyled accessible primitives, and the shared `@monoprojects/example-lib` package.

## Commands

From the repository root:

- `pnpm dev` starts the app at `apps/example-app`.
- `pnpm build` builds the workspace packages in dependency order.
- `pnpm --filter @monoprojects/example-app build` builds only this app.
- `pnpm test` runs the shared package's Vitest tests through Vite+.
- `pnpm lint` runs the root Vite+ lint checks.

The Vite+ `vp test` command runs Vitest; import test APIs from `vite-plus/test`. Do not add a separate `vitest` dependency.

# example-lib

A framework-independent TypeScript package shared by apps in this workspace. Its public entry point exports the `Greeting` type and `createGreeting` utility.

## Usage

Declare `@monoprojects/example-lib` as a workspace dependency, then import from its package root:

```ts
import { createGreeting, type Greeting } from "@monoprojects/example-lib";

const greeting: Greeting = createGreeting("Ada");
```

Keep consumers on the public package entry point rather than importing source internals. Run its behavior tests from the repository root with `pnpm test`; tests import from `vite-plus/test`, which is included with Vite+ (no separate Vitest install).

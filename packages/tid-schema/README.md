# `@monoprojects/tid-schema`

Types, zod schemas and the empty-database factory for the `tid` app.

Consumed as source — `exports` points at `src/index.ts`, so Vite and `vue-tsc`
read the TypeScript directly and the `build` script only exists so the root
`pnpm build` can walk the workspace.

```ts
import { createEmptyDatabase, databaseSchema, parseDatabase } from "@monoprojects/tid-schema";

const db = createEmptyDatabase(); // defaults: norms, break rule, three offices
parseDatabase(db); // throws ZodError on drift
```

| File          | Contents                                                                 |
| ------------- | ------------------------------------------------------------------------ |
| `types.ts`    | Every interface from spec §3, verbatim                                   |
| `schemas.ts`  | Zod mirrors; `databaseSchema`, `parseDatabase`, compile-time drift check |
| `defaults.ts` | `createEmptyDatabase(now?)`                                              |

The schema output is checked against `Database` at compile time
(`DatabaseDriftCheck`), so a field added to one and not the other fails
`pnpm --filter @monoprojects/tid-schema typecheck` instead of surfacing at
runtime.

```sh
pnpm --filter @monoprojects/tid-schema typecheck
pnpm --filter @monoprojects/tid-schema build
```

/**
 * Lets plain `tsc`-based tooling (oxlint's type-aware pass, editors without the
 * Vue language service) resolve `.vue` imports. `vue-tsc` reads the real SFCs
 * and is what `pnpm typecheck` uses, so this shim never widens a real type —
 * props stay `Record<string, unknown>` only for tools that cannot parse SFCs.
 */
declare module "*.vue" {
  import type { DefineComponent } from "vue";

  const component: DefineComponent<Record<string, unknown>>;
  export default component;
}

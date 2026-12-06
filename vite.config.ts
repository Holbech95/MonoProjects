import { defineConfig } from "vite-plus";

const generated = [
  ".agents/**",
  "node_modules/**",
  "**/dist/**",
  "**/storybook-static/**",
  "apps/tid/data/**",
  "apps/tid/data-mock/**",
];

export default defineConfig({
  // No `defaultPackage`: bare `vp dev` / `build` / `preview` at the root open the
  // package picker on purpose — the app you want is not always the same one.
  // Point a single run somewhere with `vp dev apps/<app>` or `vp -C apps/<app> …`.
  fmt: {
    ignorePatterns: generated,
  },
  lint: {
    ignorePatterns: generated,
    plugins: ["typescript"],
    overrides: [
      {
        files: ["**/*.vue"],
        plugins: ["vue"],
      },
    ],
    options: {
      typeAware: true,
      typeCheck: true,
    },
  },
  test: {
    include: ["packages/**/*.test.ts", "apps/**/*.test.ts"],
  },
  pack: {
    entry: ["src/index.ts"],
    dts: true,
    format: ["esm"],
    outDir: "dist",
  },
});

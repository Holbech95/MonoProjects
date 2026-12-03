import { defineConfig } from "vite-plus";

export default defineConfig({
  fmt: {
    ignorePatterns: [".agents/**", "node_modules/**", "**/dist/**"],
  },
  lint: {
    ignorePatterns: [".agents/**", "node_modules/**", "**/dist/**"],
    plugins: ["typescript"],
    overrides: [
      {
        files: ["apps/example-app/**/*.vue"],
        plugins: ["vue"],
      },
    ],
    options: {
      typeAware: true,
      typeCheck: true,
    },
  },
  test: {
    include: ["packages/**/*.test.ts"],
  },
  pack: {
    entry: ["src/index.ts"],
    dts: true,
    format: ["esm"],
    outDir: "dist",
  },
});

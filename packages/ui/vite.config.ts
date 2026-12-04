import { spawn, type ChildProcess } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createConnection } from "node:net";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import vue from "@vitejs/plugin-vue";
import { defineConfig, type Plugin } from "vite-plus";

const packageRoot = dirname(fileURLToPath(import.meta.url));
// Overridable so a second instance (or a probe) does not have to fight for 6006.
const STORYBOOK_PORT = Number(process.env.UI_STORYBOOK_PORT ?? 6006);

/** True when something already accepts TCP connections on the port. */
function isListening(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = createConnection({ host: "127.0.0.1", port });
    const settle = (listening: boolean) => {
      socket.destroy();
      resolve(listening);
    };

    socket.setTimeout(300);
    socket.once("connect", () => settle(true));
    socket.once("timeout", () => settle(false));
    socket.once("error", () => settle(false));
  });
}

/**
 * `vp dev` here is Vite's own dev server, and this package has no app to serve —
 * Storybook is the only thing that renders it. So the dev server launches
 * Storybook: same command shape you already type, and the real gallery is on
 * :6006. Reuses an instance that is already running instead of fighting for the
 * port, and takes its child down with the server.
 */
function storybookOnServe(): Plugin {
  let child: ChildProcess | undefined;

  return {
    name: "ui-storybook-on-serve",
    apply: "serve",
    async configureServer(server) {
      if (await isListening(STORYBOOK_PORT)) {
        server.config.logger.info(
          `ui: reusing the Storybook already listening on http://localhost:${STORYBOOK_PORT}`,
        );
        return;
      }

      const require = createRequire(import.meta.url);
      const manifestPath = require.resolve("storybook/package.json");
      const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as {
        bin: string | Record<string, string>;
      };
      const bin = typeof manifest.bin === "string" ? manifest.bin : manifest.bin.storybook;

      child = spawn(
        process.execPath,
        [join(dirname(manifestPath), bin), "dev", "--port", String(STORYBOOK_PORT)],
        { cwd: packageRoot, stdio: "inherit" },
      );

      server.config.logger.info(
        `ui: Storybook starting on http://localhost:${STORYBOOK_PORT} (this dev server only launches it)`,
      );

      const shutdown = () => {
        child?.kill();
        child = undefined;
      };

      server.httpServer?.once("close", shutdown);
      process.once("exit", shutdown);
      process.once("SIGINT", shutdown);
      process.once("SIGTERM", shutdown);
    },
  };
}

export default defineConfig({
  plugins: [vue(), storybookOnServe()],
  // The package is consumed as source (`exports` points at `src/index.ts`);
  // this build exists so `pnpm build` can walk the workspace in one go.
  build: {
    lib: {
      entry: "src/index.ts",
      formats: ["es"],
      fileName: "index",
    },
    rollupOptions: {
      external: ["vue", "reka-ui"],
    },
    outDir: "dist",
    emptyOutDir: true,
  },
});

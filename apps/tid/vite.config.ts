import tailwindcss from "@tailwindcss/vite";
import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vite-plus";

import { tidApi } from "./server/dev-plugin.ts";
import { FIXTURE_PORT, resolvePort, UNIT_PORT } from "./scripts/ports.ts";

// Real-data dev is pinned to 4317, the port `tid.service` owns: moving it would let a
// second writer run beside the unit on the same `apps/tid/data/db.json`. Only the
// fixture may take another port, and `PORT` still wins there.
const fixture = process.env.TID_MODE === "mock";
const port = fixture ? resolvePort(process.env.PORT, FIXTURE_PORT) : UNIT_PORT;

export default defineConfig({
  plugins: [vue(), tailwindcss(), tidApi()],
  server: {
    host: "127.0.0.1",
    port,
    strictPort: true,
  },
  preview: {
    host: "127.0.0.1",
    port,
    strictPort: true,
  },
});

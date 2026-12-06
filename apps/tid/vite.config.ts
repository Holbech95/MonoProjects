import tailwindcss from "@tailwindcss/vite";
import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vite-plus";

import { tidApi } from "./server/dev-plugin.ts";

// 4317 belongs to `tid.service` (the boot unit) and stays real-data dev's port.
// The fixture gets 4318 so it can run beside the unit; `PORT` still wins.
const port = Number(process.env.PORT ?? (process.env.TID_MODE === "mock" ? 4318 : 4317));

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

import { getRequestListener } from "@hono/node-server";
import type { Plugin } from "vite";

import { api } from "./app.ts";

/**
 * Runs the API as Vite middleware so `pnpm dev` is one process and one port:
 * the page, its HMR socket, and `/api` all come from the same server.
 */
export function tidApi(): Plugin {
  return {
    name: "tid-api",
    configureServer(server) {
      const listener = getRequestListener(api.app.fetch);

      server.middlewares.use((request, response, next) => {
        if (!request.url?.startsWith("/api")) {
          next();
          return;
        }

        void listener(request, response);
      });
    },
  };
}

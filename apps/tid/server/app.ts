import { Hono } from "hono";

import { currentMode, readDatabase, resolveDataDir, type TidMode } from "./store.ts";

export interface TidApi {
  app: Hono;
  mode: TidMode;
  dataDir: string;
}

/**
 * Resolving the directory (and reading the file once) happens at module load so
 * a bad path or corrupt JSON fails at boot rather than on the first request.
 */
export function createApi(): TidApi {
  const mode = currentMode();
  const dataDir = resolveDataDir(mode);

  readDatabase(dataDir, mode); // fail loudly at boot

  const app = new Hono();

  app.get("/api/health", (context) => context.json({ ok: true, mode }));

  app.get("/api/db", (context) => context.json({ mode, database: readDatabase(dataDir, mode) }));

  return { app, mode, dataDir };
}

export const api = createApi();

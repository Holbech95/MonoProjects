import type { Database } from "@monoprojects/tid-schema";
import { defineStore } from "pinia";

export type DataMode = "real" | "mock";

interface DatabaseResponse {
  mode: DataMode;
  database: Database;
}

export const useDatabaseStore = defineStore("database", {
  state: () => ({
    mode: "real" as DataMode,
    database: null as Database | null,
    error: "",
    loaded: false,
  }),
  actions: {
    async load() {
      try {
        const response = await fetch("/api/db");

        if (!response.ok) {
          throw new Error(`GET /api/db failed with ${response.status}`);
        }

        const payload = (await response.json()) as DatabaseResponse;
        this.mode = payload.mode;
        this.database = payload.database;
        this.error = "";
      } catch (error) {
        this.error = `Could not load the database: ${(error as Error).message}`;
      } finally {
        this.loaded = true;
      }
    },
  },
});

import type {
  Database,
  Holiday,
  Office,
  Project,
  Settings,
  TaskType,
} from "@monoprojects/tid-schema";
import { defineStore } from "pinia";

export type DataMode = "real" | "mock";

interface DatabaseResponse {
  mode: DataMode;
  database: Database;
}

/** Mirrors the PUT /api/settings payload: any slice, or any field within one. */
export interface SettingsPatch {
  locale?: Settings["locale"];
  norms?: Settings["norms"];
  breaks?: Settings["breaks"];
  flex?: Partial<Settings["flex"]>;
  vacation?: Partial<Settings["vacation"]>;
  defaultProjectId?: string | null;
  defaultTaskTypeId?: string | null;
  defaultOfficeId?: string | null;
}

export interface OfficeInput {
  name: string;
  kind: Office["kind"];
  distanceFromHomeKm: number | null;
  travelRelevant: boolean;
  active: boolean;
}

export interface ProjectInput {
  number: string;
  name: string;
  colour: string;
  active: boolean;
}

export interface TaskTypeInput {
  name: string;
  active: boolean;
}

export interface HolidayInput {
  date: string;
  name: string;
  normMinutes: number;
}

async function request<T>(method: string, url: string, body?: unknown): Promise<T> {
  const response = await fetch(url, {
    method,
    headers: body === undefined ? undefined : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  const payload = (await response.json().catch(() => null)) as (T & { error?: string }) | null;

  if (!response.ok) {
    throw new Error(payload?.error ?? `${method} ${url} failed with ${response.status}`);
  }

  return payload as T;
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

    // ── settings ───────────────────────────────────────────
    async saveSettings(patch: SettingsPatch) {
      const { settings } = await request<{ settings: Settings }>("PUT", "/api/settings", patch);

      if (this.database) this.database.settings = settings;
    },

    // ── offices ────────────────────────────────────────────
    async createOffice(input: OfficeInput) {
      const { item } = await request<{ item: Office }>("POST", "/api/offices", input);

      if (this.database) this.database.offices.push(item);

      return item;
    },

    async updateOffice(id: string, input: OfficeInput) {
      const { item } = await request<{ item: Office }>("PATCH", `/api/offices/${id}`, input);

      if (this.database) {
        this.database.offices = this.database.offices.map((office) =>
          office.id === id ? item : office,
        );
      }
    },

    async deleteOffice(id: string) {
      const result = await request<{ id: string; settings: Settings }>(
        "DELETE",
        `/api/offices/${id}`,
      );

      if (this.database) {
        this.database.offices = this.database.offices.filter((office) => office.id !== result.id);
        this.database.settings = result.settings;
      }
    },

    // ── projects ───────────────────────────────────────────
    async createProject(input: ProjectInput) {
      const { item } = await request<{ item: Project }>("POST", "/api/projects", input);

      if (this.database) this.database.projects.push(item);

      return item;
    },

    async updateProject(id: string, input: ProjectInput) {
      const { item } = await request<{ item: Project }>("PATCH", `/api/projects/${id}`, input);

      if (this.database) {
        this.database.projects = this.database.projects.map((project) =>
          project.id === id ? item : project,
        );
      }
    },

    async deleteProject(id: string) {
      const result = await request<{ id: string; settings: Settings }>(
        "DELETE",
        `/api/projects/${id}`,
      );

      if (this.database) {
        this.database.projects = this.database.projects.filter(
          (project) => project.id !== result.id,
        );
        this.database.settings = result.settings;
      }
    },

    // ── task types ─────────────────────────────────────────
    async createTaskType(input: TaskTypeInput) {
      const { item } = await request<{ item: TaskType }>("POST", "/api/taskTypes", input);

      if (this.database) this.database.taskTypes.push(item);

      return item;
    },

    async updateTaskType(id: string, input: TaskTypeInput) {
      const { item } = await request<{ item: TaskType }>("PATCH", `/api/taskTypes/${id}`, input);

      if (this.database) {
        this.database.taskTypes = this.database.taskTypes.map((taskType) =>
          taskType.id === id ? item : taskType,
        );
      }
    },

    async deleteTaskType(id: string) {
      const result = await request<{ id: string; settings: Settings }>(
        "DELETE",
        `/api/taskTypes/${id}`,
      );

      if (this.database) {
        this.database.taskTypes = this.database.taskTypes.filter(
          (taskType) => taskType.id !== result.id,
        );
        this.database.settings = result.settings;
      }
    },

    // ── holidays ───────────────────────────────────────────
    async createHoliday(input: HolidayInput) {
      const { item } = await request<{ item: Holiday }>("POST", "/api/holidays", input);

      if (this.database) this.database.holidays.push(item);

      return item;
    },

    async updateHoliday(id: string, input: HolidayInput) {
      const { item } = await request<{ item: Holiday }>("PATCH", `/api/holidays/${id}`, input);

      if (this.database) {
        this.database.holidays = this.database.holidays.map((holiday) =>
          holiday.id === id ? item : holiday,
        );
      }
    },

    async deleteHoliday(id: string) {
      const { id: deleted } = await request<{ id: string }>("DELETE", `/api/holidays/${id}`);

      if (this.database) {
        this.database.holidays = this.database.holidays.filter((holiday) => holiday.id !== deleted);
      }
    },
  },
});

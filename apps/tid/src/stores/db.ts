import type {
  Database,
  Entry,
  EntryInput,
  FlexAdjustment,
  Holiday,
  HolidayInput,
  ISODate,
  Office,
  OfficeInput,
  Project,
  ProjectInput,
  Settings,
  SettingsPatch,
  TaskType,
  TaskTypeInput,
  VacationClosePreview,
  VacationLot,
  VacationYear,
  YearClose,
} from "@monoprojects/tid-schema";
import { defineStore } from "pinia";

export type {
  Entry,
  EntryInput,
  FlexAdjustment,
  HolidayInput,
  OfficeInput,
  ProjectInput,
  SettingsPatch,
  TaskTypeInput,
  VacationLot,
  VacationYear,
  YearClose,
} from "@monoprojects/tid-schema";

export type DataMode = "real" | "mock";

/** A failed request, with the status the server answered so callers can branch. */
export class ApiFailure extends Error {
  readonly status: number;
  readonly details: Record<string, unknown>;

  constructor(message: string, status: number, details: Record<string, unknown> = {}) {
    super(message);
    this.name = "ApiFailure";
    this.status = status;
    this.details = details;
  }
}

interface DatabaseResponse {
  mode: DataMode;
  database: Database;
}

/** Replace the row with the same id, wherever it sits in the list. */
function replaceEntry(database: Database, entry: Entry): void {
  database.entries = database.entries.map((row) => (row.id === entry.id ? entry : row));
}

async function request<T>(method: string, url: string, body?: unknown): Promise<T> {
  const response = await fetch(url, {
    method,
    headers: body === undefined ? undefined : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  const payload = (await response.json().catch(() => null)) as (T & { error?: string }) | null;

  if (!response.ok) {
    throw new ApiFailure(
      payload?.error ?? `${method} ${url} failed with ${response.status}`,
      response.status,
    );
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

    // ── entries ────────────────────────────────────────────
    /** The one live entry for a date, if any. Soft-deleted rows never count. */
    liveEntry(date: ISODate): Entry | null {
      return (
        this.database?.entries.find((entry) => entry.date === date && entry.deletedAt === null) ??
        null
      );
    },

    async createEntry(input: EntryInput) {
      const { entry } = await request<{ entry: Entry }>("POST", "/api/entries", input);

      if (this.database) this.database.entries.push(entry);

      return entry;
    },

    async patchEntry(date: ISODate, input: EntryInput) {
      const { entry } = await request<{ entry: Entry }>("PATCH", `/api/entries/${date}`, input);

      if (this.database) replaceEntry(this.database, entry);

      return entry;
    },

    async deleteEntry(id: string) {
      const { entry } = await request<{ entry: Entry }>("DELETE", `/api/entries/${id}`);

      if (this.database) replaceEntry(this.database, entry);

      return entry;
    },

    async restoreEntry(id: string) {
      const { entry } = await request<{ entry: Entry }>("POST", `/api/entries/${id}/restore`);

      if (this.database) replaceEntry(this.database, entry);

      return entry;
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

    // ── flex corrections ───────────────────────────────────
    async createFlexAdjustment(input: { effectiveOn: ISODate; minutes: number; reason: string }) {
      const { adjustment } = await request<{ adjustment: FlexAdjustment }>(
        "POST",
        "/api/flex/adjustments",
        input,
      );

      if (this.database) this.database.flexAdjustments.push(adjustment);

      return adjustment;
    },

    // ── vacation close ─────────────────────────────────────
    /** The server's own preview, so the confirm step writes what it showed. */
    async closePreview(yearId: string) {
      const { preview } = await request<{ preview: VacationClosePreview }>(
        "GET",
        `/api/vacation/close-preview?year=${encodeURIComponent(yearId)}`,
      );

      return preview;
    },

    /**
     * The close writes lots, a `YearClose` and the year's `closedAt`, so the
     * response is not enough to patch in: reload the whole file.
     */
    async closeVacationYear(vacationYearId: string, note = "") {
      const result = await request<{ close: YearClose; lot: VacationLot; next: VacationYear }>(
        "POST",
        "/api/vacation/close-year",
        { vacationYearId, note },
      );

      await this.load();

      return result;
    },
  },
});

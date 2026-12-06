/**
 * The two ports `apps/tid` uses, in one place.
 *
 * 4317 belongs to `tid.service`, the boot unit, and to real-data dev, which must
 * never run beside it: two writers on one `apps/tid/data/db.json` is corruption,
 * not convenience. The fixture takes 4318, so `pnpm tid:mock` runs beside the unit.
 *
 * `vite.config.ts` and the two dev entry scripts read the port from here, so the
 * port a script checked is always the port Vite binds. The production server
 * (`server/index.ts`) takes `UNIT_PORT` from here too, through `resolveUnitPort`.
 */
export const UNIT_PORT = 4317;
export const FIXTURE_PORT = 4318;

/** The fixture's mode and data directory; spread into every seed and dev call. */
export const FIXTURE_ENV = { TID_MODE: "mock", TID_DATA_DIR: "./data-mock" } as const;

/**
 * `PORT` wins when it holds a valid TCP port. Unset and blank fall back to the
 * mode's own port — `Number("")` is 0, which would ask the OS for an ephemeral
 * port the preflight never checked. Any other value must be a port or this
 * throws, so a typo stops the run instead of silently picking a port.
 */
export function resolvePort(raw: string | undefined, fallback: number): number {
  if (raw === undefined || raw.trim() === "") return fallback;

  const port = Number(raw);

  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new Error(`PORT must be a TCP port number, got "${raw}".`);
  }

  return port;
}

/** What the unit's entry serves, and anything the caller should say about `PORT`. */
export interface UnitPort {
  port: number;
  notes: string[];
}

/**
 * The unit entry's rule: `server/index.ts` serves `UNIT_PORT` and nothing else,
 * because one `db.json` has one writer and a second production server beside the
 * unit is corruption. `PORT` is still validated — a typo stops the run — and a
 * blank one is a misconfigured unit line rather than "unset", so it stops the run
 * too; a valid port for somewhere else comes back as a note and is ignored.
 */
export function resolveUnitPort(raw: string | undefined): UnitPort {
  if (raw !== undefined && raw.trim() === "") {
    throw new Error(
      `PORT is set but empty; this entry serves ${UNIT_PORT} (one db.json, one writer).`,
    );
  }

  const requested = resolvePort(raw, UNIT_PORT);

  if (requested === UNIT_PORT) return { port: UNIT_PORT, notes: [] };

  return {
    port: UNIT_PORT,
    notes: [
      `PORT=${requested} is ignored: this entry serves the unit's port ${UNIT_PORT} (one db.json, one writer).`,
    ],
  };
}

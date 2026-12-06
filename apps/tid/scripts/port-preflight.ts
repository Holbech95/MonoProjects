/**
 * Who holds a local port, and whether the `tid` boot unit owns that process.
 *
 * Shared by `scripts/dev.ts` (real data, 4317 — the unit's port) and
 * `scripts/mock-dev.ts` (fixtures, 4318). Neither entry point may kill its way
 * onto a port: the unit is a live app, and `fuser -k` can take it down with the
 * leftover server.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

export const TID_UNIT = "tid";

export interface PortHolder {
  port: number;
  /** `null` when the listener belongs to another user and `ss` hides the pid. */
  pid: number | null;
  command: string | null;
}

/** Runs a probe; a non-zero exit means "nothing to report", not a failure. */
function probe(command: string, args: string[]): string {
  try {
    return execFileSync(command, args, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      console.error(`tid: ${command} is not installed, and it is how this check reads ports.`);
      process.exit(1);
    }

    return "";
  }
}

function toNumber(value: string | undefined): number | null {
  if (value === undefined || value.trim() === "") return null;

  const number = Number(value);
  return Number.isInteger(number) ? number : null;
}

/**
 * The process listening on `port`, or `null` when the port is free.
 * `ss` names the pid for this user's own processes; `lsof` is the fallback on
 * machines without iproute2.
 */
export function findPortHolder(port: number): PortHolder | null {
  const table = probe("ss", ["-ltnpH", `sport = :${port}`]);
  const lines = table.split("\n").filter((line) => line.trim() !== "");

  if (lines.length > 0) {
    // Prefer the line that names its pid: a dual-stack bind can list a second
    // line for the other address family.
    const line = lines.find((entry) => entry.includes("pid=")) ?? (lines[0] as string);

    return {
      port,
      pid: toNumber(/pid=(\d+)/.exec(line)?.[1]),
      command: /\(\("([^"]+)"/.exec(line)?.[1] ?? null,
    };
  }

  const pids = probe("lsof", ["-nP", `-iTCP:${port}`, "-sTCP:LISTEN", "-t"]);
  const pid = toNumber(pids.split("\n")[0]?.trim());

  return pid === null ? null : { port, pid, command: null };
}

/** `pid 1245 (node-MainThread)`, or an honest note when the pid is hidden. */
export function describeHolder(holder: PortHolder): string {
  if (holder.pid === null) return `an unidentified process (pid hidden on port ${holder.port})`;

  return holder.command === null ? `pid ${holder.pid}` : `pid ${holder.pid} (${holder.command})`;
}

export function unitMainPid(unit: string = TID_UNIT): number | null {
  const pid = toNumber(
    probe("systemctl", ["--user", "show", unit, "-p", "MainPID", "--value"]).trim(),
  );

  return pid === null || pid <= 0 ? null : pid;
}

/** `active`, `activating` or `reloading` — the unit either holds the port or is about to. */
export function unitIsActive(unit: string = TID_UNIT): boolean {
  const state = probe("systemctl", ["--user", "is-active", unit]).trim();

  return state === "active" || state === "activating" || state === "reloading";
}

/**
 * Whether `pid` is the unit's process. `MainPID` is the direct answer; the
 * cgroup check also covers a child of the unit that inherited the socket.
 */
export function unitOwnsPid(pid: number, unit: string = TID_UNIT): boolean {
  const mainPid = unitMainPid(unit);

  if (mainPid !== null && mainPid === pid) return true;

  const group = probe("systemctl", [
    "--user",
    "show",
    unit,
    "-p",
    "ControlGroup",
    "--value",
  ]).trim();

  if (group === "") return false;

  try {
    return readFileSync(`/proc/${pid}/cgroup`, "utf8").includes(group);
  } catch {
    return false;
  }
}

/** `PORT` wins when set; otherwise the mode's own port. Bad values stop the run. */
export function portFromEnv(fallback: number): number {
  const raw = process.env.PORT;

  if (raw === undefined || raw.trim() === "") return fallback;

  const port = Number(raw);

  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    console.error(`tid: PORT must be a TCP port number, got "${raw}".`);
    process.exit(1);
  }

  return port;
}

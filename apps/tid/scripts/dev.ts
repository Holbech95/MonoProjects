/**
 * `pnpm tid` — real-data dev on 4317, the port `tid.service` owns.
 *
 *   node scripts/dev.ts
 *
 * With the unit running, 4317 belongs to it. Say so and stop, rather than
 * killing a live app or letting Vite throw a stack trace over a port it cannot
 * have. The fixture has a port of its own — `pnpm tid:mock` on 4318 — so the
 * two can run at the same time.
 */
import { spawn } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  describeHolder,
  findPortHolder,
  portFromEnv,
  TID_UNIT,
  unitIsActive,
  unitOwnsPid,
} from "./port-preflight.ts";

const APP_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** The unit's own port; `deploy/tid.service` pins `PORT=4317`. */
const UNIT_PORT = 4317;

const port = portFromEnv(UNIT_PORT);
const holder = findPortHolder(port);
const unitOwnsThePort =
  port === UNIT_PORT &&
  unitIsActive() &&
  (holder === null || holder.pid === null || unitOwnsPid(holder.pid));

if (unitOwnsThePort) {
  console.error(`tid: port ${port} belongs to ${TID_UNIT}.service (the boot unit).`);

  if (holder !== null) console.error(`tid: it is held by ${describeHolder(holder)}.`);

  console.error(`tid: real-data dev needs the port free: systemctl --user stop ${TID_UNIT}`);
  console.error("tid: the fixture runs beside the unit instead: pnpm tid:mock (port 4318)");
  process.exit(1);
}

if (holder !== null) {
  console.error(`tid: port ${port} is already held by ${describeHolder(holder)}.`);
  console.error("tid: stop that process, or run the fixture instead: pnpm tid:mock (port 4318)");
  process.exit(1);
}

const server = spawn("vp", ["dev"], { cwd: APP_DIR, stdio: "inherit" });

server.on("error", (error) => {
  console.error(`tid: could not start \`vp dev\`: ${error.message}`);
  process.exit(1);
});

server.on("exit", (code, signal) => {
  // A Ctrl-C that stopped the server is a clean stop, not a failed script.
  process.exitCode = signal === null ? (code ?? 1) : 0;
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => server.kill(signal));
}

/**
 * `pnpm tid` — real-data dev on 4317, the port `tid.service` owns.
 *
 *   node scripts/dev.ts
 *
 * Real-data dev is pinned to 4317 and ignores `PORT`: moving it would let a second
 * writer run beside the unit on the same `apps/tid/data/db.json`, which is
 * corruption, not convenience. With the unit running the port is the unit's, so
 * this says so and stops instead of killing a live app or letting Vite throw a
 * stack trace. The fixture has a port of its own — `pnpm tid:mock` on 4318 — so
 * the two can run at the same time.
 */
import { FIXTURE_PORT, UNIT_PORT } from "./ports.ts";
import {
  describeHolder,
  findPortHolder,
  TID_UNIT,
  unitIsActive,
  unitOwnsPid,
} from "./port-preflight.ts";
import { runVpDev } from "./vp-dev.ts";

/** The child's env: real mode, and `PORT` fixed so Vite binds the port checked below. */
function realDataEnv(): NodeJS.ProcessEnv {
  const env = { ...process.env };

  delete env.TID_MODE;
  delete env.TID_DATA_DIR;

  return { ...env, PORT: String(UNIT_PORT) };
}

// Real-data dev pins the port and the data directory, so a stray env var cannot
// point it at another port or the wrong `db.json`. Say so instead of dropping it.
const pinned: ReadonlyArray<readonly [string, string | undefined, string]> = [
  ["PORT", process.env.PORT, String(UNIT_PORT)],
  ["TID_MODE", process.env.TID_MODE, "real"],
  ["TID_DATA_DIR", process.env.TID_DATA_DIR, "apps/tid/data"],
];

for (const [name, value, effective] of pinned) {
  if (value !== undefined && value.trim() !== "" && value.trim() !== effective) {
    console.error(
      `tid: real-data dev is pinned; ${name}=${value} is ignored (using ${effective}).`,
    );
  }
}

const holder = findPortHolder(UNIT_PORT);

// A unit that is active but not yet listening will take 4317 on its next restart,
// so its port counts as taken either way.
const unitHoldsThePort =
  unitIsActive() && (holder === null || holder.pid === null || unitOwnsPid(holder.pid));

if (unitHoldsThePort) {
  console.error(`tid: port ${UNIT_PORT} belongs to ${TID_UNIT}.service (the boot unit).`);

  if (holder !== null) console.error(`tid: it is held by ${describeHolder(holder)}.`);

  console.error(`tid: real-data dev needs the port free: systemctl --user stop ${TID_UNIT}`);
  console.error(
    `tid: the fixture runs beside the unit instead: pnpm tid:mock (port ${FIXTURE_PORT})`,
  );
  process.exit(1);
}

if (holder !== null) {
  console.error(`tid: port ${UNIT_PORT} is already held by ${describeHolder(holder)}.`);
  console.error(
    `tid: stop that process, or run the fixture instead: pnpm tid:mock (port ${FIXTURE_PORT})`,
  );
  process.exit(1);
}

runVpDev({
  env: realDataEnv(),
  onError: (error) => {
    console.error(`tid: could not start \`vp dev\`: ${error.message}`);
    process.exit(1);
  },
});

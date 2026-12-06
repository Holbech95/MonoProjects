/**
 * `pnpm tid:mock` — the fixture server on its own port, 4318.
 *
 *   node scripts/mock-dev.ts            # seed if data-mock/db.json is missing, then start
 *   node scripts/mock-dev.ts --reset    # reseed, then start
 *
 * 4317 belongs to `tid.service`, so the fixture takes 4318 and can run beside it.
 * `PORT` still wins for a one-off: `PORT=4319 pnpm tid:mock`.
 *
 * Nothing here clears a port. If 4318 is held, this names the holder and exits;
 * Vite never gets to print its own stack trace.
 */
import { spawnSync } from "node:child_process";

import { FIXTURE_ENV, FIXTURE_PORT, resolvePort, UNIT_PORT } from "./ports.ts";
import { describeHolder, findPortHolder, TID_UNIT, unitOwnsPid } from "./port-preflight.ts";
import { APP_DIR, runVpDev } from "./vp-dev.ts";

const HEALTH_TIMEOUT_MS = 30_000;

function fail(message: string): never {
  console.error(`tid (mock): ${message}`);
  process.exit(1);
}

function fixturePort(): number {
  try {
    return resolvePort(process.env.PORT, FIXTURE_PORT);
  } catch (error) {
    fail((error as Error).message);
  }
}

const port = fixturePort();
const url = `http://127.0.0.1:${port}`;
const reset = process.argv.slice(2).includes("--reset");

// 4317 is the unit's, whether or not the unit happens to be running: taking it
// would block its next `Restart=always` start.
if (port === UNIT_PORT) {
  fail(
    `port ${UNIT_PORT} belongs to ${TID_UNIT}.service; unset PORT — the fixture uses ${FIXTURE_PORT}.`,
  );
}

const holder = findPortHolder(port);

if (holder !== null) {
  if (holder.pid !== null && unitOwnsPid(holder.pid)) {
    fail(
      `port ${port} belongs to ${TID_UNIT}.service (${describeHolder(holder)}). ` +
        `The fixture uses ${FIXTURE_PORT} — unset PORT, or give it another free port.`,
    );
  }

  fail(
    `port ${port} is already held by ${describeHolder(holder)}. ` +
      `Stop that process, or use another port: PORT=${port + 1} pnpm tid:mock`,
  );
}

// `--reset` reseeds; the default only fills in a missing file, so an existing
// fixture directory is never rewritten on a start.
const seed = spawnSync(process.execPath, ["scripts/mock-db.ts", reset ? "--reset" : "--if-empty"], {
  cwd: APP_DIR,
  env: { ...process.env, ...FIXTURE_ENV },
  stdio: "inherit",
});

if (seed.status !== 0) {
  fail(`seeding failed (exit ${seed.status ?? "signal"}); not starting.`);
}

const child = runVpDev({
  env: { ...process.env, ...FIXTURE_ENV, PORT: String(port) },
  onError: (error) => fail(`could not start \`vp dev\`: ${error.message}`),
});

/** `/api/health` answering `{ ok: true, mode: "mock" }` is the server being up. */
async function waitForHealth(): Promise<boolean> {
  const deadline = Date.now() + HEALTH_TIMEOUT_MS;

  while (Date.now() < deadline) {
    if (child.exitCode !== null) return false;

    try {
      const response = await fetch(`${url}/api/health`, { signal: AbortSignal.timeout(1_000) });

      if (response.ok) {
        const body = (await response.json()) as { ok?: boolean; mode?: string };

        if (body.ok === true && body.mode === "mock") return true;
      }
    } catch {
      // Not accepting connections yet.
    }

    await new Promise((done) => setTimeout(done, 250));
  }

  return false;
}

if (!(await waitForHealth())) {
  child.kill("SIGTERM");

  const exitCode = child.exitCode;

  fail(
    exitCode === null
      ? `no answer from ${url}/api/health after 30s; stopped the server.`
      : `\`vp dev\` exited (${exitCode}) before answering ${url}/api/health.`,
  );
}

console.log(`tid (mock) on ${url}`);

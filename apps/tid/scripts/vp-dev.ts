/**
 * `vp dev` in the app directory, with the shutdown rules both entry points need:
 * a Ctrl-C that stopped the server is a clean stop, a server that died on its own
 * decides the exit code, and an unrelated signal (SIGKILL, OOM) is a failure.
 *
 * One copy, so `scripts/dev.ts` and `scripts/mock-dev.ts` cannot drift apart on
 * what stopping means.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const APP_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "..");

export interface VpDevOptions {
  env: NodeJS.ProcessEnv;
  /** What to do when `vp` itself could not be spawned. Must not return. */
  onError: (error: Error) => never;
}

export function runVpDev({ env, onError }: VpDevOptions): ChildProcess {
  const child = spawn("vp", ["dev"], { cwd: APP_DIR, env, stdio: "inherit" });

  child.on("error", (error) => onError(error));

  child.on("exit", (code, signal) => {
    const stoppedByUs = signal === "SIGINT" || signal === "SIGTERM";
    process.exitCode = stoppedByUs ? 0 : (code ?? 1);
  });

  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.on(signal, () => child.kill(signal));
  }

  return child;
}

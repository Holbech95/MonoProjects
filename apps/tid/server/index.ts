import { getRequestListener } from "@hono/node-server";
import { readFile, stat } from "node:fs/promises";
import { createServer } from "node:http";
import { dirname, extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { UNIT_PORT, unitPortNotes } from "../scripts/ports.ts";

const distDir = resolve(dirname(fileURLToPath(import.meta.url)), "../dist");
const host = process.env.HOST ?? "127.0.0.1";

/** One `tid:` line per problem, a non-zero exit, and no stack trace. */
function fail(...lines: string[]): never {
  for (const line of lines) console.error(`tid: ${line}`);
  process.exit(1);
}

/** The unit's rule lives in `unitPortNotes`; a bad `PORT` stops the boot here. */
function unitPortNotesOrExit(raw: string | undefined): string[] {
  try {
    return unitPortNotes(raw);
  } catch (error) {
    fail(error instanceof Error ? error.message : String(error));
  }
}

for (const note of unitPortNotesOrExit(process.env.PORT)) console.error(`tid: ${note}`);

const MIME_TYPES: Record<string, string> = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
};

// `app.ts` builds the API at load time — it reads `data/db.json` and may rewrite
// the materialised ledger — so the import is dynamic: a refused PORT must not
// reach that code on its way out.
let apiModule: typeof import("./app.ts");

try {
  apiModule = await import("./app.ts");
} catch (error) {
  fail(`could not load the API: ${error instanceof Error ? error.message : String(error)}`);
}

const { api } = apiModule;
const apiListener = getRequestListener(api.app.fetch);

async function resolveStaticPath(urlPath: string): Promise<string | null> {
  const candidate = join(distDir, normalize(urlPath).replace(/^(\.\.[/\\])+/, ""));
  const candidateInfo = await stat(candidate).catch(() => null);

  if (candidateInfo?.isFile()) return candidate;

  const fallback = join(distDir, "index.html");
  const fallbackInfo = await stat(fallback).catch(() => null);

  return fallbackInfo?.isFile() ? fallback : null;
}

/** Serve `/api` through the same Hono app, everything else from `dist/`. */
const server = createServer(async (request, response) => {
  if (request.url?.startsWith("/api")) {
    await apiListener(request, response);
    return;
  }

  const urlPath = decodeURIComponent((request.url ?? "/").split("?")[0] ?? "/");
  const filePath = await resolveStaticPath(urlPath);

  if (!filePath) {
    response.writeHead(503, { "content-type": "text/plain; charset=utf-8" });
    response.end(
      `tid: no build in ${distDir}. Run \`pnpm --filter @monoprojects/tid build\` first.\n`,
    );
    return;
  }

  const body = await readFile(filePath);
  response.writeHead(200, {
    "content-type": MIME_TYPES[extname(filePath)] ?? "application/octet-stream",
  });
  response.end(body);
});

server.on("error", (error) => {
  const code = (error as NodeJS.ErrnoException).code;

  if (code === "EADDRINUSE") {
    fail(
      `port ${UNIT_PORT} is already taken — one db.json has one writer, so a second server here would corrupt it.`,
      `find the holder with ss -ltnp | grep :${UNIT_PORT}; stop that pid, never kill by port.`,
    );
  }

  fail(`cannot listen on ${host}:${UNIT_PORT}: ${error.message}`);
});

server.listen(UNIT_PORT, host, () => {
  console.log(`tid (${api.mode}) on http://${host}:${UNIT_PORT}`);
});

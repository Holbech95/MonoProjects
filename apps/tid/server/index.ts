import { getRequestListener } from "@hono/node-server";
import { readFile, stat } from "node:fs/promises";
import { createServer } from "node:http";
import { dirname, extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { UNIT_PORT, resolvePort } from "../scripts/ports.ts";
import { api } from "./app.ts";

const distDir = resolve(dirname(fileURLToPath(import.meta.url)), "../dist");
const host = process.env.HOST ?? "127.0.0.1";

// This entry is the boot unit's, so it serves UNIT_PORT and nothing else: one
// `db.json` has one writer, and a production server on another port beside the
// unit is the corruption the dev scripts already refuse. `PORT` is still
// validated — a typo stops the run — and a blank one is a misconfigured unit
// line rather than "unset", so it fails loudly instead of falling back.
const rawPort = process.env.PORT;

if (rawPort !== undefined && rawPort.trim() === "") {
  console.error(
    `tid: PORT is set but empty; this entry serves ${UNIT_PORT} (one db.json, one writer).`,
  );
  process.exit(1);
}

let requested = UNIT_PORT;

try {
  requested = resolvePort(rawPort, UNIT_PORT);
} catch (error) {
  console.error(`tid: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}

if (requested !== UNIT_PORT) {
  console.error(
    `tid: PORT=${requested} is ignored: this entry serves the unit's port ${UNIT_PORT} (one db.json, one writer).`,
  );
}

const port = UNIT_PORT;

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
    console.error(
      `tid: port ${port} is already taken — one db.json has one writer, and ${port} is the boot unit's.`,
    );
    console.error("tid: stop the other process, or the unit: systemctl --user stop tid");
    process.exit(1);
  }

  console.error(`tid: cannot listen on ${host}:${port}: ${error.message}`);
  process.exit(1);
});

server.listen(port, host, () => {
  console.log(`tid (${api.mode}) on http://${host}:${port}`);
});

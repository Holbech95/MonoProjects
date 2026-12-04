import { getRequestListener } from "@hono/node-server";
import { readFile, stat } from "node:fs/promises";
import { createServer } from "node:http";
import { dirname, extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { api } from "./app.ts";

const distDir = resolve(dirname(fileURLToPath(import.meta.url)), "../dist");
const port = Number(process.env.PORT ?? 4317);
const host = process.env.HOST ?? "127.0.0.1";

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

server.listen(port, host, () => {
  console.log(`tid (${api.mode}) on http://${host}:${port}`);
});

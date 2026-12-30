/**
 * Thin Standalone Node 22 Sovereign Cell Host Adapter (`npm run dev:local`)
 *
 * Delegates 100% of REST API, ScopeLens, Archive, 3-Tier Identity Ladder, Custom-Domain
 * Proxy, and Multi-Cell ViewKernel SSR to the shared `src/runtime/standalone-host.ts`.
 * Provides only Node-specific HTTP/WS bridging (`node:http` + `ws`) and `node:sqlite`.
 */

import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { WebSocketServer } from "ws";
import { NodeSqliteFactLogStore, deleteSqliteDatabaseFiles } from "./node-sqlite-store.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const PUBLIC_DIR = fs.realpathSync(path.join(ROOT, "public"));

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".ico": "image/x-icon",
};

let cachedHostBundlePromise = null;

function loadSharedHostBundle() {
  if (!cachedHostBundlePromise) {
    cachedHostBundlePromise = (async () => {
      const prebuiltPath = path.join(ROOT, "dist", "standalone-host.mjs");
      if (fs.existsSync(prebuiltPath)) {
        return import(prebuiltPath);
      }
      const { build } = await import("esbuild");
      const entrySource = `
        export { createStandaloneHost } from "./src/runtime/standalone-host.ts";
        export { normalizeCellId } from "./src/runtime/routing.ts";
      `;
      const result = await build({
        stdin: { contents: entrySource, resolveDir: ROOT, loader: "ts" },
        bundle: true,
        format: "esm",
        platform: "node",
        target: "node22",
        write: false,
      });
      const code = result.outputFiles[0].text;
      const dataUrl = `data:text/javascript;base64,${Buffer.from(code, "utf8").toString("base64")}`;
      return import(dataUrl);
    })();
  }
  return cachedHostBundlePromise;
}

function readNodeRequestBody(req, limitBytes = 4 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > limitBytes) {
        reject(Object.assign(new Error("Request body exceeds size limit."), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function nodeHeadersToWebHeaders(rawHeaders) {
  const headers = new Headers();
  for (const [k, v] of Object.entries(rawHeaders || {})) {
    if (v === undefined) continue;
    if (Array.isArray(v)) {
      for (const item of v) headers.append(k, item);
    } else {
      headers.set(k, String(v));
    }
  }
  return headers;
}

export async function createLocalDevServer({
  port = Number(process.env.PORT || 8787),
  host = process.env.HOST || "127.0.0.1",
  dataDir = process.env.TLAYEN_DATA_DIR || path.join(ROOT, ".tlayen-data"),
  customDomainsJson = process.env.CUSTOM_DOMAINS_JSON || "",
  trustProxy = process.env.TRUST_PROXY === "1",
  allowSandboxOtp = process.env.MAIL_SANDBOX_RETURN_OTP === "1",
  archiveSinks = [],
} = {}) {
  const { createStandaloneHost } = await loadSharedHostBundle();
  fs.mkdirSync(dataDir, { recursive: true });

  const standalone = createStandaloneHost({
    createStore: (cellId) => new NodeSqliteFactLogStore(path.join(dataDir, `${cellId}.sqlite`)),
    deleteStore: (cellId) => deleteSqliteDatabaseFiles(path.join(dataDir, `${cellId}.sqlite`)),
    readBaseHtml: async () => fs.readFileSync(path.join(PUBLIC_DIR, "index.html"), "utf8"),
    readStaticAsset: async (pathname) => {
      const relPath = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
      const candidate = path.resolve(PUBLIC_DIR, relPath);
      if (!fs.existsSync(candidate)) return null;
      let realCandidate;
      try {
        realCandidate = fs.realpathSync(candidate);
      } catch {
        return null;
      }
      if (
        (realCandidate === PUBLIC_DIR || realCandidate.startsWith(PUBLIC_DIR + path.sep)) &&
        fs.statSync(realCandidate).isFile()
      ) {
        const ext = path.extname(realCandidate).toLowerCase();
        return new Response(fs.readFileSync(realCandidate), {
          status: 200,
          headers: {
            "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff",
          },
        });
      }
      return null;
    },
    customDomainsJson,
    trustProxy,
    rootCellId: process.env.ROOT_CELL_ID ?? null,
    archiveSinks,
    allowSandboxOtp,
  });

  const server = http.createServer(async (req, res) => {
    try {
      const originHost = req.headers.host || `${host}:${port}`;
      const fullUrl = `http://${originHost}${req.url || "/"}`;
      const method = (req.method || "GET").toUpperCase();
      const bodyBuf =
        method === "GET" || method === "HEAD" || method === "OPTIONS"
          ? undefined
          : await readNodeRequestBody(req);
      const webReq = new Request(fullUrl, {
        method,
        headers: nodeHeadersToWebHeaders(req.headers),
        ...(bodyBuf && bodyBuf.byteLength > 0 ? { body: bodyBuf } : {}),
      });
      const webRes = await standalone.handleRequest(webReq);
      const outHeaders = {};
      webRes.headers.forEach((val, key) => {
        outHeaders[key] = val;
      });
      res.writeHead(webRes.status, outHeaders);
      const arr = Buffer.from(await webRes.arrayBuffer());
      res.end(arr);
    } catch (err) {
      const status = typeof err?.status === "number" ? err.status : 500;
      res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ ok: false, error: err instanceof Error ? err.message : String(err) }));
    }
  });

  const wss = new WebSocketServer({ noServer: true });
  server.on("upgrade", async (req, socket, head) => {
    try {
      const url = new URL(req.url || "/", `http://${req.headers.host || `${host}:${port}`}`);
      const match = /^\/ws\/cells\/([^/]+)$/.exec(url.pathname);
      if (!match) {
        socket.write("HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n");
        socket.destroy();
        return;
      }
      // Enforce authorization + credential policy BEFORE completing the 101 WebSocket handshake!
      const ticket = await standalone.ws.authorize(
        decodeURIComponent(match[1]),
        nodeHeadersToWebHeaders(req.headers),
        url,
      );
      if (!ticket.ok) {
        const status = ticket.status ?? 401;
        const reason = status === 403 ? "Forbidden" : status === 400 ? "Bad Request" : "Unauthorized";
        socket.write(`HTTP/1.1 ${status} ${reason}\r\nConnection: close\r\n\r\n`);
        socket.destroy();
        return;
      }
      wss.handleUpgrade(req, socket, head, async (ws) => {
        const sessionId = crypto.randomUUID();
        ws.on("message", (raw) => {
          const payload = typeof raw === "string" ? raw : Buffer.from(raw).toString("utf8");
          standalone.ws.message(ticket.cellId, sessionId, payload).catch(() => {
            // ignore errors on closing socket
          });
        });
        ws.on("close", () => {
          standalone.ws.close(ticket.cellId, sessionId);
        });
        ws.on("error", () => {
          try {
            ws.close(1011, "WebSocket error");
          } catch {
            // ignore
          }
          standalone.ws.close(ticket.cellId, sessionId);
        });
        await standalone.ws.open(
          ticket,
          {
            send: (json) => {
              if (ws.readyState === 1) {
                try {
                  ws.send(json);
                } catch {
                  // ignore closed socket
                }
              }
            },
            close: (code, reason) => {
              try {
                if (code !== undefined) ws.close(code, reason);
                else ws.close();
              } catch {
                // ignore already-closing socket
              }
            },
          },
          sessionId,
        );
      });
    } catch {
      socket.destroy();
    }
  });

  await new Promise((resolve) => server.listen(port, host, resolve));
  const actualPort = typeof server.address() === "object" && server.address() ? server.address().port : port;

  return {
    server,
    port: actualPort,
    async close() {
      standalone.closeAll();
      server.closeAllConnections?.();
      await new Promise((resolve) => server.close(() => resolve()));
    },
  };
}

const isDirect = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirect) {
  createLocalDevServer().then((srv) => {
    console.log(`Node Sovereign Cell host listening at http://${process.env.HOST || "127.0.0.1"}:${srv.port}`);
    let closing = false;
    const shutdown = (sig) => {
      if (closing) return;
      closing = true;
      console.log(`Received ${sig}, closing Sovereign Cell SQLite stores and HTTP/WS server...`);
      srv.close().finally(() => process.exit(0));
    };
    process.on("SIGTERM", () => shutdown("SIGTERM"));
    process.on("SIGINT", () => shutdown("SIGINT"));
  });
}

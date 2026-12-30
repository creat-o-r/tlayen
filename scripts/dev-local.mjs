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
import { build } from "esbuild";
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

function shouldEvictEntry(entry, rule) {
  if (rule.all) return true;
  if (rule.sessionId && entry.sessionId === rule.sessionId) return true;
  if (rule.deviceId && (entry.deviceId === rule.deviceId || entry.auth?.deviceDid === rule.deviceId)) {
    return true;
  }
  if (rule.requireAuthenticated && !entry.auth?.authenticated) return true;
  if (rule.revokedTokenId && entry.auth?.tokenId === rule.revokedTokenId) return true;
  if (
    rule.revokedGrantJti &&
    (entry.auth?.grantJti === rule.revokedGrantJti ||
      entry.auth?.grantChainJtis?.includes(rule.revokedGrantJti))
  ) {
    return true;
  }
  return false;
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
  const { createStandaloneHost, normalizeCellId } = await loadSharedHostBundle();
  fs.mkdirSync(dataDir, { recursive: true });

  const socketsByCell = new Map();
  const broadcastWs = (cellId, buildPayload, excludeSessionId) => {
    const sockets = socketsByCell.get(cellId);
    if (!sockets || sockets.size === 0) return;
    for (const entry of sockets) {
      if (excludeSessionId && entry.sessionId === excludeSessionId) continue;
      if (entry.ws.readyState !== 1) continue;
      Promise.resolve(buildPayload(entry.auth))
        .then((msg) => {
          if (msg && entry.ws.readyState === 1) {
            entry.ws.send(JSON.stringify(msg));
          }
        })
        .catch(() => {
          // ignore closed socket
        });
    }
  };

  const evictWs = (cellId, rule) => {
    const sockets = socketsByCell.get(cellId);
    if (!sockets) return;
    for (const entry of [...sockets]) {
      if (!shouldEvictEntry(entry, rule)) continue;
      try {
        entry.ws.close(rule.code ?? 4001, rule.reason ?? "Session invalidated");
      } catch {
        // ignore
      }
      sockets.delete(entry);
    }
    if (sockets.size === 0) socketsByCell.delete(cellId);
  };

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
    onBroadcast: broadcastWs,
    onEvictSockets: evictWs,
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
      const cid = normalizeCellId(decodeURIComponent(match[1]));
      if (!cid) {
        socket.write("HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n");
        socket.destroy();
        return;
      }
      // Enforce authorization BEFORE completing the 101 WebSocket handshake!
      const cell = standalone.getCell(cid);
      const auth = await standalone.authorizeCell(cell, "read", nodeHeadersToWebHeaders(req.headers), url);
      if (!auth.ok) {
        const status = auth.status ?? 401;
        socket.write(`HTTP/1.1 ${status} Unauthorized\r\nConnection: close\r\n\r\n`);
        socket.destroy();
        return;
      }
      wss.handleUpgrade(req, socket, head, async (ws) => {
        const sessionId = crypto.randomUUID();
        let set = socketsByCell.get(cell.id);
        if (!set) {
          set = new Set();
          socketsByCell.set(cell.id, set);
        }
        const sockEntry = { sessionId, ws, auth };
        set.add(sockEntry);
        cell.presence.set(sessionId, {
          sessionId,
          alias: auth.principalAlias || url.searchParams.get("alias") || "@guest",
          color: url.searchParams.get("color") || "#0ea5e9",
          activeView: url.searchParams.get("view") || "overview",
          connectedAt: new Date().toISOString(),
        });

        const st = await standalone.buildState(cell, auth);
        ws.send(JSON.stringify({ type: "cell:sync", sessionId, ...st }));

        ws.on("message", (raw) => {
          const text = String(raw);
          if (text === "ping") {
            ws.send("pong");
            return;
          }
          try {
            const parsed = JSON.parse(text);
            if (parsed?.type === "ping") ws.send(JSON.stringify({ type: "pong" }));
          } catch {
            // ignore
          }
        });
        ws.on("close", () => {
          set.delete(sockEntry);
          if (set.size === 0) socketsByCell.delete(cell.id);
          const loaded = standalone.getLoadedCell(cell.id);
          loaded?.presence.delete(sessionId);
        });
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
      for (const set of socketsByCell.values()) {
        for (const entry of set) {
          try {
            entry.ws.close();
          } catch {
            // ignore
          }
        }
      }
      socketsByCell.clear();
      standalone.closeAll();
      server.closeAllConnections?.();
      await new Promise((resolve) => server.close(() => resolve()));
    },
  };
}

const isDirect = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirect) {
  createLocalDevServer().then(({ port }) => {
    console.log(`Node Sovereign Cell host listening at http://${process.env.HOST || "127.0.0.1"}:${port}`);
  });
}

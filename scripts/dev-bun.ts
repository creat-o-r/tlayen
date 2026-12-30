/**
 * Thin Native Bun 1.2 Sovereign Cell Host Adapter (`npm run dev:bun`)
 *
 * Delegates 100% of REST API, ScopeLens, Archive, 3-Tier Identity Ladder, Custom-Domain
 * Proxy, and Multi-Cell ViewKernel SSR to the shared `src/runtime/standalone-host.ts`.
 * Provides only Bun-specific transport (`Bun.serve()` + native WebSockets) and `bun:sqlite`.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { normalizeCellId } from "../src/runtime/routing";
import { createStandaloneHost } from "../src/runtime/standalone-host";
import { BunSqliteFactLogStore } from "./bun-sqlite-store";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const PUBLIC_DIR = path.join(ROOT, "public");

const MIME_TYPES: Record<string, string> = {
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

interface BunWsData {
  cellId: string;
  sessionId: string;
  alias: string;
  color: string;
  activeView: string;
}

export function createBunHostServer(opts?: {
  port?: number;
  host?: string;
  dataDir?: string;
  customDomainsJson?: string;
  trustProxy?: boolean;
}) {
  const port = opts?.port ?? Number(process.env.PORT || 8788);
  const hostname = opts?.host ?? process.env.HOST ?? "127.0.0.1";
  const dataDir = opts?.dataDir ?? process.env.TLAYEN_DATA_DIR ?? path.join(ROOT, ".tlayen-bun-data");
  fs.mkdirSync(dataDir, { recursive: true });

  const socketsByCell = new Map<string, Set<Bun.ServerWebSocket<BunWsData>>>();
  const broadcastWs = (cellId: string, msg: Record<string, unknown>, excludeSessionId?: string) => {
    const sockets = socketsByCell.get(cellId);
    if (!sockets) return;
    const raw = JSON.stringify(msg);
    for (const ws of sockets) {
      if (excludeSessionId && ws.data.sessionId === excludeSessionId) continue;
      try {
        ws.send(raw);
      } catch {
        // ignore closed socket
      }
    }
  };

  const host = createStandaloneHost({
    createStore: (cellId) => new BunSqliteFactLogStore(path.join(dataDir, `${cellId}.sqlite`)),
    readBaseHtml: async () => fs.readFileSync(path.join(PUBLIC_DIR, "index.html"), "utf8"),
    readStaticAsset: async (pathname) => {
      const relPath = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
      const candidate = path.resolve(PUBLIC_DIR, relPath);
      if (candidate.startsWith(PUBLIC_DIR) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        const ext = path.extname(candidate).toLowerCase();
        return new Response(Bun.file(candidate), {
          status: 200,
          headers: {
            "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
            "Cache-Control": "no-store",
          },
        });
      }
      return null;
    },
    customDomainsJson: opts?.customDomainsJson ?? process.env.CUSTOM_DOMAINS_JSON ?? "",
    trustProxy: opts?.trustProxy ?? process.env.TRUST_PROXY !== "0",
    rootCellId: process.env.ROOT_CELL_ID ?? null,
    allowSandboxOtp: process.env.MAIL_SANDBOX_RETURN_OTP !== "0",
    onBroadcast: broadcastWs,
  });

  const server = Bun.serve<BunWsData>({
    port,
    hostname,
    async fetch(req, srv) {
      const url = new URL(req.url);
      if (url.pathname.startsWith("/ws/cells/")) {
        const match = /^\/ws\/cells\/([^/]+)$/.exec(url.pathname);
        if (!match) return new Response("Invalid WebSocket path", { status: 400 });
        const cellId = normalizeCellId(decodeURIComponent(match[1]));
        if (!cellId) return new Response("Invalid cellId", { status: 400 });
        const cell = host.getCell(cellId);
        const auth = await host.authorizeCell(cell, "read", req.headers, url);
        if (!auth.ok) return new Response(auth.error || "Unauthorized", { status: auth.status ?? 401 });
        const upgraded = srv.upgrade(req, {
          data: {
            cellId: cell.id,
            sessionId: crypto.randomUUID(),
            alias: auth.principalAlias || url.searchParams.get("alias") || "@guest",
            color: url.searchParams.get("color") || "#0ea5e9",
            activeView: url.searchParams.get("view") || "overview",
          },
        });
        return upgraded ? undefined : new Response("WebSocket upgrade failed", { status: 500 });
      }
      return host.handleRequest(req);
    },
    websocket: {
      async open(ws) {
        const cell = host.getCell(ws.data.cellId);
        let set = socketsByCell.get(cell.id);
        if (!set) {
          set = new Set();
          socketsByCell.set(cell.id, set);
        }
        set.add(ws);
        cell.presence.set(ws.data.sessionId, {
          sessionId: ws.data.sessionId,
          alias: ws.data.alias,
          color: ws.data.color,
          activeView: ws.data.activeView,
          connectedAt: new Date().toISOString(),
        });
        const st = await host.buildState(cell);
        ws.send(JSON.stringify({ type: "cell:sync", ...st }));
      },
      message(ws, message) {
        try {
          const parsed = JSON.parse(String(message));
          if (parsed?.type === "ping") ws.send(JSON.stringify({ type: "pong" }));
        } catch {
          // ignore malformed frames
        }
      },
      close(ws) {
        socketsByCell.get(ws.data.cellId)?.delete(ws);
        const cell = host.getCell(ws.data.cellId);
        cell.presence.delete(ws.data.sessionId);
      },
    },
  });

  return {
    server,
    port: server.port,
    close() {
      server.stop(true);
      host.closeAll();
    },
  };
}

if (import.meta.main) {
  const srv = createBunHostServer();
  console.log(`Bun Sovereign Cell host listening at http://127.0.0.1:${srv.port}`);
}

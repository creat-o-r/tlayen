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
import type { AccessCheckResult } from "../src/kernel/access";
import { normalizeCellId } from "../src/runtime/routing";
import {
  createStandaloneHost,
  type SocketEvictionRule,
  type SocketPayloadBuilder,
} from "../src/runtime/standalone-host";
import { BunSqliteFactLogStore, deleteSqliteDatabaseFiles } from "./bun-sqlite-store";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const PUBLIC_DIR = fs.realpathSync(path.join(ROOT, "public"));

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
  auth: AccessCheckResult;
}

function shouldEvictSocket(data: BunWsData, rule: SocketEvictionRule): boolean {
  if (rule.all) return true;
  if (rule.sessionId && data.sessionId === rule.sessionId) return true;
  if (rule.deviceId && (data as unknown as { deviceId?: string }).deviceId === rule.deviceId) {
    return true;
  }
  if (rule.requireAuthenticated && !data.auth?.authenticated) return true;
  if (rule.revokedTokenId && data.auth?.tokenId === rule.revokedTokenId) return true;
  if (
    rule.revokedGrantJti &&
    (data.auth?.grantJti === rule.revokedGrantJti ||
      data.auth?.grantChainJtis?.includes(rule.revokedGrantJti))
  ) {
    return true;
  }
  return false;
}

export function createBunHostServer(opts?: {
  port?: number;
  host?: string;
  dataDir?: string;
  customDomainsJson?: string;
  trustProxy?: boolean;
  allowSandboxOtp?: boolean;
}) {
  const port = opts?.port ?? Number(process.env.PORT || 8788);
  const hostname = opts?.host ?? process.env.HOST ?? "127.0.0.1";
  const dataDir = opts?.dataDir ?? process.env.TLAYEN_DATA_DIR ?? path.join(ROOT, ".tlayen-bun-data");
  fs.mkdirSync(dataDir, { recursive: true });

  const socketsByCell = new Map<string, Set<Bun.ServerWebSocket<BunWsData>>>();
  const broadcastWs = (
    cellId: string,
    buildPayload: SocketPayloadBuilder,
    excludeSessionId?: string,
  ) => {
    const sockets = socketsByCell.get(cellId);
    if (!sockets || sockets.size === 0) return;
    for (const ws of sockets) {
      if (excludeSessionId && ws.data.sessionId === excludeSessionId) continue;
      Promise.resolve(buildPayload(ws.data.auth))
        .then((msg) => {
          if (msg) {
            try {
              ws.send(JSON.stringify(msg));
            } catch {
              // ignore closed socket
            }
          }
        })
        .catch(() => {
          // ignore closed socket
        });
    }
  };

  const evictWs = (cellId: string, rule: SocketEvictionRule) => {
    const sockets = socketsByCell.get(cellId);
    if (!sockets) return;
    for (const ws of [...sockets]) {
      if (!shouldEvictSocket(ws.data, rule)) continue;
      try {
        ws.close(rule.code ?? 4001, rule.reason ?? "Session invalidated");
      } catch {
        // ignore
      }
      sockets.delete(ws);
    }
    if (sockets.size === 0) socketsByCell.delete(cellId);
  };

  const host = createStandaloneHost({
    createStore: (cellId) => new BunSqliteFactLogStore(path.join(dataDir, `${cellId}.sqlite`)),
    deleteStore: (cellId) => deleteSqliteDatabaseFiles(path.join(dataDir, `${cellId}.sqlite`)),
    readBaseHtml: async () => fs.readFileSync(path.join(PUBLIC_DIR, "index.html"), "utf8"),
    readStaticAsset: async (pathname) => {
      const relPath = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
      const candidate = path.resolve(PUBLIC_DIR, relPath);
      if (!fs.existsSync(candidate)) return null;
      let realCandidate: string;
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
        return new Response(Bun.file(realCandidate), {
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
    customDomainsJson: opts?.customDomainsJson ?? process.env.CUSTOM_DOMAINS_JSON ?? "",
    trustProxy: opts?.trustProxy ?? process.env.TRUST_PROXY === "1",
    rootCellId: process.env.ROOT_CELL_ID ?? null,
    allowSandboxOtp: opts?.allowSandboxOtp ?? process.env.MAIL_SANDBOX_RETURN_OTP === "1",
    onBroadcast: broadcastWs,
    onEvictSockets: evictWs,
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
            auth,
          },
        });
        return upgraded ? undefined : new Response("WebSocket upgrade failed", { status: 500 });
      }
      return host.handleRequest(req);
    },
    websocket: {
      async open(ws) {
        const cell = host.getLoadedCell(ws.data.cellId) ?? host.getCell(ws.data.cellId);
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
        const st = await host.buildState(cell, ws.data.auth);
        ws.send(JSON.stringify({ type: "cell:sync", sessionId: ws.data.sessionId, ...st }));
      },
      message(ws, message) {
        const text = String(message);
        if (text === "ping") {
          ws.send("pong");
          return;
        }
        try {
          const parsed = JSON.parse(text);
          if (parsed?.type === "ping") ws.send(JSON.stringify({ type: "pong" }));
        } catch {
          // ignore malformed frames
        }
      },
      close(ws) {
        const set = socketsByCell.get(ws.data.cellId);
        if (set) {
          set.delete(ws);
          if (set.size === 0) socketsByCell.delete(ws.data.cellId);
        }
        // Never call getCell() on close so closed sockets cannot resurrect deleted cells
        const cell = host.getLoadedCell(ws.data.cellId);
        cell?.presence.delete(ws.data.sessionId);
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
  console.log(`Bun Sovereign Cell host listening at http://${process.env.HOST || "127.0.0.1"}:${srv.port}`);
}

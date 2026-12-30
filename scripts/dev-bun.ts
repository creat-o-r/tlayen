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
import { createStandaloneHost } from "../src/runtime/standalone-host";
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
  sessionId: string;
  ticket: {
    cellId: string;
    auth: AccessCheckResult;
    deviceId?: string;
    tabId?: string;
    platformLabel?: string;
    formFactor?: string;
    activeView: string;
    alias: string;
    color: string;
    mcpClient: boolean;
    isAutomation: boolean;
    pendingApproval: boolean;
  };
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
  });

  const server = Bun.serve<BunWsData>({
    port,
    hostname,
    async fetch(req, srv) {
      const url = new URL(req.url);
      if (url.pathname.startsWith("/ws/cells/")) {
        const match = /^\/ws\/cells\/([^/]+)$/.exec(url.pathname);
        if (!match) return new Response("Invalid WebSocket path", { status: 400 });
        const ticket = await host.ws.authorize(decodeURIComponent(match[1]), req.headers, url);
        if (!ticket.ok) {
          return new Response(ticket.error || "Unauthorized", { status: ticket.status ?? 401 });
        }
        const upgraded = srv.upgrade(req, {
          data: {
            sessionId: crypto.randomUUID(),
            ticket,
          },
        });
        return upgraded ? undefined : new Response("WebSocket upgrade failed", { status: 500 });
      }
      return host.handleRequest(req);
    },
    websocket: {
      async open(ws) {
        await host.ws.open(
          ws.data.ticket,
          {
            send: (json) => {
              try {
                ws.send(json);
              } catch {
                // ignore closed socket
              }
            },
            close: (code, reason) => {
              try {
                ws.close(code, reason);
              } catch {
                // ignore already-closing socket
              }
            },
          },
          ws.data.sessionId,
        );
      },
      async message(ws, message) {
        const payload =
          typeof message === "string"
            ? message
            : message instanceof ArrayBuffer
              ? message
              : Buffer.from(message).toString("utf8");
        await host.ws.message(ws.data.ticket.cellId, ws.data.sessionId, payload);
      },
      close(ws) {
        host.ws.close(ws.data.ticket.cellId, ws.data.sessionId);
      },
    },
  });

  return {
    server,
    port: server.port,
    close() {
      host.closeAll();
      server.stop(true);
    },
  };
}

if (import.meta.main) {
  const srv = createBunHostServer();
  console.log(`Bun Sovereign Cell host listening at http://${process.env.HOST || "127.0.0.1"}:${srv.port}`);
  const shutdown = (sig: string) => {
    console.log(`Received ${sig}, closing Bun Sovereign Cell server...`);
    srv.close();
    process.exit(0);
  };
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

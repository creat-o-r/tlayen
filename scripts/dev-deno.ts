/**
 * Thin Native Deno 2 Sovereign Cell Host Adapter (`npm run dev:deno`)
 *
 * Delegates 100% of REST API, ScopeLens, Archive, 3-Tier Identity Ladder, Custom-Domain
 * Proxy, WebSocket protocol (`host.ws`), Federation Manifest, and Multi-Cell ViewKernel
 * SSR to `src/runtime/standalone-host.ts`.
 * Provides only Deno transport (`Deno.serve` + `Deno.upgradeWebSocket`) and `node:sqlite`.
 */

// @ts-nocheck — Deno globals are provided by the Deno 2 runtime (excluded from Node/Workers tsconfig).
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { SqliteFactLogStore, type SqlExecutor, type SqlParamValue } from "../src/runtime/sqlite-store.ts";
import { createStandaloneHost } from "../src/runtime/standalone-host.ts";

function normalizeBinding(value: unknown): string | number | null | Uint8Array {
  if (value === undefined || value === null) return null;
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  if (value instanceof Uint8Array) return value;
  if (typeof value === "number" || typeof value === "string") return value;
  return String(value);
}

function createDenoSqlExecutor(db: DatabaseSync): SqlExecutor {
  return {
    exec<T extends Record<string, SqlParamValue> = Record<string, SqlParamValue>>(
      query: string,
      ...bindings: unknown[]
    ): { toArray(): T[] } {
      const trimmed = String(query || "").trim();
      const isMulti = bindings.length === 0 && trimmed.includes(";") && /;\s*\S/.test(trimmed);
      if (isMulti) {
        db.exec(trimmed);
        return { toArray: () => [] };
      }
      const norm = bindings.map(normalizeBinding);
      const returnsRows = /^(SELECT|PRAGMA|WITH)\b/i.test(trimmed) || /\bRETURNING\b/i.test(trimmed);
      const stmt = db.prepare(trimmed);
      if (returnsRows) {
        return { toArray: () => stmt.all(...norm) as T[] };
      }
      stmt.run(...norm);
      return { toArray: () => [] };
    },
  };
}

function deleteSqliteDatabaseFiles(dbPath: string): void {
  if (!dbPath || dbPath === ":memory:") return;
  for (const suffix of ["", "-wal", "-shm"]) {
    const candidate = `${dbPath}${suffix}`;
    try {
      if (fs.existsSync(candidate)) fs.unlinkSync(candidate);
    } catch {
      // ignore races
    }
  }
}

class DenoSqliteFactLogStore extends SqliteFactLogStore {
  private readonly db: DatabaseSync;
  public readonly dbPath: string;

  constructor(dbPath = ":memory:") {
    if (dbPath !== ":memory:") fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    const db = new DatabaseSync(dbPath);
    db.exec(
      "PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA busy_timeout = 5000; PRAGMA temp_store = MEMORY;",
    );
    super(createDenoSqlExecutor(db));
    this.db = db;
    this.dbPath = dbPath;
    this.initSchema();
  }

  close(): void {
    try {
      this.db.exec("PRAGMA wal_checkpoint(TRUNCATE);");
    } catch {
      // ignore on :memory:
    }
    this.db.close();
  }
}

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

export function createDenoHostServer(opts?: {
  port?: number;
  host?: string;
  dataDir?: string;
  customDomainsJson?: string;
  trustProxy?: boolean;
  allowSandboxOtp?: boolean;
}) {
  const port = opts?.port ?? Number(Deno.env.get("PORT") || 8789);
  const hostname = opts?.host ?? Deno.env.get("HOST") ?? "127.0.0.1";
  const dataDir =
    opts?.dataDir ?? Deno.env.get("TLAYEN_DATA_DIR") ?? path.join(ROOT, ".tlayen-deno-data");
  fs.mkdirSync(dataDir, { recursive: true });

  const host = createStandaloneHost({
    createStore: (cellId) => new DenoSqliteFactLogStore(path.join(dataDir, `${cellId}.sqlite`)),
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
    customDomainsJson: opts?.customDomainsJson ?? Deno.env.get("CUSTOM_DOMAINS_JSON") ?? "",
    trustProxy: opts?.trustProxy ?? Deno.env.get("TRUST_PROXY") === "1",
    rootCellId: Deno.env.get("ROOT_CELL_ID") ?? null,
    allowSandboxOtp: opts?.allowSandboxOtp ?? Deno.env.get("MAIL_SANDBOX_RETURN_OTP") === "1",
  });

  const controller = new AbortController();
  const server = Deno.serve({ port, hostname, signal: controller.signal }, async (req) => {
    const url = new URL(req.url);
    if (url.pathname.startsWith("/ws/cells/")) {
      const match = /^\/ws\/cells\/([^/]+)$/.exec(url.pathname);
      if (!match) return new Response("Invalid WebSocket path", { status: 400 });
      const ticket = await host.ws.authorize(decodeURIComponent(match[1]), req.headers, url);
      if (!ticket.ok) {
        return new Response(ticket.error || "Unauthorized", { status: ticket.status ?? 401 });
      }
      const { socket, response } = Deno.upgradeWebSocket(req);
      const sessionId = crypto.randomUUID();
      socket.onopen = () => {
        host.ws
          .open(
            ticket,
            {
              send: (json) => {
                if (socket.readyState === WebSocket.OPEN) socket.send(json);
              },
              close: (code, reason) => {
                try {
                  socket.close(code, reason);
                } catch {
                  // ignore already-closing socket
                }
              },
            },
            sessionId,
          )
          .catch(() => {
            try {
              socket.close(1011, "WebSocket open error");
            } catch {
              // ignore
            }
          });
      };
      socket.onmessage = (ev) => {
        const payload =
          typeof ev.data === "string"
            ? ev.data
            : ev.data instanceof ArrayBuffer
              ? ev.data
              : String(ev.data);
        host.ws.message(ticket.cellId, sessionId, payload).catch(() => {
          // ignore closed socket
        });
      };
      socket.onclose = () => host.ws.close(ticket.cellId, sessionId);
      socket.onerror = () => host.ws.close(ticket.cellId, sessionId);
      return response;
    }
    return host.handleRequest(req);
  });

  return {
    server,
    port,
    close() {
      host.closeAll();
      controller.abort();
    },
  };
}

if (import.meta.main) {
  const srv = createDenoHostServer();
  console.log(`Deno Sovereign Cell host listening at http://${Deno.env.get("HOST") || "127.0.0.1"}:${srv.port}`);
  const shutdown = () => {
    srv.close();
    Deno.exit(0);
  };
  Deno.addSignalListener("SIGINT", shutdown);
  Deno.addSignalListener("SIGTERM", shutdown);
}

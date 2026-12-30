/**
 * Layer 6 Node 22 SQLite Physical Port (`node:sqlite` -> canonical `SqliteFactLogStore`)
 *
 * Supplies ONLY the 1-method `SqlExecutor` physical port to the ONE canonical
 * `SqliteFactLogStore` (`src/runtime/sqlite-store.ts`), guaranteeing 100% 14-table
 * schema, index, `detachEventPayload(seq)`, `ShredKeyStore`, and `hasEventWithSignature`
 * parity with Cloudflare Durable Objects and Bun 1.2.
 */

import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

function normalizeBinding(value) {
  if (value === undefined || value === null) return null;
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  if (value instanceof Uint8Array) return value;
  if (typeof value === "number" || typeof value === "string") return value;
  return String(value);
}

export function createNodeSqlExecutor(db) {
  return {
    exec(query, ...bindings) {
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
        const rows = stmt.all(...norm);
        return { toArray: () => rows };
      }
      stmt.run(...norm);
      return { toArray: () => [] };
    },
  };
}

export function deleteSqliteDatabaseFiles(dbPath) {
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

async function loadCanonicalSqliteStoreClass() {
  const prebuiltPath = path.join(ROOT, "dist", "sqlite-store.mjs");
  if (fs.existsSync(prebuiltPath)) {
    const mod = await import(prebuiltPath);
    return mod.SqliteFactLogStore;
  }
  const { build } = await import("esbuild");
  const res = await build({
    entryPoints: [path.join(ROOT, "src", "runtime", "sqlite-store.ts")],
    bundle: true,
    format: "esm",
    platform: "node",
    target: "node22",
    write: false,
  });
  const code = res.outputFiles[0].text;
  const dataUrl = `data:text/javascript;base64,${Buffer.from(code, "utf8").toString("base64")}`;
  const mod = await import(dataUrl);
  return mod.SqliteFactLogStore;
}

const CanonicalSqliteFactLogStore = await loadCanonicalSqliteStoreClass();

export class NodeSqliteFactLogStore extends CanonicalSqliteFactLogStore {
  constructor(dbPath = ":memory:") {
    if (dbPath !== ":memory:") {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    }
    const db = new DatabaseSync(dbPath);
    db.exec(
      "PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA busy_timeout = 5000; PRAGMA temp_store = MEMORY;",
    );
    super(createNodeSqlExecutor(db));
    this.db = db;
    this.dbPath = dbPath;
    this.initSchema();
  }

  close() {
    try {
      this.db.exec("PRAGMA wal_checkpoint(TRUNCATE);");
    } catch {
      // ignore on :memory:
    }
    this.db.close();
  }
}

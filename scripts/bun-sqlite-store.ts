/**
 * Layer 6 Bun SQLite Physical Port (`bun:sqlite` -> canonical `SqliteFactLogStore`)
 *
 * Supplies ONLY the 1-method `SqlExecutor` physical port to the ONE canonical
 * `SqliteFactLogStore` (`src/runtime/sqlite-store.ts`), guaranteeing 100% 14-table
 * schema, index, `detachEventPayload(seq)`, `ShredKeyStore`, and `hasEventWithSignature`
 * parity with Cloudflare Durable Objects and Node 22.
 */

import { Database } from "bun:sqlite";
import fs from "node:fs";
import path from "node:path";
import { SqliteFactLogStore, type SqlExecutor, type SqlParamValue } from "../src/runtime/sqlite-store";

function normalizeBinding(value: unknown): string | number | null | Uint8Array {
  if (value === undefined || value === null) return null;
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  if (value instanceof Uint8Array) return value;
  if (typeof value === "number" || typeof value === "string") return value;
  return String(value);
}

export function createBunSqlExecutor(db: Database): SqlExecutor {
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
      const stmt = db.query(trimmed);
      if (returnsRows) {
        const rows = stmt.all(...norm) as T[];
        return { toArray: () => rows };
      }
      stmt.run(...norm);
      return { toArray: () => [] };
    },
  };
}

export function deleteSqliteDatabaseFiles(dbPath: string): void {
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

export class BunSqliteFactLogStore extends SqliteFactLogStore {
  private readonly db: Database;
  public readonly dbPath: string;

  constructor(dbPath = ":memory:") {
    if (dbPath !== ":memory:") {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    }
    const db = new Database(dbPath, { create: true });
    db.exec(
      "PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA busy_timeout = 5000; PRAGMA temp_store = MEMORY;",
    );
    super(createBunSqlExecutor(db));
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

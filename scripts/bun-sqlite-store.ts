/**
 * Layer 3 Adapter (Bun Host): Persistent SQLite FactLogStore & ShredKeyStore
 * Uses Bun's built-in `bun:sqlite` (`Database`) with WAL mode so self-hosted Bun Cells
 * survive restarts at native C speed with zero external DB dependencies.
 */

import { Database } from "bun:sqlite";
import fs from "node:fs";
import path from "node:path";
import type {
  EventCausality,
  EventEncryptionMeta,
  FactLogStore,
  NewStoredEvent,
  ShredKeyMeta,
  ShredKeyRecord,
  ShredKeyStore,
  StoredEvent,
  StoredProjectionCheckpoint,
} from "../src/kernel/storage";
import { generateSubjectShredKey } from "../src/kernel/identity";

function parseJsonOrUndefined<T>(raw: unknown): T | undefined {
  if (raw === null || raw === undefined || raw === "") return undefined;
  try {
    return JSON.parse(String(raw)) as T;
  } catch {
    return undefined;
  }
}

function mapEventRow(row: Record<string, unknown>): StoredEvent {
  let parents = [String(row.prev_hash)];
  if (row.parents_json) {
    const parsed = parseJsonOrUndefined<unknown[]>(row.parents_json);
    if (Array.isArray(parsed) && parsed.length > 0) {
      parents = parsed.map((p) => String(p));
    }
  }
  const payloadDetached = Number(row.payload_detached ?? 0) === 1;
  return {
    seq: Number(row.seq),
    id: String(row.id),
    cellId: String(row.cell_id),
    intentId: String(row.intent_id),
    appId: String(row.app_id),
    schemaVersion: Number(row.schema_version ?? 1),
    effectiveDate: String(row.effective_date),
    createdAt: String(row.created_at),
    actorId: String(row.actor_id),
    actorAlias: String(row.actor_alias),
    ...(row.actor_pub_key ? { actorPubKey: String(row.actor_pub_key) } : {}),
    ...(row.actor_sig ? { actorSig: String(row.actor_sig) } : {}),
    ...(row.signed_payload_json
      ? { signedPayload: parseJsonOrUndefined<Record<string, unknown>>(row.signed_payload_json) }
      : {}),
    ...(row.idempotency_key ? { idempotencyKey: String(row.idempotency_key) } : {}),
    ...(row.causality_json
      ? { causality: parseJsonOrUndefined<EventCausality>(row.causality_json) }
      : {}),
    ...(row.encryption_json
      ? { encryption: parseJsonOrUndefined<EventEncryptionMeta>(row.encryption_json) }
      : {}),
    payloadDigest: String(row.payload_digest),
    ...(payloadDetached ? { payloadDetached: true } : {}),
    payload: payloadDetached ? {} : parseJsonOrUndefined<Record<string, unknown>>(row.payload_json) ?? {},
    parents,
    prevHash: String(row.prev_hash),
    hash: String(row.hash),
  };
}

export class BunSqliteFactLogStore implements FactLogStore, ShredKeyStore {
  private readonly db: Database;
  readonly dbPath: string;

  constructor(dbPath = ":memory:") {
    this.dbPath = dbPath;
    if (dbPath !== ":memory:") {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    }
    this.db = new Database(dbPath, { create: true });
    this.initSchema();
  }

  private initSchema(): void {
    if (this.dbPath !== ":memory:") {
      this.db.exec("PRAGMA journal_mode = WAL;");
    }
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS events (
        seq INTEGER PRIMARY KEY AUTOINCREMENT,
        id TEXT NOT NULL UNIQUE,
        cell_id TEXT NOT NULL,
        intent_id TEXT NOT NULL,
        app_id TEXT NOT NULL,
        schema_version INTEGER NOT NULL DEFAULT 1,
        effective_date TEXT NOT NULL,
        created_at TEXT NOT NULL,
        actor_id TEXT NOT NULL,
        actor_alias TEXT NOT NULL,
        actor_pub_key TEXT,
        actor_sig TEXT,
        signed_payload_json TEXT,
        idempotency_key TEXT,
        causality_json TEXT,
        encryption_json TEXT,
        payload_digest TEXT NOT NULL,
        payload_detached INTEGER NOT NULL DEFAULT 0,
        payload_json TEXT NOT NULL,
        parents_json TEXT NOT NULL,
        prev_hash TEXT NOT NULL,
        hash TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_events_effective ON events (effective_date, seq);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_events_idem ON events (idempotency_key) WHERE idempotency_key IS NOT NULL;
      CREATE TABLE IF NOT EXISTS cell_checkpoints (
        slot TEXT PRIMARY KEY,
        seq INTEGER NOT NULL,
        head_hash TEXT NOT NULL,
        checkpoint_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS cell_shred_keys (
        key_id TEXT PRIMARY KEY,
        subject_ref TEXT NOT NULL,
        key_b64url TEXT,
        created_at TEXT NOT NULL,
        destroyed_at TEXT,
        destroyed_by TEXT
      );
      CREATE TABLE IF NOT EXISTS cell_meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
    `);
  }

  close(): void {
    this.db.close();
  }

  getAllEvents(): StoredEvent[] {
    const rows = this.db.query("SELECT * FROM events ORDER BY seq ASC").all() as Record<string, unknown>[];
    return rows.map(mapEventRow);
  }

  getEventsAfter(afterSeq: number): StoredEvent[] {
    const rows = this.db
      .query("SELECT * FROM events WHERE seq > ? ORDER BY seq ASC")
      .all(afterSeq) as Record<string, unknown>[];
    return rows.map(mapEventRow);
  }

  getEventsPaginated(opts?: {
    afterSeq?: number;
    beforeSeq?: number;
    limit?: number;
  }): {
    events: StoredEvent[];
    hasMore: boolean;
    nextAfterSeq: number | null;
    totalCount: number;
  } {
    const safeLimit = Math.max(1, Math.min(500, Math.floor(Number(opts?.limit) || 100)));
    const totalCount = this.getEventCount();
    const clauses: string[] = [];
    const params: (string | number | null)[] = [];
    if (typeof opts?.afterSeq === "number" && Number.isFinite(opts.afterSeq)) {
      clauses.push("seq > ?");
      params.push(Math.floor(opts.afterSeq));
    }
    if (typeof opts?.beforeSeq === "number" && Number.isFinite(opts.beforeSeq)) {
      clauses.push("seq < ?");
      params.push(Math.floor(opts.beforeSeq));
    }
    const where = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
    const rows = this.db
      .query(`SELECT * FROM events ${where} ORDER BY seq ASC LIMIT ?`)
      .all(...params, safeLimit + 1) as Record<string, unknown>[];
    const hasMore = rows.length > safeLimit;
    const sliced = hasMore ? rows.slice(0, safeLimit) : rows;
    const events = sliced.map(mapEventRow);
    const nextAfterSeq = hasMore && events.length > 0 ? events[events.length - 1].seq : null;
    return { events, hasMore, nextAfterSeq, totalCount };
  }

  getEventCount(): number {
    const row = this.db.query("SELECT COUNT(*) AS cnt FROM events").get() as { cnt?: number } | null;
    return row ? Number(row.cnt ?? 0) : 0;
  }

  getLastEvent(): StoredEvent | null {
    const row = this.db.query("SELECT * FROM events ORDER BY seq DESC LIMIT 1").get() as Record<string, unknown> | null;
    return row ? mapEventRow(row) : null;
  }

  findEventById(eventId: string): StoredEvent | null {
    const row = this.db
      .query("SELECT * FROM events WHERE id = ? LIMIT 1")
      .get(eventId) as Record<string, unknown> | null;
    return row ? mapEventRow(row) : null;
  }

  findEventByIdempotencyKey(key: string): StoredEvent | null {
    const row = this.db
      .query("SELECT * FROM events WHERE idempotency_key = ? LIMIT 1")
      .get(key) as Record<string, unknown> | null;
    return row ? mapEventRow(row) : null;
  }

  appendEvent(event: NewStoredEvent): StoredEvent {
    const parents =
      Array.isArray(event.parents) && event.parents.length > 0 ? [...event.parents] : [event.prevHash];
    const schemaVersion =
      typeof event.schemaVersion === "number" && Number.isInteger(event.schemaVersion) && event.schemaVersion >= 1
        ? event.schemaVersion
        : 1;
    const payloadDetached = event.payloadDetached === true ? 1 : 0;
    const res = this.db
      .query(
        `INSERT INTO events (
          id, cell_id, intent_id, app_id, schema_version, effective_date, created_at,
          actor_id, actor_alias, actor_pub_key, actor_sig, signed_payload_json,
          idempotency_key, causality_json, encryption_json, payload_digest, payload_detached,
          payload_json, parents_json, prev_hash, hash
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        event.id,
        event.cellId,
        event.intentId,
        event.appId,
        schemaVersion,
        event.effectiveDate,
        event.createdAt,
        event.actorId,
        event.actorAlias,
        event.actorPubKey ?? null,
        event.actorSig ?? null,
        event.signedPayload ? JSON.stringify(event.signedPayload) : null,
        event.idempotencyKey ?? null,
        event.causality ? JSON.stringify(event.causality) : null,
        event.encryption ? JSON.stringify(event.encryption) : null,
        event.payloadDigest,
        payloadDetached,
        payloadDetached ? "{}" : JSON.stringify(event.payload ?? {}),
        JSON.stringify(parents),
        event.prevHash,
        event.hash,
      );
    return {
      ...event,
      schemaVersion,
      parents,
      seq: Number(res.lastInsertRowid),
    };
  }

  detachEventPayload(eventId: string): boolean {
    const res = this.db
      .query("UPDATE events SET payload_detached = 1, payload_json = '{}' WHERE id = ?")
      .run(eventId);
    if (res.changes > 0) {
      this.clearCheckpoint();
      return true;
    }
    return false;
  }

  getCheckpoint(): StoredProjectionCheckpoint | null {
    const row = this.db
      .query("SELECT checkpoint_json FROM cell_checkpoints WHERE slot = 'latest' LIMIT 1")
      .get() as { checkpoint_json?: string } | null;
    if (!row?.checkpoint_json) return null;
    return parseJsonOrUndefined<StoredProjectionCheckpoint>(row.checkpoint_json) ?? null;
  }

  saveCheckpoint(cp: StoredProjectionCheckpoint): void {
    this.db
      .query(
        `INSERT INTO cell_checkpoints (slot, seq, head_hash, checkpoint_json, updated_at)
         VALUES ('latest', ?, ?, ?, ?)
         ON CONFLICT(slot) DO UPDATE SET
           seq = excluded.seq,
           head_hash = excluded.head_hash,
           checkpoint_json = excluded.checkpoint_json,
           updated_at = excluded.updated_at`,
      )
      .run(cp.seq, cp.headHash, JSON.stringify(cp), cp.createdAt ?? new Date().toISOString());
  }

  clearCheckpoint(): void {
    this.db.query("DELETE FROM cell_checkpoints").run();
  }

  getMeta(key: string): string | null {
    const row = this.db
      .query("SELECT value FROM cell_meta WHERE key = ? LIMIT 1")
      .get(key) as { value?: string } | null;
    return row && row.value !== undefined ? String(row.value) : null;
  }

  setMeta(key: string, value: string): void {
    this.db
      .query(
        `INSERT INTO cell_meta (key, value) VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      )
      .run(key, String(value));
  }

  ensureKey(subjectRef: string, keyId?: string): ShredKeyRecord {
    const cleanSubject = subjectRef.trim();
    const id = (keyId?.trim() || `shk_${cleanSubject.replace(/[^a-zA-Z0-9._-]/g, "_")}`).slice(0, 64);
    const existing = this.getKey(id);
    if (existing) return existing;
    const now = new Date().toISOString();
    const rec: ShredKeyRecord = {
      keyId: id,
      subjectRef: cleanSubject,
      keyB64Url: generateSubjectShredKey(),
      createdAt: now,
      destroyedAt: null,
      destroyedBy: null,
    };
    this.db
      .query(
        `INSERT INTO cell_shred_keys (key_id, subject_ref, key_b64url, created_at, destroyed_at, destroyed_by)
         VALUES (?, ?, ?, ?, NULL, NULL)`,
      )
      .run(rec.keyId, rec.subjectRef, rec.keyB64Url, rec.createdAt);
    return rec;
  }

  getKey(keyId: string): ShredKeyRecord | null {
    const row = this.db
      .query("SELECT * FROM cell_shred_keys WHERE key_id = ? LIMIT 1")
      .get(keyId) as Record<string, unknown> | null;
    if (!row) return null;
    return {
      keyId: String(row.key_id),
      subjectRef: String(row.subject_ref),
      keyB64Url: row.key_b64url ? String(row.key_b64url) : null,
      createdAt: String(row.created_at),
      destroyedAt: row.destroyed_at ? String(row.destroyed_at) : null,
      destroyedBy: row.destroyed_by ? String(row.destroyed_by) : null,
    };
  }

  destroyKey(keyId: string, actorAlias: string): boolean {
    const res = this.db
      .query(
        `UPDATE cell_shred_keys
         SET key_b64url = NULL, destroyed_at = ?, destroyed_by = ?
         WHERE key_id = ? AND destroyed_at IS NULL`,
      )
      .run(new Date().toISOString(), actorAlias, keyId);
    return res.changes > 0;
  }

  listKeys(): ShredKeyMeta[] {
    const rows = this.db
      .query("SELECT * FROM cell_shred_keys ORDER BY created_at DESC")
      .all() as Record<string, unknown>[];
    return rows.map((row) => ({
      keyId: String(row.key_id),
      subjectRef: String(row.subject_ref),
      createdAt: String(row.created_at),
      destroyedAt: row.destroyed_at ? String(row.destroyed_at) : null,
      destroyedBy: row.destroyed_by ? String(row.destroyed_by) : null,
    }));
  }
}

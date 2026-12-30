/**
 * Layer 3 Adapter (Local Node 22 Host): Persistent SQLite FactLogStore & ShredKeyStore
 * Uses Node 22's built-in `node:sqlite` (`DatabaseSync`) with WAL mode so local dev Cells
 * survive server restarts with zero external database dependencies.
 */

import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

function parseJsonOrUndefined(raw) {
  if (raw === null || raw === undefined || raw === "") return undefined;
  try {
    return JSON.parse(String(raw));
  } catch {
    return undefined;
  }
}

function mapEventRow(row) {
  let parents = [String(row.prev_hash)];
  if (row.parents_json) {
    const parsed = parseJsonOrUndefined(row.parents_json);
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
    ...(row.signed_payload_json ? { signedPayload: parseJsonOrUndefined(row.signed_payload_json) } : {}),
    ...(row.idempotency_key ? { idempotencyKey: String(row.idempotency_key) } : {}),
    ...(row.causality_json ? { causality: parseJsonOrUndefined(row.causality_json) } : {}),
    ...(row.encryption_json ? { encryption: parseJsonOrUndefined(row.encryption_json) } : {}),
    payloadDigest: String(row.payload_digest),
    ...(payloadDetached ? { payloadDetached: true } : {}),
    payload: payloadDetached ? {} : parseJsonOrUndefined(row.payload_json) ?? {},
    parents,
    prevHash: String(row.prev_hash),
    hash: String(row.hash),
  };
}

export class NodeSqliteFactLogStore {
  constructor(dbPath = ":memory:") {
    this.dbPath = dbPath;
    if (dbPath !== ":memory:") {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    this.initSchema();
  }

  initSchema() {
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

  close() {
    this.db.close();
  }

  getAllEvents() {
    const rows = this.db.prepare("SELECT * FROM events ORDER BY seq ASC").all();
    return rows.map(mapEventRow);
  }

  getEventsAfter(seq) {
    const rows = this.db.prepare("SELECT * FROM events WHERE seq > ? ORDER BY seq ASC").all(seq);
    return rows.map(mapEventRow);
  }

  getEventsPaginated({ afterSeq, beforeSeq, limit = 100 } = {}) {
    const safeLimit = Math.max(1, Math.min(500, Math.floor(Number(limit) || 100)));
    const totalCount = this.getEventCount();
    const clauses = [];
    const params = [];
    if (typeof afterSeq === "number" && Number.isFinite(afterSeq)) {
      clauses.push("seq > ?");
      params.push(Math.floor(afterSeq));
    }
    if (typeof beforeSeq === "number" && Number.isFinite(beforeSeq)) {
      clauses.push("seq < ?");
      params.push(Math.floor(beforeSeq));
    }
    const where = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
    const rows = this.db
      .prepare(`SELECT * FROM events ${where} ORDER BY seq ASC LIMIT ?`)
      .all(...params, safeLimit + 1);
    const hasMore = rows.length > safeLimit;
    const sliced = hasMore ? rows.slice(0, safeLimit) : rows;
    const events = sliced.map(mapEventRow);
    const nextAfterSeq = hasMore && events.length > 0 ? events[events.length - 1].seq : null;
    return { events, hasMore, nextAfterSeq, totalCount };
  }

  getEventCount() {
    const row = this.db.prepare("SELECT COUNT(*) AS cnt FROM events").get();
    return row ? Number(row.cnt) : 0;
  }

  getLastEvent() {
    const row = this.db.prepare("SELECT * FROM events ORDER BY seq DESC LIMIT 1").get();
    return row ? mapEventRow(row) : null;
  }

  findEventById(eventId) {
    const row = this.db.prepare("SELECT * FROM events WHERE id = ? LIMIT 1").get(eventId);
    return row ? mapEventRow(row) : null;
  }

  findEventByIdempotencyKey(key) {
    const row = this.db.prepare("SELECT * FROM events WHERE idempotency_key = ? LIMIT 1").get(key);
    return row ? mapEventRow(row) : null;
  }

  appendEvent(event) {
    const parents =
      Array.isArray(event.parents) && event.parents.length > 0 ? [...event.parents] : [event.prevHash];
    const schemaVersion =
      typeof event.schemaVersion === "number" && Number.isInteger(event.schemaVersion) && event.schemaVersion >= 1
        ? event.schemaVersion
        : 1;
    const payloadDetached = event.payloadDetached === true ? 1 : 0;
    const res = this.db
      .prepare(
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

  detachEventPayload(eventId) {
    const res = this.db
      .prepare("UPDATE events SET payload_detached = 1, payload_json = '{}' WHERE id = ?")
      .run(eventId);
    if (res.changes > 0) {
      this.clearCheckpoint();
      return true;
    }
    return false;
  }

  getCheckpoint() {
    const row = this.db.prepare("SELECT checkpoint_json FROM cell_checkpoints WHERE slot = 'latest' LIMIT 1").get();
    if (!row) return null;
    return parseJsonOrUndefined(row.checkpoint_json) ?? null;
  }

  saveCheckpoint(cp) {
    this.db
      .prepare(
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

  clearCheckpoint() {
    this.db.prepare("DELETE FROM cell_checkpoints").run();
  }

  reset() {
    this.db.exec("DELETE FROM events; DELETE FROM cell_checkpoints;");
  }

  getMeta(key) {
    const row = this.db.prepare("SELECT value FROM cell_meta WHERE key = ? LIMIT 1").get(key);
    return row ? String(row.value) : null;
  }

  setMeta(key, value) {
    this.db
      .prepare(
        `INSERT INTO cell_meta (key, value) VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      )
      .run(key, String(value));
  }

  putShredKey(record) {
    this.db
      .prepare(
        `INSERT INTO cell_shred_keys (key_id, subject_ref, key_b64url, created_at, destroyed_at, destroyed_by)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(key_id) DO UPDATE SET
           subject_ref = excluded.subject_ref,
           key_b64url = excluded.key_b64url,
           destroyed_at = excluded.destroyed_at,
           destroyed_by = excluded.destroyed_by`,
      )
      .run(
        record.keyId,
        record.subjectRef,
        record.keyB64Url,
        record.createdAt,
        record.destroyedAt ?? null,
        record.destroyedBy ?? null,
      );
  }

  getShredKey(keyId) {
    const row = this.db.prepare("SELECT * FROM cell_shred_keys WHERE key_id = ? LIMIT 1").get(keyId);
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

  destroyShredKey(keyId, destroyedBy, destroyedAt = new Date().toISOString()) {
    const res = this.db
      .prepare(
        `UPDATE cell_shred_keys
         SET key_b64url = NULL, destroyed_at = ?, destroyed_by = ?
         WHERE key_id = ? AND destroyed_at IS NULL`,
      )
      .run(destroyedAt, destroyedBy, keyId);
    return res.changes > 0;
  }

  listShredKeys() {
    const rows = this.db.prepare("SELECT * FROM cell_shred_keys ORDER BY created_at DESC").all();
    return rows.map((row) => ({
      keyId: String(row.key_id),
      subjectRef: String(row.subject_ref),
      createdAt: String(row.created_at),
      destroyedAt: row.destroyed_at ? String(row.destroyed_at) : null,
      destroyedBy: row.destroyed_by ? String(row.destroyed_by) : null,
    }));
  }
}

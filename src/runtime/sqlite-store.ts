/**
 * Layer 3 Adapter: Clean-Slate SQLite-backed Merkle DAG FactLogStore & ShredKeyStore
 * Persists append-only DAG events (parents[], schemaVersion, payloadDigest),
 * external mutable per-subject shred keys (cell_shred_keys), projection checkpoints,
 * idempotency keys, envelopes, and grant revocations.
 */

import type { AccessScope, CellAccessMode, StoredAccessToken } from "../kernel/access";
import type { LiveDraftRecord } from "../kernel/collab-text";
import type { EnvelopeDirection, EnvelopeKind, EnvelopeStatus, StoredEnvelope } from "../kernel/envelope";
import { generateSubjectShredKey } from "../kernel/identity";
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
} from "../kernel/storage";
import {
  ACCESS_LOG_COALESCE_MS,
  ACCESS_LOG_MAX_ROWS,
  MAX_SEEN_DEVICES_PER_TOKEN,
  emptyTokenPolicyMeta,
  sanitizeCredentialPolicy,
  type AccessAuthKind,
  type AccessLogEntry,
  type AccessLogKind,
  type AccessOutcome,
  type CredentialPolicy,
  type PendingDeviceRequest,
  type TokenPolicyMeta,
  type TrustTier,
} from "./access-policy";
import {
  APP_STORAGE_LIMITS,
  sanitizeItemKind,
  sanitizeMetaObject,
  sanitizeSafeBlobMime,
  type AppBlobRecord,
  type AppStreamItemRecord,
  type AppStreamRecord,
} from "./app-storage";

export type SqlParamValue = ArrayBuffer | string | number | null;

export interface SqlExecutor {
  exec<T extends Record<string, SqlParamValue> = Record<string, SqlParamValue>>(
    query: string,
    ...bindings: unknown[]
  ): { toArray(): T[] };
}

export interface RevokedCapabilityGrant {
  jti: string;
  reason?: string;
  revokedBy: string;
  revokedAt: string;
}

interface EventRow extends Record<string, SqlParamValue> {
  seq: number;
  id: string;
  cell_id: string;
  intent_id: string;
  app_id: string;
  schema_version: number;
  effective_date: string;
  created_at: string;
  actor_id: string;
  actor_alias: string;
  actor_pub_key: string | null;
  actor_sig: string | null;
  signed_payload_json: string | null;
  idempotency_key: string | null;
  causality_json: string | null;
  encryption_json: string | null;
  payload_digest: string;
  payload_detached: number;
  payload_json: string;
  parents_json: string;
  prev_hash: string;
  hash: string;
}

interface ShredKeyRow extends Record<string, SqlParamValue> {
  key_id: string;
  subject_ref: string;
  key_b64url: string | null;
  created_at: string;
  destroyed_at: string | null;
  destroyed_by: string | null;
}

interface EnvelopeRow extends Record<string, SqlParamValue> {
  id: string;
  direction: string;
  status: string;
  verified_sig: number;
  from_cell: string;
  to_cell: string;
  from_alias: string;
  from_actor_id: string;
  to_alias: string | null;
  kind: string;
  summary: string;
  suggested_intent_id: string | null;
  suggested_payload_json: string | null;
  source_entity_id: string | null;
  source_record_id: string | null;
  created_at: string;
  sender_pub_key: string | null;
  signature: string | null;
  hash: string;
  accepted_event_id: string | null;
  resolved_at: string | null;
}

interface CheckpointRow extends Record<string, SqlParamValue> {
  slot: string;
  seq: number;
  head_hash: string;
  checkpoint_json: string;
  updated_at: string;
}

interface RevokedGrantRow extends Record<string, SqlParamValue> {
  jti: string;
  reason: string | null;
  revoked_by: string;
  revoked_at: string;
}

interface CountRow extends Record<string, SqlParamValue> {
  cnt: number;
}

interface MetaRow extends Record<string, SqlParamValue> {
  value: string;
}

interface MetaKeyValueRow extends Record<string, SqlParamValue> {
  key: string;
  value: string;
}

interface DraftRow extends Record<string, SqlParamValue> {
  note_id: string;
  alias: string;
  content: string;
  rev: number;
  updated_by: string;
  updated_at: string;
  recent_ops_json: string | null;
}

interface PragmaColRow extends Record<string, SqlParamValue> {
  name: string;
}

interface TokenRow extends Record<string, SqlParamValue> {
  id: string;
  label: string;
  token_hash: string;
  scopes_json: string;
  allowed_intents_json: string | null;
  created_at: string;
  created_by: string;
  revoked_at: string | null;
  expires_at: string | null;
  policy_json: string | null;
  use_count: number | null;
  bound_device_did: string | null;
  seen_devices_json: string | null;
  approved_devices_json: string | null;
  pending_devices_json: string | null;
  last_used_at: string | null;
  last_colo: string | null;
}

interface AccessLogRow extends Record<string, SqlParamValue> {
  id: number;
  ts: string;
  kind: string;
  auth_kind: string;
  cred_id: string | null;
  claimed_alias: string | null;
  verified_did: string | null;
  device_verified: number;
  client_kind: string;
  platform_label: string | null;
  colo: string | null;
  outcome: string;
  detail: string | null;
  tier: string;
}

interface AppStreamRow extends Record<string, SqlParamValue> {
  app_id: string;
  namespace: string;
  stream_key: string;
  meta_json: string;
  byte_len: number;
  item_count: number;
  created_at: string;
  updated_at: string;
}

interface AppStreamItemRow extends Record<string, SqlParamValue> {
  id: number;
  app_id: string;
  namespace: string;
  stream_key: string;
  seq: number;
  kind: string;
  payload_json: string;
  byte_len: number;
  created_at: string;
}

interface AppBlobRow extends Record<string, SqlParamValue> {
  app_id: string;
  blob_key: string;
  mime: string;
  byte_len: number;
  meta_json: string | null;
  created_at: string;
}

interface AppBlobChunkRow extends Record<string, SqlParamValue> {
  id: number;
  app_id: string;
  blob_key: string;
  seq: number;
  data: ArrayBuffer;
}

function mapAppStreamRow(row: AppStreamRow): AppStreamRecord {
  let meta: Record<string, unknown> = {};
  try {
    meta = sanitizeMetaObject(JSON.parse(String(row.meta_json || "{}")));
  } catch {
    meta = {};
  }
  return {
    appId: String(row.app_id),
    namespace: String(row.namespace),
    streamKey: String(row.stream_key),
    meta,
    byteLen: Number(row.byte_len || 0),
    itemCount: Number(row.item_count || 0),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapAppStreamItemRow(row: AppStreamItemRow): AppStreamItemRecord {
  let payload: unknown = null;
  try {
    payload = JSON.parse(String(row.payload_json));
  } catch {
    payload = null;
  }
  return {
    id: Number(row.id),
    appId: String(row.app_id),
    namespace: String(row.namespace),
    streamKey: String(row.stream_key),
    seq: Number(row.seq),
    kind: String(row.kind),
    payload,
    byteLen: Number(row.byte_len || 0),
    createdAt: String(row.created_at),
  };
}

function parseJsonArray<T>(raw: string | null): T[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(String(raw));
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function mapTokenPolicyMeta(row: TokenRow): TokenPolicyMeta {
  let policy: CredentialPolicy = {};
  if (row.policy_json) {
    try {
      policy = sanitizeCredentialPolicy(JSON.parse(String(row.policy_json)));
    } catch {
      policy = {};
    }
  }
  return {
    policy,
    useCount: Number(row.use_count ?? 0),
    boundDeviceDid: row.bound_device_did ? String(row.bound_device_did) : null,
    seenDevices: parseJsonArray<string>(row.seen_devices_json),
    approvedDevices: parseJsonArray<string>(row.approved_devices_json),
    pendingDevices: parseJsonArray<PendingDeviceRequest>(row.pending_devices_json),
    lastUsedAt: row.last_used_at ? String(row.last_used_at) : null,
    lastColo: row.last_colo ? String(row.last_colo) : null,
  };
}

function mapAccessLogRow(row: AccessLogRow): AccessLogEntry {
  return {
    id: Number(row.id),
    ts: String(row.ts),
    kind: String(row.kind) as AccessLogKind,
    authKind: String(row.auth_kind) as AccessAuthKind,
    credId: row.cred_id ? String(row.cred_id) : null,
    claimedAlias: row.claimed_alias ? String(row.claimed_alias) : null,
    verifiedDid: row.verified_did ? String(row.verified_did) : null,
    deviceVerified: Number(row.device_verified) === 1,
    clientKind: row.client_kind === "script" ? "script" : "browser",
    platformLabel: row.platform_label ? String(row.platform_label) : null,
    colo: row.colo ? String(row.colo) : null,
    outcome: (row.outcome === "pending" || row.outcome === "denied" ? row.outcome : "ok") as AccessOutcome,
    detail: row.detail ? String(row.detail) : null,
    tier: (["trusted", "automation", "pending", "unknown"].includes(String(row.tier))
      ? String(row.tier)
      : "unknown") as TrustTier,
  };
}

function mapTokenRow(row: TokenRow): StoredAccessToken {
  const scopes = JSON.parse(String(row.scopes_json)) as AccessScope[];
  const allowedIntents = row.allowed_intents_json
    ? (JSON.parse(String(row.allowed_intents_json)) as string[])
    : undefined;
  return {
    id: String(row.id),
    label: String(row.label),
    tokenHash: String(row.token_hash),
    scopes,
    ...(allowedIntents && allowedIntents.length > 0 ? { allowedIntents } : {}),
    createdAt: String(row.created_at),
    createdBy: String(row.created_by),
    revokedAt: row.revoked_at ? String(row.revoked_at) : null,
    ...(row.expires_at ? { expiresAt: String(row.expires_at) } : {}),
  };
}

function mapRow(row: EventRow): StoredEvent {
  let parents: string[] = [String(row.prev_hash)];
  if (row.parents_json) {
    try {
      const parsed = JSON.parse(String(row.parents_json));
      if (Array.isArray(parsed) && parsed.length > 0) {
        parents = parsed.map((p) => String(p));
      }
    } catch {
      parents = [String(row.prev_hash)];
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
      ? { signedPayload: JSON.parse(String(row.signed_payload_json)) as Record<string, unknown> }
      : {}),
    ...(row.idempotency_key ? { idempotencyKey: String(row.idempotency_key) } : {}),
    ...(row.causality_json
      ? { causality: JSON.parse(String(row.causality_json)) as EventCausality }
      : {}),
    ...(row.encryption_json
      ? { encryption: JSON.parse(String(row.encryption_json)) as EventEncryptionMeta }
      : {}),
    payloadDigest: String(row.payload_digest),
    ...(payloadDetached ? { payloadDetached: true } : {}),
    payload: payloadDetached ? {} : (JSON.parse(String(row.payload_json)) as Record<string, unknown>),
    parents,
    prevHash: String(row.prev_hash),
    hash: String(row.hash),
  };
}

function mapEnvelopeRow(row: EnvelopeRow): StoredEnvelope {
  return {
    format: "sovereign-cell-envelope/v1",
    id: String(row.id),
    direction: (row.direction === "outbound" ? "outbound" : "inbound") as EnvelopeDirection,
    status: (["pending", "accepted", "rejected"].includes(String(row.status))
      ? String(row.status)
      : "pending") as EnvelopeStatus,
    verifiedSignature: Number(row.verified_sig) === 1,
    fromCell: String(row.from_cell),
    toCell: String(row.to_cell),
    fromAlias: String(row.from_alias),
    fromActorId: String(row.from_actor_id),
    ...(row.to_alias ? { toAlias: String(row.to_alias) } : {}),
    kind: String(row.kind) as EnvelopeKind,
    summary: String(row.summary),
    ...(row.suggested_intent_id ? { suggestedIntentId: String(row.suggested_intent_id) } : {}),
    ...(row.suggested_payload_json
      ? { suggestedPayload: JSON.parse(String(row.suggested_payload_json)) as Record<string, unknown> }
      : {}),
    ...(row.source_entity_id ? { sourceEntityId: String(row.source_entity_id) } : {}),
    ...(row.source_record_id ? { sourceRecordId: String(row.source_record_id) } : {}),
    createdAt: String(row.created_at),
    ...(row.sender_pub_key ? { senderPubKey: String(row.sender_pub_key) } : {}),
    ...(row.signature ? { signature: String(row.signature) } : {}),
    hash: String(row.hash),
    acceptedEventId: row.accepted_event_id ? String(row.accepted_event_id) : null,
    resolvedAt: row.resolved_at ? String(row.resolved_at) : null,
  };
}

function mapDraftRow(row: DraftRow): LiveDraftRecord {
  let recentOps: LiveDraftRecord["recentOps"];
  if (row.recent_ops_json) {
    try {
      const parsed = JSON.parse(String(row.recent_ops_json));
      if (Array.isArray(parsed)) recentOps = parsed as LiveDraftRecord["recentOps"];
    } catch {
      recentOps = undefined;
    }
  }
  return {
    noteId: String(row.note_id),
    alias: String(row.alias),
    content: String(row.content),
    rev: Number(row.rev),
    updatedBy: String(row.updated_by),
    updatedAt: String(row.updated_at),
    ...(recentOps ? { recentOps } : {}),
  };
}

function mapRevokedGrantRow(row: RevokedGrantRow): RevokedCapabilityGrant {
  return {
    jti: String(row.jti),
    ...(row.reason ? { reason: String(row.reason) } : {}),
    revokedBy: String(row.revoked_by),
    revokedAt: String(row.revoked_at),
  };
}

export class SqliteFactLogStore implements FactLogStore, ShredKeyStore {
  private mutationEpoch = 0;

  constructor(private readonly sql: SqlExecutor) {}

  getMutationEpoch(): number {
    return this.mutationEpoch;
  }

  initSchema(): void {
    this.sql.exec(`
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
      CREATE INDEX IF NOT EXISTS idx_events_effective_seq
        ON events (effective_date, seq);
      CREATE TABLE IF NOT EXISTS cell_meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS cell_shred_keys (
        key_id TEXT PRIMARY KEY,
        subject_ref TEXT NOT NULL,
        key_b64url TEXT,
        created_at TEXT NOT NULL,
        destroyed_at TEXT,
        destroyed_by TEXT
      );
      CREATE TABLE IF NOT EXISTS cell_archive_state (
        cell_id TEXT PRIMARY KEY,
        last_sealed_seq INTEGER NOT NULL DEFAULT 0,
        last_manifest_cid TEXT,
        last_sealed_at TEXT,
        last_scrub_at TEXT,
        last_scrub_healthy INTEGER NOT NULL DEFAULT 1,
        quarantined_at TEXT,
        quarantined_reason TEXT,
        sink_watermarks_json TEXT
      );
      CREATE TABLE IF NOT EXISTS live_drafts (
        note_id TEXT PRIMARY KEY,
        alias TEXT NOT NULL,
        content TEXT NOT NULL,
        rev INTEGER NOT NULL,
        updated_by TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        recent_ops_json TEXT
      );
      CREATE TABLE IF NOT EXISTS cell_tokens (
        id TEXT PRIMARY KEY,
        label TEXT NOT NULL,
        token_hash TEXT NOT NULL UNIQUE,
        scopes_json TEXT NOT NULL,
        allowed_intents_json TEXT,
        created_at TEXT NOT NULL,
        created_by TEXT NOT NULL,
        revoked_at TEXT,
        expires_at TEXT,
        policy_json TEXT,
        use_count INTEGER NOT NULL DEFAULT 0,
        bound_device_did TEXT,
        seen_devices_json TEXT,
        approved_devices_json TEXT,
        pending_devices_json TEXT,
        last_used_at TEXT,
        last_colo TEXT
      );
      CREATE TABLE IF NOT EXISTS cell_envelopes (
        id TEXT NOT NULL,
        direction TEXT NOT NULL,
        status TEXT NOT NULL,
        verified_sig INTEGER NOT NULL DEFAULT 0,
        from_cell TEXT NOT NULL,
        to_cell TEXT NOT NULL,
        from_alias TEXT NOT NULL,
        from_actor_id TEXT NOT NULL,
        to_alias TEXT,
        kind TEXT NOT NULL,
        summary TEXT NOT NULL,
        suggested_intent_id TEXT,
        suggested_payload_json TEXT,
        source_entity_id TEXT,
        source_record_id TEXT,
        created_at TEXT NOT NULL,
        sender_pub_key TEXT,
        signature TEXT,
        hash TEXT NOT NULL,
        accepted_event_id TEXT,
        resolved_at TEXT,
        PRIMARY KEY (id, direction)
      );
      CREATE INDEX IF NOT EXISTS idx_envelopes_created_at
        ON cell_envelopes (created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_envelopes_dir_status
        ON cell_envelopes (direction, status);
      CREATE TABLE IF NOT EXISTS cell_checkpoints (
        slot TEXT PRIMARY KEY,
        seq INTEGER NOT NULL,
        head_hash TEXT NOT NULL,
        checkpoint_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS cell_revoked_grants (
        jti TEXT PRIMARY KEY,
        reason TEXT,
        revoked_by TEXT NOT NULL,
        revoked_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS cell_access_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        ts TEXT NOT NULL,
        kind TEXT NOT NULL,
        auth_kind TEXT NOT NULL,
        cred_id TEXT,
        claimed_alias TEXT,
        verified_did TEXT,
        device_verified INTEGER NOT NULL DEFAULT 0,
        client_kind TEXT NOT NULL DEFAULT 'browser',
        platform_label TEXT,
        colo TEXT,
        outcome TEXT NOT NULL DEFAULT 'ok',
        detail TEXT,
        tier TEXT NOT NULL DEFAULT 'unknown'
      );
      CREATE INDEX IF NOT EXISTS idx_access_log_ts
        ON cell_access_log (ts DESC);
      CREATE INDEX IF NOT EXISTS idx_access_log_coalesce
        ON cell_access_log (kind, outcome, id DESC);
      CREATE TABLE IF NOT EXISTS cell_app_streams (
        app_id TEXT NOT NULL,
        namespace TEXT NOT NULL,
        stream_key TEXT NOT NULL,
        meta_json TEXT NOT NULL DEFAULT '{}',
        byte_len INTEGER NOT NULL DEFAULT 0,
        item_count INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (app_id, namespace, stream_key)
      );
      CREATE INDEX IF NOT EXISTS idx_app_streams_updated
        ON cell_app_streams (app_id, namespace, updated_at DESC);
      CREATE TABLE IF NOT EXISTS cell_app_stream_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        app_id TEXT NOT NULL,
        namespace TEXT NOT NULL,
        stream_key TEXT NOT NULL,
        seq INTEGER NOT NULL,
        kind TEXT NOT NULL DEFAULT 'item',
        payload_json TEXT NOT NULL,
        byte_len INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_app_stream_items_key_seq
        ON cell_app_stream_items (app_id, namespace, stream_key, seq ASC);
      CREATE INDEX IF NOT EXISTS idx_app_stream_items_ns_kind
        ON cell_app_stream_items (app_id, namespace, kind, id DESC);
      CREATE INDEX IF NOT EXISTS idx_app_stream_items_ns_id
        ON cell_app_stream_items (app_id, namespace, id DESC);
      CREATE TABLE IF NOT EXISTS cell_app_blobs (
        app_id TEXT NOT NULL,
        blob_key TEXT NOT NULL,
        mime TEXT NOT NULL DEFAULT 'application/octet-stream',
        byte_len INTEGER NOT NULL DEFAULT 0,
        meta_json TEXT,
        created_at TEXT NOT NULL,
        PRIMARY KEY (app_id, blob_key)
      );
      CREATE INDEX IF NOT EXISTS idx_app_blobs_app_created
        ON cell_app_blobs (app_id, created_at DESC);
      CREATE TABLE IF NOT EXISTS cell_app_blob_chunks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        app_id TEXT NOT NULL,
        blob_key TEXT NOT NULL,
        seq INTEGER NOT NULL,
        data BLOB NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_app_blob_chunks_key_seq
        ON cell_app_blob_chunks (app_id, blob_key, seq ASC);
    `);

    const ensureColumn = (table: string, cols: Set<string>, name: string, ddl: string): boolean => {
      if (cols.size === 0 || cols.has(name)) return false;
      this.sql.exec(`ALTER TABLE ${table} ADD COLUMN ${ddl}`);
      cols.add(name);
      return true;
    };

    const readCols = (table: string): Set<string> =>
      new Set(
        this.sql
          .exec<PragmaColRow>(`PRAGMA table_info(${table})`)
          .toArray()
          .map((c) => String(c.name)),
      );

    // Formal versioned migration registry (append-only; tracked in cell_meta["schema_version"]
    // because Cloudflare Durable Objects SQLite rejects PRAGMA user_version writes with SQLITE_AUTH).
    // Every migration stays idempotent so pre-versioned DBs (version === 0) upgrade cleanly.
    const migrations: Array<{ version: number; name: string; up: () => void }> = [
      {
        version: 1,
        name: "events-v1-to-v2-merkle-dag-columns",
        up: () => {
          const eventCols = readCols("events");
          if (eventCols.has("actor_name") && !eventCols.has("actor_alias")) {
            this.sql.exec("ALTER TABLE events RENAME COLUMN actor_name TO actor_alias");
            eventCols.delete("actor_name");
            eventCols.add("actor_alias");
          }
          ensureColumn("events", eventCols, "schema_version", "schema_version INTEGER NOT NULL DEFAULT 1");
          ensureColumn("events", eventCols, "actor_pub_key", "actor_pub_key TEXT");
          ensureColumn("events", eventCols, "actor_sig", "actor_sig TEXT");
          ensureColumn("events", eventCols, "signed_payload_json", "signed_payload_json TEXT");
          ensureColumn("events", eventCols, "idempotency_key", "idempotency_key TEXT");
          ensureColumn("events", eventCols, "causality_json", "causality_json TEXT");
          ensureColumn("events", eventCols, "encryption_json", "encryption_json TEXT");
          ensureColumn("events", eventCols, "payload_digest", "payload_digest TEXT NOT NULL DEFAULT ''");
          ensureColumn("events", eventCols, "payload_detached", "payload_detached INTEGER NOT NULL DEFAULT 0");
          if (ensureColumn("events", eventCols, "parents_json", "parents_json TEXT NOT NULL DEFAULT '[]'")) {
            this.sql.exec(
              "UPDATE events SET parents_json = json_array(prev_hash) WHERE parents_json = '' OR parents_json = '[]'",
            );
          }
          this.sql.exec(`
            CREATE INDEX IF NOT EXISTS idx_events_idempotency_key
              ON events (idempotency_key)
              WHERE idempotency_key IS NOT NULL;
            CREATE INDEX IF NOT EXISTS idx_events_actor_sig
              ON events (actor_sig)
              WHERE actor_sig IS NOT NULL;
          `);
        },
      },
      {
        version: 2,
        name: "cell-tokens-policy-expiry-devices",
        up: () => {
          const tokenCols = readCols("cell_tokens");
          ensureColumn("cell_tokens", tokenCols, "expires_at", "expires_at TEXT");
          ensureColumn("cell_tokens", tokenCols, "policy_json", "policy_json TEXT");
          ensureColumn("cell_tokens", tokenCols, "use_count", "use_count INTEGER NOT NULL DEFAULT 0");
          ensureColumn("cell_tokens", tokenCols, "bound_device_did", "bound_device_did TEXT");
          ensureColumn("cell_tokens", tokenCols, "seen_devices_json", "seen_devices_json TEXT");
          ensureColumn("cell_tokens", tokenCols, "approved_devices_json", "approved_devices_json TEXT");
          ensureColumn("cell_tokens", tokenCols, "pending_devices_json", "pending_devices_json TEXT");
          ensureColumn("cell_tokens", tokenCols, "last_used_at", "last_used_at TEXT");
          ensureColumn("cell_tokens", tokenCols, "last_colo", "last_colo TEXT");
        },
      },
      {
        version: 3,
        name: "live-drafts-alias-and-recent-ops",
        up: () => {
          const draftCols = readCols("live_drafts");
          if (draftCols.has("title") && !draftCols.has("alias")) {
            this.sql.exec("ALTER TABLE live_drafts RENAME COLUMN title TO alias");
            draftCols.delete("title");
            draftCols.add("alias");
          }
          ensureColumn("live_drafts", draftCols, "recent_ops_json", "recent_ops_json TEXT");
        },
      },
    ];

    const latestVersion = migrations[migrations.length - 1].version;
    const currentVersion = this.getSchemaVersion();
    for (const migration of migrations) {
      if (migration.version > currentVersion) {
        migration.up();
        this.setMeta("schema_version", String(migration.version));
      }
    }
    if (currentVersion < latestVersion) {
      this.setMeta("schema_version", String(latestVersion));
    }
  }

  getSchemaVersion(): number {
    try {
      const raw = this.getMeta("schema_version");
      const parsed = raw !== null ? Number.parseInt(raw, 10) : 0;
      return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    } catch {
      return 0;
    }
  }

  ensureKey(subjectRef: string, keyId?: string): ShredKeyRecord {
    const cleanSubject = subjectRef.trim();
    const id = (keyId?.trim() || `shk_${cleanSubject.replace(/[^a-zA-Z0-9._-]/g, "_")}`).slice(0, 64);
    const existing = this.sql
      .exec<ShredKeyRow>("SELECT * FROM cell_shred_keys WHERE key_id = ? LIMIT 1", id)
      .toArray();
    if (existing.length > 0) {
      const row = existing[0];
      return {
        keyId: String(row.key_id),
        subjectRef: String(row.subject_ref),
        keyB64Url: row.key_b64url ? String(row.key_b64url) : null,
        createdAt: String(row.created_at),
        destroyedAt: row.destroyed_at ? String(row.destroyed_at) : null,
        destroyedBy: row.destroyed_by ? String(row.destroyed_by) : null,
      };
    }
    const now = new Date().toISOString();
    const keyB64Url = generateSubjectShredKey();
    this.sql.exec(
      `INSERT INTO cell_shred_keys (key_id, subject_ref, key_b64url, created_at, destroyed_at, destroyed_by)
       VALUES (?, ?, ?, ?, NULL, NULL)`,
      id,
      cleanSubject,
      keyB64Url,
      now,
    );
    return {
      keyId: id,
      subjectRef: cleanSubject,
      keyB64Url,
      createdAt: now,
      destroyedAt: null,
      destroyedBy: null,
    };
  }

  getKey(keyId: string): string | null {
    const rows = this.sql
      .exec<ShredKeyRow>(
        "SELECT * FROM cell_shred_keys WHERE key_id = ? AND destroyed_at IS NULL LIMIT 1",
        keyId.trim(),
      )
      .toArray();
    if (rows.length === 0 || !rows[0].key_b64url) return null;
    return String(rows[0].key_b64url);
  }

  destroyKey(keyId: string, destroyedBy = "@steward"): ShredKeyMeta | null {
    const cleanId = keyId.trim();
    const existing = this.sql
      .exec<ShredKeyRow>("SELECT * FROM cell_shred_keys WHERE key_id = ? LIMIT 1", cleanId)
      .toArray();
    if (existing.length === 0) return null;
    const now = existing[0].destroyed_at ? String(existing[0].destroyed_at) : new Date().toISOString();
    const actor = existing[0].destroyed_by ? String(existing[0].destroyed_by) : destroyedBy;
    this.sql.exec(
      `UPDATE cell_shred_keys
       SET key_b64url = NULL, destroyed_at = ?, destroyed_by = ?
       WHERE key_id = ?`,
      now,
      actor,
      cleanId,
    );
    return {
      keyId: cleanId,
      subjectRef: String(existing[0].subject_ref),
      createdAt: String(existing[0].created_at),
      destroyedAt: now,
      destroyedBy: actor,
    };
  }

  listKeyMeta(): ShredKeyMeta[] {
    const rows = this.sql
      .exec<ShredKeyRow>("SELECT * FROM cell_shred_keys ORDER BY created_at DESC")
      .toArray();
    return rows.map((row) => ({
      keyId: String(row.key_id),
      subjectRef: String(row.subject_ref),
      createdAt: String(row.created_at),
      destroyedAt: row.destroyed_at ? String(row.destroyed_at) : null,
      destroyedBy: row.destroyed_by ? String(row.destroyed_by) : null,
    }));
  }

  getArchiveState(cellId: string): {
    cellId: string;
    lastSealedSeq: number;
    lastManifestCid: string | null;
    lastSealedAt: string | null;
    lastScrubAt: string | null;
    lastScrubHealthy: boolean;
    quarantinedAt: string | null;
    quarantinedReason: string | null;
    sinkWatermarks: Record<string, unknown>;
  } | null {
    const rows = this.sql
      .exec<Record<string, SqlParamValue>>(
        "SELECT * FROM cell_archive_state WHERE cell_id = ? LIMIT 1",
        cellId.trim().toLowerCase(),
      )
      .toArray();
    if (rows.length === 0) return null;
    const r = rows[0];
    let sinkWatermarks: Record<string, unknown> = {};
    if (r.sink_watermarks_json) {
      try {
        sinkWatermarks = JSON.parse(String(r.sink_watermarks_json)) as Record<string, unknown>;
      } catch {
        sinkWatermarks = {};
      }
    }
    return {
      cellId: String(r.cell_id),
      lastSealedSeq: Number(r.last_sealed_seq ?? 0),
      lastManifestCid: r.last_manifest_cid ? String(r.last_manifest_cid) : null,
      lastSealedAt: r.last_sealed_at ? String(r.last_sealed_at) : null,
      lastScrubAt: r.last_scrub_at ? String(r.last_scrub_at) : null,
      lastScrubHealthy: Number(r.last_scrub_healthy ?? 1) === 1,
      quarantinedAt: r.quarantined_at ? String(r.quarantined_at) : null,
      quarantinedReason: r.quarantined_reason ? String(r.quarantined_reason) : null,
      sinkWatermarks,
    };
  }

  saveArchiveState(state: {
    cellId: string;
    lastSealedSeq: number;
    lastManifestCid: string | null;
    lastSealedAt: string | null;
    lastScrubAt: string | null;
    lastScrubHealthy: boolean;
    quarantinedAt: string | null;
    quarantinedReason: string | null;
    sinkWatermarks: Record<string, unknown>;
  }): void {
    this.sql.exec(
      `INSERT INTO cell_archive_state (
         cell_id, last_sealed_seq, last_manifest_cid, last_sealed_at,
         last_scrub_at, last_scrub_healthy, quarantined_at, quarantined_reason, sink_watermarks_json
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(cell_id) DO UPDATE SET
         last_sealed_seq = excluded.last_sealed_seq,
         last_manifest_cid = excluded.last_manifest_cid,
         last_sealed_at = excluded.last_sealed_at,
         last_scrub_at = excluded.last_scrub_at,
         last_scrub_healthy = excluded.last_scrub_healthy,
         quarantined_at = excluded.quarantined_at,
         quarantined_reason = excluded.quarantined_reason,
         sink_watermarks_json = excluded.sink_watermarks_json`,
      state.cellId.trim().toLowerCase(),
      state.lastSealedSeq,
      state.lastManifestCid,
      state.lastSealedAt,
      state.lastScrubAt,
      state.lastScrubHealthy ? 1 : 0,
      state.quarantinedAt,
      state.quarantinedReason,
      JSON.stringify(state.sinkWatermarks ?? {}),
    );
  }

  resetForDemoReseed(): void {
    this.sql.exec(
      "DELETE FROM events; DELETE FROM live_drafts; DELETE FROM cell_envelopes; DELETE FROM cell_checkpoints;",
    );
    this.mutationEpoch += 1;
  }

  getCheckpoint(): StoredProjectionCheckpoint | null {
    const rows = this.sql
      .exec<CheckpointRow>("SELECT * FROM cell_checkpoints WHERE slot = 'head' LIMIT 1")
      .toArray();
    if (rows.length === 0) return null;
    try {
      return JSON.parse(String(rows[0].checkpoint_json)) as StoredProjectionCheckpoint;
    } catch {
      return null;
    }
  }

  saveCheckpoint(checkpoint: StoredProjectionCheckpoint): void {
    this.sql.exec(
      `INSERT INTO cell_checkpoints (slot, seq, head_hash, checkpoint_json, updated_at)
       VALUES ('head', ?, ?, ?, ?)
       ON CONFLICT(slot) DO UPDATE SET
         seq = excluded.seq,
         head_hash = excluded.head_hash,
         checkpoint_json = excluded.checkpoint_json,
         updated_at = excluded.updated_at`,
      checkpoint.seq,
      checkpoint.headHash,
      JSON.stringify(checkpoint),
      checkpoint.createdAt,
    );
  }

  clearCheckpoint(): void {
    this.sql.exec("DELETE FROM cell_checkpoints");
    this.mutationEpoch += 1;
  }

  listRevokedGrants(): RevokedCapabilityGrant[] {
    const rows = this.sql
      .exec<RevokedGrantRow>("SELECT * FROM cell_revoked_grants ORDER BY revoked_at DESC")
      .toArray();
    return rows.map(mapRevokedGrantRow);
  }

  listRevokedGrantIds(): string[] {
    const rows = this.sql
      .exec<{ jti: string }>("SELECT jti FROM cell_revoked_grants")
      .toArray();
    return rows.map((r) => String(r.jti));
  }

  revokeCapabilityGrant(entry: RevokedCapabilityGrant): RevokedCapabilityGrant {
    this.sql.exec(
      `INSERT INTO cell_revoked_grants (jti, reason, revoked_by, revoked_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(jti) DO UPDATE SET
         reason = COALESCE(excluded.reason, cell_revoked_grants.reason)`,
      entry.jti,
      entry.reason ?? null,
      entry.revokedBy,
      entry.revokedAt,
    );
    return entry;
  }

  listEnvelopes(): StoredEnvelope[] {
    const rows = this.sql
      .exec<EnvelopeRow>("SELECT * FROM cell_envelopes ORDER BY created_at DESC")
      .toArray();
    return rows.map(mapEnvelopeRow);
  }

  getEnvelope(id: string, direction: EnvelopeDirection = "inbound"): StoredEnvelope | null {
    const rows = this.sql
      .exec<EnvelopeRow>(
        "SELECT * FROM cell_envelopes WHERE id = ? AND direction = ?",
        id,
        direction,
      )
      .toArray();
    return rows.length > 0 ? mapEnvelopeRow(rows[0]) : null;
  }

  upsertEnvelope(env: StoredEnvelope): StoredEnvelope {
    this.sql.exec(
      `INSERT INTO cell_envelopes (
        id, direction, status, verified_sig, from_cell, to_cell,
        from_alias, from_actor_id, to_alias, kind, summary,
        suggested_intent_id, suggested_payload_json, source_entity_id, source_record_id,
        created_at, sender_pub_key, signature, hash, accepted_event_id, resolved_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id, direction) DO UPDATE SET
        status = excluded.status,
        verified_sig = excluded.verified_sig,
        accepted_event_id = excluded.accepted_event_id,
        resolved_at = excluded.resolved_at`,
      env.id,
      env.direction,
      env.status,
      env.verifiedSignature ? 1 : 0,
      env.fromCell,
      env.toCell,
      env.fromAlias,
      env.fromActorId,
      env.toAlias ?? null,
      env.kind,
      env.summary,
      env.suggestedIntentId ?? null,
      env.suggestedPayload ? JSON.stringify(env.suggestedPayload) : null,
      env.sourceEntityId ?? null,
      env.sourceRecordId ?? null,
      env.createdAt,
      env.senderPubKey ?? null,
      env.signature ?? null,
      env.hash,
      env.acceptedEventId ?? null,
      env.resolvedAt ?? null,
    );
    return env;
  }

  getAllLiveDrafts(): Record<string, LiveDraftRecord> {
    const rows = this.sql.exec<DraftRow>("SELECT * FROM live_drafts").toArray();
    const result: Record<string, LiveDraftRecord> = {};
    for (const row of rows) {
      const mapped = mapDraftRow(row);
      result[mapped.noteId] = mapped;
    }
    return result;
  }

  getLiveDraft(noteId: string): LiveDraftRecord | null {
    const rows = this.sql
      .exec<DraftRow>("SELECT * FROM live_drafts WHERE note_id = ?", noteId)
      .toArray();
    return rows.length > 0 ? mapDraftRow(rows[0]) : null;
  }

  upsertLiveDraft(draft: LiveDraftRecord): LiveDraftRecord {
    const recentOpsJson =
      Array.isArray(draft.recentOps) && draft.recentOps.length > 0
        ? JSON.stringify(draft.recentOps)
        : null;
    this.sql.exec(
      `INSERT INTO live_drafts (note_id, alias, content, rev, updated_by, updated_at, recent_ops_json)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(note_id) DO UPDATE SET
         alias = excluded.alias,
         content = excluded.content,
         rev = excluded.rev,
         updated_by = excluded.updated_by,
         updated_at = excluded.updated_at,
         recent_ops_json = excluded.recent_ops_json`,
      draft.noteId,
      draft.alias,
      draft.content,
      draft.rev,
      draft.updatedBy,
      draft.updatedAt,
      recentOpsJson,
    );
    return draft;
  }

  deleteLiveDraft(noteId: string): void {
    this.sql.exec("DELETE FROM live_drafts WHERE note_id = ?", noteId);
  }

  getMeta(key: string): string | null {
    const rows = this.sql
      .exec<MetaRow>("SELECT value FROM cell_meta WHERE key = ?", key)
      .toArray();
    return rows.length > 0 ? String(rows[0].value) : null;
  }

  setMeta(key: string, value: string): void {
    this.sql.exec(
      "INSERT INTO cell_meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
      key,
      value,
    );
  }

  deleteMeta(key: string): void {
    this.sql.exec("DELETE FROM cell_meta WHERE key = ?", key);
  }

  listMetaByPrefix(prefix: string): Array<{ key: string; value: string }> {
    const rows = this.sql
      .exec<MetaKeyValueRow>("SELECT key, value FROM cell_meta WHERE key LIKE ?", `${prefix}%`)
      .toArray();
    return rows.map((r) => ({ key: String(r.key), value: String(r.value) }));
  }

  getAccessMode(): CellAccessMode {
    const raw = this.getMeta("accessMode");
    if (raw === "token-required" || raw === "public-read") return raw;
    return "open";
  }

  setAccessMode(mode: CellAccessMode): void {
    this.setMeta("accessMode", mode);
  }

  listAccessTokens(): StoredAccessToken[] {
    const rows = this.sql
      .exec<TokenRow>("SELECT * FROM cell_tokens ORDER BY created_at DESC")
      .toArray();
    return rows.map(mapTokenRow);
  }

  getAccessTokenById(id: string): StoredAccessToken | null {
    const rows = this.sql
      .exec<TokenRow>("SELECT * FROM cell_tokens WHERE id = ? LIMIT 1", id)
      .toArray();
    return rows.length > 0 ? mapTokenRow(rows[0]) : null;
  }

  isGrantRevoked(jti: string): boolean {
    const rows = this.sql
      .exec<CountRow>("SELECT COUNT(*) AS cnt FROM cell_revoked_grants WHERE jti = ? LIMIT 1", jti)
      .toArray();
    return rows.length > 0 && Number(rows[0].cnt) > 0;
  }

  createAccessToken(token: StoredAccessToken): StoredAccessToken {
    const allowedJson =
      token.allowedIntents && token.allowedIntents.length > 0
        ? JSON.stringify(token.allowedIntents)
        : null;
    this.sql.exec(
      `INSERT INTO cell_tokens (
        id, label, token_hash, scopes_json, allowed_intents_json,
        created_at, created_by, revoked_at, expires_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      token.id,
      token.label,
      token.tokenHash,
      JSON.stringify(token.scopes),
      allowedJson,
      token.createdAt,
      token.createdBy,
      token.revokedAt,
      token.expiresAt ?? null,
    );
    return token;
  }

  revokeAccessToken(id: string, revokedAt: string): boolean {
    const existing = this.sql
      .exec<TokenRow>("SELECT * FROM cell_tokens WHERE id = ?", id)
      .toArray();
    if (existing.length === 0 || existing[0].revoked_at) return false;
    this.sql.exec("UPDATE cell_tokens SET revoked_at = ? WHERE id = ?", revokedAt, id);
    return true;
  }

  getTokenPolicyMeta(tokenId: string): TokenPolicyMeta {
    const rows = this.sql
      .exec<TokenRow>("SELECT * FROM cell_tokens WHERE id = ? LIMIT 1", tokenId)
      .toArray();
    return rows.length > 0 ? mapTokenPolicyMeta(rows[0]) : emptyTokenPolicyMeta();
  }

  listTokenPolicyMetas(): Record<string, TokenPolicyMeta> {
    const rows = this.sql.exec<TokenRow>("SELECT * FROM cell_tokens").toArray();
    const out: Record<string, TokenPolicyMeta> = {};
    for (const row of rows) {
      out[String(row.id)] = mapTokenPolicyMeta(row);
    }
    return out;
  }

  saveTokenPolicyMeta(tokenId: string, meta: TokenPolicyMeta): void {
    this.sql.exec(
      `UPDATE cell_tokens SET
        policy_json = ?,
        use_count = ?,
        bound_device_did = ?,
        seen_devices_json = ?,
        approved_devices_json = ?,
        pending_devices_json = ?,
        last_used_at = ?,
        last_colo = ?
       WHERE id = ?`,
      JSON.stringify(meta.policy),
      meta.useCount,
      meta.boundDeviceDid,
      JSON.stringify(meta.seenDevices.slice(0, MAX_SEEN_DEVICES_PER_TOKEN)),
      JSON.stringify(meta.approvedDevices.slice(0, MAX_SEEN_DEVICES_PER_TOKEN)),
      JSON.stringify(meta.pendingDevices.slice(0, MAX_SEEN_DEVICES_PER_TOKEN)),
      meta.lastUsedAt,
      meta.lastColo,
      tokenId,
    );
  }

  recordTokenUse(
    tokenId: string,
    opts: { deviceDid?: string | null; colo?: string | null; bindIfFirst?: boolean; incrementUse?: boolean; nowIso?: string },
  ): { meta: TokenPolicyMeta; isNewDevice: boolean } {
    const meta = this.getTokenPolicyMeta(tokenId);
    const nowIso = opts.nowIso ?? new Date().toISOString();
    const deviceDid = (opts.deviceDid ?? "").trim() || null;
    let isNewDevice = false;

    if (deviceDid && !meta.seenDevices.includes(deviceDid)) {
      isNewDevice = meta.seenDevices.length > 0;
      meta.seenDevices = [...meta.seenDevices, deviceDid].slice(-MAX_SEEN_DEVICES_PER_TOKEN);
      if (opts.incrementUse !== false) {
        meta.useCount += 1;
      }
      if (opts.bindIfFirst && meta.policy.bindFirstDevice && !meta.boundDeviceDid) {
        meta.boundDeviceDid = deviceDid;
      }
    } else if (!deviceDid && opts.incrementUse) {
      meta.useCount += 1;
    }

    meta.lastUsedAt = nowIso;
    if (opts.colo) meta.lastColo = opts.colo;
    this.saveTokenPolicyMeta(tokenId, meta);
    return { meta, isNewDevice };
  }

  appendAccessLog(entry: Omit<AccessLogEntry, "id">): AccessLogEntry | null {
    // Coalesce high-frequency routine reads/writes per credential + verified DID inside a 5-min window
    const coalesceable =
      (entry.kind === "state_read" || entry.kind === "intent") &&
      entry.outcome === "ok" &&
      !entry.detail;
    if (coalesceable) {
      const recent = this.sql
        .exec<AccessLogRow>(
          `SELECT * FROM cell_access_log
           WHERE kind = ? AND outcome = 'ok' AND detail IS NULL
             AND COALESCE(cred_id, '') = COALESCE(?, '')
             AND COALESCE(verified_did, '') = COALESCE(?, '')
           ORDER BY id DESC LIMIT 1`,
          entry.kind,
          entry.credId,
          entry.verifiedDid,
        )
        .toArray();
      if (recent.length > 0) {
        const lastMs = Date.parse(String(recent[0].ts));
        const curMs = Date.parse(entry.ts);
        if (Number.isFinite(lastMs) && Number.isFinite(curMs) && curMs - lastMs < ACCESS_LOG_COALESCE_MS) {
          this.sql.exec(
            "UPDATE cell_access_log SET ts = ?, colo = COALESCE(?, colo), claimed_alias = COALESCE(?, claimed_alias) WHERE id = ?",
            entry.ts,
            entry.colo,
            entry.claimedAlias,
            recent[0].id,
          );
          return mapAccessLogRow({ ...recent[0], ts: entry.ts, colo: entry.colo ?? recent[0].colo });
        }
      }
    }

    const rows = this.sql
      .exec<AccessLogRow>(
        `INSERT INTO cell_access_log (
          ts, kind, auth_kind, cred_id, claimed_alias, verified_did,
          device_verified, client_kind, platform_label, colo, outcome, detail, tier
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        RETURNING *`,
        entry.ts,
        entry.kind,
        entry.authKind,
        entry.credId,
        entry.claimedAlias,
        entry.verifiedDid,
        entry.deviceVerified ? 1 : 0,
        entry.clientKind,
        entry.platformLabel,
        entry.colo,
        entry.outcome,
        entry.detail,
        entry.tier,
      )
      .toArray();

    // Bounded retention cap (keep newest ACCESS_LOG_MAX_ROWS)
    this.sql.exec(
      `DELETE FROM cell_access_log WHERE id NOT IN (
        SELECT id FROM cell_access_log ORDER BY id DESC LIMIT ?
      )`,
      ACCESS_LOG_MAX_ROWS,
    );
    return rows.length > 0 ? mapAccessLogRow(rows[0]) : null;
  }

  listAccessLog(limit = 200): AccessLogEntry[] {
    const capped = Math.max(1, Math.min(ACCESS_LOG_MAX_ROWS, Math.trunc(limit)));
    const rows = this.sql
      .exec<AccessLogRow>("SELECT * FROM cell_access_log ORDER BY id DESC LIMIT ?", capped)
      .toArray();
    return rows.map(mapAccessLogRow);
  }

  appendAppStream(input: {
    appId: string;
    namespace: string;
    streamKey: string;
    metaPatch?: Record<string, unknown>;
    items?: Array<{ kind?: string; payload: unknown }>;
    maxStreams?: number;
  }): { stream: AppStreamRecord; itemsStored: number; capped: boolean } {
    const { appId, namespace, streamKey } = input;
    const nowIso = new Date().toISOString();
    const existingRows = this.sql
      .exec<AppStreamRow>(
        "SELECT * FROM cell_app_streams WHERE app_id = ? AND namespace = ? AND stream_key = ? LIMIT 1",
        appId,
        namespace,
        streamKey,
      )
      .toArray();
    const existing = existingRows.length > 0 ? mapAppStreamRow(existingRows[0]) : null;
    const prevBytes = existing?.byteLen ?? 0;

    let addedBytes = 0;
    let itemsStored = 0;
    let capped = false;
    const items = Array.isArray(input.items)
      ? input.items.slice(0, APP_STORAGE_LIMITS.MAX_ITEMS_PER_APPEND)
      : [];

    if (items.length > 0) {
      const seqRows = this.sql
        .exec<{ max_seq: number | null }>(
          "SELECT MAX(seq) AS max_seq FROM cell_app_stream_items WHERE app_id = ? AND namespace = ? AND stream_key = ?",
          appId,
          namespace,
          streamKey,
        )
        .toArray();
      let nextSeq = Number(seqRows[0]?.max_seq ?? 0) + 1;

      for (const item of items) {
        const payloadJson = JSON.stringify(item.payload ?? null);
        const byteLen = new TextEncoder().encode(payloadJson).byteLength;
        if (
          byteLen > APP_STORAGE_LIMITS.MAX_ITEM_BYTES ||
          prevBytes + addedBytes + byteLen > APP_STORAGE_LIMITS.MAX_STREAM_BYTES
        ) {
          capped = true;
          continue;
        }
        this.sql.exec(
          `INSERT INTO cell_app_stream_items (
            app_id, namespace, stream_key, seq, kind, payload_json, byte_len, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          appId,
          namespace,
          streamKey,
          nextSeq,
          sanitizeItemKind(item.kind),
          payloadJson,
          byteLen,
          nowIso,
        );
        nextSeq += 1;
        addedBytes += byteLen;
        itemsStored += 1;
      }
    }

    const mergedMeta = sanitizeMetaObject({
      ...(existing?.meta ?? {}),
      ...(input.metaPatch ? sanitizeMetaObject(input.metaPatch) : {}),
    });
    const nextBytes = prevBytes + addedBytes;
    const nextCount = (existing?.itemCount ?? 0) + itemsStored;

    if (!existing) {
      this.sql.exec(
        `INSERT INTO cell_app_streams (
          app_id, namespace, stream_key, meta_json, byte_len, item_count, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        appId,
        namespace,
        streamKey,
        JSON.stringify(mergedMeta),
        nextBytes,
        nextCount,
        nowIso,
        nowIso,
      );
    } else {
      this.sql.exec(
        `UPDATE cell_app_streams SET
          meta_json = ?,
          byte_len = ?,
          item_count = ?,
          updated_at = ?
         WHERE app_id = ? AND namespace = ? AND stream_key = ?`,
        JSON.stringify(mergedMeta),
        nextBytes,
        nextCount,
        nowIso,
        appId,
        namespace,
        streamKey,
      );
    }

    // Prune oldest streams beyond per-namespace retention cap
    const maxStreams = Math.max(
      APP_STORAGE_LIMITS.MIN_STREAMS_CAP,
      Math.min(
        APP_STORAGE_LIMITS.MAX_STREAMS_CAP,
        Math.trunc(input.maxStreams ?? APP_STORAGE_LIMITS.DEFAULT_MAX_STREAMS),
      ),
    );
    const staleRows = this.sql
      .exec<{ stream_key: string }>(
        `SELECT stream_key FROM cell_app_streams
         WHERE app_id = ? AND namespace = ?
           AND stream_key NOT IN (
             SELECT stream_key FROM cell_app_streams
             WHERE app_id = ? AND namespace = ?
             ORDER BY updated_at DESC LIMIT ?
           )`,
        appId,
        namespace,
        appId,
        namespace,
        maxStreams,
      )
      .toArray();
    for (const stale of staleRows) {
      this.deleteAppStream(appId, namespace, String(stale.stream_key));
    }

    // Cap total items in namespace
    const itemCnt = this.sql
      .exec<CountRow>(
        "SELECT COUNT(*) AS cnt FROM cell_app_stream_items WHERE app_id = ? AND namespace = ?",
        appId,
        namespace,
      )
      .toArray();
    if (Number(itemCnt[0]?.cnt ?? 0) > APP_STORAGE_LIMITS.MAX_ITEMS_PER_NAMESPACE) {
      this.sql.exec(
        `DELETE FROM cell_app_stream_items
         WHERE app_id = ? AND namespace = ?
           AND id NOT IN (
             SELECT id FROM cell_app_stream_items
             WHERE app_id = ? AND namespace = ?
             ORDER BY id DESC LIMIT ?
           )`,
        appId,
        namespace,
        appId,
        namespace,
        APP_STORAGE_LIMITS.MAX_ITEMS_PER_NAMESPACE,
      );
    }

    const updated = this.sql
      .exec<AppStreamRow>(
        "SELECT * FROM cell_app_streams WHERE app_id = ? AND namespace = ? AND stream_key = ? LIMIT 1",
        appId,
        namespace,
        streamKey,
      )
      .toArray();
    return {
      stream: mapAppStreamRow(updated[0]),
      itemsStored,
      capped,
    };
  }

  listAppStreams(appId: string, namespace: string, limit = 80): AppStreamRecord[] {
    const capped = Math.max(1, Math.min(APP_STORAGE_LIMITS.MAX_STREAMS_CAP, Math.trunc(limit)));
    const rows = this.sql
      .exec<AppStreamRow>(
        "SELECT * FROM cell_app_streams WHERE app_id = ? AND namespace = ? ORDER BY updated_at DESC LIMIT ?",
        appId,
        namespace,
        capped,
      )
      .toArray();
    return rows.map(mapAppStreamRow);
  }

  getAppStream(
    appId: string,
    namespace: string,
    streamKey: string,
    kind?: string,
  ): { stream: AppStreamRecord; items: AppStreamItemRecord[] } | null {
    const rows = this.sql
      .exec<AppStreamRow>(
        "SELECT * FROM cell_app_streams WHERE app_id = ? AND namespace = ? AND stream_key = ? LIMIT 1",
        appId,
        namespace,
        streamKey,
      )
      .toArray();
    if (rows.length === 0) return null;
    const itemRows = kind
      ? this.sql
          .exec<AppStreamItemRow>(
            "SELECT * FROM cell_app_stream_items WHERE app_id = ? AND namespace = ? AND stream_key = ? AND kind = ? ORDER BY seq ASC",
            appId,
            namespace,
            streamKey,
            sanitizeItemKind(kind),
          )
          .toArray()
      : this.sql
          .exec<AppStreamItemRow>(
            "SELECT * FROM cell_app_stream_items WHERE app_id = ? AND namespace = ? AND stream_key = ? ORDER BY seq ASC",
            appId,
            namespace,
            streamKey,
          )
          .toArray();
    return {
      stream: mapAppStreamRow(rows[0]),
      items: itemRows.map(mapAppStreamItemRow),
    };
  }

  listAppStreamItems(
    appId: string,
    namespace: string,
    opts: { kind?: string; limit?: number } = {},
  ): AppStreamItemRecord[] {
    const limit = Math.max(1, Math.min(8000, Math.trunc(opts.limit ?? 2000)));
    const rows = opts.kind
      ? this.sql
          .exec<AppStreamItemRow>(
            "SELECT * FROM cell_app_stream_items WHERE app_id = ? AND namespace = ? AND kind = ? ORDER BY id DESC LIMIT ?",
            appId,
            namespace,
            sanitizeItemKind(opts.kind),
            limit,
          )
          .toArray()
      : this.sql
          .exec<AppStreamItemRow>(
            "SELECT * FROM cell_app_stream_items WHERE app_id = ? AND namespace = ? ORDER BY id DESC LIMIT ?",
            appId,
            namespace,
            limit,
          )
          .toArray();
    return rows.map(mapAppStreamItemRow);
  }

  deleteAppStream(appId: string, namespace: string, streamKey: string): boolean {
    const existing = this.sql
      .exec<{ stream_key: string }>(
        "SELECT stream_key FROM cell_app_streams WHERE app_id = ? AND namespace = ? AND stream_key = ? LIMIT 1",
        appId,
        namespace,
        streamKey,
      )
      .toArray();
    if (existing.length === 0) return false;
    this.sql.exec(
      "DELETE FROM cell_app_stream_items WHERE app_id = ? AND namespace = ? AND stream_key = ?",
      appId,
      namespace,
      streamKey,
    );
    this.sql.exec(
      "DELETE FROM cell_app_streams WHERE app_id = ? AND namespace = ? AND stream_key = ?",
      appId,
      namespace,
      streamKey,
    );
    return true;
  }

  clearAppNamespace(appId: string, namespace: string): { streamsDeleted: number } {
    const cnt = this.sql
      .exec<CountRow>(
        "SELECT COUNT(*) AS cnt FROM cell_app_streams WHERE app_id = ? AND namespace = ?",
        appId,
        namespace,
      )
      .toArray();
    const streamsDeleted = Number(cnt[0]?.cnt ?? 0);
    this.sql.exec("DELETE FROM cell_app_stream_items WHERE app_id = ? AND namespace = ?", appId, namespace);
    this.sql.exec("DELETE FROM cell_app_streams WHERE app_id = ? AND namespace = ?", appId, namespace);
    return { streamsDeleted };
  }

  saveAppBlob(
    appId: string,
    blobKey: string,
    bytes: Uint8Array,
    opts: { mime?: string; meta?: Record<string, unknown> } = {},
  ): Omit<AppBlobRecord, "bytes"> {
    const mime = sanitizeSafeBlobMime(opts.mime);
    const meta = sanitizeMetaObject(opts.meta ?? {});
    const totalBytes = bytes.byteLength;
    const nowIso = new Date().toISOString();

    this.sql.exec("DELETE FROM cell_app_blob_chunks WHERE app_id = ? AND blob_key = ?", appId, blobKey);
    let seq = 1;
    for (let pos = 0; pos < totalBytes; pos += APP_STORAGE_LIMITS.BLOB_CHUNK_BYTES) {
      const slice = bytes.subarray(pos, Math.min(totalBytes, pos + APP_STORAGE_LIMITS.BLOB_CHUNK_BYTES));
      this.sql.exec(
        "INSERT INTO cell_app_blob_chunks (app_id, blob_key, seq, data) VALUES (?, ?, ?, ?)",
        appId,
        blobKey,
        seq,
        slice,
      );
      seq += 1;
    }

    this.sql.exec(
      `INSERT INTO cell_app_blobs (app_id, blob_key, mime, byte_len, meta_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(app_id, blob_key) DO UPDATE SET
         mime = excluded.mime,
         byte_len = excluded.byte_len,
         meta_json = excluded.meta_json,
         created_at = excluded.created_at`,
      appId,
      blobKey,
      mime,
      totalBytes,
      JSON.stringify(meta),
      nowIso,
    );

    // FIFO retention cap per app
    const staleBlobs = this.sql
      .exec<{ blob_key: string }>(
        `SELECT blob_key FROM cell_app_blobs
         WHERE app_id = ?
           AND blob_key NOT IN (
             SELECT blob_key FROM cell_app_blobs WHERE app_id = ? ORDER BY created_at DESC LIMIT ?
           )`,
        appId,
        appId,
        APP_STORAGE_LIMITS.MAX_BLOBS_PER_APP,
      )
      .toArray();
    for (const stale of staleBlobs) {
      this.deleteAppBlob(appId, String(stale.blob_key));
    }

    return {
      appId,
      blobKey,
      mime,
      byteLen: totalBytes,
      meta,
      createdAt: nowIso,
    };
  }

  getAppBlob(appId: string, blobKey: string): AppBlobRecord | null {
    const rows = this.sql
      .exec<AppBlobRow>(
        "SELECT * FROM cell_app_blobs WHERE app_id = ? AND blob_key = ? LIMIT 1",
        appId,
        blobKey,
      )
      .toArray();
    if (rows.length === 0) return null;
    const chunks = this.sql
      .exec<AppBlobChunkRow>(
        "SELECT * FROM cell_app_blob_chunks WHERE app_id = ? AND blob_key = ? ORDER BY seq ASC",
        appId,
        blobKey,
      )
      .toArray();
    let total = 0;
    const arrays: Uint8Array[] = [];
    for (const row of chunks) {
      const u8 = new Uint8Array(row.data);
      arrays.push(u8);
      total += u8.byteLength;
    }
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const part of arrays) {
      merged.set(part, offset);
      offset += part.byteLength;
    }
    let meta: Record<string, unknown> = {};
    if (rows[0].meta_json) {
      try {
        meta = sanitizeMetaObject(JSON.parse(String(rows[0].meta_json)));
      } catch {
        meta = {};
      }
    }
    return {
      appId,
      blobKey,
      mime: String(rows[0].mime || "application/octet-stream"),
      byteLen: total,
      meta,
      createdAt: String(rows[0].created_at),
      bytes: merged,
    };
  }

  deleteAppBlob(appId: string, blobKey: string): boolean {
    const existing = this.sql
      .exec<{ blob_key: string }>(
        "SELECT blob_key FROM cell_app_blobs WHERE app_id = ? AND blob_key = ? LIMIT 1",
        appId,
        blobKey,
      )
      .toArray();
    if (existing.length === 0) return false;
    this.sql.exec("DELETE FROM cell_app_blob_chunks WHERE app_id = ? AND blob_key = ?", appId, blobKey);
    this.sql.exec("DELETE FROM cell_app_blobs WHERE app_id = ? AND blob_key = ?", appId, blobKey);
    return true;
  }

  clearAppBlobs(appId: string): { blobsDeleted: number } {
    const cnt = this.sql
      .exec<CountRow>("SELECT COUNT(*) AS cnt FROM cell_app_blobs WHERE app_id = ?", appId)
      .toArray();
    const blobsDeleted = Number(cnt[0]?.cnt ?? 0);
    this.sql.exec("DELETE FROM cell_app_blob_chunks WHERE app_id = ?", appId);
    this.sql.exec("DELETE FROM cell_app_blobs WHERE app_id = ?", appId);
    return { blobsDeleted };
  }

  findTokenByHash(tokenHash: string): StoredAccessToken | null {
    const rows = this.sql
      .exec<TokenRow>("SELECT * FROM cell_tokens WHERE token_hash = ? LIMIT 1", tokenHash)
      .toArray();
    return rows.length > 0 ? mapTokenRow(rows[0]) : null;
  }

  getAllEvents(): StoredEvent[] {
    const rows = this.sql
      .exec<EventRow>("SELECT * FROM events ORDER BY seq ASC")
      .toArray();
    return rows.map(mapRow);
  }

  getEventsAfter(afterSeq: number): StoredEvent[] {
    const rows = this.sql
      .exec<EventRow>("SELECT * FROM events WHERE seq > ? ORDER BY seq ASC", afterSeq)
      .toArray();
    return rows.map(mapRow);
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
    const params: SqlParamValue[] = [];
    if (typeof opts?.afterSeq === "number" && Number.isFinite(opts.afterSeq)) {
      clauses.push("seq > ?");
      params.push(Math.floor(opts.afterSeq));
    }
    if (typeof opts?.beforeSeq === "number" && Number.isFinite(opts.beforeSeq)) {
      clauses.push("seq < ?");
      params.push(Math.floor(opts.beforeSeq));
    }
    const where = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
    const rows = this.sql
      .exec<EventRow>(`SELECT * FROM events ${where} ORDER BY seq ASC LIMIT ?`, ...params, safeLimit + 1)
      .toArray();
    const hasMore = rows.length > safeLimit;
    const sliced = hasMore ? rows.slice(0, safeLimit) : rows;
    const events = sliced.map(mapRow);
    const nextAfterSeq = hasMore && events.length > 0 ? events[events.length - 1].seq : null;
    return { events, hasMore, nextAfterSeq, totalCount };
  }

  findEventById(eventId: string): StoredEvent | null {
    const trimmed = eventId.trim();
    if (!trimmed) return null;
    const rows = this.sql
      .exec<EventRow>("SELECT * FROM events WHERE id = ? LIMIT 1", trimmed)
      .toArray();
    return rows.length > 0 ? mapRow(rows[0]) : null;
  }

  findEventByIdempotencyKey(idempotencyKey: string): StoredEvent | null {
    const trimmed = idempotencyKey.trim();
    if (!trimmed) return null;
    const rows = this.sql
      .exec<EventRow>(
        "SELECT * FROM events WHERE idempotency_key = ? ORDER BY seq ASC LIMIT 1",
        trimmed,
      )
      .toArray();
    return rows.length > 0 ? mapRow(rows[0]) : null;
  }

  hasEventWithSignature(actorSig: string): boolean {
    const trimmed = actorSig.trim();
    if (!trimmed) return false;
    const rows = this.sql
      .exec<CountRow>("SELECT COUNT(*) AS cnt FROM events WHERE actor_sig = ? LIMIT 1", trimmed)
      .toArray();
    return rows.length > 0 && Number(rows[0].cnt) > 0;
  }

  getLastEvent(): StoredEvent | null {
    const rows = this.sql
      .exec<EventRow>("SELECT * FROM events ORDER BY seq DESC LIMIT 1")
      .toArray();
    return rows.length > 0 ? mapRow(rows[0]) : null;
  }

  getEventCount(): number {
    const rows = this.sql
      .exec<CountRow>("SELECT COUNT(*) AS cnt FROM events")
      .toArray();
    return rows.length > 0 ? Number(rows[0].cnt) : 0;
  }

  appendEvent(event: NewStoredEvent): StoredEvent {
    const parents = event.parents && event.parents.length > 0 ? event.parents : [event.prevHash];
    const rows = this.sql
      .exec<EventRow>(
        `INSERT INTO events (
          id, cell_id, intent_id, app_id, schema_version, effective_date, created_at,
          actor_id, actor_alias, actor_pub_key, actor_sig, signed_payload_json,
          idempotency_key, causality_json, encryption_json,
          payload_digest, payload_detached, payload_json, parents_json, prev_hash, hash
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        RETURNING *`,
        event.id,
        event.cellId,
        event.intentId,
        event.appId,
        event.schemaVersion ?? 1,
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
        event.payloadDetached ? 1 : 0,
        event.payloadDetached ? "{}" : JSON.stringify(event.payload),
        JSON.stringify(parents),
        parents[0],
        event.hash,
      )
      .toArray();
    if (rows.length === 0) {
      throw new Error("Failed to append event to SQLite fact log.");
    }
    this.mutationEpoch += 1;
    return mapRow(rows[0]);
  }

  detachEventPayload(seq: number): boolean {
    const existing = this.sql
      .exec<CountRow>("SELECT COUNT(*) AS cnt FROM events WHERE seq = ? LIMIT 1", seq)
      .toArray();
    if (existing.length === 0 || Number(existing[0].cnt) === 0) return false;
    this.sql.exec(
      "UPDATE events SET payload_json = '{}', payload_detached = 1 WHERE seq = ?",
      seq,
    );
    this.clearCheckpoint();
    this.mutationEpoch += 1;
    return true;
  }

  /**
   * Replaces all rows in the events table (caller must wrap in ctx.storage.transactionSync).
   * Never uses raw SQL BEGIN/COMMIT because DO SQLite forbids manual transactions.
   */
  replaceAllEvents(events: NewStoredEvent[]): void {
    this.sql.exec("DELETE FROM events; DELETE FROM cell_checkpoints;");
    try {
      this.sql.exec("DELETE FROM sqlite_sequence WHERE name = 'events'");
    } catch {
      // sqlite_sequence may not exist yet on an empty database
    }
    this.mutationEpoch += 1;
    for (const ev of events) {
      this.appendEvent(ev);
    }
  }
}

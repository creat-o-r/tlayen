/**
 * Layer 3: Pluggable Append-Only Merkle DAG Fact Log & Crypto-Shredding Key Ports
 * Pure storage contracts + in-memory implementations for unit tests.
 */

import { generateSubjectShredKey } from "./identity";

export interface EventCausality {
  correlationId?: string;
  parentEventId?: string;
  hopDepth?: number;
  agentId?: string;
}

export interface EventEncryptionMeta {
  mode: "none" | "field-sealed" | "subject-shred" | "blind-relay";
  epoch?: string;
  shredKeyIds?: string[];
}

export interface StoredEvent {
  seq: number;
  id: string;
  cellId: string;
  intentId: string;
  appId: string;
  schemaVersion: number;
  effectiveDate: string;
  createdAt: string;
  actorId: string;
  actorAlias: string;
  actorPubKey?: string;
  actorSig?: string;
  signedPayload?: Record<string, unknown>;
  idempotencyKey?: string;
  causality?: EventCausality;
  encryption?: EventEncryptionMeta;
  payloadDigest: string;
  payloadDetached?: boolean;
  payload: Record<string, unknown>;
  parents: string[];
  prevHash: string;
  hash: string;
}

export type NewStoredEvent = Omit<StoredEvent, "seq">;

export interface CheckpointInstalledPin {
  appId: string;
  pinnedVersion: string;
  installedAt: string;
  installedBy: string;
}

export interface StoredProjectionCheckpoint {
  seq: number;
  eventCount: number;
  headHash: string;
  signedCount: number;
  appsSignature: string;
  installedPins: CheckpointInstalledPin[];
  /** Single-encoded structured snapshot fields (preferred over legacy *Json strings). */
  entities?: Record<string, Record<string, unknown>>;
  registerEntries?: Record<string, unknown[]>;
  uiConfig?: Record<string, unknown>;
  sandboxViolations?: unknown[];
  /** Legacy double-encoded JSON strings retained for backwards compatibility. */
  entitiesJson?: string;
  registerEntriesJson?: string;
  uiConfigJson?: string;
  sandboxViolationsJson?: string;
  verifiedSeq?: number;
  verifiedEventCount?: number;
  verifiedHeadHash?: string;
  verifiedSignedCount?: number;
  verifiedInstalledAppIds?: string[];
  createdAt: string;
}

export interface FactLogStore {
  getAllEvents(): StoredEvent[];
  getEventsAfter?(afterSeq: number): StoredEvent[];
  getLastEvent(): StoredEvent | null;
  getEventCount(): number;
  getMutationEpoch?(): number;
  findEventById?(eventId: string): StoredEvent | null;
  findEventByIdempotencyKey?(idempotencyKey: string): StoredEvent | null;
  hasEventWithSignature?(actorSig: string): boolean;
  appendEvent(event: NewStoredEvent): StoredEvent;
  detachEventPayload?(seq: number): boolean;
  getCheckpoint?(): StoredProjectionCheckpoint | null;
  saveCheckpoint?(checkpoint: StoredProjectionCheckpoint): void;
  clearCheckpoint?(): void;
}

export interface ShredKeyMeta {
  keyId: string;
  subjectRef: string;
  createdAt: string;
  destroyedAt: string | null;
  destroyedBy?: string | null;
}

export interface ShredKeyRecord extends ShredKeyMeta {
  keyB64Url: string | null;
}

/**
 * Pure port for per-subject Data Encryption Keys stored strictly OUTSIDE the immutable Fact Log.
 * Destroying a subject's key permanently erases `shred:v1:` fields without breaking Merkle DAG hashes.
 */
export interface ShredKeyStore {
  ensureKey(subjectRef: string, keyId?: string): ShredKeyRecord;
  getKey(keyId: string): string | null;
  destroyKey(keyId: string, destroyedBy?: string): ShredKeyMeta | null;
  listKeyMeta(): ShredKeyMeta[];
}

function cloneStoredEvent(e: StoredEvent): StoredEvent {
  return {
    ...e,
    parents: [...e.parents],
    ...(e.signedPayload ? { signedPayload: structuredClone(e.signedPayload) } : {}),
    ...(e.causality ? { causality: { ...e.causality } } : {}),
    ...(e.encryption
      ? {
          encryption: {
            ...e.encryption,
            ...(e.encryption.shredKeyIds ? { shredKeyIds: [...e.encryption.shredKeyIds] } : {}),
          },
        }
      : {}),
    payload: structuredClone(e.payload),
  };
}

export class MemoryFactLogStore implements FactLogStore {
  private events: StoredEvent[] = [];
  private checkpoint: StoredProjectionCheckpoint | null = null;
  private mutationEpoch = 0;

  getMutationEpoch(): number {
    return this.mutationEpoch;
  }

  getAllEvents(): StoredEvent[] {
    return this.events.map(cloneStoredEvent);
  }

  getEventsAfter(afterSeq: number): StoredEvent[] {
    return this.events.filter((e) => e.seq > afterSeq).map(cloneStoredEvent);
  }

  getLastEvent(): StoredEvent | null {
    if (this.events.length === 0) return null;
    return cloneStoredEvent(this.events[this.events.length - 1]);
  }

  getEventCount(): number {
    return this.events.length;
  }

  findEventById(eventId: string): StoredEvent | null {
    const id = eventId.trim();
    if (!id) return null;
    const hit = this.events.find((e) => e.id === id);
    return hit ? cloneStoredEvent(hit) : null;
  }

  findEventByIdempotencyKey(idempotencyKey: string): StoredEvent | null {
    const key = idempotencyKey.trim();
    if (!key) return null;
    const hit = this.events.find((e) => e.idempotencyKey === key);
    return hit ? cloneStoredEvent(hit) : null;
  }

  hasEventWithSignature(actorSig: string): boolean {
    const sig = actorSig.trim();
    if (!sig) return false;
    return this.events.some((e) => e.actorSig === sig);
  }

  appendEvent(event: NewStoredEvent): StoredEvent {
    const parents = event.parents && event.parents.length > 0 ? [...event.parents] : [event.prevHash];
    const stored: StoredEvent = {
      ...event,
      seq: this.events.length + 1,
      schemaVersion: event.schemaVersion ?? 1,
      parents,
      prevHash: parents[0],
      ...(event.signedPayload ? { signedPayload: structuredClone(event.signedPayload) } : {}),
      ...(event.causality ? { causality: { ...event.causality } } : {}),
      ...(event.encryption
        ? {
            encryption: {
              ...event.encryption,
              ...(event.encryption.shredKeyIds ? { shredKeyIds: [...event.encryption.shredKeyIds] } : {}),
            },
          }
        : {}),
      payload: structuredClone(event.payload),
    };
    this.events.push(stored);
    this.mutationEpoch += 1;
    return cloneStoredEvent(stored);
  }

  /**
   * Detaches payload bytes for legal/privacy erasure while preserving `payloadDigest` and DAG integrity.
   */
  detachEventPayload(seq: number): boolean {
    const idx = this.events.findIndex((e) => e.seq === seq);
    if (idx === -1) return false;
    this.events[idx] = {
      ...this.events[idx],
      payload: {},
      payloadDetached: true,
    };
    this.checkpoint = null;
    this.mutationEpoch += 1;
    return true;
  }

  getCheckpoint(): StoredProjectionCheckpoint | null {
    return this.checkpoint
      ? (JSON.parse(JSON.stringify(this.checkpoint)) as StoredProjectionCheckpoint)
      : null;
  }

  saveCheckpoint(checkpoint: StoredProjectionCheckpoint): void {
    this.checkpoint = JSON.parse(JSON.stringify(checkpoint)) as StoredProjectionCheckpoint;
  }

  clearCheckpoint(): void {
    this.checkpoint = null;
    this.mutationEpoch += 1;
  }

  /** Test helper for verifying tamper-detection on the Merkle DAG & payloadDigest */
  __tamperEventPayloadForTest(seq: number, payload: Record<string, unknown>): void {
    const idx = this.events.findIndex((e) => e.seq === seq);
    if (idx === -1) throw new Error(`No event with seq ${seq}`);
    this.events[idx] = { ...this.events[idx], payload };
    this.mutationEpoch += 1;
  }

  /** Test helper for verifying tamper-detection on DAG parent pointers */
  __tamperEventParentsForTest(seq: number, parents: string[]): void {
    const idx = this.events.findIndex((e) => e.seq === seq);
    if (idx === -1) throw new Error(`No event with seq ${seq}`);
    this.events[idx] = { ...this.events[idx], parents: [...parents], prevHash: parents[0] ?? "" };
    this.mutationEpoch += 1;
  }
}

export class MemoryShredKeyStore implements ShredKeyStore {
  private readonly keys = new Map<string, ShredKeyRecord>();

  ensureKey(subjectRef: string, keyId?: string): ShredKeyRecord {
    const cleanSubject = subjectRef.trim();
    const id = (keyId?.trim() || `shk_${cleanSubject.replace(/[^a-zA-Z0-9._-]/g, "_")}`).slice(0, 64);
    const existing = this.keys.get(id);
    if (existing) return { ...existing };
    const created: ShredKeyRecord = {
      keyId: id,
      subjectRef: cleanSubject,
      keyB64Url: generateSubjectShredKey(),
      createdAt: new Date().toISOString(),
      destroyedAt: null,
      destroyedBy: null,
    };
    this.keys.set(id, created);
    return { ...created };
  }

  getKey(keyId: string): string | null {
    const rec = this.keys.get(keyId.trim());
    if (!rec || rec.destroyedAt !== null) return null;
    return rec.keyB64Url;
  }

  destroyKey(keyId: string, destroyedBy = "@steward"): ShredKeyMeta | null {
    const rec = this.keys.get(keyId.trim());
    if (!rec) return null;
    const updated: ShredKeyRecord = {
      ...rec,
      keyB64Url: null,
      destroyedAt: rec.destroyedAt ?? new Date().toISOString(),
      destroyedBy: rec.destroyedBy ?? destroyedBy,
    };
    this.keys.set(rec.keyId, updated);
    const { keyB64Url: _wiped, ...meta } = updated;
    return meta;
  }

  listKeyMeta(): ShredKeyMeta[] {
    return Array.from(this.keys.values()).map(({ keyB64Url: _wiped, ...meta }) => ({ ...meta }));
  }
}

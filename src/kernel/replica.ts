/**
 * Layer 4 Pure Circle-0 Module: Local-First Replica Sync & Offline Queue Engine
 *
 * Designed to run identically inside a Browser Web Worker (OPFS / WASM SQLite),
 * Node/Bun/Deno replica, or unit tests. Verifies Merkle-DAG hashes and
 * `payloadDigest` on every synced remote event before persisting locally,
 * supports `afterSeq` incremental fast-forward, detects branch divergence
 * (for CRDT reconciliation in `crdt.ts`), and reconciles offline `dryRun` queues.
 *
 * Zero SQL, HTTP, cloud, DOM, or app-specific dependencies.
 */

import { GENESIS_HASH, computeEventHash, computePayloadDigest } from "./identity";
import type { StoredEvent } from "./storage";

export interface ReplicaSyncState {
  cellId: string;
  lastSeq: number;
  headHash: string;
  eventCount: number;
  pendingOfflineCount: number;
  lastSyncedAt: string | null;
}

export interface OfflineIntentEntry {
  localId: string;
  idempotencyKey: string;
  intentId: string;
  effectiveDate: string;
  payload: Record<string, unknown>;
  createdAt: string;
}

export interface ReplicaStoragePort {
  readEvents(cellId: string): Promise<StoredEvent[]>;
  appendEvents(cellId: string, events: StoredEvent[]): Promise<void>;
  readOfflineQueue(cellId: string): Promise<OfflineIntentEntry[]>;
  writeOfflineQueue(cellId: string, queue: OfflineIntentEntry[]): Promise<void>;
}

export interface ReplicaSyncPlan {
  mode: "up-to-date" | "fast-forward" | "diverged";
  toAppend: StoredEvent[];
  remoteHeadHash: string;
  commonAncestorSeq: number;
  reason?: string;
}

function getEventParents(ev: StoredEvent): string[] {
  if (Array.isArray(ev.parents) && ev.parents.length > 0) return ev.parents;
  return [ev.prevHash || GENESIS_HASH];
}

export function computeSyncPlan(
  localEvents: readonly StoredEvent[],
  remoteEvents: readonly StoredEvent[],
): ReplicaSyncPlan {
  const localLast = localEvents[localEvents.length - 1];
  const localSeq = localLast?.seq ?? 0;
  const localHead = localLast?.hash ?? GENESIS_HASH;

  const sortedRemote = [...remoteEvents].sort((a, b) => a.seq - b.seq);
  if (sortedRemote.length === 0) {
    return {
      mode: "up-to-date",
      toAppend: [],
      remoteHeadHash: localHead,
      commonAncestorSeq: localSeq,
    };
  }

  const localBySeq = new Map<number, StoredEvent>();
  for (const ev of localEvents) localBySeq.set(ev.seq, ev);

  let commonAncestorSeq = 0;
  for (const rem of sortedRemote) {
    const loc = localBySeq.get(rem.seq);
    if (!loc) continue;
    if (loc.hash !== rem.hash) {
      return {
        mode: "diverged",
        toAppend: [],
        remoteHeadHash: sortedRemote[sortedRemote.length - 1].hash,
        commonAncestorSeq,
        reason: `Hash mismatch at seq ${rem.seq}: local ${loc.hash.slice(0, 12)} != remote ${rem.hash.slice(0, 12)}.`,
      };
    }
    commonAncestorSeq = rem.seq;
  }

  const candidates = sortedRemote.filter((ev) => ev.seq > localSeq);
  if (candidates.length === 0) {
    return {
      mode: "up-to-date",
      toAppend: [],
      remoteHeadHash: localHead,
      commonAncestorSeq: localSeq,
    };
  }

  // Verify the first new event chains onto our local head (unless starting from empty replica)
  if (localSeq > 0) {
    const firstParents = getEventParents(candidates[0]);
    if (!firstParents.includes(localHead)) {
      return {
        mode: "diverged",
        toAppend: [],
        remoteHeadHash: sortedRemote[sortedRemote.length - 1].hash,
        commonAncestorSeq,
        reason: `Remote seq ${candidates[0].seq} parents [${firstParents.join(",")}] do not link local head ${localHead.slice(0, 12)}.`,
      };
    }
  }

  return {
    mode: "fast-forward",
    toAppend: candidates,
    remoteHeadHash: candidates[candidates.length - 1].hash,
    commonAncestorSeq: localSeq,
  };
}

export async function verifyIncomingEventFrame(
  ev: StoredEvent,
): Promise<{ valid: boolean; reason?: string }> {
  if (ev.payload !== null && ev.payload !== undefined) {
    const actualDigest = await computePayloadDigest(ev.payload);
    if (ev.payloadDigest && ev.payloadDigest !== actualDigest) {
      return { valid: false, reason: `Payload digest mismatch on seq ${ev.seq}.` };
    }
  }
  const parents = getEventParents(ev);
  const expectedHash = await computeEventHash(parents, {
    id: ev.id,
    cellId: ev.cellId,
    intentId: ev.intentId,
    appId: ev.appId,
    schemaVersion: ev.schemaVersion ?? 1,
    effectiveDate: ev.effectiveDate,
    createdAt: ev.createdAt,
    actorId: ev.actorId,
    actorAlias: ev.actorAlias,
    ...(ev.actorPubKey ? { actorPubKey: ev.actorPubKey } : {}),
    ...(ev.idempotencyKey ? { idempotencyKey: ev.idempotencyKey } : {}),
    ...(ev.causality ? { causality: ev.causality } : {}),
    payloadDigest: ev.payloadDigest,
  });
  if (expectedHash !== ev.hash) {
    return { valid: false, reason: `Merkle-DAG hash mismatch on seq ${ev.seq}.` };
  }
  return { valid: true };
}

export async function applyFastForwardSync(
  storage: ReplicaStoragePort,
  cellId: string,
  remoteEvents: readonly StoredEvent[],
): Promise<{
  mode: "up-to-date" | "fast-forward" | "diverged" | "rejected";
  appended: number;
  headHash: string;
  lastSeq: number;
  reason?: string;
}> {
  const localEvents = await storage.readEvents(cellId);
  const plan = computeSyncPlan(localEvents, remoteEvents);
  const localLast = localEvents[localEvents.length - 1];

  if (plan.mode !== "fast-forward") {
    return {
      mode: plan.mode,
      appended: 0,
      headHash: localLast?.hash ?? GENESIS_HASH,
      lastSeq: localLast?.seq ?? 0,
      ...(plan.reason ? { reason: plan.reason } : {}),
    };
  }

  for (const ev of plan.toAppend) {
    const check = await verifyIncomingEventFrame(ev);
    if (!check.valid) {
      return {
        mode: "rejected",
        appended: 0,
        headHash: localLast?.hash ?? GENESIS_HASH,
        lastSeq: localLast?.seq ?? 0,
        reason: check.reason,
      };
    }
  }

  await storage.appendEvents(cellId, plan.toAppend);
  const last = plan.toAppend[plan.toAppend.length - 1];
  return {
    mode: "fast-forward",
    appended: plan.toAppend.length,
    headHash: last.hash,
    lastSeq: last.seq,
  };
}

export function reconcileOfflineQueue(
  queue: readonly OfflineIntentEntry[],
  confirmedEvents: readonly StoredEvent[],
): { remaining: OfflineIntentEntry[]; confirmedIds: string[] } {
  const confirmedKeys = new Set<string>();
  const confirmedEventIds = new Set<string>();
  for (const ev of confirmedEvents) {
    if (ev.idempotencyKey) confirmedKeys.add(ev.idempotencyKey);
    confirmedEventIds.add(ev.id);
  }
  const remaining: OfflineIntentEntry[] = [];
  const confirmedIds: string[] = [];
  for (const item of queue) {
    if (confirmedKeys.has(item.idempotencyKey) || confirmedEventIds.has(item.localId)) {
      confirmedIds.push(item.localId);
    } else {
      remaining.push(item);
    }
  }
  return { remaining, confirmedIds };
}

export function createMemoryReplicaStorage(): ReplicaStoragePort {
  const eventsByCell = new Map<string, StoredEvent[]>();
  const queueByCell = new Map<string, OfflineIntentEntry[]>();
  return {
    async readEvents(cellId) {
      return [...(eventsByCell.get(cellId) ?? [])];
    },
    async appendEvents(cellId, events) {
      const prev = eventsByCell.get(cellId) ?? [];
      eventsByCell.set(cellId, [...prev, ...events]);
    },
    async readOfflineQueue(cellId) {
      return [...(queueByCell.get(cellId) ?? [])];
    },
    async writeOfflineQueue(cellId, queue) {
      queueByCell.set(cellId, [...queue]);
    },
  };
}

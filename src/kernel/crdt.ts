/**
 * Layer 4 Pure Kernel Engine: Multi-Writer CRDT Convergence & Merkle-DAG Merge Frames
 *
 * Implements:
 *   1. Hybrid Logical Clock (HLC) — monotonic, totally ordered across offline peers.
 *   2. LWW-Map CRDT with tombstones — commutative, associative, idempotent.
 *   3. RGA Sequence CRDT — convergent collaborative text across arbitrary partitions.
 *   4. Dual-track Merkle-DAG branch reconciliation — CRDT entities auto-converge into
 *      multi-parent merge frames (`parents: [localHead, remoteHead]`); causal entities
 *      with concurrent conflicting writes are quarantined for compensating resolution.
 *
 * Zero SQL, HTTP, cloud, DOM, or app-specific dependencies.
 */

import { GENESIS_HASH, computeEventHash, computePayloadDigest } from "./identity";
import type { CompiledCellSchema } from "./ir";
import type { NewStoredEvent, StoredEvent } from "./storage";

// ---------- 1. Hybrid Logical Clock (HLC) ----------

export interface HlcTimestamp {
  wallMs: number;
  logical: number;
  nodeId: string;
}

const MAX_WALL_MS = 999_999_999_999_999;
const MAX_LOGICAL = 999_999;

function sanitizeNodeId(raw: string): string {
  const cleaned = String(raw || "node").replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 64);
  return cleaned || "node";
}

export function createHlc(nodeId: string, wallMs = Date.now(), logical = 0): HlcTimestamp {
  return {
    wallMs: Math.max(0, Math.min(MAX_WALL_MS, Math.trunc(wallMs))),
    logical: Math.max(0, Math.min(MAX_LOGICAL, Math.trunc(logical))),
    nodeId: sanitizeNodeId(nodeId),
  };
}

export function formatHlc(ts: HlcTimestamp): string {
  const w = String(Math.max(0, Math.min(MAX_WALL_MS, Math.trunc(ts.wallMs)))).padStart(15, "0");
  const l = String(Math.max(0, Math.min(MAX_LOGICAL, Math.trunc(ts.logical)))).padStart(6, "0");
  return `${w}:${l}:${sanitizeNodeId(ts.nodeId)}`;
}

export function parseHlc(raw: string): HlcTimestamp | null {
  const m = /^(\d{15}):(\d{6}):([A-Za-z0-9._-]{1,64})$/.exec(String(raw || "").trim());
  if (!m) return null;
  return {
    wallMs: Number(m[1]),
    logical: Number(m[2]),
    nodeId: m[3],
  };
}

export function compareHlc(a: HlcTimestamp | string, b: HlcTimestamp | string): number {
  const ha = typeof a === "string" ? parseHlc(a) : a;
  const hb = typeof b === "string" ? parseHlc(b) : b;
  if (!ha && !hb) return String(a).localeCompare(String(b));
  if (!ha) return -1;
  if (!hb) return 1;
  if (ha.wallMs !== hb.wallMs) return ha.wallMs < hb.wallMs ? -1 : 1;
  if (ha.logical !== hb.logical) return ha.logical < hb.logical ? -1 : 1;
  if (ha.nodeId !== hb.nodeId) return ha.nodeId < hb.nodeId ? -1 : 1;
  return 0;
}

export function tickHlc(prev: HlcTimestamp, nowMs = Date.now()): HlcTimestamp {
  const safeNow = Math.max(0, Math.min(MAX_WALL_MS, Math.trunc(nowMs)));
  if (safeNow > prev.wallMs) {
    return { wallMs: safeNow, logical: 0, nodeId: prev.nodeId };
  }
  return {
    wallMs: prev.wallMs,
    logical: Math.min(MAX_LOGICAL, prev.logical + 1),
    nodeId: prev.nodeId,
  };
}

export function receiveHlc(
  local: HlcTimestamp,
  remote: HlcTimestamp | string,
  nowMs = Date.now(),
): HlcTimestamp {
  const rem = typeof remote === "string" ? parseHlc(remote) : remote;
  if (!rem) return tickHlc(local, nowMs);
  const safeNow = Math.max(0, Math.min(MAX_WALL_MS, Math.trunc(nowMs)));
  const maxWall = Math.max(safeNow, local.wallMs, rem.wallMs);
  let logical = 0;
  if (maxWall === local.wallMs && maxWall === rem.wallMs) {
    logical = Math.min(MAX_LOGICAL, Math.max(local.logical, rem.logical) + 1);
  } else if (maxWall === local.wallMs) {
    logical = Math.min(MAX_LOGICAL, local.logical + 1);
  } else if (maxWall === rem.wallMs) {
    logical = Math.min(MAX_LOGICAL, rem.logical + 1);
  }
  return { wallMs: maxWall, logical, nodeId: local.nodeId };
}

// ---------- 2. LWW-Map CRDT with Tombstones ----------

export interface LwwEntry<T = unknown> {
  value: T | null;
  hlc: string;
  deleted: boolean;
}

export type LwwMapState<T = unknown> = Record<string, LwwEntry<T>>;

export function setLwwField<T>(
  map: LwwMapState<T>,
  key: string,
  value: T,
  hlc: string,
): LwwMapState<T> {
  const prev = map[key];
  if (prev && compareHlc(prev.hlc, hlc) >= 0) return map;
  return {
    ...map,
    [key]: { value, hlc, deleted: false },
  };
}

export function deleteLwwField<T>(
  map: LwwMapState<T>,
  key: string,
  hlc: string,
): LwwMapState<T> {
  const prev = map[key];
  if (prev && compareHlc(prev.hlc, hlc) >= 0) return map;
  return {
    ...map,
    [key]: { value: null, hlc, deleted: true },
  };
}

export function mergeLwwMaps<T>(a: LwwMapState<T>, b: LwwMapState<T>): LwwMapState<T> {
  const out: LwwMapState<T> = {};
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const key of keys) {
    const ea = a[key];
    const eb = b[key];
    if (ea && !eb) {
      out[key] = { ...ea };
    } else if (!ea && eb) {
      out[key] = { ...eb };
    } else if (ea && eb) {
      const cmp = compareHlc(ea.hlc, eb.hlc);
      if (cmp > 0) {
        out[key] = { ...ea };
      } else if (cmp < 0) {
        out[key] = { ...eb };
      } else {
        // Equal HLC tie-break: tombstone wins over value for delete consistency
        const winner = ea.deleted && !eb.deleted ? ea : eb;
        out[key] = { ...winner };
      }
    }
  }
  return out;
}

export function materializeLwwMap<T>(map: LwwMapState<T>): Record<string, T> {
  const out: Record<string, T> = {};
  for (const [key, entry] of Object.entries(map)) {
    if (!entry.deleted && entry.value !== null) {
      out[key] = entry.value;
    }
  }
  return out;
}

// ---------- 3. RGA Sequence CRDT for Collaborative Text ----------

export interface RgaNode {
  /** Globally unique HLC string identifying this character node */
  id: string;
  /** Preceding node ID at insert time ("ROOT" for start of document) */
  origin: string;
  /** Single UTF-16 code unit (or short cluster) */
  ch: string;
  deleted: boolean;
}

export interface RgaTextState {
  nodes: RgaNode[];
}

export const RGA_ROOT = "ROOT";

export function createRgaText(): RgaTextState {
  return { nodes: [] };
}

function buildNodeMap(state: RgaTextState): Map<string, RgaNode> {
  const map = new Map<string, RgaNode>();
  for (const n of state.nodes) {
    const existing = map.get(n.id);
    if (!existing) {
      map.set(n.id, { ...n });
    } else if (n.deleted && !existing.deleted) {
      existing.deleted = true;
    }
  }
  return map;
}

/**
 * Canonical deterministic linearization of an RGA node set.
 * Children of each origin are sorted in DESCENDING HLC order so concurrent
 * inserts at the same position interleave identically on every replica.
 */
function linearizeRgaNodes(nodeMap: Map<string, RgaNode>): RgaNode[] {
  const childrenByOrigin = new Map<string, RgaNode[]>();
  const roots: RgaNode[] = [];

  for (const node of nodeMap.values()) {
    if (node.origin === RGA_ROOT || !nodeMap.has(node.origin)) {
      roots.push(node);
    } else {
      let list = childrenByOrigin.get(node.origin);
      if (!list) {
        list = [];
        childrenByOrigin.set(node.origin, list);
      }
      list.push(node);
    }
  }

  const sortDesc = (a: RgaNode, b: RgaNode) => compareHlc(b.id, a.id);
  roots.sort(sortDesc);
  for (const list of childrenByOrigin.values()) {
    list.sort(sortDesc);
  }

  const ordered: RgaNode[] = [];
  const stack: RgaNode[] = [];
  for (let i = roots.length - 1; i >= 0; i -= 1) {
    stack.push(roots[i]);
  }
  while (stack.length > 0) {
    const current = stack.pop()!;
    ordered.push(current);
    const children = childrenByOrigin.get(current.id);
    if (children) {
      for (let i = children.length - 1; i >= 0; i -= 1) {
        stack.push(children[i]);
      }
    }
  }
  return ordered;
}

export function rgaInsert(
  state: RgaTextState,
  origin: string,
  id: string,
  ch: string,
): RgaTextState {
  const map = buildNodeMap(state);
  if (!map.has(id)) {
    map.set(id, { id, origin: origin || RGA_ROOT, ch, deleted: false });
  }
  return { nodes: linearizeRgaNodes(map) };
}

export function rgaDelete(state: RgaTextState, id: string): RgaTextState {
  const map = buildNodeMap(state);
  const target = map.get(id);
  if (target) {
    target.deleted = true;
  }
  return { nodes: linearizeRgaNodes(map) };
}

export function rgaToString(state: RgaTextState): string {
  let out = "";
  for (const n of state.nodes) {
    if (!n.deleted) out += n.ch;
  }
  return out;
}

export function rgaVisibleNodeIds(state: RgaTextState): string[] {
  const out: string[] = [];
  for (const n of state.nodes) {
    if (!n.deleted) out.push(n.id);
  }
  return out;
}

export function mergeRgaText(a: RgaTextState, b: RgaTextState): RgaTextState {
  const map = buildNodeMap(a);
  for (const n of b.nodes) {
    const existing = map.get(n.id);
    if (!existing) {
      map.set(n.id, { ...n });
    } else if (n.deleted && !existing.deleted) {
      existing.deleted = true;
    }
  }
  return { nodes: linearizeRgaNodes(map) };
}

export function rgaFromString(
  text: string,
  nodeId: string,
  startWallMs = 1,
): { state: RgaTextState; clock: HlcTimestamp } {
  let clock = createHlc(nodeId, startWallMs, 0);
  let origin = RGA_ROOT;
  const nodes: RgaNode[] = [];
  for (let i = 0; i < text.length; i += 1) {
    clock = tickHlc(clock, clock.wallMs);
    const id = formatHlc(clock);
    nodes.push({ id, origin, ch: text[i], deleted: false });
    origin = id;
  }
  return { state: { nodes }, clock };
}

// ---------- 4. Merkle-DAG Dual-Track Branch Reconciliation ----------

export interface CausalConflictItem {
  reason: "concurrent_causal_write";
  targetEntityId: string;
  targetRecordId?: string;
  localEventIds: string[];
  remoteEventIds: string[];
}

export interface DagReconcileResult {
  localHead: string;
  remoteHead: string;
  commonAncestorHashes: string[];
  localOnly: StoredEvent[];
  remoteOnly: StoredEvent[];
  crdtEvents: StoredEvent[];
  causalEvents: StoredEvent[];
  conflicts: CausalConflictItem[];
  needsMergeFrame: boolean;
}

function getHeads(events: readonly StoredEvent[]): string[] {
  if (events.length === 0) return [];
  const referenced = new Set<string>();
  for (const ev of events) {
    const parents = ev.parents?.length ? ev.parents : [ev.prevHash];
    for (const p of parents) {
      if (p && p !== GENESIS_HASH) referenced.add(p);
    }
  }
  return events.filter((ev) => !referenced.has(ev.hash)).map((ev) => ev.hash);
}

function extractTargetKey(
  ev: StoredEvent,
  schema: CompiledCellSchema,
): { entityId: string; recordId?: string; consistency: "causal" | "crdt" } | null {
  const intent = schema.intents[ev.intentId];
  const entityId = intent?.targetEntityId;
  if (!entityId) return null;
  const entity = schema.entities[entityId];
  const consistency = entity?.consistency === "crdt" ? "crdt" : "causal";
  const rawRec = ev.payload?.id ?? ev.payload?.recordId ?? ev.payload?.contactId ?? ev.payload?.noteId;
  const recordId = typeof rawRec === "string" && rawRec.trim() ? rawRec.trim() : undefined;
  return { entityId, ...(recordId ? { recordId } : {}), consistency };
}

export function reconcileBranches(
  localEvents: readonly StoredEvent[],
  remoteEvents: readonly StoredEvent[],
  schema: CompiledCellSchema,
): DagReconcileResult {
  const localByHash = new Map(localEvents.map((e) => [e.hash, e]));
  const remoteByHash = new Map(remoteEvents.map((e) => [e.hash, e]));

  const commonAncestorHashes: string[] = [];
  for (const h of localByHash.keys()) {
    if (remoteByHash.has(h)) commonAncestorHashes.push(h);
  }

  const localOnly = localEvents.filter((e) => !remoteByHash.has(e.hash));
  const remoteOnly = remoteEvents.filter((e) => !localByHash.has(e.hash));

  const crdtEvents: StoredEvent[] = [];
  const causalEvents: StoredEvent[] = [];
  const localCausalByTarget = new Map<string, StoredEvent[]>();
  const remoteCausalByTarget = new Map<string, StoredEvent[]>();

  const classify = (ev: StoredEvent, side: "local" | "remote") => {
    const info = extractTargetKey(ev, schema);
    if (info?.consistency === "crdt") {
      crdtEvents.push(ev);
      return;
    }
    causalEvents.push(ev);
    if (!info) return;
    // Only concurrent mutations to an existing specific record (or same entity creation key) conflict
    const key = info.recordId ? `${info.entityId}::${info.recordId}` : `${info.entityId}::*`;
    const bucket = side === "local" ? localCausalByTarget : remoteCausalByTarget;
    let list = bucket.get(key);
    if (!list) {
      list = [];
      bucket.set(key, list);
    }
    list.push(ev);
  };

  for (const ev of localOnly) classify(ev, "local");
  for (const ev of remoteOnly) classify(ev, "remote");

  const conflicts: CausalConflictItem[] = [];
  for (const [key, localList] of localCausalByTarget.entries()) {
    const remoteList = remoteCausalByTarget.get(key);
    if (!remoteList || remoteList.length === 0) continue;
    const sep = key.indexOf("::");
    const entityId = key.slice(0, sep);
    const recPart = key.slice(sep + 2);
    // Avoid flagging unrelated creates on the same entity as conflicts unless targeting the same recordId
    if (recPart === "*") continue;
    conflicts.push({
      reason: "concurrent_causal_write",
      targetEntityId: entityId,
      targetRecordId: recPart,
      localEventIds: localList.map((e) => e.id),
      remoteEventIds: remoteList.map((e) => e.id),
    });
  }

  const localHeads = getHeads(localEvents);
  const remoteHeads = getHeads(remoteEvents);
  const localHead = localHeads[localHeads.length - 1] ?? GENESIS_HASH;
  const remoteHead = remoteHeads[remoteHeads.length - 1] ?? GENESIS_HASH;

  return {
    localHead,
    remoteHead,
    commonAncestorHashes,
    localOnly,
    remoteOnly,
    crdtEvents,
    causalEvents,
    conflicts,
    needsMergeFrame: localOnly.length > 0 && remoteOnly.length > 0 && conflicts.length === 0,
  };
}

export async function buildDagMergeFrame(input: {
  cellId: string;
  localHead: string;
  remoteHead: string;
  actorId: string;
  actorAlias: string;
  mergedKeys?: string[];
  hlc?: string;
  effectiveDate?: string;
  createdAt?: string;
  eventId?: string;
}): Promise<NewStoredEvent> {
  const parents = [input.localHead, input.remoteHead].filter(Boolean);
  const uniqueParents = [...new Set(parents)].sort();
  if (uniqueParents.length === 0) uniqueParents.push(GENESIS_HASH);

  const createdAt = input.createdAt ?? new Date().toISOString();
  const effectiveDate = input.effectiveDate ?? createdAt.slice(0, 10);
  const id = input.eventId ?? `merge_${uniqueParents.map((p) => p.slice(0, 8)).join("_")}`;
  const payload: Record<string, unknown> = {
    mergeType: "dag-crdt-merge",
    parentHeads: uniqueParents,
    ...(input.mergedKeys ? { mergedKeys: [...input.mergedKeys].sort() } : {}),
    ...(input.hlc ? { hlc: input.hlc } : {}),
  };
  const payloadDigest = await computePayloadDigest(payload);
  const eventBody = {
    id,
    cellId: input.cellId,
    intentId: "kernel.mergeBranch",
    appId: "kernel",
    schemaVersion: 1,
    effectiveDate,
    createdAt,
    actorId: input.actorId,
    actorAlias: input.actorAlias,
    payloadDigest,
  };
  const hash = await computeEventHash(uniqueParents, eventBody);
  return {
    id,
    cellId: input.cellId,
    intentId: "kernel.mergeBranch",
    appId: "kernel",
    schemaVersion: 1,
    effectiveDate,
    createdAt,
    actorId: input.actorId,
    actorAlias: input.actorAlias,
    payloadDigest,
    payload,
    parents: uniqueParents,
    prevHash: uniqueParents[0] ?? GENESIS_HASH,
    hash,
  };
}

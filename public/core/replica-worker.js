/**
 * Local-First Browser Replica Web Worker (`public/core/replica-worker.js`)
 *
 * Persists append-only NDJSON event logs & offline intent queues in OPFS
 * (Origin Private File System) when available, with automatic in-memory fallback
 * for non-OPFS contexts or zero-backend static web servers.
 *
 * Security & correctness:
 *   - Verifies every remote event's `payloadDigest` + Merkle-DAG `hash`
 *     (matching `src/kernel/identity.ts` & `src/kernel/replica.ts`) before append.
 *   - Verifies parent-hash linkage to the local head (detecting branch divergence
 *     instead of silently mixing forked histories).
 *   - Paginates `replica:sync` across `hasMore` / `nextAfterSeq` (capped at 100 pages).
 *
 * Note: An external `@sqlite.org/sqlite-wasm` binary is NOT bundled in this
 * zero-dependency repo. Call `registerSqliteWasmAdapter(adapter)` inside a
 * custom build to back the same worker protocol with full SQLite-WASM + OPFS.
 */

const GENESIS_HASH = "GENESIS";
const MAX_CANONICAL_JSON_DEPTH = 64;
const MAX_SYNC_PAGES = 100;
const MEMORY_EVENTS = new Map();
const MEMORY_QUEUES = new Map();
let sqliteWasmAdapter = null;

export function registerSqliteWasmAdapter(adapter) {
  sqliteWasmAdapter = adapter && typeof adapter.readEvents === "function" ? adapter : null;
}

function sanitizeCellId(raw) {
  return String(raw || "")
    .trim()
    .replace(/^@+/, "")
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "");
}

function canonicalJson(value, depth = 0, seen = null) {
  if (depth > MAX_CANONICAL_JSON_DEPTH) {
    throw new RangeError(`canonicalJson exceeded max depth (${MAX_CANONICAL_JSON_DEPTH}).`);
  }
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  const activeSeen = seen || new WeakSet();
  if (activeSeen.has(value)) {
    throw new TypeError("canonicalJson cannot serialize circular object references.");
  }
  activeSeen.add(value);
  try {
    if (Array.isArray(value)) {
      return `[${value.map((item) => canonicalJson(item, depth + 1, activeSeen)).join(",")}]`;
    }
    const keys = Object.keys(value)
      .filter((k) => value[k] !== undefined)
      .sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k], depth + 1, activeSeen)}`).join(",")}}`;
  } finally {
    activeSeen.delete(value);
  }
}

async function sha256Hex(input) {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

function getEventParents(ev) {
  if (Array.isArray(ev?.parents) && ev.parents.length > 0) {
    return ev.parents.map((p) => String(p).trim()).filter(Boolean);
  }
  return [String(ev?.prevHash || GENESIS_HASH).trim() || GENESIS_HASH];
}

export async function verifyIncomingEventFrame(ev) {
  if (!ev || typeof ev !== "object" || typeof ev.seq !== "number" || !ev.hash) {
    return { valid: false, reason: "Malformed event frame." };
  }
  if (!ev.payloadDetached && ev.payload !== null && ev.payload !== undefined) {
    const actualDigest = await sha256Hex(canonicalJson(ev.payload));
    if (ev.payloadDigest && ev.payloadDigest !== actualDigest) {
      return { valid: false, reason: `Payload digest mismatch on seq ${ev.seq}.` };
    }
  }
  const parents = getEventParents(ev);
  const header = {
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
    ...(ev.actorSig ? { actorSig: ev.actorSig } : {}),
    ...(ev.signedPayload ? { signedPayload: ev.signedPayload } : {}),
    ...(ev.idempotencyKey ? { idempotencyKey: ev.idempotencyKey } : {}),
    ...(ev.causality ? { causality: ev.causality } : {}),
    ...(ev.encryption ? { encryption: ev.encryption } : {}),
    payloadDigest: ev.payloadDigest,
  };
  const material = `${canonicalJson(parents)}\n${canonicalJson(header)}`;
  const expectedHash = await sha256Hex(material);
  if (expectedHash !== ev.hash) {
    return { valid: false, reason: `Merkle-DAG hash mismatch on seq ${ev.seq}.` };
  }
  return { valid: true };
}

export function computeSyncPlan(localEvents, remoteEvents) {
  const localLast = localEvents[localEvents.length - 1];
  const localSeq = localLast?.seq ?? 0;
  const localHead = localLast?.hash ?? GENESIS_HASH;
  const sortedRemote = [...remoteEvents].sort((a, b) => a.seq - b.seq);
  if (sortedRemote.length === 0) {
    return { mode: "up-to-date", toAppend: [], remoteHeadHash: localHead };
  }

  const localBySeq = new Map(localEvents.map((ev) => [ev.seq, ev]));
  for (const rem of sortedRemote) {
    const loc = localBySeq.get(rem.seq);
    if (loc && loc.hash !== rem.hash) {
      return {
        mode: "diverged",
        toAppend: [],
        remoteHeadHash: sortedRemote[sortedRemote.length - 1].hash,
        reason: `Hash mismatch at seq ${rem.seq}: local ${loc.hash.slice(0, 12)} != remote ${rem.hash.slice(0, 12)}.`,
      };
    }
  }

  const candidates = sortedRemote.filter((ev) => ev.seq > localSeq);
  if (candidates.length === 0) {
    return { mode: "up-to-date", toAppend: [], remoteHeadHash: localHead };
  }

  if (localSeq > 0) {
    const firstParents = getEventParents(candidates[0]);
    if (!firstParents.includes(localHead)) {
      return {
        mode: "diverged",
        toAppend: [],
        remoteHeadHash: sortedRemote[sortedRemote.length - 1].hash,
        reason: `Remote seq ${candidates[0].seq} parents [${firstParents.join(",")}] do not link local head ${localHead.slice(0, 12)}.`,
      };
    }
  }

  return {
    mode: "fast-forward",
    toAppend: candidates,
    remoteHeadHash: candidates[candidates.length - 1].hash,
  };
}

async function getOpfsDir() {
  if (!globalThis.navigator?.storage?.getDirectory) return null;
  try {
    const root = await globalThis.navigator.storage.getDirectory();
    return await root.getDirectoryHandle("sovereign-cell-replicas", { create: true });
  } catch {
    return null;
  }
}

async function readTextFile(dir, name) {
  try {
    const fh = await dir.getFileHandle(name, { create: false });
    const file = await fh.getFile();
    return await file.text();
  } catch {
    return "";
  }
}

async function writeTextFile(dir, name, text) {
  const fh = await dir.getFileHandle(name, { create: true });
  const writable = await fh.createWritable();
  await writable.write(text);
  await writable.close();
}

async function readEvents(cellId) {
  if (sqliteWasmAdapter) return sqliteWasmAdapter.readEvents(cellId);
  const dir = await getOpfsDir();
  if (!dir) return [...(MEMORY_EVENTS.get(cellId) || [])];
  const raw = await readTextFile(dir, `${cellId}.events.ndjson`);
  if (!raw.trim()) return [];
  return raw
    .trim()
    .split("\n")
    .map((line) => {
      try {
        return JSON.parse(line);
      } catch {
        return null;
      }
    })
    .filter(Boolean);
}

async function appendVerifiedEvents(cellId, incoming) {
  const existing = await readEvents(cellId);
  const plan = computeSyncPlan(existing, incoming || []);
  if (plan.mode !== "fast-forward") {
    return {
      mode: plan.mode,
      appended: 0,
      events: existing,
      ...(plan.reason ? { reason: plan.reason } : {}),
    };
  }

  const seenHashes = new Set([GENESIS_HASH, ...existing.map((e) => e.hash)]);
  for (const ev of plan.toAppend) {
    const check = await verifyIncomingEventFrame(ev);
    if (!check.valid) {
      return {
        mode: "rejected",
        appended: 0,
        events: existing,
        reason: check.reason,
      };
    }
    const parents = getEventParents(ev);
    for (const parentHash of parents) {
      if (!seenHashes.has(parentHash)) {
        return {
          mode: "rejected",
          appended: 0,
          events: existing,
          reason: `Event #${ev.seq} references unknown parent hash "${parentHash.slice(0, 12)}".`,
        };
      }
    }
    seenHashes.add(ev.hash);
  }

  if (sqliteWasmAdapter) {
    await sqliteWasmAdapter.appendEvents(cellId, plan.toAppend);
    const updated = await sqliteWasmAdapter.readEvents(cellId);
    return { mode: "fast-forward", appended: plan.toAppend.length, events: updated };
  }

  const merged = [...existing, ...plan.toAppend].sort((a, b) => a.seq - b.seq);
  const dir = await getOpfsDir();
  if (!dir) {
    MEMORY_EVENTS.set(cellId, merged);
    return { mode: "fast-forward", appended: plan.toAppend.length, events: merged };
  }
  await writeTextFile(dir, `${cellId}.events.ndjson`, merged.map((e) => JSON.stringify(e)).join("\n"));
  return { mode: "fast-forward", appended: plan.toAppend.length, events: merged };
}

async function readQueue(cellId) {
  if (sqliteWasmAdapter?.readOfflineQueue) return sqliteWasmAdapter.readOfflineQueue(cellId);
  const dir = await getOpfsDir();
  if (!dir) return [...(MEMORY_QUEUES.get(cellId) || [])];
  const raw = await readTextFile(dir, `${cellId}.queue.json`);
  if (!raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeQueue(cellId, queue) {
  if (sqliteWasmAdapter?.writeOfflineQueue) {
    await sqliteWasmAdapter.writeOfflineQueue(cellId, queue);
    return queue;
  }
  const dir = await getOpfsDir();
  if (!dir) {
    MEMORY_QUEUES.set(cellId, [...queue]);
    return queue;
  }
  await writeTextFile(dir, `${cellId}.queue.json`, JSON.stringify(queue));
  return queue;
}

async function getStatus(cellId) {
  const events = await readEvents(cellId);
  const queue = await readQueue(cellId);
  const last = events[events.length - 1];
  const hasOpfs = Boolean(await getOpfsDir());
  return {
    cellId,
    backend: sqliteWasmAdapter ? "sqlite-wasm" : hasOpfs ? "opfs-ndjson" : "memory",
    lastSeq: last?.seq || 0,
    headHash: last?.hash || GENESIS_HASH,
    eventCount: events.length,
    pendingOfflineCount: queue.length,
  };
}

function reconcileQueue(queue, events) {
  const seenKeys = new Set();
  const seenIds = new Set();
  for (const ev of events) {
    if (ev.idempotencyKey) seenKeys.add(ev.idempotencyKey);
    if (ev.id) seenIds.add(ev.id);
  }
  const remaining = [];
  const confirmedIds = [];
  for (const item of queue) {
    if (seenKeys.has(item.idempotencyKey) || seenIds.has(item.localId)) {
      confirmedIds.push(item.localId);
    } else {
      remaining.push(item);
    }
  }
  return { remaining, confirmedIds };
}

async function fetchAllEventsSince(origin, cellId, afterSeq, token) {
  const cleanOrigin = origin.replace(/\/+$/, "");
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  const collected = [];
  let cursor = Number(afterSeq || 0);

  for (let page = 0; page < MAX_SYNC_PAGES; page += 1) {
    const url = `${cleanOrigin}/api/cells/${encodeURIComponent(cellId)}/events?afterSeq=${cursor}&limit=500`;
    const res = await fetch(url, { headers });
    if (!res.ok) {
      throw new Error(`Sync fetch failed with HTTP ${res.status}.`);
    }
    const data = await res.json();
    const batch = Array.isArray(data?.events) ? data.events : [];
    if (batch.length === 0) break;
    collected.push(...batch);
    const nextCursor =
      typeof data?.nextAfterSeq === "number" && data.nextAfterSeq > cursor
        ? data.nextAfterSeq
        : batch[batch.length - 1]?.seq;
    if (!data?.hasMore || !nextCursor || nextCursor <= cursor) break;
    cursor = nextCursor;
  }

  return collected;
}

if (typeof self !== "undefined") {
  self.onmessage = async (event) => {
    const msg = event.data || {};
    const { reqId, type } = msg;
    const cellId = sanitizeCellId(msg.cellId);
    const reply = (payload) => self.postMessage({ reqId, ...payload });

    if (!cellId) {
      reply({ ok: false, error: "Valid cellId is required." });
      return;
    }

    try {
      if (type === "replica:init" || type === "replica:status") {
        reply({ ok: true, status: await getStatus(cellId) });
        return;
      }

      if (type === "replica:read-events") {
        const events = await readEvents(cellId);
        const afterSeq = Number(msg.afterSeq || 0);
        reply({
          ok: true,
          events: afterSeq > 0 ? events.filter((e) => e.seq > afterSeq) : events,
        });
        return;
      }

      if (type === "replica:sync") {
        let incoming = Array.isArray(msg.events) ? msg.events : null;
        if (!incoming && typeof msg.origin === "string" && msg.origin.trim()) {
          const status = await getStatus(cellId);
          incoming = await fetchAllEventsSince(msg.origin, cellId, status.lastSeq, msg.token);
        }
        const result = await appendVerifiedEvents(cellId, incoming || []);
        if (result.mode === "rejected" || result.mode === "diverged") {
          reply({
            ok: false,
            mode: result.mode,
            error: result.reason || `Replica sync ${result.mode}.`,
            status: await getStatus(cellId),
          });
          return;
        }
        const queue = await readQueue(cellId);
        const rec = reconcileQueue(queue, result.events);
        if (rec.confirmedIds.length > 0) await writeQueue(cellId, rec.remaining);
        reply({
          ok: true,
          mode: result.mode,
          appended: result.appended,
          confirmedOfflineIds: rec.confirmedIds,
          status: await getStatus(cellId),
        });
        return;
      }

      if (type === "replica:enqueue-offline") {
        const item = msg.item;
        if (!item || !item.intentId || !item.idempotencyKey) {
          reply({ ok: false, error: "Offline entry requires intentId and idempotencyKey." });
          return;
        }
        const queue = await readQueue(cellId);
        if (!queue.some((q) => q.idempotencyKey === item.idempotencyKey)) {
          queue.push({
            localId: item.localId || `off_${Date.now().toString(36)}`,
            idempotencyKey: item.idempotencyKey,
            intentId: item.intentId,
            effectiveDate: item.effectiveDate || new Date().toISOString().slice(0, 10),
            payload: item.payload || {},
            createdAt: item.createdAt || new Date().toISOString(),
          });
          await writeQueue(cellId, queue);
        }
        reply({ ok: true, queue, status: await getStatus(cellId) });
        return;
      }

      if (type === "replica:reset") {
        MEMORY_EVENTS.delete(cellId);
        MEMORY_QUEUES.delete(cellId);
        const dir = await getOpfsDir();
        if (dir) {
          try {
            await dir.removeEntry(`${cellId}.events.ndjson`);
          } catch {
            // ignore missing
          }
          try {
            await dir.removeEntry(`${cellId}.queue.json`);
          } catch {
            // ignore missing
          }
        }
        reply({ ok: true, status: await getStatus(cellId) });
        return;
      }

      reply({ ok: false, error: `Unknown replica worker message type "${type}".` });
    } catch (err) {
      reply({ ok: false, error: err instanceof Error ? err.message : String(err) });
    }
  };
}

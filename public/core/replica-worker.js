/**
 * Local-First Browser Replica Web Worker (`public/core/replica-worker.js`)
 *
 * Persists append-only NDJSON event logs & offline intent queues in OPFS
 * (Origin Private File System) when available, with automatic in-memory fallback
 * for non-OPFS contexts or zero-backend static web servers.
 *
 * Note: An external `@sqlite.org/sqlite-wasm` binary is NOT bundled in this
 * zero-dependency repo. Call `registerSqliteWasmAdapter(adapter)` inside a
 * custom build to back the same worker protocol with full SQLite-WASM + OPFS.
 */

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

async function getOpfsDir() {
  if (!self.navigator?.storage?.getDirectory) return null;
  try {
    const root = await self.navigator.storage.getDirectory();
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

async function appendEvents(cellId, incoming) {
  if (!Array.isArray(incoming) || incoming.length === 0) return readEvents(cellId);
  if (sqliteWasmAdapter) {
    await sqliteWasmAdapter.appendEvents(cellId, incoming);
    return sqliteWasmAdapter.readEvents(cellId);
  }
  const existing = await readEvents(cellId);
  const bySeq = new Map(existing.map((ev) => [ev.seq, ev]));
  for (const ev of incoming) {
    if (ev && typeof ev.seq === "number" && !bySeq.has(ev.seq)) {
      bySeq.set(ev.seq, ev);
    }
  }
  const merged = Array.from(bySeq.values()).sort((a, b) => a.seq - b.seq);
  const dir = await getOpfsDir();
  if (!dir) {
    MEMORY_EVENTS.set(cellId, merged);
    return merged;
  }
  await writeTextFile(dir, `${cellId}.events.ndjson`, merged.map((e) => JSON.stringify(e)).join("\n"));
  return merged;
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
    headHash: last?.hash || "GENESIS",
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
        const cleanOrigin = msg.origin.replace(/\/+$/, "");
        const url = `${cleanOrigin}/api/cells/${encodeURIComponent(cellId)}/events?afterSeq=${status.lastSeq}&limit=500`;
        const headers = msg.token ? { Authorization: `Bearer ${msg.token}` } : {};
        const res = await fetch(url, { headers });
        if (!res.ok) {
          reply({ ok: false, error: `Sync fetch failed with HTTP ${res.status}.` });
          return;
        }
        const data = await res.json();
        incoming = Array.isArray(data?.events) ? data.events : [];
      }
      const merged = await appendEvents(cellId, incoming || []);
      const queue = await readQueue(cellId);
      const rec = reconcileQueue(queue, merged);
      if (rec.confirmedIds.length > 0) await writeQueue(cellId, rec.remaining);
      reply({
        ok: true,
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

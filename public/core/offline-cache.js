// Layer 7 Core Browser Module: Offline Snapshot Cache (IndexedDB) & Intent Queue Replay Engine
// Zero dependency on app shell DOM or global state.

export function openSnapshotCacheDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open("sc_cell_snapshot_cache_v1", 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("snapshots")) {
        db.createObjectStore("snapshots", { keyPath: "cellId" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("Snapshot cache DB open failed"));
  });
}

/**
 * Privacy minimization: never persist access tokens or live peer presence in offline snapshot cache.
 */
export async function saveCachedCellSnapshot(cellId, payload, defaults = {}) {
  if (!cellId || !payload?.schema || !payload?.projection) return false;
  try {
    const db = await openSnapshotCacheDb();
    const record = {
      cellId,
      cachedAt: new Date().toISOString(),
      catalog: payload.catalog || defaults.catalog || [],
      packs: payload.packs || defaults.packs || [],
      installedAppIds: payload.installedAppIds || defaults.installedAppIds || [],
      installedApps: payload.installedApps || defaults.installedApps || [],
      accessMode: payload.accessMode || defaults.accessMode || "open",
      schema: payload.schema,
      projection: payload.projection,
      events: Array.isArray(payload.events) ? payload.events.slice(-200) : [],
      chain: payload.chain || null,
      envelopes: Array.isArray(payload.envelopes) ? payload.envelopes.slice(0, 100) : [],
    };
    await new Promise((resolve, reject) => {
      const tx = db.transaction("snapshots", "readwrite");
      tx.objectStore("snapshots").put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    return true;
  } catch {
    return false;
  }
}

export async function loadCachedCellSnapshot(cellId) {
  if (!cellId) return null;
  try {
    const db = await openSnapshotCacheDb();
    const record = await new Promise((resolve, reject) => {
      const tx = db.transaction("snapshots", "readonly");
      const req = tx.objectStore("snapshots").get(cellId);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return record;
  } catch {
    return null;
  }
}

/**
 * Replays queued optimistic intents in FIFO order, preserving 5xx/network items for retry
 * and quarantining 4xx/409 rejections into the conflict list.
 */
export async function replayOfflineQueueEntries({ cellId, queue, conflicts, fetchFn }) {
  let synced = 0;
  let newConflicts = 0;
  const remaining = [];
  const nextConflicts = Array.isArray(conflicts) ? [...conflicts] : [];
  for (let i = 0; i < queue.length; i += 1) {
    const entry = queue[i];
    try {
      const headers = { "Content-Type": "application/json" };
      if (entry.idempotencyKey) headers["Idempotency-Key"] = entry.idempotencyKey;
      if (typeof entry.baseSeq === "number") headers["X-Expected-Seq"] = String(entry.baseSeq);
      const res = await fetchFn(`/api/cells/${encodeURIComponent(cellId)}/intents`, {
        method: "POST",
        headers,
        body: JSON.stringify(entry),
      });
      if (!res.ok && res.status >= 500) {
        remaining.push(...queue.slice(i));
        break;
      }
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        nextConflicts.push({
          ...entry,
          rejectedAt: new Date().toISOString(),
          status: res.status,
          conflict: res.status === 409 || errBody.conflict === true,
          currentSeq: errBody.currentSeq,
          missedCount: Array.isArray(errBody.missedEvents) ? errBody.missedEvents.length : 0,
          error: errBody.error || `Rejected (${res.status})`,
        });
        newConflicts += 1;
        continue;
      }
      synced += 1;
    } catch {
      remaining.push(...queue.slice(i));
      break;
    }
  }
  return { synced, newConflicts, remaining, conflicts: nextConflicts };
}

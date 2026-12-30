// Layer 7 Core Browser Module: Remote Cell Snapshot Fetch & Cross-Space Record Envelope Delivery
// Zero dependency on global app shell state.

export async function ensureRemoteCellSnapshot({
  targetCell,
  state,
  mountedCellStore,
  remoteCellSnapshotCache,
  slugifyWorkspace,
  cellFetch,
}) {
  const norm = slugifyWorkspace(targetCell);
  if (!norm) return null;
  if (norm === state.cellId && state.rawProjection) {
    return { status: "ready", schema: state.rawSchema, projection: state.rawProjection };
  }
  const mounted = mountedCellStore.get(norm);
  if (mounted?.projection) return mounted;
  const cached = remoteCellSnapshotCache.get(norm);
  if (cached) return cached;
  remoteCellSnapshotCache.set(norm, { status: "loading" });
  try {
    const res = await cellFetch(`/api/cells/${encodeURIComponent(norm)}/state`, {}, norm);
    if (res.status === 401 || res.status === 403) {
      const restricted = { status: "restricted" };
      remoteCellSnapshotCache.set(norm, restricted);
      document.querySelectorAll(`sc-record-embed[cell="${CSS.escape(norm)}"]`).forEach((el) => el.render?.());
      return restricted;
    }
    if (!res.ok) {
      const failed = { status: "unavailable" };
      remoteCellSnapshotCache.set(norm, failed);
      document.querySelectorAll(`sc-record-embed[cell="${CSS.escape(norm)}"]`).forEach((el) => el.render?.());
      return failed;
    }
    const data = await res.json();
    const ready = {
      status: "ready",
      schema: data.schema,
      projection: data.projection,
      chain: data.chain,
      catalog: data.catalog,
      eventCount: data.events?.length ?? 0,
      installedAppIds: data.installedAppIds,
      presence: data.presence,
    };
    remoteCellSnapshotCache.set(norm, ready);
    document.querySelectorAll(`sc-record-embed[cell="${CSS.escape(norm)}"]`).forEach((el) => el.render?.());
    return ready;
  } catch {
    const offline = { status: "unavailable" };
    remoteCellSnapshotCache.set(norm, offline);
    return offline;
  }
}

export async function sendRecordEnvelopeToSpace({
  entityId,
  recordId,
  targetCellId,
  state,
  shareEnvelopeRegistry,
  slugifyWorkspace,
  parseShardedId,
  ensureRemoteSnapshot,
  cellFetch,
  getActiveMountedWorkspaces,
  fetchMountedCellSnapshot,
  toast,
}) {
  const dest = slugifyWorkspace(targetCellId);
  if (!dest) return;
  const parsed = parseShardedId(String(recordId || ""));
  const originCell = parsed?.cellId || state.cellId;
  const rawId = parsed ? parsed.rawId : String(recordId || "");
  const def = state.schema?.entities?.[entityId];
  const rec = state.projection?.entities?.[entityId]?.[recordId];
  const title = String(rec?.data?.[def?.titleField || "alias"] || rawId);
  const embedTok = `[[embed:@${originCell}/${entityId}:${rawId}]]`;

  const snap = await ensureRemoteSnapshot(dest);
  const destIntents = snap?.schema?.intents || {};
  let intentId = "";
  let payload = {};
  if (destIntents["chat.sendMessage"]) {
    intentId = "chat.sendMessage";
    payload = {
      roomKey: "#general",
      roomLabel: "#general",
      scopeKind: "workspace",
      kind: "message",
      body: `Shared ${def?.label || entityId} ${title} from @${originCell}\n${embedTok}`,
    };
  } else if (destIntents["collab.createNote"]) {
    intentId = "collab.createNote";
    payload = {
      alias: `#shared-${rawId.slice(0, 18)}`,
      content: `Shared from @${originCell}: ${title}\n\n${embedTok}`,
    };
  } else {
    const builders = Array.from(shareEnvelopeRegistry.values()).sort((a, b) => a.order - b.order);
    let matched = null;
    for (const builder of builders) {
      try {
        const res = builder.build({ destIntents, originCell, entityId, rawId, title, embedTok, def });
        if (res?.intentId) {
          matched = res;
          break;
        }
      } catch { /* isolate envelope builder errors */ }
    }
    if (matched) {
      intentId = matched.intentId;
      payload = matched.payload || {};
    } else {
      await navigator.clipboard?.writeText(embedTok);
      toast(`Copied ${embedTok} — set up @${dest} first to post envelopes.`, "info");
      return;
    }
  }

  const res = await cellFetch(
    `/api/cells/${encodeURIComponent(dest)}/intents`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        intentId,
        payload,
        actor: { id: state.sessionId ? `session:${state.sessionId}` : undefined, alias: state.alias },
      }),
    },
    dest,
  );
  const json = await res.json();
  if (!res.ok || !json.ok) throw new Error(json.error || `Could not send envelope to @${dest}.`);
  if (getActiveMountedWorkspaces().includes(dest)) {
    await fetchMountedCellSnapshot(dest);
  }
  toast(`Sent live @${originCell} card to @${dest}!`, "success");
}

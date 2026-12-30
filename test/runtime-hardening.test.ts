import { describe, expect, it } from "vitest";
import { createCellEngine, installApps } from "../src/apps";
import { canonicalJson } from "../src/kernel/identity";
import { MemoryFactLogStore } from "../src/kernel/storage";
import { derSignatureToRawP256, rawP256ToDerSignature } from "../src/kernel/webauthn";
import { createStandaloneHost, type StandaloneCellStore } from "../src/runtime/standalone-host";

const ACTOR = { id: "actor-1", alias: "@steward", role: "owner" as const };

async function loadNodeModules(): Promise<{
  fs: { mkdtempSync(prefix: string): string; rmSync(p: string, opts: { recursive: boolean; force: boolean }): void };
  os: { tmpdir(): string };
  path: { join(...parts: string[]): string };
  NodeSqliteFactLogStore: new (dbPath?: string) => MemoryFactLogStore & {
    close(): void;
    getEventsPaginated(opts?: { afterSeq?: number; beforeSeq?: number; limit?: number }): {
      events: ReturnType<MemoryFactLogStore["getAllEvents"]>;
      hasMore: boolean;
      nextAfterSeq: number | null;
      totalCount: number;
    };
    getMeta(key: string): string | null;
    setMeta(key: string, value: string): void;
  };
}> {
  const fsMod = "node:fs";
  const osMod = "node:os";
  const pathMod = "node:path";
  const storeMod = "../scripts/node-sqlite-store.mjs";
  const [fs, os, path, sqliteMod] = await Promise.all([
    import(/* @vite-ignore */ fsMod),
    import(/* @vite-ignore */ osMod),
    import(/* @vite-ignore */ pathMod),
    import(/* @vite-ignore */ storeMod),
  ]);
  return {
    fs: fs.default ?? fs,
    os: os.default ?? os,
    path: path.default ?? path,
    NodeSqliteFactLogStore: sqliteMod.NodeSqliteFactLogStore,
  };
}

describe("Slice 1D: Runtime Hardening (Verified importBundle, Persistent node:sqlite, Pagination & Serialized Writes)", () => {
  it("exports, cryptographically verifies, imports, fast-forwards, and rejects tampered or divergent bundles", async () => {
    const srcStore = new MemoryFactLogStore();
    const srcEngine = createCellEngine("orchard", srcStore);
    await installApps(srcEngine, ["core", "collab"], ACTOR);
    const n1 = await srcEngine.dispatchIntent({
      intentId: "collab.createNote",
      effectiveDate: "2026-04-01",
      payload: { alias: "#harvest", tag: "ops", content: "First harvest note" },
      actor: ACTOR,
    });

    const bundleV1 = await srcEngine.exportBundle();
    expect(bundleV1.chainValid).toBe(true);
    expect(bundleV1.eventCount).toBe(3);

    // 1. Tampered bundle MUST be rejected without mutating target store
    const tampered = structuredClone(bundleV1);
    tampered.events[2].payload.content = "TAMPERED!";
    const targetStore = new MemoryFactLogStore();
    const targetEngine = createCellEngine("orchard", targetStore);
    const badRes = await targetEngine.importBundle(tampered);
    expect(badRes.ok).toBe(false);
    expect(badRes.brokenAtSeq).toBe(3);
    expect(targetStore.getEventCount()).toBe(0);

    // 2. Valid bundle imports atomically into empty store
    const okRes = await targetEngine.importBundle(bundleV1);
    expect(okRes.ok).toBe(true);
    expect(okRes.importedCount).toBe(3);
    expect(okRes.skippedCount).toBe(0);
    expect(okRes.headHash).toBe(bundleV1.headHash);
    expect((await targetEngine.verifyChain()).valid).toBe(true);
    expect(targetEngine.computeProjection().entities["collab.note"][n1.event.id]?.data.content).toBe(
      "First harvest note",
    );

    // 3. Fast-forward import appends only new tail events when prefix matches
    const n2 = await srcEngine.dispatchIntent({
      intentId: "collab.createNote",
      effectiveDate: "2026-04-02",
      payload: { alias: "#compost", tag: "roadmap", content: "Compost bay plan" },
      actor: ACTOR,
    });
    const bundleV2 = await srcEngine.exportBundle();
    const ffRes = await targetEngine.importBundle(bundleV2);
    expect(ffRes.ok).toBe(true);
    expect(ffRes.importedCount).toBe(1);
    expect(ffRes.skippedCount).toBe(3);
    expect(targetEngine.computeProjection().entities["collab.note"][n2.event.id]?.data.alias).toBe(
      "#compost",
    );

    // 4. Divergent history is rejected without overwriting committed events
    await targetEngine.dispatchIntent({
      intentId: "collab.createNote",
      effectiveDate: "2026-04-03",
      payload: { alias: "#local-only", tag: "ops", content: "Diverged locally" },
      actor: ACTOR,
    });
    await srcEngine.dispatchIntent({
      intentId: "collab.createNote",
      effectiveDate: "2026-04-03",
      payload: { alias: "#remote-only", tag: "ops", content: "Diverged remotely" },
      actor: ACTOR,
    });
    const bundleV3 = await srcEngine.exportBundle();
    const divRes = await targetEngine.importBundle(bundleV3);
    expect(divRes.ok).toBe(false);
    expect(divRes.brokenAtSeq).toBe(5);
  });

  it("persists Merkle-DAG events, checkpoints, and cursor-paginated queries across disk restarts via Node 22 node:sqlite", async () => {
    const { fs, os, path, NodeSqliteFactLogStore } = await loadNodeModules();
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "tlayen-sqlite-"));
    const dbPath = path.join(tmpDir, "farm.sqlite");

    try {
      // Session 1: write events and close SQLite database
      const store1 = new NodeSqliteFactLogStore(dbPath);
      const engine1 = createCellEngine("farm", store1);
      await installApps(engine1, ["core", "collab"], ACTOR);
      for (let i = 1; i <= 5; i += 1) {
        await engine1.dispatchIntent({
          intentId: "collab.createNote",
          effectiveDate: `2026-05-0${i}`,
          payload: { alias: `#note-${i}`, tag: "ops", content: `Entry ${i}` },
          actor: ACTOR,
        });
      }
      store1.setMeta("accessMode", "public-read");
      const tip1 = (await engine1.verifyChain()).headHash;
      store1.close();

      // Session 2: reopen from disk and verify full cryptographic & projection fidelity
      const store2 = new NodeSqliteFactLogStore(dbPath);
      const engine2 = createCellEngine("farm", store2);
      expect(store2.getMeta("accessMode")).toBe("public-read");
      const check2 = await engine2.verifyChain();
      expect(check2.valid).toBe(true);
      expect(check2.checked).toBe(7); // 2 install + 5 notes
      expect(check2.headHash).toBe(tip1);
      expect(Object.keys(engine2.computeProjection().entities["collab.note"] ?? {})).toHaveLength(5);

      // Cursor pagination: page 1 (limit 3) -> page 2 (afterSeq=3, limit 3) -> page 3
      const p1 = store2.getEventsPaginated({ limit: 3 });
      expect(p1.events.map((e) => e.seq)).toEqual([1, 2, 3]);
      expect(p1.hasMore).toBe(true);
      expect(p1.nextAfterSeq).toBe(3);

      const p2 = store2.getEventsPaginated({ afterSeq: p1.nextAfterSeq!, limit: 3 });
      expect(p2.events.map((e) => e.seq)).toEqual([4, 5, 6]);
      expect(p2.hasMore).toBe(true);
      expect(p2.nextAfterSeq).toBe(6);

      const p3 = store2.getEventsPaginated({ afterSeq: p2.nextAfterSeq!, limit: 3 });
      expect(p3.events.map((e) => e.seq)).toEqual([7]);
      expect(p3.hasMore).toBe(false);
      expect(p3.nextAfterSeq).toBeNull();

      // Verify full canonical SqliteFactLogStore parity via SqlExecutor:
      // ShredKeyStore, detachEventPayload(seq), hasEventWithSignature, deleteMeta, listMetaByPrefix
      const shredRec = (store2 as unknown as {
        ensureKey(ref: string): { keyId: string; keyB64Url: string | null };
        getKey(id: string): string | null;
        destroyKey(id: string, by: string): { destroyedAt: string | null } | null;
        detachEventPayload(seq: number): boolean;
        hasEventWithSignature(sig: string): boolean;
        deleteMeta(k: string): void;
        listMetaByPrefix(p: string): Array<{ key: string; value: string }>;
      });
      const k = shredRec.ensureKey("subject:1");
      expect(k.keyB64Url).toBeTruthy();
      expect(shredRec.getKey(k.keyId)).toBe(k.keyB64Url);
      const destroyed = shredRec.destroyKey(k.keyId, "@steward");
      expect(destroyed?.destroyedAt).toBeTruthy();
      expect(shredRec.getKey(k.keyId)).toBeNull();

      expect(shredRec.detachEventPayload(7)).toBe(true);
      expect(shredRec.detachEventPayload(9999)).toBe(false);
      expect(store2.getAllEvents().find((e) => e.seq === 7)?.payloadDetached).toBe(true);
      expect(shredRec.hasEventWithSignature("nonexistent-sig")).toBe(false);

      store2.setMeta("auth_otp:test1", '{"expiresAt":"2099-01-01T00:00:00.000Z"}');
      expect(shredRec.listMetaByPrefix("auth_otp:").length).toBe(1);
      shredRec.deleteMeta("auth_otp:test1");
      expect(store2.getMeta("auth_otp:test1")).toBeNull();

      store2.close();
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("serializes concurrent async writes without hash-chain races when guarded by a promise mutex", async () => {
    const store = new MemoryFactLogStore();
    const engine = createCellEngine("concurrent", store);
    await installApps(engine, ["core", "collab"], ACTOR);

    let writeTail = Promise.resolve();
    const runSerialized = <T>(fn: () => Promise<T>): Promise<T> => {
      const prev = writeTail;
      let release!: () => void;
      writeTail = new Promise<void>((r) => {
        release = r;
      });
      return prev.then(fn).finally(() => release());
    };

    const results = await Promise.all(
      Array.from({ length: 12 }, (_, idx) =>
        runSerialized(() =>
          engine.dispatchIntent({
            intentId: "collab.createNote",
            effectiveDate: "2026-06-01",
            payload: { alias: `#burst-${idx + 1}`, tag: "ops", content: `Burst ${idx + 1}` },
            actor: ACTOR,
          }),
        ),
      ),
    );

    expect(results).toHaveLength(12);
    const chain = await engine.verifyChain();
    expect(chain.valid).toBe(true);
    expect(chain.checked).toBe(14);
  });

  it("enforces Wave B crypto guards, single-encoded checkpoints, cache invalidation, and StandaloneHost LRU/bounds", async () => {
    // 1. canonicalJson depth + cycle guards
    let deep: unknown = "leaf";
    for (let i = 0; i < 80; i += 1) deep = { next: deep };
    expect(() => canonicalJson(deep)).toThrow(/maximum nesting depth/i);
    const cyclic: Record<string, unknown> = {};
    cyclic.self = cyclic;
    expect(() => canonicalJson(cyclic)).toThrow(/circular/i);

    // 2. Strict ASN.1 DER ECDSA bounds checks
    const raw = new Uint8Array(64);
    raw[0] = 1;
    raw[31] = 2;
    raw[32] = 3;
    raw[63] = 4;
    const validDer = rawP256ToDerSignature(raw);
    expect(derSignatureToRawP256(validDer)).toEqual(raw);
    const trailingDer = new Uint8Array([...validDer, 0x00]);
    expect(() => derSignatureToRawP256(trailingDer)).toThrow();
    const negRDer = new Uint8Array([0x30, 0x06, 0x02, 0x01, 0x80, 0x02, 0x01, 0x01]);
    expect(() => derSignatureToRawP256(negRDer)).toThrow(/negative/i);
    const nonMinimalRDer = new Uint8Array([0x30, 0x07, 0x02, 0x02, 0x00, 0x01, 0x02, 0x01, 0x01]);
    expect(() => derSignatureToRawP256(nonMinimalRDer)).toThrow(/non-minimal/i);

    // 3. Engine cache hit + structured checkpoint + mutationEpoch invalidation
    const store = new MemoryFactLogStore();
    const engine = createCellEngine("cache-check", store);
    await installApps(engine, ["core", "collab"], ACTOR);
    await engine.dispatchIntent({
      intentId: "collab.createNote",
      effectiveDate: "2026-06-01",
      payload: { alias: "#cached", tag: "ops", content: "Original" },
      actor: ACTOR,
    });
    const proj1 = engine.computeProjection();
    const proj2 = engine.computeProjection();
    expect(proj2).toBe(proj1);
    const cp = store.getCheckpoint();
    expect(cp?.entities).toBeTruthy();
    expect(cp?.entitiesJson).toBeUndefined();
    const seq = store.getLastEvent()!.seq;
    expect(store.detachEventPayload(seq)).toBe(true);
    const proj3 = engine.computeProjection();
    expect(proj3).not.toBe(proj1);
    expect(Object.keys(proj3.entities["collab.note"] ?? {})).toHaveLength(0);

    // 4. Legacy double-encoded *Json checkpoint remains readable
    const legacyStore = new MemoryFactLogStore();
    const legacyEngine = createCellEngine("legacy-cp", legacyStore);
    await installApps(legacyEngine, ["core", "collab"], ACTOR);
    await legacyEngine.dispatchIntent({
      intentId: "collab.createNote",
      effectiveDate: "2026-06-01",
      payload: { alias: "#legacy", tag: "ops", content: "From legacy JSON" },
      actor: ACTOR,
    });
    const freshCp = legacyStore.getCheckpoint()!;
    legacyStore.saveCheckpoint({
      seq: freshCp.seq,
      eventCount: freshCp.eventCount,
      headHash: freshCp.headHash,
      signedCount: freshCp.signedCount,
      appsSignature: freshCp.appsSignature,
      installedPins: freshCp.installedPins,
      entitiesJson: JSON.stringify(freshCp.entities),
      registerEntriesJson: JSON.stringify(freshCp.registerEntries),
      uiConfigJson: JSON.stringify(freshCp.uiConfig),
      sandboxViolationsJson: JSON.stringify(freshCp.sandboxViolations),
      createdAt: freshCp.createdAt,
    });
    const freshEngine = createCellEngine("legacy-cp", legacyStore);
    const loadedProj = freshEngine.computeProjection();
    expect(Object.values(loadedProj.entities["collab.note"] ?? {})[0]?.data.alias).toBe("#legacy");

    // 5. StandaloneHost LRU eviction, cellExists 404, bounded events tail & admin GET gates
    const closedCells: string[] = [];
    const createdMeta = new Map<string, Map<string, string>>();
    const existingCells = new Set<string>(["cell-a", "cell-b", "cell-c", "big-cell"]);
    const makeStore = (cellId: string): StandaloneCellStore => {
      const mem = new MemoryFactLogStore();
      const meta = createdMeta.get(cellId) ?? new Map<string, string>();
      createdMeta.set(cellId, meta);
      return Object.assign(mem, {
        getMeta: (k: string) => meta.get(k) ?? null,
        setMeta: (k: string, v: string) => { meta.set(k, v); },
        deleteMeta: (k: string) => { meta.delete(k); },
        listMetaByPrefix: (p: string) =>
          Array.from(meta.entries())
            .filter(([k]) => k.startsWith(p))
            .map(([key, value]) => ({ key, value })),
        getEventsPaginated: () => ({ events: [], hasMore: false, nextAfterSeq: null, totalCount: 0 }),
        close: () => { closedCells.push(cellId); },
      });
    };
    const host = createStandaloneHost({
      createStore: makeStore,
      cellExists: (id) => existingCells.has(id),
      maxLoadedCells: 2,
      readBaseHtml: async () => "<html></html>",
    });

    const missing = await host.handleRequest(new Request("http://local/api/cells/ghost-cell/state"));
    expect(missing.status).toBe(404);

    host.getCell("cell-a");
    host.getCell("cell-b");
    host.getCell("cell-c");
    expect(closedCells).toContain("cell-a");

    // Bounded events tail (>120 events) on /state
    const big = host.getCell("big-cell");
    await installApps(big.engine, ["core", "collab"], ACTOR);
    for (let i = 0; i < 125; i += 1) {
      await big.engine.dispatchIntent({
        intentId: "collab.createNote",
        effectiveDate: "2026-06-01",
        payload: { alias: `#n-${i}`, tag: "ops", content: `Note ${i}` },
        actor: ACTOR,
      });
    }
    const bigStateRes = await host.handleRequest(new Request("http://local/api/cells/big-cell/state"));
    const bigState = (await bigStateRes.json()) as {
      events: Array<{ seq: number }>;
      eventsTotal: number;
      eventsTruncated: boolean;
      eventsBeforeSeq: number | null;
    };
    expect(bigState.eventsTotal).toBe(127);
    expect(bigState.events).toHaveLength(120);
    expect(bigState.eventsTruncated).toBe(true);
    expect(bigState.eventsBeforeSeq).toBe(bigState.events[0].seq);

    // Admin gate on GET /auth and GET /grants when public-read
    big.accessMode = "public-read";
    const anonAuth = await host.handleRequest(new Request("http://local/api/cells/big-cell/auth"));
    expect(anonAuth.status).toBe(401);
    const anonGrants = await host.handleRequest(new Request("http://local/api/cells/big-cell/grants"));
    expect(anonGrants.status).toBe(401);
  });

  it("verifies Wave C StandaloneHost Layer-6 route parity (schema, blobs/Range, streams, token policy, access-log, sessions, envelopes/send, body cap)", async () => {
    const { fs, os, path, NodeSqliteFactLogStore } = await loadNodeModules();
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "sc-wave-c-"));
    const evicted: Array<{ cellId: string; rule: Record<string, unknown> }> = [];
    try {
      const host = createStandaloneHost({
        createStore: (cellId) => new NodeSqliteFactLogStore(path.join(tmpDir, `${cellId}.sqlite`)) as unknown as StandaloneCellStore,
        onEvictSockets: (cellId, rule) => { evicted.push({ cellId, rule: rule as unknown as Record<string, unknown> }); },
        readBaseHtml: async () => "<html></html>",
      });

      // GET /api/schema
      const schemaRes = await host.handleRequest(new Request("http://local/api/schema"));
      expect(schemaRes.status).toBe(200);
      const schemaJson = (await schemaRes.json()) as { catalog: unknown[] };
      expect(Array.isArray(schemaJson.catalog) && schemaJson.catalog.length > 0).toBe(true);

      // Install collab on src-cell so app-scoped storage routes accept it
      const src = host.getCell("src-cell");
      await installApps(src.engine, ["core", "collab"], ACTOR);

      // Blobs: POST -> GET 200 (nosniff + CSP sandbox) -> GET 206 Range -> DELETE
      const blobPost = await host.handleRequest(
        new Request("http://local/api/cells/src-cell/apps/collab/blobs/hello-bin", {
          method: "POST",
          headers: { "X-Blob-Mime": "text/plain" },
          body: "hello world",
        }),
      );
      expect(blobPost.status).toBe(201);
      const blobGet = await host.handleRequest(new Request("http://local/api/cells/src-cell/apps/collab/blobs/hello-bin"));
      expect(blobGet.status).toBe(200);
      expect(blobGet.headers.get("X-Content-Type-Options")).toBe("nosniff");
      expect(blobGet.headers.get("Content-Security-Policy")).toBe("sandbox");
      expect(await blobGet.text()).toBe("hello world");
      const blobRange = await host.handleRequest(
        new Request("http://local/api/cells/src-cell/apps/collab/blobs/hello-bin", {
          headers: { Range: "bytes=0-4" },
        }),
      );
      expect(blobRange.status).toBe(206);
      expect(await blobRange.text()).toBe("hello");
      const blobDel = await host.handleRequest(
        new Request("http://local/api/cells/src-cell/apps/collab/blobs/hello-bin", { method: "DELETE" }),
      );
      expect(blobDel.status).toBe(200);

      // Streams: POST -> GET -> GET _items -> DELETE
      const streamPost = await host.handleRequest(
        new Request("http://local/api/cells/src-cell/apps/collab/streams/notes/s1", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ items: [{ kind: "msg", payload: { text: "hi" } }] }),
        }),
      );
      expect(streamPost.status).toBe(201);
      const streamItems = await host.handleRequest(
        new Request("http://local/api/cells/src-cell/apps/collab/streams/notes/_items"),
      );
      expect(streamItems.status).toBe(200);
      const itemsJson = (await streamItems.json()) as { items: unknown[] };
      expect(itemsJson.items).toHaveLength(1);
      const streamDel = await host.handleRequest(
        new Request("http://local/api/cells/src-cell/apps/collab/streams/notes/s1", { method: "DELETE" }),
      );
      expect(streamDel.status).toBe(200);

      // Token policy + access-log + 256 KB body cap
      const tokRes = await host.handleRequest(
        new Request("http://local/api/cells/src-cell/tokens", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ label: "ops", scopes: ["read", "write", "admin"] }),
        }),
      );
      expect(tokRes.status).toBe(201);
      const tokId = ((await tokRes.json()) as { token: { id: string } }).token.id;
      const polRes = await host.handleRequest(
        new Request(`http://local/api/cells/src-cell/tokens/${tokId}/policy`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ paused: true }),
        }),
      );
      expect(polRes.status).toBe(200);
      expect(evicted.some((e) => e.rule.revokedTokenId === tokId)).toBe(true);
      const logRes = await host.handleRequest(new Request("http://local/api/cells/src-cell/access-log"));
      expect(logRes.status).toBe(200);
      const logJson = (await logRes.json()) as { ok: boolean; entries: unknown[] };
      expect(logJson.ok).toBe(true);
      expect(logJson.entries.length).toBeGreaterThanOrEqual(1);

      const bigBody = JSON.stringify({ pad: "x".repeat(300 * 1024) });
      const tooBig = await host.handleRequest(
        new Request(`http://local/api/cells/src-cell/tokens/${tokId}/policy`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: bigBody,
        }),
      );
      expect(tooBig.status).toBe(413);

      // Sessions GET + POST disconnect
      src.presence.set("sess-1", { sessionId: "sess-1", deviceId: "dev-1234", alias: "@steward" });
      const sessGet = await host.handleRequest(new Request("http://local/api/cells/src-cell/sessions"));
      expect(sessGet.status).toBe(200);
      expect(((await sessGet.json()) as { presence: unknown[] }).presence).toHaveLength(1);
      const sessPost = await host.handleRequest(
        new Request("http://local/api/cells/src-cell/sessions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId: "sess-1" }),
        }),
      );
      expect(sessPost.status).toBe(200);
      expect(((await sessPost.json()) as { disconnected: number }).disconnected).toBe(1);
      expect(evicted.some((e) => e.rule.sessionId === "sess-1")).toBe(true);

      // POST /envelopes/send in-process delivery
      const sendRes = await host.handleRequest(
        new Request("http://local/api/cells/src-cell/envelopes/send", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ toCell: "dst-cell", kind: "message", message: "ping from src" }),
        }),
      );
      expect(sendRes.status).toBe(201);
      const dst = host.getCell("dst-cell");
      await installApps(dst.engine, ["core", "collab"], ACTOR);
      const inboundList = dst.envelopes.filter((e) => e.direction === "inbound");
      expect(inboundList).toHaveLength(1);
      const resolveRes = await host.handleRequest(
        new Request(`http://local/api/cells/dst-cell/envelopes/${inboundList[0].id}/resolve`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "accept" }),
        }),
      );
      expect(resolveRes.status).toBe(200);
      const resolvedJson = (await resolveRes.json()) as {
        ok: boolean;
        envelope: { status: string; acceptedEventId: string | null };
      };
      expect(resolvedJson.ok).toBe(true);
      expect(resolvedJson.envelope.status).toBe("accepted");
      expect(resolvedJson.envelope.acceptedEventId).toBeTruthy();

      host.closeAll();
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("enforces full WebSocket protocol parity via standalone host.ws (OT, presence, signals, lens, deviceId disconnect)", async () => {
    const { fs, os, path, NodeSqliteFactLogStore } = await loadNodeModules();
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "tlayen-ws-parity-"));
    try {
      const host = createStandaloneHost({
        createStore: (id) =>
          new NodeSqliteFactLogStore(path.join(tmpDir, `${id}.sqlite`)) as unknown as StandaloneCellStore,
        readBaseHtml: async () => "<!doctype html><html><body></body></html>",
      });

      // Install collab app & create a note to test live OT patching
      const cell = host.getCell("ws-cell");
      await installApps(cell.engine, ["core", "collab"], ACTOR);

      const createNoteRes = await host.handleRequest(
        new Request("http://local/api/cells/ws-cell/intents", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            intentId: "collab.createNote",
            payload: { alias: "#draft", tag: "guide", content: "Hello" },
          }),
        }),
      );
      expect(createNoteRes.status).toBe(201);
      const createNoteJson = (await createNoteRes.json()) as {
        event?: { payload?: { id?: string } };
        projection?: { entities?: Record<string, Record<string, unknown>> };
      };
      const noteId =
        createNoteJson.event?.payload?.id ??
        Object.keys(createNoteJson.projection?.entities?.["collab.note"] ?? {})[0];
      expect(noteId).toBeTruthy();

      // Helper to capture frames from mock sinks
      const makeSink = () => {
        const frames: string[] = [];
        const closed: Array<{ code?: number; reason?: string }> = [];
        return {
          frames,
          closed,
          sink: {
            send: (json: string) => frames.push(json),
            close: (code?: number, reason?: string) => closed.push({ code, reason }),
          },
          parsed: () =>
            frames.map((f) => {
              if (f === "pong") return { type: "raw:pong" };
              return JSON.parse(f) as Record<string, unknown>;
            }),
        };
      };

      const peerA = makeSink();
      const peerB = makeSink();
      const peerReadOnly = makeSink();
      const peerScopedOut = makeSink();

      const tA = await host.ws.authorize(
        "ws-cell",
        new Headers(),
        new URL("http://local/ws/cells/ws-cell?alias=@alice&deviceId=dev-alice-1"),
      );
      expect(tA.ok).toBe(true);
      if (!tA.ok) return;
      const sA = await host.ws.open(tA, peerA.sink, "sess-a");

      const tB = await host.ws.authorize(
        "ws-cell",
        new Headers(),
        new URL("http://local/ws/cells/ws-cell?alias=@bob&deviceId=dev-bob-1"),
      );
      expect(tB.ok).toBe(true);
      if (!tB.ok) return;
      const sB = await host.ws.open(tB, peerB.sink, "sess-b");

      // Open frames include auth:challenge, cell:init, and presence:update
      expect(peerA.parsed().some((m) => m.type === "auth:challenge")).toBe(true);
      expect(peerA.parsed().some((m) => m.type === "cell:init")).toBe(true);
      expect(peerA.parsed().some((m) => m.type === "presence:update")).toBe(true);

      // Plain text & JSON ping/pong
      await host.ws.message("ws-cell", sA.sessionId, "ping");
      await host.ws.message("ws-cell", sA.sessionId, JSON.stringify({ type: "ping" }));
      expect(peerA.parsed().some((m) => m.type === "raw:pong")).toBe(true);
      expect(peerA.parsed().some((m) => m.type === "pong")).toBe(true);

      // presence:set broadcasts presence:update with updated view
      peerB.frames.length = 0;
      await host.ws.message(
        "ws-cell",
        sA.sessionId,
        JSON.stringify({ type: "presence:set", activeView: "events", alias: "@alice-v2" }),
      );
      const presUpdate = peerB.parsed().find((m) => m.type === "presence:update") as
        | { presence: Array<{ sessionId: string; activeView: string; alias: string }> }
        | undefined;
      expect(presUpdate?.presence.some((p) => p.sessionId === "sess-a" && p.activeView === "events" && p.alias === "@alice-v2")).toBe(true);

      // ephemeral:signal & chat:typing fan out to peerB but not back to sender
      peerA.frames.length = 0;
      peerB.frames.length = 0;
      await host.ws.message(
        "ws-cell",
        sA.sessionId,
        JSON.stringify({ type: "ephemeral:signal", topic: "cursor", roomKey: "#main", payload: { x: 42 } }),
      );
      await host.ws.message(
        "ws-cell",
        sA.sessionId,
        JSON.stringify({ type: "chat:typing", roomKey: "#main", typing: true }),
      );
      expect(peerA.frames).toHaveLength(0);
      expect(peerB.parsed().some((m) => m.type === "ephemeral:signal" && m.topic === "cursor")).toBe(true);
      expect(peerB.parsed().some((m) => m.type === "chat:typing" && m.typing === true)).toBe(true);

      // Read-only & lens-scoped peers
      await host.ws.open(
        {
          cellId: "ws-cell",
          auth: { ok: true, authenticated: true, scopes: ["read"], principalAlias: "@reader" },
          activeView: "overview",
          alias: "@reader",
          color: "#10b981",
          mcpClient: false,
          isAutomation: false,
          pendingApproval: false,
        },
        peerReadOnly.sink,
        "sess-ro",
      );
      await host.ws.open(
        {
          cellId: "ws-cell",
          auth: {
            ok: true,
            authenticated: true,
            scopes: ["read", "write"],
            principalAlias: "@scoped",
            lens: { scopeRefs: ["note-other"], intents: ["collab.createNote"] },
          },
          activeView: "overview",
          alias: "@scoped",
          color: "#8b5cf6",
          mcpClient: false,
          isAutomation: false,
          pendingApproval: false,
        },
        peerScopedOut.sink,
        "sess-scoped",
      );

      // Read-only peer cannot send collab:patch or intent:dispatch
      peerReadOnly.frames.length = 0;
      await host.ws.message(
        "ws-cell",
        "sess-ro",
        JSON.stringify({ type: "collab:patch", noteId, field: "content", baseRev: 0, op: { start: 5, delCount: 0, ins: "!" } }),
      );
      expect(peerReadOnly.parsed().some((m) => m.type === "error")).toBe(true);
      await host.ws.message(
        "ws-cell",
        "sess-ro",
        JSON.stringify({ type: "intent:dispatch", requestId: "r1", intentId: "collab.updateNote", payload: { id: noteId, alias: "#x", content: "bad" } }),
      );
      expect(peerReadOnly.parsed().some((m) => m.type === "intent:ack" && m.requestId === "r1" && m.ok === false)).toBe(true);

      // Lens-restricted peer cannot dispatch disallowed intent
      peerScopedOut.frames.length = 0;
      await host.ws.message(
        "ws-cell",
        "sess-scoped",
        JSON.stringify({ type: "intent:dispatch", requestId: "r2", intentId: "collab.updateNote", payload: { id: noteId, alias: "#x", content: "bad" } }),
      );
      expect(peerScopedOut.parsed().some((m) => m.type === "intent:ack" && m.requestId === "r2" && m.ok === false)).toBe(true);

      // Concurrent OT collab:patch from A and B both baseRev=0 -> merged without losing either edit; scoped-out peer does NOT receive it
      peerA.frames.length = 0;
      peerB.frames.length = 0;
      peerScopedOut.frames.length = 0;
      await host.ws.message(
        "ws-cell",
        sA.sessionId,
        JSON.stringify({ type: "collab:patch", noteId, field: "content", baseRev: 0, op: { start: 5, delCount: 0, ins: " world" } }),
      );
      await host.ws.message(
        "ws-cell",
        sB.sessionId,
        JSON.stringify({ type: "collab:patch", noteId, field: "content", baseRev: 0, op: { start: 5, delCount: 0, ins: "!" } }),
      );
      expect(peerA.parsed().some((m) => m.type === "collab:ack" && m.rev === 1)).toBe(true);
      expect(peerB.parsed().some((m) => m.type === "collab:ack" && m.rev === 2)).toBe(true);
      const patchToA = peerA.parsed().find((m) => m.type === "collab:patch") as { content?: string; rev?: number } | undefined;
      expect(patchToA?.rev).toBe(2);
      expect(patchToA?.content).toContain("world");
      expect(patchToA?.content).toContain("!");
      expect(peerScopedOut.parsed().some((m) => m.type === "collab:patch")).toBe(false);

      // Live draft is exposed via buildState and cleared when collab.updateNote commits via HTTP
      const stBefore = await host.buildState(host.getCell("ws-cell"));
      expect((stBefore.liveDrafts as Record<string, unknown>)[noteId]).toBeTruthy();

      const commitRes = await host.handleRequest(
        new Request("http://local/api/cells/ws-cell/intents", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            intentId: "collab.updateNote",
            payload: { id: noteId, alias: "#final", content: "Committed" },
          }),
        }),
      );
      expect(commitRes.status).toBe(201);
      const stAfter = await host.buildState(host.getCell("ws-cell"));
      expect((stAfter.liveDrafts as Record<string, unknown>)[noteId]).toBeUndefined();

      // POST /sessions disconnect by deviceId closes matching sink & broadcasts presence:update
      peerA.frames.length = 0;
      const discRes = await host.handleRequest(
        new Request("http://local/api/cells/ws-cell/sessions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ deviceId: "dev-bob-1" }),
        }),
      );
      expect(discRes.status).toBe(200);
      expect(((await discRes.json()) as { disconnected: number }).disconnected).toBe(1);
      expect(peerB.closed.length).toBe(1);
      expect(peerB.closed[0].code).toBe(4001);
      const afterDisc = peerA.parsed().find((m) => m.type === "presence:update") as
        | { presence: Array<{ sessionId: string }> }
        | undefined;
      expect(afterDisc?.presence.some((p) => p.sessionId === "sess-b")).toBe(false);

      host.closeAll();
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

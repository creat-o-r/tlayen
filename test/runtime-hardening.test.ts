import { describe, expect, it } from "vitest";
import { createCellEngine, installApps } from "../src/apps";
import { MemoryFactLogStore } from "../src/kernel/storage";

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
});

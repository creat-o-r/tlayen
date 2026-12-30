import { describe, expect, it } from "vitest";
import { createCellEngine, installApps } from "../src/apps";
import {
  GENESIS_HASH,
  extractShredKeyId,
  generateHandleSigningKeyPair,
  isShreddedCiphertext,
  shredSealText,
  shredUnsealText,
} from "../src/kernel/identity";
import { computeMerkleRoot, sealEventSegment, verifySealedSegment } from "../src/kernel/segments";
import { MemoryFactLogStore, MemoryShredKeyStore } from "../src/kernel/storage";

const ACTOR = { id: "peer:steward", alias: "@steward", role: "owner" as const };

describe("Milestone 1 Slice 1A: Merkle DAG Fact Log, Crypto-Shredding & Sealed Segments", () => {
  it("appends canonical Merkle DAG frames with parents[], schemaVersion, and payloadDigest and verifies multi-parent merge frames", async () => {
    const store = new MemoryFactLogStore();
    const engine = createCellEngine("dag-cell", store);
    await installApps(engine, ["core", "collab"], ACTOR);

    const a = await engine.dispatchIntent({
      intentId: "collab.createNote",
      schemaVersion: 2,
      payload: { alias: "#branch-a", tag: "roadmap", content: "Branch A draft" },
      actor: ACTOR,
    });
    expect(a.event.schemaVersion).toBe(2);
    expect(a.event.parents).toHaveLength(1);
    expect(a.event.parents[0]).toBe(a.event.prevHash);
    expect(a.event.payloadDigest).toMatch(/^[a-f0-9]{64}$/);

    const b = await engine.dispatchIntent({
      intentId: "collab.createNote",
      payload: { alias: "#branch-b", tag: "roadmap", content: "Branch B draft" },
      actor: ACTOR,
    });

    // Multi-parent Merkle DAG merge frame linking both current head (b) and earlier branch (a)
    const merged = await engine.dispatchIntent({
      intentId: "collab.createNote",
      extraParents: [a.event.hash],
      payload: { alias: "#merged", tag: "roadmap", content: "Merged branches A + B" },
      actor: ACTOR,
    });
    expect(merged.event.parents).toEqual([b.event.hash, a.event.hash]);
    expect((await engine.verifyChain()).valid).toBe(true);

    // Tampering with DAG parent pointer is caught immediately
    store.__tamperEventParentsForTest(merged.event.seq, [b.event.hash, "deadbeef"]);
    const brokenDag = await engine.verifyChain();
    expect(brokenDag.valid).toBe(false);
    expect(brokenDag.brokenAtSeq).toBe(merged.event.seq);
    expect(brokenDag.reason).toContain("unknown Merkle DAG parent");
  });

  it("supports chain-safe per-subject crypto-shredding (shred:v1:) and payload detachment without breaking verifyChain()", async () => {
    const store = new MemoryFactLogStore();
    const shredKeys = new MemoryShredKeyStore();
    const engine = createCellEngine("compliance-cell", store);
    await installApps(engine, ["core", "collab"], ACTOR);

    const keyRec = shredKeys.ensureKey("@guest-subject");
    expect(keyRec.keyB64Url).toBeTruthy();

    const sealedBody = await shredSealText("Confidential arrival instructions: gate #4821", keyRec.keyId, keyRec.keyB64Url!);
    expect(isShreddedCiphertext(sealedBody)).toBe(true);
    expect(extractShredKeyId(sealedBody)).toBe(keyRec.keyId);

    const created = await engine.dispatchIntent({
      intentId: "collab.createNote",
      encryption: { mode: "subject-shred", shredKeyIds: [keyRec.keyId] },
      payload: { alias: "#guest-note", tag: "ops", content: sealedBody },
      actor: ACTOR,
    });
    expect(created.event.encryption).toEqual({ mode: "subject-shred", shredKeyIds: [keyRec.keyId] });

    // Before key destruction: authorized reader unseals plaintext cleanly
    const plain = await shredUnsealText(
      String(engine.computeProjection().entities["collab.note"][created.event.id].data.content),
      shredKeys.getKey(keyRec.keyId),
    );
    expect(plain).toBe("Confidential arrival instructions: gate #4821");
    expect((await engine.verifyChain()).valid).toBe(true);

    // Destroy subject's DEK outside the immutable log -> ciphertext becomes permanently unrecoverable, chain stays 100% valid
    const destroyed = shredKeys.destroyKey(keyRec.keyId, "@steward");
    expect(destroyed?.destroyedAt).toBeTruthy();
    expect(shredKeys.getKey(keyRec.keyId)).toBeNull();
    expect(await shredUnsealText(sealedBody, shredKeys.getKey(keyRec.keyId))).toBeNull();
    expect((await engine.verifyChain()).valid).toBe(true);

    // Detaching raw payload via payloadDigest also preserves 100% Merkle DAG chain validity while omitting record from replay
    expect(store.detachEventPayload(created.event.seq)).toBe(true);
    const afterDetachChain = await engine.verifyChain();
    expect(afterDetachChain.valid).toBe(true);
    expect(engine.computeProjection().entities["collab.note"][created.event.id]).toBeUndefined();
  });

  it("seals and verifies content-addressed Merkle segments with optional ECDSA signatures and catches corruption", async () => {
    const store = new MemoryFactLogStore();
    const engine = createCellEngine("archive-cell", store);
    await installApps(engine, ["core", "collab"], ACTOR);
    await engine.dispatchIntent({
      intentId: "collab.createNote",
      payload: { alias: "#doc-1", tag: "guide", content: "Immutable truth" },
      actor: ACTOR,
    });

    const signer = await generateHandleSigningKeyPair();
    const events = store.getAllEvents();
    const seg1 = await sealEventSegment({
      cellId: "archive-cell",
      events,
      prevManifestCid: null,
      signerPrivateKey: signer.privateKey,
      signerPubKey: signer.pubKeyToken,
    });

    expect(seg1.manifest.cid).toMatch(/^seg_[a-f0-9]{64}$/);
    expect(seg1.manifest.seqStart).toBe(1);
    expect(seg1.manifest.seqEnd).toBe(events.length);
    expect(seg1.manifest.merkleRoot).toBe(await computeMerkleRoot(events.map((e) => e.hash)));
    expect(seg1.manifest.headHashes).toEqual([events[events.length - 1].hash]);
    expect(await computeMerkleRoot([])).toBe(GENESIS_HASH);

    const verified = await verifySealedSegment(seg1.ndjson, seg1.manifest);
    expect(verified.valid).toBe(true);
    expect(verified.verifiedSignature).toBe(true);
    expect(verified.eventCount).toBe(events.length);

    // Bit-rot / tampering detection on segment content
    const corrupted = await verifySealedSegment(seg1.ndjson.replace("Immutable truth", "Altered truth!!"), seg1.manifest);
    expect(corrupted.valid).toBe(false);
    expect(corrupted.reason).toContain("CID mismatch");

    // Linked second segment chaining prevManifestCid
    await engine.dispatchIntent({
      intentId: "collab.createNote",
      payload: { alias: "#doc-2", tag: "guide", content: "Segment two" },
      actor: ACTOR,
    });
    const seg2Events = store.getEventsAfter(seg1.manifest.seqEnd);
    const seg2 = await sealEventSegment({
      cellId: "archive-cell",
      events: seg2Events,
      prevManifestCid: seg1.manifest.cid,
      signerPrivateKey: signer.privateKey,
      signerPubKey: signer.pubKeyToken,
    });
    expect(seg2.manifest.prevManifestCid).toBe(seg1.manifest.cid);
    expect((await verifySealedSegment(seg2.ndjson, seg2.manifest)).valid).toBe(true);
  });

  it("migrates legacy pre-v2 SQLite schemas (events, cell_tokens, live_drafts) idempotently before appending intents", async () => {
    const fsMod = "node:fs";
    const osMod = "node:os";
    const pathMod = "node:path";
    const sqliteMod = "node:sqlite";
    const storeMod = "../scripts/node-sqlite-store.mjs";
    const [fs, os, path, nodeSqlite, storeExports] = await Promise.all([
      import(/* @vite-ignore */ fsMod),
      import(/* @vite-ignore */ osMod),
      import(/* @vite-ignore */ pathMod),
      import(/* @vite-ignore */ sqliteMod),
      import(/* @vite-ignore */ storeMod),
    ]);
    const fsApi = fs.default ?? fs;
    const osApi = os.default ?? os;
    const pathApi = path.default ?? path;
    const tmpDir = fsApi.mkdtempSync(pathApi.join(osApi.tmpdir(), "tlayen-legacy-migrate-"));
    const dbPath = pathApi.join(tmpDir, "legacy.sqlite");

    try {
      // Seed a legacy pre-v2 database missing schema_version, parents_json, payload_digest,
      // encryption_json, idempotency_key, actor_sig, recent_ops_json, and cell_tokens policy columns.
      const legacyDb = new nodeSqlite.DatabaseSync(dbPath);
      legacyDb.exec(`
        CREATE TABLE events (
          seq INTEGER PRIMARY KEY AUTOINCREMENT,
          id TEXT NOT NULL UNIQUE,
          cell_id TEXT NOT NULL,
          intent_id TEXT NOT NULL,
          app_id TEXT NOT NULL,
          effective_date TEXT NOT NULL,
          created_at TEXT NOT NULL,
          actor_id TEXT NOT NULL,
          actor_name TEXT NOT NULL,
          payload_json TEXT NOT NULL,
          prev_hash TEXT NOT NULL,
          hash TEXT NOT NULL
        );
        INSERT INTO events (
          id, cell_id, intent_id, app_id, effective_date, created_at,
          actor_id, actor_name, payload_json, prev_hash, hash
        ) VALUES (
          'evt-legacy-1', 'legacy-cell', 'kernel.installApp', 'kernel', '2026-01-01', '2026-01-01T00:00:00.000Z',
          'peer:steward', '@steward', '{"appId":"core"}', '${GENESIS_HASH}', 'legacyhash0001'
        );
        CREATE TABLE cell_tokens (
          id TEXT PRIMARY KEY,
          label TEXT NOT NULL,
          token_hash TEXT NOT NULL UNIQUE,
          scopes_json TEXT NOT NULL,
          allowed_intents_json TEXT,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          revoked_at TEXT
        );
        CREATE TABLE live_drafts (
          note_id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          content TEXT NOT NULL,
          rev INTEGER NOT NULL,
          updated_by TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
      `);
      legacyDb.close();

      // Opening via NodeSqliteFactLogStore runs initSchema() and must upgrade all columns cleanly
      const store = new storeExports.NodeSqliteFactLogStore(dbPath);
      try {
        // Second initSchema() call must remain completely idempotent
        store.initSchema();
        expect(store.getSchemaVersion()).toBe(3);

        const migrated = store.getAllEvents();
        expect(migrated).toHaveLength(1);
        expect(migrated[0].actorAlias).toBe("@steward");
        expect(migrated[0].schemaVersion).toBe(1);
        expect(migrated[0].parents).toEqual([GENESIS_HASH]);

        // Append a new family.createHousehold event on the migrated database (previously threw SQLITE_ERROR)
        const engine = createCellEngine("legacy-cell", store);
        await installApps(engine, ["core", "family"], ACTOR);
        const created = await engine.dispatchIntent({
          intentId: "family.createHousehold",
          payload: { alias: "test11", circle: "inner-family", stewardAlias: "@sine" },
          actor: ACTOR,
        });
        expect(created.event.schemaVersion).toBe(1);
        expect(created.event.payloadDigest).toMatch(/^[a-f0-9]{64}$/);
        expect(created.event.parents[0]).toBe(created.event.prevHash);
        expect(store.getAllEvents().some((e: { id: string }) => e.id === created.event.id)).toBe(true);
      } finally {
        store.close();
      }
    } finally {
      fsApi.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

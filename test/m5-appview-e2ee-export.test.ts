import { describe, expect, it } from "vitest";
import { createCellEngine } from "../src/apps";
import {
  buildBlindRelayEventFrame,
  createRelayEpoch,
  openRelayPayload,
  unwrapRelayEpochKey,
} from "../src/kernel/e2ee";
import { GENESIS_HASH, generateHandleEncryptionKeyPair } from "../src/kernel/identity";
import { MemoryFactLogStore } from "../src/kernel/storage";
import { formatCellExportResponse } from "../src/runtime/cell-coordinator";
import {
  createEmptyRelayEpochState,
  getActiveRelayEpoch,
  parseRelayEpochState,
  revokeAndRotateRelayEpoch,
  serializeRelayEpochState,
  upsertRelayEpoch,
  verifyBlindRelayEventIntegrity,
} from "../src/runtime/e2ee-relay";
import type { Principal } from "../src/kernel/identity";

const ACTOR: Principal = { id: "did:p256:alice", alias: "@alice", role: "owner" };

describe("M5 Export Formats, E2EE Blind Relay & AppView Firehose", () => {
  it("exports Cell bundles as JSON, streamable NDJSON, and semantic JSON-LD", async () => {
    const store = new MemoryFactLogStore();
    const engine = createCellEngine("exp-cell", store);
    await engine.dispatchIntent({ intentId: "kernel.installApp", payload: { appId: "collab" }, actor: ACTOR });
    await engine.dispatchIntent({
      intentId: "collab.createNote",
      payload: { alias: "@spec", tag: "guide", content: "Open export format" },
      actor: ACTOR,
    });
    const bundle = (await engine.exportBundle()) as unknown as Parameters<typeof formatCellExportResponse>[0]["bundle"];

    const jsonRes = formatCellExportResponse({
      cellId: "exp-cell",
      bundle,
      format: "json",
    });
    expect(jsonRes.headers.get("Content-Type")).toContain("application/json");

    const ndjsonRes = formatCellExportResponse({
      cellId: "exp-cell",
      bundle,
      format: "ndjson",
    });
    expect(ndjsonRes.headers.get("Content-Type")).toContain("application/x-ndjson");
    const ndjsonLines = (await ndjsonRes.text()).trim().split("\n");
    expect(ndjsonLines.length).toBe(3);

    const jsonLdRes = formatCellExportResponse({
      cellId: "exp-cell",
      bundle,
      projection: engine.computeProjection(),
      schema: engine.schema,
      baseUrl: "https://peer.example.org",
      format: "jsonld",
    });
    expect(jsonLdRes.headers.get("Content-Type")).toContain("application/ld+json");
    const ld = (await jsonLdRes.json()) as { "@context": Record<string, unknown>; "@graph": unknown[] };
    expect(ld["@context"]["collab.note"]).toBe("sc:collab.note");
    expect(ld["@graph"].length).toBe(1);
  });

  it("manages blind-relay E2EE epochs, revocation rotation, and ciphertext-only DAG integrity", async () => {
    const alice = await generateHandleEncryptionKeyPair(true);
    const bob = await generateHandleEncryptionKeyPair(true);
    const ep1 = await createRelayEpoch({
      epochNumber: 1,
      recipientEncPubKeys: [alice.encPubKeyToken, bob.encPubKeyToken],
    });
    let state = upsertRelayEpoch(createEmptyRelayEpochState(), ep1.epoch, true);
    const roundTripped = parseRelayEpochState(serializeRelayEpochState(state));
    expect(getActiveRelayEpoch(roundTripped)?.epochId).toBe(ep1.epoch.epochId);

    const frame = await buildBlindRelayEventFrame({
      id: "ev-e2ee-1",
      cellId: "priv-cell",
      intentId: "app.sealed",
      appId: "app",
      effectiveDate: "2026-12-30",
      actorId: ACTOR.id,
      actorAlias: ACTOR.alias,
      parents: [GENESIS_HASH],
      epochId: ep1.epoch.epochId,
      dekBytes: ep1.dekBytes,
      plaintextPayload: { secret: "blind-relay-ok" },
    });
    const verified = await verifyBlindRelayEventIntegrity({ ...frame, seq: 1 });
    expect(verified.valid).toBe(true);

    const opened = await openRelayPayload({
      cellId: "priv-cell",
      parents: frame.parents,
      dekBytes: ep1.dekBytes,
      sealed: frame.payload as unknown as Parameters<typeof openRelayPayload>[0]["sealed"],
    });
    expect(opened).toEqual({ secret: "blind-relay-ok" });

    // Revoke Bob & rotate to epoch 2 (only Alice can unwrap epoch 2)
    const rotated = await revokeAndRotateRelayEpoch({
      state: roundTripped,
      remainingRecipientEncPubKeys: [alice.encPubKeyToken],
    });
    state = rotated.state;
    expect(state.activeEpochId).toBe(rotated.envelope.epochId);
    expect(rotated.envelope.epochNumber).toBe(2);
    expect(await unwrapRelayEpochKey(rotated.envelope, alice.privateKey, alice.encPubKeyToken)).toEqual(
      rotated.dekBytes,
    );
    expect(await unwrapRelayEpochKey(rotated.envelope, bob.privateKey, bob.encPubKeyToken)).toBeNull();
  });

  it("ingests NDJSON CDC streams into disposable AppView SQLite FTS5 with cursor resume", async () => {
    const appviewPath = "../scripts/appview-indexer.mjs";
    const mod = (await import(/* @vite-ignore */ appviewPath)) as {
      openAppViewDb: (p: string) => { db: { close: () => void }; hasFts5: boolean };
      ingestCdcNdjsonBatch: (h: unknown, sourceKey: string, text: string) => {
        ingested: number;
        nextAfterSeq: number | null;
        hasMore: boolean;
      };
      searchAppView: (h: unknown, query: string) => Array<{ cell_id: string; seq: number }>;
    };
    const db = mod.openAppViewDb(":memory:");
    try {
      const ndjson = [
        JSON.stringify({ seq: 1, id: "e1", cellId: "alpha", intentId: "note.create", appId: "note", actorAlias: "@a", effectiveDate: "2026-12-30", hash: "h1", payload: { text: "federated mesh" } }),
        JSON.stringify({ type: "cursor", cellId: "alpha", hasMore: true, nextAfterSeq: 1, headHash: "h1" }),
      ].join("\n");
      const out = mod.ingestCdcNdjsonBatch(db, "https://peer.example/api/cells/alpha", ndjson);
      expect(out.ingested).toBe(1);
      expect(out.nextAfterSeq).toBe(1);
      expect(out.hasMore).toBe(true);

      const hits = mod.searchAppView(db, "federated");
      expect(hits.length).toBe(1);
      expect(hits[0].cell_id).toBe("alpha");
    } finally {
      db.db.close();
    }
  });
});

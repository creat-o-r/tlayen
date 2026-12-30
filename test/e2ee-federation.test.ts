import { describe, expect, it } from "vitest";
import {
  buildBlindRelayEventFrame,
  buildFederationManifest,
  createRelayEpoch,
  isBlindRelayPayload,
  openRelayPayload,
  rotateRelayEpoch,
  unwrapRelayEpochKey,
  validateFederationOrigin,
} from "../src/kernel/e2ee";
import {
  GENESIS_HASH,
  computeEventHash,
  computePayloadDigest,
  generateHandleEncryptionKeyPair,
} from "../src/kernel/identity";
import { createStandaloneHost, type StandaloneCellStore } from "../src/runtime/standalone-host";
import { MemoryFactLogStore } from "../src/kernel/storage";

describe("Milestone 4B: Blind-Relay E2EE Epochs & Cross-Host Federation Discovery", () => {
  it("wraps epoch DEKs per member, enforces revocation forward secrecy, and binds ciphertext to cell/epoch/parents", async () => {
    const alice = await generateHandleEncryptionKeyPair(true);
    const bob = await generateHandleEncryptionKeyPair(true);
    const carol = await generateHandleEncryptionKeyPair(true);

    // Epoch 1: Alice + Bob
    const ep1 = await createRelayEpoch({
      epochNumber: 1,
      recipientEncPubKeys: [alice.encPubKeyToken, bob.encPubKeyToken],
    });
    expect(ep1.epoch.epochNumber).toBe(1);
    expect(ep1.epoch.prevEpochId).toBeNull();

    const aliceDek1 = await unwrapRelayEpochKey(ep1.epoch, alice.privateKey, alice.encPubKeyToken);
    const bobDek1 = await unwrapRelayEpochKey(ep1.epoch, bob.privateKey, bob.encPubKeyToken);
    const carolDek1 = await unwrapRelayEpochKey(ep1.epoch, carol.privateKey, carol.encPubKeyToken);
    expect(aliceDek1).toEqual(ep1.dekBytes);
    expect(bobDek1).toEqual(ep1.dekBytes);
    expect(carolDek1).toBeNull();

    // Seal a blind-relay event frame; relay verifies Merkle hash & payloadDigest with ZERO keys!
    const secretPayload = { title: "Private Strategy", budget: 42000 };
    const frame1 = await buildBlindRelayEventFrame({
      id: "ev-e2ee-1",
      cellId: "vault-cell",
      intentId: "notes.create",
      appId: "notes",
      effectiveDate: "2026-12-30",
      actorId: "did:p256:alice",
      actorAlias: "@alice",
      parents: [GENESIS_HASH],
      epochId: ep1.epoch.epochId,
      dekBytes: ep1.dekBytes,
      plaintextPayload: secretPayload,
    });
    expect(frame1.encryption).toEqual({ mode: "blind-relay", epoch: ep1.epoch.epochId });
    expect(isBlindRelayPayload(frame1.payload)).toBe(true);
    expect(JSON.stringify(frame1.payload)).not.toContain("Private Strategy");

    // Relay independently verifies digest & Merkle hash over ciphertext
    expect(await computePayloadDigest(frame1.payload)).toBe(frame1.payloadDigest);
    expect(
      await computeEventHash(frame1.parents, {
        id: frame1.id,
        cellId: frame1.cellId,
        intentId: frame1.intentId,
        appId: frame1.appId,
        schemaVersion: frame1.schemaVersion,
        effectiveDate: frame1.effectiveDate,
        createdAt: frame1.createdAt,
        actorId: frame1.actorId,
        actorAlias: frame1.actorAlias,
        payloadDigest: frame1.payloadDigest,
      }),
    ).toBe(frame1.hash);

    // Authorized members decrypt cleanly
    const opened = await openRelayPayload({
      cellId: "vault-cell",
      parents: frame1.parents,
      dekBytes: bobDek1!,
      sealed: frame1.payload as unknown as Parameters<typeof openRelayPayload>[0]["sealed"],
    });
    expect(opened).toEqual(secretPayload);

    // AAD binding rejects cross-cell or parent-swap replays
    expect(
      await openRelayPayload({
        cellId: "other-cell",
        parents: frame1.parents,
        dekBytes: bobDek1!,
        sealed: frame1.payload as unknown as Parameters<typeof openRelayPayload>[0]["sealed"],
      }),
    ).toBeNull();
    expect(
      await openRelayPayload({
        cellId: "vault-cell",
        parents: ["deadbeef"],
        dekBytes: bobDek1!,
        sealed: frame1.payload as unknown as Parameters<typeof openRelayPayload>[0]["sealed"],
      }),
    ).toBeNull();

    // Rotate to Epoch 2: revoke Bob, add Carol
    const ep2 = await rotateRelayEpoch({
      previousEpoch: ep1.epoch,
      remainingRecipientEncPubKeys: [alice.encPubKeyToken, carol.encPubKeyToken],
    });
    expect(ep2.epoch.epochNumber).toBe(2);
    expect(ep2.epoch.prevEpochId).toBe(ep1.epoch.epochId);
    expect(await unwrapRelayEpochKey(ep2.epoch, bob.privateKey, bob.encPubKeyToken)).toBeNull();
    const carolDek2 = await unwrapRelayEpochKey(ep2.epoch, carol.privateKey, carol.encPubKeyToken);
    expect(carolDek2).toEqual(ep2.dekBytes);

    const frame2 = await buildBlindRelayEventFrame({
      id: "ev-e2ee-2",
      cellId: "vault-cell",
      intentId: "notes.create",
      appId: "notes",
      effectiveDate: "2026-12-30",
      actorId: "did:p256:alice",
      actorAlias: "@alice",
      parents: [frame1.hash],
      epochId: ep2.epoch.epochId,
      dekBytes: ep2.dekBytes,
      plaintextPayload: { title: "Post-Revocation Secret" },
    });
    expect(
      await openRelayPayload({
        cellId: "vault-cell",
        parents: frame2.parents,
        dekBytes: bobDek1!,
        sealed: frame2.payload as unknown as Parameters<typeof openRelayPayload>[0]["sealed"],
      }),
    ).toBeNull();
    expect(
      await openRelayPayload({
        cellId: "vault-cell",
        parents: frame2.parents,
        dekBytes: carolDek2!,
        sealed: frame2.payload as unknown as Parameters<typeof openRelayPayload>[0]["sealed"],
      }),
    ).toEqual({ title: "Post-Revocation Secret" });
  });

  it("serves /.well-known/sovereign-cell.json safely and enforces SSRF checks on federation origins", async () => {
    const manifest = buildFederationManifest({
      origin: "https://peer.example/",
      runtime: "test-runtime",
      catalogApps: ["core@0.2.0"],
    });
    expect(manifest.protocol).toBe("sovereign-cell/v1");
    expect(manifest.endpoints.cellWs).toBe("wss://peer.example/ws/cells/{cellId}");
    expect(manifest.capabilities).toContain("blind-relay-e2ee-v1");
    expect(manifest.capabilities).toContain("crdt-hlc-rga");

    // SSRF guard blocks http, metadata, private IPs, and credentials by default
    expect(validateFederationOrigin("https://peer.example").ok).toBe(true);
    expect(validateFederationOrigin("http://peer.example").ok).toBe(false);
    expect(validateFederationOrigin("https://user:pass@peer.example").ok).toBe(false);
    expect(validateFederationOrigin("https://169.254.169.254").ok).toBe(false);
    expect(validateFederationOrigin("https://127.0.0.1:8787").ok).toBe(false);
    expect(validateFederationOrigin("https://10.0.0.1").ok).toBe(false);
    expect(validateFederationOrigin("http://127.0.0.1:8787", { allowLocalhost: true }).ok).toBe(true);
    expect(
      validateFederationOrigin("https://evil.example", { allowlist: ["https://peer.example"] }).ok,
    ).toBe(false);

    // Live StandaloneHost /.well-known/sovereign-cell.json with trustProxy=false anti-spoof check
    const host = createStandaloneHost({
      createStore: () => {
        const mem = new MemoryFactLogStore();
        const meta = new Map<string, string>();
        return Object.assign(mem, {
          getMeta: (k: string) => meta.get(k) ?? null,
          setMeta: (k: string, v: string) => {
            meta.set(k, v);
          },
        }) as unknown as StandaloneCellStore;
      },
      readBaseHtml: async () => "<html></html>",
      trustProxy: false,
    });
    const res = await host.handleRequest(
      new Request("https://real.example/.well-known/sovereign-cell.json", {
        headers: { "X-Forwarded-Host": "evil.example", "X-Forwarded-Proto": "http" },
      }),
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as { protocol: string; origin: string; endpoints: { cellWs: string } };
    expect(json.protocol).toBe("sovereign-cell/v1");
    expect(json.origin).toBe("https://real.example");
    expect(json.endpoints.cellWs).toBe("wss://real.example/ws/cells/{cellId}");
    host.closeAll();
  });
});

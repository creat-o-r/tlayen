import { describe, expect, it } from "vitest";
import { createCellEngine, installApps } from "../src/apps";
import { IntentValidationError, type CellEngine } from "../src/kernel/engine";
import { generateHandleSigningKeyPair, signIntentClaim } from "../src/kernel/identity";
import { MemoryFactLogStore } from "../src/kernel/storage";

type Keys = Awaited<ReturnType<typeof generateHandleSigningKeyPair>>;

const CELL = "device-lab";
const ADMIN = { id: "peer:admin", alias: "@admin", role: "owner" as const };

async function signed(
  engine: CellEngine,
  keys: Keys,
  alias: string,
  intentId: string,
  payload: Record<string, unknown>,
) {
  const effectiveDate = "2026-03-01";
  const actorSig = await signIntentClaim(keys.privateKey, {
    cellId: CELL,
    intentId,
    effectiveDate,
    actorId: keys.did,
    actorAlias: alias,
    payload,
  });
  return engine.dispatchIntent({
    intentId,
    effectiveDate,
    payload,
    actor: { id: keys.did, alias, role: "member", pubKey: keys.pubKeyToken },
    actorPubKey: keys.pubKeyToken,
    actorSig,
  });
}

describe("Device Manager: multi-device @handle keys, pairing, approval & revocation", () => {
  it("pairs a second device as pending, blocks it until a trusted device approves, then revokes it", async () => {
    const laptop = await generateHandleSigningKeyPair();
    const phone = await generateHandleSigningKeyPair();
    const engine = createCellEngine(CELL, new MemoryFactLogStore());
    await installApps(engine, ["core", "devices"], ADMIN);

    // @alice binds her laptop key (TOFU) on her contact card
    await signed(engine, laptop, "@alice", "core.createContact", {
      alias: "@alice",
      type: "peer",
      signingPubKey: laptop.pubKeyToken,
    });

    // Phone cannot sign as @alice yet
    await expect(
      signed(engine, phone, "@alice", "core.createContact", { alias: "@early", type: "peer" }),
    ).rejects.toThrow(IntentValidationError);

    // Phone cannot register itself as *trusted*
    await expect(
      signed(engine, phone, "@alice", "devices.registerDevice", {
        alias: "@alice-phone",
        ownerAlias: "@alice",
        deviceDid: phone.did,
        signingPubKey: phone.pubKeyToken,
        formFactor: "mobile",
        trustStatus: "trusted",
      }),
    ).rejects.toThrow(IntentValidationError);

    // Phone *can* request pairing as pending (self-signed bootstrap)
    const pending = await signed(engine, phone, "@alice", "devices.registerDevice", {
      alias: "@alice-phone",
      ownerAlias: "@alice",
      deviceDid: phone.did,
      signingPubKey: phone.pubKeyToken,
      platformLabel: "Android · Chrome",
      formFactor: "mobile",
      trustStatus: "pending",
    });
    const endpointId = pending.event.id;
    expect(pending.projection.entities["devices.endpoint"][endpointId].data.trustStatus).toBe("pending");

    // Pending phone still cannot sign other intents, and cannot approve itself
    await expect(
      signed(engine, phone, "@alice", "core.createContact", { alias: "@sneaky", type: "peer" }),
    ).rejects.toThrow(IntentValidationError);
    await expect(
      signed(engine, phone, "@alice", "devices.approveDevice", { endpointId }),
    ).rejects.toThrow(IntentValidationError);

    // Laptop (trusted) approves the phone
    const approved = await signed(engine, laptop, "@alice", "devices.approveDevice", { endpointId });
    expect(approved.projection.entities["devices.endpoint"][endpointId].data.trustStatus).toBe("trusted");

    // Phone can now sign as @alice
    await signed(engine, phone, "@alice", "core.createContact", { alias: "@bob", type: "peer" });

    const ledgerBefore = engine.computeProjection().registers["devices.endpointLedger"];
    expect(ledgerBefore.find((r) => r.values.ownerAlias === "@alice")?.values.trustedCount).toBe(1);

    // Laptop revokes the phone
    await signed(engine, laptop, "@alice", "devices.revokeDevice", {
      endpointId,
      revokedReason: "Lost phone",
    });
    await expect(
      signed(engine, phone, "@alice", "core.createContact", { alias: "@after-revoke", type: "peer" }),
    ).rejects.toThrow(/revoked/i);

    // Revoked device cannot quietly re-register itself
    await expect(
      signed(engine, phone, "@alice", "devices.registerDevice", {
        alias: "@alice-phone",
        ownerAlias: "@alice",
        deviceDid: phone.did,
        signingPubKey: phone.pubKeyToken,
        formFactor: "mobile",
        trustStatus: "pending",
      }),
    ).rejects.toThrow(IntentValidationError);

    // Posture excludes revoked keys and reports the device for session severing
    const posture = engine.collectSigningKeyPosture();
    expect(posture.trusted).toContain(laptop.pubKeyToken);
    expect(posture.trusted).not.toContain(phone.pubKeyToken);
    expect(posture.revoked).toContain(phone.pubKeyToken);
    expect(posture.revokedDeviceIds).toContain(phone.did);

    const ledgerAfter = engine.computeProjection().registers["devices.endpointLedger"];
    expect(ledgerAfter.find((r) => r.values.ownerAlias === "@alice")?.values.revokedCount).toBe(1);
    expect((await engine.verifyChain()).valid).toBe(true);
  });

  it("stops one member from registering or revoking devices for another member's handle", async () => {
    const alice = await generateHandleSigningKeyPair();
    const mallory = await generateHandleSigningKeyPair();
    const engine = createCellEngine(CELL, new MemoryFactLogStore());
    await installApps(engine, ["core", "devices"], ADMIN);

    const reg = await signed(engine, alice, "@alice", "devices.registerDevice", {
      alias: "@alice-laptop",
      ownerAlias: "@alice",
      deviceDid: alice.did,
      signingPubKey: alice.pubKeyToken,
      formFactor: "desktop",
      trustStatus: "trusted",
    });

    await expect(
      signed(engine, mallory, "@mallory", "devices.registerDevice", {
        alias: "@fake-alice",
        ownerAlias: "@alice",
        deviceDid: mallory.did,
        signingPubKey: mallory.pubKeyToken,
        formFactor: "desktop",
        trustStatus: "trusted",
      }),
    ).rejects.toThrow(/Only @alice/);

    await expect(
      signed(engine, mallory, "@mallory", "devices.revokeDevice", { endpointId: reg.event.id }),
    ).rejects.toThrow(/Only @alice/);

    // Once @alice has a trusted device, nobody can act as @alice without that key
    await expect(
      engine.dispatchIntent({
        intentId: "core.createContact",
        payload: { alias: "@spoof", type: "peer" },
        actor: { id: "peer:anon", alias: "@alice", role: "member" },
      }),
    ).rejects.toThrow(IntentValidationError);
  });
});

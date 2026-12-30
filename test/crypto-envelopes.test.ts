import { describe, expect, it } from "vitest";
import { APP_REGISTRY, createCellEngine, installApps } from "../src/apps";
import {
  evaluateAccess,
  extractCapabilityGrantJti,
  mintSignedCapabilityGrant,
} from "../src/kernel/access";
import { IntentValidationError } from "../src/kernel/engine";
import {
  buildCrossSpacePayloadSpec,
  createSignedEnvelope,
  verifyEnvelopeIntegrity,
} from "../src/kernel/envelope";
import {
  generateHandleEncryptionKeyPair,
  generateHandleSigningKeyPair,
  isSealedCiphertext,
  sealTextForRecipients,
  signIntentClaim,
  unsealTextWithPrivateKey,
} from "../src/kernel/identity";
import { MemoryFactLogStore } from "../src/kernel/storage";

describe("Stage 1 & 2: Cryptographic @handles (ECDSA P-256) & Cross-Space Envelopes", () => {
  it("verifies signed intents (including @handle ref resolution), enforces TOFU key pinning, and catches tampering", async () => {
    const aliceKeys = await generateHandleSigningKeyPair();
    const malloryKeys = await generateHandleSigningKeyPair();

    const store = new MemoryFactLogStore();
    const engine = createCellEngine("roastery", store);
    const aliceActor = {
      id: aliceKeys.did,
      alias: "@alice",
      role: "owner" as const,
      pubKey: aliceKeys.pubKeyToken,
    };

    await installApps(engine, ["core", "business"], aliceActor);

    // @alice claims her handle in People & CRM and binds her signingPubKey (TOFU)
    const claimPayload = {
      alias: "@alice",
      type: "peer",
      signingPubKey: aliceKeys.pubKeyToken,
    };
    const claimSig = await signIntentClaim(aliceKeys.privateKey, {
      cellId: "roastery",
      intentId: "core.createContact",
      effectiveDate: "2026-03-01",
      actorId: aliceKeys.did,
      actorAlias: "@alice",
      payload: claimPayload,
    });
    await engine.dispatchIntent({
      intentId: "core.createContact",
      effectiveDate: "2026-03-01",
      payload: claimPayload,
      actor: aliceActor,
      actorPubKey: aliceKeys.pubKeyToken,
      actorSig: claimSig,
    });

    // Unsigned attempt to impersonate @alice must now be rejected
    await expect(
      engine.dispatchIntent({
        intentId: "core.createContact",
        effectiveDate: "2026-03-01",
        payload: { alias: "@spoofed-unsigned", type: "peer" },
        actor: { id: "peer:imposter", alias: "@alice", role: "member" },
      }),
    ).rejects.toThrow(IntentValidationError);

    // Signed attempt with Mallory's keypair claiming @alice must also be rejected
    const malloryPayload = { alias: "@spoofed-mallory", type: "peer" };
    const mallorySig = await signIntentClaim(malloryKeys.privateKey, {
      cellId: "roastery",
      intentId: "core.createContact",
      effectiveDate: "2026-03-01",
      actorId: malloryKeys.did,
      actorAlias: "@alice",
      payload: malloryPayload,
    });
    await expect(
      engine.dispatchIntent({
        intentId: "core.createContact",
        effectiveDate: "2026-03-01",
        payload: malloryPayload,
        actor: { id: malloryKeys.did, alias: "@alice", role: "member" },
        actorPubKey: malloryKeys.pubKeyToken,
        actorSig: mallorySig,
      }),
    ).rejects.toThrow(IntentValidationError);

    // Create supplier @pacific + unit @main-roaster, then sign an order using @handle refs
    const supPayload = { alias: "@pacific", type: "supplier", remoteCell: "@pacific-supply" };
    const supSig = await signIntentClaim(aliceKeys.privateKey, {
      cellId: "roastery",
      intentId: "core.createContact",
      effectiveDate: "2026-03-02",
      actorId: aliceKeys.did,
      actorAlias: "@alice",
      payload: supPayload,
    });
    const supRes = await engine.dispatchIntent({
      intentId: "core.createContact",
      effectiveDate: "2026-03-02",
      payload: supPayload,
      actor: aliceActor,
      actorPubKey: aliceKeys.pubKeyToken,
      actorSig: supSig,
    });

    const unitPayload = {
      alias: "@main-roaster",
      unitKind: "workshop",
      unitCurrency: "USD",
      stewardAlias: "@alice",
    };
    const unitSig = await signIntentClaim(aliceKeys.privateKey, {
      cellId: "roastery",
      intentId: "business.createUnit",
      effectiveDate: "2026-03-02",
      actorId: aliceKeys.did,
      actorAlias: "@alice",
      payload: unitPayload,
    });
    const unitRes = await engine.dispatchIntent({
      intentId: "business.createUnit",
      effectiveDate: "2026-03-02",
      payload: unitPayload,
      actor: aliceActor,
      actorPubKey: aliceKeys.pubKeyToken,
      actorSig: unitSig,
    });

    const ordPayload = {
      orderCode: "PO-701",
      direction: "purchase",
      counterpartyRef: "@pacific",
      unitRef: "@main-roaster",
      summary: "Green coffee beans",
      totalAmount: 1800,
      effectiveDate: "2026-03-03",
      dueDate: "2026-03-17",
      status: "confirmed",
    };
    const ordSig = await signIntentClaim(aliceKeys.privateKey, {
      cellId: "roastery",
      intentId: "business.createOrder",
      effectiveDate: "2026-03-03",
      actorId: aliceKeys.did,
      actorAlias: "@alice",
      payload: ordPayload,
    });
    const ordRes = await engine.dispatchIntent({
      intentId: "business.createOrder",
      effectiveDate: "2026-03-03",
      payload: ordPayload,
      actor: aliceActor,
      actorPubKey: aliceKeys.pubKeyToken,
      actorSig: ordSig,
    });

    // Refs resolved to opaque IDs while signedPayload preserved pre-ref handles for offline signature verification
    expect(ordRes.event.payload.counterpartyRef).toBe(supRes.event.id);
    expect(ordRes.event.payload.unitRef).toBe(unitRes.event.id);
    expect(ordRes.event.signedPayload?.counterpartyRef).toBe("@pacific");

    const verified = await engine.verifyChain();
    expect(verified.valid).toBe(true);
    expect(verified.signedCount).toBe(4);

    // Tampering with a signed event invalidates the chain
    store.__tamperEventPayloadForTest(ordRes.event.seq, {
      ...ordRes.event.payload,
      totalAmount: 999999,
    });
    const afterTamper = await engine.verifyChain();
    expect(afterTamper.valid).toBe(false);
    expect(afterTamper.brokenAtSeq).toBe(ordRes.event.seq);
  });

  it("signs, verifies, rejects tampered Cross-Space Envelopes, and translates Purchase Orders into inbound Sales Orders", async () => {
    const senderKeys = await generateHandleSigningKeyPair();
    const attackerKeys = await generateHandleSigningKeyPair();

    const spec = buildCrossSpacePayloadSpec(
      {
        fromCell: "roastery",
        fromAlias: "@alice",
        senderPubKey: senderKeys.pubKeyToken,
        kind: "order",
        sourceEntityId: "business.order",
        sourceRecordId: "ord-701",
        recordData: {
          orderCode: "PO-701",
          direction: "purchase",
          summary: "Green coffee beans",
          totalAmount: 1800,
          dueDate: "2026-03-17",
        },
      },
      APP_REGISTRY.getEnvelopeTranslators(),
    );

    // Purchase Order from @roastery automatically flips to draft Sales Order for @pacific-supply
    expect(spec.suggestedIntentId).toBe("business.createOrder");
    expect(spec.suggestedPayload.direction).toBe("sale");
    expect(spec.suggestedPayload.counterpartyRef).toBe("@alice");
    expect(spec.suggestedPayload.status).toBe("draft");

    const wire = await createSignedEnvelope(
      {
        fromCell: "roastery",
        toCell: "pacific-supply",
        fromAlias: "@alice",
        fromActorId: senderKeys.did,
        toAlias: "@pacific",
        kind: spec.kind,
        summary: spec.summary,
        suggestedIntentId: spec.suggestedIntentId,
        suggestedPayload: spec.suggestedPayload,
        sourceEntityId: "business.order",
        sourceRecordId: "ord-701",
        senderPubKey: senderKeys.pubKeyToken,
      },
      senderKeys.privateKey,
    );

    const checkOk = await verifyEnvelopeIntegrity(wire, senderKeys.pubKeyToken);
    expect(checkOk).toEqual({ valid: true, verifiedSignature: true });

    // Pinned key mismatch rejected
    const wrongPin = await verifyEnvelopeIntegrity(wire, attackerKeys.pubKeyToken);
    expect(wrongPin.valid).toBe(false);

    // Payload tampering rejected
    const tampered = { ...wire, summary: "Tampered amount 99999" };
    const tamperedCheck = await verifyEnvelopeIntegrity(tampered);
    expect(tamperedCheck.valid).toBe(false);

    // Materialize accepted envelope inside recipient Cell (@pacific-supply)
    const pacificEngine = createCellEngine("pacific-supply", new MemoryFactLogStore());
    const pacificActor = { id: "peer:pacific", alias: "@pacific", role: "owner" as const };
    await installApps(pacificEngine, ["core", "business"], pacificActor);

    const unitRes = await pacificEngine.dispatchIntent({
      intentId: "business.createUnit",
      payload: {
        alias: "@pacific-warehouse",
        unitKind: "warehouse",
        unitCurrency: "USD",
        stewardAlias: "@pacific",
      },
      actor: pacificActor,
    });

    const acceptedOrder = await pacificEngine.dispatchIntent({
      intentId: wire.suggestedIntentId!,
      payload: {
        ...wire.suggestedPayload,
        unitRef: unitRes.event.id,
        __autoCreateHandle: true,
      },
      actor: pacificActor,
    });

    const pacificProj = acceptedOrder.projection;
    const inboundContacts = Object.values(pacificProj.entities["core.contact"]);
    expect(inboundContacts.some((c) => c.data.alias === "@alice")).toBe(true);
    const createdOrder = pacificProj.entities["business.order"][acceptedOrder.event.id];
    expect(createdOrder.data).toMatchObject({
      orderCode: "PO-701",
      direction: "sale",
      totalAmount: 1800,
      status: "draft",
    });
    expect((await pacificEngine.verifyChain()).valid).toBe(true);
  });

  it("seals and unseals opt-in multi-recipient E2EE notes (ECDH P-256 + HKDF + AES-256-GCM) while preserving chain integrity", async () => {
    const aliceSign = await generateHandleSigningKeyPair();
    const aliceEnc = await generateHandleEncryptionKeyPair();
    const bobEnc = await generateHandleEncryptionKeyPair();
    const malloryEnc = await generateHandleEncryptionKeyPair();

    const secretNote = "Wholesale discount tier 18% approved for Q2 — @bob";
    const sealed = await sealTextForRecipients(secretNote, [
      aliceEnc.encPubKeyToken,
      bobEnc.encPubKeyToken,
    ]);
    expect(isSealedCiphertext(sealed)).toBe(true);
    expect(sealed).not.toContain("Wholesale");

    // Both Alice (sender) and Bob (recipient) decrypt losslessly
    expect(
      await unsealTextWithPrivateKey(sealed, aliceEnc.privateKey, aliceEnc.encPubKeyToken),
    ).toBe(secretNote);
    expect(
      await unsealTextWithPrivateKey(sealed, bobEnc.privateKey, bobEnc.encPubKeyToken),
    ).toBe(secretNote);

    // Mallory (not a recipient) cannot decrypt
    expect(
      await unsealTextWithPrivateKey(sealed, malloryEnc.privateKey, malloryEnc.encPubKeyToken),
    ).toBeNull();

    // Corrupted ciphertext fails AEAD check cleanly
    const corrupted = `${sealed.slice(0, -4)}AAAA`;
    expect(
      await unsealTextWithPrivateKey(corrupted, bobEnc.privateKey, bobEnc.encPubKeyToken),
    ).toBeNull();

    // Storing sealed ciphertext inside core.addComment hashes and verifies cleanly
    const engine = createCellEngine("e2ee-cell", new MemoryFactLogStore());
    const actor = { id: aliceSign.did, alias: "@alice", role: "owner" as const };
    await installApps(engine, ["core"], actor);

    const bobContact = await engine.dispatchIntent({
      intentId: "core.createContact",
      payload: {
        alias: "@bob",
        type: "partner",
        encryptionPubKey: bobEnc.encPubKeyToken,
      },
      actor,
    });

    await engine.dispatchIntent({
      intentId: "core.addComment",
      payload: {
        targetEntityId: "core.contact",
        targetRecordId: bobContact.event.id,
        body: sealed,
      },
      actor,
    });

    const storedBody =
      engine.computeProjection().entities["core.contact"][bobContact.event.id].comments[0].body;
    expect(storedBody).toBe(sealed);
    expect((await engine.verifyChain()).valid).toBe(true);
  });

  it("mints and verifies stateless ECDSA-signed Capability Grants (scgrant_) alongside bearer tokens", async () => {
    const ownerKeys = await generateHandleSigningKeyPair();
    const untrustedKeys = await generateHandleSigningKeyPair();

    const grant = await mintSignedCapabilityGrant(ownerKeys.privateKey, {
      jti: "grt_test_01",
      cellId: "roastery",
      issPubKey: ownerKeys.pubKeyToken,
      issAlias: "@alice",
      sub: "@scanner",
      scopes: ["write"],
      allowedIntents: ["inventory.receiveGoods"],
      iat: "2026-03-01T00:00:00.000Z",
      exp: "2026-04-01T00:00:00.000Z",
    });
    expect(grant.startsWith("scgrant_")).toBe(true);

    // Authorized for allowed intent in locked workspace
    const okRes = await evaluateAccess({
      accessMode: "token-required",
      requiredScope: "write",
      intentId: "inventory.receiveGoods",
      rawToken: grant,
      tokens: [],
      cellId: "roastery",
      trustedIssuerPubKeys: [ownerKeys.pubKeyToken],
      nowIso: "2026-03-15T00:00:00.000Z",
    });
    expect(okRes.ok).toBe(true);
    expect(okRes.principalAlias).toBe("@scanner");

    // Denied for unlisted intent
    const deniedIntent = await evaluateAccess({
      accessMode: "token-required",
      requiredScope: "write",
      intentId: "core.createContact",
      rawToken: grant,
      tokens: [],
      cellId: "roastery",
      trustedIssuerPubKeys: [ownerKeys.pubKeyToken],
      nowIso: "2026-03-15T00:00:00.000Z",
    });
    expect(deniedIntent.ok).toBe(false);
    expect(deniedIntent.status).toBe(403);

    // Denied for wrong Cell audience
    const wrongCell = await evaluateAccess({
      accessMode: "token-required",
      requiredScope: "read",
      rawToken: grant,
      tokens: [],
      cellId: "different-cell",
      trustedIssuerPubKeys: [ownerKeys.pubKeyToken],
      nowIso: "2026-03-15T00:00:00.000Z",
    });
    expect(wrongCell.ok).toBe(false);
    expect(wrongCell.status).toBe(403);

    // Denied when expired
    const expired = await evaluateAccess({
      accessMode: "token-required",
      requiredScope: "read",
      rawToken: grant,
      tokens: [],
      cellId: "roastery",
      trustedIssuerPubKeys: [ownerKeys.pubKeyToken],
      nowIso: "2026-05-01T00:00:00.000Z",
    });
    expect(expired.ok).toBe(false);
    expect(expired.status).toBe(401);

    // Denied when issuer key is not trusted on the Cell
    const untrusted = await evaluateAccess({
      accessMode: "token-required",
      requiredScope: "read",
      rawToken: grant,
      tokens: [],
      cellId: "roastery",
      trustedIssuerPubKeys: [untrustedKeys.pubKeyToken],
      nowIso: "2026-03-15T00:00:00.000Z",
    });
    expect(untrusted.ok).toBe(false);
    expect(untrusted.status).toBe(401);

    // Denied when jti is revoked
    const revoked = await evaluateAccess({
      accessMode: "token-required",
      requiredScope: "read",
      rawToken: grant,
      tokens: [],
      cellId: "roastery",
      trustedIssuerPubKeys: [ownerKeys.pubKeyToken],
      revokedGrantIds: ["grt_test_01"],
      nowIso: "2026-03-15T00:00:00.000Z",
    });
    expect(revoked.ok).toBe(false);
    expect(revoked.status).toBe(401);
  });

  it("keeps activity.workloadLedger rename-invariant when a core.contact @handle is renamed", async () => {
    const engine = createCellEngine("workload-rename", new MemoryFactLogStore());
    const actor = { id: "peer:ops", alias: "@ops", role: "owner" as const };
    await installApps(engine, ["core", "activity"], actor);

    const contact = await engine.dispatchIntent({
      intentId: "core.createContact",
      payload: { alias: "@northwind", type: "partner" },
      actor,
    });

    await engine.dispatchIntent({
      intentId: "activity.schedule",
      effectiveDate: "2026-03-01",
      payload: {
        summary: "Initial onboarding call",
        activityType: "call",
        priority: "normal",
        dueDate: "2026-03-05",
        assigneeAlias: "@northwind",
        effectiveDate: "2026-03-01",
      },
      actor,
    });

    await engine.dispatchIntent({
      intentId: "core.updateContact",
      payload: {
        contactId: contact.event.id,
        alias: "@northwind-hq",
        type: "partner",
      },
      actor,
    });

    const afterSecond = await engine.dispatchIntent({
      intentId: "activity.schedule",
      effectiveDate: "2026-03-02",
      payload: {
        summary: "Contract review",
        activityType: "review",
        priority: "high",
        dueDate: "2026-03-06",
        assigneeAlias: "@northwind-hq",
        effectiveDate: "2026-03-02",
      },
      actor,
    });

    const rows = afterSecond.projection.registers["activity.workloadLedger"];
    expect(rows).toHaveLength(1);
    expect(rows[0].values).toMatchObject({
      assigneeAlias: "@northwind-hq",
      planned: 2,
    });
  });

  it("maintains exact deterministic projections, backdated registers, and ECDSA chain verification across checkpoints", async () => {
    const keys = await generateHandleSigningKeyPair();
    const store = new MemoryFactLogStore();
    const engine = createCellEngine("checkpoint-scale", store);
    const actor = {
      id: keys.did,
      alias: "@steward",
      role: "owner" as const,
      pubKey: keys.pubKeyToken,
    };

    await installApps(engine, ["core", "inventory", "invoicing"], actor);

    const prodPayload = {
      alias: "@sensor-pack",
      sku: "SNS-1",
      category: "hardware",
      unit: "unit",
      listPrice: 80,
      reorderPoint: 3,
    };
    const prodSig = await signIntentClaim(keys.privateKey, {
      cellId: "checkpoint-scale",
      intentId: "inventory.createProduct",
      effectiveDate: "2026-02-01",
      actorId: keys.did,
      actorAlias: "@steward",
      payload: prodPayload,
    });
    const prodRes = await engine.dispatchIntent({
      intentId: "inventory.createProduct",
      effectiveDate: "2026-02-01",
      payload: prodPayload,
      actor,
      actorPubKey: keys.pubKeyToken,
      actorSig: prodSig,
    });
    const productId = prodRes.event.id;

    // Dispatch 24 signed stock receipts across February to cross CHECKPOINT_INTERVAL (20)
    for (let i = 1; i <= 24; i += 1) {
      const day = String((i % 20) + 5).padStart(2, "0");
      const eff = `2026-02-${day}`;
      const p = {
        productId,
        warehouse: "Main",
        quantity: 2,
        unitCost: 10,
        effectiveDate: eff,
      };
      const sig = await signIntentClaim(keys.privateKey, {
        cellId: "checkpoint-scale",
        intentId: "inventory.receiveGoods",
        effectiveDate: eff,
        actorId: keys.did,
        actorAlias: "@steward",
        payload: p,
      });
      await engine.dispatchIntent({
        intentId: "inventory.receiveGoods",
        effectiveDate: eff,
        payload: p,
        actor,
        actorPubKey: keys.pubKeyToken,
        actorSig: sig,
      });
      await engine.verifyChain({ fromCheckpoint: true });
    }

    const cp = store.getCheckpoint();
    expect(cp).not.toBeNull();
    expect(cp!.seq).toBeGreaterThanOrEqual(20);
    expect(cp!.verifiedSeq).toBeDefined();

    // Dispatch a backdated receipt BEFORE all February events (2026-01-15 @ cost 35)
    const backPayload = {
      productId,
      warehouse: "Main",
      quantity: 2,
      unitCost: 35,
      effectiveDate: "2026-01-15",
    };
    const backSig = await signIntentClaim(keys.privateKey, {
      cellId: "checkpoint-scale",
      intentId: "inventory.receiveGoods",
      effectiveDate: "2026-01-15",
      actorId: keys.did,
      actorAlias: "@steward",
      payload: backPayload,
    });
    const incrementalRes = await engine.dispatchIntent({
      intentId: "inventory.receiveGoods",
      effectiveDate: "2026-01-15",
      payload: backPayload,
      actor,
      actorPubKey: keys.pubKeyToken,
      actorSig: backSig,
    });

    const incVerify = await engine.verifyChain({ fromCheckpoint: true });
    expect(incVerify.valid).toBe(true);
    expect(incVerify.fromCheckpointSeq).toBeGreaterThan(0);
    expect(incVerify.signedCount).toBe(26);

    // Compare incremental projection against a completely fresh genesis-to-head cold replay
    store.clearCheckpoint();
    const coldProjection = engine.computeProjection();
    expect(incrementalRes.projection.registers["inventory.stockLedger"]).toEqual(
      coldProjection.registers["inventory.stockLedger"],
    );
    expect(incrementalRes.projection.entities).toEqual(coldProjection.entities);

    // Tampering an event prior to the checkpoint is still caught by full verifyChain()
    store.__tamperEventPayloadForTest(6, {
      ...store.getAllEvents()[5].payload,
      unitCost: 9999,
    });
    const fullAudit = await engine.verifyChain();
    expect(fullAudit.valid).toBe(false);
    expect(fullAudit.brokenAtSeq).toBe(6);
  });

  it("deduplicates retried intents via idempotencyKey and rejects cross-intent key collisions", async () => {
    const store = new MemoryFactLogStore();
    const engine = createCellEngine("idempotent-cell", store);
    const actor = { id: "peer:bridge", alias: "@shopify-bridge", role: "owner" as const };
    await installApps(engine, ["invoicing"], actor);

    const customer = await engine.dispatchIntent({
      intentId: "core.createContact",
      payload: { alias: "@acme", type: "customer" },
      actor,
    });
    const product = await engine.dispatchIntent({
      intentId: "inventory.createProduct",
      payload: {
        alias: "@crate",
        sku: "CRT-1",
        category: "hardware",
        unit: "unit",
        listPrice: 120,
        reorderPoint: 2,
      },
      actor,
    });

    const invPayload = {
      invoiceNumber: "INV-IDEM-1",
      customerId: customer.event.id,
      productId: product.event.id,
      warehouse: "Main",
      quantity: 2,
      unitPrice: 120,
      effectiveDate: "2026-02-01",
      dueDate: "2026-03-03",
    };

    const first = await engine.dispatchIntent({
      intentId: "invoicing.createInvoice",
      payload: invPayload,
      idempotencyKey: "webhook_order_8821",
      actor,
    });
    expect(first.deduplicated).toBeUndefined();
    const countAfterFirst = store.getEventCount();

    // Retry with identical idempotencyKey (e.g. offline reconnect or webhook timeout retry)
    const retry = await engine.dispatchIntent({
      intentId: "invoicing.createInvoice",
      payload: invPayload,
      idempotencyKey: "webhook_order_8821",
      actor,
    });
    expect(retry.deduplicated).toBe(true);
    expect(retry.event.id).toBe(first.event.id);
    expect(retry.event.seq).toBe(first.event.seq);
    expect(store.getEventCount()).toBe(countAfterFirst);
    expect(retry.projection.registers["invoicing.arLedger"][0].values.balanceDue).toBe(240);

    // Reusing the same idempotencyKey on a different intentId must fail cleanly
    await expect(
      engine.dispatchIntent({
        intentId: "core.createContact",
        payload: { alias: "@duplicate-key-peer", type: "peer" },
        idempotencyKey: "webhook_order_8821",
        actor,
      }),
    ).rejects.toThrow(IntentValidationError);

    expect((await engine.verifyChain()).valid).toBe(true);
  });

  it("extracts jti from raw scgrant_ tokens or bare IDs for immediate grant revocation", async () => {
    const ownerKeys = await generateHandleSigningKeyPair();
    const grant = await mintSignedCapabilityGrant(ownerKeys.privateKey, {
      jti: "grt_live_revoke_99",
      cellId: "roastery",
      issPubKey: ownerKeys.pubKeyToken,
      issAlias: "@alice",
      sub: "@contractor",
      scopes: ["write"],
    });
    const extracted = extractCapabilityGrantJti(grant);
    expect(extracted).toBe("grt_live_revoke_99");
    expect(extractCapabilityGrantJti("grt_live_revoke_99")).toBe("grt_live_revoke_99");
    expect(extractCapabilityGrantJti("scgrant_malformed")).toBeNull();

    const denied = await evaluateAccess({
      accessMode: "token-required",
      requiredScope: "read",
      rawToken: grant,
      tokens: [],
      cellId: "roastery",
      trustedIssuerPubKeys: [ownerKeys.pubKeyToken],
      revokedGrantIds: [extracted!],
    });
    expect(denied.ok).toBe(false);
    expect(denied.status).toBe(401);
  });

  it("blocks cross-handle key hijacking, previousAliases squatting, signature replays, external grant-issuer escalation, and clears optional fields", async () => {
    const aliceKeys = await generateHandleSigningKeyPair();
    const malloryKeys = await generateHandleSigningKeyPair();
    const partnerKeys = await generateHandleSigningKeyPair();
    const engine = createCellEngine("hardened-cell", new MemoryFactLogStore());
    const aliceActor = {
      id: aliceKeys.did,
      alias: "@alice",
      role: "owner" as const,
      pubKey: aliceKeys.pubKeyToken,
    };
    await installApps(engine, ["core"], aliceActor);

    // 1. Alice claims @alice-v1 with proof-of-possession signature
    const createPayload = {
      alias: "@alice-v1",
      type: "peer",
      email: "alice@example.com",
      notes: "Initial note",
      signingPubKey: aliceKeys.pubKeyToken,
    };
    const createSig = await signIntentClaim(aliceKeys.privateKey, {
      cellId: "hardened-cell",
      intentId: "core.createContact",
      effectiveDate: "2026-03-01",
      actorId: aliceKeys.did,
      actorAlias: "@alice-v1",
      payload: createPayload,
    });
    const created = await engine.dispatchIntent({
      intentId: "core.createContact",
      effectiveDate: "2026-03-01",
      payload: createPayload,
      actor: { ...aliceActor, alias: "@alice-v1" },
      actorPubKey: aliceKeys.pubKeyToken,
      actorSig: createSig,
    });
    const aliceId = created.event.id;

    // 2. Replaying the exact same ECDSA signature without matching idempotencyKey is rejected
    await expect(
      engine.dispatchIntent({
        intentId: "core.createContact",
        effectiveDate: "2026-03-01",
        payload: createPayload,
        actor: { ...aliceActor, alias: "@alice-v1" },
        actorPubKey: aliceKeys.pubKeyToken,
        actorSig: createSig,
      }),
    ).rejects.toThrow(/replay|already been used/i);

    // 3. Mallory cannot overwrite Alice's signingPubKey or archive Alice's bound handle
    await expect(
      engine.dispatchIntent({
        intentId: "core.updateContact",
        effectiveDate: "2026-03-02",
        payload: {
          contactId: aliceId,
          alias: "@alice-v1",
          type: "peer",
          signingPubKey: malloryKeys.pubKeyToken,
        },
        actor: { id: "peer:mallory", alias: "@mallory", role: "member" },
      }),
    ).rejects.toThrow(IntentValidationError);

    // 4. Alice renames @alice-v1 -> @alice and clears her optional email & notes via ""
    const renamePayload = {
      contactId: aliceId,
      alias: "@alice",
      type: "peer",
      email: "",
      notes: "",
    };
    const renameSig = await signIntentClaim(aliceKeys.privateKey, {
      cellId: "hardened-cell",
      intentId: "core.updateContact",
      effectiveDate: "2026-03-02",
      actorId: aliceKeys.did,
      actorAlias: "@alice-v1",
      payload: renamePayload,
    });
    const renamed = await engine.dispatchIntent({
      intentId: "core.updateContact",
      effectiveDate: "2026-03-02",
      payload: renamePayload,
      actor: { ...aliceActor, alias: "@alice-v1" },
      actorPubKey: aliceKeys.pubKeyToken,
      actorSig: renameSig,
    });
    const updatedAlice = renamed.projection.entities["core.contact"][aliceId].data;
    expect(updatedAlice.alias).toBe("@alice");
    expect(updatedAlice.previousAliases).toBe("@alice-v1");
    expect(updatedAlice.email).toBeUndefined();
    expect(updatedAlice.notes).toBeUndefined();

    // 5. Mallory cannot re-claim or rename onto Alice's reserved previousAlias (@alice-v1)
    await expect(
      engine.dispatchIntent({
        intentId: "core.createContact",
        effectiveDate: "2026-03-03",
        payload: { alias: "@alice-v1", type: "peer" },
        actor: { id: "peer:mallory", alias: "@mallory", role: "member" },
      }),
    ).rejects.toThrow(IntentValidationError);

    const malloryContact = await engine.dispatchIntent({
      intentId: "core.createContact",
      effectiveDate: "2026-03-03",
      payload: { alias: "@mallory", type: "peer" },
      actor: { id: "peer:mallory", alias: "@mallory", role: "member" },
    });
    await expect(
      engine.dispatchIntent({
        intentId: "core.updateContact",
        effectiveDate: "2026-03-03",
        payload: { contactId: malloryContact.event.id, alias: "@alice-v1", type: "peer" },
        actor: { id: "peer:mallory", alias: "@mallory", role: "member" },
      }),
    ).rejects.toThrow(IntentValidationError);

    // 6. External federated partner contact signingPubKey is excluded from workspace grantIssuers
    await engine.dispatchIntent({
      intentId: "core.createContact",
      effectiveDate: "2026-03-03",
      payload: {
        alias: "@ext-partner",
        type: "partner",
        remoteCell: "@partner-hq",
        signingPubKey: partnerKeys.pubKeyToken,
      },
      actor: { id: "peer:ops", alias: "@ops", role: "member" },
    });
    const posture = engine.collectSigningKeyPosture();
    expect(posture.trusted).toContain(partnerKeys.pubKeyToken);
    expect(posture.grantIssuers).toContain(aliceKeys.pubKeyToken);
    expect(posture.grantIssuers).not.toContain(partnerKeys.pubKeyToken);
  });

  it("translates booking, receipt, listing, and invite cross-cell envelopes while stripping private host fields from listings", async () => {
    const hostKeys = await generateHandleSigningKeyPair();
    const translators = APP_REGISTRY.getEnvelopeTranslators();

    const listingSpec = buildCrossSpacePayloadSpec(
      {
        fromCell: "orchard-home",
        fromAlias: "@orchard",
        kind: "listing",
        sourceEntityId: "tour.stop",
        sourceRecordId: "stop-1",
        recordData: {
          alias: "#orchard-stop",
          title: "Orchard Walk",
          region: "Northland",
          town: "Kerikeri",
          datesText: "Feb 1–2, 2027",
          startDate: "2027-02-01",
          endDate: "2027-02-02",
          stewardAlias: "@orchard",
          bankAccountNumber: "02-0123-0456789-00",
          bankTitle: "Secret Bank",
          arrivalSecrets: "Gate code 9999",
          hostEmail: "private@example.com",
          hostPhone: "021000999",
        },
      },
      translators,
    );
    expect(listingSpec.kind).toBe("listing");
    expect(listingSpec.suggestedIntentId).toBe("tour.createStop");
    expect(listingSpec.suggestedPayload.hostCell).toBe("@orchard-home");
    expect(listingSpec.suggestedPayload.bankAccountNumber).toBeUndefined();
    expect(listingSpec.suggestedPayload.bankTitle).toBeUndefined();
    expect(listingSpec.suggestedPayload.arrivalSecrets).toBeUndefined();
    expect(listingSpec.suggestedPayload.hostEmail).toBeUndefined();
    expect(listingSpec.suggestedPayload.hostPhone).toBeUndefined();

    const bookingSpec = buildCrossSpacePayloadSpec(
      {
        fromCell: "van-life",
        fromAlias: "@maya",
        kind: "booking",
        recordData: { alias: "PASS-42", stopRef: "stop-1", partySize: 2, totalNzdDue: 60 },
      },
      translators,
    );
    expect(bookingSpec.suggestedIntentId).toBe("tour.createBooking");
    expect(bookingSpec.suggestedPayload.guestCell).toBe("@van-life");

    const receiptSpec = buildCrossSpacePayloadSpec(
      {
        fromCell: "orchard-home",
        fromAlias: "@orchard",
        kind: "receipt",
        sourceEntityId: "tour.booking",
        sourceRecordId: "b-1",
        message: "Confirmed PASS-42",
        recordData: { alias: "PASS-42", arrivalSecrets: "Gate code 9999" },
      },
      translators,
    );
    expect(receiptSpec.suggestedIntentId).toBe("collab.createNote");
    expect(String(receiptSpec.suggestedPayload.content)).toContain("Gate code 9999");

    const inviteSpec = buildCrossSpacePayloadSpec(
      {
        fromCell: "tour-hub",
        fromAlias: "@steward",
        kind: "invite",
        recordData: { recipientAlias: "@orchard", suggestedRegion: "Northland" },
      },
      translators,
    );
    expect(inviteSpec.suggestedIntentId).toBe("tour.createHostInvite");
    expect(inviteSpec.suggestedPayload.targetCell).toBe("@tour-hub");

    const signed = await createSignedEnvelope(
      {
        fromCell: "orchard-home",
        toCell: "tour-hub",
        fromAlias: "@orchard",
        fromActorId: hostKeys.did,
        senderPubKey: hostKeys.pubKeyToken,
        kind: listingSpec.kind,
        summary: listingSpec.summary,
        suggestedIntentId: listingSpec.suggestedIntentId,
        suggestedPayload: listingSpec.suggestedPayload,
      },
      hostKeys.privateKey,
    );
    const verified = await verifyEnvelopeIntegrity(signed, hostKeys.pubKeyToken);
    expect(verified).toEqual({ valid: true, verifiedSignature: true });
  });
});

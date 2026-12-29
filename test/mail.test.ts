import { describe, expect, it } from "vitest";
import { createCellEngine, installApps } from "../src/apps";
import { MemoryFactLogStore } from "../src/kernel/storage";

const ACTOR = { id: "peer:steward", alias: "@steward", role: "owner" as const };

describe("Contextual Mail & Relay App (`mail`)", () => {
  it("registers hosted/private transports without secrets, anchors outbound & inbound emails to items, and folds mail.deliveryLedger deterministically", async () => {
    const engine = createCellEngine("mail-lab", new MemoryFactLogStore());
    await installApps(engine, ["core", "activity", "chat", "mail"], ACTOR);

    // Create a target contact record to anchor emails onto its embedded chat pane
    const contactRes = await engine.dispatchIntent({
      intentId: "core.createContact",
      effectiveDate: "2026-12-27",
      payload: {
        __eventId: "contact-alpha",
        alias: "@alpha",
        type: "peer",
        email: "alpha@example.org",
      },
      actor: ACTOR,
    });
    expect(contactRes.event.id).toBe("contact-alpha");

    // Register a private SMTP relay transport (non-secret reference only)
    await engine.dispatchIntent({
      intentId: "mail.registerProvider",
      effectiveDate: "2026-12-27",
      payload: {
        __eventId: "prov-private-smtp",
        alias: "#private-smtp",
        providerKind: "smtp-relay",
        fromAddress: "ops@private.example",
        replyToPattern: "reply+{recordRef}@private.example",
        endpointUrl: "https://relay.private.example/send",
        secretRef: "PRIVATE_SMTP_SECRET",
        priority: 5,
        status: "active",
      },
      actor: ACTOR,
    });

    // Queue an outbound email anchored to @alpha's embedded item chat pane
    const queued = await engine.dispatchIntent({
      intentId: "mail.queueMessage",
      effectiveDate: "2026-12-27",
      payload: {
        __eventId: "mail-out-01",
        targetEntityId: "core.contact",
        targetRecordId: "contact-alpha",
        toAddress: "alpha@example.org",
        subject: "Schedule confirmation",
        body: "Confirming Tuesday afternoon handoff.",
      },
      actor: ACTOR,
    });
    expect(queued.event.id).toBe("mail-out-01");

    let proj = engine.computeProjection();
    expect(proj.sandboxViolations).toEqual([]);
    const outRec = proj.entities["mail.dispatch"]["mail-out-01"];
    expect(outRec.data).toMatchObject({
      direction: "outbound",
      targetEntityId: "core.contact",
      targetRecordId: "contact-alpha",
      roomKey: "record:core.contact:contact-alpha",
      providerRef: "prov-private-smtp",
      fromAddress: "ops@private.example",
      status: "queued",
    });

    // External relay records delivery
    await engine.dispatchIntent({
      intentId: "mail.recordDelivery",
      effectiveDate: "2026-12-27",
      payload: {
        dispatchId: "mail-out-01",
        status: "delivered",
        threadMessageId: "<msg-01@private.example>",
      },
      actor: { id: "relay:mail", alias: "@mail-relay", role: "member" },
    });

    // Inbound reply routes straight back onto the same item
    await engine.dispatchIntent({
      intentId: "mail.receiveInbound",
      effectiveDate: "2026-12-28",
      payload: {
        __eventId: "mail-in-01",
        targetEntityId: "core.contact",
        targetRecordId: "contact-alpha",
        fromAddress: "alpha@example.org",
        toAddress: "reply+contact-alpha@private.example",
        subject: "Re: Schedule confirmation",
        body: "Looks great, see you Tuesday.",
        inReplyTo: "<msg-01@private.example>",
      },
      actor: { id: "relay:mail", alias: "@mail-relay", role: "member" },
    });

    proj = engine.computeProjection();
    expect(proj.sandboxViolations).toEqual([]);
    expect(proj.entities["mail.dispatch"]["mail-out-01"].data.status).toBe("delivered");
    expect(proj.entities["mail.dispatch"]["mail-in-01"].data).toMatchObject({
      direction: "inbound",
      roomKey: "record:core.contact:contact-alpha",
      status: "received",
    });

    const ledgerRow = proj.registers["mail.deliveryLedger"].find((r) => r.groupKey === "prov-private-smtp");
    expect(ledgerRow?.values).toMatchObject({
      providerAlias: "#private-smtp",
      queuedCount: 0,
      sentCount: 0,
      deliveredCount: 1,
      failedCount: 0,
      inboundCount: 1,
      lastDate: "2026-12-28",
    });
    expect((await engine.verifyChain()).valid).toBe(true);
  });
});

import { describe, expect, it } from "vitest";
import { createCellEngine, installApps, seedInstalledApps } from "../src/apps";
import { MemoryFactLogStore } from "../src/kernel/storage";

const OWNER = { id: "peer:tlayen-ops", alias: "@tlayen-ops", role: "owner" as const };
const STRANGER = { id: "peer:someone", alias: "@someone", role: "member" as const };

describe("Append-only archive & retract lifecycle", () => {
  it("hides sample records by appending events, never rewriting prior history", async () => {
    const store = new MemoryFactLogStore();
    const engine = createCellEngine("tlayen", store);
    await installApps(engine, ["core", "activity", "chat"], OWNER);
    await seedInstalledApps(engine, OWNER);

    const before = store.getAllEvents().map((e) => ({ seq: e.seq, hash: e.hash }));
    expect(before.length).toBeGreaterThan(10);

    // A non-author cannot retract someone else's message (replay-safe no-op)
    await engine.dispatchIntent({ intentId: "chat.retractMessage", payload: { messageId: "msg-welcome" }, actor: STRANGER });
    expect(engine.computeProjection().entities["chat.message"]["msg-welcome"].data.retracted).not.toBe(true);

    for (const contactId of ["acct-northwind", "acct-pacific"]) {
      await engine.dispatchIntent({ intentId: "core.archiveContact", payload: { contactId, reason: "sample data" }, actor: OWNER });
    }
    for (const channelId of ["chan-general", "chan-ops"]) {
      await engine.dispatchIntent({ intentId: "chat.archiveChannel", payload: { channelId }, actor: OWNER });
    }
    for (const messageId of ["msg-welcome", "msg-ops-checkin", "msg-northwind-thread", "msg-northwind-handoff"]) {
      await engine.dispatchIntent({ intentId: "chat.retractMessage", payload: { messageId }, actor: OWNER });
    }

    // Prior events are byte-for-byte untouched; history only grew.
    const after = store.getAllEvents();
    expect(after.length).toBeGreaterThan(before.length);
    for (const prev of before) {
      expect(after.find((e) => e.seq === prev.seq)?.hash).toBe(prev.hash);
    }
    expect((await engine.verifyChain()).valid).toBe(true);

    const proj = engine.computeProjection();
    expect(proj.sandboxViolations).toEqual([]);
    expect(proj.entities["core.contact"]["acct-northwind"].data).toMatchObject({ archived: true, archivedReason: "sample data" });
    expect(proj.entities["core.contact"]["acct-pacific"].data.archived).toBe(true);
    expect(proj.entities["chat.channel"]["chan-general"].data).toMatchObject({ archived: true, messageCount: 0 });
    expect(proj.entities["chat.channel"]["chan-ops"].data).toMatchObject({ archived: true, messageCount: 0 });
    const welcome = proj.entities["chat.message"]["msg-welcome"].data;
    expect(welcome).toMatchObject({ retracted: true, pinned: false, body: "" });
    // Retractions reverse the chat pulse register deterministically
    expect(proj.registers["chat.activityLedger"]).toEqual([]);

    // Re-adding an archived handle is refused with a restore hint
    await expect(
      engine.dispatchIntent({ intentId: "core.createContact", payload: { alias: "@northwind", type: "customer" }, actor: OWNER }),
    ).rejects.toThrow(/archived account/);

    // Restore is also append-only
    await engine.dispatchIntent({ intentId: "core.restoreContact", payload: { contactId: "@northwind" }, actor: OWNER });
    expect(engine.computeProjection().entities["core.contact"]["acct-northwind"].data.archived).toBe(false);
    expect((await engine.verifyChain()).valid).toBe(true);
  });

  it("declares the archive lifecycle in the compiled schema for renderers", async () => {
    const engine = createCellEngine("schema-check", new MemoryFactLogStore());
    await installApps(engine, ["core", "chat"], OWNER);
    const { entities, intents } = engine.schema;
    for (const eid of ["core.contact", "chat.channel"]) {
      const spec = entities[eid].archive;
      expect(spec).toBeDefined();
      expect(intents[spec!.archiveIntentId]).toBeDefined();
      expect(intents[spec!.restoreIntentId!]).toBeDefined();
      expect(intents[spec!.archiveIntentId].fields.some((f) => f.name === spec!.refField)).toBe(true);
    }
  });
});

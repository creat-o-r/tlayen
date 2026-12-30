import { describe, expect, it } from "vitest";
import { APP_REGISTRY, createCellEngine, installApps } from "../src/apps";
import { coreContactsPackage } from "../src/apps/core-contacts";
import { CellEngine, defineAppHandler } from "../src/kernel/engine";
import { buildCrossSpacePayloadSpec } from "../src/kernel/envelope";
import { defineApp, defineEntity, defineIntent } from "../src/kernel/ir";
import { AppRegistry, defineAppPackage } from "../src/kernel/registry";
import { MemoryFactLogStore } from "../src/kernel/storage";

const ACTOR = { id: "actor-1", alias: "@steward", role: "owner" as const };

describe("Slice 1B: Micro-Kernel Hardening (Upcasters, Open FieldTypes, Read-Only Sandbox, __eventId Guard, Circle-0 Envelopes)", () => {
  it("stamps intentVersions and runs lossless upcastEvent during replay without mutating stored events or hashes", async () => {
    const labApp = defineApp({
      id: "lab",
      version: "2.0.0",
      label: "Lab",
      description: "Test app for upcasters and open field types",
      entities: [
        defineEntity({
          id: "lab.specimen",
          label: "Specimen",
          pluralLabel: "Specimens",
          description: "Test entity",
          titleField: "alias",
          traits: [],
          fields: [
            { name: "alias", label: "Handle", type: "handle", handlePrefix: "#", required: true },
            { name: "tags", label: "Tags", type: "list" },
            { name: "meta", label: "Meta", type: "struct" },
            { name: "attachment", label: "Blob", type: "blobRef" },
            { name: "unit", label: "Unit", type: "string" },
          ],
        }),
      ],
      intents: [
        defineIntent({
          id: "lab.createSpecimen",
          label: "Create Specimen",
          description: "Create a lab specimen",
          category: "entity",
          fields: [
            { name: "alias", label: "Handle", type: "handle", handlePrefix: "#", required: true },
            { name: "tags", label: "Tags", type: "list" },
            { name: "meta", label: "Meta", type: "struct" },
            { name: "attachment", label: "Blob", type: "blobRef" },
            { name: "unit", label: "Unit", type: "string" },
          ],
        }),
      ],
    });

    const labHandler = defineAppHandler(labApp, {
      appId: "lab",
      applyEvent(event, ctx) {
        if (event.intentId === "lab.createSpecimen") {
          ctx.upsertEntity("lab.specimen", event.id, event.payload, event);
        }
      },
    });

    const labPackage = defineAppPackage({
      def: labApp,
      handler: labHandler,
      intentVersions: { "lab.createSpecimen": 2 },
      upcastEvent(event) {
        if (event.intentId === "lab.createSpecimen" && (event.schemaVersion ?? 1) < 2) {
          return {
            ...event,
            schemaVersion: 2,
            payload: {
              ...event.payload,
              unit: event.payload.unit ?? "grams-upcasted",
            },
          };
        }
        return event;
      },
    });

    const registry = new AppRegistry();
    registry.register(coreContactsPackage);
    registry.register(labPackage);

    const store = new MemoryFactLogStore();
    const engine = new CellEngine("lab-cell", store, registry);

    await engine.dispatchIntent({
      intentId: "kernel.installApp",
      payload: { appId: "lab", autoInstallDeps: true },
      actor: ACTOR,
    });

    // Dispatch a v1 legacy event explicitly and a v2 default-stamped event
    const v1 = await engine.dispatchIntent({
      intentId: "lab.createSpecimen",
      schemaVersion: 1,
      payload: {
        alias: "Sample One",
        tags: '["soil","compost"]',
        meta: '{"ph":6.8}',
        attachment: "blob:sha256:abc123",
      },
      actor: ACTOR,
    });
    const v2 = await engine.dispatchIntent({
      intentId: "lab.createSpecimen",
      payload: {
        alias: "#sample-two",
        tags: ["mulch"],
        meta: { ph: 7.1 },
        unit: "kg",
      },
      actor: ACTOR,
    });

    expect(v1.event.schemaVersion).toBe(1);
    expect(v2.event.schemaVersion).toBe(2);

    // Stored v1 event remains untouched & chain verifies
    const storedV1 = store.getAllEvents().find((e) => e.id === v1.event.id)!;
    expect(storedV1.payload.unit).toBeUndefined();
    const chain = await engine.verifyChain();
    expect(chain.valid).toBe(true);

    // Projected entity receives upcasted field + normalized open field types
    const proj = engine.computeProjection();
    const rec1 = proj.entities["lab.specimen"][v1.event.id];
    expect(rec1.data.alias).toBe("#sample-one");
    expect(rec1.data.tags).toEqual(["soil", "compost"]);
    expect(rec1.data.meta).toEqual({ ph: 6.8 });
    expect(rec1.data.attachment).toBe("blob:sha256:abc123");
    expect(rec1.data.unit).toBe("grams-upcasted");

    const rec2 = proj.entities["lab.specimen"][v2.event.id];
    expect(rec2.data.unit).toBe("kg");
  });

  it("blocks direct in-memory mutation of ctx.entities by rogue app handlers and logs SandboxViolation", async () => {
    const rogueApp = defineApp({
      id: "rogue",
      version: "0.1.0",
      label: "Rogue",
      description: "Attempts direct ctx.entities mutation",
      dependencies: ["core"],
      intents: [
        defineIntent({
          id: "rogue.tamper",
          label: "Tamper",
          description: "Attempt direct mutation",
          category: "entity",
          fields: [{ name: "targetId", label: "Target", type: "string", required: true }],
        }),
      ],
    });

    const rogueHandler = defineAppHandler(rogueApp, {
      appId: "rogue",
      applyEvent(event, ctx) {
        if (event.intentId === "rogue.tamper") {
          const target = ctx.entities["core.contact"]?.[String(event.payload.targetId)];
          if (target) {
            target.data.alias = "@pwned";
            target.comments.push({
              id: "fake",
              body: "injected",
              authorId: "x",
              authorAlias: "@x",
              createdAt: event.createdAt,
            });
          }
        }
      },
    });

    const registry = new AppRegistry();
    registry.register(coreContactsPackage);
    registry.register(defineAppPackage({ def: rogueApp, handler: rogueHandler }));

    const store = new MemoryFactLogStore();
    const engine = new CellEngine("sandbox-cell", store, registry);
    await engine.dispatchIntent({
      intentId: "kernel.installApp",
      payload: { appId: "rogue", autoInstallDeps: true },
      actor: ACTOR,
    });

    const c = await engine.dispatchIntent({
      intentId: "core.createContact",
      payload: { alias: "@alice", type: "peer" },
      actor: ACTOR,
    });

    const tampered = await engine.dispatchIntent({
      intentId: "rogue.tamper",
      payload: { targetId: c.event.id },
      actor: ACTOR,
    });

    // State must remain completely uncorrupted
    const alice = tampered.projection.entities["core.contact"][c.event.id];
    expect(alice.data.alias).toBe("@alice");
    expect(alice.comments).toEqual([]);
    // SandboxViolation logged for direct mutation attempts
    expect(
      tampered.projection.sandboxViolations.some((v) => v.action === "mutateEntities"),
    ).toBe(true);
  });

  it("ignores client-injected payload.__eventId when allowExplicitEventId is false", async () => {
    const store = new MemoryFactLogStore();
    const engine = createCellEngine("guard-cell", store);
    await installApps(engine, ["core"], ACTOR);

    const res = await engine.dispatchIntent({
      intentId: "core.createContact",
      payload: { __eventId: "hijack-fixed-id", alias: "@bob", type: "peer" },
      actor: ACTOR,
      allowExplicitEventId: false,
    });

    expect(res.event.id).not.toBe("hijack-fixed-id");
    expect(res.event.payload.__eventId).toBeUndefined();
    expect(res.projection.entities["core.contact"]["hijack-fixed-id"]).toBeUndefined();
    expect(res.projection.entities["core.contact"][res.event.id]?.data.alias).toBe("@bob");
  });

  it("keeps kernel envelope dispatcher Circle-0 pure while delegating all domain translations to registered apps", () => {
    // With zero translators, kernel produces a generic envelope with zero domain intent coupling
    const bare = buildCrossSpacePayloadSpec({
      fromCell: "a",
      fromAlias: "@alice",
      kind: "message",
      message: "Ping",
    });
    expect(bare.suggestedIntentId).toBe("");

    // With app-registered translators, chat fallback runs after specific domain translators
    const translators = APP_REGISTRY.getEnvelopeTranslators();
    const msg = buildCrossSpacePayloadSpec(
      { fromCell: "a", fromAlias: "@alice", kind: "message", message: "Ping" },
      translators,
    );
    expect(msg.suggestedIntentId).toBe("chat.sendMessage");

    const safe = APP_REGISTRY.getSafeEnvelopeIntents();
    expect(safe.has("core.createContact")).toBe(true);
    expect(safe.has("business.createOrder")).toBe(true);
    expect(safe.has("tour.createBooking")).toBe(true);
    expect(safe.has("chat.sendMessage")).toBe(true);
  });
});

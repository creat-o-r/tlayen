import { describe, expect, it } from "vitest";
import { APP_REGISTRY, createCellEngine, installApps, seedInstalledApps } from "../src/apps";
import { CellEngine, IntentValidationError } from "../src/kernel/engine";
import { defineApp, defineEntity } from "../src/kernel/ir";
import { AppRegistry } from "../src/kernel/registry";
import { MemoryFactLogStore } from "../src/kernel/storage";

const ACTOR = { id: "peer:ops", alias: "@ops-lead", role: "owner" as const };

describe("Core Activity & Core Chat Apps", () => {
  it("attaches activity.trackable and chat.discussable to all entities via wildcard traitExtensions", async () => {
    const testRegistry = new AppRegistry();
    for (const pkg of APP_REGISTRY.listPackages()) {
      testRegistry.register(pkg);
    }
    testRegistry.register({
      def: defineApp({
        id: "custom.ops",
        version: "0.1.0",
        label: "Custom Ops",
        description: "Test custom entity verifying wildcard extension attachment.",
        category: "addon",
        dependencies: ["core"],
        entities: [
          defineEntity({
            id: "custom.asset",
            label: "Asset",
            pluralLabel: "Assets",
            description: "Custom asset entity.",
            titleField: "alias",
            traits: ["core.aliased"],
            fields: [],
          }),
        ],
      }),
      handler: {
        appId: "custom.ops",
        applyEvent() {},
      },
    });

    const engine = new CellEngine("test-wildcards", new MemoryFactLogStore(), testRegistry);
    await installApps(engine, ["core", "activity", "chat", "inventory", "invoicing", "collab", "custom.ops"], ACTOR);

    for (const entity of Object.values(engine.schema.entities)) {
      const traitIds = entity.appliedTraits.map((t) => t.traitId);
      if (entity.id === "activity.task") {
        expect(traitIds).not.toContain("activity.trackable");
      } else {
        expect(traitIds).toContain("activity.trackable");
      }
      if (entity.id === "chat.message") {
        expect(traitIds).not.toContain("chat.discussable");
      } else {
        expect(traitIds).toContain("chat.discussable");
      }
    }
  });

  it("handles activity schedule, reschedule, reassign, complete with follow-up, cancel, and deterministic workloadLedger", async () => {
    const engine = createCellEngine("test-activity", new MemoryFactLogStore());
    await installApps(engine, ["core", "activity"], ACTOR);

    const contact = await engine.dispatchIntent({
      intentId: "core.createContact",
      payload: { alias: "@northwind", email: "ap@northwind.example", type: "customer" },
      actor: ACTOR,
    });

    const scheduled = await engine.dispatchIntent({
      intentId: "activity.schedule",
      effectiveDate: "2026-02-01",
      payload: {
        __eventId: "act-1",
        summary: "Call @northwind about Q1 order",
        activityType: "call",
        priority: "high",
        dueDate: "2026-02-05",
        assigneeAlias: "ops",
        targetEntityId: "core.contact",
        targetRecordId: contact.event.id,
      },
      actor: ACTOR,
    });
    expect(scheduled.projection.entities["activity.task"]["act-1"].data.assigneeAlias).toBe("@ops");

    // Reassign and reschedule without double-counting
    const rescheduled = await engine.dispatchIntent({
      intentId: "activity.reschedule",
      effectiveDate: "2026-02-02",
      payload: {
        activityId: "act-1",
        dueDate: "2026-02-08",
        assigneeAlias: "@dispatch",
        priority: "urgent",
      },
      actor: ACTOR,
    });
    expect(rescheduled.projection.registers["activity.workloadLedger"]).toHaveLength(1);
    expect(rescheduled.projection.registers["activity.workloadLedger"][0].values).toMatchObject({
      assigneeAlias: "@dispatch",
      planned: 1,
      done: 0,
      cancelled: 0,
      nextDueDate: "2026-02-08",
      status: "Active",
    });

    // Complete with chained follow-up
    const completed = await engine.dispatchIntent({
      intentId: "activity.complete",
      effectiveDate: "2026-02-08",
      payload: {
        __eventId: "comp-1",
        activityId: "act-1",
        outcome: "Confirmed 12 units for Monday morning.",
        scheduleNextType: "email",
        nextSummary: "Send dispatch confirmation",
        nextDueDate: "2026-02-10",
      },
      actor: ACTOR,
    });
    expect(completed.projection.entities["activity.task"]["act-1"].data.status).toBe("done");
    expect(completed.projection.entities["activity.task"]["comp-1-next"].data).toMatchObject({
      activityType: "email",
      summary: "Send dispatch confirmation",
      dueDate: "2026-02-10",
      targetEntityId: "core.contact",
      targetRecordId: contact.event.id,
      status: "planned",
    });

    // Cancel follow-up
    const cancelled = await engine.dispatchIntent({
      intentId: "activity.cancel",
      effectiveDate: "2026-02-09",
      payload: {
        activityId: "comp-1-next",
        reason: "Sent automatically instead.",
      },
      actor: ACTOR,
    });
    expect(cancelled.projection.registers["activity.workloadLedger"][0].values).toMatchObject({
      assigneeAlias: "@dispatch",
      planned: 0,
      done: 1,
      cancelled: 1,
      completionRate: 100,
      status: "Clear",
    });
    expect(cancelled.projection.sandboxViolations).toEqual([]);
    expect((await engine.verifyChain()).valid).toBe(true);
  });

  it("handles chat channels, multi-scope messages, pinning, chat.activityLedger, and lossless reinstall", async () => {
    const engine = createCellEngine("test-chat", new MemoryFactLogStore());
    await installApps(engine, ["core", "chat"], ACTOR);
    const seeded = await seedInstalledApps(engine, ACTOR);
    expect(seeded).toBeGreaterThanOrEqual(6);

    const ch = await engine.dispatchIntent({
      intentId: "chat.createChannel",
      payload: {
        __eventId: "chan-ship",
        alias: "shipping desk",
        topic: "Daily outbound dispatch updates",
        scopeKind: "workspace",
      },
      actor: ACTOR,
    });
    expect(ch.projection.entities["chat.channel"]["chan-ship"].data.alias).toBe("#shipping-desk");

    const msg = await engine.dispatchIntent({
      intentId: "chat.sendMessage",
      effectiveDate: "2026-02-01",
      payload: {
        __eventId: "msg-form-1",
        roomKey: "form:activity.schedule",
        roomLabel: "#schedule-activity",
        scopeKind: "form",
        intentContext: "activity.schedule",
        body: "Double check target date before saving.",
        kind: "question",
      },
      actor: ACTOR,
    });
    const pinned = await engine.dispatchIntent({
      intentId: "chat.togglePin",
      payload: { messageId: msg.event.id, pinned: true },
      actor: ACTOR,
    });
    expect(pinned.projection.entities["chat.message"]["msg-form-1"].data.pinned).toBe(true);

    const pulseRows = pinned.projection.registers["chat.activityLedger"];
    const formRow = pulseRows.find((r) => r.groupKey === "form:activity.schedule");
    expect(formRow?.values).toMatchObject({
      roomLabel: "#schedule-activity",
      scopeKind: "form",
      messages: 1,
      questions: 1,
      decisions: 0,
      lastAuthor: "@ops-lead",
    });
    expect(pinned.projection.sandboxViolations).toEqual([]);

    // Uninstall and reinstall preserves chat messages and channels
    await engine.dispatchIntent({
      intentId: "kernel.uninstallApp",
      payload: { appId: "chat", cascade: false },
      actor: ACTOR,
    });
    expect(engine.schema.entities["chat.message"]).toBeUndefined();
    await installApps(engine, ["chat"], ACTOR);
    const restored = engine.computeProjection();
    expect(restored.entities["chat.message"]["msg-form-1"].data.pinned).toBe(true);
    expect(restored.entities["chat.channel"]["chan-ship"].data.alias).toBe("#shipping-desk");
    expect((await engine.verifyChain()).valid).toBe(true);
  });

  it("exposes declarative uiSurfaces, summaryTemplates, and validates workspaceMode in kernel.configureUi", async () => {
    const engine = createCellEngine("test-surfaces", new MemoryFactLogStore());
    expect(engine.schema.uiSurfaces).toEqual([]);

    await installApps(engine, ["core", "activity", "chat"], ACTOR);
    const surfaceIds = engine.schema.uiSurfaces.map((s) => s.id);
    expect(surfaceIds).toEqual(
      expect.arrayContaining([
        "activity.slot.agenda",
        "activity.slot.calendar",
        "activity.slot.matrix",
        "activity.row.badge",
        "activity.entity.strip",
        "activity.block",
        "chat.slot.full",
        "chat.dock",
        "chat.form.pane",
        "chat.row.btn",
        "chat.block",
      ]),
    );
    expect(engine.schema.uiSurfaces.find((s) => s.id === "chat.dock")?.componentTag).toBe("sc-chat-pane");
    expect(engine.schema.uiSurfaces.find((s) => s.id === "activity.row.badge")?.componentTag).toBe("sc-activity-badge");

    for (const id of [
      "activity.schedule",
      "activity.complete",
      "activity.reschedule",
      "activity.cancel",
      "chat.createChannel",
      "chat.sendMessage",
      "chat.togglePin",
    ]) {
      expect(engine.schema.intents[id].summaryTemplate).toBeTruthy();
    }

    await expect(
      engine.dispatchIntent({
        intentId: "kernel.configureUi",
        payload: { workspaceMode: "invalid-mode" },
        actor: ACTOR,
      }),
    ).rejects.toThrow(IntentValidationError);

    for (const mode of ["standard", "chat-first", "workbench"] as const) {
      const res = await engine.dispatchIntent({
        intentId: "kernel.configureUi",
        payload: { workspaceMode: mode },
        actor: ACTOR,
      });
      expect(res.projection.uiConfig.workspaceMode).toBe(mode);
    }

    const reset = await engine.dispatchIntent({
      intentId: "kernel.configureUi",
      payload: { reset: true },
      actor: ACTOR,
    });
    expect(reset.projection.uiConfig.workspaceMode).toBeUndefined();
    expect((await engine.verifyChain()).valid).toBe(true);
  });

  it("exposes manifest uiModuleUrls, intent summaryTemplates across all apps, persisted workbench layout config, and declarative layoutTree/sandboxedUrl", async () => {
    const testRegistry = new AppRegistry();
    for (const pkg of APP_REGISTRY.listPackages()) {
      testRegistry.register(pkg);
    }
    testRegistry.register({
      def: defineApp({
        id: "thirdparty.widget",
        version: "0.1.0",
        label: "External Sandboxed Widget",
        description: "Tests declarative layoutTree and sandboxedUrl surface metadata.",
        category: "addon",
        dependencies: ["core"],
        uiSurfaces: [
          {
            id: "thirdparty.panel",
            kind: "block",
            label: "External Panel",
            sandboxedUrl: "https://example.invalid/widget.html",
            layoutTree: {
              type: "split",
              direction: "horizontal",
              ratio: 60,
              children: [
                { type: "block", blockKind: "inbox" },
                { type: "sandbox-iframe", sandboxedUrl: "https://example.invalid/widget.html", title: "External Panel" },
              ],
            },
          },
        ],
      }),
      handler: {
        appId: "thirdparty.widget",
        applyEvent() {},
      },
    });

    const engine = new CellEngine("test-manifest", new MemoryFactLogStore(), testRegistry);
    await installApps(
      engine,
      ["core", "activity", "chat", "inventory", "invoicing", "collab", "family", "social", "barter", "thirdparty.widget"],
      ACTOR,
    );

    const byId = new Map(engine.schema.apps.map((a) => [a.id, a]));
    expect(byId.get("activity")?.uiModuleUrl).toBe("/apps/activity-ui.js");
    expect(byId.get("chat")?.uiModuleUrl).toBe("/apps/chat-ui.js");
    expect(byId.get("inventory")?.uiModuleUrl).toBe("/apps/business-ui.js");
    expect(byId.get("invoicing")?.uiModuleUrl).toBe("/apps/business-ui.js");
    expect(byId.get("collab")?.uiModuleUrl).toBe("/apps/collab-ui.js");
    expect(byId.get("family")?.uiModuleUrl).toBe("/apps/family-ui.js");
    expect(byId.get("social")?.uiModuleUrl).toBe("/apps/social-ui.js");
    expect(byId.get("barter")?.uiModuleUrl).toBe("/apps/barter-ui.js");

    // Every non-kernel intent across all catalog apps declares a plain-English summaryTemplate
    for (const intent of Object.values(engine.schema.intents)) {
      if (intent.category === "kernel") continue;
      expect(intent.summaryTemplate, `missing summaryTemplate on ${intent.id}`).toBeTruthy();
    }

    // Declarative layoutTree + sandboxedUrl surface compiles cleanly
    const thirdPartySurface = engine.schema.uiSurfaces.find((s) => s.id === "thirdparty.panel");
    expect(thirdPartySurface?.sandboxedUrl).toBe("https://example.invalid/widget.html");
    expect(thirdPartySurface?.layoutTree?.type).toBe("split");
    expect(thirdPartySurface?.layoutTree?.children).toHaveLength(2);

    // Persisted workbench layout config validates bounds and resets cleanly
    await expect(
      engine.dispatchIntent({
        intentId: "kernel.configureUi",
        payload: { workbenchSplit: 95 },
        actor: ACTOR,
      }),
    ).rejects.toThrow(IntentValidationError);

    const saved = await engine.dispatchIntent({
      intentId: "kernel.configureUi",
      payload: {
        workspaceMode: "workbench",
        workbenchLayout: "2-col",
        workbenchPanes: "chat,activities",
        workbenchSplit: 62,
      },
      actor: ACTOR,
    });
    expect(saved.projection.uiConfig).toMatchObject({
      workspaceMode: "workbench",
      workbenchLayout: "2-col",
      workbenchPanes: ["chat", "activities"],
      workbenchSplit: 62,
    });

    const reset = await engine.dispatchIntent({
      intentId: "kernel.configureUi",
      payload: { reset: true },
      actor: ACTOR,
    });
    expect(reset.projection.uiConfig.workbenchLayout).toBeUndefined();
    expect(reset.projection.uiConfig.workbenchPanes).toBeUndefined();
    expect(reset.projection.uiConfig.workbenchSplit).toBeUndefined();
    expect((await engine.verifyChain()).valid).toBe(true);
  });
});

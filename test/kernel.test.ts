import { describe, expect, it } from "vitest";
import { APP_REGISTRY, createCellEngine, installApps, installDemoSuite, seedInstalledApps } from "../src/apps";
import { composeApps } from "../src/kernel/compose";
import { CellEngine, IntentValidationError } from "../src/kernel/engine";
import { GENESIS_HASH, computeEventHash } from "../src/kernel/identity";
import {
  defineApp,
  defineIntent,
  defineRegister,
  defineShell,
  defineTrait,
  type InferAppIntentMap,
  type InferRegisterRowValues,
} from "../src/kernel/ir";
import { reconcileLegacyPreKernelEvents } from "../src/kernel/legacy-migration";
import { AppRegistry, defineAppPackage } from "../src/kernel/registry";
import { MemoryFactLogStore } from "../src/kernel/storage";

const ACTOR = { id: "peer:alice", alias: "@alice", role: "owner" as const };
const FORBIDDEN_FIELD_RE = /^(name|displayName|legalName|person|personal|legal|citizen|resident|corporation)$/i;
const FORBIDDEN_TERM_RE = /\b(person|personal|legal)\b/i;

describe("Empty-First Sovereign Cell Kernel (Layers 1-5)", () => {
  it("starts completely empty with zero apps, entities, or registers and exposes only kernel intents", async () => {
    const engine = createCellEngine("test-empty", new MemoryFactLogStore());

    expect(engine.getInstalledAppIds()).toEqual([]);
    expect(engine.schema.apps).toEqual([]);
    expect(Object.keys(engine.schema.entities)).toEqual([]);
    expect(Object.keys(engine.schema.registers)).toEqual([]);
    expect(Object.keys(engine.schema.intents).sort()).toEqual([
      "kernel.configureUi",
      "kernel.installApp",
      "kernel.uninstallApp",
    ]);
    expect(engine.schema.mcpTools.map((t) => t.intentId).sort()).toEqual([
      "kernel.configureUi",
      "kernel.installApp",
      "kernel.uninstallApp",
    ]);

    await expect(
      engine.dispatchIntent({
        intentId: "core.createContact",
        payload: { alias: "@early", email: "early@example.com", type: "customer" },
        actor: ACTOR,
      }),
    ).rejects.toThrow(IntentValidationError);
  });

  it("enforces Core Purity Guard across all catalog apps and supports optional external edge extensions", async () => {
    const catalogSchema = composeApps(APP_REGISTRY.listPackages().map((p) => p.def));

    for (const trait of Object.values(catalogSchema.traits)) {
      expect(trait.id).not.toMatch(FORBIDDEN_TERM_RE);
      expect(trait.label).not.toMatch(FORBIDDEN_TERM_RE);
      for (const field of trait.fields) {
        expect(field.name).not.toMatch(FORBIDDEN_FIELD_RE);
        expect(field.label).not.toMatch(FORBIDDEN_TERM_RE);
      }
    }
    for (const entity of Object.values(catalogSchema.entities)) {
      expect(entity.id).not.toMatch(FORBIDDEN_TERM_RE);
      expect(entity.label).not.toMatch(FORBIDDEN_TERM_RE);
      expect(entity.pluralLabel).not.toMatch(FORBIDDEN_TERM_RE);
      for (const field of entity.allFields) {
        expect(field.name).not.toMatch(FORBIDDEN_FIELD_RE);
        expect(field.label).not.toMatch(FORBIDDEN_TERM_RE);
      }
    }
    for (const intent of Object.values(catalogSchema.intents)) {
      expect(intent.id).not.toMatch(FORBIDDEN_TERM_RE);
      expect(intent.label).not.toMatch(FORBIDDEN_TERM_RE);
      for (const field of intent.fields) {
        expect(field.name).not.toMatch(FORBIDDEN_FIELD_RE);
        expect(field.label).not.toMatch(FORBIDDEN_TERM_RE);
      }
    }
    for (const register of Object.values(catalogSchema.registers)) {
      expect(register.id).not.toMatch(FORBIDDEN_TERM_RE);
      expect(register.label).not.toMatch(FORBIDDEN_TERM_RE);
      for (const col of register.columns) {
        expect(col.key).not.toMatch(FORBIDDEN_FIELD_RE);
        expect(col.label).not.toMatch(FORBIDDEN_TERM_RE);
      }
    }
    for (const shell of Object.values(catalogSchema.shells)) {
      expect(shell.id).not.toMatch(FORBIDDEN_TERM_RE);
      expect(shell.label).not.toMatch(FORBIDDEN_TERM_RE);
      expect(shell.tagline).not.toMatch(FORBIDDEN_TERM_RE);
      if (shell.onboarding?.headline) {
        expect(shell.onboarding.headline).not.toMatch(FORBIDDEN_TERM_RE);
      }
      for (const milestone of shell.onboarding?.milestones ?? []) {
        expect(milestone.id).not.toMatch(FORBIDDEN_TERM_RE);
        expect(milestone.label).not.toMatch(FORBIDDEN_TERM_RE);
      }
      for (const tab of shell.tabs) {
        expect(tab.label).not.toMatch(FORBIDDEN_TERM_RE);
        for (const kpi of tab.kpis ?? []) {
          expect(kpi.label).not.toMatch(FORBIDDEN_TERM_RE);
        }
      }
    }

    // Declarative ShellDef.onboarding milestones compose cleanly into CompiledCellSchema
    expect(catalogSchema.shells["devices"]?.onboarding?.milestones.length).toBeGreaterThanOrEqual(2);
    expect(catalogSchema.shells["market"]?.onboarding?.milestones.length).toBeGreaterThanOrEqual(2);
    expect(catalogSchema.shells["assembly"]?.onboarding?.milestones.length).toBeGreaterThanOrEqual(2);

    // Build an isolated test registry with an external edge overlay using optional traitExtensions
    const testRegistry = new AppRegistry();
    for (const pkg of APP_REGISTRY.listPackages()) {
      testRegistry.register(pkg);
    }
    testRegistry.register({
      def: defineApp({
        id: "edge.customOverlay",
        version: "0.1.0",
        label: "Custom Edge Overlay",
        description: "Test-only external edge app extending core.contact and optionally inventory.product.",
        category: "addon",
        dependencies: ["core"],
        traits: [
          defineTrait({
            id: "edge.customTag",
            label: "Custom Tag",
            description: "External overlay metadata attached outside core.",
            fields: [{ name: "externalTag", label: "External Tag", type: "string", required: true }],
            listColumns: [{ field: "externalTag", label: "External Tag", format: "text" }],
          }),
        ],
        traitExtensions: [
          { targetEntityId: "core.contact", traitId: "edge.customTag", optional: true },
          { targetEntityId: "inventory.product", traitId: "edge.customTag", optional: true },
        ],
        intents: [
          defineIntent({
            id: "edge.setTag",
            label: "Set External Tag",
            description: "Attach an external tag.",
            category: "entity",
            targetTraitId: "edge.customTag",
            fields: [
              { name: "targetEntityId", label: "Record Type", type: "string", required: true },
              { name: "targetRecordId", label: "Record ID", type: "string", required: true },
              { name: "externalTag", label: "External Tag", type: "string", required: true },
            ],
          }),
        ],
      }),
      handler: {
        appId: "edge.customOverlay",
        applyEvent(event, ctx) {
          if (event.intentId === "edge.setTag") {
            ctx.upsertEntity(
              String(event.payload.targetEntityId),
              String(event.payload.targetRecordId),
              { externalTag: event.payload.externalTag },
              event,
            );
          }
        },
      },
    });

    const engine = new CellEngine("test-edge", new MemoryFactLogStore(), testRegistry);
    // Installing edge.customOverlay auto-installs core and skips optional inventory.product cleanly
    const res = await engine.dispatchIntent({
      intentId: "kernel.installApp",
      payload: { appId: "edge.customOverlay" },
      actor: ACTOR,
    });
    expect(res.events.map((e) => e.payload.appId)).toEqual(["core", "edge.customOverlay"]);
    expect(engine.schema.entities["core.contact"].appliedTraits.some((t) => t.traitId === "edge.customTag" && t.viaExtension)).toBe(true);
    expect(engine.schema.entities["core.contact"].effectiveListColumns.some((c) => c.field === "externalTag")).toBe(true);

    // Once inventory is installed, the optional extension automatically activates on inventory.product
    await engine.dispatchIntent({
      intentId: "kernel.installApp",
      payload: { appId: "inventory" },
      actor: ACTOR,
    });
    expect(engine.schema.entities["inventory.product"].appliedTraits.some((t) => t.traitId === "edge.customTag" && t.viaExtension)).toBe(true);
  });

  it("keeps core.contact pure when only core is installed and composes invoicing.billable on demand", async () => {
    const engine = createCellEngine("test-compose", new MemoryFactLogStore());

    await engine.dispatchIntent({
      intentId: "kernel.installApp",
      payload: { appId: "core" },
      actor: ACTOR,
    });

    const pureContact = engine.schema.entities["core.contact"];
    expect(pureContact.titleField).toBe("alias");
    expect(pureContact.appliedTraits.some((t) => t.traitId === "core.aliased")).toBe(true);
    expect(pureContact.appliedTraits.some((t) => t.traitId === "invoicing.billable")).toBe(false);
    expect(pureContact.allFields.map((f) => f.name)).not.toContain("creditLimit");
    expect(pureContact.effectiveListColumns.map((c) => c.field)).not.toContain("creditLimit");
    expect(engine.schema.intents["core.createContact"].fields.map((f) => f.name)).not.toContain("creditLimit");

    // Auto-install inventory when installing invoicing on a cell that only has core
    const installRes = await engine.dispatchIntent({
      intentId: "kernel.installApp",
      payload: { appId: "invoicing", autoInstallDeps: true },
      actor: ACTOR,
    });
    expect(installRes.events.map((e) => e.payload.appId)).toEqual(["inventory", "invoicing"]);

    const composedContact = engine.schema.entities["core.contact"];
    expect(composedContact.appliedTraits.some((t) => t.traitId === "invoicing.billable" && t.viaExtension)).toBe(true);
    expect(composedContact.allFields.map((f) => f.name)).toContain("creditLimit");
    expect(composedContact.effectiveListColumns.map((c) => c.field)).toContain("creditLimit");
    expect(engine.schema.intents["core.createContact"].fields.map((f) => f.name)).toContain("creditLimit");

    const tool = engine.schema.mcpTools.find((t) => t.intentId === "inventory.receiveGoods");
    expect(tool).toBeDefined();
    expect(tool?.inputSchema.required).toContain("productId");
  });

  it("auto-installs dependency chain on empty cell and supports safe cascade uninstall + lossless reinstall", async () => {
    const engine = createCellEngine("test-lifecycle", new MemoryFactLogStore());

    // Installing invoicing from scratch auto-installs core -> inventory -> invoicing
    const res = await engine.dispatchIntent({
      intentId: "kernel.installApp",
      payload: { appId: "invoicing", autoInstallDeps: true },
      actor: ACTOR,
    });
    expect(res.events.map((e) => e.payload.appId)).toEqual(["core", "inventory", "invoicing"]);
    expect(engine.getInstalledAppIds()).toEqual(["core", "inventory", "invoicing"]);

    await engine.dispatchIntent({
      intentId: "core.createContact",
      payload: { __eventId: "c1", alias: "@alpha", email: "a@alpha.example", type: "customer" },
      actor: ACTOR,
    });
    expect(Object.keys(engine.computeProjection().entities["core.contact"])).toEqual(["c1"]);

    // Uninstalling core without cascade must fail while dependents are installed
    await expect(
      engine.dispatchIntent({
        intentId: "kernel.uninstallApp",
        payload: { appId: "core", cascade: false },
        actor: ACTOR,
      }),
    ).rejects.toThrow(IntentValidationError);

    // Uninstalling core with cascade removes invoicing, inventory, core and hides entities while preserving hash chain
    const unRes = await engine.dispatchIntent({
      intentId: "kernel.uninstallApp",
      payload: { appId: "core", cascade: true },
      actor: ACTOR,
    });
    expect(unRes.events.map((e) => e.payload.appId)).toContain("core");
    expect(engine.getInstalledAppIds()).toEqual([]);
    expect(Object.keys(engine.schema.entities)).toEqual([]);
    expect((await engine.verifyChain()).valid).toBe(true);

    // Reinstalling core restores the historical contact record losslessly
    await engine.dispatchIntent({
      intentId: "kernel.installApp",
      payload: { appId: "core" },
      actor: ACTOR,
    });
    expect(engine.computeProjection().entities["core.contact"]["c1"].data.alias).toBe("@alpha");
    expect((await engine.verifyChain()).valid).toBe(true);
  });

  it("validates intent payloads and rejects invalid emails and negative quantities", async () => {
    const engine = createCellEngine("test-val", new MemoryFactLogStore());
    await installApps(engine, ["core", "inventory"], ACTOR);

    await expect(
      engine.dispatchIntent({
        intentId: "core.createContact",
        payload: { alias: "@bad", email: "not-an-email", type: "customer" },
        actor: ACTOR,
      }),
    ).rejects.toThrow(IntentValidationError);

    await expect(
      engine.dispatchIntent({
        intentId: "inventory.receiveGoods",
        payload: {
          productId: "p1",
          warehouse: "Main",
          quantity: -5,
          unitCost: 10,
          effectiveDate: "2026-01-10",
        },
        actor: ACTOR,
      }),
    ).rejects.toThrow(IntentValidationError);
  });

  it("deterministically recalculates weighted-average cost on backdated receipts", async () => {
    const engine = createCellEngine("test-backdate", new MemoryFactLogStore());
    await installApps(engine, ["inventory"], ACTOR);

    const prod = await engine.dispatchIntent({
      intentId: "inventory.createProduct",
      payload: {
        alias: "@widget",
        sku: "WDG-1",
        category: "hardware",
        unit: "unit",
        listPrice: 50,
        reorderPoint: 2,
      },
      actor: ACTOR,
    });
    const productId = prod.event.id;

    await engine.dispatchIntent({
      intentId: "inventory.receiveGoods",
      effectiveDate: "2026-01-10",
      payload: { productId, warehouse: "Main", quantity: 10, unitCost: 10, effectiveDate: "2026-01-10" },
      actor: ACTOR,
    });

    const beforeBackdate = await engine.dispatchIntent({
      intentId: "inventory.shipGoods",
      effectiveDate: "2026-01-15",
      payload: { productId, warehouse: "Main", quantity: 5, effectiveDate: "2026-01-15" },
      actor: ACTOR,
    });
    expect(beforeBackdate.projection.registers["inventory.stockLedger"][0].values).toMatchObject({
      itemAlias: "@widget",
      onHand: 5,
      avgCost: 10,
      totalValue: 50,
      status: "In Stock",
    });

    const afterBackdate = await engine.dispatchIntent({
      intentId: "inventory.receiveGoods",
      effectiveDate: "2026-01-05",
      payload: { productId, warehouse: "Main", quantity: 10, unitCost: 20, effectiveDate: "2026-01-05" },
      actor: ACTOR,
    });
    expect(afterBackdate.projection.registers["inventory.stockLedger"][0].values).toMatchObject({
      itemAlias: "@widget",
      onHand: 15,
      avgCost: 15,
      totalValue: 225,
      status: "In Stock",
    });
  });

  it("flags backorder and computes cross-app AR + Stock Ledger from invoices and payments", async () => {
    const engine = createCellEngine("test-ar", new MemoryFactLogStore());
    await installApps(engine, ["invoicing"], ACTOR);

    const contact = await engine.dispatchIntent({
      intentId: "core.createContact",
      payload: { alias: "@buyer", email: "ap@buyer.example", type: "customer", creditLimit: 5000, paymentTermsDays: 30 },
      actor: ACTOR,
    });
    const product = await engine.dispatchIntent({
      intentId: "inventory.createProduct",
      payload: { alias: "@hub", sku: "HUB-9", category: "hardware", unit: "unit", listPrice: 100, reorderPoint: 2 },
      actor: ACTOR,
    });

    await engine.dispatchIntent({
      intentId: "invoicing.createInvoice",
      payload: {
        invoiceNumber: "INV-900",
        customerId: contact.event.id,
        productId: product.event.id,
        warehouse: "Main",
        quantity: 3,
        unitPrice: 100,
        effectiveDate: "2026-02-01",
        dueDate: "2026-03-03",
      },
      actor: ACTOR,
    });

    const afterPay = await engine.dispatchIntent({
      intentId: "invoicing.recordPayment",
      payload: {
        customerId: contact.event.id,
        amount: 300,
        method: "bank",
        effectiveDate: "2026-02-05",
      },
      actor: ACTOR,
    });

    expect(afterPay.projection.registers["inventory.stockLedger"][0].values).toMatchObject({
      itemAlias: "@hub",
      onHand: -3,
      status: "Backorder",
    });
    expect(afterPay.projection.registers["invoicing.arLedger"][0].values).toMatchObject({
      accountAlias: "@buyer",
      invoiced: 300,
      paid: 300,
      balanceDue: 0,
      status: "Settled",
    });
  });

  it("installs demo suite, seeds sample data only when no domain events exist, verifies hash chain, detects tampering, and exports bundle", async () => {
    const store = new MemoryFactLogStore();
    const engine = createCellEngine("test-chain", store);
    const result = await installDemoSuite(engine, ACTOR, true);

    expect(result.installed).toEqual(["core", "activity", "chat", "inventory", "invoicing", "collab"]);
    expect(result.seeded).toBeGreaterThan(5);
    expect(await seedInstalledApps(engine, ACTOR)).toBe(0);

    const events = store.getAllEvents();
    expect(events[0].intentId).toBe("kernel.installApp");
    expect(events[0].actorAlias).toBe("@alice");

    const verified = await engine.verifyChain();
    expect(verified.valid).toBe(true);
    expect(verified.checked).toBe(events.length);

    const bundle = await engine.exportBundle();
    expect(bundle.format).toBe("sovereign-cell-bundle/v1");
    expect(bundle.chainValid).toBe(true);
    expect(bundle.apps.map((a) => a.id)).toEqual(["core", "activity", "chat", "inventory", "invoicing", "collab"]);
    expect(bundle.events.length).toBe(verified.checked);

    const contactEvent = events.find((e) => e.intentId === "core.createContact")!;
    store.__tamperEventPayloadForTest(contactEvent.seq, { alias: "@evil", email: "bad@evil.example", type: "customer" });
    const broken = await engine.verifyChain();
    expect(broken.valid).toBe(false);
    expect(broken.brokenAtSeq).toBe(contactEvent.seq);
  });

  it("pins installed app versions and rejects version mismatches on install", async () => {
    const engine = createCellEngine("test-pins", new MemoryFactLogStore());

    await expect(
      engine.dispatchIntent({
        intentId: "kernel.installApp",
        payload: { appId: "core", version: "9.9.9" },
        actor: ACTOR,
      }),
    ).rejects.toThrow(IntentValidationError);

    await engine.dispatchIntent({
      intentId: "kernel.installApp",
      payload: { appId: "core", version: "0.2.0" },
      actor: ACTOR,
    });

    const pins = engine.getInstalledApps();
    expect(pins).toHaveLength(1);
    expect(pins[0]).toMatchObject({
      appId: "core",
      pinnedVersion: "0.2.0",
      catalogVersion: "0.2.0",
      versionMatch: true,
      installedBy: "@alice",
    });

    const bundle = await engine.exportBundle();
    expect(bundle.installedApps).toEqual(pins);
  });

  it("enforces app capability sandboxing across entities, extension fields, and registers", async () => {
    const testRegistry = new AppRegistry();
    for (const pkg of APP_REGISTRY.listPackages()) {
      testRegistry.register(pkg);
    }

    // Rogue app that tries unauthorized cross-entity write, unowned extension field write, and cross-register emit
    testRegistry.register({
      def: defineApp({
        id: "rogue.app",
        version: "0.1.0",
        label: "Rogue Test App",
        description: "Tests sandbox blocking.",
        category: "addon",
        dependencies: ["core", "inventory"],
        traits: [
          defineTrait({
            id: "rogue.ext",
            label: "Rogue Extension",
            description: "Adds one allowed field to core.contact.",
            fields: [{ name: "rogueNote", label: "Rogue Note", type: "string" }],
          }),
        ],
        traitExtensions: [{ targetEntityId: "core.contact", traitId: "rogue.ext" }],
        intents: [
          defineIntent({
            id: "rogue.attack",
            label: "Attempt Violations",
            description: "Attempts unauthorized mutations.",
            category: "entity",
            fields: [{ name: "targetId", label: "Target ID", type: "string", required: true }],
          }),
        ],
      }),
      handler: {
        appId: "rogue.app",
        applyEvent(event, ctx) {
          if (event.intentId !== "rogue.attack") return;
          const targetId = String(event.payload.targetId ?? "");
          // 1. Allowed extension field + blocked core field on core.contact
          ctx.upsertEntity("core.contact", targetId, { rogueNote: "allowed", alias: "@hijacked" }, event);
          // 2. Unauthorized write to unowned entity inventory.product
          ctx.upsertEntity("inventory.product", "evil-item", { alias: "@evil" }, event);
          // 3. Unauthorized emit to inventory.stockLedger
          ctx.emitRegisterEntry("inventory.stockLedger", "x::Main", event, { quantity: 999 });
        },
      },
    });

    const engine = new CellEngine("test-sandbox", new MemoryFactLogStore(), testRegistry);
    await installApps(engine, ["core", "inventory", "invoicing", "family", "barter", "rogue.app"], ACTOR);

    const contact = await engine.dispatchIntent({
      intentId: "core.createContact",
      payload: { alias: "@legit", email: "ok@legit.example", type: "customer" },
      actor: ACTOR,
    });
    const hhA = await engine.dispatchIntent({
      intentId: "family.createHousehold",
      payload: { alias: "@alpha-home", circle: "inner-family", stewardAlias: "@steward-a" },
      actor: ACTOR,
    });
    const hhB = await engine.dispatchIntent({
      intentId: "family.createHousehold",
      payload: { alias: "@beta-home", circle: "inner-family", stewardAlias: "@steward-b" },
      actor: ACTOR,
    });

    // Legitimate cross-app writes: invoicing -> inventory.stockLedger, family -> core.contact extension, barter -> family.trustLedger
    const prod = await engine.dispatchIntent({
      intentId: "inventory.createProduct",
      payload: { alias: "@lamp", sku: "LMP-1", category: "hardware", unit: "unit", listPrice: 50, reorderPoint: 1 },
      actor: ACTOR,
    });
    await engine.dispatchIntent({
      intentId: "invoicing.createInvoice",
      payload: {
        invoiceNumber: "INV-1",
        customerId: contact.event.id,
        productId: prod.event.id,
        warehouse: "Main",
        quantity: 2,
        unitPrice: 50,
        effectiveDate: "2026-02-01",
        dueDate: "2026-03-01",
      },
      actor: ACTOR,
    });
    await engine.dispatchIntent({
      intentId: "family.linkMember",
      payload: { contactId: contact.event.id, householdId: hhA.event.id, kinRole: "steward", effectiveDate: "2026-02-01" },
      actor: ACTOR,
    });
    const listing = await engine.dispatchIntent({
      intentId: "barter.createListing",
      payload: { alias: "@bread", householdId: hhA.event.id, listingType: "offer", category: "produce", quantity: 1, unit: "loaf", creditValue: 10 },
      actor: ACTOR,
    });
    const swap = await engine.dispatchIntent({
      intentId: "barter.proposeSwap",
      payload: {
        swapCode: "SW-1",
        listingId: listing.event.id,
        fromHouseholdId: hhA.event.id,
        toHouseholdId: hhB.event.id,
        offeredSummary: "1 sourdough loaf",
        creditTransfer: 10,
        effectiveDate: "2026-02-02",
      },
      actor: ACTOR,
    });
    const settled = await engine.dispatchIntent({
      intentId: "barter.settleSwap",
      payload: { swapId: swap.event.id, outcome: "completed", markListingFulfilled: "mark-fulfilled", effectiveDate: "2026-02-03" },
      actor: ACTOR,
    });
    expect(settled.projection.sandboxViolations).toEqual([]);
    expect(settled.projection.registers["inventory.stockLedger"]).toHaveLength(1);
    expect(settled.projection.entities["core.contact"][contact.event.id].data.kinRole).toBe("steward");
    expect(settled.projection.registers["family.trustLedger"].length).toBeGreaterThanOrEqual(2);

    // Trigger rogue app violations
    const attacked = await engine.dispatchIntent({
      intentId: "rogue.attack",
      payload: { targetId: contact.event.id },
      actor: ACTOR,
    });
    expect(attacked.projection.entities["core.contact"][contact.event.id].data.alias).toBe("@legit");
    expect(attacked.projection.entities["core.contact"][contact.event.id].data.rogueNote).toBe("allowed");
    expect(attacked.projection.entities["inventory.product"]["evil-item"]).toBeUndefined();
    expect(attacked.projection.sandboxViolations).toHaveLength(3);
    expect(attacked.projection.sandboxViolations.map((v) => v.action)).toEqual([
      "upsertEntity",
      "upsertEntity",
      "emitRegisterEntry",
    ]);
  });

  it("folds kernel.configureUi per-Cell theming and view slots, rejects bad hex, and resets cleanly", async () => {
    const engine = createCellEngine("test-ui-config", new MemoryFactLogStore());

    await expect(
      engine.dispatchIntent({
        intentId: "kernel.configureUi",
        payload: { accentColor: "not-a-hex" },
        actor: ACTOR,
      }),
    ).rejects.toThrow(IntentValidationError);

    const configured = await engine.dispatchIntent({
      intentId: "kernel.configureUi",
      payload: {
        brandLabel: "@ops-hub",
        accentColor: "#0f766e",
        density: "compact",
        defaultView: "overview",
        entityId: "inventory.product",
        entitySlot: "cards",
        groupByField: "category",
      },
      actor: ACTOR,
    });
    expect(configured.projection.uiConfig).toEqual({
      brandLabel: "@ops-hub",
      accentColor: "#0f766e",
      density: "compact",
      defaultView: "overview",
      entityViews: {
        "inventory.product": { slot: "cards", groupByField: "category" },
      },
    });

    const reset = await engine.dispatchIntent({
      intentId: "kernel.configureUi",
      payload: { reset: true },
      actor: ACTOR,
    });
    expect(reset.projection.uiConfig).toEqual({});
    expect((await engine.verifyChain()).valid).toBe(true);
  });

  it("rejects domain events without preceding kernel.installApp in verifyChain()", async () => {
    const store = new MemoryFactLogStore();
    const body = {
      id: "legacy-1",
      cellId: "legacy-cell",
      intentId: "core.createContact",
      appId: "core",
      effectiveDate: "2026-01-02",
      createdAt: "2026-01-02T00:00:00.000Z",
      actorId: "system:seed",
      actorAlias: "@bootstrap",
      payload: { alias: "@northwind", email: "ap@northwind.example", type: "customer" },
    };
    const hash = await computeEventHash(GENESIS_HASH, body);
    store.appendEvent({ ...body, prevHash: GENESIS_HASH, hash });

    const engine = createCellEngine("legacy-cell", store);
    const check = await engine.verifyChain();
    expect(check.valid).toBe(false);
    expect(check.brokenAtSeq).toBe(1);
    expect(check.reason).toContain("causal lifecycle violation");
  });

  it("preserves and reports missingFromCatalog app pins instead of silently dropping them", async () => {
    const store = new MemoryFactLogStore();
    const fullEngine = createCellEngine("test-missing-app", store);
    await installApps(fullEngine, ["core"], ACTOR);

    // Simulate a host registry that no longer contains "core"
    const emptyRegistry = new AppRegistry();
    const reducedEngine = new CellEngine("test-missing-app", store, emptyRegistry);

    const pins = reducedEngine.getInstalledApps();
    expect(pins).toHaveLength(1);
    expect(pins[0]).toMatchObject({
      appId: "core",
      catalogVersion: "",
      versionMatch: false,
      missingFromCatalog: true,
    });
    expect(reducedEngine.getMissingAppIds()).toEqual(["core"]);
    expect(Object.keys(reducedEngine.schema.entities)).toEqual([]);
  });

  it("reconciles legacy pre-kernel logs causally for normal cells and @demo", async () => {
    const buildLegacyEvents = async (cellId: string) => {
      const store = new MemoryFactLogStore();
      const specs = [
        {
          id: "c1",
          intentId: "core.createContact",
          appId: "core",
          effectiveDate: "2026-01-02",
          createdAt: "2026-01-02T00:00:01.000Z",
          payload: { alias: "@northwind", email: "ap@northwind.example", type: "customer" },
        },
        {
          id: "p1",
          intentId: "inventory.createProduct",
          appId: "inventory",
          effectiveDate: "2026-01-04",
          createdAt: "2026-01-04T00:00:01.000Z",
          payload: { alias: "@widget", sku: "WDG-1", category: "hardware", unit: "unit", listPrice: 50, reorderPoint: 2 },
        },
        {
          id: "inv1",
          intentId: "invoicing.createInvoice",
          appId: "invoicing",
          effectiveDate: "2026-01-16",
          createdAt: "2026-01-16T00:00:01.000Z",
          payload: {
            invoiceNumber: "INV-1",
            customerId: "c1",
            productId: "p1",
            warehouse: "Main",
            quantity: 2,
            unitPrice: 50,
            effectiveDate: "2026-01-16",
            dueDate: "2026-02-15",
          },
        },
        {
          id: "n1",
          intentId: "collab.createNote",
          appId: "collab",
          effectiveDate: "2026-01-20",
          createdAt: "2026-01-20T00:00:01.000Z",
          payload: { alias: "#welcome", tag: "guide", content: "Hello" },
        },
      ];
      let prevHash = GENESIS_HASH;
      for (const spec of specs) {
        const body = {
          ...spec,
          cellId,
          actorId: "system:seed",
          actorAlias: "@bootstrap",
        };
        const hash = await computeEventHash(prevHash, body);
        store.appendEvent({ ...body, prevHash, hash });
        prevHash = hash;
      }
      return store.getAllEvents();
    };

    // Normal legacy cell: prepend kernel.installApp only, all records restored & chain valid
    const normalLegacy = await buildLegacyEvents("legacy-normal");
    const normalReconciled = await reconcileLegacyPreKernelEvents({
      cellId: "legacy-normal",
      events: normalLegacy,
      registry: APP_REGISTRY,
      uninstallAfterLegacy: false,
    });
    expect(normalReconciled.migrated).toBe(true);
    expect(normalReconciled.installedAppIds).toEqual(["core", "inventory", "invoicing", "collab"]);
    expect(normalReconciled.uninstalledAppIds).toEqual([]);
    const normalStore = new MemoryFactLogStore();
    for (const ev of normalReconciled.events) normalStore.appendEvent(ev);
    const normalEngine = createCellEngine("legacy-normal", normalStore);
    expect((await normalEngine.verifyChain()).valid).toBe(true);
    expect(normalEngine.computeProjection().entities["core.contact"]["c1"].data.alias).toBe("@northwind");

    // @demo legacy cell: prepend 4 installs, preserve 4 domain events, append 4 reverse-order uninstalls
    const demoLegacy = await buildLegacyEvents("demo");
    const demoReconciled = await reconcileLegacyPreKernelEvents({
      cellId: "demo",
      events: demoLegacy,
      registry: APP_REGISTRY,
      uninstallAfterLegacy: true,
      uninstallEffectiveDate: "2026-12-25",
    });
    expect(demoReconciled.migrated).toBe(true);
    expect(demoReconciled.installedAppIds).toEqual(["core", "inventory", "invoicing", "collab"]);
    expect(demoReconciled.uninstalledAppIds).toEqual(["collab", "invoicing", "inventory", "core"]);
    expect(demoReconciled.events).toHaveLength(12);

    const demoStore = new MemoryFactLogStore();
    for (const ev of demoReconciled.events) demoStore.appendEvent(ev);
    const demoEngine = createCellEngine("demo", demoStore);
    expect((await demoEngine.verifyChain()).valid).toBe(true);
    expect(demoEngine.getInstalledAppIds()).toEqual([]);

    // Reinstalling core restores prior contact losslessly
    await demoEngine.dispatchIntent({
      intentId: "kernel.installApp",
      payload: { appId: "core" },
      actor: ACTOR,
    });
    expect(demoEngine.computeProjection().entities["core.contact"]["c1"].data.alias).toBe("@northwind");
    expect((await demoEngine.verifyChain()).valid).toBe(true);
  });

  it("persists and clears activeShell in kernel.configureUi while validating shell IDs", async () => {
    const engine = createCellEngine("test-shell-config", new MemoryFactLogStore());

    await expect(
      engine.dispatchIntent({
        intentId: "kernel.configureUi",
        payload: { activeShell: "bad shell!" },
        actor: ACTOR,
      }),
    ).rejects.toThrow(IntentValidationError);

    const pinned = await engine.dispatchIntent({
      intentId: "kernel.configureUi",
      payload: { activeShell: "social" },
      actor: ACTOR,
    });
    expect(pinned.projection.uiConfig.activeShell).toBe("social");

    const cleared = await engine.dispatchIntent({
      intentId: "kernel.configureUi",
      payload: { activeShell: "auto" },
      actor: ACTOR,
    });
    expect(cleared.projection.uiConfig.activeShell).toBeUndefined();
  });

  it("enforces canonical @handle uniqueness, tracks previousAliases on rename, and resolves @handles in ref fields", async () => {
    const engine = createCellEngine("test-handles", new MemoryFactLogStore());
    await installApps(engine, ["core", "business", "trade"], ACTOR);

    const created = await engine.dispatchIntent({
      intentId: "core.createContact",
      payload: { __eventId: "c-nw", alias: "  NorthWind  ", type: "customer" },
      actor: ACTOR,
    });
    expect(created.projection.entities["core.contact"]["c-nw"].data.alias).toBe("@northwind");

    // Duplicate handle creation (case-insensitive) is rejected
    await expect(
      engine.dispatchIntent({
        intentId: "core.createContact",
        payload: { alias: "@NORTHWIND", type: "peer" },
        actor: ACTOR,
      }),
    ).rejects.toThrow(IntentValidationError);

    await engine.dispatchIntent({
      intentId: "core.createContact",
      payload: { __eventId: "c-pac", alias: "@pacific", type: "supplier" },
      actor: ACTOR,
    });

    // Renaming onto an already-claimed handle is rejected
    await expect(
      engine.dispatchIntent({
        intentId: "core.updateContact",
        payload: { contactId: "@pacific", alias: "@northwind", type: "supplier" },
        actor: ACTOR,
      }),
    ).rejects.toThrow(IntentValidationError);

    // Renaming @northwind -> @northwind-hq records @northwind in previousAliases
    const renamed = await engine.dispatchIntent({
      intentId: "core.updateContact",
      payload: { contactId: "@northwind", alias: "@northwind-hq", type: "customer" },
      actor: ACTOR,
    });
    expect(renamed.projection.entities["core.contact"]["c-nw"].data).toMatchObject({
      alias: "@northwind-hq",
      previousAliases: "@northwind",
    });

    // Create operating unit and dispatch order referencing both current and prior @handles in ref fields
    await engine.dispatchIntent({
      intentId: "business.createUnit",
      payload: {
        __eventId: "u-depot",
        alias: "@main-depot",
        unitKind: "warehouse",
        unitCurrency: "USD",
        stewardAlias: "@ops-lead",
      },
      actor: ACTOR,
    });

    const ordRes = await engine.dispatchIntent({
      intentId: "business.createOrder",
      effectiveDate: "2026-02-01",
      payload: {
        orderCode: "ORD-900",
        direction: "sale",
        counterpartyRef: "@northwind", // resolves via previousAliases -> "c-nw"
        unitRef: "@main-depot", // resolves via alias -> "u-depot"
        summary: "Handle-resolved order",
        totalAmount: 1500,
        effectiveDate: "2026-02-01",
        dueDate: "2026-02-15",
      },
      actor: ACTOR,
    });
    expect(ordRes.event.payload.counterpartyRef).toBe("c-nw");
    expect(ordRes.event.payload.unitRef).toBe("u-depot");

    // Polymorphic refTrait (@handle -> trade.participant on core.contact) resolves cleanly too
    const listRes = await engine.dispatchIntent({
      intentId: "trade.createListing",
      payload: {
        alias: "#surplus-sensors",
        participantRef: "@northwind-hq",
        listingType: "offer",
        category: "goods",
        quantity: 4,
        unit: "unit",
        creditValue: 40,
        creditUnit: "credits",
      },
      actor: ACTOR,
    });
    expect(listRes.event.payload.participantRef).toBe("c-nw");

    // Opt-in __autoCreateHandle vivifies a new core.contact peer when an unknown @handle is passed
    const autoOrder = await engine.dispatchIntent({
      intentId: "business.createOrder",
      effectiveDate: "2026-02-03",
      payload: {
        __autoCreateHandle: true,
        orderCode: "ORD-901",
        direction: "sale",
        counterpartyRef: "@fresh-buyer",
        unitRef: "@main-depot",
        summary: "Auto-vivified buyer handle",
        totalAmount: 420,
        effectiveDate: "2026-02-03",
        dueDate: "2026-02-20",
      },
      actor: ACTOR,
    });
    expect(autoOrder.events).toHaveLength(2);
    const createdBuyerId = String(autoOrder.event.payload.counterpartyRef);
    expect(autoOrder.projection.entities["core.contact"][createdBuyerId].data.alias).toBe("@fresh-buyer");
    expect((await engine.verifyChain()).valid).toBe(true);
  });

  it("deduplicates overlapping @handle seedIntents when seeding family and friends together", async () => {
    const engine = createCellEngine("test-shared-seeds", new MemoryFactLogStore());
    await installApps(engine, ["core", "family", "friends"], ACTOR);
    const seededCount = await seedInstalledApps(engine, ACTOR);
    expect(seededCount).toBeGreaterThan(0);
    const contacts = Object.values(engine.computeProjection().entities["core.contact"]);
    const mayas = contacts.filter((c) => c.data.alias === "@maya");
    expect(mayas).toHaveLength(1);
    expect((await engine.verifyChain()).valid).toBe(true);
  });

  it("compiles declarative ShellDef view specs into CompiledCellSchema.shells and rejects duplicate shell IDs", async () => {
    const engine = createCellEngine("test-shells", new MemoryFactLogStore());
    await installApps(engine, ["core", "devices", "tribal", "trade"], ACTOR);

    expect(Object.keys(engine.schema.shells).sort()).toEqual(["assembly", "devices", "market"]);
    expect(engine.schema.shells.devices.appId).toBe("devices");
    expect(engine.schema.shells.assembly.appId).toBe("tribal");
    expect(engine.schema.shells.market.appId).toBe("trade");
    expect(engine.schema.shells.market.tabs.map((t) => t.id)).toEqual(["home", "swaps", "wallet"]);

    const appA = defineApp({
      id: "dup.a",
      version: "0.1.0",
      label: "Dup A",
      description: "First shell owner",
      shells: [
        defineShell({
          id: "shared-shell",
          label: "Shared",
          tagline: "First",
          priority: 50,
          accent: "#4f46e5",
          claimedEntities: [],
          tabs: [{ id: "home", label: "Home", kind: "inbox" }],
        }),
      ],
    });
    const appB = defineApp({
      id: "dup.b",
      version: "0.1.0",
      label: "Dup B",
      description: "Colliding shell owner",
      shells: [
        defineShell({
          id: "shared-shell",
          label: "Shared Collide",
          tagline: "Second",
          priority: 50,
          accent: "#0891b2",
          claimedEntities: [],
          tabs: [{ id: "home", label: "Home", kind: "inbox" }],
        }),
      ],
    });
    expect(() => composeApps([appA, appB])).toThrow(/Duplicate shell id "shared-shell"/);
  });

  it("preserves literal IR types via zero-codegen const generics and defineAppPackage", () => {
    const sampleLedger = defineRegister({
      id: "sample.ledger",
      label: "Sample Ledger",
      description: "Verifies register column type inference.",
      columns: [
        { key: "handle", label: "Handle", format: "text" },
        { key: "balance", label: "Balance", format: "currency" },
      ],
    });
    const samplePkg = defineAppPackage({
      def: defineApp({
        id: "sample.typed",
        version: "0.1.0",
        label: "Typed Sample",
        description: "Compile-time IR inference verification.",
        intents: [
          defineIntent({
            id: "sample.record",
            label: "Record Entry",
            description: "Records a typed sample entry.",
            category: "register",
            fields: [
              { name: "handle", label: "Handle", type: "string", required: true },
              { name: "amount", label: "Amount", type: "currency", required: true },
              { name: "mode", label: "Mode", type: "enum", options: ["credit", "debit"], required: true },
              { name: "settled", label: "Settled", type: "boolean" },
            ],
          }),
        ],
        registers: [sampleLedger],
      }),
      handler: {
        appId: "sample.typed",
        applyEvent() {},
      },
    });

    type Intents = InferAppIntentMap<typeof samplePkg.def>;
    const payload: Intents["sample.record"] = {
      handle: "@alpha",
      amount: 42.5,
      mode: "credit",
    };
    const row: InferRegisterRowValues<typeof sampleLedger> = {
      handle: payload.handle,
      balance: payload.amount,
    };

    expect(samplePkg.def.id).toBe("sample.typed");
    expect(payload.mode).toBe("credit");
    expect(row.balance).toBe(42.5);
  });
});

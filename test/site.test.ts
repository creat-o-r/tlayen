import { describe, expect, it } from "vitest";
import { createCellEngine, installAppPack, installApps } from "../src/apps";
import { MemoryFactLogStore } from "../src/kernel/storage";

const ACTOR = { id: "peer:steward", alias: "@steward", role: "owner" as const };

describe("Living Website & View Surfaces App (`site`)", () => {
  it("projects multi-page view specs, attaches wildcard site.publishable across installed apps, and folds site.publicationLedger deterministically", async () => {
    const engine = createCellEngine("site-lab", new MemoryFactLogStore());
    await installApps(engine, ["core", "inventory", "collab", "site"], ACTOR);

    // Wildcard site.publishable attaches to inventory.product and collab.note without touching site.page/section
    expect(
      engine.schema.entities["inventory.product"].appliedTraits.some(
        (t) => t.traitId === "site.publishable" && t.viaExtension,
      ),
    ).toBe(true);
    expect(
      engine.schema.entities["collab.note"].appliedTraits.some(
        (t) => t.traitId === "site.publishable" && t.viaExtension,
      ),
    ).toBe(true);
    expect(
      engine.schema.entities["site.page"].appliedTraits.some((t) => t.traitId === "site.publishable"),
    ).toBe(false);

    // Create a real product & collaborative note — zero record duplication needed for the website
    await engine.dispatchIntent({
      intentId: "inventory.createProduct",
      payload: {
        __eventId: "prod-kettle",
        alias: "@copper-kettle",
        sku: "CK-01",
        category: "hardware",
        unit: "unit",
        listPrice: 120,
        reorderPoint: 3,
      },
      actor: ACTOR,
    });

    await engine.dispatchIntent({
      intentId: "site.setVisibility",
      payload: {
        targetEntityId: "inventory.product",
        targetRecordId: "prod-kettle",
        siteVisibility: "featured",
        siteCaption: "Hand-spun workshop batch — ships direct",
      },
      actor: ACTOR,
    });

    const kettle = engine.computeProjection().entities["inventory.product"]["prod-kettle"];
    expect(kettle.data.siteVisibility).toBe("featured");
    expect(kettle.data.siteCaption).toBe("Hand-spun workshop batch — ships direct");
    expect(kettle.data.listPrice).toBe(120);

    // Compose pages & view sections
    await engine.dispatchIntent({
      intentId: "site.createPage",
      effectiveDate: "2026-03-01",
      payload: {
        __eventId: "p-home",
        alias: "#home",
        slug: "home",
        headline: "Workshop Direct",
        theme: "editorial",
        status: "published",
      },
      actor: ACTOR,
    });
    await engine.dispatchIntent({
      intentId: "site.createPage",
      effectiveDate: "2026-03-01",
      payload: {
        __eventId: "p-shop",
        alias: "#shop",
        slug: "shop",
        headline: "Live Storefront",
        theme: "storefront",
        status: "published",
      },
      actor: ACTOR,
    });

    await engine.dispatchIntent({
      intentId: "site.createSection",
      effectiveDate: "2026-03-02",
      payload: {
        __eventId: "sec-hero",
        alias: "#hero",
        pageRef: "#home",
        sectionKind: "hero",
        heading: "Crafted in the open.",
        sortOrder: 10,
      },
      actor: ACTOR,
    });
    await engine.dispatchIntent({
      intentId: "site.createSection",
      effectiveDate: "2026-03-02",
      payload: {
        __eventId: "sec-items",
        alias: "#items",
        pageRef: "#home",
        sectionKind: "entity-view",
        heading: "Featured Batch",
        sourceEntityId: "inventory.product",
        filterMode: "featured",
        sortOrder: 20,
      },
      actor: ACTOR,
    });

    // Move sec-items from #home to #shop and verify deterministic register counts on both pages
    await engine.dispatchIntent({
      intentId: "site.updateSection",
      effectiveDate: "2026-03-05",
      payload: {
        sectionId: "sec-items",
        alias: "#items",
        pageRef: "p-shop",
        sectionKind: "entity-view",
        heading: "Featured Batch",
        sourceEntityId: "inventory.product",
        filterMode: "featured",
        sortOrder: 10,
      },
      actor: ACTOR,
    });

    const proj = engine.computeProjection();
    expect(proj.sandboxViolations).toEqual([]);

    const homeRow = proj.registers["site.publicationLedger"].find((r) => r.groupKey === "p-home");
    const shopRow = proj.registers["site.publicationLedger"].find((r) => r.groupKey === "p-shop");
    expect(homeRow?.values).toMatchObject({
      pageAlias: "#home",
      slug: "/home",
      sectionCount: 1,
      liveBindings: 0,
      standing: "Live",
      lastUpdated: "2026-03-05",
    });
    expect(shopRow?.values).toMatchObject({
      pageAlias: "#shop",
      slug: "/shop",
      sectionCount: 1,
      liveBindings: 1,
      standing: "Live",
      lastUpdated: "2026-03-05",
    });

    expect((await engine.verifyChain()).valid).toBe(true);
  });

  it("installs the Living Website & Storefront Pack cleanly with zero sandbox violations", async () => {
    const engine = createCellEngine("site-pack-test", new MemoryFactLogStore());
    const res = await installAppPack(engine, "site", ACTOR, true);
    expect(res.installed).toContain("site");
    expect(res.seeded).toBeGreaterThan(0);

    const proj = engine.computeProjection();
    expect(proj.sandboxViolations).toEqual([]);
    expect(Object.keys(proj.entities["site.page"] ?? {}).length).toBeGreaterThanOrEqual(1);
    expect(Object.keys(proj.entities["site.section"] ?? {}).length).toBeGreaterThanOrEqual(4);
    expect((await engine.verifyChain()).valid).toBe(true);
  });
});

import { describe, expect, it } from "vitest";
import { createCellEngine, installApps, installFamilySuite, seedInstalledApps } from "../src/apps";
import { IntentValidationError } from "../src/kernel/engine";
import { MemoryFactLogStore } from "../src/kernel/storage";

const ACTOR = { id: "peer:maya", alias: "@maya", role: "owner" as const };

describe("Family, Social & Barter Sovereign Cell Apps", () => {
  it("auto-installs core -> family dependencies for social and barter", async () => {
    const socialEngine = createCellEngine("test-social-deps", new MemoryFactLogStore());
    const socialInstall = await socialEngine.dispatchIntent({
      intentId: "kernel.installApp",
      payload: { appId: "social", autoInstallDeps: true },
      actor: ACTOR,
    });
    expect(socialInstall.events.map((e) => e.payload.appId)).toEqual(["core", "family", "social"]);
    expect(socialEngine.getInstalledAppIds()).toEqual(["core", "family", "social"]);

    const barterEngine = createCellEngine("test-barter-deps", new MemoryFactLogStore());
    const barterInstall = await barterEngine.dispatchIntent({
      intentId: "kernel.installApp",
      payload: { appId: "barter", autoInstallDeps: true },
      actor: ACTOR,
    });
    expect(barterInstall.events.map((e) => e.payload.appId)).toEqual(["core", "family", "barter"]);
    expect(barterEngine.getInstalledAppIds()).toEqual(["core", "family", "barter"]);
  });

  it("supports safe cascade uninstall of family and lossless reinstall preserving records", async () => {
    const engine = createCellEngine("test-family-cascade", new MemoryFactLogStore());
    await installApps(engine, ["social", "barter"], ACTOR);

    await engine.dispatchIntent({
      intentId: "family.createHousehold",
      payload: {
        __eventId: "hh-pine",
        alias: "@pine-house",
        circle: "inner-family",
        stewardAlias: "@sam",
        regionTag: "#west-ridge",
      },
      actor: ACTOR,
    });
    await engine.dispatchIntent({
      intentId: "social.createPost",
      payload: {
        __eventId: "post-1",
        alias: "#tea-time",
        householdId: "hh-pine",
        kind: "gathering",
        audience: "all-circles",
        body: "Tea on the deck at 3pm.",
        effectiveDate: "2026-02-01",
      },
      actor: ACTOR,
    });
    await engine.dispatchIntent({
      intentId: "barter.createListing",
      payload: {
        __eventId: "list-1",
        alias: "#wild-honey",
        householdId: "hh-pine",
        listingType: "offer",
        category: "produce",
        quantity: 2,
        unit: "jar",
        creditValue: 14,
      },
      actor: ACTOR,
    });

    // Cannot uninstall family without cascade while social & barter are installed
    await expect(
      engine.dispatchIntent({
        intentId: "kernel.uninstallApp",
        payload: { appId: "family", cascade: false },
        actor: ACTOR,
      }),
    ).rejects.toThrow(IntentValidationError);

    // Cascade uninstall removes social, barter, and family while leaving core & hash chain intact
    const unRes = await engine.dispatchIntent({
      intentId: "kernel.uninstallApp",
      payload: { appId: "family", cascade: true },
      actor: ACTOR,
    });
    expect(unRes.events.map((e) => e.payload.appId)).toContain("family");
    expect(engine.getInstalledAppIds()).toEqual(["core"]);
    expect((await engine.verifyChain()).valid).toBe(true);

    // Reinstalling social and barter restores family + historical posts & listings
    await installApps(engine, ["social", "barter"], ACTOR);
    const proj = engine.computeProjection();
    expect(proj.entities["family.household"]["hh-pine"].data.alias).toBe("@pine-house");
    expect(proj.entities["social.post"]["post-1"].data.alias).toBe("#tea-time");
    expect(proj.entities["barter.listing"]["list-1"].data.alias).toBe("#wild-honey");
    expect((await engine.verifyChain()).valid).toBe(true);
  });

  it("composes cross-app trait extensions across core, family, social, barter, and optional inventory", async () => {
    const engine = createCellEngine("test-family-traits", new MemoryFactLogStore());
    await installApps(engine, ["family", "social", "barter"], ACTOR);

    const contact = engine.schema.entities["core.contact"];
    expect(contact.appliedTraits.some((t) => t.traitId === "family.kinship" && t.viaExtension)).toBe(true);
    expect(contact.allFields.map((f) => f.name)).toContain("householdRef");
    expect(contact.allFields.map((f) => f.name)).toContain("kinRole");

    const household = engine.schema.entities["family.household"];
    expect(household.appliedTraits.some((t) => t.traitId === "social.presence" && t.viaExtension)).toBe(true);
    expect(household.appliedTraits.some((t) => t.traitId === "barter.trader" && t.viaExtension)).toBe(true);
    expect(household.allFields.map((f) => f.name)).toContain("statusLine");
    expect(household.allFields.map((f) => f.name)).toContain("barterCreditLimit");
    expect(engine.schema.intents["family.createHousehold"].fields.map((f) => f.name)).toContain("barterCreditLimit");

    // Optional extension on inventory.product activates cleanly once inventory is installed
    expect(engine.schema.entities["inventory.product"]).toBeUndefined();
    await installApps(engine, ["inventory"], ACTOR);
    const product = engine.schema.entities["inventory.product"];
    expect(product.appliedTraits.some((t) => t.traitId === "barter.tradableItem" && t.viaExtension)).toBe(true);
    expect(product.allFields.map((f) => f.name)).toContain("barterPoints");
  });

  it("recalculates family.trustLedger deterministically on backdated vouches and cross-app swaps", async () => {
    const engine = createCellEngine("test-trust-ledger", new MemoryFactLogStore());
    await installApps(engine, ["barter"], ACTOR);

    await engine.dispatchIntent({
      intentId: "family.createHousehold",
      effectiveDate: "2026-01-01",
      payload: { __eventId: "hh-a", alias: "@alpha-house", circle: "inner-family", stewardAlias: "@a" },
      actor: ACTOR,
    });
    await engine.dispatchIntent({
      intentId: "family.createHousehold",
      effectiveDate: "2026-01-01",
      payload: { __eventId: "hh-b", alias: "@beta-house", circle: "extended-kin", stewardAlias: "@b" },
      actor: ACTOR,
    });
    await engine.dispatchIntent({
      intentId: "core.createContact",
      effectiveDate: "2026-01-01",
      payload: { __eventId: "c-a", alias: "@a", email: "a@alpha.example", type: "partner" },
      actor: ACTOR,
    });
    await engine.dispatchIntent({
      intentId: "family.linkMember",
      effectiveDate: "2026-01-05",
      payload: { contactId: "c-a", householdId: "hh-a", kinRole: "steward", effectiveDate: "2026-01-05" },
      actor: ACTOR,
    });

    // Self-vouch is ignored
    await engine.dispatchIntent({
      intentId: "family.recordVouch",
      effectiveDate: "2026-01-06",
      payload: { fromHouseholdId: "hh-a", toHouseholdId: "hh-a", weight: 10, effectiveDate: "2026-01-06" },
      actor: ACTOR,
    });

    // Proposed and settled swap adds verifiedSwap (+2) to both households
    await engine.dispatchIntent({
      intentId: "barter.proposeSwap",
      effectiveDate: "2026-01-12",
      payload: {
        __eventId: "swp-1",
        swapCode: "SWP-1",
        fromHouseholdId: "hh-a",
        toHouseholdId: "hh-b",
        offeredSummary: "Firewood bundle",
        creditTransfer: 8,
        effectiveDate: "2026-01-12",
      },
      actor: ACTOR,
    });
    await engine.dispatchIntent({
      intentId: "barter.settleSwap",
      effectiveDate: "2026-01-15",
      payload: { swapId: "swp-1", outcome: "completed", effectiveDate: "2026-01-15" },
      actor: ACTOR,
    });

    // Backdated vouch on 2026-01-03 keeps lastDate = 2026-01-15 and updates trustScore deterministically
    const afterBackdate = await engine.dispatchIntent({
      intentId: "family.recordVouch",
      effectiveDate: "2026-01-03",
      payload: { fromHouseholdId: "hh-b", toHouseholdId: "hh-a", weight: 7, effectiveDate: "2026-01-03" },
      actor: ACTOR,
    });

    const alphaRow = afterBackdate.projection.registers["family.trustLedger"].find(
      (r) => r.groupKey === "hh-a",
    );
    expect(alphaRow?.values).toMatchObject({
      householdAlias: "@alpha-house",
      linkedAccounts: 1,
      vouchesReceived: 1,
      verifiedSwaps: 1,
      trustScore: 10, // 1 linked + 7 vouch + 2 verified swap
      standing: "Anchor",
      lastDate: "2026-01-15",
    });
    expect(afterBackdate.projection.sandboxViolations).toEqual([]);
  });

  it("tracks social.pulseLedger counts and increments post endorsement counters", async () => {
    const engine = createCellEngine("test-social-pulse", new MemoryFactLogStore());
    await installApps(engine, ["social"], ACTOR);

    await engine.dispatchIntent({
      intentId: "family.createHousehold",
      payload: { __eventId: "hh-oak", alias: "@oak-house", circle: "inner-family", stewardAlias: "@maya" },
      actor: ACTOR,
    });
    await engine.dispatchIntent({
      intentId: "social.createPost",
      effectiveDate: "2026-02-01",
      payload: {
        __eventId: "post-g1",
        alias: "#spring-bake",
        householdId: "hh-oak",
        kind: "gathering",
        audience: "all-circles",
        body: "Baking together on Sunday.",
        eventDate: "2026-02-08",
        effectiveDate: "2026-02-01",
      },
      actor: ACTOR,
    });
    await engine.dispatchIntent({
      intentId: "social.endorsePost",
      effectiveDate: "2026-02-02",
      payload: { postId: "post-g1", reaction: "attending", effectiveDate: "2026-02-02" },
      actor: ACTOR,
    });
    const finalRes = await engine.dispatchIntent({
      intentId: "social.endorsePost",
      effectiveDate: "2026-02-03",
      payload: { postId: "post-g1", reaction: "celebrate", effectiveDate: "2026-02-03" },
      actor: ACTOR,
    });

    expect(finalRes.projection.entities["social.post"]["post-g1"].data.endorsements).toBe(2);
    const pulseRow = finalRes.projection.registers["social.pulseLedger"][0];
    expect(pulseRow.values).toMatchObject({
      householdAlias: "@oak-house",
      posts: 1,
      gatherings: 1,
      endorsements: 2,
      status: "Active",
      lastDate: "2026-02-03",
    });
  });

  it("enforces zero-sum mutual credit, over-limit status, listing fulfillment, and idempotent settlement", async () => {
    const engine = createCellEngine("test-barter-ledger", new MemoryFactLogStore());
    await installApps(engine, ["barter"], ACTOR);

    await engine.dispatchIntent({
      intentId: "family.createHousehold",
      payload: {
        __eventId: "hh-oak",
        alias: "@oak-house",
        circle: "inner-family",
        stewardAlias: "@maya",
        barterCreditLimit: 10,
      },
      actor: ACTOR,
    });
    await engine.dispatchIntent({
      intentId: "family.createHousehold",
      payload: {
        __eventId: "hh-river",
        alias: "@river-house",
        circle: "extended-kin",
        stewardAlias: "@liam",
        barterCreditLimit: 50,
      },
      actor: ACTOR,
    });
    await engine.dispatchIntent({
      intentId: "barter.createListing",
      payload: {
        __eventId: "list-cider",
        alias: "#pressed-cider",
        householdId: "hh-river",
        listingType: "offer",
        category: "produce",
        quantity: 2,
        unit: "jar",
        creditValue: 15,
      },
      actor: ACTOR,
    });
    await engine.dispatchIntent({
      intentId: "barter.proposeSwap",
      effectiveDate: "2026-02-10",
      payload: {
        __eventId: "swp-over",
        swapCode: "SWP-OVER",
        listingId: "list-cider",
        fromHouseholdId: "hh-river",
        toHouseholdId: "hh-oak",
        offeredSummary: "2 jars cider",
        creditTransfer: 15,
        effectiveDate: "2026-02-10",
      },
      actor: ACTOR,
    });

    await engine.dispatchIntent({
      intentId: "barter.settleSwap",
      effectiveDate: "2026-02-12",
      payload: {
        swapId: "swp-over",
        outcome: "completed",
        markListingFulfilled: "mark-fulfilled",
        effectiveDate: "2026-02-12",
      },
      actor: ACTOR,
    });

    // Duplicate settleSwap must be ignored (no double credit posting)
    const afterDup = await engine.dispatchIntent({
      intentId: "barter.settleSwap",
      effectiveDate: "2026-02-13",
      payload: {
        swapId: "swp-over",
        outcome: "completed",
        effectiveDate: "2026-02-13",
      },
      actor: ACTOR,
    });

    expect(afterDup.projection.entities["barter.listing"]["list-cider"].data.status).toBe("fulfilled");
    const rows = afterDup.projection.registers["barter.tradeLedger"];
    const totalNet = rows.reduce((sum, r) => sum + Number(r.values.netCredits), 0);
    expect(totalNet).toBe(0);

    const oak = rows.find((r) => r.groupKey === "hh-oak");
    const river = rows.find((r) => r.groupKey === "hh-river");
    expect(oak?.values).toMatchObject({
      completedSwaps: 1,
      creditsSpent: 15,
      netCredits: -15,
      creditLimit: 10,
      standing: "Over Limit",
    });
    expect(river?.values).toMatchObject({
      completedSwaps: 1,
      creditsEarned: 15,
      netCredits: 15,
      standing: "Surplus",
    });

    // Backdated earlier swap recalculates lastDate deterministically
    await engine.dispatchIntent({
      intentId: "barter.proposeSwap",
      effectiveDate: "2026-02-01",
      payload: {
        __eventId: "swp-early",
        swapCode: "SWP-EARLY",
        fromHouseholdId: "hh-oak",
        toHouseholdId: "hh-river",
        offeredSummary: "Bread starter",
        creditTransfer: 5,
        effectiveDate: "2026-02-01",
      },
      actor: ACTOR,
    });
    const afterEarly = await engine.dispatchIntent({
      intentId: "barter.settleSwap",
      effectiveDate: "2026-02-02",
      payload: { swapId: "swp-early", outcome: "completed", effectiveDate: "2026-02-02" },
      actor: ACTOR,
    });
    const oakAfter = afterEarly.projection.registers["barter.tradeLedger"].find((r) => r.groupKey === "hh-oak");
    expect(oakAfter?.values).toMatchObject({
      completedSwaps: 2,
      netCredits: -10,
      standing: "Using Credit",
      lastDate: "2026-02-12",
    });
  });

  it("installs Family Suite, seeds cleanly, verifies hash chain, and exports valid bundle", async () => {
    const engine = createCellEngine("test-family-suite", new MemoryFactLogStore());
    const result = await installFamilySuite(engine, ACTOR, true);

    expect(result.installed).toEqual(["core", "activity", "chat", "family", "social", "barter"]);
    expect(result.seeded).toBeGreaterThan(15);
    expect(await seedInstalledApps(engine, ACTOR)).toBe(0);

    const proj = engine.computeProjection();
    expect(Object.keys(proj.entities["family.household"]).length).toBe(3);
    expect(Object.keys(proj.entities["social.post"]).length).toBe(3);
    expect(Object.keys(proj.entities["barter.listing"]).length).toBe(4);
    expect(Object.keys(proj.entities["barter.swap"]).length).toBe(2);

    const netSum = proj.registers["barter.tradeLedger"].reduce(
      (sum, r) => sum + Number(r.values.netCredits),
      0,
    );
    expect(netSum).toBe(0);
    expect(proj.sandboxViolations).toEqual([]);

    const verified = await engine.verifyChain();
    expect(verified.valid).toBe(true);

    const bundle = await engine.exportBundle();
    expect(bundle.format).toBe("sovereign-cell-bundle/v1");
    expect(bundle.chainValid).toBe(true);
    expect(bundle.apps.map((a) => a.id)).toEqual(["core", "activity", "chat", "family", "social", "barter"]);
  });
});

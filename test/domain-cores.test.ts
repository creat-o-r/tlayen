import { describe, expect, it } from "vitest";
import { APP_PACKS, APP_REGISTRY, createCellEngine, installAppPack, installApps } from "../src/apps";
import { composeApps } from "../src/kernel/compose";
import { MemoryFactLogStore } from "../src/kernel/storage";

const ACTOR = { id: "peer:steward", alias: "@steward", role: "owner" as const };

describe("5 Domain Cores (Family, Friends, Tribal, Trade, Business) & Alternative Packs", () => {
  it("installs all 5 domain cores independently on top of core and composes all 13 catalog apps cleanly", async () => {
    for (const coreId of ["family", "friends", "tribal", "trade", "business"]) {
      const engine = createCellEngine(`indep-${coreId}`, new MemoryFactLogStore());
      const res = await engine.dispatchIntent({
        intentId: "kernel.installApp",
        payload: { appId: coreId, autoInstallDeps: true },
        actor: ACTOR,
      });
      expect(res.events.map((e) => e.payload.appId)).toEqual(["core", coreId]);
      expect(engine.getInstalledAppIds()).toEqual(["core", coreId]);
    }

    // All catalog apps compose together with zero field collisions
    const allSchema = composeApps(APP_REGISTRY.listPackages().map((p) => p.def));
    expect(allSchema.apps).toHaveLength(APP_REGISTRY.listPackages().length);
    expect(allSchema.apps.length).toBeGreaterThanOrEqual(18);
    expect(allSchema.entities["core.contact"]).toBeDefined();
    expect(allSchema.entities["family.household"]).toBeDefined();
    expect(allSchema.entities["friends.circle"]).toBeDefined();
    expect(allSchema.entities["tribal.clan"]).toBeDefined();
    expect(allSchema.entities["trade.listing"]).toBeDefined();
    expect(allSchema.entities["business.unit"]).toBeDefined();

    // Polymorphic refTrait schema description propagates to MCP tool JSON schema
    const listingTool = allSchema.mcpTools.find((t) => t.intentId === "trade.createListing");
    const participantProp = listingTool?.inputSchema.properties.participantRef as { description?: string };
    expect(participantProp?.description).toContain("trade.participant");
  });

  it("allows neutral core.contact without email while still rejecting invalid non-empty emails", async () => {
    const engine = createCellEngine("neutral-core", new MemoryFactLogStore());
    await installApps(engine, ["core"], ACTOR);

    const created = await engine.dispatchIntent({
      intentId: "core.createContact",
      payload: { __eventId: "p-1", alias: "@peer-one", type: "peer" },
      actor: ACTOR,
    });
    expect(created.projection.entities["core.contact"]["p-1"].data.alias).toBe("@peer-one");

    await expect(
      engine.dispatchIntent({
        intentId: "core.createContact",
        payload: { alias: "@bad-mail", email: "not-an-email", type: "peer" },
        actor: ACTOR,
      }),
    ).rejects.toThrow();
  });

  it("folds family.careLedger deterministically across backdated care entries", async () => {
    const engine = createCellEngine("family-care", new MemoryFactLogStore());
    await installApps(engine, ["family"], ACTOR);

    await engine.dispatchIntent({
      intentId: "family.createHousehold",
      payload: { __eventId: "hh-1", alias: "@maple-house", circle: "chosen-kin", stewardAlias: "@ava" },
      actor: ACTOR,
    });
    await engine.dispatchIntent({
      intentId: "family.logCare",
      effectiveDate: "2026-02-10",
      payload: {
        householdId: "hh-1",
        careKind: "meals",
        hours: 2.5,
        poolAmount: 30,
        effectiveDate: "2026-02-10",
      },
      actor: ACTOR,
    });
    const afterBackdate = await engine.dispatchIntent({
      intentId: "family.logCare",
      effectiveDate: "2026-02-02",
      payload: {
        householdId: "hh-1",
        careKind: "childcare",
        hours: 3,
        poolAmount: 15,
        effectiveDate: "2026-02-02",
      },
      actor: ACTOR,
    });

    const row = afterBackdate.projection.registers["family.careLedger"].find((r) => r.groupKey === "hh-1");
    expect(row?.values).toMatchObject({
      householdAlias: "@maple-house",
      entries: 2,
      careHours: 5.5,
      poolTotal: 45,
      standing: "Active",
      lastDate: "2026-02-10",
    });
    expect(afterBackdate.projection.sandboxViolations).toEqual([]);
  });

  it("tracks friends circles, idempotent gear loan returns, and zero-sum peer tabs", async () => {
    const engine = createCellEngine("friends-test", new MemoryFactLogStore());
    await installApps(engine, ["friends"], ACTOR);

    await engine.dispatchIntent({
      intentId: "friends.createCircle",
      payload: { __eventId: "c-1", alias: "#camp-crew", cadence: "weekly" },
      actor: ACTOR,
    });
    await engine.dispatchIntent({
      intentId: "core.createContact",
      payload: { __eventId: "u-a", alias: "@a", type: "peer" },
      actor: ACTOR,
    });
    await engine.dispatchIntent({
      intentId: "core.createContact",
      payload: { __eventId: "u-b", alias: "@b", type: "peer" },
      actor: ACTOR,
    });
    await engine.dispatchIntent({
      intentId: "friends.connectPeer",
      payload: { contactId: "u-a", circleRef: "c-1", closeness: "inner" },
      actor: ACTOR,
    });
    await engine.dispatchIntent({
      intentId: "friends.lendItem",
      effectiveDate: "2026-02-01",
      payload: {
        __eventId: "loan-1",
        itemAlias: "#kayak",
        lenderRef: "u-a",
        borrowerRef: "u-b",
        dueDate: "2026-02-10",
        effectiveDate: "2026-02-01",
      },
      actor: ACTOR,
    });
    await engine.dispatchIntent({
      intentId: "friends.returnItem",
      effectiveDate: "2026-02-05",
      payload: { loanId: "loan-1", effectiveDate: "2026-02-05" },
      actor: ACTOR,
    });
    // Duplicate return is ignored
    await engine.dispatchIntent({
      intentId: "friends.returnItem",
      effectiveDate: "2026-02-06",
      payload: { loanId: "loan-1", effectiveDate: "2026-02-06" },
      actor: ACTOR,
    });

    await engine.dispatchIntent({
      intentId: "friends.logTab",
      effectiveDate: "2026-02-07",
      payload: {
        __eventId: "tab-1",
        tabCode: "TAB-1",
        circleRef: "c-1",
        fromContactRef: "u-a",
        toContactRef: "u-b",
        favorKind: "split",
        amount: 40,
        summary: "Campground pass",
        effectiveDate: "2026-02-07",
      },
      actor: ACTOR,
    });

    const openProj = engine.computeProjection();
    const openSum = openProj.registers["friends.reciprocityLedger"].reduce(
      (s, r) => s + Number(r.values.netBalance),
      0,
    );
    expect(openSum).toBe(0);
    expect(openProj.registers["friends.loanLedger"].find((r) => r.groupKey === "u-a")?.values).toMatchObject({
      lentOut: 0,
      returnedCount: 1,
      status: "All Returned",
    });

    await engine.dispatchIntent({
      intentId: "friends.settleTab",
      effectiveDate: "2026-02-08",
      payload: { tabId: "tab-1", effectiveDate: "2026-02-08" },
      actor: ACTOR,
    });
    const settledProj = engine.computeProjection();
    expect(settledProj.registers["friends.reciprocityLedger"].find((r) => r.groupKey === "u-a")?.values).toMatchObject({
      tabsOpen: 0,
      netBalance: 0,
      standing: "Even",
    });
    expect(settledProj.sandboxViolations).toEqual([]);
  });

  it("coordinates friends & acquaintances projects, one-click invites, auto-created peer handles, and projectLedger", async () => {
    const engine = createCellEngine("friends-projects-invites", new MemoryFactLogStore());
    await installApps(engine, ["friends", "chat"], ACTOR);

    await engine.dispatchIntent({
      intentId: "friends.createCircle",
      payload: { __eventId: "cir-makers", alias: "#eastside-makers", cadence: "weekly" },
      actor: ACTOR,
    });
    await engine.dispatchIntent({
      intentId: "core.createContact",
      payload: { __eventId: "peer-zoe", alias: "@zoe", type: "peer" },
      actor: ACTOR,
    });
    await engine.dispatchIntent({
      intentId: "friends.connectPeer",
      payload: { contactId: "peer-zoe", circleRef: "cir-makers", closeness: "close", peerSkills: "#design" },
      actor: ACTOR,
    });

    await engine.dispatchIntent({
      intentId: "friends.createProject",
      effectiveDate: "2026-02-01",
      payload: {
        __eventId: "proj-1",
        alias: "rooftop garden",
        summary: "Build cedar planter boxes & drip irrigation",
        visibility: "acquaintances-welcome",
        stage: "spark",
        circleRef: "cir-makers",
        leadRef: "peer-zoe",
        lookingFor: "Drill driver & soil pickup",
      },
      actor: ACTOR,
    });

    // One-click invite to a brand-new acquaintance handle auto-creates their Directory peer record & increments project invites
    await engine.dispatchIntent({
      intentId: "friends.sendInvite",
      effectiveDate: "2026-02-02",
      payload: {
        __eventId: "inv-1",
        recipientAlias: "lena",
        closeness: "acquaintance",
        projectRef: "proj-1",
        circleRef: "cir-makers",
        note: "Join our rooftop garden build & project chat!",
      },
      actor: ACTOR,
    });

    const afterInvite = engine.computeProjection();
    expect(afterInvite.entities["friends.project"]["proj-1"].data).toMatchObject({
      alias: "#rooftop-garden",
      visibility: "acquaintances-welcome",
      stage: "spark",
      chatRoomKey: "record:friends.project:proj-1",
      memberAliases: "@zoe",
      memberCount: 1,
      inviteCount: 1,
    });
    expect(afterInvite.entities["core.contact"]["peer-inv-1"].data).toMatchObject({
      alias: "@lena",
      type: "peer",
      closeness: "acquaintance",
      inviteStatus: "invited",
      friendCircleRef: "cir-makers",
    });

    // Accepting the one-click invite marks @lena joined and adds her to #rooftop-garden collaborators
    await engine.dispatchIntent({
      intentId: "friends.acceptInvite",
      effectiveDate: "2026-02-03",
      payload: { inviteId: "inv-1", note: "Joined via one-click link" },
      actor: { id: "peer:lena", alias: "@lena", role: "member" },
    });

    await engine.dispatchIntent({
      intentId: "friends.updateProject",
      effectiveDate: "2026-02-04",
      payload: {
        projectId: "proj-1",
        alias: "#rooftop-garden",
        summary: "Build cedar planter boxes & drip irrigation",
        visibility: "open-collab",
        stage: "active",
      },
      actor: ACTOR,
    });

    // Direct message to @lena and message in #rooftop-garden project chat
    await engine.dispatchIntent({
      intentId: "chat.sendMessage",
      effectiveDate: "2026-02-04",
      payload: {
        roomKey: "record:friends.project:proj-1",
        roomLabel: "#rooftop-garden",
        scopeKind: "record",
        targetEntityId: "friends.project",
        targetRecordId: "proj-1",
        body: "Saturday 10am lumber drop confirmed!",
      },
      actor: ACTOR,
    });

    const finalProj = engine.computeProjection();
    expect(finalProj.entities["friends.invite"]["inv-1"].data.status).toBe("joined");
    expect(finalProj.entities["core.contact"]["peer-inv-1"].data.inviteStatus).toBe("joined");
    expect(finalProj.entities["friends.project"]["proj-1"].data).toMatchObject({
      stage: "active",
      visibility: "open-collab",
      memberAliases: "@zoe, @lena",
      memberCount: 2,
      inviteCount: 1,
    });
    expect(finalProj.registers["friends.projectLedger"].find((r) => r.groupKey === "proj-1")?.values).toMatchObject({
      projectAlias: "#rooftop-garden",
      visibility: "open-collab",
      stage: "active",
      collaborators: 2,
      invitesSent: 1,
      joinedCount: 1,
      lastDate: "2026-02-04",
    });
    expect(finalProj.sandboxViolations).toEqual([]);
    expect((await engine.verifyChain()).valid).toBe(true);
  });

  it("tracks tribal commons pools, vote deduplication/blocks/ratification, and optional household federation", async () => {
    const engine = createCellEngine("tribal-test", new MemoryFactLogStore());
    await installApps(engine, ["tribal", "family"], ACTOR);

    expect(
      engine.schema.entities["family.household"].appliedTraits.some(
        (t) => t.traitId === "tribal.affiliatedHousehold" && t.viaExtension,
      ),
    ).toBe(true);

    await engine.dispatchIntent({
      intentId: "tribal.createClan",
      payload: { __eventId: "cl-1", alias: "@cedar-band", stewardAlias: "@tane", quorumDefault: 2 },
      actor: ACTOR,
    });
    await engine.dispatchIntent({
      intentId: "core.createContact",
      payload: { __eventId: "m-1", alias: "@m1", type: "peer" },
      actor: ACTOR,
    });
    await engine.dispatchIntent({
      intentId: "core.createContact",
      payload: { __eventId: "m-2", alias: "@m2", type: "peer" },
      actor: ACTOR,
    });
    await engine.dispatchIntent({
      intentId: "tribal.registerCommons",
      payload: {
        __eventId: "com-1",
        alias: "#tool-shed",
        clanRef: "cl-1",
        commonsKind: "tool-pool",
        keeperAlias: "@m1",
        accessPolicy: "clan-only",
      },
      actor: ACTOR,
    });
    await engine.dispatchIntent({
      intentId: "tribal.recordCommonsFlow",
      effectiveDate: "2026-02-01",
      payload: { commonsRef: "com-1", flowKind: "contribute", quantity: 5, effectiveDate: "2026-02-01" },
      actor: ACTOR,
    });
    await engine.dispatchIntent({
      intentId: "tribal.recordCommonsFlow",
      effectiveDate: "2026-02-02",
      payload: { commonsRef: "com-1", flowKind: "draw", quantity: 8, effectiveDate: "2026-02-02" },
      actor: ACTOR,
    });

    // Latest vote per voter wins: m-1 blocks then changes to approve
    await engine.dispatchIntent({
      intentId: "tribal.openProposal",
      effectiveDate: "2026-02-03",
      payload: {
        __eventId: "p-1",
        alias: "#shed-repair",
        clanRef: "cl-1",
        proposalKind: "stewardship",
        quorumRequired: 2,
        thresholdPct: 60,
        summary: "Restock saw blades and oil hinges",
        effectiveDate: "2026-02-03",
      },
      actor: ACTOR,
    });
    await engine.dispatchIntent({
      intentId: "tribal.castVote",
      effectiveDate: "2026-02-04",
      payload: { proposalRef: "p-1", voterRef: "m-1", voteChoice: "block", effectiveDate: "2026-02-04" },
      actor: ACTOR,
    });
    await engine.dispatchIntent({
      intentId: "tribal.castVote",
      effectiveDate: "2026-02-05",
      payload: { proposalRef: "p-1", voterRef: "m-1", voteChoice: "approve", effectiveDate: "2026-02-05" },
      actor: ACTOR,
    });
    await engine.dispatchIntent({
      intentId: "tribal.castVote",
      effectiveDate: "2026-02-05",
      payload: { proposalRef: "p-1", voterRef: "m-2", voteChoice: "approve", effectiveDate: "2026-02-05" },
      actor: ACTOR,
    });
    const closed = await engine.dispatchIntent({
      intentId: "tribal.closeProposal",
      effectiveDate: "2026-02-06",
      payload: { proposalRef: "p-1", effectiveDate: "2026-02-06" },
      actor: ACTOR,
    });

    expect(closed.projection.registers["tribal.commonsLedger"].find((r) => r.groupKey === "com-1")?.values).toMatchObject({
      contributed: 5,
      drawn: 8,
      netPool: -3,
      standing: "Overdrawn",
    });
    expect(closed.projection.entities["tribal.proposal"]["p-1"].data.status).toBe("ratified");
    expect(closed.projection.registers["tribal.governanceLedger"].find((r) => r.groupKey === "p-1")?.values).toMatchObject({
      approvals: 2,
      blocks: 0,
      totalVotes: 2,
      outcome: "Ratified",
    });
    expect(closed.projection.sandboxViolations).toEqual([]);
  });

  it("supports polymorphic trade clearing across household, clan, and business unit with zero-sum invariant", async () => {
    const engine = createCellEngine("trade-poly", new MemoryFactLogStore());
    await installApps(engine, ["family", "tribal", "business", "trade"], ACTOR);

    await engine.dispatchIntent({
      intentId: "family.createHousehold",
      payload: { __eventId: "hh-x", alias: "@oak", circle: "inner-family", stewardAlias: "@maya" },
      actor: ACTOR,
    });
    await engine.dispatchIntent({
      intentId: "tribal.createClan",
      payload: { __eventId: "cl-x", alias: "@ridge", stewardAlias: "@tane", quorumDefault: 2 },
      actor: ACTOR,
    });
    await engine.dispatchIntent({
      intentId: "business.createUnit",
      payload: { __eventId: "bu-x", alias: "@shop", unitKind: "storefront", unitCurrency: "USD", stewardAlias: "@ops" },
      actor: ACTOR,
    });

    // Cross-domain exchange: household offers goods to business unit
    await engine.dispatchIntent({
      intentId: "trade.proposeExchange",
      effectiveDate: "2026-02-01",
      payload: {
        __eventId: "tx-1",
        exchangeCode: "TRD-X1",
        fromRef: "hh-x",
        toRef: "bu-x",
        offeredSummary: "3 crates preserves",
        creditUnit: "credits",
        creditTransfer: 25,
        effectiveDate: "2026-02-01",
      },
      actor: ACTOR,
    });
    await engine.dispatchIntent({
      intentId: "trade.flagDispute",
      effectiveDate: "2026-02-02",
      payload: { exchangeId: "tx-1", disputeReason: "1 cracked jar", effectiveDate: "2026-02-02" },
      actor: ACTOR,
    });
    const resolved = await engine.dispatchIntent({
      intentId: "trade.resolveDispute",
      effectiveDate: "2026-02-03",
      payload: { exchangeId: "tx-1", outcome: "completed", resolutionNote: "Replaced jar", effectiveDate: "2026-02-03" },
      actor: ACTOR,
    });

    const net = resolved.projection.registers["trade.clearingLedger"].reduce(
      (s, r) => s + Number(r.values.netCredits),
      0,
    );
    expect(net).toBe(0);
    // Optional bridge posted verifiedSwap ONLY for family.household (hh-x), not business.unit (bu-x)
    const hhTrust = resolved.projection.registers["family.trustLedger"].find((r) => r.groupKey === "hh-x");
    expect(hhTrust?.values.verifiedSwaps).toBe(1);
    expect(resolved.projection.registers["family.trustLedger"].find((r) => r.groupKey === "bu-x")).toBeUndefined();
    expect(resolved.projection.registers["trade.reliabilityLedger"].find((r) => r.groupKey === "hh-x")?.values).toMatchObject({
      completed: 1,
      disputed: 1,
      standing: "Watch",
    });
    expect(resolved.projection.sandboxViolations).toEqual([]);
  });

  it("bridges invoicing payments into business.cashflowLedger without collisions", async () => {
    const engine = createCellEngine("biz-inv-bridge", new MemoryFactLogStore());
    await installApps(engine, ["business", "invoicing"], ACTOR);

    await engine.dispatchIntent({
      intentId: "business.createUnit",
      payload: { __eventId: "u-main", alias: "@depot", unitKind: "warehouse", unitCurrency: "USD", stewardAlias: "@ops" },
      actor: ACTOR,
    });
    await engine.dispatchIntent({
      intentId: "core.createContact",
      payload: { __eventId: "cust-1", alias: "@buyer", type: "customer" },
      actor: ACTOR,
    });
    await engine.dispatchIntent({
      intentId: "inventory.createProduct",
      payload: { __eventId: "prod-1", alias: "@kit", sku: "KIT-1", category: "hardware", unit: "unit", listPrice: 100, reorderPoint: 1 },
      actor: ACTOR,
    });
    await engine.dispatchIntent({
      intentId: "business.recordExpense",
      effectiveDate: "2026-02-01",
      payload: {
        __eventId: "exp-1",
        expenseCode: "EXP-1",
        vendorRef: "cust-1",
        unitRef: "u-main",
        costCategory: "freight",
        amount: 200,
        effectiveDate: "2026-02-01",
        dueDate: "2026-02-10",
      },
      actor: ACTOR,
    });
    await engine.dispatchIntent({
      intentId: "business.payExpense",
      effectiveDate: "2026-02-02",
      payload: { expenseRef: "exp-1", method: "bank", effectiveDate: "2026-02-02" },
      actor: ACTOR,
    });
    const afterPay = await engine.dispatchIntent({
      intentId: "invoicing.recordPayment",
      effectiveDate: "2026-02-03",
      payload: { customerId: "cust-1", amount: 500, method: "bank", effectiveDate: "2026-02-03" },
      actor: ACTOR,
    });

    const cashRow = afterPay.projection.registers["business.cashflowLedger"].find((r) => r.groupKey === "u-main");
    expect(cashRow?.values).toMatchObject({
      unitAlias: "@depot",
      inflows: 500,
      outflows: 200,
      netCashflow: 300,
      standing: "Positive",
    });
    expect(afterPay.projection.sandboxViolations).toEqual([]);
  });

  it("installs and verifies every core and alternative pack cleanly with zero sandbox violations", async () => {
    expect(APP_PACKS.map((p) => p.id)).toEqual([
      "social",
      "family",
      "friends",
      "tribal",
      "trade",
      "business",
      "projects",
      "devices",
      "site",
      "tour",
      "insights",
      "family-barter",
      "demo",
    ]);

    for (const pack of APP_PACKS) {
      const engine = createCellEngine(`pack-${pack.id}`, new MemoryFactLogStore());
      const res = await installAppPack(engine, pack.id, ACTOR, true);
      expect(res.installed.length).toBeGreaterThanOrEqual(pack.appIds.length);
      expect(res.seeded).toBeGreaterThan(0);

      const proj = engine.computeProjection();
      expect(proj.sandboxViolations, `Sandbox violation in pack "${pack.id}"`).toEqual([]);

      const verified = await engine.verifyChain();
      expect(verified.valid, `Invalid hash chain in pack "${pack.id}": ${verified.reason ?? ""}`).toBe(true);
    }
  });

  it("supports sandbox-safe record update intents across domain cores while preserving hash-chain integrity", async () => {
    const engine = createCellEngine("record-mutability", new MemoryFactLogStore());
    await installApps(engine, ["core", "inventory", "family", "friends", "barter", "trade", "tribal", "business", "social"], ACTOR);

    await engine.dispatchIntent({
      intentId: "core.createContact",
      payload: { __eventId: "c-mut", alias: "@north", type: "customer", notes: "Initial" },
      actor: ACTOR,
    });
    await engine.dispatchIntent({
      intentId: "core.updateContact",
      payload: { contactId: "c-mut", alias: "@northwind-hq", type: "partner", notes: "Updated handle" },
      actor: ACTOR,
    });
    expect(engine.computeProjection().entities["core.contact"]["c-mut"].data).toMatchObject({
      alias: "@northwind-hq",
      type: "partner",
      notes: "Updated handle",
    });

    await engine.dispatchIntent({
      intentId: "inventory.createProduct",
      payload: { __eventId: "p-mut", alias: "@sensor", sku: "SNS-1", category: "hardware", unit: "unit", listPrice: 40, reorderPoint: 3 },
      actor: ACTOR,
    });
    await engine.dispatchIntent({
      intentId: "inventory.updateProduct",
      payload: { productId: "p-mut", alias: "@pro-sensor", sku: "SNS-2", category: "hardware", unit: "unit", listPrice: 55, reorderPoint: 10 },
      actor: ACTOR,
    });
    expect(engine.computeProjection().entities["inventory.product"]["p-mut"].data).toMatchObject({
      alias: "@pro-sensor",
      sku: "SNS-2",
      listPrice: 55,
      reorderPoint: 10,
    });

    await engine.dispatchIntent({
      intentId: "family.createHousehold",
      payload: { __eventId: "h-mut", alias: "@elm", circle: "inner-family", stewardAlias: "@maya" },
      actor: ACTOR,
    });
    await engine.dispatchIntent({
      intentId: "family.updateHousehold",
      payload: { householdId: "h-mut", alias: "@elm-hearth", circle: "chosen-kin", stewardAlias: "@maya", motto: "Open table" },
      actor: ACTOR,
    });
    expect(engine.computeProjection().entities["family.household"]["h-mut"].data).toMatchObject({
      alias: "@elm-hearth",
      circle: "chosen-kin",
      motto: "Open table",
    });

    const proj = engine.computeProjection();
    expect(proj.sandboxViolations).toEqual([]);
    expect((await engine.verifyChain()).valid).toBe(true);
  });
});

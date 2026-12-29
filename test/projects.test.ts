import { describe, expect, it } from "vitest";
import { createCellEngine, installAppPack, installApps } from "../src/apps";
import { TLAYEN_PROJECT_SEED_INTENTS } from "../src/apps/fixtures/tlayen-dogfood-seed";
import { MemoryFactLogStore } from "../src/kernel/storage";

const ACTOR = { id: "peer:tlayen-ops", alias: "@tlayen-ops", role: "owner" as const };

describe("Projects & Deployment Log App (Brand-Free Core + #tlayen Dogfood Fixture)", () => {
  it("keeps the generic projects pack brand-free while folding the 105-event #tlayen dogfood fixture deterministically", async () => {
    const genericEngine = createCellEngine("studio-alpha", new MemoryFactLogStore());
    const genericInstalled = await installAppPack(genericEngine, "projects", { id: "peer:steward", alias: "@steward", role: "owner" }, true);
    expect(genericInstalled.pack.id).toBe("projects");
    expect(genericInstalled.installed).toEqual(["core", "activity", "chat", "projects", "collab"]);
    const genericProj = genericEngine.computeProjection();
    expect(genericProj.sandboxViolations).toEqual([]);
    expect(genericProj.entities["projects.project"]["proj-sample"]?.data.alias).toBe("#edge-service");
    expect(genericProj.entities["projects.project"]["proj-tlayen"]).toBeUndefined();
    expect((await genericEngine.verifyChain()).valid).toBe(true);

    // Replay the external #tlayen dogfood fixture onto a fresh tlayen Cell
    const engine = createCellEngine("tlayen", new MemoryFactLogStore());
    await installApps(engine, ["core", "activity", "chat", "projects", "collab"], ACTOR);
    for (const spec of TLAYEN_PROJECT_SEED_INTENTS) {
      await engine.dispatchIntent({
        intentId: spec.intentId,
        effectiveDate: spec.effectiveDate,
        payload: spec.payload,
        actor: ACTOR,
      });
    }

    const proj = engine.computeProjection();
    expect(proj.sandboxViolations).toEqual([]);

    // Projects pack seeds ONLY #tlayen data — zero @northwind/@pacific ERP demo contacts or overdue tasks
    expect(Object.keys(proj.entities["core.contact"])).toEqual(["acct-tlayen-ops"]);
    expect(Object.keys(proj.entities["activity.task"] ?? {})).toEqual([]);

    const tlayen = proj.entities["projects.project"]["proj-tlayen"];
    expect(tlayen).toBeDefined();
    expect(tlayen.data).toMatchObject({
      alias: "#tlayen",
      stage: "live",
      runtimeTarget: "cloudflare-workers-do-sqlite",
      workerSlug: "tlayen-sovereign-cell",
      currentVersion: "v0.2.3 (05f216d7)",
      stewardAlias: "@tlayen-ops",
      featureCount: 24,
      shippedFeatureCount: 24,
      deploymentCount: 40,
      latestDeploymentCode: "DEP-40",
    });

    const deployments = Object.values(proj.entities["projects.deployment"]);
    expect(deployments).toHaveLength(40);
    for (const dep of deployments) {
      expect(dep.data.projectRef).toBe("proj-tlayen");
      expect(dep.data.noteCount).toBe(1);
    }

    const dep01 = proj.entities["projects.deployment"]["dep-tlayen-01"];
    expect(dep01.data.versionId).toBe("34770dba-0328-4df7-889b-a1c4d6d977a6");
    expect(dep01.data.status).toBe("superseded");

    const dep36 = proj.entities["projects.deployment"]["dep-tlayen-36"];
    expect(dep36.data.versionId).toBe("4936e615-9732-4631-b11c-1d7f7d6686b8");
    expect(dep36.data.status).toBe("superseded");

    const dep40 = proj.entities["projects.deployment"]["dep-tlayen-40"];
    expect(dep40.data.versionId).toBe("05f216d7-d5b4-4573-949a-9d4d2f066b48");
    expect(dep40.data.status).toBe("verified");
    expect(dep40.data.releaseTag).toBe("v0.2.3");

    const notes = Object.values(proj.entities["projects.note"]);
    expect(notes).toHaveLength(40);
    for (const note of notes) {
      expect(note.data.projectRef).toBe("proj-tlayen");
      expect(proj.entities["projects.deployment"][String(note.data.deploymentRef)]).toBeDefined();
    }

    const deployLedger = proj.registers["projects.deploymentLedger"].find((r) => r.groupKey === "proj-tlayen");
    expect(deployLedger?.values).toMatchObject({
      projectAlias: "#tlayen",
      totalDeployments: 40,
      prodDeployments: 40,
      verifiedCount: 1,
      rollbackCount: 0,
      activeDeployCode: "DEP-40",
      activeVersion: "v0.2.3 (05f216d7)",
      healthStanding: "Verified",
      lastDeployedDate: "2026-12-26",
    });

    const featureLedger = proj.registers["projects.featureLedger"].find((r) => r.groupKey === "proj-tlayen");
    expect(featureLedger?.values).toMatchObject({
      projectAlias: "#tlayen",
      totalFeatures: 24,
      shippedFeatures: 24,
      inProgressFeatures: 0,
      plannedFeatures: 0,
      completionPct: 100,
      deliveryStanding: "Complete",
      lastUpdated: "2026-12-26",
    });

    expect((await engine.verifyChain()).valid).toBe(true);
  });

  it("supports logging new deployments by #tlayen handle, backdated historical deployments, notes, and rollbacks", async () => {
    const engine = createCellEngine("tlayen-ops-flow", new MemoryFactLogStore());
    await installApps(engine, ["projects"], ACTOR);

    await engine.dispatchIntent({
      intentId: "projects.createProject",
      effectiveDate: "2026-12-25",
      payload: {
        __eventId: "proj-tlayen",
        alias: "tlayen",
        summary: "Sovereign Cell operational engine",
        stage: "live",
        runtimeTarget: "cloudflare-workers-do-sqlite",
        workerSlug: "tlayen-sovereign-cell",
        stewardAlias: "tlayen-ops",
      },
      actor: ACTOR,
    });

    await engine.dispatchIntent({
      intentId: "projects.logDeployment",
      effectiveDate: "2026-12-26",
      payload: {
        __eventId: "dep-1",
        deployCode: "DEP-01",
        projectRef: "#tlayen",
        environment: "production",
        versionId: "4936e615-9732-4631-b11c-1d7f7d6686b8",
        releaseTag: "v0.1.0",
        deployedAtIso: "2026-12-26T11:42:50.652Z",
        deployerAlias: "@tlayen-ops",
        trafficPct: 100,
        status: "live",
        headline: "Ed25519 signing & Cross-Space Envelopes",
      },
      actor: ACTOR,
    });

    // Backdated local-do deployment folds chronologically before DEP-01 without overwriting active version
    await engine.dispatchIntent({
      intentId: "projects.logDeployment",
      effectiveDate: "2026-12-25",
      payload: {
        __eventId: "dep-0",
        deployCode: "DEP-00",
        projectRef: "#tlayen",
        environment: "local-do",
        versionId: "local-genesis-v1",
        releaseTag: "v0.0.1-local",
        deployedAtIso: "2026-12-25T01:30:00.000Z",
        deployerAlias: "@tlayen-ops",
        trafficPct: 100,
        status: "verified",
        headline: "Local Wrangler SQLite DO bootstrap",
      },
      actor: ACTOR,
    });

    // New production release supersedes DEP-01
    await engine.dispatchIntent({
      intentId: "projects.logDeployment",
      effectiveDate: "2026-12-27",
      payload: {
        __eventId: "dep-2",
        deployCode: "DEP-02",
        projectRef: "#tlayen",
        environment: "production",
        versionId: "a1b2c3d4-e5f6-4789-9012-3456789abcde",
        releaseTag: "v0.2.0",
        deployedAtIso: "2026-12-27T01:05:00.000Z",
        deployerAlias: "@tlayen-ops",
        trafficPct: 100,
        status: "live",
        headline: "Projects & Deployment Log app rollout",
      },
      actor: ACTOR,
    });

    await engine.dispatchIntent({
      intentId: "projects.addDeploymentNote",
      effectiveDate: "2026-12-27",
      payload: {
        alias: "note-dep-02-projects",
        projectRef: "#tlayen",
        deploymentRef: "DEP-02",
        noteKind: "verification",
        authorAlias: "@tlayen-ops",
        summary: "Verified #tlayen deployment log & rollout registers",
        body: "All 14 catalog apps pass Core Purity and Cross-Layer Congruency checks.",
      },
      actor: ACTOR,
    });

    const afterNote = engine.computeProjection();
    expect(afterNote.entities["projects.deployment"]["dep-1"].data.status).toBe("superseded");
    expect(afterNote.entities["projects.deployment"]["dep-2"].data.noteCount).toBe(1);
    expect(afterNote.entities["projects.project"]["proj-tlayen"].data).toMatchObject({
      alias: "#tlayen",
      deploymentCount: 3,
      latestDeploymentCode: "DEP-02",
      currentVersion: "v0.2.0 (a1b2c3d4)",
    });

    // Verify DEP-02
    const afterVerify = await engine.dispatchIntent({
      intentId: "projects.verifyDeployment",
      effectiveDate: "2026-12-27",
      payload: {
        deploymentId: "DEP-02",
        nextStatus: "verified",
        verificationNote: "Smoke checks green.",
      },
      actor: ACTOR,
    });

    const row = afterVerify.projection.registers["projects.deploymentLedger"].find(
      (r) => r.groupKey === "proj-tlayen",
    );
    expect(row?.values).toMatchObject({
      projectAlias: "#tlayen",
      totalDeployments: 3,
      prodDeployments: 2,
      verifiedCount: 2,
      rollbackCount: 0,
      activeDeployCode: "DEP-02",
      activeVersion: "v0.2.0 (a1b2c3d4)",
      healthStanding: "Verified",
      lastDeployedDate: "2026-12-27",
    });
    expect(afterVerify.projection.sandboxViolations).toEqual([]);
    expect((await engine.verifyChain()).valid).toBe(true);
  });

  it("deduplicates and merges projects, features, deployments, and notes cleanly into an already-spun-up duplicate #tlayen", async () => {
    const engine = createCellEngine("demo", new MemoryFactLogStore());
    await installApps(engine, ["projects"], ACTOR);

    // Space @demo already spun up its own local #tlayen with a custom ID ("local-demo-tlayen") and DEP-01
    await engine.dispatchIntent({
      intentId: "projects.createProject",
      effectiveDate: "2026-12-25",
      payload: {
        __eventId: "local-demo-tlayen",
        alias: "#tlayen",
        summary: "Earlier local #tlayen copy in @demo",
        stage: "building",
        runtimeTarget: "cloudflare-workers-do-sqlite",
        stewardAlias: "@demo-ops",
      },
      actor: ACTOR,
    });
    await engine.dispatchIntent({
      intentId: "projects.addFeature",
      effectiveDate: "2026-12-25",
      payload: {
        __eventId: "local-feat-1",
        projectRef: "local-demo-tlayen",
        alias: "#empty-first-kernel",
        category: "kernel",
        phaseTag: "phase-1-kernel",
        status: "in-progress",
        summary: "Empty-first kernel",
      },
      actor: ACTOR,
    });
    await engine.dispatchIntent({
      intentId: "projects.logDeployment",
      effectiveDate: "2026-12-26",
      payload: {
        __eventId: "local-dep-1",
        deployCode: "DEP-01",
        projectRef: "local-demo-tlayen",
        environment: "production",
        versionId: "0e7316f4-a09f-42ae-a2f9-1efe33d69f24",
        releaseTag: "v0.1.0-alpha.1",
        deployerAlias: "@demo-ops",
        status: "live",
        headline: "Initial rollout",
      },
      actor: ACTOR,
    });

    // Syncing upstream @tlayen intents (even with different __eventIds) merges into "local-demo-tlayen" without creating duplicates
    await engine.dispatchIntent({
      intentId: "projects.createProject",
      effectiveDate: "2026-12-27",
      payload: {
        __eventId: "proj-tlayen",
        alias: "#tlayen",
        summary: "Canonical synced #tlayen from @tlayen",
        stage: "live",
        runtimeTarget: "cloudflare-workers-do-sqlite",
        stewardAlias: "@tlayen-ops",
        linkedCell: "@tlayen",
      },
      actor: ACTOR,
    });
    await engine.dispatchIntent({
      intentId: "projects.addFeature",
      effectiveDate: "2026-12-27",
      payload: {
        __eventId: "feat-tlayen-01",
        projectRef: "#tlayen",
        alias: "#empty-first-kernel",
        category: "kernel",
        phaseTag: "phase-1-kernel",
        status: "verified",
        summary: "Empty-first kernel (verified)",
      },
      actor: ACTOR,
    });
    await engine.dispatchIntent({
      intentId: "projects.logDeployment",
      effectiveDate: "2026-12-26",
      payload: {
        __eventId: "dep-tlayen-01",
        deployCode: "DEP-01",
        projectRef: "#tlayen",
        environment: "production",
        versionId: "0e7316f4-a09f-42ae-a2f9-1efe33d69f24",
        releaseTag: "v0.1.0-alpha.1",
        deployerAlias: "@tlayen-ops",
        status: "superseded",
        headline: "Initial rollout",
      },
      actor: ACTOR,
    });
    await engine.dispatchIntent({
      intentId: "projects.logDeployment",
      effectiveDate: "2026-12-27",
      payload: {
        __eventId: "dep-tlayen-13",
        deployCode: "DEP-13",
        projectRef: "#tlayen",
        environment: "production",
        versionId: "6d0f14ac-73a4-474c-bbc1-f3a3d7fb627f",
        releaseTag: "v0.2.2",
        deployerAlias: "@tlayen-ops",
        status: "verified",
        headline: "Latest synced deployment",
      },
      actor: ACTOR,
    });
    await engine.dispatchIntent({
      intentId: "projects.addDeploymentNote",
      effectiveDate: "2026-12-27",
      payload: {
        alias: "#note-dep-13-sync",
        projectRef: "#tlayen",
        deploymentRef: "DEP-13",
        featureRef: "#empty-first-kernel",
        noteKind: "verification",
        authorAlias: "@tlayen-ops",
        summary: "Synced from @tlayen",
        body: "Merged without duplicating #tlayen.",
      },
      actor: ACTOR,
    });
    // Re-sending the exact same note handle updates in place instead of duplicating
    await engine.dispatchIntent({
      intentId: "projects.addDeploymentNote",
      effectiveDate: "2026-12-27",
      payload: {
        alias: "#note-dep-13-sync",
        projectRef: "#tlayen",
        deploymentRef: "DEP-13",
        featureRef: "#empty-first-kernel",
        noteKind: "verification",
        authorAlias: "@tlayen-ops",
        summary: "Synced & verified from @tlayen",
        body: "Idempotent note merge confirmed.",
      },
      actor: ACTOR,
    });

    const proj = engine.computeProjection();
    expect(Object.keys(proj.entities["projects.project"])).toEqual(["local-demo-tlayen"]);
    expect(proj.entities["projects.project"]["local-demo-tlayen"].data).toMatchObject({
      alias: "#tlayen",
      stage: "live",
      linkedCell: "@tlayen",
      featureCount: 1,
      shippedFeatureCount: 1,
      deploymentCount: 2,
      latestDeploymentCode: "DEP-13",
    });
    expect(Object.keys(proj.entities["projects.feature"])).toEqual(["local-feat-1"]);
    expect(proj.entities["projects.feature"]["local-feat-1"].data.status).toBe("verified");
    expect(Object.keys(proj.entities["projects.deployment"]).sort()).toEqual(["dep-tlayen-13", "local-dep-1"]);
    expect(Object.values(proj.entities["projects.note"])).toHaveLength(1);
    expect(proj.entities["projects.deployment"]["dep-tlayen-13"].data.noteCount).toBe(1);
    expect(proj.sandboxViolations).toEqual([]);
  });
});

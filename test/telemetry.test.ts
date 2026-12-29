import { describe, expect, it } from "vitest";
import { APP_PACKS, createCellEngine, installApps } from "../src/apps";
import { insightsPackage } from "../src/apps/insights";
import { MemoryFactLogStore } from "../src/kernel/storage";
import {
  parseHttpByteRange,
  sanitizeItemKind,
  sanitizeMetaObject,
  sanitizeSafeBlobMime,
  sanitizeStorageSegment,
} from "../src/runtime/app-storage";

const ACTOR = { id: "peer:steward", alias: "@steward", role: "owner" as const };

describe("Layer-6 Generic App Storage Primitives (app-storage.ts)", () => {
  it("validates storage segments and item kinds strictly (prevents path traversal)", () => {
    expect(sanitizeStorageSegment("sessions")).toBe("sessions");
    expect(sanitizeStorageSegment("rec_abc123.v1-ok")).toBe("rec_abc123.v1-ok");
    expect(sanitizeStorageSegment("../escape")).toBeNull();
    expect(sanitizeStorageSegment("has space")).toBeNull();
    expect(sanitizeStorageSegment("")).toBeNull();

    expect(sanitizeItemKind("Events")).toBe("events");
    expect(sanitizeItemKind("point:click")).toBe("point:click");
    expect(sanitizeItemKind("!!!")).toBe("item");
  });

  it("restricts blob MIME types to safe binary/media types (blocks HTML/SVG/JS stored XSS)", () => {
    expect(sanitizeSafeBlobMime("audio/webm;codecs=opus")).toBe("audio/webm;codecs=opus");
    expect(sanitizeSafeBlobMime("audio/mp4")).toBe("audio/mp4");
    expect(sanitizeSafeBlobMime("image/png")).toBe("image/png");
    expect(sanitizeSafeBlobMime("text/html")).toBe("application/octet-stream");
    expect(sanitizeSafeBlobMime("image/svg+xml")).toBe("application/octet-stream");
    expect(sanitizeSafeBlobMime("application/javascript")).toBe("application/octet-stream");
  });

  it("parses HTTP Range headers accurately for 206 streaming and sanitizes metadata", () => {
    expect(parseHttpByteRange("bytes=0-1023", 5000)).toEqual({ start: 0, end: 1023 });
    expect(parseHttpByteRange("bytes=1024-", 5000)).toEqual({ start: 1024, end: 4999 });
    expect(parseHttpByteRange("bytes=-500", 5000)).toEqual({ start: 4500, end: 4999 });
    expect(parseHttpByteRange("bytes=9999-10000", 5000)).toBeNull();
    expect(parseHttpByteRange("bytes=500-200", 5000)).toBeNull();
    expect(parseHttpByteRange("invalid", 5000)).toBeNull();

    expect(sanitizeMetaObject({ hasAudio: true, durationMs: 4200 })).toEqual({ hasAudio: true, durationMs: 4200 });
    expect(sanitizeMetaObject(["not-an-object"])).toEqual({});
  });
});

describe("Layer-5 Insights App (Heatmaps, Replays & UX Voice Feedback)", () => {
  it("honors Empty-First isolation and installs cleanly from APP_REGISTRY", async () => {
    const emptyEngine = createCellEngine("empty-insights-test", new MemoryFactLogStore());
    await expect(
      emptyEngine.dispatchIntent({
        intentId: "insights.updatePolicy",
        payload: { enabled: true },
        actor: ACTOR,
      }),
    ).rejects.toThrow();

    const engine = createCellEngine("insights-cell", new MemoryFactLogStore());
    await installApps(engine, ["insights"], ACTOR);
    const schema = engine.schema;
    expect(schema.entities["insights.finding"]).toBeDefined();
    expect(schema.entities["insights.policy"]).toBeDefined();
    expect(schema.registers["insights.uxHealthLedger"]).toBeDefined();
    expect(schema.shells["insights"]).toBeDefined();
    expect(insightsPackage.def.uiModuleUrl).toBe("/apps/insights-ui.js");

    // Verify starter pack exists and resolves cleanly
    const pack = APP_PACKS.find((p) => p.id === "insights");
    expect(pack).toBeDefined();
    expect(pack?.appIds).toContain("insights");
  });

  it("audits policy updates, logs & resolves UX findings, and folds uxHealthLedger deterministically", async () => {
    const engine = createCellEngine("ux-audit", new MemoryFactLogStore());
    await installApps(engine, ["insights"], ACTOR);

    // 1. Update recorder policy (clamps retention cap safely)
    const policyRes = await engine.dispatchIntent({
      intentId: "insights.updatePolicy",
      payload: {
        enabled: true,
        recordSite: true,
        recordWorkspace: false,
        allowUxFeedbackAudio: true,
        maxSessions: 999,
      },
      actor: ACTOR,
    });
    const policy = policyRes.projection.entities["insights.policy"]?.["insights.policy:default"];
    expect(policy?.data).toMatchObject({
      enabled: true,
      recordSite: true,
      recordWorkspace: false,
      allowUxFeedbackAudio: true,
      maxSessions: 200,
    });

    // 2. Log UX findings linked to a recorded session
    await engine.dispatchIntent({
      intentId: "insights.logFinding",
      payload: {
        __eventId: "find-1",
        alias: "#cta-hard-to-spot",
        tag: "confusing",
        pageKey: "/s/demo",
        summary: "Missed the main button above the fold",
        sessionRef: "rec_voice_001",
        timestampMs: 4200,
      },
      actor: ACTOR,
    });
    const afterTwo = await engine.dispatchIntent({
      intentId: "insights.logFinding",
      payload: {
        __eventId: "find-2",
        alias: "#mobile-menu-clip",
        tag: "bug",
        pageKey: "/s/demo",
        summary: "Footer button clips on 360px screen",
        sessionRef: "rec_voice_001",
        timestampMs: 9100,
      },
      actor: ACTOR,
    });

    const findings = Object.values(afterTwo.projection.entities["insights.finding"] || {});
    expect(findings.length).toBe(2);

    // Check deterministic ledger before resolution
    let rows = afterTwo.projection.registers["insights.uxHealthLedger"] || [];
    expect(rows.length).toBe(1);
    expect(rows[0].values).toMatchObject({
      pageKey: "/s/demo",
      openBugs: 1,
      confusingCount: 1,
      ideasCount: 0,
      resolvedCount: 0,
      totalFindings: 2,
    });

    // 3. Resolve bug finding and confirm ledger updates deterministically
    const afterResolve = await engine.dispatchIntent({
      intentId: "insights.resolveFinding",
      payload: {
        findingId: "find-2",
        status: "resolved",
        resolutionNote: "Fixed responsive padding",
      },
      actor: ACTOR,
    });

    rows = afterResolve.projection.registers["insights.uxHealthLedger"] || [];
    expect(rows[0].values).toMatchObject({
      pageKey: "/s/demo",
      openBugs: 0,
      confusingCount: 1,
      resolvedCount: 1,
      totalFindings: 2,
    });
    expect(afterResolve.projection.sandboxViolations).toEqual([]);

    // 4. Verify cryptographic SHA-256 hash chain
    const chain = await engine.verifyChain();
    expect(chain.valid).toBe(true);
    expect(chain.checked).toBe(6); // 2 installs (core + insights) + 4 insights events
  });
});

import { describe, expect, it } from "vitest";
import { APP_PACKS, APP_REGISTRY, createCellEngine } from "../src/apps";
import { createRelayEpoch } from "../src/kernel/e2ee";
import { generateHandleEncryptionKeyPair } from "../src/kernel/identity";
import {
  buildSemanticRegisterSummary,
  evaluateReactorTrigger,
  type ReactorSubscription,
} from "../src/kernel/reactors";
import { MemoryFactLogStore } from "../src/kernel/storage";
import {
  buildParquetSchemaSpec,
  exportEntityTable,
  formatEntityCsv,
} from "../src/kernel/tabular";
import { createStandaloneHost, type StandaloneCellStore } from "../src/runtime/standalone-host";
import type { Principal } from "../src/kernel/identity";

const ACTOR: Principal = { id: "did:p256:owner", alias: "@owner", role: "owner" };

function createMemStandaloneStore(): StandaloneCellStore {
  const store = new MemoryFactLogStore();
  const meta = new Map<string, string>();
  return Object.assign(store, {
    initSchema() {},
    getMeta(k: string) {
      return meta.get(k) ?? null;
    },
    setMeta(k: string, v: string) {
      meta.set(k, v);
    },
    deleteMeta(k: string) {
      meta.delete(k);
    },
    close() {},
  }) as unknown as StandaloneCellStore;
}

describe("Wave M5 Next: Reactors, Tabular/CSV/Parquet, E2EE Epoch Routes & Pack Seed Audit", () => {
  it("enforces maxAgentHops loop halting and self-loop protection in Stigmergic AI reactors", async () => {
    const sub: ReactorSubscription = {
      id: "r1",
      agentId: "agent:triage",
      triggerIntents: ["collab.createNote"],
      outputIntentId: "activity.createTask",
      maxAgentHops: 2,
    };
    const store = new MemoryFactLogStore();
    const engine = createCellEngine("rx-cell", store);
    await engine.dispatchIntent({ intentId: "kernel.installApp", payload: { appId: "collab" }, actor: ACTOR });
    const created = await engine.dispatchIntent({
      intentId: "collab.createNote",
      payload: { alias: "@note", tag: "guide", content: "Hello" },
      actor: ACTOR,
    });

    const d1 = evaluateReactorTrigger(sub, created.event);
    expect(d1.shouldFire).toBe(true);
    expect(d1.nextCausality?.hopDepth).toBe(1);

    // Self-loop blocked
    const selfEv = { ...created.event, causality: { correlationId: "c1", parentEventId: created.event.id, hopDepth: 1, agentId: "agent:triage" } };
    expect(evaluateReactorTrigger(sub, selfEv)).toEqual({ shouldFire: false, reason: "self_loop_prevented" });

    // maxAgentHops exceeded blocked
    const deepEv = { ...created.event, causality: { correlationId: "c1", parentEventId: created.event.id, hopDepth: 2, agentId: "agent:other" } };
    expect(evaluateReactorTrigger(sub, deepEv)).toEqual({ shouldFire: false, reason: "max_agent_hops_exceeded" });

    const summary = buildSemanticRegisterSummary("rx-cell", engine.computeProjection(), engine.schema, {
      generatedAt: "2026-12-30T00:00:00.000Z",
    });
    expect(summary.entityCounts["collab.note"]).toBe(1);
    expect(summary.compactText).toContain("Cell @rx-cell");
  });

  it("derives typed Parquet/Arrow schemas and properly escaped CSV exports", async () => {
    const store = new MemoryFactLogStore();
    const engine = createCellEngine("tab-cell", store);
    await engine.dispatchIntent({ intentId: "kernel.installApp", payload: { appId: "collab" }, actor: ACTOR });
    await engine.dispatchIntent({
      intentId: "collab.createNote",
      payload: { alias: "@csv", tag: "guide", content: 'Value with, comma and "quotes"' },
      actor: ACTOR,
    });
    const proj = engine.computeProjection();
    const schemas = buildParquetSchemaSpec(engine.schema);
    expect(schemas["collab.note"]).toBeTruthy();
    expect(schemas["collab.note"].columns.some((c) => c.name === "_id" && !c.nullable)).toBe(true);

    const table = exportEntityTable("collab.note", proj, engine.schema);
    expect(table.rows.length).toBe(1);
    const csv = formatEntityCsv(table);
    expect(csv).toContain('"Value with, comma and ""quotes"""');
  });

  it("audits APP_PACKS to confirm every pack's direct seed intents belong strictly to pack apps or their dependencies", () => {
    for (const pack of APP_PACKS) {
      const allowedAppIds = new Set<string>(pack.appIds);
      for (const appId of pack.appIds) {
        const pkg = APP_REGISTRY.get(appId);
        for (const dep of pkg?.def.dependencies ?? []) allowedAppIds.add(dep);
      }
      for (const appId of pack.appIds) {
        const pkg = APP_REGISTRY.get(appId);
        for (const seed of pkg?.seedIntents ?? []) {
          const prefix = seed.intentId.split(".")[0];
          expect(
            allowedAppIds.has(prefix) || prefix === "kernel",
            `Pack "${pack.id}" app "${appId}" seeds unexpected intent "${seed.intentId}"`,
          ).toBe(true);
        }
      }
    }
  });

  it("stores and serves encrypted blind-relay E2EE epochs via StandaloneHost REST routes", async () => {
    const stores = new Map<string, StandaloneCellStore>();
    const host = createStandaloneHost({
      createStore: (cellId: string) => {
        const s = createMemStandaloneStore();
        stores.set(cellId, s);
        return s;
      },
      deleteStore: (cellId: string) => {
        stores.delete(cellId);
      },
      readBaseHtml: async () => "<!doctype html><html><body></body></html>",
      cellExists: () => true,
    });

    const alice = await generateHandleEncryptionKeyPair(true);
    const ep1 = await createRelayEpoch({ epochNumber: 1, recipientEncPubKeys: [alice.encPubKeyToken] });

    const postRes = await host.handleRequest(
      new Request("http://127.0.0.1:8787/api/cells/vault/e2ee/epochs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ epoch: ep1.epoch, makeActive: true }),
      }),
    );
    expect(postRes.status).toBe(200);
    const postJson = (await postRes.json()) as { ok: boolean; activeEpochId: string };
    expect(postJson.ok).toBe(true);
    expect(postJson.activeEpochId).toBe(ep1.epoch.epochId);

    const getRes = await host.handleRequest(
      new Request("http://127.0.0.1:8787/api/cells/vault/e2ee/epochs"),
    );
    expect(getRes.status).toBe(200);
    const getJson = (await getRes.json()) as { ok: boolean; activeEpochId: string; epochCount: number };
    expect(getJson.ok).toBe(true);
    expect(getJson.activeEpochId).toBe(ep1.epoch.epochId);
    expect(getJson.epochCount).toBe(1);
    host.closeAll();
  });
});

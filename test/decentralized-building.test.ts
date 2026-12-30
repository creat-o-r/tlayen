import { describe, expect, it } from "vitest";
import {
  EXTERNAL_APP_MANIFEST_FORMAT,
  buildSandboxFramePolicy,
  parseAppRef,
  sha256HexBytes,
  validateExternalAppManifest,
  verifyAppBundleIntegrity,
} from "../src/kernel/app-registry";
import { CellEngine } from "../src/kernel/engine";
import { AppRegistry, type AppPackage } from "../src/kernel/registry";
import { createCellEngine } from "../src/apps";
import { MemoryFactLogStore } from "../src/kernel/storage";
import { defineApp } from "../src/kernel/ir";
import type { Principal } from "../src/kernel/identity";

const ACTOR: Principal = { id: "did:p256:builder", alias: "@builder", role: "owner" };

async function loadJsModule<T>(specifier: string): Promise<T> {
  return (await import(/* @vite-ignore */ specifier)) as T;
}

describe("Decentralized Building & Contributions (P0/P1 Batch)", () => {
  it("parses content-addressed app references and verifies SHA-256 bundle integrity", async () => {
    const bundle = 'export function mountUi(scope) { return scope; }';
    const digest = await sha256HexBytes(new TextEncoder().encode(bundle));
    const parsed = parseAppRef(`community.ledger@1.2.3#sha256:${digest}`);
    expect(parsed).toEqual({
      appId: "community.ledger",
      version: "1.2.3",
      sha256: digest,
      canonical: `community.ledger@1.2.3#sha256:${digest}`,
    });
    expect(parseAppRef("bad ref")).toBeNull();

    const ok = await verifyAppBundleIntegrity(bundle, `sha256:${digest}`);
    expect(ok.valid).toBe(true);
    const bad = await verifyAppBundleIntegrity(`${bundle} // tampered`, `sha256:${digest}`);
    expect(bad.valid).toBe(false);
    expect(bad.reason).toContain("mismatch");
  });

  it("validates ExternalAppManifest and builds safe sandbox policies without allow-same-origin", async () => {
    const digest = await sha256HexBytes(new TextEncoder().encode("bundle"));
    const invalid = validateExternalAppManifest({
      format: EXTERNAL_APP_MANIFEST_FORMAT,
      appId: "personal.tracker",
      version: "0.1.0",
      label: "Tracker",
      integrity: `sha256:${digest}`,
      sandboxMode: "iframe-sandbox",
      capabilities: ["write:intent"],
    });
    expect(invalid.valid).toBe(false);

    const valid = validateExternalAppManifest({
      format: EXTERNAL_APP_MANIFEST_FORMAT,
      appId: "community.notes",
      version: "1.0.0",
      label: "Community Notes",
      integrity: `sha256:${digest}`,
      entryUrl: "https://apps.example.org/notes.html",
      sandboxMode: "iframe-sandbox",
      capabilities: ["read:projection", "write:intent", "ui:toast"],
      allowedIntents: ["notes.add", "notes.delete"],
      allowedEntities: ["notes.item"],
    });
    expect(valid.valid).toBe(true);
    if (!valid.valid) return;

    const policy = buildSandboxFramePolicy(
      valid.manifest,
      ["read:projection", "write:intent"],
      ["notes.add"],
      ["notes.item"],
    );
    expect(policy.sandboxAttr).toBe("allow-scripts");
    expect(policy.sandboxAttr).not.toContain("allow-same-origin");
    expect(policy.allowedCapabilities).toEqual(["read:projection", "write:intent"]);
    expect(policy.allowedIntents).toEqual(["notes.add"]);
  });

  it("enforces capability scoping and nonce matching in public/core/sandbox-bridge.js", async () => {
    const mod = await loadJsModule<{
      SANDBOX_PROTOCOL: string;
      createSandboxMessageHandler: (opts: unknown) => (event: unknown) => Promise<{ handled: boolean }>;
    }>("../public/core/sandbox-bridge.js");
    const replies: Array<Record<string, unknown>> = [];
    const dispatched: string[] = [];
    const fakeSource = { id: "iframe-1" };

    const handle = mod.createSandboxMessageHandler({
      nonce: "nonce-123",
      expectedSource: fakeSource,
      policy: {
        appRef: "ext.demo@1.0.0",
        allowedCapabilities: ["read:projection", "write:intent"],
        allowedIntents: ["demo.ping"],
        allowedEntities: ["demo.item"],
      },
      handlers: {
        getProjection: async () => ({
          entities: { "demo.item": { a: { id: "a" } }, "secret.item": { s: { id: "s" } } },
          registers: { "demo.reg": [] },
        }),
        dispatchIntent: async (intentId: string) => {
          dispatched.push(intentId);
          return { ok: true };
        },
      },
      reply: (msg: Record<string, unknown>) => replies.push(msg),
    });

    const ignored1 = await handle({ source: { id: "evil" }, data: { protocol: mod.SANDBOX_PROTOCOL, nonce: "nonce-123", reqId: 1, method: "hello" } });
    expect(ignored1.handled).toBe(false);
    const ignored2 = await handle({ source: fakeSource, data: { protocol: mod.SANDBOX_PROTOCOL, nonce: "wrong", reqId: 2, method: "hello" } });
    expect(ignored2.handled).toBe(false);

    await handle({ source: fakeSource, data: { protocol: mod.SANDBOX_PROTOCOL, nonce: "nonce-123", reqId: 3, method: "getProjection" } });
    expect(replies[0]?.ok).toBe(true);
    expect((replies[0]?.projection as { entities: Record<string, unknown>; registers: Record<string, unknown> }).entities).toEqual({
      "demo.item": { a: { id: "a" } },
    });
    expect((replies[0]?.projection as { registers: Record<string, unknown> }).registers).toEqual({});

    await handle({ source: fakeSource, data: { protocol: mod.SANDBOX_PROTOCOL, nonce: "nonce-123", reqId: 4, method: "dispatchIntent", params: { intentId: "demo.ping" } } });
    await handle({ source: fakeSource, data: { protocol: mod.SANDBOX_PROTOCOL, nonce: "nonce-123", reqId: 5, method: "dispatchIntent", params: { intentId: "demo.drop" } } });
    expect(dispatched).toEqual(["demo.ping"]);
    expect(replies[1]?.ok).toBe(true);
    expect(replies[2]?.ok).toBe(false);
  });

  it("wires kernel.mergeBranch with 2-parent DAG verification and CRDT vs causal branch reconciliation", async () => {
    const crdtAppDef = defineApp({
      id: "wiki",
      label: "Wiki",
      version: "1.0.0",
      description: "CRDT wiki test app",
      entities: [
        {
          id: "wiki.page",
          label: "Page",
          pluralLabel: "Pages",
          description: "Collaborative CRDT page",
          traits: [],
          titleField: "title",
          consistency: "crdt",
          fields: [{ name: "title", label: "Title", type: "string", required: true }],
        },
        {
          id: "wiki.ledger",
          label: "Ledger",
          pluralLabel: "Ledgers",
          description: "Strict causal ledger entry",
          traits: [],
          titleField: "label",
          consistency: "causal",
          fields: [{ name: "label", label: "Label", type: "string", required: true }],
        },
      ],
      intents: [
        {
          id: "wiki.editPage",
          label: "Edit Page",
          description: "Create or update a CRDT wiki page.",
          category: "entity",
          targetEntityId: "wiki.page",
          fields: [
            { name: "id", label: "ID", type: "string", required: true },
            { name: "title", label: "Title", type: "string", required: true },
          ],
        },
        {
          id: "wiki.postLedger",
          label: "Post Ledger",
          description: "Post a causal ledger record.",
          category: "entity",
          targetEntityId: "wiki.ledger",
          fields: [
            { name: "id", label: "ID", type: "string", required: true },
            { name: "label", label: "Label", type: "string", required: true },
          ],
        },
      ],
    });
    const crdtPkg: AppPackage = {
      def: crdtAppDef,
      handler: {
        appId: "wiki",
        applyEvent(event, ctx) {
          if (event.intentId === "wiki.editPage") {
            ctx.upsertEntity("wiki.page", String(event.payload.id), { title: event.payload.title }, event);
          } else if (event.intentId === "wiki.postLedger") {
            ctx.upsertEntity("wiki.ledger", String(event.payload.id), { label: event.payload.label }, event);
          }
        },
      },
    };
    const registry = new AppRegistry();
    registry.register(crdtPkg);

    const localStore = new MemoryFactLogStore();
    const remoteStore = new MemoryFactLogStore();
    const local = new CellEngine("cell-dag", localStore, registry);
    const remote = new CellEngine("cell-dag", remoteStore, registry);

    await local.dispatchIntent({ intentId: "kernel.installApp", payload: { appId: "wiki" }, actor: ACTOR });
    await remote.dispatchIntent({ intentId: "kernel.installApp", payload: { appId: "wiki" }, actor: ACTOR });

    const localEv = await local.dispatchIntent({
      intentId: "wiki.editPage",
      payload: { id: "p1", title: "Local Title" },
      actor: ACTOR,
    });
    const remoteEv = await remote.dispatchIntent({
      intentId: "wiki.editPage",
      payload: { id: "p1", title: "Remote Title" },
      actor: ACTOR,
    });

    const merged = await local.reconcileAndMergeBranch({
      remoteEvents: remoteStore.getAllEvents(),
      actor: ACTOR,
      hlc: "000000000000100:000001:peer-a",
    });
    expect(merged.conflicts).toEqual([]);
    expect(merged.merged).toBe(true);
    expect(merged.event?.parents).toContain(localEv.event.hash);
    expect(merged.event?.parents).toContain(remoteEv.event.hash);

    // verifyChain requires referenced parent hashes to exist in the same store
    const selfEngine = new CellEngine("cell-dag-valid", new MemoryFactLogStore(), registry);
    await selfEngine.dispatchIntent({ intentId: "kernel.installApp", payload: { appId: "wiki" }, actor: ACTOR });
    const base = await selfEngine.dispatchIntent({
      intentId: "wiki.editPage",
      payload: { id: "p1", title: "v1" },
      actor: ACTOR,
    });
    await selfEngine.dispatchIntent({
      intentId: "wiki.editPage",
      payload: { id: "p1", title: "v2" },
      actor: ACTOR,
    });
    const anchored = await selfEngine.dispatchIntent({
      intentId: "kernel.mergeBranch",
      payload: { remoteHead: base.event.hash, mergedKeys: "wiki.page::p1" },
      actor: ACTOR,
    });
    expect(anchored.event.parents.length).toBe(2);
    expect((await selfEngine.verifyChain()).valid).toBe(true);

    // Causal entity conflict must be quarantined instead of auto-merged
    await local.dispatchIntent({ intentId: "wiki.postLedger", payload: { id: "l1", label: "A" }, actor: ACTOR });
    await remote.dispatchIntent({ intentId: "wiki.postLedger", payload: { id: "l1", label: "B" }, actor: ACTOR });
    const conflictResult = await local.reconcileAndMergeBranch({
      remoteEvents: remoteStore.getAllEvents(),
      actor: ACTOR,
    });
    expect(conflictResult.merged).toBe(false);
    expect(conflictResult.conflicts.length).toBe(1);
    expect(conflictResult.conflicts[0].targetEntityId).toBe("wiki.ledger");
  });

  it("verifies frames and rejects tampering inside public/core/replica-worker.js", async () => {
    const worker = await loadJsModule<{
      verifyIncomingEventFrame: (ev: unknown) => Promise<{ valid: boolean; reason?: string }>;
      computeSyncPlan: (local: unknown[], remote: unknown[]) => { mode: string };
    }>("../public/core/replica-worker.js");
    const engine = createCellEngine("cell-rep", new MemoryFactLogStore());
    const res = await engine.dispatchIntent({
      intentId: "kernel.configureUi",
      payload: { brandLabel: "@verified" },
      actor: ACTOR,
    });
    const good = await worker.verifyIncomingEventFrame(res.event);
    expect(good.valid).toBe(true);

    const tampered = await worker.verifyIncomingEventFrame({
      ...res.event,
      payload: { brandLabel: "@evil" },
    });
    expect(tampered.valid).toBe(false);
    expect(tampered.reason).toContain("digest");

    const plan = worker.computeSyncPlan([res.event], [
      { ...res.event, hash: "0".repeat(64) },
    ]);
    expect(plan.mode).toBe("diverged");
  });
});

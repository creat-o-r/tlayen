import { describe, expect, it } from "vitest";
import { createCellEngine, installApps } from "../src/apps";
import { CausalConflictError, IntentValidationError, MAX_AGENT_HOP_DEPTH, defineAppHandler } from "../src/kernel/engine";
import { defineApp, defineEntity, defineIntent } from "../src/kernel/ir";
import { handleCellMcpJsonRpc } from "../src/kernel/mcp";
import { defineAppPackage } from "../src/kernel/registry";
import { MemoryFactLogStore } from "../src/kernel/storage";

const ACTOR = { id: "peer:alice", alias: "@alice", role: "owner" as const };

describe("Continuous LLM-Runtime Synchronicity: expectedSeq, causality, dryRun & live push MCP", () => {
  it("enforces optimistic expectedSeq & expectedHeadHash with missedEvents delta while letting idempotent retries pass", async () => {
    const store = new MemoryFactLogStore();
    const engine = createCellEngine("sync-optimistic", store);

    const installRes = await engine.dispatchIntent({
      intentId: "kernel.installApp",
      payload: { appId: "core", autoInstallDeps: true },
      actor: ACTOR,
    });
    const seq1 = installRes.event.seq;
    const hash1 = installRes.event.hash;

    const firstContact = await engine.dispatchIntent({
      intentId: "core.createContact",
      idempotencyKey: "contact-alpha-1",
      expectedSeq: seq1,
      expectedHeadHash: hash1,
      payload: { alias: "@alpha", type: "peer" },
      actor: ACTOR,
    });
    expect(firstContact.event.seq).toBe(seq1 + 1);

    // Retry with same idempotencyKey + original expectedSeq succeeds as deduplicated (no conflict)
    const retry = await engine.dispatchIntent({
      intentId: "core.createContact",
      idempotencyKey: "contact-alpha-1",
      expectedSeq: seq1,
      expectedHeadHash: hash1,
      payload: { alias: "@alpha", type: "peer" },
      actor: ACTOR,
    });
    expect(retry.deduplicated).toBe(true);
    expect(retry.event.id).toBe(firstContact.event.id);

    // Stale expectedSeq without matching idempotencyKey throws CausalConflictError with missedEvents delta
    let caught: unknown;
    try {
      await engine.dispatchIntent({
        intentId: "core.createContact",
        expectedSeq: seq1,
        payload: { alias: "@beta", type: "peer" },
        actor: ACTOR,
      });
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(CausalConflictError);
    const conflict = caught as CausalConflictError;
    expect(conflict.currentSeq).toBe(firstContact.event.seq);
    expect(conflict.currentHeadHash).toBe(firstContact.event.hash);
    expect(conflict.missedEvents.map((e) => e.id)).toEqual([firstContact.event.id]);

    // Stale expectedHeadHash also throws CausalConflictError
    await expect(
      engine.dispatchIntent({
        intentId: "core.createContact",
        expectedHeadHash: "deadbeef",
        payload: { alias: "@beta", type: "peer" },
        actor: ACTOR,
      }),
    ).rejects.toBeInstanceOf(CausalConflictError);
  });

  it("tracks causal lineage, auto-increments hopDepth, enforces MAX_AGENT_HOP_DEPTH, and hash-protects causality", async () => {
    const store = new MemoryFactLogStore();
    const engine = createCellEngine("sync-causality", store);
    await installApps(engine, ["core", "activity"], ACTOR);

    const root = await engine.dispatchIntent({
      intentId: "core.createContact",
      payload: { alias: "@root", type: "peer" },
      causality: { correlationId: "flow-1", hopDepth: 0, agentId: "agent-a" },
      actor: ACTOR,
    });
    expect(root.event.causality).toEqual({
      correlationId: "flow-1",
      hopDepth: 0,
      agentId: "agent-a",
    });

    // Child event referencing parentEventId automatically derives hopDepth = parent + 1
    const child = await engine.dispatchIntent({
      intentId: "activity.schedule",
      payload: {
        targetEntityId: "core.contact",
        targetRecordId: root.event.id,
        activityType: "todo",
        priority: "normal",
        assigneeAlias: "@alice",
        summary: "Follow up on @root",
        dueDate: "2027-01-10",
      },
      causality: { correlationId: "flow-1", parentEventId: root.event.id, agentId: "agent-b" },
      actor: ACTOR,
    });
    expect(child.event.causality?.hopDepth).toBe(1);
    expect(child.event.causality?.parentEventId).toBe(root.event.id);

    // Non-monotonic hopDepth <= parent.hopDepth is rejected
    await expect(
      engine.dispatchIntent({
        intentId: "core.createContact",
        payload: { alias: "@bad-hop", type: "peer" },
        causality: { parentEventId: child.event.id, hopDepth: 1 },
        actor: ACTOR,
      }),
    ).rejects.toBeInstanceOf(IntentValidationError);

    // Unknown parentEventId is rejected
    await expect(
      engine.dispatchIntent({
        intentId: "core.createContact",
        payload: { alias: "@orphan", type: "peer" },
        causality: { parentEventId: "does-not-exist" },
        actor: ACTOR,
      }),
    ).rejects.toBeInstanceOf(IntentValidationError);

    // Exceeding MAX_AGENT_HOP_DEPTH is rejected
    await expect(
      engine.dispatchIntent({
        intentId: "core.createContact",
        payload: { alias: "@loop", type: "peer" },
        causality: { hopDepth: MAX_AGENT_HOP_DEPTH + 1, agentId: "runaway" },
        actor: ACTOR,
      }),
    ).rejects.toBeInstanceOf(IntentValidationError);

    expect((await engine.verifyChain()).valid).toBe(true);

    // Tampering with causality breaks the SHA-256 chain verification
    const all = store.getAllEvents();
    const childEv = all.find((e) => e.id === child.event.id)!;
    // @ts-expect-error -- verify hash-chain catches causality tampering
    store.events[childEv.seq - 1] = {
      ...childEv,
      causality: { ...childEv.causality, hopDepth: 0 },
    };
    expect((await engine.verifyChain()).valid).toBe(false);
  });

  it("simulates multi-step intent batches and ephemeral AppPackages via dryRun without mutating live Cell state", async () => {
    const store = new MemoryFactLogStore();
    const engine = createCellEngine("sync-dryrun", store);
    await installApps(engine, ["core", "inventory"], ACTOR);
    const beforeSeq = store.getLastEvent()!.seq;
    const beforeHash = store.getLastEvent()!.hash;

    const noteApp = defineApp({
      id: "shadow.check",
      version: "0.1.0",
      label: "Shadow Check",
      description: "Ephemeral dry-run app package.",
      entities: [
        defineEntity({
          id: "shadow.item",
          label: "Item",
          pluralLabel: "Items",
          description: "Shadow item.",
          titleField: "alias",
          traits: [],
          fields: [{ name: "alias", label: "Alias", type: "string", required: true }],
        }),
      ],
      intents: [
        defineIntent({
          id: "shadow.add",
          label: "Add Item",
          description: "Adds a shadow item.",
          category: "entity",
          targetEntityId: "shadow.item",
          fields: [{ name: "alias", label: "Alias", type: "string", required: true }],
        }),
      ],
    });
    const notePkg = defineAppPackage({
      def: noteApp,
      handler: defineAppHandler(noteApp, {
        appId: "shadow.check",
        applyEvent(event, ctx) {
          if (event.intentId === "shadow.add") {
            ctx.upsertEntity("shadow.item", event.id, event.payload, event);
          }
        },
      }),
    });

    const sim = await engine.simulateIntents({
      ephemeralPackages: [notePkg],
      intents: [
        { intentId: "kernel.installApp", payload: { appId: "shadow.check" }, actor: ACTOR },
        { intentId: "shadow.add", payload: { alias: "@preview" }, actor: ACTOR },
        {
          intentId: "inventory.createProduct",
          payload: {
            alias: "#widget",
            sku: "SKU-1",
            category: "hardware",
            unit: "unit",
            listPrice: 19.5,
          },
          actor: ACTOR,
        },
        {
          intentId: "inventory.receiveGoods",
          payload: {
            productId: "#widget",
            warehouse: "Main",
            quantity: 5,
            unitCost: 10,
            effectiveDate: "2027-01-05",
          },
          actor: ACTOR,
        },
      ],
    });

    expect(sim.ok).toBe(true);
    expect(sim.dryRun).toBe(true);
    expect(sim.baseSeq).toBe(beforeSeq);
    expect(sim.finalSeq).toBe(beforeSeq + 4);
    expect(sim.entityDiffs?.some((d) => d.entityId === "shadow.item" && d.addedIds.length === 1)).toBe(true);
    expect(sim.entityDiffs?.some((d) => d.entityId === "inventory.product" && d.addedIds.length === 1)).toBe(true);
    expect(sim.registerDiffs?.some((d) => d.registerId === "inventory.stockLedger" && d.afterCount === 1)).toBe(true);

    // Live store must be completely untouched
    expect(store.getLastEvent()!.seq).toBe(beforeSeq);
    expect(store.getLastEvent()!.hash).toBe(beforeHash);
    expect(engine.getInstalledAppIds()).toEqual(["core", "inventory"]);
  });

  it("serves Streamable MCP JSON-RPC (initialize, tools/list, tools/call, dry-run, resources/read) with capability enforcement", async () => {
    const store = new MemoryFactLogStore();
    const engine = createCellEngine("sync-mcp", store);
    await installApps(engine, ["core"], ACTOR);

    const init = await handleCellMcpJsonRpc(
      engine,
      { jsonrpc: "2.0", id: 1, method: "initialize" },
      { scopes: ["read"], actor: ACTOR },
    );
    expect((init?.result as { capabilities: { tools: { listChanged: boolean } } }).capabilities.tools.listChanged).toBe(true);

    // Read-only caller only sees read tools (Visibility = Authority)
    const readOnlyList = await handleCellMcpJsonRpc(
      engine,
      { jsonrpc: "2.0", id: 2, method: "tools/list" },
      { scopes: ["read"], actor: ACTOR },
    );
    const readOnlyToolNames = ((readOnlyList?.result as { tools: Array<{ name: string }> }).tools).map((t) => t.name);
    expect(readOnlyToolNames).toEqual(["cell_get_state", "cell_dry_run"]);

    // Write caller sees permitted write tools
    const writeList = await handleCellMcpJsonRpc(
      engine,
      { jsonrpc: "2.0", id: 20, method: "tools/list" },
      { scopes: ["read", "write"], actor: ACTOR },
    );
    const toolNames = ((writeList?.result as { tools: Array<{ name: string }> }).tools).map((t) => t.name);
    expect(toolNames).toContain("cell_get_state");
    expect(toolNames).toContain("cell_dry_run");
    expect(toolNames).toContain("core_createContact");

    // Read-only caller cannot dispatch write intent
    const denied = await handleCellMcpJsonRpc(
      engine,
      { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "core_createContact", arguments: { alias: "@nope", type: "peer" } } },
      { scopes: ["read"], actor: ACTOR },
    );
    expect((denied?.result as { isError: boolean }).isError).toBe(true);

    // Allowed write caller can dry-run and then commit with _expectedSeq
    const stateRes = await handleCellMcpJsonRpc(
      engine,
      { jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "cell_get_state", arguments: {} } },
      { scopes: ["read"], actor: ACTOR },
    );
    const currentSeq = ((stateRes?.result as { structuredContent: { lastSeq: number } }).structuredContent).lastSeq;

    const dry = await handleCellMcpJsonRpc(
      engine,
      {
        jsonrpc: "2.0",
        id: 5,
        method: "tools/call",
        params: {
          name: "core_createContact",
          arguments: { alias: "@mcp-peer", type: "peer", _dryRun: true, _expectedSeq: currentSeq },
        },
      },
      { scopes: ["read", "write"], allowedIntents: ["core.createContact"], actor: ACTOR },
    );
    expect((dry?.result as { isError: boolean; structuredContent: { dryRun: boolean } }).isError).toBe(false);
    expect((dry?.result as { structuredContent: { dryRun: boolean } }).structuredContent.dryRun).toBe(true);
    expect(store.getLastEvent()!.seq).toBe(currentSeq);

    const committed = await handleCellMcpJsonRpc(
      engine,
      {
        jsonrpc: "2.0",
        id: 6,
        method: "tools/call",
        params: {
          name: "core_createContact",
          arguments: { alias: "@mcp-peer", type: "peer", _expectedSeq: currentSeq },
        },
      },
      { scopes: ["read", "write"], allowedIntents: ["core.createContact"], actor: ACTOR },
    );
    expect((committed?.result as { isError: boolean }).isError).toBe(false);

    // Stale _expectedSeq returns conflict error
    const stale = await handleCellMcpJsonRpc(
      engine,
      {
        jsonrpc: "2.0",
        id: 7,
        method: "tools/call",
        params: {
          name: "core_createContact",
          arguments: { alias: "@stale", type: "peer", _expectedSeq: currentSeq },
        },
      },
      { scopes: ["read", "write"], allowedIntents: ["core.createContact"], actor: ACTOR },
    );
    expect((stale?.result as { isError: boolean; structuredContent: { conflict: boolean } }).structuredContent.conflict).toBe(true);

    const readSummary = await handleCellMcpJsonRpc(
      engine,
      { jsonrpc: "2.0", id: 8, method: "resources/read", params: { uri: "cell://sync-mcp/state/summary" } },
      { scopes: ["read"], actor: ACTOR },
    );
    const parsedSummary = JSON.parse(
      ((readSummary?.result as { contents: Array<{ text: string }> }).contents)[0].text,
    ) as { entityCounts: Record<string, number> };
    expect(parsedSummary.entityCounts["core.contact"]).toBe(1);
  });
});

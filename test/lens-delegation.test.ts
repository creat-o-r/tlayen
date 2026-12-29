import { describe, expect, it } from "vitest";
import { createCellEngine, installApps } from "../src/apps";
import {
  attenuateSignedCapabilityGrant,
  evaluateAccess,
  extractCapabilityGrantChainJtis,
  generateRawAccessToken,
  hashAccessToken,
  mintSignedCapabilityGrant,
  verifySignedCapabilityGrant,
} from "../src/kernel/access";
import { generateHandleSigningKeyPair } from "../src/kernel/identity";
import { projectCellThroughLens } from "../src/kernel/lens";
import { handleCellMcpJsonRpc } from "../src/kernel/mcp";
import { MemoryFactLogStore } from "../src/kernel/storage";

const OWNER = { id: "peer:owner", alias: "@owner", role: "owner" as const };

describe("P0 Fixes, Scope Lenses & Multi-Hop did:p256 scgrant_ Delegation", () => {
  it("enforces allowedIntents even when caller holds admin scope (token and scgrant_)", async () => {
    const ownerKeys = await generateHandleSigningKeyPair(true);
    const rawTok = generateRawAccessToken();
    const tokHash = await hashAccessToken(rawTok);
    const tokens = [
      {
        id: "tok_admin_ui",
        label: "ui-only-admin",
        tokenHash: tokHash,
        scopes: ["read", "write", "admin"] as ("read" | "write" | "admin")[],
        allowedIntents: ["kernel.configureUi"],
        createdAt: new Date().toISOString(),
        createdBy: "@owner",
        revokedAt: null,
      },
    ];

    const allowUi = await evaluateAccess({
      accessMode: "token-required",
      requiredScope: "admin",
      intentId: "kernel.configureUi",
      rawToken: rawTok,
      tokens,
      cellId: "demo",
    });
    expect(allowUi.ok).toBe(true);

    const denyUninstall = await evaluateAccess({
      accessMode: "token-required",
      requiredScope: "admin",
      intentId: "kernel.uninstallApp",
      rawToken: rawTok,
      tokens,
      cellId: "demo",
    });
    expect(denyUninstall.ok).toBe(false);
    expect(denyUninstall.status).toBe(403);

    const denyDomain = await evaluateAccess({
      accessMode: "token-required",
      requiredScope: "write",
      intentId: "core.createContact",
      rawToken: rawTok,
      tokens,
      cellId: "demo",
    });
    expect(denyDomain.ok).toBe(false);
    expect(denyDomain.status).toBe(403);

    const grant = await mintSignedCapabilityGrant(ownerKeys.privateKey, {
      cellId: "demo",
      issPubKey: ownerKeys.pubKeyToken,
      issAlias: "@owner",
      sub: "@ui-agent",
      scopes: ["read", "write", "admin"],
      allowedIntents: ["kernel.configureUi"],
    });
    const grantDeny = await evaluateAccess({
      accessMode: "token-required",
      requiredScope: "admin",
      intentId: "kernel.uninstallApp",
      rawToken: grant,
      tokens: [],
      cellId: "demo",
      trustedIssuerPubKeys: [ownerKeys.pubKeyToken],
    });
    expect(grantDeny.ok).toBe(false);
    expect(grantDeny.status).toBe(403);
  });

  it("persists and hash-verifies causality on kernel lifecycle intents (installApp, configureUi, uninstallApp)", async () => {
    const store = new MemoryFactLogStore();
    const engine = createCellEngine("kernel-causality", store);

    const inst = await engine.dispatchIntent({
      intentId: "kernel.installApp",
      payload: { appId: "core", autoInstallDeps: true },
      causality: { correlationId: "boot-1", hopDepth: 0, agentId: "orchestrator" },
      actor: OWNER,
    });
    expect(inst.event.causality).toEqual({
      correlationId: "boot-1",
      hopDepth: 0,
      agentId: "orchestrator",
    });

    const cfg = await engine.dispatchIntent({
      intentId: "kernel.configureUi",
      payload: { brandLabel: "@demo-hub" },
      causality: { correlationId: "boot-1", parentEventId: inst.event.id, agentId: "stylist" },
      actor: OWNER,
    });
    expect(cfg.event.causality?.parentEventId).toBe(inst.event.id);
    expect(cfg.event.causality?.hopDepth).toBe(1);

    const uninst = await engine.dispatchIntent({
      intentId: "kernel.uninstallApp",
      payload: { appId: "core" },
      causality: { correlationId: "boot-1", parentEventId: cfg.event.id, agentId: "cleanup" },
      actor: OWNER,
    });
    expect(uninst.event.causality?.hopDepth).toBe(2);
    expect((await engine.verifyChain()).valid).toBe(true);
  });

  it("verifies multi-hop offline did:p256 scgrant_ delegation with monotonic Scope Lens attenuation and ancestor revocation", async () => {
    const owner = await generateHandleSigningKeyPair(true);
    const agentA = await generateHandleSigningKeyPair(true);
    const agentB = await generateHandleSigningKeyPair(true);

    // Root grant: Owner -> Agent A (broad inventory + core access, maxHops 3)
    const rootGrant = await mintSignedCapabilityGrant(owner.privateKey, {
      jti: "grt_root",
      cellId: "ops",
      issPubKey: owner.pubKeyToken,
      issAlias: "@owner",
      sub: "@agent-a",
      subPubKey: agentA.pubKeyToken,
      scopes: ["read", "write"],
      allowedIntents: ["inventory.*", "core.*"],
      lens: {
        origin: "ring:owner",
        entities: ["inventory.*", "core.*"],
        registers: ["inventory.*"],
        maxHops: 3,
      },
    });

    // Hop 1: Agent A -> Agent B (narrows to inventory.receiveGoods + maxHops 1, attempts to widen to admin/invoicing)
    const hop1Grant = await attenuateSignedCapabilityGrant(rootGrant, agentA.privateKey, {
      jti: "grt_hop1",
      sub: "@agent-b",
      subPubKey: agentB.pubKeyToken,
      scopes: ["read", "write", "admin"], // admin must be dropped by intersection
      allowedIntents: ["inventory.receiveGoods", "invoicing.*"], // invoicing must be dropped
      lens: {
        origin: "ring:agent-a",
        entities: ["inventory.product", "invoicing.invoice"],
        maxHops: 1,
      },
    });

    expect(extractCapabilityGrantChainJtis(hop1Grant)).toEqual(["grt_root", "grt_hop1"]);

    const verified = await verifySignedCapabilityGrant(hop1Grant, {
      cellId: "ops",
      trustedIssuerPubKeys: [owner.pubKeyToken],
    });
    expect(verified.ok).toBe(true);
    expect(verified.claims?.sub).toBe("@agent-b");
    expect(verified.claims?.scopes).toEqual(["read", "write"]);
    expect(verified.claims?.allowedIntents).toEqual(["inventory.receiveGoods"]);
    expect(verified.claims?.lens?.entities).toEqual(["inventory.product"]);
    expect(verified.claims?.lens?.maxHops).toBe(1);

    // Revoking ancestor jti severs descendant grants
    const revoked = await verifySignedCapabilityGrant(hop1Grant, {
      cellId: "ops",
      trustedIssuerPubKeys: [owner.pubKeyToken],
      revokedGrantIds: ["grt_root"],
    });
    expect(revoked.ok).toBe(false);

    // Wrong delegate signing key fails verification
    const forged = await attenuateSignedCapabilityGrant(rootGrant, agentB.privateKey, {
      sub: "@eve",
      allowedIntents: ["core.*"],
    });
    const forgedCheck = await verifySignedCapabilityGrant(forged, {
      cellId: "ops",
      trustedIssuerPubKeys: [owner.pubKeyToken],
    });
    expect(forgedCheck.ok).toBe(false);
  });

  it("enforces Visibility = Authority via Scope Lenses across projections and MCP tools/list + resources/read", async () => {
    const store = new MemoryFactLogStore();
    const engine = createCellEngine("lens-mcp", store);
    await installApps(engine, ["core", "activity", "inventory"], OWNER);

    const alpha = await engine.dispatchIntent({
      intentId: "core.createContact",
      payload: { alias: "@alpha", type: "peer" },
      actor: OWNER,
    });
    await engine.dispatchIntent({
      intentId: "core.createContact",
      payload: { alias: "@secret", type: "peer" },
      actor: OWNER,
    });

    const lens = {
      origin: "surface:alpha-agent",
      entities: ["core.contact"],
      intents: ["core.addComment"],
      scopeRefs: ["@alpha", alpha.event.id],
    };

    const proj = projectCellThroughLens({
      schema: engine.schema,
      projection: engine.computeProjection(),
      lens,
      scopes: ["read", "write"],
      allowedIntents: ["core.addComment"],
    });
    expect(Object.keys(proj.schema.entities)).toEqual(["core.contact"]);
    expect(Object.keys(proj.projection.entities["core.contact"])).toEqual([alpha.event.id]);
    expect(Object.keys(proj.schema.intents)).toEqual(["core.addComment"]);

    const toolsRes = await handleCellMcpJsonRpc(
      engine,
      { jsonrpc: "2.0", id: 1, method: "tools/list" },
      { scopes: ["read", "write"], allowedIntents: ["core.addComment"], lens, actor: OWNER },
    );
    const toolNames = (toolsRes?.result as { tools: Array<{ name: string }> }).tools.map((t) => t.name);
    expect(toolNames).toEqual(["cell_get_state", "cell_dry_run", "core_addComment"]);

    const blockedRead = await handleCellMcpJsonRpc(
      engine,
      { jsonrpc: "2.0", id: 2, method: "resources/read", params: { uri: "cell://lens-mcp/entities/inventory.product" } },
      { scopes: ["read", "write"], allowedIntents: ["core.addComment"], lens, actor: OWNER },
    );
    expect(blockedRead?.error?.code).toBe(-32002);

    const blockedWrite = await handleCellMcpJsonRpc(
      engine,
      {
        jsonrpc: "2.0",
        id: 3,
        method: "tools/call",
        params: {
          name: "core_addComment",
          arguments: { targetEntityId: "core.contact", targetRecordId: "other-id", body: "Nope" },
        },
      },
      { scopes: ["read", "write"], allowedIntents: ["core.addComment"], lens, actor: OWNER },
    );
    expect((blockedWrite?.result as { isError: boolean }).isError).toBe(true);
  });
});

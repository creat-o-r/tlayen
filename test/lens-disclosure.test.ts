import { beforeEach, describe, expect, it } from "vitest";
import { createCellEngine, installApps } from "../src/apps";
import type { CellEngine } from "../src/kernel/engine";
import {
  checkIntentAgainstLens,
  lensCoversAppStorage,
  narrowScopeLens,
  projectCellThroughLens,
  type ScopeLensSpec,
} from "../src/kernel/lens";
import { handleCellMcpJsonRpc, type McpDispatchOverride } from "../src/kernel/mcp";
import { MemoryFactLogStore } from "../src/kernel/storage";

const OWNER = { id: "peer:owner", alias: "@owner", role: "owner" as const };
const SECRET = "supplier-margin-41";
const COST = 41.77;

describe("Scope Lens disclosure boundary", () => {
  let engine: CellEngine;
  let food: string;
  let drill: string;

  const write = async (intentId: string, payload: Record<string, unknown>) =>
    (await engine.dispatchIntent({ intentId, payload, actor: OWNER })).event.id;
  const through = (lens: ScopeLensSpec) =>
    projectCellThroughLens({ schema: engine.schema, projection: engine.computeProjection(), lens });
  const callTool = async (name: string, args: Record<string, unknown>, lens: ScopeLensSpec, hooks?: McpDispatchOverride) =>
    JSON.stringify(
      await handleCellMcpJsonRpc(
        engine,
        { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } },
        { scopes: ["read", "write"], lens, actor: { id: "a", alias: "@agent", role: "member" } },
        hooks,
      ),
    );

  beforeEach(async () => {
    engine = createCellEngine("lens-disclosure", new MemoryFactLogStore());
    await installApps(engine, ["inventory"], OWNER);
    await write("core.createContact", { alias: "@wholesale", type: "supplier", notes: SECRET });
    const item = { unit: "unit", listPrice: 1, reorderPoint: 1 };
    food = await write("inventory.createProduct", { ...item, alias: "@rice", sku: "R1", category: "consumables" });
    drill = await write("inventory.createProduct", { ...item, alias: "@drill", sku: "D1", category: "hardware" });
    for (const productId of [food, drill]) {
      await write("inventory.receiveGoods", { productId, warehouse: "Main", quantity: 3, unitCost: COST, effectiveDate: "2026-01-01" });
    }
  });

  const ITEMS_ONLY: ScopeLensSpec = { entities: ["inventory.product"], registers: [] };
  const NEW_ITEM = { alias: "@x", sku: "X1", category: "consumables", unit: "kg", listPrice: 1 };

  it("keeps rehearsals inside the lens on every MCP path", async () => {
    const batch = await callTool("cell_dry_run", { intents: [{ intentId: "inventory.createProduct", payload: NEW_ITEM }] }, ITEMS_ONLY);
    const single = await callTool("inventory.createProduct", { ...NEW_ITEM, _dryRun: true }, ITEMS_ONLY);
    for (const reply of [batch, single]) {
      expect(reply).toContain("@x");
      expect(reply).not.toContain(SECRET);
      expect(reply).not.toContain("inventory.stockLedger\\\",\\\"beforeCount");
    }
  });

  it("does not hand the whole projection back in reply to a write", async () => {
    const reply = await callTool("inventory.createProduct", NEW_ITEM, ITEMS_ONLY, {
      dispatchIntent: async (req) => ({ ok: true, ...(await engine.dispatchIntent(req)) }),
    });
    expect(reply).toContain("@x");
    expect(reply).not.toContain(SECRET);
  });

  it("leaves out-of-lens activity out of the state summary tail", async () => {
    const reply = await callTool("cell_get_state", {}, ITEMS_ONLY);
    expect(reply).toContain("inventory.createProduct");
    expect(reply).not.toContain("core.createContact");
  });

  it("masks register rows and their history", () => {
    const { projection, schema } = through({ excludeFields: { "*": ["avgCost", "totalValue", "unitCost"] } });
    const seen = JSON.stringify([projection.registers, projection.registerHistory]);
    expect(seen).toContain("onHand");
    expect(seen).not.toContain(String(COST));
    expect(schema.registers["inventory.stockLedger"].columns.map((c) => c.key)).not.toContain("avgCost");
  });

  it("hides register rows about records the lens hides", () => {
    const { projection } = through({ where: { category: ["consumables"] } });
    expect(projection.registers["inventory.stockLedger"].map((r) => r.values.productId)).toEqual([food]);
    expect(projection.registerHistory["inventory.stockLedger"].map((h) => h.data.productId)).toEqual([food]);
  });

  it("never widens a field allowlist or an exclusion when a grant is passed on", () => {
    const fields = narrowScopeLens({ fields: { "*": ["alias"] } }, { fields: { "core.contact": ["alias", "notes"] } })!;
    expect(JSON.stringify(through(fields).projection.entities)).not.toContain(SECRET);

    const ne = narrowScopeLens({ where: { category: { ne: "hardware" } } }, { where: { category: { ne: "services" } } })!;
    expect(Object.keys(through(ne).projection.entities["inventory.product"])).toEqual([food]);
    const thrice = narrowScopeLens(ne, { where: { category: { ne: "consumables" } } })!;
    expect(through(thrice).projection.entities["inventory.product"]).toEqual({});
  });

  it("refuses a write aimed at a record the lens hides", () => {
    const lens: ScopeLensSpec = { where: { category: ["consumables"] } };
    const aim = (productId: string) =>
      checkIntentAgainstLens(
        { intentId: "inventory.updateProduct", payload: { productId, sku: "TAKEN", category: "consumables" } },
        engine.schema,
        engine.computeProjection().entities,
        lens,
      ).ok;
    expect(aim(food)).toBe(true);
    expect(aim(drill)).toBe(false);
  });

  it("opens an app's raw storage only to a lens that admits that app", () => {
    expect(lensCoversAppStorage(undefined, "inventory")).toBe(true);
    expect(lensCoversAppStorage({ intents: ["inventory.*"] }, "inventory")).toBe(true);
    expect(lensCoversAppStorage({ entities: ["inventory.product"] }, "inventory")).toBe(true);
    expect(lensCoversAppStorage({ entities: ["activity.task"] }, "inventory")).toBe(false);
    expect(lensCoversAppStorage({ mode: "register-only", registers: ["inventory.stockLedger"] }, "inventory")).toBe(false);
  });
});

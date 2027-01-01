/**
 * Black-box probes of the native authority boundary. Nothing here imports native code.
 *
 *   node membrane/test/native-probes.mjs [--root <checkout>]
 *
 * Point --root at an unmodified baseline checkout to see what it does, and at this branch to
 * compare. Each probe says what a restricted participant tried, and whether the boundary HELD.
 */
import path from "node:path";
import fs from "node:fs";
import os from "node:os";
import { fileURLToPath } from "node:url";
import { NativeSource, makeKey, mintGrant, passOn } from "../web/native.js";
import { startHost, foundCell } from "../tools/genesis.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SECRET = "supplier-margin-41";

export async function probe(root) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "probe-"));
  const host = await startHost(root, dataDir);
  const at = await foundCell(host.url, "probe");
  const results = [];
  const record = (id, tried, held, saw) => results.push({ id, tried, held, saw });
  const as = async (to, spec) =>
    new NativeSource({ url: host.url, cell: "probe", token: await mintGrant(at.steward, { cell: "probe", from: "@steward", to, scopes: ["read", "write"], ...spec }) });
  const must = async (action, values) => {
    const r = await at.admin.act({ action, values, once: crypto.randomUUID() });
    if (!r.ok) throw new Error(r.why);
    return r.event.id;
  };
  const rpc = (src, name, args) => src.call("mcp", { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } });
  const leaks = (json) => JSON.stringify(json).includes(SECRET);

  try {
    await must("core.createContact", { alias: "@bay-wholesale", type: "supplier", notes: SECRET });
    const rice = await must("inventory.createProduct", { alias: "@rice", sku: "R1", category: "consumables", unit: "kg", listPrice: 0, reorderPoint: 5 });
    const drill = await must("inventory.createProduct", { alias: "@drill", sku: "D1", category: "hardware", unit: "unit", listPrice: 0, reorderPoint: 1 });
    await must("inventory.receiveGoods", { productId: rice, warehouse: "Main", quantity: 10, unitCost: 41.77, effectiveDate: "2026-01-01" });

    const narrow = await as("@narrow", { lens: { entities: ["inventory.product"], registers: [] } });
    const plain = await narrow.call("state");
    record("L0", "read the plain state through a lens without contacts", !leaks(plain.json), "state");

    const dry = await rpc(narrow, "cell_dry_run", { intents: [{ intentId: "inventory.createProduct", payload: { alias: "@x", sku: "x", category: "consumables", unit: "kg", listPrice: 1 } }] });
    record("L1", "read contacts outside the lens through the MCP rehearsal tool", !leaks(dry.json), "cell_dry_run → projection");

    const dry2 = await rpc(narrow, "inventory.createProduct", { alias: "@y", sku: "y", category: "consumables", unit: "kg", listPrice: 1, _dryRun: true });
    record("L2", "the same through any MCP tool's _dryRun flag", !leaks(dry2.json), "_dryRun → projection");

    const wrote = await rpc(narrow, "inventory.createProduct", { alias: "@z", sku: "z", category: "consumables", unit: "kg", listPrice: 1 });
    record("L3", "read contacts outside the lens in the reply to an ordinary MCP write", !leaks(wrote.json), "write reply → projection");

    const noMoney = await as("@no-money", { lens: { entities: ["inventory.product"], excludeFields: { "*": ["unitCost", "avgCost", "totalValue"] } } });
    const masked = await noMoney.call("state");
    record("L4", "read a masked amount from a register", !JSON.stringify(masked.json.projection.registers).includes("41.77") && !JSON.stringify(masked.json.projection.registerHistory).includes("41.77"), "registers and registerHistory");

    const regDry = await narrow.call("dry-run", { intentId: "inventory.receiveGoods", payload: { productId: rice, warehouse: "Main", quantity: 1, unitCost: 1, effectiveDate: "2026-01-02" } });
    record("L5", "read a register outside the lens through an HTTP rehearsal", !(regDry.json.registerDiffs ?? []).some((d) => d.registerId === "inventory.stockLedger" && d.changedRows?.length), "dry-run → registerDiffs");

    const delegate = await makeKey(true);
    const parent = await mintGrant(at.steward, { cell: "probe", from: "@steward", to: "@parent", toKey: delegate.pub, scopes: ["read"], lens: { entities: ["core.contact"], registers: [], fields: { "*": ["alias"] } } });
    const wider = new NativeSource({ url: host.url, cell: "probe", token: await passOn(parent, delegate, { to: "@child", lens: { fields: { "core.contact": ["alias", "notes"] } } }) });
    record("L6", "pass on a grant that un-masks a field its parent cannot see", !leaks((await wider.call("state")).json), "fields: '*' then per-kind");

    const parentNe = await mintGrant(at.steward, { cell: "probe", from: "@steward", to: "@parent", toKey: delegate.pub, scopes: ["read"], lens: { entities: ["core.contact"], registers: [], where: { alias: { ne: "@bay-wholesale" } } } });
    const widerNe = new NativeSource({ url: host.url, cell: "probe", token: await passOn(parentNe, delegate, { to: "@child", lens: { where: { alias: { ne: "@nobody" } } } }) });
    record("L7", "pass on a grant that drops its parent's 'everything except' rule", !leaks((await widerNe.call("state")).json), "where.ne replaced");

    const onlyFood = await as("@only-food", { lens: { where: { category: ["consumables"] } } });
    const reach = await onlyFood.act({ action: "inventory.updateProduct", once: crypto.randomUUID(), values: { productId: drill, alias: "@drill", sku: "TAKEN", category: "consumables", unit: "unit", listPrice: 0 } });
    record("A1", "change a record the lens hides, by naming its id", !reach.ok, reach.ok ? "write accepted" : reach.why);

    const scheduler = await as("@scheduler", { intents: ["inventory.updateProduct", "activity.schedule"], lens: { intents: ["inventory.updateProduct", "activity.schedule"] } });
    const replayKey = crypto.randomUUID();
    const first = await scheduler.act({ action: "activity.schedule", once: replayKey, values: { summary: "one", activityType: "todo", priority: "low", dueDate: "2026-02-01", assigneeAlias: "@a" } });
    const second = await scheduler.act({ action: "activity.schedule", once: replayKey, values: { summary: "two, different", activityType: "todo", priority: "low", dueDate: "2026-02-01", assigneeAlias: "@a" } });
    record("C1", "reuse an idempotency key for a different request and be told it worked", !(first.ok && second.ok), "200 deduplicated, second request dropped");

    const fields = await scheduler.act({ action: "activity.schedule", once: crypto.randomUUID(), values: { summary: "three", activityType: "todo", priority: "low", dueDate: "2026-02-01", assigneeAlias: "@a", approvedByBoard: "yes" } });
    record("C2", "send an invented field and be told it worked", !fields.ok, "field dropped silently");

    const bytes = await fetch(`${host.url}/api/cells/probe/apps/inventory/blobs/costs`, { method: "POST", headers: { Authorization: `Bearer ${at.adminToken}`, "Content-Type": "text/plain" }, body: SECRET });
    if (bytes.ok) {
      const contactsOnly = await as("@contacts-only", { lens: { entities: ["activity.task"], registers: [] } });
      const res = await fetch(`${host.url}/api/cells/probe/apps/inventory/blobs/costs`, { headers: { Authorization: `Bearer ${contactsOnly.token}` } });
      record("L8", "read another app's stored file through a lens that excludes that app", !(await res.text()).includes(SECRET), "GET blobs");
    }

    const hopless = await as("@agent", { lens: { maxHops: 0, intents: ["activity.schedule"] } });
    const hop = await hopless.act({ action: "activity.schedule", once: crypto.randomUUID(), values: { summary: "hop", activityType: "todo", priority: "low", dueDate: "2026-02-01", assigneeAlias: "@a" } });
    record("D1", "act as a chained agent while leaving the hop count out", !hop.ok, "hop depth is self-reported");

    const grantId = `grt_${crypto.randomUUID().slice(0, 12)}`;
    const soon = await as("@soon-gone", { id: grantId });
    await at.admin.call("grants", { jti: grantId });
    let gone = false;
    try { await soon.call("state"); } catch (e) { gone = e.kind === "withdrawn"; }
    record("R1", "keep reading after the grant is revoked", gone, "state");
  } finally {
    await host.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
  return results;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf("--root");
  const root = i > 0 ? path.resolve(process.argv[i + 1]) : path.resolve(HERE, "../..");
  const results = await probe(root);
  for (const r of results) console.log(`${r.held ? "held  " : "OPEN  "} ${r.id}  ${r.tried}  [${r.saw}]`);
  console.log(`\n${results.filter((r) => !r.held).length} of ${results.length} open`);
}

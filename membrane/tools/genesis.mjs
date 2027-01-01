/**
 * Brings three disposable pantries into being, on two separate hosts, from nothing.
 *
 *   node membrane/tools/genesis.mjs [--root <checkout>] [--data <dir>] [--port 8801]
 *
 * Everything here is a throwaway fixture: keys, tokens, stock and names. Writes the resulting
 * invitations to <data>/invitations.json and keeps both hosts running until interrupted.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { NativeSource, makeKey, keyToJwk, mintGrant, passOn } from "../web/native.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const today = (shift = 0) => new Date(Date.now() + shift * 864e5).toISOString().slice(0, 10);

export async function startHost(root, dataDir, port = 0) {
  const { createLocalDevServer } = await import(pathToFileURL(path.join(root, "scripts/dev-local.mjs")));
  const host = await createLocalDevServer({ port, dataDir });
  return { url: `http://127.0.0.1:${host.port}`, port: host.port, close: () => host.close() };
}

/** A new cell with a steward whose key it trusts, locked so that only invitations open it. */
export async function foundCell(url, cell, { apps = ["inventory", "activity"] } = {}) {
  const steward = await makeKey(true);
  const open = new NativeSource({ url, cell, alias: "@steward" }, { key: steward });
  const must = async (action, values) => {
    const r = await open.act({ action, values, once: crypto.randomUUID() });
    if (!r.ok) throw new Error(`${cell}: ${action}: ${r.why}`);
    return r.event;
  };
  for (const appId of apps) await must("kernel.installApp", { appId });
  await must("core.createContact", { alias: "@steward", type: "peer", signingPubKey: steward.pub });
  const { json } = await open.call("tokens", { label: "@steward", scopes: ["admin"] });
  await open.call("access", { accessMode: "token-required" }, { Authorization: `Bearer ${json.secret}` });
  const admin = new NativeSource({ url, cell, token: json.secret, alias: "@steward" }, { key: steward });
  return { url, cell, steward, adminToken: json.secret, admin };
}

export async function invite(at, to, spec = {}) {
  return mintGrant(at.steward, { cell: at.cell, from: "@steward", to, scopes: ["read", "write"], ...spec });
}

/** What a volunteer may see: how much there is and what is planned, never money or contact details. */
export const VOLUNTEER_LENS = {
  entities: ["inventory.product", "activity.task"],
  registers: ["inventory.stockLedger"],
  excludeFields: {
    "inventory.product": ["listPrice"],
    "inventory.stockLedger": ["avgCost", "totalValue", "unitCost"],
  },
  intents: ["inventory.receiveGoods", "inventory.shipGoods", "activity.schedule", "activity.complete"],
};

const STOCK = {
  harbour: {
    items: [
      ["@rice", "RCE-01", "kg", 2.4, 20, [[-26, 60], [-19, -14], [-12, -16], [-5, -18], [-2, -5]]],
      ["@red-lentils", "LEN-02", "kg", 3.8, 12, [[-24, 30], [-17, -6], [-10, -7], [-3, -6]]],
      ["@oats", "OAT-01", "kg", 2.1, 15, [[-21, 40], [-14, -9], [-7, -11], [-1, -8]]],
      ["@tinned-tomatoes", "TOM-04", "box", 14, 4, [[-27, 10], [-20, -2], [-13, -3], [-6, -3]]],
      ["@cooking-oil", "OIL-01", "unit", 7.5, 6, [[-23, 14], [-15, -3], [-8, -4], [-1, -3]]],
      ["@nappies-size-4", "NAP-04", "box", 22, 5, [[-18, 12], [-11, -4], [-4, -6]]],
    ],
    tasks: [
      ["Collect bread from the bakery", "high", 0, "@mere"],
      ["Check the cool room seals", "normal", 2, "@tomasi"],
      ["Ring the growers about surplus silverbeet", "normal", 4, "@mere"],
    ],
  },
  hill: {
    items: [
      ["@rice", "RCE-01", "kg", 2.6, 10, [[-25, 45], [-16, -6], [-9, -4], [-2, -3]]],
      ["@red-lentils", "LEN-02", "kg", 3.6, 8, [[-22, 16], [-13, -5], [-6, -7]]],
      ["@long-life-milk", "MLK-02", "box", 18, 6, [[-20, 15], [-12, -4], [-5, -3]]],
      ["@nappies-size-4", "NAP-04", "unit", 0.9, 40, [[-19, 160], [-10, -48], [-3, -36]]],
    ],
    tasks: [["Fix the trolley wheel", "low", 6, "@aroha"]],
  },
  river: {
    items: [
      ["@oats", "OAT-01", "kg", 2.2, 10, [[-17, 24], [-9, -3], [-3, -5]]],
      ["@tinned-tomatoes", "TOM-04", "box", 13, 3, [[-15, 12], [-7, -2]]],
      ["@long-life-milk", "MLK-02", "box", 17, 5, [[-14, 9], [-6, -4], [-1, -3]]],
    ],
    tasks: [["Deliver parcels to the marae", "high", 1, "@sione"]],
  },
};

export async function stock(at, which) {
  const { items, tasks } = STOCK[which];
  const act = async (action, values) => {
    const r = await at.admin.act({ action, values, once: crypto.randomUUID() });
    if (!r.ok) throw new Error(`${at.cell}: ${action}: ${r.why}`);
    return r.event.id;
  };
  const ids = {};
  for (const [alias, sku, unit, cost, reorderPoint, moves] of items) {
    ids[alias] = await act("inventory.createProduct", { alias, sku, category: "consumables", unit, listPrice: 0, reorderPoint });
    for (const [day, qty] of moves) {
      const effectiveDate = today(day);
      if (qty > 0) await act("inventory.receiveGoods", { productId: ids[alias], warehouse: "Main", quantity: qty, unitCost: cost, effectiveDate });
      else await act("inventory.shipGoods", { productId: ids[alias], warehouse: "Main", quantity: -qty, effectiveDate });
    }
  }
  await act("core.createContact", { alias: "@bay-wholesale", type: "supplier", email: "orders@bay-wholesale.example", notes: "Gives us cost price. Do not share." });
  for (const [summary, priority, due, assigneeAlias] of tasks) {
    await act("activity.schedule", { summary, activityType: "todo", priority, dueDate: today(due), assigneeAlias });
  }
  return ids;
}

export async function genesis({ root = path.resolve(HERE, "../.."), dataDir, port = 0 } = {}) {
  dataDir ??= fs.mkdtempSync(path.join(os.tmpdir(), "pantries-"));
  const town = await startHost(root, path.join(dataDir, "town"), port);
  const river = await startHost(root, path.join(dataDir, "river"), port ? port + 1 : 0);
  const places = [
    ["harbour", "Harbour pantry", town.url],
    ["hill", "Hill pantry", town.url],
    ["river", "River pantry", river.url],
  ];
  const cells = {};
  const people = { coordinator: [], volunteer: [], helper: [] };
  const coordinatorKey = await makeKey(true);
  for (const [id, name, url] of places) {
    const at = await foundCell(url, `${id}-pantry`);
    at.ids = await stock(at, id);
    cells[id] = at;
    const where = { id, name, url, cell: at.cell };
    const whole = await invite(at, "@mere", { toKey: coordinatorKey.pub });
    people.coordinator.push({ ...where, token: whole });
    people.volunteer.push({ ...where, token: await invite(at, "@tomasi", { lens: VOLUNTEER_LENS }) });
    // An AI helper's authority is passed on by @mere, so it is traceable to her and never exceeds hers.
    people.helper.push({
      ...where,
      token: await passOn(whole, coordinatorKey, {
        to: "@mere-helper-ai",
        scopes: ["read", "write"],
        intents: ["activity.schedule"],
        lens: { ...VOLUNTEER_LENS, intents: ["activity.schedule"], maxHops: 1 },
        expires: new Date(Date.now() + 864e5).toISOString(),
      }),
    });
  }
  const invitations = {
    note: "Disposable test fixtures. These credentials open nothing but the throwaway pantries.",
    people: {
      coordinator: { alias: "@mere", being: "living", sources: people.coordinator, key: await keyToJwk(coordinatorKey) },
      volunteer: { alias: "@tomasi", being: "living", sources: people.volunteer },
      helper: { alias: "@mere-helper-ai", being: "ai", sources: people.helper },
    },
  };
  fs.writeFileSync(path.join(dataDir, "invitations.json"), JSON.stringify(invitations, null, 2));
  return {
    dataDir, cells, invitations, hosts: { town, river },
    async close() {
      await Promise.all([town.close(), river.close()].map((p) => Promise.resolve(p).catch(() => {})));
    },
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (name) => {
    const i = process.argv.indexOf(`--${name}`);
    return i > 0 ? process.argv[i + 1] : undefined;
  };
  const made = await genesis({
    root: arg("root") && path.resolve(arg("root")),
    dataDir: arg("data") && path.resolve(arg("data")),
    port: Number(arg("port") ?? 8801),
  });
  console.log(`Three pantries are open on ${made.hosts.town.url} and ${made.hosts.river.url}`);
  console.log(`Invitations: ${path.join(made.dataDir, "invitations.json")}`);
  for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => made.close().then(() => process.exit(0)));
}

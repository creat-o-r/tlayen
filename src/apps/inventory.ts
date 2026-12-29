/**
 * App: Items & Deterministic Stock Ledger
 * Uses core `alias` handles only — external overlays belong strictly in edge apps.
 */

import { defineAppHandler } from "../kernel/engine";
import {
  defineApp,
  defineEntity,
  defineIntent,
  defineRegister,
  defineTrait,
  type EntityRecord,
  type RegisterEntry,
  type RegisterRow,
} from "../kernel/ir";
import { defineAppPackage } from "../kernel/registry";

export const inventoryApp = defineApp({
  id: "inventory",
  version: "0.2.0",
  label: "Items & Stock",
  description: "Track aliased items, log deliveries in and out, and see accurate average costs.",
  category: "business",
  scope: {},
  dependencies: ["core"],
  uiModuleUrl: "/apps/business-ui.js",
  traits: [
    defineTrait({
      id: "inventory.stockTracked",
      label: "Stock Tracked",
      description: "Enables SKU tracking, unit of measure, and reorder-point alerts.",
      fields: [
        { name: "sku", label: "SKU", type: "string", required: true, placeholder: "SKU-1001" },
        {
          name: "unit",
          label: "Unit",
          type: "enum",
          required: true,
          options: ["unit", "kg", "box", "set"],
          defaultValue: "unit",
        },
        {
          name: "reorderPoint",
          label: "Reorder Point",
          type: "integer",
          min: 0,
          defaultValue: 5,
          hint: "Flags Low Stock when on-hand quantity falls below this threshold",
        },
      ],
    }),
  ],
  entities: [
    defineEntity({
      id: "inventory.product",
      label: "Item",
      pluralLabel: "Items",
      description: "Stock-tracked catalog handles managed inside the Stock on Hand register.",
      titleField: "alias",
      traits: ["core.aliased", "core.timestamped", "core.commentable", "inventory.stockTracked"],
      createIntentId: "inventory.createProduct",
      actionIntentIds: ["inventory.receiveGoods", "inventory.shipGoods"],
      fields: [
        {
          name: "category",
          label: "Category",
          type: "enum",
          required: true,
          options: ["hardware", "accessories", "services", "consumables"],
          defaultValue: "hardware",
        },
        { name: "listPrice", label: "List Price", type: "currency", required: true, min: 0, step: 0.01 },
      ],
      listColumns: [
        { field: "alias", label: "Item", format: "text" },
        { field: "sku", label: "SKU", format: "text" },
        { field: "category", label: "Category", format: "badge" },
        { field: "listPrice", label: "List Price", format: "currency" },
        { field: "reorderPoint", label: "Reorder Pt", format: "number" },
      ],
    }),
  ],
  intents: [
    defineIntent({
      id: "inventory.createProduct",
      label: "Add Item",
      description: "Register a new stock-tracked item handle.",
      category: "entity",
      targetEntityId: "inventory.product",
      summaryTemplate: "Added item {alias} ({listPrice})",
      fields: [
        {
          name: "alias",
          label: "Alias",
          type: "string",
          required: true,
          placeholder: "@gateway-kit",
          hint: "Short handle like @gateway-kit (core uses aliases only; overlays belong in edge apps)",
        },
        { name: "sku", label: "SKU", type: "string", required: true, placeholder: "EGW-204" },
        {
          name: "category",
          label: "Category",
          type: "enum",
          required: true,
          options: ["hardware", "accessories", "services", "consumables"],
          defaultValue: "hardware",
        },
        {
          name: "unit",
          label: "Unit",
          type: "enum",
          required: true,
          options: ["unit", "kg", "box", "set"],
          defaultValue: "unit",
        },
        { name: "listPrice", label: "List Price", type: "currency", required: true, min: 0, step: 0.01 },
        { name: "reorderPoint", label: "Reorder Point", type: "integer", min: 0, defaultValue: 5 },
      ],
    }),
    defineIntent({
      id: "inventory.updateProduct",
      label: "Update Item",
      description: "Update an item handle, SKU, category, unit, list price, or reorder threshold.",
      category: "entity",
      targetEntityId: "inventory.product",
      includeExtensionTraitFields: true,
      summaryTemplate: "Updated item {alias} ({sku})",
      fields: [
        { name: "productId", label: "Item", type: "ref", refEntity: "inventory.product", required: true },
        { name: "alias", label: "Alias", type: "string", required: true, placeholder: "@gateway-kit" },
        { name: "sku", label: "SKU", type: "string", required: true, placeholder: "EGW-204" },
        {
          name: "category",
          label: "Category",
          type: "enum",
          required: true,
          options: ["hardware", "accessories", "services", "consumables"],
          defaultValue: "hardware",
        },
        {
          name: "unit",
          label: "Unit",
          type: "enum",
          required: true,
          options: ["unit", "kg", "box", "set"],
          defaultValue: "unit",
        },
        { name: "listPrice", label: "List Price", type: "currency", required: true, min: 0, step: 0.01 },
        { name: "reorderPoint", label: "Reorder Point", type: "integer", min: 0, defaultValue: 5 },
      ],
    }),
    defineIntent({
      id: "inventory.receiveGoods",
      label: "Receive Stock",
      description: "Log a delivery arriving at your warehouse. Past dates automatically update your costs.",
      category: "register",
      supportsEffectiveDate: true,
      summaryTemplate: "Received {quantity} × {productId} at {unitCost} ({warehouse})",
      fields: [
        { name: "productId", label: "Item", type: "ref", refEntity: "inventory.product", required: true },
        { name: "warehouse", label: "Location / Warehouse", type: "string", required: true, defaultValue: "Main" },
        { name: "quantity", label: "Quantity", type: "number", required: true, min: 0.01, step: 1 },
        { name: "unitCost", label: "Cost per Unit", type: "currency", required: true, min: 0, step: 0.01 },
        {
          name: "effectiveDate",
          label: "Delivery Date",
          type: "date",
          required: true,
          hint: "Pick a past date if you're catching up on an older delivery — costs recalculate automatically.",
        },
        { name: "reference", label: "Reference", type: "string", placeholder: "PO-2026-001" },
      ],
    }),
    defineIntent({
      id: "inventory.shipGoods",
      label: "Send Out Stock",
      description: "Log items leaving your warehouse.",
      category: "register",
      supportsEffectiveDate: true,
      summaryTemplate: "Sent out {quantity} × {productId} ({warehouse})",
      fields: [
        { name: "productId", label: "Item", type: "ref", refEntity: "inventory.product", required: true },
        { name: "warehouse", label: "Location / Warehouse", type: "string", required: true, defaultValue: "Main" },
        { name: "quantity", label: "Quantity", type: "number", required: true, min: 0.01, step: 1 },
        {
          name: "effectiveDate",
          label: "Date Sent",
          type: "date",
          required: true,
          hint: "Used to keep your stock history in exact chronological order.",
        },
        { name: "reference", label: "Reference", type: "string", placeholder: "SO-2026-001" },
      ],
    }),
  ],
  registers: [
    defineRegister({
      id: "inventory.stockLedger",
      label: "Stock on Hand",
      description: "Current count, average cost, and total value for each item and location.",
      columns: [
        { key: "itemAlias", label: "Item", format: "text" },
        { key: "sku", label: "SKU", format: "text" },
        { key: "warehouse", label: "Location", format: "text" },
        { key: "onHand", label: "On Hand", format: "number" },
        { key: "avgCost", label: "Avg Cost", format: "currency" },
        { key: "totalValue", label: "Valuation", format: "currency" },
        { key: "status", label: "Status", format: "badge" },
        { key: "lastDate", label: "Last Move", format: "date" },
      ],
    }),
  ],
});

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function round4(n: number): number {
  return Math.round((n + Number.EPSILON) * 10000) / 10000;
}

export function reduceStockLedger(
  sortedEntries: RegisterEntry[],
  entities: Record<string, Record<string, EntityRecord>>,
): RegisterRow[] {
  const buckets = new Map<
    string,
    {
      productId: string;
      warehouse: string;
      onHand: number;
      avgCost: number;
      totalValue: number;
      moves: number;
      lastDate: string;
    }
  >();

  for (const entry of sortedEntries) {
    const productId = String(entry.data.productId ?? "");
    const warehouse = String(entry.data.warehouse ?? "Main");
    const direction = String(entry.data.direction ?? "in");
    const qty = Number(entry.data.quantity ?? 0);
    const unitCost = Number(entry.data.unitCost ?? 0);

    const existing = buckets.get(entry.groupKey) ?? {
      productId,
      warehouse,
      onHand: 0,
      avgCost: 0,
      totalValue: 0,
      moves: 0,
      lastDate: entry.effectiveDate,
    };

    if (direction === "in") {
      if (existing.onHand < 0) {
        existing.onHand += qty;
        existing.avgCost = unitCost;
        existing.totalValue = existing.onHand * unitCost;
      } else {
        const newQty = existing.onHand + qty;
        const newVal = existing.totalValue + qty * unitCost;
        existing.onHand = newQty;
        existing.totalValue = newVal;
        existing.avgCost = newQty > 0 ? newVal / newQty : 0;
      }
    } else {
      existing.onHand -= qty;
      existing.totalValue = existing.onHand * existing.avgCost;
    }

    existing.moves += 1;
    existing.lastDate = entry.effectiveDate;
    buckets.set(entry.groupKey, existing);
  }

  const products = entities["inventory.product"] ?? {};
  const rows: RegisterRow[] = [];

  for (const [groupKey, state] of buckets.entries()) {
    const prod = products[state.productId];
    const reorderPoint = Number(prod?.data.reorderPoint ?? 0);
    let status = "In Stock";
    if (state.onHand < 0) {
      status = "Backorder";
    } else if (state.onHand <= reorderPoint) {
      status = "Low Stock";
    }

    rows.push({
      groupKey,
      values: {
        productId: state.productId,
        itemAlias: String(prod?.data.alias ?? state.productId),
        sku: String(prod?.data.sku ?? "—"),
        warehouse: state.warehouse,
        onHand: round2(state.onHand),
        avgCost: round4(state.avgCost),
        totalValue: round2(state.totalValue),
        status,
        moves: state.moves,
        lastDate: state.lastDate,
      },
    });
  }

  return rows.sort((a, b) =>
    String(a.values.itemAlias).localeCompare(String(b.values.itemAlias)),
  );
}

export const inventoryHandler = defineAppHandler(inventoryApp, {
  appId: "inventory",
  applyEvent(event, ctx) {
    if (event.intentId === "inventory.createProduct") {
      ctx.upsertEntity("inventory.product", event.id, event.payload, event);
    } else if (event.intentId === "inventory.updateProduct") {
      const productId = String(event.payload.productId ?? "");
      if (!productId || !ctx.entities["inventory.product"]?.[productId]) return;
      const { productId: _id, ...patch } = event.payload;
      ctx.upsertEntity("inventory.product", productId, patch, event);
    } else if (event.intentId === "inventory.receiveGoods") {
      const productId = String(event.payload.productId ?? "");
      const warehouse = String(event.payload.warehouse ?? "Main");
      const groupKey = `${productId}::${warehouse}`;
      ctx.emitRegisterEntry("inventory.stockLedger", groupKey, event, {
        productId,
        warehouse,
        direction: "in",
        quantity: Number(event.payload.quantity ?? 0),
        unitCost: Number(event.payload.unitCost ?? 0),
        reference: String(event.payload.reference ?? ""),
      });
    } else if (event.intentId === "inventory.shipGoods") {
      const productId = String(event.payload.productId ?? "");
      const warehouse = String(event.payload.warehouse ?? "Main");
      const groupKey = `${productId}::${warehouse}`;
      ctx.emitRegisterEntry("inventory.stockLedger", groupKey, event, {
        productId,
        warehouse,
        direction: "out",
        quantity: Number(event.payload.quantity ?? 0),
        reference: String(event.payload.reference ?? ""),
      });
    }
  },
  reduceRegister(registerId, sortedEntries, entities) {
    if (registerId === "inventory.stockLedger") {
      return reduceStockLedger(sortedEntries, entities);
    }
    return [];
  },
});

export const inventoryPackage = defineAppPackage({
  def: inventoryApp,
  handler: inventoryHandler,
  seedIntents: [
    {
      intentId: "inventory.createProduct",
      effectiveDate: "2026-01-04",
      payload: {
        __eventId: "item-gateway-kit",
        alias: "@gateway-kit",
        sku: "EGW-204",
        category: "hardware",
        unit: "unit",
        listPrice: 420,
        reorderPoint: 8,
      },
    },
    {
      intentId: "inventory.createProduct",
      effectiveDate: "2026-01-04",
      payload: {
        __eventId: "item-temp-sensor",
        alias: "@temp-sensor",
        sku: "MTS-110",
        category: "accessories",
        unit: "unit",
        listPrice: 85,
        reorderPoint: 15,
      },
    },
    {
      intentId: "inventory.receiveGoods",
      effectiveDate: "2026-01-08",
      payload: {
        productId: "item-gateway-kit",
        warehouse: "Main",
        quantity: 20,
        unitCost: 190,
        effectiveDate: "2026-01-08",
        reference: "PO-2026-001",
      },
    },
    {
      intentId: "inventory.receiveGoods",
      effectiveDate: "2026-01-12",
      payload: {
        productId: "item-gateway-kit",
        warehouse: "Main",
        quantity: 10,
        unitCost: 220,
        effectiveDate: "2026-01-12",
        reference: "PO-2026-002",
      },
    },
    {
      intentId: "inventory.receiveGoods",
      effectiveDate: "2026-01-10",
      payload: {
        productId: "item-temp-sensor",
        warehouse: "Main",
        quantity: 18,
        unitCost: 34,
        effectiveDate: "2026-01-10",
        reference: "PO-2026-003",
      },
    },
    {
      intentId: "inventory.shipGoods",
      effectiveDate: "2026-01-14",
      payload: {
        productId: "item-temp-sensor",
        warehouse: "Main",
        quantity: 6,
        effectiveDate: "2026-01-14",
        reference: "SO-2026-011",
      },
    },
  ],
});

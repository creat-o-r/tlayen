/**
 * App: Business Operations Core
 * Operating units, commercial counterparty classification, sales/purchase orders,
 * operating expenses, order pipeline, and operating cashflow registers.
 * Composes cleanly with `inventory` and `invoicing` without field collisions
 * and stays strictly free of statutory/legal identity constructs.
 */

import { defineAppHandler } from "../kernel/engine";
import { normalizeHandle } from "../kernel/identity";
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

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export const businessApp = defineApp({
  id: "business",
  version: "0.2.0",
  label: "Business Operations",
  description: "Operating units, commercial counterparties, order pipeline, expenses, and cashflow tracking.",
  category: "business",
  scope: {
    claimedShells: ["operations"],
    optionalBridges: ["activity","chat","collab","inventory","invoicing","trade"],
  },
  dependencies: ["core"],
  uiModuleUrl: "/apps/business-ui.js",
  traits: [
    defineTrait({
      id: "business.counterparty",
      label: "Commercial Counterparty",
      description: "Classifies Directory accounts with commercial role, currency, and tier without modifying core.",
      fields: [
        {
          name: "commercialRole",
          label: "Commercial Role",
          type: "enum",
          options: ["customer", "supplier", "vendor", "carrier", "partner"],
          defaultValue: "customer",
        },
        {
          name: "currencyCode",
          label: "Currency",
          type: "enum",
          options: ["USD", "EUR", "GBP", "NZD", "AUD", "CAD"],
          defaultValue: "USD",
        },
        {
          name: "accountTier",
          label: "Tier",
          type: "enum",
          options: ["standard", "preferred", "wholesale", "key"],
          defaultValue: "standard",
        },
      ],
      listColumns: [
        { field: "commercialRole", label: "Role", format: "badge" },
        { field: "accountTier", label: "Tier", format: "badge" },
      ],
    }),
  ],
  traitExtensions: [
    {
      targetEntityId: "core.contact",
      traitId: "business.counterparty",
    },
  ],
  entities: [
    defineEntity({
      id: "business.unit",
      label: "Operating Unit",
      pluralLabel: "Operating Units",
      description: "Storefronts, warehouses, workshops, and desks keyed by short @alias handles.",
      titleField: "alias",
      traits: ["core.aliased", "core.timestamped", "core.commentable"],
      createIntentId: "business.createUnit",
      actionIntentIds: ["business.createOrder", "business.recordExpense"],
      fields: [
        {
          name: "unitKind",
          label: "Kind",
          type: "enum",
          required: true,
          options: ["storefront", "warehouse", "workshop", "desk"],
          defaultValue: "warehouse",
        },
        {
          name: "unitCurrency",
          label: "Currency",
          type: "enum",
          required: true,
          options: ["USD", "EUR", "GBP", "NZD", "AUD", "CAD"],
          defaultValue: "USD",
        },
        { name: "stewardAlias", label: "Steward", type: "string", required: true, placeholder: "@ops-lead" },
        { name: "regionTag", label: "Region", type: "string", placeholder: "#metro-north" },
        { name: "notes", label: "Notes", type: "text", placeholder: "Operating hours or fulfillment scope" },
      ],
      listColumns: [
        { field: "alias", label: "Unit", format: "text" },
        { field: "unitKind", label: "Kind", format: "badge" },
        { field: "unitCurrency", label: "Currency", format: "badge" },
        { field: "stewardAlias", label: "Steward", format: "text" },
      ],
    }),
    defineEntity({
      id: "business.order",
      label: "Order",
      pluralLabel: "Commercial Orders",
      description: "Sales and purchase commitments flowing through draft, confirmed, fulfilled, and billed states.",
      titleField: "orderCode",
      traits: ["core.timestamped", "core.commentable"],
      createIntentId: "business.createOrder",
      actionIntentIds: ["business.advanceOrder"],
      rowActionIntents: [
        { intentId: "business.advanceOrder", refField: "orderRef", whenField: "status", whenValue: "confirmed" },
      ],
      fields: [
        { name: "orderCode", label: "Order #", type: "string", required: true, placeholder: "ORD-2001" },
        {
          name: "direction",
          label: "Direction",
          type: "enum",
          required: true,
          options: ["sale", "purchase"],
          defaultValue: "sale",
        },
        { name: "counterpartyRef", label: "Counterparty", type: "ref", refEntity: "core.contact", required: true },
        { name: "unitRef", label: "Operating Unit", type: "ref", refEntity: "business.unit", required: true },
        { name: "summary", label: "Summary", type: "string", required: true, placeholder: "Q1 sensor batch" },
        { name: "totalAmount", label: "Total Amount", type: "currency", required: true, min: 0, step: 0.01 },
        { name: "dueDate", label: "Due Date", type: "date", required: true },
        {
          name: "status",
          label: "Status",
          type: "enum",
          options: ["draft", "confirmed", "fulfilled", "billed", "cancelled"],
          defaultValue: "confirmed",
        },
      ],
      listColumns: [
        { field: "orderCode", label: "Order #", format: "text" },
        { field: "direction", label: "Direction", format: "badge" },
        { field: "counterpartyRef", label: "Counterparty", format: "ref" },
        { field: "unitRef", label: "Unit", format: "ref" },
        { field: "totalAmount", label: "Amount", format: "currency" },
        { field: "dueDate", label: "Due Date", format: "date" },
        { field: "status", label: "Status", format: "badge" },
      ],
    }),
    defineEntity({
      id: "business.expense",
      label: "Expense",
      pluralLabel: "Operating Expenses",
      description: "Vendor bills and operating outflows tied to an operating unit.",
      titleField: "expenseCode",
      traits: ["core.timestamped", "core.commentable"],
      createIntentId: "business.recordExpense",
      actionIntentIds: ["business.payExpense"],
      rowActionIntents: [
        { intentId: "business.payExpense", refField: "expenseRef", whenField: "status", whenValue: "open" },
      ],
      fields: [
        { name: "expenseCode", label: "Expense #", type: "string", required: true, placeholder: "EXP-3001" },
        { name: "vendorRef", label: "Vendor", type: "ref", refEntity: "core.contact", required: true },
        { name: "unitRef", label: "Operating Unit", type: "ref", refEntity: "business.unit", required: true },
        {
          name: "costCategory",
          label: "Category",
          type: "enum",
          required: true,
          options: ["materials", "freight", "tools", "rent", "services", "utilities"],
          defaultValue: "materials",
        },
        { name: "amount", label: "Amount", type: "currency", required: true, min: 0.01, step: 0.01 },
        { name: "dueDate", label: "Due Date", type: "date", required: true },
        {
          name: "status",
          label: "Status",
          type: "enum",
          options: ["open", "paid"],
          defaultValue: "open",
        },
        { name: "note", label: "Note", type: "string", placeholder: "Monthly freight invoice" },
      ],
      listColumns: [
        { field: "expenseCode", label: "Expense #", format: "text" },
        { field: "vendorRef", label: "Vendor", format: "ref" },
        { field: "unitRef", label: "Unit", format: "ref" },
        { field: "costCategory", label: "Category", format: "badge" },
        { field: "amount", label: "Amount", format: "currency" },
        { field: "status", label: "Status", format: "badge" },
      ],
    }),
  ],
  intents: [
    defineIntent({
      id: "business.createUnit",
      label: "New Operating Unit",
      description: "Register a storefront, warehouse, workshop, or desk.",
      category: "entity",
      targetEntityId: "business.unit",
      includeExtensionTraitFields: true,
      summaryTemplate: "Created operating unit {alias} ({unitKind})",
      fields: [
        { name: "alias", label: "Alias", type: "string", required: true, placeholder: "@main-depot" },
        {
          name: "unitKind",
          label: "Kind",
          type: "enum",
          required: true,
          options: ["storefront", "warehouse", "workshop", "desk"],
          defaultValue: "warehouse",
        },
        {
          name: "unitCurrency",
          label: "Currency",
          type: "enum",
          required: true,
          options: ["USD", "EUR", "GBP", "NZD", "AUD", "CAD"],
          defaultValue: "USD",
        },
        { name: "stewardAlias", label: "Steward", type: "string", required: true, placeholder: "@ops-lead" },
        { name: "regionTag", label: "Region", type: "string", placeholder: "#metro-north" },
        { name: "notes", label: "Notes", type: "text", placeholder: "Optional unit notes" },
      ],
    }),
    defineIntent({
      id: "business.updateUnit",
      label: "Update Operating Unit",
      description: "Update an operating unit handle, kind, currency, steward, region tag, or notes.",
      category: "entity",
      targetEntityId: "business.unit",
      includeExtensionTraitFields: true,
      summaryTemplate: "Updated operating unit {alias}",
      fields: [
        { name: "unitId", label: "Operating Unit", type: "ref", refEntity: "business.unit", required: true },
        { name: "alias", label: "Alias", type: "string", required: true, placeholder: "@main-depot" },
        {
          name: "unitKind",
          label: "Kind",
          type: "enum",
          required: true,
          options: ["storefront", "warehouse", "workshop", "desk"],
          defaultValue: "warehouse",
        },
        {
          name: "unitCurrency",
          label: "Currency",
          type: "enum",
          required: true,
          options: ["USD", "EUR", "GBP", "NZD", "AUD", "CAD"],
          defaultValue: "USD",
        },
        { name: "stewardAlias", label: "Steward", type: "string", required: true, placeholder: "@ops-lead" },
        { name: "regionTag", label: "Region", type: "string", placeholder: "#metro-north" },
        { name: "notes", label: "Notes", type: "text", placeholder: "Optional unit notes" },
      ],
    }),
    defineIntent({
      id: "business.classifyCounterparty",
      label: "Classify Counterparty",
      description: "Assign commercial role, currency, and account tier to a Directory @alias.",
      category: "entity",
      targetEntityId: "core.contact",
      summaryTemplate: "Classified {contactId} as {commercialRole} ({accountTier})",
      fields: [
        { name: "contactId", label: "Account", type: "ref", refEntity: "core.contact", required: true },
        {
          name: "commercialRole",
          label: "Commercial Role",
          type: "enum",
          required: true,
          options: ["customer", "supplier", "vendor", "carrier", "partner"],
          defaultValue: "customer",
        },
        {
          name: "currencyCode",
          label: "Currency",
          type: "enum",
          required: true,
          options: ["USD", "EUR", "GBP", "NZD", "AUD", "CAD"],
          defaultValue: "USD",
        },
        {
          name: "accountTier",
          label: "Tier",
          type: "enum",
          required: true,
          options: ["standard", "preferred", "wholesale", "key"],
          defaultValue: "standard",
        },
      ],
    }),
    defineIntent({
      id: "business.createOrder",
      label: "New Order",
      description: "Record a sales or purchase order commitment for an operating unit.",
      category: "register",
      targetEntityId: "business.order",
      supportsEffectiveDate: true,
      summaryTemplate: "Created {direction} order {orderCode} ({totalAmount})",
      fields: [
        { name: "orderCode", label: "Order #", type: "string", required: true, placeholder: "ORD-2003" },
        {
          name: "direction",
          label: "Direction",
          type: "enum",
          required: true,
          options: ["sale", "purchase"],
          defaultValue: "sale",
        },
        { name: "counterpartyRef", label: "Counterparty", type: "ref", refEntity: "core.contact", required: true },
        { name: "unitRef", label: "Operating Unit", type: "ref", refEntity: "business.unit", required: true },
        { name: "summary", label: "Summary", type: "string", required: true, placeholder: "Order scope" },
        { name: "totalAmount", label: "Total Amount", type: "currency", required: true, min: 0, step: 0.01 },
        { name: "effectiveDate", label: "Order Date", type: "date", required: true },
        { name: "dueDate", label: "Due Date", type: "date", required: true },
        {
          name: "status",
          label: "Initial Status",
          type: "enum",
          options: ["draft", "confirmed"],
          defaultValue: "confirmed",
        },
      ],
    }),
    defineIntent({
      id: "business.advanceOrder",
      label: "Advance Order",
      description: "Move an order through confirmed, fulfilled, billed, or cancelled states.",
      category: "register",
      supportsEffectiveDate: true,
      summaryTemplate: "Moved order {orderRef} to {nextStatus}",
      fields: [
        { name: "orderRef", label: "Order", type: "ref", refEntity: "business.order", required: true },
        {
          name: "nextStatus",
          label: "Next Status",
          type: "enum",
          required: true,
          options: ["confirmed", "fulfilled", "billed", "cancelled"],
          defaultValue: "fulfilled",
        },
        { name: "effectiveDate", label: "Effective Date", type: "date", required: true },
        { name: "note", label: "Note", type: "string", placeholder: "Dispatched or billed reference" },
      ],
    }),
    defineIntent({
      id: "business.recordExpense",
      label: "Record Expense",
      description: "Log an operating expense or vendor bill against an operating unit.",
      category: "register",
      targetEntityId: "business.expense",
      supportsEffectiveDate: true,
      summaryTemplate: "Recorded expense {expenseCode} ({amount})",
      fields: [
        { name: "expenseCode", label: "Expense #", type: "string", required: true, placeholder: "EXP-3003" },
        { name: "vendorRef", label: "Vendor", type: "ref", refEntity: "core.contact", required: true },
        { name: "unitRef", label: "Operating Unit", type: "ref", refEntity: "business.unit", required: true },
        {
          name: "costCategory",
          label: "Category",
          type: "enum",
          required: true,
          options: ["materials", "freight", "tools", "rent", "services", "utilities"],
          defaultValue: "materials",
        },
        { name: "amount", label: "Amount", type: "currency", required: true, min: 0.01, step: 0.01 },
        { name: "effectiveDate", label: "Expense Date", type: "date", required: true },
        { name: "dueDate", label: "Due Date", type: "date", required: true },
        { name: "note", label: "Note", type: "string", placeholder: "Optional context" },
      ],
    }),
    defineIntent({
      id: "business.payExpense",
      label: "Pay Expense",
      description: "Mark an open expense paid and post its outflow to Operating Cashflow.",
      category: "register",
      supportsEffectiveDate: true,
      summaryTemplate: "Paid expense {expenseRef} via {method}",
      fields: [
        { name: "expenseRef", label: "Expense", type: "ref", refEntity: "business.expense", required: true },
        {
          name: "method",
          label: "Method",
          type: "enum",
          required: true,
          options: ["bank", "card", "cash"],
          defaultValue: "bank",
        },
        { name: "effectiveDate", label: "Payment Date", type: "date", required: true },
        { name: "reference", label: "Reference", type: "string", placeholder: "PAY-3001" },
      ],
    }),
  ],
  registers: [
    defineRegister({
      id: "business.commitmentLedger",
      label: "Order Pipeline",
      description: "Open sales and purchase order commitments and fulfilled totals per operating unit.",
      columns: [
        { key: "unitAlias", label: "Unit", format: "text" },
        { key: "openSales", label: "Open Sales", format: "number" },
        { key: "openPurchases", label: "Open Purchases", format: "number" },
        { key: "fulfilledOrders", label: "Fulfilled", format: "number" },
        { key: "salesPipeline", label: "Sales Pipeline", format: "currency" },
        { key: "purchasePipeline", label: "Purchase Pipeline", format: "currency" },
        { key: "status", label: "Status", format: "badge" },
        { key: "lastDate", label: "Last Move", format: "date" },
      ],
    }),
    defineRegister({
      id: "business.cashflowLedger",
      label: "Operating Cashflow",
      description: "Deterministic inflows, outflows, and net operating position per unit.",
      columns: [
        { key: "unitAlias", label: "Unit", format: "text" },
        { key: "inflows", label: "Inflows", format: "currency" },
        { key: "outflows", label: "Outflows", format: "currency" },
        { key: "netCashflow", label: "Net Cashflow", format: "currency" },
        { key: "standing", label: "Standing", format: "badge" },
        { key: "lastDate", label: "Last Move", format: "date" },
      ],
    }),
  ],
});

export function reduceCommitmentLedger(
  sortedEntries: RegisterEntry[],
  entities: Record<string, Record<string, EntityRecord>>,
): RegisterRow[] {
  const byOrder = new Map<
    string,
    { unitRef: string; direction: string; status: string; amount: number; lastDate: string }
  >();

  for (const entry of sortedEntries) {
    const orderId = String(entry.data.orderId ?? "");
    if (!orderId) continue;
    const prev = byOrder.get(orderId);
    byOrder.set(orderId, {
      unitRef: String(entry.data.unitRef ?? prev?.unitRef ?? entry.groupKey),
      direction: String(entry.data.direction ?? prev?.direction ?? "sale"),
      status: String(entry.data.status ?? prev?.status ?? "confirmed"),
      amount: entry.data.amount !== undefined ? Number(entry.data.amount) : (prev?.amount ?? 0),
      lastDate: entry.effectiveDate,
    });
  }

  const buckets = new Map<
    string,
    {
      unitRef: string;
      openSales: number;
      openPurchases: number;
      fulfilledOrders: number;
      salesPipeline: number;
      purchasePipeline: number;
      lastDate: string;
    }
  >();

  for (const ord of byOrder.values()) {
    const b = buckets.get(ord.unitRef) ?? {
      unitRef: ord.unitRef,
      openSales: 0,
      openPurchases: 0,
      fulfilledOrders: 0,
      salesPipeline: 0,
      purchasePipeline: 0,
      lastDate: ord.lastDate,
    };

    if (ord.status === "draft" || ord.status === "confirmed") {
      if (ord.direction === "sale") {
        b.openSales += 1;
        b.salesPipeline += ord.amount;
      } else {
        b.openPurchases += 1;
        b.purchasePipeline += ord.amount;
      }
    } else if (ord.status === "fulfilled" || ord.status === "billed") {
      b.fulfilledOrders += 1;
    }
    if (ord.lastDate > b.lastDate) b.lastDate = ord.lastDate;
    buckets.set(ord.unitRef, b);
  }

  const units = entities["business.unit"] ?? {};
  const rows: RegisterRow[] = [];
  for (const b of buckets.values()) {
    const status = b.openSales > 0 || b.openPurchases > 0 ? "Active" : "Idle";
    rows.push({
      groupKey: b.unitRef,
      values: {
        unitRef: b.unitRef,
        unitAlias: String(units[b.unitRef]?.data.alias ?? b.unitRef),
        openSales: b.openSales,
        openPurchases: b.openPurchases,
        fulfilledOrders: b.fulfilledOrders,
        salesPipeline: round2(b.salesPipeline),
        purchasePipeline: round2(b.purchasePipeline),
        status,
        lastDate: b.lastDate,
      },
    });
  }

  return rows.sort((a, b) =>
    String(a.values.unitAlias).localeCompare(String(b.values.unitAlias)),
  );
}

export function reduceCashflowLedger(
  sortedEntries: RegisterEntry[],
  entities: Record<string, Record<string, EntityRecord>>,
): RegisterRow[] {
  const seenOrders = new Set<string>();
  const buckets = new Map<
    string,
    { unitId: string; inflows: number; outflows: number; lastDate: string }
  >();

  for (const entry of sortedEntries) {
    const orderId = String(entry.data.orderId ?? "");
    const kind = String(entry.data.kind ?? "inflow");
    if (orderId && kind !== "reverse-inflow" && kind !== "reverse-outflow") {
      if (seenOrders.has(orderId)) continue;
      seenOrders.add(orderId);
    }
    if (orderId && (kind === "reverse-inflow" || kind === "reverse-outflow")) {
      if (!seenOrders.has(orderId)) continue;
      seenOrders.delete(orderId);
    }

    const unitId = String(entry.data.unitId ?? entry.groupKey ?? "__general__");
    const amount = Math.max(0, Number(entry.data.amount ?? 0));

    const b = buckets.get(unitId) ?? {
      unitId,
      inflows: 0,
      outflows: 0,
      lastDate: entry.effectiveDate,
    };

    if (kind === "inflow") b.inflows += amount;
    else if (kind === "outflow") b.outflows += amount;
    else if (kind === "reverse-inflow") b.inflows = Math.max(0, b.inflows - amount);
    else if (kind === "reverse-outflow") b.outflows = Math.max(0, b.outflows - amount);
    b.lastDate = entry.effectiveDate;
    buckets.set(unitId, b);
  }

  const units = entities["business.unit"] ?? {};
  const rows: RegisterRow[] = [];
  for (const b of buckets.values()) {
    const inflows = round2(b.inflows);
    const outflows = round2(b.outflows);
    const netCashflow = round2(inflows - outflows);
    const standing = netCashflow > 0 ? "Positive" : netCashflow < 0 ? "Deficit" : "Even";
    rows.push({
      groupKey: b.unitId,
      values: {
        unitId: b.unitId,
        unitAlias: b.unitId === "__general__" ? "@general" : String(units[b.unitId]?.data.alias ?? b.unitId),
        inflows,
        outflows,
        netCashflow,
        standing,
        lastDate: b.lastDate,
      },
    });
  }

  return rows.sort((a, b) =>
    String(a.values.unitAlias).localeCompare(String(b.values.unitAlias)),
  );
}

export const businessHandler = defineAppHandler(businessApp, {
  appId: "business",
  applyEvent(event, ctx) {
    if (event.intentId === "business.createUnit") {
      ctx.upsertEntity("business.unit", event.id, event.payload, event);
    } else if (event.intentId === "business.updateUnit") {
      const unitId = String(event.payload.unitId ?? "");
      if (!unitId || !ctx.entities["business.unit"]?.[unitId]) return;
      const { unitId: _id, ...patch } = event.payload;
      ctx.upsertEntity("business.unit", unitId, patch, event);
    } else if (event.intentId === "business.classifyCounterparty") {
      const contactId = String(event.payload.contactId ?? "");
      if (!contactId || !ctx.entities["core.contact"]?.[contactId]) return;
      ctx.upsertEntity(
        "core.contact",
        contactId,
        {
          commercialRole: String(event.payload.commercialRole ?? "customer"),
          currencyCode: String(event.payload.currencyCode ?? "USD"),
          accountTier: String(event.payload.accountTier ?? "standard"),
        },
        event,
      );
    } else if (event.intentId === "business.createOrder") {
      const unitRef = String(event.payload.unitRef ?? "");
      const direction = String(event.payload.direction ?? "sale");
      const totalAmount = round2(Math.max(0, Number(event.payload.totalAmount ?? 0)));
      const status = String(event.payload.status ?? "confirmed");
      ctx.upsertEntity("business.order", event.id, { ...event.payload, totalAmount, status }, event);
      if (unitRef) {
        ctx.emitRegisterEntry("business.commitmentLedger", unitRef, event, {
          orderId: event.id,
          unitRef,
          direction,
          status,
          amount: totalAmount,
        });
      }
    } else if (event.intentId === "business.advanceOrder") {
      const orderRef = String(event.payload.orderRef ?? "");
      const ord = ctx.entities["business.order"]?.[orderRef];
      if (!ord || ord.data.status === "cancelled") return;
      const nextStatus = String(event.payload.nextStatus ?? "fulfilled");
      const unitRef = String(ord.data.unitRef ?? "");
      const direction = String(ord.data.direction ?? "sale");
      const totalAmount = round2(Math.max(0, Number(ord.data.totalAmount ?? 0)));

      ctx.upsertEntity(
        "business.order",
        orderRef,
        {
          status: nextStatus,
          ...(event.payload.note ? { note: String(event.payload.note) } : {}),
        },
        event,
      );

      if (unitRef) {
        ctx.emitRegisterEntry("business.commitmentLedger", unitRef, event, {
          orderId: orderRef,
          unitRef,
          direction,
          status: nextStatus,
          amount: totalAmount,
        });

        if (nextStatus === "fulfilled" || nextStatus === "billed") {
          ctx.emitRegisterEntry("business.cashflowLedger", unitRef, event, {
            orderId: orderRef,
            unitId: unitRef,
            kind: direction === "sale" ? "inflow" : "outflow",
            amount: totalAmount,
            reference: String(ord.data.orderCode ?? ""),
          });
        } else if (
          nextStatus === "cancelled" &&
          (ord.data.status === "fulfilled" || ord.data.status === "billed")
        ) {
          ctx.emitRegisterEntry("business.cashflowLedger", unitRef, event, {
            orderId: orderRef,
            unitId: unitRef,
            kind: direction === "sale" ? "reverse-inflow" : "reverse-outflow",
            amount: totalAmount,
            reference: String(ord.data.orderCode ?? ""),
          });
        }
      }
    } else if (event.intentId === "business.recordExpense") {
      const amount = round2(Math.max(0, Number(event.payload.amount ?? 0)));
      ctx.upsertEntity("business.expense", event.id, { ...event.payload, amount, status: "open" }, event);
    } else if (event.intentId === "business.payExpense") {
      const expenseRef = String(event.payload.expenseRef ?? "");
      const exp = ctx.entities["business.expense"]?.[expenseRef];
      if (!exp || exp.data.status !== "open") return;
      const unitRef = String(exp.data.unitRef ?? "__general__");
      const amount = round2(Math.max(0, Number(exp.data.amount ?? 0)));
      ctx.upsertEntity(
        "business.expense",
        expenseRef,
        {
          status: "paid",
          paidDate: event.effectiveDate,
          paymentMethod: String(event.payload.method ?? "bank"),
          ...(event.payload.reference ? { paymentRef: String(event.payload.reference) } : {}),
        },
        event,
      );
      ctx.emitRegisterEntry("business.cashflowLedger", unitRef, event, {
        unitId: unitRef,
        kind: "outflow",
        amount,
        reference: String(exp.data.expenseCode ?? ""),
      });
    }
  },
  reduceRegister(registerId, sortedEntries, entities) {
    if (registerId === "business.commitmentLedger") {
      return reduceCommitmentLedger(sortedEntries, entities);
    }
    if (registerId === "business.cashflowLedger") {
      return reduceCashflowLedger(sortedEntries, entities);
    }
    return [];
  },
});

export const businessPackage = defineAppPackage({
  def: businessApp,
  handler: businessHandler,
  envelope: {
    safeIntents: ["business.createOrder", "business.recordExpense"],
    translators: [
      (input) => {
        if (input.kind !== "order" && input.sourceEntityId !== "business.order") return null;
        const senderHandle = normalizeHandle(input.fromAlias) || `@${input.fromCell}`;
        const today = new Date().toISOString().slice(0, 10);
        const d = input.recordData ?? {};
        const srcDir = String(d.direction ?? "purchase");
        const flippedDir = srcDir === "purchase" ? "sale" : "purchase";
        const orderCode = String(d.orderCode ?? `ORD-${Date.now().toString(36).slice(-4).toUpperCase()}`);
        const totalAmount = Math.max(0, Number(d.totalAmount ?? 0));
        const dueDate =
          typeof d.dueDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d.dueDate) ? d.dueDate : today;
        const summaryText = String(
          d.summary ?? input.message ?? `Cross-space ${flippedDir} order ${orderCode}`,
        );
        return {
          kind: "order",
          summary: `${srcDir === "purchase" ? "Purchase Order" : "Sales Order"} ${orderCode}: ${summaryText} (${totalAmount})`,
          suggestedIntentId: "business.createOrder",
          suggestedPayload: {
            orderCode,
            direction: flippedDir,
            counterpartyRef: senderHandle,
            summary: `${summaryText} (from @${input.fromCell})`,
            totalAmount,
            effectiveDate: today,
            dueDate,
            status: "draft",
          },
        };
      },
      (input) => {
        if (input.kind !== "invoice" && input.sourceEntityId !== "invoicing.invoice") return null;
        const senderHandle = normalizeHandle(input.fromAlias) || `@${input.fromCell}`;
        const today = new Date().toISOString().slice(0, 10);
        const d = input.recordData ?? {};
        const invNo = String(d.invoiceNumber ?? `INV-${Date.now().toString(36).slice(-4).toUpperCase()}`);
        const totalAmount = Math.max(0.01, Number(d.totalAmount ?? 1));
        const dueDate =
          typeof d.dueDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d.dueDate) ? d.dueDate : today;
        return {
          kind: "invoice",
          summary: `Invoice ${invNo} from ${senderHandle} (@${input.fromCell}) for ${totalAmount}`,
          suggestedIntentId: "business.recordExpense",
          suggestedPayload: {
            expenseCode: `BILL-${invNo}`,
            vendorRef: senderHandle,
            costCategory: "materials",
            amount: totalAmount,
            effectiveDate: today,
            dueDate,
            note: `Inbound invoice ${invNo} from ${senderHandle} (@${input.fromCell})`,
          },
        };
      },
    ],
    prepareInboundIntent: async (ctx) => {
      if (ctx.intentId !== "business.createOrder" && ctx.intentId !== "business.recordExpense") {
        return null;
      }
      const nextPayload: Record<string, unknown> = { ...ctx.payload };
      let units = Object.values(ctx.engine.computeProjection().entities["business.unit"] ?? {});
      if (
        units.length === 0 &&
        ctx.engine.schema.intents["business.createUnit"] &&
        ctx.isIntentAllowed("business.createUnit")
      ) {
        await ctx.engine.dispatchIntent({
          intentId: "business.createUnit",
          actor: ctx.actor,
          payload: {
            alias: `@${ctx.cellId}-ops`,
            unitKind: "warehouse",
            unitCurrency: "USD",
            stewardAlias: ctx.actor.alias,
          },
        });
        units = Object.values(ctx.engine.computeProjection().entities["business.unit"] ?? {});
      }
      if (!nextPayload.unitRef && units[0]) {
        nextPayload.unitRef = units[0].id;
      }
      if (ctx.intentId === "business.createOrder") {
        nextPayload.counterpartyRef = ctx.partnerContactId || ctx.partnerHandle;
      } else {
        nextPayload.vendorRef = ctx.partnerContactId || ctx.partnerHandle;
      }
      nextPayload.__autoCreateHandle = true;
      return { ok: true, payload: nextPayload };
    },
  },
  seedIntents: [
    {
      intentId: "business.createUnit",
      effectiveDate: "2026-01-02",
      payload: {
        __eventId: "unit-main",
        alias: "@main-depot",
        unitKind: "warehouse",
        unitCurrency: "USD",
        stewardAlias: "@ops-lead",
        regionTag: "#central",
        notes: "Primary fulfillment warehouse and staging bay.",
      },
    },
    {
      intentId: "business.createUnit",
      effectiveDate: "2026-01-02",
      payload: {
        __eventId: "unit-west",
        alias: "@west-shop",
        unitKind: "storefront",
        unitCurrency: "USD",
        stewardAlias: "@sales-lead",
        regionTag: "#westside",
        notes: "Counter pickups and direct orders.",
      },
    },
    {
      intentId: "business.classifyCounterparty",
      effectiveDate: "2026-01-03",
      payload: {
        contactId: "acct-northwind",
        commercialRole: "customer",
        currencyCode: "USD",
        accountTier: "wholesale",
      },
    },
    {
      intentId: "business.classifyCounterparty",
      effectiveDate: "2026-01-03",
      payload: {
        contactId: "acct-pacific",
        commercialRole: "supplier",
        currencyCode: "USD",
        accountTier: "preferred",
      },
    },
    {
      intentId: "business.createOrder",
      effectiveDate: "2026-01-09",
      payload: {
        __eventId: "ord-2001",
        orderCode: "ORD-2001",
        direction: "sale",
        counterpartyRef: "acct-northwind",
        unitRef: "unit-main",
        summary: "Regional gateway starter bundle",
        totalAmount: 2400,
        effectiveDate: "2026-01-09",
        dueDate: "2026-01-24",
        status: "confirmed",
      },
    },
    {
      intentId: "business.advanceOrder",
      effectiveDate: "2026-01-13",
      payload: {
        orderRef: "ord-2001",
        nextStatus: "fulfilled",
        effectiveDate: "2026-01-13",
        note: "Shipped via regional carrier.",
      },
    },
    {
      intentId: "business.createOrder",
      effectiveDate: "2026-01-14",
      payload: {
        __eventId: "ord-2002",
        orderCode: "ORD-2002",
        direction: "purchase",
        counterpartyRef: "acct-pacific",
        unitRef: "unit-main",
        summary: "Replenishment batch of enclosures",
        totalAmount: 920,
        effectiveDate: "2026-01-14",
        dueDate: "2026-01-30",
        status: "confirmed",
      },
    },
    {
      intentId: "business.recordExpense",
      effectiveDate: "2026-01-11",
      payload: {
        __eventId: "exp-3001",
        expenseCode: "EXP-3001",
        vendorRef: "acct-pacific",
        unitRef: "unit-main",
        costCategory: "freight",
        amount: 340,
        effectiveDate: "2026-01-11",
        dueDate: "2026-01-20",
        note: "Inbound pallet freight charge.",
      },
    },
    {
      intentId: "business.payExpense",
      effectiveDate: "2026-01-15",
      payload: {
        expenseRef: "exp-3001",
        method: "bank",
        effectiveDate: "2026-01-15",
        reference: "PAY-3001",
      },
    },
    {
      intentId: "business.recordExpense",
      effectiveDate: "2026-01-17",
      payload: {
        __eventId: "exp-3002",
        expenseCode: "EXP-3002",
        vendorRef: "acct-pacific",
        unitRef: "unit-west",
        costCategory: "utilities",
        amount: 185,
        effectiveDate: "2026-01-17",
        dueDate: "2026-02-01",
        note: "Monthly storefront power and internet.",
      },
    },
  ],
});

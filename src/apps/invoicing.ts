/**
 * App: Invoicing & Accounts Receivable Ledger
 * Demonstrates zero-fork cross-app composition:
 *   1. Attaches `invoicing.billable` trait onto `core.contact` via traitExtensions.
 *   2. Invoices post entries to BOTH `invoicing.arLedger` AND `inventory.stockLedger`.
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

export const invoicingApp = defineApp({
  id: "invoicing",
  version: "0.2.0",
  label: "Invoices & Payments",
  description: "Bill accounts, record payments, and keep stock and balances automatically in sync.",
  category: "business",
  scope: {
    optionalBridges: ["business"],
  },
  dependencies: ["core", "inventory"],
  uiModuleUrl: "/apps/business-ui.js",
  capabilities: {
    emitRegisters: ["inventory.stockLedger", "business.cashflowLedger"],
  },
  traits: [
    defineTrait({
      id: "invoicing.billable",
      label: "Billable",
      description: "Extends contacts with credit limits and payment terms without modifying core.",
      fields: [
        {
          name: "creditLimit",
          label: "Credit Limit",
          type: "currency",
          min: 0,
          step: 0.01,
          defaultValue: 5000,
        },
        {
          name: "paymentTermsDays",
          label: "Payment Terms (Days)",
          type: "integer",
          min: 0,
          max: 365,
          defaultValue: 30,
        },
      ],
      listColumns: [
        { field: "creditLimit", label: "Credit Limit", format: "currency" },
        { field: "paymentTermsDays", label: "Terms (Days)", format: "number" },
      ],
    }),
  ],
  traitExtensions: [
    {
      targetEntityId: "core.contact",
      traitId: "invoicing.billable",
    },
  ],
  entities: [
    defineEntity({
      id: "invoicing.invoice",
      label: "Invoice",
      pluralLabel: "Invoices",
      description: "Customer invoices that atomically post to AR Ledger and optionally ship stock.",
      titleField: "invoiceNumber",
      traits: ["core.timestamped", "core.commentable"],
      createIntentId: "invoicing.createInvoice",
      actionIntentIds: ["invoicing.recordPayment"],
      fields: [
        { name: "invoiceNumber", label: "Invoice #", type: "string", required: true, placeholder: "INV-1001" },
        { name: "customerId", label: "Customer", type: "ref", refEntity: "core.contact", required: true },
        { name: "productId", label: "Product", type: "ref", refEntity: "inventory.product", required: true },
        { name: "warehouse", label: "Ship From Warehouse", type: "string", defaultValue: "Main" },
        { name: "quantity", label: "Quantity", type: "number", required: true, min: 0.01, step: 1 },
        { name: "unitPrice", label: "Unit Price", type: "currency", required: true, min: 0, step: 0.01 },
        { name: "dueDate", label: "Due Date", type: "date", required: true },
      ],
      listColumns: [
        { field: "invoiceNumber", label: "Invoice #", format: "text" },
        { field: "customerId", label: "Customer", format: "ref" },
        { field: "productId", label: "Product", format: "ref" },
        { field: "quantity", label: "Qty", format: "number" },
        { field: "totalAmount", label: "Total", format: "currency" },
        { field: "dueDate", label: "Due Date", format: "date" },
      ],
    }),
  ],
  intents: [
    defineIntent({
      id: "invoicing.createInvoice",
      label: "Create Invoice",
      description: "Send a bill — automatically updates what the customer owes and deducts stock.",
      category: "register",
      targetEntityId: "invoicing.invoice",
      supportsEffectiveDate: true,
      summaryTemplate: "Sent invoice {invoiceNumber} to {customerId} ({quantity} × {unitPrice})",
      fields: [
        { name: "invoiceNumber", label: "Invoice #", type: "string", required: true, placeholder: "INV-1002" },
        { name: "customerId", label: "Customer", type: "ref", refEntity: "core.contact", required: true },
        { name: "productId", label: "Product", type: "ref", refEntity: "inventory.product", required: true },
        {
          name: "warehouse",
          label: "Ship From Warehouse",
          type: "string",
          defaultValue: "Main",
          hint: "Leave blank to skip automatic stock deduction",
        },
        { name: "quantity", label: "Quantity", type: "number", required: true, min: 0.01, step: 1 },
        { name: "unitPrice", label: "Unit Price", type: "currency", required: true, min: 0, step: 0.01 },
        { name: "effectiveDate", label: "Invoice Date", type: "date", required: true },
        { name: "dueDate", label: "Due Date", type: "date", required: true },
      ],
    }),
    defineIntent({
      id: "invoicing.recordPayment",
      label: "Record Payment",
      description: "Log money received from a customer to update their remaining balance.",
      category: "register",
      supportsEffectiveDate: true,
      summaryTemplate: "Recorded {amount} {method} payment from {customerId}",
      fields: [
        { name: "customerId", label: "Customer", type: "ref", refEntity: "core.contact", required: true },
        { name: "amount", label: "Amount", type: "currency", required: true, min: 0.01, step: 0.01 },
        {
          name: "method",
          label: "Method",
          type: "enum",
          required: true,
          options: ["bank", "card", "cash"],
          defaultValue: "bank",
        },
        { name: "effectiveDate", label: "Payment Date", type: "date", required: true },
        { name: "reference", label: "Reference", type: "string", placeholder: "PAY-2026-001" },
      ],
    }),
  ],
  registers: [
    defineRegister({
      id: "invoicing.arLedger",
      label: "Customer Balances",
      description: "Total billed, paid, and still owed by each customer.",
      columns: [
        { key: "accountAlias", label: "Account", format: "text" },
        { key: "invoiced", label: "Invoiced", format: "currency" },
        { key: "paid", label: "Paid", format: "currency" },
        { key: "balanceDue", label: "Balance Due", format: "currency" },
        { key: "creditLimit", label: "Credit Limit", format: "currency" },
        { key: "status", label: "Status", format: "badge" },
        { key: "lastDate", label: "Last Activity", format: "date" },
      ],
    }),
  ],
});

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function reduceArLedger(
  sortedEntries: RegisterEntry[],
  entities: Record<string, Record<string, EntityRecord>>,
): RegisterRow[] {
  const buckets = new Map<
    string,
    { customerId: string; invoiced: number; paid: number; entries: number; lastDate: string }
  >();

  for (const entry of sortedEntries) {
    const customerId = String(entry.data.customerId ?? entry.groupKey);
    const kind = String(entry.data.kind ?? "invoice");
    const amount = Number(entry.data.amount ?? 0);

    const existing = buckets.get(customerId) ?? {
      customerId,
      invoiced: 0,
      paid: 0,
      entries: 0,
      lastDate: entry.effectiveDate,
    };

    if (kind === "invoice") {
      existing.invoiced += amount;
    } else {
      existing.paid += amount;
    }
    existing.entries += 1;
    existing.lastDate = entry.effectiveDate;
    buckets.set(customerId, existing);
  }

  const contacts = entities["core.contact"] ?? {};
  const rows: RegisterRow[] = [];

  for (const [customerId, state] of buckets.entries()) {
    const contact = contacts[customerId];
    const balanceDue = round2(state.invoiced - state.paid);
    const creditLimit = Number(contact?.data.creditLimit ?? 0);
    let status = "Settled";
    if (balanceDue > 0) status = "Open";
    if (balanceDue < 0) status = "Credit";

    rows.push({
      groupKey: customerId,
      values: {
        customerId,
        accountAlias: String(contact?.data.alias ?? customerId),
        invoiced: round2(state.invoiced),
        paid: round2(state.paid),
        balanceDue,
        creditLimit,
        status,
        entries: state.entries,
        lastDate: state.lastDate,
      },
    });
  }

  return rows.sort((a, b) =>
    String(a.values.accountAlias).localeCompare(String(b.values.accountAlias)),
  );
}

export const invoicingHandler = defineAppHandler(invoicingApp, {
  appId: "invoicing",
  applyEvent(event, ctx) {
    if (event.intentId === "invoicing.createInvoice") {
      const qty = Number(event.payload.quantity ?? 0);
      const unitPrice = Number(event.payload.unitPrice ?? 0);
      const totalAmount = round2(qty * unitPrice);
      const customerId = String(event.payload.customerId ?? "");
      const productId = String(event.payload.productId ?? "");
      const warehouse = typeof event.payload.warehouse === "string" ? event.payload.warehouse.trim() : "";

      ctx.upsertEntity(
        "invoicing.invoice",
        event.id,
        {
          ...event.payload,
          totalAmount,
        },
        event,
      );

      // Post debit to AR Ledger
      ctx.emitRegisterEntry("invoicing.arLedger", customerId, event, {
        customerId,
        kind: "invoice",
        amount: totalAmount,
        reference: String(event.payload.invoiceNumber ?? ""),
      });

      // Cross-app composition: also ship stock from inventory.stockLedger
      if (warehouse && productId && qty > 0) {
        ctx.emitRegisterEntry("inventory.stockLedger", `${productId}::${warehouse}`, event, {
          productId,
          warehouse,
          direction: "out",
          quantity: qty,
          reference: String(event.payload.invoiceNumber ?? ""),
        });
      }
    } else if (event.intentId === "invoicing.recordPayment") {
      const customerId = String(event.payload.customerId ?? "");
      const amount = Number(event.payload.amount ?? 0);
      const reference = String(event.payload.reference ?? "");
      ctx.emitRegisterEntry("invoicing.arLedger", customerId, event, {
        customerId,
        kind: "payment",
        amount,
        method: String(event.payload.method ?? "bank"),
        reference,
      });

      // Optional cross-app bridge: post payment inflow to Business Operations cashflow when installed
      if (ctx.schema.registers["business.cashflowLedger"]) {
        const unitIds = Object.keys(ctx.entities["business.unit"] ?? {});
        const unitId = unitIds[0] ?? "__general__";
        ctx.emitRegisterEntry("business.cashflowLedger", unitId, event, {
          unitId,
          kind: "inflow",
          amount,
          reference,
        });
      }
    }
  },
  reduceRegister(registerId, sortedEntries, entities) {
    if (registerId === "invoicing.arLedger") {
      return reduceArLedger(sortedEntries, entities);
    }
    return [];
  },
});

export const invoicingPackage = defineAppPackage({
  def: invoicingApp,
  handler: invoicingHandler,
  seedIntents: [
    {
      intentId: "invoicing.createInvoice",
      effectiveDate: "2026-01-16",
      payload: {
        __eventId: "invoice-1001",
        invoiceNumber: "INV-1001",
        customerId: "acct-northwind",
        productId: "item-gateway-kit",
        warehouse: "Main",
        quantity: 8,
        unitPrice: 420,
        effectiveDate: "2026-01-16",
        dueDate: "2026-02-15",
      },
    },
    {
      intentId: "invoicing.recordPayment",
      effectiveDate: "2026-01-20",
      payload: {
        customerId: "acct-northwind",
        amount: 1500,
        method: "bank",
        effectiveDate: "2026-01-20",
        reference: "PAY-2026-019",
      },
    },
  ],
});

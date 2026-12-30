// Business Apps (inventory + invoicing + business) — Tactile Ops Workbench, Split Cashflow Desk & Conveyor
// Direct 1-click stock steppers, 1-click AR collection, inline billing, and 1-click order stage progression.

/** @type {any} */
let _scopedUi = null;
function getUI() {
  return _scopedUi;
}

const BUSINESS_CSS = `
/* ---------- Whole-UI Operations & Commerce OS Shell ---------- */
.ops-shell {
  display: grid;
  grid-template-columns: 236px minmax(0, 1fr);
  min-block-size: calc(100dvh - 2.6rem);
}
.ops-sidebar {
  position: sticky;
  inset-block-start: 2.6rem;
  block-size: calc(100dvh - 2.6rem);
  background: color-mix(in srgb, var(--surface) 92%, var(--bg));
  border-inline-end: 1px solid var(--border);
  padding: 0.95rem 0.75rem;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 0.85rem;
  overflow-y: auto;
}
.ops-brand {
  display: flex;
  align-items: center;
  gap: 0.58rem;
  padding: 0.25rem 0.5rem 0.55rem;
  border-block-end: 1px solid var(--border);
}
.ops-brand-icon {
  inline-size: 1.95rem;
  block-size: 1.95rem;
  border-radius: 9px;
  background: linear-gradient(135deg, #0284c7, #0369a1);
  color: #fff;
  display: grid;
  place-items: center;
  font-weight: 800;
  font-size: 0.88rem;
  flex-shrink: 0;
}
.ops-nav-group {
  display: flex;
  flex-direction: column;
  gap: 0.16rem;
  margin-block-start: 0.55rem;
}
.ops-nav-heading {
  font-size: 0.67rem;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.07em;
  color: var(--muted);
  padding: 0.15rem 0.55rem;
}
.ops-nav-btn {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  inline-size: 100%;
  padding: 0.44rem 0.62rem;
  border-radius: 9px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--text);
  font: inherit;
  font-size: 0.84rem;
  font-weight: 600;
  text-align: start;
  cursor: pointer;
}
.ops-nav-btn:hover {
  background: var(--surface-alt);
}
.ops-nav-btn[aria-current="page"] {
  background: color-mix(in srgb, #0284c7 12%, var(--surface-alt));
  color: #0284c7;
  font-weight: 750;
  box-shadow: inset 3px 0 0 #0284c7;
}
.ops-stage {
  padding: 1.15rem 1.45rem 2.5rem;
  min-inline-size: 0;
  max-inline-size: 1360px;
}
.ops-kpi-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 205px), 1fr));
  gap: 0.8rem;
}
.ops-kpi-card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 15px;
  padding: 0.9rem 1.05rem;
  display: flex;
  flex-direction: column;
  gap: 0.32rem;
  text-align: start;
  font: inherit;
  color: var(--text);
  cursor: pointer;
  box-shadow: var(--shadow-sm);
}
.ops-kpi-card:hover {
  border-color: color-mix(in srgb, #0284c7 50%, var(--border));
}
.ops-kpi-label {
  font-size: 0.72rem;
  font-weight: 750;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--muted);
}
.ops-kpi-val {
  font-size: 1.45rem;
  font-weight: 850;
  font-variant-numeric: tabular-nums;
}
.ops-desk-split {
  display: grid;
  grid-template-columns: minmax(0, 1.25fr) minmax(290px, 0.9fr);
  gap: 1rem;
  align-items: start;
}
@media (max-width: 980px) {
  .ops-desk-split {
    grid-template-columns: minmax(0, 1fr);
  }
}
@media (max-width: 820px) {
  .ops-shell {
    grid-template-columns: minmax(0, 1fr);
  }
  .ops-sidebar {
    display: none;
  }
  .ops-stage {
    padding: 0.85rem 0.8rem 5rem;
  }
}

.app-biz-shell {
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
}
.app-biz-ribbon {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.65rem 1rem;
  padding: 0.7rem 0.95rem;
  border-radius: 14px;
  border: 1px solid var(--border);
  background: linear-gradient(135deg, color-mix(in srgb, #0284c7 8%, var(--surface)), var(--surface));
}
.app-biz-ribbon-metrics {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 1.25rem;
}
.app-biz-metric-pill {
  display: flex;
  align-items: baseline;
  gap: 0.38rem;
}
.app-biz-metric-pill small {
  font-size: 0.68rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--muted);
}
.app-biz-metric-pill strong {
  font-size: 1.08rem;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}
.app-biz-sku-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 295px), 1fr));
  gap: 0.85rem;
}
.app-biz-sku-card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 16px;
  padding: 0.95rem 1.05rem;
  display: flex;
  flex-direction: column;
  gap: 0.68rem;
  box-shadow: var(--shadow-sm);
}
.app-biz-sku-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.6rem;
}
.app-biz-sku-nums {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.4rem;
  padding: 0.5rem 0.6rem;
  border-radius: 10px;
  background: var(--bg);
}
.app-biz-sku-nums small {
  display: block;
  font-size: 0.64rem;
  color: var(--muted);
  text-transform: uppercase;
  letter-spacing: 0.04em;
}
.app-biz-sku-nums strong {
  font-size: 0.9rem;
  font-variant-numeric: tabular-nums;
}
.app-biz-bar {
  block-size: 7px;
  border-radius: 999px;
  background: var(--surface-alt);
  overflow: hidden;
}
.app-biz-bar-fill {
  block-size: 100%;
  border-radius: 999px;
  background: #059669;
  transition: width 180ms ease;
}
.app-biz-bar-fill.is-low { background: #d97706; }
.app-biz-bar-fill.is-backorder { background: #dc2626; }
.app-biz-bar-fill.is-paid { background: #0284c7; }
.app-biz-cashflow-split {
  display: grid;
  grid-template-columns: minmax(270px, 0.9fr) minmax(0, 1.35fr);
  gap: 0.95rem;
  align-items: start;
}
@media (max-width: 920px) {
  .app-biz-cashflow-split {
    grid-template-columns: minmax(0, 1fr);
  }
}
@supports (container-type: inline-size) {
  @container (max-width: 780px) {
    .app-biz-cashflow-split {
      grid-template-columns: minmax(0, 1fr);
    }
    .app-biz-conveyor {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
  @container (max-width: 520px) {
    .app-biz-conveyor,
    .app-biz-sku-grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }
}
.app-biz-stage.is-drop-target {
  border-color: #0284c7;
  box-shadow: inset 0 0 0 2px #0284c7;
}
.app-biz-order-card.is-dragging-card {
  position: relative;
  z-index: 30;
  pointer-events: none;
  box-shadow: var(--shadow-md);
  border-color: #0284c7;
}
.app-biz-ar-stack {
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}
.app-biz-inv-stream {
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
}
.app-biz-inv-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 0.8rem;
  padding: 0.72rem 0.9rem;
  border: 1px solid var(--border);
  border-radius: 13px;
  background: var(--surface);
}
.app-biz-conveyor {
  display: grid;
  grid-template-columns: repeat(4, minmax(210px, 1fr));
  gap: 0.75rem;
  overflow-x: auto;
  padding-block-end: 0.25rem;
}
.app-biz-stage {
  border: 1px solid var(--border);
  border-radius: 14px;
  background: color-mix(in srgb, var(--surface) 75%, var(--bg));
  padding: 0.7rem;
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
}
.app-biz-stage-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 0.74rem;
  font-weight: 750;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--muted);
}
.app-biz-order-card {
  border: 1px solid var(--border);
  border-radius: 11px;
  background: var(--surface);
  padding: 0.72rem 0.8rem;
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  box-shadow: var(--shadow-sm);
}
.app-biz-widget-list {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}
.app-biz-widget-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.4rem 0.6rem;
  padding: 0.48rem 0.62rem;
  border-radius: 10px;
  border: 1px solid var(--border);
  background: var(--bg);
}
`;

const CHAT_SVG = '<svg viewBox="0 0 24 24" class="ui-inline-icon" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';
const ORDER_STAGES = ["draft", "confirmed", "fulfilled", "billed"];

function summarizeProductStock(state, productId) {
  const rows = (state?.projection?.registers?.["inventory.stockLedger"] || []).filter(
    (r) => String(r.values?.productId || "") === String(productId),
  );
  if (rows.length === 0) return { onHand: 0, avgCost: 0, totalValue: 0, status: "Empty", rows: [] };
  const onHand = rows.reduce((s, r) => s + Number(r.values?.onHand || 0), 0);
  const totalValue = rows.reduce((s, r) => s + Number(r.values?.totalValue || 0), 0);
  const avgCost = onHand > 0 ? totalValue / onHand : Number(rows[0].values?.avgCost || 0);
  const status = rows.some((r) => r.values?.status === "Backorder")
    ? "Backorder"
    : rows.some((r) => r.values?.status === "Low Stock")
      ? "Low Stock"
      : "In Stock";
  return { onHand, avgCost, totalValue, status, rows };
}

function getCustomerAr(state, customerId) {
  const rows = state?.projection?.registers?.["invoicing.arLedger"] || [];
  const row = rows.find((r) => String(r.values?.customerId || r.groupKey || "") === String(customerId));
  return row ? row.values || null : null;
}

function defaultUnitCost(rec, stock) {
  if (stock?.avgCost > 0) return Math.round(stock.avgCost * 100) / 100;
  const lp = Number(rec?.data?.listPrice || 0);
  return lp > 0 ? Math.round(lp * 0.6 * 100) / 100 : 25;
}

function renderStockSteppersHtml(ui, rec, stock, compact = false) {
  const esc = ui.escapeHtml;
  const state = ui.getState();
  const today = ui.todayIso();
  const cost = defaultUnitCost(rec, stock);
  const canShip = Boolean(state.schema?.intents?.["inventory.shipGoods"]);
  const canRecv = Boolean(state.schema?.intents?.["inventory.receiveGoods"]);
  const mkShip = (qty) =>
    esc(JSON.stringify({ productId: rec.id, warehouse: "Main", quantity: qty, effectiveDate: today }));
  const mkRecv = (qty) =>
    esc(JSON.stringify({ productId: rec.id, warehouse: "Main", quantity: qty, unitCost: cost, effectiveDate: today }));

  return `<div class="micro-stepper" role="group" aria-label="Direct stock adjustment">
    ${!compact && canShip ? `<button type="button" class="micro-step-btn is-neg" data-direct-intent="inventory.shipGoods" data-direct-payload="${mkShip(5)}" data-direct-toast="Shipped 5 ${esc(rec.data?.alias || "")}" title="Ship 5 units">−5</button>` : ""}
    ${canShip ? `<button type="button" class="micro-step-btn is-neg" data-direct-intent="inventory.shipGoods" data-direct-payload="${mkShip(1)}" data-direct-toast="Shipped 1 ${esc(rec.data?.alias || "")}" title="Ship 1 unit">−1</button>` : ""}
    ${canRecv ? `<button type="button" class="micro-step-btn is-pos" data-direct-intent="inventory.receiveGoods" data-direct-payload="${mkRecv(1)}" data-direct-toast="Received +1 ${esc(rec.data?.alias || "")}" title="Receive 1 unit">+1</button>` : ""}
    ${!compact && canRecv ? `<button type="button" class="micro-step-btn is-pos" data-direct-intent="inventory.receiveGoods" data-direct-payload="${mkRecv(5)}" data-direct-toast="Received +5 ${esc(rec.data?.alias || "")}" title="Receive 5 units">+5</button>` : ""}
    ${canRecv ? `<button type="button" class="micro-step-btn is-pos" data-direct-intent="inventory.receiveGoods" data-direct-payload="${mkRecv(10)}" data-direct-toast="Received +10 ${esc(rec.data?.alias || "")}" title="Receive 10 units">+10</button>` : ""}
  </div>`;
}

export function registerBusinessUI() {
  const ui = getUI();
  if (!ui) return;

  ui.injectStyle?.("business", BUSINESS_CSS);
  ui.registerAppSurface?.("inventory", { canvasMode: "wide", accent: "#0284c7", accentDark: "#38bdf8" });
  ui.registerAppSurface?.("invoicing", { canvasMode: "wide", accent: "#0284c7", accentDark: "#38bdf8" });
  ui.registerAppSurface?.("business", { canvasMode: "wide", accent: "#0284c7", accentDark: "#38bdf8" });

  // Live Home Canvas Widget: Ops & Cashflow Micro-Workbench
  ui.registerCanvasWidget?.("business-desk", {
    title: "Ops & Cashflow Desk",
    accent: "#0284c7",
    span: "wide",
    order: 28,
    focusView: "entity:inventory.product",
    appliesTo: (st) =>
      Boolean(
        st?.schema?.entities?.["inventory.product"] ||
          st?.schema?.entities?.["invoicing.invoice"] ||
          st?.schema?.entities?.["business.order"],
      ),
    render(state) {
      const esc = ui.escapeHtml;
      const today = ui.todayIso();
      const products = Object.values(state.projection?.entities?.["inventory.product"] || {});
      const arRows = (state.projection?.registers?.["invoicing.arLedger"] || []).filter(
        (r) => Number(r.values?.balanceDue || 0) > 0,
      );
      const skuRows = products
        .map((rec) => ({ rec, stock: summarizeProductStock(state, rec.id) }))
        .sort((a, b) => a.stock.onHand - b.stock.onHand)
        .slice(0, 3);

      return `
        <div class="row-actions-cell" style="flex-wrap:wrap;justify-content:space-between">
          <div class="row-actions-cell" style="flex-wrap:wrap">
            ${state.schema?.entities?.["inventory.product"] ? `<button type="button" class="omnibar-chip" data-nav="entity:inventory.product">Stock Workbench →</button>` : ""}
            ${state.schema?.entities?.["invoicing.invoice"] ? `<button type="button" class="omnibar-chip" data-nav="entity:invoicing.invoice">Cashflow Desk →</button>` : ""}
            ${state.schema?.entities?.["business.order"] ? `<button type="button" class="omnibar-chip" data-nav="entity:business.order">Order Conveyor →</button>` : ""}
          </div>
          <span class="activity-meta">Direct 1-click stock &amp; payment controls</span>
        </div>
        <div class="app-biz-widget-list">
          ${skuRows
            .map(
              ({ rec, stock }) => `<div class="app-biz-widget-row">
                <div class="row-actions-cell">
                  <button type="button" class="record-title-btn mono" data-inspect-entity="inventory.product" data-inspect-record="${esc(rec.id)}">${esc(rec.data?.alias || rec.id)}</button>
                  ${ui.formatCellValue(stock.status, "badge")}
                  <span class="mono activity-meta">${esc(ui.formatNumber(stock.onHand))} on hand</span>
                </div>
                ${renderStockSteppersHtml(ui, rec, stock, true)}
              </div>`,
            )
            .join("")}
          ${arRows
            .slice(0, 3)
            .map((r) => {
              const v = r.values || {};
              const cid = String(v.customerId || r.groupKey || "");
              const due = Number(v.balanceDue || 0);
              const payPayload = esc(
                JSON.stringify({ customerId: cid, amount: due, method: "bank", effectiveDate: today }),
              );
              return `<div class="app-biz-widget-row">
                <div class="row-actions-cell">
                  <button type="button" class="record-title-btn mono" data-inspect-entity="core.contact" data-inspect-record="${esc(cid)}">${esc(v.accountAlias || cid)}</button>
                  <span class="badge badge-warn">AR Open</span>
                  <strong class="mono">${esc(ui.formatCurrency(due))}</strong>
                </div>
                ${
                  state.schema?.intents?.["invoicing.recordPayment"]
                    ? `<button type="button" class="btn btn-primary btn-sm" data-direct-intent="invoicing.recordPayment" data-direct-payload="${payPayload}" data-direct-toast="Collected ${esc(ui.formatCurrency(due))}">⚡ Collect ${esc(ui.formatCurrency(due))}</button>`
                    : ""
                }
              </div>`;
            })
            .join("")}
          ${skuRows.length === 0 && arRows.length === 0 ? `<p class="page-desc" style="margin:0">No active SKUs or open receivables yet.</p>` : ""}
        </div>`;
    },
  });

  // Computed inline columns
  ui.registerEntityColumns?.("inventory.product", "business-stock", (state) => {
    if (!state?.projection?.registers?.["inventory.stockLedger"]) return [];
    return [
      { key: "_onHand", label: "On Hand", format: "number", getValue: (rec) => summarizeProductStock(state, rec.id).onHand },
      { key: "_avgCost", label: "Avg Cost", format: "currency", getValue: (rec) => summarizeProductStock(state, rec.id).avgCost },
      { key: "_stockStatus", label: "Stock", format: "badge", getValue: (rec) => summarizeProductStock(state, rec.id).status },
    ];
  });

  ui.registerEntityColumns?.("core.contact", "business-ar", (state) => {
    if (!state?.schema?.entities?.["invoicing.invoice"]) return [];
    return [
      { key: "_arDue", label: "Balance Due", format: "currency", getValue: (rec) => Number(getCustomerAr(state, rec.id)?.balanceDue ?? 0) },
      { key: "_arStatus", label: "AR", format: "badge", getValue: (rec) => String(getCustomerAr(state, rec.id)?.status || "Settled") },
    ];
  });

  ui.registerEntityColumns?.("invoicing.invoice", "business-inv-ar", (state) => {
    if (!state?.projection?.registers?.["invoicing.arLedger"]) return [];
    return [
      { key: "_custDue", label: "Account Due", format: "currency", getValue: (rec) => Number(getCustomerAr(state, rec.data?.customerId)?.balanceDue ?? 0) },
    ];
  });

  // Contextual actions
  ui.registerRecordActions?.("inventory.product", "business-stock-actions", (rec, state) => {
    const out = [];
    if (state?.schema?.intents?.["inventory.receiveGoods"]) {
      out.push({ label: "+ Receive", intentId: "inventory.receiveGoods", prefill: { productId: rec.id }, primary: true });
    }
    if (state?.schema?.intents?.["inventory.shipGoods"]) {
      out.push({ label: "− Ship", intentId: "inventory.shipGoods", prefill: { productId: rec.id } });
    }
    return out;
  });

  ui.registerRecordActions?.("invoicing.invoice", "business-inv-actions", (rec, state) => {
    if (!state?.schema?.intents?.["invoicing.recordPayment"]) return [];
    const customerId = String(rec.data?.customerId || "");
    const openBal = Number(getCustomerAr(state, customerId)?.balanceDue ?? 0);
    if (openBal <= 0) return [];
    return [{ label: "Record Payment", intentId: "invoicing.recordPayment", prefill: { customerId, amount: openBal }, primary: true }];
  });

  ui.registerRecordActions?.("core.contact", "business-contact-actions", (rec, state) => {
    const out = [];
    if (state?.schema?.intents?.["invoicing.createInvoice"]) {
      out.push({ label: "New Invoice", intentId: "invoicing.createInvoice", prefill: { customerId: rec.id } });
    }
    const ar = getCustomerAr(state, rec.id);
    if (ar && Number(ar.balanceDue || 0) > 0 && state?.schema?.intents?.["invoicing.recordPayment"]) {
      out.push({ label: "Record Payment", intentId: "invoicing.recordPayment", prefill: { customerId: rec.id, amount: Number(ar.balanceDue) }, primary: true });
    }
    return out;
  });

  // Custom Record Inspector Hero for inventory.product
  ui.registerInspectorRenderer?.("inventory.product", (rec, _def, state) => {
    const s = summarizeProductStock(state, rec.id);
    const barPct = s.status === "Backorder" ? 12 : s.status === "Low Stock" ? 38 : s.onHand > 0 ? Math.min(100, Math.max(45, s.onHand * 4)) : 0;
    const barCls = s.status === "Backorder" ? "is-backorder" : s.status === "Low Stock" ? "is-low" : "";
    return `<div class="app-biz-sku-card" style="box-shadow:none">
      <div class="app-biz-sku-head">
        <span style="font-size:0.72rem;font-weight:700;text-transform:uppercase;color:var(--muted)">Live Stock &amp; Steppers</span>
        ${ui.formatCellValue(s.status, "badge")}
      </div>
      <div class="app-biz-sku-nums">
        <div><small>On Hand</small><strong>${ui.formatNumber(s.onHand)}</strong></div>
        <div><small>Avg Cost</small><strong>${ui.formatCurrency(s.avgCost)}</strong></div>
        <div><small>Value</small><strong>${ui.formatCurrency(s.totalValue)}</strong></div>
      </div>
      <div class="app-biz-bar"><div class="app-biz-bar-fill ${barCls}" style="width:${barPct}%"></div></div>
      <div style="display:flex;justify-content:flex-end">${renderStockSteppersHtml(ui, rec, s, false)}</div>
    </div>`;
  });

  // 1. Items & Stock for inventory.product
  ui.registerSlot("stock-cockpit", {
    label: "Items & Stock",
    appliesTo: (def) => def.id === "inventory.product",
    render(entityId, ctx) {
      const state = ui.getState();
      const esc = ui.escapeHtml;
      const items = [...ctx.records];
      const summaries = items.map((rec) => ({ rec, stock: summarizeProductStock(state, rec.id) }));
      const totalValue = summaries.reduce((s, x) => s + x.stock.totalValue, 0);
      const totalUnits = summaries.reduce((s, x) => s + x.stock.onHand, 0);
      const alertsCount = summaries.filter((x) => x.stock.status === "Backorder" || x.stock.status === "Low Stock").length;

      return `
        <div class="app-biz-shell">
          <div class="surface-bar">
            <div class="surface-title-inline">
              <h1>Items &amp; Stock</h1>
              <div class="app-biz-ribbon-metrics">
                <span class="app-biz-metric-pill"><small>Value</small><strong>${esc(ui.formatCurrency(totalValue))}</strong></span>
                <span class="app-biz-metric-pill"><small>Units</small><strong>${esc(ui.formatNumber(totalUnits))}</strong></span>
                ${alertsCount > 0 ? `<span class="badge badge-danger">${alertsCount} low / backorder</span>` : `<span class="badge badge-ok">${items.length} items</span>`}
              </div>
            </div>
          </div>

          ${
            state.schema?.intents?.["inventory.createProduct"]
              ? `<form id="biz-inline-sku-form" class="inline-create-strip" aria-label="Quick add item">
                  <input id="biz-q-alias" type="text" class="mono" placeholder="@item-handle" aria-label="Item handle" required>
                  <input id="biz-q-sku" type="text" class="mono" placeholder="SKU-101" aria-label="SKU code" required style="flex:0 1 7.5rem">
                  <select id="biz-q-cat" aria-label="Category">
                    <option value="hardware">hardware</option>
                    <option value="accessories">accessories</option>
                    <option value="consumables">consumables</option>
                    <option value="services">services</option>
                  </select>
                  <input id="biz-q-price" type="number" min="0" step="0.01" placeholder="$ Price" aria-label="List price" required>
                  <button type="submit" class="btn btn-primary btn-sm">Add Item</button>
                </form>`
              : ""
          }

          ${
            items.length === 0
              ? ui.renderEmptyState({
                  icon: "▦",
                  title: "No items yet",
                  desc: "Add an item above to track stock.",
                })
              : `<div class="app-biz-sku-grid">
                  ${summaries
                    .map(({ rec, stock }) => {
                      const barPct = stock.status === "Backorder" ? 12 : stock.status === "Low Stock" ? 38 : stock.onHand > 0 ? Math.min(100, Math.max(45, stock.onHand * 4)) : 0;
                      const barCls = stock.status === "Backorder" ? "is-backorder" : stock.status === "Low Stock" ? "is-low" : "";
                      return `<article class="app-biz-sku-card">
                        <div class="app-biz-sku-head">
                          <div>
                            <button type="button" class="record-title-btn mono" data-inspect-entity="${esc(entityId)}" data-inspect-record="${esc(rec.id)}">${esc(rec.data?.alias || rec.id)}</button>
                            <div class="activity-meta mono">${esc(rec.data?.sku || rec.id)} · ${esc(ui.formatCurrency(rec.data?.listPrice || 0))}</div>
                          </div>
                          ${ui.formatCellValue(stock.status, "badge")}
                        </div>
                        <div class="app-biz-sku-nums">
                          <div><small>On Hand</small><strong>${esc(ui.formatNumber(stock.onHand))}</strong></div>
                          <div><small>Avg Cost</small><strong>${esc(ui.formatCurrency(stock.avgCost))}</strong></div>
                          <div><small>Value</small><strong>${esc(ui.formatCurrency(stock.totalValue))}</strong></div>
                        </div>
                        <div class="app-biz-bar"><div class="app-biz-bar-fill ${barCls}" style="width:${barPct}%"></div></div>
                        <div class="row-actions-cell" style="justify-content:flex-end;flex-wrap:wrap">
                          ${renderStockSteppersHtml(ui, rec, stock, false)}
                        </div>
                      </article>`;
                    })
                    .join("")}
                </div>`
          }
        </div>`;
    },
    mount(root) {
      const form = root.querySelector("#biz-inline-sku-form");
      form?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const rawAlias = (root.querySelector("#biz-q-alias")?.value || "").trim();
        const alias = rawAlias.startsWith("@") ? rawAlias : `@${rawAlias.toLowerCase().replace(/\s+/g, "-")}`;
        const sku = (root.querySelector("#biz-q-sku")?.value || "").trim().toUpperCase();
        const category = root.querySelector("#biz-q-cat")?.value || "hardware";
        const listPrice = Number(root.querySelector("#biz-q-price")?.value || 0);
        if (!rawAlias || !sku) return;
        const btn = form.querySelector('button[type="submit"]');
        if (btn) btn.disabled = true;
        try {
          await ui.dispatchIntent("inventory.createProduct", {
            alias,
            sku,
            category,
            unit: "unit",
            listPrice,
            reorderPoint: 5,
          });
          ui.toast(`Added ${alias} (${sku}).`, "success");
        } catch (err) {
          ui.toast(err.message);
          if (btn) btn.disabled = false;
        }
      });
    },
  });

  ui.registerViewOverride?.("inventory.product", "stock-cockpit");

  // 2. Invoices & Balances for invoicing.invoice
  ui.registerSlot("invoices-hub", {
    label: "Invoices",
    appliesTo: (def) => def.id === "invoicing.invoice",
    render(entityId, ctx) {
      const state = ui.getState();
      const esc = ui.escapeHtml;
      const today = ui.todayIso();
      const arRows = state.projection?.registers?.["invoicing.arLedger"] || [];
      const totalInvoiced = arRows.reduce((s, r) => s + Number(r.values?.invoiced ?? r.values?.totalInvoiced ?? 0), 0);
      const totalPaid = arRows.reduce((s, r) => s + Number(r.values?.paid ?? r.values?.totalPaid ?? 0), 0);
      const openTotal = arRows.reduce((s, r) => s + Number(r.values?.balanceDue || 0), 0);
      const collectedPct = totalInvoiced > 0 ? Math.min(100, Math.round((totalPaid / totalInvoiced) * 100)) : 100;

      const contacts = Object.values(state.projection?.entities?.["core.contact"] || {});
      const products = Object.values(state.projection?.entities?.["inventory.product"] || {});
      const nextInvCode = `INV-${String(ctx.records.length + 101)}`;

      return `
        <div class="app-biz-shell">
          <div class="surface-bar">
            <div class="surface-title-inline">
              <h1>Invoices &amp; Balances</h1>
              <span class="badge ${openTotal > 0 ? "badge-warn" : "badge-ok"}">${collectedPct}% collected</span>
            </div>
            ${
              (contacts.length === 0 || products.length === 0) && state.schema?.intents?.["invoicing.createInvoice"]
                ? `<div class="row-actions-cell"><button type="button" class="btn btn-primary btn-sm" data-intent="invoicing.createInvoice">+ New Invoice</button></div>`
                : ""
            }
          </div>

          <div class="app-biz-ribbon">
            <div class="app-biz-ribbon-metrics">
              <span class="app-biz-metric-pill"><small>Billed</small><strong>${esc(ui.formatCurrency(totalInvoiced))}</strong></span>
              <span class="app-biz-metric-pill"><small>Collected</small><strong style="color:var(--success)">${esc(ui.formatCurrency(totalPaid))}</strong></span>
              <span class="app-biz-metric-pill"><small>Due</small><strong style="color:${openTotal > 0 ? "var(--warn)" : "var(--text)"}">${esc(ui.formatCurrency(openTotal))}</strong></span>
            </div>
            <div style="flex:1 1 180px;max-inline-size:280px">
              <div class="app-biz-bar"><div class="app-biz-bar-fill is-paid" style="width:${collectedPct}%"></div></div>
            </div>
          </div>

          ${
            contacts.length > 0 && products.length > 0 && state.schema?.intents?.["invoicing.createInvoice"]
              ? `<form id="inv-inline-bill-form" class="inline-create-strip" aria-label="Create invoice">
                  <span class="badge mono">${esc(nextInvCode)}</span>
                  <select id="inv-q-cust" aria-label="Customer" required>
                    ${contacts.map((c) => `<option value="${esc(c.id)}">${esc(c.data?.alias || c.id)}</option>`).join("")}
                  </select>
                  <select id="inv-q-prod" aria-label="Product" required>
                    ${products.map((p) => `<option value="${esc(p.id)}" data-price="${esc(String(p.data?.listPrice || 50))}">${esc(p.data?.alias || p.id)} (${esc(ui.formatCurrency(p.data?.listPrice || 0))})</option>`).join("")}
                  </select>
                  <input id="inv-q-qty" type="number" min="1" step="1" value="1" aria-label="Quantity" required>
                  <input id="inv-q-price" type="number" min="0" step="0.01" value="${esc(String(products[0]?.data?.listPrice || 50))}" aria-label="Unit price" required>
                  <button type="submit" class="btn btn-primary btn-sm">Create Invoice</button>
                </form>`
              : ""
          }

          <div class="app-biz-cashflow-split">
            <section class="app-biz-ar-stack" aria-label="Customer balances">
              <div class="app-biz-stage-head"><span>Customer Balances (${arRows.length})</span></div>
              ${
                arRows.length === 0
                  ? `<p class="hint">Create an invoice to see customer balances.</p>`
                  : arRows
                      .map((row) => {
                        const v = row.values || {};
                        const cid = String(v.customerId || row.groupKey || "");
                        const inv = Number(v.invoiced ?? v.totalInvoiced ?? 0);
                        const paid = Number(v.paid ?? v.totalPaid ?? 0);
                        const due = Number(v.balanceDue || 0);
                        const pct = inv > 0 ? Math.min(100, Math.round((paid / inv) * 100)) : 100;
                        const payPayload = esc(
                          JSON.stringify({ customerId: cid, amount: due, method: "bank", effectiveDate: today }),
                        );
                        return `<article class="app-biz-sku-card">
                          <div class="app-biz-sku-head">
                            <div>
                              <button type="button" class="record-title-btn mono" data-inspect-entity="core.contact" data-inspect-record="${esc(cid)}">${esc(v.accountAlias || cid)}</button>
                              <div class="activity-meta">${pct}% collected · Last ${esc(v.lastDate || "—")}</div>
                            </div>
                            ${ui.formatCellValue(v.status || "Settled", "badge")}
                          </div>
                          <div class="app-biz-bar"><div class="app-biz-bar-fill is-paid" style="width:${pct}%"></div></div>
                          <div class="row-actions-cell" style="justify-content:space-between">
                            <span class="mono" style="font-size:0.82rem">Due: <strong>${esc(ui.formatCurrency(due))}</strong></span>
                            <div class="row-actions-cell">
                              ${
                                due > 0 && state.schema?.intents?.["invoicing.recordPayment"]
                                  ? `<button type="button" class="btn btn-primary btn-sm" data-direct-intent="invoicing.recordPayment" data-direct-payload="${payPayload}" data-direct-toast="Collected ${esc(ui.formatCurrency(due))} from ${esc(v.accountAlias || cid)}">Collect ${esc(ui.formatCurrency(due))}</button>`
                                  : `<span class="badge badge-ok">Settled</span>`
                              }
                            </div>
                          </div>
                        </article>`;
                      })
                      .join("")
              }
            </section>

            <section class="app-biz-inv-stream" aria-label="Invoices">
              <div class="app-biz-stage-head"><span>Invoices (${ctx.records.length})</span></div>
              ${
                ctx.records.length === 0
                  ? ui.renderEmptyState({ icon: "▤", title: "No invoices yet", desc: "Create an invoice above." })
                  : [...ctx.records]
                      .reverse()
                      .map((rec) => {
                        const customerId = String(rec.data?.customerId || "");
                        const prodAlias = rec.data?.productId ? ui.resolveRefAlias("inventory.product", String(rec.data.productId)) : "";
                        const discCount =
                          (rec.comments?.length || 0) +
                          Object.values(state.projection?.entities?.["chat.message"] || {}).filter(
                            (m) => String(m.data?.roomKey || "") === `record:${entityId}:${rec.id}`,
                          ).length;
                        return `<article class="app-biz-inv-row">
                          <div>
                            <div class="row-actions-cell">
                              <button type="button" class="record-title-btn mono" data-inspect-entity="${esc(entityId)}" data-inspect-record="${esc(rec.id)}">${esc(rec.data?.invoiceNumber || rec.id)}</button>
                              <span>→</span>
                              <button type="button" class="record-title-btn mono" data-inspect-entity="core.contact" data-inspect-record="${esc(customerId)}">${esc(ui.resolveRefAlias("core.contact", customerId))}</button>
                            </div>
                            <div class="activity-meta">${prodAlias ? `${esc(prodAlias)} × ${esc(ui.formatNumber(rec.data?.quantity || 1))} · ` : ""}Due ${esc(rec.data?.dueDate || "—")}</div>
                          </div>
                          <div class="row-actions-cell">
                            <strong class="mono" style="font-size:0.98rem">${esc(ui.formatCurrency(rec.data?.totalAmount || 0))}</strong>
                            <button type="button" class="record-collab-chip${discCount > 0 ? " has-activity" : ""}" data-inspect-entity="${esc(entityId)}" data-inspect-record="${esc(rec.id)}" data-inspect-tab="discussion">${CHAT_SVG} ${discCount}</button>
                          </div>
                        </article>`;
                      })
                      .join("")
              }
            </section>
          </div>
        </div>`;
    },
    mount(root) {
      const prodSel = root.querySelector("#inv-q-prod");
      const priceInput = root.querySelector("#inv-q-price");
      prodSel?.addEventListener("change", () => {
        const opt = prodSel.selectedOptions?.[0];
        if (opt?.dataset?.price && priceInput) priceInput.value = opt.dataset.price;
      });
      const form = root.querySelector("#inv-inline-bill-form");
      form?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const state = ui.getState();
        const count = Object.keys(state.projection?.entities?.["invoicing.invoice"] || {}).length + 101;
        const customerId = root.querySelector("#inv-q-cust")?.value || "";
        const productId = prodSel?.value || "";
        const quantity = Math.max(1, Number(root.querySelector("#inv-q-qty")?.value || 1));
        const unitPrice = Number(priceInput?.value || 0);
        const today = ui.todayIso();
        const btn = form.querySelector('button[type="submit"]');
        if (btn) btn.disabled = true;
        try {
          await ui.dispatchIntent("invoicing.createInvoice", {
            invoiceNumber: `INV-${count}`,
            customerId,
            productId,
            warehouse: "Main",
            quantity,
            unitPrice,
            effectiveDate: today,
            dueDate: ui.addDaysIso(14, today),
          });
          ui.toast(`Issued INV-${count}.`, "success");
        } catch (err) {
          ui.toast(err.message);
          if (btn) btn.disabled = false;
        }
      });
    },
  });

  ui.registerViewOverride?.("invoicing.invoice", "invoices-hub");

  // 3. Orders board for business.order
  ui.registerSlot("business-orders", {
    label: "Orders",
    appliesTo: (def) => def.id === "business.order",
    render(_entityId, ctx) {
      const state = ui.getState();
      const esc = ui.escapeHtml;
      const today = ui.todayIso();
      const contacts = Object.values(state.projection?.entities?.["core.contact"] || {});
      const units = Object.values(state.projection?.entities?.["business.unit"] || {});
      const expenses = Object.values(state.projection?.entities?.["business.expense"] || {});
      const openExpenses = expenses.filter((x) => x.data?.status === "open");
      const nextOrdCode = `ORD-${String(ctx.records.length + 101)}`;

      return `
        <div class="app-biz-shell">
          <div class="surface-bar">
            <div class="surface-title-inline">
              <h1>Orders</h1>
              <span class="badge">${ctx.records.length}</span>
            </div>
            ${
              (contacts.length === 0 || units.length === 0) && state.schema?.intents?.["business.createOrder"]
                ? `<div class="row-actions-cell"><button type="button" class="btn btn-primary btn-sm" data-intent="business.createOrder">+ New Order</button></div>`
                : ""
            }
          </div>

          ${
            contacts.length > 0 && units.length > 0 && state.schema?.intents?.["business.createOrder"]
              ? `<form id="biz-inline-order-form" class="inline-create-strip" aria-label="Quick create order">
                  <span class="badge mono">${esc(nextOrdCode)}</span>
                  <select id="ord-q-dir" aria-label="Direction">
                    <option value="sale">sale</option>
                    <option value="purchase">purchase</option>
                  </select>
                  <select id="ord-q-cp" aria-label="Counterparty" required>
                    ${contacts.map((c) => `<option value="${esc(c.id)}">${esc(c.data?.alias || c.id)}</option>`).join("")}
                  </select>
                  <select id="ord-q-unit" aria-label="Operating unit" required>
                    ${units.map((u) => `<option value="${esc(u.id)}">${esc(u.data?.alias || u.id)}</option>`).join("")}
                  </select>
                  <input id="ord-q-sum" type="text" placeholder="Order summary…" aria-label="Summary" required>
                  <input id="ord-q-amt" type="number" min="1" step="0.01" placeholder="$ Amount" aria-label="Amount" required>
                  <button type="submit" class="btn btn-primary btn-sm">Add Order</button>
                </form>`
              : ""
          }

          <div class="app-biz-conveyor">
            ${ORDER_STAGES.map((stage, idx) => {
              const list = ctx.records.filter((r) => String(r.data?.status || "draft") === stage);
              const nextStage = ORDER_STAGES[idx + 1] || "";
              return `<section class="app-biz-stage" data-conveyor-stage="${esc(stage)}">
                <div class="app-biz-stage-head"><span>${esc(stage)}</span><span class="badge">${list.length}</span></div>
                ${
                  list.length === 0
                    ? `<span class="hint">None</span>`
                    : list
                        .map((ord) => {
                          const cpAlias = ord.data?.counterpartyRef
                            ? ui.resolveRefAlias("core.contact", String(ord.data.counterpartyRef))
                            : "";
                          const advPayload = nextStage
                            ? esc(JSON.stringify({ orderRef: ord.id, nextStatus: nextStage, effectiveDate: today }))
                            : "";
                          return `<article class="app-biz-order-card" data-conveyor-order="${esc(ord.id)}" data-conveyor-code="${esc(ord.data?.orderCode || ord.id)}">
                            <div class="app-biz-sku-head">
                              <div class="row-actions-cell">
                                ${
                                  state.schema?.intents?.["business.advanceOrder"]
                                    ? `<button type="button" class="widget-ctrl-btn drag-handle" data-conveyor-drag="${esc(ord.id)}" aria-label="Drag order ${esc(ord.data?.orderCode || ord.id)} to next stage" title="Drag to move stage">⠿</button>`
                                    : ""
                                }
                                <button type="button" class="record-title-btn mono" data-inspect-entity="business.order" data-inspect-record="${esc(ord.id)}">${esc(ord.data?.orderCode || ord.id)}</button>
                              </div>
                              <strong class="mono">${esc(ui.formatCurrency(ord.data?.totalAmount || 0))}</strong>
                            </div>
                            <div class="activity-meta">${esc(ord.data?.direction || "sale")}${cpAlias ? ` · ${esc(cpAlias)}` : ""}</div>
                            ${ord.data?.summary ? `<div style="font-size:0.8rem">${esc(ord.data.summary)}</div>` : ""}
                            ${
                              nextStage && state.schema?.intents?.["business.advanceOrder"]
                                ? `<div class="row-actions-cell" style="justify-content:flex-end;margin-block-start:0.2rem">
                                    <button type="button" class="btn btn-primary btn-sm" data-direct-intent="business.advanceOrder" data-direct-payload="${advPayload}" data-direct-toast="Moved ${esc(ord.data?.orderCode || ord.id)} to ${esc(nextStage)}">→ ${esc(nextStage)}</button>
                                  </div>`
                                : ""
                            }
                          </article>`;
                        })
                        .join("")
                }
              </section>`;
            }).join("")}
          </div>

          ${
            openExpenses.length > 0 && state.schema?.intents?.["business.payExpense"]
              ? `<section class="app-biz-ribbon" aria-label="Open expenses">
                  <div class="row-actions-cell" style="flex-wrap:wrap">
                    <strong style="font-size:0.82rem">Open Expenses (${openExpenses.length}):</strong>
                    ${openExpenses
                      .map((ex) => {
                        const payPayload = esc(
                          JSON.stringify({ expenseRef: ex.id, method: "bank", effectiveDate: today }),
                        );
                        return `<span class="app-biz-widget-row" style="padding:0.28rem 0.55rem">
                          <button type="button" class="record-title-btn mono" data-inspect-entity="business.expense" data-inspect-record="${esc(ex.id)}">${esc(ex.data?.expenseCode || ex.id)}</button>
                          <span class="mono">${esc(ui.formatCurrency(ex.data?.amount || 0))}</span>
                          <button type="button" class="btn btn-secondary btn-sm" data-direct-intent="business.payExpense" data-direct-payload="${payPayload}" data-direct-toast="Paid ${esc(ex.data?.expenseCode || ex.id)}">Pay</button>
                        </span>`;
                      })
                      .join("")}
                  </div>
                </section>`
              : ""
          }
        </div>`;
    },
    mount(root) {
      const form = root.querySelector("#biz-inline-order-form");
      form?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const state = ui.getState();
        const count = Object.keys(state.projection?.entities?.["business.order"] || {}).length + 101;
        const direction = root.querySelector("#ord-q-dir")?.value || "sale";
        const counterpartyRef = root.querySelector("#ord-q-cp")?.value || "";
        const unitRef = root.querySelector("#ord-q-unit")?.value || "";
        const summary = (root.querySelector("#ord-q-sum")?.value || "").trim();
        const totalAmount = Number(root.querySelector("#ord-q-amt")?.value || 0);
        if (!summary || !counterpartyRef || !unitRef) return;
        const today = ui.todayIso();
        const btn = form.querySelector('button[type="submit"]');
        if (btn) btn.disabled = true;
        try {
          await ui.dispatchIntent("business.createOrder", {
            orderCode: `ORD-${count}`,
            direction,
            counterpartyRef,
            unitRef,
            summary,
            totalAmount,
            status: "draft",
            effectiveDate: today,
            dueDate: ui.addDaysIso(14, today),
          });
          ui.toast(`Created ORD-${count}.`, "success");
        } catch (err) {
          ui.toast(err.message);
          if (btn) btn.disabled = false;
        }
      });

      // Tactile cross-stage drag on Fulfillment Conveyor
      let activePid = null;
      root.querySelectorAll("[data-conveyor-drag]").forEach((handle) => {
        handle.addEventListener("pointerdown", (pe) => {
          if (pe.button !== 0 || activePid !== null) return;
          const card = handle.closest("[data-conveyor-order]");
          const originStage = handle.closest("[data-conveyor-stage]")?.dataset?.conveyorStage || "";
          if (!card) return;
          const startX = pe.clientX;
          const startY = pe.clientY;
          activePid = pe.pointerId;
          handle.setPointerCapture(pe.pointerId);
          let dragging = false;
          let destStageEl = null;

          const clearDrop = () => root.querySelectorAll(".app-biz-stage.is-drop-target").forEach((s) => s.classList.remove("is-drop-target"));
          const cleanup = () => {
            activePid = null;
            document.documentElement.classList.remove("is-reordering-items");
            card.classList.remove("is-dragging-card");
            card.style.translate = "";
            clearDrop();
          };

          handle.onpointermove = (me) => {
            if (me.pointerId !== activePid) return;
            const dx = me.clientX - startX;
            const dy = me.clientY - startY;
            if (!dragging && Math.hypot(dx, dy) > 5) {
              dragging = true;
              document.documentElement.classList.add("is-reordering-items");
              card.classList.add("is-dragging-card");
            }
            if (!dragging) return;
            card.style.translate = `${dx}px ${dy}px`;
            clearDrop();
            const hit = document.elementFromPoint(me.clientX, me.clientY)?.closest?.("[data-conveyor-stage]");
            const stg = hit?.dataset?.conveyorStage || "";
            if (hit && root.contains(hit) && stg && stg !== "draft" && stg !== originStage) {
              destStageEl = hit;
              hit.classList.add("is-drop-target");
            } else {
              destStageEl = null;
            }
          };

          handle.onpointerup = async (ue) => {
            if (ue.pointerId !== activePid) return;
            const nextStatus = dragging && destStageEl ? destStageEl.dataset.conveyorStage : "";
            handle.onpointermove = null;
            handle.onpointerup = null;
            handle.onpointercancel = null;
            cleanup();
            if (nextStatus && nextStatus !== "draft" && nextStatus !== originStage) {
              try {
                await ui.dispatchIntent("business.advanceOrder", {
                  orderRef: card.dataset.conveyorOrder,
                  nextStatus,
                  effectiveDate: ui.todayIso(),
                });
                ui.toast(`Moved ${card.dataset.conveyorCode || "order"} to ${nextStatus}.`, "success");
              } catch (err) {
                ui.toast(err.message);
              }
            }
          };

          handle.onpointercancel = () => {
            handle.onpointermove = null;
            handle.onpointerup = null;
            handle.onpointercancel = null;
            cleanup();
          };
        });
      });
    },
  });

  ui.registerViewOverride?.("business.order", "business-orders");

  // Inventory inbox alerts
  ui.registerInboxProvider("inventory", (state, push) => {
    const registers = state.projection?.registers || {};
    const schemaEntities = state.schema?.entities || {};
    const intents = state.schema?.intents || {};
    for (const row of registers["inventory.stockLedger"] || []) {
      const v = row.values || {};
      const productId = String(v.productId || "");
      const warehouse = String(v.warehouse || "Main");
      const alias = String(v.itemAlias || productId);
      const onHand = Number(v.onHand ?? 0);
      if (v.status === "Backorder") {
        push({
          id: `stock:backorder:${row.groupKey}`,
          key: `stock:backorder:${row.groupKey}:${onHand}`,
          priority: "urgent",
          score: 96,
          entityId: "inventory.product",
          recordId: productId,
          entityLabel: "Stock",
          title: `Backorder: ${alias}`,
          reason: `${ui.formatNumber(onHand)} on hand in ${warehouse} — replenish stock.`,
          meta: v.sku ? `SKU ${v.sku}` : warehouse,
          primaryAction: intents["inventory.receiveGoods"]
            ? { label: "Receive Stock", intentId: "inventory.receiveGoods", prefill: { productId, warehouse, quantity: 10 } }
            : { label: "Open Stock", nav: "entity:inventory.product" },
          secondaryNav: schemaEntities["inventory.product"] ? "entity:inventory.product" : "registers",
        });
      } else if (v.status === "Low Stock") {
        push({
          id: `stock:low:${row.groupKey}`,
          key: `stock:low:${row.groupKey}:${onHand}`,
          priority: "todo",
          score: 82,
          entityId: "inventory.product",
          recordId: productId,
          entityLabel: "Stock",
          title: `Low stock: ${alias}`,
          reason: `Only ${ui.formatNumber(onHand)} remaining in ${warehouse}.`,
          meta: v.sku ? `SKU ${v.sku}` : warehouse,
          primaryAction: intents["inventory.receiveGoods"]
            ? { label: "Receive Stock", intentId: "inventory.receiveGoods", prefill: { productId, warehouse, quantity: 10 } }
            : { label: "Open Stock", nav: "entity:inventory.product" },
          secondaryNav: schemaEntities["inventory.product"] ? "entity:inventory.product" : "registers",
        });
      }
    }
  });

  // Invoicing inbox alerts
  ui.registerInboxProvider("invoicing", (state, push) => {
    const registers = state.projection?.registers || {};
    const entities = state.projection?.entities || {};
    const schemaEntities = state.schema?.entities || {};
    const intents = state.schema?.intents || {};
    const today = ui.todayIso();
    const arRows = registers["invoicing.arLedger"] || [];
    const openBalanceByCustomer = new Map();

    for (const row of arRows) {
      const v = row.values || {};
      const customerId = String(v.customerId || row.groupKey || "");
      const alias = String(v.accountAlias || customerId);
      const balanceDue = Number(v.balanceDue ?? 0);
      const creditLimit = Number(v.creditLimit ?? 0);
      if (balanceDue > 0) openBalanceByCustomer.set(customerId, balanceDue);

      if (creditLimit > 0 && balanceDue > creditLimit) {
        push({
          id: `ar:limit:${customerId}`,
          key: `ar:limit:${customerId}:${balanceDue}`,
          priority: "urgent",
          score: 94,
          entityId: "core.contact",
          recordId: customerId,
          entityLabel: "Cashflow",
          title: `Over credit limit: ${alias}`,
          reason: `${ui.formatCurrency(balanceDue)} owed vs ${ui.formatCurrency(creditLimit)} limit.`,
          meta: v.lastDate ? `Last activity ${v.lastDate}` : "AR Ledger",
          primaryAction: intents["invoicing.recordPayment"]
            ? { label: "Collect", intentId: "invoicing.recordPayment", prefill: { customerId, amount: balanceDue } }
            : { label: "Open Cashflow", nav: "entity:invoicing.invoice" },
          secondaryNav: "entity:invoicing.invoice",
        });
      } else if (v.status === "Open" && balanceDue > 0) {
        push({
          id: `ar:open:${customerId}`,
          key: `ar:open:${customerId}:${balanceDue}`,
          priority: "todo",
          score: 76,
          entityId: "core.contact",
          recordId: customerId,
          entityLabel: "Cashflow",
          title: `Collect receivable: ${alias}`,
          reason: `${ui.formatCurrency(balanceDue)} open balance ready to collect.`,
          meta: v.lastDate ? `Last activity ${v.lastDate}` : "AR Ledger",
          primaryAction: intents["invoicing.recordPayment"]
            ? { label: "Collect", intentId: "invoicing.recordPayment", prefill: { customerId, amount: balanceDue } }
            : { label: "Open Cashflow", nav: "entity:invoicing.invoice" },
          secondaryNav: schemaEntities["invoicing.invoice"] ? "entity:invoicing.invoice" : "registers",
        });
      }
    }

    for (const inv of Object.values(entities["invoicing.invoice"] || {})) {
      const dueDate = String(inv.data?.dueDate || "");
      const customerId = String(inv.data?.customerId || "");
      const openBal = openBalanceByCustomer.get(customerId) || 0;
      if (dueDate && dueDate < today && openBal > 0) {
        push({
          id: `inv:overdue:${inv.id}`,
          key: `inv:overdue:${inv.id}:${dueDate}:${openBal}`,
          priority: "urgent",
          score: 92,
          entityId: "invoicing.invoice",
          recordId: inv.id,
          entityLabel: "Cashflow",
          title: `Overdue invoice ${inv.data?.invoiceNumber || inv.id}`,
          reason: `Due ${dueDate} for ${ui.resolveRefAlias("core.contact", customerId)} (${ui.formatCurrency(inv.data?.totalAmount || openBal)}).`,
          meta: `Balance owed ${ui.formatCurrency(openBal)}`,
          primaryAction: intents["invoicing.recordPayment"]
            ? { label: "Collect", intentId: "invoicing.recordPayment", prefill: { customerId, amount: openBal } }
            : { label: "Open Cashflow", nav: "entity:invoicing.invoice" },
          secondaryNav: "entity:invoicing.invoice",
        });
      }
    }
  });

  ui.registerInboxProvider("business-ops", (state, push) => {
    const entities = state.projection?.entities || {};
    const intents = state.schema?.intents || {};

    for (const ord of Object.values(entities["business.order"] || {})) {
      if (ord.data?.status !== "confirmed") continue;
      const party = ui.resolveRefAlias("core.contact", String(ord.data.counterpartyRef || ""));
      push({
        id: `biz:order:${ord.id}`,
        key: `biz:order:${ord.id}:${ord.data.status}`,
        priority: "todo",
        score: 70,
        entityId: "business.order",
        recordId: ord.id,
        entityLabel: "Orders",
        title: `Fulfill ${ord.data.direction || "sale"} ${ord.data.orderCode || ord.id}`,
        reason: `${party} — ${ui.formatCurrency(ord.data.totalAmount || 0)} due ${ord.data.dueDate || "soon"}.`,
        meta: ord.data.direction || "order",
        primaryAction: intents["business.advanceOrder"]
          ? { label: "Mark Fulfilled", intentId: "business.advanceOrder", prefill: { orderRef: ord.id, nextStatus: "fulfilled" } }
          : { label: "Open Orders", nav: "entity:business.order" },
        secondaryNav: "entity:business.order",
      });
    }

    for (const exp of Object.values(entities["business.expense"] || {})) {
      if (exp.data?.status !== "open") continue;
      const vendor = ui.resolveRefAlias("core.contact", String(exp.data.vendorRef || ""));
      push({
        id: `biz:expense:${exp.id}`,
        key: `biz:expense:${exp.id}:${exp.data.status}`,
        priority: "review",
        score: 64,
        entityId: "business.expense",
        recordId: exp.id,
        entityLabel: "Expenses",
        title: `Pay expense ${exp.data.expenseCode || exp.id}: ${ui.formatCurrency(exp.data.amount || 0)}`,
        reason: `${vendor} (${exp.data.costCategory || "expense"}) due ${exp.data.dueDate || "soon"}.`,
        meta: exp.data.costCategory || "expense",
        primaryAction: intents["business.payExpense"]
          ? { label: "Pay Expense", intentId: "business.payExpense", prefill: { expenseRef: exp.id } }
          : { label: "Open Expenses", nav: "entity:business.expense" },
        secondaryNav: "entity:business.expense",
      });
    }
  });

  ui.registerFormHelper("inventory.receiveGoods", {
    render: () => `
      <span>Test bitemporal recalculation?</span>
      <button type="button" id="fill-backdate-btn" class="btn btn-secondary btn-sm">Fill Past Delivery (2026-01-05)</button>
    `,
    mount: (container) => {
      container.querySelector("#fill-backdate-btn")?.addEventListener("click", () => {
        const prodSel = document.getElementById("if-productId");
        if (prodSel && prodSel.options.length > 1 && !prodSel.value) prodSel.selectedIndex = 1;
        const qty = document.getElementById("if-quantity");
        const cost = document.getElementById("if-unitCost");
        const date = document.getElementById("if-effectiveDate");
        const ref = document.getElementById("if-reference");
        if (qty) qty.value = "10";
        if (cost) cost.value = "120";
        if (date) date.value = "2026-01-05";
        if (ref) ref.value = "PAST-DELIVERY";
        ui.toast("Filled example — click Save to watch weighted-average cost replay!");
      });
    },
  });

  // =========================================================================
  // WHOLE-UI SHELL: Operations & Commerce OS
  // =========================================================================
  ui.registerShell?.("operations", {
    appId: "business",
    label: "Operations",
    tagline: "Command desk for orders, receivables, customers, inventory & cashflow",
    priority: 94,
    accent: "#0284c7",
    accentDark: "#38bdf8",
    claimedEntities: [
      "business.order",
      "business.unit",
      "business.expense",
      "invoicing.invoice",
      "inventory.product",
    ],
    appliesTo: (st) =>
      Boolean(
        st?.schema?.entities?.["business.order"] ||
          st?.schema?.entities?.["invoicing.invoice"] ||
          st?.schema?.entities?.["inventory.product"],
      ),
    render(state, ctx) {
      const esc = ui.escapeHtml;
      const today = ui.todayIso();
      const ents = state.schema?.entities || {};
      const intents = state.schema?.intents || {};
      const products = Object.values(state.projection?.entities?.["inventory.product"] || {});
      const invoices = Object.values(state.projection?.entities?.["invoicing.invoice"] || {});
      const orders = Object.values(state.projection?.entities?.["business.order"] || {});
      const expenses = Object.values(state.projection?.entities?.["business.expense"] || {});
      const openExpenses = expenses.filter((e) => e.data?.status === "open");
      const openExpTotal = openExpenses.reduce((s, e) => s + Number(e.data?.amount || 0), 0);
      const units = Object.values(state.projection?.entities?.["business.unit"] || {});
      const contacts = Object.values(state.projection?.entities?.["core.contact"] || {});
      const arRows = state.projection?.registers?.["invoicing.arLedger"] || [];
      const cashflowRows = state.projection?.registers?.["business.cashflowLedger"] || [];
      const netOperatingCash = cashflowRows.reduce((s, r) => s + Number(r.values?.netCashflow || 0), 0);
      const openAr = arRows.reduce((s, r) => s + Number(r.values?.balanceDue || 0), 0);
      const collectedAr = arRows.reduce((s, r) => s + Number(r.values?.paid ?? r.values?.totalPaid ?? 0), 0);
      const skuSummaries = products.map((rec) => ({ rec, stock: summarizeProductStock(state, rec.id) }));
      const stockValue = skuSummaries.reduce((s, x) => s + x.stock.totalValue, 0);
      const stockAlerts = skuSummaries.filter((x) => x.stock.status === "Backorder" || x.stock.status === "Low Stock");
      const activeOrders = orders.filter((o) => o.data?.status !== "billed" && o.data?.status !== "cancelled");
      const triageCount = ctx.inbox?.actionCount || 0;
      const hasExpensesView = Boolean(ents["business.expense"] || state.schema?.registers?.["business.cashflowLedger"]);

      let activeTab = ctx.tab || "home";
      let mountView = "";
      if (ctx.requestedView) {
        if (ctx.requestedView === "entity:business.order") activeTab = "orders";
        else if (ctx.requestedView === "entity:invoicing.invoice") activeTab = "invoices";
        else if (ctx.requestedView === "entity:business.expense") activeTab = "expenses";
        else if (ctx.requestedView === "entity:inventory.product") activeTab = "stock";
        else if (ctx.requestedView === "entity:core.contact") activeTab = "customers";
        else if (ctx.requestedView === "entity:activity.task") activeTab = "tasks";
        else if (ctx.requestedView === "entity:collab.note") activeTab = "docs";
        else if (ctx.requestedView === "entity:chat.channel") activeTab = "chat";
        else if (ctx.requestedView === "entity:business.unit") activeTab = "units";
        else if (ctx.requestedView === "registers") activeTab = "ledgers";
        else {
          activeTab = `ext:${ctx.requestedView}`;
          mountView = ctx.requestedView;
        }
      } else if (activeTab.startsWith("ext:")) {
        mountView = activeTab.slice(4);
      }

      if (!mountView) {
        if (activeTab === "orders" && ents["business.order"]) mountView = "entity:business.order";
        else if (activeTab === "invoices" && ents["invoicing.invoice"]) mountView = "entity:invoicing.invoice";
        else if (activeTab === "stock" && ents["inventory.product"]) mountView = "entity:inventory.product";
        else if (activeTab === "clearing" && ents["trade.listing"]) mountView = "entity:trade.listing";
        else if (activeTab === "tasks" && ents["activity.task"]) mountView = "entity:activity.task";
        else if (activeTab === "docs" && ents["collab.note"]) mountView = "entity:collab.note";
        else if (activeTab === "chat" && ents["chat.channel"]) mountView = "entity:chat.channel";
        else if (activeTab === "units" && ents["business.unit"]) mountView = "entity:business.unit";
        else if (activeTab === "ledgers") mountView = "registers";
      }

      let stageHtml = "";
      if (mountView) {
        stageHtml = `<div id="ops-mounted-surface" class="shell-stage-container"></div>`;
      } else if (activeTab === "expenses") {
        const totalInflows = cashflowRows.reduce((s, r) => s + Number(r.values?.inflows || 0), 0);
        const totalOutflows = cashflowRows.reduce((s, r) => s + Number(r.values?.outflows || 0), 0);
        const nextExpCode = `EXP-${expenses.length + 3001}`;
        const sortedExpenses = [...expenses].sort(
          (a, b) => (a.data?.status === "open" ? 0 : 1) - (b.data?.status === "open" ? 0 : 1),
        );
        stageHtml = `
          <div class="app-biz-shell">
            <div class="surface-bar">
              <div class="surface-title-inline">
                <h1>Cashflow &amp; Operating Expenses</h1>
                <span class="badge ${openExpTotal > 0 ? "badge-warn" : "badge-ok"}">${openExpenses.length} open${openExpTotal > 0 ? ` · ${esc(ui.formatCurrency(openExpTotal))} unpaid` : ""}</span>
              </div>
              ${
                (contacts.length === 0 || units.length === 0) && intents["business.recordExpense"]
                  ? `<button type="button" class="btn btn-primary btn-sm" data-intent="business.recordExpense">+ Record Expense</button>`
                  : ""
              }
            </div>

            <div class="app-biz-ribbon">
              <div class="app-biz-ribbon-metrics">
                <span class="app-biz-metric-pill"><small>Operating Inflows</small><strong style="color:var(--success)">${esc(ui.formatCurrency(totalInflows))}</strong></span>
                <span class="app-biz-metric-pill"><small>Paid Outflows</small><strong>${esc(ui.formatCurrency(totalOutflows))}</strong></span>
                <span class="app-biz-metric-pill"><small>Net Cashflow</small><strong style="color:${netOperatingCash < 0 ? "var(--warn)" : "var(--success)"}">${esc(ui.formatCurrency(netOperatingCash))}</strong></span>
                <span class="app-biz-metric-pill"><small>Open Bills</small><strong style="color:${openExpTotal > 0 ? "var(--warn)" : "var(--text)"}">${esc(ui.formatCurrency(openExpTotal))}</strong></span>
              </div>
            </div>

            ${
              contacts.length > 0 && units.length > 0 && intents["business.recordExpense"]
                ? `<form id="ops-inline-expense-form" class="inline-create-strip" aria-label="Record operating expense">
                    <span class="badge mono">${esc(nextExpCode)}</span>
                    <select id="exp-q-vendor" aria-label="Vendor" required>
                      ${contacts.map((c) => `<option value="${esc(c.id)}">${esc(c.data?.alias || c.id)}</option>`).join("")}
                    </select>
                    <select id="exp-q-unit" aria-label="Operating unit" required>
                      ${units.map((u) => `<option value="${esc(u.id)}">${esc(u.data?.alias || u.id)}</option>`).join("")}
                    </select>
                    <select id="exp-q-cat" aria-label="Cost category">
                      <option value="materials">materials</option>
                      <option value="freight">freight</option>
                      <option value="tools">tools</option>
                      <option value="rent">rent</option>
                      <option value="services">services</option>
                      <option value="utilities">utilities</option>
                    </select>
                    <input id="exp-q-amt" type="number" min="0.01" step="0.01" placeholder="$ Amount" aria-label="Amount" required>
                    <input id="exp-q-note" type="text" placeholder="Bill note…" aria-label="Expense note">
                    <button type="submit" class="btn btn-primary btn-sm">Log Bill</button>
                  </form>`
                : ""
            }

            <div class="app-biz-cashflow-split">
              <section class="app-biz-ar-stack" aria-label="Unit cashflow">
                <div class="app-biz-stage-head"><span>Unit Cashflow (${cashflowRows.length})</span></div>
                ${
                  cashflowRows.length === 0
                    ? `<p class="hint">Pay an expense or fulfill orders to see operating unit cashflow.</p>`
                    : cashflowRows
                        .map((row) => {
                          const v = row.values || {};
                          const net = Number(v.netCashflow || 0);
                          return `<article class="app-biz-sku-card">
                            <div class="app-biz-sku-head">
                              <strong class="mono">${esc(v.unitAlias || row.groupKey)}</strong>
                              ${ui.formatCellValue(v.standing || (net >= 0 ? "Positive" : "Deficit"), "badge")}
                            </div>
                            <div class="app-biz-sku-nums">
                              <div><small>Inflows</small><strong>${esc(ui.formatCurrency(v.inflows || 0))}</strong></div>
                              <div><small>Outflows</small><strong>${esc(ui.formatCurrency(v.outflows || 0))}</strong></div>
                              <div><small>Net</small><strong>${esc(ui.formatCurrency(net))}</strong></div>
                            </div>
                          </article>`;
                        })
                        .join("")
                }
              </section>

              <section class="app-biz-inv-stream" aria-label="Expense bills">
                <div class="app-biz-stage-head"><span>Expense Bills (${sortedExpenses.length})</span></div>
                ${
                  sortedExpenses.length === 0
                    ? ui.renderEmptyState({ icon: "▤", title: "No expenses logged", desc: "Record vendor bills, freight, or rent above." })
                    : sortedExpenses
                        .map((ex) => {
                          const isOpen = ex.data?.status === "open";
                          const vendorAlias = ui.resolveRefAlias("core.contact", String(ex.data?.vendorRef || ""));
                          const unitAlias = ui.resolveRefAlias("business.unit", String(ex.data?.unitRef || ""));
                          const payPayload = esc(JSON.stringify({ expenseRef: ex.id, method: "bank", effectiveDate: today }));
                          return `<article class="app-biz-inv-row">
                            <div>
                              <div class="row-actions-cell" style="flex-wrap:wrap">
                                <button type="button" class="record-title-btn mono" data-inspect-entity="business.expense" data-inspect-record="${esc(ex.id)}">${esc(ex.data?.expenseCode || ex.id)}</button>
                                <span class="badge">${esc(ex.data?.costCategory || "expense")}</span>
                                <span class="mono" style="font-size:0.8rem">${esc(vendorAlias)} · ${esc(unitAlias)}</span>
                              </div>
                              <div class="activity-meta">${ex.data?.note ? `${esc(ex.data.note)} · ` : ""}Due ${esc(ex.data?.dueDate || "—")}</div>
                            </div>
                            <div class="row-actions-cell">
                              <strong class="mono">${esc(ui.formatCurrency(ex.data?.amount || 0))}</strong>
                              ${
                                isOpen && intents["business.payExpense"]
                                  ? `<button type="button" class="btn btn-primary btn-sm" data-direct-intent="business.payExpense" data-direct-payload="${payPayload}" data-direct-toast="Paid ${esc(ex.data?.expenseCode || ex.id)}">Pay</button>`
                                  : `<span class="badge badge-ok">paid</span>`
                              }
                            </div>
                          </article>`;
                        })
                        .join("")
                }
              </section>
            </div>
          </div>`;
      } else if (activeTab === "customers") {
        stageHtml = `
          <div class="app-biz-shell">
            <div class="surface-bar">
              <div class="surface-title-inline">
                <h1>Customers &amp; Accounts</h1>
                <span class="badge">${contacts.length}</span>
              </div>
              <div class="row-actions-cell">
                ${intents["core.createContact"] ? `<button type="button" class="btn btn-primary btn-sm" data-intent="core.createContact" data-prefill="${esc(JSON.stringify({ type: "customer" }))}">+ Add Customer</button>` : ""}
              </div>
            </div>
            ${
              contacts.length === 0
                ? ui.renderEmptyState({ icon: "@", title: "No customer accounts yet", desc: "Add a customer or partner to issue invoices and track orders." })
                : `<div class="app-biz-sku-grid">
                    ${contacts
                      .map((c) => {
                        const ar = getCustomerAr(state, c.id);
                        const due = Number(ar?.balanceDue || 0);
                        const custOrders = orders.filter((o) => String(o.data?.counterpartyRef || "") === c.id).length;
                        const payPayload = esc(JSON.stringify({ customerId: c.id, amount: due, method: "bank", effectiveDate: today }));
                        return `<article class="app-biz-sku-card">
                          <div class="app-biz-sku-head">
                            <div>
                              <button type="button" class="record-title-btn mono" data-inspect-entity="core.contact" data-inspect-record="${esc(c.id)}">${esc(c.data?.alias || c.id)}</button>
                              <div class="activity-meta">${esc(c.data?.type || "account")}${c.data?.email ? ` · ${esc(c.data.email)}` : ""}</div>
                            </div>
                            ${ui.formatCellValue(due > 0 ? "Open" : "Settled", "badge")}
                          </div>
                          <div class="app-biz-sku-nums">
                            <div><small>Balance Due</small><strong>${esc(ui.formatCurrency(due))}</strong></div>
                            <div><small>Paid</small><strong>${esc(ui.formatCurrency(ar?.paid ?? ar?.totalPaid ?? 0))}</strong></div>
                            <div><small>Orders</small><strong>${custOrders}</strong></div>
                          </div>
                          <div class="row-actions-cell" style="justify-content:space-between;flex-wrap:wrap">
                            ${intents["invoicing.createInvoice"] ? `<button type="button" class="omnibar-chip" data-intent="invoicing.createInvoice" data-prefill="${esc(JSON.stringify({ customerId: c.id }))}">+ Invoice</button>` : "<span></span>"}
                            ${
                              due > 0 && intents["invoicing.recordPayment"]
                                ? `<button type="button" class="btn btn-primary btn-sm" data-direct-intent="invoicing.recordPayment" data-direct-payload="${payPayload}" data-direct-toast="Collected ${esc(ui.formatCurrency(due))}">Collect ${esc(ui.formatCurrency(due))}</button>`
                                : ""
                            }
                          </div>
                        </article>`;
                      })
                      .join("")}
                  </div>`
            }
          </div>`;
      } else {
        // Command Desk Home
        const openArRows = arRows.filter((r) => Number(r.values?.balanceDue || 0) > 0);
        stageHtml = `
          <div class="app-biz-shell">
            <div class="surface-bar">
              <div class="surface-title-inline">
                <h1>Command Desk</h1>
              </div>
              <div class="row-actions-cell" style="flex-wrap:wrap">
                ${intents["invoicing.createInvoice"] ? `<button type="button" class="btn btn-primary btn-sm" data-intent="invoicing.createInvoice">+ New Invoice</button>` : ""}
                ${intents["business.createOrder"] ? `<button type="button" class="btn btn-secondary btn-sm" data-intent="business.createOrder">+ New Order</button>` : ""}
                ${intents["inventory.createProduct"] ? `<button type="button" class="btn btn-secondary btn-sm" data-intent="inventory.createProduct">+ Add Item</button>` : ""}
              </div>
            </div>

            <div class="ops-kpi-grid">
              ${
                ents["invoicing.invoice"]
                  ? `<button type="button" class="ops-kpi-card" data-shell-tab="invoices">
                      <span class="ops-kpi-label">Receivables Due</span>
                      <span class="ops-kpi-val" style="color:${openAr > 0 ? "var(--warn)" : "var(--text)"}">${esc(ui.formatCurrency(openAr))}</span>
                      <span class="activity-meta">${openArRows.length} open account${openArRows.length === 1 ? "" : "s"} · ${invoices.length} invoices</span>
                    </button>
                    <button type="button" class="ops-kpi-card" data-shell-tab="invoices">
                      <span class="ops-kpi-label">Collected Cash</span>
                      <span class="ops-kpi-val" style="color:var(--success)">${esc(ui.formatCurrency(collectedAr))}</span>
                      <span class="activity-meta">Verified ledger total</span>
                    </button>`
                  : ""
              }
              ${
                ents["inventory.product"]
                  ? `<button type="button" class="ops-kpi-card" data-shell-tab="stock">
                      <span class="ops-kpi-label">Inventory Value</span>
                      <span class="ops-kpi-val">${esc(ui.formatCurrency(stockValue))}</span>
                      <span class="activity-meta">${products.length} items${stockAlerts.length > 0 ? ` · ${stockAlerts.length} low/backorder` : " · All stocked"}</span>
                    </button>`
                  : ""
              }
              ${
                ents["business.order"]
                  ? `<button type="button" class="ops-kpi-card" data-shell-tab="orders">
                      <span class="ops-kpi-label">Active Orders</span>
                      <span class="ops-kpi-val">${activeOrders.length}</span>
                      <span class="activity-meta">${orders.length} total orders</span>
                    </button>`
                  : ""
              }
              ${
                hasExpensesView
                  ? `<button type="button" class="ops-kpi-card" data-shell-tab="expenses">
                      <span class="ops-kpi-label">Operating Cashflow</span>
                      <span class="ops-kpi-val" style="color:${netOperatingCash < 0 ? "var(--warn)" : "var(--text)"}">${esc(ui.formatCurrency(netOperatingCash))}</span>
                      <span class="activity-meta">${openExpenses.length > 0 ? `${openExpenses.length} open bills (${esc(ui.formatCurrency(openExpTotal))})` : "All vendor bills paid"}</span>
                    </button>`
                  : ""
              }
            </div>

            <div class="ops-desk-split">
              <section style="display:flex;flex-direction:column;gap:0.6rem">
                <div class="app-biz-stage-head"><span>Action Queue (${triageCount})</span></div>
                ${ui.renderInboxFeedHtml({ limit: 12, emptyText: "Operations clear — no overdue invoices, backorders, or urgent tasks." })}
              </section>

              <aside style="display:flex;flex-direction:column;gap:0.8rem">
                ${
                  openArRows.length > 0
                    ? `<div class="app-biz-sku-card">
                        <div class="app-biz-stage-head"><span>Ready to Collect</span><button type="button" class="link-btn" style="font-size:0.74rem" data-shell-tab="invoices">All</button></div>
                        ${openArRows
                          .slice(0, 4)
                          .map((r) => {
                            const v = r.values || {};
                            const cid = String(v.customerId || r.groupKey || "");
                            const due = Number(v.balanceDue || 0);
                            const payPayload = esc(JSON.stringify({ customerId: cid, amount: due, method: "bank", effectiveDate: today }));
                            return `<div class="app-biz-widget-row">
                              <div>
                                <button type="button" class="record-title-btn mono" data-inspect-entity="core.contact" data-inspect-record="${esc(cid)}">${esc(v.accountAlias || cid)}</button>
                                <div class="activity-meta">${esc(ui.formatCurrency(due))} due</div>
                              </div>
                              ${intents["invoicing.recordPayment"] ? `<button type="button" class="btn btn-primary btn-sm" data-direct-intent="invoicing.recordPayment" data-direct-payload="${payPayload}" data-direct-toast="Collected ${esc(ui.formatCurrency(due))}">Collect</button>` : ""}
                            </div>`;
                          })
                          .join("")}
                      </div>`
                    : ""
                }
                ${
                  skuSummaries.length > 0
                    ? `<div class="app-biz-sku-card">
                        <div class="app-biz-stage-head"><span>Quick Stock Adjust</span><button type="button" class="link-btn" style="font-size:0.74rem" data-shell-tab="stock">All items</button></div>
                        ${skuSummaries
                          .slice(0, 4)
                          .map(
                            ({ rec, stock }) => `<div class="app-biz-widget-row">
                              <div>
                                <button type="button" class="record-title-btn mono" data-inspect-entity="inventory.product" data-inspect-record="${esc(rec.id)}">${esc(rec.data?.alias || rec.id)}</button>
                                <div class="activity-meta">${ui.formatNumber(stock.onHand)} on hand · ${esc(stock.status)}</div>
                              </div>
                              ${renderStockSteppersHtml(ui, rec, stock, true)}
                            </div>`,
                          )
                          .join("")}
                      </div>`
                    : ""
                }
              </aside>
            </div>
          </div>`;
      }

      const mobileTabs = [
        { id: "home", label: "Desk" },
        ...(ents["business.order"] ? [{ id: "orders", label: "Orders" }] : []),
        ...(ents["invoicing.invoice"] ? [{ id: "invoices", label: "Invoices" }] : []),
        ...(ents["inventory.product"] ? [{ id: "stock", label: "Stock" }] : []),
        { id: "customers", label: "Customers" },
      ];

      return `
        <div class="ops-shell has-bottom-nav" data-ops-mount-view="${esc(mountView)}">
          <aside class="ops-sidebar">
            <div>
              <nav aria-label="Operations navigation">
                <div class="ops-nav-group">
                  <span class="ops-nav-heading">Overview</span>
                  <button type="button" class="ops-nav-btn" data-shell-tab="home"${activeTab === "home" ? ' aria-current="page"' : ""}>
                    <span>Command Desk</span>
                    ${triageCount > 0 ? `<span class="badge ${(ctx.inbox?.urgentCount || 0) > 0 ? "badge-danger" : "badge-warn"}">${triageCount}</span>` : ""}
                  </button>
                </div>

                <div class="ops-nav-group">
                  <span class="ops-nav-heading">Revenue &amp; Finance</span>
                  ${ents["business.order"] ? `<button type="button" class="ops-nav-btn" data-shell-tab="orders"${activeTab === "orders" ? ' aria-current="page"' : ""}><span>Orders</span><span class="badge">${activeOrders.length}</span></button>` : ""}
                  ${ents["invoicing.invoice"] ? `<button type="button" class="ops-nav-btn" data-shell-tab="invoices"${activeTab === "invoices" ? ' aria-current="page"' : ""}><span>Invoices &amp; AR</span>${openAr > 0 ? `<span class="badge badge-warn">${esc(ui.formatCurrency(openAr))}</span>` : ""}</button>` : ""}
                  ${hasExpensesView ? `<button type="button" class="ops-nav-btn" data-shell-tab="expenses"${activeTab === "expenses" ? ' aria-current="page"' : ""}><span>Cashflow &amp; Bills</span>${openExpTotal > 0 ? `<span class="badge badge-warn">${openExpenses.length}</span>` : ""}</button>` : ""}
                  ${ents["core.contact"] ? `<button type="button" class="ops-nav-btn" data-shell-tab="customers"${activeTab === "customers" ? ' aria-current="page"' : ""}><span>Customers</span><span class="badge">${contacts.length}</span></button>` : ""}
                </div>

                ${
                  ents["inventory.product"]
                    ? `<div class="ops-nav-group">
                        <span class="ops-nav-heading">Supply</span>
                        <button type="button" class="ops-nav-btn" data-shell-tab="stock"${activeTab === "stock" ? ' aria-current="page"' : ""}><span>Items &amp; Stock</span>${stockAlerts.length > 0 ? `<span class="badge badge-danger">${stockAlerts.length}</span>` : `<span class="badge">${products.length}</span>`}</button>
                      </div>`
                    : ""
                }

                ${
                  ents["business.unit"] || Object.keys(state.schema?.registers || {}).length > 0
                    ? `<div class="ops-nav-group">
                        <span class="ops-nav-heading">Structure</span>
                        ${ents["business.unit"] ? `<button type="button" class="ops-nav-btn" data-shell-tab="units"${activeTab === "units" ? ' aria-current="page"' : ""}><span>Operating Units</span></button>` : ""}
                        ${Object.keys(state.schema?.registers || {}).length > 0 ? `<button type="button" class="ops-nav-btn" data-switch-shell="treasury"><span>Ledgers</span><span class="activity-meta" aria-hidden="true">↗</span></button>` : ""}
                      </div>`
                    : ""
                }
              </nav>
            </div>
          </aside>

          <div class="ops-stage">
            ${stageHtml}
          </div>

          <nav class="shell-bottom-nav" aria-label="Operations mobile navigation">
            ${mobileTabs
              .slice(0, 5)
              .map(
                (t) => `<button type="button" data-shell-tab="${esc(t.id)}"${activeTab === t.id ? ' aria-current="page"' : ""}><span>${esc(t.label)}</span></button>`,
              )
              .join("")}
          </nav>
        </div>`;
    },
    mount(root, state) {
      const view = root.querySelector(".ops-shell")?.dataset?.opsMountView || "";
      if (view) {
        ui.mountSurface?.(root.querySelector("#ops-mounted-surface"), view);
        return;
      }
      root.querySelector("#ops-inline-expense-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const count = Object.keys(state.projection?.entities?.["business.expense"] || {}).length + 3001;
        const vendorRef = root.querySelector("#exp-q-vendor")?.value || "";
        const unitRef = root.querySelector("#exp-q-unit")?.value || "";
        const costCategory = root.querySelector("#exp-q-cat")?.value || "materials";
        const amount = Number(root.querySelector("#exp-q-amt")?.value || 0);
        const note = (root.querySelector("#exp-q-note")?.value || "").trim();
        if (!vendorRef || !unitRef || !amount) return;
        const today = ui.todayIso();
        try {
          await ui.dispatchIntent("business.recordExpense", {
            expenseCode: `EXP-${count}`,
            vendorRef,
            unitRef,
            costCategory,
            amount,
            effectiveDate: today,
            dueDate: ui.addDaysIso(14, today),
            ...(note ? { note } : {}),
          });
          ui.toast(`Logged EXP-${count}.`, "success");
        } catch (err) {
          ui.toast(err.message);
        }
      });
    },
  });
}

export function mountUi(scope, scopedUi) {
  if (scope?.signal?.aborted || !scopedUi) return;
  _scopedUi = scopedUi;
  scope?.trackDisposer?.(() => {
    if (_scopedUi === scopedUi) _scopedUi = null;
  });
  registerBusinessUI(scope);
}

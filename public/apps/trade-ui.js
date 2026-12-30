// Trade & Mutual Credit — All-At-Once Polymorphic Orderbook & Bilateral Clearing Desk
// Zero hidden tabs: 1-click exchange acceptance & settlement, Ask ⇄ Bid orderbook, and live clearing meters.

/** @type {any} */
let _scopedUi = null;
function getUI() {
  return _scopedUi;
}

const TRADE_CSS = `
/* ---------- Whole-UI Mutual-Credit Marketplace Storefront Shell ---------- */
.market-shell {
  display: flex;
  flex-direction: column;
  min-block-size: calc(100dvh - 2.6rem);
}
.market-masthead {
  background: var(--surface);
  border-block-end: 1px solid var(--border);
  padding: 0.85rem 1.35rem;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem 1.2rem;
}
.market-brand {
  display: flex;
  align-items: center;
  gap: 0.6rem;
}
.market-brand-badge {
  inline-size: 2rem;
  block-size: 2rem;
  border-radius: 10px;
  background: linear-gradient(135deg, #0891b2, #06b6d4);
  color: #fff;
  display: grid;
  place-items: center;
  font-weight: 850;
}
.market-nav {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.3rem;
}
.market-tab-btn {
  padding: 0.38rem 0.78rem;
  border-radius: 999px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--muted);
  font: inherit;
  font-size: 0.83rem;
  font-weight: 650;
  cursor: pointer;
}
.market-tab-btn:hover {
  background: var(--surface-alt);
  color: var(--text);
}
.market-tab-btn[aria-current="page"] {
  background: color-mix(in srgb, #0891b2 13%, var(--surface-alt));
  border-color: color-mix(in srgb, #0891b2 42%, var(--border));
  color: #0891b2;
  font-weight: 800;
  box-shadow: none;
}
.market-body {
  max-inline-size: 1320px;
  inline-size: 100%;
  margin-inline: auto;
  padding: 1.15rem 1.35rem 2.5rem;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}
.market-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 270px), 1fr));
  gap: 0.9rem;
}

.app-trade-shell {
  display: flex;
  flex-direction: column;
  gap: 0.95rem;
}
.app-trade-clearing-strip {
  border: 1px solid color-mix(in srgb, #0891b2 32%, var(--border));
  border-radius: 18px;
  padding: 0.85rem 1rem;
  background: linear-gradient(135deg, color-mix(in srgb, #0891b2 8%, var(--surface)), var(--surface));
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}
.app-trade-orderbook {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) minmax(245px, 0.78fr);
  gap: 0.9rem;
  align-items: start;
}
@media (max-width: 1020px) {
  .app-trade-orderbook {
    grid-template-columns: minmax(0, 1fr);
  }
}
@supports (container-type: inline-size) {
  @container (max-width: 860px) {
    .app-trade-orderbook {
      grid-template-columns: minmax(0, 1fr);
    }
  }
}
.app-trade-lane {
  border: 1px solid var(--border);
  border-radius: 16px;
  padding: 0.8rem;
  background: color-mix(in srgb, var(--surface) 84%, var(--bg));
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}
.app-trade-lane-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 0.74rem;
  font-weight: 750;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--muted);
}
.app-trade-card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 13px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  box-shadow: var(--shadow-sm);
}
.app-trade-stripe {
  block-size: 4px;
  background: linear-gradient(90deg, #0891b2, #22d3ee);
}
.app-trade-stripe.is-want {
  background: linear-gradient(90deg, #6366f1, #818cf8);
}
.app-trade-body {
  padding: 0.8rem 0.9rem;
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}
.app-trade-price {
  font-family: var(--font-mono);
  font-size: 0.86rem;
  font-weight: 800;
  color: #0891b2;
  background: color-mix(in srgb, #0891b2 11%, transparent);
  padding: 0.15rem 0.48rem;
  border-radius: 7px;
  white-space: nowrap;
}
.app-trade-flow {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: center;
  gap: 0.55rem;
}
.app-trade-side {
  border: 1px solid var(--border);
  border-radius: 9px;
  padding: 0.45rem 0.6rem;
  background: var(--bg);
}
.app-trade-meter {
  block-size: 7px;
  border-radius: 999px;
  background: var(--surface-alt);
  overflow: hidden;
}
.app-trade-meter-fill {
  block-size: 100%;
  border-radius: 999px;
  background: #0891b2;
}
.app-trade-meter-fill.is-warn { background: #d97706; }
.app-trade-meter-fill.is-danger { background: #dc2626; }
.app-trade-foot {
  padding: 0.5rem 0.9rem;
  border-block-start: 1px dashed var(--border);
  background: var(--bg);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.45rem;
}
`;

const localState = {
  query: "",
  marketTypeFilter: "all",
};

function resolveParticipant(ui, id) {
  return ui.resolveRefTraitAlias("trade.participant", String(id || ""));
}

function inspectTargetForParticipant(ui, id) {
  const hit = ui.findRecordByTrait("trade.participant", String(id || ""));
  return hit ? { entityId: hit.entityId, recordId: hit.record.id } : null;
}

function renderOrderbookCardHtml(ui, rec) {
  const esc = ui.escapeHtml;
  const pId = String(rec.data.participantRef || "");
  const pAlias = resolveParticipant(ui, pId);
  const target = inspectTargetForParticipant(ui, pId);
  const isWant = rec.data.listingType === "want";
  const prefill = JSON.stringify({
    listingRef: rec.id,
    fromRef: pId,
    offeredSummary: `${rec.data.quantity || 1} ${rec.data.unit || "unit"} ${rec.data.alias || ""}`.trim(),
    creditTransfer: Number(rec.data.creditValue || 0),
    creditUnit: rec.data.creditUnit || "credits",
  });

  return `<article class="app-trade-card">
    <div class="app-trade-stripe${isWant ? " is-want" : ""}"></div>
    <div class="app-trade-body">
      <div class="row-actions-cell" style="justify-content:space-between">
        <button type="button" class="record-title-btn mono" data-inspect-entity="trade.listing" data-inspect-record="${esc(rec.id)}">${esc(rec.data.alias || rec.id)}</button>
        <span class="app-trade-price">${ui.formatNumber(rec.data.creditValue || 0)} ${esc(rec.data.creditUnit || "cr")}</span>
      </div>
      <div class="row-actions-cell" style="flex-wrap:wrap">
        ${target ? `<button type="button" class="badge mono record-title-btn" data-inspect-entity="${esc(target.entityId)}" data-inspect-record="${esc(target.recordId)}">${esc(pAlias)}</button>` : `<span class="badge mono">${esc(pAlias)}</span>`}
        <span class="badge">${esc(rec.data.category || "goods")}</span>
      </div>
      ${rec.data.details ? `<p class="page-desc" style="margin:0;font-size:0.8rem">${esc(rec.data.details)}</p>` : ""}
    </div>
    <div class="app-trade-foot">
      <span class="activity-meta">${ui.formatNumber(rec.data.quantity || 1)} ${esc(rec.data.unit || "unit")}</span>
      <button type="button" class="btn btn-secondary btn-sm" data-intent="trade.proposeExchange" data-prefill="${esc(prefill)}">⇄ Match</button>
    </div>
  </article>`;
}

export function registerTradeUI() {
  const ui = getUI();
  if (!ui) return;

  ui.injectStyle?.("trade", TRADE_CSS);
  ui.registerAppSurface?.("trade", { canvasMode: "wide", accent: "#0891b2", accentDark: "#22d3ee" });

  // Live Home Canvas Widget: Bilateral Clearing Desk
  ui.registerCanvasWidget?.("trade-clearing", {
    title: "Clearinghouse Desk",
    accent: "#0891b2",
    span: "normal",
    order: 40,
    focusView: "entity:trade.listing",
    appliesTo: (st) => Boolean(st?.schema?.entities?.["trade.listing"]),
    render(state) {
      const esc = ui.escapeHtml;
      const today = ui.todayIso();
      const activeEx = Object.values(state.projection?.entities?.["trade.exchange"] || []).filter((e) =>
        ["proposed", "accepted", "disputed"].includes(e.data?.status),
      );
      const clearing = state.projection?.registers?.["trade.clearingLedger"] || [];
      if (activeEx.length === 0 && clearing.length === 0) {
        return `<p class="page-desc" style="margin:0">Orderbook ready — post asks or bids from any trade participant.</p>`;
      }
      return `<div style="display:flex;flex-direction:column;gap:0.45rem">
        ${activeEx
          .slice(0, 3)
          .map((ex) => {
            const st = String(ex.data?.status || "proposed");
            const acceptPayload = esc(JSON.stringify({ exchangeId: ex.id, effectiveDate: today }));
            const settlePayload = esc(
              JSON.stringify({ exchangeId: ex.id, outcome: "completed", markListingFulfilled: "keep-open", effectiveDate: today }),
            );
            return `<div class="app-trade-card" style="box-shadow:none">
              <div class="app-trade-body" style="padding:0.55rem 0.7rem">
                <div class="row-actions-cell" style="justify-content:space-between">
                  <span class="mono" style="font-size:0.78rem"><strong>${esc(resolveParticipant(ui, ex.data?.fromRef))} ⇄ ${esc(resolveParticipant(ui, ex.data?.toRef))}</strong></span>
                  <div class="row-actions-cell">
                    ${st === "proposed" && state.schema?.intents?.["trade.acceptExchange"] ? `<button type="button" class="btn btn-secondary btn-sm" data-direct-intent="trade.acceptExchange" data-direct-payload="${acceptPayload}" data-direct-toast="Accepted ${esc(ex.data?.exchangeCode || "exchange")}">Accept</button>` : ""}
                    ${(st === "proposed" || st === "accepted") && state.schema?.intents?.["trade.settleExchange"] ? `<button type="button" class="btn btn-primary btn-sm" data-direct-intent="trade.settleExchange" data-direct-payload="${settlePayload}" data-direct-toast="Settled ${esc(ex.data?.exchangeCode || "exchange")}">✓ Settle</button>` : ""}
                  </div>
                </div>
              </div>
            </div>`;
          })
          .join("")}
        ${clearing
          .slice(0, 3)
          .map((r) => {
            const v = r.values || {};
            const net = Number(v.netCredits || 0);
            return `<div class="row-actions-cell" style="justify-content:space-between;font-size:0.8rem;padding:0.3rem 0.5rem;border:1px solid var(--border);border-radius:9px;background:var(--bg)">
              <span class="mono">${esc(v.participantAlias || v.participantId)}</span>
              <span class="app-trade-price">${net >= 0 ? "+" : ""}${ui.formatNumber(net)} ${esc(v.creditUnit || "cr")}</span>
            </div>`;
          })
          .join("")}
      </div>`;
    },
  });

  ui.registerSlot("trade-board", {
    label: "Mutual Trade",
    appliesTo: (def) => def.id === "trade.listing",
    render(_entityId, ctx) {
      const state = ui.getState();
      const esc = ui.escapeHtml;
      const today = ui.todayIso();
      const participants = ui.getRecordsWithTrait("trade.participant");
      const allListings = [...ctx.records].sort((a, b) =>
        String(b.createdAt || "").localeCompare(String(a.createdAt || "")),
      );
      const activeExchanges = Object.values(state.projection?.entities?.["trade.exchange"] || []).filter((e) =>
        ["proposed", "accepted", "disputed"].includes(String(e.data?.status || "")),
      );
      const clearingRows = state.projection?.registers?.["trade.clearingLedger"] || [];
      const reliabilityRows = state.projection?.registers?.["trade.reliabilityLedger"] || [];
      const relMap = new Map(reliabilityRows.map((r) => [String(r.groupKey || r.values?.participantId || ""), r.values || {}]));

      const q = localState.query.trim().toLowerCase();
      const filtered = allListings.filter((rec) => {
        if (!q) return true;
        const pAlias = resolveParticipant(ui, rec.data.participantRef);
        return `${rec.data.alias || ""} ${rec.data.details || ""} ${pAlias} ${rec.data.category || ""}`
          .toLowerCase()
          .includes(q);
      });
      const asks = filtered.filter((r) => String(r.data?.listingType || "offer") === "offer");
      const bids = filtered.filter((r) => String(r.data?.listingType || "offer") === "want");

      return `
        <div class="app-trade-shell">
          <div class="surface-bar">
            <div class="surface-title-inline">
              <h1>Mutual Trade</h1>
              <span class="badge">${asks.length} offers · ${bids.length} wants${activeExchanges.length > 0 ? ` · ${activeExchanges.length} active` : ""}</span>
            </div>
            <div class="row-actions-cell">
              <input id="trade-search-input" class="omnibar-select" type="search" value="${esc(localState.query)}" placeholder="Filter listings…" aria-label="Search listings">
              <button type="button" class="btn btn-secondary btn-sm" data-intent="trade.proposeExchange">New Exchange</button>
            </div>
          </div>

          ${
            participants.length > 0 && state.schema?.intents?.["trade.createListing"]
              ? `<form id="trade-inline-orderbook-form" class="inline-create-strip" aria-label="Quick post trade listing">
                  <select id="trd-q-type" aria-label="Offer or Want">
                    <option value="offer">Offer</option>
                    <option value="want">Want</option>
                  </select>
                  <select id="trd-q-part" aria-label="Participant">
                    ${participants
                      .map((p) => {
                        const label = String(p.record.data?.[p.def.titleField || "alias"] || p.record.id);
                        return `<option value="${esc(p.record.id)}">${esc(label)} (${esc(p.entityLabel)})</option>`;
                      })
                      .join("")}
                  </select>
                  <input id="trd-q-alias" type="text" class="mono" placeholder="#solar-repair-lot" aria-label="Listing handle" required>
                  <input id="trd-q-val" type="number" min="0" step="1" value="25" aria-label="Credit value" required>
                  <select id="trd-q-unit" aria-label="Credit unit">
                    <option value="credits">credits</option>
                    <option value="hours">hours</option>
                  </select>
                  <button type="submit" class="btn btn-primary btn-sm">Post</button>
                </form>`
              : ""
          }

          ${
            activeExchanges.length > 0
              ? `<section class="app-trade-clearing-strip" aria-label="Open exchanges">
                  <div class="app-trade-lane-head"><span>Open Exchanges (${activeExchanges.length})</span></div>
                  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,290px),1fr));gap:0.7rem">
                    ${activeExchanges
                      .map((ex) => {
                        const st = String(ex.data?.status || "proposed");
                        const canAccept = st === "proposed" && state.schema?.intents?.["trade.acceptExchange"];
                        const canSettle = (st === "proposed" || st === "accepted") && state.schema?.intents?.["trade.settleExchange"];
                        const canResolve = st === "disputed" && state.schema?.intents?.["trade.resolveDispute"];
                        const acceptPayload = esc(JSON.stringify({ exchangeId: ex.id, effectiveDate: today }));
                        const settlePayload = esc(
                          JSON.stringify({ exchangeId: ex.id, outcome: "completed", markListingFulfilled: "keep-open", effectiveDate: today }),
                        );
                        return `<article class="app-trade-card">
                          <div class="app-trade-body">
                            <div class="row-actions-cell" style="justify-content:space-between">
                              <button type="button" class="record-title-btn mono" data-inspect-entity="trade.exchange" data-inspect-record="${esc(ex.id)}">${esc(ex.data?.exchangeCode || ex.id)}</button>
                              ${ui.formatCellValue(st, "badge")}
                            </div>
                            <div class="app-trade-flow">
                              <div class="app-trade-side"><strong class="mono">${esc(resolveParticipant(ui, ex.data?.fromRef))}</strong><div class="activity-meta">${esc(ex.data?.offeredSummary || "")}</div></div>
                              <span aria-hidden="true" style="color:#0891b2;font-weight:800">⇄</span>
                              <div class="app-trade-side"><strong class="mono">${esc(resolveParticipant(ui, ex.data?.toRef))}</strong><div class="activity-meta">${ui.formatNumber(ex.data?.creditTransfer || 0)} ${esc(ex.data?.creditUnit || "cr")}</div></div>
                            </div>
                          </div>
                          <div class="app-trade-foot">
                            <span class="activity-meta">${esc(ex.data?.effectiveDate || "")}</span>
                            <div class="row-actions-cell">
                              ${canAccept ? `<button type="button" class="btn btn-secondary btn-sm" data-direct-intent="trade.acceptExchange" data-direct-payload="${acceptPayload}" data-direct-toast="Accepted ${esc(ex.data?.exchangeCode || ex.id)}">✓ Accept</button>` : ""}
                              ${canSettle ? `<button type="button" class="btn btn-primary btn-sm" data-direct-intent="trade.settleExchange" data-direct-payload="${settlePayload}" data-direct-toast="Cleared ${esc(ex.data?.exchangeCode || ex.id)}">✓ Settle</button>` : ""}
                              ${canResolve ? `<button type="button" class="btn btn-primary btn-sm" data-intent="trade.resolveDispute" data-prefill="${esc(JSON.stringify({ exchangeId: ex.id }))}">Resolve…</button>` : ""}
                              ${st !== "disputed" ? `<button type="button" class="widget-ctrl-btn" data-intent="trade.flagDispute" data-prefill="${esc(JSON.stringify({ exchangeId: ex.id }))}" title="Flag dispute">Dispute</button>` : ""}
                            </div>
                          </div>
                        </article>`;
                      })
                      .join("")}
                  </div>
                </section>`
              : ""
          }

          <div class="app-trade-orderbook">
            <section class="app-trade-lane" aria-label="Offers">
              <div class="app-trade-lane-head"><span>Offers (${asks.length})</span></div>
              ${asks.length === 0 ? `<p class="hint" style="margin:0">No offers posted.</p>` : asks.map((r) => renderOrderbookCardHtml(ui, r)).join("")}
            </section>

            <section class="app-trade-lane" aria-label="Wants">
              <div class="app-trade-lane-head"><span>Wants (${bids.length})</span></div>
              ${bids.length === 0 ? `<p class="hint" style="margin:0">No wants posted.</p>` : bids.map((r) => renderOrderbookCardHtml(ui, r)).join("")}
            </section>

            <aside class="app-trade-lane" aria-label="Balances">
              <div class="app-trade-lane-head"><span>Balances</span></div>
              ${
                clearingRows.length === 0
                  ? `<p class="hint" style="margin:0">Settle an exchange to view credit balances.</p>`
                  : clearingRows
                      .map((r) => {
                        const v = r.values || {};
                        const pid = String(v.participantId || r.groupKey || "");
                        const net = Number(v.netCredits || 0);
                        const limit = Math.max(1, Number(v.creditLimit || 100));
                        const pct = Math.min(100, Math.round((Math.abs(net) / limit) * 100));
                        const rel = relMap.get(pid);
                        const relPct = rel ? `${Math.round(Number(rel.fulfillmentRate || 100))}% rel` : "";
                        const fillCls = v.standing === "Over Limit" ? "is-danger" : net < 0 ? "is-warn" : "";
                        return `<div class="app-trade-card" style="box-shadow:none">
                          <div class="app-trade-body" style="padding:0.65rem 0.75rem">
                            <div class="row-actions-cell" style="justify-content:space-between">
                              <strong class="mono" style="font-size:0.82rem">${esc(v.participantAlias || pid)}</strong>
                              <span class="app-trade-price">${net >= 0 ? "+" : ""}${ui.formatNumber(net)} ${esc(v.creditUnit || "cr")}</span>
                            </div>
                            <div class="app-trade-meter"><div class="app-trade-meter-fill ${fillCls}" style="width:${pct}%"></div></div>
                            <div class="activity-meta">${ui.formatNumber(v.completedExchanges || 0)} cleared${relPct ? ` · ${esc(relPct)}` : ""} · ±${ui.formatNumber(limit)}</div>
                          </div>
                        </div>`;
                      })
                      .join("")
              }
            </aside>
          </div>
        </div>`;
    },
    mount(root) {
      const searchEl = root.querySelector("#trade-search-input");
      searchEl?.addEventListener("input", () => {
        localState.query = searchEl.value;
        const pos = searchEl.selectionStart;
        ui.renderView();
        const refreshed = document.getElementById("trade-search-input");
        if (refreshed) {
          refreshed.focus();
          if (typeof pos === "number") refreshed.setSelectionRange(pos, pos);
        }
      });

      const form = root.querySelector("#trade-inline-orderbook-form");
      form?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const listingType = root.querySelector("#trd-q-type")?.value || "offer";
        const participantRef = root.querySelector("#trd-q-part")?.value || "";
        const rawAlias = (root.querySelector("#trd-q-alias")?.value || "").trim();
        if (!participantRef || !rawAlias) return;
        const alias = rawAlias.startsWith("#") ? rawAlias : `#${rawAlias.toLowerCase().replace(/\s+/g, "-")}`;
        const creditValue = Number(root.querySelector("#trd-q-val")?.value || 25);
        const creditUnit = root.querySelector("#trd-q-unit")?.value || "credits";
        const btn = form.querySelector('button[type="submit"]');
        if (btn) btn.disabled = true;
        try {
          await ui.dispatchIntent("trade.createListing", {
            alias,
            participantRef,
            listingType,
            category: creditUnit === "hours" ? "services" : "goods",
            quantity: 1,
            unit: creditUnit === "hours" ? "hour" : "lot",
            creditValue,
            creditUnit,
          });
          ui.toast(`Posted ${alias} to orderbook.`, "success");
        } catch (err) {
          ui.toast(err.message);
          if (btn) btn.disabled = false;
        }
      });
    },
  });

  ui.registerViewOverride?.("trade.listing", "trade-board");

  ui.registerInboxProvider("trade", (state, push) => {
    const entities = state.projection?.entities || {};
    const registers = state.projection?.registers || {};
    const intents = state.schema?.intents || {};
    for (const row of registers["trade.clearingLedger"] || []) {
      const v = row.values || {};
      if (v.standing !== "Over Limit") continue;
      push({
        id: `trade:limit:${row.groupKey}`,
        key: `trade:limit:${row.groupKey}:${v.netCredits}`,
        priority: "urgent",
        score: 92,
        entityId: "trade.listing",
        entityLabel: "Clearinghouse",
        title: `Clearing limit exceeded: ${v.participantAlias || v.participantId}`,
        reason: `Net balance ${ui.formatNumber(v.netCredits)} ${v.creditUnit || "credits"} exceeds limit ${ui.formatNumber(v.creditLimit)}.`,
        meta: v.creditUnit || "clearing",
        primaryAction: { label: "Open Orderbook", nav: "entity:trade.listing" },
        secondaryNav: "registers",
      });
    }
    for (const ex of Object.values(entities["trade.exchange"] || {})) {
      const st = String(ex.data?.status || "");
      if (st === "disputed") {
        push({
          id: `trade:dispute:${ex.id}`,
          key: `trade:dispute:${ex.id}:disputed`,
          priority: "urgent",
          score: 95,
          entityId: "trade.exchange",
          recordId: ex.id,
          entityLabel: "Clearinghouse",
          title: `Disputed exchange: ${ex.data?.exchangeCode || ex.id}`,
          reason: ex.data?.disputeNote || ex.data?.offeredSummary || "Requires neutral resolution.",
          meta: "Disputed",
          primaryAction: intents["trade.resolveDispute"]
            ? { label: "Resolve", intentId: "trade.resolveDispute", prefill: { exchangeId: ex.id } }
            : { label: "Open Orderbook", nav: "entity:trade.listing" },
          secondaryNav: "entity:trade.listing",
        });
      } else if (st === "proposed" || st === "accepted") {
        push({
          id: `trade:exchange:${ex.id}`,
          key: `trade:exchange:${ex.id}:${st}`,
          priority: "todo",
          score: st === "accepted" ? 76 : 68,
          entityId: "trade.exchange",
          recordId: ex.id,
          entityLabel: "Clearinghouse",
          title: `${st === "accepted" ? "Settle" : "Clear"} exchange ${ex.data?.exchangeCode || ex.id}`,
          reason: `${resolveParticipant(ui, ex.data?.fromRef)} → ${resolveParticipant(ui, ex.data?.toRef)}: ${ex.data?.offeredSummary || ""}`,
          meta: `${ui.formatNumber(ex.data?.creditTransfer || 0)} ${ex.data?.creditUnit || "credits"}`,
          primaryAction: intents["trade.settleExchange"]
            ? { label: "Settle", intentId: "trade.settleExchange", prefill: { exchangeId: ex.id } }
            : { label: "Open Orderbook", nav: "entity:trade.listing" },
          secondaryNav: "entity:trade.listing",
        });
      }
    }
  });

  // =========================================================================
  // DECLARATIVE SHELL SLOTS: Marketplace (ShellDef compiled in trade.ts)
  // =========================================================================
  const syncActiveParticipant = (state) => {
    const clearingRows = state.projection?.registers?.["trade.clearingLedger"] || [];
    const participants = ui.getRecordsWithTrait("trade.participant");
    const focusPartId = ui.getFocus?.()?.contactId || ui.getFocus?.()?.householdId || "";
    const activePart =
      participants.find((p) => p.record.id === localState.activeParticipantId) ||
      (focusPartId ? participants.find((p) => p.record.id === focusPartId) : null) ||
      participants[0] ||
      null;
    if (activePart) localState.activeParticipantId = activePart.record.id;
    const activeClearingRow = activePart
      ? clearingRows.find((r) => String(r.values?.participantId || r.groupKey || "") === activePart.record.id)
      : null;
    const activeNetCr = Number(activeClearingRow?.values?.netCredits || 0);
    return { participants, activePart, clearingRows, activeNetCr };
  };

  ui.registerStageSlot?.("trade-participant-header", {
    render(state) {
      const esc = ui.escapeHtml;
      const { participants, activePart, activeNetCr } = syncActiveParticipant(state);
      if (participants.length === 0) {
        return `<button type="button" class="btn btn-primary btn-sm" data-intent="trade.createListing">+ Post Listing</button>`;
      }
      return `<label class="row-actions-cell" style="font-size:0.76rem;color:var(--muted)">
        <span>Trading as</span>
        <select id="market-active-part" class="omnibar-select mono">
          ${participants.map((p) => `<option value="${esc(p.record.id)}" ${activePart?.record.id === p.record.id ? "selected" : ""}>${esc(p.record.data?.[p.def.titleField || "alias"] || p.record.id)}</option>`).join("")}
        </select>
        <span class="badge ${activeNetCr >= 0 ? "badge-ok" : "badge-warn"} mono">${activeNetCr >= 0 ? "+" : ""}${ui.formatNumber(activeNetCr)} cr</span>
      </label>`;
    },
    mount(root) {
      root.querySelector("#market-active-part")?.addEventListener("change", (e) => {
        localState.activeParticipantId = e.target.value;
        const hit = ui.findRecordByTrait("trade.participant", e.target.value);
        if (hit) ui.setFocus?.({ entityId: hit.entityId, recordId: hit.record.id });
        ui.renderView();
      });
    },
  });

  ui.registerStageSlot?.("trade-storefront-home", {
    render(state) {
      const esc = ui.escapeHtml;
      const today = ui.todayIso();
      const { participants, activePart } = syncActiveParticipant(state);
      const listings = Object.values(state.projection?.entities?.["trade.listing"] || {}).sort((a, b) =>
        String(b.createdAt || "").localeCompare(String(a.createdAt || "")),
      );
      const allExchanges = Object.values(state.projection?.entities?.["trade.exchange"] || {});
      const openExchanges = allExchanges.filter((e) => ["proposed", "accepted", "disputed"].includes(String(e.data?.status || "")));
      const offersAll = listings.filter((r) => String(r.data?.listingType || "offer") === "offer");
      const wantsAll = listings.filter((r) => String(r.data?.listingType || "offer") === "want");
      const smartMatches = [];
      for (const offer of offersAll) {
        for (const want of wantsAll) {
          if (
            offer.data?.category &&
            offer.data.category === want.data?.category &&
            offer.data?.participantRef &&
            want.data?.participantRef &&
            offer.data.participantRef !== want.data.participantRef
          ) {
            smartMatches.push({ offer, want });
          }
        }
      }

      const q = localState.query.trim().toLowerCase();
      const tf = localState.marketTypeFilter || "all";
      const visible = listings.filter((rec) => {
        if (tf === "offer" && String(rec.data?.listingType || "offer") !== "offer") return false;
        if (tf === "want" && String(rec.data?.listingType || "offer") !== "want") return false;
        if (tf === "mine" && activePart && String(rec.data?.participantRef || "") !== activePart.record.id) return false;
        if (!["all", "offer", "want", "mine"].includes(tf) && String(rec.data?.category || "") !== tf) return false;
        if (!q) return true;
        return `${rec.data?.alias || ""} ${rec.data?.details || ""} ${resolveParticipant(ui, rec.data?.participantRef)} ${rec.data?.category || ""}`.toLowerCase().includes(q);
      });

      return `<div class="app-trade-shell">
        ${
          openExchanges.length > 0
            ? `<section class="app-trade-clearing-strip" aria-label="Pending swaps">
                <div class="app-trade-lane-head"><span>Open Swaps Ready to Settle (${openExchanges.length})</span><button type="button" class="link-btn" style="font-size:0.74rem" data-shell-tab="swaps">View all</button></div>
                <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,270px),1fr));gap:0.65rem">
                  ${openExchanges
                    .slice(0, 3)
                    .map((ex) => {
                      const settlePayload = esc(JSON.stringify({ exchangeId: ex.id, outcome: "completed", markListingFulfilled: "keep-open", effectiveDate: today }));
                      return `<div class="app-trade-card" style="box-shadow:none">
                        <div class="app-trade-body" style="padding:0.6rem 0.75rem">
                          <div class="row-actions-cell" style="justify-content:space-between">
                            <span class="mono" style="font-size:0.8rem"><strong>${esc(resolveParticipant(ui, ex.data?.fromRef))} ⇄ ${esc(resolveParticipant(ui, ex.data?.toRef))}</strong> (${ui.formatNumber(ex.data?.creditTransfer || 0)} ${esc(ex.data?.creditUnit || "cr")})</span>
                            ${state.schema?.intents?.["trade.settleExchange"] ? `<button type="button" class="btn btn-primary btn-sm" data-direct-intent="trade.settleExchange" data-direct-payload="${settlePayload}" data-direct-toast="Settled exchange">✓ Settle</button>` : ""}
                          </div>
                        </div>
                      </div>`;
                    })
                    .join("")}
                </div>
              </section>`
            : ""
        }

        ${
          smartMatches.length > 0 && state.schema?.intents?.["trade.proposeExchange"]
            ? `<section class="app-trade-clearing-strip" aria-label="Suggested category matches">
                <div class="app-trade-lane-head"><span>Suggested Matches (${smartMatches.length})</span></div>
                <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,285px),1fr));gap:0.65rem">
                  ${smartMatches
                    .slice(0, 3)
                    .map(({ offer, want }) => {
                      const prefill = esc(
                        JSON.stringify({
                          listingRef: offer.id,
                          fromRef: offer.data.participantRef,
                          toRef: want.data.participantRef,
                          offeredSummary: `${offer.data?.alias || "offer"} ⇄ ${want.data?.alias || "want"}`,
                          creditTransfer: Number(offer.data?.creditValue || want.data?.creditValue || 20),
                          creditUnit: offer.data?.creditUnit || "credits",
                        }),
                      );
                      return `<div class="app-trade-card" style="box-shadow:none">
                        <div class="app-trade-body" style="padding:0.65rem 0.85rem">
                          <div class="row-actions-cell" style="justify-content:space-between;flex-wrap:wrap">
                            <div>
                              <div class="mono" style="font-size:0.81rem"><strong>${esc(offer.data?.alias)}</strong> (${esc(resolveParticipant(ui, offer.data.participantRef))}) ⇄ <strong>${esc(want.data?.alias)}</strong> (${esc(resolveParticipant(ui, want.data.participantRef))})</div>
                              <div class="activity-meta">Category match: ${esc(offer.data?.category)} · ${ui.formatNumber(offer.data?.creditValue || 0)} ${esc(offer.data?.creditUnit || "cr")}</div>
                            </div>
                            <button type="button" class="btn btn-primary btn-sm" data-intent="trade.proposeExchange" data-prefill="${prefill}">⇄ Match</button>
                          </div>
                        </div>
                      </div>`;
                    })
                    .join("")}
                </div>
              </section>`
            : ""
        }

        ${
          participants.length > 0 && state.schema?.intents?.["trade.createListing"]
            ? `<form id="market-quick-post-form" class="inline-create-strip" aria-label="Post offer or want">
                <select id="mkt-q-type" aria-label="Type"><option value="offer">Offer</option><option value="want">Want</option></select>
                <select id="mkt-q-part" aria-label="Participant">
                  ${participants.map((p) => `<option value="${esc(p.record.id)}" ${activePart?.record.id === p.record.id ? "selected" : ""}>${esc(p.record.data?.[p.def.titleField || "alias"] || p.record.id)}</option>`).join("")}
                </select>
                <input id="mkt-q-alias" type="text" class="mono" placeholder="#item-or-skill" aria-label="Handle" required>
                <input id="mkt-q-val" type="number" min="0" step="1" value="25" aria-label="Value" required>
                <select id="mkt-q-unit" aria-label="Unit"><option value="credits">credits</option><option value="hours">hours</option></select>
                <button type="submit" class="btn btn-primary btn-sm">Post Listing</button>
              </form>`
            : ""
        }

        <div class="row-actions-cell" style="justify-content:space-between;flex-wrap:wrap">
          <div class="filter-pills" role="group" aria-label="Filter storefront">
            ${[
              { id: "all", label: `All (${listings.length})` },
              { id: "offer", label: `Offers (${offersAll.length})` },
              { id: "want", label: `Wants (${wantsAll.length})` },
              ...(activePart ? [{ id: "mine", label: "My Listings" }] : []),
              { id: "goods", label: "Goods" },
              { id: "services", label: "Services" },
            ]
              .map(
                (f) => `<button type="button" class="filter-pill" data-market-filter="${f.id}" aria-pressed="${tf === f.id}">${esc(f.label)}</button>`,
              )
              .join("")}
          </div>
          <input id="market-storefront-search" type="search" class="omnibar-select" value="${esc(localState.query)}" placeholder="Search marketplace…" aria-label="Search marketplace">
        </div>

        ${
          visible.length === 0
            ? ui.renderEmptyState({ icon: "⇄", title: "No listings match", desc: "Post an offer or want above to start trading." })
            : `<div class="market-grid">${visible.map((r) => renderOrderbookCardHtml(ui, r)).join("")}</div>`
        }
      </div>`;
    },
    mount(root) {
      root.querySelectorAll("[data-market-filter]").forEach((btn) => {
        btn.addEventListener("click", () => {
          localState.marketTypeFilter = btn.dataset.marketFilter || "all";
          ui.renderView();
        });
      });
      const searchEl = root.querySelector("#market-storefront-search");
      searchEl?.addEventListener("input", () => {
        localState.query = searchEl.value;
        const pos = searchEl.selectionStart;
        ui.renderView();
        const next = document.getElementById("market-storefront-search");
        if (next) {
          next.focus();
          if (typeof pos === "number") next.setSelectionRange(pos, pos);
        }
      });
      const form = root.querySelector("#market-quick-post-form");
      form?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const listingType = root.querySelector("#mkt-q-type")?.value || "offer";
        const participantRef = root.querySelector("#mkt-q-part")?.value || "";
        const rawAlias = (root.querySelector("#mkt-q-alias")?.value || "").trim();
        if (!participantRef || !rawAlias) return;
        const alias = rawAlias.startsWith("#") ? rawAlias : `#${rawAlias.toLowerCase().replace(/\s+/g, "-")}`;
        const creditValue = Number(root.querySelector("#mkt-q-val")?.value || 25);
        const creditUnit = root.querySelector("#mkt-q-unit")?.value || "credits";
        try {
          await ui.dispatchIntent("trade.createListing", {
            alias,
            participantRef,
            listingType,
            category: creditUnit === "hours" ? "services" : "goods",
            quantity: 1,
            unit: creditUnit === "hours" ? "hour" : "lot",
            creditValue,
            creditUnit,
          });
          ui.toast(`Posted ${alias}.`, "success");
        } catch (err) {
          ui.toast(err.message);
        }
      });
    },
  });

  ui.registerStageSlot?.("trade-swaps-stage", {
    render(state) {
      const esc = ui.escapeHtml;
      const today = ui.todayIso();
      const allExchanges = Object.values(state.projection?.entities?.["trade.exchange"] || {});
      return `<div class="app-trade-shell">
        <div class="surface-bar">
          <div class="surface-title-inline"><h1>Exchanges &amp; Swaps</h1><span class="badge">${allExchanges.length}</span></div>
          <button type="button" class="btn btn-primary btn-sm" data-intent="trade.proposeExchange">+ Propose Exchange</button>
        </div>
        ${
          allExchanges.length === 0
            ? ui.renderEmptyState({ icon: "⇄", title: "No exchanges yet", desc: "Match any offer or want in the Storefront to start an exchange." })
            : `<div class="market-grid">
                ${allExchanges
                  .map((ex) => {
                    const st = String(ex.data?.status || "proposed");
                    const acceptPayload = esc(JSON.stringify({ exchangeId: ex.id, effectiveDate: today }));
                    const settlePayload = esc(JSON.stringify({ exchangeId: ex.id, outcome: "completed", markListingFulfilled: "keep-open", effectiveDate: today }));
                    return `<article class="app-trade-card">
                      <div class="app-trade-body">
                        <div class="row-actions-cell" style="justify-content:space-between">
                          <button type="button" class="record-title-btn mono" data-inspect-entity="trade.exchange" data-inspect-record="${esc(ex.id)}">${esc(ex.data?.exchangeCode || ex.id)}</button>
                          ${ui.formatCellValue(st, "badge")}
                        </div>
                        <div class="app-trade-flow">
                          <div class="app-trade-side"><strong class="mono">${esc(resolveParticipant(ui, ex.data?.fromRef))}</strong><div class="activity-meta">${esc(ex.data?.offeredSummary || "")}</div></div>
                          <span aria-hidden="true" style="color:#0891b2;font-weight:800">⇄</span>
                          <div class="app-trade-side"><strong class="mono">${esc(resolveParticipant(ui, ex.data?.toRef))}</strong><div class="activity-meta">${ui.formatNumber(ex.data?.creditTransfer || 0)} ${esc(ex.data?.creditUnit || "cr")}</div></div>
                        </div>
                      </div>
                      <div class="app-trade-foot">
                        <span class="activity-meta">${esc(ex.data?.effectiveDate || "")}</span>
                        <div class="row-actions-cell">
                          ${st === "proposed" && state.schema?.intents?.["trade.acceptExchange"] ? `<button type="button" class="btn btn-secondary btn-sm" data-direct-intent="trade.acceptExchange" data-direct-payload="${acceptPayload}" data-direct-toast="Accepted">✓ Accept</button>` : ""}
                          ${(st === "proposed" || st === "accepted") && state.schema?.intents?.["trade.settleExchange"] ? `<button type="button" class="btn btn-primary btn-sm" data-direct-intent="trade.settleExchange" data-direct-payload="${settlePayload}" data-direct-toast="Settled">✓ Settle</button>` : ""}
                        </div>
                      </div>
                    </article>`;
                  })
                  .join("")}
              </div>`
        }
      </div>`;
    },
  });

  ui.registerStageSlot?.("trade-wallet-stage", {
    render(state) {
      const esc = ui.escapeHtml;
      const clearingRows = state.projection?.registers?.["trade.clearingLedger"] || [];
      return `<div class="app-trade-shell">
        <div class="surface-bar">
          <div class="surface-title-inline"><h1>Credit Wallet &amp; Clearing</h1><span class="badge">${clearingRows.length} participants</span></div>
        </div>
        ${
          clearingRows.length === 0
            ? ui.renderEmptyState({ icon: "⚖", title: "Zero settled exchanges yet", desc: "Complete an exchange to view bilateral mutual-credit balances." })
            : `<div class="market-grid">
                ${clearingRows
                  .map((r) => {
                    const v = r.values || {};
                    const net = Number(v.netCredits || 0);
                    const limit = Math.max(1, Number(v.creditLimit || 100));
                    const pct = Math.min(100, Math.round((Math.abs(net) / limit) * 100));
                    const fillCls = v.standing === "Over Limit" ? "is-danger" : net < 0 ? "is-warn" : "";
                    return `<div class="app-trade-card">
                      <div class="app-trade-body">
                        <div class="row-actions-cell" style="justify-content:space-between">
                          <strong class="mono">${esc(v.participantAlias || v.participantId)}</strong>
                          <span class="app-trade-price">${net >= 0 ? "+" : ""}${ui.formatNumber(net)} ${esc(v.creditUnit || "cr")}</span>
                        </div>
                        <div class="app-trade-meter"><div class="app-trade-meter-fill ${fillCls}" style="width:${pct}%"></div></div>
                        <div class="activity-meta">${ui.formatNumber(v.completedExchanges || 0)} settled · Limit ±${ui.formatNumber(limit)} · ${esc(v.standing || "Good")}</div>
                      </div>
                    </div>`;
                  })
                  .join("")}
              </div>`
        }
      </div>`;
    },
  });
}

export function mountUi(scope, scopedUi) {
  if (scope?.signal?.aborted || !scopedUi) return;
  _scopedUi = scopedUi;
  scope?.trackDisposer?.(() => {
    if (_scopedUi === scopedUi) _scopedUi = null;
  });
  registerTradeUI(scope);
}

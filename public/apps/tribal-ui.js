// Tribal Commons & Governance — Polycentric Council Floor & Visual Stewardship Vessels
// 1-click Approve / Abstain / Block ballots, 1-click Quorum Ratify, and 1-click Commons Reservoir flows.

/** @type {any} */
let _scopedUi = null;
function getUI() {
  return _scopedUi;
}

const TRIBAL_CSS = `
.app-tribal-shell {
  display: flex;
  flex-direction: column;
  gap: 0.95rem;
}
.app-tribal-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 305px), 1fr));
  gap: 0.9rem;
}
@supports (container-type: inline-size) {
  @container (max-width: 600px) {
    .app-tribal-grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }
}
.app-tribal-card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 18px;
  padding: 1.05rem 1.15rem;
  display: flex;
  flex-direction: column;
  gap: 0.72rem;
  box-shadow: var(--shadow-sm);
}
.app-tribal-card-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.65rem;
}
.app-tribal-spectrum {
  display: flex;
  block-size: 9px;
  border-radius: 999px;
  background: var(--surface-alt);
  overflow: hidden;
  gap: 1px;
}
.app-tribal-seg-approve { background: #15803d; }
.app-tribal-seg-abstain { background: #94a3b8; }
.app-tribal-seg-block { background: #dc2626; }
.app-tribal-ballot-strip {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  flex-wrap: wrap;
}
.app-tribal-ballot-btn {
  border: 1px solid var(--border);
  background: var(--bg);
  color: var(--text);
  border-radius: 999px;
  padding: 0.22rem 0.58rem;
  font: inherit;
  font-size: 0.74rem;
  font-weight: 650;
  cursor: pointer;
}
.app-tribal-ballot-btn.vote-approve:hover {
  border-color: #15803d;
  background: color-mix(in srgb, #15803d 12%, transparent);
  color: #15803d;
}
.app-tribal-ballot-btn.vote-abstain:hover {
  border-color: #64748b;
  background: var(--surface-alt);
}
.app-tribal-ballot-btn.vote-block:hover {
  border-color: #dc2626;
  background: color-mix(in srgb, #dc2626 12%, transparent);
  color: #dc2626;
}
.app-tribal-vessel {
  position: relative;
  border: 1px solid color-mix(in srgb, #15803d 28%, var(--border));
  border-radius: 20px;
  padding: 1.05rem 1.15rem;
  background: linear-gradient(180deg, var(--surface) 0%, color-mix(in srgb, #15803d 8%, var(--surface)) 100%);
  display: flex;
  flex-direction: column;
  gap: 0.72rem;
  overflow: hidden;
}
.app-tribal-vessel.is-overdrawn {
  border-color: color-mix(in srgb, #dc2626 35%, var(--border));
  background: linear-gradient(180deg, var(--surface) 0%, color-mix(in srgb, #dc2626 8%, var(--surface)) 100%);
}
.app-tribal-pool-val {
  font-family: var(--font-mono);
  font-size: 1.5rem;
  font-weight: 850;
  color: #15803d;
}
.app-tribal-pool-val.is-overdrawn {
  color: #dc2626;
}
.app-tribal-foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.45rem;
  padding-block-start: 0.55rem;
  border-block-start: 1px dashed var(--border);
}
`;

const localState = {
  voterId: "",
};

function resolveActiveVoter(state) {
  const contacts = Object.values(state.projection?.entities?.["core.contact"] || {});
  if (contacts.length === 0) return null;
  if (localState.voterId) {
    const chosen = contacts.find((c) => c.id === localState.voterId);
    if (chosen) return chosen;
  }
  const byAlias = contacts.find(
    (c) => String(c.data?.alias || "").toLowerCase() === String(state.alias || "").toLowerCase(),
  );
  return byAlias || contacts[0];
}

export function registerTribalUI() {
  const ui = getUI();
  if (!ui) return;

  ui.injectStyle?.("tribal", TRIBAL_CSS);
  ui.registerAppSurface?.("tribal", { canvasMode: "wide", accent: "#15803d", accentDark: "#4ade80" });

  // Live Home Canvas Widget: Council Floor & Stewardship Vessels
  ui.registerCanvasWidget?.("tribal-floor", {
    title: "Council Floor & Commons",
    accent: "#15803d",
    span: "wide",
    order: 42,
    focusView: "entity:tribal.proposal",
    appliesTo: (st) => Boolean(st?.schema?.entities?.["tribal.proposal"] || st?.schema?.entities?.["tribal.commons"]),
    render(state) {
      const esc = ui.escapeHtml;
      const today = ui.todayIso();
      const voter = resolveActiveVoter(state);
      const openProps = Object.values(state.projection?.entities?.["tribal.proposal"] || []).filter(
        (p) => p.data?.status === "open",
      );
      const commons = Object.values(state.projection?.entities?.["tribal.commons"] || {});
      const ledger = state.projection?.registers?.["tribal.commonsLedger"] || [];

      return `<div style="display:flex;flex-direction:column;gap:0.55rem">
        ${openProps
          .slice(0, 2)
          .map((prop) => {
            const mkVote = (choice) =>
              voter
                ? esc(JSON.stringify({ proposalRef: prop.id, voterRef: voter.id, voteChoice: choice, effectiveDate: today }))
                : "";
            return `<div class="app-tribal-card" style="padding:0.65rem 0.85rem;box-shadow:none;gap:0.45rem">
              <div class="row-actions-cell" style="justify-content:space-between;flex-wrap:wrap">
                <div>
                  <button type="button" class="record-title-btn mono" data-inspect-entity="tribal.proposal" data-inspect-record="${esc(prop.id)}">${esc(prop.data?.alias || prop.id)}</button>
                  <span class="activity-meta"> · ${esc(prop.data?.summary || "")}</span>
                </div>
                ${
                  voter && state.schema?.intents?.["tribal.castVote"]
                    ? `<div class="app-tribal-ballot-strip">
                        <button type="button" class="app-tribal-ballot-btn vote-approve" data-direct-intent="tribal.castVote" data-direct-payload="${mkVote("approve")}" data-direct-toast="Voted Approve on ${esc(prop.data?.alias || "proposal")}">✓ Approve</button>
                        <button type="button" class="app-tribal-ballot-btn vote-abstain" data-direct-intent="tribal.castVote" data-direct-payload="${mkVote("abstain")}" data-direct-toast="Voted Abstain">○ Abstain</button>
                        <button type="button" class="app-tribal-ballot-btn vote-block" data-direct-intent="tribal.castVote" data-direct-payload="${mkVote("block")}" data-direct-toast="Voted Block">✕ Block</button>
                      </div>`
                    : ""
                }
              </div>
            </div>`;
          })
          .join("")}
        ${
          commons.length > 0
            ? `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:0.5rem">
                ${commons
                  .slice(0, 3)
                  .map((c) => {
                    const row = ledger.find((r) => String(r.groupKey || "") === c.id);
                    const net = Number(row?.values?.netPool ?? 0);
                    const mkFlow = (kind, qty) =>
                      esc(JSON.stringify({ commonsRef: c.id, flowKind: kind, quantity: qty, ...(voter ? { contributorRef: voter.id } : {}), effectiveDate: today }));
                    return `<div class="row-actions-cell" style="justify-content:space-between;padding:0.45rem 0.65rem;border:1px solid var(--border);border-radius:11px;background:var(--bg)">
                      <div>
                        <button type="button" class="record-title-btn mono" data-inspect-entity="tribal.commons" data-inspect-record="${esc(c.id)}">${esc(c.data?.alias || c.id)}</button>
                        <strong class="mono" style="margin-inline-start:0.35rem;color:${net < 0 ? "#dc2626" : "#15803d"}">${ui.formatNumber(net)}</strong>
                      </div>
                      ${
                        state.schema?.intents?.["tribal.recordCommonsFlow"]
                          ? `<div class="micro-stepper">
                              <button type="button" class="micro-step-btn is-neg" data-direct-intent="tribal.recordCommonsFlow" data-direct-payload="${mkFlow("draw", 1)}" data-direct-toast="Drew 1 from ${esc(c.data?.alias || "commons")}">−1</button>
                              <button type="button" class="micro-step-btn is-pos" data-direct-intent="tribal.recordCommonsFlow" data-direct-payload="${mkFlow("contribute", 5)}" data-direct-toast="Contributed +5 to ${esc(c.data?.alias || "commons")}">+5</button>
                            </div>`
                          : ""
                      }
                    </div>`;
                  })
                  .join("")}
              </div>`
            : ""
        }
        ${openProps.length === 0 && commons.length === 0 ? `<p class="page-desc" style="margin:0">Open a council proposal or register a shared commons pool.</p>` : ""}
      </div>`;
    },
  });

  ui.registerEntityColumns?.("tribal.clan", "tribal-clan-summary", (state) => {
    const contacts = Object.values(state?.projection?.entities?.["core.contact"] || {});
    const commons = Object.values(state?.projection?.entities?.["tribal.commons"] || {});
    const proposals = Object.values(state?.projection?.entities?.["tribal.proposal"] || {});
    return [
      { key: "_members", label: "Members", format: "number", getValue: (rec) => contacts.filter((c) => String(c.data?.clanRef || "") === rec.id).length },
      { key: "_commons", label: "Commons", format: "number", getValue: (rec) => commons.filter((c) => String(c.data?.clanRef || "") === rec.id).length },
      { key: "_openProposals", label: "Open Proposals", format: "number", getValue: (rec) => proposals.filter((p) => String(p.data?.clanRef || "") === rec.id && p.data?.status === "open").length },
    ];
  });

  ui.registerRecordActions?.("tribal.clan", "tribal-clan-actions", (rec, state) => {
    const out = [];
    if (state?.schema?.intents?.["tribal.openProposal"]) out.push({ label: "Open Proposal", intentId: "tribal.openProposal", prefill: { clanRef: rec.id }, primary: true });
    if (state?.schema?.intents?.["tribal.registerCommons"]) out.push({ label: "Add Commons", intentId: "tribal.registerCommons", prefill: { clanRef: rec.id } });
    if (state?.schema?.intents?.["tribal.enrollMember"]) out.push({ label: "Enroll Member", intentId: "tribal.enrollMember", prefill: { clanRef: rec.id } });
    return out;
  });

  ui.registerRecordActions?.("tribal.commons", "tribal-commons-actions", (rec, state) => {
    if (!state?.schema?.intents?.["tribal.recordCommonsFlow"]) return [];
    return [{ label: "Log Flow", intentId: "tribal.recordCommonsFlow", prefill: { commonsRef: rec.id }, primary: true }];
  });

  ui.registerRecordActions?.("tribal.proposal", "tribal-prop-actions", (rec, state) => {
    if (rec.data?.status !== "open") return [];
    const out = [];
    if (state?.schema?.intents?.["tribal.castVote"]) out.push({ label: "Cast Vote", intentId: "tribal.castVote", prefill: { proposalRef: rec.id }, primary: true });
    if (state?.schema?.intents?.["tribal.closeProposal"]) out.push({ label: "Close Proposal", intentId: "tribal.closeProposal", prefill: { proposalRef: rec.id } });
    return out;
  });

  // 1. Council Proposals for tribal.proposal
  ui.registerSlot("tribal-council", {
    label: "Proposals",
    appliesTo: (def) => def.id === "tribal.proposal",
    render(_entityId, ctx) {
      const state = ui.getState();
      const esc = ui.escapeHtml;
      const today = ui.todayIso();
      const contacts = Object.values(state.projection?.entities?.["core.contact"] || {});
      const clans = Object.values(state.projection?.entities?.["tribal.clan"] || {});
      const activeVoter = resolveActiveVoter(state);
      const govRows = state.projection?.registers?.["tribal.governanceLedger"] || [];

      return `
        <div class="app-tribal-shell">
          <div class="surface-bar">
            <div class="surface-title-inline">
              <h1>Proposals</h1>
              ${
                contacts.length > 0
                  ? `<label class="row-actions-cell" style="font-size:0.78rem;color:var(--muted)">
                      <span>Vote as:</span>
                      <select id="tribal-voter-select" class="omnibar-select mono" style="padding:0.2rem 0.5rem">
                        ${contacts.map((c) => `<option value="${esc(c.id)}" ${activeVoter?.id === c.id ? "selected" : ""}>${esc(c.data?.alias || c.id)}</option>`).join("")}
                      </select>
                    </label>`
                  : ""
              }
            </div>
            ${
              clans.length === 0 && state.schema?.intents?.["tribal.openProposal"]
                ? `<div class="row-actions-cell"><button type="button" class="btn btn-primary btn-sm" data-intent="tribal.openProposal">+ New Proposal</button></div>`
                : ""
            }
          </div>

          ${
            clans.length > 0 && state.schema?.intents?.["tribal.openProposal"]
              ? `<form id="tribal-inline-prop-form" class="inline-create-strip" aria-label="Quick open proposal">
                  <select id="trb-q-clan" aria-label="Clan">
                    ${clans.map((c) => `<option value="${esc(c.id)}">${esc(c.data?.alias || c.id)}</option>`).join("")}
                  </select>
                  <select id="trb-q-kind" aria-label="Proposal kind">
                    <option value="stewardship">stewardship</option>
                    <option value="allocation">allocation</option>
                    <option value="charter">charter</option>
                    <option value="admittance">admittance</option>
                  </select>
                  <input id="trb-q-alias" type="text" class="mono" placeholder="#watershed-charter" aria-label="Proposal handle" required>
                  <input id="trb-q-sum" type="text" placeholder="Summary…" aria-label="Proposal summary" required>
                  <button type="submit" class="btn btn-primary btn-sm">Post</button>
                </form>`
              : ""
          }

          ${
            ctx.records.length === 0
              ? ui.renderEmptyState({ icon: "◈", title: "No proposals yet", desc: "Post a proposal above to vote." })
              : `<div class="app-tribal-grid">
                  ${ctx.records
                    .map((prop) => {
                      const row = govRows.find((r) => String(r.groupKey || "") === prop.id);
                      const approvals = Number(row?.values?.approvals ?? 0);
                      const abstains = Number(row?.values?.abstains ?? 0);
                      const blocks = Number(row?.values?.blocks ?? 0);
                      const votes = Number(row?.values?.totalVotes ?? approvals + abstains + blocks);
                      const quorum = Math.max(1, Number(prop.data?.quorumRequired ?? 2));
                      const denom = Math.max(quorum, votes, 1);
                      const appPct = Math.round((approvals / denom) * 100);
                      const absPct = Math.round((abstains / denom) * 100);
                      const blkPct = Math.round((blocks / denom) * 100);
                      const isOpen = prop.data?.status === "open";
                      const outcome = String(row?.values?.outcome ?? prop.data?.status ?? "Open");
                      const mkVote = (choice) =>
                        activeVoter
                          ? esc(JSON.stringify({ proposalRef: prop.id, voterRef: activeVoter.id, voteChoice: choice, effectiveDate: today }))
                          : "";
                      const closePayload = esc(JSON.stringify({ proposalRef: prop.id, effectiveDate: today }));

                      return `<article class="app-tribal-card">
                        <div class="app-tribal-card-top">
                          <div>
                            <button type="button" class="record-title-btn mono" data-inspect-entity="tribal.proposal" data-inspect-record="${esc(prop.id)}">${esc(prop.data?.alias || prop.id)}</button>
                            <div class="activity-meta">${esc(prop.data?.proposalKind || "proposal")} · ${esc(ui.resolveRefAlias("tribal.clan", String(prop.data?.clanRef || "")))}</div>
                          </div>
                          ${ui.formatCellValue(outcome, "badge")}
                        </div>
                        <p class="page-desc" style="margin:0">${esc(prop.data?.summary || "Awaiting council deliberation.")}</p>
                        <div>
                          <div class="app-tribal-spectrum" title="${approvals} approve · ${abstains} abstain · ${blocks} block">
                            <div class="app-tribal-seg-approve" style="width:${appPct}%"></div>
                            <div class="app-tribal-seg-abstain" style="width:${absPct}%"></div>
                            <div class="app-tribal-seg-block" style="width:${blkPct}%"></div>
                          </div>
                          <div class="activity-meta" style="margin-block-start:0.25rem">${votes}/${quorum} quorum · ${approvals}✓ ${abstains}○ ${blocks}✕</div>
                        </div>
                        <div class="app-tribal-foot">
                          ${
                            isOpen && activeVoter && state.schema?.intents?.["tribal.castVote"]
                              ? `<div class="app-tribal-ballot-strip" role="group" aria-label="Cast 1-click ballot">
                                  <button type="button" class="app-tribal-ballot-btn vote-approve" data-direct-intent="tribal.castVote" data-direct-payload="${mkVote("approve")}" data-direct-toast="Cast Approve as ${esc(activeVoter.data?.alias || "voter")}">✓ Approve</button>
                                  <button type="button" class="app-tribal-ballot-btn vote-abstain" data-direct-intent="tribal.castVote" data-direct-payload="${mkVote("abstain")}" data-direct-toast="Cast Abstain">○ Abstain</button>
                                  <button type="button" class="app-tribal-ballot-btn vote-block" data-direct-intent="tribal.castVote" data-direct-payload="${mkVote("block")}" data-direct-toast="Cast Block">✕ Block</button>
                                </div>`
                              : `<span class="hint">${isOpen ? "Add a contact to vote" : "Decision recorded"}</span>`
                          }
                          ${
                            isOpen && votes >= quorum && state.schema?.intents?.["tribal.closeProposal"]
                              ? `<button type="button" class="btn btn-primary btn-sm" data-direct-intent="tribal.closeProposal" data-direct-payload="${closePayload}" data-direct-toast="Ratified & closed ${esc(prop.data?.alias || "proposal")}">★ Ratify</button>`
                              : ""
                          }
                        </div>
                      </article>`;
                    })
                    .join("")}
                </div>`
          }
        </div>`;
    },
    mount(root) {
      const voterSel = root.querySelector("#tribal-voter-select");
      voterSel?.addEventListener("change", () => {
        localState.voterId = voterSel.value;
        ui.renderView();
      });

      const form = root.querySelector("#tribal-inline-prop-form");
      form?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const clanRef = root.querySelector("#trb-q-clan")?.value || "";
        const proposalKind = root.querySelector("#trb-q-kind")?.value || "stewardship";
        const rawAlias = (root.querySelector("#trb-q-alias")?.value || "").trim();
        const summary = (root.querySelector("#trb-q-sum")?.value || "").trim();
        if (!clanRef || !rawAlias || !summary) return;
        const alias = rawAlias.startsWith("#") ? rawAlias : `#${rawAlias.toLowerCase().replace(/\s+/g, "-")}`;
        const btn = form.querySelector('button[type="submit"]');
        if (btn) btn.disabled = true;
        try {
          await ui.dispatchIntent("tribal.openProposal", {
            alias,
            clanRef,
            proposalKind,
            quorumRequired: 2,
            thresholdPct: 60,
            summary,
            effectiveDate: ui.todayIso(),
          });
          ui.toast(`Opened ${alias} on the council floor.`, "success");
        } catch (err) {
          ui.toast(err.message);
          if (btn) btn.disabled = false;
        }
      });
    },
  });

  ui.registerViewOverride?.("tribal.proposal", "tribal-council");

  // 2. Shared Commons for tribal.commons
  ui.registerSlot("tribal-commons-view", {
    label: "Shared Commons",
    appliesTo: (def) => def.id === "tribal.commons",
    render(_entityId, ctx) {
      const state = ui.getState();
      const esc = ui.escapeHtml;
      const today = ui.todayIso();
      const activeVoter = resolveActiveVoter(state);
      const ledger = state.projection?.registers?.["tribal.commonsLedger"] || [];

      return `
        <div class="app-tribal-shell">
          <div class="surface-bar">
            <div class="surface-title-inline">
              <h1>Shared Commons</h1>
            </div>
            <div class="row-actions-cell">
              <button type="button" class="btn btn-primary btn-sm" data-intent="tribal.registerCommons">+ Add Pool</button>
            </div>
          </div>
          ${
            ctx.records.length === 0
              ? ui.renderEmptyState({ icon: "⬡", title: "No shared pools yet", desc: "Add a shared seed bank, tool shed, land reserve, or fund." })
              : `<div class="app-tribal-grid">
                  ${ctx.records
                    .map((c) => {
                      const row = ledger.find((r) => String(r.groupKey || "") === c.id);
                      const net = Number(row?.values?.netPool ?? 0);
                      const workdays = Number(row?.values?.stewardshipWorkdays ?? 0);
                      const overdrawn = row?.values?.standing === "Overdrawn" || net < 0;
                      const mkFlow = (kind, qty) =>
                        esc(
                          JSON.stringify({
                            commonsRef: c.id,
                            flowKind: kind,
                            quantity: qty,
                            ...(activeVoter ? { contributorRef: activeVoter.id } : {}),
                            effectiveDate: today,
                          }),
                        );
                      return `<article class="app-tribal-vessel${overdrawn ? " is-overdrawn" : ""}">
                        <div class="app-tribal-card-top">
                          <div>
                            <button type="button" class="record-title-btn mono" data-inspect-entity="tribal.commons" data-inspect-record="${esc(c.id)}">${esc(c.data?.alias || c.id)}</button>
                            <div class="activity-meta">${esc(c.data?.resourceKind || c.data?.commonsKind || "pool")}${workdays > 0 ? ` · ${ui.formatNumber(workdays)} workdays` : ""}</div>
                          </div>
                          <span class="badge ${overdrawn ? "badge-danger" : "badge-ok"}">${esc(row?.values?.standing || "Healthy")}</span>
                        </div>
                        <div class="app-tribal-pool-val${overdrawn ? " is-overdrawn" : ""}">${ui.formatNumber(net)} <span style="font-size:0.85rem;font-weight:600;color:var(--muted)">${esc(c.data?.unit || "units")}</span></div>
                        <div class="app-tribal-spectrum">
                          <div class="${overdrawn ? "app-tribal-seg-block" : "app-tribal-seg-approve"}" style="width:${overdrawn ? 22 : Math.min(100, Math.max(20, net * 2))}%"></div>
                        </div>
                        ${
                          state.schema?.intents?.["tribal.recordCommonsFlow"]
                            ? `<div class="app-tribal-foot">
                                <div class="micro-stepper" role="group" aria-label="Record pool flow">
                                  <button type="button" class="micro-step-btn is-neg" data-direct-intent="tribal.recordCommonsFlow" data-direct-payload="${mkFlow("draw", 1)}" data-direct-toast="Drew 1 from ${esc(c.data?.alias || "commons")}">−1 Draw</button>
                                  <button type="button" class="micro-step-btn is-pos" data-direct-intent="tribal.recordCommonsFlow" data-direct-payload="${mkFlow("contribute", 1)}" data-direct-toast="Contributed +1">+1</button>
                                  <button type="button" class="micro-step-btn is-pos" data-direct-intent="tribal.recordCommonsFlow" data-direct-payload="${mkFlow("contribute", 5)}" data-direct-toast="Contributed +5">+5</button>
                                  <button type="button" class="micro-step-btn is-pos" data-direct-intent="tribal.recordCommonsFlow" data-direct-payload="${mkFlow("workday", 1)}" data-direct-toast="Logged +1 workday">+1 Day</button>
                                </div>
                              </div>`
                            : ""
                        }
                      </article>`;
                    })
                    .join("")}
                </div>`
          }
        </div>`;
    },
  });

  ui.registerViewOverride?.("tribal.commons", "tribal-commons-view");

  ui.registerInboxProvider("tribal", (state, push) => {
    const entities = state.projection?.entities || {};
    const registers = state.projection?.registers || {};
    const intents = state.schema?.intents || {};
    const govRows = registers["tribal.governanceLedger"] || [];
    for (const prop of Object.values(entities["tribal.proposal"] || {})) {
      if (prop.data?.status !== "open") continue;
      const row = govRows.find((r) => String(r.groupKey || "") === prop.id);
      const votes = Number(row?.values?.totalVotes ?? 0);
      const quorum = Number(prop.data.quorumRequired ?? 2);
      push({
        id: `tribal:proposal:${prop.id}`,
        key: `tribal:proposal:${prop.id}:${votes}`,
        priority: votes >= quorum ? "review" : "todo",
        score: votes >= quorum ? 74 : 66,
        entityId: "tribal.proposal",
        recordId: prop.id,
        entityLabel: "Council Floor",
        title: `Proposal ${prop.data.alias || prop.id} (${votes}/${quorum} quorum)`,
        reason: prop.data.summary || "Open proposal awaiting council ballots.",
        meta: prop.data.proposalKind || "proposal",
        primaryAction:
          votes >= quorum && intents["tribal.closeProposal"]
            ? { label: "Ratify", intentId: "tribal.closeProposal", prefill: { proposalRef: prop.id } }
            : intents["tribal.castVote"]
              ? { label: "Cast Ballot", intentId: "tribal.castVote", prefill: { proposalRef: prop.id } }
              : { label: "Open Floor", nav: "entity:tribal.proposal" },
        secondaryNav: "entity:tribal.proposal",
      });
    }
    for (const row of registers["tribal.commonsLedger"] || []) {
      const v = row.values || {};
      if (v.standing !== "Overdrawn") continue;
      push({
        id: `tribal:commons:overdrawn:${row.groupKey}`,
        key: `tribal:commons:overdrawn:${row.groupKey}:${v.netPool}`,
        priority: "urgent",
        score: 88,
        entityId: "tribal.commons",
        recordId: row.groupKey,
        entityLabel: "Stewardship",
        title: `Overdrawn vessel: ${v.commonsAlias || row.groupKey}`,
        reason: `Net pool is ${ui.formatNumber(v.netPool || 0)} — replenishment needed.`,
        meta: "Overdrawn",
        primaryAction: intents["tribal.recordCommonsFlow"]
          ? {
              label: "+10 Replenish",
              intentId: "tribal.recordCommonsFlow",
              directPayload: { commonsRef: row.groupKey, flowKind: "contribute", quantity: 10, effectiveDate: ui.todayIso() },
            }
          : { label: "Open Vessels", nav: "entity:tribal.commons" },
        secondaryNav: "entity:tribal.commons",
      });
    }
  });

  // =========================================================================
  // DECLARATIVE SHELL SLOTS: Civic Assembly (ShellDef compiled in tribal.ts)
  // =========================================================================
  const syncActiveVoter = (state) => {
    const contacts = Object.values(state.projection?.entities?.["core.contact"] || {});
    if (!localState.voterId && ui.getFocus?.()?.contactId) {
      const focusedVoter = contacts.find((c) => c.id === ui.getFocus().contactId);
      if (focusedVoter) localState.voterId = focusedVoter.id;
    }
    return { contacts, activeVoter: resolveActiveVoter(state) };
  };

  ui.registerStageSlot?.("tribal-voter-header", {
    render(state) {
      const esc = ui.escapeHtml;
      const { contacts, activeVoter } = syncActiveVoter(state);
      if (contacts.length === 0) return "";
      return `<label class="row-actions-cell" style="font-size:0.78rem;color:var(--muted)">
        <span>Vote as</span>
        <select id="tribal-shell-voter" class="omnibar-select mono">
          ${contacts.map((c) => `<option value="${esc(c.id)}" ${activeVoter?.id === c.id ? "selected" : ""}>${esc(c.data?.alias || c.id)}</option>`).join("")}
        </select>
      </label>`;
    },
    mount(root) {
      root.querySelector("#tribal-shell-voter")?.addEventListener("change", (e) => {
        localState.voterId = e.target.value;
        ui.setFocus?.({ contactId: e.target.value, entityId: "core.contact", recordId: e.target.value });
        ui.renderView();
      });
    },
  });

  ui.registerStageSlot?.("tribal-assembly-home", {
    render(state) {
      const esc = ui.escapeHtml;
      const today = ui.todayIso();
      const { activeVoter } = syncActiveVoter(state);
      const clans = Object.values(state.projection?.entities?.["tribal.clan"] || {});
      const proposals = Object.values(state.projection?.entities?.["tribal.proposal"] || {});
      const openProps = proposals.filter((p) => p.data?.status === "open");
      const closedProps = proposals.filter((p) => p.data?.status && p.data.status !== "open");
      const commons = Object.values(state.projection?.entities?.["tribal.commons"] || {});
      const govRows = state.projection?.registers?.["tribal.governanceLedger"] || [];
      const commonsRows = state.projection?.registers?.["tribal.commonsLedger"] || [];

      return `
        <div style="display:grid;grid-template-columns:minmax(0, 1.35fr) minmax(290px, 0.9fr);gap:1.15rem;align-items:start" class="tribal-assembly-home">
          <section style="display:flex;flex-direction:column;gap:0.8rem">
            <div class="surface-bar">
              <div class="surface-title-inline">
                <h1 style="font-size:1.15rem">Open Proposals</h1>
                <span class="badge">${openProps.length} open</span>
              </div>
              ${clans.length === 0 && state.schema?.intents?.["tribal.openProposal"] ? `<button type="button" class="btn btn-primary btn-sm" data-intent="tribal.openProposal">+ New Proposal</button>` : ""}
            </div>

            ${
              clans.length > 0 && state.schema?.intents?.["tribal.openProposal"]
                ? `<form id="tribal-inline-proposal-form" class="inline-create-strip" aria-label="Draft council proposal">
                    <select id="trib-q-clan" aria-label="Clan">
                      ${clans.map((cl) => `<option value="${esc(cl.id)}">${esc(cl.data?.alias || cl.id)}</option>`).join("")}
                    </select>
                    <select id="trib-q-kind" aria-label="Proposal kind">
                      <option value="stewardship">stewardship</option>
                      <option value="allocation">allocation</option>
                      <option value="charter">charter</option>
                      <option value="admittance">admittance</option>
                    </select>
                    <input id="trib-q-summary" type="text" placeholder="Propose to the council…" aria-label="Proposal summary" required>
                    <input id="trib-q-quorum" type="number" min="1" max="50" value="2" aria-label="Quorum" title="Quorum required" style="max-inline-size:4.2rem">
                    <button type="submit" class="btn btn-primary btn-sm">Open Floor</button>
                  </form>`
                : ""
            }

            ${
              openProps.length === 0
                ? ui.renderEmptyState({ icon: "◈", title: "No open proposals", desc: "Draft a council proposal above to gather quorum ballots." })
                : openProps
                    .map((prop) => {
                      const row = govRows.find((r) => String(r.groupKey || "") === prop.id);
                      const approvals = Number(row?.values?.approvals ?? 0);
                      const abstains = Number(row?.values?.abstains ?? 0);
                      const blocks = Number(row?.values?.blocks ?? 0);
                      const votes = Number(row?.values?.totalVotes ?? approvals + abstains + blocks);
                      const quorum = Math.max(1, Number(prop.data?.quorumRequired ?? 2));
                      const denom = Math.max(quorum, votes, 1);
                      const quorumMet = votes >= quorum && blocks === 0;
                      const mkVote = (choice) =>
                        activeVoter
                          ? esc(JSON.stringify({ proposalRef: prop.id, voterRef: activeVoter.id, voteChoice: choice, effectiveDate: today }))
                          : "";
                      const closePayload = esc(JSON.stringify({ proposalRef: prop.id, effectiveDate: today }));
                      return `<article class="app-tribal-card">
                        <div class="app-tribal-card-top">
                          <div>
                            <button type="button" class="record-title-btn mono" data-inspect-entity="tribal.proposal" data-inspect-record="${esc(prop.id)}">${esc(prop.data?.alias || prop.id)}</button>
                            <div class="activity-meta">${esc(prop.data?.proposalKind || "proposal")} · ${esc(ui.resolveRefAlias("tribal.clan", String(prop.data?.clanRef || "")))}</div>
                          </div>
                          <span class="badge ${blocks > 0 ? "badge-danger" : quorumMet ? "badge-ok" : ""}">${quorumMet ? `★ ${votes}/${quorum} ready` : `${votes}/${quorum} quorum`}</span>
                        </div>
                        <p class="page-desc" style="margin:0">${esc(prop.data?.summary || "")}</p>
                        <div class="app-tribal-spectrum">
                          <div class="app-tribal-seg-approve" style="width:${Math.round((approvals / denom) * 100)}%"></div>
                          <div class="app-tribal-seg-abstain" style="width:${Math.round((abstains / denom) * 100)}%"></div>
                          <div class="app-tribal-seg-block" style="width:${Math.round((blocks / denom) * 100)}%"></div>
                        </div>
                        <div class="app-tribal-foot">
                          ${
                            activeVoter && state.schema?.intents?.["tribal.castVote"]
                              ? `<div class="app-tribal-ballot-strip">
                                  <button type="button" class="app-tribal-ballot-btn vote-approve" data-direct-intent="tribal.castVote" data-direct-payload="${mkVote("approve")}" data-direct-toast="Voted Approve">✓ Approve (${approvals})</button>
                                  <button type="button" class="app-tribal-ballot-btn vote-abstain" data-direct-intent="tribal.castVote" data-direct-payload="${mkVote("abstain")}" data-direct-toast="Voted Abstain">○ Abstain (${abstains})</button>
                                  <button type="button" class="app-tribal-ballot-btn vote-block" data-direct-intent="tribal.castVote" data-direct-payload="${mkVote("block")}" data-direct-toast="Voted Block">✕ Block (${blocks})</button>
                                </div>`
                              : `<span class="hint">Add a member to vote</span>`
                          }
                          ${
                            votes >= quorum && state.schema?.intents?.["tribal.closeProposal"]
                              ? `<button type="button" class="btn btn-primary btn-sm" data-direct-intent="tribal.closeProposal" data-direct-payload="${closePayload}" data-direct-toast="Ratified proposal">★ Ratify</button>`
                              : ""
                          }
                        </div>
                      </article>`;
                    })
                    .join("")
            }

            ${
              closedProps.length > 0
                ? `<details class="inbox-recent-details">
                    <summary><span>Ratified &amp; Closed Resolutions (${closedProps.length})</span></summary>
                    <div class="inbox-recent-body" style="display:flex;flex-direction:column;gap:0.55rem">
                      ${closedProps
                        .map(
                          (cp) => `<div class="app-tribal-card" style="padding:0.7rem 0.9rem">
                            <div class="app-tribal-card-top">
                              <button type="button" class="record-title-btn mono" data-inspect-entity="tribal.proposal" data-inspect-record="${esc(cp.id)}">${esc(cp.data?.alias || cp.id)}</button>
                              ${ui.formatCellValue(cp.data?.status || "ratified", "badge")}
                            </div>
                            <div class="activity-meta">${esc(cp.data?.summary || "")}</div>
                          </div>`,
                        )
                        .join("")}
                    </div>
                  </details>`
                : ""
            }
          </section>

          <aside style="display:flex;flex-direction:column;gap:0.8rem">
            <div class="surface-bar">
              <div class="surface-title-inline">
                <h2 style="margin:0;font-size:1.05rem">Shared Commons</h2>
                <span class="badge">${commons.length}</span>
              </div>
              ${state.schema?.intents?.["tribal.registerCommons"] ? `<button type="button" class="btn btn-secondary btn-sm" data-intent="tribal.registerCommons">+ Pool</button>` : ""}
            </div>
            ${commons
              .map((c) => {
                const row = commonsRows.find((r) => String(r.groupKey || "") === c.id);
                const net = Number(row?.values?.netPool ?? 0);
                const overdrawn = row?.values?.standing === "Overdrawn" || net < 0;
                const mkFlow = (kind, qty) =>
                  esc(JSON.stringify({ commonsRef: c.id, flowKind: kind, quantity: qty, ...(activeVoter ? { contributorRef: activeVoter.id } : {}), effectiveDate: today }));
                return `<article class="app-tribal-vessel${overdrawn ? " is-overdrawn" : ""}">
                  <div class="app-tribal-card-top">
                    <div>
                      <button type="button" class="record-title-btn mono" data-inspect-entity="tribal.commons" data-inspect-record="${esc(c.id)}">${esc(c.data?.alias || c.id)}</button>
                      <div class="activity-meta">${esc(c.data?.resourceKind || "pool")}</div>
                    </div>
                    <strong class="mono" style="font-size:1.1rem;color:${overdrawn ? "#dc2626" : "#15803d"}">${ui.formatNumber(net)} ${esc(c.data?.unit || "")}</strong>
                  </div>
                  ${
                    state.schema?.intents?.["tribal.recordCommonsFlow"]
                      ? `<div class="micro-stepper">
                          <button type="button" class="micro-step-btn is-neg" data-direct-intent="tribal.recordCommonsFlow" data-direct-payload="${mkFlow("draw", 1)}" data-direct-toast="Drew 1">−1 Draw</button>
                          <button type="button" class="micro-step-btn is-pos" data-direct-intent="tribal.recordCommonsFlow" data-direct-payload="${mkFlow("contribute", 5)}" data-direct-toast="Contributed +5">+5</button>
                          <button type="button" class="micro-step-btn is-pos" data-direct-intent="tribal.recordCommonsFlow" data-direct-payload="${mkFlow("workday", 1)}" data-direct-toast="Logged +1 workday">+1 Day</button>
                        </div>`
                      : ""
                  }
                </article>`;
              })
              .join("")}
          </aside>
        </div>`;
    },
    mount(root, state) {
      root.querySelector("#tribal-inline-proposal-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const clanRef = root.querySelector("#trib-q-clan")?.value || "";
        const proposalKind = root.querySelector("#trib-q-kind")?.value || "stewardship";
        const summary = (root.querySelector("#trib-q-summary")?.value || "").trim();
        const quorumRequired = Math.max(1, Number(root.querySelector("#trib-q-quorum")?.value || 2));
        if (!clanRef || !summary) return;
        const count = Object.keys(state.projection?.entities?.["tribal.proposal"] || {}).length + 1;
        const slug =
          summary
            .toLowerCase()
            .replace(/[^a-z0-9\s]+/g, "")
            .trim()
            .split(/\s+/)
            .slice(0, 3)
            .join("-") || `proposal-${count}`;
        try {
          await ui.dispatchIntent("tribal.openProposal", {
            alias: `#${slug}`,
            clanRef,
            proposalKind,
            quorumRequired,
            thresholdPct: 60,
            summary,
            effectiveDate: ui.todayIso(),
          });
          ui.toast(`Opened #${slug} on the floor.`, "success");
        } catch (err) {
          ui.toast(err.message);
        }
      });
    },
  });

  ui.registerStageSlot?.("tribal-members-stage", {
    render(state) {
      const esc = ui.escapeHtml;
      const contacts = Object.values(state.projection?.entities?.["core.contact"] || {});
      const clans = Object.values(state.projection?.entities?.["tribal.clan"] || {});
      return `
        <div class="app-tribal-shell">
          <div class="surface-bar">
            <div class="surface-title-inline">
              <h1>Clans &amp; Members</h1>
              <span class="badge">${clans.length} clans · ${contacts.length} members</span>
            </div>
            <div class="row-actions-cell">
              ${state.schema?.intents?.["tribal.createClan"] ? `<button type="button" class="btn btn-primary btn-sm" data-intent="tribal.createClan">+ New Clan</button>` : ""}
              ${state.schema?.intents?.["core.createContact"] ? `<button type="button" class="btn btn-secondary btn-sm" data-intent="core.createContact">+ Add Member</button>` : ""}
            </div>
          </div>
          <div class="app-tribal-grid">
            ${clans
              .map((clan) => {
                const members = contacts.filter((c) => String(c.data?.clanRef || "") === clan.id);
                const enrollCandidates = contacts.filter((c) => String(c.data?.clanRef || "") !== clan.id);
                return `<article class="app-tribal-card">
                  <div class="app-tribal-card-top">
                    <div>
                      <button type="button" class="record-title-btn mono" data-inspect-entity="tribal.clan" data-inspect-record="${esc(clan.id)}">${esc(clan.data?.alias || clan.id)}</button>
                      <div class="activity-meta">${esc(clan.data?.territoryTag || clan.data?.stewardshipFocus || "stewardship")} · ${members.length} members</div>
                    </div>
                    <span class="badge">Quorum ${esc(String(clan.data?.quorumDefault || 2))}</span>
                  </div>
                  <div class="row-actions-cell" style="flex-wrap:wrap">
                    ${
                      members.length === 0
                        ? `<span class="hint">No enrolled members yet</span>`
                        : members
                            .map(
                              (m) => `<button type="button" class="omnibar-chip mono" data-inspect-entity="core.contact" data-inspect-record="${esc(m.id)}">${esc(m.data?.alias || m.id)}${m.data?.tribalRole ? ` · ${esc(m.data.tribalRole)}` : ""}</button>`,
                            )
                            .join("")
                    }
                  </div>
                  ${
                    enrollCandidates.length > 0 && state.schema?.intents?.["tribal.enrollMember"]
                      ? `<form class="row-actions-cell" data-tribal-inline-enroll="${esc(clan.id)}" style="padding-block-start:0.45rem;border-block-start:1px dashed var(--border);flex-wrap:wrap">
                          <select name="contactId" class="omnibar-select mono" aria-label="Member to enroll" style="flex:1;min-inline-size:110px">
                            ${enrollCandidates.map((c) => `<option value="${esc(c.id)}">${esc(c.data?.alias || c.id)}</option>`).join("")}
                          </select>
                          <select name="tribalRole" class="omnibar-select" aria-label="Role">
                            <option value="member">member</option>
                            <option value="steward">steward</option>
                            <option value="council">council</option>
                            <option value="keeper">keeper</option>
                          </select>
                          <button type="submit" class="btn btn-secondary btn-sm">Enroll</button>
                        </form>`
                      : ""
                  }
                </article>`;
              })
              .join("")}
          </div>
        </div>`;
    },
    mount(root) {
      root.querySelectorAll("[data-tribal-inline-enroll]").forEach((form) => {
        form.addEventListener("submit", async (e) => {
          e.preventDefault();
          const clanRef = form.dataset.tribalInlineEnroll || "";
          const contactId = form.querySelector("select[name='contactId']")?.value || "";
          const tribalRole = form.querySelector("select[name='tribalRole']")?.value || "member";
          if (!clanRef || !contactId) return;
          try {
            await ui.dispatchIntent("tribal.enrollMember", {
              contactId,
              clanRef,
              tribalRole,
              effectiveDate: ui.todayIso(),
            });
            ui.toast("Enrolled member.", "success");
          } catch (err) {
            ui.toast(err.message);
          }
        });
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
  scopedUi.registerSiteCardDecorator?.("tribal.governance", (entityDef, rec, state) => {
    if (entityDef?.id !== "tribal.proposal") return null;
    const rows = state?.projection?.registers?.["tribal.governanceLedger"] || [];
    const gov = rows.find((r) => r.groupKey === rec?.id);
    if (!gov) return null;
    const esc = scopedUi.escapeHtml || ((s) => String(s));
    const app = Number(gov.values?.approvals || 0);
    const abs = Number(gov.values?.abstentions || 0);
    const blk = Number(gov.values?.blocks || 0);
    return {
      footerHtml: `<div class="sc-site-meta-list"><span class="badge badge-ok">${esc(String(app))} approve</span><span class="badge">${esc(String(abs))} abstain</span><span class="badge badge-danger">${esc(String(blk))} block</span></div>`,
    };
  });
  registerTribalUI(scope);
}

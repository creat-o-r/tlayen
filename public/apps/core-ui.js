// Core Directory — Living Relationship Constellation & Cross-App Handle Graph
// Composes every installed app's context onto @alias handles (Hearth, Crew, Clan, Open AR, Gear Out, Clearing, Tasks).

/** @type {any} */
let _scopedUi = null;
function getUI() {
  return _scopedUi;
}

const CORE_PALETTE = ["#0284c7", "#0d9488", "#7c3aed", "#d97706", "#059669", "#e11d48", "#4f46e5"];

function pickHandleColor(alias) {
  const str = String(alias || "@");
  let h = 0;
  for (let i = 0; i < str.length; i += 1) h = (h * 31 + str.charCodeAt(i)) >>> 0;
  return CORE_PALETTE[h % CORE_PALETTE.length];
}

const CORE_CSS = `
/* ---------- Whole-UI Directory & 360° Handle Profiles Shell ---------- */
.people-crm-shell {
  display: flex;
  flex-direction: column;
  min-block-size: calc(100dvh - 2.6rem);
}
.people-crm-topbar {
  background: var(--surface);
  border-block-end: 1px solid var(--border);
  padding: 0.75rem 1.25rem;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.65rem 1rem;
}
.people-crm-master-detail {
  display: grid;
  grid-template-columns: 310px minmax(0, 1fr);
  flex: 1 1 auto;
  min-block-size: calc(100dvh - 6.2rem);
}
.people-crm-roster {
  border-inline-end: 1px solid var(--border);
  background: color-mix(in srgb, var(--surface) 92%, var(--bg));
  padding: 0.85rem;
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  overflow-y: auto;
  max-block-size: calc(100dvh - 6.2rem);
}
.people-roster-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.55rem;
  inline-size: 100%;
  padding: 0.52rem 0.65rem;
  border-radius: 12px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--text);
  font: inherit;
  text-align: start;
  cursor: pointer;
}
.people-roster-item:hover {
  background: var(--surface-alt);
}
.people-roster-item[aria-current="true"] {
  background: color-mix(in srgb, #0284c7 12%, var(--surface));
  border-color: color-mix(in srgb, #0284c7 40%, var(--border));
}
.people-crm-dossier {
  padding: 1.25rem 1.6rem 2.5rem;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 1rem;
  max-inline-size: 980px;
}
.people-dossier-hero {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 20px;
  padding: 1.15rem 1.25rem;
  display: flex;
  flex-direction: column;
  gap: 0.8rem;
  box-shadow: var(--shadow-sm);
}
.people-360-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 250px), 1fr));
  gap: 0.85rem;
}
.people-360-card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 16px;
  padding: 0.9rem 1rem;
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
}
.people-pipeline-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 225px), 1fr));
  gap: 0.8rem;
  align-items: start;
}
.people-pipeline-col {
  background: color-mix(in srgb, var(--surface) 84%, var(--bg));
  border: 1px solid var(--border);
  border-radius: 16px;
  padding: 0.75rem;
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
}
@media (max-width: 820px) {
  .people-crm-master-detail {
    grid-template-columns: minmax(0, 1fr);
  }
  .people-crm-roster {
    max-block-size: 15rem;
    border-inline-end: none;
    border-block-end: 1px solid var(--border);
  }
  .people-crm-dossier {
    padding: 0.95rem 0.85rem 4.8rem;
  }
}

.app-dir-shell {
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
}
.app-dir-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.6rem;
}
.app-dir-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 0.32rem;
}
.app-dir-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 275px), 1fr));
  gap: 0.85rem;
}
@media (max-width: 680px) {
  .app-dir-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
@supports (container-type: inline-size) {
  @container (max-width: 620px) {
    .app-dir-grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }
}
.app-dir-card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 16px;
  padding: 0.85rem 0.95rem;
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  box-shadow: var(--shadow-sm);
  transition: border-color 0.16s ease, box-shadow 0.16s ease;
}
.app-dir-card:hover {
  border-color: color-mix(in srgb, #0284c7 42%, var(--border));
  box-shadow: var(--shadow-md);
}
.app-dir-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.55rem;
}
.app-dir-identity {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  min-inline-size: 0;
}
.app-dir-medallion {
  inline-size: 2.15rem;
  block-size: 2.15rem;
  border-radius: 12px;
  color: #fff;
  font-weight: 800;
  font-size: 0.82rem;
  display: grid;
  place-items: center;
  flex-shrink: 0;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.28);
}
.app-dir-handle-wrap {
  min-inline-size: 0;
  display: flex;
  flex-direction: column;
  gap: 0.1rem;
}
.app-dir-sub {
  font-size: 0.73rem;
  color: var(--muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.app-dir-bonds {
  display: flex;
  flex-wrap: wrap;
  gap: 0.32rem;
}
.app-dir-bond {
  display: inline-flex;
  align-items: center;
  gap: 0.26rem;
  padding: 0.16rem 0.5rem;
  border-radius: 999px;
  font-size: 0.72rem;
  font-weight: 600;
  border: 1px solid var(--border);
  background: color-mix(in srgb, var(--surface) 70%, var(--bg));
  color: var(--text-secondary);
  cursor: pointer;
}
.app-dir-bond:hover {
  border-color: var(--brand);
  color: var(--text);
}
.app-dir-bond.is-ar {
  border-color: color-mix(in srgb, #dc2626 35%, var(--border));
  background: color-mix(in srgb, #dc2626 9%, var(--surface));
  color: var(--danger);
}
.app-dir-bond.is-hearth {
  border-color: color-mix(in srgb, #d97706 35%, var(--border));
  background: color-mix(in srgb, #d97706 9%, var(--surface));
}
.app-dir-bond.is-crew {
  border-color: color-mix(in srgb, #7c3aed 35%, var(--border));
  background: color-mix(in srgb, #7c3aed 9%, var(--surface));
}
.app-dir-bond.is-clan {
  border-color: color-mix(in srgb, #0f766e 35%, var(--border));
  background: color-mix(in srgb, #0f766e 9%, var(--surface));
}
.app-dir-note {
  margin: 0;
  font-size: 0.78rem;
  color: var(--text-secondary);
  line-height: 1.4;
}
.app-dir-foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.4rem;
  margin-block-start: auto;
  padding-block-start: 0.45rem;
  border-block-start: 1px dashed var(--border);
}
.app-dir-widget-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.38rem;
}
.app-dir-widget-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.34rem;
  padding: 0.22rem 0.58rem 0.22rem 0.26rem;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--surface);
  font-size: 0.76rem;
  color: var(--text);
  cursor: pointer;
}
.app-dir-widget-pill:hover {
  border-color: #0284c7;
}
.app-dir-widget-dot {
  inline-size: 1.25rem;
  block-size: 1.25rem;
  border-radius: 50%;
  color: #fff;
  font-size: 0.62rem;
  font-weight: 800;
  display: grid;
  place-items: center;
}
.people-live-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.28rem;
  padding: 0.12rem 0.48rem;
  border-radius: 999px;
  font-size: 0.7rem;
  font-weight: 700;
  background: color-mix(in srgb, var(--success) 14%, var(--surface));
  color: var(--success);
  border: 1px solid color-mix(in srgb, var(--success) 35%, var(--border));
}
.people-self-pill {
  display: inline-flex;
  align-items: center;
  padding: 0.1rem 0.44rem;
  border-radius: 999px;
  font-size: 0.68rem;
  font-weight: 750;
  background: color-mix(in srgb, #0284c7 16%, var(--surface));
  color: #0284c7;
  border: 1px solid color-mix(in srgb, #0284c7 38%, var(--border));
}
.people-discovered-box {
  border: 1px dashed color-mix(in srgb, #0284c7 38%, var(--border-strong));
  background: color-mix(in srgb, #0284c7 5%, var(--surface));
  border-radius: 14px;
  padding: 0.65rem 0.75rem;
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}
.people-discovered-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
}
`;

let activeDirTypeFilter = "all";
let activeDirSearch = "";
let selectedCrmContactId = "";

function getContactHandleMeta(rec, state, ui) {
  const alias = ui.normalizeAlias(rec?.data?.alias || rec?.id || "@peer", "");
  const priorHandles = String(rec?.data?.previousAliases || "")
    .split(",")
    .map((p) => ui.normalizeAlias(p, ""))
    .filter((h) => h && h !== alias);
  const allHandlesSet = new Set([alias, ...priorHandles].filter(Boolean));
  const selfCanon = ui.normalizeAlias(state?.alias || "", "");
  const isSelf = Boolean(selfCanon && allHandlesSet.has(selfCanon));
  const isOnline = [...allHandlesSet].some((h) => ui.isHandleOnline(h));
  const presencePeer = (state?.presence || []).find((p) => allHandlesSet.has(ui.normalizeAlias(p.alias, ""))) || null;
  const activeTokens = (state?.tokens || []).filter(
    (t) => !t.revokedAt && allHandlesSet.has(ui.normalizeAlias(t.label, "")),
  );
  const signingPubKey = typeof rec?.data?.signingPubKey === "string" ? rec.data.signingPubKey.trim() : "";
  const encryptionPubKey = typeof rec?.data?.encryptionPubKey === "string" ? rec.data.encryptionPubKey.trim() : "";
  const remoteCell = typeof rec?.data?.remoteCell === "string" ? rec.data.remoteCell.trim() : "";
  return {
    alias: alias || String(rec?.data?.alias || rec?.id || "@peer"),
    priorHandles,
    allHandlesSet,
    isSelf,
    isOnline,
    presencePeer,
    activeTokens,
    signingPubKey,
    encryptionPubKey,
    remoteCell,
  };
}

function summarizeContactContext(rec, state, ui) {
  const entities = state.projection?.entities || {};
  const registers = state.projection?.registers || {};
  const meta = getContactHandleMeta(rec, state, ui);
  const bonds = [];

  if (rec.data?.householdRef && entities["family.household"]?.[rec.data.householdRef]) {
    const hhAlias = ui.resolveRefAlias("family.household", String(rec.data.householdRef));
    bonds.push({
      cls: "is-hearth",
      label: `🏠 ${hhAlias}${rec.data.kinRole ? ` · ${rec.data.kinRole}` : ""}`,
      inspectEntity: "family.household",
      inspectRecord: String(rec.data.householdRef),
    });
  } else {
    const stewardHouse = Object.values(entities["family.household"] || {}).find((h) =>
      meta.allHandlesSet.has(ui.normalizeAlias(h.data?.stewardAlias, "")),
    );
    if (stewardHouse) {
      bonds.push({
        cls: "is-hearth",
        label: `🏠 ${String(stewardHouse.data?.alias || stewardHouse.id)} · steward`,
        inspectEntity: "family.household",
        inspectRecord: stewardHouse.id,
      });
    }
  }

  if (rec.data?.friendCircleRef && entities["friends.circle"]?.[rec.data.friendCircleRef]) {
    const crewAlias = ui.resolveRefAlias("friends.circle", String(rec.data.friendCircleRef));
    bonds.push({
      cls: "is-crew",
      label: `🟣 ${crewAlias}${rec.data.closeness ? ` · ${rec.data.closeness}` : ""}`,
      inspectEntity: "friends.circle",
      inspectRecord: String(rec.data.friendCircleRef),
    });
  }

  if (rec.data?.clanRef && entities["tribal.clan"]?.[rec.data.clanRef]) {
    const clanAlias = ui.resolveRefAlias("tribal.clan", String(rec.data.clanRef));
    bonds.push({
      cls: "is-clan",
      label: `🏛 ${clanAlias}${rec.data.tribalRole ? ` · ${rec.data.tribalRole}` : ""}`,
      inspectEntity: "tribal.clan",
      inspectRecord: String(rec.data.clanRef),
    });
  }

  const stewardUnits = Object.values(entities["business.unit"] || {}).filter((u) =>
    meta.allHandlesSet.has(ui.normalizeAlias(u.data?.stewardAlias, "")),
  );
  if (stewardUnits.length > 0) {
    bonds.push({
      cls: "",
      label: `🏭 ${String(stewardUnits[0].data?.alias || stewardUnits[0].id)}${stewardUnits.length > 1 ? ` +${stewardUnits.length - 1}` : ""}`,
      inspectEntity: "business.unit",
      inspectRecord: stewardUnits[0].id,
    });
  }

  const joinedProjects = Object.values(entities["friends.project"] || {}).filter(
    (p) =>
      String(p.data?.leadRef || "") === rec.id ||
      String(p.data?.memberAliases || "")
        .split(",")
        .some((m) => meta.allHandlesSet.has(ui.normalizeAlias(m, ""))),
  );
  if (joinedProjects.length > 0) {
    bonds.push({
      cls: "is-crew",
      label: `✦ ${String(joinedProjects[0].data?.alias || joinedProjects[0].id)}${joinedProjects.length > 1 ? ` +${joinedProjects.length - 1}` : ""}`,
      inspectEntity: "friends.project",
      inspectRecord: joinedProjects[0].id,
    });
  }

  const arRow = (registers["invoicing.arLedger"] || []).find((r) => r.groupKey === rec.id);
  const arDue = Number(arRow?.values?.balanceDue || 0);
  if (arDue > 0) {
    bonds.push({
      cls: "is-ar",
      label: `💳 ${ui.formatCurrency(arDue)} due`,
      nav: "entity:invoicing.invoice",
    });
  }

  const activeLoans = Object.values(entities["friends.loan"] || {}).filter(
    (l) => l.data?.status === "out" && (l.data?.borrowerRef === rec.id || l.data?.lenderRef === rec.id),
  );
  if (activeLoans.length > 0) {
    bonds.push({
      cls: "is-crew",
      label: `🎒 ${activeLoans.length} gear out`,
      inspectEntity: "friends.loan",
      inspectRecord: activeLoans[0].id,
    });
  }

  const clearingRows = (registers["trade.clearingLedger"] || []).filter((r) => r.values?.participantId === rec.id);
  for (const cr of clearingRows) {
    const net = Number(cr.values?.netCredits || 0);
    if (net !== 0) {
      bonds.push({
        cls: "",
        label: `⚖ ${net > 0 ? "+" : ""}${net} ${cr.values?.creditUnit || "cr"}`,
        nav: "entity:trade.listing",
      });
    }
  }

  if (rec.data?.commercialRole || rec.data?.accountTier) {
    bonds.push({
      cls: "",
      label: `${rec.data.accountTier ? `${rec.data.accountTier} ` : ""}${rec.data.commercialRole || rec.data.type || "account"}`,
      inspectEntity: "core.contact",
      inspectRecord: rec.id,
    });
  }

  if (meta.activeTokens.length > 0) {
    bonds.push({
      cls: "",
      label: `🔑 ${meta.activeTokens.length} token${meta.activeTokens.length > 1 ? "s" : ""}`,
      nav: "schema",
    });
  }

  if (meta.remoteCell) {
    bonds.push({
      cls: "",
      label: `🌐 ${meta.remoteCell}`,
      inspectEntity: "core.contact",
      inspectRecord: rec.id,
    });
  }

  return { bonds, arDue, meta, stewardUnits, joinedProjects };
}

export function registerCoreDirectoryUI() {
  const ui = getUI();
  if (!ui) return;

  ui.injectStyle?.("core", CORE_CSS);
  ui.registerAppSurface?.("core", { canvasMode: "wide", accent: "#0284c7", accentDark: "#38bdf8" });

  // Home Canvas Widget: @handle Relationship Bar + 1-Row Quick Add
  ui.registerCanvasWidget?.("core-directory", {
    title: "Directory Constellation",
    accent: "#0284c7",
    span: "normal",
    order: 28,
    focusView: "entity:core.contact",
    appliesTo: (st) => Boolean(st?.schema?.entities?.["core.contact"]),
    render(state) {
      const esc = ui.escapeHtml;
      const contacts = Object.values(state.projection?.entities?.["core.contact"] || {});
      return `<div style="display:flex;flex-direction:column;gap:0.55rem">
        <form class="inline-create-strip" data-core-widget-add="1" aria-label="Quick add directory handle">
          <input type="text" name="alias" class="mono" placeholder="+ @handle" aria-label="Account alias" autocorrect="off" autocapitalize="none" spellcheck="false" required>
          <select name="type" aria-label="Account type">
            <option value="peer">peer</option>
            <option value="partner">partner</option>
            <option value="customer">customer</option>
            <option value="supplier">supplier</option>
            <option value="group">group</option>
          </select>
          <button type="submit" class="btn btn-primary btn-sm">Add ↵</button>
        </form>
        ${
          contacts.length === 0
            ? `<p class="hint" style="margin:0">Add your first @alias handle above — every installed app links directly to it.</p>`
            : `<div class="app-dir-widget-chips">
                ${contacts
                  .slice(0, 10)
                  .map((c) => {
                    const alias = String(c.data?.alias || c.id);
                    const color = pickHandleColor(alias);
                    const letter = alias.replace(/^[@#]/, "").slice(0, 1).toUpperCase() || "@";
                    return `<button type="button" class="app-dir-widget-pill" data-inspect-entity="core.contact" data-inspect-record="${esc(c.id)}">
                      <span class="app-dir-widget-dot" style="background:${color}">${esc(letter)}</span>
                      <span class="mono">${esc(alias)}</span>
                    </button>`;
                  })
                  .join("")}
                ${contacts.length > 10 ? `<button type="button" class="omnibar-chip" data-nav="entity:core.contact">+${contacts.length - 10} more</button>` : ""}
              </div>`
        }
      </div>`;
    },
    mount(cardEl) {
      const form = cardEl.querySelector("[data-core-widget-add]");
      form?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(form);
        const raw = String(fd.get("alias") || "").trim();
        if (!raw) return;
        const alias = raw.startsWith("@") || raw.startsWith("#") ? raw : `@${raw.toLowerCase().replace(/\s+/g, "-")}`;
        const type = String(fd.get("type") || "peer");
        try {
          await ui.dispatchIntent("core.createContact", { alias, type });
          form.reset();
          ui.toast(`Added ${alias} to Directory.`, "success");
        } catch (err) {
          ui.toast(err.message);
        }
      });
    },
  });

  // Primary Directory Surface
  ui.registerSlot("directory-constellation", {
    label: "Directory",
    appliesTo: (def) => def.id === "core.contact",
    render(_entityId, ctx) {
      const state = ui.getState();
      const esc = ui.escapeHtml;
      const def = ctx.def;
      const allContacts = [...ctx.records];
      const types = ["all", "peer", "partner", "customer", "supplier", "group", "unit"];
      const countsByType = { all: allContacts.length };
      for (const c of allContacts) {
        const t = String(c.data?.type || "peer");
        countsByType[t] = (countsByType[t] || 0) + 1;
      }

      const q = activeDirSearch.trim().toLowerCase();
      const filtered = allContacts.filter((c) => {
        if (activeDirTypeFilter !== "all" && String(c.data?.type || "peer") !== activeDirTypeFilter) return false;
        if (!q) return true;
        return JSON.stringify(c.data || {}).toLowerCase().includes(q);
      });

      const intents = state.schema?.intents || {};
      const visibleTypes = types.filter((t) => t === "all" || (countsByType[t] || 0) > 0);
      const discovered = ui.collectDiscoveredHandles();

      return `
        <div class="app-dir-shell">
          <div class="surface-bar">
            <div class="surface-title-inline">
              <h1>Directory</h1>
              <span class="badge">${allContacts.length}</span>
            </div>
            <div class="row-actions-cell">
              <input id="dir-constellation-search" type="search" class="omnibar-select" value="${esc(activeDirSearch)}" placeholder="Filter contacts…" aria-label="Filter directory contacts">
            </div>
          </div>

          <form id="dir-inline-create-form" class="inline-create-strip" aria-label="Add contact">
            <input id="dir-q-alias" type="text" class="mono" placeholder="+ @handle" aria-label="Handle" autocorrect="off" autocapitalize="none" spellcheck="false" required>
            <select id="dir-q-type" aria-label="Account type">
              <option value="peer">peer</option>
              <option value="partner">partner</option>
              <option value="customer">customer</option>
              <option value="supplier">supplier</option>
              <option value="group">group</option>
              <option value="unit">unit</option>
            </select>
            <input id="dir-q-email" type="email" placeholder="Email (optional)" aria-label="Optional email">
            <input id="dir-q-notes" type="text" placeholder="Note (optional)" aria-label="Optional note">
            <button type="submit" class="btn btn-primary btn-sm">Add</button>
          </form>

          ${
            discovered.length > 0 && intents["core.createContact"]
              ? `<div class="people-discovered-box">
                  <div class="row-actions-cell" style="justify-content:space-between;flex-wrap:wrap">
                    <span class="activity-meta"><strong>Discovered @handles</strong> seen in presence, chat, tasks, or tokens — click to claim into Directory &amp; Handles:</span>
                  </div>
                  <div class="people-discovered-chips">
                    ${discovered
                      .slice(0, 10)
                      .map(
                        (d) =>
                          `<button type="button" class="omnibar-chip mono" data-handle-jump="${esc(d.alias)}">+ ${esc(d.alias)} <span class="activity-meta">(${esc(d.isSelf ? "you" : d.sources.slice(0, 2).join(", "))})</span></button>`,
                      )
                      .join("")}
                  </div>
                </div>`
              : ""
          }

          ${
            visibleTypes.length > 2
              ? `<div class="app-dir-toolbar">
                  <div class="app-dir-pills" role="group" aria-label="Filter by type">
                    ${visibleTypes
                      .map(
                        (t) => `<button type="button" class="filter-pill${activeDirTypeFilter === t ? " active" : ""}" data-dir-type="${esc(t)}">${t === "all" ? "All" : esc(t)} <span class="mono">${countsByType[t] || 0}</span></button>`,
                      )
                      .join("")}
                  </div>
                </div>`
              : ""
          }

          ${
            filtered.length === 0
              ? `<div class="card" style="padding:1.25rem;text-align:center">
                  <p class="page-desc" style="margin:0">${allContacts.length === 0 ? "No handles yet — add a peer, partner, customer, or group above." : "No handles match that filter."}</p>
                </div>`
              : `<div class="app-dir-grid">
                  ${filtered
                    .map((c) => {
                      const alias = String(c.data?.alias || c.id);
                      const color = pickHandleColor(alias);
                      const letter = alias.replace(/^[@#]/, "").slice(0, 1).toUpperCase() || "@";
                      const { bonds, arDue, meta } = summarizeContactContext(c, state, ui);
                      const traitRow = ui.renderTraitRowWidgets(def, c.id);
                      const quickChips = [
                        traitRow,
                        `<button type="button" class="btn btn-primary btn-sm" data-open-chat-room="${esc(`record:core.contact:${c.id}`)}" data-room-label="${esc(alias)}" data-scope-kind="record" data-target-entity="core.contact" data-target-record="${esc(c.id)}">💬 Message</button>`,
                        `<span class="sc-copy-wrap"><button type="button" class="btn btn-secondary btn-sm" data-one-click-invite="${esc(JSON.stringify({ recipientAlias: alias, recipientRef: c.id, closeness: String(c.data?.closeness || "acquaintance"), roomKey: `record:core.contact:${c.id}` }))}">✉ Invite</button><span class="sc-copy-tip" role="status"></span></span>`,
                        arDue > 0 && intents["invoicing.recordPayment"]
                          ? `<button type="button" class="btn btn-primary btn-sm" data-intent="invoicing.recordPayment" data-prefill="${esc(JSON.stringify({ customerId: c.id, amount: arDue }))}">Collect ${esc(ui.formatCurrency(arDue))}</button>`
                          : intents["invoicing.createInvoice"] && (c.data?.type === "customer" || c.data?.commercialRole === "customer")
                            ? `<button type="button" class="omnibar-chip" data-intent="invoicing.createInvoice" data-prefill="${esc(JSON.stringify({ customerId: c.id }))}">+ Invoice</button>`
                            : "",
                        !c.data?.householdRef && intents["family.linkMember"] && Object.keys(state.projection?.entities?.["family.household"] || {}).length > 0
                          ? `<button type="button" class="omnibar-chip" data-intent="family.linkMember" data-prefill="${esc(JSON.stringify({ contactId: c.id }))}">+ Family</button>`
                          : "",
                        !c.data?.friendCircleRef && intents["friends.connectPeer"] && Object.keys(state.projection?.entities?.["friends.circle"] || {}).length > 0
                          ? `<button type="button" class="omnibar-chip" data-intent="friends.connectPeer" data-prefill="${esc(JSON.stringify({ contactId: c.id }))}">+ Crew</button>`
                          : "",
                        !c.data?.clanRef && intents["tribal.enrollMember"] && Object.keys(state.projection?.entities?.["tribal.clan"] || {}).length > 0
                          ? `<button type="button" class="omnibar-chip" data-intent="tribal.enrollMember" data-prefill="${esc(JSON.stringify({ contactId: c.id }))}">+ Clan</button>`
                          : "",
                      ]
                        .filter(Boolean)
                        .join("");

                      return `<article class="app-dir-card">
                        <div class="app-dir-head">
                          <div class="app-dir-identity">
                            <span class="app-dir-medallion" style="background:linear-gradient(135deg, ${color}, color-mix(in srgb, ${color} 68%, #0f172a))">${esc(letter)}</span>
                            <div class="app-dir-handle-wrap">
                              <div class="row-actions-cell" style="gap:0.35rem;flex-wrap:wrap">
                                <button type="button" class="record-title-btn mono" data-inspect-entity="core.contact" data-inspect-record="${esc(c.id)}">${esc(alias)}</button>
                                ${ui.renderOriginCellPill ? ui.renderOriginCellPill(c._originCell) : ""}
                                ${meta.isSelf ? `<span class="people-self-pill">You</span>` : ""}
                                ${meta.signingPubKey ? `<span class="badge badge-ok">🛡 Key</span>` : ""}
                                ${meta.isOnline ? `<span class="people-live-pill"><span class="sc-handle-live-dot" aria-hidden="true"></span>Online</span>` : ""}
                              </div>
                              <span class="app-dir-sub">${esc(c.data?.type || "peer")}${c.data?.email ? ` · ${esc(c.data.email)}` : ""}${meta.priorHandles.length > 0 ? ` · was ${esc(meta.priorHandles.join(", "))}` : ""}</span>
                            </div>
                          </div>
                          ${ui.renderUnifiedCollabChip("core.contact", c.id)}
                        </div>

                        ${
                          bonds.length > 0
                            ? `<div class="app-dir-bonds">
                                ${bonds
                                  .map((b) =>
                                    b.inspectEntity
                                      ? `<button type="button" class="app-dir-bond ${esc(b.cls)}" data-inspect-entity="${esc(b.inspectEntity)}" data-inspect-record="${esc(b.inspectRecord)}">${esc(b.label)}</button>`
                                      : `<button type="button" class="app-dir-bond ${esc(b.cls)}" data-nav="${esc(b.nav)}">${esc(b.label)}</button>`,
                                  )
                                  .join("")}
                              </div>`
                            : ""
                        }

                        ${c.data?.notes ? ui.renderTextWithEmbeds(c.data.notes, "app-dir-note") : ""}

                        ${
                          quickChips
                            ? `<div class="app-dir-foot"><div class="row-actions-cell" style="flex-wrap:wrap">${quickChips}</div></div>`
                            : ""
                        }
                      </article>`;
                    })
                    .join("")}
                </div>`
          }
        </div>`;
    },
    mount(root, ctx) {
      ui.mountTraitWidgets(root, ctx.def);

      root.querySelectorAll("[data-dir-type]").forEach((btn) => {
        btn.addEventListener("click", () => {
          activeDirTypeFilter = btn.dataset.dirType || "all";
          ui.renderView();
        });
      });

      const searchEl = root.querySelector("#dir-constellation-search");
      searchEl?.addEventListener("input", () => {
        activeDirSearch = searchEl.value;
        ui.renderView();
      });

      const createForm = root.querySelector("#dir-inline-create-form");
      createForm?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const rawAlias = (root.querySelector("#dir-q-alias")?.value || "").trim();
        if (!rawAlias) return;
        const alias =
          rawAlias.startsWith("@") || rawAlias.startsWith("#")
            ? rawAlias
            : `@${rawAlias.toLowerCase().replace(/\s+/g, "-")}`;
        const type = root.querySelector("#dir-q-type")?.value || "peer";
        const email = (root.querySelector("#dir-q-email")?.value || "").trim();
        const notes = (root.querySelector("#dir-q-notes")?.value || "").trim();
        const payload = {
          alias,
          type,
          ...(email ? { email } : {}),
          ...(notes ? { notes } : {}),
        };
        try {
          await ui.dispatchIntent("core.createContact", payload);
          createForm.reset();
          ui.toast(`Added ${alias} to Directory.`, "success");
        } catch (err) {
          ui.toast(err.message);
        }
      });

      root.querySelectorAll("[data-nav]").forEach((btn) => {
        btn.addEventListener("click", () => ui.navigateTo(btn.dataset.nav));
      });
    },
  });

  ui.registerViewOverride?.("core.contact", "directory-constellation");

  // =========================================================================
  // WHOLE-UI SHELL: Directory & 360° Handle Profiles OS
  // =========================================================================
  ui.registerShell?.("people", {
    appId: "core",
    label: "Directory & Handles",
    tagline: "360° relationship profiles, cross-app activity timelines & account pipeline",
    priority: 80,
    accent: "#0284c7",
    accentDark: "#38bdf8",
    claimedEntities: ["core.contact"],
    appliesTo: (st) => Boolean(st?.schema?.entities?.["core.contact"]),
    render(state, ctx) {
      const esc = ui.escapeHtml;
      const today = ui.todayIso();
      const ents = state.schema?.entities || {};
      const intents = state.schema?.intents || {};
      const allContacts = Object.values(state.projection?.entities?.["core.contact"] || {});

      let activeTab = ctx.tab || "home";
      let mountView = "";
      if (ctx.requestedView) {
        if (ctx.requestedView === "entity:core.contact") activeTab = "directory";
        else {
          activeTab = `ext:${ctx.requestedView}`;
          mountView = ctx.requestedView;
        }
      } else if (activeTab.startsWith("ext:")) {
        mountView = activeTab.slice(4);
      } else if (activeTab === "directory") {
        mountView = "entity:core.contact";
      } else if (activeTab === "inbox") {
        mountView = "overview";
      }

      const q = activeDirSearch.trim().toLowerCase();
      const filteredRoster = allContacts
        .filter((c) => {
          if (activeDirTypeFilter !== "all" && String(c.data?.type || "peer") !== activeDirTypeFilter) return false;
          if (!q) return true;
          return JSON.stringify(c.data || {}).toLowerCase().includes(q);
        })
        .sort((a, b) => {
          const ma = getContactHandleMeta(a, state, ui);
          const mb = getContactHandleMeta(b, state, ui);
          return (
            Number(mb.isSelf) - Number(ma.isSelf) ||
            Number(mb.isOnline) - Number(ma.isOnline) ||
            ma.alias.localeCompare(mb.alias)
          );
        });
      const discoveredHandles = ui.collectDiscoveredHandles();

      const focusContactId = ui.getFocus?.()?.contactId || "";
      if (focusContactId && allContacts.some((c) => c.id === focusContactId)) {
        selectedCrmContactId = focusContactId;
      } else if (!selectedCrmContactId || !allContacts.some((c) => c.id === selectedCrmContactId)) {
        selectedCrmContactId = filteredRoster[0]?.id || allContacts[0]?.id || "";
      }
      const selected = allContacts.find((c) => c.id === selectedCrmContactId) || null;

      const allEnvelopes = state.envelopes || [];
      const pendingInboundEnvelopes = allEnvelopes.filter(
        (env) => env.direction === "inbound" && env.status === "pending",
      );

      let bodyHtml = "";
      if (mountView) {
        bodyHtml = `<div id="people-crm-mount" class="shell-stage-container" style="max-inline-size:1280px;inline-size:100%;margin-inline:auto;padding:1.15rem 1.3rem 2.5rem"></div>`;
      } else if (activeTab === "envelopes") {
        const resolvedOrOutbound = allEnvelopes.filter(
          (env) => !(env.direction === "inbound" && env.status === "pending"),
        );
        bodyHtml = `
          <div style="max-inline-size:1120px;inline-size:100%;margin-inline:auto;padding:1.15rem 1.3rem 2.5rem;display:flex;flex-direction:column;gap:1rem">
            <div class="surface-bar">
              <div class="surface-title-inline">
                <h1>Cross-Space Envelopes</h1>
                <span class="badge">${pendingInboundEnvelopes.length} pending</span>
              </div>
            </div>

            <section class="people-360-card">
              <strong style="font-size:0.8rem;text-transform:uppercase;color:var(--muted)">Inbound Pending (${pendingInboundEnvelopes.length})</strong>
              ${
                pendingInboundEnvelopes.length === 0
                  ? `<span class="hint">No pending inbound Envelopes. Send a signed message, contact card, order, or invoice from any 360° profile to another Space.</span>`
                  : pendingInboundEnvelopes
                      .map(
                        (env) => `<article class="app-dir-card" style="padding:0.85rem 1rem">
                          <div class="row-actions-cell" style="justify-content:space-between;flex-wrap:wrap">
                            <div class="row-actions-cell" style="flex-wrap:wrap">
                              ${ui.renderHandleChip(env.fromAlias)}
                              <span class="badge mono">from @${esc(env.fromCell)}</span>
                              <span class="badge">${esc(env.kind)}</span>
                              ${env.verifiedSignature ? `<span class="badge badge-ok">🛡 ECDSA Verified</span>` : `<span class="badge badge-warn">Unsigned</span>`}
                            </div>
                            <span class="activity-meta">${esc((env.createdAt || "").slice(0, 16).replace("T", " "))}</span>
                          </div>
                          <p class="app-dir-note" style="font-size:0.86rem;color:var(--text)">${esc(env.summary)}</p>
                          <div class="row-actions-cell" style="justify-content:space-between;flex-wrap:wrap">
                            <span class="activity-meta mono">SHA-256 ${esc((env.hash || "").slice(0, 14))}…${env.suggestedIntentId ? ` · maps to ${esc(env.suggestedIntentId)}` : ""}</span>
                            <div class="row-actions-cell">
                              <button type="button" class="btn btn-secondary btn-sm" data-crm-resolve-env="${esc(env.id)}" data-crm-resolve-action="reject">Decline</button>
                              <button type="button" class="btn btn-primary btn-sm" data-crm-resolve-env="${esc(env.id)}" data-crm-resolve-action="accept">Accept into Space</button>
                            </div>
                          </div>
                        </article>`,
                      )
                      .join("")
              }
            </section>

            ${
              resolvedOrOutbound.length > 0
                ? `<section class="people-360-card">
                    <strong style="font-size:0.8rem;text-transform:uppercase;color:var(--muted)">Recent Outbound &amp; Resolved (${resolvedOrOutbound.length})</strong>
                    ${resolvedOrOutbound
                      .slice(0, 12)
                      .map(
                        (env) => `<div class="row-actions-cell" style="justify-content:space-between;flex-wrap:wrap;padding:0.45rem 0.65rem;border-radius:10px;background:var(--bg);font-size:0.82rem">
                          <div class="row-actions-cell" style="flex-wrap:wrap">
                            <span class="badge">${esc(env.direction)}</span>
                            <span class="badge ${env.status === "accepted" ? "badge-ok" : env.status === "rejected" ? "badge-danger" : ""}">${esc(env.status)}</span>
                            <strong class="mono">${esc(env.direction === "outbound" ? `→ @${env.toCell}` : `← @${env.fromCell}`)}</strong>
                            <span>${esc(env.summary)}</span>
                          </div>
                          ${env.verifiedSignature ? `<span class="badge badge-ok">🛡 Signed</span>` : ""}
                        </div>`,
                      )
                      .join("")}
                  </section>`
                : ""
            }
          </div>`;
      } else if (activeTab === "pipeline") {
        const stages = ["peer", "partner", "customer", "supplier", "group"];
        bodyHtml = `
          <div style="max-inline-size:1340px;inline-size:100%;margin-inline:auto;padding:1.15rem 1.3rem 2.5rem;display:flex;flex-direction:column;gap:0.9rem">
            <div class="surface-bar">
              <div class="surface-title-inline"><h1>Relationship Pipeline</h1><span class="badge">${allContacts.length} accounts</span></div>
              <button type="button" class="btn btn-primary btn-sm" data-intent="core.createContact">+ New Account</button>
            </div>
            <div class="people-pipeline-grid">
              ${stages
                .map((stg) => {
                  const list = allContacts.filter((c) => String(c.data?.type || "peer") === stg);
                  return `<section class="people-pipeline-col">
                    <div class="row-actions-cell" style="justify-content:space-between">
                      <strong style="font-size:0.78rem;text-transform:uppercase;letter-spacing:0.05em;color:var(--muted)">${esc(stg)}</strong>
                      <span class="badge">${list.length}</span>
                    </div>
                    ${
                      list.length === 0
                        ? `<span class="hint">None</span>`
                        : list
                            .map((c) => {
                              const alias = String(c.data?.alias || c.id);
                              const { bonds, arDue } = summarizeContactContext(c, state, ui);
                              return `<article class="app-dir-card" style="padding:0.7rem 0.8rem">
                                <div class="row-actions-cell" style="justify-content:space-between">
                                  <button type="button" class="record-title-btn mono" data-crm-jump-contact="${esc(c.id)}">${esc(alias)}</button>
                                  ${arDue > 0 ? `<span class="badge badge-danger">${esc(ui.formatCurrency(arDue))}</span>` : ""}
                                </div>
                                ${c.data?.email ? `<div class="activity-meta">${esc(c.data.email)}</div>` : ""}
                                ${bonds.length > 0 ? `<div class="app-dir-bonds">${bonds.slice(0, 2).map((b) => `<span class="badge">${esc(b.label)}</span>`).join("")}</div>` : ""}
                              </article>`;
                            })
                            .join("")
                    }
                  </section>`;
                })
                .join("")}
            </div>
          </div>`;
      } else {
        // 360° Master-Detail Relationship OS
        let dossierHtml = "";
        if (!selected) {
          dossierHtml = ui.renderEmptyState({
            icon: "@",
            title: "Add your first @handle or group",
            desc: "Every invoice, task, household bond, loan, tab, and conversation connects automatically to their 360° profile.",
            actionHtml: `<button type="button" class="btn btn-primary btn-sm" data-intent="core.createContact">+ Add Handle</button>`,
          });
        } else {
          const alias = String(selected.data?.alias || selected.id);
          const color = pickHandleColor(alias);
          const letter = alias.replace(/^[@#]/, "").slice(0, 1).toUpperCase() || "@";
          const { bonds, arDue, meta, stewardUnits, joinedProjects } = summarizeContactContext(selected, state, ui);

          const contactInvoices = Object.values(state.projection?.entities?.["invoicing.invoice"] || {}).filter(
            (inv) => String(inv.data?.customerId || "") === selected.id,
          );
          const contactOrders = Object.values(state.projection?.entities?.["business.order"] || {}).filter(
            (ord) => String(ord.data?.counterpartyRef || "") === selected.id,
          );
          const contactTasks = Object.values(state.projection?.entities?.["activity.task"] || {}).filter(
            (a) =>
              (String(a.data?.targetEntityId || "") === "core.contact" && String(a.data?.targetRecordId || "") === selected.id) ||
              meta.allHandlesSet.has(ui.normalizeAlias(a.data?.assigneeAlias || "", "")),
          );
          const contactLoans = Object.values(state.projection?.entities?.["friends.loan"] || {}).filter(
            (l) => String(l.data?.lenderRef || "") === selected.id || String(l.data?.borrowerRef || "") === selected.id,
          );
          const contactTabs = Object.values(state.projection?.entities?.["friends.tab"] || {}).filter(
            (t) => String(t.data?.fromContactRef || "") === selected.id || String(t.data?.toContactRef || "") === selected.id,
          );
          const dmRoomKey = `record:core.contact:${selected.id}`;
          const contactMessages = Object.values(state.projection?.entities?.["chat.message"] || {})
            .filter((m) => {
              if (String(m.data?.roomKey || "") === dmRoomKey) return true;
              if (meta.allHandlesSet.has(ui.normalizeAlias(m.data?.authorAlias || m.createdBy || "", ""))) return true;
              const bodyLower = String(m.data?.body || "").toLowerCase();
              return [...meta.allHandlesSet].some((h) => bodyLower.includes(h));
            })
            .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
          const authoredEvents = (state.events || [])
            .filter((ev) => meta.allHandlesSet.has(ui.normalizeAlias(ev.actorAlias || "", "")))
            .slice(-5)
            .reverse();
          const remoteSlug = meta.remoteCell.replace(/^@+/, "").toLowerCase();
          const contactEnvelopes = allEnvelopes.filter(
            (env) =>
              (remoteSlug && (env.fromCell === remoteSlug || env.toCell === remoteSlug)) ||
              meta.allHandlesSet.has(ui.normalizeAlias(env.fromAlias || "", "")) ||
              meta.allHandlesSet.has(ui.normalizeAlias(env.toAlias || "", "")),
          );
          const comments = selected.comments || [];

          dossierHtml = `
            <section class="people-dossier-hero">
              <div class="row-actions-cell" style="justify-content:space-between;flex-wrap:wrap;gap:0.75rem">
                <div class="row-actions-cell" style="gap:0.8rem">
                  <span class="app-dir-medallion" style="inline-size:3rem;block-size:3rem;border-radius:16px;font-size:1.15rem;background:linear-gradient(135deg, ${color}, color-mix(in srgb, ${color} 68%, #0f172a))">${esc(letter)}</span>
                  <div>
                    <div class="row-actions-cell" style="flex-wrap:wrap">
                      <h1 class="mono" style="margin:0;font-size:1.3rem">${esc(alias)}</h1>
                      <span class="badge">${esc(selected.data?.type || "peer")}</span>
                      ${ui.renderOriginCellPill ? ui.renderOriginCellPill(selected._originCell) : ""}
                      ${meta.isSelf ? `<span class="people-self-pill">You</span>` : ""}
                      ${meta.signingPubKey ? `<span class="badge badge-ok" title="${esc(meta.signingPubKey)}">🛡 Key Bound</span>` : ""}
                      ${meta.encryptionPubKey ? `<span class="badge badge-ok" title="${esc(meta.encryptionPubKey)}">🔒 E2EE Ready</span>` : ""}
                      ${meta.isOnline ? `<span class="people-live-pill"><span class="sc-handle-live-dot" aria-hidden="true"></span>Online${meta.presencePeer?.activeView ? ` · ${esc(meta.presencePeer.activeView.replace(/^entity:/, ""))}` : ""}</span>` : ""}
                    </div>
                    <div class="activity-meta">${selected.data?.email ? esc(selected.data.email) : "No email set"}${meta.remoteCell ? ` · Space ${esc(meta.remoteCell)}` : ""}${meta.priorHandles.length > 0 ? ` · Prior handles: ${esc(meta.priorHandles.join(", "))}` : ""}${selected.data?.notes ? ` · ${esc(selected.data.notes)}` : ""}</div>
                  </div>
                </div>
                <div class="row-actions-cell" style="flex-wrap:wrap">
                  <button type="button" class="btn btn-primary btn-sm" data-open-chat-room="${esc(`record:core.contact:${selected.id}`)}" data-room-label="${esc(alias)}" data-scope-kind="record" data-target-entity="core.contact" data-target-record="${esc(selected.id)}">💬 Message</button>
                  <span class="sc-copy-wrap"><button type="button" class="btn btn-secondary btn-sm" data-one-click-invite="${esc(JSON.stringify({ recipientAlias: alias, recipientRef: selected.id, closeness: String(selected.data?.closeness || "acquaintance"), roomKey: `record:core.contact:${selected.id}` }))}">✉ 1-Click Invite</button><span class="sc-copy-tip" role="status"></span></span>
                  ${!meta.isSelf ? `<span class="sc-copy-wrap"><button type="button" class="btn btn-secondary btn-sm" data-crm-mint-grant="${esc(alias)}">🎫 Signed Grant</button><span class="sc-copy-tip" role="status"></span></span>` : ""}
                  ${meta.isSelf && (!meta.signingPubKey || !meta.encryptionPubKey) ? `<button type="button" class="btn btn-secondary btn-sm" data-crm-bind-my-key="1">🛡 Bind Keys</button>` : ""}
                  ${remoteSlug ? `<button type="button" class="btn btn-secondary btn-sm" data-crm-enter-space="${esc(remoteSlug)}">↗ Enter ${esc(meta.remoteCell)}</button>` : ""}
                  ${
                    arDue > 0 && intents["invoicing.recordPayment"]
                      ? `<button type="button" class="btn btn-primary btn-sm" data-direct-intent="invoicing.recordPayment" data-direct-payload="${esc(JSON.stringify({ customerId: selected.id, amount: arDue, method: "bank", effectiveDate: today }))}" data-direct-toast="Collected ${esc(ui.formatCurrency(arDue))}">Collect ${esc(ui.formatCurrency(arDue))}</button>`
                      : ""
                  }
                  ${intents["invoicing.createInvoice"] ? `<button type="button" class="btn btn-secondary btn-sm" data-intent="invoicing.createInvoice" data-prefill="${esc(JSON.stringify({ customerId: selected.id }))}">+ Invoice</button>` : ""}
                  <button type="button" class="btn btn-secondary btn-sm" data-inspect-entity="core.contact" data-inspect-record="${esc(selected.id)}">Edit Details</button>
                </div>
              </div>

              ${
                bonds.length > 0
                  ? `<div class="app-dir-bonds">
                      ${bonds
                        .map((b) =>
                          b.inspectEntity
                            ? `<button type="button" class="app-dir-bond ${esc(b.cls)}" data-inspect-entity="${esc(b.inspectEntity)}" data-inspect-record="${esc(b.inspectRecord)}">${esc(b.label)}</button>`
                            : `<button type="button" class="app-dir-bond ${esc(b.cls)}" data-nav="${esc(b.nav)}">${esc(b.label)}</button>`,
                        )
                        .join("")}
                    </div>`
                  : ""
              }
            </section>

            <div class="people-360-grid">
              ${
                intents["activity.schedule"]
                  ? `<section class="people-360-card">
                      <div class="row-actions-cell" style="justify-content:space-between">
                        <strong style="font-size:0.8rem;text-transform:uppercase;color:var(--muted)">Follow-Ups (${contactTasks.filter((t) => t.data?.status === "planned").length})</strong>
                      </div>
                      <form id="crm-quick-task-form" class="row-actions-cell" data-contact-id="${esc(selected.id)}">
                        <input id="crm-quick-task-input" type="text" class="omnibar-select" style="flex:1 1 auto;min-inline-size:0" placeholder="Call / follow up…" aria-label="New follow-up" required>
                        <button type="submit" class="btn btn-primary btn-sm">Add</button>
                      </form>
                      ${
                        contactTasks.length === 0
                          ? `<span class="hint">No follow-ups scheduled.</span>`
                          : contactTasks
                              .slice(0, 5)
                              .map((t) => {
                                const isOpen = t.data?.status === "planned";
                                return `<div class="row-actions-cell" style="justify-content:space-between;font-size:0.82rem">
                                  <span style="${!isOpen ? "text-decoration:line-through;color:var(--muted)" : ""}">${esc(t.data?.summary || t.id)} <span class="activity-meta">· ${esc(t.data?.dueDate || "")}</span></span>
                                  ${isOpen ? `<button type="button" class="omnibar-chip" data-direct-intent="activity.complete" data-direct-payload="${esc(JSON.stringify({ activityId: t.id, scheduleNextType: "none", effectiveDate: today }))}" data-direct-toast="Completed">✓</button>` : ""}
                                </div>`;
                              })
                              .join("")
                      }
                    </section>`
                  : ""
              }

              ${
                contactInvoices.length > 0 || contactOrders.length > 0 || ents["invoicing.invoice"]
                  ? `<section class="people-360-card">
                      <strong style="font-size:0.8rem;text-transform:uppercase;color:var(--muted)">Commercial Activity</strong>
                      ${
                        contactInvoices.length === 0 && contactOrders.length === 0
                          ? `<span class="hint">No invoices or orders yet for ${esc(alias)}.</span>`
                          : `
                            ${contactInvoices
                              .slice(0, 4)
                              .map(
                                (inv) => `<div class="row-actions-cell" style="justify-content:space-between;font-size:0.82rem">
                                  <button type="button" class="record-title-btn mono" data-inspect-entity="invoicing.invoice" data-inspect-record="${esc(inv.id)}">${esc(inv.data?.invoiceNumber || inv.id)}</button>
                                  <strong class="mono">${esc(ui.formatCurrency(inv.data?.totalAmount || 0))}</strong>
                                </div>`,
                              )
                              .join("")}
                            ${contactOrders
                              .slice(0, 4)
                              .map(
                                (ord) => `<div class="row-actions-cell" style="justify-content:space-between;font-size:0.82rem">
                                  <button type="button" class="record-title-btn mono" data-inspect-entity="business.order" data-inspect-record="${esc(ord.id)}">${esc(ord.data?.orderCode || ord.id)}</button>
                                  ${ui.formatCellValue(ord.data?.status || "draft", "badge")}
                                </div>`,
                              )
                              .join("")}`
                      }
                    </section>`
                  : ""
              }

              ${
                contactLoans.length > 0 || contactTabs.length > 0
                  ? `<section class="people-360-card">
                      <strong style="font-size:0.8rem;text-transform:uppercase;color:var(--muted)">Shared Tabs &amp; Gear</strong>
                      ${contactLoans
                        .slice(0, 3)
                        .map(
                          (l) => `<div class="row-actions-cell" style="justify-content:space-between;font-size:0.82rem">
                            <button type="button" class="record-title-btn mono" data-inspect-entity="friends.loan" data-inspect-record="${esc(l.id)}">${esc(l.data?.itemAlias || l.id)}</button>
                            ${ui.formatCellValue(l.data?.status || "out", "badge")}
                          </div>`,
                        )
                        .join("")}
                      ${contactTabs
                        .slice(0, 3)
                        .map(
                          (t) => `<div class="row-actions-cell" style="justify-content:space-between;font-size:0.82rem">
                            <button type="button" class="record-title-btn mono" data-inspect-entity="friends.tab" data-inspect-record="${esc(t.id)}">${esc(t.data?.summary || t.data?.tabCode)}</button>
                            <strong class="mono">${esc(ui.formatCurrency(t.data?.amount || 0))}</strong>
                          </div>`,
                        )
                        .join("")}
                    </section>`
                  : ""
              }

              ${
                contactMessages.length > 0 || stewardUnits.length > 0 || joinedProjects.length > 0
                  ? `<section class="people-360-card">
                      <strong style="font-size:0.8rem;text-transform:uppercase;color:var(--muted)">Chat, @Mentions &amp; Stewardship</strong>
                      ${stewardUnits
                        .slice(0, 2)
                        .map(
                          (u) => `<div class="row-actions-cell" style="justify-content:space-between;font-size:0.82rem">
                            <button type="button" class="record-title-btn mono" data-inspect-entity="business.unit" data-inspect-record="${esc(u.id)}">${esc(u.data?.alias || u.id)}</button>
                            <span class="badge">steward · ${esc(u.data?.unitKind || "unit")}</span>
                          </div>`,
                        )
                        .join("")}
                      ${joinedProjects
                        .slice(0, 2)
                        .map(
                          (p) => `<div class="row-actions-cell" style="justify-content:space-between;font-size:0.82rem">
                            <button type="button" class="record-title-btn mono" data-inspect-entity="friends.project" data-inspect-record="${esc(p.id)}">${esc(p.data?.alias || p.id)}</button>
                            <span class="badge">${esc(p.data?.stage || "project")}</span>
                          </div>`,
                        )
                        .join("")}
                      ${contactMessages
                        .slice(0, 3)
                        .map(
                          (m) => `<div style="padding:0.42rem 0.58rem;border-radius:10px;background:var(--bg);font-size:0.8rem">
                            <div class="row-actions-cell" style="justify-content:space-between">
                              <span class="mono" style="font-weight:700">${esc(m.data?.roomLabel || m.data?.roomKey || "#general")}</span>
                              <button type="button" class="link-btn" style="font-size:0.74rem" data-open-chat-room="${esc(m.data?.roomKey || "#general")}" data-room-label="${esc(m.data?.roomLabel || m.data?.roomKey || "#general")}">Open →</button>
                            </div>
                            <div style="margin-block-start:0.15rem">${ui.renderTextWithEmbeds(m.data?.body || "", "app-dir-note")}</div>
                          </div>`,
                        )
                        .join("")}
                    </section>`
                  : ""
              }

              ${
                authoredEvents.length > 0
                  ? `<section class="people-360-card">
                      <strong style="font-size:0.8rem;text-transform:uppercase;color:var(--muted)">Recent Handle Footprint</strong>
                      ${authoredEvents
                        .map(
                          (ev) => `<div class="row-actions-cell" style="justify-content:space-between;font-size:0.8rem">
                            <span class="mono">${esc(ev.intentId)}${ev.actorSig ? " 🛡" : ""}</span>
                            <span class="activity-meta">#${esc(ev.seq)} · ${esc((ev.effectiveDate || ev.createdAt || "").slice(0, 10))}</span>
                          </div>`,
                        )
                        .join("")}
                    </section>`
                  : ""
              }

              <section class="people-360-card">
                <strong style="font-size:0.8rem;text-transform:uppercase;color:var(--muted)">Cross-Space Envelopes &amp; Federation</strong>
                <form id="crm-send-envelope-form" style="display:flex;flex-direction:column;gap:0.45rem" data-contact-id="${esc(selected.id)}" data-contact-alias="${esc(alias)}">
                  <div class="row-actions-cell" style="flex-wrap:wrap">
                    <input
                      id="crm-env-target-space"
                      type="text"
                      class="omnibar-select mono"
                      style="flex:1 1 130px;min-inline-size:0"
                      value="${esc(meta.remoteCell)}"
                      placeholder="Target @space (e.g. @northwind-hq)"
                      aria-label="Target space handle"
                      autocorrect="off"
                      autocapitalize="none"
                      spellcheck="false"
                      required
                    >
                    <select id="crm-env-kind" class="omnibar-select" aria-label="Envelope payload kind">
                      <option value="message">Signed Message</option>
                      <option value="contact-card">Handle &amp; Key Handshake</option>
                      ${contactOrders
                        .slice(0, 4)
                        .map(
                          (ord) =>
                            `<option value="order:${esc(ord.id)}">Order ${esc(ord.data?.orderCode || ord.id)}</option>`,
                        )
                        .join("")}
                      ${contactInvoices
                        .slice(0, 4)
                        .map(
                          (inv) =>
                            `<option value="invoice:${esc(inv.id)}">Invoice ${esc(inv.data?.invoiceNumber || inv.id)}</option>`,
                        )
                        .join("")}
                    </select>
                  </div>
                  <div class="row-actions-cell">
                    <input id="crm-env-message" type="text" class="omnibar-select" style="flex:1 1 auto;min-inline-size:0" placeholder="Note or message to send across Spaces…" aria-label="Envelope message">
                    <button type="submit" class="btn btn-primary btn-sm">📨 Send</button>
                  </div>
                </form>
                ${
                  contactEnvelopes.length === 0
                    ? `<span class="hint">Send an ECDSA-signed message, key card, order, or invoice directly into ${esc(alias)}'s Space.</span>`
                    : contactEnvelopes
                        .slice(0, 3)
                        .map(
                          (env) => `<div class="row-actions-cell" style="justify-content:space-between;font-size:0.79rem">
                            <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(env.direction === "outbound" ? `→ @${env.toCell}` : `← @${env.fromCell}`)}: ${esc(env.summary)}</span>
                            <span class="badge ${env.status === "accepted" ? "badge-ok" : ""}">${esc(env.status)}</span>
                          </div>`,
                        )
                        .join("")
                }
              </section>
            </div>

            <section class="people-360-card">
              <strong style="font-size:0.8rem;text-transform:uppercase;color:var(--muted)">Relationship Notes (${comments.length})</strong>
              ${
                intents["core.addComment"]
                  ? `<form id="crm-note-form" class="row-actions-cell" style="flex-wrap:wrap" data-contact-id="${esc(selected.id)}" data-enc-key="${esc(meta.encryptionPubKey)}">
                      <input id="crm-note-input" type="text" class="omnibar-select" style="flex:1 1 200px;min-inline-size:0" placeholder="Log a call note, @mention, or context…" aria-label="Relationship note" required>
                      ${
                        meta.encryptionPubKey || meta.isSelf
                          ? `<label class="handle-claim-check" for="crm-note-seal-e2ee"><input id="crm-note-seal-e2ee" type="checkbox"> <span>🔒 Seal E2EE</span></label>`
                          : ""
                      }
                      <button type="submit" class="btn btn-secondary btn-sm">Log Note</button>
                    </form>`
                  : ""
              }
              ${
                comments.length === 0
                  ? `<span class="hint">No notes logged on ${esc(alias)} yet.</span>`
                  : comments
                      .slice()
                      .reverse()
                      .map(
                        (c) => `<div style="padding:0.5rem 0.7rem;border-radius:11px;background:var(--bg);font-size:0.84rem">
                          <div class="row-actions-cell" style="justify-content:space-between">
                            ${ui.renderHandleChip(c.authorAlias || "@peer")}
                            <span class="activity-meta">${esc((c.createdAt || "").slice(0, 10))}</span>
                          </div>
                          <div style="margin-block-start:0.2rem">${ui.renderTextWithEmbeds(c.body || "", "app-dir-note")}</div>
                        </div>`,
                      )
                      .join("")
              }
            </section>`;
        }

        bodyHtml = `
          <div class="people-crm-master-detail">
            <aside class="people-crm-roster" aria-label="Contacts list">
              <form id="crm-inline-add-contact" class="row-actions-cell">
                <input id="crm-new-handle" type="text" class="omnibar-select mono" style="flex:1 1 auto;min-inline-size:0" placeholder="+ @handle" aria-label="New handle" autocorrect="off" autocapitalize="none" spellcheck="false" required>
                <button type="submit" class="btn btn-primary btn-sm">Add</button>
              </form>
              <input id="crm-roster-search" type="search" class="omnibar-select" value="${esc(activeDirSearch)}" placeholder="Search people…" aria-label="Search people">
              <div class="row-actions-cell" style="flex-wrap:wrap">
                ${["all", "peer", "customer", "partner", "group"]
                  .map(
                    (t) => `<button type="button" class="omnibar-chip${activeDirTypeFilter === t ? " active" : ""}" data-crm-type="${t}" aria-pressed="${activeDirTypeFilter === t}">${t === "all" ? "All" : t}</button>`,
                  )
                  .join("")}
              </div>
              ${
                discoveredHandles.length > 0 && intents["core.createContact"]
                  ? `<div class="people-discovered-box">
                      <span class="activity-meta" style="font-size:0.72rem"><strong>Unclaimed @handles (${discoveredHandles.length})</strong> — click to add to CRM:</span>
                      <div class="people-discovered-chips">
                        ${discoveredHandles
                          .slice(0, 7)
                          .map(
                            (d) =>
                              `<button type="button" class="omnibar-chip mono" data-handle-jump="${esc(d.alias)}" data-handle-shell="1">${d.isOnline ? '<span class="sc-handle-live-dot" aria-hidden="true"></span>' : ""}+ ${esc(d.alias)}${d.isSelf ? " · you" : ""}</button>`,
                          )
                          .join("")}
                      </div>
                    </div>`
                  : ""
              }
              <div style="display:flex;flex-direction:column;gap:0.18rem">
                ${filteredRoster
                  .map((c) => {
                    const alias = String(c.data?.alias || c.id);
                    const color = pickHandleColor(alias);
                    const letter = alias.replace(/^[@#]/, "").slice(0, 1).toUpperCase() || "@";
                    const isCur = selected?.id === c.id;
                    const rMeta = getContactHandleMeta(c, state, ui);
                    return `<button type="button" class="people-roster-item" data-crm-select="${esc(c.id)}" aria-current="${isCur ? "true" : "false"}">
                      <span class="row-actions-cell" style="min-inline-size:0;gap:0.45rem">
                        <span class="app-dir-widget-dot" style="background:${color};inline-size:1.65rem;block-size:1.65rem;font-size:0.72rem">${esc(letter)}</span>
                        <span class="mono" style="font-size:0.84rem;font-weight:650;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(alias)}</span>
                        ${rMeta.isSelf ? `<span class="people-self-pill">You</span>` : ""}
                        ${rMeta.isOnline ? `<span class="sc-handle-live-dot" role="img" aria-label="Online"></span>` : ""}
                      </span>
                      <span class="activity-meta" style="font-size:0.7rem">${esc(c.data?.type || "peer")}</span>
                    </button>`;
                  })
                  .join("")}
              </div>
            </aside>
            <div class="people-crm-dossier">
              ${dossierHtml}
            </div>
          </div>`;
      }

      return `
        <div class="people-crm-shell has-bottom-nav" data-crm-mount="${esc(mountView)}">
          <header class="shell-subbar">
            <nav class="shell-pill-nav row-actions-cell" style="flex-wrap:wrap" aria-label="CRM navigation">
              <button type="button" class="filter-pill" data-shell-tab="home"${activeTab === "home" ? ' aria-current="page"' : ""}>360° Profiles (${allContacts.length})</button>
              <button type="button" class="filter-pill" data-shell-tab="pipeline"${activeTab === "pipeline" ? ' aria-current="page"' : ""}>Pipeline</button>
              <button type="button" class="filter-pill" data-shell-tab="directory"${activeTab === "directory" ? ' aria-current="page"' : ""}>Directory Grid</button>
              <button type="button" class="filter-pill" data-shell-tab="envelopes"${activeTab === "envelopes" ? ' aria-current="page"' : ""}>Envelopes${pendingInboundEnvelopes.length > 0 ? ` (${pendingInboundEnvelopes.length})` : ""}</button>
            </nav>
            <div class="row-actions-cell">
              <button type="button" class="btn btn-secondary btn-sm" data-intent="core.createContact">+ Handle</button>
            </div>
          </header>

          ${bodyHtml}

          <nav class="shell-bottom-nav" aria-label="CRM mobile navigation">
            <button type="button" data-shell-tab="home"${activeTab === "home" ? ' aria-current="page"' : ""}><span>360°</span></button>
            <button type="button" data-shell-tab="pipeline"${activeTab === "pipeline" ? ' aria-current="page"' : ""}><span>Pipeline</span></button>
            <button type="button" data-shell-tab="directory"${activeTab === "directory" ? ' aria-current="page"' : ""}><span>Directory</span></button>
            <button type="button" data-shell-tab="envelopes"${activeTab === "envelopes" ? ' aria-current="page"' : ""}><span>Envelopes${pendingInboundEnvelopes.length > 0 ? ` (${pendingInboundEnvelopes.length})` : ""}</span></button>
          </nav>
        </div>`;
    },
    mount(root, state) {
      const mv = root.querySelector(".people-crm-shell")?.dataset?.crmMount || "";
      if (mv) {
        ui.mountSurface?.(root.querySelector("#people-crm-mount"), mv);
        return;
      }

      root.querySelectorAll("[data-crm-select]").forEach((btn) => {
        btn.addEventListener("click", () => {
          selectedCrmContactId = btn.dataset.crmSelect || "";
          ui.setFocus?.({ contactId: selectedCrmContactId, entityId: "core.contact", recordId: selectedCrmContactId });
          ui.renderView();
        });
      });

      root.querySelectorAll("[data-crm-jump-contact]").forEach((btn) => {
        btn.addEventListener("click", () => {
          selectedCrmContactId = btn.dataset.crmJumpContact || "";
          ui.setFocus?.({ contactId: selectedCrmContactId, entityId: "core.contact", recordId: selectedCrmContactId });
          ui.setShellTab?.("home", "people");
        });
      });

      root.querySelectorAll("[data-crm-type]").forEach((btn) => {
        btn.addEventListener("click", () => {
          activeDirTypeFilter = btn.dataset.crmType || "all";
          ui.renderView();
        });
      });

      const searchEl = root.querySelector("#crm-roster-search");
      searchEl?.addEventListener("input", () => {
        activeDirSearch = searchEl.value;
        const pos = searchEl.selectionStart;
        ui.renderView();
        const next = document.getElementById("crm-roster-search");
        if (next) {
          next.focus();
          if (typeof pos === "number") next.setSelectionRange(pos, pos);
        }
      });

      const addForm = root.querySelector("#crm-inline-add-contact");
      addForm?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const raw = (root.querySelector("#crm-new-handle")?.value || "").trim();
        if (!raw) return;
        const alias = raw.startsWith("@") || raw.startsWith("#") ? raw : `@${raw.toLowerCase().replace(/\s+/g, "-")}`;
        try {
          const res = await ui.dispatchIntent("core.createContact", { alias, type: "peer" });
          if (res?.event?.id) selectedCrmContactId = res.event.id;
          ui.toast(`Added ${alias}.`, "success");
        } catch (err) {
          ui.toast(err.message);
        }
      });

      const taskForm = root.querySelector("#crm-quick-task-form");
      taskForm?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const cid = taskForm.dataset.contactId;
        const summary = (root.querySelector("#crm-quick-task-input")?.value || "").trim();
        if (!cid || !summary) return;
        try {
          await ui.dispatchIntent("activity.schedule", {
            summary,
            activityType: "call",
            priority: "normal",
            dueDate: ui.todayIso(),
            assigneeAlias: state.alias,
            targetEntityId: "core.contact",
            targetRecordId: cid,
            effectiveDate: ui.todayIso(),
          });
          ui.toast("Scheduled follow-up.", "success");
        } catch (err) {
          ui.toast(err.message);
        }
      });

      const noteForm = root.querySelector("#crm-note-form");
      noteForm?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const cid = noteForm.dataset.contactId;
        const rawBody = (root.querySelector("#crm-note-input")?.value || "").trim();
        if (!cid || !rawBody) return;
        const shouldSeal = Boolean(root.querySelector("#crm-note-seal-e2ee")?.checked);
        try {
          const peerEncKey = noteForm.dataset.encKey || "";
          const body = shouldSeal
            ? await ui.sealTextForRecipients(rawBody, peerEncKey ? [peerEncKey] : [])
            : rawBody;
          await ui.dispatchIntent("core.addComment", {
            targetEntityId: "core.contact",
            targetRecordId: cid,
            body,
          });
          ui.toast(shouldSeal ? "Logged E2EE sealed note." : "Logged relationship note.", "success");
        } catch (err) {
          ui.toast(err.message);
        }
      });

      root.querySelectorAll("[data-crm-mint-grant]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const sub = btn.dataset.crmMintGrant;
          if (!sub) return;
          btn.disabled = true;
          try {
            const { url } = await ui.mintCapabilityGrant({ sub, scopes: ["write"], expDays: 30 });
            await ui.copyTextWithFeedback(url, btn, "Grant copied");
            ui.toast(`Copied 30-day ECDSA-signed capability grant link for ${sub}!`, "success");
          } catch (err) {
            ui.toast(err.message, "error");
          } finally {
            btn.disabled = false;
          }
        });
      });

      root.querySelector("[data-crm-bind-my-key]")?.addEventListener("click", async (e) => {
        const btn = e.currentTarget;
        btn.disabled = true;
        try {
          await ui.bindMySigningKey();
        } catch (err) {
          ui.toast(err.message, "error");
          btn.disabled = false;
        }
      });

      root.querySelectorAll("[data-crm-enter-space]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const slug = btn.dataset.crmEnterSpace;
          if (slug) ui.switchWorkspace(slug);
        });
      });

      root.querySelectorAll("[data-crm-resolve-env]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const envId = btn.dataset.crmResolveEnv;
          const action = btn.dataset.crmResolveAction || "accept";
          if (!envId) return;
          btn.disabled = true;
          try {
            await ui.resolveEnvelope(envId, action);
            ui.toast(
              action === "accept" ? "Accepted Envelope into Space!" : "Declined Envelope.",
              action === "accept" ? "success" : "info",
            );
          } catch (err) {
            ui.toast(err.message, "error");
            btn.disabled = false;
          }
        });
      });

      const envForm = root.querySelector("#crm-send-envelope-form");
      envForm?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const contactId = envForm.dataset.contactId || "";
        const toAlias = envForm.dataset.contactAlias || "";
        const rawSpace = (root.querySelector("#crm-env-target-space")?.value || "").trim();
        const kindRaw = root.querySelector("#crm-env-kind")?.value || "message";
        const message = (root.querySelector("#crm-env-message")?.value || "").trim();
        if (!rawSpace) return;

        let kind = kindRaw;
        let sourceEntityId = "";
        let sourceRecordId = "";
        if (kindRaw.startsWith("order:")) {
          kind = "order";
          sourceEntityId = "business.order";
          sourceRecordId = kindRaw.slice("order:".length);
        } else if (kindRaw.startsWith("invoice:")) {
          kind = "invoice";
          sourceEntityId = "invoicing.invoice";
          sourceRecordId = kindRaw.slice("invoice:".length);
        }

        const submitBtn = envForm.querySelector('button[type="submit"]');
        if (submitBtn) submitBtn.disabled = true;
        try {
          const contactRec = state.projection?.entities?.["core.contact"]?.[contactId];
          const normalizedTarget = `@${rawSpace.replace(/^@+/, "").toLowerCase()}`;
          if (
            contactRec &&
            state.schema?.intents?.["core.updateContact"] &&
            String(contactRec.data?.remoteCell || "") !== normalizedTarget
          ) {
            try {
              await ui.dispatchIntent("core.updateContact", {
                contactId,
                alias: String(contactRec.data?.alias || toAlias),
                type: String(contactRec.data?.type || "partner"),
                ...(contactRec.data?.email ? { email: String(contactRec.data.email) } : {}),
                ...(contactRec.data?.notes ? { notes: String(contactRec.data.notes) } : {}),
                ...(contactRec.data?.signingPubKey ? { signingPubKey: String(contactRec.data.signingPubKey) } : {}),
                remoteCell: normalizedTarget,
              });
            } catch { /* ignore if read-only */ }
          }
          await ui.sendEnvelope({
            toCell: rawSpace,
            toAlias,
            kind,
            message,
            ...(sourceEntityId ? { sourceEntityId, sourceRecordId } : {}),
          });
          ui.toast(`Delivered signed ${kind} Envelope to ${normalizedTarget}!`, "success");
        } catch (err) {
          ui.toast(err.message, "error");
        } finally {
          if (submitBtn) submitBtn.disabled = false;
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
  registerCoreDirectoryUI(scope);
}

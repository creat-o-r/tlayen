// Family Circles — Concentric Kinship Orbit Map & Shared Care Hearth
// Spatial circle rings, SVG trust arcs, 1-click peer vouching, and 1-click care contribution pills.

/** @type {any} */
let _scopedUi = null;
function getUI() {
  return _scopedUi;
}

const FAMILY_CSS = `
.app-family-shell {
  display: flex;
  flex-direction: column;
  gap: 0.95rem;
}
.app-family-stage {
  display: grid;
  grid-template-columns: minmax(0, 1.5fr) minmax(260px, 0.75fr);
  gap: 1rem;
  align-items: start;
}
@media (max-width: 940px) {
  .app-family-stage {
    grid-template-columns: minmax(0, 1fr);
  }
}
@supports (container-type: inline-size) {
  @container (max-width: 780px) {
    .app-family-stage {
      grid-template-columns: minmax(0, 1fr);
    }
  }
}
.app-family-orbits {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}
.app-family-orbit-band {
  border: 1px solid color-mix(in srgb, #d97706 24%, var(--border));
  border-radius: 20px;
  padding: 0.85rem 1rem;
  background: radial-gradient(circle at top left, color-mix(in srgb, #d97706 8%, var(--surface)), var(--surface));
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
.app-family-orbit-band.tier-extended {
  border-color: color-mix(in srgb, #0d9488 24%, var(--border));
  background: radial-gradient(circle at top left, color-mix(in srgb, #0d9488 6%, var(--surface)), var(--surface));
}
.app-family-orbit-band.tier-village {
  border-style: dashed;
  background: color-mix(in srgb, var(--surface) 88%, var(--bg));
}
.app-family-orbit-label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 0.73rem;
  font-weight: 750;
  text-transform: uppercase;
  letter-spacing: 0.07em;
  color: var(--muted);
}
.app-family-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 275px), 1fr));
  gap: 0.8rem;
}
.app-family-card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 16px;
  padding: 0.95rem 1.05rem;
  display: flex;
  flex-direction: column;
  gap: 0.7rem;
  box-shadow: var(--shadow-sm);
}
.app-family-card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}
.app-family-title-wrap {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  min-inline-size: 0;
}
.app-family-title-wrap h2 {
  margin: 0;
  font-size: 1.02rem;
}
.app-family-ring {
  position: relative;
  inline-size: 3.1rem;
  block-size: 3.1rem;
  flex-shrink: 0;
  display: grid;
  place-items: center;
}
.app-family-ring svg {
  inline-size: 100%;
  block-size: 100%;
  transform: rotate(-90deg);
}
.app-family-ring-val {
  position: absolute;
  font-size: 0.76rem;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  color: var(--text);
}
.app-family-members {
  display: flex;
  flex-wrap: wrap;
  gap: 0.32rem;
}
.app-family-member-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  border: 1px solid var(--border);
  border-radius: 999px;
  padding: 0.16rem 0.54rem 0.16rem 0.22rem;
  background: var(--bg);
  color: var(--text);
  font: inherit;
  font-size: 0.76rem;
  font-weight: 550;
  cursor: pointer;
}
.app-family-member-chip:hover {
  border-color: #d97706;
}
.app-family-member-dot {
  inline-size: 1.2rem;
  block-size: 1.2rem;
  border-radius: 50%;
  background: linear-gradient(135deg, #d97706, #f59e0b);
  color: #fff;
  display: grid;
  place-items: center;
  font-size: 0.6rem;
  font-weight: 700;
}
.app-family-card-foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.4rem;
  padding-block-start: 0.55rem;
  border-block-start: 1px dashed var(--border);
}
.app-family-hearth {
  border: 1px solid color-mix(in srgb, #d97706 28%, var(--border));
  border-radius: 18px;
  padding: 0.9rem 1rem;
  background: linear-gradient(180deg, color-mix(in srgb, #d97706 7%, var(--surface)), var(--surface));
  display: flex;
  flex-direction: column;
  gap: 0.7rem;
}
.app-family-care-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.5rem 0.65rem;
  border-radius: 11px;
  border: 1px solid var(--border);
  background: var(--surface);
}
.family-pulse-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 175px), 1fr));
  gap: 0.7rem;
}
.family-pulse-card {
  background: var(--surface);
  border: 1px solid color-mix(in srgb, #d97706 20%, var(--border));
  border-radius: 16px;
  padding: 0.78rem 0.95rem;
  display: flex;
  flex-direction: column;
  gap: 0.18rem;
  text-align: start;
  color: var(--text);
  font: inherit;
  cursor: pointer;
}
.family-pulse-card:hover {
  border-color: #d97706;
}
.family-pulse-label {
  font-size: 0.7rem;
  font-weight: 750;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--muted);
}
.family-pulse-val {
  font-size: 1.25rem;
  font-weight: 850;
  font-variant-numeric: tabular-nums;
}
.family-fridge-stack {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}
`;

function renderTrustRing(score) {
  const pct = Math.max(0, Math.min(100, (Number(score || 0) / 25) * 100));
  const r = 20;
  const circ = 2 * Math.PI * r;
  const dash = (pct / 100) * circ;
  return `<div class="app-family-ring" title="Trust score: ${score}">
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <circle cx="24" cy="24" r="${r}" fill="none" stroke="var(--border)" stroke-width="4.5"></circle>
      <circle cx="24" cy="24" r="${r}" fill="none" stroke="#d97706" stroke-width="4.5" stroke-linecap="round" stroke-dasharray="${dash.toFixed(1)} ${circ.toFixed(1)}"></circle>
    </svg>
    <span class="app-family-ring-val">${score}</span>
  </div>`;
}

function getHouseholdMeta(state, hhId) {
  const contacts = Object.values(state?.projection?.entities?.["core.contact"] || {});
  const members = contacts.filter((c) => String(c.data?.householdRef || "") === hhId);
  const trustRow = (state?.projection?.registers?.["family.trustLedger"] || []).find(
    (r) => String(r.groupKey || r.values?.householdId || "") === hhId,
  );
  const careRow = (state?.projection?.registers?.["family.careLedger"] || []).find(
    (r) => String(r.groupKey || r.values?.householdId || "") === hhId,
  );
  const tradeRow = (state?.projection?.registers?.["barter.tradeLedger"] || []).find(
    (r) => String(r.groupKey || r.values?.householdId || "") === hhId,
  );
  const vouches = Number(trustRow?.values?.vouchesReceived ?? trustRow?.values?.vouches ?? 0);
  const trustScore = Number(trustRow?.values?.trustScore ?? vouches);
  const careHours = Number(careRow?.values?.careHours ?? 0);
  const netCredits = tradeRow ? Number(tradeRow.values?.netCredits ?? 0) : null;
  return { members, trustScore, vouches, careHours, netCredits };
}

function renderHouseholdCardHtml(ui, state, hh, allHouseholds) {
  const esc = ui.escapeHtml;
  const today = ui.todayIso();
  const meta = getHouseholdMeta(state, hh.id);
  const peerHousehold = allHouseholds.find((other) => other.id !== hh.id);
  const directVouchPayload = peerHousehold
    ? esc(
        JSON.stringify({
          fromHouseholdId: peerHousehold.id,
          toHouseholdId: hh.id,
          weight: 5,
          reason: "Kinship endorsement",
          effectiveDate: today,
        }),
      )
    : "";

  return `<article class="app-family-card">
    <div class="app-family-card-top">
      <div class="app-family-title-wrap">
        <h2><button type="button" class="record-title-btn mono" data-inspect-entity="family.household" data-inspect-record="${esc(hh.id)}">${esc(hh.data?.alias || hh.id)}</button></h2>
        <div class="row-actions-cell" style="flex-wrap:wrap">
          <span class="badge">${esc(hh.data?.circle || "circle")}</span>
          ${meta.careHours > 0 ? `<span class="badge badge-ok">${ui.formatNumber(meta.careHours)}h care</span>` : ""}
          ${meta.netCredits !== null ? `<span class="badge mono">${meta.netCredits >= 0 ? "+" : ""}${ui.formatNumber(meta.netCredits)} cr</span>` : ""}
        </div>
      </div>
      ${renderTrustRing(meta.trustScore)}
    </div>

    <div class="app-family-members">
      ${
        meta.members.length === 0
          ? `<span class="hint">No linked kin yet</span>`
          : meta.members
              .map((m) => {
                const alias = String(m.data?.alias || m.id);
                return `<button type="button" class="app-family-member-chip" data-inspect-entity="core.contact" data-inspect-record="${esc(m.id)}">
                  <span class="app-family-member-dot">${esc(alias.replace(/^@/, "").slice(0, 1).toUpperCase())}</span>
                  <span>${esc(alias)}</span>
                </button>`;
              })
              .join("")
      }
    </div>

    <div class="app-family-card-foot">
      ${
        state.schema?.intents?.["family.logCare"]
          ? `<div class="micro-stepper" role="group" aria-label="1-click log care hours">
              <button type="button" class="micro-step-btn is-pos" data-direct-intent="family.logCare" data-direct-payload="${esc(JSON.stringify({ householdId: hh.id, careKind: "meals", hours: 1, effectiveDate: today }))}" data-direct-toast="+1h meals logged for ${esc(hh.data?.alias || hh.id)}" title="Log 1h shared meals">+1h Meal</button>
              <button type="button" class="micro-step-btn is-pos" data-direct-intent="family.logCare" data-direct-payload="${esc(JSON.stringify({ householdId: hh.id, careKind: "childcare", hours: 2, effectiveDate: today }))}" data-direct-toast="+2h care logged for ${esc(hh.data?.alias || hh.id)}" title="Log 2h childcare / kin care">+2h Care</button>
            </div>`
          : `<span class="activity-meta">${meta.vouches} vouch${meta.vouches === 1 ? "" : "es"}</span>`
      }
      <div class="row-actions-cell">
        ${
          peerHousehold && state.schema?.intents?.["family.recordVouch"]
            ? `<button type="button" class="btn btn-primary btn-sm" data-direct-intent="family.recordVouch" data-direct-payload="${directVouchPayload}" data-direct-toast="Vouched +5 for ${esc(hh.data?.alias || hh.id)}">♥ Vouch</button>`
            : state.schema?.intents?.["family.recordVouch"]
              ? `<button type="button" class="btn btn-secondary btn-sm" data-intent="family.recordVouch" data-prefill="${esc(JSON.stringify({ toHouseholdId: hh.id }))}">Vouch…</button>`
              : ""
        }
        ${state.schema?.intents?.["family.linkMember"] ? `<button type="button" class="widget-ctrl-btn" data-intent="family.linkMember" data-prefill="${esc(JSON.stringify({ householdId: hh.id }))}" title="Link member">+Kin</button>` : ""}
      </div>
    </div>
  </article>`;
}

export function registerFamilyUI() {
  const ui = getUI();
  if (!ui) return;

  ui.injectStyle?.("family", FAMILY_CSS);
  ui.registerAppSurface?.("family", { canvasMode: "wide", accent: "#d97706", accentDark: "#fbbf24" });

  // Live Home Canvas Widget: Kinship & Care Hearth
  ui.registerCanvasWidget?.("family-orbit", {
    title: "Kinship & Care Hearth",
    accent: "#d97706",
    span: "normal",
    order: 32,
    focusView: "entity:family.household",
    appliesTo: (st) => Boolean(st?.schema?.entities?.["family.household"]),
    render(state) {
      const esc = ui.escapeHtml;
      const today = ui.todayIso();
      const households = Object.values(state.projection?.entities?.["family.household"] || {});
      if (households.length === 0) {
        return `<p class="page-desc" style="margin:0">Create your first household to map kinship orbits and shared care.</p>`;
      }
      return `<div style="display:flex;flex-direction:column;gap:0.48rem">
        ${households
          .slice(0, 4)
          .map((hh) => {
            const meta = getHouseholdMeta(state, hh.id);
            const peer = households.find((o) => o.id !== hh.id);
            return `<div class="app-family-care-row">
              <div class="row-actions-cell" style="flex-wrap:wrap">
                <button type="button" class="record-title-btn mono" data-inspect-entity="family.household" data-inspect-record="${esc(hh.id)}">${esc(hh.data?.alias || hh.id)}</button>
                <span class="badge">${meta.members.length} kin</span>
                <span class="badge badge-warn">Trust ${meta.trustScore}</span>
              </div>
              <div class="row-actions-cell">
                ${state.schema?.intents?.["family.logCare"] ? `<button type="button" class="omnibar-chip" data-direct-intent="family.logCare" data-direct-payload="${esc(JSON.stringify({ householdId: hh.id, careKind: "meals", hours: 1, effectiveDate: today }))}" data-direct-toast="+1h care logged">+1h Care</button>` : ""}
                ${peer && state.schema?.intents?.["family.recordVouch"] ? `<button type="button" class="omnibar-chip" data-direct-intent="family.recordVouch" data-direct-payload="${esc(JSON.stringify({ fromHouseholdId: peer.id, toHouseholdId: hh.id, weight: 5, effectiveDate: today }))}" data-direct-toast="Vouched for ${esc(hh.data?.alias || hh.id)}">♥ Vouch</button>` : ""}
              </div>
            </div>`;
          })
          .join("")}
      </div>`;
    },
  });

  ui.registerEntityColumns?.("family.household", "family-summary", (state) => [
    { key: "_members", label: "Members", format: "number", getValue: (rec) => getHouseholdMeta(state, rec.id).members.length },
    { key: "_trustScore", label: "Trust", format: "number", getValue: (rec) => getHouseholdMeta(state, rec.id).trustScore },
  ]);

  ui.registerRecordActions?.("family.household", "family-hh-actions", (rec, state) => {
    const out = [];
    if (state?.schema?.intents?.["family.recordVouch"]) {
      out.push({ label: "Vouch", intentId: "family.recordVouch", prefill: { toHouseholdId: rec.id }, primary: true });
    }
    if (state?.schema?.intents?.["family.logCare"]) {
      out.push({ label: "Log Care", intentId: "family.logCare", prefill: { householdId: rec.id } });
    }
    if (state?.schema?.intents?.["family.linkMember"]) {
      out.push({ label: "+ Member", intentId: "family.linkMember", prefill: { householdId: rec.id } });
    }
    return out;
  });

  ui.registerRecordActions?.("core.contact", "family-contact-actions", (rec, state) => {
    if (!state?.schema?.entities?.["family.household"] || !state?.schema?.intents?.["family.linkMember"]) return [];
    if (rec.data?.householdRef) return [];
    return [{ label: "Link Household", intentId: "family.linkMember", prefill: { contactId: rec.id } }];
  });

  ui.registerInspectorRenderer?.("family.household", (rec, _def, state) => {
    const esc = ui.escapeHtml;
    const meta = getHouseholdMeta(state, rec.id);
    return `<div class="app-family-card" style="box-shadow:none">
      <div class="app-family-card-top">
        <div class="app-family-title-wrap">
          <span style="font-size:0.7rem;font-weight:750;text-transform:uppercase;color:var(--muted)">Kinship &amp; Trust Arc</span>
          <div class="row-actions-cell">
            <span class="badge">${meta.vouches} vouch${meta.vouches === 1 ? "" : "es"}</span>
            <span class="badge">${ui.formatNumber(meta.careHours)}h care</span>
            ${meta.netCredits !== null ? `<span class="badge mono">${meta.netCredits >= 0 ? "+" : ""}${ui.formatNumber(meta.netCredits)} cr</span>` : ""}
          </div>
        </div>
        ${renderTrustRing(meta.trustScore)}
      </div>
      ${
        meta.members.length > 0
          ? `<div class="app-family-members">
              ${meta.members
                .map((m) => {
                  const alias = String(m.data?.alias || m.id);
                  return `<button type="button" class="app-family-member-chip" data-drawer-jump-entity="core.contact" data-drawer-jump-record="${esc(m.id)}">
                    <span class="app-family-member-dot">${esc(alias.replace(/^@/, "").slice(0, 1).toUpperCase())}</span>
                    <span>${esc(alias)}</span>
                  </button>`;
                })
                .join("")}
            </div>`
          : `<span class="hint">No members linked yet.</span>`
      }
    </div>`;
  });

  ui.registerSlot("family-atlas", {
    label: "Households",
    appliesTo: (def) => def.id === "family.household",
    render(_entityId, ctx) {
      const state = ui.getState();
      const esc = ui.escapeHtml;
      const today = ui.todayIso();
      const households = [...ctx.records];
      const contacts = Object.values(state.projection?.entities?.["core.contact"] || {});
      const unlinked = contacts.filter((c) => !c.data?.householdRef);
      const careRows = state.projection?.registers?.["family.careLedger"] || [];
      const totalCareHours = careRows.reduce((s, r) => s + Number(r.values?.careHours || 0), 0);

      const innerRing = households.filter((h) => h.data?.circle === "inner-family");
      const extendedRing = households.filter((h) => ["extended-kin", "chosen-kin"].includes(String(h.data?.circle || "")));
      const villageRing = households.filter(
        (h) => !innerRing.includes(h) && !extendedRing.includes(h),
      );

      const bands = [
        { key: "inner", cls: "tier-inner", label: "Inner Family", list: innerRing },
        { key: "extended", cls: "tier-extended", label: "Extended Family", list: extendedRing },
        { key: "village", cls: "tier-village", label: "Neighbors & Circle", list: villageRing },
      ].filter((b) => b.list.length > 0);

      return `
        <div class="app-family-shell">
          <div class="surface-bar">
            <div class="surface-title-inline">
              <h1>Family &amp; Households</h1>
              <span class="badge badge-warn">${households.length} households${totalCareHours > 0 ? ` · ${ui.formatNumber(totalCareHours)}h care` : ""}</span>
            </div>
          </div>

          ${
            state.schema?.intents?.["family.createHousehold"]
              ? `<form id="family-inline-hh-form" class="inline-create-strip" aria-label="Quick create household">
                  <input id="fam-q-alias" type="text" class="mono" placeholder="#household" aria-label="Household handle" required>
                  <select id="fam-q-circle" aria-label="Circle tier">
                    <option value="inner-family">inner-family</option>
                    <option value="extended-kin">extended-kin</option>
                    <option value="chosen-kin">chosen-kin</option>
                    <option value="trusted-neighbors">trusted-neighbors</option>
                    <option value="village-circle">village-circle</option>
                  </select>
                  <input id="fam-q-steward" type="text" class="mono" value="${esc(state.alias)}" placeholder="@steward" aria-label="Steward handle" required style="flex:0 1 8.5rem">
                  <button type="submit" class="btn btn-primary btn-sm">Add Household</button>
                </form>`
              : ""
          }

          ${
            households.length === 0
              ? ui.renderEmptyState({
                  icon: "⌂",
                  title: "No households yet",
                  desc: "Add a household above to organize family members and shared care.",
                })
              : `<div class="app-family-stage">
                  <div class="app-family-orbits">
                    ${bands
                      .map(
                        (band) => `<section class="app-family-orbit-band ${band.cls}">
                          <div class="app-family-orbit-label">
                            <span>${esc(band.label)}</span>
                            <span>${band.list.length}</span>
                          </div>
                          <div class="app-family-grid">
                            ${band.list.map((hh) => renderHouseholdCardHtml(ui, state, hh, households)).join("")}
                          </div>
                        </section>`,
                      )
                      .join("")}
                  </div>

                  <aside class="app-family-hearth" aria-label="Shared Care">
                    <div class="app-family-orbit-label">
                      <span>Shared Care</span>
                    </div>
                    ${
                      careRows.length === 0
                        ? `<p class="hint" style="margin:0">Tap +1h Meal or +2h Care on any household card to log shared care.</p>`
                        : careRows
                            .map((r) => {
                              const v = r.values || {};
                              const hid = String(v.householdId || r.groupKey || "");
                              return `<div class="app-family-care-row">
                                <div>
                                  <button type="button" class="record-title-btn mono" data-inspect-entity="family.household" data-inspect-record="${esc(hid)}">${esc(v.householdAlias || hid)}</button>
                                  <div class="activity-meta">${ui.formatNumber(v.entries || 0)} entries${v.poolContributed ? ` · ${ui.formatCurrency(v.poolContributed)} pool` : ""}</div>
                                </div>
                                <strong class="mono">${ui.formatNumber(v.careHours || 0)}h</strong>
                              </div>`;
                            })
                            .join("")
                    }

                    ${
                      unlinked.length > 0 && households.length > 0 && state.schema?.intents?.["family.linkMember"]
                        ? `<div style="padding-block-start:0.55rem;border-block-start:1px dashed var(--border);display:flex;flex-direction:column;gap:0.45rem">
                            <span class="app-family-orbit-label">Unlinked Contacts (${unlinked.length})</span>
                            <div class="app-family-members">
                              ${unlinked
                                .map((c) => {
                                  const directLink = esc(
                                    JSON.stringify({
                                      contactId: c.id,
                                      householdId: households[0].id,
                                      kinRole: "member",
                                      effectiveDate: today,
                                    }),
                                  );
                                  return `<button type="button" class="app-family-member-chip" data-direct-intent="family.linkMember" data-direct-payload="${directLink}" data-direct-toast="Linked ${esc(c.data?.alias || c.id)} to ${esc(households[0].data?.alias || "household")}" title="Link to ${esc(households[0].data?.alias || "household")}">
                                    <span>${esc(c.data?.alias || c.id)}</span>
                                    <span class="badge">+ ${esc(households[0].data?.alias || "Link")}</span>
                                  </button>`;
                                })
                                .join("")}
                            </div>
                          </div>`
                        : ""
                    }
                  </aside>
                </div>`
          }
        </div>`;
    },
    mount(root) {
      const form = root.querySelector("#family-inline-hh-form");
      form?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const raw = (root.querySelector("#fam-q-alias")?.value || "").trim();
        if (!raw) return;
        const alias = raw.startsWith("#") ? raw : `#${raw.toLowerCase().replace(/\s+/g, "-")}`;
        const circle = root.querySelector("#fam-q-circle")?.value || "inner-family";
        const rawSteward = (root.querySelector("#fam-q-steward")?.value || "@steward").trim();
        const stewardAlias = rawSteward.startsWith("@") ? rawSteward : `@${rawSteward}`;
        const btn = form.querySelector('button[type="submit"]');
        if (btn) btn.disabled = true;
        try {
          await ui.dispatchIntent("family.createHousehold", {
            alias,
            circle,
            stewardAlias,
          });
          ui.toast(`Created household ${alias}.`, "success");
        } catch (err) {
          ui.toast(err.message);
          if (btn) btn.disabled = false;
        }
      });
    },
  });

  ui.registerViewOverride?.("family.household", "family-atlas");

  ui.registerInboxProvider("family", (state, push) => {
    const schemaEntities = state.schema?.entities || {};
    const intents = state.schema?.intents || {};
    const entities = state.projection?.entities || {};
    if (schemaEntities["family.household"] && intents["family.linkMember"]) {
      for (const contact of Object.values(entities["core.contact"] || {})) {
        if (!contact.data?.householdRef) {
          push({
            id: `contact:unlinked:${contact.id}`,
            key: `contact:unlinked:${contact.id}:none`,
            priority: "review",
            score: 52,
            entityId: "core.contact",
            recordId: contact.id,
            entityLabel: "Kinship",
            title: `Assign household: ${contact.data?.alias || contact.id}`,
            reason: "Directory handle isn't linked to any kinship ring yet.",
            meta: contact.data?.type || "account",
            primaryAction: { label: "Link Kin", intentId: "family.linkMember", prefill: { contactId: contact.id } },
            secondaryNav: "entity:family.household",
          });
        }
      }
    }
  });

  // =========================================================================
  // WHOLE-UI SHELL: Family Hearth Home Hub
  // =========================================================================
  ui.registerShell?.("family", {
    appId: "family",
    label: "Family Hearth",
    tagline: "Warm private hub for households, kinship care, fridge chores & family updates",
    priority: 88,
    accent: "#d97706",
    accentDark: "#fbbf24",
    claimedEntities: ["family.household", "family.careEntry"],
    appliesTo: (st) => Boolean(st?.schema?.entities?.["family.household"]),
    render(state, ctx) {
      const esc = ui.escapeHtml;
      const today = ui.todayIso();
      const ents = state.schema?.entities || {};
      const intents = state.schema?.intents || {};
      const households = Object.values(state.projection?.entities?.["family.household"] || {});
      const contacts = Object.values(state.projection?.entities?.["core.contact"] || {});
      const unlinked = contacts.filter((c) => !c.data?.householdRef);
      const careRows = state.projection?.registers?.["family.careLedger"] || [];
      const totalCare = careRows.reduce((s, r) => s + Number(r.values?.careHours || 0), 0);
      const totalPool = careRows.reduce((s, r) => s + Number(r.values?.poolContributed || 0), 0);
      const posts = Object.values(state.projection?.entities?.["social.post"] || {}).sort((a, b) =>
        String(b.data?.postDate || b.createdAt || "").localeCompare(String(a.data?.postDate || a.createdAt || "")),
      );
      const upcomingGatherings = posts.filter(
        (p) => (p.data?.kind === "gathering" || p.data?.eventDate) && (!p.data?.eventDate || String(p.data.eventDate) >= today),
      );
      const openChores = Object.values(state.projection?.entities?.["activity.task"] || {}).filter(
        (t) => t.data?.status !== "done" && t.data?.status !== "cancelled",
      );
      const marketItems = [
        ...Object.values(state.projection?.entities?.["trade.listing"] || {}),
        ...Object.values(state.projection?.entities?.["barter.listing"] || {}),
      ];
      const marketShellId = ents["barter.listing"] ? "barter" : "market";

      let activeTab = ctx.tab || "home";
      let mountView = "";
      if (ctx.requestedView) {
        if (ctx.requestedView === "entity:family.household") activeTab = "home";
        else if (ctx.requestedView === "entity:family.careEntry") activeTab = "care";
        else {
          activeTab = `ext:${ctx.requestedView}`;
          mountView = ctx.requestedView;
        }
      } else if (!["home", "care"].includes(activeTab)) {
        activeTab = "home";
      }

      let bodyHtml = "";
      if (mountView) {
        bodyHtml = `<div id="family-shell-stage" class="shell-stage-container"></div>`;
      } else if (activeTab === "care") {
        const careEntries = Object.values(state.projection?.entities?.["family.careEntry"] || {}).sort((a, b) =>
          String(b.createdAt || "").localeCompare(String(a.createdAt || "")),
        );
        bodyHtml = `
          <div class="app-family-shell">
            <div class="surface-bar">
              <div class="surface-title-inline">
                <h1>Shared Care &amp; Kinship Trust</h1>
                <span class="badge badge-warn">${ui.formatNumber(totalCare)}h logged${totalPool > 0 ? ` · ${ui.formatCurrency(totalPool)} pooled` : ""}</span>
              </div>
            </div>

            ${
              households.length > 0 && intents["family.logCare"]
                ? `<form id="family-care-log-form" class="inline-create-strip" aria-label="Log shared care">
                    <select id="fcare-hh" aria-label="Household">
                      ${households.map((h) => `<option value="${esc(h.id)}">${esc(h.data?.alias || h.id)}</option>`).join("")}
                    </select>
                    <select id="fcare-kind" aria-label="Care kind">
                      <option value="meals">Meals</option>
                      <option value="childcare">Childcare</option>
                      <option value="elder-care">Elder care</option>
                      <option value="upkeep">Home &amp; garden upkeep</option>
                      <option value="shared-pool">Shared pool</option>
                    </select>
                    <input id="fcare-hours" type="number" min="0" step="0.5" value="1.5" aria-label="Hours" style="max-inline-size:5.5rem">
                    <input id="fcare-pool" type="number" min="0" step="1" value="0" placeholder="$ Pool" aria-label="Pool contribution" style="max-inline-size:6.5rem">
                    <input id="fcare-note" type="text" placeholder="Sunday supper, school pickup…" aria-label="Care note">
                    <button type="submit" class="btn btn-primary btn-sm">Log Care</button>
                  </form>`
                : ""
            }

            <div class="app-family-grid">
              ${households
                .map((hh) => {
                  const meta = getHouseholdMeta(state, hh.id);
                  const row = careRows.find((r) => String(r.groupKey || r.values?.householdId || "") === hh.id);
                  const pool = Number(row?.values?.poolContributed || 0);
                  return `<article class="app-family-card">
                    <div class="app-family-card-top">
                      <div>
                        <button type="button" class="record-title-btn mono" data-inspect-entity="family.household" data-inspect-record="${esc(hh.id)}">${esc(hh.data?.alias || hh.id)}</button>
                        <div class="activity-meta">${esc(hh.data?.circle || "circle")} · ${meta.vouches} vouch${meta.vouches === 1 ? "" : "es"}</div>
                      </div>
                      ${renderTrustRing(meta.trustScore)}
                    </div>
                    <div class="row-actions-cell" style="flex-wrap:wrap">
                      <span class="badge badge-ok"><strong>${ui.formatNumber(meta.careHours)}h</strong>&nbsp;care</span>
                      ${pool > 0 ? `<span class="badge"><strong>${esc(ui.formatCurrency(pool))}</strong>&nbsp;shared pool</span>` : ""}
                      <span class="badge">${meta.members.length} kin</span>
                    </div>
                  </article>`;
                })
                .join("")}
            </div>

            ${
              careEntries.length > 0
                ? `<section class="app-family-hearth">
                    <div class="app-family-orbit-label"><span>Recent Care Log (${careEntries.length})</span></div>
                    ${careEntries
                      .slice(0, 12)
                      .map((ce) => {
                        const hhAlias = ui.resolveRefAlias("family.household", String(ce.data?.householdId || ""));
                        return `<div class="app-family-care-row">
                          <div>
                            <strong class="mono">${esc(hhAlias)}</strong> · <span class="badge">${esc(ce.data?.careKind || "care")}</span>
                            ${ce.data?.note ? `<div class="activity-meta">${esc(ce.data.note)}</div>` : ""}
                          </div>
                          <span class="mono"><strong>${ui.formatNumber(ce.data?.hours || 0)}h</strong>${Number(ce.data?.poolAmount || 0) > 0 ? ` + ${esc(ui.formatCurrency(ce.data.poolAmount))}` : ""}</span>
                        </div>`;
                      })
                      .join("")}
                  </section>`
                : ""
            }
          </div>`;
      } else {
        // HEARTH HOME: Pulse Strip + Concentric Kinship Households + Family Fridge Board
        const innerRing = households.filter((h) => h.data?.circle === "inner-family");
        const extendedRing = households.filter((h) => ["extended-kin", "chosen-kin"].includes(String(h.data?.circle || "")));
        const villageRing = households.filter((h) => !innerRing.includes(h) && !extendedRing.includes(h));
        const bands = [
          { cls: "tier-inner", label: "Inner Family", list: innerRing },
          { cls: "tier-extended", label: "Extended & Chosen Kin", list: extendedRing },
          { cls: "tier-village", label: "Trusted Neighbors & Village", list: villageRing },
        ].filter((b) => b.list.length > 0);

        bodyHtml = `
          <div class="app-family-shell">
            <div class="family-pulse-grid">
              <button type="button" class="family-pulse-card"${ents["core.contact"] ? ' data-switch-shell="people"' : ""}>
                <span class="family-pulse-label">Households &amp; Kin${ents["core.contact"] ? " ↗" : ""}</span>
                <span class="family-pulse-val">${households.length} <small style="font-size:0.82rem;font-weight:600;color:var(--muted)">· ${contacts.length} members</small></span>
                <span class="activity-meta">${unlinked.length > 0 ? `${unlinked.length} unlinked to assign` : "All members linked"}</span>
              </button>
              <button type="button" class="family-pulse-card" data-shell-tab="care">
                <span class="family-pulse-label">Shared Care</span>
                <span class="family-pulse-val" style="color:#d97706">${ui.formatNumber(totalCare)}h</span>
                <span class="activity-meta">${totalPool > 0 ? `${esc(ui.formatCurrency(totalPool))} pooled` : "Meals, childcare & upkeep"}</span>
              </button>
              ${
                ents["social.post"]
                  ? `<button type="button" class="family-pulse-card" data-switch-shell="social">
                      <span class="family-pulse-label">Gatherings &amp; Stories ↗</span>
                      <span class="family-pulse-val">${upcomingGatherings.length}</span>
                      <span class="activity-meta">${posts.length} family updates shared</span>
                    </button>`
                  : ""
              }
              ${
                ents["activity.task"]
                  ? `<button type="button" class="family-pulse-card" data-switch-shell="planner">
                      <span class="family-pulse-label">Family Chores ↗</span>
                      <span class="family-pulse-val">${openChores.length}</span>
                      <span class="activity-meta">${openChores.length === 0 ? "Fridge list clear" : "Open errands & chores"}</span>
                    </button>`
                  : ""
              }
            </div>

            ${
              intents["family.createHousehold"]
                ? `<form id="family-hearth-hh-form" class="inline-create-strip" aria-label="Add household">
                    <input id="fh-q-alias" type="text" class="mono" placeholder="#household" aria-label="Household handle" required>
                    <select id="fh-q-circle" aria-label="Circle tier">
                      <option value="inner-family">inner-family</option>
                      <option value="extended-kin">extended-kin</option>
                      <option value="chosen-kin">chosen-kin</option>
                      <option value="trusted-neighbors">trusted-neighbors</option>
                      <option value="village-circle">village-circle</option>
                    </select>
                    <input id="fh-q-steward" type="text" class="mono" value="${esc(state.alias)}" placeholder="@steward" aria-label="Steward handle" required style="flex:0 1 8.5rem">
                    <button type="submit" class="btn btn-primary btn-sm">+ Household</button>
                  </form>`
                : ""
            }

            <div class="app-family-stage">
              <div class="app-family-orbits">
                ${
                  households.length === 0
                    ? ui.renderEmptyState({ icon: "⌂", title: "Start your Family Hearth", desc: "Add your first household above to connect kin, shared care, and family updates." })
                    : bands
                        .map(
                          (band) => `<section class="app-family-orbit-band ${band.cls}">
                            <div class="app-family-orbit-label"><span>${esc(band.label)}</span><span>${band.list.length}</span></div>
                            <div class="app-family-grid">
                              ${band.list.map((hh) => renderHouseholdCardHtml(ui, state, hh, households)).join("")}
                            </div>
                          </section>`,
                        )
                        .join("")
                }

                ${
                  unlinked.length > 0 && households.length > 0 && intents["family.linkMember"]
                    ? `<section class="app-family-orbit-band tier-village">
                        <div class="app-family-orbit-label"><span>Assign Unlinked Family Members (${unlinked.length})</span></div>
                        <div class="app-family-members">
                          ${unlinked
                            .map((c) => {
                              const directLink = esc(
                                JSON.stringify({
                                  contactId: c.id,
                                  householdId: households[0].id,
                                  kinRole: "member",
                                  effectiveDate: today,
                                }),
                              );
                              return `<button type="button" class="app-family-member-chip" data-direct-intent="family.linkMember" data-direct-payload="${directLink}" data-direct-toast="Linked ${esc(c.data?.alias || c.id)} to ${esc(households[0].data?.alias || "household")}">
                                <span>${esc(c.data?.alias || c.id)}</span>
                                <span class="badge">→ ${esc(households[0].data?.alias || "Join")}</span>
                              </button>`;
                            })
                            .join("")}
                        </div>
                      </section>`
                    : ""
                }
              </div>

              <aside class="family-fridge-stack" aria-label="Family Fridge Board">
                ${
                  ents["activity.task"]
                    ? `<section class="app-family-hearth">
                        <div class="app-family-orbit-label">
                          <span>Fridge Chores (${openChores.length})</span>
                          <button type="button" class="link-btn" style="font-size:0.74rem" data-switch-shell="planner">↗ Planner</button>
                        </div>
                        ${
                          intents["activity.schedule"]
                            ? `<form id="family-fridge-chore-form" class="row-actions-cell">
                                <input id="family-chore-input" type="text" class="omnibar-select" placeholder="Add chore or errand…" aria-label="New family chore" required style="flex:1;min-inline-size:0">
                                <button type="submit" class="btn btn-secondary btn-sm">Add</button>
                              </form>`
                            : ""
                        }
                        ${
                          openChores.length === 0
                            ? `<p class="hint" style="margin:0">No open family chores right now.</p>`
                            : openChores
                                .slice(0, 5)
                                .map(
                                  (t) => `<div class="app-family-care-row">
                                    <div style="min-inline-size:0">
                                      <button type="button" class="record-title-btn" data-inspect-entity="activity.task" data-inspect-record="${esc(t.id)}">${esc(t.data?.summary || t.id)}</button>
                                      <div class="activity-meta">${esc(t.data?.dueDate || "Today")} · ${esc(t.data?.assigneeAlias || "")}</div>
                                    </div>
                                    ${intents["activity.complete"] ? `<button type="button" class="omnibar-chip" data-intent="activity.complete" data-prefill="${esc(JSON.stringify({ activityId: t.id }))}">✓ Done</button>` : ""}
                                  </div>`,
                                )
                                .join("")
                        }
                      </section>`
                    : ""
                }

                ${
                  ents["social.post"]
                    ? `<section class="app-family-hearth">
                        <div class="app-family-orbit-label">
                          <span>Family Stories &amp; Gatherings</span>
                          <button type="button" class="link-btn" style="font-size:0.74rem" data-switch-shell="social">↗ Social</button>
                        </div>
                        ${
                          households.length > 0 && intents["social.createPost"]
                            ? `<form id="family-fridge-story-form" class="row-actions-cell">
                                <input id="family-story-input" type="text" class="omnibar-select" placeholder="Share a quick family update…" aria-label="Family update" required style="flex:1;min-inline-size:0">
                                <button type="submit" class="btn btn-secondary btn-sm">Post</button>
                              </form>`
                            : ""
                        }
                        ${
                          posts.length === 0
                            ? `<p class="hint" style="margin:0">No family stories posted yet.</p>`
                            : posts
                                .slice(0, 4)
                                .map((p) => {
                                  const hhAlias = ui.resolveRefAlias("family.household", String(p.data?.householdId || ""));
                                  return `<div class="app-family-care-row" style="flex-direction:column;align-items:flex-start">
                                    <div class="row-actions-cell" style="justify-content:space-between;inline-size:100%">
                                      <strong class="mono" style="font-size:0.78rem">${esc(hhAlias)}</strong>
                                      <span class="badge">${esc(p.data?.eventDate || p.data?.kind || "update")}</span>
                                    </div>
                                    <div style="font-size:0.83rem">${esc(String(p.data?.body || "").slice(0, 120))}</div>
                                  </div>`;
                                })
                                .join("")
                        }
                      </section>`
                    : ""
                }

                ${
                  marketItems.length > 0
                    ? `<section class="app-family-hearth">
                        <div class="app-family-orbit-label">
                          <span>Household Swaps (${marketItems.length})</span>
                          <button type="button" class="link-btn" style="font-size:0.74rem" data-switch-shell="${marketShellId}">↗ Open</button>
                        </div>
                        ${marketItems
                          .slice(0, 3)
                          .map(
                            (m) => `<div class="app-family-care-row">
                              <span class="mono" style="font-size:0.82rem">${esc(m.data?.alias || "#item")}</span>
                              <span class="badge ${m.data?.listingType === "want" ? "badge-warn" : "badge-ok"}">${esc(m.data?.listingType || "offer")} · ${ui.formatNumber(m.data?.creditValue || 0)} cr</span>
                            </div>`,
                          )
                          .join("")}
                      </section>`
                    : ""
                }

                ${
                  !ents["activity.task"] && !ents["social.post"]
                    ? `<section class="app-family-hearth">
                        <div class="app-family-orbit-label"><span>Shared Care Summary</span><button type="button" class="link-btn" style="font-size:0.74rem" data-shell-tab="care">Log Care</button></div>
                        ${
                          careRows.length === 0
                            ? `<p class="hint" style="margin:0">Tap +1h Meal or +2h Care on any household card to record shared care.</p>`
                            : careRows
                                .map((r) => {
                                  const v = r.values || {};
                                  return `<div class="app-family-care-row">
                                    <span class="mono">${esc(v.householdAlias || r.groupKey)}</span>
                                    <strong class="mono">${ui.formatNumber(v.careHours || 0)}h</strong>
                                  </div>`;
                                })
                                .join("")
                        }
                      </section>`
                    : ""
                }
              </aside>
            </div>
          </div>`;
      }

      return `
        <div class="has-bottom-nav" style="display:flex;flex-direction:column;min-block-size:calc(100dvh - 2.6rem)" data-family-mount="${esc(mountView)}">
          <header class="shell-subbar">
            <nav class="shell-pill-nav row-actions-cell" style="flex-wrap:wrap" aria-label="Family navigation">
              <button type="button" class="filter-pill" data-shell-tab="home"${activeTab === "home" ? ' aria-current="page"' : ""}>Hearth</button>
              <button type="button" class="filter-pill" data-shell-tab="care"${activeTab === "care" ? ' aria-current="page"' : ""}>Care &amp; Trust (${ui.formatNumber(totalCare)}h)</button>
            </nav>
            <span class="activity-meta">${households.length} households · ${contacts.length} kin</span>
          </header>

          <div style="max-inline-size:1280px;inline-size:100%;margin-inline:auto;padding:1rem 1.25rem 2.5rem">
            ${bodyHtml}
          </div>

          <nav class="shell-bottom-nav" aria-label="Family mobile navigation">
            <button type="button" data-shell-tab="home"${activeTab === "home" ? ' aria-current="page"' : ""}><span>Hearth</span></button>
            <button type="button" data-shell-tab="care"${activeTab === "care" ? ' aria-current="page"' : ""}><span>Care</span></button>
          </nav>
        </div>`;
    },
    mount(root, state) {
      const mv = root.querySelector("[data-family-mount]")?.dataset?.familyMount || "";
      if (mv) {
        ui.mountSurface?.(root.querySelector("#family-shell-stage"), mv);
        return;
      }

      root.querySelector("#family-hearth-hh-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const raw = (root.querySelector("#fh-q-alias")?.value || "").trim();
        if (!raw) return;
        const alias = raw.startsWith("#") ? raw : `#${raw.toLowerCase().replace(/\s+/g, "-")}`;
        const circle = root.querySelector("#fh-q-circle")?.value || "inner-family";
        const rawSteward = (root.querySelector("#fh-q-steward")?.value || "@steward").trim();
        const stewardAlias = rawSteward.startsWith("@") ? rawSteward : `@${rawSteward}`;
        try {
          await ui.dispatchIntent("family.createHousehold", { alias, circle, stewardAlias });
          ui.toast(`Created household ${alias}.`, "success");
        } catch (err) {
          ui.toast(err.message);
        }
      });

      root.querySelector("#family-care-log-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const householdId = root.querySelector("#fcare-hh")?.value || "";
        const careKind = root.querySelector("#fcare-kind")?.value || "meals";
        const hours = Number(root.querySelector("#fcare-hours")?.value || 0);
        const poolAmount = Number(root.querySelector("#fcare-pool")?.value || 0);
        const note = (root.querySelector("#fcare-note")?.value || "").trim();
        if (!householdId) return;
        try {
          await ui.dispatchIntent("family.logCare", {
            householdId,
            careKind,
            hours,
            poolAmount,
            ...(note ? { note } : {}),
            effectiveDate: ui.todayIso(),
          });
          ui.toast("Logged shared care.", "success");
        } catch (err) {
          ui.toast(err.message);
        }
      });

      root.querySelector("#family-fridge-chore-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const summary = (root.querySelector("#family-chore-input")?.value || "").trim();
        if (!summary) return;
        const today = ui.todayIso();
        try {
          await ui.dispatchIntent("activity.schedule", {
            summary,
            activityType: "todo",
            priority: "normal",
            dueDate: today,
            assigneeAlias: state.alias,
            effectiveDate: today,
          });
          ui.toast("Added to Fridge Chores.", "success");
        } catch (err) {
          ui.toast(err.message);
        }
      });

      root.querySelector("#family-fridge-story-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const body = (root.querySelector("#family-story-input")?.value || "").trim();
        const firstHh = Object.values(state.projection?.entities?.["family.household"] || {})[0];
        if (!body || !firstHh) return;
        const count = Object.keys(state.projection?.entities?.["social.post"] || {}).length + 1;
        const slug = body.toLowerCase().replace(/[^a-z0-9\s]+/g, "").trim().split(/\s+/).slice(0, 3).join("-") || `update-${count}`;
        try {
          await ui.dispatchIntent("social.createPost", {
            alias: `#${slug}`,
            householdId: firstHh.id,
            kind: "update",
            audience: "inner-family",
            body,
            effectiveDate: ui.todayIso(),
          });
          ui.toast("Posted to family.", "success");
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
  registerFamilyUI(scope);
}

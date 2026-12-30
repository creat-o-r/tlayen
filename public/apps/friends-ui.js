// Friends & Acquaintances — Projects Page, Live Chats & DMs Space, 1-Click Invites, Crew Circles, Gear & Tabs
// Zero-modal 1-click project launch, 1-click friend/acquaintance DM, and 1-click invite link generation.

/** @type {any} */
let _scopedUi = null;
function getUI() {
  return _scopedUi;
}

const FRIENDS_CSS = `
.app-friends-shell {
  container: friends-stage / inline-size;
  inline-size: 100%;
  min-inline-size: 0;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}
.app-friends-workspace-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.38fr) minmax(300px, 380px);
  gap: 1.05rem;
  align-items: start;
}
.app-friends-main-col {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  min-inline-size: 0;
}
.app-friends-chat-col {
  position: sticky;
  inset-block-start: 3.6rem;
  border: 1px solid color-mix(in srgb, #7c3aed 28%, var(--border));
  border-radius: 20px;
  background: var(--surface);
  box-shadow: var(--shadow-sm);
  display: flex;
  flex-direction: column;
  min-inline-size: 0;
}
@media (max-width: 1020px) {
  .app-friends-workspace-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .app-friends-chat-col {
    position: static;
  }
}
@supports (container-type: inline-size) {
  @container friends-stage (max-width: 880px) {
    .app-friends-workspace-grid {
      grid-template-columns: minmax(0, 1fr);
    }
    .app-friends-chat-col {
      position: static;
    }
  }
}
.app-friends-chat-head {
  padding: 0.75rem 0.9rem;
  border-start-start-radius: 19px;
  border-start-end-radius: 19px;
  background: linear-gradient(135deg, color-mix(in srgb, #7c3aed 10%, var(--surface)), var(--surface));
  border-block-end: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.app-friends-chat-rooms {
  display: flex;
  flex-wrap: wrap;
  gap: 0.28rem;
  max-block-size: 4.5rem;
  overflow-y: auto;
  scrollbar-gutter: stable;
  overscroll-behavior: contain;
}
.app-friends-room-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.26rem;
  padding: 0.2rem 0.54rem;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--bg);
  color: var(--text-secondary);
  font: inherit;
  font-size: 0.74rem;
  font-weight: 650;
  cursor: pointer;
}
.app-friends-room-chip:hover {
  border-color: #7c3aed;
  color: var(--text);
}
.app-friends-room-chip[aria-pressed="true"] {
  background: #7c3aed;
  border-color: #7c3aed;
  color: #fff;
}
.app-friends-chat-col sc-chat-pane {
  border-end-start-radius: 19px;
  border-end-end-radius: 19px;
}
.app-friends-chat-col sc-chat-pane .chat-stream {
  min-block-size: 14rem;
  max-block-size: 24rem;
}
.app-friends-quick-bars {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 340px), 1fr));
  gap: 0.75rem;
}
.app-friends-bar-card {
  border: 1px solid color-mix(in srgb, #7c3aed 22%, var(--border));
  border-radius: 16px;
  padding: 0.72rem 0.85rem;
  background: linear-gradient(145deg, color-mix(in srgb, #7c3aed 6%, var(--surface)), var(--surface));
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  min-inline-size: 0;
}
.app-friends-bar-kicker {
  font-size: 0.7rem;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: #7c3aed;
}
.app-friends-proj-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 275px), 1fr));
  gap: 0.85rem;
}
.app-friends-proj-card {
  container: proj-card / inline-size;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 18px;
  padding: 0.92rem 1rem;
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
  min-inline-size: 0;
  box-shadow: var(--shadow-sm);
  transition: border-color 0.16s ease, box-shadow 0.16s ease;
}
.app-friends-proj-card:hover {
  border-color: color-mix(in srgb, #7c3aed 42%, var(--border));
  box-shadow: var(--shadow-md);
}
.app-friends-proj-card > header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.55rem;
}
.app-friends-proj-card > footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.45rem;
  margin-block-start: auto;
  padding-block-start: 0.55rem;
  border-block-start: 1px dashed var(--border);
}
@container proj-card (max-width: 250px) {
  .app-friends-proj-card > footer {
    flex-direction: column;
    align-items: stretch;
  }
}
.app-friends-looking {
  font-size: 0.76rem;
  padding: 0.36rem 0.58rem;
  border-radius: 10px;
  background: color-mix(in srgb, #7c3aed 7%, var(--bg));
  border: 1px solid color-mix(in srgb, #7c3aed 18%, var(--border));
  color: var(--text-secondary);
}
.app-friends-roster-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 235px), 1fr));
  gap: 0.75rem;
}
.app-friends-peer-card {
  container: peer-card / inline-size;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 16px;
  padding: 0.78rem 0.9rem;
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
  min-inline-size: 0;
  box-shadow: var(--shadow-sm);
}
.app-friends-peer-card.is-acquaintance {
  border-color: color-mix(in srgb, #0ea5e9 28%, var(--border));
}
.app-friends-peer-card > header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}
.app-friends-peer-card > footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem;
  margin-block-start: auto;
  padding-block-start: 0.45rem;
  border-block-start: 1px dashed var(--border);
}
.app-friends-ribbon {
  display: flex;
  flex-wrap: wrap;
  align-items: stretch;
  gap: 0.7rem;
}
.app-friends-circle-pill {
  flex: 1 1 220px;
  background: linear-gradient(145deg, color-mix(in srgb, #7c3aed 7%, var(--surface)), var(--surface));
  border: 1px solid color-mix(in srgb, #7c3aed 24%, var(--border));
  border-radius: 16px;
  padding: 0.8rem 0.95rem;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.app-friends-table {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1rem;
  align-items: start;
}
@media (max-width: 900px) {
  .app-friends-table {
    grid-template-columns: minmax(0, 1fr);
  }
}
@supports (container-type: inline-size) {
  @container (max-width: 760px) {
    .app-friends-table {
      grid-template-columns: minmax(0, 1fr);
    }
  }
}
.app-friends-zone {
  border: 1px solid var(--border);
  border-radius: 18px;
  padding: 0.85rem 0.95rem;
  background: color-mix(in srgb, var(--surface) 84%, var(--bg));
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}
.app-friends-zone-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 0.74rem;
  font-weight: 750;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--muted);
}
.app-friends-card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 14px;
  padding: 0.82rem 0.95rem;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  box-shadow: var(--shadow-sm);
}
.app-friends-card.is-receipt {
  border-style: dashed;
  border-color: color-mix(in srgb, #7c3aed 35%, var(--border));
  background: linear-gradient(180deg, color-mix(in srgb, #7c3aed 5%, var(--surface)), var(--surface));
}
.app-friends-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.6rem;
}
.app-friends-amt {
  font-family: var(--font-mono);
  font-size: 1.05rem;
  font-weight: 800;
  color: #7c3aed;
}
.app-friends-peers {
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem;
}
.app-friends-peer-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.28rem;
  padding: 0.16rem 0.52rem 0.16rem 0.22rem;
  border-radius: 999px;
  background: var(--bg);
  border: 1px solid var(--border);
  font-size: 0.75rem;
  cursor: pointer;
  color: var(--text);
}
.app-friends-peer-chip:hover {
  border-color: #7c3aed;
}
.app-friends-peer-dot {
  inline-size: 1.15rem;
  block-size: 1.15rem;
  border-radius: 50%;
  background: linear-gradient(135deg, #7c3aed, #a78bfa);
  color: #fff;
  display: grid;
  place-items: center;
  font-size: 0.58rem;
  font-weight: 700;
}
.app-friends-peer-dot.is-acq {
  background: linear-gradient(135deg, #0284c7, #38bdf8);
}
.app-friends-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.45rem;
  padding-block-start: 0.45rem;
  border-block-start: 1px dashed var(--border);
}
`;

let activeProjectFilter = "all";
let activePeerRingFilter = "all";

function countRoomMessages(state, roomKey) {
  return Object.values(state.projection?.entities?.["chat.message"] || {}).filter(
    (m) => String(m.data?.roomKey || "#general") === String(roomKey),
  ).length;
}

function formatOpennessLabel(vis) {
  if (vis === "acquaintances-welcome") return "Friends + Acquaintances";
  if (vis === "open-collab") return "Open Collab";
  if (vis === "friends-only") return "Close Friends";
  return vis || "Open";
}

function nextStageFor(stage) {
  if (stage === "spark") return { next: "active", label: "→ Active" };
  if (stage === "active") return { next: "shipping", label: "→ Shipping" };
  if (stage === "shipping") return { next: "done", label: "✓ Done" };
  return null;
}

function resolveActiveCrewChatRoom(state, projects, contacts) {
  if (state.activeChatRoom?.roomKey) {
    return state.activeChatRoom;
  }
  if (projects.length > 0) {
    const p = projects[0];
    return {
      roomKey: `record:friends.project:${p.id}`,
      roomLabel: String(p.data?.alias || p.id),
      scopeKind: "record",
      targetEntityId: "friends.project",
      targetRecordId: p.id,
    };
  }
  if (contacts.length > 0) {
    const c = contacts[0];
    return {
      roomKey: `record:core.contact:${c.id}`,
      roomLabel: String(c.data?.alias || c.id),
      scopeKind: "record",
      targetEntityId: "core.contact",
      targetRecordId: c.id,
    };
  }
  return {
    roomKey: "#general",
    roomLabel: "#general",
    scopeKind: "workspace",
    targetEntityId: "",
    targetRecordId: "",
  };
}

function renderInviteCopyBtnHtml(esc, specObj, labelHtml, cls = "btn btn-secondary btn-sm", ariaLabel = "") {
  const payloadAttr = esc(JSON.stringify(specObj));
  const ariaAttr = ariaLabel ? ` aria-label="${esc(ariaLabel)}"` : "";
  return `<span class="sc-copy-wrap"><button type="button" class="${cls}" data-one-click-invite="${payloadAttr}"${ariaAttr}>${labelHtml}</button><span class="sc-copy-tip" role="status"></span></span>`;
}

export function registerFriendsUI() {
  const ui = getUI();
  if (!ui) return;

  ui.injectStyle?.("friends", FRIENDS_CSS);
  ui.registerAppSurface?.("friends", { canvasMode: "wide", accent: "#7c3aed", accentDark: "#a78bfa" });

  // Live Home Canvas Widget: Projects, Chats, Borrowed Gear & Open Split Tabs
  ui.registerCanvasWidget?.("friends-table", {
    title: "Projects, Friends & Split Tabs",
    accent: "#7c3aed",
    span: "normal",
    order: 34,
    focusView: "entity:friends.project",
    appliesTo: (st) => Boolean(st?.schema?.entities?.["friends.circle"]),
    render(state) {
      const esc = ui.escapeHtml;
      const today = ui.todayIso();
      const projects = Object.values(state.projection?.entities?.["friends.project"] || []).filter(
        (p) => p.data?.stage !== "done",
      );
      const outLoans = Object.values(state.projection?.entities?.["friends.loan"] || []).filter(
        (l) => l.data?.status === "out",
      );
      const openTabs = Object.values(state.projection?.entities?.["friends.tab"] || []).filter(
        (t) => t.data?.status === "open",
      );

      if (projects.length === 0 && outLoans.length === 0 && openTabs.length === 0) {
        return `<p class="page-desc" style="margin:0">Start a friend or acquaintance project, lend gear, or split a tab.</p>`;
      }

      return `<div style="display:flex;flex-direction:column;gap:0.45rem">
        ${projects
          .slice(0, 2)
          .map((p) => {
            const roomKey = `record:friends.project:${p.id}`;
            const pAlias = String(p.data?.alias || p.id);
            return `<div class="app-friends-card" style="padding:0.55rem 0.7rem;box-shadow:none">
              <div class="app-friends-top" style="align-items:center">
                <div>
                  <button type="button" class="record-title-btn mono" data-inspect-entity="friends.project" data-inspect-record="${esc(p.id)}">${esc(pAlias)}</button>
                  <div class="activity-meta">${esc(p.data?.summary || "")}</div>
                </div>
                <div class="row-actions-cell">
                  <button type="button" class="btn btn-secondary btn-sm" data-open-chat-room="${esc(roomKey)}" data-room-label="${esc(pAlias)}" data-scope-kind="record" data-target-entity="friends.project" data-target-record="${esc(p.id)}">💬 Chat</button>
                  ${renderInviteCopyBtnHtml(esc, { projectRef: p.id, roomKey, skipIntent: true }, "✉ Invite", "btn btn-primary btn-sm")}
                </div>
              </div>
            </div>`;
          })
          .join("")}
        ${outLoans
          .slice(0, 2)
          .map((l) => {
            const borrower = ui.resolveRefAlias("core.contact", String(l.data?.borrowerRef || ""));
            const retPayload = esc(JSON.stringify({ loanId: l.id, effectiveDate: today }));
            return `<div class="app-friends-card" style="padding:0.55rem 0.7rem;box-shadow:none">
              <div class="app-friends-top" style="align-items:center">
                <div>
                  <button type="button" class="record-title-btn mono" data-inspect-entity="friends.loan" data-inspect-record="${esc(l.id)}">${esc(l.data?.itemAlias || l.id)}</button>
                  <span class="activity-meta">with ${esc(borrower)}</span>
                </div>
                ${state.schema?.intents?.["friends.returnItem"] ? `<button type="button" class="btn btn-secondary btn-sm" data-direct-intent="friends.returnItem" data-direct-payload="${retPayload}" data-direct-toast="Marked ${esc(l.data?.itemAlias || "item")} returned">✓ Returned</button>` : ""}
              </div>
            </div>`;
          })
          .join("")}
        ${openTabs
          .slice(0, 2)
          .map((t) => {
            const fromA = ui.resolveRefAlias("core.contact", String(t.data?.fromContactRef || ""));
            const toA = ui.resolveRefAlias("core.contact", String(t.data?.toContactRef || ""));
            const setPayload = esc(JSON.stringify({ tabId: t.id, effectiveDate: today }));
            return `<div class="app-friends-card is-receipt" style="padding:0.55rem 0.7rem;box-shadow:none">
              <div class="app-friends-top" style="align-items:center">
                <div>
                  <strong class="app-friends-amt">${esc(ui.formatCurrency(t.data?.amount || 0))}</strong>
                  <span class="activity-meta mono"> ${esc(fromA)} → ${esc(toA)}</span>
                </div>
                ${state.schema?.intents?.["friends.settleTab"] ? `<button type="button" class="btn btn-primary btn-sm" data-direct-intent="friends.settleTab" data-direct-payload="${setPayload}" data-direct-toast="Settled ${esc(t.data?.tabCode || "tab")}">✓ Settle</button>` : ""}
              </div>
            </div>`;
          })
          .join("")}
      </div>`;
    },
  });

  ui.registerEntityColumns?.("friends.circle", "friends-summary", (state) => {
    const contacts = Object.values(state?.projection?.entities?.["core.contact"] || {});
    const tabs = Object.values(state?.projection?.entities?.["friends.tab"] || {});
    return [
      { key: "_peers", label: "Peers", format: "number", getValue: (rec) => contacts.filter((c) => String(c.data?.friendCircleRef || "") === rec.id).length },
      { key: "_openTabs", label: "Open Tabs", format: "number", getValue: (rec) => tabs.filter((t) => String(t.data?.circleRef || "") === rec.id && t.data?.status === "open").length },
    ];
  });

  ui.registerRecordActions?.("friends.project", "friends-project-actions", (rec, state) => {
    const out = [];
    if (state?.schema?.intents?.["friends.joinProject"]) {
      out.push({ label: "Add Collaborator", intentId: "friends.joinProject", prefill: { projectId: rec.id }, primary: true });
    }
    if (state?.schema?.intents?.["friends.sendInvite"]) {
      out.push({ label: "Invite Friend / Acquaintance", intentId: "friends.sendInvite", prefill: { projectRef: rec.id } });
    }
    return out;
  });

  ui.registerRecordActions?.("friends.invite", "friends-invite-actions", (rec, state) => {
    if (rec.data?.status !== "sent" || !state?.schema?.intents?.["friends.acceptInvite"]) return [];
    return [{ label: "Mark Joined", intentId: "friends.acceptInvite", prefill: { inviteId: rec.id }, primary: true }];
  });

  ui.registerRecordActions?.("friends.circle", "friends-circle-actions", (rec, state) => {
    const out = [];
    if (state?.schema?.intents?.["friends.connectPeer"]) {
      out.push({ label: "Connect Peer", intentId: "friends.connectPeer", prefill: { circleRef: rec.id }, primary: true });
    }
    if (state?.schema?.intents?.["friends.createProject"]) {
      out.push({ label: "Start Project", intentId: "friends.createProject", prefill: { circleRef: rec.id } });
    }
    if (state?.schema?.intents?.["friends.logTab"]) {
      out.push({ label: "Log Tab", intentId: "friends.logTab", prefill: { circleRef: rec.id } });
    }
    return out;
  });

  ui.registerRecordActions?.("friends.loan", "friends-loan-actions", (rec, state) => {
    if (rec.data?.status !== "out" || !state?.schema?.intents?.["friends.returnItem"]) return [];
    return [{ label: "Mark Returned", intentId: "friends.returnItem", prefill: { loanId: rec.id }, primary: true }];
  });

  ui.registerRecordActions?.("friends.tab", "friends-tab-actions", (rec, state) => {
    if (rec.data?.status !== "open" || !state?.schema?.intents?.["friends.settleTab"]) return [];
    return [{ label: "Settle Tab", intentId: "friends.settleTab", prefill: { tabId: rec.id }, primary: true }];
  });

  ui.registerRecordActions?.("core.contact", "friends-contact-actions", (rec, state) => {
    if (!state?.schema?.entities?.["friends.circle"] || !state?.schema?.intents?.["friends.connectPeer"]) return [];
    if (rec.data?.friendCircleRef) return [];
    return [{ label: "Add to Circle", intentId: "friends.connectPeer", prefill: { contactId: rec.id } }];
  });

  // =========================================================================
  // SLOT 1: Friends & Acquaintances Projects + Live Chats Space
  // =========================================================================
  ui.registerSlot("friends-projects", {
    label: "Projects & Chats",
    appliesTo: (def) => def.id === "friends.project",
    render(_entityId, ctx) {
      const state = ui.getState();
      const esc = ui.escapeHtml;
      const today = ui.todayIso();
      const hasChat = Boolean(state.schema?.entities?.["chat.message"]);
      const allProjects = [...ctx.records].sort((a, b) => {
        const aDone = a.data?.stage === "done" ? 1 : 0;
        const bDone = b.data?.stage === "done" ? 1 : 0;
        if (aDone !== bDone) return aDone - bDone;
        return String(b.updatedAt || "").localeCompare(String(a.updatedAt || ""));
      });
      const contacts = Object.values(state.projection?.entities?.["core.contact"] || {});
      const invites = Object.values(state.projection?.entities?.["friends.invite"] || {});
      const channels = Object.values(state.projection?.entities?.["chat.channel"] || {});

      const filteredProjects = allProjects.filter((p) => {
        if (activeProjectFilter === "acquaintances") {
          return p.data?.visibility === "acquaintances-welcome" || p.data?.visibility === "open-collab";
        }
        if (activeProjectFilter === "friends-only") return p.data?.visibility === "friends-only";
        if (activeProjectFilter === "active") return p.data?.stage !== "done";
        if (activeProjectFilter === "done") return p.data?.stage === "done";
        return true;
      });

      const peerContacts = contacts.filter((c) => {
        const t = String(c.data?.type || "peer");
        return t === "peer" || t === "partner" || Boolean(c.data?.closeness) || Boolean(c.data?.friendCircleRef);
      });

      const filteredPeers = peerContacts.filter((c) => {
        const ring = String(c.data?.closeness || "close");
        if (activePeerRingFilter === "acquaintance") return ring === "acquaintance";
        if (activePeerRingFilter === "close") return ring === "inner" || ring === "close";
        if (activePeerRingFilter === "crew") return ring === "crew";
        if (activePeerRingFilter === "invited") return c.data?.inviteStatus === "invited";
        return true;
      });

      const acqCount = peerContacts.filter((c) => c.data?.closeness === "acquaintance").length;
      const invitedCount = invites.filter((i) => i.data?.status === "sent").length;
      const activeChat = resolveActiveCrewChatRoom(state, allProjects, peerContacts);

      const quickChatRooms = [
        ...allProjects.slice(0, 6).map((p) => ({
          roomKey: `record:friends.project:${p.id}`,
          roomLabel: String(p.data?.alias || p.id),
          scopeKind: "record",
          targetEntityId: "friends.project",
          targetRecordId: p.id,
          badge: "Proj",
        })),
        ...peerContacts.slice(0, 8).map((c) => ({
          roomKey: `record:core.contact:${c.id}`,
          roomLabel: String(c.data?.alias || c.id),
          scopeKind: "record",
          targetEntityId: "core.contact",
          targetRecordId: c.id,
          badge: c.data?.closeness === "acquaintance" ? "Acq" : "DM",
        })),
        {
          roomKey: "#general",
          roomLabel: "#general",
          scopeKind: "workspace",
          targetEntityId: "",
          targetRecordId: "",
          badge: "Space",
        },
        ...channels
          .filter((ch) => String(ch.data?.alias || "") !== "#general")
          .slice(0, 3)
          .map((ch) => ({
            roomKey: String(ch.data?.scopeKey || ch.data?.alias || "#general"),
            roomLabel: String(ch.data?.alias || "#channel"),
            scopeKind: "workspace",
            targetEntityId: "",
            targetRecordId: "",
            badge: "Chan",
          })),
      ];

      return `
        <div class="app-friends-shell">
          <div class="surface-bar">
            <div class="surface-title-inline">
              <h1>Projects &amp; Chats</h1>
              <span class="badge">${allProjects.length} projects · ${peerContacts.length} friends &amp; acquaintances${acqCount > 0 ? ` (${acqCount} acquaintances)` : ""}${invitedCount > 0 ? ` · ${invitedCount} invites out` : ""}</span>
            </div>
            <div class="row-actions-cell">
              ${renderInviteCopyBtnHtml(esc, { skipIntent: true, roomKey: activeChat.roomKey }, "🔗 1-Click Space Invite", "btn btn-primary btn-sm")}
            </div>
          </div>

          <section class="app-friends-quick-bars" aria-label="Quick start project and one-click invite">
            <form id="friends-inline-project-form" class="app-friends-bar-card">
              <span class="app-friends-bar-kicker">Start a Friend / Acquaintance Project</span>
              <div class="inline-create-strip" style="margin:0;padding:0;border:0;background:transparent">
                <input id="proj-q-alias" type="text" class="mono" placeholder="#weekend-build" aria-label="Project handle" required>
                <input id="proj-q-summary" type="text" placeholder="What are you building or planning?" aria-label="Project goal" required>
                <select id="proj-q-visibility" aria-label="Project openness">
                  <option value="acquaintances-welcome" selected>Friends + Acquaintances</option>
                  <option value="open-collab">Open Collab</option>
                  <option value="friends-only">Close Friends Only</option>
                </select>
                <button type="submit" class="btn btn-primary btn-sm">Start Project</button>
              </div>
            </form>

            <form id="friends-inline-invite-form" class="app-friends-bar-card">
              <span class="app-friends-bar-kicker">One-Click Invite Friend or Acquaintance</span>
              <div class="inline-create-strip" style="margin:0;padding:0;border:0;background:transparent">
                <input id="inv-q-alias" type="text" class="mono" placeholder="@handle" aria-label="Friend or acquaintance handle" required>
                <select id="inv-q-closeness" aria-label="Closeness ring">
                  <option value="acquaintance" selected>Acquaintance</option>
                  <option value="crew">Crew</option>
                  <option value="close">Close Friend</option>
                  <option value="inner">Inner Circle</option>
                </select>
                <select id="inv-q-project" aria-label="Optional project">
                  <option value="">Whole Space &amp; Chat</option>
                  ${allProjects.map((p) => `<option value="${esc(p.id)}">${esc(p.data?.alias || p.id)}</option>`).join("")}
                </select>
                <span class="sc-copy-wrap">
                  <button type="submit" id="inv-q-submit-btn" class="btn btn-primary btn-sm">✉ Invite &amp; Copy Link</button>
                  <span class="sc-copy-tip" role="status"></span>
                </span>
              </div>
            </form>
          </section>

          <div class="${hasChat ? "app-friends-workspace-grid" : "app-friends-main-col"}">
            <div class="app-friends-main-col">
              <section aria-label="Collaborative projects" style="display:flex;flex-direction:column;gap:0.75rem">
                <div class="row-actions-cell" style="justify-content:space-between;flex-wrap:wrap">
                  <div class="filter-pills" role="group" aria-label="Filter projects">
                    <button type="button" class="filter-pill" data-proj-filter="all" aria-pressed="${activeProjectFilter === "all"}">All (${allProjects.length})</button>
                    <button type="button" class="filter-pill" data-proj-filter="acquaintances" aria-pressed="${activeProjectFilter === "acquaintances"}">Acquaintances Welcome</button>
                    <button type="button" class="filter-pill" data-proj-filter="friends-only" aria-pressed="${activeProjectFilter === "friends-only"}">Close Friends</button>
                    <button type="button" class="filter-pill" data-proj-filter="active" aria-pressed="${activeProjectFilter === "active"}">Active</button>
                  </div>
                </div>

                ${
                  filteredProjects.length === 0
                    ? `<div class="card" style="padding:1.25rem;text-align:center">
                        <p class="page-desc" style="margin:0">No projects in this filter yet — start one in the bar above and invite friends or acquaintances in one click.</p>
                      </div>`
                    : `<div class="app-friends-proj-grid">
                        ${filteredProjects
                          .map((p) => {
                            const pAlias = String(p.data?.alias || p.id);
                            const roomKey = `record:friends.project:${p.id}`;
                            const msgCount = countRoomMessages(state, roomKey);
                            const stage = String(p.data?.stage || "active");
                            const vis = String(p.data?.visibility || "acquaintances-welcome");
                            const membersList = String(p.data?.memberAliases || "")
                              .split(",")
                              .map((s) => s.trim())
                              .filter(Boolean);
                            const isMeJoined = membersList.some((m) => m.toLowerCase() === state.alias.toLowerCase());
                            const nextStage = nextStageFor(stage);
                            const unjoinedPeers = peerContacts
                              .filter((c) => {
                                const cAlias = String(c.data?.alias || "").toLowerCase();
                                if (!cAlias || membersList.some((m) => m.toLowerCase() === cAlias)) return false;
                                if (vis === "friends-only" && c.data?.closeness === "acquaintance") return false;
                                return true;
                              })
                              .slice(0, 3);

                            const joinPayload = esc(
                              JSON.stringify({
                                projectId: p.id,
                                memberAlias: state.alias,
                                effectiveDate: today,
                              }),
                            );
                            const advancePayload = nextStage
                              ? esc(
                                  JSON.stringify({
                                    projectId: p.id,
                                    alias: pAlias,
                                    summary: String(p.data?.summary || ""),
                                    visibility: vis,
                                    stage: nextStage.next,
                                    ...(p.data?.circleRef ? { circleRef: p.data.circleRef } : {}),
                                    ...(p.data?.leadRef ? { leadRef: p.data.leadRef } : {}),
                                    ...(p.data?.lookingFor ? { lookingFor: p.data.lookingFor } : {}),
                                    ...(p.data?.targetDate ? { targetDate: p.data.targetDate } : {}),
                                    effectiveDate: today,
                                  }),
                                )
                              : "";

                            return `<article class="app-friends-proj-card">
                              <header>
                                <div>
                                  <button type="button" class="record-title-btn mono" style="font-size:1rem;font-weight:800" data-inspect-entity="friends.project" data-inspect-record="${esc(p.id)}">${esc(pAlias)}</button>
                                  <div class="activity-meta">
                                    ${esc(formatOpennessLabel(vis))}${p.data?.circleRef ? ` · ${esc(ui.resolveRefAlias("friends.circle", String(p.data.circleRef)))}` : ""}${p.data?.targetDate ? ` · Target ${esc(p.data.targetDate)}` : ""}
                                  </div>
                                </div>
                                <div class="row-actions-cell">
                                  <span class="badge ${stage === "done" || stage === "shipping" ? "badge-ok" : "badge-warn"}">${esc(stage)}</span>
                                  ${
                                    nextStage && state.schema?.intents?.["friends.updateProject"]
                                      ? `<button type="button" class="omnibar-chip" data-direct-intent="friends.updateProject" data-direct-payload="${advancePayload}" data-direct-toast="Moved ${esc(pAlias)} to ${esc(nextStage.next)}">${esc(nextStage.label)}</button>`
                                      : ""
                                  }
                                </div>
                              </header>

                              <p style="margin:0;font-size:0.88rem;line-height:1.45;color:var(--text)">${esc(p.data?.summary || "")}</p>

                              ${
                                p.data?.lookingFor
                                  ? `<div class="app-friends-looking"><strong>Looking for:</strong> ${esc(p.data.lookingFor)}</div>`
                                  : ""
                              }

                              <div style="display:flex;flex-direction:column;gap:0.4rem">
                                <div class="app-friends-peers">
                                  ${membersList
                                    .map((handle) => {
                                      const matchedContact = peerContacts.find(
                                        (c) => String(c.data?.alias || "").toLowerCase() === handle.toLowerCase(),
                                      );
                                      const isAcq = matchedContact?.data?.closeness === "acquaintance";
                                      const dmKey = matchedContact
                                        ? `record:core.contact:${matchedContact.id}`
                                        : `dm:${handle.toLowerCase()}`;
                                      return `<button type="button" class="app-friends-peer-chip" data-open-chat-room="${esc(dmKey)}" data-room-label="${esc(handle)}" data-scope-kind="${matchedContact ? "record" : "workspace"}" data-target-entity="${matchedContact ? "core.contact" : ""}" data-target-record="${esc(matchedContact?.id || "")}" title="1-click message ${esc(handle)}">
                                        <span class="app-friends-peer-dot${isAcq ? " is-acq" : ""}">${esc(handle.replace(/^[@#]/, "").slice(0, 1).toUpperCase())}</span>
                                        <span class="mono">${esc(handle)}</span>
                                        <span aria-hidden="true">💬</span>
                                      </button>`;
                                    })
                                    .join("")}
                                </div>

                                ${
                                  unjoinedPeers.length > 0
                                    ? `<div class="app-friends-peers">
                                        ${unjoinedPeers
                                          .map((c) => {
                                            const cAlias = String(c.data?.alias || c.id);
                                            const ring = String(c.data?.closeness || "close");
                                            return renderInviteCopyBtnHtml(
                                              esc,
                                              {
                                                recipientAlias: cAlias,
                                                recipientRef: c.id,
                                                closeness: ring,
                                                projectRef: p.id,
                                                roomKey,
                                              },
                                              `+ Invite ${esc(cAlias)} <span class="activity-meta">(${esc(ring)})</span>`,
                                              "omnibar-chip",
                                            );
                                          })
                                          .join("")}
                                      </div>`
                                    : ""
                                }
                              </div>

                              <footer>
                                <div class="row-actions-cell" style="flex-wrap:wrap">
                                  <button
                                    type="button"
                                    class="btn btn-primary btn-sm"
                                    data-open-chat-room="${esc(roomKey)}"
                                    data-room-label="${esc(pAlias)}"
                                    data-scope-kind="record"
                                    data-target-entity="friends.project"
                                    data-target-record="${esc(p.id)}"
                                  >💬 Project Chat${msgCount > 0 ? ` (${msgCount})` : ""}</button>
                                  ${
                                    !isMeJoined && state.schema?.intents?.["friends.joinProject"]
                                      ? `<button type="button" class="btn btn-secondary btn-sm" data-direct-intent="friends.joinProject" data-direct-payload="${joinPayload}" data-direct-toast="Joined ${esc(pAlias)}">+ Join</button>`
                                      : ""
                                  }
                                </div>
                                ${renderInviteCopyBtnHtml(
                                  esc,
                                  { projectRef: p.id, roomKey, skipIntent: true },
                                  "🔗 1-Click Invite",
                                  "btn btn-secondary btn-sm",
                                )}
                              </footer>
                            </article>`;
                          })
                          .join("")}
                      </div>`
                }
              </section>

              <section aria-label="Friends and acquaintances" style="display:flex;flex-direction:column;gap:0.75rem">
                <div class="row-actions-cell" style="justify-content:space-between;flex-wrap:wrap">
                  <div class="surface-title-inline">
                    <h2 style="margin:0;font-size:1.02rem">Friends &amp; Acquaintances</h2>
                    <span class="badge">${peerContacts.length}</span>
                  </div>
                  <div class="filter-pills" role="group" aria-label="Filter by closeness">
                    <button type="button" class="filter-pill" data-peer-ring="all" aria-pressed="${activePeerRingFilter === "all"}">All (${peerContacts.length})</button>
                    <button type="button" class="filter-pill" data-peer-ring="acquaintance" aria-pressed="${activePeerRingFilter === "acquaintance"}">Acquaintances (${acqCount})</button>
                    <button type="button" class="filter-pill" data-peer-ring="close" aria-pressed="${activePeerRingFilter === "close"}">Close &amp; Inner</button>
                    <button type="button" class="filter-pill" data-peer-ring="crew" aria-pressed="${activePeerRingFilter === "crew"}">Crew</button>
                    <button type="button" class="filter-pill" data-peer-ring="invited" aria-pressed="${activePeerRingFilter === "invited"}">Invited</button>
                  </div>
                </div>

                ${
                  filteredPeers.length === 0
                    ? `<div class="card" style="padding:1rem;text-align:center"><p class="page-desc" style="margin:0">No peers in this ring yet — use the one-click invite bar above to add a friend or acquaintance.</p></div>`
                    : `<div class="app-friends-roster-grid">
                        ${filteredPeers
                          .map((c) => {
                            const alias = String(c.data?.alias || c.id);
                            const ring = String(c.data?.closeness || "close");
                            const isAcq = ring === "acquaintance";
                            const dmRoomKey = `record:core.contact:${c.id}`;
                            const dmCount = countRoomMessages(state, dmRoomKey);
                            const invStatus = String(c.data?.inviteStatus || "active");
                            const pendingInvite = invites.find(
                              (inv) =>
                                inv.data?.status === "sent" &&
                                (inv.data?.recipientRef === c.id ||
                                  String(inv.data?.recipientAlias || "").toLowerCase() === alias.toLowerCase()),
                            );

                            return `<article class="app-friends-peer-card${isAcq ? " is-acquaintance" : ""}">
                              <header>
                                <div class="row-actions-cell">
                                  <span class="app-friends-peer-dot${isAcq ? " is-acq" : ""}" style="inline-size:1.85rem;block-size:1.85rem;font-size:0.75rem">${esc(alias.replace(/^[@#]/, "").slice(0, 1).toUpperCase())}</span>
                                  <div>
                                    <button type="button" class="record-title-btn mono" data-inspect-entity="core.contact" data-inspect-record="${esc(c.id)}">${esc(alias)}</button>
                                    <div class="activity-meta">
                                      ${esc(ring)}${c.data?.friendCircleRef ? ` · ${esc(ui.resolveRefAlias("friends.circle", String(c.data.friendCircleRef)))}` : ""}
                                    </div>
                                  </div>
                                </div>
                                <span class="badge ${invStatus === "invited" ? "badge-warn" : "badge-ok"}">${esc(invStatus === "invited" ? "invited" : ring)}</span>
                              </header>

                              ${
                                c.data?.peerSkills || c.data?.notes
                                  ? `<p style="margin:0;font-size:0.78rem;color:var(--text-secondary)">${c.data?.peerSkills ? `<strong class="mono">${esc(c.data.peerSkills)}</strong> ` : ""}${c.data?.notes ? esc(c.data.notes) : ""}</p>`
                                  : ""
                              }

                              <footer>
                                <button
                                  type="button"
                                  class="btn btn-primary btn-sm"
                                  data-open-chat-room="${esc(dmRoomKey)}"
                                  data-room-label="${esc(alias)}"
                                  data-scope-kind="record"
                                  data-target-entity="core.contact"
                                  data-target-record="${esc(c.id)}"
                                >💬 Message${dmCount > 0 ? ` (${dmCount})` : ""}</button>
                                ${renderInviteCopyBtnHtml(
                                  esc,
                                  {
                                    recipientAlias: alias,
                                    recipientRef: c.id,
                                    closeness: ring,
                                    ...(pendingInvite?.id ? { inviteId: pendingInvite.id, skipIntent: true } : {}),
                                    roomKey: dmRoomKey,
                                  },
                                  pendingInvite ? "🔗 Resend Invite" : "✉ 1-Click Invite",
                                  "btn btn-secondary btn-sm",
                                )}
                              </footer>
                            </article>`;
                          })
                          .join("")}
                      </div>`
                }
              </section>
            </div>

            ${
              hasChat
                ? `<aside class="app-friends-chat-col" aria-label="Live project and direct message chat">
                    <div class="app-friends-chat-head">
                      <div class="row-actions-cell" style="justify-content:space-between">
                        <div>
                          <strong class="mono" style="font-size:0.9rem">💬 ${esc(activeChat.roomLabel)}</strong>
                          <span class="badge" style="margin-inline-start:0.35rem">${esc(activeChat.targetEntityId === "friends.project" ? "Project Chat" : activeChat.targetEntityId === "core.contact" ? "Direct Message" : "Channel")}</span>
                        </div>
                        <div class="row-actions-cell">
                          ${renderInviteCopyBtnHtml(
                            esc,
                            {
                              skipIntent: true,
                              roomKey: activeChat.roomKey,
                              ...(activeChat.targetEntityId === "friends.project" ? { projectRef: activeChat.targetRecordId } : {}),
                            },
                            "✉ Invite",
                            "omnibar-chip",
                          )}
                          <button type="button" class="omnibar-chip" data-open-chat-room="${esc(activeChat.roomKey)}" data-room-label="${esc(activeChat.roomLabel || activeChat.roomKey)}" data-scope-kind="${esc(activeChat.scopeKind || "workspace")}" data-target-entity="${esc(activeChat.targetEntityId || "")}" data-target-record="${esc(activeChat.targetRecordId || "")}">Full Chats ↗</button>
                        </div>
                      </div>
                      <div class="app-friends-chat-rooms" role="group" aria-label="Quick switch chat room">
                        ${quickChatRooms
                          .map((r) => {
                            const isCur = r.roomKey === activeChat.roomKey;
                            const cnt = countRoomMessages(state, r.roomKey);
                            return `<button
                              type="button"
                              class="app-friends-room-chip mono"
                              aria-pressed="${isCur}"
                              data-open-chat-room="${esc(r.roomKey)}"
                              data-room-label="${esc(r.roomLabel)}"
                              data-scope-kind="${esc(r.scopeKind)}"
                              data-target-entity="${esc(r.targetEntityId)}"
                              data-target-record="${esc(r.targetRecordId)}"
                            >${esc(r.roomLabel)}${cnt > 0 ? ` · ${cnt}` : ""}</button>`;
                          })
                          .join("")}
                      </div>
                    </div>
                    <sc-chat-pane
                      mode="block"
                      room-key="${esc(activeChat.roomKey)}"
                      room-label="${esc(activeChat.roomLabel)}"
                      scope-kind="${esc(activeChat.scopeKind)}"
                      target-entity="${esc(activeChat.targetEntityId || "")}"
                      target-record="${esc(activeChat.targetRecordId || "")}"
                    ></sc-chat-pane>
                  </aside>`
                : ""
            }
          </div>
        </div>`;
    },
    mount(root) {
      root.querySelectorAll("[data-proj-filter]").forEach((btn) => {
        btn.addEventListener("click", () => {
          activeProjectFilter = btn.dataset.projFilter || "all";
          ui.renderView();
        });
      });

      root.querySelectorAll("[data-peer-ring]").forEach((btn) => {
        btn.addEventListener("click", () => {
          activePeerRingFilter = btn.dataset.peerRing || "all";
          ui.renderView();
        });
      });

      const projForm = root.querySelector("#friends-inline-project-form");
      projForm?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const rawAlias = (root.querySelector("#proj-q-alias")?.value || "").trim();
        const summary = (root.querySelector("#proj-q-summary")?.value || "").trim();
        const visibility = root.querySelector("#proj-q-visibility")?.value || "acquaintances-welcome";
        if (!rawAlias || !summary) return;
        const alias = rawAlias.startsWith("#") ? rawAlias : `#${rawAlias.toLowerCase().replace(/\s+/g, "-")}`;
        const firstCircle = Object.keys(ui.getState().projection?.entities?.["friends.circle"] || {})[0] || "";
        try {
          const res = await ui.dispatchIntent("friends.createProject", {
            alias,
            summary,
            visibility,
            stage: "active",
            ...(firstCircle ? { circleRef: firstCircle } : {}),
            effectiveDate: ui.todayIso(),
          });
          projForm.reset();
          const createdId = res?.events?.[0]?.id || "";
          if (createdId) {
            ui.openChatRoom({
              roomKey: `record:friends.project:${createdId}`,
              roomLabel: alias,
              scopeKind: "record",
              targetEntityId: "friends.project",
              targetRecordId: createdId,
            });
          }
          ui.toast(`Started project ${alias} & opened its chat room!`, "success");
        } catch (err) {
          ui.toast(err.message, "error");
        }
      });

      const invForm = root.querySelector("#friends-inline-invite-form");
      invForm?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const rawHandle = (root.querySelector("#inv-q-alias")?.value || "").trim();
        if (!rawHandle) return;
        const closeness = root.querySelector("#inv-q-closeness")?.value || "acquaintance";
        const projectRef = root.querySelector("#inv-q-project")?.value || "";
        const submitBtn = root.querySelector("#inv-q-submit-btn");
        const firstCircle = Object.keys(ui.getState().projection?.entities?.["friends.circle"] || {})[0] || "";
        const result = await ui.oneClickInvite(
          {
            recipientAlias: rawHandle,
            closeness,
            ...(projectRef ? { projectRef } : {}),
            ...(firstCircle ? { circleRef: firstCircle } : {}),
          },
          submitBtn,
        );
        if (result?.ok !== false) {
          invForm.reset();
        }
      });
    },
  });

  ui.registerViewOverride?.("friends.project", "friends-projects");

  // =========================================================================
  // SLOT 2: Crew Circles, Borrowed Gear & Shared Split Tabs
  // =========================================================================
  ui.registerSlot("friends-hub", {
    label: "Circles",
    appliesTo: (def) => def.id === "friends.circle",
    render(_entityId, ctx) {
      const state = ui.getState();
      const esc = ui.escapeHtml;
      const today = ui.todayIso();
      const circles = [...ctx.records];
      const contacts = Object.values(state.projection?.entities?.["core.contact"] || {});
      const loans = Object.values(state.projection?.entities?.["friends.loan"] || {}).sort((a, b) =>
        (a.data?.status === "out" ? 0 : 1) - (b.data?.status === "out" ? 0 : 1),
      );
      const tabs = Object.values(state.projection?.entities?.["friends.tab"] || {}).sort((a, b) =>
        (a.data?.status === "open" ? 0 : 1) - (b.data?.status === "open" ? 0 : 1),
      );
      const reciprocity = state.projection?.registers?.["friends.reciprocityLedger"] || [];
      const outLoansCount = loans.filter((l) => l.data?.status === "out").length;
      const openTabsCount = tabs.filter((t) => t.data?.status === "open").length;

      return `
        <div class="app-friends-shell">
          <div class="surface-bar">
            <div class="surface-title-inline">
              <h1>Circles, Tabs &amp; Gear</h1>
              <span class="badge">${circles.length} circles${outLoansCount > 0 ? ` · ${outLoansCount} gear out` : ""}${openTabsCount > 0 ? ` · ${openTabsCount} open tabs` : ""}</span>
            </div>
            <div class="row-actions-cell">
              <form id="friends-inline-circle-form" class="row-actions-cell">
                <input id="friends-q-circle" type="text" class="omnibar-select mono" placeholder="+ #circle" aria-label="New circle handle" required>
                <button type="submit" class="btn btn-secondary btn-sm">Add Circle</button>
              </form>
            </div>
          </div>

          ${
            circles.length > 0
              ? `<section class="app-friends-ribbon" aria-label="Friend circles">
                  ${circles
                    .map((c) => {
                      const members = contacts.filter((p) => String(p.data?.friendCircleRef || "") === c.id);
                      return `<article class="app-friends-circle-pill">
                        <div class="app-friends-top">
                          <div>
                            <button type="button" class="record-title-btn mono" data-inspect-entity="friends.circle" data-inspect-record="${esc(c.id)}">${esc(c.data?.alias || c.id)}</button>
                            <div class="activity-meta">${esc(c.data?.cadence || "weekly")}${c.data?.areaTag ? ` · ${esc(c.data.areaTag)}` : ""}</div>
                          </div>
                          <div class="row-actions-cell">
                            ${state.schema?.intents?.["friends.connectPeer"] ? `<button type="button" class="omnibar-chip" data-intent="friends.connectPeer" data-prefill="${esc(JSON.stringify({ circleRef: c.id }))}">+ Peer</button>` : ""}
                            ${renderInviteCopyBtnHtml(esc, { circleRef: c.id, skipIntent: true }, "✉ Invite", "omnibar-chip")}
                          </div>
                        </div>
                        <div class="app-friends-peers">
                          ${
                            members.length === 0
                              ? `<span class="hint">No peers yet</span>`
                              : members
                                  .map((m) => {
                                    const alias = String(m.data?.alias || m.id);
                                    const isAcq = m.data?.closeness === "acquaintance";
                                    const dmRoom = `record:core.contact:${m.id}`;
                                    return `<button type="button" class="app-friends-peer-chip" data-open-chat-room="${esc(dmRoom)}" data-room-label="${esc(alias)}" data-scope-kind="record" data-target-entity="core.contact" data-target-record="${esc(m.id)}" title="1-click message ${esc(alias)}">
                                      <span class="app-friends-peer-dot${isAcq ? " is-acq" : ""}">${esc(alias.replace(/^@/, "").slice(0, 1).toUpperCase())}</span>
                                      <span>${esc(alias)}</span>
                                      <span aria-hidden="true">💬</span>
                                    </button>`;
                                  })
                                  .join("")
                          }
                        </div>
                      </article>`;
                    })
                    .join("")}
                </section>`
              : ""
          }

          <div class="app-friends-table">
            <section class="app-friends-zone" aria-label="Borrowed Gear">
              <div class="app-friends-zone-head">
                <span>Borrowed Gear (${outLoansCount} out)</span>
              </div>

              ${
                contacts.length >= 2 && state.schema?.intents?.["friends.lendItem"]
                  ? `<form id="friends-inline-loan-form" class="inline-create-strip" aria-label="Quick lend gear">
                      <input id="loan-q-item" type="text" class="mono" placeholder="#camp-stove" aria-label="Item handle" required>
                      <select id="loan-q-lender" aria-label="Lender">
                        ${contacts.map((c) => `<option value="${esc(c.id)}">From ${esc(c.data?.alias || c.id)}</option>`).join("")}
                      </select>
                      <select id="loan-q-borrower" aria-label="Borrower">
                        ${contacts.map((c, idx) => `<option value="${esc(c.id)}" ${idx === 1 ? "selected" : ""}>To ${esc(c.data?.alias || c.id)}</option>`).join("")}
                      </select>
                      <button type="submit" class="btn btn-primary btn-sm">Lend</button>
                    </form>`
                  : ""
              }

              ${
                loans.length === 0
                  ? `<p class="hint" style="margin:0">No borrowed gear right now.</p>`
                  : loans
                      .map((l) => {
                        const isOut = l.data?.status === "out";
                        const lender = ui.resolveRefAlias("core.contact", String(l.data?.lenderRef || ""));
                        const borrower = ui.resolveRefAlias("core.contact", String(l.data?.borrowerRef || ""));
                        const retPayload = esc(JSON.stringify({ loanId: l.id, effectiveDate: today }));
                        return `<article class="app-friends-card">
                          <div class="app-friends-top">
                            <div>
                              <button type="button" class="record-title-btn mono" data-inspect-entity="friends.loan" data-inspect-record="${esc(l.id)}">${esc(l.data?.itemAlias || l.id)}</button>
                              <div class="activity-meta mono">${esc(lender)} → ${esc(borrower)}</div>
                            </div>
                            <span class="badge ${isOut ? "badge-warn" : "badge-ok"}">${esc(l.data?.status || "out")}</span>
                          </div>
                          <div class="app-friends-foot">
                            <span class="activity-meta">${l.data?.dueDate ? `Due ${esc(l.data.dueDate)}` : "Shared gear"}</span>
                            ${
                              isOut && state.schema?.intents?.["friends.returnItem"]
                                ? `<button type="button" class="btn btn-primary btn-sm" data-direct-intent="friends.returnItem" data-direct-payload="${retPayload}" data-direct-toast="Marked ${esc(l.data?.itemAlias || "gear")} returned">✓ Returned</button>`
                                : ""
                            }
                          </div>
                        </article>`;
                      })
                      .join("")
              }
            </section>

            <section class="app-friends-zone" aria-label="Shared Tabs">
              <div class="app-friends-zone-head">
                <span>Shared Tabs (${openTabsCount} open)</span>
              </div>

              ${
                contacts.length >= 2 && state.schema?.intents?.["friends.logTab"]
                  ? `<form id="friends-inline-tab-form" class="inline-create-strip" aria-label="Quick split tab">
                      <select id="tab-q-from" aria-label="Paid by">
                        ${contacts.map((c) => `<option value="${esc(c.id)}">${esc(c.data?.alias || c.id)} paid</option>`).join("")}
                      </select>
                      <select id="tab-q-to" aria-label="For peer">
                        ${contacts.map((c, idx) => `<option value="${esc(c.id)}" ${idx === 1 ? "selected" : ""}>for ${esc(c.data?.alias || c.id)}</option>`).join("")}
                      </select>
                      <input id="tab-q-sum" type="text" placeholder="Dinner / tickets…" aria-label="Summary" required>
                      <input id="tab-q-amt" type="number" min="1" step="0.01" placeholder="$" aria-label="Amount" required>
                      <button type="submit" class="btn btn-primary btn-sm">Split</button>
                    </form>`
                  : ""
              }

              ${
                reciprocity.length > 0
                  ? `<div class="app-friends-peers">
                      ${reciprocity
                        .map((r) => {
                          const v = r.values || {};
                          const net = Number(v.netBalance || 0);
                          return `<span class="badge mono">${esc(v.peerAlias || r.groupKey)}: ${net >= 0 ? "+" : ""}${esc(ui.formatCurrency(net))}</span>`;
                        })
                        .join("")}
                    </div>`
                  : ""
              }

              ${
                tabs.length === 0
                  ? `<p class="hint" style="margin:0">No open tabs — split dinner, rides, or tickets above.</p>`
                  : tabs
                      .map((t) => {
                        const isOpen = t.data?.status === "open";
                        const fromAlias = ui.resolveRefAlias("core.contact", String(t.data?.fromContactRef || ""));
                        const toAlias = ui.resolveRefAlias("core.contact", String(t.data?.toContactRef || ""));
                        const setPayload = esc(JSON.stringify({ tabId: t.id, effectiveDate: today }));
                        return `<article class="app-friends-card is-receipt">
                          <div class="app-friends-top">
                            <div>
                              <button type="button" class="record-title-btn mono" data-inspect-entity="friends.tab" data-inspect-record="${esc(t.id)}">${esc(t.data?.tabCode || t.id)}</button>
                              <div class="activity-meta">${esc(t.data?.summary || t.data?.favorKind || "split")}</div>
                            </div>
                            <span class="app-friends-amt">${esc(ui.formatCurrency(t.data?.amount || 0))}</span>
                          </div>
                          <div class="app-friends-foot">
                            <span class="activity-meta mono">${esc(fromAlias)} → ${esc(toAlias)}</span>
                            ${
                              isOpen && state.schema?.intents?.["friends.settleTab"]
                                ? `<button type="button" class="btn btn-primary btn-sm" data-direct-intent="friends.settleTab" data-direct-payload="${setPayload}" data-direct-toast="Settled ${esc(t.data?.tabCode || "tab")}">✓ Settle</button>`
                                : `<span class="badge badge-ok">settled</span>`
                            }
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
      const circleForm = root.querySelector("#friends-inline-circle-form");
      circleForm?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const raw = (root.querySelector("#friends-q-circle")?.value || "").trim();
        if (!raw) return;
        const alias = raw.startsWith("#") ? raw : `#${raw.toLowerCase().replace(/\s+/g, "-")}`;
        try {
          await ui.dispatchIntent("friends.createCircle", { alias, cadence: "weekly" });
          ui.toast(`Created crew ${alias}.`, "success");
        } catch (err) {
          ui.toast(err.message);
        }
      });

      const loanForm = root.querySelector("#friends-inline-loan-form");
      loanForm?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const rawItem = (root.querySelector("#loan-q-item")?.value || "").trim();
        if (!rawItem) return;
        const itemAlias = rawItem.startsWith("#") ? rawItem : `#${rawItem.toLowerCase().replace(/\s+/g, "-")}`;
        const lenderRef = root.querySelector("#loan-q-lender")?.value || "";
        const borrowerRef = root.querySelector("#loan-q-borrower")?.value || "";
        const today = ui.todayIso();
        try {
          await ui.dispatchIntent("friends.lendItem", {
            itemAlias,
            lenderRef,
            borrowerRef,
            dueDate: ui.addDaysIso(7, today),
            effectiveDate: today,
          });
          ui.toast(`Logged ${itemAlias} on loan.`, "success");
        } catch (err) {
          ui.toast(err.message);
        }
      });

      const tabForm = root.querySelector("#friends-inline-tab-form");
      tabForm?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const state = ui.getState();
        const count = Object.keys(state.projection?.entities?.["friends.tab"] || {}).length + 101;
        const fromContactRef = root.querySelector("#tab-q-from")?.value || "";
        const toContactRef = root.querySelector("#tab-q-to")?.value || "";
        const summary = (root.querySelector("#tab-q-sum")?.value || "").trim();
        const amount = Number(root.querySelector("#tab-q-amt")?.value || 0);
        const firstCircle = Object.keys(state.projection?.entities?.["friends.circle"] || {})[0] || "";
        if (!summary || !amount) return;
        try {
          await ui.dispatchIntent("friends.logTab", {
            tabCode: `TAB-${count}`,
            ...(firstCircle ? { circleRef: firstCircle } : {}),
            fromContactRef,
            toContactRef,
            favorKind: "split",
            amount,
            summary,
            effectiveDate: ui.todayIso(),
          });
          ui.toast(`Logged TAB-${count}.`, "success");
        } catch (err) {
          ui.toast(err.message);
        }
      });
    },
  });

  ui.registerViewOverride?.("friends.circle", "friends-hub");

  ui.registerInboxProvider("friends", (state, push) => {
    const entities = state.projection?.entities || {};
    const intents = state.schema?.intents || {};
    for (const inv of Object.values(entities["friends.invite"] || {})) {
      if (inv.data?.status !== "sent") continue;
      const projLabel = inv.data.projectRef
        ? ui.resolveRefAlias("friends.project", String(inv.data.projectRef))
        : "workspace";
      push({
        id: `friends:invite:${inv.id}`,
        key: `friends:invite:${inv.id}:${inv.data.status}`,
        priority: "review",
        score: 64,
        entityId: "friends.invite",
        recordId: inv.id,
        entityLabel: "Invites",
        title: `Pending invite for ${inv.data.recipientAlias || inv.id} (${inv.data.closeness || "acquaintance"})`,
        reason: `Invited to ${projLabel}.`,
        meta: inv.data.inviteCode || "Invite",
        primaryAction: intents["friends.acceptInvite"]
          ? { label: "Mark Joined", intentId: "friends.acceptInvite", prefill: { inviteId: inv.id } }
          : { label: "Open Projects", nav: "entity:friends.project" },
        secondaryNav: "entity:friends.project",
      });
    }
    for (const loan of Object.values(entities["friends.loan"] || {})) {
      if (loan.data?.status !== "out") continue;
      const borrower = ui.resolveRefAlias("core.contact", String(loan.data.borrowerRef || ""));
      push({
        id: `friends:loan:${loan.id}`,
        key: `friends:loan:${loan.id}:${loan.data.status}`,
        priority: "todo",
        score: 68,
        entityId: "friends.loan",
        recordId: loan.id,
        entityLabel: "Gear Shelf",
        title: `Gear out: ${loan.data.itemAlias || loan.id} with ${borrower}`,
        reason: `Due back ${loan.data.dueDate || "soon"}.`,
        meta: loan.data.dueDate || "Out",
        primaryAction: intents["friends.returnItem"]
          ? { label: "Returned", intentId: "friends.returnItem", prefill: { loanId: loan.id } }
          : { label: "Open Crew", nav: "entity:friends.circle" },
        secondaryNav: "entity:friends.circle",
      });
    }
    for (const tab of Object.values(entities["friends.tab"] || {})) {
      if (tab.data?.status !== "open") continue;
      const fromAlias = ui.resolveRefAlias("core.contact", String(tab.data.fromContactRef || ""));
      const toAlias = ui.resolveRefAlias("core.contact", String(tab.data.toContactRef || ""));
      push({
        id: `friends:tab:${tab.id}`,
        key: `friends:tab:${tab.id}:${tab.data.status}`,
        priority: "review",
        score: 60,
        entityId: "friends.tab",
        recordId: tab.id,
        entityLabel: "Split Tabs",
        title: `Open tab ${tab.data.tabCode || tab.id}: ${ui.formatCurrency(tab.data.amount || 0)}`,
        reason: `${fromAlias} covered for ${toAlias} (${tab.data.summary || tab.data.favorKind || "split"}).`,
        meta: tab.data.favorKind || "tab",
        primaryAction: intents["friends.settleTab"]
          ? { label: "Settle", intentId: "friends.settleTab", prefill: { tabId: tab.id } }
          : { label: "Open Crew", nav: "entity:friends.circle" },
        secondaryNav: "entity:friends.circle",
      });
    }
  });

  // =========================================================================
  // WHOLE-UI SHELL: Friends & Acquaintances Projects + Chats Space
  // =========================================================================
  ui.registerShell?.("crew", {
    appId: "friends",
    label: "Friends & Projects",
    tagline: "Friends & acquaintances projects, live chats & DMs, 1-click invites, tabs & gear",
    priority: 92,
    accent: "#7c3aed",
    accentDark: "#a78bfa",
    claimedEntities: [
      "friends.project",
      "friends.invite",
      "friends.circle",
      "friends.loan",
      "friends.tab",
    ],
    appliesTo: (st) => Boolean(st?.schema?.entities?.["friends.circle"]),
    render(state, ctx) {
      const esc = ui.escapeHtml;
      const ents = state.schema?.entities || {};
      const reciprocity = state.projection?.registers?.["friends.reciprocityLedger"] || [];
      let activeTab = ctx.tab || "home";
      if (activeTab === "projects") activeTab = "home";
      if (activeTab === "tabs" || activeTab === "gear") activeTab = "tabs-gear";
      let mountView = ents["friends.project"] ? "entity:friends.project" : "entity:friends.circle";

      if (ctx.requestedView) {
        if (ctx.requestedView === "entity:friends.project") activeTab = "home";
        else if (ctx.requestedView === "entity:friends.circle") activeTab = "tabs-gear";
        else if (ctx.requestedView === "entity:friends.invite") {
          activeTab = "invites";
          mountView = "entity:friends.invite";
        } else {
          activeTab = `ext:${ctx.requestedView}`;
          mountView = ctx.requestedView;
        }
      } else if (!["home", "tabs-gear", "invites"].includes(activeTab)) {
        activeTab = "home";
      }

      if (!ctx.requestedView) {
        if (activeTab === "tabs-gear") mountView = "entity:friends.circle";
        else if (activeTab === "invites" && ents["friends.invite"]) mountView = "entity:friends.invite";
        else mountView = ents["friends.project"] ? "entity:friends.project" : "entity:friends.circle";
      }

      return `
        <div class="has-bottom-nav" style="display:flex;flex-direction:column;min-block-size:calc(100dvh - 2.6rem)" data-crew-mount="${esc(mountView)}">
          <div class="shell-subbar">
            <nav class="shell-pill-nav row-actions-cell" style="flex-wrap:wrap" aria-label="Friends and projects navigation">
              <button type="button" class="filter-pill" data-shell-tab="home"${activeTab === "home" ? ' aria-current="page"' : ""}>Projects &amp; Chats</button>
              <button type="button" class="filter-pill" data-shell-tab="tabs-gear"${activeTab === "tabs-gear" ? ' aria-current="page"' : ""}>Tabs &amp; Gear</button>
            </nav>

            <div class="row-actions-cell" style="flex-wrap:wrap">
              ${
                reciprocity.length > 0
                  ? reciprocity
                      .slice(0, 2)
                      .map((r) => {
                        const net = Number(r.values?.netBalance || 0);
                        return `<span class="badge ${net >= 0 ? "badge-ok" : "badge-warn"} mono">${esc(r.values?.peerAlias || r.groupKey)} ${net >= 0 ? "+" : ""}${esc(ui.formatCurrency(net))}</span>`;
                      })
                      .join("")
                  : ""
              }
              ${renderInviteCopyBtnHtml(esc, { skipIntent: true }, "✉ Invite Link", "btn btn-secondary btn-sm")}
            </div>
          </div>

          <div id="crew-shell-stage" class="shell-stage-container" style="max-inline-size:1360px;inline-size:100%;margin-inline:auto;padding:1.1rem 1.25rem 2.5rem"></div>

          <nav class="shell-bottom-nav" aria-label="Friends mobile navigation">
            <button type="button" data-shell-tab="home"${activeTab === "home" ? ' aria-current="page"' : ""}><span>Projects</span></button>
            <button type="button" data-shell-tab="tabs-gear"${activeTab === "tabs-gear" ? ' aria-current="page"' : ""}><span>Tabs &amp; Gear</span></button>
          </nav>
        </div>`;
    },
    mount(root) {
      const mv = root.querySelector("[data-crew-mount]")?.dataset?.crewMount || "entity:friends.project";
      ui.mountSurface?.(root.querySelector("#crew-shell-stage"), mv);
    },
  });
}

export function mountUi(scope, scopedUi) {
  if (scope?.signal?.aborted || !scopedUi) return;
  _scopedUi = scopedUi;
  scope?.trackDisposer?.(() => {
    if (_scopedUi === scopedUi) _scopedUi = null;
  });
  registerFriendsUI(scope);
}

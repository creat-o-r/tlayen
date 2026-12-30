// Self-registering Core Chat UI Module + Standard <sc-chat-pane> Web Component
// Projects a live conversation stream onto the Spatial Canvas, floating room ribbon in full view,
// and contextual live threads across dock, non-modal composer, and record inspector.

const typingPeers = new Map();
const typingTimers = new Map();
const EMBED_RE = /\[\[embed:([a-z0-9_.-]+):([a-zA-Z0-9_.-]+)\]\]/g;

const CHAT_STAGE_CSS = `
/* ---------- Whole-UI Messenger-First OS Shell ---------- */
.messenger-shell {
  display: grid;
  grid-template-columns: 240px minmax(0, 1fr);
  block-size: calc(100dvh - 2.6rem);
  overflow: hidden;
}
.messenger-shell.has-context-pane {
  grid-template-columns: 240px minmax(0, 1fr) minmax(300px, 390px);
}
.messenger-sidebar {
  background: color-mix(in srgb, var(--surface) 92%, var(--bg));
  border-inline-end: 1px solid var(--border);
  padding: 0.85rem 0.7rem;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  overflow-y: auto;
}
.messenger-room-btn {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.45rem;
  inline-size: 100%;
  padding: 0.42rem 0.62rem;
  border-radius: 9px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--text);
  font: inherit;
  font-size: 0.84rem;
  font-weight: 600;
  cursor: pointer;
  text-align: start;
}
.messenger-room-btn:hover {
  background: var(--surface-alt);
}
.messenger-room-btn[aria-current="true"],
.messenger-room-btn[aria-pressed="true"] {
  background: color-mix(in srgb, #0ea5e9 13%, var(--surface-alt));
  color: #0284c7;
  font-weight: 750;
}
.messenger-main {
  display: flex;
  flex-direction: column;
  min-inline-size: 0;
  min-block-size: 0;
  background: var(--surface);
}
.messenger-main sc-chat-pane {
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  min-block-size: 0;
}
.messenger-main sc-chat-pane .chat-stream {
  flex: 1 1 auto;
  max-block-size: none !important;
  min-block-size: 0;
}
.messenger-context-pane {
  border-inline-start: 1px solid var(--border);
  background: var(--bg);
  display: flex;
  flex-direction: column;
  min-inline-size: 0;
  min-block-size: 0;
  overflow-y: auto;
  padding: 0.85rem;
}
@media (max-width: 960px) {
  .messenger-shell.has-context-pane {
    grid-template-columns: 220px minmax(0, 1fr);
  }
  .messenger-context-pane {
    display: none;
  }
}
@media (max-width: 760px) {
  .messenger-shell,
  .messenger-shell.has-context-pane {
    grid-template-columns: minmax(0, 1fr);
    block-size: auto;
    min-block-size: calc(100dvh - 2.6rem);
    overflow: visible;
  }
}

.app-chat-stage {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
.app-chat-ribbon {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.45rem 0.75rem;
  padding: 0.48rem 0.65rem;
  border-radius: 16px;
  border: 1px solid var(--border);
  background: color-mix(in srgb, var(--surface) 90%, transparent);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
}
.app-chat-room-pills {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.28rem;
}
.app-chat-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  border: 1px solid transparent;
  background: transparent;
  color: var(--muted);
  border-radius: 999px;
  padding: 0.24rem 0.62rem;
  font: inherit;
  font-size: 0.79rem;
  font-weight: 600;
  cursor: pointer;
}
.app-chat-pill:hover {
  background: var(--surface-alt);
  color: var(--text);
}
.app-chat-pill.active {
  background: var(--brand);
  color: var(--brand-text);
}
.app-chat-inline-new {
  display: inline-flex;
  align-items: center;
  gap: 0.28rem;
}
.app-chat-inline-new input {
  inline-size: 8.5rem;
  border: 1px solid var(--border);
  border-radius: 999px;
  padding: 0.22rem 0.58rem;
  background: var(--bg);
  color: var(--text);
  font: inherit;
  font-size: 0.77rem;
}
.app-chat-canvas-card {
  border: 1px solid var(--border);
  border-radius: 18px;
  background: var(--surface);
  overflow: hidden;
  box-shadow: var(--shadow-sm);
}
.canvas-chat-wrap sc-chat-pane .chat-stream {
  max-block-size: 15.5rem;
}
textarea.sc-chat-input {
  field-sizing: content;
  min-block-size: 2.15rem;
  max-block-size: 6.5rem;
  resize: none;
  line-height: 1.4;
}
.messenger-mobile-bar {
  display: none;
  align-items: center;
  gap: 0.45rem;
  padding: 0.55rem 0.75rem;
  border-block-end: 1px solid var(--border);
  background: var(--surface);
  flex-wrap: wrap;
}
.messenger-room-contextbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.48rem 0.9rem;
  border-block-end: 1px solid var(--border);
  background: color-mix(in srgb, var(--surface) 92%, var(--bg));
  flex-wrap: wrap;
}
@media (max-width: 760px) {
  .messenger-mobile-bar {
    display: flex;
  }
}
`;

/** @type {any} */
let _scopedUi = null;
function getUI() {
  return _scopedUi;
}

function getRoomMessages(state, roomKey) {
  const all = Object.values(state?.projection?.entities?.["chat.message"] || {});
  return all
    .filter((m) => m.data?.retracted !== true && String(m.data?.roomKey || "#general") === String(roomKey))
    .sort((a, b) => String(a.createdAt || "").localeCompare(String(b.createdAt || "")));
}

function getRoomMessageCount(state, roomKey) {
  return getRoomMessages(state, roomKey).length;
}

function buildTypingText(roomKey) {
  const now = Date.now();
  const active = [];
  for (const [sid, info] of typingPeers.entries()) {
    if (now - info.at > 4500) {
      typingPeers.delete(sid);
      continue;
    }
    if (info.roomKey === roomKey) active.push(info.alias);
  }
  if (active.length === 0) return "";
  return `${active.join(", ")} ${active.length === 1 ? "is" : "are"} typing…`;
}

function getContextRoomForView(state, view) {
  const ui = getUI();
  if (view === "entity:collab.note" && state.activeNoteId) {
    return {
      roomKey: `record:collab.note:${state.activeNoteId}`,
      roomLabel: ui.resolveRefAlias("collab.note", state.activeNoteId),
      scopeKind: "record",
      targetEntityId: "collab.note",
      targetRecordId: state.activeNoteId,
    };
  }
  if (/^entity:[a-z0-9_.-]{1,56}$/.test(view)) {
    const entityId = view.slice("entity:".length);
    const def = state.schema?.entities?.[entityId];
    if (def && entityId !== "chat.channel") {
      return {
        roomKey: `entity:${entityId}`,
        roomLabel: `#${String(def.pluralLabel || entityId).toLowerCase().replace(/\s+/g, "-")}`,
        scopeKind: "entity",
        targetEntityId: entityId,
        targetRecordId: "",
      };
    }
  }
  if (view === "registers") {
    return { roomKey: "view:registers", roomLabel: "#ledgers", scopeKind: "view", targetEntityId: "", targetRecordId: "" };
  }
  if (view === "events") {
    return { roomKey: "view:events", roomLabel: "#history", scopeKind: "view", targetEntityId: "", targetRecordId: "" };
  }
  if (view === "schema") {
    return { roomKey: "view:schema", roomLabel: "#studio", scopeKind: "view", targetEntityId: "", targetRecordId: "" };
  }
  return { roomKey: "#general", roomLabel: "#general", scopeKind: "workspace", targetEntityId: "", targetRecordId: "" };
}

function collectAllRooms(state) {
  const rooms = new Map();
  for (const ch of Object.values(state.projection?.entities?.["chat.channel"] || {})) {
    const key = String(ch.data?.scopeKey || ch.data?.alias || "#general");
    rooms.set(key, {
      roomKey: key,
      roomLabel: String(ch.data?.alias || key),
      scopeKind: String(ch.data?.scopeKind || "workspace"),
      topic: String(ch.data?.topic || ""),
      targetEntityId: "",
      targetRecordId: "",
      group: "Channels",
    });
  }
  if (!rooms.has("#general")) {
    rooms.set("#general", {
      roomKey: "#general",
      roomLabel: "#general",
      scopeKind: "workspace",
      topic: "Workspace-wide conversation.",
      targetEntityId: "",
      targetRecordId: "",
      group: "Channels",
    });
  }
  for (const proj of Object.values(state.projection?.entities?.["friends.project"] || {})) {
    const key = `record:friends.project:${proj.id}`;
    rooms.set(key, {
      roomKey: key,
      roomLabel: String(proj.data?.alias || proj.id),
      scopeKind: "record",
      topic: String(proj.data?.summary || ""),
      targetEntityId: "friends.project",
      targetRecordId: proj.id,
      group: "Project Chats",
    });
  }
  for (const contact of Object.values(state.projection?.entities?.["core.contact"] || {})) {
    const key = `record:core.contact:${contact.id}`;
    const cType = String(contact.data?.type || "peer");
    if (cType === "peer" || cType === "partner" || contact.data?.closeness || contact.data?.friendCircleRef) {
      rooms.set(key, {
        roomKey: key,
        roomLabel: String(contact.data?.alias || contact.id),
        scopeKind: "record",
        topic: String(contact.data?.closeness || cType),
        targetEntityId: "core.contact",
        targetRecordId: contact.id,
        group: "Direct Messages",
      });
    }
  }
  for (const ent of Object.values(state.schema?.entities || {})) {
    if (ent.navHidden || ent.id === "chat.channel") continue;
    const key = `entity:${ent.id}`;
    rooms.set(key, {
      roomKey: key,
      roomLabel: `#${String(ent.pluralLabel || ent.id).toLowerCase().replace(/\s+/g, "-")}`,
      scopeKind: "entity",
      topic: ent.description,
      targetEntityId: ent.id,
      targetRecordId: "",
      group: "Lens Rooms",
    });
  }
  for (const m of Object.values(state.projection?.entities?.["chat.message"] || {})) {
    const key = String(m.data?.roomKey || "#general");
    if (!rooms.has(key)) {
      rooms.set(key, {
        roomKey: key,
        roomLabel: String(m.data?.roomLabel || key),
        scopeKind: String(m.data?.scopeKind || "record"),
        topic: "",
        targetEntityId: String(m.data?.targetEntityId || ""),
        targetRecordId: String(m.data?.targetRecordId || ""),
        group: m.data?.scopeKind === "view" ? "Lens Rooms" : "Active Threads",
      });
    }
  }
  const req = state.activeChatRoom;
  if (req?.roomKey && !rooms.has(req.roomKey)) {
    rooms.set(req.roomKey, {
      roomKey: String(req.roomKey),
      roomLabel: String(req.roomLabel || req.roomKey),
      scopeKind: String(req.scopeKind || "record"),
      topic: "",
      targetEntityId: String(req.targetEntityId || ""),
      targetRecordId: String(req.targetRecordId || ""),
      group: req.targetEntityId === "core.contact" ? "Direct Messages" : "Active Threads",
    });
  }
  return Array.from(rooms.values());
}

function scrollStreamToLatest(streamEl) {
  if (!streamEl) return;
  const latest = streamEl.querySelector(".chat-msg-latest");
  if (latest && (typeof CSS === "undefined" || !CSS.supports?.("scroll-initial-target", "nearest"))) {
    latest.scrollIntoView({ behavior: "instant", block: "end" });
  } else {
    streamEl.scrollTop = streamEl.scrollHeight;
  }
}

// ---------- Standard Web Component: <sc-chat-pane> ----------
class ScChatPane extends HTMLElement {
  constructor() {
    super();
    this._mountedRoomKey = "";
    this._mountedMode = "";
    this._embedOpen = false;
    this._kindFilter = "all";
    this._query = "";
  }

  static get observedAttributes() {
    return ["room-key", "room-label", "scope-kind", "target-entity", "target-record", "intent-context", "mode"];
  }

  connectedCallback() {
    this.render(true);
  }

  attributeChangedCallback() {
    if (this.isConnected) this.render(false);
  }

  get roomMeta() {
    return {
      roomKey: this.getAttribute("room-key") || "#general",
      roomLabel: this.getAttribute("room-label") || this.getAttribute("room-key") || "#general",
      scopeKind: this.getAttribute("scope-kind") || "workspace",
      targetEntityId: this.getAttribute("target-entity") || "",
      targetRecordId: this.getAttribute("target-record") || "",
      intentContext: this.getAttribute("intent-context") || "",
      mode: this.getAttribute("mode") || "dock",
    };
  }

  renderMessagesHtml(messages, meta, ui, state) {
    const esc = ui.escapeHtml;
    if (messages.length === 0) {
      return `<div class="chat-empty-msg">No messages in <strong>${esc(meta.roomLabel)}</strong> yet.</div>`;
    }
    const hasActivity = Boolean(state.schema?.intents?.["activity.schedule"]);
    return messages
      .map((m, idx) => {
        const isMine = String(m.data?.authorAlias || "").toLowerCase() === state.alias.toLowerCase();
        const isLatest = idx === messages.length - 1;
        const kind = String(m.data?.kind || "message");
        const kindBadge =
          kind !== "message"
            ? `<span class="badge ${kind === "decision" ? "badge-ok" : kind === "question" ? "badge-warn" : ""}">${esc(kind)}</span>`
            : "";
        const pinned = Boolean(m.data?.pinned);
        const time = m.createdAt ? new Date(m.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "";
        const actSummary = String(m.data?.body || "").replace(EMBED_RE, "").trim().slice(0, 72) || `Follow up on ${meta.roomLabel}`;
        return `
          <article class="chat-msg${isMine ? " is-mine" : ""}${pinned ? " is-pinned" : ""}${isLatest ? " chat-msg-latest" : ""}"${isLatest ? ' tabindex="-1"' : ""}>
            <div class="chat-msg-meta">
              ${ui.renderHandleChip(m.data?.authorAlias || "@peer")}
              ${kindBadge}
              ${pinned ? `<span class="badge badge-warn">Pinned</span>` : ""}
              <span class="chat-msg-time">${esc(time)}</span>
            </div>
            ${ui.renderTextWithEmbeds(m.data?.body || "", "chat-msg-body")}
            <div class="chat-msg-actions">
              <button type="button" class="link-btn chat-msg-action" data-chat-pin-id="${esc(m.id)}" data-chat-pin-next="${pinned ? "false" : "true"}">${pinned ? "Unpin" : "Pin"}</button>
              ${hasActivity ? `<button type="button" class="link-btn chat-msg-action" data-chat-quick-task="${esc(actSummary)}" data-chat-task-entity="${esc(m.data?.targetEntityId || meta.targetEntityId || "")}" data-chat-task-record="${esc(m.data?.targetRecordId || meta.targetRecordId || "")}">+ Task</button>` : ""}
              ${isMine && state.schema?.intents?.["chat.retractMessage"] ? `<button type="button" class="link-btn chat-msg-action" data-chat-retract-id="${esc(m.id)}">Retract</button>` : ""}
            </div>
          </article>`;
      })
      .join("");
  }

  wireStream(streamEl, ui) {
    streamEl.querySelectorAll("[data-chat-retract-id]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        btn.disabled = true;
        try {
          await ui.dispatchIntent("chat.retractMessage", { messageId: btn.dataset.chatRetractId });
        } catch (err) {
          ui.toast(err.message);
          btn.disabled = false;
        }
      });
    });
    streamEl.querySelectorAll("[data-chat-pin-id]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          await ui.dispatchIntent("chat.togglePin", {
            messageId: btn.dataset.chatPinId,
            pinned: btn.dataset.chatPinNext === "true",
          });
        } catch (err) {
          ui.toast(err.message);
        }
      });
    });
    streamEl.querySelectorAll("[data-chat-quick-task]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const state = ui.getState();
        btn.disabled = true;
        try {
          await ui.dispatchIntent("activity.schedule", {
            summary: btn.dataset.chatQuickTask || "Follow up",
            activityType: "todo",
            priority: "normal",
            dueDate: ui.todayIso(),
            assigneeAlias: state.alias,
            ...(btn.dataset.chatTaskEntity ? { targetEntityId: btn.dataset.chatTaskEntity } : {}),
            ...(btn.dataset.chatTaskRecord ? { targetRecordId: btn.dataset.chatTaskRecord } : {}),
            effectiveDate: ui.todayIso(),
          });
          ui.toast("Turned message into today's task.", "success");
        } catch (err) {
          ui.toast(err.message);
          btn.disabled = false;
        }
      });
    });
    streamEl.querySelectorAll("[data-embed-open]").forEach((btn) => {
      btn.addEventListener("click", () => ui.navigateTo(btn.dataset.embedOpen));
    });
  }

  renderEmbedPickerHtml(ui) {
    if (!this._embedOpen) return "";
    return ui.renderEmbedPickerHtml("data-insert-embed");
  }

  updateTyping() {
    const el = this.querySelector(".chat-typing-bar");
    if (el) el.textContent = buildTypingText(this.roomMeta.roomKey);
  }

  render(forceRebuild = false) {
    const ui = getUI();
    if (!ui) return;
    const state = ui.getState();
    if (!state?.schema?.entities?.["chat.message"]) {
      this.innerHTML = "";
      return;
    }
    const esc = ui.escapeHtml;
    const meta = this.roomMeta;
    const allMessages = getRoomMessages(state, meta.roomKey);
    const messages = allMessages.filter((m) => {
      if (meta.mode === "full") {
        if (this._kindFilter === "pinned" && !m.data?.pinned) return false;
        if (this._kindFilter !== "all" && this._kindFilter !== "pinned" && String(m.data?.kind || "message") !== this._kindFilter) return false;
        if (this._query && !`${m.data?.body || ""} ${m.data?.authorAlias || ""}`.toLowerCase().includes(this._query)) return false;
      }
      return true;
    });
    const pinnedMsgs = allMessages.filter((m) => m.data?.pinned);

    const sameMounted =
      !forceRebuild &&
      this._mountedRoomKey === meta.roomKey &&
      this._mountedMode === meta.mode &&
      this.querySelector(".chat-composer");
    if (sameMounted) {
      const stream = this.querySelector(".chat-stream");
      if (stream) {
        stream.innerHTML = this.renderMessagesHtml(messages, meta, ui, state);
        this.wireStream(stream, ui);
        scrollStreamToLatest(stream);
      }
      const pinnedWrap = this.querySelector(".chat-pinned-wrap");
      if (pinnedWrap) {
        pinnedWrap.innerHTML =
          pinnedMsgs.length > 0
            ? `<div class="chat-pinned-banner"><strong>Pinned:</strong> ${esc(String(pinnedMsgs[pinnedMsgs.length - 1].data?.body || "").replace(EMBED_RE, "[record]"))}</div>`
            : "";
      }
      this.updateTyping();
      return;
    }

    this._mountedRoomKey = meta.roomKey;
    this._mountedMode = meta.mode;

    const filterBar =
      meta.mode === "full"
        ? `<div class="chat-full-thread-head">
            <div class="row-actions-cell">
              <h2 class="mono">${esc(meta.roomLabel)}</h2>
            </div>
            <div class="inbox-toolbar-right">
              <div class="filter-pills" role="group" aria-label="Filter messages">
                <button type="button" class="filter-pill" data-sc-kind="all" aria-pressed="${this._kindFilter === "all"}">All (${allMessages.length})</button>
                <button type="button" class="filter-pill" data-sc-kind="pinned" aria-pressed="${this._kindFilter === "pinned"}">Pinned</button>
                <button type="button" class="filter-pill" data-sc-kind="decision" aria-pressed="${this._kindFilter === "decision"}">Decisions</button>
                <button type="button" class="filter-pill" data-sc-kind="question" aria-pressed="${this._kindFilter === "question"}">Questions</button>
              </div>
              <input class="sc-chat-search" type="search" value="${esc(this._query)}" placeholder="Filter messages…">
            </div>
          </div>`
        : "";

    this.className = `sc-chat-pane mode-${meta.mode}`;
    this.innerHTML = `
      ${filterBar}
      <div class="chat-pinned-wrap">
        ${
          pinnedMsgs.length > 0
            ? `<div class="chat-pinned-banner"><strong>Pinned:</strong> ${esc(String(pinnedMsgs[pinnedMsgs.length - 1].data?.body || "").replace(EMBED_RE, "[record]"))}</div>`
            : ""
        }
      </div>
      <div class="chat-stream${meta.mode === "full" ? " chat-stream-full" : ""}" role="log" aria-live="polite" aria-label="Messages in ${esc(meta.roomLabel)}">
        ${this.renderMessagesHtml(messages, meta, ui, state)}
      </div>
      <div class="chat-typing-bar" aria-live="polite">${esc(buildTypingText(meta.roomKey))}</div>
      <div class="chat-embed-wrap">${this.renderEmbedPickerHtml(ui)}</div>
      <form class="chat-composer">
        <div class="chat-composer-row">
          ${
            meta.mode !== "form"
              ? `<select class="chat-kind-select" aria-label="Message kind">
                  <option value="message">Msg</option>
                  <option value="decision">Decision</option>
                  <option value="question">Question</option>
                  <option value="handoff">Handoff</option>
                </select>`
              : ""
          }
          <button type="button" class="icon-btn chat-embed-toggle" title="Embed a record" aria-label="Embed record" aria-pressed="${this._embedOpen}">＋</button>
          <textarea class="sc-chat-input" rows="1" aria-label="Message in ${esc(meta.roomLabel)}" placeholder="Message ${esc(meta.roomLabel)}…" required></textarea>
          <button type="submit" class="btn btn-primary btn-sm">Send</button>
        </div>
      </form>`;

    const stream = this.querySelector(".chat-stream");
    if (stream) {
      this.wireStream(stream, ui);
      scrollStreamToLatest(stream);
    }

    this.querySelectorAll("[data-sc-kind]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._kindFilter = btn.dataset.scKind || "all";
        this.render(true);
      });
    });
    const searchEl = this.querySelector(".sc-chat-search");
    searchEl?.addEventListener("input", () => {
      this._query = searchEl.value.trim().toLowerCase();
      const pos = searchEl.selectionStart;
      this.render(true);
      const next = this.querySelector(".sc-chat-search");
      if (next) {
        next.focus();
        if (typeof pos === "number") next.setSelectionRange(pos, pos);
      }
    });

    const inputEl = this.querySelector(".sc-chat-input");
    const wireEmbedBtns = () => {
      this.querySelectorAll("[data-insert-embed]").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (inputEl) {
            const spacer = inputEl.value && !inputEl.value.endsWith(" ") ? " " : "";
            inputEl.value = `${inputEl.value}${spacer}${btn.dataset.insertEmbed} `;
            inputEl.focus();
          }
          this._embedOpen = false;
          const wrap = this.querySelector(".chat-embed-wrap");
          if (wrap) wrap.innerHTML = "";
        });
      });
    };
    wireEmbedBtns();

    this.querySelector(".chat-embed-toggle")?.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      this._embedOpen = !this._embedOpen;
      const wrap = this.querySelector(".chat-embed-wrap");
      if (wrap) {
        wrap.innerHTML = this.renderEmbedPickerHtml(ui);
        wireEmbedBtns();
      }
    });

    inputEl?.addEventListener("input", () => {
      ui.sendSignal("chat:typing", meta.roomKey, { typing: inputEl.value.trim().length > 0 });
      clearTimeout(typingTimers.get(meta.roomKey));
      typingTimers.set(
        meta.roomKey,
        setTimeout(() => ui.sendSignal("chat:typing", meta.roomKey, { typing: false }), 2200),
      );
    });

    const composerForm = this.querySelector(".chat-composer");
    inputEl?.addEventListener("keydown", (ke) => {
      if (ke.key === "Enter" && !ke.shiftKey) {
        ke.preventDefault();
        if (ui.isImeComposing(ke)) return;
        composerForm?.requestSubmit();
      }
    });

    composerForm?.addEventListener("submit", async (e) => {
      e.preventDefault();
      e.stopPropagation();
      const body = inputEl?.value.trim() || "";
      if (!body) return;
      const kind = this.querySelector(".chat-kind-select")?.value || "message";
      inputEl.disabled = true;
      try {
        await ui.dispatchIntent("chat.sendMessage", {
          roomKey: meta.roomKey,
          roomLabel: meta.roomLabel,
          scopeKind: meta.scopeKind,
          ...(meta.targetEntityId ? { targetEntityId: meta.targetEntityId } : {}),
          ...(meta.targetRecordId ? { targetRecordId: meta.targetRecordId } : {}),
          ...(meta.intentContext ? { intentContext: meta.intentContext } : {}),
          body,
          kind,
        });
        inputEl.value = "";
        this._embedOpen = false;
        const wrap = this.querySelector(".chat-embed-wrap");
        if (wrap) wrap.innerHTML = "";
        ui.sendSignal("chat:typing", meta.roomKey, { typing: false });
      } catch (err) {
        ui.toast(err.message);
      } finally {
        inputEl.disabled = false;
        inputEl.focus();
      }
    });
  }
}

if (!customElements.get("sc-chat-pane")) {
  customElements.define("sc-chat-pane", ScChatPane);
}

// ---------- Module State ----------
const dockState = {
  followView: true,
  roomKey: "#general",
  roomLabel: "#general",
  scopeKind: "workspace",
  targetEntityId: "",
  targetRecordId: "",
};
let fullRoomKey = "#general";
let lastSyncedRoomTimestamp = 0;

function syncFullRoomFromState(state) {
  const act = state?.activeChatRoom;
  if (act?.roomKey && (act.openedAt || 1) !== lastSyncedRoomTimestamp) {
    fullRoomKey = act.roomKey;
    lastSyncedRoomTimestamp = act.openedAt || 1;
  }
}
let canvasRoomKey = "#general";
let formScopeMode = "context";

function resolveFormRoom(intent, prefill, formEl, ui) {
  let entityId = "";
  let recordId = "";
  const entInput = formEl?.elements?.targetEntityId;
  const recInput = formEl?.elements?.targetRecordId;
  if (entInput?.value && recInput?.value) {
    entityId = String(entInput.value);
    recordId = String(recInput.value);
  } else if (prefill?.targetEntityId && prefill?.targetRecordId) {
    entityId = String(prefill.targetEntityId);
    recordId = String(prefill.targetRecordId);
  } else {
    for (const f of intent.fields || []) {
      if (f.type === "ref" && f.refEntity) {
        const val = formEl?.elements?.[f.name]?.value || prefill?.[f.name];
        if (val) {
          entityId = f.refEntity;
          recordId = String(val);
          break;
        }
      }
    }
  }

  if (formScopeMode === "general") {
    return { roomKey: "#general", roomLabel: "#general", scopeKind: "workspace", targetEntityId: "", targetRecordId: "" };
  }
  if (formScopeMode === "entity" && (entityId || intent.targetEntityId)) {
    const eid = entityId || intent.targetEntityId;
    const def = ui.getState().schema?.entities?.[eid];
    return {
      roomKey: `entity:${eid}`,
      roomLabel: `#${String(def?.pluralLabel || eid).toLowerCase().replace(/\s+/g, "-")}`,
      scopeKind: "entity",
      targetEntityId: eid,
      targetRecordId: "",
    };
  }
  if (entityId && recordId) {
    return {
      roomKey: `record:${entityId}:${recordId}`,
      roomLabel: ui.resolveRefAlias(entityId, recordId),
      scopeKind: "record",
      targetEntityId: entityId,
      targetRecordId: recordId,
    };
  }
  return {
    roomKey: `form:${intent.id}`,
    roomLabel: `#${String(intent.label || intent.id).toLowerCase().replace(/\s+/g, "-")}`,
    scopeKind: "form",
    targetEntityId: intent.targetEntityId || "",
    targetRecordId: "",
  };
}

export function registerChatUI() {
  const ui = getUI();
  if (!ui) return;

  ui.injectStyle?.("chat-stage", CHAT_STAGE_CSS);

  ui.onSignal("chat:typing", (msg) => {
    const state = ui.getState();
    if (!msg.sessionId || msg.sessionId === state.sessionId) return;
    if (msg.payload?.typing) {
      typingPeers.set(msg.sessionId, {
        alias: msg.alias || "@peer",
        color: msg.color || "#0ea5e9",
        roomKey: msg.roomKey || "#general",
        at: Date.now(),
      });
    } else {
      typingPeers.delete(msg.sessionId);
    }
    document.querySelectorAll("sc-chat-pane").forEach((el) => el.updateTyping?.());
  });

  // 0. Live Home Canvas Widget: Conversation stream right on the Spatial Canvas
  ui.registerCanvasWidget?.("chat-stream", {
    title: "Live Room",
    accent: "#0ea5e9",
    span: "compact",
    order: 20,
    focusView: "entity:chat.channel",
    appliesTo: (st) => Boolean(st?.schema?.entities?.["chat.message"]),
    render(state) {
      const esc = ui.escapeHtml;
      const channels = Object.values(state.projection?.entities?.["chat.channel"] || {});
      const rooms = ["#general", ...channels.map((c) => String(c.data?.scopeKey || c.data?.alias || "#general"))];
      const unique = Array.from(new Set(rooms)).slice(0, 5);
      if (!unique.includes(canvasRoomKey)) canvasRoomKey = "#general";
      return `
        <div class="canvas-chat-wrap">
          ${
            unique.length > 1
              ? `<div class="row-actions-cell" style="margin-block-end:0.45rem;flex-wrap:wrap">
                  ${unique
                    .map(
                      (rk) => `<button type="button" class="omnibar-chip mono" data-canvas-chat-room="${esc(rk)}" style="${rk === canvasRoomKey ? "border-color:var(--brand);color:var(--text)" : ""}">${esc(rk)}</button>`,
                    )
                    .join("")}
                </div>`
              : ""
          }
          <sc-chat-pane mode="block" room-key="${esc(canvasRoomKey)}" room-label="${esc(canvasRoomKey)}" scope-kind="workspace"></sc-chat-pane>
        </div>`;
    },
    mount(bodyEl) {
      bodyEl.querySelectorAll("[data-canvas-chat-room]").forEach((btn) => {
        btn.addEventListener("click", () => {
          canvasRoomKey = btn.dataset.canvasChatRoom || "#general";
          ui.renderView();
        });
      });
    },
  });

  // 1. Channels Stage
  ui.registerSlot("chat", {
    label: "Channels",
    appliesTo: (def) => def.id === "chat.channel",
    render(_entityId, _ctx) {
      const state = ui.getState();
      syncFullRoomFromState(state);
      const esc = ui.escapeHtml;
      const rooms = collectAllRooms(state);
      const activeRoom = rooms.find((r) => r.roomKey === fullRoomKey) || rooms[0];
      fullRoomKey = activeRoom.roomKey;
      const primaryRooms = rooms.filter((r) => r.group === "Channels");
      const projectRooms = rooms.filter((r) => r.group === "Project Chats");
      const dmRooms = rooms.filter((r) => r.group === "Direct Messages");
      const threadRooms = rooms.filter(
        (r) =>
          r.group !== "Channels" &&
          r.group !== "Project Chats" &&
          r.group !== "Direct Messages" &&
          getRoomMessageCount(state, r.roomKey) > 0,
      );

      return `
        <div class="app-chat-stage">
          <div class="app-chat-ribbon">
            <div class="app-chat-room-pills" role="tablist" aria-label="Chat rooms">
              ${[...primaryRooms, ...projectRooms, ...dmRooms, ...threadRooms]
                .map((r) => {
                  const count = getRoomMessageCount(state, r.roomKey);
                  const isAct = r.roomKey === activeRoom.roomKey;
                  return `<button type="button" class="app-chat-pill mono${isAct ? " active" : ""}" data-full-chat-room="${esc(r.roomKey)}">
                    <span>${esc(r.roomLabel)}</span>
                    ${count > 0 ? `<span class="badge" style="padding:0.05rem 0.38rem;font-size:0.68rem">${count}</span>` : ""}
                  </button>`;
                })
                .join("")}
            </div>
            <div class="row-actions-cell">
              <span class="sc-copy-wrap">
                <button type="button" class="btn btn-secondary btn-sm" data-one-click-invite="${esc(JSON.stringify({ skipIntent: true, roomKey: activeRoom.roomKey, ...(activeRoom.targetEntityId === "friends.project" ? { projectRef: activeRoom.targetRecordId } : {}) }))}">✉ Invite to Chat</button>
                <span class="sc-copy-tip" role="status"></span>
              </span>
              <form id="chat-inline-channel-form" class="app-chat-inline-new">
                <input id="chat-inline-channel-input" type="text" class="mono" placeholder="+ #channel" aria-label="New channel handle" required>
                <button type="submit" class="btn btn-secondary btn-sm">Add</button>
              </form>
            </div>
          </div>

          <section class="app-chat-canvas-card">
            <sc-chat-pane
              mode="full"
              room-key="${esc(activeRoom.roomKey)}"
              room-label="${esc(activeRoom.roomLabel)}"
              scope-kind="${esc(activeRoom.scopeKind)}"
              target-entity="${esc(activeRoom.targetEntityId)}"
              target-record="${esc(activeRoom.targetRecordId)}"
            ></sc-chat-pane>
          </section>
        </div>`;
    },
    mount(root) {
      const syncSlotRoomFocus = (rk) => {
        if (rk && rk.startsWith("record:core.contact:")) {
          const cid = rk.slice("record:core.contact:".length);
          ui.setFocus?.({ roomKey: rk, contactId: cid, entityId: "core.contact", recordId: cid });
        } else if (rk) {
          ui.setFocus?.({ roomKey: rk });
        }
      };
      root.querySelectorAll("[data-full-chat-room]").forEach((btn) => {
        btn.addEventListener("click", () => {
          fullRoomKey = btn.dataset.fullChatRoom || "#general";
          syncSlotRoomFocus(fullRoomKey);
          ui.renderView();
        });
      });
      const lensSel = root.querySelector("#chat-lens-room-jump");
      lensSel?.addEventListener("change", () => {
        if (lensSel.value) {
          fullRoomKey = lensSel.value;
          syncSlotRoomFocus(fullRoomKey);
          ui.renderView();
        }
      });
      const inlineForm = root.querySelector("#chat-inline-channel-form");
      inlineForm?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const input = root.querySelector("#chat-inline-channel-input");
        const raw = (input?.value || "").trim();
        if (!raw) return;
        const alias = raw.startsWith("#") ? raw : `#${raw.toLowerCase().replace(/\s+/g, "-")}`;
        try {
          await ui.dispatchIntent("chat.createChannel", {
            alias,
            scopeKind: "workspace",
          });
          fullRoomKey = alias;
          ui.toast(`Opened ${alias}.`, "success");
        } catch (err) {
          ui.toast(err.message);
        }
      });
    },
  });

  // 2. Trait row widget
  ui.registerTraitWidget("chat.discussable", {
    id: "chat-row-btn",
    zone: "row-action",
    render() {
      return "";
    },
  });

  // 3. Persistent Workspace Dock
  ui.registerWorkspaceDock("chat", {
    label: "Chat",
    badge: (state) => Object.values(state.projection?.entities?.["chat.message"] || {}).length,
    shouldShow: (state) =>
      Boolean(state.schema?.entities?.["chat.message"]) &&
      state.activeView !== "whitepaper" &&
      state.activeView !== "entity:chat.channel" &&
      state.workspaceMode !== "chat-first" &&
      state.workspaceMode !== "workbench",
    onOpenParams(params) {
      if (!params?.roomKey) return;
      dockState.followView = false;
      dockState.roomKey = params.roomKey;
      dockState.roomLabel = params.roomLabel || params.roomKey;
      dockState.scopeKind = params.scopeKind || "record";
      dockState.targetEntityId = params.targetEntityId || "";
      dockState.targetRecordId = params.targetRecordId || "";
    },
    render(el, state) {
      const esc = ui.escapeHtml;
      const viewRoom = getContextRoomForView(state, state.activeView);
      const room = dockState.followView ? viewRoom : dockState;
      const channels = Object.values(state.projection?.entities?.["chat.channel"] || {});
      const quickRooms = [
        viewRoom,
        ...channels.map((ch) => ({
          roomKey: String(ch.data?.scopeKey || ch.data?.alias || "#general"),
          roomLabel: String(ch.data?.alias || "#general"),
          scopeKind: String(ch.data?.scopeKind || "workspace"),
        })),
      ];
      const seen = new Set();
      const deduped = quickRooms.filter((r) => (seen.has(r.roomKey) ? false : (seen.add(r.roomKey), true)));

      const existingPane = el.querySelector("sc-chat-pane");
      if (existingPane && existingPane.getAttribute("room-key") === room.roomKey) {
        existingPane.render(false);
        return;
      }

      el.innerHTML = `
        <div class="chat-dock-header">
          <div class="chat-dock-title-wrap">
            <span class="chat-dock-title mono">${esc(room.roomLabel)}</span>
          </div>
          <div class="chat-dock-header-actions">
            <button type="button" class="link-btn" data-dock-full>Open</button>
            <button type="button" class="icon-btn" data-dock-close aria-label="Close chat">✕</button>
          </div>
        </div>
        <div class="chat-room-pills" role="group" aria-label="Switch chat room">
          ${deduped
            .map(
              (r) => `<button type="button" class="filter-pill chat-room-pill${r.roomKey === room.roomKey ? " is-active" : ""}" aria-pressed="${r.roomKey === room.roomKey}" data-dock-room="${esc(r.roomKey)}" data-label="${esc(r.roomLabel)}" data-scope="${esc(r.scopeKind)}" data-follow="${r.roomKey === viewRoom.roomKey}">${esc(r.roomLabel)}</button>`,
            )
            .join("")}
        </div>
        <sc-chat-pane
          mode="dock"
          room-key="${esc(room.roomKey)}"
          room-label="${esc(room.roomLabel)}"
          scope-kind="${esc(room.scopeKind)}"
          target-entity="${esc(room.targetEntityId || "")}"
          target-record="${esc(room.targetRecordId || "")}"
        ></sc-chat-pane>`;

      el.querySelector("[data-dock-close]")?.addEventListener("click", () => ui.closeDock());
      el.querySelector("[data-dock-full]")?.addEventListener("click", () => {
        fullRoomKey = room.roomKey;
        ui.navigateTo("entity:chat.channel");
      });
      el.querySelectorAll("[data-dock-room]").forEach((btn) => {
        btn.addEventListener("click", () => {
          dockState.followView = btn.dataset.follow === "true";
          dockState.roomKey = btn.dataset.dockRoom;
          dockState.roomLabel = btn.dataset.label;
          dockState.scopeKind = btn.dataset.scope;
          dockState.targetEntityId = "";
          dockState.targetRecordId = "";
          this.render(el, ui.getState());
        });
      });
    },
  });

  // 4. Inbuilt Form Side-Pane (mounted inside non-modal #intent-dialog)
  ui.registerFormPane("chat", {
    label: "Chat",
    shouldShow: (_intent, state) => Boolean(state.schema?.entities?.["chat.message"]),
    render(el, { intent, prefill, formEl, forceReset }) {
      const esc = ui.escapeHtml;
      if (forceReset) formScopeMode = "context";
      const room = resolveFormRoom(intent, prefill, formEl, ui);

      const existingPane = el.querySelector("sc-chat-pane");
      if (!forceReset && existingPane && existingPane.getAttribute("room-key") === room.roomKey) {
        existingPane.render(false);
        return;
      }

      el.innerHTML = `
        <div class="chat-dock-header">
          <div class="chat-dock-title-wrap">
            <span class="chat-dock-title mono">${esc(room.roomLabel)}</span>
            <span class="badge">${esc(room.scopeKind)}</span>
          </div>
        </div>
        <div class="chat-room-pills" role="group" aria-label="Form chat scope">
          <button type="button" class="filter-pill" aria-pressed="${formScopeMode === "context"}" data-fmode="context">This Action</button>
          <button type="button" class="filter-pill" aria-pressed="${formScopeMode === "entity"}" data-fmode="entity">Domain</button>
          <button type="button" class="filter-pill" aria-pressed="${formScopeMode === "general"}" data-fmode="general">#general</button>
        </div>
        <sc-chat-pane
          mode="form"
          room-key="${esc(room.roomKey)}"
          room-label="${esc(room.roomLabel)}"
          scope-kind="${esc(room.scopeKind)}"
          target-entity="${esc(room.targetEntityId)}"
          target-record="${esc(room.targetRecordId)}"
          intent-context="${esc(intent.id)}"
        ></sc-chat-pane>`;

      el.querySelectorAll("[data-fmode]").forEach((btn) => {
        btn.addEventListener("click", () => {
          formScopeMode = btn.dataset.fmode || "context";
          this.render(el, { intent, prefill, formEl, forceReset: false });
        });
      });
    },
  });

  // 5. Composable Block Renderer (for Workbench & Chat-First OS modes)
  ui.registerBlockRenderer("chat", {
    label: "Live Chat",
    appliesTo: (state) => Boolean(state?.schema?.entities?.["chat.message"]),
    render: (spec) => {
      const esc = ui.escapeHtml;
      const roomKey = spec?.roomKey || "#general";
      const roomLabel = spec?.roomLabel || roomKey;
      const scopeKind = spec?.scopeKind || "workspace";
      return `<sc-chat-pane mode="block" room-key="${esc(roomKey)}" room-label="${esc(roomLabel)}" scope-kind="${esc(scopeKind)}"></sc-chat-pane>`;
    },
  });

  // =========================================================================
  // WHOLE-UI SHELL: Messenger-First Communicator OS
  // =========================================================================
  let messengerContextView = "";

  ui.registerShell?.("messenger", {
    appId: "chat",
    label: "Messenger",
    tagline: "Channels, 1:1 DMs, decisions digest, record threads & side-by-side live apps",
    priority: 86,
    accent: "#0ea5e9",
    accentDark: "#38bdf8",
    claimedEntities: ["chat.channel", "chat.message"],
    appliesTo: (st) => Boolean(st?.schema?.entities?.["chat.message"]),
    render(state, ctx) {
      syncFullRoomFromState(state);
      const esc = ui.escapeHtml;
      const rooms = collectAllRooms(state);
      const contacts = Object.values(state.projection?.entities?.["core.contact"] || {});
      const dmRooms = contacts.map((c) => {
        const rk = `record:core.contact:${c.id}`;
        return {
          roomKey: rk,
          roomLabel: String(c.data?.alias || c.id),
          scopeKind: "record",
          topic: String(c.data?.type || "Direct message"),
          targetEntityId: "core.contact",
          targetRecordId: c.id,
          group: "Direct Messages",
        };
      });
      const allKnownRooms = [...rooms];
      for (const dm of dmRooms) {
        if (!allKnownRooms.some((r) => r.roomKey === dm.roomKey)) {
          allKnownRooms.push(dm);
        }
      }

      const allMsgs = Object.values(state.projection?.entities?.["chat.message"] || {}).sort((a, b) =>
        String(b.createdAt || "").localeCompare(String(a.createdAt || "")),
      );
      const digestMsgs = allMsgs.filter(
        (m) => Boolean(m.data?.pinned) || m.data?.kind === "decision" || m.data?.kind === "question",
      );

      const isDigestMode = fullRoomKey === "__digest__";
      const activeRoom = isDigestMode
        ? { roomKey: "__digest__", roomLabel: "★ Decisions & Pinned", scopeKind: "workspace", targetEntityId: "", targetRecordId: "" }
        : allKnownRooms.find((r) => r.roomKey === fullRoomKey) || rooms[0];
      if (!isDigestMode) fullRoomKey = activeRoom.roomKey;

      const primaryRooms = rooms.filter((r) => r.group === "Channels");
      const projectRooms = rooms.filter((r) => r.group === "Project Chats");
      const projKeySet = new Set(projectRooms.map((p) => p.roomKey));
      const dmKeySet = new Set(dmRooms.map((d) => d.roomKey));
      const threadRooms = rooms.filter(
        (r) =>
          r.group !== "Channels" &&
          !projKeySet.has(r.roomKey) &&
          !dmKeySet.has(r.roomKey) &&
          getRoomMessageCount(state, r.roomKey) > 0,
      );

      if (ctx.requestedView && ctx.requestedView !== "entity:chat.channel") {
        messengerContextView = ctx.requestedView;
      }

      const appTools = [
        { view: "overview", label: `Inbox${ctx.inbox?.actionCount ? ` (${ctx.inbox.actionCount})` : ""}` },
        ...Object.values(state.schema?.entities || {})
          .filter((e) => !e.navHidden && e.id !== "chat.channel")
          .map((e) => ({ view: `entity:${e.id}`, label: e.pluralLabel })),
      ];

      const mainStageHtml = isDigestMode
        ? `<div style="padding:1.15rem 1.3rem;overflow-y:auto;display:flex;flex-direction:column;gap:0.85rem;block-size:100%">
            <div class="surface-bar">
              <div class="surface-title-inline">
                <h1 style="font-size:1.15rem">Decisions, Questions &amp; Pinned</h1>
                <span class="badge">${digestMsgs.length}</span>
              </div>
            </div>
            ${
              digestMsgs.length === 0
                ? ui.renderEmptyState({
                    icon: "★",
                    title: "No pinned messages or decisions yet",
                    desc: "Post a message as a Decision or Question, or pin any message in a room to surface it here.",
                  })
                : digestMsgs
                    .map((m) => {
                      const rk = String(m.data?.roomKey || "#general");
                      const rl = String(m.data?.roomLabel || rk);
                      const kind = String(m.data?.kind || "message");
                      return `<article class="card" style="padding:0.85rem 1rem;display:flex;flex-direction:column;gap:0.45rem">
                        <div class="row-actions-cell" style="justify-content:space-between;flex-wrap:wrap">
                          <div class="row-actions-cell">
                            ${ui.renderHandleChip(m.createdBy || m.data?.authorAlias || "@peer")}
                            <span class="badge ${kind === "decision" ? "badge-ok" : kind === "question" ? "badge-warn" : ""}">${esc(m.data?.pinned ? "pinned" : kind)}</span>
                          </div>
                          <button type="button" class="link-btn mono" style="font-size:0.76rem" data-messenger-room="${esc(rk)}">Open ${esc(rl)} →</button>
                        </div>
                        <div class="chat-msg-body">${ui.renderTextWithEmbeds(m.data?.body || "")}</div>
                      </article>`;
                    })
                    .join("")
            }
          </div>`
        : `<div style="display:flex;flex-direction:column;block-size:100%;min-block-size:0">
            <div class="messenger-room-contextbar">
              <div class="row-actions-cell">
                <span class="activity-meta">${esc(activeRoom.topic || (activeRoom.targetEntityId === "core.contact" ? "Direct thread & shared record history" : "Live workspace channel"))}</span>
                ${
                  activeRoom.targetEntityId && activeRoom.targetRecordId
                    ? `<button type="button" class="omnibar-chip mono" data-inspect-entity="${esc(activeRoom.targetEntityId)}" data-inspect-record="${esc(activeRoom.targetRecordId)}">Inspect ${esc(activeRoom.roomLabel)}</button>`
                    : ""
                }
              </div>
              <div class="row-actions-cell">
                <span class="sc-copy-wrap">
                  <button type="button" class="omnibar-chip" data-one-click-invite="${esc(JSON.stringify({ skipIntent: true, roomKey: activeRoom.roomKey, ...(activeRoom.targetEntityId === "friends.project" ? { projectRef: activeRoom.targetRecordId } : {}) }))}">✉ Invite</button>
                  <span class="sc-copy-tip" role="status"></span>
                </span>
                ${state.schema?.intents?.["activity.schedule"] ? `<button type="button" class="omnibar-chip" data-intent="activity.schedule" data-prefill="${esc(JSON.stringify(activeRoom.targetEntityId && activeRoom.targetRecordId ? { targetEntityId: activeRoom.targetEntityId, targetRecordId: activeRoom.targetRecordId } : {}))}">+ Task</button>` : ""}
              </div>
            </div>
            <sc-chat-pane
              style="flex:1 1 auto;min-block-size:0"
              mode="full"
              room-key="${esc(activeRoom.roomKey)}"
              room-label="${esc(activeRoom.roomLabel)}"
              scope-kind="${esc(activeRoom.scopeKind)}"
              target-entity="${esc(activeRoom.targetEntityId)}"
              target-record="${esc(activeRoom.targetRecordId)}"
            ></sc-chat-pane>
          </div>`;

      return `
        <div class="messenger-shell has-bottom-nav${messengerContextView ? " has-context-pane" : ""}" data-msg-context="${esc(messengerContextView)}">
          <aside class="messenger-sidebar">
            <form id="messenger-new-channel-form" class="row-actions-cell">
              <input id="messenger-new-channel-input" type="text" class="omnibar-select mono" placeholder="+ #channel" aria-label="New channel" style="flex:1 1 auto;min-inline-size:0" required>
              <button type="submit" class="btn btn-secondary btn-sm">Add</button>
            </form>

            <button type="button" class="messenger-room-btn" data-messenger-room="__digest__" aria-current="${isDigestMode ? "true" : "false"}">
              <span>★ Decisions &amp; Pinned</span>
              ${digestMsgs.length > 0 ? `<span class="badge">${digestMsgs.length}</span>` : ""}
            </button>

            <nav aria-label="Channels" style="display:flex;flex-direction:column;gap:0.15rem">
              <span class="activity-meta" style="font-size:0.68rem;font-weight:800;text-transform:uppercase;padding:0.2rem 0.45rem">Channels</span>
              ${primaryRooms
                .map((r) => {
                  const cnt = getRoomMessageCount(state, r.roomKey);
                  const isCur = !isDigestMode && r.roomKey === activeRoom.roomKey;
                  return `<button type="button" class="messenger-room-btn mono" data-messenger-room="${esc(r.roomKey)}" aria-current="${isCur ? "true" : "false"}">
                    <span>${esc(r.roomLabel)}</span>
                    ${cnt > 0 ? `<span class="badge">${cnt}</span>` : ""}
                  </button>`;
                })
                .join("")}
            </nav>

            ${
              projectRooms.length > 0
                ? `<nav aria-label="Project chats" style="display:flex;flex-direction:column;gap:0.15rem">
                    <span class="activity-meta" style="font-size:0.68rem;font-weight:800;text-transform:uppercase;padding:0.2rem 0.45rem">Project Chats</span>
                    ${projectRooms
                      .map((pr) => {
                        const cnt = getRoomMessageCount(state, pr.roomKey);
                        const isCur = !isDigestMode && pr.roomKey === activeRoom.roomKey;
                        return `<button type="button" class="messenger-room-btn mono" data-messenger-room="${esc(pr.roomKey)}" aria-current="${isCur ? "true" : "false"}">
                          <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(pr.roomLabel)}</span>
                          ${cnt > 0 ? `<span class="badge">${cnt}</span>` : ""}
                        </button>`;
                      })
                      .join("")}
                  </nav>`
                : ""
            }

            ${
              dmRooms.length > 0
                ? `<nav aria-label="Direct messages" style="display:flex;flex-direction:column;gap:0.15rem">
                    <span class="activity-meta" style="font-size:0.68rem;font-weight:800;text-transform:uppercase;padding:0.2rem 0.45rem">Direct Messages</span>
                    ${dmRooms
                      .slice(0, 8)
                      .map((dm) => {
                        const cnt = getRoomMessageCount(state, dm.roomKey);
                        const isCur = !isDigestMode && dm.roomKey === activeRoom.roomKey;
                        return `<button type="button" class="messenger-room-btn mono" data-messenger-room="${esc(dm.roomKey)}" aria-current="${isCur ? "true" : "false"}">
                          <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(dm.roomLabel)}</span>
                          ${cnt > 0 ? `<span class="badge">${cnt}</span>` : ""}
                        </button>`;
                      })
                      .join("")}
                  </nav>`
                : ""
            }

            ${
              threadRooms.length > 0
                ? `<nav aria-label="Active threads" style="display:flex;flex-direction:column;gap:0.15rem">
                    <span class="activity-meta" style="font-size:0.68rem;font-weight:800;text-transform:uppercase;padding:0.2rem 0.45rem">Record Threads</span>
                    ${threadRooms
                      .map((r) => {
                        const cnt = getRoomMessageCount(state, r.roomKey);
                        const isCur = !isDigestMode && r.roomKey === activeRoom.roomKey;
                        return `<button type="button" class="messenger-room-btn mono" data-messenger-room="${esc(r.roomKey)}" aria-current="${isCur ? "true" : "false"}">
                          <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(r.roomLabel)}</span>
                          <span class="badge">${cnt}</span>
                        </button>`;
                      })
                      .join("")}
                  </nav>`
                : ""
            }

            <div style="display:flex;flex-direction:column;gap:0.15rem;margin-block-start:auto;padding-block-start:0.6rem;border-block-start:1px solid var(--border)">
              <span class="activity-meta" style="font-size:0.68rem;font-weight:800;text-transform:uppercase;padding:0.2rem 0.45rem">Side Panel</span>
              ${appTools
                .slice(0, 7)
                .map(
                  (t) => `<button type="button" class="messenger-room-btn" data-messenger-context="${esc(t.view)}" aria-pressed="${messengerContextView === t.view}">
                    <span>${esc(t.label)}</span>
                    ${messengerContextView === t.view ? "<span>✕</span>" : ""}
                  </button>`,
                )
                .join("")}
            </div>
          </aside>

          <section class="messenger-main" aria-label="Conversation">
            <div class="messenger-mobile-bar">
              <select id="messenger-mobile-room-picker" class="omnibar-select mono" aria-label="Switch room" style="flex:1;min-inline-size:140px">
                <option value="__digest__" ${isDigestMode ? "selected" : ""}>★ Decisions &amp; Pinned (${digestMsgs.length})</option>
                ${[...primaryRooms, ...projectRooms, ...dmRooms, ...threadRooms]
                  .map((r) => `<option value="${esc(r.roomKey)}" ${!isDigestMode && r.roomKey === activeRoom.roomKey ? "selected" : ""}>${esc(r.roomLabel)}</option>`)
                  .join("")}
              </select>
            </div>
            ${mainStageHtml}
          </section>

          ${
            messengerContextView
              ? `<aside class="messenger-context-pane" aria-label="Side panel">
                  <div class="row-actions-cell" style="justify-content:flex-end;margin-block-end:0.4rem">
                    <button type="button" class="omnibar-chip" id="messenger-close-context">Close panel ✕</button>
                  </div>
                  <div id="messenger-context-surface" class="shell-stage-container"></div>
                </aside>`
              : ""
          }
          <nav class="shell-bottom-nav" aria-label="Messenger mobile navigation">
            <button type="button" data-messenger-room="#general"${!isDigestMode && activeRoom.roomKey === "#general" ? ' aria-current="page"' : ""}>
              <span>General</span>
            </button>
            <button type="button" data-messenger-room="__digest__"${isDigestMode ? ' aria-current="page"' : ""}>
              <span>Pinned</span>
            </button>
            ${
              dmRooms[0] || projectRooms[0]
                ? (() => {
                    const quickRoom = dmRooms[0] || projectRooms[0];
                    const shortLabel = String(quickRoom.roomLabel || "Room").slice(0, 12);
                    return `<button type="button" data-messenger-room="${esc(quickRoom.roomKey)}"${!isDigestMode && activeRoom.roomKey === quickRoom.roomKey ? ' aria-current="page"' : ""}><span>${esc(shortLabel)}</span></button>`;
                  })()
                : ""
            }
            <button type="button" data-shell-tab="inbox"${ctx?.tab === "inbox" ? ' aria-current="page"' : ""}>
              <span>Inbox</span>
            </button>
          </nav>
        </div>`;
    },
    mount(root) {
      const rememberRoomFocus = (rk) => {
        if (rk && rk.startsWith("record:core.contact:")) {
          const cid = rk.slice("record:core.contact:".length);
          ui.setFocus?.({ roomKey: rk, contactId: cid, entityId: "core.contact", recordId: cid });
        } else if (rk && rk !== "__digest__") {
          ui.setFocus?.({ roomKey: rk });
        }
      };
      root.querySelectorAll("[data-messenger-room]").forEach((btn) => {
        btn.addEventListener("click", () => {
          fullRoomKey = btn.dataset.messengerRoom || "#general";
          rememberRoomFocus(fullRoomKey);
          ui.renderView();
        });
      });
      root.querySelector("#messenger-mobile-room-picker")?.addEventListener("change", (e) => {
        fullRoomKey = e.target.value || "#general";
        rememberRoomFocus(fullRoomKey);
        ui.renderView();
      });
      root.querySelector("#messenger-quick-panel-select")?.addEventListener("change", (e) => {
        messengerContextView = e.target.value || "";
        ui.setShellTab?.("home", "messenger");
      });
      root.querySelectorAll("[data-messenger-context]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const target = btn.dataset.messengerContext || "";
          messengerContextView = messengerContextView === target ? "" : target;
          ui.setShellTab?.("home", "messenger");
        });
      });
      root.querySelector("#messenger-close-context")?.addEventListener("click", () => {
        messengerContextView = "";
        ui.setShellTab?.("home", "messenger");
      });
      const newForm = root.querySelector("#messenger-new-channel-form");
      newForm?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const raw = (root.querySelector("#messenger-new-channel-input")?.value || "").trim();
        if (!raw) return;
        const alias = raw.startsWith("#") ? raw : `#${raw.toLowerCase().replace(/\s+/g, "-")}`;
        try {
          await ui.dispatchIntent("chat.createChannel", { alias, scopeKind: "workspace" });
          fullRoomKey = alias;
          ui.toast(`Opened ${alias}.`, "success");
        } catch (err) {
          ui.toast(err.message);
        }
      });
      const ctxEl = root.querySelector("#messenger-context-surface");
      if (ctxEl && messengerContextView) {
        ui.mountSurface?.(ctxEl, messengerContextView);
      }
    },
  });

  ui.registerInboxProvider("chat", (state, push) => {
    const msgs = Object.values(state.projection?.entities?.["chat.message"] || {})
      .filter((m) => m.data?.kind === "question" || m.data?.kind === "handoff")
      .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")))
      .slice(0, 3);
    for (const m of msgs) {
      const roomLabel = String(m.data?.roomLabel || m.data?.roomKey || "#general");
      const isQ = m.data?.kind === "question";
      push({
        id: `chat:${m.data?.kind}:${m.id}`,
        key: `chat:${m.data?.kind}:${m.id}`,
        priority: "review",
        score: isQ ? 58 : 55,
        entityId: "chat.message",
        recordId: m.id,
        entityLabel: "Chat",
        title: `${isQ ? "Question" : "Handoff"} in ${roomLabel}`,
        reason: `${m.data?.authorAlias || m.createdBy || "@peer"}: ${String(m.data?.body || "").slice(0, 96)}`,
        meta: roomLabel,
        primaryAction: { label: "Open Chat", switchShell: "messenger", switchTab: "home" },
        secondaryNav: "entity:chat.channel",
      });
    }
  });
}

export function mountUi(scope, scopedUi) {
  if (scope?.signal?.aborted || !scopedUi) return;
  _scopedUi = scopedUi;
  scope?.trackDisposer?.(() => {
    if (_scopedUi === scopedUi) _scopedUi = null;
  });
  registerChatUI(scope);
}

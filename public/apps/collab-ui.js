// Shared Notes — Borderless Spatial Paper Studio & Live Canvas Scratchpad
// Zero-modal instant document creation, real-time peer carets, and inline live record embeds.

/** @type {any} */
let _scopedUi = null;
function getUI() {
  return _scopedUi;
}

const COLLAB_CSS = `
.app-collab-paper-shell {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  min-block-size: calc(100dvh - 7.5rem);
}
.app-collab-pill-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 0.75rem;
  padding: 0.45rem 0.65rem;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: color-mix(in srgb, var(--surface) 88%, transparent);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
}
.app-collab-doc-strip {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.3rem;
  min-inline-size: 0;
}
.app-collab-doc-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  border: 1px solid transparent;
  background: transparent;
  color: var(--muted);
  border-radius: 999px;
  padding: 0.26rem 0.68rem;
  font: inherit;
  font-size: 0.8rem;
  font-weight: 600;
  cursor: pointer;
  max-inline-size: 13rem;
}
.app-collab-doc-pill:hover {
  background: var(--surface-alt);
  color: var(--text);
}
.app-collab-doc-pill.active {
  background: var(--brand);
  color: var(--brand-text);
}
.app-collab-doc-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.app-collab-dot {
  inline-size: 6px;
  block-size: 6px;
  border-radius: 50%;
  flex-shrink: 0;
  background: var(--warn);
}
.app-collab-paper-stage {
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 1.75rem clamp(1rem, 4vw, 3rem) 4rem;
  border-radius: 22px;
  border: 1px solid color-mix(in srgb, var(--border) 75%, transparent);
  background: linear-gradient(180deg, var(--surface) 0%, color-mix(in srgb, var(--surface) 94%, var(--bg)) 100%);
  box-shadow: 0 18px 42px -24px rgb(0 0 0 / 0.12);
}
.app-collab-page {
  inline-size: 100%;
  max-inline-size: 740px;
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}
.app-collab-title-input {
  inline-size: 100%;
  border: none;
  outline: none;
  background: transparent;
  color: var(--text);
  font: inherit;
  font-size: clamp(1.65rem, 3vw, 2.3rem);
  font-weight: 780;
  letter-spacing: -0.03em;
  line-height: 1.18;
  padding: 0.1rem 0;
}
.app-collab-title-input::placeholder {
  color: var(--muted);
  opacity: 0.5;
}
.app-collab-docbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.45rem 0.75rem;
  padding-block: 0.45rem;
  border-block-end: 1px dashed var(--border);
  font-size: 0.79rem;
}
.app-collab-tag-pills {
  display: inline-flex;
  align-items: center;
  gap: 0.22rem;
}
.app-collab-tag-chip {
  border: 1px solid var(--border);
  background: transparent;
  color: var(--muted);
  border-radius: 999px;
  padding: 0.14rem 0.5rem;
  font: inherit;
  font-size: 0.71rem;
  font-weight: 600;
  cursor: pointer;
}
.app-collab-tag-chip[aria-pressed="true"] {
  border-color: #475569;
  background: color-mix(in srgb, #475569 12%, transparent);
  color: var(--text);
}
.app-collab-doc-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.35rem;
}
.app-collab-body-input {
  inline-size: 100%;
  min-block-size: 50vh;
  border: none;
  outline: none;
  background: transparent;
  color: var(--text);
  font-family: var(--font-sans);
  font-size: 1.02rem;
  line-height: 1.78;
  padding: 0.35rem 0;
  resize: vertical;
}
.app-collab-body-input::placeholder {
  color: var(--muted);
  opacity: 0.55;
}
.app-collab-embeds {
  margin-block-start: 0.75rem;
  padding-block-start: 0.85rem;
  border-block-start: 1px dashed var(--border);
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.app-collab-embeds-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 230px), 1fr));
  gap: 0.6rem;
}
.app-collab-widget-pad {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.app-collab-widget-textarea {
  inline-size: 100%;
  min-block-size: 8.5rem;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--bg);
  color: var(--text);
  font: inherit;
  font-size: 0.88rem;
  line-height: 1.55;
  padding: 0.6rem 0.75rem;
  resize: vertical;
}
.app-collab-widget-textarea:focus {
  outline: none;
  border-color: #475569;
}
.docs-studio-shell {
  display: grid;
  grid-template-columns: 248px minmax(0, 1fr);
  min-block-size: calc(100dvh - 2.6rem);
}
.docs-studio-sidebar {
  border-inline-end: 1px solid var(--border);
  background: color-mix(in srgb, var(--surface) 92%, var(--bg));
  padding: 0.95rem 0.75rem;
  display: flex;
  flex-direction: column;
  gap: 0.7rem;
  overflow-y: auto;
}
.docs-nav-btn {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.4rem;
  padding: 0.42rem 0.62rem;
  border-radius: 8px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--text);
  font: inherit;
  font-size: 0.83rem;
  font-weight: 560;
  cursor: pointer;
  text-align: start;
}
.docs-nav-btn:hover {
  background: var(--surface-alt);
}
.docs-nav-btn[aria-current="page"] {
  background: color-mix(in srgb, #4f46e5 12%, var(--surface-alt));
  border-color: color-mix(in srgb, #4f46e5 30%, var(--border));
  color: #4f46e5;
  font-weight: 750;
}
.docs-mobile-bar {
  display: none;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.55rem 0.85rem;
  border-block-end: 1px solid var(--border);
  background: var(--surface);
  flex-wrap: wrap;
}
@media (max-width: 840px) {
  .docs-studio-shell {
    grid-template-columns: minmax(0, 1fr);
  }
  .docs-studio-sidebar {
    display: none;
  }
  .docs-mobile-bar {
    display: flex;
  }
}
`;

const NOTE_TAGS = ["ops", "guide", "meeting", "roadmap"];

function extractEmbedTokens(text) {
  const re = /\[\[embed:([a-z0-9_.-]+):([a-zA-Z0-9_.-]+)\]\]/g;
  const tokens = [];
  const seen = new Set();
  let match;
  while ((match = re.exec(String(text || ""))) !== null) {
    const key = `${match[1]}:${match[2]}`;
    if (!seen.has(key)) {
      seen.add(key);
      tokens.push({ entityId: match[1], recordId: match[2] });
    }
  }
  return tokens;
}

function renderNotesPillStripHtml(ui, state) {
  const notes = Object.values(state.projection?.entities?.["collab.note"] || {});
  if (notes.length === 0) return `<span class="hint" style="padding-inline:0.4rem">No docs yet</span>`;
  return notes
    .map((n) => {
      const working = ui.getNoteWorkingCopy(n.id);
      const isActive = n.id === state.activeNoteId;
      return `<button type="button" class="app-collab-doc-pill${isActive ? " active" : ""}" data-select-note="${ui.escapeHtml(n.id)}">
        <span class="app-collab-doc-name">${ui.escapeHtml((working.alias || "#untitled").replace(/^#/, ""))}</span>
        ${working.isDirty ? `<span class="app-collab-dot" title="Live unsaved draft"></span>` : ""}
      </button>`;
    })
    .join("");
}

function renderEmbedsPreview(ui, content) {
  const tokens = extractEmbedTokens(content);
  if (tokens.length === 0) return "";
  return `<div class="app-collab-embeds">
    <span class="activity-meta" style="font-weight:700;text-transform:uppercase;letter-spacing:0.06em">Live Embedded Records</span>
    <div class="app-collab-embeds-grid">
      ${tokens.map((t) => `<sc-record-embed entity="${ui.escapeHtml(t.entityId)}" record="${ui.escapeHtml(t.recordId)}"></sc-record-embed>`).join("")}
    </div>
  </div>`;
}

async function createInstantDoc(ui, state) {
  const count = Object.keys(state.projection?.entities?.["collab.note"] || {}).length + 1;
  const alias = `#doc-${count}`;
  const res = await ui.dispatchIntent("collab.createNote", {
    alias,
    tag: "ops",
    content: "Start writing together…",
  });
  const created = Object.values(ui.getState().projection?.entities?.["collab.note"] || {}).find(
    (n) => n.data?.alias === alias,
  );
  if (created) {
    ui.getState().activeNoteId = created.id;
  } else if (res?.events?.[0]?.id) {
    ui.getState().activeNoteId = res.events[0].id;
  }
  ui.renderView();
}

export function registerCollabUI() {
  const ui = getUI();
  if (!ui) return;

  ui.injectStyle?.("collab", COLLAB_CSS);
  ui.registerAppSurface?.("collab", { canvasMode: "fullbleed", accent: "#475569", accentDark: "#94a3b8" });

  let embedPickerOpen = false;
  let activeTagDraft = "";
  const docsShellState = {
    query: "",
    tagFilter: "all",
  };

  function renderPaperStageHtml(state, activeNote) {
    const esc = ui.escapeHtml;
    const working = activeNote ? ui.getNoteWorkingCopy(activeNote.id) : null;
    const currentTag = activeTagDraft || String(activeNote?.data?.tag || "ops");
    const wordCount = working?.content
      ? String(working.content).trim().split(/\s+/).filter(Boolean).length
      : 0;
    const embedCount = working?.content ? extractEmbedTokens(working.content).length : 0;

    return `
      <section class="app-collab-paper-stage">
        ${
          !activeNote || !working
            ? ui.renderEmptyState({
                icon: "¶",
                title: "No pages yet",
                desc: "Create a shared document to start writing with live peer carets and embedded workspace records.",
                actionHtml: `<button type="button" class="btn btn-primary btn-sm" id="collab-empty-instant-btn">+ New Page</button>`,
              })
            : `<form id="note-editor-form" class="app-collab-page">
                <input
                  id="note-alias-input"
                  name="alias"
                  type="text"
                  required
                  aria-label="Note title"
                  class="app-collab-title-input"
                  data-collab-note="${esc(activeNote.id)}"
                  data-collab-field="alias"
                  value="${esc(working.alias)}"
                  placeholder="#untitled"
                >
                <div class="app-collab-docbar">
                  <div class="row-actions-cell" style="flex-wrap:wrap">
                    <div class="app-collab-tag-pills" role="group" aria-label="Note tag">
                      ${NOTE_TAGS.map(
                        (t) => `<button type="button" class="app-collab-tag-chip" data-note-tag="${t}" aria-pressed="${currentTag === t}">${t}</button>`,
                      ).join("")}
                    </div>
                    <span class="activity-meta">${wordCount} words${embedCount > 0 ? ` · ${embedCount} live embed${embedCount === 1 ? "" : "s"}` : ""}</span>
                    <span class="activity-meta" id="live-draft-badge">${working.isDirty ? "· Unsaved draft" : ""}</span>
                  </div>
                  <div class="app-collab-doc-actions">
                    <button type="button" class="omnibar-chip" id="note-embed-toggle-btn" aria-pressed="${embedPickerOpen}">+ Embed</button>
                    <button type="button" class="record-collab-chip" data-inspect-entity="collab.note" data-inspect-record="${esc(activeNote.id)}" data-inspect-tab="discussion"><svg viewBox="0 0 24 24" class="ui-inline-icon" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg> ${activeNote.comments.length}</button>
                    <button type="submit" class="btn btn-primary btn-sm">Save</button>
                  </div>
                </div>
                <div id="note-embed-picker-wrap">${embedPickerOpen ? ui.renderEmbedPickerHtml("data-note-insert-embed") : ""}</div>
                <div class="live-carets-bar" id="remote-carets-bar" aria-live="polite">
                  ${ui.renderPeerCaretBadges(activeNote.id)}
                </div>
                <textarea
                  id="note-content-input"
                  name="content"
                  aria-label="Note content"
                  class="app-collab-body-input"
                  data-collab-note="${esc(activeNote.id)}"
                  data-collab-field="content"
                  placeholder="Write here…"
                >${esc(working.content)}</textarea>
                <div id="note-embeds-preview-wrap">${renderEmbedsPreview(ui, working.content)}</div>
              </form>`
        }
      </section>`;
  }

  function wirePaperStage(root, state) {
    const wireInstantBtn = (sel) => {
      const btn = root.querySelector(sel);
      btn?.addEventListener("click", async () => {
        btn.disabled = true;
        try {
          activeTagDraft = "";
          await createInstantDoc(ui, state);
          document.getElementById("note-alias-input")?.select();
        } catch (err) {
          ui.toast(err.message);
          btn.disabled = false;
        }
      });
    };
    wireInstantBtn("#collab-instant-doc-btn");
    wireInstantBtn("#collab-empty-instant-btn");

    const def = state.schema?.entities?.["collab.note"];
    if (def) ui.mountTraitWidgets(root, def);

    const form = root.querySelector("#note-editor-form");
    if (!form || !state.activeNoteId) return;

    const activeNote = state.projection?.entities?.["collab.note"]?.[state.activeNoteId];
    let chosenTag = activeTagDraft || String(activeNote?.data?.tag || "ops");

    root.querySelectorAll("[data-note-tag]").forEach((chip) => {
      chip.addEventListener("click", () => {
        chosenTag = chip.dataset.noteTag || "ops";
        activeTagDraft = chosenTag;
        root.querySelectorAll("[data-note-tag]").forEach((c) =>
          c.setAttribute("aria-pressed", c.dataset.noteTag === chosenTag ? "true" : "false"),
        );
      });
    });

    const aliasEl = root.querySelector("#note-alias-input");
    const contentEl = root.querySelector("#note-content-input");
    const previewWrap = root.querySelector("#note-embeds-preview-wrap");
    ui.wireCollabTextInput(aliasEl);
    ui.wireCollabTextInput(contentEl);

    contentEl?.addEventListener("input", () => {
      if (previewWrap) previewWrap.innerHTML = renderEmbedsPreview(ui, contentEl.value);
    });

    const wirePickerBtns = () => {
      root.querySelectorAll("[data-note-insert-embed]").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (contentEl) {
            const spacer = contentEl.value && !contentEl.value.endsWith("\n") ? "\n" : "";
            contentEl.value = `${contentEl.value}${spacer}${btn.dataset.noteInsertEmbed}\n`;
            contentEl.dispatchEvent(new Event("input", { bubbles: true }));
            contentEl.focus();
          }
          embedPickerOpen = false;
          const wrap = root.querySelector("#note-embed-picker-wrap");
          if (wrap) wrap.innerHTML = "";
        });
      });
    };
    wirePickerBtns();

    root.querySelector("#note-embed-toggle-btn")?.addEventListener("click", () => {
      embedPickerOpen = !embedPickerOpen;
      const wrap = root.querySelector("#note-embed-picker-wrap");
      if (wrap) {
        wrap.innerHTML = embedPickerOpen ? ui.renderEmbedPickerHtml("data-note-insert-embed") : "";
        wirePickerBtns();
      }
    });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!form.reportValidity()) return;
      const rawAlias = aliasEl.value.trim();
      const normalizedAlias = rawAlias.startsWith("#") ? rawAlias : `#${rawAlias.replace(/\s+/g, "-")}`;
      try {
        await ui.dispatchIntent("collab.updateNote", {
          id: state.activeNoteId,
          alias: normalizedAlias,
          tag: chosenTag,
          content: contentEl.value,
        });
        activeTagDraft = "";
        ui.toast("Saved.", "success");
      } catch (err) {
        ui.toast(err.message);
      }
    });
  }

  // Live Home Canvas Widget: Collaborative Scratchpad directly on the Spatial Canvas
  ui.registerCanvasWidget?.("collab-pad", {
    title: "Shared Scratchpad",
    accent: "#475569",
    span: "normal",
    order: 26,
    focusView: "entity:collab.note",
    appliesTo: (st) => Boolean(st?.schema?.entities?.["collab.note"]),
    render(state) {
      const esc = ui.escapeHtml;
      const notes = Object.values(state.projection?.entities?.["collab.note"] || {});
      const activeNote = ui.getPrimaryNote();
      if (activeNote) state.activeNoteId = activeNote.id;
      if (!activeNote) {
        return `<div class="app-collab-widget-pad">
          <p class="page-desc" style="margin:0">Drop shared thoughts, runbooks, and live record embeds right on the canvas.</p>
          <div><button type="button" class="btn btn-primary btn-sm" data-collab-instant-new>+ Start Instant Pad</button></div>
        </div>`;
      }
      const working = ui.getNoteWorkingCopy(activeNote.id);
      return `
        <div class="app-collab-widget-pad">
          <div class="row-actions-cell" style="justify-content:space-between;flex-wrap:wrap">
            <div class="row-actions-cell" style="flex-wrap:wrap">
              ${notes
                .slice(0, 5)
                .map((n) => {
                  const w = ui.getNoteWorkingCopy(n.id);
                  return `<button type="button" class="omnibar-chip" data-widget-note="${esc(n.id)}" style="${n.id === activeNote.id ? "border-color:var(--brand);color:var(--text)" : ""}">${esc(w.alias || "#note")}${w.isDirty ? " •" : ""}</button>`;
                })
                .join("")}
              <button type="button" class="omnibar-chip" data-collab-instant-new title="Create instant document">+</button>
            </div>
            <button type="button" class="btn btn-secondary btn-sm" data-widget-save-note="${esc(activeNote.id)}">${working.isDirty ? "Save Snapshot •" : "Snapshot"}</button>
          </div>
          <textarea
            class="app-collab-widget-textarea"
            aria-label="Live shared scratchpad ${esc(working.alias)}"
            data-collab-note="${esc(activeNote.id)}"
            data-collab-field="content"
            placeholder="Write live… peers see keystrokes immediately."
          >${esc(working.content)}</textarea>
          ${renderEmbedsPreview(ui, working.content)}
        </div>`;
    },
    mount(bodyEl) {
      const state = ui.getState();
      bodyEl.querySelectorAll("[data-widget-note]").forEach((btn) => {
        btn.addEventListener("click", () => {
          state.activeNoteId = btn.dataset.widgetNote;
          ui.renderView();
        });
      });
      bodyEl.querySelectorAll("[data-collab-instant-new]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          btn.disabled = true;
          try {
            await createInstantDoc(ui, state);
          } catch (err) {
            ui.toast(err.message);
            btn.disabled = false;
          }
        });
      });
      const ta = bodyEl.querySelector(".app-collab-widget-textarea");
      if (ta) ui.wireCollabTextInput(ta);
      const saveBtn = bodyEl.querySelector("[data-widget-save-note]");
      saveBtn?.addEventListener("click", async () => {
        const noteId = saveBtn.dataset.widgetSaveNote;
        const working = ui.getNoteWorkingCopy(noteId);
        saveBtn.disabled = true;
        try {
          await ui.dispatchIntent("collab.updateNote", {
            id: noteId,
            alias: working.alias,
            content: ta ? ta.value : working.content,
          });
          ui.toast("Pad snapshot committed.", "success");
        } catch (err) {
          ui.toast(err.message);
          saveBtn.disabled = false;
        }
      });
    },
  });

  ui.registerSlot("notes", {
    label: "Notes",
    appliesTo: (def) => def.id === "collab.note",
    render(_entityId, _ctx) {
      const state = ui.getState();
      const activeNote = ui.getPrimaryNote();
      if (activeNote) state.activeNoteId = activeNote.id;

      return `
        <div class="app-collab-paper-shell">
          <nav class="app-collab-pill-bar" aria-label="Notes">
            <div class="app-collab-doc-strip" id="notes-sidebar-list">
              ${renderNotesPillStripHtml(ui, state)}
            </div>
            <div class="row-actions-cell">
              <button type="button" class="btn btn-primary btn-sm" id="collab-instant-doc-btn">+ New Note</button>
            </div>
          </nav>
          ${renderPaperStageHtml(state, activeNote)}
        </div>`;
    },
    mount(root) {
      const state = ui.getState();
      root.querySelectorAll("[data-select-note]").forEach((btn) => {
        btn.addEventListener("click", () => {
          activeTagDraft = "";
          state.activeNoteId = btn.dataset.selectNote;
          ui.sendWs({ type: "presence:set", activeNoteId: state.activeNoteId });
          ui.renderView();
        });
      });
      wirePaperStage(root, state);
    },
  });

  ui.registerInboxProvider("collab", (state, push) => {
    const entities = state.projection?.entities || {};
    for (const [noteId, draft] of Object.entries(state.liveDrafts || {})) {
      const committed = entities["collab.note"]?.[noteId];
      const isDirty =
        !committed ||
        String(committed.data?.content ?? "") !== String(draft.content ?? "") ||
        String(committed.data?.alias ?? "") !== String(draft.alias ?? "");
      if (isDirty) {
        push({
          id: `note:draft:${noteId}`,
          key: `note:draft:${noteId}:${draft.rev}`,
          priority: "todo",
          score: 72,
          entityId: "collab.note",
          recordId: noteId,
          entityLabel: "Notes",
          title: `Save draft: ${draft.alias || "#note"}`,
          reason: `Edited by ${draft.updatedBy || "@peer"}.`,
          meta: "",
          openNoteId: noteId,
          primaryAction: { label: "Open Note", openNoteId: noteId },
        });
      }
    }
  });

  ui.registerBlockRenderer("notes", {
    label: "Shared Notes",
    appliesTo: (st) => Boolean(st?.schema?.entities?.["collab.note"]),
    render: () => {
      const note = ui.getPrimaryNote();
      if (!note) return `<p class="page-desc">No notes yet.</p>`;
      const working = ui.getNoteWorkingCopy(note.id);
      return `<div class="block-note">
        <div class="block-toolbar">
          <strong class="mono">${ui.escapeHtml(working.alias || "#note")}</strong>
          <button type="button" class="btn btn-secondary btn-sm" data-nav="entity:collab.note">Open Paper</button>
        </div>
        <div class="chat-msg-body">${ui.renderTextWithEmbeds(working.content || "")}</div>
      </div>`;
    },
  });

  // =========================================================================
  // WHOLE-UI SHELL: Notion-Style Knowledge & Document Studio
  // =========================================================================
  ui.registerShell?.("docs", {
    appId: "collab",
    label: "Docs Studio",
    tagline: "Document-first studio with searchable page tree, tags, live carets & record embeds",
    priority: 84,
    accent: "#4f46e5",
    accentDark: "#818cf8",
    claimedEntities: ["collab.note"],
    appliesTo: (st) => Boolean(st?.schema?.entities?.["collab.note"]),
    render(state, ctx) {
      const esc = ui.escapeHtml;
      const notes = Object.values(state.projection?.entities?.["collab.note"] || {});
      const activeNote = ui.getPrimaryNote();
      if (activeNote) state.activeNoteId = activeNote.id;

      let activeTab = ctx.tab || "home";
      let mountView = "";
      if (ctx.requestedView && ctx.requestedView !== "entity:collab.note") {
        activeTab = `ext:${ctx.requestedView}`;
        mountView = ctx.requestedView;
      } else if (activeTab.startsWith("ext:")) {
        mountView = activeTab.slice(4);
      }

      const q = docsShellState.query.trim().toLowerCase();
      const tf = docsShellState.tagFilter || "all";
      const filteredNotes = notes.filter((n) => {
        const w = ui.getNoteWorkingCopy(n.id);
        const tag = String(n.data?.tag || "ops");
        if (tf !== "all" && tag !== tf) return false;
        if (!q) return true;
        return `${w.alias || ""} ${w.content || ""} ${tag}`.toLowerCase().includes(q);
      });

      const otherEntities = Object.values(state.schema?.entities || {}).filter(
        (e) => !e.navHidden && e.id !== "collab.note",
      );

      let rightStageHtml = "";
      if (mountView) {
        rightStageHtml = `<div id="docs-shell-stage" class="shell-stage-container"></div>`;
      } else if (activeTab === "inbox") {
        rightStageHtml = `
          <div style="inline-size:100%;max-inline-size:840px;margin-inline:auto;display:flex;flex-direction:column;gap:0.9rem">
            <div class="surface-bar">
              <div class="surface-title-inline"><h1>Workspace Inbox</h1><span class="badge">${ctx.inbox?.actionCount || 0}</span></div>
            </div>
            ${ui.renderInboxFeedHtml({ limit: 25, emptyText: "No unsaved drafts or pending actions." })}
          </div>`;
      } else {
        rightStageHtml = renderPaperStageHtml(state, activeNote);
      }

      return `
        <div class="docs-studio-shell has-bottom-nav" data-docs-mount="${esc(mountView)}">
          <aside class="docs-studio-sidebar">
            <div class="row-actions-cell" style="justify-content:space-between;padding-inline:0.25rem">
              <span class="activity-meta" style="font-size:0.7rem;font-weight:800;text-transform:uppercase;letter-spacing:0.06em">Pages (${filteredNotes.length})</span>
              <button type="button" class="btn btn-primary btn-sm" id="docs-shell-new-page">+ Page</button>
            </div>

            <input id="docs-page-filter" type="search" class="omnibar-select" value="${esc(docsShellState.query)}" placeholder="Search pages…" aria-label="Filter pages">

            <div class="row-actions-cell" style="flex-wrap:wrap;gap:0.22rem">
              ${["all", ...NOTE_TAGS]
                .map(
                  (t) => `<button type="button" class="app-collab-tag-chip" data-docs-tag-filter="${t}" aria-pressed="${tf === t}">${t}</button>`,
                )
                .join("")}
            </div>

            <nav aria-label="Pages" style="display:flex;flex-direction:column;gap:0.16rem">
              ${
                filteredNotes.length === 0
                  ? `<span class="hint" style="padding-inline:0.45rem">${notes.length === 0 ? "No pages yet" : "No matching pages"}</span>`
                  : filteredNotes
                      .map((n) => {
                        const w = ui.getNoteWorkingCopy(n.id);
                        const isCur = activeTab === "home" && !mountView && activeNote?.id === n.id;
                        return `<button type="button" class="docs-nav-btn" data-docs-open-page="${esc(n.id)}"${isCur ? ' aria-current="page"' : ""}>
                          <span class="mono" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(w.alias || "#untitled")}</span>
                          ${w.isDirty ? '<span class="app-collab-dot" title="Unsaved draft"></span>' : `<span class="activity-meta" style="font-size:0.68rem">${esc(n.data?.tag || "")}</span>`}
                        </button>`;
                      })
                      .join("")
              }
            </nav>
          </aside>

          <div style="display:flex;flex-direction:column;min-inline-size:0">
            <div class="docs-mobile-bar">
              <select id="docs-mobile-page-select" class="omnibar-select mono" aria-label="Select page" style="flex:1;min-inline-size:140px">
                ${notes.map((n) => `<option value="${esc(n.id)}" ${activeNote?.id === n.id && activeTab === "home" ? "selected" : ""}>${esc(ui.getNoteWorkingCopy(n.id).alias || "#untitled")}</option>`).join("")}
              </select>
              <button type="button" class="btn btn-primary btn-sm" id="docs-mobile-new-page">+ Page</button>
            </div>

            <div style="padding:1.15rem 1.4rem 2.5rem;min-inline-size:0;flex:1 1 auto">
              ${rightStageHtml}
            </div>
          </div>
          <nav class="shell-bottom-nav" aria-label="Docs mobile navigation">
            <button type="button" data-shell-tab="home"${activeTab === "home" && !mountView ? ' aria-current="page"' : ""}>
              <span>Pages</span>
            </button>
            <button type="button" data-shell-tab="inbox"${activeTab === "inbox" ? ' aria-current="page"' : ""}>
              <span>Inbox</span>
            </button>
            <button type="button" id="docs-bottom-new-page">
              <span>+ Page</span>
            </button>
          </nav>
        </div>`;
    },
    mount(root, state) {
      const handleNewPage = async (btn) => {
        if (btn) btn.disabled = true;
        try {
          activeTagDraft = "";
          await createInstantDoc(ui, state);
          ui.setShellTab?.("home", "docs");
        } catch (err) {
          ui.toast(err.message);
          if (btn) btn.disabled = false;
        }
      };
      root.querySelector("#docs-shell-new-page")?.addEventListener("click", (e) => handleNewPage(e.currentTarget));
      root.querySelector("#docs-mobile-new-page")?.addEventListener("click", (e) => handleNewPage(e.currentTarget));
      root.querySelector("#docs-bottom-new-page")?.addEventListener("click", (e) => handleNewPage(e.currentTarget));

      root.querySelector("#docs-mobile-page-select")?.addEventListener("change", (e) => {
        const val = e.target.value;
        if (val === "__inbox__") {
          ui.setShellTab?.("inbox", "docs");
        } else if (val) {
          activeTagDraft = "";
          state.activeNoteId = val;
          ui.sendWs({ type: "presence:set", activeNoteId: state.activeNoteId });
          ui.setShellTab?.("home", "docs");
        }
      });

      const filterEl = root.querySelector("#docs-page-filter");
      filterEl?.addEventListener("input", () => {
        docsShellState.query = filterEl.value;
        const pos = filterEl.selectionStart;
        ui.renderView();
        const refreshed = document.getElementById("docs-page-filter");
        if (refreshed) {
          refreshed.focus();
          if (typeof pos === "number") refreshed.setSelectionRange(pos, pos);
        }
      });

      root.querySelectorAll("[data-docs-tag-filter]").forEach((btn) => {
        btn.addEventListener("click", () => {
          docsShellState.tagFilter = btn.dataset.docsTagFilter || "all";
          ui.renderView();
        });
      });

      root.querySelectorAll("[data-docs-open-page]").forEach((btn) => {
        btn.addEventListener("click", () => {
          activeTagDraft = "";
          state.activeNoteId = btn.dataset.docsOpenPage;
          ui.setFocus?.({ entityId: "collab.note", recordId: state.activeNoteId });
          ui.sendWs({ type: "presence:set", activeNoteId: state.activeNoteId });
          ui.setShellTab?.("home", "docs");
        });
      });

      const mv = root.querySelector(".docs-studio-shell")?.dataset?.docsMount || "";
      if (mv) {
        ui.mountSurface?.(root.querySelector("#docs-shell-stage"), mv);
      } else {
        wirePaperStage(root, state);
      }
    },
  });
}

export function mountUi(scope, scopedUi) {
  if (scope?.signal?.aborted || !scopedUi) return;
  _scopedUi = scopedUi;
  scope?.trackDisposer?.(() => {
    if (_scopedUi === scopedUi) _scopedUi = null;
  });
  scopedUi.registerSiteArticleSource?.("collab.note", (state, ref) => {
    const notes = Object.values(state?.projection?.entities?.["collab.note"] || {}).filter(
      (n) => n?.data?.archived !== true && n?.data?.siteVisibility !== "hidden",
    );
    let target = null;
    if (ref && ref !== "auto") {
      target =
        notes.find((n) => n.id === ref || String(n.data?.alias || "").toLowerCase() === ref.toLowerCase()) || null;
    }
    if (!target) {
      target = scopedUi.getPrimaryNote?.() || notes[0] || null;
    }
    if (!target) return null;
    const working = scopedUi.getNoteWorkingCopy?.(target.id);
    return {
      id: target.id,
      alias: String(working?.alias ?? target.data?.alias ?? "@note"),
      content: String(working?.content ?? target.data?.content ?? ""),
      badge: "Keystroke-live",
      printable: true,
    };
  });
  registerCollabUI(scope);
}

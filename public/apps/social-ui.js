// Social — Complete Social-First Whole-UI Shell + Feed Slot
// Transforms the entire workspace into a social network: left rail + mobile tab bar, circle story rings,
// inline post composer, inline comment replies, household profile timelines, gatherings, market & messages.

/** @type {any} */
let _scopedUi = null;
function getUI() {
  return _scopedUi;
}

const SOCIAL_CSS = `
/* ---------- Whole-UI Social-First Network Shell ---------- */
.social-shell {
  display: grid;
  grid-template-columns: 228px minmax(0, 1fr);
  min-block-size: calc(100dvh - 2.6rem);
  inline-size: 100%;
  max-inline-size: 1320px;
  margin-inline: auto;
  gap: 0;
}
.social-rail-left {
  position: sticky;
  inset-block-start: 2.6rem;
  block-size: calc(100dvh - 2.6rem);
  padding: 1.1rem 0.9rem;
  border-inline-end: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 1rem;
  overflow-y: auto;
}
.social-brand-card {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  padding: 0.35rem 0.55rem;
}
.social-brand-glyph {
  inline-size: 2.1rem;
  block-size: 2.1rem;
  border-radius: 12px;
  background: linear-gradient(135deg, #e11d48, #fb7185);
  color: #fff;
  display: grid;
  place-items: center;
  font-weight: 850;
  font-size: 1rem;
  flex-shrink: 0;
}
.social-nav-list {
  display: flex;
  flex-direction: column;
  gap: 0.22rem;
}
.social-nav-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.65rem;
  inline-size: 100%;
  padding: 0.58rem 0.78rem;
  border: 1px solid transparent;
  border-radius: 999px;
  background: transparent;
  color: var(--text);
  font: inherit;
  font-size: 0.93rem;
  font-weight: 600;
  cursor: pointer;
  text-align: start;
  transition: background-color 0.12s ease;
}
.social-nav-item:hover {
  background: var(--surface-alt);
}
.social-nav-item[aria-current="page"] {
  font-weight: 800;
  color: #e11d48;
  background: color-mix(in srgb, #e11d48 11%, var(--surface-alt));
  border-color: color-mix(in srgb, #e11d48 32%, transparent);
  box-shadow: none;
}
.social-nav-label {
  display: inline-flex;
  align-items: center;
  gap: 0.65rem;
  min-inline-size: 0;
}
.social-nav-icon {
  inline-size: 1.15rem;
  block-size: 1.15rem;
  stroke: currentColor;
  fill: none;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
  flex-shrink: 0;
}
.social-compose-cta {
  inline-size: 100%;
  padding: 0.65rem 1rem;
  border-radius: 999px;
  border: none;
  background: linear-gradient(135deg, #e11d48, #f43f5e);
  color: #fff;
  font: inherit;
  font-size: 0.9rem;
  font-weight: 750;
  cursor: pointer;
  box-shadow: 0 6px 16px color-mix(in srgb, #e11d48 28%, transparent);
}
.social-compose-cta:hover {
  filter: brightness(1.05);
}
.social-main-columns {
  display: grid;
  grid-template-columns: minmax(0, 640px) minmax(260px, 310px);
  justify-content: center;
  gap: 1.35rem;
  padding: 1.1rem 1.25rem 2.5rem;
  align-items: start;
}
.social-main-columns.is-wide-stage {
  grid-template-columns: minmax(0, 1fr);
}
.social-center-col {
  display: flex;
  flex-direction: column;
  gap: 0.95rem;
  min-inline-size: 0;
}
.social-right-rail {
  position: sticky;
  inset-block-start: 3.6rem;
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
}

/* Circle Story Rings */
.social-stories-bar {
  display: flex;
  align-items: center;
  gap: 0.7rem;
  overflow-x: auto;
  padding: 0.75rem 0.9rem;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 20px;
  scrollbar-width: thin;
}
.social-story-ring-btn {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.3rem;
  background: transparent;
  border: none;
  color: var(--text);
  font: inherit;
  cursor: pointer;
  flex-shrink: 0;
  min-inline-size: 4.1rem;
  padding: 0.15rem;
}
.social-story-ring {
  inline-size: 3.2rem;
  block-size: 3.2rem;
  border-radius: 50%;
  padding: 2.5px;
  background: linear-gradient(135deg, #e11d48, #f59e0b, #8b5cf6);
  display: grid;
  place-items: center;
}
.social-story-ring.is-muted {
  background: var(--border);
}
.social-story-ring-btn.is-selected .social-story-ring {
  box-shadow: 0 0 0 2.5px #e11d48;
}
.social-story-inner {
  inline-size: 100%;
  block-size: 100%;
  border-radius: 50%;
  border: 2px solid var(--surface);
  background: var(--surface-alt);
  display: grid;
  place-items: center;
  font-weight: 800;
  font-size: 0.8rem;
  color: var(--text);
}
.social-story-name {
  font-size: 0.72rem;
  font-weight: 650;
  max-inline-size: 4.6rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--muted);
}
.social-story-ring-btn.is-selected .social-story-name {
  color: #e11d48;
  font-weight: 800;
}

/* Rich Inline Social Composer */
.social-composer-card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 20px;
  padding: 0.95rem 1.1rem;
  display: flex;
  flex-direction: column;
  gap: 0.7rem;
  box-shadow: var(--shadow-sm);
}
.social-composer-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  flex-wrap: wrap;
}
.social-composer-textarea {
  inline-size: 100%;
  min-block-size: 3.4rem;
  border: 1px solid transparent;
  border-radius: 12px;
  background: var(--bg);
  padding: 0.65rem 0.8rem;
  font: inherit;
  font-size: 0.95rem;
  color: var(--text);
  resize: vertical;
}
.social-composer-textarea:focus {
  outline: none;
  border-color: color-mix(in srgb, #e11d48 55%, var(--border));
  background: var(--surface);
}
.social-composer-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.55rem;
  flex-wrap: wrap;
}
.social-kind-pills {
  display: flex;
  align-items: center;
  gap: 0.3rem;
  flex-wrap: wrap;
}
.social-kind-pill {
  padding: 0.25rem 0.62rem;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--bg);
  color: var(--muted);
  font: inherit;
  font-size: 0.76rem;
  font-weight: 650;
  cursor: pointer;
}
.social-kind-pill[aria-pressed="true"] {
  border-color: color-mix(in srgb, #e11d48 45%, var(--border));
  background: color-mix(in srgb, #e11d48 11%, transparent);
  color: #e11d48;
}

/* Feed Cards & Inline Comments */
.app-social-zine-shell {
  display: flex;
  flex-direction: column;
  gap: 0.95rem;
}
.app-social-zine-layout {
  display: grid;
  grid-template-columns: minmax(0, 1.55fr) minmax(250px, 0.75fr);
  gap: 1.05rem;
  align-items: start;
}
.app-social-stream {
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
}
.app-social-post {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 20px;
  padding: 1.1rem 1.2rem;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  box-shadow: var(--shadow-sm);
  position: relative;
  overflow: hidden;
}
.app-social-post.kind-milestone::before {
  content: "";
  position: absolute;
  inset: 0 0 auto 0;
  block-size: 4px;
  background: linear-gradient(90deg, #f43f5e, #f59e0b, #ec4899);
}
.app-social-post.kind-shoutout .app-social-body {
  border-inline-start: 3px solid #e11d48;
  padding-inline-start: 0.85rem;
  font-style: italic;
}
.app-social-post-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}
.app-social-author {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  min-inline-size: 0;
}
.app-social-avatar {
  inline-size: 2.35rem;
  block-size: 2.35rem;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-weight: 800;
  font-size: 0.78rem;
  color: #fff;
  background: linear-gradient(135deg, #e11d48, #fb7185);
  flex-shrink: 0;
}
.app-social-avatar.kind-gathering { background: linear-gradient(135deg, #0284c7, #38bdf8); }
.app-social-avatar.kind-milestone { background: linear-gradient(135deg, #d97706, #fbbf24); }
.app-social-avatar.kind-shoutout { background: linear-gradient(135deg, #7c3aed, #a78bfa); }
.app-social-avatar.kind-market { background: linear-gradient(135deg, #0d9488, #2dd4bf); }
.app-social-time {
  font-size: 0.75rem;
  color: var(--muted);
}
.app-social-body {
  font-size: 0.96rem;
  line-height: 1.6;
  color: var(--text);
}
.app-social-event-tile {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.8rem;
  padding: 0.7rem 0.9rem;
  border-radius: 14px;
  background: color-mix(in srgb, #0284c7 8%, var(--bg));
  border: 1px solid color-mix(in srgb, #0284c7 22%, var(--border));
}
.app-social-event-left {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-inline-size: 0;
}
.app-social-cal-badge {
  inline-size: 2.85rem;
  block-size: 2.85rem;
  border-radius: 11px;
  background: var(--surface);
  border: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  line-height: 1;
  flex-shrink: 0;
}
.app-social-cal-month {
  font-size: 0.6rem;
  font-weight: 750;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: #e11d48;
}
.app-social-cal-day {
  font-size: 1.1rem;
  font-weight: 800;
  color: var(--text);
  margin-block-start: 0.08rem;
}
.app-social-post-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding-block-start: 0.55rem;
  border-block-start: 1px solid color-mix(in srgb, var(--border) 65%, transparent);
  flex-wrap: wrap;
}
.app-social-heart-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.32rem;
  padding: 0.26rem 0.68rem;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: transparent;
  color: var(--text);
  font: inherit;
  font-size: 0.79rem;
  font-weight: 650;
  cursor: pointer;
}
.app-social-heart-btn:hover,
.app-social-heart-btn.has-likes {
  color: #e11d48;
  border-color: color-mix(in srgb, #e11d48 38%, var(--border));
  background: color-mix(in srgb, #e11d48 8%, transparent);
}
.social-inline-comments {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  padding-block-start: 0.5rem;
  border-block-start: 1px dashed var(--border);
}
.social-comment-bubble {
  font-size: 0.82rem;
  padding: 0.42rem 0.68rem;
  border-radius: 12px;
  background: var(--bg);
  line-height: 1.45;
}
.social-reply-form {
  display: flex;
  align-items: center;
  gap: 0.45rem;
}
.social-reply-input {
  flex: 1 1 auto;
  min-inline-size: 0;
  padding: 0.38rem 0.72rem;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--bg);
  color: var(--text);
  font: inherit;
  font-size: 0.81rem;
}

/* Profile Header & Right Rail Cards */
.social-profile-hero {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 22px;
  overflow: hidden;
  box-shadow: var(--shadow-sm);
}
.social-profile-cover {
  block-size: 5.2rem;
  background: linear-gradient(125deg, #e11d48, #f59e0b, #7c3aed);
}
.social-profile-body {
  padding: 0 1.25rem 1.15rem;
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}
.social-profile-avatar-lg {
  inline-size: 4.1rem;
  block-size: 4.1rem;
  border-radius: 50%;
  border: 3px solid var(--surface);
  background: linear-gradient(135deg, #e11d48, #fb7185);
  color: #fff;
  display: grid;
  place-items: center;
  font-weight: 850;
  font-size: 1.2rem;
  margin-block-start: -2.1rem;
}
.social-rail-card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 18px;
  padding: 0.9rem 1rem;
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}
.social-rail-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 0.76rem;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--muted);
}
.app-social-ticket-rail {
  border: 1px solid color-mix(in srgb, #e11d48 24%, var(--border));
  border-radius: 18px;
  padding: 0.85rem 0.95rem;
  background: linear-gradient(180deg, color-mix(in srgb, #e11d48 5%, var(--surface)), var(--surface));
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}

@media (max-width: 1080px) {
  .social-main-columns {
    grid-template-columns: minmax(0, 640px);
  }
  .social-right-rail {
    display: none;
  }
}
@media (max-width: 820px) {
  .social-shell {
    grid-template-columns: minmax(0, 1fr);
  }
  .social-rail-left {
    display: none;
  }
  .social-main-columns {
    padding: 0.8rem 0.75rem 5rem;
  }
  .app-social-zine-layout {
    grid-template-columns: minmax(0, 1fr);
  }
}

/* Tier 2 — Compact Planned Activity Card */
.social-activity-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.7rem;
  padding: 0.65rem 0.9rem;
  border-radius: 14px;
  border: 1px solid color-mix(in srgb, var(--border) 82%, transparent);
  background: color-mix(in srgb, var(--surface) 86%, var(--bg));
  font-size: 0.86rem;
}
.social-activity-card-main {
  min-inline-size: 0;
  display: flex;
  flex-direction: column;
  gap: 0.22rem;
}
.social-activity-card-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.35rem;
  font-size: 0.74rem;
  color: var(--muted);
}

/* Tier 3 — Whisper-Quiet System Activity Digest */
.social-sys-digest {
  border: 1px dashed var(--border);
  border-radius: 16px;
  background: color-mix(in srgb, var(--surface) 60%, var(--bg));
  padding: 0.7rem 0.9rem;
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}
.social-sys-digest-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  font-size: 0.73rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--muted);
}
.social-sys-list {
  display: flex;
  flex-direction: column;
  gap: 0.32rem;
}
.social-sys-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.55rem;
  font-size: 0.78rem;
  line-height: 1.38;
  color: var(--muted);
  padding-block: 0.18rem;
  border-block-start: 1px solid color-mix(in srgb, var(--border) 50%, transparent);
}
.social-sys-row:first-child {
  border-block-start: none;
  padding-block-start: 0;
}
.social-sys-row-main {
  min-inline-size: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.35rem;
}
.social-sys-row-summary {
  color: var(--text);
  opacity: 0.82;
}
.social-section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding-inline: 0.15rem;
}
.social-section-title {
  font-size: 0.78rem;
  font-weight: 750;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--muted);
}
`;

const localState = {
  filter: "all",
  activityScope: "milestones",
  query: "",
  exploreQuery: "",
  composerKind: "update",
  selectedHouseholdId: "",
  showEmbedPicker: false,
  expandedComments: new Set(),
};

function formatShortEventTime(ev) {
  const s = String(ev?.timestamp || ev?.recordedAt || ev?.createdAt || ev?.effectiveDate || "");
  if (s.length >= 16) return `${s.slice(5, 10)} ${s.slice(11, 16)}`;
  return s.slice(0, 10) || "";
}

function getSocialSystemEvents(state, ui, { mode = "milestones", query = "", householdId = "", limit = 20 } = {}) {
  if (typeof ui.getFeedActivityEvents === "function") {
    return ui.getFeedActivityEvents({ mode, query, scopeId: householdId, limit });
  }
  return [...(state?.events || [])].reverse().slice(0, limit);
}

function renderSocialInboxTodoCardHtml(ui, item) {
  const esc = ui.escapeHtml;
  const act = item.primaryAction;
  let btnHtml = "";
  if (act?.intentId && act.directPayload) {
    btnHtml = `<button type="button" class="btn btn-secondary btn-sm" style="flex-shrink:0" data-direct-intent="${esc(act.intentId)}" data-direct-payload="${esc(JSON.stringify(act.directPayload))}" data-direct-toast="${esc(act.label || "Done")}">${esc(act.label)}</button>`;
  } else if (act?.intentId) {
    const prefillAttr = act.prefill ? ` data-prefill="${esc(JSON.stringify(act.prefill))}"` : "";
    btnHtml = `<button type="button" class="btn btn-secondary btn-sm" style="flex-shrink:0" data-intent="${esc(act.intentId)}"${prefillAttr}>${esc(act.label)}</button>`;
  } else if (act?.switchShell) {
    btnHtml = `<button type="button" class="btn btn-secondary btn-sm" style="flex-shrink:0" data-switch-shell="${esc(act.switchShell)}" data-switch-tab="${esc(act.switchTab || "home")}">${esc(act.label)}</button>`;
  } else if (act?.nav) {
    btnHtml = `<button type="button" class="btn btn-secondary btn-sm" style="flex-shrink:0" data-nav="${esc(act.nav)}">${esc(act.label)}</button>`;
  }
  return `
    <article class="social-activity-card">
      <div class="social-activity-card-main">
        ${
          item.recordId && item.entityId
            ? `<button type="button" class="record-title-btn" style="text-align:start;font-weight:650" data-inspect-entity="${esc(item.entityId)}" data-inspect-record="${esc(item.recordId)}">${esc(item.title)}</button>`
            : `<span style="font-weight:650">${esc(item.title)}</span>`
        }
        <div class="social-activity-card-meta">
          ${item.priority === "urgent" ? `<span class="badge badge-danger">urgent</span>` : `<span class="badge badge-warn">to do</span>`}
          <span class="badge">${esc(item.entityLabel || "Space")}</span>
          ${item.reason ? `<span>${esc(item.reason)}</span>` : ""}
        </div>
      </div>
      ${btnHtml}
    </article>`;
}

function renderSocialActivityCardHtml(ui, state, act) {
  const esc = ui.escapeHtml;
  const today = ui.todayIso();
  const due = String(act.data?.dueDate || "");
  const isOverdue = Boolean(due && due < today);
  const pri = String(act.data?.priority || "normal");
  const assignee = String(act.data?.assigneeAlias || "@team");
  const canComplete = Boolean(state?.schema?.intents?.["activity.complete"]) && act.data?.status === "planned";
  const completePayload = esc(JSON.stringify({ activityId: act.id, outcome: "Done from feed" }));

  return `
    <article class="social-activity-card">
      <div class="social-activity-card-main">
        <button type="button" class="record-title-btn" style="text-align:start;font-weight:650" data-inspect-entity="activity.task" data-inspect-record="${esc(act.id)}">${esc(act.data?.summary || act.id)}</button>
        <div class="social-activity-card-meta">
          <span class="badge">${esc(act.data?.activityType || "todo")}</span>
          ${pri === "urgent" || pri === "high" ? `<span class="badge ${pri === "urgent" ? "badge-danger" : "badge-warn"}">${esc(pri)}</span>` : ""}
          ${due ? `<span class="${isOverdue ? "badge badge-danger" : ""}">${esc(due)}</span>` : ""}
          <span class="mono">${esc(assignee)}</span>
        </div>
      </div>
      ${
        canComplete
          ? `<button type="button" class="btn btn-secondary btn-sm" style="flex-shrink:0" data-direct-intent="activity.complete" data-direct-payload="${completePayload}" data-direct-toast="Activity marked done">✓ Done</button>`
          : `<span class="badge badge-ok" style="flex-shrink:0">${esc(act.data?.status || "done")}</span>`
      }
    </article>`;
}

function renderSocialSystemRowHtml(ui, state, ev) {
  const esc = ui.escapeHtml;
  const appInfo = (state?.schema?.apps || []).find((a) => a.id === ev.appId);
  const badgeLabel = ev.appId === "kernel" ? "system" : appInfo?.label || ev.appId || "event";
  const summary = ui.describeEventPlain ? ui.describeEventPlain(ev) : String(ev.intentId || "Event");
  const timeShort = formatShortEventTime(ev);
  const target = typeof ui.extractEventRecordTarget === "function" ? ui.extractEventRecordTarget(ev) : null;

  return `
    <div class="social-sys-row">
      <div class="social-sys-row-main">
        <span class="badge" style="font-size:0.66rem;padding:0.08rem 0.36rem">${esc(badgeLabel)}</span>
        <span class="mono" style="font-size:0.72rem">${esc(ev.actorAlias || "@system")}</span>
        <span class="social-sys-row-summary">${esc(summary)}</span>
      </div>
      <div class="row-actions-cell" style="flex-shrink:0;gap:0.35rem">
        ${timeShort ? `<span style="font-size:0.68rem;opacity:0.78">${esc(timeShort)}</span>` : ""}
        ${
          target
            ? `<button type="button" class="link-btn mono" style="padding:0;font-size:0.74rem" data-inspect-entity="${esc(target.entityId)}" data-inspect-record="${esc(target.recordId)}" title="Inspect record">↗</button>`
            : ""
        }
      </div>
    </div>`;
}

function renderSocialSystemDigestHtml(ui, state, events) {
  if (!events || events.length === 0) return "";
  return `
    <section class="social-sys-digest" aria-label="Community activity">
      <div class="social-sys-digest-head">
        <span>Community Activity</span>
        <button type="button" class="link-btn" style="font-size:0.72rem;text-transform:none;letter-spacing:0" data-feed-filter="activity">View all →</button>
      </div>
      <div class="social-sys-list">
        ${events.map((ev) => renderSocialSystemRowHtml(ui, state, ev)).join("")}
      </div>
    </section>`;
}

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

const ICONS = {
  home: '<svg viewBox="0 0 24 24" class="social-nav-icon" aria-hidden="true"><path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6h-5v6H4a1 1 0 0 1-1-1z"/></svg>',
  search: '<svg viewBox="0 0 24 24" class="social-nav-icon" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4.2-4.2"/></svg>',
  calendar: '<svg viewBox="0 0 24 24" class="social-nav-icon" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>',
  people: '<svg viewBox="0 0 24 24" class="social-nav-icon" aria-hidden="true"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 19a6.5 6.5 0 0 1 13 0"/><circle cx="17.5" cy="9.5" r="2.5"/><path d="M17 14.5a5 5 0 0 1 4.5 4.5"/></svg>',
  market: '<svg viewBox="0 0 24 24" class="social-nav-icon" aria-hidden="true"><path d="M7 10l5-6 5 6"/><path d="M3 10h18l-1.8 9.2a2 2 0 0 1-2 1.8H6.8a2 2 0 0 1-2-1.8z"/></svg>',
  chat: '<svg viewBox="0 0 24 24" class="social-nav-icon" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
  bell: '<svg viewBox="0 0 24 24" class="social-nav-icon" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>',
  grid: '<svg viewBox="0 0 24 24" class="social-nav-icon" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>',
};

function formatEventBadge(iso) {
  const parts = String(iso || "").split("-");
  if (parts.length !== 3) return null;
  const m = Number(parts[1]) - 1;
  return { month: MONTHS[m] || "DATE", day: parts[2] };
}

function slugFromStory(body, fallbackIdx = 1) {
  const words = String(body || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 3)
    .join("-");
  return `#${words || `story-${fallbackIdx}`}`;
}

function discussionCount(state, entityId, recordId, commentsLen) {
  const roomKey = `record:${entityId}:${recordId}`;
  const chatCount = Object.values(state.projection?.entities?.["chat.message"] || {}).filter(
    (m) => String(m.data?.roomKey || "") === roomKey,
  ).length;
  return (commentsLen || 0) + chatCount;
}

function renderSocialPostCardHtml(ui, state, rec, allowProfileNav = true) {
  const esc = ui.escapeHtml;
  const today = ui.todayIso();
  const kind = String(rec.data?.kind || "update");
  const hhId = String(rec.data?.householdId || "");
  const hhAlias = ui.resolveRefAlias("family.household", hhId);
  const initials = hhAlias.replace(/^[@#]/, "").slice(0, 2).toUpperCase() || "HH";
  const postDate = String(rec.data?.postDate || rec.createdAt?.slice(0, 10) || "");
  const endorsements = Number(rec.data?.endorsements || 0);
  const eventDate = rec.data?.eventDate ? String(rec.data.eventDate) : "";
  const cal = eventDate ? formatEventBadge(eventDate) : null;
  const comments = rec.comments || [];
  const discCount = discussionCount(state, "social.post", rec.id, comments.length);
  const showReplyBox = comments.length > 0 || localState.expandedComments.has(rec.id);
  const canComment = Boolean(state.schema?.intents?.["core.addComment"]);

  const appreciatePayload = esc(JSON.stringify({ postId: rec.id, reaction: "appreciate", effectiveDate: today }));
  const celebratePayload = esc(JSON.stringify({ postId: rec.id, reaction: "celebrate", effectiveDate: today }));
  const goingPayload = esc(JSON.stringify({ postId: rec.id, reaction: "attending", effectiveDate: today }));

  return `
    <article class="app-social-post kind-${esc(kind)}">
      <div class="app-social-post-head">
        <div class="app-social-author">
          <span class="app-social-avatar kind-${esc(kind)}" aria-hidden="true">${esc(initials)}</span>
          <div>
            <div class="row-actions-cell" style="flex-wrap:wrap">
              ${
                allowProfileNav && hhId
                  ? `<button type="button" class="record-title-btn mono" data-shell-tab="profile:${esc(hhId)}">${esc(hhAlias)}</button>`
                  : `<button type="button" class="record-title-btn mono" data-inspect-entity="family.household" data-inspect-record="${esc(hhId)}">${esc(hhAlias)}</button>`
              }
              <span class="app-social-time">·</span>
              <button type="button" class="record-title-btn mono" data-inspect-entity="social.post" data-inspect-record="${esc(rec.id)}">${esc(rec.data?.alias || "#post")}</button>
            </div>
            <div class="app-social-time">${esc(postDate)} · ${esc(rec.data?.audience || "all-circles")}</div>
          </div>
        </div>
        <span class="badge">${esc(kind)}</span>
      </div>

      <div class="app-social-body">
        ${ui.renderTextWithEmbeds(rec.data?.body || "", "feed-body")}
      </div>

      ${
        cal
          ? `<div class="app-social-event-tile">
              <div class="app-social-event-left">
                <div class="app-social-cal-badge">
                  <span class="app-social-cal-month">${esc(cal.month)}</span>
                  <span class="app-social-cal-day">${esc(cal.day)}</span>
                </div>
                <div>
                  <strong>Gathering</strong>
                  <div class="app-social-time">${esc(eventDate)} · Hosted by ${esc(hhAlias)}</div>
                </div>
              </div>
              ${
                state.schema?.intents?.["social.endorsePost"]
                  ? `<button type="button" class="btn btn-primary btn-sm" data-direct-intent="social.endorsePost" data-direct-payload="${goingPayload}" data-direct-toast="Marked going to ${esc(rec.data?.alias || "gathering")}">✓ Going</button>`
                  : ""
              }
            </div>`
          : ""
      }

      <footer class="app-social-post-foot">
        <div class="row-actions-cell">
          <button type="button" class="app-social-heart-btn${endorsements > 0 ? " has-likes" : ""}" data-direct-intent="social.endorsePost" data-direct-payload="${appreciatePayload}" data-direct-toast="Sent appreciation ♥">
            ♥ <span>${endorsements}</span>
          </button>
          <button type="button" class="app-social-heart-btn" data-direct-intent="social.endorsePost" data-direct-payload="${celebratePayload}" data-direct-toast="Celebrated post">
            ✨ Celebrate
          </button>
          <button type="button" class="app-social-heart-btn" data-social-toggle-reply="${esc(rec.id)}">
            💬 <span>${discCount > 0 ? `${discCount} ${discCount === 1 ? "Reply" : "Replies"}` : "Reply"}</span>
          </button>
        </div>
        <button type="button" class="link-btn" style="font-size:0.75rem" data-inspect-entity="social.post" data-inspect-record="${esc(rec.id)}">Details</button>
      </footer>

      ${
        showReplyBox
          ? `<div class="social-inline-comments">
              ${comments
                .slice(-4)
                .map(
                  (c) => `<div class="social-comment-bubble"><strong class="mono">${esc(c.authorAlias || "@peer")}</strong> ${esc(c.body || "")}</div>`,
                )
                .join("")}
              ${
                canComment
                  ? `<form class="social-reply-form" data-social-reply-form="${esc(rec.id)}">
                      <input type="text" class="social-reply-input" name="body" placeholder="Write a reply…" aria-label="Reply to ${esc(rec.data?.alias || "post")}" required autocomplete="off">
                      <button type="submit" class="btn btn-secondary btn-sm">Reply</button>
                    </form>`
                  : ""
              }
            </div>`
          : ""
      }
    </article>`;
}

function renderMarketSocialCardHtml(ui, state, item) {
  const esc = ui.escapeHtml;
  const isTrade = item._source === "trade";
  const isWant = item.data?.listingType === "want";
  const ownerLabel = isTrade
    ? ui.resolveRefTraitAlias("trade.participant", String(item.data?.participantRef || ""))
    : ui.resolveRefAlias("family.household", String(item.data?.householdId || ""));
  const initials = ownerLabel.replace(/^[@#]/, "").slice(0, 2).toUpperCase() || "MK";
  const priceText = `${ui.formatNumber(item.data?.creditValue || 0)} ${item.data?.creditUnit || "cr"}`;
  const matchIntent = isTrade ? "trade.proposeExchange" : "barter.proposeSwap";
  const matchPrefill = isTrade
    ? {
        listingRef: item.id,
        fromRef: String(item.data?.participantRef || ""),
        offeredSummary: `${item.data?.quantity || 1} ${item.data?.unit || "unit"} ${item.data?.alias || ""}`.trim(),
        creditTransfer: Number(item.data?.creditValue || 0),
        creditUnit: item.data?.creditUnit || "credits",
      }
    : isWant
      ? { listingId: item.id, toHouseholdId: String(item.data?.householdId || ""), creditTransfer: Number(item.data?.creditValue || 0) }
      : { listingId: item.id, fromHouseholdId: String(item.data?.householdId || ""), creditTransfer: Number(item.data?.creditValue || 0) };

  return `
    <article class="app-social-post">
      <div class="app-social-post-head">
        <div class="app-social-author">
          <span class="app-social-avatar kind-market" aria-hidden="true">${esc(initials)}</span>
          <div>
            <div class="row-actions-cell" style="flex-wrap:wrap">
              <strong class="mono">${esc(ownerLabel)}</strong>
              <span class="app-social-time">shared a ${isWant ? "request" : "market offer"}</span>
            </div>
            <div class="app-social-time">${esc(item.data?.category || "community")} · ${ui.formatNumber(item.data?.quantity || 1)} ${esc(item.data?.unit || "unit")}</div>
          </div>
        </div>
        <span class="badge ${isWant ? "badge-warn" : "badge-ok"}">${esc(priceText)}</span>
      </div>
      <div class="app-social-body">
        <button type="button" class="record-title-btn mono" style="font-size:1rem" data-inspect-entity="${isTrade ? "trade.listing" : "barter.listing"}" data-inspect-record="${esc(item.id)}">${esc(item.data?.alias || "#listing")}</button>
        ${item.data?.seekingNote || item.data?.details ? `<p style="margin:0.3rem 0 0">${esc(item.data?.seekingNote || item.data?.details)}</p>` : ""}
      </div>
      <footer class="app-social-post-foot">
        <button type="button" class="link-btn" data-switch-shell="${isTrade ? "market" : "barter"}">↗ View in ${isTrade ? "Marketplace" : "Barter Market"}</button>
        ${
          state.schema?.intents?.[matchIntent]
            ? `<button type="button" class="btn btn-secondary btn-sm" data-intent="${matchIntent}" data-prefill="${esc(JSON.stringify(matchPrefill))}">⇄ Match</button>`
            : ""
        }
      </footer>
    </article>`;
}

function renderComposerCardHtml(ui, state, defaultKind = localState.composerKind, lockedHouseholdId = "") {
  const esc = ui.escapeHtml;
  const today = ui.todayIso();
  const households = Object.values(state.projection?.entities?.["family.household"] || {});
  if (households.length === 0 || !state.schema?.intents?.["social.createPost"]) {
    if (state.schema?.intents?.["family.createHousehold"]) {
      return `<div class="social-composer-card">
        <div class="row-actions-cell" style="justify-content:space-between;flex-wrap:wrap">
          <span class="page-desc" style="margin:0">Create your first household profile to start posting to the feed.</span>
          <button type="button" class="btn btn-primary btn-sm" data-intent="family.createHousehold">+ Create Profile</button>
        </div>
      </div>`;
    }
    return "";
  }
  const activeKind = defaultKind || "update";
  const chosenHh = lockedHouseholdId || localState.selectedHouseholdId || households[0]?.id || "";

  const embedOptions = [];
  for (const [entId, entDef] of Object.entries(state.schema?.entities || {})) {
    if (entId === "social.post" || entId === "chat.message") continue;
    const recs = Object.values(state.projection?.entities?.[entId] || {}).slice(0, 12);
    for (const r of recs) {
      const title = r.data?.[entDef.titleField || "alias"] || r.data?.alias || r.data?.title || r.id;
      const tok = ui.formatEmbedToken ? ui.formatEmbedToken(entId, r.id, r._originCell) : `[[embed:${entId}:${r.id}]]`;
      const shardSuffix = r._originCell && r._originCell !== state.cellId ? ` (@${r._originCell})` : "";
      embedOptions.push({ token: tok, label: `${entDef.label || entId}: ${title}${shardSuffix}` });
    }
  }

  return `
    <form id="social-shell-composer" class="social-composer-card" aria-label="Create a post">
      <div class="social-composer-top">
        <div class="row-actions-cell" style="flex-wrap:wrap">
          <span class="activity-meta">Posting as</span>
          <select id="soc-comp-hh" class="omnibar-select mono" aria-label="Household profile">
            ${households.map((h) => `<option value="${esc(h.id)}" ${h.id === chosenHh ? "selected" : ""}>${esc(h.data?.alias || h.id)}</option>`).join("")}
          </select>
          <select id="soc-comp-aud" class="omnibar-select" aria-label="Audience">
            <option value="all-circles">All circles</option>
            <option value="extended-kin">Extended circle</option>
            <option value="inner-family">Inner circle</option>
          </select>
        </div>
      </div>
      <textarea id="soc-comp-body" class="social-composer-textarea" rows="2" placeholder="What's happening in your circle?" aria-label="Post message" required></textarea>
      ${
        localState.showEmbedPicker && embedOptions.length > 0
          ? `<div class="row-actions-cell" style="padding:0.45rem 0.6rem;border-radius:12px;background:var(--bg);border:1px dashed var(--border);flex-wrap:wrap">
              <span class="activity-meta">Attach live card:</span>
              <select id="soc-embed-select" class="omnibar-select mono" aria-label="Choose record to attach" style="flex:1;min-inline-size:160px">
                ${embedOptions.map((o) => `<option value="${esc(o.token)}">${esc(o.label)}</option>`).join("")}
              </select>
              <button type="button" id="soc-insert-embed-btn" class="btn btn-secondary btn-sm">Insert</button>
            </div>`
          : ""
      }
      <div class="social-composer-foot">
        <div class="social-kind-pills" role="group" aria-label="Post type">
          ${[
            { id: "update", label: "Update" },
            { id: "gathering", label: "📅 Gathering" },
            { id: "milestone", label: "✨ Milestone" },
            { id: "shoutout", label: "♥ Shoutout" },
          ]
            .map(
              (k) => `<button type="button" class="social-kind-pill" data-soc-comp-kind="${k.id}" aria-pressed="${activeKind === k.id}">${k.label}</button>`,
            )
            .join("")}
          ${
            embedOptions.length > 0
              ? `<button type="button" class="social-kind-pill" data-soc-toggle-embed="1" aria-pressed="${localState.showEmbedPicker}">+ Attach</button>`
              : ""
          }
          ${
            activeKind === "gathering"
              ? `<input id="soc-comp-date" type="date" class="omnibar-select" value="${esc(ui.addDaysIso(3, today))}" aria-label="Gathering date">`
              : ""
          }
        </div>
        <button type="submit" class="btn btn-primary btn-sm">Post</button>
      </div>
    </form>`;
}

function getAllMarketListings(state) {
  const trade = Object.values(state.projection?.entities?.["trade.listing"] || {}).map((r) => ({ ...r, _source: "trade" }));
  const barter = Object.values(state.projection?.entities?.["barter.listing"] || {}).map((r) => ({ ...r, _source: "barter" }));
  return [...trade, ...barter].sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
}

export function registerSocialUI() {
  const ui = getUI();
  if (!ui) return;

  ui.injectStyle?.("social", SOCIAL_CSS);
  ui.registerAppSurface?.("social", { canvasMode: "wide", accent: "#e11d48", accentDark: "#fb7185" });

  // =========================================================================
  // WHOLE-UI SHELL: Social-First Community Network
  // =========================================================================
  ui.registerShell?.("social", {
    appId: "social",
    label: "Social",
    tagline: "Social-first feed, stories, gatherings, profiles & local market",
    priority: 96,
    accent: "#e11d48",
    accentDark: "#fb7185",
    claimedEntities: ["social.post"],
    appliesTo: (st) => Boolean(st?.schema?.entities?.["social.post"]),
    render(state, ctx) {
      const esc = ui.escapeHtml;
      const today = ui.todayIso();
      const households = Object.values(state.projection?.entities?.["family.household"] || {});
      const contacts = Object.values(state.projection?.entities?.["core.contact"] || {});
      const allPosts = Object.values(state.projection?.entities?.["social.post"] || {}).sort((a, b) =>
        String(b.data?.postDate || b.createdAt || "").localeCompare(String(a.data?.postDate || a.createdAt || "")),
      );
      const gatherings = allPosts.filter((p) => p.data?.kind === "gathering" || p.data?.eventDate);
      const upcomingGatherings = gatherings.filter((g) => !g.data?.eventDate || String(g.data.eventDate) >= today);
      const hasMarket = Boolean(state.schema?.entities?.["trade.listing"] || state.schema?.entities?.["barter.listing"]);
      const marketShellId = state.schema?.entities?.["barter.listing"] ? "barter" : "market";
      const marketListings = hasMarket ? getAllMarketListings(state) : [];
      const hasActivities = Boolean(state.schema?.entities?.["activity.task"]);
      const hasSystemEvents = (state.events || []).length > 0;
      const allPlannedActivities = hasActivities
        ? Object.values(state.projection?.entities?.["activity.task"] || {})
            .filter((a) => a.data?.status === "planned")
            .sort((a, b) => String(a.data?.dueDate || "9999-99-99").localeCompare(String(b.data?.dueDate || "9999-99-99")))
        : [];
      const allMilestoneEvents = getSocialSystemEvents(state, ui, { mode: "milestones", limit: 12 });

      // Map any external requestedView (e.g. from Cmd+K) into the social shell cleanly
      let activeTab = ctx.tab || "home";
      let externalSurfaceView = "";
      if (ctx.requestedView) {
        if (ctx.requestedView === "entity:social.post") activeTab = "home";
        else if (ctx.requestedView === "entity:family.household" || ctx.requestedView === "entity:core.contact" || ctx.requestedView === "entity:friends.circle") activeTab = "people";
        else {
          activeTab = `ext:${ctx.requestedView}`;
          externalSurfaceView = ctx.requestedView;
        }
      } else if (!["home", "explore", "gatherings", "people"].includes(activeTab) && !activeTab.startsWith("profile:")) {
        activeTab = "home";
      }

      const navItems = [
        { id: "home", label: "Feed", icon: ICONS.home, badge: 0 },
        { id: "explore", label: "Explore", icon: ICONS.search, badge: 0 },
        { id: "gatherings", label: "Gatherings", icon: ICONS.calendar, badge: upcomingGatherings.length },
        { id: "people", label: "Circles", icon: ICONS.people, badge: households.length || contacts.length },
      ];

      const isProfileTab = activeTab.startsWith("profile:");
      const profileHhId = isProfileTab ? activeTab.slice("profile:".length) : "";
      if (isProfileTab && profileHhId) {
        ui.setFocus?.({ householdId: profileHhId, entityId: "family.household", recordId: profileHhId });
      }
      const useWideStage = Boolean(externalSurfaceView);

      // Build center stage HTML
      let centerHtml = "";
      if (externalSurfaceView) {
        centerHtml = `<div id="social-ext-surface" class="shell-stage-container"></div>`;
      } else if (activeTab === "market") {
        centerHtml = `<div id="social-market-surface" class="shell-stage-container"></div>`;
      } else if (activeTab === "messages") {
        centerHtml = `<div id="social-chat-surface" class="shell-stage-container"></div>`;
      } else if (activeTab === "explore") {
        const eq = localState.exploreQuery.trim().toLowerCase();
        const matchHh = households.filter((h) => !eq || `${h.data?.alias || ""} ${h.data?.circle || ""} ${h.data?.statusLine || ""}`.toLowerCase().includes(eq));
        const matchPeople = contacts.filter((c) => !eq || `${c.data?.alias || ""} ${c.data?.type || ""} ${c.data?.notes || ""}`.toLowerCase().includes(eq));
        const trendingPosts = [...allPosts]
          .filter((p) => !eq || `${p.data?.alias || ""} ${p.data?.body || ""} ${p.data?.kind || ""}`.toLowerCase().includes(eq))
          .sort((a, b) => (Number(b.data?.endorsements || 0) + (b.comments?.length || 0)) - (Number(a.data?.endorsements || 0) + (a.comments?.length || 0)));
        const matchMarket = marketListings.filter((m) => !eq || `${m.data?.alias || ""} ${m.data?.details || ""} ${m.data?.seekingNote || ""} ${m.data?.category || ""}`.toLowerCase().includes(eq));

        centerHtml = `
          <div class="surface-bar">
            <div class="surface-title-inline">
              <h1>Explore</h1>
              <span class="badge">${allPosts.length} posts · ${households.length} circles · ${contacts.length} handles</span>
            </div>
          </div>
          <input id="social-explore-input" type="search" class="omnibar-select" value="${esc(localState.exploreQuery)}" placeholder="Search posts, @handles, #circles, gatherings, or market offers…" aria-label="Explore search" style="inline-size:100%;padding:0.65rem 0.95rem;border-radius:999px;font-size:0.92rem">

          ${
            matchHh.length > 0
              ? `<section class="social-rail-card">
                  <div class="social-rail-head"><span>Circles (${matchHh.length})</span><button type="button" class="link-btn" style="font-size:0.74rem" data-shell-tab="people">All circles</button></div>
                  <div class="row-actions-cell" style="flex-wrap:wrap;gap:0.45rem">
                    ${matchHh
                      .slice(0, 8)
                      .map((hh) => `<button type="button" class="omnibar-chip mono" data-shell-tab="profile:${esc(hh.id)}">${esc(hh.data?.alias || hh.id)} · ${esc(hh.data?.circle || "circle")}</button>`)
                      .join("")}
                  </div>
                </section>`
              : ""
          }

          ${
            matchPeople.length > 0
              ? `<section class="social-rail-card">
                  <div class="social-rail-head"><span>Handles (${matchPeople.length})</span></div>
                  <div class="row-actions-cell" style="flex-wrap:wrap;gap:0.45rem">
                    ${matchPeople
                      .slice(0, 12)
                      .map((c) => {
                        const hhRef = String(c.data?.householdRef || "");
                        const hhTag = hhRef ? ` (${ui.resolveRefAlias("family.household", hhRef)})` : "";
                        return `<button type="button" class="omnibar-chip mono" data-inspect-entity="core.contact" data-inspect-record="${esc(c.id)}">${esc(c.data?.alias || c.id)}${esc(hhTag)}</button>`;
                      })
                      .join("")}
                  </div>
                </section>`
              : ""
          }

          ${
            hasMarket && matchMarket.length > 0
              ? `<div class="app-social-stream">
                  ${matchMarket.slice(0, 3).map((m) => renderMarketSocialCardHtml(ui, state, m)).join("")}
                </div>`
              : ""
          }

          <div class="app-social-stream">
            ${
              trendingPosts.length === 0
                ? ui.renderEmptyState({ icon: "🔎", title: "No matching posts", desc: "Try another keyword or post an update to your circle." })
                : trendingPosts.slice(0, 12).map((p) => renderSocialPostCardHtml(ui, state, p, true)).join("")
            }
          </div>`;
      } else if (activeTab === "gatherings") {
        centerHtml = `
          <div class="surface-bar">
            <div class="surface-title-inline">
              <h1>Gatherings</h1>
              <span class="badge">${gatherings.length}</span>
            </div>
          </div>
          ${renderComposerCardHtml(ui, state, "gathering")}
          <div class="app-social-stream">
            ${
              gatherings.length === 0
                ? ui.renderEmptyState({ icon: "📅", title: "No gatherings scheduled yet", desc: "Post an invite above to bring your circles together." })
                : gatherings.map((g) => renderSocialPostCardHtml(ui, state, g, true)).join("")
            }
          </div>`;
      } else if (activeTab === "people") {
        const careRows = state.projection?.registers?.["family.careLedger"] || [];
        const trustRows = state.projection?.registers?.["family.trustLedger"] || [];
        centerHtml = `
          <div class="surface-bar">
            <div class="surface-title-inline">
              <h1>Circles &amp; Handles</h1>
              <span class="badge">${households.length} circles · ${contacts.length} handles</span>
            </div>
            <div class="row-actions-cell">
              ${state.schema?.intents?.["family.createHousehold"] ? `<button type="button" class="btn btn-primary btn-sm" data-intent="family.createHousehold">+ New Circle</button>` : ""}
              ${state.schema?.intents?.["core.createContact"] ? `<button type="button" class="btn btn-secondary btn-sm" data-intent="core.createContact">+ Add Handle</button>` : ""}
            </div>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,270px),1fr));gap:0.85rem">
            ${households
              .map((hh) => {
                const alias = String(hh.data?.alias || hh.id);
                const initials = alias.replace(/^[@#]/, "").slice(0, 2).toUpperCase() || "HH";
                const members = contacts.filter((c) => String(c.data?.householdRef || "") === hh.id);
                const care = careRows.find((r) => String(r.groupKey || "") === hh.id);
                const trust = trustRows.find((r) => String(r.groupKey || "") === hh.id);
                const hhPosts = allPosts.filter((p) => String(p.data?.householdId || "") === hh.id).length;
                const peer = households.find((o) => o.id !== hh.id);
                return `<article class="app-social-post" style="padding:0.95rem 1.05rem">
                  <div class="app-social-post-head">
                    <div class="app-social-author">
                      <span class="app-social-avatar" aria-hidden="true">${esc(initials)}</span>
                      <div>
                        <button type="button" class="record-title-btn mono" data-shell-tab="profile:${esc(hh.id)}">${esc(alias)}</button>
                        <div class="app-social-time">${esc(hh.data?.circle || "circle")} · ${members.length} members · ${hhPosts} posts</div>
                      </div>
                    </div>
                    ${trust ? `<span class="badge badge-ok">Trust ${ui.formatNumber(trust.values?.trustScore || 0)}</span>` : ""}
                  </div>
                  ${hh.data?.statusLine ? `<p class="page-desc" style="margin:0;font-size:0.84rem">“${esc(hh.data.statusLine)}”</p>` : ""}
                  ${
                    members.length > 0
                      ? `<div class="row-actions-cell" style="flex-wrap:wrap">
                          ${members.map((m) => `<button type="button" class="omnibar-chip mono" data-inspect-entity="core.contact" data-inspect-record="${esc(m.id)}">${esc(m.data?.alias || m.id)}</button>`).join("")}
                        </div>`
                      : ""
                  }
                  <div class="app-social-post-foot">
                    <button type="button" class="btn btn-secondary btn-sm" data-shell-tab="profile:${esc(hh.id)}">View Profile</button>
                    <div class="row-actions-cell">
                      ${
                        state.schema?.intents?.["family.logCare"]
                          ? `<button type="button" class="omnibar-chip" data-direct-intent="family.logCare" data-direct-payload="${esc(JSON.stringify({ householdId: hh.id, careKind: "meals", hours: 1, effectiveDate: today }))}" data-direct-toast="Logged +1h care for ${esc(alias)}">+1h Care${care ? ` (${ui.formatNumber(care.values?.careHours || 0)}h)` : ""}</button>`
                          : ""
                      }
                      ${
                        peer && state.schema?.intents?.["family.recordVouch"]
                          ? `<button type="button" class="omnibar-chip" data-direct-intent="family.recordVouch" data-direct-payload="${esc(JSON.stringify({ fromHouseholdId: peer.id, toHouseholdId: hh.id, weight: 5, effectiveDate: today }))}" data-direct-toast="Vouched for ${esc(alias)}">♥ Vouch</button>`
                          : ""
                      }
                    </div>
                  </div>
                </article>`;
              })
              .join("")}
          </div>
          ${
            contacts.length > 0
              ? `<div class="social-rail-card">
                  <div class="social-rail-head"><span>All Members (${contacts.length})</span></div>
                  <div class="row-actions-cell" style="flex-wrap:wrap">
                    ${contacts
                      .map(
                        (c) => `<button type="button" class="omnibar-chip mono" data-inspect-entity="core.contact" data-inspect-record="${esc(c.id)}">${esc(c.data?.alias || c.id)}</button>`,
                      )
                      .join("")}
                  </div>
                </div>`
              : ""
          }`;
      } else if (isProfileTab) {
        const hh = state.projection?.entities?.["family.household"]?.[profileHhId];
        if (!hh) {
          centerHtml = ui.renderEmptyState({ icon: "◎", title: "Profile not found", actionHtml: `<button type="button" class="btn btn-primary btn-sm" data-shell-tab="home">Back to Feed</button>` });
        } else {
          const alias = String(hh.data?.alias || hh.id);
          const initials = alias.replace(/^[@#]/, "").slice(0, 2).toUpperCase() || "HH";
          const members = contacts.filter((c) => String(c.data?.householdRef || "") === hh.id);
          const hhPosts = allPosts.filter((p) => String(p.data?.householdId || "") === hh.id);
          const hhMarket = marketListings.filter(
            (m) => String(m.data?.householdId || m.data?.participantRef || "") === hh.id,
          );
          const care = (state.projection?.registers?.["family.careLedger"] || []).find((r) => String(r.groupKey || "") === hh.id);
          const trust = (state.projection?.registers?.["family.trustLedger"] || []).find((r) => String(r.groupKey || "") === hh.id);
          const peer = households.find((o) => o.id !== hh.id);

          centerHtml = `
            <div><button type="button" class="link-btn" data-shell-tab="home">← Back to Feed</button></div>
            <section class="social-profile-hero">
              <div class="social-profile-cover"></div>
              <div class="social-profile-body">
                <div class="row-actions-cell" style="justify-content:space-between;align-items:flex-end;flex-wrap:wrap">
                  <div class="social-profile-avatar-lg">${esc(initials)}</div>
                  <div class="row-actions-cell">
                    ${
                      peer && state.schema?.intents?.["family.recordVouch"]
                        ? `<button type="button" class="btn btn-secondary btn-sm" data-direct-intent="family.recordVouch" data-direct-payload="${esc(JSON.stringify({ fromHouseholdId: peer.id, toHouseholdId: hh.id, weight: 5, effectiveDate: today }))}" data-direct-toast="Vouched for ${esc(alias)}">♥ Vouch</button>`
                        : ""
                    }
                    ${
                      state.schema?.intents?.["family.logCare"]
                        ? `<button type="button" class="btn btn-secondary btn-sm" data-direct-intent="family.logCare" data-direct-payload="${esc(JSON.stringify({ householdId: hh.id, careKind: "meals", hours: 1, effectiveDate: today }))}" data-direct-toast="Logged +1h care">+1h Care</button>`
                        : ""
                    }
                    <button type="button" class="btn btn-secondary btn-sm" data-inspect-entity="family.household" data-inspect-record="${esc(hh.id)}">Edit Profile</button>
                  </div>
                </div>
                <div>
                  <h1 class="mono" style="margin:0;font-size:1.3rem">${esc(alias)}</h1>
                  <div class="app-social-time">${esc(hh.data?.circle || "circle")} · Steward ${esc(hh.data?.stewardAlias || "@steward")}</div>
                </div>
                ${hh.data?.statusLine ? `<p style="margin:0;font-size:0.93rem">${esc(hh.data.statusLine)}</p>` : ""}
                <div class="row-actions-cell" style="flex-wrap:wrap">
                  <span class="badge"><strong>${hhPosts.length}</strong>&nbsp;posts</span>
                  <span class="badge"><strong>${members.length}</strong>&nbsp;members</span>
                  <span class="badge"><strong>${ui.formatNumber(care?.values?.careHours || 0)}h</strong>&nbsp;shared care</span>
                  ${trust ? `<span class="badge badge-ok">Trust&nbsp;<strong>${ui.formatNumber(trust.values?.trustScore || 0)}</strong></span>` : ""}
                </div>
                ${
                  members.length > 0
                    ? `<div class="row-actions-cell" style="flex-wrap:wrap">
                        ${members.map((m) => `<button type="button" class="omnibar-chip mono" data-inspect-entity="core.contact" data-inspect-record="${esc(m.id)}">${esc(m.data?.alias || m.id)}</button>`).join("")}
                      </div>`
                    : ""
                }
              </div>
            </section>
            ${renderComposerCardHtml(ui, state, localState.composerKind, hh.id)}
            <div class="app-social-stream">
              ${hhPosts.map((p) => renderSocialPostCardHtml(ui, state, p, false)).join("")}
              ${hhMarket.map((m) => renderMarketSocialCardHtml(ui, state, m)).join("")}
              ${hhPosts.length === 0 && hhMarket.length === 0 ? `<p class="hint" style="text-align:center">No posts from ${esc(alias)} yet.</p>` : ""}
            </div>`;
        }
      } else {
        // HOME: Social-First Unified Feed!
        const selectedHh = localState.selectedHouseholdId;
        const q = localState.query.trim().toLowerCase();
        const filteredPosts = allPosts.filter((rec) => {
          if (selectedHh && String(rec.data?.householdId || "") !== selectedHh) return false;
          const kind = String(rec.data?.kind || "update");
          if (localState.filter === "market" || localState.filter === "activity") return false;
          if (localState.filter !== "all" && kind !== localState.filter) return false;
          if (!q) return true;
          const hh = ui.resolveRefAlias("family.household", String(rec.data?.householdId || ""));
          return `${rec.data?.alias || ""} ${rec.data?.body || ""} ${hh} ${kind}`.toLowerCase().includes(q);
        });

        const filteredMarket =
          hasMarket && (localState.filter === "all" || localState.filter === "market")
            ? marketListings
                .filter((item) => {
                  if (selectedHh && String(item.data?.householdId || item.data?.participantRef || "") !== selectedHh) return false;
                  if (!q) return true;
                  return `${item.data?.alias || ""} ${item.data?.seekingNote || ""} ${item.data?.details || ""}`.toLowerCase().includes(q);
                })
                .slice(0, localState.filter === "market" ? 20 : 2)
            : [];

        const filteredActivities = hasActivities
          ? allPlannedActivities.filter((act) => {
              if (selectedHh && String(act.data?.targetRecordId || "") !== selectedHh) return false;
              if (!q) return true;
              return `${act.data?.summary || ""} ${act.data?.assigneeAlias || ""} ${act.data?.activityType || ""}`.toLowerCase().includes(q);
            })
          : [];
        const visibleMilestones = getSocialSystemEvents(state, ui, {
          mode: "milestones",
          query: q,
          householdId: selectedHh,
          limit: 4,
        });
        const activitySysEvents =
          localState.filter === "activity"
            ? getSocialSystemEvents(state, ui, {
                mode: localState.activityScope || "milestones",
                query: q,
                householdId: selectedHh,
                limit: 30,
              })
            : [];

        const storiesHtml =
          households.length > 0
            ? `<div class="social-stories-bar" role="region" aria-label="Filter by circle">
                <button type="button" class="social-story-ring-btn${!selectedHh ? " is-selected" : ""}" data-social-story-hh="">
                  <span class="social-story-ring"><span class="social-story-inner">All</span></span>
                  <span class="social-story-name">All Circles</span>
                </button>
                ${households
                  .map((hh) => {
                    const alias = String(hh.data?.alias || hh.id);
                    const initials = alias.replace(/^[@#]/, "").slice(0, 2).toUpperCase() || "HH";
                    const hasPosts = allPosts.some((p) => String(p.data?.householdId || "") === hh.id);
                    const isSel = selectedHh === hh.id;
                    return `<button type="button" class="social-story-ring-btn${isSel ? " is-selected" : ""}" data-social-story-hh="${esc(hh.id)}" title="${esc(hh.data?.statusLine || alias)}">
                      <span class="social-story-ring${hasPosts ? "" : " is-muted"}"><span class="social-story-inner">${esc(initials)}</span></span>
                      <span class="social-story-name">${esc(alias.replace(/^#/, ""))}</span>
                    </button>`;
                  })
                  .join("")}
              </div>`
            : "";

        const filterOptions = [
          { key: "all", label: "For You" },
          { key: "update", label: "Updates" },
          { key: "gathering", label: "Gatherings" },
          { key: "milestone", label: "Milestones" },
          { key: "shoutout", label: "Shoutouts" },
          ...(hasMarket ? [{ key: "market", label: "Market" }] : []),
          ...(hasActivities || hasSystemEvents ? [{ key: "activity", label: "Activity" }] : []),
        ];

        const crossAppTodos = (ctx.inbox?.activeItems || [])
          .filter(
            (it) =>
              (it.priority === "urgent" || it.priority === "todo") &&
              it.entityId !== "social.post" &&
              it.entityId !== "activity.task" &&
              (!q || `${it.title || ""} ${it.reason || ""} ${it.entityLabel || ""}`.toLowerCase().includes(q)),
          )
          .slice(0, 3);
        const upNextHtml = (() => {
          const cards = [];
          for (const act of filteredActivities.slice(0, 3)) {
            cards.push(renderSocialActivityCardHtml(ui, state, act));
          }
          for (const it of crossAppTodos) {
            if (cards.length >= 3) break;
            cards.push(renderSocialInboxTodoCardHtml(ui, it));
          }
          if (cards.length === 0) return "";
          return `<div class="social-section-head" style="margin-block-start:0.35rem">
              <span class="social-section-title">Up Next &amp; To-Dos</span>
              <button type="button" class="link-btn" style="font-size:0.72rem" data-shell-tab="alerts">All to-dos →</button>
            </div>
            ${cards.join("")}`;
        })();

        const streamBodyHtml =
          localState.filter === "activity"
            ? `${
                hasActivities
                  ? `<div class="social-section-head">
                      <span class="social-section-title">Planned Activities (${filteredActivities.length})</span>
                      ${state.schema?.intents?.["activity.schedule"] ? `<button type="button" class="btn btn-secondary btn-sm" data-intent="activity.schedule">+ Plan</button>` : ""}
                    </div>
                    ${
                      filteredActivities.length === 0
                        ? `<p class="hint" style="margin:0;padding-inline:0.15rem">No planned activities right now.</p>`
                        : filteredActivities.map((act) => renderSocialActivityCardHtml(ui, state, act)).join("")
                    }`
                  : ""
              }
              <div class="social-section-head" style="margin-block-start:${hasActivities ? "0.65rem" : "0"}">
                <span class="social-section-title">System Activity</span>
                <div class="filter-pills" role="group" aria-label="System activity scope">
                  <button type="button" class="filter-pill" data-social-sys-scope="milestones" aria-pressed="${(localState.activityScope || "milestones") === "milestones"}">Milestones</button>
                  <button type="button" class="filter-pill" data-social-sys-scope="all" aria-pressed="${localState.activityScope === "all"}">All Events</button>
                </div>
              </div>
              ${
                activitySysEvents.length === 0
                  ? ui.renderEmptyState({ icon: "◌", title: "No matching events", desc: "Switch to All Events or clear your search filter." })
                  : `<section class="social-sys-digest">
                      <div class="social-sys-list">
                        ${activitySysEvents.map((ev) => renderSocialSystemRowHtml(ui, state, ev)).join("")}
                      </div>
                    </section>`
              }`
            : localState.filter === "all"
              ? filteredPosts.length === 0 && filteredMarket.length === 0 && !upNextHtml && visibleMilestones.length === 0
                ? ui.renderEmptyState({ icon: "✳", title: "Nothing in your feed yet", desc: "Share the first update or gathering invite above." })
                : `${filteredPosts.map((p) => renderSocialPostCardHtml(ui, state, p, true)).join("")}${filteredMarket.map((m) => renderMarketSocialCardHtml(ui, state, m)).join("")}${upNextHtml}${renderSocialSystemDigestHtml(ui, state, visibleMilestones)}`
              : filteredPosts.length === 0 && filteredMarket.length === 0
                ? ui.renderEmptyState({ icon: "✳", title: "Nothing in your feed yet", desc: "Share the first update or gathering invite above." })
                : `${filteredPosts.map((p) => renderSocialPostCardHtml(ui, state, p, true)).join("")}${filteredMarket.map((m) => renderMarketSocialCardHtml(ui, state, m)).join("")}`;

        centerHtml = `
          ${storiesHtml}
          ${
            selectedHh
              ? `<div class="row-actions-cell" style="justify-content:space-between;padding-inline:0.25rem">
                  <span class="activity-meta">Showing posts from <strong class="mono">${esc(ui.resolveRefAlias("family.household", selectedHh))}</strong></span>
                  <div class="row-actions-cell">
                    <button type="button" class="link-btn" data-shell-tab="profile:${esc(selectedHh)}">Open Full Profile →</button>
                    <button type="button" class="omnibar-chip" data-social-story-hh="">Show all</button>
                  </div>
                </div>`
              : ""
          }
          ${renderComposerCardHtml(ui, state)}
          <div class="row-actions-cell" style="justify-content:space-between;flex-wrap:wrap">
            <div class="filter-pills" role="group" aria-label="Feed filter">
              ${filterOptions
                .map(
                  (opt) => `<button type="button" class="filter-pill" data-feed-filter="${opt.key}" aria-pressed="${localState.filter === opt.key}">${opt.label}</button>`,
                )
                .join("")}
            </div>
            <input id="feed-search-input" class="omnibar-select" type="search" value="${esc(localState.query)}" placeholder="Search feed…" aria-label="Search feed" style="max-inline-size:11.5rem">
          </div>
          <div class="app-social-stream">
            ${streamBodyHtml}
          </div>`;
      }

      const rightRailHtml = useWideStage
        ? ""
        : `<aside class="social-right-rail" aria-label="Community highlights">
            <section class="social-rail-card">
              <div class="social-rail-head">
                <span>Upcoming Gatherings</span>
                <button type="button" class="link-btn" style="font-size:0.74rem" data-shell-tab="gatherings">See all</button>
              </div>
              ${
                upcomingGatherings.length === 0
                  ? `<p class="hint" style="margin:0">No upcoming gatherings scheduled.</p>`
                  : upcomingGatherings
                      .slice(0, 3)
                      .map((g) => {
                        const cal = formatEventBadge(g.data?.eventDate || g.data?.postDate || today);
                        const hhAlias = ui.resolveRefAlias("family.household", String(g.data?.householdId || ""));
                        return `<div class="row-actions-cell" style="gap:0.6rem">
                          ${
                            cal
                              ? `<div class="app-social-cal-badge" style="inline-size:2.4rem;block-size:2.4rem">
                                  <span class="app-social-cal-month">${esc(cal.month)}</span>
                                  <span class="app-social-cal-day" style="font-size:0.95rem">${esc(cal.day)}</span>
                                </div>`
                              : ""
                          }
                          <div style="min-inline-size:0">
                            <button type="button" class="record-title-btn mono" data-inspect-entity="social.post" data-inspect-record="${esc(g.id)}">${esc(g.data?.alias || "#gathering")}</button>
                            <div class="app-social-time">${esc(hhAlias)}</div>
                          </div>
                        </div>`;
                      })
                      .join("")
              }
            </section>

            ${
              hasMarket
                ? `<section class="social-rail-card">
                    <div class="social-rail-head">
                      <span>Local Market</span>
                      <button type="button" class="link-btn" style="font-size:0.74rem" data-switch-shell="${marketShellId}">↗ Browse</button>
                    </div>
                    ${
                      marketListings.length === 0
                        ? `<p class="hint" style="margin:0">No offers or requests posted yet.</p>`
                        : marketListings
                            .slice(0, 3)
                            .map((m) => {
                              const isWant = m.data?.listingType === "want";
                              return `<div class="row-actions-cell" style="justify-content:space-between">
                                <button type="button" class="record-title-btn mono" data-switch-shell="${marketShellId}">${esc(m.data?.alias || "#item")}</button>
                                <span class="badge ${isWant ? "badge-warn" : "badge-ok"}">${ui.formatNumber(m.data?.creditValue || 0)} ${esc(m.data?.creditUnit || "cr")}</span>
                              </div>`;
                            })
                            .join("")
                    }
                  </section>`
                : ""
            }

            ${(() => {
              const railCrossTodos = (ctx.inbox?.activeItems || []).filter(
                (it) =>
                  (it.priority === "urgent" || it.priority === "todo") &&
                  it.entityId !== "social.post" &&
                  it.entityId !== "activity.task",
              );
              const railItems = [];
              for (const act of allPlannedActivities.slice(0, 3)) {
                const completePayload = esc(JSON.stringify({ activityId: act.id, outcome: "Done from feed" }));
                railItems.push(`<div class="row-actions-cell" style="justify-content:space-between;gap:0.45rem">
                  <div style="min-inline-size:0">
                    <button type="button" class="record-title-btn" style="text-align:start;font-size:0.8rem" data-inspect-entity="activity.task" data-inspect-record="${esc(act.id)}">${esc(act.data?.summary || act.id)}</button>
                    <div class="app-social-time">${esc(act.data?.dueDate || "")} · ${esc(act.data?.assigneeAlias || "@team")}</div>
                  </div>
                  ${
                    state.schema?.intents?.["activity.complete"]
                      ? `<button type="button" class="btn btn-secondary btn-sm" style="padding:0.15rem 0.45rem;font-size:0.72rem;flex-shrink:0" data-direct-intent="activity.complete" data-direct-payload="${completePayload}" data-direct-toast="Activity marked done">✓</button>`
                      : ""
                  }
                </div>`);
              }
              for (const it of railCrossTodos) {
                if (railItems.length >= 3) break;
                railItems.push(`<div class="row-actions-cell" style="justify-content:space-between;gap:0.45rem">
                  <div style="min-inline-size:0">
                    ${
                      it.recordId && it.entityId
                        ? `<button type="button" class="record-title-btn" style="text-align:start;font-size:0.8rem" data-inspect-entity="${esc(it.entityId)}" data-inspect-record="${esc(it.recordId)}">${esc(it.title)}</button>`
                        : `<span style="font-size:0.8rem;font-weight:600">${esc(it.title)}</span>`
                    }
                    <div class="app-social-time">${esc(it.entityLabel || "Space")} · ${esc(it.priority)}</div>
                  </div>
                </div>`);
              }
              if (railItems.length === 0) return "";
              return `<section class="social-rail-card">
                <div class="social-rail-head">
                  <span>Up Next &amp; To-Dos</span>
                  <button type="button" class="link-btn" style="font-size:0.74rem" data-shell-tab="alerts">See all</button>
                </div>
                ${railItems.join("")}
              </section>`;
            })()}

            ${
              allMilestoneEvents.length > 0
                ? `<section class="social-rail-card" style="opacity:0.88">
                    <div class="social-rail-head">
                      <span>Community Pulse</span>
                      <button type="button" class="link-btn" style="font-size:0.74rem" data-feed-filter="activity">See all</button>
                    </div>
                    <div class="social-sys-list">
                      ${allMilestoneEvents
                        .slice(0, 3)
                        .map((ev) => {
                          const summary = ui.describeEventPlain ? ui.describeEventPlain(ev) : String(ev.intentId || "Event");
                          return `<div style="font-size:0.75rem;color:var(--muted);line-height:1.35">
                            <span class="mono">${esc(ev.actorAlias || "@system")}</span> · ${esc(summary)}
                          </div>`;
                        })
                        .join("")}
                    </div>
                  </section>`
                : ""
            }

            ${
              households.length > 0
                ? `<section class="social-rail-card">
                    <div class="social-rail-head">
                      <span>Circles</span>
                      <button type="button" class="link-btn" style="font-size:0.74rem" data-shell-tab="people">Directory</button>
                    </div>
                    ${households
                      .slice(0, 4)
                      .map(
                        (hh) => `<div class="row-actions-cell" style="justify-content:space-between">
                          <button type="button" class="record-title-btn mono" data-shell-tab="profile:${esc(hh.id)}">${esc(hh.data?.alias || hh.id)}</button>
                          <span class="app-social-time">${esc(hh.data?.circle || "circle")}</span>
                        </div>`,
                      )
                      .join("")}
                  </section>`
                : ""
            }
          </aside>`;

      return `
        <div class="social-shell has-bottom-nav" data-social-active-tab="${esc(activeTab)}" data-social-ext-view="${esc(externalSurfaceView)}">
          <aside class="social-rail-left">
            <div style="display:flex;flex-direction:column;gap:0.75rem">
              <nav class="social-nav-list" aria-label="Social navigation">
                ${navItems
                  .map((item) => {
                    const isCurrent = activeTab === item.id || (item.id === "people" && isProfileTab);
                    return `<button type="button" class="social-nav-item" data-shell-tab="${esc(item.id)}"${isCurrent ? ' aria-current="page"' : ""}>
                      <span class="social-nav-label">${item.icon}<span>${esc(item.label)}</span></span>
                      ${item.badge > 0 ? `<span class="badge ${item.urgent ? "badge-danger" : ""}">${item.badge}</span>` : ""}
                    </button>`;
                  })
                  .join("")}
              </nav>
              <button type="button" id="social-rail-compose-btn" class="social-compose-cta">+ New Post</button>
            </div>
          </aside>

          <div class="social-main-columns${useWideStage ? " is-wide-stage" : ""}">
            <div class="social-center-col">
              ${centerHtml}
            </div>
            ${rightRailHtml}
          </div>

          <nav class="shell-bottom-nav" aria-label="Social mobile navigation">
            ${navItems
              .slice(0, 5)
              .map((item) => {
                const isCurrent = activeTab === item.id || (item.id === "people" && isProfileTab);
                return `<button type="button" data-shell-tab="${esc(item.id)}"${isCurrent ? ' aria-current="page"' : ""}>
                  ${item.icon}
                  <span>${esc(item.label)}</span>
                </button>`;
              })
              .join("")}
          </nav>
        </div>`;
    },
    mount(root, state) {
      const shellEl = root.querySelector(".social-shell");
      const extView = shellEl?.dataset?.socialExtView || "";
      const activeTab = shellEl?.dataset?.socialActiveTab || "home";

      if (extView) {
        ui.mountSurface?.(root.querySelector("#social-ext-surface"), extView);
      } else if (activeTab === "market") {
        const marketView = state.schema?.entities?.["trade.listing"] ? "entity:trade.listing" : "entity:barter.listing";
        ui.mountSurface?.(root.querySelector("#social-market-surface"), marketView);
      } else if (activeTab === "messages") {
        ui.mountSurface?.(root.querySelector("#social-chat-surface"), "entity:chat.channel");
      }

      root.querySelector("#social-rail-compose-btn")?.addEventListener("click", () => {
        const ta = root.querySelector("#soc-comp-body");
        if (ta) {
          ta.focus();
          ta.scrollIntoView({ behavior: "smooth", block: "center" });
        } else {
          ui.setShellTab?.("home", "social");
          setTimeout(() => document.getElementById("soc-comp-body")?.focus(), 40);
        }
      });

      root.querySelectorAll("[data-social-story-hh]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const next = btn.dataset.socialStoryHh || "";
          localState.selectedHouseholdId = localState.selectedHouseholdId === next ? "" : next;
          if (localState.selectedHouseholdId) {
            ui.setFocus?.({
              householdId: localState.selectedHouseholdId,
              entityId: "family.household",
              recordId: localState.selectedHouseholdId,
            });
          }
          ui.renderView();
        });
      });

      root.querySelectorAll("[data-soc-comp-kind]").forEach((btn) => {
        btn.addEventListener("click", () => {
          localState.composerKind = btn.dataset.socCompKind || "update";
          ui.renderView();
          document.getElementById("soc-comp-body")?.focus();
        });
      });

      root.querySelector("[data-soc-toggle-embed]")?.addEventListener("click", () => {
        const draft = root.querySelector("#soc-comp-body")?.value || "";
        localState.showEmbedPicker = !localState.showEmbedPicker;
        ui.renderView();
        const ta = document.getElementById("soc-comp-body");
        if (ta && draft) ta.value = draft;
      });

      root.querySelector("#soc-insert-embed-btn")?.addEventListener("click", () => {
        const token = root.querySelector("#soc-embed-select")?.value || "";
        const ta = root.querySelector("#soc-comp-body");
        if (!token || !ta) return;
        ta.value = ta.value ? `${ta.value.trimEnd()}\n${token}` : token;
        ta.focus();
      });

      const exploreInput = root.querySelector("#social-explore-input");
      exploreInput?.addEventListener("input", () => {
        localState.exploreQuery = exploreInput.value;
        const pos = exploreInput.selectionStart;
        ui.renderView();
        const refreshed = document.getElementById("social-explore-input");
        if (refreshed) {
          refreshed.focus();
          if (typeof pos === "number") refreshed.setSelectionRange(pos, pos);
        }
      });

      const compForm = root.querySelector("#social-shell-composer");
      compForm?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const householdId = root.querySelector("#soc-comp-hh")?.value || "";
        const audience = root.querySelector("#soc-comp-aud")?.value || "all-circles";
        const body = (root.querySelector("#soc-comp-body")?.value || "").trim();
        const eventDate = root.querySelector("#soc-comp-date")?.value || "";
        if (!householdId || !body) return;
        const count = Object.keys(state.projection?.entities?.["social.post"] || {}).length + 1;
        const kind = activeTab === "gatherings" ? "gathering" : localState.composerKind || "update";
        const btn = compForm.querySelector('button[type="submit"]');
        if (btn) btn.disabled = true;
        try {
          await ui.dispatchIntent("social.createPost", {
            alias: slugFromStory(body, count),
            householdId,
            kind,
            audience,
            body,
            effectiveDate: ui.todayIso(),
            ...(eventDate ? { eventDate } : {}),
          });
          ui.toast("Posted to circle.", "success");
        } catch (err) {
          ui.toast(err.message);
          if (btn) btn.disabled = false;
        }
      });

      root.querySelectorAll("[data-feed-filter]").forEach((btn) => {
        btn.addEventListener("click", () => {
          localState.filter = btn.dataset.feedFilter || "all";
          if (activeTab !== "home") {
            ui.setShellTab?.("home", "social");
          } else {
            ui.renderView();
          }
        });
      });

      root.querySelectorAll("[data-social-sys-scope]").forEach((btn) => {
        btn.addEventListener("click", () => {
          localState.activityScope = btn.dataset.socialSysScope || "milestones";
          ui.renderView();
        });
      });

      const searchInput = root.querySelector("#feed-search-input");
      searchInput?.addEventListener("input", () => {
        localState.query = searchInput.value;
        const pos = searchInput.selectionStart;
        ui.renderView();
        const refreshed = document.getElementById("feed-search-input");
        if (refreshed) {
          refreshed.focus();
          if (typeof pos === "number") refreshed.setSelectionRange(pos, pos);
        }
      });

      root.querySelectorAll("[data-social-toggle-reply]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const postId = btn.dataset.socialToggleReply;
          if (!postId) return;
          if (localState.expandedComments.has(postId)) localState.expandedComments.delete(postId);
          else localState.expandedComments.add(postId);
          ui.renderView();
          root.querySelector(`[data-social-reply-form="${CSS.escape(postId)}"] input`)?.focus();
        });
      });

      root.querySelectorAll("[data-social-reply-form]").forEach((form) => {
        form.addEventListener("submit", async (e) => {
          e.preventDefault();
          const postId = form.dataset.socialReplyForm;
          const input = form.querySelector("input[name='body']");
          const body = (input?.value || "").trim();
          if (!postId || !body) return;
          input.disabled = true;
          try {
            await ui.dispatchIntent("core.addComment", {
              targetEntityId: "social.post",
              targetRecordId: postId,
              body,
            });
            localState.expandedComments.add(postId);
          } catch (err) {
            ui.toast(err.message);
            input.disabled = false;
          }
        });
      });
    },
  });

  // Live Canvas Widget (for embedding inside other shells)
  ui.registerCanvasWidget?.("social-pulse", {
    title: "Circle Feed",
    accent: "#e11d48",
    span: "normal",
    order: 36,
    focusView: "entity:social.post",
    appliesTo: (st) => Boolean(st?.schema?.entities?.["social.post"]),
    render(state) {
      const esc = ui.escapeHtml;
      const today = ui.todayIso();
      const posts = Object.values(state.projection?.entities?.["social.post"] || {}).sort((a, b) =>
        String(b.data?.postDate || b.createdAt || "").localeCompare(String(a.data?.postDate || a.createdAt || "")),
      );
      if (posts.length === 0) return `<p class="page-desc" style="margin:0">No posts shared yet.</p>`;
      return `<div style="display:flex;flex-direction:column;gap:0.5rem">
        ${posts
          .slice(0, 2)
          .map((rec) => {
            const hhAlias = ui.resolveRefAlias("family.household", String(rec.data?.householdId || ""));
            const likes = Number(rec.data?.endorsements || 0);
            const endorsePayload = esc(JSON.stringify({ postId: rec.id, reaction: "appreciate", effectiveDate: today }));
            return `<div class="app-social-post" style="padding:0.7rem 0.85rem;box-shadow:none;gap:0.4rem">
              <div class="row-actions-cell" style="justify-content:space-between">
                <span class="mono" style="font-size:0.78rem;font-weight:700">${esc(hhAlias)} · <button type="button" class="record-title-btn mono" data-inspect-entity="social.post" data-inspect-record="${esc(rec.id)}">${esc(rec.data?.alias || "#post")}</button></span>
                <button type="button" class="app-social-heart-btn${likes > 0 ? " has-likes" : ""}" data-direct-intent="social.endorsePost" data-direct-payload="${endorsePayload}">♥ ${likes}</button>
              </div>
              <div style="font-size:0.84rem;line-height:1.45">${esc(String(rec.data?.body || "").slice(0, 140))}</div>
            </div>`;
          })
          .join("")}
      </div>`;
    },
  });

  // Standalone Entity Slot (when social.post is mounted inside another shell)
  ui.registerSlot("feed", {
    label: "Feed",
    appliesTo: (def) => def.id === "social.post",
    render(_entityId, ctx) {
      const state = ui.getState();
      const allPosts = [...ctx.records].sort((a, b) =>
        String(b.data?.postDate || b.createdAt || "").localeCompare(String(a.data?.postDate || a.createdAt || "")),
      );
      return `
        <div class="app-social-zine-shell">
          <div class="surface-bar">
            <div class="surface-title-inline">
              <h1>Circle Feed</h1>
              <span class="badge">${allPosts.length}</span>
            </div>
          </div>
          ${renderComposerCardHtml(ui, state)}
          <div class="app-social-stream">
            ${
              allPosts.length === 0
                ? ui.renderEmptyState({ icon: "✳", title: "No posts yet", desc: "Share an update or gathering above." })
                : allPosts.map((rec) => renderSocialPostCardHtml(ui, state, rec, false)).join("")
            }
          </div>
        </div>`;
    },
    mount(root, _eid, _ctx) {
      const state = ui.getState();
      root.querySelectorAll("[data-soc-comp-kind]").forEach((btn) => {
        btn.addEventListener("click", () => {
          localState.composerKind = btn.dataset.socCompKind || "update";
          ui.renderView();
        });
      });
      const compForm = root.querySelector("#social-shell-composer");
      compForm?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const householdId = root.querySelector("#soc-comp-hh")?.value || "";
        const audience = root.querySelector("#soc-comp-aud")?.value || "all-circles";
        const body = (root.querySelector("#soc-comp-body")?.value || "").trim();
        const eventDate = root.querySelector("#soc-comp-date")?.value || "";
        if (!householdId || !body) return;
        const count = Object.keys(state.projection?.entities?.["social.post"] || {}).length + 1;
        try {
          await ui.dispatchIntent("social.createPost", {
            alias: slugFromStory(body, count),
            householdId,
            kind: localState.composerKind || "update",
            audience,
            body,
            effectiveDate: ui.todayIso(),
            ...(eventDate ? { eventDate } : {}),
          });
          ui.toast("Posted.", "success");
        } catch (err) {
          ui.toast(err.message);
        }
      });
    },
  });

  ui.registerInboxProvider("social", (state, push) => {
    const today = ui.todayIso();
    const intents = state.schema?.intents || {};
    const recentPosts = Object.values(state.projection?.entities?.["social.post"] || {}).sort((a, b) =>
      String(b.data?.postDate || b.createdAt || "").localeCompare(String(a.data?.postDate || a.createdAt || "")),
    );
    let zeroEndorseShown = 0;
    for (const post of recentPosts) {
      const eventDate = String(post.data?.eventDate || "");
      if (post.data?.kind === "gathering" && eventDate && eventDate >= today) {
        push({
          id: `post:gathering:${post.id}`,
          key: `post:gathering:${post.id}:${eventDate}`,
          priority: "review",
          score: 56,
          entityId: "social.post",
          recordId: post.id,
          entityLabel: "Feed",
          title: `Upcoming gathering: ${post.data?.alias || "#gathering"}`,
          reason: `${ui.resolveRefAlias("family.household", String(post.data?.householdId || ""))} scheduled for ${eventDate}.`,
          meta: post.data?.audience || "all-circles",
          primaryAction: intents["social.endorsePost"]
            ? {
                label: "✓ Going",
                intentId: "social.endorsePost",
                directPayload: { postId: post.id, reaction: "attending", effectiveDate: today },
              }
            : { label: "Open Feed", nav: "entity:social.post" },
        });
      } else if (Number(post.data?.endorsements || 0) === 0 && zeroEndorseShown < 3) {
        zeroEndorseShown += 1;
        push({
          id: `post:new:${post.id}`,
          key: `post:new:${post.id}:0`,
          priority: "review",
          score: 40,
          entityId: "social.post",
          recordId: post.id,
          entityLabel: "Feed",
          title: `New post: ${post.data?.alias || "#update"}`,
          reason: String(post.data?.body || "").slice(0, 88) || "New community post.",
          meta: post.data?.postDate || post.createdAt?.slice(0, 10) || "",
          primaryAction: intents["social.endorsePost"]
            ? {
                label: "♥ Appreciate",
                intentId: "social.endorsePost",
                directPayload: { postId: post.id, reaction: "appreciate", effectiveDate: today },
              }
            : { label: "Open Feed", nav: "entity:social.post" },
          secondaryNav: "entity:social.post",
        });
      }
    }
  });
}

export function mountUi(scope, scopedUi) {
  if (scope?.signal?.aborted || !scopedUi) return;
  _scopedUi = scopedUi;
  scope?.trackDisposer?.(() => {
    if (_scopedUi === scopedUi) _scopedUi = null;
  });
  registerSocialUI(scope);
}

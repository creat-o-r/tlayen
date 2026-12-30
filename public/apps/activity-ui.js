// Self-registering Activity UI Module — Spatial 3-Lane Time River + Live Canvas Stream
// Inline zero-modal scheduling, 1-click completion, and 1-click +1d / +7d date nudges.

const ACTIVITY_TYPE_ORDER = ["todo", "call", "email", "meeting", "review", "deadline"];

const ACTIVITY_RIVER_CSS = `
.app-act-river-shell {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}
.app-act-river-lanes {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.85rem;
  align-items: start;
}
@media (max-width: 980px) {
  .app-act-river-lanes {
    grid-template-columns: minmax(0, 1fr);
  }
}
@supports (container-type: inline-size) {
  @container (max-width: 820px) {
    .app-act-river-lanes {
      grid-template-columns: minmax(0, 1fr);
    }
  }
}
.app-act-lane.is-drop-target {
  border-color: var(--accent);
  box-shadow: inset 0 0 0 2px var(--accent);
}
.app-act-card.is-dragging-card {
  position: relative;
  z-index: 30;
  pointer-events: none;
  box-shadow: var(--shadow-md);
  border-color: var(--accent);
}
.app-act-lane {
  border: 1px solid var(--border);
  border-radius: 16px;
  background: color-mix(in srgb, var(--surface) 80%, var(--bg));
  padding: 0.75rem;
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
  content-visibility: auto;
  contain-intrinsic-size: auto 320px;
}
.app-act-lane.lane-overdue {
  border-color: color-mix(in srgb, var(--danger) 32%, var(--border));
  background: linear-gradient(180deg, color-mix(in srgb, var(--danger) 5%, var(--surface)), var(--surface));
}
.app-act-lane.lane-today {
  border-color: color-mix(in srgb, var(--warn) 35%, var(--border));
  background: linear-gradient(180deg, color-mix(in srgb, var(--warn) 5%, var(--surface)), var(--surface));
}
.app-act-lane-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.45rem;
  padding-inline: 0.2rem;
}
.app-act-lane-title {
  font-size: 0.76rem;
  font-weight: 750;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--muted);
}
.app-act-card {
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--surface);
  padding: 0.65rem 0.75rem;
  display: flex;
  flex-direction: column;
  gap: 0.42rem;
  box-shadow: var(--shadow-sm);
}
.app-act-card-head {
  display: flex;
  align-items: flex-start;
  gap: 0.5rem;
}
.app-act-card-body {
  flex: 1 1 auto;
  min-inline-size: 0;
  display: flex;
  flex-direction: column;
  gap: 0.22rem;
}
.app-act-card-foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.35rem;
  padding-block-start: 0.32rem;
  border-block-start: 1px dashed var(--border);
}
.planner-shell {
  display: grid;
  grid-template-columns: 232px minmax(0, 1fr);
  min-block-size: calc(100dvh - 2.6rem);
}
.planner-sidebar {
  border-inline-end: 1px solid var(--border);
  background: color-mix(in srgb, var(--surface) 92%, var(--bg));
  padding: 0.95rem 0.75rem;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  overflow-y: auto;
}
.planner-nav-btn {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.44rem 0.65rem;
  border-radius: 9px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--text);
  font: inherit;
  font-size: 0.84rem;
  font-weight: 560;
  cursor: pointer;
  text-align: start;
}
.planner-nav-btn:hover {
  background: var(--surface-alt);
}
.planner-nav-btn[aria-current="page"] {
  background: color-mix(in srgb, #ea580c 12%, var(--surface));
  border-color: color-mix(in srgb, #ea580c 30%, var(--border));
  color: #ea580c;
  font-weight: 750;
}
@media (max-width: 860px) {
  .planner-shell {
    grid-template-columns: minmax(0, 1fr);
  }
  .planner-sidebar {
    display: none;
  }
}

/* Quiet on-demand row & inline badges */
.activity-pill-quiet {
  padding: 0.14rem 0.36rem;
  font-size: 0.72rem;
  line-height: 1;
  color: var(--muted);
  border-color: transparent;
  background: transparent;
  opacity: 0.45;
  transition: opacity 0.12s ease, background-color 0.12s ease, border-color 0.12s ease;
}
.activity-pill-quiet:hover,
.activity-pill-quiet:focus-visible,
tr:hover .activity-pill-quiet,
article:hover .activity-pill-quiet,
.card:hover .activity-pill-quiet {
  opacity: 1;
  color: var(--text);
  border-color: var(--border);
  background: var(--surface-alt);
}
sc-activity-badge[mode="inline"] {
  display: inline-flex;
  align-items: center;
  margin-inline-start: 0.35rem;
  vertical-align: middle;
}
sc-activity-badge[mode="inline"]:empty,
sc-activity-badge[hidden] {
  display: none;
}
.activity-pill-inline {
  padding: 0.08rem 0.38rem;
  font-size: 0.68rem;
  line-height: 1.3;
  border-radius: 999px;
  font-weight: 700;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 0.2rem;
}

/* Contextual on-demand collapsible strip */
sc-activity-strip:empty,
sc-activity-strip[hidden] {
  display: none;
}
sc-activity-strip[mode="strip"] {
  display: block;
}
.act-context-strip {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: color-mix(in srgb, var(--surface) 92%, var(--bg));
  margin-block-end: 0.75rem;
  overflow: hidden;
  font-size: 0.82rem;
}
.act-context-strip.tone-overdue {
  border-color: color-mix(in srgb, var(--danger) 35%, var(--border));
  background: color-mix(in srgb, var(--danger) 5%, var(--surface));
}
.act-context-strip.tone-today {
  border-color: color-mix(in srgb, var(--warn) 38%, var(--border));
  background: color-mix(in srgb, var(--warn) 5%, var(--surface));
}
.act-context-strip-bar {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.42rem 0.68rem;
  min-block-size: 2.15rem;
}
.act-context-strip-label {
  display: inline-flex;
  align-items: center;
  gap: 0.32rem;
  font-weight: 680;
  white-space: nowrap;
}
.act-context-strip.tone-overdue .act-context-strip-label {
  color: var(--danger);
}
.act-context-strip.tone-today .act-context-strip-label {
  color: var(--warn);
}
.act-context-strip-preview {
  color: var(--muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-inline-size: 0;
  flex: 1 1 auto;
}
.act-context-strip-actions {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  margin-inline-start: auto;
  flex-shrink: 0;
}
.act-context-strip-body {
  padding: 0.55rem 0.68rem 0.68rem;
  border-block-start: 1px dashed var(--border);
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  background: var(--surface);
}
@media (max-width: 720px) {
  .act-context-strip-preview {
    display: none;
  }
}

/* Topbar contextual Activity Pulse & Popover Tray */
.act-pulse-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  padding: 0.28rem 0.52rem;
  font-size: 0.78rem;
  font-weight: 650;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text);
  cursor: pointer;
  white-space: nowrap;
  line-height: 1.2;
}
.act-pulse-btn:hover {
  background: var(--surface-alt);
}
.act-pulse-btn.tone-quiet {
  border-color: transparent;
  background: transparent;
  color: var(--muted);
  padding-inline: 0.42rem;
}
.act-pulse-btn.tone-quiet:hover {
  color: var(--text);
  background: var(--surface-alt);
  border-color: var(--border);
}
.act-pulse-btn.tone-overdue {
  background: var(--danger-bg);
  color: var(--danger);
  border-color: color-mix(in srgb, var(--danger) 35%, transparent);
}
.act-pulse-btn.tone-today {
  background: var(--warn-bg);
  color: var(--warn);
  border-color: color-mix(in srgb, var(--warn) 38%, transparent);
}
.act-pulse-btn.tone-open {
  background: var(--surface-alt);
  color: var(--brand);
  border-color: color-mix(in srgb, var(--brand) 30%, transparent);
}
.act-pulse-dot {
  inline-size: 0.45rem;
  block-size: 0.45rem;
  border-radius: 999px;
  background: var(--warn);
  display: inline-block;
}
.act-tray-popover {
  position: fixed;
  inset: auto;
  inset-block-start: 3.15rem;
  inset-inline-end: 0.75rem;
  margin: 0;
  padding: 0;
  inline-size: min(410px, calc(100dvw - 1.5rem));
  max-block-size: min(76dvh, 620px);
  border: 1px solid var(--border);
  border-radius: 14px;
  background: var(--surface);
  color: var(--text);
  box-shadow: var(--shadow-lg, 0 18px 40px rgba(0, 0, 0, 0.22));
  overflow: hidden;
}
.act-tray-popover:popover-open {
  display: flex;
  flex-direction: column;
}
.act-tray-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.65rem 0.85rem;
  border-block-end: 1px solid var(--border);
  background: color-mix(in srgb, var(--surface) 88%, var(--bg));
}
.act-tray-title {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  font-weight: 720;
  font-size: 0.9rem;
}
.act-tray-tabs {
  display: flex;
  align-items: center;
  gap: 0.3rem;
  padding: 0.45rem 0.85rem;
  border-block-end: 1px solid var(--border);
}
.act-tray-quick {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  padding: 0.6rem 0.85rem;
  border-block-end: 1px solid var(--border);
  background: var(--bg);
}
.act-tray-quick-row {
  display: flex;
  align-items: center;
  gap: 0.35rem;
}
.act-tray-quick-row input[type="text"] {
  flex: 1 1 auto;
  min-inline-size: 0;
  font: inherit;
  font-size: 0.82rem;
  padding: 0.36rem 0.52rem;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface);
  color: var(--text);
}
.act-tray-quick-row select,
.act-tray-quick-row input[type="date"] {
  font: inherit;
  font-size: 0.75rem;
  padding: 0.32rem 0.38rem;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface);
  color: var(--text);
}
.act-tray-link-toggle {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  font-size: 0.72rem;
  color: var(--muted);
  background: transparent;
  border: none;
  padding: 0;
  cursor: pointer;
  align-self: flex-start;
}
.act-tray-link-toggle:hover {
  color: var(--brand);
}
.act-tray-list {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  padding: 0.65rem 0.85rem 0.85rem;
  overflow-y: auto;
  scrollbar-gutter: stable;
  flex: 1 1 auto;
  min-block-size: 0;
}
.act-tray-empty {
  text-align: center;
  padding: 1.1rem 0.5rem;
  font-size: 0.82rem;
  color: var(--muted);
}

/* Inline quick-add inside strips, drawer, dock, and form pane */
.act-inline-add {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.35rem;
}
.act-inline-add input[type="text"] {
  flex: 1 1 140px;
  min-inline-size: 0;
  font: inherit;
  font-size: 0.8rem;
  padding: 0.34rem 0.5rem;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--bg);
  color: var(--text);
}
.act-inline-add select,
.act-inline-add input[type="date"] {
  font: inherit;
  font-size: 0.74rem;
  padding: 0.3rem 0.35rem;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--bg);
  color: var(--text);
}

/* Rich Form Side-Pane & Dock Panel */
.act-pane-shell {
  display: flex;
  flex-direction: column;
  block-size: 100%;
  min-block-size: 0;
}
.act-pane-body {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 0.65rem 0.75rem;
  overflow-y: auto;
  scrollbar-gutter: stable;
  flex: 1 1 auto;
  min-block-size: 0;
}

/* Unified System Activity Stream Rows & Details */
.act-pulse-btn.tone-system {
  background: color-mix(in srgb, var(--brand) 12%, var(--surface));
  color: var(--brand);
  border-color: color-mix(in srgb, var(--brand) 32%, transparent);
}
.act-sys-details {
  margin-block-start: 0.45rem;
  border-block-start: 1px dashed var(--border);
  padding-block-start: 0.42rem;
}
.act-sys-details > summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.4rem;
  cursor: pointer;
  font-size: 0.75rem;
  font-weight: 650;
  color: var(--muted);
  list-style: none;
}
.act-sys-details > summary::-webkit-details-marker {
  display: none;
}
.act-sys-details > summary:hover {
  color: var(--text);
}
.act-sys-preview {
  font-weight: 450;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-inline-size: 62%;
  opacity: 0.85;
}
.act-sys-list {
  display: flex;
  flex-direction: column;
  gap: 0.32rem;
  margin-block-start: 0.4rem;
}
.act-sys-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.45rem;
  padding: 0.42rem 0.55rem;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: color-mix(in srgb, var(--bg) 60%, var(--surface));
  font-size: 0.78rem;
  line-height: 1.35;
}
.act-sys-row-main {
  flex: 1 1 auto;
  min-inline-size: 0;
  display: flex;
  flex-direction: column;
  gap: 0.16rem;
}
.act-sys-row-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.32rem;
  font-size: 0.71rem;
  color: var(--muted);
}
.act-sys-row-summary {
  color: var(--text);
  word-break: break-word;
}
.act-sys-filter-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.35rem;
}
`;

/** @type {any} */
let _scopedUi = null;
function getUI() {
  return _scopedUi;
}

function getAllActivities(state) {
  return Object.values(state?.projection?.entities?.["activity.task"] || {});
}

function getRecordActivities(state, entityId, recordId) {
  return getAllActivities(state).filter(
    (a) =>
      String(a.data?.targetEntityId || "") === String(entityId) &&
      String(a.data?.targetRecordId || "") === String(recordId),
  );
}

function summarizeActivities(list, today) {
  let open = 0;
  let overdue = 0;
  let dueToday = 0;
  let upcoming = 0;
  let done = 0;
  let nextDue = "";
  for (const act of list) {
    const status = String(act.data?.status || "planned");
    const due = String(act.data?.dueDate || "");
    if (status === "done") {
      done += 1;
      continue;
    }
    if (status !== "planned") continue;
    open += 1;
    if (due && due < today) overdue += 1;
    else if (due && due === today) dueToday += 1;
    else upcoming += 1;
    if (due && (!nextDue || due < nextDue)) nextDue = due;
  }
  return { total: list.length, open, overdue, dueToday, upcoming, done, nextDue };
}

function shiftCalendarMonth(ym, delta) {
  const [y, m] = String(ym || "").split("-").map(Number);
  const d = new Date(Date.UTC(y || 2026, (m || 1) - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

const stripExpandedKeys = new Set();
const stripDismissedSignature = new Map();
const drawerQuickOpenKeys = new Set();
const trayState = {
  tab: "auto", // "auto" | "here" | "due" | "system" | "all"
  sysFilter: "here", // "here" | "all" | "kernel"
  linkToContext: true,
  lastScopeKey: "",
};
const dockActivityState = {
  tab: "auto", // "auto" | "here" | "due" | "system" | "all"
  sysFilter: "here", // "here" | "all" | "kernel"
  linkToContext: true,
};
const lastSeenSeqByCell = new Map();

function getMaxEventSeq(state) {
  let max = 0;
  for (const ev of state?.events || []) {
    const n = Number(ev?.seq ?? 0);
    if (n > max) max = n;
  }
  return max;
}

function getUnseenSystemCount(state) {
  const cellId = String(state?.cellId || "default");
  const maxSeq = getMaxEventSeq(state);
  if (!lastSeenSeqByCell.has(cellId)) {
    // Initialize to current tip so historical/seeded events never spam as "unseen"
    lastSeenSeqByCell.set(cellId, maxSeq);
    return 0;
  }
  const seen = lastSeenSeqByCell.get(cellId);
  let count = 0;
  for (const ev of state?.events || []) {
    if (Number(ev?.seq ?? 0) > seen) count += 1;
  }
  return count;
}

function markSystemSeen(state) {
  const cellId = String(state?.cellId || "default");
  lastSeenSeqByCell.set(cellId, getMaxEventSeq(state));
}

function extractEventTarget(ev, state) {
  const p = ev?.payload || {};
  const intentDef = state?.schema?.intents?.[ev?.intentId];
  const entities = state?.projection?.entities || {};

  if (p.targetEntityId && p.targetRecordId && entities[p.targetEntityId]?.[p.targetRecordId]) {
    return { entityId: String(p.targetEntityId), recordId: String(p.targetRecordId) };
  }
  const primaryEntity = intentDef?.targetEntityId || "";
  if (primaryEntity && p.id && entities[primaryEntity]?.[p.id]) {
    return { entityId: primaryEntity, recordId: String(p.id) };
  }
  if (primaryEntity && Array.isArray(intentDef?.fields)) {
    for (const f of intentDef.fields) {
      if (f.type === "ref" && f.refEntity && p[f.name] && entities[f.refEntity]?.[String(p[f.name])]) {
        return { entityId: f.refEntity, recordId: String(p[f.name]) };
      }
    }
  }
  if (p.recordId && p.entityId && entities[p.entityId]?.[p.recordId]) {
    return { entityId: String(p.entityId), recordId: String(p.recordId) };
  }
  return null;
}

function eventMatchesRecord(ev, recordEntityId, recordId, state) {
  const p = ev?.payload || {};
  const rid = String(recordId || "");
  if (!rid) return false;
  if (String(p.id || "") === rid) return true;
  if (String(p.targetRecordId || "") === rid) return true;
  if (String(p.recordId || "") === rid) return true;
  const intentDef = state?.schema?.intents?.[ev?.intentId];
  if (Array.isArray(intentDef?.fields)) {
    for (const f of intentDef.fields) {
      if (f.type === "ref" && String(p[f.name] || "") === rid) return true;
    }
  }
  for (const val of Object.values(p)) {
    if (typeof val === "string" && val === rid) return true;
  }
  void recordEntityId;
  return false;
}

function getScopedSystemEvents(state, scope = {}, limit = 30) {
  const all = [...(state?.events || [])].reverse(); // newest first
  const mode = scope.mode || "here"; // "here" | "all" | "kernel" | "record"
  const entitySet = new Set(scope.entityIds || []);
  const appId = String(scope.appId || "");

  const filtered = all.filter((ev) => {
    if (mode === "all") return true;
    if (mode === "kernel") return ev.appId === "kernel";
    if (mode === "record") return eventMatchesRecord(ev, scope.recordEntityId, scope.recordId, state);
    // "here": match record if open, else shell/entity scope
    if (scope.recordEntityId && scope.recordId) {
      return eventMatchesRecord(ev, scope.recordEntityId, scope.recordId, state);
    }
    if (entitySet.size === 0 && !appId) return true;
    if (appId && ev.appId === appId) return true;
    const p = ev.payload || {};
    const intentDef = state?.schema?.intents?.[ev.intentId];
    if (intentDef?.targetEntityId && entitySet.has(intentDef.targetEntityId)) return true;
    if (p.targetEntityId && entitySet.has(String(p.targetEntityId))) return true;
    if (p.entityId && entitySet.has(String(p.entityId))) return true;
    return false;
  });

  return filtered.slice(0, limit);
}

function formatEventTimeShort(iso) {
  const s = String(iso || "");
  if (s.length >= 16) return `${s.slice(5, 10)} ${s.slice(11, 16)}`;
  return s.slice(0, 10) || "";
}

function renderSystemEventRowHtml(ev, uiObj, state, compact = true) {
  const esc = uiObj.escapeHtml;
  const appInfo = (state?.schema?.apps || []).find((a) => a.id === ev.appId);
  const badgeLabel = ev.appId === "kernel" ? "system" : appInfo?.label || ev.appId || "event";
  const badgeCls = ev.appId === "kernel" ? "badge-warn" : "";
  const summary = uiObj.describeEventPlain ? uiObj.describeEventPlain(ev) : String(ev.intentId || "Event");
  const target = extractEventTarget(ev, state);
  const timeShort = formatEventTimeShort(ev.timestamp || ev.recordedAt || ev.effectiveDate);

  return `
    <div class="act-sys-row">
      <div class="act-sys-row-main">
        <div class="act-sys-row-meta">
          <span class="badge ${badgeCls}">${esc(badgeLabel)}</span>
          <span class="mono">${esc(ev.actorAlias || "@system")}</span>
          <span>${esc(timeShort)}</span>
          ${!compact && ev.seq ? `<span class="mono">#${esc(String(ev.seq))}</span>` : ""}
        </div>
        <div class="act-sys-row-summary">${esc(summary)}</div>
      </div>
      ${
        target && target.entityId !== "activity.task"
          ? `<button type="button" class="link-btn mono" style="padding:0;font-size:0.74rem;flex-shrink:0" data-sc-act-jump-entity="${esc(target.entityId)}" data-sc-act-jump-record="${esc(target.recordId)}" title="Inspect record">↗</button>`
          : ""
      }
    </div>`;
}

function sortByUrgency(list) {
  return [...list].sort((a, b) => {
    const ad = String(a.data?.dueDate || "9999-99-99");
    const bd = String(b.data?.dueDate || "9999-99-99");
    if (ad !== bd) return ad.localeCompare(bd);
    const pRank = { urgent: 0, high: 1, normal: 2, low: 3 };
    const ap = pRank[String(a.data?.priority || "normal")] ?? 2;
    const bp = pRank[String(b.data?.priority || "normal")] ?? 2;
    return ap - bp;
  });
}

function getShellEntities(state, shell) {
  if (!shell) return [];
  const entities = state?.schema?.entities || {};
  const set = new Set();
  for (const id of shell.claimedEntities || []) {
    if (id && id !== "activity.task" && entities[id]) set.add(id);
  }
  for (const ent of Object.values(entities)) {
    if (!ent || ent.navHidden || ent.id === "activity.task") continue;
    if (ent.appId && ent.appId === shell.appId) set.add(ent.id);
  }
  return Array.from(set);
}

function resolveActivityContext(state, extraCtx = {}) {
  const ui = getUI();
  const today = ui ? ui.todayIso() : new Date().toISOString().slice(0, 10);
  const all = getAllActivities(state);
  const allOpenActivities = sortByUrgency(all.filter((a) => a.data?.status === "planned"));
  const dueNowActivities = allOpenActivities.filter((a) => a.data?.dueDate && String(a.data.dueDate) <= today);
  const allSummary = summarizeActivities(all, today);

  const entities = state?.schema?.entities || {};
  const activeView = String(extraCtx.activeView ?? state?.activeView ?? "");
  const activeShell = extraCtx.activeShell !== undefined ? extraCtx.activeShell : ui?.getActiveShell?.();
  const shellTab = String(extraCtx.shellTab ?? (activeShell ? ui?.getShellTab?.(activeShell.id) || "" : ""));
  const inFullShell = Boolean(activeShell && !["whitepaper", "apps", "events", "schema"].includes(activeView));

  let scopeKey = `view:${activeView || "overview"}`;
  let scopeLabel = "Workspace";
  let entityIds = [];
  let recordEntityId = "";
  let recordId = "";
  let recordLabel = "";

  if (inFullShell && activeShell) {
    if (shellTab.startsWith("ext:entity:")) {
      const eid = shellTab.slice("ext:entity:".length);
      if (entities[eid] && eid !== "activity.task") {
        entityIds = [eid];
        scopeKey = `shell:${activeShell.id}:entity:${eid}`;
        scopeLabel = String(entities[eid].pluralLabel || entities[eid].label || eid);
      }
    } else if (/^entity:[a-z0-9_.-]{1,56}$/.test(activeView) && activeView !== "entity:activity.task") {
      const eid = activeView.slice("entity:".length);
      if (entities[eid]) {
        entityIds = [eid];
        scopeKey = `shell:${activeShell.id}:entity:${eid}`;
        scopeLabel = String(entities[eid].pluralLabel || entities[eid].label || eid);
      }
    }
    if (entityIds.length === 0) {
      entityIds = getShellEntities(state, activeShell);
      scopeKey = `shell:${activeShell.id}`;
      scopeLabel = String(activeShell.label || activeShell.id);
    }
  } else if (/^entity:[a-z0-9_.-]{1,56}$/.test(activeView) && activeView !== "entity:activity.task") {
    const eid = activeView.slice("entity:".length);
    if (entities[eid]) {
      entityIds = [eid];
      scopeKey = `entity:${eid}`;
      scopeLabel = String(entities[eid].pluralLabel || entities[eid].label || eid);
    }
  } else if (activeView === "registers") {
    scopeKey = "view:registers";
    scopeLabel = "Ledgers";
  } else if (activeView === "events") {
    scopeKey = "view:events";
    scopeLabel = "History";
  } else if (activeView === "overview") {
    scopeKey = "view:overview";
    scopeLabel = "Workspace";
  }

  // If inspector drawer is open on a specific non-task record, surface record label as optional link
  if (state?.activeInspector?.entityId && state?.activeInspector?.recordId && state.activeInspector.entityId !== "activity.task") {
    const inspEl = document.getElementById("record-drawer");
    const inspOpen = Boolean(inspEl && (inspEl.open || inspEl.matches?.(":popover-open")));
    if (inspOpen) {
      recordEntityId = String(state.activeInspector.entityId);
      recordId = String(state.activeInspector.recordId);
      recordLabel = ui ? ui.resolveRefAlias(recordEntityId, recordId) : recordId;
    }
  }

  let scopedActivities = all;
  if (recordEntityId && recordId) {
    scopedActivities = getRecordActivities(state, recordEntityId, recordId);
    scopeKey = `record:${recordEntityId}:${recordId}`;
    scopeLabel = recordLabel || recordId;
  } else if (entityIds.length > 0) {
    const idSet = new Set(entityIds);
    scopedActivities = all.filter((a) => idSet.has(String(a.data?.targetEntityId || "")));
  }

  const scopedOpenActivities = sortByUrgency(scopedActivities.filter((a) => a.data?.status === "planned"));
  const scopedSummary = summarizeActivities(scopedActivities, today);

  return {
    today,
    scopeKey,
    scopeLabel,
    entityIds,
    primaryEntityId: recordEntityId || entityIds[0] || "",
    recordEntityId,
    recordId,
    recordLabel,
    activeShell: inFullShell ? activeShell : null,
    scopedActivities,
    scopedOpenActivities,
    scopedSummary,
    dueNowActivities,
    allOpenActivities,
    allSummary,
  };
}

function getDismissSignature(acts) {
  return acts
    .map((a) => `${a.id}:${a.data?.dueDate || ""}:${a.data?.status || ""}`)
    .sort()
    .join("|");
}

// ---------- Standard Web Components ----------
class ScActivityBadge extends HTMLElement {
  connectedCallback() {
    this.render();
  }
  static get observedAttributes() {
    return ["entity", "record", "mode"];
  }
  attributeChangedCallback() {
    if (this.isConnected) this.render();
  }
  render() {
    const ui = getUI();
    if (!ui) return;
    const state = ui.getState();
    if (!state?.schema?.intents?.["activity.schedule"]) {
      this.innerHTML = "";
      this.hidden = true;
      return;
    }
    const entityId = this.getAttribute("entity") || "";
    const recordId = this.getAttribute("record") || "";
    const mode = this.getAttribute("mode") || "row";
    const esc = ui.escapeHtml;
    const list = getRecordActivities(state, entityId, recordId);
    const openList = sortByUrgency(list.filter((a) => a.data?.status === "planned"));
    const summary = summarizeActivities(list, ui.todayIso());
    const nextHint = openList[0]
      ? `Next: ${openList[0].data?.summary || "task"}${openList[0].data?.dueDate ? ` (${openList[0].data.dueDate})` : ""}`
      : "";

    if (summary.overdue > 0) {
      this.hidden = false;
      const cls = mode === "inline" ? "activity-pill-inline activity-pill-overdue" : "btn btn-sm activity-pill activity-pill-overdue";
      const label = mode === "inline" ? `⚠ ${summary.overdue}` : `⚠ ${summary.overdue} overdue`;
      this.innerHTML = `<button type="button" class="${cls}" title="${esc(nextHint || `${summary.overdue} overdue — click to inspect`)}" aria-label="${summary.overdue} overdue activity">${label}</button>`;
    } else if (summary.dueToday > 0) {
      this.hidden = false;
      const cls = mode === "inline" ? "activity-pill-inline activity-pill-today" : "btn btn-sm activity-pill activity-pill-today";
      const label = mode === "inline" ? `● ${summary.dueToday}` : `● ${summary.dueToday} today`;
      this.innerHTML = `<button type="button" class="${cls}" title="${esc(nextHint || `${summary.dueToday} due today — click to inspect`)}" aria-label="${summary.dueToday} activity due today">${label}</button>`;
    } else if (summary.open > 0) {
      this.hidden = false;
      const cls = mode === "inline" ? "activity-pill-inline activity-pill-open" : "btn btn-sm activity-pill activity-pill-open";
      const label = mode === "inline" ? `⏱ ${summary.open}` : `⏱ ${summary.open} open`;
      this.innerHTML = `<button type="button" class="${cls}" title="${esc(nextHint || `${summary.open} open — click to inspect`)}" aria-label="${summary.open} open activity">${label}</button>`;
    } else if (mode === "inline") {
      // Strictly on-demand: zero noise when record has no open activities
      this.innerHTML = "";
      this.hidden = true;
      return;
    } else {
      this.hidden = false;
      this.innerHTML = `<button type="button" class="btn btn-secondary btn-sm activity-pill activity-pill-quiet" title="Schedule follow-up activity" aria-label="Schedule activity">+⏱</button>`;
    }
    this.querySelector("button")?.addEventListener("click", (e) => {
      e.stopPropagation();
      if (summary.total > 0 && ui.openRecordDrawer) {
        ui.openRecordDrawer(entityId, recordId, "activities");
      } else {
        ui.openIntentDialog("activity.schedule", { targetEntityId: entityId, targetRecordId: recordId });
      }
    });
  }
}

class ScActivityStrip extends HTMLElement {
  connectedCallback() {
    this.render();
  }
  static get observedAttributes() {
    return ["entity", "entities", "mode", "scope-key", "scope-label"];
  }
  attributeChangedCallback() {
    if (this.isConnected) this.render();
  }
  render() {
    const ui = getUI();
    if (!ui) return;
    const state = ui.getState();
    if (!state?.schema?.entities?.["activity.task"]) {
      this.innerHTML = "";
      this.hidden = true;
      return;
    }
    const esc = ui.escapeHtml;
    const mode = this.getAttribute("mode") || "strip";
    const today = ui.todayIso();

    if (mode === "block") {
      this.hidden = false;
      const openActs = sortByUrgency(getAllActivities(state).filter((a) => a.data?.status === "planned"));
      this.innerHTML = `
        <div class="block-activities">
          <div class="block-toolbar">
            <span class="badge">${openActs.length} open</span>
            <div class="row-actions-cell">
              <button type="button" class="btn btn-secondary btn-sm" data-act-open-all>Tasks</button>
              <button type="button" class="btn btn-primary btn-sm" data-act-new>+ Task</button>
            </div>
          </div>
          ${
            openActs.length === 0
              ? `<p class="page-desc" style="margin:0.5rem 0">All clear — no open tasks.</p>`
              : `<div class="activity-rows-list">${openActs.map((a) => renderRiverCardHtml(a, ui, today, true)).join("")}</div>`
          }
        </div>`;
      this.querySelector("[data-act-open-all]")?.addEventListener("click", () => ui.navigateTo("entity:activity.task"));
      this.querySelector("[data-act-new]")?.addEventListener("click", () => ui.openIntentDialog("activity.schedule"));
      wireActivityActionButtons(this, ui);
      return;
    }

    // Contextual on-demand collapsible strip
    const entitiesAttr = this.getAttribute("entities") || "";
    const singleEntity = this.getAttribute("entity") || "";
    const entityIds = entitiesAttr
      ? entitiesAttr.split(",").map((s) => s.trim()).filter(Boolean)
      : singleEntity
        ? [singleEntity]
        : [];
    const primaryEntityId = entityIds[0] || "";
    const scopeKey = this.getAttribute("scope-key") || (entityIds.length > 0 ? `entities:${entityIds.join(",")}` : "workspace");
    const entityDef = primaryEntityId ? state.schema?.entities?.[primaryEntityId] : null;
    const scopeLabel = this.getAttribute("scope-label") || entityDef?.pluralLabel || "Workspace";

    const idSet = new Set(entityIds);
    const matching = idSet.size > 0
      ? getAllActivities(state).filter((a) => idSet.has(String(a.data?.targetEntityId || "")))
      : getAllActivities(state);
    const openActs = sortByUrgency(matching.filter((a) => a.data?.status === "planned"));

    // Only surface as needed: zero open activities => render nothing
    if (openActs.length === 0) {
      this.innerHTML = "";
      this.hidden = true;
      return;
    }

    const sig = getDismissSignature(openActs);
    if (stripDismissedSignature.get(scopeKey) === sig) {
      this.innerHTML = "";
      this.hidden = true;
      return;
    }

    const summary = summarizeActivities(matching, today);
    const toneClass = summary.overdue > 0 ? "tone-overdue" : summary.dueToday > 0 ? "tone-today" : "tone-open";
    const statusParts = [];
    if (summary.overdue > 0) statusParts.push(`⚠ ${summary.overdue} overdue`);
    if (summary.dueToday > 0) statusParts.push(`● ${summary.dueToday} today`);
    if (summary.upcoming > 0 && summary.overdue === 0 && summary.dueToday === 0) statusParts.push(`⏱ ${summary.upcoming} open`);
    else if (summary.upcoming > 0) statusParts.push(`${summary.upcoming} upcoming`);

    const expanded = stripExpandedKeys.has(scopeKey);
    const next = openActs[0];
    const nextPreview = next ? `${next.data?.summary || "task"}${next.data?.dueDate ? ` · ${next.data.dueDate}` : ""}` : "";

    this.hidden = false;
    this.innerHTML = `
      <section class="act-context-strip ${toneClass}" aria-label="Activities for ${esc(scopeLabel)}">
        <div class="act-context-strip-bar">
          <span class="act-context-strip-label">${esc(statusParts.join(" · "))} <span style="font-weight:500;opacity:0.8">in ${esc(scopeLabel)}</span></span>
          <span class="act-context-strip-preview">${esc(nextPreview)}</span>
          <div class="act-context-strip-actions">
            <button type="button" class="btn btn-secondary btn-sm" style="padding:0.18rem 0.48rem;font-size:0.74rem" data-strip-toggle aria-expanded="${expanded}">${expanded ? "Hide ▴" : `Show ${openActs.length} ▾`}</button>
            <button type="button" class="btn btn-secondary btn-sm" style="padding:0.18rem 0.42rem;font-size:0.74rem" data-strip-add title="Schedule activity in ${esc(scopeLabel)}" aria-label="Schedule activity in ${esc(scopeLabel)}">+</button>
            <button type="button" class="icon-btn icon-btn-sm" data-strip-dismiss title="Dismiss until activities change" aria-label="Dismiss activity bar">✕</button>
          </div>
        </div>
        ${
          expanded
            ? `<div class="act-context-strip-body">
                ${renderInlineQuickAddHtml(ui, today, primaryEntityId, "", `Schedule in ${scopeLabel}…`, "data-strip-quick-form")}
                <div style="display:flex;flex-direction:column;gap:0.4rem">
                  ${openActs.slice(0, 6).map((a) => renderRiverCardHtml(a, ui, today, true)).join("")}
                </div>
                ${
                  openActs.length > 6
                    ? `<button type="button" class="link-btn" style="align-self:flex-start;padding:0;font-size:0.76rem" data-strip-open-planner>+${openActs.length - 6} more — open Planner →</button>`
                    : ""
                }
                ${(() => {
                  const sysEvents = getScopedSystemEvents(state, { mode: "here", entityIds }, 6);
                  if (sysEvents.length === 0) return "";
                  const latest = sysEvents[0];
                  const latestText = ui.describeEventPlain ? ui.describeEventPlain(latest) : latest.intentId;
                  return `<details class="act-sys-details">
                    <summary>
                      <span>Recent changes in ${esc(scopeLabel)} (${sysEvents.length})</span>
                      <span class="act-sys-preview">${esc(`${latest.actorAlias || "@system"} · ${latestText}`)}</span>
                    </summary>
                    <div class="act-sys-list">${sysEvents.map((ev) => renderSystemEventRowHtml(ev, ui, state, true)).join("")}</div>
                  </details>`;
                })()}
              </div>`
            : ""
        }
      </section>`;

    this.querySelector("[data-strip-toggle]")?.addEventListener("click", () => {
      if (stripExpandedKeys.has(scopeKey)) stripExpandedKeys.delete(scopeKey);
      else stripExpandedKeys.add(scopeKey);
      this.render();
    });
    this.querySelector("[data-strip-add]")?.addEventListener("click", () => {
      ui.openIntentDialog("activity.schedule", primaryEntityId ? { targetEntityId: primaryEntityId } : {});
    });
    this.querySelector("[data-strip-dismiss]")?.addEventListener("click", () => {
      stripDismissedSignature.set(scopeKey, sig);
      stripExpandedKeys.delete(scopeKey);
      this.render();
    });
    this.querySelector("[data-strip-open-planner]")?.addEventListener("click", () => {
      if (ui.switchShell) ui.switchShell("planner");
      else ui.navigateTo("entity:activity.task");
    });
    wireInlineQuickAdd(this.querySelector("[data-strip-quick-form]"), ui, state, () => ({
      targetEntityId: primaryEntityId,
      targetRecordId: "",
    }));
    wireActivityActionButtons(this, ui);
  }
}

if (!customElements.get("sc-activity-badge")) {
  customElements.define("sc-activity-badge", ScActivityBadge);
}
if (!customElements.get("sc-activity-strip")) {
  customElements.define("sc-activity-strip", ScActivityStrip);
}

function renderInlineQuickAddHtml(ui, today, targetEntityId, targetRecordId, placeholder, attrName) {
  const esc = ui.escapeHtml;
  return `
    <form class="act-inline-add" ${attrName} data-quick-entity="${esc(targetEntityId || "")}" data-quick-record="${esc(targetRecordId || "")}">
      <input type="text" name="summary" placeholder="${esc(placeholder || "+ Quick follow-up…")}" aria-label="Activity summary" required autocomplete="off">
      <select name="activityType" aria-label="Type">
        ${ACTIVITY_TYPE_ORDER.map((t) => `<option value="${t}">${t}</option>`).join("")}
      </select>
      <input type="date" name="dueDate" value="${esc(today)}" aria-label="Due date" required>
      <button type="submit" class="btn btn-primary btn-sm">Add ↵</button>
    </form>`;
}

function wireInlineQuickAdd(form, ui, state, getTarget, onSuccess) {
  if (!form || form.dataset.actQuickWired) return;
  form.dataset.actQuickWired = "1";
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    e.stopPropagation();
    const summaryEl = form.elements?.summary;
    const summary = (summaryEl?.value || "").trim();
    if (!summary) return;
    const activityType = form.elements?.activityType?.value || "todo";
    const dueDate = form.elements?.dueDate?.value || ui.todayIso();
    const target = typeof getTarget === "function" ? getTarget() : { targetEntityId: "", targetRecordId: "" };
    const btn = form.querySelector('button[type="submit"]');
    if (btn) btn.disabled = true;
    summaryEl.value = "";
    try {
      const payload = {
        summary,
        activityType,
        priority: "normal",
        dueDate,
        assigneeAlias: state?.alias || ui.getState()?.alias || "@team",
        effectiveDate: ui.todayIso(),
      };
      if (target?.targetEntityId) payload.targetEntityId = target.targetEntityId;
      if (target?.targetRecordId) payload.targetRecordId = target.targetRecordId;
      await ui.dispatchIntent("activity.schedule", payload);
      ui.toast(`Scheduled "${summary}".`, "success");
      if (typeof onSuccess === "function") onSuccess();
    } catch (err) {
      summaryEl.value = summary;
      ui.toast(err.message);
    } finally {
      if (btn) btn.disabled = false;
    }
  });
}

function renderRiverCardHtml(act, ui, today, compact = false) {
  const esc = ui.escapeHtml;
  const due = String(act.data?.dueDate || "");
  const status = String(act.data?.status || "planned");
  const isOverdue = status === "planned" && due && due < today;
  const isToday = status === "planned" && due === today;
  const linkedEntity = String(act.data?.targetEntityId || "");
  const linkedRecord = String(act.data?.targetRecordId || "");
  const linkedLabel = linkedEntity && linkedRecord ? ui.resolveRefAlias(linkedEntity, linkedRecord) : "";
  const pri = String(act.data?.priority || "normal");
  const priClass = pri === "urgent" ? "badge-danger" : pri === "high" ? "badge-warn" : "";
  const baseDate = due && due >= today ? due : today;
  const plus1 = ui.addDaysIso(1, baseDate);
  const plus7 = ui.addDaysIso(7, baseDate);
  const reschedule1Payload = JSON.stringify({
    activityId: act.id,
    dueDate: plus1,
    priority: pri,
    assigneeAlias: String(act.data?.assigneeAlias || "@team"),
    effectiveDate: today,
  });
  const reschedule7Payload = JSON.stringify({
    activityId: act.id,
    dueDate: plus7,
    priority: pri,
    assigneeAlias: String(act.data?.assigneeAlias || "@team"),
    effectiveDate: today,
  });

  return `
    <article class="app-act-card" data-river-card="${esc(act.id)}" data-river-pri="${esc(pri)}" data-river-assignee="${esc(act.data?.assigneeAlias || "@team")}">
      <div class="app-act-card-head">
        ${
          !compact && status === "planned"
            ? `<button type="button" class="widget-ctrl-btn drag-handle" data-river-drag="${esc(act.id)}" aria-label="Drag ${esc(act.data?.summary || "task")} to Today or Upcoming lane" title="Drag across Time River lanes">⠿</button>`
            : ""
        }
        ${
          status === "planned"
            ? `<button type="button" class="inbox-check-btn" data-sc-act-done="${esc(act.id)}" aria-label="Complete ${esc(act.data?.summary || "task")}" title="1-click complete">✓</button>`
            : `<span class="badge badge-ok">✓</span>`
        }
        <div class="app-act-card-body">
          <div class="row-actions-cell" style="flex-wrap:wrap">
            <strong style="font-size:0.88rem"><button type="button" class="record-title-btn" data-sc-act-inspect="${esc(act.id)}">${esc(act.data?.summary || act.id)}</button></strong>
            ${pri !== "normal" ? `<span class="badge ${priClass}">${esc(pri)}</span>` : ""}
            <span class="badge">${esc(act.data?.activityType || "todo")}</span>
          </div>
          <div class="row-actions-cell" style="flex-wrap:wrap;font-size:0.75rem">
            <span class="${isOverdue ? "text-danger" : isToday ? "text-warn" : "activity-meta"}">${due ? (isOverdue ? `Overdue · ${esc(due)}` : isToday ? "Today" : esc(due)) : "Unscheduled"}</span>
            <span class="mono activity-meta">${esc(act.data?.assigneeAlias || "@team")}</span>
            ${
              linkedLabel
                ? `<button type="button" class="link-btn mono" style="padding:0;font-size:0.74rem" data-sc-act-jump-entity="${esc(linkedEntity)}" data-sc-act-jump-record="${esc(linkedRecord)}">↗ ${esc(linkedLabel)}</button>`
                : ""
            }
          </div>
          ${!compact && act.data?.note ? `<p class="page-desc" style="font-size:0.78rem;margin:0">${esc(act.data.note)}</p>` : ""}
        </div>
      </div>
      ${
        status === "planned"
          ? `<div class="app-act-card-foot">
              <div class="micro-stepper" role="group" aria-label="Nudge due date">
                ${isOverdue ? `<button type="button" class="micro-step-btn" data-sc-act-nudge="${esc(JSON.stringify({ activityId: act.id, dueDate: today, priority: pri, assigneeAlias: String(act.data?.assigneeAlias || "@team"), effectiveDate: today }))}" data-sc-act-nudge-toast="Moved to Today">Today</button>` : ""}
                <button type="button" class="micro-step-btn" data-sc-act-nudge="${esc(reschedule1Payload)}" data-sc-act-nudge-toast="Nudged +1 day">+1d</button>
                ${!compact ? `<button type="button" class="micro-step-btn" data-sc-act-nudge="${esc(reschedule7Payload)}" data-sc-act-nudge-toast="Nudged +7 days">+7d</button>` : ""}
              </div>
              <button type="button" class="link-btn" style="padding:0;font-size:0.72rem" data-sc-act-complete="${esc(act.id)}" title="Complete with outcome &amp; optional follow-up">↻ Chain</button>
            </div>`
          : ""
      }
    </article>`;
}

function wireActivityActionButtons(container, ui) {
  container.querySelectorAll("[data-sc-act-done]").forEach((btn) => {
    if (btn.dataset.actWired) return;
    btn.dataset.actWired = "1";
    btn.addEventListener("click", async () => {
      const activityId = btn.dataset.scActDone;
      if (!activityId) return;
      btn.disabled = true;
      try {
        await ui.dispatchIntent("activity.complete", { activityId, scheduleNextType: "none" });
        ui.toast("Completed.", "success");
      } catch (err) {
        ui.toast(err.message);
        btn.disabled = false;
      }
    });
  });
  container.querySelectorAll("[data-sc-act-nudge]").forEach((btn) => {
    if (btn.dataset.actWired) return;
    btn.dataset.actWired = "1";
    btn.addEventListener("click", async () => {
      let payload;
      try { payload = JSON.parse(btn.dataset.scActNudge || "{}"); } catch { return; }
      btn.disabled = true;
      try {
        await ui.dispatchIntent("activity.reschedule", payload);
        ui.toast(btn.dataset.scActNudgeToast || "Rescheduled.", "success");
      } catch (err) {
        ui.toast(err.message);
        btn.disabled = false;
      }
    });
  });
  container.querySelectorAll("[data-sc-act-complete]").forEach((btn) => {
    if (btn.dataset.actWired) return;
    btn.dataset.actWired = "1";
    btn.addEventListener("click", () => ui.openIntentDialog("activity.complete", { activityId: btn.dataset.scActComplete }));
  });
  container.querySelectorAll("[data-sc-act-inspect]").forEach((btn) => {
    if (btn.dataset.actWired) return;
    btn.dataset.actWired = "1";
    btn.addEventListener("click", () => ui.openRecordDrawer("activity.task", btn.dataset.scActInspect, "details"));
  });
  container.querySelectorAll("[data-sc-act-jump-entity]").forEach((btn) => {
    if (btn.dataset.actWired) return;
    btn.dataset.actWired = "1";
    btn.addEventListener("click", () =>
      ui.openRecordDrawer(btn.dataset.scActJumpEntity, btn.dataset.scActJumpRecord, "details"),
    );
  });
}

const localState = {
  mineOnly: false,
  query: "",
  sysFilter: "all", // "all" | "changes" | "kernel"
  sysQuery: "",
  quickOffset: 0,
  calendarMonth: "",
};

export function registerActivityUI() {
  const ui = getUI();
  if (!ui) return;

  ui.injectStyle?.("activity-river", ACTIVITY_RIVER_CSS);

  // Register app-layer hooks removed from core shell (public/app.js)
  ui.registerShellTopicBridge?.("activity.task", {
    shellId: "planner",
    tabNames: ["tasks", "todos", "upcoming", "calendar", "matrix", "logbook", "system"],
    externalTabs: { operations: "tasks", crew: "todos", family: "tasks", social: "home" },
  });
  ui.registerEntityUpdateSpec?.("activity.task", {
    intentId: "activity.reschedule",
    idField: "activityId",
  });
  ui.registerShareEnvelopeBuilder?.("activity", {
    order: 30,
    build({ destIntents, originCell, title, embedTok }) {
      if (!destIntents?.["activity.schedule"]) return null;
      const today = ui.todayIso();
      return {
        intentId: "activity.schedule",
        payload: {
          summary: `Review ${title} from @${originCell}`,
          activityType: "todo",
          priority: "normal",
          dueDate: today,
          assigneeAlias: "@team",
          note: embedTok,
          effectiveDate: today,
        },
      };
    },
  });
  ui.registerBoardLaneHandler?.("activity.task", {
    canMove: (groupField, st) => groupField === "status" && Boolean(st?.schema?.intents?.["activity.complete"]),
    async transition(rec, groupField, targetGroup, st) {
      if (groupField !== "status") return false;
      const today = ui.todayIso();
      if (targetGroup === "done" && st?.schema?.intents?.["activity.complete"]) {
        await ui.dispatchIntent("activity.complete", { activityId: rec.id, scheduleNextType: "none", effectiveDate: today });
        return true;
      }
      if (targetGroup === "cancelled" && st?.schema?.intents?.["activity.cancel"]) {
        await ui.dispatchIntent("activity.cancel", { activityId: rec.id, effectiveDate: today });
        return true;
      }
      if (targetGroup === "planned" && st?.schema?.intents?.["activity.reschedule"]) {
        await ui.dispatchIntent("activity.reschedule", {
          activityId: rec.id,
          dueDate: String(rec.data?.dueDate || today),
          effectiveDate: today,
        });
        return true;
      }
      return false;
    },
  });
  ui.registerOverviewQuickBar?.("activity-quick-todo", {
    order: 10,
    shouldShow: (st) => Boolean(st?.schema?.intents?.["activity.schedule"]),
    render(st) {
      const dueOffset = Number(st?.omnibarDueOffset ?? 0);
      return `<form id="inbox-quick-todo-form" class="inbox-quick-todo">
        <label for="inbox-quick-todo-input" class="visually-hidden">Add a to-do</label>
        <input id="inbox-quick-todo-input" type="text" placeholder="Add a to-do or follow-up…" required autocomplete="off">
        <select id="inbox-quick-todo-due" aria-label="Due date">
          <option value="0" ${dueOffset === 0 ? "selected" : ""}>Today</option>
          <option value="1" ${dueOffset === 1 ? "selected" : ""}>Tomorrow</option>
          <option value="7" ${dueOffset === 7 ? "selected" : ""}>Next week</option>
        </select>
        <button type="submit" class="btn btn-primary btn-sm">Add</button>
      </form>`;
    },
    mount(slotEl, st) {
      const form = slotEl.querySelector("#inbox-quick-todo-form");
      const dueSel = slotEl.querySelector("#inbox-quick-todo-due");
      dueSel?.addEventListener("change", () => {
        st.omnibarDueOffset = Number(dueSel.value || 0);
      });
      form?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const input = slotEl.querySelector("#inbox-quick-todo-input");
        const text = (input?.value || "").trim();
        if (!text) return;
        const dueDate = ui.addDaysIso(Number(dueSel?.value ?? st?.omnibarDueOffset ?? 0));
        const submitBtn = form.querySelector('button[type="submit"]');
        if (submitBtn) submitBtn.disabled = true;
        if (input) input.value = "";
        try {
          await ui.dispatchIntent("activity.schedule", {
            summary: text,
            activityType: "todo",
            priority: "normal",
            dueDate,
            assigneeAlias: st.alias,
            effectiveDate: ui.todayIso(),
          });
          ui.toast(`Added "${text}".`, "success");
        } catch (err) {
          if (input) input.value = text;
          ui.toast(err.message, "error");
        } finally {
          if (submitBtn) submitBtn.disabled = false;
        }
      });
    },
  });

  // 0. Live Home Canvas Widget: Compact Time River
  ui.registerCanvasWidget?.("activity-river", {
    title: "Time River",
    accent: "#ea580c",
    span: "normal",
    order: 18,
    focusView: "entity:activity.task",
    appliesTo: (st) => Boolean(st?.schema?.entities?.["activity.task"]),
    render(state) {
      const esc = ui.escapeHtml;
      const today = ui.todayIso();
      const openActs = getAllActivities(state)
        .filter((a) => a.data?.status === "planned")
        .sort((a, b) => String(a.data?.dueDate || "9999").localeCompare(String(b.data?.dueDate || "9999")));
      return `
        <form class="inline-create-strip" data-widget-quick-task>
          <input type="text" name="summary" placeholder="+ Quick task for today…" aria-label="Quick task summary" required autocomplete="off">
          <select name="activityType" aria-label="Type">
            ${ACTIVITY_TYPE_ORDER.map((t) => `<option value="${t}">${t}</option>`).join("")}
          </select>
          <button type="submit" class="btn btn-primary btn-sm">Add ↵</button>
        </form>
        ${
          openActs.length === 0
            ? `<p class="page-desc" style="margin:0.2rem 0">Horizon clear — zero open tasks.</p>`
            : `<div style="display:flex;flex-direction:column;gap:0.45rem">${openActs.slice(0, 4).map((a) => renderRiverCardHtml(a, ui, today, true)).join("")}</div>`
        }
        ${openActs.length > 4 ? `<button type="button" class="link-btn" data-nav="entity:activity.task">+${esc(String(openActs.length - 4))} more in Time River →</button>` : ""}`;
    },
    mount(bodyEl, state) {
      wireActivityActionButtons(bodyEl, ui);
      const form = bodyEl.querySelector("[data-widget-quick-task]");
      form?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const summary = (form.elements.summary?.value || "").trim();
        if (!summary) return;
        const activityType = form.elements.activityType?.value || "todo";
        const btn = form.querySelector('button[type="submit"]');
        if (btn) btn.disabled = true;
        try {
          await ui.dispatchIntent("activity.schedule", {
            summary,
            activityType,
            priority: "normal",
            dueDate: ui.todayIso(),
            assigneeAlias: state.alias,
            effectiveDate: ui.todayIso(),
          });
          ui.toast(`Added "${summary}".`, "success");
        } catch (err) {
          ui.toast(err.message);
          if (btn) btn.disabled = false;
        }
      });
    },
  });

  // 1. 3-Lane Tasks & Schedule slot
  ui.registerSlot("agenda", {
    label: "List",
    appliesTo: (def) => def.id === "activity.task",
    render(_entityId, _ctx) {
      const state = ui.getState();
      const esc = ui.escapeHtml;
      const today = ui.todayIso();
      const all = getAllActivities(state);
      const summary = summarizeActivities(all, today);
      const q = localState.query.trim().toLowerCase();

      const filtered = all
        .filter((act) => {
          if (localState.mineOnly && String(act.data?.assigneeAlias || "").toLowerCase() !== state.alias.toLowerCase()) return false;
          if (q) {
            const linked = act.data?.targetEntityId && act.data?.targetRecordId
              ? ui.resolveRefAlias(act.data.targetEntityId, act.data.targetRecordId)
              : "";
            const hay = `${act.data?.summary || ""} ${act.data?.note || ""} ${act.data?.assigneeAlias || ""} ${linked}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        })
        .sort((a, b) => String(a.data?.dueDate || "9999-99-99").localeCompare(String(b.data?.dueDate || "9999-99-99")));

      const overdueList = filtered.filter((a) => a.data?.status === "planned" && a.data?.dueDate && a.data.dueDate < today);
      const todayList = filtered.filter((a) => a.data?.status === "planned" && a.data?.dueDate === today);
      const horizonList = filtered.filter((a) => a.data?.status === "planned" && (!a.data?.dueDate || a.data.dueDate > today));
      const completedList = filtered.filter((a) => a.data?.status !== "planned");
      const quickDue = ui.addDaysIso(localState.quickOffset, today);

      return `
        <div class="app-act-river-shell">
          <div class="surface-bar">
            <div class="surface-title-inline">
              <h1>Tasks &amp; Schedule</h1>
              <span class="badge ${summary.overdue > 0 ? "badge-danger" : "badge-ok"}">${summary.open} open${summary.overdue > 0 ? ` · ${summary.overdue} overdue` : ""}</span>
            </div>
            <div class="row-actions-cell">
              <button type="button" id="activity-mine-toggle" class="filter-pill" aria-pressed="${localState.mineOnly}">Mine</button>
              <input id="activity-search-input" class="omnibar-select" type="search" value="${esc(localState.query)}" placeholder="Filter tasks…" aria-label="Search tasks">
              <div class="view-mode-pills" role="group" aria-label="View mode">
                <button type="button" class="filter-pill" data-entity-slot-entity="activity.task" data-entity-slot="agenda" aria-pressed="true">List</button>
                <button type="button" class="filter-pill" data-entity-slot-entity="activity.task" data-entity-slot="calendar" aria-pressed="false">Calendar</button>
                <button type="button" class="filter-pill" data-entity-slot-entity="activity.task" data-entity-slot="matrix" aria-pressed="false">Matrix</button>
              </div>
            </div>
          </div>

          <form id="activity-inline-create-form" class="inline-create-strip" aria-label="Quick add task">
            <input id="act-quick-summary" name="summary" type="text" placeholder="Add a task, call, review, or deadline…" required autocomplete="off">
            <select id="act-quick-type" name="activityType" aria-label="Activity type">
              ${ACTIVITY_TYPE_ORDER.map((t) => `<option value="${t}">${t}</option>`).join("")}
            </select>
            <select id="act-quick-pri" name="priority" aria-label="Priority">
              <option value="normal">normal</option>
              <option value="high">high</option>
              <option value="urgent">urgent</option>
              <option value="low">low</option>
            </select>
            <input id="act-quick-date" name="dueDate" type="date" value="${esc(quickDue)}" aria-label="Due date" required>
            <button type="submit" class="btn btn-primary btn-sm">Add</button>
          </form>

          <div class="app-act-river-lanes">
            <section class="app-act-lane${overdueList.length > 0 ? " lane-overdue" : ""}" data-river-lane="overdue">
              <div class="app-act-lane-head">
                <span class="app-act-lane-title">Overdue</span>
                <span class="badge ${overdueList.length > 0 ? "badge-danger" : ""}">${overdueList.length}</span>
              </div>
              ${overdueList.length === 0 ? `<span class="hint" style="padding:0.25rem">Nothing overdue</span>` : overdueList.map((a) => renderRiverCardHtml(a, ui, today, false)).join("")}
            </section>

            <section class="app-act-lane${todayList.length > 0 ? " lane-today" : ""}" data-river-lane="today">
              <div class="app-act-lane-head">
                <span class="app-act-lane-title">Today (${esc(today.slice(5))})</span>
                <span class="badge ${todayList.length > 0 ? "badge-warn" : ""}">${todayList.length}</span>
              </div>
              ${todayList.length === 0 ? `<span class="hint" style="padding:0.25rem">Nothing due today</span>` : todayList.map((a) => renderRiverCardHtml(a, ui, today, false)).join("")}
            </section>

            <section class="app-act-lane" data-river-lane="upcoming">
              <div class="app-act-lane-head">
                <span class="app-act-lane-title">Upcoming</span>
                <span class="badge">${horizonList.length}</span>
              </div>
              ${horizonList.length === 0 ? `<span class="hint" style="padding:0.25rem">Nothing upcoming</span>` : horizonList.map((a) => renderRiverCardHtml(a, ui, today, false)).join("")}
            </section>
          </div>

          ${
            completedList.length > 0
              ? `<details class="inbox-recent-details">
                  <summary><span>Completed (${completedList.length})</span></summary>
                  <div class="inbox-recent-body" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,260px),1fr));gap:0.55rem">
                    ${completedList.slice(0, 12).map((a) => renderRiverCardHtml(a, ui, today, true)).join("")}
                  </div>
                </details>`
              : ""
          }
        </div>`;
    },
    mount(root) {
      root.querySelector("#activity-mine-toggle")?.addEventListener("click", () => {
        localState.mineOnly = !localState.mineOnly;
        ui.renderView();
      });
      const searchEl = root.querySelector("#activity-search-input");
      searchEl?.addEventListener("input", () => {
        localState.query = searchEl.value;
        const pos = searchEl.selectionStart;
        ui.renderView();
        const next = document.getElementById("activity-search-input");
        if (next) {
          next.focus();
          if (typeof pos === "number") next.setSelectionRange(pos, pos);
        }
      });
      const inlineForm = root.querySelector("#activity-inline-create-form");
      inlineForm?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const state = ui.getState();
        const summary = (root.querySelector("#act-quick-summary")?.value || "").trim();
        if (!summary) return;
        const activityType = root.querySelector("#act-quick-type")?.value || "todo";
        const priority = root.querySelector("#act-quick-pri")?.value || "normal";
        const dueDate = root.querySelector("#act-quick-date")?.value || ui.todayIso();
        const btn = inlineForm.querySelector('button[type="submit"]');
        if (btn) btn.disabled = true;
        try {
          await ui.dispatchIntent("activity.schedule", {
            summary,
            activityType,
            priority,
            dueDate,
            assigneeAlias: state.alias,
            effectiveDate: ui.todayIso(),
          });
          ui.toast(`Scheduled "${summary}".`, "success");
        } catch (err) {
          ui.toast(err.message);
          if (btn) btn.disabled = false;
        }
      });
      wireActivityActionButtons(root, ui);

      // Tactile cross-lane pointer drag across Time River (Today / Upcoming +3d)
      let activePid = null;
      root.querySelectorAll("[data-river-drag]").forEach((handle) => {
        handle.addEventListener("pointerdown", (pe) => {
          if (pe.button !== 0 || activePid !== null) return;
          const card = handle.closest("[data-river-card]");
          const originLane = handle.closest("[data-river-lane]")?.dataset?.riverLane || "";
          if (!card) return;
          const startX = pe.clientX;
          const startY = pe.clientY;
          activePid = pe.pointerId;
          handle.setPointerCapture(pe.pointerId);
          let dragging = false;
          let destLaneEl = null;

          const clearDrop = () => root.querySelectorAll(".app-act-lane.is-drop-target").forEach((l) => l.classList.remove("is-drop-target"));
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
            const hit = document.elementFromPoint(me.clientX, me.clientY)?.closest?.("[data-river-lane]");
            const laneKey = hit?.dataset?.riverLane || "";
            if (hit && root.contains(hit) && laneKey !== originLane && (laneKey === "today" || laneKey === "upcoming")) {
              destLaneEl = hit;
              hit.classList.add("is-drop-target");
            } else {
              destLaneEl = null;
            }
          };

          handle.onpointerup = async (ue) => {
            if (ue.pointerId !== activePid) return;
            const targetKey = dragging && destLaneEl ? destLaneEl.dataset.riverLane : "";
            handle.onpointermove = null;
            handle.onpointerup = null;
            handle.onpointercancel = null;
            cleanup();
            if (targetKey === "today" || targetKey === "upcoming") {
              const today = ui.todayIso();
              const dueDate = targetKey === "today" ? today : ui.addDaysIso(3, today);
              try {
                await ui.dispatchIntent("activity.reschedule", {
                  activityId: card.dataset.riverCard,
                  dueDate,
                  priority: card.dataset.riverPri || "normal",
                  assigneeAlias: card.dataset.riverAssignee || "@team",
                  effectiveDate: today,
                });
                ui.toast(targetKey === "today" ? "Moved to Today." : `Moved to ${dueDate}.`, "success");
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

  // 2. Calendar view slot
  ui.registerSlot("calendar", {
    label: "Calendar",
    appliesTo: (def) =>
      def.id === "activity.task" || (def.allFields || def.fields || []).some((f) => f.type === "date"),
    render(entityId, ctx) {
      const state = ui.getState();
      const esc = ui.escapeHtml;
      const today = ui.todayIso();
      if (!/^\d{4}-\d{2}$/.test(localState.calendarMonth)) {
        localState.calendarMonth = today.slice(0, 7);
      }
      const ym = localState.calendarMonth;
      const [year, month] = ym.split("-").map(Number);
      const firstDay = new Date(Date.UTC(year, month - 1, 1));
      const monthLabel = firstDay.toLocaleDateString(undefined, { month: "long", year: "numeric", timeZone: "UTC" });
      const startOffset = firstDay.getUTCDay();
      const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
      const isActivity = entityId === "activity.task";
      const dateFields = (ctx.def.allFields || ctx.def.fields || []).filter((f) => f.type === "date");
      const primaryDateField = isActivity ? "dueDate" : dateFields[0]?.name || "";

      const byDay = new Map();
      for (const rec of ctx.records) {
        const dateVal = String(rec.data?.[primaryDateField] || "").slice(0, 10);
        if (!dateVal.startsWith(ym)) continue;
        if (!byDay.has(dateVal)) byDay.set(dateVal, []);
        byDay.get(dateVal).push(rec);
      }

      const cells = [];
      for (let i = 0; i < startOffset; i += 1) {
        cells.push(`<div class="calendar-cell is-pad" aria-hidden="true"></div>`);
      }
      for (let day = 1; day <= daysInMonth; day += 1) {
        const dateStr = `${ym}-${String(day).padStart(2, "0")}`;
        const items = byDay.get(dateStr) || [];
        const addIntent = isActivity ? "activity.schedule" : ctx.def.createIntentId;
        const addPrefill = JSON.stringify(
          isActivity ? { dueDate: dateStr } : primaryDateField ? { [primaryDateField]: dateStr } : {},
        );
        cells.push(`
          <div class="calendar-cell${dateStr === today ? " is-today" : ""}">
            <div class="calendar-cell-head">
              <span class="calendar-day-num">${day}</span>
              ${addIntent ? `<button type="button" class="calendar-add-btn" data-intent="${esc(addIntent)}" data-prefill="${esc(addPrefill)}" aria-label="Add ${esc(ctx.def.label)} on ${dateStr}">+</button>` : ""}
            </div>
            <div class="calendar-cell-items">
              ${items
                .map((rec) => {
                  const title = String(rec.data?.[ctx.def.titleField] || rec.id);
                  if (isActivity) {
                    const st = String(rec.data?.status || "planned");
                    const cls = st === "done" ? "is-done" : dateStr < today ? "is-overdue" : "is-planned";
                    const prefill = JSON.stringify({ activityId: rec.id });
                    return `<button type="button" class="calendar-chip ${cls}" data-intent="${st === "planned" ? "activity.complete" : "activity.reschedule"}" data-prefill="${esc(prefill)}" title="${esc(title)}">${esc(title)}</button>`;
                  }
                  return `<button type="button" class="calendar-chip is-planned" data-inspect-entity="${esc(entityId)}" data-inspect-record="${esc(rec.id)}" title="${esc(title)}">${esc(title)}</button>`;
                })
                .join("")}
            </div>
          </div>`);
      }

      return `
        <div class="surface-bar">
          <div class="surface-title-inline">
            <h1>${esc(monthLabel)}</h1>
          </div>
          <div class="row-actions-cell">
            <div class="calendar-nav">
              <button type="button" class="btn btn-secondary btn-sm" id="cal-prev-btn" aria-label="Previous month">‹</button>
              <button type="button" class="btn btn-secondary btn-sm" id="cal-today-btn">Today</button>
              <button type="button" class="btn btn-secondary btn-sm" id="cal-next-btn" aria-label="Next month">›</button>
            </div>
            ${
              isActivity
                ? `<div class="view-mode-pills" role="group" aria-label="View mode">
                    <button type="button" class="filter-pill" data-entity-slot-entity="activity.task" data-entity-slot="agenda" aria-pressed="false">List</button>
                    <button type="button" class="filter-pill" data-entity-slot-entity="activity.task" data-entity-slot="calendar" aria-pressed="true">Calendar</button>
                    <button type="button" class="filter-pill" data-entity-slot-entity="activity.task" data-entity-slot="matrix" aria-pressed="false">Matrix</button>
                  </div>`
                : ""
            }
            ${ctx.def.createIntentId ? `<button type="button" class="btn btn-primary btn-sm" data-intent="${esc(ctx.def.createIntentId)}">+ ${esc(state.schema.intents[ctx.def.createIntentId]?.label || "Add")}</button>` : ""}
          </div>
        </div>
        <div class="calendar-grid-wrap card">
          <div class="calendar-weekdays" aria-hidden="true">
            <span>Sun</span><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span>
          </div>
          <div class="calendar-grid">${cells.join("")}</div>
        </div>`;
    },
    mount(root) {
      root.querySelector("#cal-prev-btn")?.addEventListener("click", () => {
        localState.calendarMonth = shiftCalendarMonth(localState.calendarMonth || ui.todayIso().slice(0, 7), -1);
        ui.renderView();
      });
      root.querySelector("#cal-next-btn")?.addEventListener("click", () => {
        localState.calendarMonth = shiftCalendarMonth(localState.calendarMonth || ui.todayIso().slice(0, 7), 1);
        ui.renderView();
      });
      root.querySelector("#cal-today-btn")?.addEventListener("click", () => {
        localState.calendarMonth = ui.todayIso().slice(0, 7);
        ui.renderView();
      });
    },
  });

  // 3. Activity Matrix view slot
  ui.registerSlot("matrix", {
    label: "Matrix",
    appliesTo: (def, schema) =>
      Boolean(schema?.entities?.["activity.task"]) &&
      (def.id === "activity.task" || Boolean(def.appliedTraits?.some((t) => t.traitId === "activity.trackable"))),
    render(entityId, ctx) {
      const state = ui.getState();
      const esc = ui.escapeHtml;
      const today = ui.todayIso();
      const isAll = entityId === "activity.task";
      const allActivities = getAllActivities(state);
      const rows = [];

      if (isAll) {
        for (const ent of Object.values(state.schema.entities || {})) {
          if (ent.navHidden || ent.id === "activity.task") continue;
          for (const rec of Object.values(state.projection.entities[ent.id] || {})) {
            rows.push({ entityId: ent.id, entityLabel: ent.label, recordId: rec.id, title: String(rec.data?.[ent.titleField] || rec.id) });
          }
        }
      } else {
        for (const rec of ctx.records) {
          rows.push({ entityId, entityLabel: ctx.def.label, recordId: rec.id, title: String(rec.data?.[ctx.def.titleField] || rec.id) });
        }
      }

      return `
        <div class="surface-bar">
          <div class="surface-title-inline">
            <h1>${esc(ctx.def.pluralLabel)} · Matrix</h1>
          </div>
          <div class="row-actions-cell">
            ${
              isAll
                ? `<div class="view-mode-pills" role="group" aria-label="View mode">
                    <button type="button" class="filter-pill" data-entity-slot-entity="activity.task" data-entity-slot="agenda" aria-pressed="false">List</button>
                    <button type="button" class="filter-pill" data-entity-slot-entity="activity.task" data-entity-slot="calendar" aria-pressed="false">Calendar</button>
                    <button type="button" class="filter-pill" data-entity-slot-entity="activity.task" data-entity-slot="matrix" aria-pressed="true">Matrix</button>
                  </div>`
                : ""
            }
            ${state.schema.intents["activity.schedule"] ? `<button type="button" class="btn btn-primary btn-sm" data-intent="activity.schedule">+ Add Task</button>` : ""}
          </div>
        </div>
        ${
          rows.length === 0
            ? ui.renderEmptyState({
                icon: "▦",
                title: "No records to map yet",
                desc: "Add records first, then plan calls, emails, meetings, reviews, and deadlines across this matrix.",
              })
            : `<div tabindex="0" class="table-wrapper" role="region" aria-label="Activity matrix">
                <table class="activity-matrix-table">
                  <thead>
                    <tr>
                      <th>Record</th>
                      ${ACTIVITY_TYPE_ORDER.map((t) => `<th>${esc(t)}</th>`).join("")}
                    </tr>
                  </thead>
                  <tbody>
                    ${rows
                      .map((r) => {
                        const recActs = allActivities.filter(
                          (a) =>
                            String(a.data?.targetEntityId || "") === r.entityId &&
                            String(a.data?.targetRecordId || "") === r.recordId,
                        );
                        return `<tr>
                          <th scope="row"><button type="button" class="record-title-btn mono" data-inspect-entity="${esc(r.entityId)}" data-inspect-record="${esc(r.recordId)}">${esc(r.title)}</button>${isAll ? ` <span class="badge">${esc(r.entityLabel)}</span>` : ""}</th>
                          ${ACTIVITY_TYPE_ORDER.map((t) => {
                            const matching = recActs.filter((a) => String(a.data?.activityType || "") === t);
                            const planned = matching
                              .filter((a) => a.data?.status === "planned")
                              .sort((a, b) => String(a.data?.dueDate || "9999").localeCompare(String(b.data?.dueDate || "9999")));
                            if (planned.length > 0) {
                              const next = planned[0];
                              const due = String(next.data?.dueDate || "");
                              const cls = due && due < today ? "is-overdue" : due === today ? "is-today" : "is-planned";
                              return `<td><button type="button" class="matrix-cell-btn ${cls}" data-direct-intent="activity.complete" data-direct-payload="${esc(JSON.stringify({ activityId: next.id, scheduleNextType: "none", effectiveDate: today }))}" data-direct-toast="Completed ${esc(t)}" title="1-click complete: ${esc(next.data?.summary || "")}">✓ ${esc(due ? due.slice(5) : "Open")}${planned.length > 1 ? ` (+${planned.length - 1})` : ""}</button></td>`;
                            }
                            const doneCount = matching.filter((a) => a.data?.status === "done").length;
                            const schedulePrefill = JSON.stringify({ targetEntityId: r.entityId, targetRecordId: r.recordId, activityType: t });
                            if (doneCount > 0) {
                              return `<td><button type="button" class="matrix-cell-btn is-done" data-intent="activity.schedule" data-prefill="${esc(schedulePrefill)}" title="Schedule another ${t}">✓ ${doneCount}</button></td>`;
                            }
                            return `<td><button type="button" class="matrix-cell-btn is-empty" data-intent="activity.schedule" data-prefill="${esc(schedulePrefill)}" aria-label="Schedule ${t} for ${esc(r.title)}">+</button></td>`;
                          }).join("")}
                        </tr>`;
                      })
                      .join("")}
                  </tbody>
                </table>
              </div>`
        }`;
    },
  });

  // 4. Trait widgets
  ui.registerTraitWidget("activity.trackable", {
    id: "activity-row-badge",
    zone: "row-action",
    render: ({ entityId, recordId }) =>
      `<sc-activity-badge entity="${ui.escapeHtml(entityId)}" record="${ui.escapeHtml(recordId)}"></sc-activity-badge>`,
  });

  ui.registerTraitWidget("activity.trackable", {
    id: "activity-entity-strip",
    zone: "entity-banner",
    render: ({ entityId }) =>
      `<sc-activity-strip entity="${ui.escapeHtml(entityId)}"></sc-activity-strip>`,
  });

  // 5. Focus stream provider
  ui.registerInboxProvider("activity", (state, push) => {
    const today = ui.todayIso();
    const intents = state.schema?.intents || {};
    for (const act of getAllActivities(state)) {
      if (act.data?.status !== "planned") continue;
      const dueDate = String(act.data.dueDate || "");
      const summary = String(act.data.summary || act.id);
      const linkedEntity = String(act.data.targetEntityId || "");
      const linkedRecord = String(act.data.targetRecordId || "");
      const linkedLabel = linkedEntity && linkedRecord ? ui.resolveRefAlias(linkedEntity, linkedRecord) : "";
      const metaParts = [String(act.data.activityType || "todo"), String(act.data.assigneeAlias || "@team")];
      if (linkedLabel) metaParts.push(linkedLabel);
      const inspectEntity = linkedEntity && linkedRecord ? linkedEntity : "activity.task";
      const inspectRecord = linkedEntity && linkedRecord ? linkedRecord : act.id;
      if (dueDate && dueDate < today) {
        push({
          id: `act:overdue:${act.id}`,
          key: `act:overdue:${act.id}:${dueDate}`,
          priority: "urgent",
          score: 93,
          entityId: inspectEntity,
          recordId: inspectRecord,
          entityLabel: "Tasks",
          title: `Overdue: ${summary}`,
          reason: `Due ${dueDate}${act.data.note ? ` — ${act.data.note}` : ""}`,
          meta: metaParts.join(" · "),
          checkDirectAction: Boolean(intents["activity.complete"]),
          checkDirectToast: "Completed.",
          primaryAction: intents["activity.complete"]
            ? { label: "Complete", intentId: "activity.complete", prefill: { activityId: act.id }, directPayload: { activityId: act.id, scheduleNextType: "none", effectiveDate: today } }
            : { label: "Open River", nav: "entity:activity.task" },
          secondaryNav: "entity:activity.task",
        });
      } else if (dueDate && dueDate === today) {
        push({
          id: `act:today:${act.id}`,
          key: `act:today:${act.id}:${dueDate}`,
          priority: "todo",
          score: 78,
          entityId: inspectEntity,
          recordId: inspectRecord,
          entityLabel: "Tasks",
          title: `Today: ${summary}`,
          reason: act.data.note ? String(act.data.note) : `Scheduled for today (${dueDate}).`,
          meta: metaParts.join(" · "),
          checkDirectAction: Boolean(intents["activity.complete"]),
          checkDirectToast: "Completed.",
          primaryAction: intents["activity.complete"]
            ? { label: "Complete", intentId: "activity.complete", prefill: { activityId: act.id }, directPayload: { activityId: act.id, scheduleNextType: "none", effectiveDate: today } }
            : { label: "Open River", nav: "entity:activity.task" },
          secondaryNav: "entity:activity.task",
        });
      } else if (act.data.priority === "urgent" || act.data.priority === "high") {
        push({
          id: `act:upcoming:${act.id}`,
          key: `act:upcoming:${act.id}:${dueDate}`,
          priority: "todo",
          score: 68,
          entityId: inspectEntity,
          recordId: inspectRecord,
          entityLabel: "Tasks",
          title: summary,
          reason: `Due ${dueDate || "soon"}${act.data.note ? ` — ${act.data.note}` : ""}`,
          meta: metaParts.join(" · "),
          checkDirectAction: Boolean(intents["activity.complete"]),
          checkDirectToast: "Completed.",
          primaryAction: intents["activity.complete"]
            ? { label: "Complete", intentId: "activity.complete", prefill: { activityId: act.id }, directPayload: { activityId: act.id, scheduleNextType: "none", effectiveDate: today } }
            : { label: "Open River", nav: "entity:activity.task" },
          secondaryNav: "entity:activity.task",
        });
      }
    }
  });

  // 6. Composable Block Renderer
  ui.registerBlockRenderer("activities", {
    label: "Activities",
    appliesTo: (state) => Boolean(state?.schema?.entities?.["activity.task"]),
    render: () => `<sc-activity-strip mode="block"></sc-activity-strip>`,
  });

  // 7. Helper for scoped Activity tray / dock list rendering (Planned Follow-ups + System Activity)
  function renderScopedActivityPanel(container, uiObj, stateObj, panelState, opts = {}) {
    const esc = uiObj.escapeHtml;
    const ctx = resolveActivityContext(stateObj);
    const hasScope = ctx.entityIds.length > 0 || Boolean(ctx.recordId);
    const sysHereEvents = getScopedSystemEvents(stateObj, {
      mode: "here",
      entityIds: ctx.entityIds,
      appId: ctx.activeShell?.appId || "",
      recordEntityId: ctx.recordEntityId,
      recordId: ctx.recordId,
    }, 20);
    const sysFilterMode = panelState.sysFilter || "here";
    const sysDisplayEvents =
      sysFilterMode === "here"
        ? sysHereEvents
        : getScopedSystemEvents(stateObj, { mode: sysFilterMode }, 30);

    const activeTab =
      panelState.tab === "auto"
        ? ctx.scopedSummary.open > 0
          ? "here"
          : ctx.dueNowActivities.length > 0
            ? "due"
            : sysHereEvents.length > 0
              ? "here"
              : "system"
        : panelState.tab;

    const list =
      activeTab === "here"
        ? ctx.scopedOpenActivities
        : activeTab === "due"
          ? ctx.dueNowActivities
          : ctx.allOpenActivities;

    const linkTarget = panelState.linkToContext && (ctx.recordId || ctx.primaryEntityId)
      ? { targetEntityId: ctx.recordEntityId || ctx.primaryEntityId, targetRecordId: ctx.recordId || "" }
      : { targetEntityId: "", targetRecordId: "" };
    const linkLabel = ctx.recordId
      ? `Linked to ${ctx.recordLabel || ctx.recordId}`
      : ctx.primaryEntityId
        ? `Linked to ${ctx.scopeLabel}`
        : "Workspace-wide";

    const draftEl = container.querySelector('input[name="summary"]');
    const savedDraft = draftEl ? draftEl.value : "";
    const hadFocus = draftEl && document.activeElement === draftEl;

    const sysTabHtml = `
      <div class="act-sys-filter-row" style="padding:0.5rem 0.85rem;border-block-end:1px solid var(--border);background:var(--bg)">
        <div class="filter-pills" role="group" aria-label="System activity filter">
          <button type="button" class="filter-pill" data-act-sys-filter="here" aria-pressed="${sysFilterMode === "here"}">This view</button>
          <button type="button" class="filter-pill" data-act-sys-filter="all" aria-pressed="${sysFilterMode === "all"}">All</button>
          <button type="button" class="filter-pill" data-act-sys-filter="kernel" aria-pressed="${sysFilterMode === "kernel"}">Kernel</button>
        </div>
        <button type="button" class="link-btn" style="padding:0;font-size:0.74rem" data-act-open-history>Full History →</button>
      </div>
      <div class="act-tray-list">
        ${
          sysDisplayEvents.length === 0
            ? `<div class="act-tray-empty">No matching system events yet.</div>`
            : sysDisplayEvents.map((ev) => renderSystemEventRowHtml(ev, uiObj, stateObj, true)).join("")
        }
      </div>`;

    const latestHereSys = sysHereEvents[0];
    const recentHereDetailsHtml =
      sysHereEvents.length > 0
        ? `<details class="act-sys-details"${ctx.scopedOpenActivities.length === 0 ? " open" : ""}>
            <summary>
              <span>Recent activity here (${sysHereEvents.length})</span>
              <span class="act-sys-preview">${esc(`${latestHereSys.actorAlias || "@system"} · ${uiObj.describeEventPlain ? uiObj.describeEventPlain(latestHereSys) : latestHereSys.intentId}`)}</span>
            </summary>
            <div class="act-sys-list">${sysHereEvents.slice(0, 6).map((ev) => renderSystemEventRowHtml(ev, uiObj, stateObj, true)).join("")}</div>
          </details>`
        : "";

    const bodyHtml = `
      <div class="act-tray-tabs" role="tablist" aria-label="Activity scope">
        <button type="button" class="filter-pill" role="tab" aria-pressed="${activeTab === "here"}" data-act-scope-tab="here">Here (${ctx.scopedSummary.open})</button>
        <button type="button" class="filter-pill" role="tab" aria-pressed="${activeTab === "due"}" data-act-scope-tab="due">Due (${ctx.dueNowActivities.length})</button>
        <button type="button" class="filter-pill" role="tab" aria-pressed="${activeTab === "system"}" data-act-scope-tab="system">System (${(stateObj?.events || []).length})</button>
        <button type="button" class="filter-pill" role="tab" aria-pressed="${activeTab === "all"}" data-act-scope-tab="all">All (${ctx.allSummary.open})</button>
      </div>
      ${
        activeTab === "system"
          ? sysTabHtml
          : `<div class="act-tray-quick">
              ${renderInlineQuickAddHtml(uiObj, ctx.today, linkTarget.targetEntityId, linkTarget.targetRecordId, `Schedule for ${panelState.linkToContext && hasScope ? ctx.scopeLabel : "workspace"}…`, "data-act-panel-quick")}
              ${
                hasScope
                  ? `<button type="button" class="act-tray-link-toggle" data-act-toggle-link title="Toggle linking new tasks to current context">
                      <span>${panelState.linkToContext ? "🔗" : "🌐"}</span>
                      <span>${esc(panelState.linkToContext ? linkLabel : "Workspace-wide (click to link here)")}</span>
                    </button>`
                  : ""
              }
            </div>
            <div class="act-tray-list">
              ${
                list.length === 0
                  ? `<div class="act-tray-empty">${
                      activeTab === "here"
                        ? `Clear — no open follow-ups in ${esc(ctx.scopeLabel)}.`
                        : activeTab === "due"
                          ? "All caught up — nothing overdue or due today."
                          : "No open activities across this workspace."
                    }</div>`
                  : list.slice(0, 20).map((a) => renderRiverCardHtml(a, uiObj, ctx.today, true)).join("")
              }
              ${activeTab === "here" ? recentHereDetailsHtml : ""}
              ${
                list.length > 20
                  ? `<button type="button" class="link-btn" style="align-self:center;font-size:0.78rem" data-act-open-planner>View all ${list.length} in Planner →</button>`
                  : ""
              }
            </div>`
      }`;

    const bodySlot = opts.bodyEl || container;
    bodySlot.innerHTML = bodyHtml;

    const nextDraft = bodySlot.querySelector('input[name="summary"]');
    if (nextDraft && savedDraft) nextDraft.value = savedDraft;
    if (nextDraft && hadFocus) nextDraft.focus();

    bodySlot.querySelectorAll("[data-act-scope-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        panelState.tab = btn.dataset.actScopeTab || "here";
        renderScopedActivityPanel(container, uiObj, uiObj.getState(), panelState, opts);
      });
    });
    bodySlot.querySelectorAll("[data-act-sys-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        panelState.sysFilter = btn.dataset.actSysFilter || "here";
        renderScopedActivityPanel(container, uiObj, uiObj.getState(), panelState, opts);
      });
    });
    bodySlot.querySelector("[data-act-open-history]")?.addEventListener("click", () => {
      opts.onNavigate?.();
      uiObj.navigateTo("events");
    });
    bodySlot.querySelector("[data-act-toggle-link]")?.addEventListener("click", () => {
      panelState.linkToContext = !panelState.linkToContext;
      renderScopedActivityPanel(container, uiObj, uiObj.getState(), panelState, opts);
    });
    bodySlot.querySelector("[data-act-open-planner]")?.addEventListener("click", () => {
      opts.onNavigate?.();
      if (uiObj.switchShell) uiObj.switchShell("planner");
      else uiObj.navigateTo("entity:activity.task");
    });
    wireInlineQuickAdd(
      bodySlot.querySelector("[data-act-panel-quick]"),
      uiObj,
      stateObj,
      () =>
        panelState.linkToContext && (ctx.recordId || ctx.primaryEntityId)
          ? { targetEntityId: ctx.recordEntityId || ctx.primaryEntityId, targetRecordId: ctx.recordId || "" }
          : { targetEntityId: "", targetRecordId: "" },
    );
    wireActivityActionButtons(bodySlot, uiObj);
  }

  // 8. Universal Topbar Contextual Activity Pulse + Popover Tray
  ui.registerTopbarWidget?.("activity-pulse", {
    order: 10,
    shouldShow: (st) => Boolean(st?.schema?.entities?.["activity.task"]) && st.activeView !== "whitepaper",
    render(state, slotEl) {
      const esc = ui.escapeHtml;
      const ctx = resolveActivityContext(state);
      if (trayState.lastScopeKey !== ctx.scopeKey) {
        trayState.lastScopeKey = ctx.scopeKey;
        trayState.tab = "auto";
        trayState.linkToContext = true;
      }

      let tone = "tone-quiet";
      let btnInner = `<span aria-hidden="true">⏱</span>`;
      let btnTitle = "Activities — all clear (click to quick-add or view system log)";
      const unseenCount = getUnseenSystemCount(state);

      if (ctx.scopedSummary.overdue > 0) {
        tone = "tone-overdue";
        btnInner = `<span aria-hidden="true">⚠</span><span>${ctx.scopedSummary.overdue}</span>`;
        btnTitle = `${ctx.scopedSummary.overdue} overdue in ${ctx.scopeLabel}`;
      } else if (ctx.scopedSummary.dueToday > 0) {
        tone = "tone-today";
        btnInner = `<span aria-hidden="true">●</span><span>${ctx.scopedSummary.dueToday}</span>`;
        btnTitle = `${ctx.scopedSummary.dueToday} due today in ${ctx.scopeLabel}`;
      } else if (unseenCount > 0) {
        tone = "tone-system";
        btnInner = `<span aria-hidden="true">✦</span><span>${unseenCount}</span>`;
        btnTitle = `${unseenCount} new system ${unseenCount === 1 ? "event" : "events"}`;
      } else if (ctx.scopedSummary.open > 0) {
        tone = "tone-open";
        btnInner = `<span aria-hidden="true">⏱</span><span>${ctx.scopedSummary.open}</span>`;
        btnTitle = `${ctx.scopedSummary.open} open in ${ctx.scopeLabel}`;
      } else if (ctx.dueNowActivities.length > 0) {
        tone = "tone-quiet";
        btnInner = `<span class="act-pulse-dot" aria-hidden="true"></span><span>${ctx.dueNowActivities.length}</span>`;
        btnTitle = `${ctx.dueNowActivities.length} due across workspace`;
      }

      // Preserve open popover DOM across live updates so native popover="auto" never flickers/closes
      let btn = slotEl.querySelector("#sc-activity-pulse-btn");
      let tray = slotEl.querySelector("#sc-activity-tray");
      if (!btn || !tray) {
        slotEl.innerHTML = `
          <button type="button" id="sc-activity-pulse-btn" class="act-pulse-btn ${tone}" popovertarget="sc-activity-tray" aria-controls="sc-activity-tray" aria-expanded="false" title="${esc(btnTitle)}" aria-label="${esc(btnTitle)}">${btnInner}</button>
          <div id="sc-activity-tray" class="act-tray-popover" popover="auto" role="dialog" aria-label="Activities">
            <div class="act-tray-head">
              <div class="act-tray-title">
                <span>Activities</span>
                <span class="badge" data-act-tray-scope>${esc(ctx.scopeLabel)}</span>
              </div>
              <button type="button" class="link-btn" style="padding:0;font-size:0.76rem" data-act-tray-open-planner>Planner →</button>
            </div>
            <div class="act-tray-dynamic" style="display:flex;flex-direction:column;flex:1 1 auto;min-block-size:0"></div>
          </div>`;
        btn = slotEl.querySelector("#sc-activity-pulse-btn");
        tray = slotEl.querySelector("#sc-activity-tray");
        tray?.addEventListener("toggle", (ev) => {
          const isOpen = ev.newState === "open";
          btn?.setAttribute("aria-expanded", String(isOpen));
          if (isOpen) {
            const stNow = ui.getState();
            if (getUnseenSystemCount(stNow) > 0 && trayState.tab === "auto") {
              const c = resolveActivityContext(stNow);
              if (c.scopedSummary.overdue === 0 && c.scopedSummary.dueToday === 0) {
                trayState.tab = "system";
              }
            }
            markSystemSeen(stNow);
            const dyn = tray.querySelector(".act-tray-dynamic");
            if (dyn) {
              renderScopedActivityPanel(tray, ui, stNow, trayState, {
                bodyEl: dyn,
                onNavigate: () => tray.hidePopover?.(),
              });
            }
          }
        });
        tray?.querySelector("[data-act-tray-open-planner]")?.addEventListener("click", () => {
          tray.hidePopover?.();
          if (ui.switchShell) ui.switchShell("planner");
          else ui.navigateTo("entity:activity.task");
        });
      } else {
        btn.className = `act-pulse-btn ${tone}`;
        btn.innerHTML = btnInner;
        btn.title = btnTitle;
        btn.setAttribute("aria-label", btnTitle);
        const scopeBadge = tray.querySelector("[data-act-tray-scope]");
        if (scopeBadge) scopeBadge.textContent = ctx.scopeLabel;
        if (tray.matches?.(":popover-open")) {
          const dyn = tray.querySelector(".act-tray-dynamic");
          if (dyn) {
            renderScopedActivityPanel(tray, ui, state, trayState, {
              bodyEl: dyn,
              onNavigate: () => tray.hidePopover?.(),
            });
          }
        }
      }
    },
  });

  // 9. Universal View Wrapper across ALL 11 apps & Whole-UI Shells (on-demand only!)
  ui.registerViewWrapper("activity-everywhere", (root, ctx = {}) => {
    const state = ctx.state || ui.getState();
    if (!root || !state?.schema?.entities?.["activity.task"]) return;
    const activeView = String(ctx.activeView || state.activeView || "");
    const activeShell = ctx.activeShell || null;
    if (["whitepaper", "apps", "schema", "events"].includes(activeView)) return;
    if (activeView === "entity:activity.task") return;
    if (activeShell?.id === "planner") return;

    const today = ui.todayIso();

    // 9a. Auto-inject quiet inline badges ONLY on records that actually have open activities
    const seenInContainer = new WeakMap();
    root.querySelectorAll("[data-inspect-entity][data-inspect-record]").forEach((el) => {
      if (el.closest("sc-activity-strip, sc-activity-badge, sc-chat-pane, #sc-activity-tray, .act-context-strip")) return;
      const eid = el.dataset.inspectEntity || "";
      const rid = el.dataset.inspectRecord || "";
      if (!eid || !rid || eid === "activity.task") return;
      const container = el.closest("tr, article, li, .card, .block-record-row, .feed-card") || el.parentElement;
      if (container) {
        let keys = seenInContainer.get(container);
        if (!keys) {
          keys = new Set();
          seenInContainer.set(container, keys);
        }
        const key = `${eid}:${rid}`;
        if (keys.has(key)) return;
        keys.add(key);
        if (container.querySelector(`sc-activity-badge[entity="${CSS.escape(eid)}"][record="${CSS.escape(rid)}"]`)) return;
      }
      const openCount = getRecordActivities(state, eid, rid).filter((a) => a.data?.status === "planned").length;
      if (openCount === 0) return;

      const badge = document.createElement("sc-activity-badge");
      badge.setAttribute("mode", "inline");
      badge.setAttribute("entity", eid);
      badge.setAttribute("record", rid);
      el.insertAdjacentElement("afterend", badge);
    });

    // 9b. Auto-inject collapsible contextual strip ONLY when the current view/shell has open activities
    const actCtx = resolveActivityContext(state, {
      activeView,
      activeShell,
      shellTab: ctx.shellTab || "",
    });
    if (actCtx.scopedSummary.open === 0) return;
    const sig = getDismissSignature(actCtx.scopedOpenActivities);
    if (stripDismissedSignature.get(actCtx.scopeKey) === sig) return;

    const targetHost = activeShell ? root.querySelector(".shell-stage-container") || root : root;
    if (targetHost.querySelector("sc-activity-strip")) return;

    const strip = document.createElement("sc-activity-strip");
    strip.setAttribute("mode", "strip");
    strip.setAttribute("entities", actCtx.entityIds.join(","));
    strip.setAttribute("scope-key", actCtx.scopeKey);
    strip.setAttribute("scope-label", actCtx.scopeLabel);
    targetHost.insertAdjacentElement("afterbegin", strip);
    void today;
  });

  // 10. Rich On-Demand Record Drawer Section
  ui.registerRecordSection?.("activities", {
    order: 20,
    shouldShow: ({ entityId, state }) => Boolean(state?.schema?.entities?.["activity.task"]) && entityId !== "activity.task",
    render({ entityId, recordId, state }) {
      const esc = ui.escapeHtml;
      const today = ui.todayIso();
      const key = `${entityId}:${recordId}`;
      const list = getRecordActivities(state, entityId, recordId);
      const openActs = sortByUrgency(list.filter((a) => a.data?.status === "planned"));
      const doneActs = list.filter((a) => a.data?.status !== "planned");
      const showQuick = drawerQuickOpenKeys.has(key);

      return `
        <div class="record-sheet-section">
          <div class="record-composer-bar">
            <span class="record-section-title" style="margin:0">Activities${openActs.length > 0 ? ` (${openActs.length} open)` : ""}</span>
            <button type="button" class="link-btn" data-drawer-act-toggle-add>${showQuick ? "Hide" : "+ Schedule"}</button>
          </div>
          ${
            showQuick
              ? `<div style="margin-block-end:0.55rem">${renderInlineQuickAddHtml(ui, today, entityId, recordId, "Add follow-up…", "data-drawer-act-quick")}</div>`
              : ""
          }
          ${
            openActs.length === 0
              ? ""
              : `<div style="display:flex;flex-direction:column;gap:0.42rem">
                  ${openActs.map((a) => renderRiverCardHtml(a, ui, today, true)).join("")}
                </div>`
          }
          ${
            doneActs.length > 0
              ? `<details style="margin-block-start:0.45rem">
                  <summary style="cursor:pointer;font-size:0.76rem;color:var(--muted)">Completed (${doneActs.length})</summary>
                  <div style="display:flex;flex-direction:column;gap:0.35rem;margin-block-start:0.35rem">
                    ${doneActs.slice(0, 8).map((a) => `<div class="record-timeline-item">
                      <div class="record-timeline-meta"><span class="badge badge-ok">${esc(a.data?.status || "done")}</span><span>${esc(a.data?.dueDate || "—")}</span></div>
                      <div class="record-timeline-body">${esc(a.data?.summary || a.id)}</div>
                    </div>`).join("")}
                  </div>
                </details>`
              : ""
          }
          ${(() => {
            const sysEvents = getScopedSystemEvents(state, { mode: "record", recordEntityId: entityId, recordId }, 20);
            if (sysEvents.length === 0) return "";
            const latest = sysEvents[0];
            const latestText = ui.describeEventPlain ? ui.describeEventPlain(latest) : latest.intentId;
            return `<details class="act-sys-details">
              <summary>
                <span>Activity log (${sysEvents.length})</span>
                <span class="act-sys-preview">${esc(`${latest.actorAlias || "@system"} · ${latestText}`)}</span>
              </summary>
              <div class="act-sys-list">${sysEvents.map((ev) => renderSystemEventRowHtml(ev, ui, state, false)).join("")}</div>
            </details>`;
          })()}
        </div>`;
    },
    mount(slotEl, { entityId, recordId, state }) {
      const key = `${entityId}:${recordId}`;
      slotEl.querySelector("[data-drawer-act-toggle-add]")?.addEventListener("click", () => {
        if (drawerQuickOpenKeys.has(key)) drawerQuickOpenKeys.delete(key);
        else drawerQuickOpenKeys.add(key);
        ui.openRecordDrawer(entityId, recordId, "activities");
      });
      wireInlineQuickAdd(
        slotEl.querySelector("[data-drawer-act-quick]"),
        ui,
        state,
        () => ({ targetEntityId: entityId, targetRecordId: recordId }),
        () => drawerQuickOpenKeys.delete(key),
      );
      wireActivityActionButtons(slotEl, ui);
    },
  });

  // 11. Inbuilt Form Side-Pane (alongside Chat inside #intent-dialog)
  ui.registerFormPane("activities", {
    label: "Activities",
    shouldShow: (intent, state) =>
      Boolean(state?.schema?.entities?.["activity.task"]) && !String(intent?.id || "").startsWith("activity."),
    render(el, { intent, prefill, formEl }) {
      const state = ui.getState();
      const esc = ui.escapeHtml;
      const today = ui.todayIso();
      const targetEntityId = String(intent?.targetEntityId || prefill?.targetEntityId || "");
      let targetRecordId = String(prefill?.targetRecordId || prefill?.id || "");
      if (!targetRecordId && formEl && targetEntityId) {
        const refField = (intent?.fields || []).find((f) => f.type === "ref" && f.refEntity === targetEntityId);
        if (refField) {
          targetRecordId = String(formEl.elements?.[refField.name]?.value || "");
        }
      }
      const list = targetRecordId && targetEntityId
        ? getRecordActivities(state, targetEntityId, targetRecordId)
        : targetEntityId
          ? getAllActivities(state).filter((a) => String(a.data?.targetEntityId || "") === targetEntityId)
          : getAllActivities(state);
      const openActs = sortByUrgency(list.filter((a) => a.data?.status === "planned"));
      const entLabel = targetEntityId ? state.schema?.entities?.[targetEntityId]?.pluralLabel || targetEntityId : "Workspace";
      const scopeLabel = targetRecordId && targetEntityId ? ui.resolveRefAlias(targetEntityId, targetRecordId) : entLabel;

      el.innerHTML = `
        <div class="act-pane-shell">
          <div class="chat-dock-header">
            <div class="chat-dock-title-wrap">
              <span class="chat-dock-title">${esc(scopeLabel)}</span>
              <span class="badge">${openActs.length} open</span>
            </div>
          </div>
          <div class="act-pane-body">
            ${renderInlineQuickAddHtml(ui, today, targetEntityId, targetRecordId, `Schedule follow-up for ${scopeLabel}…`, "data-fpane-act-quick")}
            ${
              openActs.length === 0
                ? `<div class="act-tray-empty">No open activities for ${esc(scopeLabel)}.</div>`
                : openActs.slice(0, 12).map((a) => renderRiverCardHtml(a, ui, today, true)).join("")
            }
            ${(() => {
              const sysEvents = targetRecordId && targetEntityId
                ? getScopedSystemEvents(state, { mode: "record", recordEntityId: targetEntityId, recordId: targetRecordId }, 10)
                : targetEntityId
                  ? getScopedSystemEvents(state, { mode: "here", entityIds: [targetEntityId] }, 10)
                  : getScopedSystemEvents(state, { mode: "all" }, 10);
              if (sysEvents.length === 0) return "";
              const latest = sysEvents[0];
              const latestText = ui.describeEventPlain ? ui.describeEventPlain(latest) : latest.intentId;
              return `<details class="act-sys-details">
                <summary>
                  <span>Recent system activity (${sysEvents.length})</span>
                  <span class="act-sys-preview">${esc(`${latest.actorAlias || "@system"} · ${latestText}`)}</span>
                </summary>
                <div class="act-sys-list">${sysEvents.map((ev) => renderSystemEventRowHtml(ev, ui, state, true)).join("")}</div>
              </details>`;
            })()}
          </div>
        </div>`;

      wireInlineQuickAdd(el.querySelector("[data-fpane-act-quick]"), ui, state, () => ({
        targetEntityId,
        targetRecordId,
      }));
      wireActivityActionButtons(el, ui);
    },
  });

  // 12. Workspace Side Dock Tab (alongside Chat)
  ui.registerWorkspaceDock("activities", {
    label: "Activities",
    badge: (state) => {
      const today = ui.todayIso();
      return getAllActivities(state).filter((a) => a.data?.status === "planned" && a.data?.dueDate && a.data.dueDate <= today).length;
    },
    shouldShow: (state) =>
      Boolean(state?.schema?.entities?.["activity.task"]) &&
      state.activeView !== "whitepaper" &&
      state.activeView !== "entity:activity.task" &&
      state.workspaceMode !== "chat-first" &&
      state.workspaceMode !== "workbench",
    render(el, state) {
      const esc = ui.escapeHtml;
      const ctx = resolveActivityContext(state);
      el.innerHTML = `
        <div class="act-pane-shell">
          <div class="chat-dock-header">
            <div class="chat-dock-title-wrap">
              <span class="chat-dock-title">Activities</span>
              <span class="badge">${esc(ctx.scopeLabel)}</span>
            </div>
            <button type="button" class="link-btn" style="padding:0;font-size:0.74rem" data-dock-act-planner>Planner →</button>
          </div>
          <div class="act-dock-dynamic" style="display:flex;flex-direction:column;flex:1 1 auto;min-block-size:0"></div>
        </div>`;
      el.querySelector("[data-dock-act-planner]")?.addEventListener("click", () => {
        if (ui.switchShell) ui.switchShell("planner");
        else ui.navigateTo("entity:activity.task");
      });
      renderScopedActivityPanel(el, ui, state, dockActivityState, {
        bodyEl: el.querySelector(".act-dock-dynamic"),
      });
    },
  });

  // =========================================================================
  // WHOLE-UI SHELL: Things-Style GTD Focus Planner
  // =========================================================================
  function renderPlannerCalendarHtml(ui, state, allActivities) {
    const esc = ui.escapeHtml;
    const today = ui.todayIso();
    if (!/^\d{4}-\d{2}$/.test(localState.calendarMonth)) {
      localState.calendarMonth = today.slice(0, 7);
    }
    const ym = localState.calendarMonth;
    const [year, month] = ym.split("-").map(Number);
    const firstDay = new Date(Date.UTC(year, month - 1, 1));
    const monthLabel = firstDay.toLocaleDateString(undefined, { month: "long", year: "numeric", timeZone: "UTC" });
    const startOffset = firstDay.getUTCDay();
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();

    const byDay = new Map();
    for (const rec of allActivities) {
      const dateVal = String(rec.data?.dueDate || "").slice(0, 10);
      if (!dateVal.startsWith(ym)) continue;
      if (!byDay.has(dateVal)) byDay.set(dateVal, []);
      byDay.get(dateVal).push(rec);
    }

    const cells = [];
    for (let i = 0; i < startOffset; i += 1) {
      cells.push(`<div class="calendar-cell is-pad" aria-hidden="true"></div>`);
    }
    for (let day = 1; day <= daysInMonth; day += 1) {
      const dateStr = `${ym}-${String(day).padStart(2, "0")}`;
      const items = byDay.get(dateStr) || [];
      const addPrefill = JSON.stringify({ dueDate: dateStr });
      cells.push(`
        <div class="calendar-cell${dateStr === today ? " is-today" : ""}">
          <div class="calendar-cell-head">
            <span class="calendar-day-num">${day}</span>
            ${state.schema?.intents?.["activity.schedule"] ? `<button type="button" class="calendar-add-btn" data-intent="activity.schedule" data-prefill="${esc(addPrefill)}" aria-label="Schedule task on ${dateStr}">+</button>` : ""}
          </div>
          <div class="calendar-cell-items">
            ${items
              .map((rec) => {
                const title = String(rec.data?.summary || rec.id);
                const st = String(rec.data?.status || "planned");
                const cls = st === "done" ? "is-done" : dateStr < today ? "is-overdue" : "is-planned";
                const prefill = JSON.stringify({ activityId: rec.id });
                return `<button type="button" class="calendar-chip ${cls}" data-intent="${st === "planned" ? "activity.complete" : "activity.reschedule"}" data-prefill="${esc(prefill)}" title="${esc(title)}">${esc(title)}</button>`;
              })
              .join("")}
          </div>
        </div>`);
    }

    return `
      <div class="surface-bar">
        <div class="surface-title-inline"><h1>${esc(monthLabel)}</h1></div>
        <div class="row-actions-cell">
          <div class="calendar-nav">
            <button type="button" class="btn btn-secondary btn-sm" id="planner-cal-prev" aria-label="Previous month">‹</button>
            <button type="button" class="btn btn-secondary btn-sm" id="planner-cal-today">Today</button>
            <button type="button" class="btn btn-secondary btn-sm" id="planner-cal-next" aria-label="Next month">›</button>
          </div>
          ${state.schema?.intents?.["activity.schedule"] ? `<button type="button" class="btn btn-primary btn-sm" data-intent="activity.schedule">+ Schedule</button>` : ""}
        </div>
      </div>
      <div class="calendar-grid-wrap card">
        <div class="calendar-weekdays" aria-hidden="true">
          <span>Sun</span><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span>
        </div>
        <div class="calendar-grid">${cells.join("")}</div>
      </div>`;
  }

  function renderPlannerMatrixHtml(ui, state, allActivities) {
    const esc = ui.escapeHtml;
    const today = ui.todayIso();
    const rows = [];
    for (const ent of Object.values(state.schema?.entities || {})) {
      if (ent.navHidden || ent.id === "activity.task") continue;
      for (const rec of Object.values(state.projection?.entities?.[ent.id] || {})) {
        rows.push({
          entityId: ent.id,
          entityLabel: ent.label,
          recordId: rec.id,
          title: String(rec.data?.[ent.titleField] || rec.id),
        });
      }
    }

    return `
      <div class="surface-bar">
        <div class="surface-title-inline">
          <h1>Follow-Up Coverage Matrix</h1>
          <span class="badge">${rows.length} records</span>
        </div>
        ${state.schema?.intents?.["activity.schedule"] ? `<button type="button" class="btn btn-primary btn-sm" data-intent="activity.schedule">+ Schedule</button>` : ""}
      </div>
      ${
        rows.length === 0
          ? ui.renderEmptyState({
              icon: "▦",
              title: "No workspace records to map yet",
              desc: "Create contacts, orders, or projects first to track calls, reviews, meetings, and deadlines per record.",
            })
          : `<div tabindex="0" class="table-wrapper" role="region" aria-label="Follow-up coverage matrix">
              <table class="activity-matrix-table">
                <thead>
                  <tr>
                    <th>Record</th>
                    ${ACTIVITY_TYPE_ORDER.map((t) => `<th>${esc(t)}</th>`).join("")}
                  </tr>
                </thead>
                <tbody>
                  ${rows
                    .map((r) => {
                      const recActs = allActivities.filter(
                        (a) =>
                          String(a.data?.targetEntityId || "") === r.entityId &&
                          String(a.data?.targetRecordId || "") === r.recordId,
                      );
                      return `<tr>
                        <th scope="row"><button type="button" class="record-title-btn mono" data-inspect-entity="${esc(r.entityId)}" data-inspect-record="${esc(r.recordId)}">${esc(r.title)}</button> <span class="badge">${esc(r.entityLabel)}</span></th>
                        ${ACTIVITY_TYPE_ORDER.map((t) => {
                          const matching = recActs.filter((a) => String(a.data?.activityType || "") === t);
                          const planned = matching
                            .filter((a) => a.data?.status === "planned")
                            .sort((a, b) => String(a.data?.dueDate || "9999").localeCompare(String(b.data?.dueDate || "9999")));
                          if (planned.length > 0) {
                            const next = planned[0];
                            const due = String(next.data?.dueDate || "");
                            const cls = due && due < today ? "is-overdue" : due === today ? "is-today" : "is-planned";
                            return `<td><button type="button" class="matrix-cell-btn ${cls}" data-direct-intent="activity.complete" data-direct-payload="${esc(JSON.stringify({ activityId: next.id, scheduleNextType: "none", effectiveDate: today }))}" data-direct-toast="Completed ${esc(t)}">✓ ${esc(due ? due.slice(5) : "Open")}</button></td>`;
                          }
                          const doneCount = matching.filter((a) => a.data?.status === "done").length;
                          const schedulePrefill = JSON.stringify({ targetEntityId: r.entityId, targetRecordId: r.recordId, activityType: t });
                          if (doneCount > 0) {
                            return `<td><button type="button" class="matrix-cell-btn is-done" data-intent="activity.schedule" data-prefill="${esc(schedulePrefill)}">✓ ${doneCount}</button></td>`;
                          }
                          return `<td><button type="button" class="matrix-cell-btn is-empty" data-intent="activity.schedule" data-prefill="${esc(schedulePrefill)}" aria-label="Schedule ${t} for ${esc(r.title)}">+</button></td>`;
                        }).join("")}
                      </tr>`;
                    })
                    .join("")}
                </tbody>
              </table>
            </div>`
      }`;
  }

  ui.registerShell?.("planner", {
    appId: "activity",
    label: "Focus Planner",
    tagline: "GTD focus planner for Today, Inbox triage, Time River, Calendar, Matrix & Logbook",
    priority: 76,
    accent: "#ea580c",
    accentDark: "#fb923c",
    claimedEntities: ["activity.task"],
    appliesTo: (st) => Boolean(st?.schema?.entities?.["activity.task"]),
    render(state, ctx) {
      const esc = ui.escapeHtml;
      const today = ui.todayIso();
      const all = getAllActivities(state);
      const summary = summarizeActivities(all, today);
      const todayAndOverdue = all
        .filter((a) => a.data?.status === "planned" && a.data?.dueDate && a.data.dueDate <= today)
        .sort((a, b) => String(a.data?.dueDate || "").localeCompare(String(b.data?.dueDate || "")));
      const completedList = all
        .filter((a) => a.data?.status === "done")
        .sort((a, b) => String(b.data?.dueDate || b.createdAt || "").localeCompare(String(a.data?.dueDate || a.createdAt || "")));

      let activeTab = ctx.tab || "home";
      let mountView = "";
      if (ctx.requestedView) {
        if (ctx.requestedView === "entity:activity.task") activeTab = "upcoming";
        else {
          activeTab = `ext:${ctx.requestedView}`;
          mountView = ctx.requestedView;
        }
      } else if (activeTab.startsWith("ext:")) {
        mountView = activeTab.slice(4);
      } else if (activeTab === "upcoming") {
        mountView = "entity:activity.task";
      }

      const otherEntities = Object.values(state.schema?.entities || {}).filter(
        (e) => !e.navHidden && e.id !== "activity.task",
      );

      let stageHtml = "";
      if (mountView) {
        stageHtml = `<div id="planner-shell-mount" class="shell-stage-container"></div>`;
      } else if (activeTab === "inbox") {
        const undated = all.filter((a) => a.data?.status === "planned" && !a.data?.dueDate);
        stageHtml = `
          <div style="max-inline-size:840px;display:flex;flex-direction:column;gap:0.95rem">
            <div class="surface-bar">
              <div class="surface-title-inline">
                <h1>Inbox &amp; Triage</h1>
                <span class="badge">${(ctx.inbox?.actionCount || 0) + undated.length}</span>
              </div>
            </div>
            ${
              undated.length > 0
                ? `<section style="display:flex;flex-direction:column;gap:0.5rem">
                    <span class="app-act-lane-title">Unscheduled Tasks (${undated.length})</span>
                    ${undated.map((a) => renderRiverCardHtml(a, ui, today, false)).join("")}
                  </section>`
                : ""
            }
            ${ui.renderInboxFeedHtml({ limit: 25, emptyText: "Inbox zero — every item across your workspace is triaged." })}
          </div>`;
      } else if (activeTab === "calendar") {
        stageHtml = renderPlannerCalendarHtml(ui, state, all);
      } else if (activeTab === "matrix") {
        stageHtml = renderPlannerMatrixHtml(ui, state, all);
      } else if (activeTab === "system") {
        const filterMode = localState.sysFilter || "all";
        const sq = localState.sysQuery.trim().toLowerCase();
        const baseEvents =
          filterMode === "kernel"
            ? getScopedSystemEvents(state, { mode: "kernel" }, 120)
            : filterMode === "changes"
              ? [...(state.events || [])].reverse().filter((ev) => ev.appId !== "kernel").slice(0, 120)
              : getScopedSystemEvents(state, { mode: "all" }, 120);
        const visibleSys = sq
          ? baseEvents.filter((ev) => {
              const text = `${ev.actorAlias || ""} ${ev.appId || ""} ${ev.intentId || ""} ${ui.describeEventPlain ? ui.describeEventPlain(ev) : ""}`.toLowerCase();
              return text.includes(sq);
            })
          : baseEvents;
        stageHtml = `
          <div style="max-inline-size:860px;display:flex;flex-direction:column;gap:0.85rem">
            <div class="surface-bar">
              <div class="surface-title-inline">
                <h1>System Activity Feed</h1>
                <span class="badge">${(state.events || []).length} events</span>
              </div>
              <div class="row-actions-cell">
                <div class="filter-pills" role="group" aria-label="Filter system events">
                  <button type="button" class="filter-pill" data-planner-sys-filter="all" aria-pressed="${filterMode === "all"}">All</button>
                  <button type="button" class="filter-pill" data-planner-sys-filter="changes" aria-pressed="${filterMode === "changes"}">Changes</button>
                  <button type="button" class="filter-pill" data-planner-sys-filter="kernel" aria-pressed="${filterMode === "kernel"}">Kernel &amp; System</button>
                </div>
                <input id="planner-sys-search" class="omnibar-select" type="search" value="${esc(localState.sysQuery)}" placeholder="Search feed…" aria-label="Search system feed">
                <button type="button" class="btn btn-secondary btn-sm" data-nav="events">History &amp; Backup →</button>
              </div>
            </div>
            ${
              visibleSys.length === 0
                ? ui.renderEmptyState({ icon: "◷", title: "No matching system events", desc: "Changes across apps, records, and kernel settings stream here automatically." })
                : `<div class="act-sys-list">${visibleSys.map((ev) => renderSystemEventRowHtml(ev, ui, state, false)).join("")}</div>`
            }
          </div>`;
      } else if (activeTab === "logbook") {
        stageHtml = `
          <div style="max-inline-size:840px;display:flex;flex-direction:column;gap:0.85rem">
            <div class="surface-bar">
              <div class="surface-title-inline">
                <h1>Logbook</h1>
                <span class="badge badge-ok">${completedList.length} completed</span>
              </div>
            </div>
            ${
              completedList.length === 0
                ? ui.renderEmptyState({ icon: "✓", title: "Logbook is empty", desc: "Completed tasks and follow-ups accumulate here as an auditable record of finished work." })
                : `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,275px),1fr));gap:0.6rem">${completedList.map((a) => renderRiverCardHtml(a, ui, today, true)).join("")}</div>`
            }
          </div>`;
      } else {
        stageHtml = `
          <div style="max-inline-size:780px;display:flex;flex-direction:column;gap:0.9rem">
            <div class="surface-bar">
              <div class="surface-title-inline">
                <h1>★ Today</h1>
                <span class="badge ${summary.overdue > 0 ? "badge-danger" : "badge-ok"}">${todayAndOverdue.length} due${summary.overdue > 0 ? ` · ${summary.overdue} overdue` : ""}</span>
              </div>
              <span class="activity-meta mono">${esc(today)}</span>
            </div>

            <form id="planner-today-form" class="inline-create-strip" aria-label="Add task for today">
              <input id="planner-today-input" type="text" placeholder="+ Add a task for Today…" aria-label="Task summary" required autocomplete="off">
              <select id="planner-today-type" aria-label="Task type">
                ${ACTIVITY_TYPE_ORDER.map((t) => `<option value="${esc(t)}">${esc(t)}</option>`).join("")}
              </select>
              <select id="planner-today-pri" aria-label="Priority">
                <option value="normal">normal</option>
                <option value="high">high</option>
                <option value="urgent">urgent</option>
              </select>
              <button type="submit" class="btn btn-primary btn-sm">Add</button>
            </form>

            ${
              todayAndOverdue.length === 0
                ? `<div class="card" style="padding:1.4rem;text-align:center"><p class="page-desc" style="margin:0">Today is clear — zero overdue or due-today tasks.</p></div>`
                : `<div style="display:flex;flex-direction:column;gap:0.55rem">${todayAndOverdue.map((a) => renderRiverCardHtml(a, ui, today, false)).join("")}</div>`
            }
          </div>`;
      }

      return `
        <div class="planner-shell has-bottom-nav" data-planner-mount="${esc(mountView)}">
          <aside class="planner-sidebar">
            <nav aria-label="Focus views" style="display:flex;flex-direction:column;gap:0.18rem">
              <button type="button" class="planner-nav-btn" data-shell-tab="home"${activeTab === "home" ? ' aria-current="page"' : ""}>
                <span>★ Today</span>
                ${todayAndOverdue.length > 0 ? `<span class="badge ${summary.overdue > 0 ? "badge-danger" : "badge-warn"}">${todayAndOverdue.length}</span>` : ""}
              </button>
              <button type="button" class="planner-nav-btn" data-shell-tab="upcoming"${activeTab === "upcoming" ? ' aria-current="page"' : ""}>
                <span>Upcoming</span>
                <span class="badge">${summary.open}</span>
              </button>
              <button type="button" class="planner-nav-btn" data-shell-tab="calendar"${activeTab === "calendar" ? ' aria-current="page"' : ""}>
                <span>Calendar</span>
              </button>
              <button type="button" class="planner-nav-btn" data-shell-tab="logbook"${activeTab === "logbook" ? ' aria-current="page"' : ""}>
                <span>Logbook</span>
                ${completedList.length > 0 ? `<span class="badge">${completedList.length}</span>` : ""}
              </button>
              <button type="button" class="planner-nav-btn" data-shell-tab="system"${activeTab === "system" ? ' aria-current="page"' : ""}>
                <span>System Feed</span>
                ${(state.events || []).length > 0 ? `<span class="badge">${(state.events || []).length}</span>` : ""}
              </button>
            </nav>
          </aside>

          <div class="shell-stage-container" style="padding:1.15rem 1.45rem 2.5rem;min-inline-size:0">
            ${stageHtml}
          </div>

          <nav class="shell-bottom-nav" aria-label="Focus Planner mobile navigation">
            <button type="button" data-shell-tab="home"${activeTab === "home" ? ' aria-current="page"' : ""}><span>Today${todayAndOverdue.length > 0 ? ` (${todayAndOverdue.length})` : ""}</span></button>
            <button type="button" data-shell-tab="upcoming"${activeTab === "upcoming" ? ' aria-current="page"' : ""}><span>Upcoming</span></button>
            <button type="button" data-shell-tab="calendar"${activeTab === "calendar" ? ' aria-current="page"' : ""}><span>Calendar</span></button>
            <button type="button" data-shell-tab="logbook"${activeTab === "logbook" ? ' aria-current="page"' : ""}><span>Logbook</span></button>
            <button type="button" data-shell-tab="system"${activeTab === "system" ? ' aria-current="page"' : ""}><span>System</span></button>
          </nav>
        </div>`;
    },
    mount(root, state) {
      const mv = root.querySelector(".planner-shell")?.dataset?.plannerMount || "";
      if (mv) {
        ui.mountSurface?.(root.querySelector("#planner-shell-mount"), mv);
        return;
      }
      wireActivityActionButtons(root, ui);
      root.querySelectorAll("[data-planner-sys-filter]").forEach((btn) => {
        btn.addEventListener("click", () => {
          localState.sysFilter = btn.dataset.plannerSysFilter || "all";
          ui.renderView();
        });
      });
      const sysSearch = root.querySelector("#planner-sys-search");
      sysSearch?.addEventListener("input", () => {
        localState.sysQuery = sysSearch.value;
        const pos = sysSearch.selectionStart;
        ui.renderView();
        const next = document.getElementById("planner-sys-search");
        if (next) {
          next.focus();
          if (typeof pos === "number") next.setSelectionRange(pos, pos);
        }
      });
      root.querySelector("#planner-cal-prev")?.addEventListener("click", () => {
        localState.calendarMonth = shiftCalendarMonth(localState.calendarMonth || ui.todayIso().slice(0, 7), -1);
        ui.renderView();
      });
      root.querySelector("#planner-cal-next")?.addEventListener("click", () => {
        localState.calendarMonth = shiftCalendarMonth(localState.calendarMonth || ui.todayIso().slice(0, 7), 1);
        ui.renderView();
      });
      root.querySelector("#planner-cal-today")?.addEventListener("click", () => {
        localState.calendarMonth = ui.todayIso().slice(0, 7);
        ui.renderView();
      });
      const form = root.querySelector("#planner-today-form");
      form?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const summary = (root.querySelector("#planner-today-input")?.value || "").trim();
        const activityType = root.querySelector("#planner-today-type")?.value || "todo";
        const priority = root.querySelector("#planner-today-pri")?.value || "normal";
        if (!summary) return;
        try {
          await ui.dispatchIntent("activity.schedule", {
            summary,
            activityType,
            priority,
            dueDate: ui.todayIso(),
            assigneeAlias: state.alias,
            effectiveDate: ui.todayIso(),
          });
          ui.toast(`Added "${summary}" to Today.`, "success");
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
  registerActivityUI(scope);
}

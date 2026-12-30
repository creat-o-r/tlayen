// Brand-free, alias-first shared workspace client + real-time keystroke sync

// Self-contained minimal Popover API fallback (zero external CDN scripts)
if (!Object.hasOwn(HTMLElement.prototype, "popover")) {
  Object.defineProperty(HTMLElement.prototype, "popover", {
    get() {
      return this.getAttribute("popover");
    },
    set(val) {
      if (val === null || val === undefined) this.removeAttribute("popover");
      else this.setAttribute("popover", String(val));
    },
  });
  HTMLElement.prototype.showPopover = function showPopoverFallback() {
    if (this.classList.contains(":popover-open")) return;
    this.classList.add(":popover-open");
    this.dispatchEvent(new CustomEvent("toggle", { detail: { newState: "open" } }));
  };
  HTMLElement.prototype.hidePopover = function hidePopoverFallback() {
    if (!this.classList.contains(":popover-open")) return;
    this.classList.remove(":popover-open");
    this.dispatchEvent(new CustomEvent("toggle", { detail: { newState: "closed" } }));
  };
  HTMLElement.prototype.togglePopover = function togglePopoverFallback(force) {
    const open = force !== undefined ? Boolean(force) : !this.classList.contains(":popover-open");
    if (open) this.showPopover();
    else this.hidePopover();
    return open;
  };
}

const PALETTE = ["#0ea5e9", "#10b981", "#f59e0b", "#ec4899", "#8b5cf6", "#ef4444", "#14b8a6", "#6366f1"];
const STATIC_VIEWS = new Set(["apps", "cross-space", "events", "schema"]);
const ENTITY_VIEW_RE = /^entity:[a-z0-9_.-]{1,56}$/;
const STATIC_VIEW_TITLES = {
  apps: "App Stack",
  "cross-space": "Cross-Space",
  overview: "Inbox",
  registers: "Ledgers",
  events: "History",
  schema: "Settings",
};

function isValidView(view) {
  if (STATIC_VIEWS.has(view)) return true;
  if (!state.schema) {
    return view === "overview" || view === "registers" || ENTITY_VIEW_RE.test(view);
  }
  if (view === "overview") return (state.schema.apps?.length ?? 0) > 0;
  if (view === "registers") return Object.keys(state.schema.registers || {}).length > 0;
  if (ENTITY_VIEW_RE.test(view)) {
    const entityId = view.slice("entity:".length);
    return Boolean(state.schema.entities?.[entityId]);
  }
  return false;
}

function getViewTitle(view) {
  if (STATIC_VIEW_TITLES[view]) return STATIC_VIEW_TITLES[view];
  if (ENTITY_VIEW_RE.test(view)) {
    const entityId = view.slice("entity:".length);
    return state.schema?.entities?.[entityId]?.pluralLabel || entityId;
  }
  return view;
}

// ---------- Pure Keystroke Patch Engine ----------
function computeTextPatch(prev, next) {
  if (prev === next) return null;
  let start = 0;
  const prevLen = prev.length;
  const nextLen = next.length;
  while (start < prevLen && start < nextLen && prev.charCodeAt(start) === next.charCodeAt(start)) start += 1;
  let prevEnd = prevLen;
  let nextEnd = nextLen;
  while (prevEnd > start && nextEnd > start && prev.charCodeAt(prevEnd - 1) === next.charCodeAt(nextEnd - 1)) {
    prevEnd -= 1;
    nextEnd -= 1;
  }
  return { start, delCount: prevEnd - start, ins: next.slice(start, nextEnd) };
}

function applyTextPatch(text, op) {
  const start = Math.max(0, Math.min(text.length, Math.trunc(op.start)));
  const delCount = Math.max(0, Math.min(text.length - start, Math.trunc(op.delCount)));
  return text.slice(0, start) + op.ins + text.slice(start + delCount);
}

function transformIndex(index, op) {
  const opEnd = op.start + op.delCount;
  if (index <= op.start) return index;
  if (index >= opEnd) return index + op.ins.length - op.delCount;
  return op.start + op.ins.length;
}

function caretLineCol(text, pos) {
  const slice = text.slice(0, Math.max(0, Math.min(text.length, pos)));
  const lines = slice.split("\n");
  return { pos, line: lines.length, col: lines[lines.length - 1].length + 1 };
}

// ---------- Helpers ----------
function slugifyWorkspace(raw) {
  return String(raw || "")
    .toLowerCase()
    .trim()
    .replace(/^@+/, "")
    .replace(/[^a-z0-9\s_-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[-_]+|[-_]+$/g, "")
    .slice(0, 48);
}

function normalizeAlias(raw, fallback = "@guest") {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return fallback;
  const prefix = trimmed.startsWith("#") ? "#" : "@";
  const maxBody = prefix === "#" ? 44 : 31;
  const body = trimmed
    .replace(/^[@#]+/, "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9_.-]/g, "")
    .replace(/^-+|-+$/g, "")
    .slice(0, maxBody);
  return body ? `${prefix}${body}` : fallback;
}

function randomColor() {
  const arr = new Uint8Array(1);
  crypto.getRandomValues(arr);
  return PALETTE[arr[0] % PALETTE.length];
}

function defaultAlias() {
  let saved = "";
  try { saved = localStorage.getItem("sc_user_alias") || ""; } catch { /* ignore */ }
  if (saved) return normalizeAlias(saved);
  const arr = new Uint16Array(1);
  crypto.getRandomValues(arr);
  const alias = `@peer-${String((arr[0] % 90) + 10)}`;
  try { localStorage.setItem("sc_user_alias", alias); } catch { /* ignore */ }
  return alias;
}

function getUserColor() {
  let color = "";
  try { color = localStorage.getItem("sc_user_color") || ""; } catch { /* ignore */ }
  if (!color || !/^#[0-9a-fA-F]{6}$/.test(color)) {
    color = randomColor();
    try { localStorage.setItem("sc_user_color", color); } catch { /* ignore */ }
  }
  return color;
}

function getCellIdFromUrl() {
  const fromQuery = (new URLSearchParams(location.search).get("cell") || "").trim().toLowerCase();
  if (/^[a-z0-9][a-z0-9_-]{0,47}$/.test(fromQuery)) return fromQuery;
  const pathMatch = /^\/(?:c|s)\/([a-z0-9][a-z0-9_-]{0,47})(?:\/[a-z0-9_-]{1,36})?\/?$/i.exec(location.pathname);
  if (pathMatch) return pathMatch[1].toLowerCase();
  return "demo";
}

function getViewFromUrl() {
  const raw = (new URLSearchParams(location.search).get("view") || "").trim().toLowerCase();
  if (!raw) return "overview";
  if (STATIC_VIEWS.has(raw) || raw === "overview" || raw === "registers" || ENTITY_VIEW_RE.test(raw)) {
    return raw;
  }
  return "overview";
}

function getSplitFromUrl() {
  const raw = (new URLSearchParams(location.search).get("split") || "").trim().toLowerCase();
  if (!raw) return null;
  if (STATIC_VIEWS.has(raw) || raw === "overview" || raw === "registers" || ENTITY_VIEW_RE.test(raw)) {
    return raw;
  }
  return null;
}

function parseSurfacePathSync(pathname = "") {
  const clean = String(pathname || "/").replace(/\/+$/, "") || "/";
  if (document.documentElement?.dataset?.customDomain === "1") {
    if (clean === "/") return { customDomain: true, cellId: null, slug: null };
    const m = /^\/([a-z0-9][a-z0-9_-]{0,47})$/i.exec(clean);
    if (m) return { customDomain: true, cellId: null, slug: m[1].toLowerCase() };
    return { customDomain: true, cellId: null, slug: null };
  }
  const shared = /^\/s\/([a-z0-9][a-z0-9_-]{0,47})(?:\/([a-z0-9][a-z0-9_-]{0,47}))?$/i.exec(clean);
  if (shared) {
    return {
      customDomain: false,
      cellId: shared[1].toLowerCase(),
      slug: shared[2] ? shared[2].toLowerCase() : null,
    };
  }
  return null;
}

function getShellFromUrl() {
  const raw = (new URLSearchParams(location.search).get("shell") || "").trim().toLowerCase();
  if (/^[a-z0-9_-]{1,32}$/.test(raw)) return raw;
  if (parseSurfacePathSync(location.pathname)) return "site";
  return "";
}

function getShellTabFromUrl() {
  const raw = (new URLSearchParams(location.search).get("tab") || "").trim();
  if (/^[a-zA-Z0-9_:.-]{1,64}$/.test(raw)) return raw;
  const parsed = parseSurfacePathSync(location.pathname);
  if (parsed?.slug) return `page:${parsed.slug}`;
  return "";
}

if (
  new URLSearchParams(location.search).get("mode") === "visit" ||
  Boolean(parseSurfacePathSync(location.pathname))
) {
  document.documentElement.dataset.siteVisitor = "1";
}

function isSystemUtilityView(view) {
  return view === "apps" || view === "cross-space" || view === "events" || view === "schema";
}

function isImeComposing(event) {
  return Boolean(event && (event.isComposing || event.keyCode === 229));
}

function addDaysIso(offsetDays = 0, baseIso = "") {
  const base = baseIso && /^\d{4}-\d{2}-\d{2}$/.test(baseIso) ? new Date(`${baseIso}T00:00:00Z`) : new Date();
  const d = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate() + Number(offsetDays || 0)));
  return d.toISOString().slice(0, 10);
}

function loadJsonStorage(key, fallback) {
  try {
    const raw = JSON.parse(localStorage.getItem(key) || "null");
    return raw !== null && typeof raw === "object" ? raw : fallback;
  } catch {
    return fallback;
  }
}

function saveJsonStorage(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch { /* ignore storage restrictions */ }
}

function loadWidgetSpans() {
  return loadJsonStorage("sc_widget_spans", {});
}

function saveWidgetSpans(map) {
  saveJsonStorage("sc_widget_spans", map || {});
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatCurrency(val) {
  const n = Number(val ?? 0);
  return Number.isFinite(n)
    ? new Intl.NumberFormat(undefined, { style: "currency", currency: "USD" }).format(n)
    : "—";
}

function formatNumber(val) {
  const n = Number(val ?? 0);
  return Number.isFinite(n) ? new Intl.NumberFormat(undefined, { maximumFractionDigits: 4 }).format(n) : "—";
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

const WORKSPACE_STORAGE_KEY = "sc_workspaces";

function saveWorkspaces(list) {
  try {
    localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(list));
  } catch {
    /* ignore storage quota or privacy-mode errors */
  }
}

function loadSavedWorkspaces(currentCellId) {
  const seen = new Set(["demo"]);
  const result = ["demo"];
  try {
    const raw = JSON.parse(localStorage.getItem(WORKSPACE_STORAGE_KEY) || "[]");
    if (Array.isArray(raw)) {
      for (const item of raw) {
        const slug = slugifyWorkspace(item);
        if (slug && !seen.has(slug)) {
          seen.add(slug);
          result.push(slug);
        }
      }
    }
  } catch {
    /* ignore malformed saved list */
  }
  const activeSlug = slugifyWorkspace(currentCellId);
  if (activeSlug && !seen.has(activeSlug)) {
    result.push(activeSlug);
  }
  saveWorkspaces(result);
  return result;
}

function rememberWorkspace(slug) {
  const normalized = slugifyWorkspace(slug);
  if (!normalized || state.workspaces.includes(normalized)) return false;
  state.workspaces.push(normalized);
  saveWorkspaces(state.workspaces);
  return true;
}

function forgetWorkspace(slug) {
  const normalized = slugifyWorkspace(slug);
  if (!normalized || normalized === "demo" || normalized === state.cellId) return false;
  const next = state.workspaces.filter((w) => w !== normalized);
  if (next.length === state.workspaces.length) return false;
  state.workspaces = next;
  saveWorkspaces(state.workspaces);
  if ((state.mountedWorkspaces || []).includes(normalized)) {
    state.mountedWorkspaces = state.mountedWorkspaces.filter((w) => w !== normalized);
    saveMountedWorkspaces(state.mountedWorkspaces);
    syncMountedWorkspaces();
  }
  renderWorkspaceDropdown();
  return true;
}

const MOUNTED_WORKSPACES_KEY = "sc_mounted_workspaces";

function loadMountedWorkspaces() {
  const seen = new Set();
  const out = [];
  const urlMounts = (new URLSearchParams(location.search).get("mount") || "")
    .split(",")
    .map((s) => slugifyWorkspace(s))
    .filter(Boolean);
  for (const s of urlMounts) {
    if (!seen.has(s)) {
      seen.add(s);
      out.push(s);
    }
  }
  try {
    const saved = JSON.parse(localStorage.getItem(MOUNTED_WORKSPACES_KEY) || "[]");
    if (Array.isArray(saved)) {
      for (const item of saved) {
        const s = slugifyWorkspace(item);
        if (s && !seen.has(s)) {
          seen.add(s);
          out.push(s);
        }
      }
    }
  } catch { /* ignore */ }
  return out;
}

function saveMountedWorkspaces(list) {
  try {
    localStorage.setItem(MOUNTED_WORKSPACES_KEY, JSON.stringify(list || []));
  } catch { /* ignore */ }
}

const SHARDED_ID_RE = /^@([a-z0-9][a-z0-9_-]{0,47})::(.+)$/i;

function parseShardedId(value) {
  if (typeof value !== "string") return null;
  const m = SHARDED_ID_RE.exec(value);
  if (!m) return null;
  return { cellId: m[1].toLowerCase(), rawId: m[2] };
}

function formatEmbedToken(entityId, recordId, originCell = "") {
  const parsed = parseShardedId(String(recordId || ""));
  const cell = (parsed?.cellId || originCell || "").toLowerCase();
  const rawId = parsed ? parsed.rawId : String(recordId || "");
  if (cell && cell !== state.cellId) {
    return `[[embed:@${cell}/${entityId}:${rawId}]]`;
  }
  return `[[embed:${entityId}:${rawId}]]`;
}

// ---------- App State ----------
const initialSearchParams = new URLSearchParams(location.search);
const initialHashParams = new URLSearchParams(location.hash.replace(/^#/, ""));
const initialCellId = getCellIdFromUrl();
const initialUrlToken = (initialHashParams.get("token") || initialSearchParams.get("token") || "").trim();
const initialUrlInviteToken = (initialHashParams.get("invite") || "").trim();
const initialUrlPairToken = (initialHashParams.get("pair") || "").trim();
const initialFragmentCred = initialUrlPairToken
  ? { token: initialUrlPairToken, kind: "pair" }
  : initialUrlInviteToken
    ? { token: initialUrlInviteToken, kind: "invite" }
    : null;
const initialUrlPeer = (initialSearchParams.get("peer") || "").trim();
const initialUrlInvite = (initialSearchParams.get("invite") || "").trim();
const initialUrlProject = (initialSearchParams.get("project") || "").trim();
const initialUrlRoom = (initialSearchParams.get("room") || "").trim();
const initialUrlHasView = initialSearchParams.has("view");

if (initialUrlPeer) {
  try {
    const savedHandle = localStorage.getItem("sc_user_alias") || "";
    if (!savedHandle || /^@(peer-\d+|guest)$/i.test(savedHandle)) {
      localStorage.setItem("sc_user_alias", normalizeAlias(initialUrlPeer));
    }
  } catch { /* ignore */ }
}

const state = {
  cellId: initialCellId,
  showArchived: false,
  archivedCounts: {},
  workspaces: loadSavedWorkspaces(initialCellId),
  alias: defaultAlias(),
  userColor: getUserColor(),
  sessionId: null,
  activeView: getViewFromUrl(),
  appliedInitialDefaultView: initialUrlHasView,
  activeNoteId: null,
  activeChatRoom: initialUrlRoom
    ? {
        roomKey: initialUrlRoom,
        roomLabel: initialUrlPeer || initialUrlRoom,
        scopeKind: initialUrlRoom.startsWith("record:") ? "record" : "workspace",
        targetEntityId: initialUrlRoom.startsWith("record:") ? initialUrlRoom.split(":")[1] || "" : "",
        targetRecordId: initialUrlRoom.startsWith("record:") ? initialUrlRoom.split(":").slice(2).join(":") : "",
        inlineOpen: true,
      }
    : null,
  pendingInvite:
    initialUrlInvite || initialUrlPeer || initialUrlProject
      ? {
          inviteId: initialUrlInvite,
          peerAlias: initialUrlPeer ? normalizeAlias(initialUrlPeer) : "",
          projectId: initialUrlProject,
          roomKey: initialUrlRoom,
          redeemed: false,
        }
      : null,
  searchQuery: "",
  inboxFilter: "all",
  inboxEntity: "all",
  inboxMineOnly: false,
  inboxQuery: "",
  inboxCursor: -1,
  entitySort: {},
  inspectorHistory: [],
  appsFilter: "all",
  appsQuery: "",
  builderTab: "ui",
  feedFilter: "all",
  boardFilter: "all",
  // Spatial canvas, split-stage, omnibar & non-modal inspector state
  splitView: getSplitFromUrl(),
  omnibarMode: "act",
  omnibarDueOffset: 0,
  omnibarRoom: "#general",
  inspectorDock: (() => { try { return localStorage.getItem("sc_inspector_dock") || "right"; } catch { return "right"; } })(),
  widgetSpans: loadWidgetSpans(),
  widgetOrder: Array.isArray(loadJsonStorage("sc_widget_order", null)) ? loadJsonStorage("sc_widget_order", []) : [],
  widgetCollapsed: loadJsonStorage("sc_widget_collapsed", {}),
  widgetHidden: loadJsonStorage("sc_widget_hidden", {}),
  launchpadSeedSample: null,
  historyAsOfSeq: null,
  historyAppFilter: "all",
  registersQuery: "",
  mcpSelectedTool: "",
  mcpLastOutput: "",
  shellOverride: getShellFromUrl(),
  urlInitialTab: getShellTabFromUrl(),
  shellTabs: loadJsonStorage("sc_shell_tabs", {}),
  shellReturnStack: [],
  crossFocus: {
    entityId: "",
    recordId: "",
    contactId: "",
    householdId: "",
    roomKey: "",
    projectId: "",
  },
  // Generic composable shell state (zero app names)
  workspaceMode: (() => { try { return localStorage.getItem("sc_workspace_mode") || "standard"; } catch { return "standard"; } })(),
  dockOpen: false,
  activeDockId: "",
  formSidePaneOpen: false,
  activeFormPaneId: "",
  activeInspector: null,
  chatFirstDeckBlock: "",
  workbenchLayout: "2-col",
  workbenchPanes: null,
  workbenchSplit: 58,
  mountedWorkspaces: loadMountedWorkspaces(),
  rawSchema: null,
  rawProjection: null,
  showAddExperiencesMenu: false,
  selectedSpaceTemplate: "social",
  schema: null,
  catalog: [],
  packs: [],
  installedAppIds: [],
  installedApps: [],
  accessMode: "open",
  tokens: [],
  accessAlerts: null,
  pendingApproval: false,
  pendingApprovalMessage: "",
  authError: null,
  lastCreatedTokenSecret: null,
  projection: null,
  events: [],
  presence: [],
  chain: null,
  liveDrafts: {},
  envelopes: [],
  cryptoIdentity: null,
  remoteCarets: new Map(),
  ws: null,
  wsStatus: "connecting",
  reconnectTimer: null,
  pingTimer: null,
  pendingDialogIntent: null,
  pendingCommentTarget: null,
};

// ---------- Per-Cell Session Token Helpers (never localStorage) ----------
function getCellToken(cellId = state.cellId) {
  try {
    return sessionStorage.getItem(`sc_token_${cellId}`) || "";
  } catch {
    return "";
  }
}

function setCellToken(token, cellId = state.cellId) {
  try {
    if (token && token.trim()) sessionStorage.setItem(`sc_token_${cellId}`, token.trim());
    else sessionStorage.removeItem(`sc_token_${cellId}`);
  } catch { /* ignore storage errors */ }
}

if (initialUrlToken || initialFragmentCred) {
  if (initialUrlToken) {
    setCellToken(initialUrlToken, initialCellId);
  } else if (initialFragmentCred?.token) {
    setCellToken(initialFragmentCred.token, initialCellId);
  }
  const cleanUrl = new URL(location.href);
  cleanUrl.searchParams.delete("token");
  if (cleanUrl.hash) {
    const hp = new URLSearchParams(cleanUrl.hash.replace(/^#/, ""));
    let changedHash = false;
    for (const k of ["token", "invite", "pair"]) {
      if (hp.has(k)) {
        hp.delete(k);
        changedHash = true;
      }
    }
    if (changedHash) {
      const nextHash = hp.toString();
      cleanUrl.hash = nextHash ? `#${nextHash}` : "";
    }
  }
  history.replaceState({ cellId: initialCellId, view: state.activeView }, "", cleanUrl);
}

for (const urlMountedSlug of state.mountedWorkspaces) {
  rememberWorkspace(urlMountedSlug);
}

function cellFetch(path, options = {}, targetCellId = state.cellId) {
  const headers = new Headers(options.headers || {});
  const token = getCellToken(targetCellId);
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  if (state.cryptoIdentity?.did && !headers.has("X-Device-Did")) {
    headers.set("X-Device-Did", state.cryptoIdentity.did);
  }
  if (!headers.has("X-Device-Platform") && typeof getClientDeviceHints === "function") {
    const hints = getClientDeviceHints();
    if (hints?.platformLabel) headers.set("X-Device-Platform", hints.platformLabel);
  }
  return fetch(path, { ...options, headers });
}

// ---------- Multi-Shard Workspace Mounting, Federation & Cross-Shard Snapshots ----------
const mountedCellStore = new Map();
const remoteCellSnapshotCache = new Map();
const SHARD_REF_FIELDS = [
  "householdId",
  "householdRef",
  "fromHouseholdId",
  "toHouseholdId",
  "contactId",
  "customerId",
  "vendorRef",
  "unitRef",
  "productId",
  "participantRef",
  "counterpartyRef",
  "fromContactRef",
  "toContactRef",
  "lenderRef",
  "borrowerRef",
  "circleRef",
  "friendCircleRef",
  "projectRef",
  "deploymentRef",
  "featureRef",
  "stewardRef",
  "listingRef",
  "offerListingId",
  "wantListingId",
  "clanRef",
  "commonsRef",
  "proposalId",
  "proposalRef",
  "voterRef",
  "targetRecordId",
];

function getActiveMountedWorkspaces() {
  const known = new Set(state.workspaces || []);
  return (state.mountedWorkspaces || []).filter((slug) => slug && slug !== state.cellId && known.has(slug));
}

function applyPrimaryCellSnapshot(nextSchema, nextProjection) {
  if (nextSchema !== undefined) state.rawSchema = nextSchema;
  if (nextProjection !== undefined) state.rawProjection = nextProjection;
  rebuildEffectiveState();
}

function isArchivedRecord(rec) {
  return rec?.data?.archived === true || rec?.data?.retracted === true;
}

/**
 * Archived/retracted records remain in the hash-chained log and in rawProjection; views read the
 * filtered projection unless "show archived" is on. Only buckets that contain archived records are cloned.
 */
function applyArchiveVisibility() {
  const proj = state.projection;
  const counts = {};
  if (!proj?.entities) {
    state.archivedCounts = counts;
    return;
  }
  let nextEntities = null;
  for (const [eid, bucket] of Object.entries(proj.entities)) {
    let hidden = 0;
    for (const rec of Object.values(bucket || {})) if (isArchivedRecord(rec)) hidden += 1;
    if (hidden === 0) continue;
    counts[eid] = hidden;
    if (state.showArchived) continue;
    if (!nextEntities) nextEntities = { ...proj.entities };
    const filtered = {};
    for (const [rid, rec] of Object.entries(bucket)) if (!isArchivedRecord(rec)) filtered[rid] = rec;
    nextEntities[eid] = filtered;
  }
  state.archivedCounts = counts;
  if (nextEntities) state.projection = { ...proj, entities: nextEntities };
}

function toggleShowArchived() {
  state.showArchived = !state.showArchived;
  rebuildEffectiveState();
  updateChrome();
  renderView();
}

function renderArchivedToggle(entityId) {
  const n = state.archivedCounts?.[entityId] || 0;
  if (n === 0) return "";
  return `<button type="button" class="btn btn-secondary btn-sm" data-toggle-archived="1" aria-pressed="${state.showArchived ? "true" : "false"}">${state.showArchived ? "Hide archived" : `Show archived (${n})`}</button>`;
}

function rebuildEffectiveState() {
  rebuildMergedState();
  applyArchiveVisibility();
}

function rebuildMergedState() {
  const rawSchema = state.rawSchema;
  const rawProj = state.rawProjection;
  if (!rawSchema || !rawProj) {
    state.schema = rawSchema;
    state.projection = rawProj;
    return;
  }
  const activeMounts = getActiveMountedWorkspaces();
  if (activeMounts.length === 0) {
    state.schema = rawSchema;
    state.projection = rawProj;
    return;
  }

  const mergedSchema = {
    ...rawSchema,
    apps: [...(rawSchema.apps || [])],
    entities: { ...(rawSchema.entities || {}) },
    registers: { ...(rawSchema.registers || {}) },
    intents: { ...(rawSchema.intents || {}) },
  };
  const seenAppIds = new Set(mergedSchema.apps.map((a) => a.id));

  const mergedEntities = {};
  for (const [eid, recMap] of Object.entries(rawProj.entities || {})) {
    mergedEntities[eid] = {};
    for (const [rid, rec] of Object.entries(recMap || {})) {
      mergedEntities[eid][rid] = { ...rec, _originCell: state.cellId, _originId: rid };
    }
  }
  const mergedRegisters = {};
  for (const [regId, rows] of Object.entries(rawProj.registers || {})) {
    mergedRegisters[regId] = (rows || []).map((r) => ({ ...r, _originCell: state.cellId }));
  }

  for (const slug of activeMounts) {
    const entry = mountedCellStore.get(slug);
    if (!entry?.projection || !entry?.schema) continue;
    const mSchema = entry.schema;
    const mProj = entry.projection;

    for (const app of mSchema.apps || []) {
      if (!seenAppIds.has(app.id)) {
        seenAppIds.add(app.id);
        mergedSchema.apps.push(app);
      }
    }
    for (const [eid, edef] of Object.entries(mSchema.entities || {})) {
      if (!mergedSchema.entities[eid]) mergedSchema.entities[eid] = edef;
    }
    for (const [regId, rdef] of Object.entries(mSchema.registers || {})) {
      if (!mergedSchema.registers[regId]) mergedSchema.registers[regId] = rdef;
    }
    for (const [iid, idef] of Object.entries(mSchema.intents || {})) {
      if (!mergedSchema.intents[iid]) mergedSchema.intents[iid] = idef;
    }

    const allRemoteIds = new Set();
    for (const recMap of Object.values(mProj.entities || {})) {
      for (const origId of Object.keys(recMap || {})) allRemoteIds.add(origId);
    }
    const ns = (id) => `@${slug}::${id}`;

    for (const [eid, recMap] of Object.entries(mProj.entities || {})) {
      if (!mergedEntities[eid]) mergedEntities[eid] = {};
      for (const [origId, rec] of Object.entries(recMap || {})) {
        const shardedId = ns(origId);
        const clonedData = { ...(rec.data || {}) };
        for (const rf of SHARD_REF_FIELDS) {
          const val = clonedData[rf];
          if (typeof val === "string" && val && !val.startsWith("@") && allRemoteIds.has(val)) {
            clonedData[rf] = ns(val);
          }
        }
        if (eid === "chat.message" && typeof clonedData.roomKey === "string" && clonedData.roomKey.startsWith("record:")) {
          const parts = clonedData.roomKey.split(":");
          if (parts.length >= 3 && !parts[2].startsWith("@")) {
            clonedData.roomKey = `record:${parts[1]}:${ns(parts.slice(2).join(":"))}`;
          }
        }
        mergedEntities[eid][shardedId] = {
          ...rec,
          id: shardedId,
          _originCell: slug,
          _originId: origId,
          data: clonedData,
        };
      }
    }

    for (const [regId, rows] of Object.entries(mProj.registers || {})) {
      if (!mergedRegisters[regId]) mergedRegisters[regId] = [];
      for (const row of rows || []) {
        const clonedValues = { ...(row.values || {}) };
        for (const aliasKey of ["householdAlias", "accountAlias", "peerAlias", "unitAlias", "participantAlias", "clanAlias", "projectAlias"]) {
          if (typeof clonedValues[aliasKey] === "string" && clonedValues[aliasKey]) {
            clonedValues[aliasKey] = `${clonedValues[aliasKey]} (@${slug})`;
          }
        }
        mergedRegisters[regId].push({
          ...row,
          groupKey: ns(row.groupKey),
          _originCell: slug,
          values: clonedValues,
        });
      }
    }
  }

  state.schema = mergedSchema;
  state.projection = {
    ...rawProj,
    entities: mergedEntities,
    registers: mergedRegisters,
  };
  if (mergedSchema.apps.length > (rawSchema.apps?.length || 0)) {
    syncAppUiModules();
  }
}

async function fetchMountedCellSnapshot(slug) {
  if (!slug || slug === state.cellId) return;
  try {
    const res = await cellFetch(`/api/cells/${encodeURIComponent(slug)}/state`, {}, slug);
    if (!res.ok) {
      const prev = mountedCellStore.get(slug) || {};
      mountedCellStore.set(slug, { ...prev, status: res.status === 401 || res.status === 403 ? "restricted" : "error" });
      return;
    }
    const data = await res.json();
    const prev = mountedCellStore.get(slug) || {};
    mountedCellStore.set(slug, {
      ...prev,
      status: "ready",
      schema: data.schema,
      projection: data.projection,
      events: data.events || [],
    });
    remoteCellSnapshotCache.set(slug, { status: "ready", schema: data.schema, projection: data.projection });
    rebuildEffectiveState();
    updateChrome();
    renderView();
  } catch { /* ignore transient offline errors */ }
}

function openMountedCellSocket(slug) {
  const existing = mountedCellStore.get(slug);
  if (existing?.ws && (existing.ws.readyState === WebSocket.OPEN || existing.ws.readyState === WebSocket.CONNECTING)) {
    return;
  }
  try {
    const proto = location.protocol === "https:" ? "wss:" : "ws:";
    const hints = getClientDeviceHints();
    const params = new URLSearchParams({
      alias: state.alias,
      color: state.userColor,
      view: "mounted",
      tabId: getOrCreateTabId(),
      platform: hints.platformLabel,
      form: hints.formFactor,
    });
    if (state.cryptoIdentity?.did) params.set("deviceId", state.cryptoIdentity.did);
    const tok = getCellToken(slug);
    if (tok) params.set("token", tok);
    const mws = new WebSocket(`${proto}//${location.host}/ws/cells/${encodeURIComponent(slug)}?${params}`);
    const cur = mountedCellStore.get(slug) || {};
    mountedCellStore.set(slug, { ...cur, ws: mws });
    mws.addEventListener("message", (ev) => {
      if (ev.data === "pong") return;
      let msg;
      try { msg = JSON.parse(ev.data); } catch { return; }
      if (msg.type === "cell:init" || msg.type === "cell:update" || msg.type === "cell:sync") {
        const entry = mountedCellStore.get(slug) || {};
        mountedCellStore.set(slug, {
          ...entry,
          status: "ready",
          schema: msg.schema || entry.schema,
          projection: msg.projection || entry.projection,
          events: msg.events || entry.events || [],
        });
        remoteCellSnapshotCache.set(slug, {
          status: "ready",
          schema: msg.schema || entry.schema,
          projection: msg.projection || entry.projection,
        });
        if (getActiveMountedWorkspaces().includes(slug)) {
          rebuildEffectiveState();
          updateChrome();
          renderView();
        }
      }
    });
    mws.addEventListener("close", () => {
      const entry = mountedCellStore.get(slug);
      if (entry?.ws === mws) entry.ws = null;
    });
  } catch { /* fallback to HTTP snapshot */ }
}

function syncMountedWorkspaces() {
  const active = getActiveMountedWorkspaces();
  const activeSet = new Set(active);
  for (const [slug, entry] of mountedCellStore.entries()) {
    if (!activeSet.has(slug) && entry?.ws) {
      try { entry.ws.close(); } catch { /* ignore */ }
      entry.ws = null;
    }
  }
  active.forEach((slug, idx) => {
    fetchMountedCellSnapshot(slug);
    if (idx < 4) openMountedCellSocket(slug);
  });
}

function toggleMountWorkspace(slug) {
  const norm = slugifyWorkspace(slug);
  if (!norm || norm === state.cellId) return;
  rememberWorkspace(norm);
  const set = new Set(state.mountedWorkspaces || []);
  const mountedNow = !set.has(norm);
  if (mountedNow) set.add(norm);
  else set.delete(norm);
  state.mountedWorkspaces = [...set];
  saveMountedWorkspaces(state.mountedWorkspaces);
  syncMountedWorkspaces();
  rebuildEffectiveState();
  syncUrlViewAndSplit(true);
  updateChrome();
  renderView();
  toast(mountedNow ? `Mounted @${norm} into unified views.` : `Unmounted @${norm}.`, "info");
}

function toggleMountAllWorkspaces() {
  const others = (state.workspaces || []).filter((s) => s !== state.cellId);
  if (others.length === 0) return;
  const active = getActiveMountedWorkspaces();
  if (active.length === others.length) {
    state.mountedWorkspaces = [];
    saveMountedWorkspaces([]);
    syncMountedWorkspaces();
    rebuildEffectiveState();
    syncUrlViewAndSplit(true);
    updateChrome();
    renderView();
    toast(`Scoped strictly to @${state.cellId}.`, "info");
  } else {
    state.mountedWorkspaces = [...others];
    saveMountedWorkspaces(state.mountedWorkspaces);
    syncMountedWorkspaces();
    rebuildEffectiveState();
    syncUrlViewAndSplit(true);
    updateChrome();
    renderView();
    toast(`Mounted ${others.length} sibling space${others.length === 1 ? "" : "s"} into unified views.`, "success");
  }
}

// ---------- App Stack & Cross-Space Introspection Helpers ----------
const CROSS_SPACE_EMBED_RE = /\[\[embed:@([a-z0-9][a-z0-9_-]{0,47})\/([a-z0-9_.-]+):([^\]]+)\]\]/gi;

function renderOriginCellPill(originCell) {
  const norm = slugifyWorkspace(originCell);
  if (!norm || norm === state.cellId) return "";
  return `<button type="button" class="shard-origin-pill mono" data-switch-workspace="${escapeHtml(norm)}" title="Live mounted from @${escapeHtml(norm)} — click to switch space">⊕ @${escapeHtml(norm)}</button>`;
}

function renderSurfaceShardSummary(records) {
  if (!Array.isArray(records) || records.length === 0) return "";
  const counts = new Map();
  let remoteTotal = 0;
  for (const r of records) {
    const origin = slugifyWorkspace(r?._originCell || "");
    if (!origin || origin === state.cellId) continue;
    remoteTotal += 1;
    counts.set(origin, (counts.get(origin) || 0) + 1);
  }
  if (remoteTotal === 0) return "";
  const parts = [...counts.entries()].map(([slug, n]) => `@${slug} (${n})`).join(", ");
  return `<span class="shard-origin-pill is-summary mono" title="Includes live records from mounted sibling spaces: ${escapeHtml(parts)}">⇄ +${remoteTotal} from ${escapeHtml(parts)}</span>`;
}

function getAppPrimaryTarget(appId, catalogEntry) {
  const eligibleShells = listEligibleShells();
  const ownedShell = eligibleShells.find((sh) => sh.appId === appId);
  if (ownedShell) {
    return { kind: "shell", shellId: ownedShell.id, label: ownedShell.label };
  }
  const entities = state.schema?.entities || {};
  const firstEnt = (catalogEntry?.entities || []).find((e) => entities[e.id] && !entities[e.id].navHidden)
    || (catalogEntry?.entities || []).find((e) => entities[e.id]);
  if (firstEnt) {
    return { kind: "nav", view: `entity:${firstEnt.id}`, label: firstEnt.pluralLabel || firstEnt.label };
  }
  if ((catalogEntry?.registers || []).length > 0) {
    return { kind: "nav", view: "registers", label: "Ledgers" };
  }
  return { kind: "nav", view: "overview", label: "Inbox" };
}

function classifyAppLayer(category) {
  if (category === "core" || category === "collab") return "core";
  if (category === "community" || category === "trade" || category === "business") return "domain";
  return "surface";
}

function collectAppStackSummary() {
  const rawSchema = state.rawSchema || state.schema || {};
  const catalogList = Array.isArray(state.catalog) ? state.catalog : [];
  const catalogById = new Map(catalogList.map((a) => [a.id, a]));
  const pinList = Array.isArray(state.installedApps) ? state.installedApps : [];
  const pinById = new Map(pinList.map((p) => [p.appId, p]));
  const rawAppIds =
    Array.isArray(state.installedAppIds) && state.installedAppIds.length > 0
      ? state.installedAppIds
      : (rawSchema.apps || []).map((a) => a.id);
  const installedIds = [...new Set(rawAppIds.filter(Boolean))];
  const localSet = new Set(installedIds);

  const schemaEntities = rawSchema.entities || {};
  const schemaRegisters = rawSchema.registers || {};
  const schemaShells = rawSchema.shells || {};

  const shellsByApp = new Map();
  for (const sh of Object.values(schemaShells)) {
    const arr = shellsByApp.get(sh.appId) || [];
    arr.push(sh.label || sh.id);
    shellsByApp.set(sh.appId, arr);
  }
  for (const sh of listEligibleShells()) {
    if (!sh.appId) continue;
    const arr = shellsByApp.get(sh.appId) || [];
    if (!arr.includes(sh.label || sh.id)) arr.push(sh.label || sh.id);
    shellsByApp.set(sh.appId, arr);
  }

  let viaExtensionCount = 0;
  for (const ent of Object.values(schemaEntities)) {
    for (const applied of ent.appliedTraits || []) {
      if (applied.viaExtension) viaExtensionCount += 1;
    }
  }

  const localApps = installedIds.map((id) => {
    const cat = catalogById.get(id) || null;
    const sApp = (rawSchema.apps || []).find((a) => a.id === id) || null;
    const pin = pinById.get(id) || null;
    const category = cat?.category || "addon";
    const layer = classifyAppLayer(category);
    const entities = cat?.entities || Object.values(schemaEntities).filter((e) => e.appId === id);
    const registers = cat?.registers || Object.values(schemaRegisters).filter((r) => r.appId === id);
    const intents = cat?.intents || [];
    const traits = cat?.traits || [];
    const traitExtensions = cat?.traitExtensions || [];
    const dependencies = cat?.dependencies || [];
    const dependents = getInstalledDependentApps(id);
    return {
      id,
      label: cat?.label || sApp?.label || id,
      version: pin?.pinnedVersion || sApp?.version || cat?.version || "0.1.0",
      catalogVersion: cat?.version || sApp?.version || "0.1.0",
      description: cat?.description || sApp?.description || "",
      category,
      layer,
      dependencies,
      dependents,
      entities,
      registers,
      intents,
      traits,
      traitExtensions,
      pin,
      shellLabels: shellsByApp.get(id) || [],
      target: getAppPrimaryTarget(id, cat),
    };
  });

  const layers = [
    { id: "core", label: "Core & Primitives", apps: localApps.filter((a) => a.layer === "core") },
    { id: "domain", label: "Domain Cores", apps: localApps.filter((a) => a.layer === "domain") },
    { id: "surface", label: "Verticals & Add-ons", apps: localApps.filter((a) => a.layer === "surface") },
  ];

  const mountedStacks = [];
  const extraMountedMap = new Map();
  for (const slug of getActiveMountedWorkspaces()) {
    const entry = mountedCellStore.get(slug);
    const apps = (entry?.schema?.apps || []).map((a) => {
      const isExtra = !localSet.has(a.id);
      if (isExtra && !extraMountedMap.has(a.id)) {
        extraMountedMap.set(a.id, { id: a.id, label: a.label || a.id, fromCell: slug });
      }
      return { id: a.id, label: a.label || a.id, version: a.version || "", isExtra };
    });
    mountedStacks.push({
      slug,
      status: entry?.status || "loading",
      apps,
      extraCount: apps.filter((a) => a.isExtra).length,
    });
  }

  return {
    installedIds,
    localApps,
    layers,
    mountedStacks,
    extraMountedApps: [...extraMountedMap.values()],
    totals: {
      apps: localApps.length,
      entities: Object.keys(schemaEntities).length,
      traits: Object.keys(rawSchema.traits || {}).length,
      traitExtensions: viaExtensionCount,
      registers: Object.keys(schemaRegisters).length,
      mcpTools: (rawSchema.mcpTools || []).length,
      shells: Object.keys(schemaShells).length,
    },
  };
}

function collectCrossSpaceSummary() {
  const activeMountSlugs = getActiveMountedWorkspaces();
  const activeMountSet = new Set(activeMountSlugs);
  const activeMounts = activeMountSlugs.map((slug) => {
    const entry = mountedCellStore.get(slug);
    const appList = entry?.schema?.apps || [];
    let recordCount = 0;
    for (const bucket of Object.values(entry?.projection?.entities || {})) {
      recordCount += Object.keys(bucket || {}).length;
    }
    let registerRowCount = 0;
    for (const rows of Object.values(entry?.projection?.registers || {})) {
      registerRowCount += Array.isArray(rows) ? rows.length : 0;
    }
    return {
      slug,
      status: entry?.status || "loading",
      appCount: appList.length,
      appLabels: appList.map((a) => a.label || a.id),
      appIds: appList.map((a) => a.id),
      recordCount,
      registerRowCount,
    };
  });

  const knownSet = new Set(state.workspaces || []);
  const unmountedSiblings = (state.workspaces || [])
    .filter((s) => s && s !== state.cellId && !activeMountSet.has(s))
    .map((slug) => {
      const cached = mountedCellStore.get(slug) || remoteCellSnapshotCache.get(slug) || null;
      const appList = cached?.schema?.apps || [];
      return {
        slug,
        status: cached?.status || "unmounted",
        appCount: appList.length,
        appLabels: appList.map((a) => a.label || a.id),
        appIds: appList.map((a) => a.id),
      };
    });

  const allEnvelopes = Array.isArray(state.envelopes) ? state.envelopes : [];
  const pendingInboundEnvelopes = allEnvelopes.filter(
    (env) => env.direction === "inbound" && env.status === "pending",
  );
  const outboundEnvelopes = allEnvelopes.filter((env) => env.direction === "outbound");

  const rawProj = state.rawProjection || state.projection || {};
  const rawSchema = state.rawSchema || state.schema || {};
  const CROSS_CELL_LINK_FIELDS = ["remoteCell", "hostCell", "guestCell", "targetCell", "sourceCell"];
  const linkedContacts = [];
  const linkedFieldSpaces = [];
  for (const [eid, bucket] of Object.entries(rawProj.entities || {})) {
    for (const rec of Object.values(bucket || {})) {
      const recData = rec?.data || {};
      if (eid === "core.contact") {
        const rawRemote = typeof recData.remoteCell === "string" ? recData.remoteCell.trim() : "";
        const slug = slugifyWorkspace(rawRemote);
        if (slug && slug !== state.cellId) {
          linkedContacts.push({
            id: rec.id,
            alias: String(recData.alias || rec.id),
            type: String(recData.type || "peer"),
            targetCell: slug,
            verifiedKey: Boolean(recData.signingPubKey),
          });
        }
        continue;
      }
      for (const field of CROSS_CELL_LINK_FIELDS) {
        const rawVal = typeof recData[field] === "string" ? recData[field].trim() : "";
        if (!rawVal) continue;
        const slug = slugifyWorkspace(rawVal);
        if (!slug || slug === state.cellId) continue;
        const label = String(recData.alias || recData.title || rec.id);
        linkedFieldSpaces.push({ slug, label, field });
      }
    }
  }

  const embedSeen = new Set();
  const crossSpaceEmbeds = [];
  const textFields = ["body", "notes", "details", "summary", "description"];
  for (const [eid, bucket] of Object.entries(rawProj.entities || {})) {
    const edef = rawSchema.entities?.[eid];
    for (const rec of Object.values(bucket || {})) {
      const fromTitle = String(rec?.data?.[edef?.titleField || "alias"] || rec?.id || eid);
      const chunks = [];
      for (const tf of textFields) {
        if (typeof rec?.data?.[tf] === "string" && rec.data[tf].includes("[[embed:@")) {
          chunks.push(rec.data[tf]);
        }
      }
      for (const cm of rec?.comments || []) {
        if (typeof cm?.body === "string" && cm.body.includes("[[embed:@")) {
          chunks.push(cm.body);
        }
      }
      for (const chunk of chunks) {
        CROSS_SPACE_EMBED_RE.lastIndex = 0;
        let m;
        while ((m = CROSS_SPACE_EMBED_RE.exec(chunk)) !== null) {
          const targetCell = slugifyWorkspace(m[1]);
          if (!targetCell || targetCell === state.cellId) continue;
          const targetEntityId = m[2];
          const targetRecordId = m[3];
          const key = `${targetCell}/${targetEntityId}:${targetRecordId}`;
          if (embedSeen.has(key)) continue;
          embedSeen.add(key);
          crossSpaceEmbeds.push({
            fromEntityId: eid,
            fromEntityLabel: edef?.label || eid,
            fromRecordId: rec.id,
            fromTitle,
            targetCell,
            targetEntityId,
            targetRecordId,
            token: `[[embed:@${targetCell}/${targetEntityId}:${targetRecordId}]]`,
          });
        }
      }
    }
  }

  const remoteMap = new Map();
  const ensureRemote = (slug) => {
    const norm = slugifyWorkspace(slug);
    if (!norm || norm === state.cellId) return null;
    if (!remoteMap.has(norm)) {
      const cached = mountedCellStore.get(norm) || remoteCellSnapshotCache.get(norm) || null;
      const apps = cached?.schema?.apps || [];
      remoteMap.set(norm, {
        slug: norm,
        isMounted: activeMountSet.has(norm),
        isKnownWorkspace: knownSet.has(norm),
        contactAliases: [],
        embedCount: 0,
        envelopeCount: 0,
        cachedStatus: cached?.status || "unknown",
        cachedAppCount: apps.length,
        cachedAppLabels: apps.map((a) => a.label || a.id),
      });
    }
    return remoteMap.get(norm);
  };

  for (const m of activeMounts) ensureRemote(m.slug);
  for (const c of linkedContacts) {
    const r = ensureRemote(c.targetCell);
    if (r && !r.contactAliases.includes(c.alias)) r.contactAliases.push(c.alias);
  }
  for (const lf of linkedFieldSpaces) {
    const r = ensureRemote(lf.slug);
    if (r && !r.contactAliases.includes(lf.label)) r.contactAliases.push(lf.label);
  }
  for (const em of crossSpaceEmbeds) {
    const r = ensureRemote(em.targetCell);
    if (r) r.embedCount += 1;
  }
  for (const env of allEnvelopes) {
    const otherSlug = env.direction === "outbound" ? env.toCell : env.fromCell;
    const r = ensureRemote(otherSlug);
    if (r) r.envelopeCount += 1;
  }

  let remoteRecordCount = 0;
  for (const bucket of Object.values(state.projection?.entities || {})) {
    for (const rec of Object.values(bucket || {})) {
      if (rec?._originCell && rec._originCell !== state.cellId) remoteRecordCount += 1;
    }
  }
  let remoteRegisterRowCount = 0;
  for (const rows of Object.values(state.projection?.registers || {})) {
    for (const row of rows || []) {
      if (row?._originCell && row._originCell !== state.cellId) remoteRegisterRowCount += 1;
    }
  }

  const linkedRemoteSpaces = [...remoteMap.values()].sort((a, b) => {
    if (a.isMounted !== b.isMounted) return a.isMounted ? -1 : 1;
    return a.slug.localeCompare(b.slug);
  });

  return {
    activeMounts,
    unmountedSiblings,
    allEnvelopes,
    pendingInboundEnvelopes,
    outboundEnvelopes,
    linkedContacts,
    crossSpaceEmbeds,
    linkedRemoteSpaces,
    remoteRecordCount,
    remoteRegisterRowCount,
    signalCount: activeMounts.length + pendingInboundEnvelopes.length,
    totalLinks: linkedRemoteSpaces.length,
  };
}

async function ensureRemoteCellSnapshot(targetCell) {
  const norm = slugifyWorkspace(targetCell);
  if (!norm) return null;
  if (norm === state.cellId && state.rawProjection) {
    return { status: "ready", schema: state.rawSchema, projection: state.rawProjection };
  }
  const mounted = mountedCellStore.get(norm);
  if (mounted?.projection) return mounted;
  const cached = remoteCellSnapshotCache.get(norm);
  if (cached) return cached;
  remoteCellSnapshotCache.set(norm, { status: "loading" });
  try {
    const res = await cellFetch(`/api/cells/${encodeURIComponent(norm)}/state`, {}, norm);
    if (res.status === 401 || res.status === 403) {
      const restricted = { status: "restricted" };
      remoteCellSnapshotCache.set(norm, restricted);
      document.querySelectorAll(`sc-record-embed[cell="${CSS.escape(norm)}"]`).forEach((el) => el.render?.());
      return restricted;
    }
    if (!res.ok) {
      const failed = { status: "unavailable" };
      remoteCellSnapshotCache.set(norm, failed);
      document.querySelectorAll(`sc-record-embed[cell="${CSS.escape(norm)}"]`).forEach((el) => el.render?.());
      return failed;
    }
    const data = await res.json();
    const ready = {
      status: "ready",
      schema: data.schema,
      projection: data.projection,
      chain: data.chain,
      catalog: data.catalog,
      eventCount: data.events?.length ?? 0,
      installedAppIds: data.installedAppIds,
      presence: data.presence,
    };
    remoteCellSnapshotCache.set(norm, ready);
    document.querySelectorAll(`sc-record-embed[cell="${CSS.escape(norm)}"]`).forEach((el) => el.render?.());
    return ready;
  } catch {
    const offline = { status: "unavailable" };
    remoteCellSnapshotCache.set(norm, offline);
    return offline;
  }
}

async function sendRecordEnvelopeToSpace(entityId, recordId, targetCellId) {
  const dest = slugifyWorkspace(targetCellId);
  if (!dest) return;
  const parsed = parseShardedId(String(recordId || ""));
  const originCell = parsed?.cellId || state.cellId;
  const rawId = parsed ? parsed.rawId : String(recordId || "");
  const def = state.schema?.entities?.[entityId];
  const rec = state.projection?.entities?.[entityId]?.[recordId];
  const title = String(rec?.data?.[def?.titleField || "alias"] || rawId);
  const embedTok = `[[embed:@${originCell}/${entityId}:${rawId}]]`;

  const snap = await ensureRemoteCellSnapshot(dest);
  const destIntents = snap?.schema?.intents || {};
  let intentId = "";
  let payload = {};
  if (destIntents["chat.sendMessage"]) {
    intentId = "chat.sendMessage";
    payload = {
      roomKey: "#general",
      roomLabel: "#general",
      scopeKind: "workspace",
      kind: "message",
      body: `Shared ${def?.label || entityId} ${title} from @${originCell}\n${embedTok}`,
    };
  } else if (destIntents["collab.createNote"]) {
    intentId = "collab.createNote";
    payload = {
      alias: `#shared-${rawId.slice(0, 18)}`,
      content: `Shared from @${originCell}: ${title}\n\n${embedTok}`,
    };
  } else {
    const builders = Array.from(shareEnvelopeRegistry.values()).sort((a, b) => a.order - b.order);
    let matched = null;
    for (const builder of builders) {
      try {
        const res = builder.build({ destIntents, originCell, entityId, rawId, title, embedTok, def });
        if (res?.intentId) {
          matched = res;
          break;
        }
      } catch { /* isolate envelope builder errors */ }
    }
    if (matched) {
      intentId = matched.intentId;
      payload = matched.payload || {};
    } else {
      await navigator.clipboard?.writeText(embedTok);
      toast(`Copied ${embedTok} — set up @${dest} first to post envelopes.`, "info");
      return;
    }
  }

  const res = await cellFetch(
    `/api/cells/${encodeURIComponent(dest)}/intents`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        intentId,
        payload,
        actor: { id: state.sessionId ? `session:${state.sessionId}` : undefined, alias: state.alias },
      }),
    },
    dest,
  );
  const json = await res.json();
  if (!res.ok || !json.ok) throw new Error(json.error || `Could not send envelope to @${dest}.`);
  if (getActiveMountedWorkspaces().includes(dest)) {
    await fetchMountedCellSnapshot(dest);
  }
  toast(`Sent live @${originCell} card to @${dest}!`, "success");
}

function darkenHex(hex, factor = 0.84) {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return hex;
  const r = Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(1, 3), 16) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(3, 5), 16) * factor)));
  const b = Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(5, 7), 16) * factor)));
  return `#${[r, g, b].map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

function applyCellUiConfig() {
  const cfg = state.projection?.uiConfig || {};
  const brandEl = document.querySelector(".brand-title");
  if (brandEl) {
    // The workspace pill already names the space; only show a brand label that adds information.
    const label = String(cfg.brandLabel || "").trim();
    const duplicatesSpace = label.replace(/^@/, "").toLowerCase() === String(state.cellId || "").toLowerCase();
    brandEl.textContent = duplicatesSpace ? "" : label;
  }
  if (cfg.accentColor && /^#[0-9a-fA-F]{6}$/.test(cfg.accentColor)) {
    document.documentElement.style.setProperty("--brand", cfg.accentColor);
    document.documentElement.style.setProperty("--brand-hover", darkenHex(cfg.accentColor));
    document.documentElement.style.setProperty("--accent", cfg.accentColor);
  } else {
    document.documentElement.style.removeProperty("--brand");
    document.documentElement.style.removeProperty("--brand-hover");
    document.documentElement.style.removeProperty("--accent");
  }
  if (cfg.density === "compact" || cfg.density === "comfortable") {
    document.documentElement.dataset.density = cfg.density;
  } else {
    delete document.documentElement.dataset.density;
  }
  if (!state.appliedInitialDefaultView && !new URLSearchParams(location.search).get("view") && state.schema) {
    state.appliedInitialDefaultView = true;
    if ((state.schema.apps?.length ?? 0) > 0) {
      state.activeView = cfg.defaultView && isValidView(cfg.defaultView) ? cfg.defaultView : "overview";
    } else {
      state.activeView = "apps";
    }
  }
  if (
    cfg.workspaceMode &&
    !localStorage.getItem("sc_workspace_mode") &&
    ["standard", "chat-first", "workbench"].includes(cfg.workspaceMode)
  ) {
    state.workspaceMode = cfg.workspaceMode;
  }
  if (cfg.workbenchLayout && ["2-col", "3-col", "grid"].includes(cfg.workbenchLayout)) {
    state.workbenchLayout = cfg.workbenchLayout;
  }
  if (Array.isArray(cfg.workbenchPanes) && cfg.workbenchPanes.length > 0 && !state.workbenchPanes) {
    state.workbenchPanes = [...cfg.workbenchPanes];
  }
  if (typeof cfg.workbenchSplit === "number" && cfg.workbenchSplit >= 20 && cfg.workbenchSplit <= 80) {
    state.workbenchSplit = cfg.workbenchSplit;
  }
}

// ---------- Layer 7 Composable Extension, Surface & Middleware Registry ----------
const customSlotRegistry = new Map();
const traitWidgetRegistry = new Map();
const dockRegistry = new Map();
const formPaneRegistry = new Map();
const inboxProviderRegistry = new Map();
const blockRendererRegistry = new Map();
const viewWrapperRegistry = new Map();
const topbarWidgetRegistry = new Map();
const recordSectionRegistry = new Map();
const shellTopicRegistry = new Map();
const boardLaneHandlerRegistry = new Map();
const overviewQuickBarRegistry = new Map();
const shareEnvelopeRegistry = new Map();
const signalListenerRegistry = new Map();
const formHelperRegistry = new Map();
const viewOverrideRegistry = new Map();
const entityColumnRegistry = new Map();
const recordActionRegistry = new Map();
const appSurfaceRegistry = new Map();
const inspectorRendererRegistry = new Map();
const canvasWidgetRegistry = new Map();
const shellRegistry = new Map();

const stageSlotRegistry = new Map();
const siteSectionRegistry = new Map();
const discussionProviderRegistry = new Map();
const composerChannelRegistry = new Map();
const activityProviderRegistry = new Map();
const siteCardDecoratorRegistry = new Map();
const siteArticleSourceRegistry = new Map();
const siteActionDefaultRegistry = new Map();

function makeMapDisposer(map, key, entry) {
  let done = false;
  return () => {
    if (done) return;
    done = true;
    if (map.get(key) === entry) map.delete(key);
  };
}

function registerStageSlot(id, spec) {
  const key = String(id || "").trim();
  if (!key || !spec || typeof spec.render !== "function") return () => {};
  const entry = {
    id: key,
    render: spec.render,
    mount: typeof spec.mount === "function" ? spec.mount : null,
  };
  stageSlotRegistry.set(key, entry);
  return makeMapDisposer(stageSlotRegistry, key, entry);
}

function registerSiteSection(id, spec) {
  const key = String(id || "").trim();
  if (!key || !spec || typeof spec.render !== "function") return () => {};
  const entry = {
    id: key,
    fullBleed: Boolean(spec.fullBleed),
    render: spec.render,
    mount: typeof spec.mount === "function" ? spec.mount : null,
  };
  siteSectionRegistry.set(key, entry);
  return makeMapDisposer(siteSectionRegistry, key, entry);
}

function getSiteSection(id) {
  const key = String(id || "").trim();
  return key ? siteSectionRegistry.get(key) || null : null;
}

function registerShell(id, spec) {
  const key = String(id || "").trim().toLowerCase();
  if (!/^[a-z0-9_-]{1,32}$/.test(key) || !spec || typeof spec.render !== "function") return () => {};
  const entry = {
    id: key,
    appId: String(spec.appId || key),
    label: String(spec.label || key),
    tagline: String(spec.tagline || ""),
    priority: Number(spec.priority ?? 50),
    accent: String(spec.accent || "#4f46e5"),
    accentDark: String(spec.accentDark || spec.accent || "#818cf8"),
    claimedEntities: Array.isArray(spec.claimedEntities) ? [...spec.claimedEntities] : [],
    appliesTo: typeof spec.appliesTo === "function" ? spec.appliesTo : () => true,
    topbarTabs: typeof spec.topbarTabs === "function" ? spec.topbarTabs : null,
    renderTopbarNav: typeof spec.renderTopbarNav === "function" ? spec.renderTopbarNav : null,
    render: spec.render,
    mount: typeof spec.mount === "function" ? spec.mount : null,
  };
  shellRegistry.set(key, entry);
  return makeMapDisposer(shellRegistry, key, entry);
}

function computeDeclarativeMetric(st, ctx, spec) {
  if (!spec) return 0;
  if (spec.source === "inboxCount") {
    return Number(ctx?.inbox?.actionCount || 0);
  }
  if (spec.source === "entityCount" && spec.entityId) {
    let recs = Object.values(st.projection?.entities?.[spec.entityId] || {}).filter(
      (r) => r.data?.archived !== true,
    );
    if (spec.filterField && spec.filterValue !== undefined) {
      recs = recs.filter(
        (r) => String(r.data?.[spec.filterField] ?? "") === String(spec.filterValue),
      );
    }
    if (spec.filterField && Array.isArray(spec.filterNotValues) && spec.filterNotValues.length > 0) {
      const blocked = new Set(spec.filterNotValues.map(String));
      recs = recs.filter((r) => !blocked.has(String(r.data?.[spec.filterField] ?? "")));
    }
    return recs.length;
  }
  if (spec.source === "presenceCount") {
    return Array.isArray(st.presence) ? st.presence.length : 0;
  }
  if (spec.source === "registerCount" && spec.registerId) {
    return (st.projection?.registers?.[spec.registerId] || []).length;
  }
  if (spec.source === "registerSum" && spec.registerId && spec.column) {
    return (st.projection?.registers?.[spec.registerId] || []).reduce(
      (sum, row) => sum + Number(row.values?.[spec.column] || 0),
      0,
    );
  }
  return 0;
}

function renderDeclarativeKpisHtml(st, ctx, kpis) {
  if (!Array.isArray(kpis) || kpis.length === 0) return "";
  const cards = kpis
    .map((kpi) => {
      if (kpi.entityId && !st.schema?.entities?.[kpi.entityId]) return "";
      if (kpi.registerId && !st.schema?.registers?.[kpi.registerId]) return "";
      const val = computeDeclarativeMetric(st, ctx, kpi);
      const formatted = kpi.format === "currency" ? formatCurrency(val) : formatNumber(val);
      let color = "var(--text)";
      if (val < 0 && kpi.toneWhenNegative === "danger") color = "var(--danger, #dc2626)";
      else if (val < 0 && kpi.toneWhenNegative === "warn") color = "var(--warn, #d97706)";
      else if (val > 0 && kpi.toneWhenPositive === "ok") color = "var(--success, #15803d)";
      else if (val > 0 && kpi.toneWhenPositive === "warn") color = "var(--warn, #d97706)";
      else if (val > 0 && kpi.toneWhenPositive === "danger") color = "var(--danger, #dc2626)";
      const tag = kpi.targetTab ? "button" : "div";
      const attrs = kpi.targetTab
        ? `type="button" class="ops-kpi-card" data-shell-tab="${escapeHtml(kpi.targetTab)}"`
        : `class="ops-kpi-card"`;
      return `
        <${tag} ${attrs}>
          <span class="ops-kpi-label">${escapeHtml(kpi.label)}</span>
          <span class="ops-kpi-val" style="color:${color}">${escapeHtml(formatted)}</span>
          ${kpi.subtitle ? `<span class="activity-meta">${escapeHtml(kpi.subtitle)}</span>` : ""}
        </${tag}>`;
    })
    .filter(Boolean)
    .join("");
  return cards ? `<div class="ops-kpi-grid" style="margin-block-end:0.95rem">${cards}</div>` : "";
}

function isGuestAlias(raw) {
  const canon = normalizeAlias(raw, "");
  return !canon || canon === "@guest" || canon === "@visitor" || /^@peer-\d+$/i.test(canon);
}

function parseInviteOrTokenInput(raw) {
  const trimmed = String(raw || "").trim();
  const out = { token: "", cellId: "", invite: "", peer: "", project: "", tab: "" };
  if (!trimmed) return out;
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith("/")) {
    try {
      const parsedUrl = new URL(trimmed, location.origin);
      const hp = new URLSearchParams(parsedUrl.hash.replace(/^#/, ""));
      out.token = (hp.get("token") || hp.get("invite") || hp.get("pair") || parsedUrl.searchParams.get("token") || "").trim();
      out.invite = (parsedUrl.searchParams.get("invite") || "").trim();
      out.peer = (parsedUrl.searchParams.get("peer") || "").trim();
      out.project = (parsedUrl.searchParams.get("project") || "").trim();
      out.tab = (parsedUrl.searchParams.get("tab") || "").trim();
      const siteMatch = parsedUrl.pathname.match(/^\/s\/([a-z0-9][a-z0-9_-]{0,47})(?:\/|$)/i);
      const cellParam = (parsedUrl.searchParams.get("cell") || "").trim();
      out.cellId = (siteMatch ? siteMatch[1] : cellParam).toLowerCase();
      return out;
    } catch {
      out.token = trimmed;
      return out;
    }
  }
  out.token = trimmed;
  return out;
}

function makeDefaultEndpointAlias(handle, hints) {
  const base = normalizeAlias(handle, "@peer").replace(/^@/, "").slice(0, 14) || "peer";
  const label = String(hints?.platformLabel || hints?.formFactor || "browser")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 14) || "web";
  return normalizeAlias(`@${base}-${label}`);
}

async function registerCurrentDeviceForHandle(handle, opts = {}) {
  if (!state.schema?.intents?.["devices.registerDevice"]) return null;
  const cleaned = normalizeAlias(handle, "");
  if (!cleaned || isGuestAlias(cleaned)) return null;
  const cryptoId = await ensureCryptoIdentity();
  if (!cryptoId?.did) return null;
  const endpoints = Object.values(state.projection?.entities?.["devices.endpoint"] || {});
  const mine = endpoints.filter((ep) => normalizeAlias(ep.data?.ownerAlias || "", "") === cleaned);
  const existing = mine.find((ep) => String(ep.data?.deviceDid || "") === cryptoId.did);
  const hasOtherTrusted = mine.some(
    (ep) =>
      String(ep.data?.deviceDid || "") !== cryptoId.did &&
      ep.data?.trustStatus === "trusted" &&
      Boolean(ep.data?.signingPubKey),
  );
  const hints = getClientDeviceHints();
  const savedPasskey = opts.passkeyCredId || (() => {
    try { return localStorage.getItem("sc_passkey_cred") || ""; } catch { return ""; }
  })();
  const authMethod = savedPasskey ? "passkey" : "webcrypto";
  const trustStatus = opts.trustStatus || (existing ? String(existing.data?.trustStatus || "trusted") : hasOtherTrusted ? "pending" : "trusted");
  if (existing && !opts.forceUpdate) return { endpoint: existing, trustStatus, reused: true };
  const alias = existing?.data?.alias || makeDefaultEndpointAlias(cleaned, hints);
  const res = await dispatchIntent("devices.registerDevice", {
    alias,
    ownerAlias: cleaned,
    deviceDid: cryptoId.did,
    signingPubKey: cryptoId.pubKeyToken,
    ...(cryptoId.encPubKeyToken ? { encryptionPubKey: cryptoId.encPubKeyToken } : {}),
    platformLabel: hints.platformLabel,
    formFactor: hints.formFactor,
    trustStatus,
    authMethod,
    ...(savedPasskey ? { passkeyCredId: savedPasskey } : {}),
  });
  return { endpoint: res?.event, trustStatus, reused: false };
}

function evaluateOnboardingMilestone(st, milestone) {
  if (!milestone) return false;
  const minCount = Number.isFinite(milestone.minCount) ? Math.max(1, milestone.minCount) : 1;
  if (milestone.source === "handleClaimed") {
    return !isGuestAlias(st?.alias);
  }
  if (milestone.source === "deviceRegistered") {
    const myDid = st?.cryptoIdentity?.did || "";
    if (!myDid) return false;
    const endpoints = Object.values(st?.projection?.entities?.["devices.endpoint"] || {});
    return endpoints.some(
      (ep) =>
        ep?.data?.archived !== true &&
        ep?.data?.trustStatus !== "revoked" &&
        String(ep?.data?.deviceDid || "") === myDid,
    );
  }
  if (milestone.source === "entityCount" && milestone.entityId) {
    const bucket = st?.projection?.entities?.[milestone.entityId] || {};
    let count = 0;
    for (const rec of Object.values(bucket)) {
      if (rec?.data?.archived === true) continue;
      if (milestone.filterField && milestone.filterValue !== undefined) {
        if (String(rec?.data?.[milestone.filterField] ?? "") !== String(milestone.filterValue)) continue;
      }
      count += 1;
    }
    return count >= minCount;
  }
  if (milestone.source === "registerCount" && milestone.registerId) {
    const rows = st?.projection?.registers?.[milestone.registerId] || [];
    return rows.length >= minCount;
  }
  return false;
}

function getOnboardingDismissKey(shellId) {
  return `sc_onboard_dismiss_${state.cellId}_${shellId}`;
}

function renderDeclarativeOnboardingHtml(st, def) {
  const milestones = def?.onboarding?.milestones;
  if (!Array.isArray(milestones) || milestones.length === 0) return "";
  try {
    if (localStorage.getItem(getOnboardingDismissKey(def.id)) === "1") return "";
  } catch { /* ignore */ }
  const evaluated = milestones.map((m) => ({
    def: m,
    done: evaluateOnboardingMilestone(st, m),
  }));
  const doneCount = evaluated.filter((x) => x.done).length;
  if (doneCount >= evaluated.length) return "";
  const headline = def.onboarding.headline || `Quick start: ${def.label}`;
  return `
    <section class="sc-onboard-strip" data-onboard-shell="${escapeHtml(def.id)}" aria-label="${escapeHtml(headline)}">
      <div class="sc-onboard-head">
        <h2 class="sc-onboard-title">${escapeHtml(headline)} <span class="badge">${doneCount}/${evaluated.length}</span></h2>
        <button type="button" class="link-btn" data-onboard-dismiss="${escapeHtml(def.id)}">Dismiss</button>
      </div>
      <div class="sc-onboard-list">
        ${evaluated
          .map(({ def: m, done }) => {
            if (done) {
              return `<button type="button" class="sc-onboard-item is-done" disabled aria-label="${escapeHtml(m.label)} (completed)">✓ ${escapeHtml(m.label)}</button>`;
            }
            const titleAttr = m.hint ? ` title="${escapeHtml(m.hint)}"` : "";
            if (m.action === "join") {
              return `<button type="button" class="sc-onboard-item" data-onboard-action="join"${titleAttr}>○ ${escapeHtml(m.label)}</button>`;
            }
            if (m.action === "share-site") {
              return `<button type="button" class="sc-onboard-item" data-onboard-action="share-site"${titleAttr}>○ ${escapeHtml(m.label)}</button>`;
            }
            if (m.intentId && st?.schema?.intents?.[m.intentId]) {
              return `<button type="button" class="sc-onboard-item" data-intent="${escapeHtml(m.intentId)}"${m.prefill ? ` data-prefill="${escapeHtml(JSON.stringify(m.prefill))}"` : ""}${titleAttr}>○ ${escapeHtml(m.label)}</button>`;
            }
            if (m.targetTab) {
              return `<button type="button" class="sc-onboard-item" data-shell-tab="${escapeHtml(m.targetTab)}"${titleAttr}>○ ${escapeHtml(m.label)}</button>`;
            }
            return `<span class="sc-onboard-item is-done">○ ${escapeHtml(m.label)}</span>`;
          })
          .join("")}
      </div>
    </section>`;
}

function loadSavedHandles() {
  try {
    const raw = JSON.parse(localStorage.getItem("sc_saved_handles") || "[]");
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((x) => x && typeof x.alias === "string" && !isGuestAlias(x.alias))
      .map((x) => ({
        alias: normalizeAlias(x.alias, ""),
        passkeyCredId: typeof x.passkeyCredId === "string" ? x.passkeyCredId.trim() : "",
        lastUsedAt: typeof x.lastUsedAt === "string" ? x.lastUsedAt : "",
      }))
      .filter((x) => Boolean(x.alias));
  } catch {
    return [];
  }
}

function rememberSavedHandle(rawHandle, passkeyCredId = "") {
  const canon = normalizeAlias(rawHandle, "");
  if (!canon || isGuestAlias(canon)) return;
  try {
    const existing = loadSavedHandles();
    const prev = existing.find((x) => x.alias === canon);
    const nextEntry = {
      alias: canon,
      passkeyCredId: passkeyCredId || prev?.passkeyCredId || "",
      lastUsedAt: new Date().toISOString(),
    };
    const merged = [nextEntry, ...existing.filter((x) => x.alias !== canon)].slice(0, 8);
    localStorage.setItem("sc_saved_handles", JSON.stringify(merged));
  } catch { /* ignore */ }
}

function inspectHandleStatus(rawHandle) {
  const canon = normalizeAlias(rawHandle, "");
  if (!canon || isGuestAlias(canon)) {
    return { canon, kind: "guest", message: "" };
  }
  const myDid = state.cryptoIdentity?.did || "";
  const myKey = state.cryptoIdentity?.pubKeyToken || "";
  const endpoints = Object.values(state.projection?.entities?.["devices.endpoint"] || {}).filter(
    (ep) => ep?.data?.archived !== true && normalizeAlias(ep?.data?.ownerAlias || "", "") === canon,
  );
  const thisEndpoint = myDid ? endpoints.find((ep) => String(ep?.data?.deviceDid || "") === myDid) : null;
  if (thisEndpoint) {
    const st = String(thisEndpoint.data?.trustStatus || "trusted");
    if (st === "trusted") {
      return { canon, kind: "owned-this-device", message: `${canon} is trusted on this device.` };
    }
    if (st === "pending") {
      return { canon, kind: "claimed-other-device", message: `${canon} is pending approval on this device.` };
    }
    return { canon, kind: "claimed-other-device", message: `${canon} is revoked on this device.` };
  }
  const otherTrusted = endpoints.some((ep) => ep?.data?.trustStatus === "trusted" && Boolean(ep?.data?.signingPubKey));
  if (otherTrusted) {
    return {
      canon,
      kind: "claimed-other-device",
      message: `${canon} is linked to another device — continuing will request pairing.`,
    };
  }
  const contact = findContactByHandle(canon);
  if (contact) {
    const pinned = String(contact.data?.signingPubKey || "").trim();
    if (pinned && myKey && pinned === myKey) {
      return { canon, kind: "owned-this-device", message: `${canon} is already bound to this browser key.` };
    }
    if (pinned && pinned !== myKey) {
      return {
        canon,
        kind: "claimed-other-device",
        message: `${canon} is already pinned to another device key — switch to This Device & Pairing if it's yours.`,
      };
    }
    return { canon, kind: "known-unkeyed", message: `${canon} is in this Space's directory — continue to use it on this device.` };
  }
  return { canon, kind: "available", message: `${canon} is available to claim in @${state.cellId}.` };
}

function updateHandleLiveStatus() {
  const input = document.getElementById("alias-input");
  const statusEl = document.getElementById("alias-live-status");
  const submitBtn = document.getElementById("alias-submit-btn");
  if (!input || !statusEl) return;
  const info = inspectHandleStatus(input.value);
  if (info.kind === "guest") {
    statusEl.hidden = true;
    statusEl.textContent = "";
    statusEl.className = "sc-handle-status";
    if (submitBtn) submitBtn.textContent = "Continue";
    return;
  }
  statusEl.hidden = false;
  statusEl.textContent = info.message;
  statusEl.className = `sc-handle-status${info.kind === "available" || info.kind === "owned-this-device" ? " is-ok" : info.kind === "claimed-other-device" ? " is-warn" : ""}`;
  if (submitBtn) {
    submitBtn.textContent =
      info.kind === "available"
        ? "Claim Handle"
        : info.kind === "claimed-other-device"
          ? "Request Pairing"
          : "Continue";
  }
}

function renderSavedHandlesStrip() {
  const wrap = document.getElementById("alias-saved-handles-wrap");
  const list = document.getElementById("alias-saved-handles");
  if (!wrap || !list) return;
  const saved = loadSavedHandles();
  if (saved.length === 0) {
    wrap.hidden = true;
    list.innerHTML = "";
    return;
  }
  const activeCanon = normalizeAlias(state.alias, "");
  wrap.hidden = false;
  list.innerHTML = saved
    .map((entry) => {
      const isCurrent = entry.alias === activeCanon;
      return `<button type="button" class="sc-saved-handle-chip mono" data-saved-handle="${escapeHtml(entry.alias)}"${isCurrent ? ' aria-current="true"' : ""}>${entry.passkeyCredId ? "🔑 " : ""}${escapeHtml(entry.alias)}</button>`;
    })
    .join("");
  list.querySelectorAll("[data-saved-handle]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const chosen = normalizeAlias(btn.dataset.savedHandle || "", "");
      if (!chosen) return;
      state.alias = chosen;
      rememberSavedHandle(chosen);
      try { localStorage.setItem("sc_user_alias", chosen); } catch { /* ignore */ }
      sendWs({ type: "presence:set", alias: chosen });
      const input = document.getElementById("alias-input");
      if (input) input.value = chosen;
      updateChrome();
      renderView();
      renderSavedHandlesStrip();
      updateHandleLiveStatus();
      renderJoinDevicesPanel();
      toast(`Switched to ${chosen}.`, "success");
    });
  });
}

function renderJoinDevicesPanel() {
  const container = document.getElementById("join-device-summary");
  if (!container) return;
  const hints = getClientDeviceHints();
  const myDid = state.cryptoIdentity?.did || "";
  const shortDid = myDid ? `${myDid.slice(0, 20)}…` : "unavailable";
  let passkeyCred = "";
  try { passkeyCred = localStorage.getItem("sc_passkey_cred") || ""; } catch { passkeyCred = ""; }
  const hasDevices = Boolean(state.schema?.intents?.["devices.registerDevice"]);
  const canInstall = Boolean(state.schema?.intents?.["kernel.installApp"]);
  const activeHandle = normalizeAlias(state.alias, "");
  const isGuest = isGuestAlias(activeHandle);

  const passkeyBadge = passkeyCred
    ? `<span class="badge badge-ok">Passkey ready</span>`
    : `<span class="badge">Local key</span>`;

  if (!hasDevices) {
    container.innerHTML = `
      <div class="sc-device-row">
        <div class="sc-device-row-main">
          <strong>This browser · ${escapeHtml(hints.platformLabel)}</strong>
          <span class="sc-device-row-meta mono">${escapeHtml(hints.formFactor)} · ${escapeHtml(shortDid)}</span>
        </div>
        ${passkeyBadge}
      </div>
      <div class="sc-device-row" style="flex-direction:column;align-items:flex-start">
        <div class="sc-device-row-main">
          <strong>Multi-device security isn't enabled in @${escapeHtml(state.cellId)} yet</strong>
          <span class="sc-device-row-meta">Enable the Device Manager app to bind trusted endpoints, approve phones, and revoke lost browsers.</span>
        </div>
        ${
          canInstall
            ? `<button type="button" class="btn btn-primary btn-sm" data-join-enable-devices>Enable Multi-Device Security in @${escapeHtml(state.cellId)}</button>`
            : `<span class="sc-device-row-meta">Ask a Space admin to enable <code>devices</code>.</span>`
        }
      </div>`;
    container.querySelector("[data-join-enable-devices]")?.addEventListener("click", async (ev) => {
      const btn = ev.currentTarget;
      btn.disabled = true;
      btn.textContent = "Enabling…";
      try {
        await dispatchIntent("kernel.installApp", { appId: "devices", autoInstallDeps: true });
        await syncAppUiModules();
        updateChrome();
        renderJoinDevicesPanel();
        const pairForm = document.getElementById("join-pair-form");
        if (pairForm) pairForm.hidden = false;
        const devRow = document.getElementById("alias-register-device-row");
        if (devRow) devRow.hidden = false;
        toast("Multi-Device Security enabled.", "success");
      } catch (err) {
        btn.disabled = false;
        btn.textContent = `Enable Multi-Device Security in @${state.cellId}`;
        toast(err?.message || "Could not enable Device Manager.", "error");
      }
    });
    return;
  }

  const endpoints = Object.values(state.projection?.entities?.["devices.endpoint"] || {}).filter(
    (ep) => ep?.data?.archived !== true && !isGuest && normalizeAlias(ep?.data?.ownerAlias || "", "") === activeHandle,
  );
  const thisEndpoint = myDid ? endpoints.find((ep) => String(ep?.data?.deviceDid || "") === myDid) : null;
  const thisStatus = thisEndpoint ? String(thisEndpoint.data?.trustStatus || "trusted") : "unregistered";
  const statusBadge =
    thisStatus === "trusted"
      ? `<span class="badge badge-ok">Trusted</span>`
      : thisStatus === "pending"
        ? `<span class="badge badge-warn">Pending approval</span>`
        : thisStatus === "revoked"
          ? `<span class="badge badge-danger">Revoked</span>`
          : `<span class="badge">Not registered</span>`;

  const endpointsListHtml = endpoints
    .map((ep) => {
      const isThis = Boolean(myDid && String(ep.data?.deviceDid || "") === myDid);
      const st = String(ep.data?.trustStatus || "trusted");
      const badge =
        st === "trusted"
          ? `<span class="badge badge-ok">Trusted</span>`
          : st === "pending"
            ? `<span class="badge badge-warn">Pending</span>`
            : `<span class="badge badge-danger">Revoked</span>`;
      return `<div class="sc-device-row">
        <div class="sc-device-row-main">
          <strong class="mono">${escapeHtml(ep.data?.alias || ep.id)}${isThis ? " (this browser)" : ""}</strong>
          <span class="sc-device-row-meta">${escapeHtml(ep.data?.platformLabel || ep.data?.formFactor || "Browser")} · ${escapeHtml(ep.data?.authMethod || "webcrypto")}</span>
        </div>
        <div style="display:flex;align-items:center;gap:0.35rem">
          ${badge}
          ${st === "pending" && !isThis ? `<button type="button" class="btn btn-primary btn-sm" data-join-approve-ep="${escapeHtml(ep.id)}">Approve</button>` : ""}
        </div>
      </div>`;
    })
    .join("");

  container.innerHTML = `
    <div class="sc-device-row">
      <div class="sc-device-row-main">
        <strong>This browser · ${escapeHtml(hints.platformLabel)}</strong>
        <span class="sc-device-row-meta mono">${escapeHtml(hints.formFactor)} · ${escapeHtml(shortDid)}</span>
      </div>
      <div style="display:flex;align-items:center;gap:0.35rem;flex-wrap:wrap">
        ${passkeyBadge}
        ${statusBadge}
      </div>
    </div>
    ${
      !isGuest && !thisEndpoint && myDid
        ? `<button type="button" class="btn btn-primary btn-sm" style="align-self:flex-start" data-join-reg-this>Register this browser for ${escapeHtml(activeHandle)}</button>`
        : ""
    }
    ${isGuest ? `<div class="sc-device-row-meta">Claim an @handle in the first tab to register this browser.</div>` : endpointsListHtml}
    <div style="display:flex;justify-content:flex-end">
      <button type="button" class="btn btn-secondary btn-sm" data-join-open-devices>Open Device Manager →</button>
    </div>`;

  container.querySelector("[data-join-reg-this]")?.addEventListener("click", async (ev) => {
    ev.currentTarget.disabled = true;
    try {
      const reg = await registerCurrentDeviceForHandle(activeHandle);
      toast(
        reg?.trustStatus === "pending"
          ? "Pairing requested — approve from a trusted device."
          : "This browser is now trusted.",
        "success",
      );
      updateChrome();
      renderJoinDevicesPanel();
    } catch (err) {
      ev.currentTarget.disabled = false;
      toast(err?.message || "Could not register this device.", "error");
    }
  });
  container.querySelectorAll("[data-join-approve-ep]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      try {
        await dispatchIntent("devices.approveDevice", { endpointId: btn.dataset.joinApproveEp });
        toast("Device approved.", "success");
        updateChrome();
        renderJoinDevicesPanel();
      } catch (err) {
        toast(err?.message || "Could not approve device.", "error");
      }
    });
  });
  container.querySelector("[data-join-open-devices]")?.addEventListener("click", () => {
    document.getElementById("alias-dialog")?.close("devices");
    switchShell("devices", false, "home");
  });
}

function setJoinDialogTab(mode) {
  const activeTab = mode === "signin" || mode === "devices" ? mode : "join";
  const dialog = document.getElementById("alias-dialog");
  if (!dialog) return;
  dialog.querySelectorAll("[data-join-tab]").forEach((btn) => {
    btn.setAttribute("aria-selected", btn.dataset.joinTab === activeTab ? "true" : "false");
  });
  dialog.querySelectorAll("[data-join-panel]").forEach((panel) => {
    panel.hidden = panel.dataset.joinPanel !== activeTab;
  });
  if (activeTab === "devices") renderJoinDevicesPanel();
}

function openJoinDialog(opts = {}) {
  const dialog = document.getElementById("alias-dialog");
  if (!dialog) return;
  const descEl = document.getElementById("alias-dialog-desc");
  if (descEl) {
    descEl.textContent =
      opts.reason ||
      "Passwordless @handle with your browser's local P-256 key. Bind a passkey, manage devices, or paste an invite link.";
  }
  const aliasInput = document.getElementById("alias-input");
  if (aliasInput) {
    if (opts.prefillHandle) aliasInput.value = opts.prefillHandle;
    else aliasInput.value = isGuestAlias(state.alias) ? "" : state.alias;
  }
  const hasCoreContacts = Boolean(state.schema?.intents?.["core.createContact"]);
  const syncRow = document.getElementById("alias-sync-crm-row");
  if (syncRow) syncRow.hidden = !hasCoreContacts;
  const openCrmBtn = document.getElementById("alias-open-crm-btn");
  if (openCrmBtn) openCrmBtn.hidden = !hasCoreContacts || isGuestAlias(state.alias);

  const signOutBtn = document.getElementById("alias-signout-btn");
  if (signOutBtn) signOutBtn.hidden = isGuestAlias(state.alias);

  const hasDevices = Boolean(state.schema?.intents?.["devices.registerDevice"]);
  const myDid = state.cryptoIdentity?.did || "";
  const alreadyRegistered = myDid && Object.values(state.projection?.entities?.["devices.endpoint"] || {}).some(
    (ep) =>
      ep?.data?.archived !== true &&
      String(ep?.data?.deviceDid || "") === myDid &&
      normalizeAlias(ep?.data?.ownerAlias || "", "") === normalizeAlias(state.alias, ""),
  );
  const devRow = document.getElementById("alias-register-device-row");
  if (devRow) devRow.hidden = !hasDevices || alreadyRegistered;
  const pairForm = document.getElementById("join-pair-form");
  if (pairForm) pairForm.hidden = !hasDevices;
  const pairResult = document.getElementById("join-pair-result");
  if (pairResult) pairResult.hidden = true;

  const passkeyRow = document.getElementById("alias-passkey-row");
  const supportsPasskey = typeof window !== "undefined" && typeof window.PublicKeyCredential === "function";
  if (passkeyRow) passkeyRow.hidden = !supportsPasskey;
  let bound = "";
  try { bound = localStorage.getItem("sc_passkey_cred") || ""; } catch { bound = ""; }
  const savedPasskeys = loadSavedHandles().some((x) => Boolean(x.passkeyCredId));
  const signInPasskeyBtn = document.getElementById("alias-signin-passkey-btn");
  if (signInPasskeyBtn) signInPasskeyBtn.hidden = !(bound || savedPasskeys);
  const passkeyStatus = document.getElementById("alias-passkey-status");
  if (passkeyStatus) {
    passkeyStatus.textContent =
      bound || savedPasskeys
        ? "Passkey ready on this device."
        : "Optional biometric or device-PIN lock for this handle.";
  }

  renderSavedHandlesStrip();
  updateHandleLiveStatus();
  renderJoinDevicesPanel();
  setJoinDialogTab(opts.mode === "signin" || opts.mode === "devices" ? opts.mode : "join");
  if (!dialog.open) dialog.showModal();
}

function buildDeclarativeShellAdapter(def) {
  const required =
    Array.isArray(def.requiredEntities) && def.requiredEntities.length > 0
      ? def.requiredEntities
      : def.claimedEntities || [];
  return {
    id: def.id,
    appId: def.appId,
    label: def.label,
    tagline: def.tagline || "",
    priority: Number(def.priority ?? 50),
    accent: String(def.accent || "#4f46e5"),
    accentDark: String(def.accentDark || def.accent || "#818cf8"),
    claimedEntities: Array.isArray(def.claimedEntities) ? [...def.claimedEntities] : [],
    appliesTo: (st) => {
      if (!st?.schema?.entities) return false;
      if (required.length === 0) return Boolean(st.schema.apps?.some((a) => a.id === def.appId));
      return required.some((eid) => Boolean(st.schema.entities[eid]));
    },
    render(st, ctx) {
      const visibleTabs = (def.tabs || []).filter((t) => {
        if (t.kind === "entity" && t.entityId && !st.schema?.entities?.[t.entityId]) return false;
        if (t.kind === "registers" && Array.isArray(t.registerIds) && t.registerIds.length > 0) {
          return t.registerIds.some((rid) => Boolean(st.schema?.registers?.[rid]));
        }
        return true;
      });
      const fallbackTab = visibleTabs[0] || { id: "home", label: "Home", kind: "inbox" };
      let activeTabId = ctx?.tab || fallbackTab.id;
      let mountView = "";

      if (ctx?.requestedView) {
        const matchedTab = visibleTabs.find(
          (t) =>
            (t.kind === "entity" && ctx.requestedView === `entity:${t.entityId}`) ||
            (Array.isArray(t.claimedViews) && t.claimedViews.includes(ctx.requestedView)) ||
            (t.kind === "registers" && ctx.requestedView === "registers"),
        );
        if (matchedTab) {
          activeTabId = matchedTab.id;
        } else {
          activeTabId = `ext:${ctx.requestedView}`;
          mountView = ctx.requestedView;
        }
      } else if (String(activeTabId).startsWith("ext:")) {
        mountView = String(activeTabId).slice(4);
      }

      const currentTab = visibleTabs.find((t) => t.id === activeTabId) || fallbackTab;
      if (!mountView && currentTab) {
        activeTabId = currentTab.id;
        if (currentTab.kind === "entity" && currentTab.entityId && st.schema?.entities?.[currentTab.entityId]) {
          mountView = `entity:${currentTab.entityId}`;
        }
      }

      const headerSlotSpec = def.headerSlot ? stageSlotRegistry.get(def.headerSlot) : null;
      const headerHtml = headerSlotSpec ? headerSlotSpec.render(st, ctx) : "";

      const quickActionsHtml =
        !mountView && Array.isArray(currentTab?.quickActions) && currentTab.quickActions.length > 0
          ? `<div class="row-actions-cell" style="flex-wrap:wrap">
               ${currentTab.quickActions
                 .filter((a) => Boolean(st.schema?.intents?.[a.intentId]))
                 .map(
                   (a) =>
                     `<button type="button" class="btn ${a.primary ? "btn-primary" : "btn-secondary"} btn-sm" data-intent="${escapeHtml(a.intentId)}"${a.prefill ? ` data-prefill="${escapeHtml(JSON.stringify(a.prefill))}"` : ""}>${escapeHtml(a.label)}</button>`,
                 )
                 .join("")}
             </div>`
          : "";

      const kpisHtml = !mountView ? renderDeclarativeKpisHtml(st, ctx, currentTab?.kpis) : "";
      const onboardingHtml = !mountView ? renderDeclarativeOnboardingHtml(st, def) : "";

      let stageBodyHtml = "";
      let activeSlotId = "";
      if (mountView) {
        stageBodyHtml = `<div class="shell-stage-container" data-decl-mount-stage></div>`;
      } else if (currentTab.kind === "registers") {
        const regIds =
          Array.isArray(currentTab.registerIds) && currentTab.registerIds.length > 0
            ? currentTab.registerIds.filter((rid) => Boolean(st.schema?.registers?.[rid]))
            : Object.keys(st.schema?.registers || {});
        stageBodyHtml =
          regIds.length === 0
            ? renderEmptyState({ title: "No registers active", desc: "Install a ledger-backed app to view totals." })
            : `<div class="ledger-cockpit-grid">${regIds.map((rid) => renderRegisterTable(rid)).join("")}</div>`;
      } else if (currentTab.kind === "inbox") {
        stageBodyHtml = renderInboxFeedHtml({ limit: 20 });
      } else if (currentTab.kind === "layout" && currentTab.layoutTree) {
        stageBodyHtml = renderDeclarativeLayout(currentTab.layoutTree);
      } else if (currentTab.kind === "sandbox-iframe" && currentTab.sandboxedUrl) {
        const allowed = (currentTab.allowedIntents || []).join(",");
        stageBodyHtml = `<sc-sandbox-frame src="${escapeHtml(currentTab.sandboxedUrl)}" title="${escapeHtml(currentTab.label)}" allowed-intents="${escapeHtml(allowed)}"></sc-sandbox-frame>`;
      } else if (currentTab.kind === "slot" && currentTab.slot) {
        const slotSpec = stageSlotRegistry.get(currentTab.slot);
        activeSlotId = currentTab.slot;
        stageBodyHtml = slotSpec
          ? slotSpec.render(st, ctx)
          : renderEmptyState({ title: currentTab.label, desc: "Loading view component…" });
      }

      const renderTabPill = (t, isSidebar = false) => {
        const count = t.badge ? computeDeclarativeMetric(st, ctx, t.badge) : 0;
        const badgeCls =
          t.badge?.tone === "danger"
            ? "badge badge-danger"
            : t.badge?.tone === "warn"
              ? "badge badge-warn"
              : t.badge?.tone === "ok"
                ? "badge badge-ok"
                : "badge";
        if (isSidebar) {
          return `<button type="button" class="ops-nav-btn" data-shell-tab="${escapeHtml(t.id)}"${activeTabId === t.id ? ' aria-current="page"' : ""}>
            <span>${escapeHtml(t.label)}</span>
            ${count > 0 ? `<span class="${badgeCls}">${escapeHtml(String(count))}</span>` : ""}
          </button>`;
        }
        const labelWithCount = count > 0 ? `${t.label} (${count})` : t.label;
        return `<button type="button" class="filter-pill" data-shell-tab="${escapeHtml(t.id)}"${activeTabId === t.id ? ' aria-current="page"' : ""}>${escapeHtml(labelWithCount)}</button>`;
      };

      const mobileNavHtml =
        visibleTabs.length > 1
          ? `<nav class="shell-bottom-nav" aria-label="${escapeHtml(def.label)} mobile navigation">
               ${visibleTabs
                 .slice(0, 5)
                 .map(
                   (t) =>
                     `<button type="button" data-shell-tab="${escapeHtml(t.id)}"${activeTabId === t.id ? ' aria-current="page"' : ""}><span>${escapeHtml(t.mobileLabel || t.label)}</span></button>`,
                 )
                 .join("")}
             </nav>`
          : "";

      if (def.navStyle === "sidebar") {
        return `
          <div class="ops-shell has-bottom-nav" data-decl-shell="${escapeHtml(def.id)}" data-decl-mount="${escapeHtml(mountView)}" data-decl-slot="${escapeHtml(activeSlotId)}" data-decl-header-slot="${escapeHtml(def.headerSlot || "")}">
            <aside class="ops-sidebar">
              <nav aria-label="${escapeHtml(def.label)} navigation">
                <div class="ops-nav-group">
                  <span class="ops-nav-heading">${escapeHtml(def.label)}</span>
                  ${visibleTabs.map((t) => renderTabPill(t, true)).join("")}
                </div>
              </nav>
              ${headerHtml ? `<div style="margin-block-start:0.85rem">${headerHtml}</div>` : ""}
            </aside>
            <div class="ops-stage">
              ${quickActionsHtml ? `<div style="display:flex;justify-content:flex-end;margin-block-end:0.75rem">${quickActionsHtml}</div>` : ""}
              ${onboardingHtml}
              ${kpisHtml}
              ${stageBodyHtml}
            </div>
            ${mobileNavHtml}
          </div>`;
      }

      return `
        <div class="has-bottom-nav" style="display:flex;flex-direction:column;min-block-size:calc(100dvh - 2.6rem)" data-decl-shell="${escapeHtml(def.id)}" data-decl-mount="${escapeHtml(mountView)}" data-decl-slot="${escapeHtml(activeSlotId)}" data-decl-header-slot="${escapeHtml(def.headerSlot || "")}">
          <header class="shell-subbar">
            <nav class="shell-pill-nav row-actions-cell" style="flex-wrap:wrap" aria-label="${escapeHtml(def.label)} navigation">
              ${visibleTabs.map((t) => renderTabPill(t, false)).join("")}
            </nav>
            <div class="row-actions-cell" style="flex-wrap:wrap">
              ${headerHtml}
              ${quickActionsHtml}
            </div>
          </header>
          <div style="max-inline-size:1320px;inline-size:100%;margin-inline:auto;padding:1rem 1.25rem 2.5rem;display:flex;flex-direction:column;gap:0.9rem">
            ${onboardingHtml}
            ${kpisHtml}
            ${stageBodyHtml}
          </div>
          ${mobileNavHtml}
        </div>`;
    },
    mount(root, st) {
      const host = root.querySelector("[data-decl-shell]");
      if (!host) return;
      host.querySelectorAll("[data-onboard-dismiss]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const shellId = btn.dataset.onboardDismiss;
          if (!shellId) return;
          try { localStorage.setItem(getOnboardingDismissKey(shellId), "1"); } catch { /* ignore */ }
          btn.closest(".sc-onboard-strip")?.remove();
        });
      });
      host.querySelectorAll("[data-onboard-action]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const action = btn.dataset.onboardAction;
          if (action === "join") {
            openJoinDialog({ mode: "join" });
          } else if (action === "share-site") {
            const path = window.SovereignCellUI?.formatSurfacePath
              ? window.SovereignCellUI.formatSurfacePath(state.cellId)
              : `/s/${encodeURIComponent(state.cellId)}`;
            const shareUrl = `${location.origin}${path}`;
            copyTextWithFeedback(shareUrl, btn, "Copied Link");
          }
        });
      });
      const headerSlotId = host.dataset.declHeaderSlot || "";
      if (headerSlotId) {
        stageSlotRegistry.get(headerSlotId)?.mount?.(root, st);
      }
      const mv = host.dataset.declMount || "";
      if (mv) {
        mountSurface(host.querySelector("[data-decl-mount-stage]"), mv);
        return;
      }
      const slotId = host.dataset.declSlot || "";
      if (slotId) {
        stageSlotRegistry.get(slotId)?.mount?.(root, st);
      }
    },
  };
}

function listEligibleShells() {
  if (!state.schema || (state.schema.apps?.length ?? 0) === 0) return [];
  const out = [];
  const seen = new Set();
  for (const sh of shellRegistry.values()) {
    try {
      if (sh.appliesTo(state)) {
        out.push(sh);
        seen.add(sh.id);
      }
    } catch { /* isolate shell predicate errors */ }
  }
  for (const decl of Object.values(state.schema.shells || {})) {
    if (!decl || !decl.id || seen.has(decl.id)) continue;
    try {
      const adapter = buildDeclarativeShellAdapter(decl);
      if (adapter.appliesTo(state)) {
        out.push(adapter);
        seen.add(adapter.id);
      }
    } catch { /* isolate declarative shell errors */ }
  }
  return out.sort((a, b) => b.priority - a.priority || a.label.localeCompare(b.label));
}

function getActiveShell() {
  const eligible = listEligibleShells();
  if (eligible.length === 0) return null;
  const requested = state.shellOverride || state.projection?.uiConfig?.activeShell || "";
  if (requested === "classic") return null;
  if (requested) {
    const match = eligible.find((s) => s.id === requested);
    if (match) return match;
  }
  if (ENTITY_VIEW_RE.test(state.activeView)) {
    const targetEntityId = state.activeView.slice("entity:".length);
    const entityAppId = state.schema?.entities?.[targetEntityId]?.appId || "";
    const ownerShell =
      eligible.find((s) => s.appId === entityAppId && s.claimedEntities.includes(targetEntityId)) ||
      eligible.find((s) => s.appId === entityAppId) ||
      eligible.find((s) => s.claimedEntities.includes(targetEntityId));
    if (ownerShell) return ownerShell;
  }
  return eligible[0];
}

function getShellTab(shellId) {
  const sh = shellId || getActiveShell()?.id || "";
  if (!sh) return "home";
  const key = `${state.cellId}:${sh}`;
  if (state.urlInitialTab && !state.shellTabs[key]) {
    state.shellTabs[key] = state.urlInitialTab;
    state.urlInitialTab = "";
  }
  return state.shellTabs[key] || "home";
}

function setShellTab(tabId, shellId = "") {
  const sh = shellId || getActiveShell()?.id || "";
  const nextTab = String(tabId || "home").trim() || "home";
  if (sh) {
    state.shellTabs[`${state.cellId}:${sh}`] = nextTab;
    saveJsonStorage("sc_shell_tabs", state.shellTabs);
  }
  state.activeView = "overview";
  state.splitView = null;
  syncUrlViewAndSplit(false);
  notifyLifecycleHooks("navigate");
  const apply = () => {
    updateChrome();
    renderView();
  };
  const anyModalOpen = Boolean(document.querySelector("dialog:modal"));
  if (!document.startViewTransition || anyModalOpen) {
    apply();
    routePostNavigationFocus();
    return;
  }
  try {
    const tr = document.startViewTransition(apply);
    tr.finished.finally(() => routePostNavigationFocus());
  } catch {
    apply();
    routePostNavigationFocus();
  }
}

function getFocus() {
  return state.crossFocus || {};
}

function setFocus(patch = {}) {
  if (!patch || typeof patch !== "object") return state.crossFocus;
  const next = { ...(state.crossFocus || {}) };
  for (const [k, v] of Object.entries(patch)) {
    if (v !== undefined && v !== null && v !== "") next[k] = String(v);
  }
  if (patch.entityId === "core.contact" && patch.recordId) next.contactId = String(patch.recordId);
  if (patch.entityId === "family.household" && patch.recordId) next.householdId = String(patch.recordId);
  if (patch.entityId === "friends.project" && patch.recordId) next.projectId = String(patch.recordId);
  if (patch.entityId === "collab.note" && patch.recordId) state.activeNoteId = String(patch.recordId);
  state.crossFocus = next;
  return next;
}

const ENTITY_PRIMARY_SHELL_MAP = {
  "social.post": { shellId: "social", tab: "home" },
  "family.household": { shellId: "family", tab: "home" },
  "family.careEntry": { shellId: "family", tab: "care" },
  "friends.circle": { shellId: "crew", tab: "tabs-gear" },
  "friends.project": { shellId: "crew", tab: "home" },
  "friends.invite": { shellId: "crew", tab: "home" },
  "friends.tab": { shellId: "crew", tab: "tabs-gear" },
  "friends.loan": { shellId: "crew", tab: "tabs-gear" },
  "business.order": { shellId: "operations", tab: "orders" },
  "business.expense": { shellId: "operations", tab: "expenses" },
  "business.unit": { shellId: "operations", tab: "units" },
  "invoicing.invoice": { shellId: "operations", tab: "invoices" },
  "inventory.product": { shellId: "operations", tab: "stock" },
  "trade.listing": { shellId: "market", tab: "home" },
  "trade.exchange": { shellId: "market", tab: "swaps" },
  "barter.listing": { shellId: "barter", tab: "home" },
  "barter.swap": { shellId: "barter", tab: "swaps" },
  "tribal.proposal": { shellId: "assembly", tab: "home" },
  "tribal.commons": { shellId: "assembly", tab: "commons" },
  "tribal.clan": { shellId: "assembly", tab: "members" },
  "chat.channel": { shellId: "messenger", tab: "home" },
  "chat.message": { shellId: "messenger", tab: "home" },
  "collab.note": { shellId: "docs", tab: "home" },
  "core.contact": { shellId: "people", tab: "home" },
  "projects.project": { shellId: "projects", tab: "home" },
  "projects.deployment": { shellId: "projects", tab: "deployments" },
  "projects.feature": { shellId: "projects", tab: "features" },
  "projects.note": { shellId: "projects", tab: "notes" },
  "devices.endpoint": { shellId: "devices", tab: "home" },
  "site.page": { shellId: "site", tab: "home" },
  "site.section": { shellId: "site", tab: "studio" },
  "tour.leg": { shellId: "tour", tab: "home" },
  "tour.stop": { shellId: "tour", tab: "home" },
  "tour.session": { shellId: "tour", tab: "home" },
  "tour.stay": { shellId: "tour", tab: "home" },
  "tour.booking": { shellId: "tour", tab: "host" },
  "tour.roadtripItem": { shellId: "tour", tab: "roadtrip" },
  "tour.hostInvite": { shellId: "tour", tab: "host" },
};

function resolveNativeShellForEntity(entityId) {
  const spec = ENTITY_PRIMARY_SHELL_MAP[entityId];
  const eligible = listEligibleShells();
  if (spec) {
    const direct = eligible.find((s) => s.id === spec.shellId);
    if (direct) return { shell: direct, tab: spec.tab };
  }
  const fallback = eligible.find((s) => (s.claimedEntities || []).includes(entityId));
  return fallback ? { shell: fallback, tab: "home" } : null;
}

function deriveContextTopic(prevShellId, prevTab, prevView) {
  if (prevView && ENTITY_VIEW_RE.test(prevView)) return prevView.slice("entity:".length);
  if (prevView === "registers") return "registers";
  const t = String(prevTab || "home");
  if (t.startsWith("ext:entity:")) return t.slice("ext:entity:".length);
  if (t.startsWith("profile:")) return "family.household";
  if (t === "messages" || t === "chat") return "chat.channel";
  if (t === "market" || t === "exchange" || t === "clearing") return "trade.listing";
  if (t === "stories") return "social.post";
  for (const [topic, bridge] of shellTopicRegistry.entries()) {
    if (Array.isArray(bridge.tabNames) && bridge.tabNames.includes(t)) return topic;
  }
  if (t === "docs" || t === "plans" || t === "charter") return "collab.note";
  if (t === "people" || t === "members" || t === "customers" || t === "participants" || t === "directory") return "core.contact";
  if (prevShellId === "barter" && t === "swaps") return "barter.swap";
  if (t === "invoices") return "invoicing.invoice";
  if (t === "expenses") return "business.expense";
  if (t === "orders") return "business.order";
  if (t === "stock") return "inventory.product";
  if (t === "tabs-gear" || t === "tabs" || t === "gear") return "friends.circle";
  if (t === "projects") return "friends.project";
  if (t === "wallet" || t === "ledgers" || t.startsWith("reg:")) return "registers";
  if (prevShellId === "crew" && t === "home") return state.schema?.entities?.["friends.project"] ? "friends.project" : "friends.circle";
  if (prevShellId === "people") return "core.contact";
  if (prevShellId === "messenger") return "chat.channel";
  if (prevShellId === "docs") return "collab.note";
  for (const [topic, bridge] of shellTopicRegistry.entries()) {
    if (prevShellId === bridge.shellId) return topic;
  }
  if (prevShellId === "market" || prevShellId === "barter") return "trade.listing";
  if (prevShellId === "treasury") return "registers";
  return "";
}

function mapTopicToTargetShellTab(topic, nextShellId) {
  if (!topic || !nextShellId) return "";
  const focus = getFocus();
  const registeredBridge = shellTopicRegistry.get(topic);
  if (registeredBridge) {
    if (nextShellId === registeredBridge.shellId) return "home";
    if (registeredBridge.externalTabs && registeredBridge.externalTabs[nextShellId]) {
      return registeredBridge.externalTabs[nextShellId];
    }
  }
  if (nextShellId === "people" && topic === "core.contact") return "home";
  if (nextShellId === "messenger") return "home";
  if (nextShellId === "docs" && topic === "collab.note") return "home";
  if (nextShellId === "treasury") {
    if (topic === "invoicing.invoice" && state.schema?.registers?.["invoicing.arLedger"]) return "reg:invoicing.arLedger";
    if (topic === "business.expense" && state.schema?.registers?.["business.cashflowLedger"]) return "reg:business.cashflowLedger";
    if (topic === "inventory.product" && state.schema?.registers?.["inventory.stockLedger"]) return "reg:inventory.stockLedger";
    if (topic === "trade.listing" && state.schema?.registers?.["trade.clearingLedger"]) return "reg:trade.clearingLedger";
    return "home";
  }
  if (nextShellId === "social") {
    if (topic === "family.household" && focus.householdId) return `profile:${focus.householdId}`;
    if (topic === "core.contact" || topic === "family.household") return "people";
    return "home";
  }
  if (nextShellId === "operations") {
    if (topic === "invoicing.invoice") return "invoices";
    if (topic === "business.expense") return "expenses";
    if (topic === "business.order") return "orders";
    if (topic === "inventory.product") return "stock";
    if (topic === "core.contact") return "customers";
    if (topic === "registers") return "ledgers";
  }
  if (nextShellId === "crew") {
    if (topic === "friends.project" || topic === "friends.invite") return "home";
    if (topic === "friends.circle" || topic === "friends.tab" || topic === "friends.loan") return "tabs-gear";
  }
  if (nextShellId === "family") {
    if (topic === "family.careEntry") return "care";
    return "home";
  }
  if (nextShellId === "market" || nextShellId === "barter") {
    if (topic === "registers") return nextShellId === "barter" ? "wallet" : "wallet";
    if (topic === "barter.swap" && nextShellId === "barter") return "swaps";
    if (topic === "trade.exchange" && nextShellId === "market") return "swaps";
    return "home";
  }
  if (nextShellId === "assembly") {
    if (topic === "tribal.proposal") return "proposals";
    if (topic === "tribal.commons") return "commons";
    if (topic === "tribal.clan") return "members";
    return "home";
  }
  return "";
}

async function switchShell(shellId, persistToCell = false, explicitTab = "", opts = {}) {
  const normalized = String(shellId || "").trim().toLowerCase();
  const prevShell = getActiveShell();
  const prevTab = prevShell ? getShellTab(prevShell.id) : "";
  const prevView = state.activeView;

  state.shellOverride = normalized === "auto" ? "" : normalized;
  const nextShell = getActiveShell();

  if (opts.clearReturn) {
    state.shellReturnStack = [];
  } else if (opts.pushReturn && !opts.skipReturn) {
    const prevId = prevShell?.id || "classic";
    const nextId = nextShell?.id || "classic";
    if (prevId !== nextId) {
      const entry = {
        shellId: prevId,
        label: prevShell?.label || "Minimal Inbox",
        tab: prevTab || "home",
        view: prevView || "overview",
      };
      const top = state.shellReturnStack[state.shellReturnStack.length - 1];
      if (!top || top.shellId !== entry.shellId || top.tab !== entry.tab) {
        state.shellReturnStack = [...state.shellReturnStack.slice(-7), entry];
      }
    }
  }
  if (nextShell) {
    if (explicitTab) {
      state.shellTabs[`${state.cellId}:${nextShell.id}`] = explicitTab;
      saveJsonStorage("sc_shell_tabs", state.shellTabs);
    } else if (prevShell?.id !== nextShell.id) {
      const topic = deriveContextTopic(prevShell?.id || "", prevTab, prevView);
      const mappedTab = mapTopicToTargetShellTab(topic, nextShell.id);
      if (mappedTab) {
        state.shellTabs[`${state.cellId}:${nextShell.id}`] = mappedTab;
        saveJsonStorage("sc_shell_tabs", state.shellTabs);
      }
      if (nextShell.id === "messenger" && getFocus().contactId && !state.activeChatRoom) {
        const cid = getFocus().contactId;
        state.activeChatRoom = {
          roomKey: `record:core.contact:${cid}`,
          roomLabel: resolveRefAlias("core.contact", cid),
          scopeKind: "record",
          targetEntityId: "core.contact",
          targetRecordId: cid,
          inlineOpen: true,
          openedAt: Date.now(),
        };
      }
    }
    state.activeView = "overview";
  } else if (normalized === "classic" && prevShell) {
    const topic = deriveContextTopic(prevShell.id, prevTab, prevView);
    if (topic === "registers") state.activeView = "registers";
    else if (topic && state.schema?.entities?.[topic] && !state.schema.entities[topic].navHidden) {
      state.activeView = `entity:${topic}`;
    } else {
      state.activeView = "overview";
    }
  } else {
    state.activeView = "overview";
  }

  state.splitView = null;
  syncUrlViewAndSplit(false);
  const apply = () => {
    updateChrome();
    renderView();
  };
  const anyModalOpen = Boolean(document.querySelector("dialog:modal"));
  if (!document.startViewTransition || anyModalOpen) {
    apply();
    routePostNavigationFocus();
  } else {
    try {
      const tr = document.startViewTransition(apply);
      tr.finished.finally(() => routePostNavigationFocus());
    } catch {
      apply();
      routePostNavigationFocus();
    }
  }
  if (persistToCell) {
    try {
      await dispatchIntent("kernel.configureUi", { activeShell: normalized || "auto" });
      toast(`Set default workspace experience.`, "success");
    } catch (err) {
      toast(err.message, "error");
    }
  }
}

function popShellReturn() {
  if (isSystemUtilityView(state.activeView) && getActiveShell()) {
    navigateTo("overview");
    return;
  }
  const entry = state.shellReturnStack.pop();
  if (!entry) {
    navigateTo("overview");
    return;
  }
  if (entry.shellId === "classic") {
    state.shellOverride = "classic";
    state.activeView = entry.view || "overview";
    state.splitView = null;
    syncUrlViewAndSplit(false);
    updateChrome();
    renderView();
    return;
  }
  switchShell(entry.shellId, false, entry.tab || "home", { skipReturn: true });
}

function getUnclaimedEntities(claimedIds = []) {
  const claimed = new Set(claimedIds);
  return Object.values(state.schema?.entities || {}).filter(
    (e) => !e.navHidden && !claimed.has(e.id),
  );
}

function getInboxSummary() {
  const allItems = buildInboxItems();
  const dismissedSet = getDismissedInboxKeys();
  const activeItems = allItems.filter((it) => !dismissedSet.has(it.key));
  const doneItems = allItems.filter((it) => dismissedSet.has(it.key));
  const urgentCount = activeItems.filter((it) => it.priority === "urgent").length;
  const todoCount = activeItems.filter((it) => it.priority === "todo").length;
  const reviewCount = activeItems.filter((it) => it.priority === "review").length;
  return {
    allItems,
    activeItems,
    doneItems,
    urgentCount,
    todoCount,
    reviewCount,
    actionCount: urgentCount + todoCount,
  };
}

function renderInboxFeedHtml({ limit = 12, filter = "all", emptyText = "All caught up — nothing needs your attention right now." } = {}) {
  const { activeItems, doneItems } = getInboxSummary();
  const list =
    filter === "done"
      ? doneItems
      : filter === "urgent"
        ? activeItems.filter((i) => i.priority === "urgent")
        : filter === "todo"
          ? activeItems.filter((i) => i.priority === "urgent" || i.priority === "todo")
          : activeItems;
  const sliced = list.slice(0, limit);
  if (sliced.length === 0) {
    return `<div class="card" style="padding:1.1rem;text-align:center"><p class="page-desc" style="margin:0">${escapeHtml(emptyText)}</p></div>`;
  }
  return `<div class="inbox-list">${sliced.map((it) => renderInboxRowHtml(it, filter === "done", false)).join("")}</div>`;
}

function mountSurface(paneEl, viewId) {
  if (!paneEl) return;
  const activeShell = getActiveShell();
  let handoffHtml = "";
  if (activeShell && ENTITY_VIEW_RE.test(String(viewId || ""))) {
    const eid = viewId.slice("entity:".length);
    const nativeHit = resolveNativeShellForEntity(eid);
    if (nativeHit && nativeHit.shell.id !== activeShell.id && !(activeShell.claimedEntities || []).includes(eid)) {
      const eLabel = state.schema?.entities?.[eid]?.pluralLabel || eid;
      handoffHtml = `<div class="shell-ext-handoff-bar">
        <span class="activity-meta">Viewing <strong>${escapeHtml(eLabel)}</strong> inside ${escapeHtml(activeShell.label)}</span>
        <button type="button" class="omnibar-chip" data-switch-shell="${escapeHtml(nativeHit.shell.id)}" data-switch-tab="${escapeHtml(nativeHit.tab)}">↗ Open in ${escapeHtml(nativeHit.shell.label)}</button>
      </div>`;
    }
  }
  renderSingleSurfaceInto(paneEl, viewId);
  if (handoffHtml) {
    paneEl.insertAdjacentHTML("afterbegin", handoffHtml);
  }
  wireUniversalSurfaceActions(paneEl);
}

function registerCanvasWidget(id, spec) {
  if (!id || !spec || typeof spec.render !== "function") return () => {};
  const key = String(id);
  const entry = {
    id: key,
    title: String(spec.title || id),
    accent: String(spec.accent || ""),
    span: spec.span || "normal",
    order: Number(spec.order ?? 50),
    focusView: String(spec.focusView || ""),
    appliesTo: typeof spec.appliesTo === "function" ? spec.appliesTo : () => true,
    render: spec.render,
    mount: typeof spec.mount === "function" ? spec.mount : null,
  };
  canvasWidgetRegistry.set(key, entry);
  return makeMapDisposer(canvasWidgetRegistry, key, entry);
}

function syncUrlViewAndSplit(replace = true) {
  const url = new URL(location.href);
  const activeShell = getActiveShell();
  const keepVisitorMode =
    document.documentElement.dataset.siteVisitor === "1" &&
    state.activeView === "overview" &&
    (activeShell?.id === "site" || (!activeShell && state.shellOverride === "site"));
  if (keepVisitorMode) {
    const tab = activeShell ? getShellTab(activeShell.id) : "";
    const slug = tab && tab.startsWith("page:") ? tab.slice(5) : "";
    const cleanSlug = String(slug || "").trim().toLowerCase().replace(/^\/+|\/+$/g, "");
    const isCustomDomain = document.documentElement?.dataset?.customDomain === "1";
    url.pathname = isCustomDomain
      ? cleanSlug && cleanSlug !== "home"
        ? `/${encodeURIComponent(cleanSlug)}`
        : "/"
      : cleanSlug && cleanSlug !== "home"
        ? `/s/${encodeURIComponent(state.cellId)}/${encodeURIComponent(cleanSlug)}`
        : `/s/${encodeURIComponent(state.cellId)}`;
    url.searchParams.delete("cell");
    url.searchParams.delete("view");
    url.searchParams.delete("shell");
    url.searchParams.delete("tab");
    url.searchParams.delete("split");
    url.searchParams.delete("mode");
    const historyObj = {
      cellId: state.cellId,
      view: state.activeView,
      shell: state.shellOverride || "site",
      split: null,
    };
    if (replace) history.replaceState(historyObj, "", url);
    else history.pushState(historyObj, "", url);
    return;
  }

  url.pathname = "/";
  url.searchParams.set("cell", state.cellId);
  url.searchParams.set("view", state.activeView);
  if (state.shellOverride) {
    url.searchParams.set("shell", state.shellOverride);
  } else {
    url.searchParams.delete("shell");
  }
  if (activeShell && !isSystemUtilityView(state.activeView) && state.activeView === "overview") {
    const tab = getShellTab(activeShell.id);
    if (tab && tab !== "home") url.searchParams.set("tab", tab);
    else url.searchParams.delete("tab");
  } else {
    url.searchParams.delete("tab");
  }
  if (state.splitView) {
    url.searchParams.set("split", state.splitView);
  } else {
    url.searchParams.delete("split");
  }
  url.searchParams.delete("mode");
  if (
    state.activeView !== "overview" ||
    (activeShell && activeShell.id !== "site") ||
    (state.shellOverride && state.shellOverride !== "site")
  ) {
    delete document.documentElement.dataset.siteVisitor;
  }
  const historyObj = {
    cellId: state.cellId,
    view: state.activeView,
    shell: state.shellOverride || "",
    split: state.splitView || null,
  };
  if (replace) history.replaceState(historyObj, "", url);
  else history.pushState(historyObj, "", url);
}

function toggleSplitView(targetView) {
  if (!targetView || !isValidView(targetView)) {
    state.splitView = null;
  } else if (state.splitView === targetView) {
    state.splitView = null;
  } else if (targetView === state.activeView) {
    const fallback = state.activeView === "overview"
      ? Object.values(state.schema?.entities || {}).find((e) => !e.navHidden)
      : null;
    state.splitView = fallback ? `entity:${fallback.id}` : state.activeView !== "overview" ? "overview" : null;
  } else {
    state.splitView = targetView;
  }
  syncUrlViewAndSplit(true);
  updateChrome();
  renderView();
}

function injectStyle(id, cssText) {
  if (!id || typeof document === "undefined") return () => {};
  const safeId = String(id).replace(/[^a-zA-Z0-9_-]/g, "");
  let styleEl = document.head.querySelector(`style[data-app-style="${safeId}"]`);
  if (!styleEl) {
    styleEl = document.createElement("style");
    styleEl.dataset.appStyle = safeId;
    document.head.appendChild(styleEl);
  }
  const text = String(cssText || "");
  styleEl.textContent = text;
  const ref = styleEl;
  let done = false;
  return () => {
    if (done) return;
    done = true;
    if (ref.isConnected && ref.textContent === text) ref.remove();
  };
}

function registerAppSurface(appId, spec) {
  if (!appId || !spec || typeof spec !== "object") return () => {};
  const key = String(appId);
  appSurfaceRegistry.set(key, spec);
  return makeMapDisposer(appSurfaceRegistry, key, spec);
}

function registerInspectorRenderer(entityId, fn) {
  if (!entityId || typeof fn !== "function") return () => {};
  const key = String(entityId);
  inspectorRendererRegistry.set(key, fn);
  return makeMapDisposer(inspectorRendererRegistry, key, fn);
}

function registerEntityColumns(entityId, providerId, fn) {
  if (!entityId || !providerId || typeof fn !== "function") return () => {};
  let byProvider = entityColumnRegistry.get(entityId);
  if (!byProvider) {
    byProvider = new Map();
    entityColumnRegistry.set(entityId, byProvider);
  }
  byProvider.set(providerId, fn);
  const mapRef = byProvider;
  let done = false;
  return () => {
    if (done) return;
    done = true;
    if (mapRef.get(providerId) === fn) mapRef.delete(providerId);
    if (mapRef.size === 0 && entityColumnRegistry.get(entityId) === mapRef) {
      entityColumnRegistry.delete(entityId);
    }
  };
}

function registerRecordActions(entityId, providerId, fn) {
  if (!entityId || !providerId || typeof fn !== "function") return () => {};
  let byProvider = recordActionRegistry.get(entityId);
  if (!byProvider) {
    byProvider = new Map();
    recordActionRegistry.set(entityId, byProvider);
  }
  byProvider.set(providerId, fn);
  const mapRef = byProvider;
  let done = false;
  return () => {
    if (done) return;
    done = true;
    if (mapRef.get(providerId) === fn) mapRef.delete(providerId);
    if (mapRef.size === 0 && recordActionRegistry.get(entityId) === mapRef) {
      recordActionRegistry.delete(entityId);
    }
  };
}

function getEntityExtraColumns(entityId) {
  const byProvider = entityColumnRegistry.get(entityId);
  if (!byProvider) return [];
  const cols = [];
  for (const fn of byProvider.values()) {
    try {
      const list = fn(state);
      if (Array.isArray(list)) cols.push(...list);
    } catch { /* isolate provider errors */ }
  }
  return cols;
}

function getRecordExtraActions(entityId, rec) {
  const byProvider = recordActionRegistry.get(entityId);
  if (!byProvider || !rec) return [];
  const out = [];
  for (const fn of byProvider.values()) {
    try {
      const list = fn(rec, state);
      if (Array.isArray(list)) out.push(...list);
    } catch { /* isolate provider errors */ }
  }
  return out;
}

function getRecordDiscussionItems(entityId, recordId) {
  const rec = state.projection?.entities?.[entityId]?.[recordId];
  const comments = (rec?.comments || []).map((c) => ({
    id: c.id || `${c.createdAt}-${c.authorAlias}`,
    source: "comment",
    kind: "comment",
    authorAlias: c.authorAlias || "@team",
    body: c.body || "",
    createdAt: c.createdAt || "",
    pinned: false,
  }));
  const roomKey = `record:${entityId}:${recordId}`;
  const messages = Object.values(state.projection?.entities?.["chat.message"] || {})
    .filter(
      (m) =>
        String(m.data?.roomKey || "") === roomKey ||
        (String(m.data?.targetEntityId || "") === String(entityId) &&
          String(m.data?.targetRecordId || "") === String(recordId)),
    )
    .map((m) => ({
      id: m.id,
      source: "chat",
      kind: String(m.data?.kind || "message"),
      authorAlias: String(m.data?.authorAlias || "@team"),
      body: String(m.data?.body || ""),
      createdAt: String(m.createdAt || ""),
      pinned: Boolean(m.data?.pinned),
    }));
  const extraItems = [];
  for (const provider of discussionProviderRegistry.values()) {
    try {
      const provided = provider({ entityId, recordId, rec, state });
      if (Array.isArray(provided)) extraItems.push(...provided);
    } catch {
      /* isolate provider errors */
    }
  }
  return [...comments, ...messages, ...extraItems].sort((a, b) =>
    String(a.createdAt || "").localeCompare(String(b.createdAt || "")),
  );
}

function getRecordActivityItems(entityId, recordId) {
  const out = [];
  for (const [eid, records] of Object.entries(state.projection?.entities || {})) {
    if (eid === "chat.message") continue;
    for (const rec of Object.values(records || {})) {
      if (
        String(rec?.data?.targetEntityId || "") === String(entityId) &&
        String(rec?.data?.targetRecordId || "") === String(recordId) &&
        rec?.data?.status !== undefined
      ) {
        out.push(rec);
      }
    }
  }
  for (const provider of activityProviderRegistry.values()) {
    try {
      const provided = provider({ entityId, recordId, state });
      if (Array.isArray(provided)) out.push(...provided);
    } catch {
      /* isolate provider errors */
    }
  }
  return out;
}

function uiIcon(name) {
  switch (name) {
    case "chat":
      return '<svg viewBox="0 0 24 24" class="ui-inline-icon" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';
    case "clock":
      return '<svg viewBox="0 0 24 24" class="ui-inline-icon" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
    case "alert":
      return '<svg viewBox="0 0 24 24" class="ui-inline-icon" aria-hidden="true"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><path d="M12 9v4M12 17h.01"/></svg>';
    case "check":
      return '<svg viewBox="0 0 24 24" class="ui-inline-icon" aria-hidden="true"><path d="M20 6L9 17l-5-5"/></svg>';
    case "restore":
      return '<svg viewBox="0 0 24 24" class="ui-inline-icon" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>';
    default:
      return "";
  }
}

function renderUnifiedCollabChip(entityId, recordId) {
  const discCount = getRecordDiscussionItems(entityId, recordId).length;
  const acts = getRecordActivityItems(entityId, recordId);
  const today = todayIso();
  const openActs = acts.filter((a) => a.data?.status === "planned");
  const overdueCount = openActs.filter((a) => a.data?.dueDate && String(a.data.dueDate) < today).length;
  const hasAnything = discCount > 0 || openActs.length > 0;
  const preferredTab = overdueCount > 0 ? "activities" : discCount > 0 ? "discussion" : "details";
  const parts = [];
  if (overdueCount > 0) parts.push(`${uiIcon("alert")} ${overdueCount}`);
  else if (openActs.length > 0) parts.push(`${uiIcon("clock")} ${openActs.length}`);
  if (discCount > 0) parts.push(`${uiIcon("chat")} ${discCount}`);
  const label = parts.length > 0 ? parts.join(" ") : "Inspect";
  const cls = `record-collab-chip${overdueCount > 0 ? " is-urgent" : hasAnything ? " has-activity" : ""}`;
  return `<button type="button" class="${cls}" data-inspect-entity="${escapeHtml(entityId)}" data-inspect-record="${escapeHtml(recordId)}" data-inspect-tab="${preferredTab}" title="Inspect details, discussion, and activities">${label}</button>`;
}
const loadedUiModules = new Set();
const loadedUiModuleExports = new Map();
const loadingUiModules = new Set();

function registerFormHelper(intentId, spec) {
  if (!intentId || !spec || typeof spec.render !== "function") return () => {};
  const key = String(intentId);
  const entry = {
    render: spec.render,
    mount: typeof spec.mount === "function" ? spec.mount : null,
  };
  formHelperRegistry.set(key, entry);
  return makeMapDisposer(formHelperRegistry, key, entry);
}

function registerViewOverride(entityId, slotName) {
  if (!entityId || !slotName) return () => {};
  const key = String(entityId);
  const val = String(slotName);
  viewOverrideRegistry.set(key, val);
  return makeMapDisposer(viewOverrideRegistry, key, val);
}

const activeUiScopes = new Map();

function uiScopeMatches(patterns, candidateId) {
  if (patterns === undefined) return true;
  if (!Array.isArray(patterns) || patterns.length === 0) return false;
  for (const raw of patterns) {
    const pat = String(raw || "").trim();
    if (!pat || pat === "__none__") continue;
    if (pat === "*") return true;
    if (pat.endsWith(".*")) {
      if (candidateId.startsWith(pat.slice(0, -1))) return true;
    } else if (pat === candidateId) {
      return true;
    }
  }
  return false;
}

function intersectUiPatterns(parent, child) {
  if (parent === undefined && child === undefined) return undefined;
  if (parent === undefined) return Array.from(new Set(child));
  if (child === undefined) return Array.from(new Set(parent));
  const out = [];
  const covers = (outer, inner) =>
    outer === "*" || outer === inner || (outer.endsWith(".*") && inner !== "*" && inner.startsWith(outer.slice(0, -1)));
  for (const p of parent) {
    for (const c of child) {
      if (covers(p, c) && !out.includes(c)) out.push(c);
      else if (covers(c, p) && !out.includes(p)) out.push(p);
    }
  }
  return out.length > 0 ? out : ["__none__"];
}

function narrowUiLensSpec(parent, child) {
  if (!parent && !child) return {};
  if (!parent) return { ...child };
  if (!child) return { ...parent };
  const next = { ...parent };
  if (child.origin) next.origin = child.origin;
  const entities = intersectUiPatterns(parent.entities, child.entities);
  if (entities !== undefined) next.entities = entities;
  const withTraits = intersectUiPatterns(parent.withTraits, child.withTraits);
  if (withTraits !== undefined) next.withTraits = withTraits;
  const registers = intersectUiPatterns(parent.registers, child.registers);
  if (registers !== undefined) next.registers = registers;
  const intents = intersectUiPatterns(parent.intents, child.intents);
  if (intents !== undefined) next.intents = intents;
  if (parent.scopeRefs !== undefined || child.scopeRefs !== undefined) {
    if (parent.scopeRefs === undefined) next.scopeRefs = [...child.scopeRefs];
    else if (child.scopeRefs === undefined) next.scopeRefs = [...parent.scopeRefs];
    else {
      const pSet = new Set(parent.scopeRefs.map((r) => String(r).toLowerCase()));
      const hit = child.scopeRefs.filter((r) => pSet.has(String(r).toLowerCase()));
      next.scopeRefs = hit.length > 0 ? hit : ["__none__"];
    }
  }
  if (typeof parent.maxHops === "number" && typeof child.maxHops === "number") {
    next.maxHops = Math.min(parent.maxHops, child.maxHops);
  } else if (typeof child.maxHops === "number") {
    next.maxHops = child.maxHops;
  }
  return next;
}

function createUiScope(lensSpec = {}, parentScope = null) {
  const effectiveLens = parentScope ? narrowUiLensSpec(parentScope.lens, lensSpec) : { ...lensSpec };
  const ac = new AbortController();
  let disposed = false;
  const onParentAbort = () => dispose();
  if (parentScope?.signal) {
    if (parentScope.signal.aborted) dispose();
    else parentScope.signal.addEventListener("abort", onParentAbort, { once: true });
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    ac.abort();
    if (parentScope?.signal) parentScope.signal.removeEventListener("abort", onParentAbort);
  }
  function projectState(rawState = state) {
    const srcSchema = rawState?.schema || { entities: {}, registers: {}, intents: {}, mcpTools: [] };
    const srcProj = rawState?.projection || { entities: {}, registers: {}, registerHistory: {} };
    const nextEntitiesSchema = {};
    for (const [eid, def] of Object.entries(srcSchema.entities || {})) {
      const matchName = effectiveLens.entities === undefined || uiScopeMatches(effectiveLens.entities, eid);
      const matchTrait =
        effectiveLens.withTraits === undefined ||
        (def.traits || []).some((t) => uiScopeMatches(effectiveLens.withTraits, t)) ||
        (def.appliedTraits || []).some((t) => uiScopeMatches(effectiveLens.withTraits, t.traitId));
      if (matchName && matchTrait) nextEntitiesSchema[eid] = def;
    }
    const nextRegistersSchema = {};
    for (const [rid, def] of Object.entries(srcSchema.registers || {})) {
      if (uiScopeMatches(effectiveLens.registers, rid)) nextRegistersSchema[rid] = def;
    }
    const nextIntentsSchema = {};
    for (const [iid, def] of Object.entries(srcSchema.intents || {})) {
      if (uiScopeMatches(effectiveLens.intents, iid)) nextIntentsSchema[iid] = def;
    }
    const nextEntitiesProj = {};
    const refSet = Array.isArray(effectiveLens.scopeRefs)
      ? new Set(effectiveLens.scopeRefs.map((r) => String(r).toLowerCase()))
      : null;
    for (const eid of Object.keys(nextEntitiesSchema)) {
      const bucket = srcProj.entities?.[eid] || {};
      if (!refSet) {
        nextEntitiesProj[eid] = bucket;
        continue;
      }
      const filtered = {};
      for (const [rid, rec] of Object.entries(bucket)) {
        const hit =
          refSet.has(String(rid).toLowerCase()) ||
          Object.values(rec?.data || {}).some((v) => typeof v === "string" && refSet.has(v.trim().toLowerCase()));
        if (hit) filtered[rid] = rec;
      }
      nextEntitiesProj[eid] = filtered;
    }
    const nextRegistersProj = {};
    for (const rid of Object.keys(nextRegistersSchema)) {
      nextRegistersProj[rid] = srcProj.registers?.[rid] || [];
    }
    return {
      ...rawState,
      schema: {
        ...srcSchema,
        entities: nextEntitiesSchema,
        registers: nextRegistersSchema,
        intents: nextIntentsSchema,
        mcpTools: (srcSchema.mcpTools || []).filter((t) => Boolean(nextIntentsSchema[t.intentId])),
      },
      projection: {
        ...srcProj,
        entities: nextEntitiesProj,
        registers: nextRegistersProj,
      },
    };
  }
  const scopeObj = {
    origin: effectiveLens.origin || "surface:anonymous",
    lens: effectiveLens,
    signal: ac.signal,
    get disposed() {
      return disposed;
    },
    dispose,
    narrow: (childLens) => createUiScope(childLens, scopeObj),
    projectState,
    getState: () => projectState(state),
    canDispatch: (intentId) => !disposed && uiScopeMatches(effectiveLens.intents, intentId),
    dispatchIntent: (intentId, payload) => {
      if (disposed) return Promise.reject(new Error(`UiScope "${scopeObj.origin}" has been disposed.`));
      if (!uiScopeMatches(effectiveLens.intents, intentId)) {
        return Promise.reject(new Error(`UiScope "${scopeObj.origin}" does not permit intent "${intentId}".`));
      }
      return dispatchIntent(intentId, payload);
    },
    onSignal: (topic, handler) => {
      if (disposed || typeof onSignal !== "function") return () => {};
      const off = onSignal(topic, (ev) => {
        if (!disposed) handler(ev);
      });
      ac.signal.addEventListener("abort", () => {
        if (typeof off === "function") off();
      }, { once: true });
      return off;
    },
    trackDisposer: (fn) => {
      if (typeof fn !== "function") return () => {};
      if (disposed) {
        try { fn(); } catch { /* ignore */ }
        return () => {};
      }
      let done = false;
      const run = () => {
        if (done) return;
        done = true;
        ac.signal.removeEventListener("abort", run);
        try { fn(); } catch { /* ignore */ }
      };
      ac.signal.addEventListener("abort", run, { once: true });
      return run;
    },
  };
  return scopeObj;
}

function createScopedHostApi(scope) {
  const base = window.SovereignCellUI || {};
  const wrapped = Object.create(base);
  for (const key of Object.keys(base)) {
    if (
      typeof base[key] === "function" &&
      (key.startsWith("register") || key === "injectStyle" || key === "onSignal") &&
      key !== "registerPasskey"
    ) {
      wrapped[key] = (...args) => {
        if (scope.disposed) return () => {};
        const ret = base[key](...args);
        return typeof ret === "function" ? scope.trackDisposer(ret) : ret;
      };
    }
  }
  return wrapped;
}

function mountLoadedAppUiModule(url, app, mod) {
  if (!mod || typeof mod.mountUi !== "function" || activeUiScopes.has(url)) return;
  const manifestScope = app?.scope || {};
  const allowedPrefixes = [
    `${app.id}.*`,
    "kernel.configureUi",
    ...(manifestScope.optionalBridges || []).map((id) => `${id}.*`),
  ];
  const scope = createUiScope({
    origin: `module:${app.id}`,
    intents: allowedPrefixes,
  });
  activeUiScopes.set(url, scope);
  const scopedUi = createScopedHostApi(scope);
  try {
    const maybeCleanup = mod.mountUi(scope, scopedUi);
    if (typeof maybeCleanup === "function") scope.trackDisposer(maybeCleanup);
  } catch (err) {
    console.error("Failed to mount app UI module:", url, err);
  }
}

function syncAppUiModules() {
  const apps = state.schema?.apps || [];
  const activeUrls = new Set();
  const toLoad = [];
  let remountedAny = false;
  for (const app of apps) {
    const url = app?.uiModuleUrl;
    if (typeof url !== "string" || !url.startsWith("/apps/") || url.includes("..")) continue;
    activeUrls.add(url);
    if (loadedUiModules.has(url)) {
      if (!activeUiScopes.has(url) && loadedUiModuleExports.has(url)) {
        mountLoadedAppUiModule(url, app, loadedUiModuleExports.get(url));
        remountedAny = true;
      }
      continue;
    }
    if (loadingUiModules.has(url)) continue;
    loadingUiModules.add(url);
    toLoad.push({ url, app });
  }
  // Dispose active UiScopes for apps uninstalled or absent in the current Space
  for (const [url, scope] of activeUiScopes.entries()) {
    if (!activeUrls.has(url)) {
      scope.dispose();
      activeUiScopes.delete(url);
    }
  }
  if (toLoad.length === 0) {
    if (remountedAny) {
      updateChrome();
      renderView();
    }
    return Promise.resolve();
  }
  return Promise.allSettled(
    toLoad.map(({ url, app }) =>
      import(url)
        .then((mod) => {
          loadedUiModules.add(url);
          loadedUiModuleExports.set(url, mod);
          mountLoadedAppUiModule(url, app, mod);
        })
        .catch((err) => {
          console.error("Failed to load app UI module:", url, err);
        })
        .finally(() => {
          loadingUiModules.delete(url);
        }),
    ),
  ).then(() => {
    updateChrome();
    renderView();
  });
}

// ---------- Universal Live Transclusion (<sc-record-embed>) & Text Renderer ----------
const EMBED_TOKEN_RE = /\[\[embed:(?:@([a-z0-9_-]{1,48})\/)?([a-z0-9_.-]+):([a-zA-Z0-9_.:@-]+)\]\]/gi;

class ScRecordEmbed extends HTMLElement {
  static get observedAttributes() {
    return ["cell", "entity", "record"];
  }
  connectedCallback() {
    this.render();
  }
  attributeChangedCallback() {
    if (this.isConnected) this.render();
  }
  render() {
    const rawCellAttr = (this.getAttribute("cell") || "").trim().toLowerCase();
    const entityId = this.getAttribute("entity") || "";
    const rawRecordAttr = this.getAttribute("record") || "";
    const parsedShard = parseShardedId(rawRecordAttr);
    const targetCell = rawCellAttr || parsedShard?.cellId || state.cellId;
    const rawRecordId = parsedShard ? parsedShard.rawId : rawRecordAttr;
    const isRemote = Boolean(targetCell && targetCell !== state.cellId);

    let def = null;
    let rec = null;
    let lookupRecordId = rawRecordId;

    if (!isRemote) {
      def = (state.rawSchema || state.schema)?.entities?.[entityId];
      rec = (state.rawProjection || state.projection)?.entities?.[entityId]?.[rawRecordId];
    } else {
      const shardedLookup = `@${targetCell}::${rawRecordId}`;
      if (state.projection?.entities?.[entityId]?.[shardedLookup]) {
        def = state.schema?.entities?.[entityId];
        rec = state.projection.entities[entityId][shardedLookup];
        lookupRecordId = shardedLookup;
      } else {
        const remoteSnap = mountedCellStore.get(targetCell) || remoteCellSnapshotCache.get(targetCell);
        if (!remoteSnap) {
          this.innerHTML = `<div class="chat-embed-card"><span class="shard-origin-pill mono">@${escapeHtml(targetCell)}</span> <span class="activity-meta">Loading live record…</span></div>`;
          ensureRemoteCellSnapshot(targetCell);
          return;
        }
        if (remoteSnap.status === "loading") {
          this.innerHTML = `<div class="chat-embed-card"><span class="shard-origin-pill mono">@${escapeHtml(targetCell)}</span> <span class="activity-meta">Loading live record…</span></div>`;
          return;
        }
        if (remoteSnap.status === "restricted") {
          this.innerHTML = `<div class="chat-embed-card is-missing"><span class="shard-origin-pill mono">@${escapeHtml(targetCell)}</span> <span class="mono">${escapeHtml(entityId)}:${escapeHtml(rawRecordId)}</span> <span class="badge">restricted shard</span></div>`;
          return;
        }
        def = remoteSnap.schema?.entities?.[entityId];
        rec = remoteSnap.projection?.entities?.[entityId]?.[rawRecordId];
      }
    }

    if (!def || !rec) {
      const shardTag = isRemote ? `<span class="shard-origin-pill mono">@${escapeHtml(targetCell)}</span> ` : "";
      this.innerHTML = `<div class="chat-embed-card is-missing">${shardTag}<span class="mono">${escapeHtml(entityId)}:${escapeHtml(rawRecordId)}</span> <span class="badge">unavailable</span></div>`;
      return;
    }
    const title = String(rec.data?.[def.titleField] || rawRecordId);
    const cols = (def.effectiveListColumns || def.listColumns || []).filter((c) => c.field !== def.titleField).slice(0, 3);
    const widgets = !isRemote || lookupRecordId.startsWith("@") ? renderTraitRowWidgets(def, lookupRecordId) : "";
    this.innerHTML = `
      <div class="chat-embed-card">
        <div class="chat-embed-head">
          ${isRemote ? `<span class="shard-origin-pill mono">@${escapeHtml(targetCell)}</span>` : ""}
          <span class="badge">${escapeHtml(def.label)}</span>
          <strong class="mono">${escapeHtml(title)}</strong>
          <button type="button" class="link-btn" data-sc-embed-open="1">${isRemote && !getActiveMountedWorkspaces().includes(targetCell) ? `Open @${escapeHtml(targetCell)} →` : "Open →"}</button>
        </div>
        ${
          cols.length > 0
            ? `<div class="chat-embed-fields">${cols
                .map((c) => `<span><small>${escapeHtml(c.label)}:</small> ${formatCellValue(rec.data?.[c.field], c.format, c.field, def)}</span>`)
                .join("")}</div>`
            : ""
        }
        ${widgets ? `<div class="chat-embed-foot">${widgets}</div>` : ""}
      </div>`;
    this.querySelector("[data-sc-embed-open]")?.addEventListener("click", () => {
      if (isRemote && !getActiveMountedWorkspaces().includes(targetCell)) {
        toggleMountWorkspace(targetCell);
        setTimeout(() => openRecordDrawer(entityId, `@${targetCell}::${rawRecordId}`, "details"), 180);
      } else {
        openRecordDrawer(entityId, lookupRecordId, "details");
      }
    });
    if (!isRemote || lookupRecordId.startsWith("@")) {
      mountTraitWidgets(this, def);
    }
  }
}

if (!customElements.get("sc-record-embed")) {
  customElements.define("sc-record-embed", ScRecordEmbed);
}

const IGNORED_SYSTEM_HANDLES = new Set([
  "@guest",
  "@bootstrap",
  "@team",
  "@peer",
  "@general",
  "@invited-peer",
  "@owner",
]);
const INLINE_MENTION_RE = /(^|[\s([{"'])((?:@[a-zA-Z0-9][a-zA-Z0-9_.-]{0,30}))/g;
const HANDLE_CELL_FIELDS = new Set([
  "assigneeAlias",
  "stewardAlias",
  "vouchedByAlias",
  "recipientAlias",
  "memberAliases",
  "previousAliases",
]);

function findContactByHandle(rawHandle) {
  const target = normalizeAlias(rawHandle, "");
  if (!target) return null;
  const contacts = Object.values(state.projection?.entities?.["core.contact"] || {});
  for (const rec of contacts) {
    if (normalizeAlias(rec.data?.alias, "") === target) return rec;
  }
  for (const rec of contacts) {
    const prior = String(rec.data?.previousAliases || "");
    if (!prior) continue;
    if (prior.split(",").some((p) => normalizeAlias(p, "") === target)) return rec;
  }
  return null;
}

function isHandleOnline(rawHandle) {
  const canon = normalizeAlias(rawHandle, "");
  if (!canon) return false;
  if (normalizeAlias(state.alias, "") === canon) return state.wsStatus === "online";
  return (state.presence || []).some((p) => normalizeAlias(p.alias, "") === canon);
}

function renderHandleChip(rawHandle, opts = {}) {
  const canon = normalizeAlias(rawHandle, "");
  if (!canon) return escapeHtml(String(rawHandle ?? ""));
  const hit = findContactByHandle(canon);
  const online = isHandleOnline(canon);
  const display = String(opts.label || rawHandle || canon).trim() || canon;
  const ariaLabel = hit
    ? `${display} — open 360° profile${online ? " (online)" : ""}`
    : `${display} — claim handle in Directory & Handles`;
  return `<button type="button" class="sc-handle-chip${hit ? " is-known" : " is-unclaimed"}" data-handle-jump="${escapeHtml(canon)}"${opts.preferShell ? ' data-handle-shell="1"' : ""} aria-label="${escapeHtml(ariaLabel)}">${online ? '<span class="sc-handle-live-dot" aria-hidden="true"></span>' : ""}<span>${escapeHtml(display)}</span></button>`;
}

function renderProseWithMentions(rawSegment) {
  const str = String(rawSegment || "");
  if (!str.includes("@")) return escapeHtml(str);
  let out = "";
  let cursor = 0;
  INLINE_MENTION_RE.lastIndex = 0;
  let m;
  while ((m = INLINE_MENTION_RE.exec(str)) !== null) {
    const lead = m[1] || "";
    const token = m[2] || "";
    const tokenStart = m.index + lead.length;
    if (tokenStart > cursor) {
      out += escapeHtml(str.slice(cursor, tokenStart));
    }
    out += renderHandleChip(token);
    cursor = tokenStart + token.length;
  }
  if (cursor < str.length) {
    out += escapeHtml(str.slice(cursor));
  }
  return out;
}

async function openOrClaimHandle(rawHandle, opts = {}) {
  const canon = normalizeAlias(rawHandle, "");
  if (!canon) return null;
  let hit = findContactByHandle(canon);
  if (!hit) {
    if (!state.schema?.intents?.["core.createContact"]) {
      toast(`Install Directory & Comments to manage ${canon} in Directory & Handles.`);
      return null;
    }
    try {
      await dispatchIntent("core.createContact", {
        alias: canon,
        type: canon.startsWith("#") ? "group" : "peer",
      });
      toast(`Claimed ${canon} in Directory & Handles.`, "success");
      hit = findContactByHandle(canon);
    } catch (err) {
      toast(err.message, "error");
      hit = findContactByHandle(canon);
    }
  }
  if (!hit) return null;
  setFocus({ contactId: hit.id, entityId: "core.contact", recordId: hit.id });
  if (opts.preferShell || getActiveShell()?.id === "people") {
    if (getActiveShell()?.id === "people") {
      setShellTab("home", "people");
    } else {
      await switchShell("people", false, "home", { pushReturn: true });
    }
  } else {
    openRecordDrawer("core.contact", hit.id, "details");
  }
  return hit;
}

function collectDiscoveredHandles() {
  const found = new Map();
  const selfCanon = normalizeAlias(state.alias, "");
  const onlineSet = new Set((state.presence || []).map((p) => normalizeAlias(p.alias, "")).filter(Boolean));
  if (selfCanon && state.wsStatus === "online") onlineSet.add(selfCanon);
  const tokenSet = new Set(
    (state.tokens || [])
      .filter((t) => !t.revokedAt)
      .map((t) => normalizeAlias(t.label, ""))
      .filter(Boolean),
  );

  const recordSeen = (raw, source) => {
    const canon = normalizeAlias(raw, "");
    if (!canon || canon.startsWith("#") || IGNORED_SYSTEM_HANDLES.has(canon)) return;
    if (canon !== selfCanon && /^@peer-\d+$/i.test(canon) && source !== "online" && source !== "token") return;
    if (findContactByHandle(canon)) return;
    let item = found.get(canon);
    if (!item) {
      item = {
        alias: canon,
        sources: new Set(),
        isOnline: onlineSet.has(canon),
        hasToken: tokenSet.has(canon),
        isSelf: canon === selfCanon,
      };
      found.set(canon, item);
    }
    item.sources.add(source);
  };

  const scanMentions = (text, source) => {
    const str = String(text || "");
    if (!str.includes("@")) return;
    INLINE_MENTION_RE.lastIndex = 0;
    let m;
    while ((m = INLINE_MENTION_RE.exec(str)) !== null) {
      recordSeen(m[2], source);
    }
  };

  if (selfCanon && !IGNORED_SYSTEM_HANDLES.has(selfCanon)) {
    recordSeen(selfCanon, "you");
  }
  for (const p of state.presence || []) recordSeen(p.alias, "online");
  for (const t of state.tokens || []) {
    if (!t.revokedAt) recordSeen(t.label, "token");
  }
  for (const ev of (state.events || []).slice(-120)) {
    if (ev.actorAlias) recordSeen(ev.actorAlias, "history");
  }

  const ents = state.projection?.entities || {};
  for (const [eid, recMap] of Object.entries(ents)) {
    for (const rec of Object.values(recMap || {})) {
      const data = rec?.data || {};
      for (const [key, val] of Object.entries(data)) {
        if (typeof val === "string" && key.endsWith("Alias") && val.startsWith("@")) {
          recordSeen(val, eid);
        }
      }
    }
  }
  for (const u of Object.values(ents["business.unit"] || {})) recordSeen(u.data?.stewardAlias, "units");
  for (const h of Object.values(ents["family.household"] || {})) recordSeen(h.data?.stewardAlias, "family");
  for (const inv of Object.values(ents["friends.invite"] || {})) recordSeen(inv.data?.recipientAlias, "invites");
  for (const pr of Object.values(ents["friends.project"] || {})) {
    for (const part of String(pr.data?.memberAliases || "").split(",")) recordSeen(part, "projects");
  }
  for (const c of Object.values(ents["core.contact"] || {})) {
    if (c.data?.vouchedByAlias) recordSeen(c.data.vouchedByAlias, "vouched");
  }
  for (const msg of Object.values(ents["chat.message"] || {})) {
    if (msg.data?.authorAlias) recordSeen(msg.data.authorAlias, "chat");
    scanMentions(msg.data?.body, "mentions");
  }
  for (const post of Object.values(ents["social.post"] || {})) {
    scanMentions(post.data?.body, "mentions");
  }
  for (const note of Object.values(ents["collab.note"] || {})) {
    scanMentions(note.data?.content, "notes");
  }
  for (const bucket of Object.values(ents)) {
    for (const rec of Object.values(bucket || {})) {
      for (const cm of rec.comments || []) {
        if (cm.authorAlias) recordSeen(cm.authorAlias, "comments");
        scanMentions(cm.body, "mentions");
      }
    }
  }

  return [...found.values()]
    .map((it) => ({ ...it, sources: [...it.sources] }))
    .sort(
      (a, b) =>
        Number(b.isSelf) - Number(a.isSelf) ||
        Number(b.isOnline) - Number(a.isOnline) ||
        Number(b.hasToken) - Number(a.hasToken) ||
        b.sources.length - a.sources.length ||
        a.alias.localeCompare(b.alias),
    );
}

const decryptedSealedCache = new Map();
const pendingUnsealTokens = new Set();

function renderTextWithEmbeds(rawBody, bodyClass = "chat-msg-body") {
  const text = String(rawBody || "");
  if (text.trim().startsWith("enc:v1:")) {
    const token = text.trim();
    if (decryptedSealedCache.has(token)) {
      const result = decryptedSealedCache.get(token);
      if (result === null) {
        return `<p class="${escapeHtml(bodyClass)}"><span class="badge badge-warn">🔒 E2EE</span> <span class="activity-meta">Encrypted for recipient handles</span></p>`;
      }
      return `<p class="${escapeHtml(bodyClass)}"><span class="badge badge-ok">🔒 E2EE</span> ${renderProseWithMentions(result)}</p>`;
    }
    queueClientUnseal(token);
    return `<p class="${escapeHtml(bodyClass)}"><span class="badge">🔒 E2EE</span> <span class="activity-meta">Decrypting…</span></p>`;
  }
  let lastIndex = 0;
  let proseHtml = "";
  const embeds = [];
  EMBED_TOKEN_RE.lastIndex = 0;
  let match;
  while ((match = EMBED_TOKEN_RE.exec(text)) !== null) {
    if (match.index > lastIndex) proseHtml += renderProseWithMentions(text.slice(lastIndex, match.index));
    embeds.push({ cellId: match[1] || "", entityId: match[2], recordId: match[3] });
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < text.length) proseHtml += renderProseWithMentions(text.slice(lastIndex));
  const cardsHtml = embeds
    .map(
      (e) =>
        `<sc-record-embed${e.cellId ? ` cell="${escapeHtml(e.cellId)}"` : ""} entity="${escapeHtml(e.entityId)}" record="${escapeHtml(e.recordId)}"></sc-record-embed>`,
    )
    .join("");
  return `${proseHtml.trim() ? `<p class="${escapeHtml(bodyClass)}">${proseHtml}</p>` : ""}${cardsHtml}`;
}

function renderEmbedPickerHtml(attrName = "data-insert-embed") {
  const items = [];
  for (const ent of Object.values(state.schema?.entities || {})) {
    if (ent.navHidden) continue;
    for (const rec of Object.values(state.projection?.entities?.[ent.id] || {}).slice(0, 8)) {
      const shardTag = rec._originCell && rec._originCell !== state.cellId ? ` (@${rec._originCell})` : "";
      items.push({
        token: formatEmbedToken(ent.id, rec.id, rec._originCell),
        label: `${String(rec.data?.[ent.titleField] || rec._originId || rec.id)}${shardTag}`,
        entityLabel: ent.label,
      });
    }
  }
  if (items.length === 0) {
    return `<div class="chat-embed-picker"><span class="hint">No records yet to embed.</span></div>`;
  }
  return `<div class="chat-embed-picker" role="listbox" aria-label="Embed live record block">${items
    .map(
      (it) => `<button type="button" class="filter-pill" ${attrName}="${escapeHtml(it.token)}">${escapeHtml(it.entityLabel)}: <span class="mono">${escapeHtml(it.label)}</span></button>`,
    )
    .join("")}</div>`;
}

// ---------- True Sandboxed Third-Party App Frame (<sc-sandbox-frame>) ----------
function parseSafeSandboxUrl(rawSrc) {
  if (!rawSrc || typeof rawSrc !== "string") return null;
  try {
    const parsed = new URL(rawSrc.trim(), location.origin);
    const isLocalHttp =
      parsed.protocol === "http:" &&
      parsed.origin === location.origin &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1");
    if (parsed.protocol !== "https:" && !isLocalHttp) return null;
    return parsed;
  } catch {
    return null;
  }
}

class ScSandboxFrame extends HTMLElement {
  constructor() {
    super();
    this._onMessage = this._handleMessage.bind(this);
    this._iframe = null;
    this._targetOrigin = null;
  }
  connectedCallback() {
    const rawSrc = this.getAttribute("src") || "";
    const title = this.getAttribute("title") || "Sandboxed App";
    const parsed = parseSafeSandboxUrl(rawSrc);
    if (!parsed) {
      this.innerHTML = `<p class="page-desc">Invalid or blocked sandboxed app URL (HTTPS required).</p>`;
      return;
    }
    this._targetOrigin = parsed.origin;
    this.innerHTML = `<div class="sandbox-frame-wrap">
      <div class="sandbox-frame-badge"><span class="badge">Sandboxed App</span> <span class="mono">${escapeHtml(this.getAttribute("app-id") || "external")}</span></div>
      <iframe sandbox="allow-scripts" referrerpolicy="no-referrer" title="${escapeHtml(title)}" src="${escapeHtml(parsed.toString())}"></iframe>
    </div>`;
    this._iframe = this.querySelector("iframe");
    window.addEventListener("message", this._onMessage);
    this._iframe?.addEventListener("load", () => this.pushState());
  }
  disconnectedCallback() {
    window.removeEventListener("message", this._onMessage);
  }
  pushState() {
    if (!this._iframe?.contentWindow || !this._targetOrigin) return;
    const appId = (this.getAttribute("app-id") || "").trim();
    const allowedEntities = (this.getAttribute("allowed-entities") || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const allowAllEntities = allowedEntities.includes("*");
    const rawEntities = state.rawProjection?.entities || state.projection?.entities || {};
    const scopedEntities = {};
    for (const [eid, bucket] of Object.entries(rawEntities)) {
      const ownedByApp = appId && state.schema?.entities?.[eid]?.appId === appId;
      if (allowAllEntities || ownedByApp || allowedEntities.includes(eid)) {
        const cleanBucket = {};
        for (const [rid, rec] of Object.entries(bucket || {})) {
          const hasEnc = Object.values(rec?.data || {}).some((v) => typeof v === "string" && v.startsWith("enc:v1:"));
          if (!hasEnc) cleanBucket[rid] = rec;
        }
        scopedEntities[eid] = cleanBucket;
      }
    }
    this._iframe.contentWindow.postMessage(
      {
        type: "sc:state",
        cellId: state.cellId,
        appId: appId || null,
        alias: state.alias || "@visitor",
        entities: scopedEntities,
        registers: state.projection?.registers || {},
      },
      this._targetOrigin,
    );
  }
  async _handleMessage(event) {
    if (!this._iframe || event.source !== this._iframe.contentWindow) return;
    if (this._targetOrigin && event.origin !== "null" && event.origin !== this._targetOrigin) return;
    const replyOrigin = event.origin === "null" ? "*" : this._targetOrigin || event.origin;
    const msg = event.data;
    if (!msg || typeof msg !== "object") return;
    if (msg.type === "sc:ready") {
      this.pushState();
      return;
    }
    if (msg.type === "sc:dispatch" && typeof msg.intentId === "string") {
      const intentId = msg.intentId.trim();
      const allowed = (this.getAttribute("allowed-intents") || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const intentDef = state.schema?.intents?.[intentId];
      const mutatesSigningKeys = Boolean(
        intentDef?.fields?.some((f) => f.name === "signingPubKey"),
      );
      const isProtectedNamespace = intentId.startsWith("kernel.") || mutatesSigningKeys;
      if (isProtectedNamespace || allowed.length === 0 || !allowed.includes(intentId)) {
        this._iframe.contentWindow?.postMessage(
          {
            type: "sc:ack",
            requestId: msg.requestId,
            ok: false,
            error: `Intent "${intentId}" is not permitted for this sandboxed frame.`,
          },
          replyOrigin,
        );
        return;
      }
      try {
        const res = await dispatchIntent(intentId, msg.payload || {});
        this._iframe.contentWindow?.postMessage(
          { type: "sc:ack", requestId: msg.requestId, ok: true, result: res },
          replyOrigin,
        );
      } catch (err) {
        this._iframe.contentWindow?.postMessage(
          { type: "sc:ack", requestId: msg.requestId, ok: false, error: err.message },
          replyOrigin,
        );
      }
    }
  }
}

if (!customElements.get("sc-sandbox-frame")) {
  customElements.define("sc-sandbox-frame", ScSandboxFrame);
}

function renderDeclarativeLayout(node) {
  if (!node || typeof node !== "object") return "";
  switch (node.type) {
    case "block":
      return renderBlockByChoice({ kind: node.blockKind || "inbox", entityId: node.entityId, registerId: node.registerId });
    case "embed":
      return node.entityId && node.recordId
        ? `<sc-record-embed entity="${escapeHtml(node.entityId)}" record="${escapeHtml(node.recordId)}"></sc-record-embed>`
        : "";
    case "sandbox-iframe":
      return `<sc-sandbox-frame src="${escapeHtml(node.sandboxedUrl || "")}" title="${escapeHtml(node.title || "App")}"></sc-sandbox-frame>`;
    case "stack":
      return `<div class="decl-stack">${(node.children || []).map(renderDeclarativeLayout).join("")}</div>`;
    case "split": {
      const dir = node.direction === "vertical" ? "vertical" : "horizontal";
      const ratio = Math.max(20, Math.min(80, Number(node.ratio || 50)));
      return `<div class="decl-split dir-${dir}" style="--decl-ratio:${ratio}%">${(node.children || []).map(renderDeclarativeLayout).join("")}</div>`;
    }
    default:
      return "";
  }
}

// ---------- Optimistic Offline-First Intent Queue, Conflict Quarantine & Snapshot Cache ----------
function getOfflineQueueKey(cellId = state.cellId) {
  return `sc_offline_queue_${cellId}`;
}

function getOfflineConflictKey(cellId = state.cellId) {
  return `sc_offline_conflicts_${cellId}`;
}

function loadOfflineQueue(cellId = state.cellId) {
  try {
    const raw = JSON.parse(localStorage.getItem(getOfflineQueueKey(cellId)) || "[]");
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function saveOfflineQueue(items, cellId = state.cellId) {
  try {
    localStorage.setItem(getOfflineQueueKey(cellId), JSON.stringify(items));
  } catch { /* ignore quota errors */ }
  updateOfflineQueueBadge();
}

function loadOfflineConflicts(cellId = state.cellId) {
  try {
    const raw = JSON.parse(localStorage.getItem(getOfflineConflictKey(cellId)) || "[]");
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function saveOfflineConflicts(items, cellId = state.cellId) {
  try {
    if (!items || items.length === 0) {
      localStorage.removeItem(getOfflineConflictKey(cellId));
    } else {
      localStorage.setItem(getOfflineConflictKey(cellId), JSON.stringify(items.slice(-25)));
    }
  } catch { /* ignore quota errors */ }
  updateOfflineQueueBadge();
}

function getOfflineQueueCount(cellId = state.cellId) {
  return loadOfflineQueue(cellId).length;
}

function getOfflineConflicts(cellId = state.cellId) {
  return loadOfflineConflicts(cellId);
}

function clearOfflineConflicts(cellId = state.cellId) {
  saveOfflineConflicts([], cellId);
}

function openSnapshotCacheDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open("sc_cell_snapshot_cache_v1", 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("snapshots")) {
        db.createObjectStore("snapshots", { keyPath: "cellId" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("Snapshot cache DB open failed"));
  });
}

async function saveCachedCellSnapshot(cellId, payload) {
  if (!cellId || !payload?.schema || !payload?.projection) return;
  try {
    const db = await openSnapshotCacheDb();
    // Privacy minimization: never persist access tokens or live peer presence in offline snapshot cache
    const record = {
      cellId,
      cachedAt: new Date().toISOString(),
      catalog: payload.catalog || state.catalog || [],
      packs: payload.packs || state.packs || [],
      installedAppIds: payload.installedAppIds || state.installedAppIds || [],
      installedApps: payload.installedApps || state.installedApps || [],
      accessMode: payload.accessMode || state.accessMode || "open",
      schema: payload.schema,
      projection: payload.projection,
      events: Array.isArray(payload.events) ? payload.events.slice(-200) : [],
      chain: payload.chain || null,
      envelopes: Array.isArray(payload.envelopes) ? payload.envelopes.slice(0, 100) : [],
    };
    await new Promise((resolve, reject) => {
      const tx = db.transaction("snapshots", "readwrite");
      tx.objectStore("snapshots").put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch { /* non-fatal in private browsing */ }
}

async function loadCachedCellSnapshot(cellId) {
  if (!cellId) return null;
  try {
    const db = await openSnapshotCacheDb();
    const record = await new Promise((resolve, reject) => {
      const tx = db.transaction("snapshots", "readonly");
      const req = tx.objectStore("snapshots").get(cellId);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return record;
  } catch {
    return null;
  }
}

function updateOfflineQueueBadge() {
  const btn = document.getElementById("offline-queue-btn");
  const label = document.getElementById("offline-queue-label");
  if (!btn || !label) return;
  const count = loadOfflineQueue().length;
  const conflicts = loadOfflineConflicts().length;
  btn.hidden = count === 0 && conflicts === 0;
  if (count > 0 && conflicts > 0) {
    label.textContent = `Queued (${count}) · ${conflicts} Conflict`;
  } else if (conflicts > 0) {
    label.textContent = `${conflicts} Conflict${conflicts === 1 ? "" : "s"} · Review`;
  } else {
    label.textContent = `Queued (${count}) · Sync`;
  }
}

let flushingQueue = false;
async function flushOfflineQueue() {
  if (flushingQueue || !navigator.onLine) return;
  const queue = loadOfflineQueue();
  if (queue.length === 0) return;
  flushingQueue = true;
  let synced = 0;
  const remaining = [];
  const conflicts = loadOfflineConflicts();
  let newConflicts = 0;
  for (let i = 0; i < queue.length; i += 1) {
    const entry = queue[i];
    try {
      const headers = { "Content-Type": "application/json" };
      if (entry.idempotencyKey) headers["Idempotency-Key"] = entry.idempotencyKey;
      if (typeof entry.baseSeq === "number") headers["X-Expected-Seq"] = String(entry.baseSeq);
      const res = await cellFetch(`/api/cells/${encodeURIComponent(state.cellId)}/intents`, {
        method: "POST",
        headers,
        body: JSON.stringify(entry),
      });
      if (!res.ok && res.status >= 500) {
        remaining.push(...queue.slice(i));
        break;
      }
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        conflicts.push({
          ...entry,
          rejectedAt: new Date().toISOString(),
          status: res.status,
          conflict: res.status === 409 || errBody.conflict === true,
          currentSeq: errBody.currentSeq,
          missedCount: Array.isArray(errBody.missedEvents) ? errBody.missedEvents.length : 0,
          error: errBody.error || `Rejected (${res.status})`,
        });
        newConflicts += 1;
        continue;
      }
      synced += 1;
    } catch {
      remaining.push(...queue.slice(i));
      break;
    }
  }
  saveOfflineConflicts(conflicts);
  saveOfflineQueue(remaining);
  flushingQueue = false;
  if (synced > 0) {
    toast(`Synced ${synced} offline change${synced === 1 ? "" : "s"}.`, "success");
    fetchInitialFallback();
  }
  if (newConflicts > 0) {
    const latest = conflicts[conflicts.length - 1];
    toast(
      `${newConflicts} offline change${newConflicts === 1 ? "" : "s"} conflicted (${latest?.error || "validation error"}) — click badge to review.`,
      "error",
    );
  }
}

window.addEventListener("online", () => flushOfflineQueue());

function registerSlot(name, spec) {
  const key = String(name || "").trim().toLowerCase();
  if (!/^[a-z0-9_-]{1,32}$/.test(key)) {
    throw new Error(`Invalid slot name "${name}".`);
  }
  if (!spec || typeof spec.render !== "function") {
    throw new Error(`Slot "${name}" must provide a render(entityId, ctx) function.`);
  }
  const entry = {
    name: key,
    label: String(spec.label || key),
    appliesTo: typeof spec.appliesTo === "function" ? spec.appliesTo : null,
    render: spec.render,
    mount: typeof spec.mount === "function" ? spec.mount : null,
  };
  customSlotRegistry.set(key, entry);
  return makeMapDisposer(customSlotRegistry, key, entry);
}

function listSlots() {
  return Array.from(customSlotRegistry.values()).map((s) => ({
    name: s.name,
    label: s.label,
    appliesTo: s.appliesTo,
  }));
}

function registerTraitWidget(traitId, spec) {
  if (!traitId || !spec || typeof spec.render !== "function") return () => {};
  const list = traitWidgetRegistry.get(traitId) || [];
  const next = {
    id: String(spec.id || `${traitId}:${list.length}`),
    zone: spec.zone === "entity-banner" ? "entity-banner" : "row-action",
    render: spec.render,
    mount: typeof spec.mount === "function" ? spec.mount : null,
  };
  const existingIdx = list.findIndex((w) => w.id === next.id);
  if (existingIdx >= 0) list[existingIdx] = next;
  else list.push(next);
  traitWidgetRegistry.set(traitId, list);
  let done = false;
  return () => {
    if (done) return;
    done = true;
    const cur = traitWidgetRegistry.get(traitId);
    if (!cur) return;
    const idx = cur.indexOf(next);
    if (idx >= 0) cur.splice(idx, 1);
    if (cur.length === 0) traitWidgetRegistry.delete(traitId);
  };
}

function registerWorkspaceDock(id, spec) {
  if (!id || !spec || typeof spec.render !== "function") return () => {};
  const key = String(id);
  const entry = {
    id: key,
    label: String(spec.label || id),
    badge: typeof spec.badge === "function" ? spec.badge : null,
    shouldShow: typeof spec.shouldShow === "function" ? spec.shouldShow : () => true,
    onOpenParams: typeof spec.onOpenParams === "function" ? spec.onOpenParams : null,
    render: spec.render,
  };
  dockRegistry.set(key, entry);
  return makeMapDisposer(dockRegistry, key, entry);
}

function hasDock(id) {
  return dockRegistry.has(String(id));
}

function openDock(id, params) {
  const dock = dockRegistry.get(String(id));
  if (!dock) return;
  state.dockOpen = true;
  state.activeDockId = dock.id;
  if (dock.onOpenParams && params) dock.onOpenParams(params);
  updateChrome();
}

function closeDock() {
  state.dockOpen = false;
  updateChrome();
}

function registerFormPane(id, spec) {
  if (!id || !spec || typeof spec.render !== "function") return () => {};
  const key = String(id);
  const entry = {
    id: key,
    label: String(spec.label || id),
    shouldShow: typeof spec.shouldShow === "function" ? spec.shouldShow : () => true,
    render: spec.render,
  };
  formPaneRegistry.set(key, entry);
  return makeMapDisposer(formPaneRegistry, key, entry);
}

function registerInboxProvider(id, fn) {
  if (!id || typeof fn !== "function") return () => {};
  const key = String(id);
  inboxProviderRegistry.set(key, fn);
  return () => {
    if (inboxProviderRegistry.get(key) === fn) inboxProviderRegistry.delete(key);
  };
}

function registerDiscussionProvider(id, fn) {
  if (!id || typeof fn !== "function") return () => {};
  const key = String(id);
  discussionProviderRegistry.set(key, fn);
  return () => {
    if (discussionProviderRegistry.get(key) === fn) discussionProviderRegistry.delete(key);
  };
}

function registerComposerChannel(id, spec) {
  if (!id || !spec || typeof spec.onSubmit !== "function") return () => {};
  const key = String(id);
  const entry = {
    id: key,
    label: String(spec.label || key),
    sectionTitle: spec.sectionTitle ? String(spec.sectionTitle) : "",
    submitLabel: String(spec.submitLabel || "Send"),
    placeholder: String(spec.placeholder || "Write a message…"),
    rows: Number(spec.rows ?? 2),
    submitOnEnter: spec.submitOnEnter === true,
    order: Number(spec.order ?? 50),
    isAvailable: typeof spec.isAvailable === "function" ? spec.isAvailable : () => true,
    renderFields: typeof spec.renderFields === "function" ? spec.renderFields : () => "",
    onSubmit: spec.onSubmit,
  };
  composerChannelRegistry.set(key, entry);
  return () => {
    if (composerChannelRegistry.get(key) === entry) composerChannelRegistry.delete(key);
  };
}

function registerActivityProvider(id, fn) {
  if (!id || typeof fn !== "function") return () => {};
  const key = String(id);
  activityProviderRegistry.set(key, fn);
  return () => {
    if (activityProviderRegistry.get(key) === fn) activityProviderRegistry.delete(key);
  };
}

function registerSiteCardDecorator(id, fn) {
  if (!id || typeof fn !== "function") return () => {};
  const key = String(id);
  siteCardDecoratorRegistry.set(key, fn);
  return () => {
    if (siteCardDecoratorRegistry.get(key) === fn) siteCardDecoratorRegistry.delete(key);
  };
}

function registerSiteArticleSource(id, fn) {
  if (!id || typeof fn !== "function") return () => {};
  const key = String(id);
  siteArticleSourceRegistry.set(key, fn);
  return () => {
    if (siteArticleSourceRegistry.get(key) === fn) siteArticleSourceRegistry.delete(key);
  };
}

function registerSiteActionDefault(id, spec) {
  if (!id || !spec) return () => {};
  const key = String(id);
  const entry = { id: key, ...spec };
  siteActionDefaultRegistry.set(key, entry);
  return makeMapDisposer(siteActionDefaultRegistry, key, entry);
}

function registerBlockRenderer(kind, spec) {
  if (!kind || !spec || typeof spec.render !== "function") return () => {};
  const key = String(kind);
  const entry = {
    kind: key,
    label: String(spec.label || kind),
    appliesTo: typeof spec.appliesTo === "function" ? spec.appliesTo : () => true,
    render: spec.render,
    mount: typeof spec.mount === "function" ? spec.mount : null,
  };
  blockRendererRegistry.set(key, entry);
  return makeMapDisposer(blockRendererRegistry, key, entry);
}

function registerViewWrapper(id, fn) {
  if (!id || typeof fn !== "function") return () => {};
  const key = String(id);
  viewWrapperRegistry.set(key, fn);
  return makeMapDisposer(viewWrapperRegistry, key, fn);
}

function registerTopbarWidget(id, spec) {
  if (!id || !spec || typeof spec.render !== "function") return () => {};
  const key = String(id);
  const entry = {
    id: key,
    order: Number(spec.order ?? 50),
    shouldShow: typeof spec.shouldShow === "function" ? spec.shouldShow : () => true,
    render: spec.render,
    mount: typeof spec.mount === "function" ? spec.mount : null,
  };
  topbarWidgetRegistry.set(key, entry);
  return makeMapDisposer(topbarWidgetRegistry, key, entry);
}

function renderTopbarWidgets() {
  const host = document.getElementById("topbar-widgets");
  if (!host) return;
  const eligible = Array.from(topbarWidgetRegistry.values())
    .filter((w) => {
      try { return Boolean(w.shouldShow(state)); } catch { return false; }
    })
    .sort((a, b) => a.order - b.order);

  const keepIds = new Set(eligible.map((w) => w.id));
  for (const child of Array.from(host.children)) {
    const wid = child.dataset?.topbarWidget;
    if (!wid || !keepIds.has(wid)) child.remove();
  }

  for (const w of eligible) {
    let slot = host.querySelector(`[data-topbar-widget="${CSS.escape(w.id)}"]`);
    if (!slot) {
      slot = document.createElement("div");
      slot.className = "topbar-widget-slot";
      slot.dataset.topbarWidget = w.id;
      host.appendChild(slot);
    }
    try {
      const html = w.render(state, slot);
      if (typeof html === "string") {
        slot.innerHTML = html;
      }
      if (w.mount) w.mount(slot, state);
    } catch { /* isolate topbar widget errors */ }
  }
}

function registerRecordSection(id, spec) {
  if (!id || !spec || typeof spec.render !== "function") return () => {};
  const key = String(id);
  const entry = {
    id: key,
    order: Number(spec.order ?? 50),
    shouldShow: typeof spec.shouldShow === "function" ? spec.shouldShow : () => true,
    render: spec.render,
    mount: typeof spec.mount === "function" ? spec.mount : null,
  };
  recordSectionRegistry.set(key, entry);
  return makeMapDisposer(recordSectionRegistry, key, entry);
}

function registerShellTopicBridge(topic, spec) {
  if (!topic || !spec || !spec.shellId) return () => {};
  const key = String(topic);
  const entry = {
    shellId: String(spec.shellId),
    tabNames: Array.isArray(spec.tabNames) ? spec.tabNames.map(String) : [],
    externalTabs: spec.externalTabs && typeof spec.externalTabs === "object" ? { ...spec.externalTabs } : {},
  };
  shellTopicRegistry.set(key, entry);
  return makeMapDisposer(shellTopicRegistry, key, entry);
}

function registerBoardLaneHandler(entityId, spec) {
  if (!entityId || !spec) return () => {};
  const key = String(entityId);
  const entry = {
    canMove: typeof spec.canMove === "function" ? spec.canMove : null,
    transition: typeof spec.transition === "function" ? spec.transition : null,
  };
  boardLaneHandlerRegistry.set(key, entry);
  return makeMapDisposer(boardLaneHandlerRegistry, key, entry);
}

function registerOverviewQuickBar(id, spec) {
  if (!id || !spec || typeof spec.render !== "function") return () => {};
  const key = String(id);
  const entry = {
    id: key,
    order: Number(spec.order ?? 50),
    shouldShow: typeof spec.shouldShow === "function" ? spec.shouldShow : () => true,
    render: spec.render,
    mount: typeof spec.mount === "function" ? spec.mount : null,
  };
  overviewQuickBarRegistry.set(key, entry);
  return makeMapDisposer(overviewQuickBarRegistry, key, entry);
}

function registerEntityUpdateSpec(entityId, spec) {
  if (!entityId || !spec?.intentId || !spec?.idField) return () => {};
  const key = String(entityId);
  const prev = ENTITY_UPDATE_INTENT_MAP[key];
  const hadPrev = Object.prototype.hasOwnProperty.call(ENTITY_UPDATE_INTENT_MAP, key);
  const entry = {
    intentId: String(spec.intentId),
    idField: String(spec.idField),
  };
  ENTITY_UPDATE_INTENT_MAP[key] = entry;
  let done = false;
  return () => {
    if (done) return;
    done = true;
    if (ENTITY_UPDATE_INTENT_MAP[key] !== entry) return;
    if (hadPrev) ENTITY_UPDATE_INTENT_MAP[key] = prev;
    else delete ENTITY_UPDATE_INTENT_MAP[key];
  };
}

function registerShareEnvelopeBuilder(id, spec) {
  if (!id || !spec || typeof spec.build !== "function") return () => {};
  const key = String(id);
  const entry = {
    id: key,
    order: Number(spec.order ?? 50),
    build: spec.build,
  };
  shareEnvelopeRegistry.set(key, entry);
  return makeMapDisposer(shareEnvelopeRegistry, key, entry);
}

function sendSignal(topic, roomKey, payload = {}) {
  return sendWs({
    type: "ephemeral:signal",
    topic: String(topic || "").slice(0, 64),
    roomKey: String(roomKey || "#general").slice(0, 128),
    payload,
  });
}

function onSignal(topic, listener) {
  if (!topic || typeof listener !== "function") return () => {};
  const set = signalListenerRegistry.get(topic) || new Set();
  set.add(listener);
  signalListenerRegistry.set(topic, set);
  return () => set.delete(listener);
}

function emitSignal(msg) {
  const set = signalListenerRegistry.get(msg.topic);
  if (!set) return;
  for (const fn of set) {
    try { fn(msg); } catch { /* isolate listener errors */ }
  }
}

function getTraitWidgets(entityDef, zone) {
  const result = [];
  if (!entityDef?.appliedTraits) return result;
  for (const applied of entityDef.appliedTraits) {
    const list = traitWidgetRegistry.get(applied.traitId) || [];
    for (const w of list) {
      if (w.zone === zone) result.push(w);
    }
  }
  return result;
}

function renderTraitRowWidgets(entityDef, recordId) {
  const widgets = getTraitWidgets(entityDef, "row-action");
  if (widgets.length === 0) return "";
  return widgets
    .map((w) => w.render({ entityId: entityDef.id, recordId, def: entityDef, state }))
    .join("");
}

function renderTraitEntityBanners(entityDef) {
  const widgets = getTraitWidgets(entityDef, "entity-banner");
  if (widgets.length === 0) return "";
  return widgets
    .map((w) => w.render({ entityId: entityDef.id, def: entityDef, state }))
    .join("");
}

function mountTraitWidgets(root, entityDef) {
  if (!root || !entityDef) return;
  for (const w of [...getTraitWidgets(entityDef, "row-action"), ...getTraitWidgets(entityDef, "entity-banner")]) {
    if (w.mount) {
      try { w.mount(root, { entityId: entityDef.id, def: entityDef, state }); } catch { /* ignore */ }
    }
  }
}

function setWorkspaceMode(mode) {
  if (!["standard", "chat-first", "workbench"].includes(mode)) return;
  state.workspaceMode = mode;
  try { localStorage.setItem("sc_workspace_mode", mode); } catch { /* ignore */ }
  if (
    (mode === "chat-first" || mode === "workbench") &&
    (state.schema?.apps?.length ?? 0) > 0 &&
    ["apps", "schema", "events"].includes(state.activeView)
  ) {
    state.activeView = "overview";
    const url = new URL(location.href);
    url.pathname = "/";
    url.searchParams.set("cell", state.cellId);
    url.searchParams.set("view", "overview");
    history.replaceState({ cellId: state.cellId, view: "overview" }, "", url);
  }
  updateChrome();
  renderView();
}

// ---------- Accessible Clipboard, 1-Click Invite, 1-Click DM & Pack Space Helpers ----------
const copyFeedbackTimers = new WeakMap();
let lastAnnouncedCopyMsg = "";

function legacyClipboardCopy(text) {
  const previousFocus = document.activeElement;
  const field = Object.assign(document.createElement("textarea"), { value: text });
  field.setAttribute("readonly", "");
  field.style.cssText = "position:fixed;inset-block-start:0;opacity:0";
  document.body.append(field);
  field.select();
  try {
    return document.execCommand("copy");
  } finally {
    field.remove();
    previousFocus?.focus?.({ preventScroll: true });
  }
}

async function writeClipboardRaw(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return Boolean(legacyClipboardCopy(text));
  }
}

function reportCopyStatus(button, ok, successLabel = "Copied") {
  if (!button) return;
  const tip =
    button.nextElementSibling && button.nextElementSibling.classList?.contains("sc-copy-tip")
      ? button.nextElementSibling
      : null;
  clearTimeout(copyFeedbackTimers.get(button));
  button.removeAttribute("data-copied");
  button.removeAttribute("data-failed");
  let message = ok ? successLabel : "Copy failed";
  if (message === lastAnnouncedCopyMsg) message += "\u00A0";
  lastAnnouncedCopyMsg = message;
  if (tip) tip.textContent = "";
  void button.offsetWidth;
  button.setAttribute(ok ? "data-copied" : "data-failed", "");
  if (tip) {
    requestAnimationFrame(() => {
      tip.textContent = message;
    });
  }
  copyFeedbackTimers.set(
    button,
    setTimeout(() => {
      button.removeAttribute("data-copied");
      button.removeAttribute("data-failed");
      if (tip) tip.textContent = "";
    }, 2200),
  );
}

async function copyTextWithFeedback(text, button = null, successLabel = "Copied") {
  const clean = String(text || "").trim();
  if (!clean) return false;
  const ok = await writeClipboardRaw(clean);
  reportCopyStatus(button, ok, successLabel);
  return ok;
}

async function handleInvokerCopy(button, target) {
  if (!button || !target) return;
  const text = target.matches?.("input, textarea") ? target.value : (target.innerText || target.textContent || "").trim();
  if (!text) return;
  await copyTextWithFeedback(text, button, "Copied");
}

if ("CommandEvent" in window) {
  document.addEventListener(
    "command",
    (event) => {
      if (typeof event.command === "string" && event.command.startsWith("--copy")) {
        handleInvokerCopy(event.source, event.target);
      }
    },
    true,
  );
} else {
  document.addEventListener("click", (event) => {
    if (event.defaultPrevented) return;
    const button = event.target?.closest?.('button[command^="--copy"]');
    if (!button) return;
    const targetId = button.getAttribute("commandfor");
    const target = targetId ? document.getElementById(targetId) : null;
    if (target) handleInvokerCopy(button, target);
  });
}

function focusLatestChatComposer() {
  requestAnimationFrame(() => {
    const inputs = Array.from(document.querySelectorAll("textarea.sc-chat-input"));
    const visible = inputs.find((el) => el.offsetParent !== null) || inputs[inputs.length - 1];
    visible?.focus({ preventScroll: true });
  });
}

async function openChatRoom(spec = {}) {
  const roomKey = String(spec.roomKey || "#general").trim() || "#general";
  const roomLabel = String(spec.roomLabel || roomKey).trim() || roomKey;
  const scopeKind = String(spec.scopeKind || (roomKey.startsWith("record:") ? "record" : "workspace"));
  const targetEntityId = String(spec.targetEntityId || "");
  const targetRecordId = String(spec.targetRecordId || "");
  const preferTab = Boolean(spec.preferTab);

  // If Core Chat isn't installed yet in a custom workspace, install it seamlessly or fall back to record drawer comments
  if (!state.schema?.entities?.["chat.message"]) {
    if (state.schema?.intents?.["kernel.installApp"]) {
      try {
        await dispatchIntent("kernel.installApp", { appId: "chat", autoInstallDeps: true });
      } catch {
        if (targetEntityId && targetRecordId) {
          openCommentsDialog(targetEntityId, targetRecordId);
        }
        return;
      }
    } else if (targetEntityId && targetRecordId) {
      openCommentsDialog(targetEntityId, targetRecordId);
      return;
    }
  }

  state.activeChatRoom = {
    roomKey,
    roomLabel,
    scopeKind,
    targetEntityId,
    targetRecordId,
    inlineOpen: true,
    openedAt: Date.now(),
  };
  setFocus({
    roomKey,
    ...(targetEntityId && targetRecordId ? { entityId: targetEntityId, recordId: targetRecordId } : {}),
  });

  const activeShell = getActiveShell();
  const inFullShell = Boolean(activeShell && !isSystemUtilityView(state.activeView));

  if (inFullShell && activeShell) {
    if (activeShell.id === "messenger") {
      renderView();
      focusLatestChatComposer();
      return;
    }
    if (listEligibleShells().some((s) => s.id === "messenger")) {
      await switchShell("messenger", false, "home", { pushReturn: true });
      focusLatestChatComposer();
      return;
    }
  }

  if (!inFullShell && hasDock("chat") && state.activeView !== "entity:chat.channel") {
    openDock("chat", state.activeChatRoom);
    focusLatestChatComposer();
    return;
  }

  if (state.schema?.entities?.["chat.channel"]) {
    navigateTo("entity:chat.channel");
    focusLatestChatComposer();
    return;
  }

  renderView();
  focusLatestChatComposer();
}

function buildInviteUrl(secret, opts = {}) {
  const url = new URL(location.origin);
  url.pathname = "/";
  url.searchParams.set("cell", opts.cellId || state.cellId);
  if (opts.shell) url.searchParams.set("shell", opts.shell);
  else if (state.schema?.entities?.["friends.circle"]) url.searchParams.set("shell", "crew");
  if (opts.inviteId) url.searchParams.set("invite", opts.inviteId);
  if (opts.peerAlias) url.searchParams.set("peer", opts.peerAlias);
  if (opts.projectRef) url.searchParams.set("project", opts.projectRef);
  if (opts.roomKey) url.searchParams.set("room", opts.roomKey);
  if (secret) {
    const fragKey = opts.preset === "pair_device" ? "pair" : "invite";
    url.hash = `${fragKey}=${encodeURIComponent(secret)}`;
  }
  return url.toString();
}

async function createCredential(spec = {}) {
  const res = await cellFetch(`/api/cells/${encodeURIComponent(state.cellId)}/tokens`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      label: spec.label || "@invited-peer",
      scopes: Array.isArray(spec.scopes) && spec.scopes.length ? spec.scopes : ["write"],
      ...(Array.isArray(spec.allowedIntents) && spec.allowedIntents.length ? { allowedIntents: spec.allowedIntents } : {}),
      ...(spec.preset ? { preset: spec.preset } : {}),
      ...(spec.policy ? { policy: spec.policy } : {}),
      actor: { alias: state.alias },
    }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.ok) {
    throw new Error(json.error || "Could not create credential.");
  }
  state.tokens = json.tokens || state.tokens;
  state.accessMode = json.accessMode || state.accessMode;
  state.lastCreatedTokenSecret = json.secret || null;
  updateChrome();
  renderView();
  return json;
}

async function updateCredentialPolicy(tokenId, patch = {}) {
  const res = await cellFetch(
    `/api/cells/${encodeURIComponent(state.cellId)}/tokens/${encodeURIComponent(tokenId)}/policy`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    },
  );
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.ok) {
    throw new Error(json.error || "Could not update credential policy.");
  }
  if (json.tokens) state.tokens = json.tokens;
  if (json.accessAlerts) state.accessAlerts = json.accessAlerts;
  updateChrome();
  renderView();
  return json;
}

async function revokeCredential(tokenId) {
  const res = await cellFetch(
    `/api/cells/${encodeURIComponent(state.cellId)}/tokens/${encodeURIComponent(tokenId)}`,
    { method: "DELETE" },
  );
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.ok) {
    throw new Error(json.error || "Could not revoke credential.");
  }
  if (json.tokens) state.tokens = json.tokens;
  if (json.accessAlerts) state.accessAlerts = json.accessAlerts;
  updateChrome();
  renderView();
  return json;
}

async function fetchAccessLog(limit = 200) {
  const res = await cellFetch(
    `/api/cells/${encodeURIComponent(state.cellId)}/access-log?limit=${encodeURIComponent(String(limit))}`,
  );
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.ok) {
    throw new Error(json.error || "Could not load access log.");
  }
  if (json.summary) state.accessAlerts = json.summary;
  if (json.tokens) state.tokens = json.tokens;
  updateChrome();
  return json;
}

// ---------- Generic Layer-7 App Lifecycle Hooks, Site Actions & App Storage Client ----------
const lifecycleHookRegistry = new Map();
const siteActionRegistry = new Map();

function registerLifecycleHook(id, spec) {
  if (!id || !spec || typeof spec !== "object") return () => {};
  const key = String(id);
  const entry = {
    id: key,
    appId: String(spec.appId || ""),
    onStateUpdate: typeof spec.onStateUpdate === "function" ? spec.onStateUpdate : null,
    onNavigate: typeof spec.onNavigate === "function" ? spec.onNavigate : null,
    onWorkspaceChange: typeof spec.onWorkspaceChange === "function" ? spec.onWorkspaceChange : null,
    onDispose: typeof spec.onDispose === "function" ? spec.onDispose : null,
  };
  lifecycleHookRegistry.set(key, entry);
  notifyLifecycleHooks("state");
  return makeMapDisposer(lifecycleHookRegistry, key, entry);
}

function notifyLifecycleHooks(eventKind) {
  const installed = new Set(state.installedAppIds || []);
  for (const [key, hook] of Array.from(lifecycleHookRegistry.entries())) {
    if (hook.appId && !installed.has(hook.appId)) {
      if (hook.onDispose) {
        try {
          hook.onDispose(state);
        } catch {
          // ignore
        }
      }
      lifecycleHookRegistry.delete(key);
      continue;
    }
    const fn =
      eventKind === "navigate"
        ? hook.onNavigate
        : eventKind === "workspace"
          ? hook.onWorkspaceChange
          : hook.onStateUpdate;
    if (fn) {
      try {
        fn(state);
      } catch {
        // never interrupt host navigation
      }
    }
  }
}

function registerSiteAction(id, spec) {
  if (!id || !spec || typeof spec.onClick !== "function") return () => {};
  const key = String(id);
  const entry = {
    id: key,
    appId: String(spec.appId || ""),
    label: String(spec.label || id),
    title: String(spec.title || ""),
    visitorVisible: Boolean(spec.visitorVisible),
    order: Number(spec.order ?? 50),
    shouldShow: typeof spec.shouldShow === "function" ? spec.shouldShow : () => true,
    onClick: spec.onClick,
  };
  siteActionRegistry.set(key, entry);
  return makeMapDisposer(siteActionRegistry, key, entry);
}

function listSiteActions(visitorMode = false) {
  const installed = new Set(state.installedAppIds || []);
  return Array.from(siteActionRegistry.values())
    .filter((a) => {
      if (a.appId && !installed.has(a.appId)) return false;
      if (visitorMode && !a.visitorVisible) return false;
      try {
        return Boolean(a.shouldShow(state, visitorMode));
      } catch {
        return false;
      }
    })
    .sort((a, b) => a.order - b.order);
}

function getAppStorageClient(appId) {
  const cleanApp = encodeURIComponent(String(appId || ""));
  const base = () => `/api/cells/${encodeURIComponent(state.cellId)}/apps/${cleanApp}`;
  const blobUrl = (blobKey) => {
    const raw = `${base()}/blobs/${encodeURIComponent(blobKey)}`;
    const tok = getCellToken(state.cellId);
    return tok ? `${raw}?token=${encodeURIComponent(tok)}` : raw;
  };
  return {
    async listStreams(namespace, limit = 80) {
      const res = await cellFetch(`${base()}/streams/${encodeURIComponent(namespace)}?limit=${encodeURIComponent(String(limit))}`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) throw new Error(json.error || "Could not list app streams.");
      return json;
    },
    async appendStream(namespace, streamKey, body, opts = {}) {
      const url = `${base()}/streams/${encodeURIComponent(namespace)}/${encodeURIComponent(streamKey)}`;
      const res = await cellFetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        keepalive: Boolean(opts.keepalive),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) throw new Error(json.error || "Could not append to app stream.");
      return json;
    },
    async getStream(namespace, streamKey, kind = "") {
      const qs = kind ? `?kind=${encodeURIComponent(kind)}` : "";
      const res = await cellFetch(`${base()}/streams/${encodeURIComponent(namespace)}/${encodeURIComponent(streamKey)}${qs}`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) throw new Error(json.error || "Could not load app stream.");
      return json;
    },
    async listStreamItems(namespace, { kind = "", limit = 2000 } = {}) {
      const qs = new URLSearchParams();
      if (kind) qs.set("kind", String(kind));
      if (limit) qs.set("limit", String(limit));
      const res = await cellFetch(`${base()}/streams/${encodeURIComponent(namespace)}/_items?${qs.toString()}`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) throw new Error(json.error || "Could not list stream items.");
      return json;
    },
    async deleteStream(namespace, streamKey) {
      const res = await cellFetch(`${base()}/streams/${encodeURIComponent(namespace)}/${encodeURIComponent(streamKey)}`, {
        method: "DELETE",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) throw new Error(json.error || "Could not delete app stream.");
      return json;
    },
    async clearNamespace(namespace) {
      const res = await cellFetch(`${base()}/streams/${encodeURIComponent(namespace)}`, { method: "DELETE" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) throw new Error(json.error || "Could not clear stream namespace.");
      return json;
    },
    async uploadBlob(blobKey, blobOrBuf, opts = {}) {
      const mime = opts.mime || blobOrBuf?.type || "application/octet-stream";
      const headers = {
        "Content-Type": mime,
        "X-Blob-Mime": mime,
      };
      if (opts.meta) headers["X-Blob-Meta"] = JSON.stringify(opts.meta);
      const res = await cellFetch(`${base()}/blobs/${encodeURIComponent(blobKey)}`, {
        method: "POST",
        headers,
        body: blobOrBuf,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) throw new Error(json.error || "Could not upload blob.");
      return json;
    },
    getBlobUrl: blobUrl,
    async deleteBlob(blobKey) {
      const res = await cellFetch(`${base()}/blobs/${encodeURIComponent(blobKey)}`, { method: "DELETE" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) throw new Error(json.error || "Could not delete blob.");
      return json;
    },
    async clearBlobs() {
      const res = await cellFetch(`${base()}/blobs`, { method: "DELETE" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) throw new Error(json.error || "Could not clear app blobs.");
      return json;
    },
  };
}

async function setAccessMode(nextMode) {
  const res = await cellFetch(`/api/cells/${encodeURIComponent(state.cellId)}/access`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ accessMode: nextMode }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.ok) {
    throw new Error(json.error || "Could not update access mode.");
  }
  state.accessMode = json.accessMode;
  if (json.tokens) state.tokens = json.tokens;
  updateChrome();
  renderView();
  return json;
}

async function redeemInviteSecret(tokenSecret, targetCellId = state.cellId) {
  const id = await ensureCryptoIdentity();
  const hints = getClientDeviceHints();
  const res = await fetch(`/api/cells/${encodeURIComponent(targetCellId)}/invites/redeem`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      token: tokenSecret,
      deviceDid: id?.did || undefined,
      platformLabel: hints?.platformLabel || undefined,
      formFactor: hints?.formFactor || "desktop",
      alias: state.alias,
    }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.ok) {
    state.authError = json.error || "Invite link could not be redeemed on this device.";
    state.pendingApproval = false;
    return { ok: false, status: res.status, error: state.authError, code: json.code };
  }
  if (json.pendingApproval) {
    state.pendingApproval = true;
    state.pendingApprovalMessage = json.message || "Request sent — waiting for workspace admin approval.";
    state.authError = null;
    return { ok: true, pendingApproval: true, json };
  }
  state.pendingApproval = false;
  state.pendingApprovalMessage = "";
  state.authError = null;
  return { ok: true, pendingApproval: false, json };
}

async function oneClickInvite(spec = {}, triggerBtn = null) {
  const rawHandle = String(spec.recipientAlias || "").trim();
  const recipientAlias = rawHandle ? normalizeAlias(rawHandle) : "";
  const recipientRef = String(spec.recipientRef || "").trim();
  const closeness = String(spec.closeness || "acquaintance").trim() || "acquaintance";
  const projectRef = String(spec.projectRef || "").trim();
  const circleRef = String(spec.circleRef || "").trim();
  const note = String(spec.note || "").trim();
  let roomKey = String(spec.roomKey || "").trim();
  let inviteId = String(spec.inviteId || "").trim();

  if (!roomKey) {
    if (projectRef) roomKey = `record:friends.project:${projectRef}`;
    else if (recipientRef) roomKey = `record:core.contact:${recipientRef}`;
    else roomKey = "#general";
  }

  // Record verifiable invite event when a peer handle is supplied and friends.sendInvite is available
  if (recipientAlias && !spec.skipIntent && state.schema?.intents?.["friends.sendInvite"]) {
    try {
      const res = await dispatchIntent("friends.sendInvite", {
        recipientAlias,
        closeness,
        ...(recipientRef ? { recipientRef } : {}),
        ...(projectRef ? { projectRef } : {}),
        ...(circleRef ? { circleRef } : {}),
        ...(roomKey ? { roomKey } : {}),
        ...(note ? { note } : {}),
        effectiveDate: todayIso(),
      });
      if (res?.events?.[0]?.id) {
        inviteId = String(res.events[0].id);
      }
      const createdInvite = inviteId ? state.projection?.entities?.["friends.invite"]?.[inviteId] : null;
      if (createdInvite?.data?.roomKey) {
        roomKey = String(createdInvite.data.roomKey);
      }
    } catch (err) {
      toast(err.message, "error");
      reportCopyStatus(triggerBtn, false);
      return { ok: false, error: err.message };
    }
  }

  // If this workspace is token-locked, automatically mint a single-use invite token so 1-click entry works seamlessly
  let mintedSecret = "";
  const chosenPreset = spec.preset || "invite_single";
  if (state.accessMode === "token-required") {
    try {
      const tokRes = await cellFetch(`/api/cells/${encodeURIComponent(state.cellId)}/tokens`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: recipientAlias || "@invited-peer",
          scopes: Array.isArray(spec.scopes) && spec.scopes.length ? spec.scopes : ["write"],
          preset: chosenPreset,
          ...(spec.policy ? { policy: spec.policy } : {}),
          actor: { alias: state.alias },
        }),
      });
      const tokJson = await tokRes.json();
      if (tokRes.ok && tokJson?.secret) {
        mintedSecret = String(tokJson.secret);
        state.tokens = tokJson.tokens || state.tokens;
      }
    } catch { /* fall back to standard link if user lacks admin scope */ }
  }

  const linkText = buildInviteUrl(mintedSecret, {
    preset: chosenPreset,
    inviteId,
    peerAlias: recipientAlias,
    projectRef,
    roomKey,
  });
  const copied = await copyTextWithFeedback(linkText, triggerBtn, "Invite copied");
  const targetDesc = recipientAlias
    ? `${recipientAlias}${projectRef ? ` → ${resolveRefAlias("friends.project", projectRef)}` : ""}`
    : projectRef
      ? resolveRefAlias("friends.project", projectRef)
      : `@${state.cellId}`;
  toast(
    copied
      ? `1-click invite link copied for ${targetDesc}!`
      : `Invite ready: ${linkText}`,
    copied ? "success" : "info",
  );
  return { ok: copied, url: linkText, inviteId };
}

async function maybeRedeemPendingInvite() {
  const pending = state.pendingInvite;
  if (!pending || pending.redeemed || !state.schema || !state.projection) return;
  pending.redeemed = true;

  if (pending.inviteId && state.schema.intents?.["friends.acceptInvite"]) {
    const inviteRec = state.projection.entities?.["friends.invite"]?.[pending.inviteId];
    if (inviteRec && inviteRec.data?.status === "sent") {
      try {
        await dispatchIntent("friends.acceptInvite", {
          inviteId: pending.inviteId,
          note: `Joined as ${state.alias}`,
          effectiveDate: todayIso(),
        });
      } catch { /* ignore if read-only */ }
    }
  } else if (pending.projectId && state.schema.intents?.["friends.joinProject"]) {
    const projRec = state.projection.entities?.["friends.project"]?.[pending.projectId];
    if (projRec) {
      const existingMembers = String(projRec.data?.memberAliases || "").toLowerCase();
      if (!existingMembers.includes(state.alias.toLowerCase())) {
        try {
          await dispatchIntent("friends.joinProject", {
            projectId: pending.projectId,
            memberAlias: state.alias,
            effectiveDate: todayIso(),
          });
        } catch { /* ignore if read-only */ }
      }
    }
  }

  if (pending.peerAlias && state.schema.intents?.["core.createContact"] && !findContactByHandle(pending.peerAlias)) {
    try {
      await dispatchIntent("core.createContact", {
        alias: normalizeAlias(pending.peerAlias),
        type: "peer",
        notes: "Joined via invite link.",
      });
    } catch { /* ignore if read-only or already exists */ }
  }

  const cleanUrl = new URL(location.href);
  cleanUrl.searchParams.delete("invite");
  cleanUrl.searchParams.delete("peer");
  history.replaceState({ cellId: state.cellId, view: state.activeView }, "", cleanUrl);

  if (pending.peerAlias || pending.projectId || pending.inviteId) {
    const projLabel = pending.projectId ? ` · ${resolveRefAlias("friends.project", pending.projectId)}` : "";
    toast(`Welcome ${state.alias} to @${state.cellId}${projLabel}!`, "success");
  }
}

const PACK_DEFAULT_SHELL = {
  social: "social",
  family: "family",
  friends: "crew",
  business: "operations",
  projects: "projects",
  tribal: "assembly",
  trade: "market",
  "family-barter": "barter",
  site: "site",
  tour: "tour",
  devices: "devices",
};

async function activateCatalogExperience(appId, shellId) {
  if (!appId || !shellId) return;
  try {
    await dispatchIntent("kernel.installApp", { appId, autoInstallDeps: true });
    await syncAppUiModules();
    await switchShell(shellId, false, "home");
    const sh = getActiveShell();
    toast(`Activated ${sh?.label || shellId} experience.`, "success");
  } catch (err) {
    toast(err.message || `Could not activate ${shellId}.`, "error");
  }
}

async function launchQuickPackSpace(packId = "friends", customSlug = "", includeSampleData = false) {
  delete document.documentElement.dataset.siteVisitor;
  let slug = slugifyWorkspace(customSlug);
  if (!slug) {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    const prefix = packId === "friends" ? "friends" : packId;
    slug = `${prefix}-${arr[0].toString(36).slice(0, 5)}`;
  }
  switchWorkspace(slug);
  try {
    const res = await cellFetch(`/api/cells/${encodeURIComponent(slug)}/packs/${encodeURIComponent(packId)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ actor: { alias: state.alias }, includeSampleData }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || `Could not start ${packId} space.`);
    if (json.state && state.cellId === slug) {
      state.catalog = json.state.catalog || state.catalog;
      if (json.state.packs) state.packs = json.state.packs;
      state.installedAppIds = json.state.installedAppIds || [];
      state.events = json.state.events || [];
      state.chain = json.state.chain;
      state.liveDrafts = json.state.liveDrafts || {};
      applyPrimaryCellSnapshot(json.state.schema, json.state.projection);
      state.activeView = "overview";
      applyCellUiConfig();
      const preferredShell = PACK_DEFAULT_SHELL[packId];
      if (preferredShell) {
        state.shellOverride = preferredShell;
        state.shellTabs[`${slug}:${preferredShell}`] = "home";
        saveJsonStorage("sc_shell_tabs", state.shellTabs);
      }
      await syncAppUiModules();
      syncMountedWorkspaces();
      ensureValidActiveView();
      syncUrlViewAndSplit(true);
      updateChrome();
      renderView();
    }
    toast(`Started @${slug} (${json.pack?.label || packId})!`, "success");
    return { ok: true, cellId: slug };
  } catch (err) {
    toast(err.message, "error");
    return { ok: false, error: err.message };
  }
}

async function launchCustomAppsSpace(appIds = [], customSlug = "", includeSampleData = false) {
  delete document.documentElement.dataset.siteVisitor;
  const cleanApps = Array.isArray(appIds)
    ? [...new Set(appIds.map((id) => String(id || "").trim()).filter(Boolean))]
    : [];
  let slug = slugifyWorkspace(customSlug);
  if (!slug) {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    const prefix = cleanApps.length === 0 ? "blank" : "space";
    slug = `${prefix}-${arr[0].toString(36).slice(0, 5)}`;
  }
  switchWorkspace(slug);
  if (cleanApps.length === 0) {
    toast(`Started empty space @${slug} (0 apps installed)!`, "success");
    return { ok: true, cellId: slug };
  }
  try {
    for (const appId of cleanApps) {
      const res = await cellFetch(
        `/api/cells/${encodeURIComponent(slug)}/intents`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Idempotency-Key": `custom_init_${slug}_${appId}`,
          },
          body: JSON.stringify({
            intentId: "kernel.installApp",
            effectiveDate: todayIso(),
            idempotencyKey: `custom_init_${slug}_${appId}`,
            actor: { alias: state.alias },
            payload: { appId, autoInstallDeps: true },
          }),
        },
        slug,
      );
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || `Could not install ${appId}.`);
      }
    }
    if (includeSampleData) {
      await cellFetch(
        `/api/cells/${encodeURIComponent(slug)}/seed`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ actor: { alias: state.alias } }),
        },
        slug,
      );
    }
    const stRes = await cellFetch(`/api/cells/${encodeURIComponent(slug)}/state`, {}, slug);
    const stJson = await stRes.json();
    if (stRes.ok && state.cellId === slug) {
      state.catalog = stJson.catalog || state.catalog;
      if (stJson.packs) state.packs = stJson.packs;
      state.installedAppIds = stJson.installedAppIds || [];
      state.events = stJson.events || [];
      state.chain = stJson.chain;
      state.liveDrafts = stJson.liveDrafts || {};
      applyPrimaryCellSnapshot(stJson.schema, stJson.projection);
      state.activeView = "overview";
      state.shellOverride = "";
      applyCellUiConfig();
      await syncAppUiModules();
      syncMountedWorkspaces();
      ensureValidActiveView();
      syncUrlViewAndSplit(true);
      updateChrome();
      renderView();
    }
    toast(`Started @${slug} (${cleanApps.length} custom apps)!`, "success");
    return { ok: true, cellId: slug };
  } catch (err) {
    toast(err.message, "error");
    return { ok: false, error: err.message };
  }
}

function renderShellBottomNav(items, ariaLabel) {
  const list = Array.isArray(items) ? items : [];
  if (list.length === 0) return "";
  return `<nav class="shell-bottom-nav" aria-label="${escapeHtml(ariaLabel || "Mobile navigation")}">
    ${list
      .map((item) => {
        const current = item.active ? ' aria-current="page"' : "";
        const tabAttr = item.tab ? ` data-shell-tab="${escapeHtml(item.tab)}"` : "";
        const extraAttrs = item.attrs ? ` ${item.attrs}` : "";
        return `<button type="button"${tabAttr}${extraAttrs}${current}><span>${escapeHtml(item.label)}</span></button>`;
      })
      .join("")}
  </nav>`;
}

window.SovereignCellUI = {
  createUiScope,
  renderShellBottomNav,
  registerSlot,
  listSlots,
  registerTraitWidget,
  registerWorkspaceDock,
  hasDock,
  openDock,
  closeDock,
  openChatRoom: (spec) => openChatRoom(spec),
  oneClickInvite: (spec, btn) => oneClickInvite(spec, btn),
  launchQuickPackSpace: (packId, slug, seed) => launchQuickPackSpace(packId, slug, seed),
  launchCustomAppsSpace: (appIds, slug, seed) => launchCustomAppsSpace(appIds, slug, seed),
  copyTextWithFeedback: (text, btn, label) => copyTextWithFeedback(text, btn, label),
  getMountedWorkspaces: () => getActiveMountedWorkspaces(),
  toggleMountWorkspace: (slug) => toggleMountWorkspace(slug),
  parseShardedId: (val) => parseShardedId(val),
  formatEmbedToken: (eid, rid, cell) => formatEmbedToken(eid, rid, cell),
  renderOriginCellPill: (cell) => renderOriginCellPill(cell),
  collectAppStackSummary: () => collectAppStackSummary(),
  collectCrossSpaceSummary: () => collectCrossSpaceSummary(),
  registerFormPane,
  registerFormHelper,
  registerViewOverride,
  registerInboxProvider,
  registerDiscussionProvider,
  registerComposerChannel,
  registerActivityProvider,
  registerSiteCardDecorator,
  registerSiteArticleSource,
  registerSiteActionDefault,
  listSiteCardDecorators: () => Array.from(siteCardDecoratorRegistry.values()),
  listSiteArticleSources: () => Array.from(siteArticleSourceRegistry.values()),
  listSiteActionDefaults: () => Array.from(siteActionDefaultRegistry.values()),
  isCustomDomainMode: () => document.documentElement?.dataset?.customDomain === "1",
  parseBrowserSurfaceRoute: (pathname = location.pathname) => parseSurfacePathSync(pathname),
  formatSurfacePath: (cellId = state.cellId, slug = "") => {
    const cleanSlug = String(slug || "").trim().toLowerCase().replace(/^\/+|\/+$/g, "");
    if (document.documentElement?.dataset?.customDomain === "1") {
      return cleanSlug && cleanSlug !== "home" ? `/${encodeURIComponent(cleanSlug)}` : "/";
    }
    const cleanCell = encodeURIComponent(String(cellId || state.cellId || "demo").trim().toLowerCase());
    return cleanSlug && cleanSlug !== "home"
      ? `/s/${cleanCell}/${encodeURIComponent(cleanSlug)}`
      : `/s/${cleanCell}`;
  },
  registerPasskey: async (opts = {}) => {
    const mod = await import("/core/auth-client.js");
    return mod.registerPasskey({
      cellId: opts.cellId || state.cellId,
      handle: opts.handle || state.alias || "@member",
      label: opts.label || "Browser Passkey",
      cellFetch,
    });
  },
  signInWithPasskey: async (opts = {}) => {
    const mod = await import("/core/auth-client.js");
    const targetCell = opts.cellId || state.cellId;
    return mod.signInWithPasskey({
      cellId: targetCell,
      credentialId: opts.credentialId,
      cellFetch,
      onSessionToken: (secret) => {
        setCellToken(secret, targetCell);
        fetchInitialFallback();
        connectWebSocket();
      },
    });
  },
  verifyHomeIdentityClaim: async (opts = {}) => {
    const mod = await import("/core/auth-client.js");
    const targetCell = opts.cellId || state.cellId;
    return mod.verifyHomeIdentityClaim({
      cellId: targetCell,
      token: opts.token,
      issueSession: opts.issueSession !== false,
      cellFetch,
      onSessionToken: (secret) => {
        setCellToken(secret, targetCell);
        fetchInitialFallback();
        connectWebSocket();
      },
    });
  },
  requestEmailOtp: async (opts = {}) => {
    const mod = await import("/core/auth-client.js");
    return mod.requestEmailOtp({
      cellId: opts.cellId || state.cellId,
      email: opts.email,
      cellFetch,
    });
  },
  verifyEmailOtp: async (opts = {}) => {
    const mod = await import("/core/auth-client.js");
    const targetCell = opts.cellId || state.cellId;
    return mod.verifyEmailOtp({
      cellId: targetCell,
      challengeId: opts.challengeId,
      email: opts.email,
      code: opts.code,
      cellFetch,
      onSessionToken: (secret) => {
        setCellToken(secret, targetCell);
        fetchInitialFallback();
        connectWebSocket();
      },
    });
  },
  previewLensView: (lensSpec = {}) => {
    const scope = createUiScope({ origin: "preview:lens", ...lensSpec });
    const projected = scope.projectState(state);
    scope.dispose();
    const visibleEntityIds = Object.keys(projected.schema?.entities || {});
    const visibleRecordCounts = Object.fromEntries(
      visibleEntityIds.map((eid) => [eid, Object.keys(projected.projection?.entities?.[eid] || {}).length]),
    );
    return {
      schema: projected.schema,
      projection: projected.projection,
      visibleEntityIds,
      visibleRecordCounts,
      visibleRegisterIds: Object.keys(projected.schema?.registers || {}),
    };
  },
  registerBlockRenderer,
  registerViewWrapper,
  registerTopbarWidget,
  registerRecordSection,
  registerShellTopicBridge,
  registerBoardLaneHandler,
  registerOverviewQuickBar,
  registerEntityUpdateSpec,
  registerShareEnvelopeBuilder,
  describeEventPlain: (ev) => describeEventPlain(ev),
  classifyEventFeedVisibility: (ev) => classifyEventFeedVisibility(ev),
  getFeedActivityEvents: (opts) => getFeedActivityEvents(opts),
  extractEventRecordTarget: (ev) => extractEventRecordTarget(ev),
  sendSignal,
  onSignal,
  setWorkspaceMode,
  sendWs,
  getState: () => state,
  dispatchIntent: (intentId, payload) => dispatchIntent(intentId, payload),
  openIntentDialog: (intentId, prefill) => openIntentDialog(intentId, prefill),
  openCommentsDialog: (eid, rid) => openCommentsDialog(eid, rid),
  openRecordDrawer: (eid, rid, tab) => openRecordDrawer(eid, rid, tab),
  closeRecordDrawer: () => closeRecordDrawer(),
  registerEntityColumns: (eid, pid, fn) => registerEntityColumns(eid, pid, fn),
  registerRecordActions: (eid, pid, fn) => registerRecordActions(eid, pid, fn),
  registerAppSurface: (appId, spec) => registerAppSurface(appId, spec),
  registerInspectorRenderer: (eid, fn) => registerInspectorRenderer(eid, fn),
  registerCanvasWidget: (id, spec) => registerCanvasWidget(id, spec),
  registerShell: (id, spec) => registerShell(id, spec),
  registerStageSlot: (id, spec) => registerStageSlot(id, spec),
  registerSiteSection: (id, spec) => registerSiteSection(id, spec),
  getSiteSection: (id) => getSiteSection(id),
  listShells: () => listEligibleShells(),
  getActiveShell: () => getActiveShell(),
  switchShell: (id, persist, tab, opts) => switchShell(id, persist, tab, opts),
  getShellTab: (id) => getShellTab(id),
  setShellTab: (tab, id) => setShellTab(tab, id),
  getFocus: () => getFocus(),
  setFocus: (patch) => setFocus(patch),
  resolveNativeShellForEntity: (eid) => resolveNativeShellForEntity(eid),
  getUnclaimedEntities: (ids) => getUnclaimedEntities(ids),
  getInboxSummary: () => getInboxSummary(),
  renderInboxFeedHtml: (opts) => renderInboxFeedHtml(opts),
  mountSurface: (el, viewId) => mountSurface(el, viewId),
  toggleSplitView: (view) => toggleSplitView(view),
  addDaysIso: (days, base) => addDaysIso(days, base),
  injectStyle: (id, css) => injectStyle(id, css),
  navigateTo: (view, pushUrl) => navigateTo(view, pushUrl),
  resolveRefAlias: (entityId, recordId) => resolveRefAlias(entityId, recordId),
  normalizeAlias: (raw, fb) => normalizeAlias(raw, fb),
  isGuestAlias: (raw) => isGuestAlias(raw),
  parseInviteOrTokenInput: (raw) => parseInviteOrTokenInput(raw),
  openJoinDialog: (opts) => openJoinDialog(opts),
  findContactByHandle: (raw) => findContactByHandle(raw),
  isHandleOnline: (raw) => isHandleOnline(raw),
  renderHandleChip: (raw, opts) => renderHandleChip(raw, opts),
  openOrClaimHandle: (raw, opts) => openOrClaimHandle(raw, opts),
  collectDiscoveredHandles: () => collectDiscoveredHandles(),
  getCryptoIdentity: () => state.cryptoIdentity,
  ensureCryptoIdentity: () => ensureCryptoIdentity(),
  getDeviceHints: () => getClientDeviceHints(),
  getTabId: () => getOrCreateTabId(),
  disconnectSession: (spec) => disconnectPresenceSession(spec),
  getAccessAlerts: () => state.accessAlerts,
  buildInviteUrl: (secret, opts) => buildInviteUrl(secret, opts),
  createCredential: (spec) => createCredential(spec),
  updateCredentialPolicy: (tokenId, patch) => updateCredentialPolicy(tokenId, patch),
  revokeCredential: (tokenId) => revokeCredential(tokenId),
  fetchAccessLog: (limit) => fetchAccessLog(limit),
  setAccessMode: (mode) => setAccessMode(mode),
  registerLifecycleHook,
  registerSiteAction,
  listSiteActions: (visitorMode) => listSiteActions(visitorMode),
  getAppStorageClient: (appId) => getAppStorageClient(appId),
  collectEncryptionKeysForHandle: (raw) => collectEncryptionKeysForHandle(raw),
  bindMySigningKey: () => bindMySigningKey(),
  sealTextForRecipients: (text, keys) => sealClientTextForRecipients(text, keys),
  mintCapabilityGrant: (spec) => mintClientCapabilityGrant(spec),
  sendEnvelope: (spec) => sendCrossSpaceEnvelope(spec),
  resolveEnvelope: (envId, action) => resolveInboundEnvelope(envId, action),
  switchWorkspace: (slug) => switchWorkspace(slug),
  openWorkspaceDialog: () => openWorkspaceDialog(),
  getRecordsWithTrait: (traitId) => getRecordsWithTrait(traitId),
  findRecordByTrait: (traitId, recordId) => findRecordByTrait(traitId, recordId),
  resolveRefTraitAlias: (traitId, recordId) => resolveRefTraitAlias(traitId, recordId),
  escapeHtml: (val) => escapeHtml(val),
  todayIso: () => todayIso(),
  formatCellValue: (v, fmt, f, def) => formatCellValue(v, fmt, f, def),
  formatNumber: (v) => formatNumber(v),
  formatCurrency: (v) => formatCurrency(v),
  toast: (msg, tone) => toast(msg, tone),
  renderSlotSwitcher: (eid) => renderSlotSwitcher(eid),
  renderEmptyState: (opts) => renderEmptyState(opts),
  renderUnifiedCollabChip: (eid, rid) => renderUnifiedCollabChip(eid, rid),
  isImeComposing: (ev) => isImeComposing(ev),
  renderTraitRowWidgets: (def, rid) => renderTraitRowWidgets(def, rid),
  mountTraitWidgets: (root, def) => mountTraitWidgets(root, def),
  renderTextWithEmbeds: (text, cls) => renderTextWithEmbeds(text, cls),
  renderEmbedPickerHtml: (attr) => renderEmbedPickerHtml(attr),
  renderDeclarativeLayout: (node) => renderDeclarativeLayout(node),
  wireCollabTextInput: (el) => wireCollabTextInput(el),
  getPrimaryNote: () => getPrimaryNote(),
  getNoteWorkingCopy: (id) => getNoteWorkingCopy(id),
  renderPeerCaretBadges: (id) => renderPeerCaretBadges(id),
  getOfflineQueueCount: () => getOfflineQueueCount(),
  getOfflineConflicts: () => getOfflineConflicts(),
  clearOfflineConflicts: () => clearOfflineConflicts(),
  flushOfflineQueue: () => flushOfflineQueue(),
  renderView: () => renderView(),
  updateChrome: () => updateChrome(),
};

const livePrevText = new WeakMap();
const patchTimers = new Map();

function resolveRefAlias(entityId, recordId) {
  const rec =
    state.projection?.entities?.[entityId]?.[recordId] ?? state.rawProjection?.entities?.[entityId]?.[recordId];
  const entityDef = state.schema?.entities?.[entityId];
  if (!rec) return recordId || "item";
  return String(rec.data?.[entityDef?.titleField || "alias"] ?? recordId);
}

function getRecordsWithTrait(traitId) {
  const out = [];
  for (const [eid, def] of Object.entries(state.schema?.entities || {})) {
    const hasTrait = (def.appliedTraits || []).some((t) => t.traitId === traitId) || (def.traits || []).includes(traitId);
    if (!hasTrait) continue;
    const records = Object.values(state.projection?.entities?.[eid] || {});
    for (const rec of records) {
      out.push({ entityId: eid, entityLabel: def.label, def, record: rec });
    }
  }
  return out;
}

function findRecordByTrait(traitId, recordId) {
  if (!recordId) return null;
  for (const entry of getRecordsWithTrait(traitId)) {
    if (entry.record.id === recordId) return entry;
  }
  return null;
}

function resolveRefTraitAlias(traitId, recordId) {
  const hit = findRecordByTrait(traitId, recordId);
  if (!hit) return recordId || "item";
  return String(hit.record.data?.[hit.def.titleField || "alias"] ?? recordId);
}

function interpolateSummaryTemplate(template, intentDef, payload) {
  return template
    .replace(/\{([a-zA-Z0-9_]+)\}/g, (_m, key) => {
      const raw = payload?.[key];
      if (raw === undefined || raw === null || raw === "") return "";
      const fieldDef = intentDef?.fields?.find((f) => f.name === key);
      if (fieldDef?.type === "ref" && fieldDef.refEntity) {
        return resolveRefAlias(fieldDef.refEntity, String(raw));
      }
      if (fieldDef?.type === "ref" && fieldDef.refTrait) {
        return resolveRefTraitAlias(fieldDef.refTrait, String(raw));
      }
      if (fieldDef?.type === "currency") return formatCurrency(raw);
      if (fieldDef?.type === "number" || fieldDef?.type === "integer") return formatNumber(raw);
      return String(raw);
    })
    .replace(/\s+/g, " ")
    .trim();
}

function classifyEventFeedVisibility(ev) {
  const intentDef = state.schema?.intents?.[ev?.intentId];
  if (intentDef?.feedVisibility) return intentDef.feedVisibility;
  if (intentDef?.category === "entity" || intentDef?.category === "register") return "milestone";
  return "quiet";
}

function extractEventRecordTarget(ev) {
  const entities = state.projection?.entities || {};
  const intentDef = state.schema?.intents?.[ev?.intentId];
  const p = ev?.payload || {};
  if (intentDef?.targetEntityId && ev?.id && entities[intentDef.targetEntityId]?.[ev.id]) {
    return { entityId: intentDef.targetEntityId, recordId: ev.id };
  }
  if (p.targetEntityId && p.targetRecordId && entities[String(p.targetEntityId)]?.[String(p.targetRecordId)]) {
    return { entityId: String(p.targetEntityId), recordId: String(p.targetRecordId) };
  }
  for (const [eid, bucket] of Object.entries(entities)) {
    if (ev?.id && bucket[ev.id]) return { entityId: eid, recordId: ev.id };
  }
  if (Array.isArray(intentDef?.fields)) {
    for (const f of intentDef.fields) {
      if (f.type === "ref" && f.refEntity && p[f.name] && entities[f.refEntity]?.[String(p[f.name])]) {
        return { entityId: f.refEntity, recordId: String(p[f.name]) };
      }
    }
  }
  return null;
}

function getFeedActivityEvents({ mode = "milestones", query = "", scopeId = "", limit = 20 } = {}) {
  const q = String(query || "").trim().toLowerCase();
  const scope = String(scopeId || "").trim();
  const all = [...(state.events || [])].reverse();
  const out = [];
  for (const ev of all) {
    const vis = classifyEventFeedVisibility(ev);
    if (mode === "milestones") {
      if (vis !== "milestone") continue;
    } else if (mode === "all") {
      if (vis === "hidden") continue;
    }
    if (scope) {
      let matched = ev.id === scope;
      if (!matched) {
        try {
          matched = JSON.stringify(ev.payload || {}).includes(scope);
        } catch {
          matched = false;
        }
      }
      if (!matched) continue;
    }
    if (q) {
      const text = describeEventPlain(ev);
      if (!`${text} ${ev.actorAlias || ""} ${ev.appId || ""}`.toLowerCase().includes(q)) continue;
    }
    out.push(ev);
    if (out.length >= limit) break;
  }
  return out;
}

function describeEventPlain(ev) {
  const p = ev.payload || {};
  const intentDef = state.schema?.intents?.[ev.intentId];
  if (intentDef?.summaryTemplate) {
    const rendered = interpolateSummaryTemplate(intentDef.summaryTemplate, intentDef, p);
    if (rendered) return rendered;
  }
  switch (ev.intentId) {
    case "kernel.installApp": {
      const app = state.catalog.find((a) => a.id === p.appId);
      return `Installed app ${app?.label || p.appId}${p.version ? ` v${p.version}` : ""}`;
    }
    case "kernel.uninstallApp": {
      const app = state.catalog.find((a) => a.id === p.appId);
      return `Uninstalled app ${app?.label || p.appId}`;
    }
    case "kernel.configureUi": {
      if (p.reset) return "Reset workspace UI customization";
      const parts = [];
      if (p.brandLabel !== undefined) parts.push(`label "${p.brandLabel || "default"}"`);
      if (p.accentColor !== undefined) parts.push(`accent ${p.accentColor || "default"}`);
      if (p.density) parts.push(`density ${p.density}`);
      if (p.workspaceMode) parts.push(`mode ${p.workspaceMode}`);
      if (p.workbenchLayout) parts.push(`layout ${p.workbenchLayout}`);
      if (p.workbenchSplit !== undefined) parts.push(`split ${p.workbenchSplit}%`);
      if (p.defaultView !== undefined) parts.push(`home ${p.defaultView || "default"}`);
      if (p.entityId && p.entitySlot) parts.push(`${p.entityId} → ${p.entitySlot} view`);
      return parts.length > 0 ? `Updated UI: ${parts.join(", ")}` : "Updated workspace UI";
    }
    default:
      return intentDef?.label || ev.intentId;
  }
}

// ---------- Working Copy Helpers ----------
function getPrimaryNote() {
  const notes = Object.values(state.projection?.entities?.["collab.note"] || {});
  return notes.find((n) => n.id === state.activeNoteId) || notes[0] || null;
}

function getNoteWorkingCopy(noteId) {
  const committed = state.projection?.entities?.["collab.note"]?.[noteId];
  const draft = state.liveDrafts?.[noteId];
  if (draft) {
    return {
      noteId,
      alias: draft.alias ?? String(committed?.data?.alias ?? "#note"),
      content: draft.content ?? String(committed?.data?.content ?? ""),
      rev: Number(draft.rev || 0),
      updatedBy: draft.updatedBy || committed?.createdBy || "@peer",
      updatedAt: draft.updatedAt || committed?.updatedAt || "",
      isDirty: true,
    };
  }
  return {
    noteId,
    alias: String(committed?.data?.alias ?? "#note"),
    content: String(committed?.data?.content ?? ""),
    rev: 0,
    updatedBy: committed?.createdBy || "",
    updatedAt: committed?.updatedAt || "",
    isDirty: false,
  };
}

function renderPeerCaretBadges(noteId) {
  const now = Date.now();
  const chips = [];
  for (const [sid, info] of state.remoteCarets.entries()) {
    if (now - info.at > 4000) {
      state.remoteCarets.delete(sid);
      continue;
    }
    if (info.noteId === noteId) {
      chips.push(
        `<span class="caret-pill">
          <span class="caret-dot" style="background:${escapeHtml(info.color)}" aria-hidden="true"></span>
          <span>${escapeHtml(info.alias)} is typing…</span>
        </span>`,
      );
    }
  }
  return chips.join("");
}

function updateLiveDraftUI(noteId) {
  const working = getNoteWorkingCopy(noteId);
  const badge = document.getElementById("live-draft-badge");
  if (badge) {
    badge.className = `badge ${working.isDirty ? "badge-warn" : "badge-ok"}`;
    badge.textContent = working.isDirty ? "Live draft · Save Snapshot" : "Saved live";
  }
  const caretsBar = document.getElementById("remote-carets-bar");
  if (caretsBar) {
    caretsBar.innerHTML = renderPeerCaretBadges(noteId);
  }
  if (noteId && document.querySelector(`[data-live-note-article="${CSS.escape(String(noteId))}"]`)) {
    renderView();
  }
}

// ---------- Accessible Validation & ARIA Sync ----------
const announcer = document.createElement("div");
announcer.setAttribute("aria-live", "polite");
announcer.classList.add("visually-hidden");
document.body.append(announcer);
let announceTimer;
let announcedField;
const flagged = new WeakSet();
const announced = new WeakSet();

function linkError(el, shown) {
  const errorId = el.dataset.error;
  if (!errorId) return;
  const ids = (el.getAttribute("aria-describedby") || "")
    .split(/\s+/)
    .filter((id) => id && id !== errorId);
  if (shown) ids.push(errorId);
  if (ids.length) el.setAttribute("aria-describedby", ids.join(" "));
  else el.removeAttribute("aria-describedby");
}

function spokenText(node) {
  const copy = node.cloneNode(true);
  copy.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove());
  copy.querySelectorAll('[role="img"][aria-label]').forEach((n) => {
    n.replaceWith(`${n.getAttribute("aria-label")}: `);
  });
  return copy.textContent.replace(/\s+/g, " ").trim();
}

function announceError(el) {
  const error = document.getElementById(el.dataset.error);
  if (!error) return;
  const label = el.labels?.[0] ? `${spokenText(el.labels[0])}: ` : "";
  clearTimeout(announceTimer);
  announcer.textContent = "";
  announcedField = el;
  announceTimer = setTimeout(() => {
    announcer.textContent = label + spokenText(error);
  }, 450);
}

function syncAria(el, announce = false) {
  if (!el?.matches?.("input, select, textarea")) return;
  if (el.validity?.valid && el.classList.contains("user-invalid-fallback")) {
    el.classList.remove("user-invalid-fallback");
  }
  const supportsUserInvalid = CSS.supports("selector(:user-invalid)");
  const hasFallback = el.classList.contains("user-invalid-fallback") && !el.validity?.valid;
  const invalid = (supportsUserInvalid && el.matches(":user-invalid")) || hasFallback;
  if (invalid) {
    if (announce && !announced.has(el)) {
      announceError(el);
      announced.add(el);
    }
    el.setAttribute("aria-invalid", "true");
    linkError(el, true);
    flagged.add(el);
  } else if (flagged.has(el) || el.getAttribute("aria-invalid") !== "true") {
    el.setAttribute("aria-invalid", "false");
    linkError(el, false);
    flagged.delete(el);
    announced.delete(el);
    if (announcedField === el) {
      clearTimeout(announceTimer);
      announcer.textContent = "";
    }
  }
}

document.addEventListener("blur", (e) => syncAria(e.target, true), true);
document.addEventListener("input", (e) => {
  if (e.target.hasAttribute?.("aria-invalid")) syncAria(e.target);
});
document.addEventListener("change", (e) => syncAria(e.target, true), true);
document.addEventListener("invalid", (e) => {
  announced.add(e.target);
  syncAria(e.target);
}, true);
document.addEventListener("reset", (e) => {
  setTimeout(() => [...(e.target.elements || [])].forEach((el) => syncAria(el)));
}, true);

// ---------- Color Scheme Override (dark-mode-toggle guide) ----------
const colorSchemeMeta = document.querySelector('meta[name="color-scheme"]');
const systemDarkQuery = window.matchMedia("(prefers-color-scheme: dark)");

function getStoredColorScheme() {
  try {
    const val = localStorage.getItem("color-scheme");
    return val === "light" || val === "dark" ? val : "system";
  } catch {
    return "system";
  }
}

function getResolvedSystemScheme() {
  return systemDarkQuery.matches ? "dark" : "light";
}

function setColorSchemePreference(pref) {
  const normalized = pref === "light" || pref === "dark" ? pref : "system";
  if (colorSchemeMeta) {
    colorSchemeMeta.content = normalized === "system" ? "light dark" : normalized;
  }
  try {
    if (normalized === "system") localStorage.removeItem("color-scheme");
    else localStorage.setItem("color-scheme", normalized);
  } catch { /* ignore storage restrictions */ }
  document.querySelectorAll("[data-theme-pref]").forEach((btn) => {
    btn.setAttribute("aria-pressed", btn.dataset.themePref === normalized ? "true" : "false");
  });
}

window.addEventListener("storage", (e) => {
  if (e.key === "color-scheme") {
    const next = e.newValue === "light" || e.newValue === "dark" ? e.newValue : "system";
    if (colorSchemeMeta) colorSchemeMeta.content = next === "system" ? "light dark" : next;
    document.querySelectorAll("[data-theme-pref]").forEach((btn) => {
      btn.setAttribute("aria-pressed", btn.dataset.themePref === next ? "true" : "false");
    });
  }
});

// ---------- Smooth Top-Layer Dialog Exit (animate-to-from-top-layer guide) ----------
let supportsDisplayTransition;
function canTransitionDisplay() {
  if (supportsDisplayTransition !== undefined) return supportsDisplayTransition;
  if (!window.CSS?.supports?.("transition-behavior", "allow-discrete") || !document.body) {
    return false;
  }
  const probe = document.createElement("div");
  probe.style.cssText = "transition: display 1s allow-discrete !important; display: block;";
  document.body.appendChild(probe);
  getComputedStyle(probe).display;
  probe.style.display = "none";
  supportsDisplayTransition = getComputedStyle(probe).display === "block";
  probe.remove();
  return supportsDisplayTransition;
}

function supportsTopLayerExit() {
  return Boolean(window.CSS?.supports?.("overlay", "auto") && canTransitionDisplay());
}

async function closeTopLayer(dialog, returnValue) {
  if (!dialog?.open) return;
  if (!supportsTopLayerExit()) {
    dialog.setAttribute("data-closing", "");
    const animations = dialog.getAnimations({ subtree: true });
    if (animations.length > 0) {
      await Promise.race([
        Promise.allSettled(animations.map((a) => a.finished)),
        new Promise((r) => setTimeout(r, 400)),
      ]);
    }
    if (!dialog.hasAttribute("data-closing")) return;
    dialog.removeAttribute("data-closing");
  }
  if (returnValue !== undefined) dialog.close(returnValue);
  else dialog.close();
}

function attachAnimatedCancel(dialog) {
  if (!dialog) return;
  dialog.addEventListener("cancel", (e) => {
    e.preventDefault();
    closeTopLayer(dialog);
  });
}

function installDialogLightDismissFallback() {
  if ("closedBy" in HTMLDialogElement.prototype) return;
  const outside = (e, dialog) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
    let pressedOutside = false;
    dialog.addEventListener("pointerdown", (e) => { pressedOutside = outside(e, dialog); });
    dialog.addEventListener("pointerup", (e) => {
      if (pressedOutside && outside(e, dialog)) closeTopLayer(dialog);
    });
  }
}
installDialogLightDismissFallback();

setInterval(() => {
  const activeNote = getPrimaryNote();
  if (activeNote && document.getElementById("remote-carets-bar")) {
    updateLiveDraftUI(activeNote.id);
  }
}, 2000);

// ---------- Navigation & Workspace Switching ----------
function switchWorkspace(slug) {
  const next = slugifyWorkspace(slug);
  if (!next) {
    toast("Pick an alias using letters or numbers.");
    return { switched: false, added: false };
  }
  const added = rememberWorkspace(next);
  if (next === state.cellId) {
    renderWorkspaceDropdown();
    return { switched: false, added };
  }
  state.cellId = next;
  state.launchpadSeedSample = null;
  state.activeNoteId = null;
  state.splitView = null;
  state.shellOverride = "";
  state.searchQuery = "";
  state.inboxFilter = "all";
  state.inboxEntity = "all";
  state.inboxQuery = "";
  state.rawProjection = null;
  state.projection = null;
  state.installedApps = [];
  state.accessMode = "open";
  state.tokens = [];
  state.authError = null;
  state.lastCreatedTokenSecret = null;
  state.appliedInitialDefaultView = false;
  state.liveDrafts = {};
  state.remoteCarets.clear();
  notifyLifecycleHooks("workspace");
  applyCellUiConfig();
  const url = new URL(location.href);
  url.searchParams.set("cell", next);
  url.searchParams.set("view", state.activeView);
  const mounts = getActiveMountedWorkspaces();
  if (mounts.length > 0) url.searchParams.set("mount", mounts.join(","));
  else url.searchParams.delete("mount");
  history.pushState({ cellId: next, view: state.activeView }, "", url);
  syncMountedWorkspaces();
  updateChrome();
  renderView();
  fetchInitialFallback();
  connectWebSocket();
  return { switched: true, added };
}

function routePostNavigationFocus() {
  const mainEl = document.getElementById("main-content");
  if (!mainEl) return;
  const active = document.activeElement;
  if (!active || active === document.body || mainEl.contains(active)) {
    mainEl.focus({ preventScroll: true });
  }
}

function navigateTo(view, pushUrl = true) {
  if (!isValidView(view)) {
    view = (state.schema?.apps?.length ?? 0) > 0 ? "overview" : "apps";
  }
  const prevView = state.activeView;
  if (prevView === view) return;
  const direction = view === "overview" ? "backward" : "forward";
  state.activeView = view;
  if (state.splitView === view) {
    state.splitView = null;
  }
  state.searchQuery = "";
  state.inboxCursor = -1;
  if (pushUrl) {
    syncUrlViewAndSplit(false);
  }
  sendWs({ type: "presence:set", activeView: view });
  notifyLifecycleHooks("navigate");
  const apply = () => {
    updateChrome();
    renderView();
  };
  const anyModalOpen = Boolean(document.querySelector("dialog:modal"));
  if (!document.startViewTransition || anyModalOpen) {
    apply();
    routePostNavigationFocus();
    return;
  }
  try {
    const transition = document.startViewTransition({ update: apply, types: [direction] });
    transition.finished.finally(() => {
      routePostNavigationFocus();
    });
  } catch {
    apply();
    routePostNavigationFocus();
  }
}

function ensureValidActiveView() {
  if (!state.schema) return;
  let urlDirty = false;
  if (!isValidView(state.activeView)) {
    const fallback = (state.schema?.apps?.length ?? 0) > 0 ? "overview" : "apps";
    state.activeView = fallback;
    urlDirty = true;
    sendWs({ type: "presence:set", activeView: fallback });
  }
  if (state.splitView && (!isValidView(state.splitView) || state.splitView === state.activeView)) {
    state.splitView = null;
    urlDirty = true;
  }
  if (urlDirty) syncUrlViewAndSplit(true);
}

window.addEventListener("popstate", () => {
  const nextCell = getCellIdFromUrl();
  const nextView = getViewFromUrl();
  state.activeView = nextView;
  state.splitView = getSplitFromUrl();
  state.shellOverride = getShellFromUrl();
  const popTab = getShellTabFromUrl();
  if (popTab) {
    const activeShell = getActiveShell();
    if (activeShell) {
      state.shellTabs[`${nextCell}:${activeShell.id}`] = popTab;
    } else {
      state.urlInitialTab = popTab;
    }
  }
  state.searchQuery = "";
  rememberWorkspace(nextCell);
  if (nextCell !== state.cellId) {
    state.cellId = nextCell;
    state.activeNoteId = null;
    state.rawProjection = null;
    state.projection = null;
    state.liveDrafts = {};
    syncMountedWorkspaces();
    fetchInitialFallback();
    connectWebSocket();
  }
  updateChrome();
  renderView();
});

function toast(message, tone = "info") {
  const region = document.getElementById("toast-region");
  if (!region) return;
  const text = String(message ?? "");
  if (region.lastElementChild && region.lastElementChild.textContent === text) return;
  while (region.children.length >= 2) {
    region.firstElementChild.remove();
  }
  const el = document.createElement("div");
  el.className = `toast${tone === "success" ? " toast-success" : tone === "error" ? " toast-error" : ""}`;
  el.textContent = text;
  region.append(el);
  setTimeout(() => el.remove(), 3200);
}

function renderEmptyState({ icon = "◎", title = "Nothing here yet", desc = "", actionHtml = "" }) {
  return `
    <div class="empty-state">
      <div class="empty-state-icon" aria-hidden="true">${escapeHtml(icon)}</div>
      <h2 class="empty-state-title">${escapeHtml(title)}</h2>
      ${desc ? `<p class="empty-state-desc">${escapeHtml(desc)}</p>` : ""}
      ${actionHtml ? `<div class="empty-state-actions">${actionHtml}</div>` : ""}
    </div>
  `;
}

function renderLoadingSkeleton() {
  return `
    <div aria-busy="true" aria-label="Loading workspace" style="display:flex;flex-direction:column;gap:1.1rem">
      <div class="skeleton-line skeleton-line-lg" style="inline-size:12rem"></div>
      <div class="skeleton-grid">
        <div class="skeleton-card"><span class="skeleton-line skeleton-line-sm"></span><span class="skeleton-line skeleton-line-lg"></span></div>
        <div class="skeleton-card"><span class="skeleton-line skeleton-line-sm"></span><span class="skeleton-line skeleton-line-lg"></span></div>
        <div class="skeleton-card"><span class="skeleton-line skeleton-line-sm"></span><span class="skeleton-line skeleton-line-lg"></span></div>
      </div>
      <div class="skeleton-card">
        <span class="skeleton-line" style="inline-size:40%"></span>
        <span class="skeleton-line" style="inline-size:90%"></span>
        <span class="skeleton-line" style="inline-size:78%"></span>
      </div>
    </div>
  `;
}

async function copyShareLink() {
  const url = new URL(location.href);
  url.searchParams.set("cell", state.cellId);
  url.searchParams.set("view", state.activeView);
  const activeShell = getActiveShell();
  if (activeShell && !isSystemUtilityView(state.activeView)) {
    url.searchParams.set("shell", activeShell.id);
    const tab = getShellTab(activeShell.id);
    if (tab && tab !== "home") url.searchParams.set("tab", tab);
    else url.searchParams.delete("tab");
  } else if (state.shellOverride === "classic") {
    url.searchParams.set("shell", "classic");
    url.searchParams.delete("tab");
  }
  if (state.splitView) {
    url.searchParams.set("split", state.splitView);
  } else {
    url.searchParams.delete("split");
  }
  const keepVisitorMode =
    document.documentElement.dataset.siteVisitor === "1" &&
    state.activeView === "overview" &&
    (activeShell?.id === "site" || (!activeShell && state.shellOverride === "site"));
  if (keepVisitorMode) {
    url.searchParams.set("mode", "visit");
  } else {
    url.searchParams.delete("mode");
    if (
      state.activeView !== "overview" ||
      (activeShell && activeShell.id !== "site") ||
      (state.shellOverride && state.shellOverride !== "site")
    ) {
      delete document.documentElement.dataset.siteVisitor;
    }
  }
  const activeMounts = getActiveMountedWorkspaces();
  if (activeMounts.length > 0) {
    url.searchParams.set("mount", activeMounts.join(","));
  } else {
    url.searchParams.delete("mount");
  }
  url.searchParams.delete("layout");
  try {
    await navigator.clipboard.writeText(url.toString());
    toast("Link copied — opens this exact experience and view!");
  } catch {
    toast(url.toString());
  }
}

function formatCellValue(value, format, colField, entityDef = null) {
  if (value === undefined || value === null || value === "") return "—";
  if (format === "currency") return escapeHtml(formatCurrency(value));
  if (format === "number") return escapeHtml(formatNumber(value));
  if (format === "badge") {
    const v = String(value);
    const lower = v.toLowerCase();
    let cls = "badge";
    if (
      [
        "in stock",
        "settled",
        "customer",
        "anchor",
        "trusted",
        "available",
        "completed",
        "surplus",
        "balanced",
        "offer",
        "active",
        "milestone",
        "shoutout",
        "warm",
        "ratified",
        "healthy",
        "positive",
        "returned",
        "all returned",
        "even",
        "reliable",
        "fulfilled",
        "billed",
        "paid",
        "owed",
        "joined",
        "acquaintances-welcome",
        "open-collab",
        "shipping",
        "done",
        "inner",
        "close",
      ].includes(lower)
    )
      cls += " badge-ok";
    else if (
      [
        "low stock",
        "open",
        "proposed",
        "accepted",
        "draft",
        "confirmed",
        "using credit",
        "want",
        "selective",
        "gathering",
        "new",
        "quiet",
        "out",
        "items out",
        "owes",
        "watch",
        "invited",
        "sent",
        "spark",
        "acquaintance",
        "crew",
        "friends-only",
      ].includes(lower)
    )
      cls += " badge-warn";
    else if (
      [
        "backorder",
        "invalid",
        "over limit",
        "cancelled",
        "paused",
        "disputed",
        "blocked",
        "overdrawn",
        "deficit",
        "declined",
        "no quorum",
      ].includes(lower)
    )
      cls += " badge-danger";
    return `<span class="${cls}">${escapeHtml(v)}</span>`;
  }
  if (format === "ref") {
    const fieldDef = entityDef?.allFields?.find((f) => f.name === colField);
    if (fieldDef?.refEntity) {
      return escapeHtml(resolveRefAlias(fieldDef.refEntity, String(value)));
    }
    if (fieldDef?.refTrait) {
      return escapeHtml(resolveRefTraitAlias(fieldDef.refTrait, String(value)));
    }
  }
  if (colField && HANDLE_CELL_FIELDS.has(colField)) {
    const parts = String(value)
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length > 0 && parts.every((p) => p.startsWith("@"))) {
      return parts.map((p) => renderHandleChip(p)).join(" ");
    }
  }
  return escapeHtml(String(value));
}

function renderWorkspaceDropdown() {
  const listEl = document.getElementById("workspace-dropdown-list");
  if (!listEl) return;
  const activeMountedSet = new Set(getActiveMountedWorkspaces());
  const localAppCount = (state.installedAppIds || state.rawSchema?.apps || []).length;
  const crossSummary = collectCrossSpaceSummary();
  const mountAllBtn = document.getElementById("workspace-mount-all-btn");
  if (mountAllBtn) {
    const otherCount = Math.max(0, state.workspaces.length - 1);
    mountAllBtn.hidden = otherCount === 0;
    if (otherCount > 0) {
      const allMounted = activeMountedSet.size === otherCount;
      mountAllBtn.setAttribute("aria-pressed", allMounted ? "true" : "false");
      mountAllBtn.textContent = allMounted ? `Mounted all (${otherCount})` : `Mount all (${otherCount})`;
    }
  }
  const knownRowsHtml = state.workspaces
    .map((slug) => {
      const isActive = slug === state.cellId;
      const isMounted = !isActive && activeMountedSet.has(slug);
      const cached = !isActive ? (mountedCellStore.get(slug) || remoteCellSnapshotCache.get(slug) || null) : null;
      const cachedAppCount = cached?.schema?.apps?.length || 0;
      const statusText = cached?.status === "restricted" ? "Restricted" : cached?.status === "loading" ? "Loading" : cached?.status === "ready" ? "Live" : "";
      const metaSub = isActive
        ? `${localAppCount} app${localAppCount === 1 ? "" : "s"}`
        : [cachedAppCount > 0 ? `${cachedAppCount} app${cachedAppCount === 1 ? "" : "s"}` : "", statusText].filter(Boolean).join(" · ");
      return `
        <div class="workspace-shard-row">
          <button
            type="button"
            class="workspace-menu-item${isActive ? " active" : ""}"
            data-workspace-slug="${escapeHtml(slug)}"
            ${isActive ? 'aria-current="true"' : ""}
          >
            <span class="workspace-item-icon" aria-hidden="true">${isActive ? "✓" : isMounted ? "⊕" : ""}</span>
            <span class="workspace-item-name mono">@${escapeHtml(slug)}</span>
            ${metaSub ? `<span class="workspace-item-meta">${escapeHtml(metaSub)}</span>` : ""}
          </button>
          ${
            isActive
              ? `<span class="workspace-item-tag">Primary</span>`
              : `<button
                  type="button"
                  class="workspace-mount-btn"
                  data-mount-workspace="${escapeHtml(slug)}"
                  aria-pressed="${isMounted ? "true" : "false"}"
                  title="${isMounted ? `Unmount @${escapeHtml(slug)} from unified views` : `Mount @${escapeHtml(slug)} into unified views`}"
                >${isMounted ? "Mounted" : "+ Mount"}</button>
                ${
                  slug !== "demo"
                    ? `<button
                        type="button"
                        class="workspace-remove-btn"
                        data-remove-workspace="${escapeHtml(slug)}"
                        aria-label="Delete workspace @${escapeHtml(slug)}"
                        title="Delete @${escapeHtml(slug)} and wipe its data"
                      >×</button>`
                    : ""
                }`
          }
        </div>`;
    })
    .join("");

  const discoveredRemote = crossSummary.linkedRemoteSpaces.filter((r) => !r.isKnownWorkspace);
  const discoveredHtml =
    discoveredRemote.length > 0
      ? `<div class="workspace-popover-header" style="margin-block-start:0.25rem">Discovered Linked Spaces</div>
         ${discoveredRemote
           .slice(0, 4)
           .map(
             (r) => `<div class="workspace-shard-row">
               <button type="button" class="workspace-menu-item" data-workspace-slug="${escapeHtml(r.slug)}">
                 <span class="workspace-item-icon" aria-hidden="true">⇄</span>
                 <span class="workspace-item-name mono">@${escapeHtml(r.slug)}</span>
                 <span class="workspace-item-meta">${escapeHtml(r.contactAliases.length > 0 ? "contact" : r.embedCount > 0 ? "embed" : "env")}</span>
               </button>
               <button type="button" class="workspace-mount-btn" data-mount-workspace="${escapeHtml(r.slug)}" aria-pressed="${r.isMounted ? "true" : "false"}">${r.isMounted ? "Mounted" : "+ Mount"}</button>
             </div>`,
           )
           .join("")}`
      : "";

  listEl.innerHTML = knownRowsHtml + discoveredHtml;
}

function updateChrome() {
  const stackSummary = collectAppStackSummary();
  const crossSummary = collectCrossSpaceSummary();
  const activeMounts = getActiveMountedWorkspaces();
  document.getElementById("workspace-pill-alias").textContent =
    activeMounts.length > 0 ? `@${state.cellId} +${activeMounts.length}` : `@${state.cellId}`;
  renderWorkspaceDropdown();

  const extraAppCount = stackSummary.extraMountedApps.length;
  const pendingEnvCount = crossSummary.pendingInboundEnvelopes.length;
  const activeMountCount = crossSummary.activeMounts.length;
  const linkedCount = crossSummary.linkedRemoteSpaces.length;
  const restrictedMounts = crossSummary.activeMounts.filter((m) => m.status === "restricted" || m.status === "error");
  const pinDriftApps = stackSummary.localApps.filter((a) => a.pin && !a.pin.versionMatch);

  // Inside the Cell menu (#workspace-popover): App Stack section
  const wsStackSection = document.getElementById("workspace-stack-section");
  if (wsStackSection) {
    const t = stackSummary.totals;
    const countLabel = extraAppCount > 0 ? `${t.apps}+${extraAppCount}` : String(t.apps);
    const localChipsHtml = stackSummary.localApps
      .map((app) => {
        const actionAttr =
          app.target.kind === "shell"
            ? `data-stack-open-shell="${escapeHtml(app.target.shellId)}"`
            : `data-nav="${escapeHtml(app.target.view)}"`;
        const warnPin = Boolean(app.pin && !app.pin.versionMatch);
        return `<button type="button" class="cell-stack-chip${warnPin ? " is-warn" : ""}" ${actionAttr} title="${escapeHtml(`${app.label} v${app.version}${warnPin ? " (pin drift)" : ""}`)}">${escapeHtml(app.label)}</button>`;
      })
      .join("");
    const extraChipsHtml = stackSummary.extraMountedApps
      .map(
        (ea) => `<button type="button" class="cell-stack-chip is-extra" data-cs-switch="${escapeHtml(ea.fromCell)}" title="${escapeHtml(`Mounted from @${ea.fromCell} — click to switch`)}">⊕ ${escapeHtml(ea.label)}</button>`,
      )
      .join("");
    wsStackSection.innerHTML = `
      <div class="cell-pop-head">
        <span class="workspace-popover-header" style="padding:0">App Stack <span class="mono">(${escapeHtml(countLabel)})</span></span>
        <button type="button" class="link-btn" style="font-size:0.74rem" data-nav="apps">Manage →</button>
      </div>
      ${
        t.apps === 0 && extraAppCount === 0
          ? `<button type="button" class="workspace-menu-item workspace-menu-action" data-nav="apps">
               <span class="workspace-item-icon" aria-hidden="true">+</span>
               <span>Choose starting stack…</span>
             </button>`
          : `<div class="cell-stack-chips">${localChipsHtml}${extraChipsHtml}</div>`
      }`;
  }

  // Inside the Cell menu (#workspace-popover): Cross-Space section
  const wsCrossSection = document.getElementById("workspace-cross-space-section");
  if (wsCrossSection) {
    const linkedOnly = crossSummary.linkedRemoteSpaces.filter((r) => !r.isMounted);
    const metaParts = [];
    if (activeMountCount > 0) metaParts.push(`${activeMountCount} mounted`);
    if (pendingEnvCount > 0) metaParts.push(`${pendingEnvCount} env`);
    else if (linkedCount > 0 && activeMountCount === 0) metaParts.push(`${linkedCount} linked`);
    const metaBadge = metaParts.join(" · ");

    const pendingHtml =
      pendingEnvCount > 0
        ? crossSummary.pendingInboundEnvelopes
            .slice(0, 2)
            .map(
              (env) => `<div class="cs-env-item">
                <div class="cs-env-head">
                  <span class="mono" style="font-weight:700">${escapeHtml(env.fromAlias)}</span>
                  <span class="badge mono">@${escapeHtml(env.fromCell)}</span>
                  ${env.verifiedSignature ? `<span class="badge badge-ok" title="ECDSA P-256 verified">🛡</span>` : ""}
                </div>
                <div class="cs-env-summary">${escapeHtml(env.summary)}</div>
                <div class="row-actions-cell">
                  <button type="button" class="btn btn-primary btn-sm" data-cs-resolve-env="${escapeHtml(env.id)}" data-cs-resolve-action="accept">Accept</button>
                  <button type="button" class="btn btn-secondary btn-sm" data-cs-resolve-env="${escapeHtml(env.id)}" data-cs-resolve-action="reject">Decline</button>
                </div>
              </div>`,
            )
            .join("")
        : "";

    const mountedChipsHtml =
      activeMountCount > 0
        ? `<div class="cell-stack-chips">
             ${crossSummary.activeMounts
               .map(
                 (m) => `<span class="shard-origin-pill is-strip mono">
                   <button type="button" class="link-btn mono" data-cs-switch="${escapeHtml(m.slug)}"><span class="cross-space-status-dot is-${escapeHtml(m.status)}" aria-hidden="true"></span>@${escapeHtml(m.slug)}</button>
                   <button type="button" class="strip-unmount-btn" data-cs-mount="${escapeHtml(m.slug)}" aria-label="Unmount @${escapeHtml(m.slug)}">×</button>
                 </span>`,
               )
               .join("")}
             <button type="button" class="link-btn" style="font-size:0.72rem;padding-inline:0.25rem" data-cs-unmount-all="1">Scope local</button>
           </div>`
        : "";

    const idleHtml =
      pendingEnvCount === 0 && activeMountCount === 0
        ? linkedOnly.length > 0
          ? `<div class="cell-stack-chips">
               ${linkedOnly
                 .slice(0, 4)
                 .map(
                   (r) => `<button type="button" class="cell-stack-chip mono" data-cs-mount="${escapeHtml(r.slug)}" title="Mount @${escapeHtml(r.slug)}">+ @${escapeHtml(r.slug)}</button>`,
                 )
                 .join("")}
             </div>`
          : `<span class="hint" style="padding-inline:0.3rem;font-size:0.74rem">${crossSummary.outboundEnvelopes.length > 0 ? `${crossSummary.outboundEnvelopes.length} sent envelope${crossSummary.outboundEnvelopes.length === 1 ? "" : "s"}` : "Mount a space or send an envelope"}</span>`
        : "";

    wsCrossSection.innerHTML = `
      <div class="cell-pop-head">
        <span class="workspace-popover-header" style="padding:0">Cross-Space${metaBadge ? ` <span class="mono">(${escapeHtml(metaBadge)})</span>` : ""}</span>
        <button type="button" class="link-btn" style="font-size:0.74rem" data-nav="cross-space">Hub →</button>
      </div>
      ${pendingHtml}${mountedChipsHtml}${idleHtml}`;
  }

  // Single contextual topbar alert/status pill — hidden when calm/idle!
  const cellAlertBtn = document.getElementById("cell-alert-btn");
  const cellAlertLabel = document.getElementById("cell-alert-label");
  const cellAlertPopover = document.getElementById("cell-alert-popover");
  const hasAlert = pendingEnvCount > 0 || activeMountCount > 0 || pinDriftApps.length > 0;
  if (cellAlertBtn) {
    cellAlertBtn.hidden = !hasAlert;
  }
  if (!hasAlert) {
    if (cellAlertPopover) {
      if (typeof cellAlertPopover.hidePopover === "function" && cellAlertPopover.matches(":popover-open")) {
        cellAlertPopover.hidePopover();
      }
      cellAlertPopover.innerHTML = "";
    }
  } else {
    const isWarn = pendingEnvCount > 0 || restrictedMounts.length > 0 || pinDriftApps.length > 0;
    if (cellAlertBtn) {
      cellAlertBtn.classList.toggle("is-warn", isWarn);
      cellAlertBtn.classList.toggle("is-live", !isWarn);
    }
    let alertText = "";
    if (pendingEnvCount > 0 && activeMountCount > 0) {
      alertText = `⇄ +${activeMountCount} · ${pendingEnvCount} env`;
    } else if (pendingEnvCount > 0) {
      alertText = `⇄ ${pendingEnvCount} env`;
    } else if (restrictedMounts.length > 0) {
      alertText = `⚠ @${restrictedMounts[0].slug}`;
    } else if (activeMountCount > 0) {
      alertText = `⊕ +${activeMountCount} mounted`;
    } else if (pinDriftApps.length > 0) {
      alertText = `⊞ ${pinDriftApps.length} pin`;
    }
    if (cellAlertLabel) cellAlertLabel.textContent = alertText;
    if (cellAlertBtn) {
      cellAlertBtn.title = alertText;
      cellAlertBtn.setAttribute("aria-label", alertText);
    }
    if (cellAlertPopover) {
      const alertEnvHtml =
        pendingEnvCount > 0
          ? `<div class="shell-group-heading">Pending Envelopes (${pendingEnvCount})</div>
             ${crossSummary.pendingInboundEnvelopes
               .slice(0, 4)
               .map(
                 (env) => `<div class="cs-env-item">
                   <div class="cs-env-head">
                     <span class="mono" style="font-weight:700">${escapeHtml(env.fromAlias)}</span>
                     <span class="badge mono">@${escapeHtml(env.fromCell)}</span>
                     <span class="badge">${escapeHtml(env.kind)}</span>
                     ${env.verifiedSignature ? `<span class="badge badge-ok" title="ECDSA P-256 verified">🛡</span>` : ""}
                   </div>
                   <div class="cs-env-summary">${escapeHtml(env.summary)}</div>
                   <div class="row-actions-cell">
                     <button type="button" class="btn btn-primary btn-sm" data-cs-resolve-env="${escapeHtml(env.id)}" data-cs-resolve-action="accept">Accept</button>
                     <button type="button" class="btn btn-secondary btn-sm" data-cs-resolve-env="${escapeHtml(env.id)}" data-cs-resolve-action="reject">Decline</button>
                   </div>
                 </div>`,
               )
               .join("")}`
          : "";
      const alertMountsHtml =
        activeMountCount > 0
          ? `<div class="shell-group-heading">Mounted Spaces (${activeMountCount})</div>
             <div class="workspace-popover-actions">
               ${crossSummary.activeMounts
                 .map(
                   (m) => `<div class="cs-pop-row">
                     <button type="button" class="cs-pop-main" data-cs-switch="${escapeHtml(m.slug)}">
                       <span class="cross-space-status-dot is-${escapeHtml(m.status)}" aria-hidden="true"></span>
                       <span class="cs-pop-copy">
                         <span class="mono cs-pop-title">@${escapeHtml(m.slug)}</span>
                         <span class="cs-pop-sub">${m.status === "restricted" ? "Restricted" : m.status === "loading" ? "Loading…" : `${m.appCount} apps · ${m.recordCount} recs`}</span>
                       </span>
                     </button>
                     <button type="button" class="workspace-mount-btn" data-cs-mount="${escapeHtml(m.slug)}" aria-pressed="true">Unmount</button>
                   </div>`,
                 )
                 .join("")}
               <button type="button" class="link-btn" style="padding:0.2rem 0.5rem;align-self:flex-start" data-cs-unmount-all="1">Scope to @${escapeHtml(state.cellId)} only</button>
             </div>`
          : "";
      const alertPinsHtml =
        pinDriftApps.length > 0
          ? `<div class="shell-group-heading">App Version Pins (${pinDriftApps.length})</div>
             <div class="cell-stack-chips">
               ${pinDriftApps
                 .map(
                   (a) => `<button type="button" class="cell-stack-chip is-warn" data-nav="apps">${escapeHtml(a.label)} v${escapeHtml(a.version)}</button>`,
                 )
                 .join("")}
             </div>`
          : "";
      cellAlertPopover.innerHTML = `
        <div class="stack-popover-scroll">
          ${alertEnvHtml}
          ${alertMountsHtml}
          ${alertPinsHtml}
        </div>
        <hr class="workspace-popover-sep" aria-hidden="true">
        <div class="workspace-popover-footer">
          <button type="button" class="workspace-footer-pill" data-nav="cross-space">Cross-Space Hub →</button>
          <button type="button" class="workspace-footer-pill" data-nav="apps">Manage Stack →</button>
        </div>`;
    }
  }

  const badge = document.getElementById("conn-badge");
  const label = document.getElementById("conn-label");
  badge.hidden = state.wsStatus === "online";
  badge.className = `status-pill status-${state.wsStatus}`;
  label.textContent =
    state.wsStatus === "online" ? "Connected" : state.wsStatus === "connecting" ? "Connecting…" : "Offline";

  const presenceEl = document.getElementById("presence-list");
  const presenceOverflowBtn = document.getElementById("presence-overflow-btn");
  const presencePopoverEl = document.getElementById("presence-popover");
  const selfCanon = normalizeAlias(state.alias || "@peer");
  const myDid = state.cryptoIdentity?.did || "";
  let thisDeviceExtraTabs = 0;
  const groupedPeersMap = new Map();
  for (const p of state.presence || []) {
    if (p.sessionId === state.sessionId) continue;
    const handle = normalizeAlias(p.alias || "@peer");
    const isSameDevice = Boolean(myDid && p.deviceId && p.deviceId === myDid);
    // Ignore our own background mounted-workspace sockets so mounting doesn't clone our avatar
    if (p.activeView === "mounted" && (isSameDevice || handle === selfCanon)) continue;
    // Other tabs in this same browser profile collapse into a single "This device" entry
    if (isSameDevice) {
      thisDeviceExtraTabs += 1;
      continue;
    }
    // Same @handle on a different device stays distinct so you can see your phone vs. laptop
    const groupKey = p.deviceId && handle === selfCanon ? `${handle}::${p.deviceId}` : handle;
    const existing = groupedPeersMap.get(groupKey);
    if (existing) {
      existing.sessionCount += 1;
      if (existing.activeView === "mounted" && p.activeView && p.activeView !== "mounted") {
        existing.activeView = p.activeView;
      }
      if (!existing.platformLabel && p.platformLabel) existing.platformLabel = p.platformLabel;
    } else {
      groupedPeersMap.set(groupKey, {
        handle,
        color: p.color || "#0284c7",
        activeView: p.activeView || "overview",
        sessionCount: 1,
        deviceId: p.deviceId || "",
        platformLabel: p.platformLabel || "",
        formFactor: p.formFactor || "",
        isSelfOtherDevice: handle === selfCanon,
        knownContact: Boolean(findContactByHandle(handle)),
      });
    }
  }
  const groupedPeers = [...groupedPeersMap.values()].sort((a, b) => {
    if (a.isSelfOtherDevice !== b.isSelfOtherDevice) return a.isSelfOtherDevice ? -1 : 1;
    if (a.knownContact !== b.knownContact) return a.knownContact ? -1 : 1;
    return a.handle.localeCompare(b.handle);
  });

  const othersHtml = groupedPeers
    .slice(0, 4)
    .map((p) => {
      const initials = p.handle.replace(/^[@#]/, "").slice(0, 2).toUpperCase();
      const viewTitle = p.activeView === "mounted" ? "Mounted view" : getViewTitle(p.activeView);
      const deviceNote = p.isSelfOtherDevice
        ? ` (your ${p.platformLabel || p.formFactor || "other device"})`
        : p.platformLabel
          ? ` (${p.platformLabel})`
          : "";
      const tabsNote = p.sessionCount > 1 ? ` · ${p.sessionCount} tabs` : "";
      return `<button type="button" class="peer-avatar-only" style="background:${escapeHtml(p.color)}" data-handle-jump="${escapeHtml(p.handle)}" aria-label="${escapeHtml(`${p.handle}${deviceNote}${tabsNote} — online in ${viewTitle}, open Directory & Handles`)}" title="${escapeHtml(`${p.handle}${deviceNote}${tabsNote} is in ${viewTitle}`)}">${escapeHtml(initials)}</button>`;
    })
    .join("");
  presenceEl.innerHTML = othersHtml;

  const alertSummary = state.accessAlerts || null;
  const alertBadgeCount = Number(alertSummary?.badgeCount || 0);
  if (presenceOverflowBtn) {
    const extra = groupedPeers.length - 4;
    presenceOverflowBtn.classList.toggle("has-access-alert", alertBadgeCount > 0);
    if (extra > 0) {
      presenceOverflowBtn.hidden = false;
      presenceOverflowBtn.textContent = `+${extra}`;
      presenceOverflowBtn.setAttribute(
        "aria-label",
        `Show all ${groupedPeers.length} online peers (+${extra} more)${alertBadgeCount > 0 ? `, ${alertBadgeCount} access alert${alertBadgeCount === 1 ? "" : "s"}` : ""}`,
      );
      presenceOverflowBtn.title = `Show all ${groupedPeers.length} online peers${alertBadgeCount > 0 ? ` · ${alertBadgeCount} access alert${alertBadgeCount === 1 ? "" : "s"}` : ""}`;
    } else if (alertBadgeCount > 0 && groupedPeers.length === 0 && thisDeviceExtraTabs === 0) {
      presenceOverflowBtn.hidden = false;
      presenceOverflowBtn.textContent = `${alertBadgeCount} alert${alertBadgeCount === 1 ? "" : "s"}`;
      presenceOverflowBtn.setAttribute(
        "aria-label",
        `${alertBadgeCount} access or unknown device alert${alertBadgeCount === 1 ? "" : "s"}`,
      );
      presenceOverflowBtn.title = `${alertBadgeCount} access alert${alertBadgeCount === 1 ? "" : "s"} — review Access & Devices`;
    } else if (thisDeviceExtraTabs > 0 && groupedPeers.length === 0) {
      presenceOverflowBtn.hidden = false;
      presenceOverflowBtn.textContent = `${thisDeviceExtraTabs + 1} tabs`;
      presenceOverflowBtn.setAttribute(
        "aria-label",
        `This device has ${thisDeviceExtraTabs + 1} open tabs — view active sessions${alertBadgeCount > 0 ? `, ${alertBadgeCount} access alert${alertBadgeCount === 1 ? "" : "s"}` : ""}`,
      );
      presenceOverflowBtn.title = `This device (${thisDeviceExtraTabs + 1} open tabs)${alertBadgeCount > 0 ? ` · ${alertBadgeCount} alert${alertBadgeCount === 1 ? "" : "s"}` : ""}`;
    } else if (alertBadgeCount > 0) {
      presenceOverflowBtn.hidden = false;
      presenceOverflowBtn.textContent = `${alertBadgeCount} !`;
      presenceOverflowBtn.setAttribute(
        "aria-label",
        `${alertBadgeCount} access alert${alertBadgeCount === 1 ? "" : "s"} — open Access & Devices`,
      );
      presenceOverflowBtn.title = `${alertBadgeCount} access alert${alertBadgeCount === 1 ? "" : "s"}`;
    } else {
      presenceOverflowBtn.hidden = true;
      if (
        presencePopoverEl &&
        typeof presencePopoverEl.hidePopover === "function" &&
        presencePopoverEl.matches(":popover-open")
      ) {
        presencePopoverEl.hidePopover();
      }
    }
  }

  if (presencePopoverEl) {
    if (groupedPeers.length === 0 && thisDeviceExtraTabs === 0 && alertBadgeCount === 0) {
      presencePopoverEl.innerHTML = "";
    } else {
      const hasContactsApp = Boolean(state.schema?.entities?.["core.contact"]);
      const hasDevicesApp = Boolean(state.schema?.entities?.["devices.endpoint"]);
      const alertParts = [];
      if (alertSummary?.pendingCount > 0) alertParts.push(`${alertSummary.pendingCount} waiting approval`);
      if (alertSummary?.unknownLiveCount > 0) alertParts.push(`${alertSummary.unknownLiveCount} unverified live`);
      if (alertSummary?.recentExportUnknown > 0) alertParts.push(`${alertSummary.recentExportUnknown} unknown export`);
      const alertBannerHtml =
        alertBadgeCount > 0
          ? `<button type="button" class="presence-peer-item" ${hasDevicesApp ? `data-presence-open-devices="1"` : `data-nav="schema"`}>
               <span class="presence-peer-main">
                 <span class="peer-avatar" style="background:#d97706" aria-hidden="true">!</span>
                 <span class="presence-peer-text">
                   <span class="presence-peer-handle">Access alerts (${alertBadgeCount})</span>
                   <span class="presence-peer-sub">${escapeHtml(alertParts.join(" · ") || `${alertSummary?.anomalyCount || alertBadgeCount} recent event(s)`)}</span>
                 </span>
               </span>
               <span class="badge badge-warn">Review</span>
             </button>`
          : "";
      const selfDeviceBanner =
        thisDeviceExtraTabs > 0
          ? `<div class="presence-peer-item" style="cursor:default">
               <span class="presence-peer-main">
                 <span class="peer-avatar" style="background:${escapeHtml(state.userColor)}" aria-hidden="true">✓</span>
                 <span class="presence-peer-text">
                   <span class="presence-peer-handle mono">${escapeHtml(selfCanon)} · This device</span>
                   <span class="presence-peer-sub">${escapeHtml(getClientDeviceHints().platformLabel)} · ${thisDeviceExtraTabs + 1} open tabs</span>
                 </span>
               </span>
               <span class="badge badge-ok">This device</span>
             </div>`
          : "";
      const rowsHtml = groupedPeers
        .map((p) => {
          const initials = p.handle.replace(/^[@#]/, "").slice(0, 2).toUpperCase();
          const viewTitle = p.activeView === "mounted" ? "Mounted view" : getViewTitle(p.activeView);
          const platNote = p.platformLabel ? `${p.platformLabel} · ` : "";
          const tabsNote = p.sessionCount > 1 ? ` · ${p.sessionCount} tabs` : "";
          const badgeHtml = p.isSelfOtherDevice
            ? `<span class="badge badge-ok">Your device</span>`
            : hasContactsApp
              ? p.knownContact
                ? `<span class="badge">360°</span>`
                : `<span class="badge">+ Claim</span>`
              : "";
          return `<button type="button" class="presence-peer-item" data-presence-handle="${escapeHtml(p.handle)}">
            <span class="presence-peer-main">
              <span class="peer-avatar" style="background:${escapeHtml(p.color)}" aria-hidden="true">${escapeHtml(initials)}</span>
              <span class="presence-peer-text">
                <span class="presence-peer-handle mono">${escapeHtml(p.handle)}</span>
                <span class="presence-peer-sub">${escapeHtml(platNote)}In ${escapeHtml(viewTitle)}${escapeHtml(tabsNote)}</span>
              </span>
            </span>
            ${badgeHtml}
          </button>`;
        })
        .join("");
      presencePopoverEl.innerHTML = `
        <div class="workspace-popover-header">Online in @${escapeHtml(state.cellId)} (${groupedPeers.length + (thisDeviceExtraTabs > 0 ? 1 : 0)})</div>
        <div class="workspace-dropdown-list">${alertBannerHtml}${selfDeviceBanner}${rowsHtml}</div>
        ${
          hasContactsApp || hasDevicesApp
            ? `<hr class="workspace-popover-sep" aria-hidden="true">
               <div class="workspace-popover-actions">
                 ${hasDevicesApp ? `<button type="button" class="presence-peer-item" data-presence-open-devices="1"><span class="presence-peer-handle">Open Device Manager →</span></button>` : ""}
                 ${hasContactsApp ? `<button type="button" class="presence-peer-item" data-presence-open-crm="1"><span class="presence-peer-handle">Open Directory &amp; Handles →</span></button>` : ""}
               </div>`
            : ""
        }`;
    }
  }

  const popoverAliasLabel = document.getElementById("popover-alias-label");
  const guestNow = isGuestAlias(state.alias);
  if (popoverAliasLabel) popoverAliasLabel.textContent = guestNow ? "Guest (Sign in)" : state.alias;

  const topbarAccountLabel = document.getElementById("topbar-account-label");
  const topbarAccountDot = document.getElementById("topbar-account-dot");
  if (topbarAccountLabel) {
    topbarAccountLabel.textContent = guestNow ? "Sign in" : state.alias;
    topbarAccountLabel.classList.toggle("mono", !guestNow);
  }
  if (topbarAccountDot) {
    let isPendingDevice = false;
    if (!guestNow && state.cryptoIdentity?.did) {
      const myEp = Object.values(state.projection?.entities?.["devices.endpoint"] || {}).find(
        (ep) =>
          ep?.data?.archived !== true &&
          String(ep?.data?.deviceDid || "") === state.cryptoIdentity.did &&
          normalizeAlias(ep?.data?.ownerAlias || "", "") === normalizeAlias(state.alias, ""),
      );
      isPendingDevice = myEp?.data?.trustStatus === "pending";
    }
    topbarAccountDot.classList.toggle("is-signed-in", !guestNow && !isPendingDevice);
    topbarAccountDot.classList.toggle("is-pending", !guestNow && isPendingDevice);
  }

  const installedApps = state.schema?.apps || [];
  const entitiesMap = state.projection?.entities || {};
  const schemaEntities = Object.values(state.schema?.entities || {}).filter((e) => !e.navHidden);
  const schemaRegisters = Object.values(state.schema?.registers || {});

  const modeSection = document.getElementById("workspace-mode-section");
  if (modeSection) {
    modeSection.hidden = true;
  }
  const modeSwitcher = document.getElementById("workspace-mode-switcher");
  if (modeSwitcher) {
    modeSwitcher.querySelectorAll("[data-workspace-mode]").forEach((btn) => {
      const active = btn.dataset.workspaceMode === state.workspaceMode;
      btn.setAttribute("aria-pressed", String(active));
      btn.classList.toggle("active", active);
    });
  }

  const eligibleShells = listEligibleShells();
  const activeShell = getActiveShell();
  const inFullShell = Boolean(activeShell && !isSystemUtilityView(state.activeView));
  const appShellRoot = document.querySelector(".app-shell");
  if (appShellRoot) {
    appShellRoot.classList.toggle("has-active-shell", inFullShell);
    if (inFullShell && activeShell) appShellRoot.dataset.activeShell = activeShell.id;
    else delete appShellRoot.dataset.activeShell;
  }

  const shellBtn = document.getElementById("shell-switcher-btn");
  const shellDot = document.getElementById("shell-switcher-dot");
  const shellLabel = document.getElementById("shell-switcher-label");
  const shellPopover = document.getElementById("shell-switcher-popover");
  const shellReturnBtn = document.getElementById("shell-return-btn");

  if (shellReturnBtn) {
    const returnTop = state.shellReturnStack.length > 0 ? state.shellReturnStack[state.shellReturnStack.length - 1] : null;
    if (activeShell && isSystemUtilityView(state.activeView)) {
      shellReturnBtn.hidden = false;
      shellReturnBtn.textContent = `← ${activeShell.label}`;
      shellReturnBtn.title = `Return to ${activeShell.label}`;
    } else if (returnTop) {
      shellReturnBtn.hidden = false;
      shellReturnBtn.textContent = `← ${returnTop.label}`;
      shellReturnBtn.title = `Back to ${returnTop.label}`;
    } else {
      shellReturnBtn.hidden = true;
    }
  }

  if (shellBtn && shellPopover) {
    const showSwitcher = eligibleShells.length > 0 && !isSystemUtilityView(state.activeView);
    shellBtn.hidden = !showSwitcher;
    if (showSwitcher) {
      const currentName = activeShell ? activeShell.label : "Minimal";
      const currentColor = activeShell ? activeShell.accent : "#64748b";
      if (shellLabel) shellLabel.textContent = currentName;
      if (shellDot) shellDot.style.background = currentColor;
      const pinnedId = state.projection?.uiConfig?.activeShell || "";
      const workspaceIds = new Set(["messenger", "docs", "planner", "treasury", "canvas"]);
      const domainShells = eligibleShells.filter((s) => !workspaceIds.has(s.id));
      const toolShells = eligibleShells.filter((s) => workspaceIds.has(s.id));

      const SHORT_HINTS = {
        social: "Feed, circles & market",
        operations: "Orders, AR & stock",
        projects: "Deployments, features & notes",
        crew: "Projects, tabs & gear",
        family: "Hearth, care & chores",
        market: "Storefront & credits",
        barter: "Offers, wants & swaps",
        assembly: "Proposals & commons",
        people: "360° profiles & pipeline",
        messenger: "Channels, DMs & threads",
        docs: "Pages & live embeds",
        planner: "Today, river & calendar",
        treasury: "Balances & postings",
        canvas: "Multi-pane split grid",
        tour: "Stops, map, roadtrip, chat & host",
      };

      const renderOptRow = (sh) => {
        const isCurrent = activeShell?.id === sh.id;
        const isPinned = pinnedId === sh.id;
        const shortDesc = SHORT_HINTS[sh.id] || sh.tagline || "";
        return `<div class="shell-option-row">
          <button type="button" class="shell-option-btn" style="--opt-accent:${escapeHtml(sh.accent)}" data-choose-shell="${escapeHtml(sh.id)}" aria-current="${isCurrent ? "true" : "false"}">
            <span class="shell-option-dot" aria-hidden="true"></span>
            <span class="shell-option-copy">
              <span class="shell-option-title">${escapeHtml(sh.label)}</span>
              <span class="shell-option-desc">${isCurrent ? "Active" : escapeHtml(shortDesc)}</span>
            </span>
          </button>
          <button type="button" class="shell-pin-inline-btn${isPinned ? " is-pinned" : ""}" data-pin-shell="${escapeHtml(sh.id)}" aria-label="Set ${escapeHtml(sh.label)} as space default" title="${isPinned ? "Space default" : `Set ${escapeHtml(sh.label)} as space default`}">${isPinned ? "★" : "☆"}</button>
        </div>`;
      };

      const CATALOG_EXPERIENCES = [
        { shellId: "social", appId: "social", label: "Social", accent: "#e11d48", desc: "Feed, circles & market" },
        { shellId: "projects", appId: "projects", label: "Projects & Deploys", accent: "#4338ca", desc: "Deployments, features & notes" },
        { shellId: "crew", appId: "friends", label: "Friends & Projects", accent: "#7c3aed", desc: "Projects, tabs & gear" },
        { shellId: "operations", appId: "business", label: "Operations", accent: "#2563eb", desc: "Orders, AR & stock" },
        { shellId: "family", appId: "family", label: "Family Hearth", accent: "#d97706", desc: "Hearth, care & chores" },
        { shellId: "market", appId: "trade", label: "Marketplace", accent: "#0d9488", desc: "Storefront & credits" },
        { shellId: "barter", appId: "barter", label: "Barter Market", accent: "#0d9488", desc: "Offers, wants & swaps" },
        { shellId: "assembly", appId: "tribal", label: "Civic Assembly", accent: "#0f766e", desc: "Proposals & commons" },
        { shellId: "tour", appId: "tour", label: "Permaculture Tour", accent: "#2D5A27", desc: "Stops, map, roadtrip, chat & host portal" },
      ];
      const eligibleIdSet = new Set(eligibleShells.map((s) => s.id));
      const catalogIdSet = new Set((state.catalog || []).map((a) => a.id));
      const canInstallApps = Boolean(state.schema?.intents?.["kernel.installApp"]);
      const addableExperiences = canInstallApps
        ? CATALOG_EXPERIENCES.filter((x) => !eligibleIdSet.has(x.shellId) && catalogIdSet.has(x.appId))
        : [];

      shellPopover.innerHTML = `
        ${domainShells.length > 0 ? `<div class="shell-group-heading">Experiences</div><div class="workspace-popover-actions">${domainShells.map(renderOptRow).join("")}</div>` : ""}
        ${domainShells.length > 0 ? `<hr class="workspace-popover-sep" aria-hidden="true">` : ""}
        <div class="shell-group-heading">Views</div>
        <div class="workspace-popover-actions">
          ${toolShells.map(renderOptRow).join("")}
          <div class="shell-option-row">
            <button type="button" class="shell-option-btn" style="--opt-accent:#64748b" data-choose-shell="classic" aria-current="${!activeShell ? "true" : "false"}">
              <span class="shell-option-dot" aria-hidden="true"></span>
              <span class="shell-option-copy">
                <span class="shell-option-title">Minimal Inbox</span>
                <span class="shell-option-desc">${!activeShell ? "Active" : "Topbar & triage list"}</span>
              </span>
            </button>
            <button type="button" class="shell-pin-inline-btn${pinnedId === "classic" ? " is-pinned" : ""}" data-pin-shell="classic" aria-label="Set Minimal Inbox as space default" title="Set Minimal Inbox as space default">${pinnedId === "classic" ? "★" : "☆"}</button>
          </div>
        </div>
        ${
          addableExperiences.length > 0
            ? `<hr class="workspace-popover-sep" aria-hidden="true">
               <button type="button" class="shell-add-toggle-btn" data-toggle-add-experiences="1" aria-expanded="${state.showAddExperiencesMenu ? "true" : "false"}" aria-controls="shell-add-exp-list">
                 <span>+ Add experience to @${escapeHtml(state.cellId)} (${addableExperiences.length})</span>
                 <span aria-hidden="true">${state.showAddExperiencesMenu ? "▴" : "▾"}</span>
               </button>
               <div id="shell-add-exp-list" class="workspace-popover-actions"${state.showAddExperiencesMenu ? "" : " hidden"}>
                 ${addableExperiences
                   .map(
                     (ax) => `<div class="shell-option-row">
                       <button type="button" class="shell-option-btn" style="--opt-accent:${escapeHtml(ax.accent)}" data-activate-shell-app="${escapeHtml(ax.appId)}" data-activate-shell-id="${escapeHtml(ax.shellId)}">
                         <span class="shell-option-dot" aria-hidden="true"></span>
                         <span class="shell-option-copy">
                           <span class="shell-option-title">+ ${escapeHtml(ax.label)}</span>
                           <span class="shell-option-desc">${escapeHtml(ax.desc)}</span>
                         </span>
                       </button>
                     </div>`,
                   )
                   .join("")}
               </div>`
            : ""
        }
        <hr class="workspace-popover-sep" aria-hidden="true">
        <div class="workspace-popover-actions">
          <button type="button" class="workspace-menu-item" data-nav="apps">
            <span class="workspace-item-icon" aria-hidden="true">⊞</span>
            <span>Manage App Stack (${stackSummary.totals.apps}) →</span>
          </button>
        </div>`;
    }
  }

  const eligibleDocks = inFullShell
    ? []
    : Array.from(dockRegistry.values()).filter((d) => {
        try { return Boolean(d.shouldShow(state)); } catch { return false; }
      });
  const activeDock = eligibleDocks.find((d) => d.id === state.activeDockId) || eligibleDocks[0] || null;
  if (activeDock) state.activeDockId = activeDock.id;

  const dockToggleBtn = document.getElementById("toggle-dock-btn");
  const dockTriggerLabel = document.getElementById("dock-trigger-label");
  const dockCount = document.getElementById("dock-count");
  const layoutBody = document.getElementById("layout-body");
  const showDockHere = Boolean(activeDock && state.dockOpen && !inFullShell);
  if (dockToggleBtn) {
    dockToggleBtn.hidden = eligibleDocks.length === 0 || inFullShell;
    dockToggleBtn.setAttribute("aria-pressed", String(Boolean(showDockHere)));
  }
  if (dockTriggerLabel && activeDock) dockTriggerLabel.textContent = activeDock.label;
  if (dockCount) {
    const bVal = activeDock?.badge ? Number(activeDock.badge(state) || 0) : 0;
    dockCount.hidden = !activeDock?.badge;
    dockCount.textContent = String(bVal);
  }
  if (layoutBody) {
    layoutBody.classList.toggle("is-full-shell", inFullShell);
    if (inFullShell && activeShell) layoutBody.dataset.activeShell = activeShell.id;
    else delete layoutBody.dataset.activeShell;
    layoutBody.classList.toggle("has-workspace-dock", showDockHere);
    layoutBody.classList.toggle("has-split-stage", Boolean(!inFullShell && state.splitView));
    const inspectorOpen = Boolean(state.activeInspector && isPopoverPanelOpen(document.getElementById("record-drawer")));
    layoutBody.classList.toggle("has-inspector-right", inspectorOpen && state.inspectorDock === "right");
    layoutBody.classList.toggle("has-inspector-left", inspectorOpen && state.inspectorDock === "left");
    layoutBody.dataset.workspaceMode = state.workspaceMode;
  }

  const eventsCountEl = document.getElementById("nav-count-events");
  if (eventsCountEl) eventsCountEl.textContent = String(state.events.length);

  if (inFullShell) {
    const contextNav = document.getElementById("context-nav");
    const inboxBtn = document.getElementById("context-inbox-btn");
    const domainStrip = document.getElementById("context-domain-strip");
    const domainBtn = document.getElementById("domain-switcher-btn");
    let shellTabsList = [];
    if (activeShell && typeof activeShell.topbarTabs === "function") {
      try {
        const res = activeShell.topbarTabs(state, { tab: getShellTab(activeShell.id) });
        if (Array.isArray(res)) shellTabsList = res;
      } catch { /* isolate shell tab errors */ }
    }
    if (activeShell && typeof activeShell.renderTopbarNav === "function" && contextNav && domainStrip) {
      let navHtml = "";
      try {
        navHtml = String(activeShell.renderTopbarNav(state, { tab: getShellTab(activeShell.id) }) || "");
      } catch { /* isolate shell nav errors */ }
      if (navHtml) {
        contextNav.hidden = false;
        if (inboxBtn) inboxBtn.hidden = true;
        if (domainBtn) domainBtn.hidden = true;
        domainStrip.innerHTML = navHtml;
        domainStrip.querySelectorAll("[data-topbar-shell-tab]").forEach((btn) => {
          btn.addEventListener("click", () => setShellTab(btn.dataset.topbarShellTab, activeShell.id));
        });
      } else {
        contextNav.hidden = true;
      }
    } else if (shellTabsList.length > 0 && contextNav && domainStrip) {
      contextNav.hidden = false;
      if (inboxBtn) inboxBtn.hidden = true;
      if (domainBtn) domainBtn.hidden = true;
      const curTab = getShellTab(activeShell.id);
      domainStrip.innerHTML = shellTabsList
        .map((t) => {
          const isActive = t.active !== undefined ? Boolean(t.active) : curTab === t.id;
          const cnt = Number(t.count || 0);
          return `<button type="button" class="context-pill${isActive ? " active" : ""}" data-topbar-shell-tab="${escapeHtml(t.id)}"${isActive ? ' aria-current="page"' : ""}>${t.liveDot ? `<span class="dot" style="inline-size:6px;block-size:6px;border-radius:999px;background:#22c55e;display:inline-block" aria-hidden="true"></span>` : ""}<span>${escapeHtml(t.label)}</span>${cnt > 0 ? `<span class="nav-count">${escapeHtml(String(cnt))}</span>` : ""}</button>`;
        })
        .join("");
      domainStrip.querySelectorAll("[data-topbar-shell-tab]").forEach((btn) => {
        btn.addEventListener("click", () => setShellTab(btn.dataset.topbarShellTab, activeShell.id));
      });
    } else if (contextNav) {
      contextNav.hidden = true;
    }
  } else {
    const inboxBtn = document.getElementById("context-inbox-btn");
    if (inboxBtn) inboxBtn.hidden = false;
    renderContextualNav(installedApps, entitiesMap, schemaEntities, schemaRegisters);
  }

  const brandBtn = document.querySelector('.brand-group[data-nav="overview"]');
  if (brandBtn) {
    const onPrimary = state.activeView === "overview";
    brandBtn.classList.toggle("active", onPrimary);
    if (onPrimary) brandBtn.setAttribute("aria-current", "page");
    else brandBtn.removeAttribute("aria-current");
  }

  renderWorkspaceDock();
  renderTopbarWidgets();
}

function renderQuickCreateMenu() {
  const qcBtn = document.getElementById("quick-create-btn");
  if (qcBtn) qcBtn.hidden = true;
}

function renderContextualNav(installedApps, entitiesMap, schemaEntities, schemaRegisters) {
  const contextNav = document.getElementById("context-nav");
  const inboxBtn = document.getElementById("context-inbox-btn");
  const inboxCountEl = document.getElementById("inbox-nav-count");
  const domainStrip = document.getElementById("context-domain-strip");
  const domainBtn = document.getElementById("domain-switcher-btn");
  const domainLabel = document.getElementById("domain-switcher-label");
  const domainPopover = document.getElementById("domain-switcher-popover");
  renderQuickCreateMenu(installedApps);
  if (!contextNav) return;

  const showNav = installedApps.length > 0;
  contextNav.hidden = !showNav;
  if (!showNav) return;

  const inboxItems = buildInboxItems();
  const dismissedSet = getDismissedInboxKeys();
  const activeInbox = inboxItems.filter((it) => !dismissedSet.has(it.key));
  const urgentCount = activeInbox.filter((it) => it.priority === "urgent").length;
  const actionCount = activeInbox.filter((it) => it.priority === "urgent" || it.priority === "todo").length;

  if (inboxCountEl) {
    inboxCountEl.hidden = actionCount === 0;
    inboxCountEl.textContent = String(actionCount);
    inboxCountEl.classList.toggle("nav-count-urgent", urgentCount > 0);
  }
  if (inboxBtn) {
    const onInbox = state.activeView === "overview";
    inboxBtn.classList.toggle("active", onInbox);
    if (onInbox) inboxBtn.setAttribute("aria-current", "page");
    else inboxBtn.removeAttribute("aria-current");
  }

  // Show the primary surface of each installed app first so multi-entity apps never crowd out single-entity apps
  const candidates = schemaEntities.filter((e) => e.id !== "chat.channel");
  const seenApps = new Set();
  const appLeadEntities = [];
  const appSecondaryEntities = [];
  for (const ent of candidates) {
    const appKey = ent.appId || ent.id.split(".")[0];
    if (!seenApps.has(appKey)) {
      seenApps.add(appKey);
      appLeadEntities.push(ent);
    } else {
      appSecondaryEntities.push(ent);
    }
  }
  const primaryEntities = [...appLeadEntities, ...appSecondaryEntities];
  const inlineDomains = primaryEntities.slice(0, 6);
  const overflowDomains = primaryEntities.slice(6);
  const inlineIds = new Set(inlineDomains.map((e) => `entity:${e.id}`));

  if (domainStrip) {
    domainStrip.innerHTML = inlineDomains
      .map((entity) => {
        const viewId = `entity:${entity.id}`;
        const active = state.activeView === viewId;
        return `<button type="button" class="context-pill${active ? " active" : ""}" data-lens-nav="${escapeHtml(viewId)}"${active ? ' aria-current="page"' : ""}>${escapeHtml(entity.pluralLabel)}</button>`;
      })
      .join("");
    domainStrip.querySelectorAll("[data-lens-nav]").forEach((btn) => {
      btn.addEventListener("click", () => navigateTo(btn.dataset.lensNav));
    });
  }

  const hasOverflow = overflowDomains.length > 0 || schemaRegisters.length > 0;
  if (domainBtn) {
    domainBtn.hidden = !hasOverflow;
  }
  if (!hasOverflow) return;

  let currentLabel = "More";
  let onOverflowActive = false;
  if (!inlineIds.has(state.activeView)) {
    if (ENTITY_VIEW_RE.test(state.activeView)) {
      const eid = state.activeView.slice("entity:".length);
      if (eid !== "chat.channel") {
        currentLabel = state.schema?.entities?.[eid]?.pluralLabel || eid;
        onOverflowActive = true;
      }
    } else if (state.activeView === "registers") {
      currentLabel = "Ledgers";
      onOverflowActive = true;
    }
  }
  if (domainLabel) domainLabel.textContent = currentLabel;
  if (domainBtn) domainBtn.classList.toggle("active", onOverflowActive);

  if (domainPopover) {
    const renderOverflowItem = (viewId, label) => {
      const active = state.activeView === viewId;
      return `<button type="button" class="workspace-menu-item${active ? " active" : ""}" data-nav="${escapeHtml(viewId)}">
        <span class="workspace-menu-label">${escapeHtml(label)}</span>
      </button>`;
    };
    const rows = [
      ...overflowDomains.map((entity) => renderOverflowItem(`entity:${entity.id}`, entity.pluralLabel)),
      schemaRegisters.length > 0 ? renderOverflowItem("registers", "Ledgers") : "",
    ]
      .filter(Boolean)
      .join("");

    domainPopover.innerHTML = `<div class="workspace-popover-actions">${rows}</div>`;
  }
}

// ---------- Keystroke Input Binding ----------
function wireCollabTextInput(el) {
  const noteId = el.dataset.collabNote;
  const field = el.dataset.collabField === "alias" ? "alias" : "content";
  if (!noteId) return;
  livePrevText.set(el, el.value);

  const flushPatch = () => {
    const prev = livePrevText.get(el) ?? "";
    const next = el.value;
    const op = computeTextPatch(prev, next);
    if (!op) return;

    livePrevText.set(el, next);
    const existing = getNoteWorkingCopy(noteId);
    state.liveDrafts[noteId] = {
      noteId,
      alias: field === "alias" ? next : existing.alias,
      content: field === "content" ? next : existing.content,
      rev: existing.rev,
      updatedBy: state.alias,
      updatedAt: new Date().toISOString(),
    };
    updateLiveDraftUI(noteId);

    const pos = typeof el.selectionStart === "number" ? el.selectionStart : next.length;
    sendWs({
      type: "collab:patch",
      noteId,
      field,
      op,
      baseRev: existing.rev,
      caret: caretLineCol(next, pos),
    });
  };

  el.addEventListener("input", () => {
    const key = `${noteId}:${field}`;
    clearTimeout(patchTimers.get(key));
    const lastChar = el.value.slice((el.selectionStart || 1) - 1, el.selectionStart || 1);
    if (lastChar === " " || lastChar === "\n" || el.value.length < (livePrevText.get(el) || "").length) {
      flushPatch();
    } else {
      patchTimers.set(key, setTimeout(flushPatch, 35));
    }
  });
}

function applyRemotePatchToVisibleEditors(msg) {
  const selector = `[data-collab-note="${CSS.escape(msg.noteId)}"][data-collab-field="${CSS.escape(msg.field)}"]`;
  for (const el of document.querySelectorAll(selector)) {
    const current = el.value;
    const selStart = el.selectionStart;
    const selEnd = el.selectionEnd;
    const nextValue =
      msg.field === "alias" ? String(msg.noteAlias ?? "") : String(msg.content ?? applyTextPatch(current, msg.op));

    if (current !== nextValue) {
      const localOp = computeTextPatch(current, nextValue) || msg.op;
      el.value = nextValue;
      livePrevText.set(el, nextValue);
      if (document.activeElement === el && typeof selStart === "number" && typeof selEnd === "number") {
        el.setSelectionRange(transformIndex(selStart, localOp), transformIndex(selEnd, localOp));
      }
    }
  }
}

// ---------- WebSocket Connection ----------
function sendWs(payload) {
  if (state.ws && state.ws.readyState === WebSocket.OPEN) {
    state.ws.send(JSON.stringify(payload));
    return true;
  }
  return false;
}

function getOrCreateTabId() {
  try {
    let tid = sessionStorage.getItem("sc_tab_id");
    if (!tid || !/^[A-Za-z0-9._-]{4,64}$/.test(tid)) {
      tid = `tab_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
      sessionStorage.setItem("sc_tab_id", tid);
    }
    return tid;
  } catch {
    return "tab_ephemeral";
  }
}

function getClientDeviceHints() {
  const isStandalone =
    typeof window !== "undefined" &&
    Boolean(window.matchMedia?.("(display-mode: standalone)")?.matches);
  const uad = typeof navigator !== "undefined" ? navigator.userAgentData : null;
  if (uad) {
    const platform = String(uad.platform || "Device").trim();
    const brands = Array.isArray(uad.brands) ? uad.brands : [];
    const preferredBrand =
      brands.find((b) => b?.brand && !/Not.?A.?Brand|Chromium/i.test(b.brand))?.brand ||
      brands.find((b) => b?.brand && !/Not.?A.?Brand/i.test(b.brand))?.brand ||
      "Browser";
    const shortBrand = preferredBrand
      .replace(/^Google\s+/i, "")
      .replace(/^Microsoft\s+/i, "")
      .trim();
    const formFactor = isStandalone ? "pwa" : uad.mobile ? "mobile" : "desktop";
    return {
      platformLabel: `${platform} · ${shortBrand}`.slice(0, 48),
      formFactor,
    };
  }
  const coarseMobile =
    typeof window !== "undefined" &&
    Boolean(window.matchMedia?.("(pointer: coarse) and (max-width: 768px)")?.matches);
  return {
    platformLabel: isStandalone
      ? "Web App · Standalone"
      : coarseMobile
        ? "Mobile · Browser"
        : "Desktop · Browser",
    formFactor: isStandalone ? "pwa" : coarseMobile ? "mobile" : "desktop",
  };
}

async function disconnectPresenceSession(spec = {}) {
  const res = await cellFetch(`/api/cells/${encodeURIComponent(state.cellId)}/sessions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...(spec.sessionId ? { sessionId: spec.sessionId } : {}),
      ...(spec.deviceId ? { deviceId: spec.deviceId } : {}),
      ...(state.cryptoIdentity?.did ? { callerDeviceId: state.cryptoIdentity.did } : {}),
    }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.ok) {
    throw new Error(json.error || "Could not disconnect session.");
  }
  if (Array.isArray(json.presence)) {
    state.presence = json.presence;
    updateChrome();
    renderView();
  }
  return json;
}

function connectWebSocket() {
  clearTimeout(state.reconnectTimer);
  clearInterval(state.pingTimer);
  if (state.ws) {
    try { state.ws.close(); } catch { /* ignore */ }
  }

  state.wsStatus = "connecting";
  updateChrome();

  const proto = location.protocol === "https:" ? "wss:" : "ws:";
  const hints = getClientDeviceHints();
  const params = new URLSearchParams({
    alias: state.alias,
    color: state.userColor,
    view: state.activeView,
    tabId: getOrCreateTabId(),
    platform: hints.platformLabel,
    form: hints.formFactor,
  });
  if (state.cryptoIdentity?.did) params.set("deviceId", state.cryptoIdentity.did);
  const token = getCellToken();
  if (token) params.set("token", token);
  const ws = new WebSocket(`${proto}//${location.host}/ws/cells/${encodeURIComponent(state.cellId)}?${params}`);
  state.ws = ws;

  ws.addEventListener("open", () => {
    state.wsStatus = "online";
    state.authError = null;
    updateChrome();
    flushOfflineQueue();
    ensureCryptoIdentity().then((id) => {
      if (id?.did && ws.readyState === WebSocket.OPEN) {
        const h = getClientDeviceHints();
        ws.send(
          JSON.stringify({
            type: "presence:set",
            deviceId: id.did,
            tabId: getOrCreateTabId(),
            platformLabel: h.platformLabel,
            formFactor: h.formFactor,
          }),
        );
      }
    });
    state.pingTimer = setInterval(() => {
      if (ws.readyState === WebSocket.OPEN) ws.send("ping");
    }, 25000);
  });

  ws.addEventListener("message", (event) => {
    if (event.data === "pong") return;
    let msg;
    try { msg = JSON.parse(event.data); } catch { return; }

    if (msg.type === "auth:challenge" && msg.nonce) {
      ensureCryptoIdentity().then(async (id) => {
        if (!id?.privateKey || !id?.pubKeyToken || ws.readyState !== WebSocket.OPEN) return;
        const challengeCell = String(msg.cellId || state.cellId).trim().toLowerCase();
        const material = `sovereign-cell-ws/v1\n${challengeCell}\n${String(msg.nonce).trim()}`;
        try {
          const sig = await signClientMaterial(id.privateKey, material);
          const h = getClientDeviceHints();
          ws.send(
            JSON.stringify({
              type: "auth:prove",
              pubKey: id.pubKeyToken,
              sig,
              tabId: getOrCreateTabId(),
              platformLabel: h.platformLabel,
              formFactor: h.formFactor,
            }),
          );
        } catch { /* ignore if WebCrypto signing fails */ }
      });
      return;
    } else if (msg.type === "auth:pending") {
      state.pendingApproval = true;
      state.pendingApprovalMessage = msg.message || "Waiting for workspace admin approval for this device.";
      state.authError = null;
      updateChrome();
      renderView();
      return;
    } else if (msg.type === "access:alert") {
      if (msg.accessAlerts) state.accessAlerts = msg.accessAlerts;
      updateChrome();
      const d = msg.entry?.detail || "";
      if (d === "multi_device_reuse" || d === "device_bound_mismatch") {
        toast("Alert: Invite link was tried from another device.", "error");
      } else if (d === "revoked_key" || d === "bad_ws_sig") {
        toast("Alert: Rejected connection with invalid or revoked device key.", "error");
      } else if (msg.entry?.kind === "export" && msg.entry?.tier === "unknown") {
        toast("Alert: Workspace export downloaded by an unverified device.", "error");
      }
      return;
    } else if (msg.type === "cell:init") {
      state.sessionId = msg.sessionId;
      state.catalog = msg.catalog || state.catalog;
      state.packs = msg.packs || state.packs;
      state.installedAppIds = msg.installedAppIds || (msg.schema?.apps || []).map((a) => a.id);
      state.installedApps = msg.installedApps || state.installedApps;
      state.accessMode = msg.accessMode || "open";
      state.tokens = msg.tokens || [];
      if (msg.accessAlerts) state.accessAlerts = msg.accessAlerts;
      state.pendingApproval = false;
      state.pendingApprovalMessage = "";
      state.authError = null;
      state.events = msg.events || [];
      state.presence = msg.presence || [];
      state.chain = msg.chain;
      state.liveDrafts = msg.liveDrafts || {};
      state.envelopes = msg.envelopes || [];
      applyPrimaryCellSnapshot(msg.schema, msg.projection);
      saveCachedCellSnapshot(state.cellId, {
        catalog: state.catalog,
        packs: state.packs,
        installedAppIds: state.installedAppIds,
        installedApps: state.installedApps,
        accessMode: state.accessMode,
        schema: msg.schema,
        projection: msg.projection,
        events: state.events,
        chain: state.chain,
        envelopes: state.envelopes,
      });
      const notes = Object.values(state.projection?.entities?.["collab.note"] || {});
      if (!state.activeNoteId && notes.length > 0) state.activeNoteId = notes[0].id;
      applyCellUiConfig();
      syncAppUiModules();
      notifyLifecycleHooks("state");
      syncMountedWorkspaces();
      ensureValidActiveView();
      updateChrome();
      renderView();
      maybeRedeemPendingInvite();
    } else if (msg.type === "cell:update" || msg.type === "cell:sync") {
      if (msg.accessAlerts) state.accessAlerts = msg.accessAlerts;
      if (
        msg.approvedDeviceDid &&
        state.pendingApproval &&
        state.cryptoIdentity?.did &&
        msg.approvedDeviceDid === state.cryptoIdentity.did
      ) {
        state.pendingApproval = false;
        state.pendingApprovalMessage = "";
        state.authError = null;
        toast("Device approved — entering workspace.", "success");
        fetchInitialFallback();
        connectWebSocket();
        return;
      }
      if (msg.catalog) state.catalog = msg.catalog;
      if (msg.packs) state.packs = msg.packs;
      if (msg.installedAppIds) state.installedAppIds = msg.installedAppIds;
      else if (msg.schema?.apps) state.installedAppIds = msg.schema.apps.map((a) => a.id);
      if (msg.installedApps) state.installedApps = msg.installedApps;
      if (msg.accessMode) state.accessMode = msg.accessMode;
      if (msg.tokens) state.tokens = msg.tokens;
      if (Array.isArray(msg.events)) {
        state.events = msg.events;
      } else if (Array.isArray(msg.deltaEvents) && msg.deltaEvents.length > 0) {
        const seenSeqs = new Set(state.events.map((e) => e.seq));
        const merged = [...state.events];
        for (const ev of msg.deltaEvents) {
          if (ev && !seenSeqs.has(ev.seq)) {
            seenSeqs.add(ev.seq);
            merged.push(ev);
          }
        }
        merged.sort((a, b) => a.seq - b.seq);
        state.events = merged;
      } else if (msg.event && !state.events.some((e) => e.seq === msg.event.seq)) {
        state.events = [...state.events, msg.event];
      }
      state.chain = msg.chain || state.chain;
      if (msg.liveDrafts) state.liveDrafts = msg.liveDrafts;
      if (msg.envelopes) state.envelopes = msg.envelopes;
      applyPrimaryCellSnapshot(msg.schema || state.rawSchema, msg.projection);
      saveCachedCellSnapshot(state.cellId, {
        catalog: state.catalog,
        packs: state.packs,
        installedAppIds: state.installedAppIds,
        installedApps: state.installedApps,
        accessMode: state.accessMode,
        schema: msg.schema || state.rawSchema,
        projection: msg.projection,
        events: state.events,
        chain: state.chain,
        envelopes: state.envelopes,
      });
      const notes = Object.values(state.projection?.entities?.["collab.note"] || {});
      if (!state.activeNoteId && notes.length > 0) state.activeNoteId = notes[0].id;
      if (msg.event) {
        toast(`${msg.event.actorAlias}: ${describeEventPlain(msg.event)}`);
      }
      applyCellUiConfig();
      syncAppUiModules();
      notifyLifecycleHooks("state");
      ensureValidActiveView();
      updateChrome();
      const activeEl = document.activeElement;
      const activeId = activeEl?.id || "";
      const isTypingInChat = Boolean(
        activeEl?.classList?.contains("sc-chat-input") ||
          activeEl?.classList?.contains("sc-chat-search"),
      );
      const isEditingLive =
        Boolean(activeEl?.dataset?.collabNote) ||
        activeId === "note-content-input" ||
        activeId === "note-alias-input" ||
        activeId === "inbox-quick-todo-input" ||
        activeId === "inbox-search-input" ||
        activeId === "table-search-input";
      if (isTypingInChat && msg.event?.appId !== "kernel") {
        const viewRoot = document.getElementById("view-root");
        viewRoot?.querySelectorAll("sc-chat-pane, sc-activity-strip").forEach((el) => {
          el.render?.(false);
        });
        viewRoot?.querySelectorAll("sc-activity-badge, sc-record-embed").forEach((el) => {
          el.render?.();
        });
      } else if (!isEditingLive || msg.event?.intentId === "collab.updateNote" || msg.event?.appId === "kernel") {
        renderView();
      } else {
        refreshNoteSidebarOnly();
      }
      if (state.activeInspector && isPopoverPanelOpen(recordDrawerEl)) {
        refreshRecordDrawer(true);
      }
      if (state.pendingDialogIntent && isPopoverPanelOpen(intentDialog)) {
        renderIntentFormSidePane(false);
      }
      renderWorkspaceDock();
    } else if (msg.type === "ephemeral:signal") {
      emitSignal(msg);
    } else if (msg.type === "collab:patch") {
      state.liveDrafts[msg.noteId] = {
        noteId: msg.noteId,
        alias: msg.noteAlias,
        content: msg.content,
        rev: msg.rev,
        updatedBy: msg.alias,
        updatedAt: msg.updatedAt,
      };
      state.remoteCarets.set(msg.sessionId, {
        alias: msg.alias,
        color: msg.color,
        noteId: msg.noteId,
        field: msg.field,
        caret: msg.caret,
        at: Date.now(),
      });
      applyRemotePatchToVisibleEditors(msg);
      updateLiveDraftUI(msg.noteId);
    } else if (msg.type === "collab:ack") {
      const existing = state.liveDrafts[msg.noteId];
      if (existing) {
        existing.rev = msg.rev;
        existing.updatedAt = msg.updatedAt;
      }
      updateLiveDraftUI(msg.noteId);
    } else if (msg.type === "cell:deleted") {
      if (msg.cellId && msg.cellId === state.cellId) {
        toast(`Workspace @${msg.cellId} was deleted — returning to @demo.`);
        switchWorkspace("demo");
        forgetWorkspace(msg.cellId);
      }
    } else if (msg.type === "presence:update") {
      state.presence = msg.presence || [];
      updateChrome();
    }
  });

  ws.addEventListener("close", () => {
    clearInterval(state.pingTimer);
    if (state.ws === ws) {
      state.wsStatus = "offline";
      updateChrome();
      state.reconnectTimer = setTimeout(connectWebSocket, 1800);
    }
  });
}

async function hydrateFromCachedCellSnapshot(cellId) {
  if (state.rawProjection) return false;
  const cached = await loadCachedCellSnapshot(cellId);
  if (!cached || !cached.schema || !cached.projection) return false;
  state.catalog = cached.catalog || state.catalog || [];
  state.packs = cached.packs || state.packs || [];
  state.installedAppIds = cached.installedAppIds || (cached.schema?.apps || []).map((a) => a.id);
  state.installedApps = cached.installedApps || [];
  state.accessMode = cached.accessMode || "open";
  state.events = cached.events || [];
  state.chain = cached.chain || state.chain;
  state.envelopes = cached.envelopes || [];
  applyPrimaryCellSnapshot(cached.schema, cached.projection);
  const notes = Object.values(state.projection?.entities?.["collab.note"] || {});
  if (!state.activeNoteId && notes.length > 0) state.activeNoteId = notes[0].id;
  applyCellUiConfig();
  syncAppUiModules();
  notifyLifecycleHooks("state");
  ensureValidActiveView();
  updateChrome();
  renderView();
  toast("Offline — loaded last synced workspace snapshot.", "info");
  return true;
}

function hydrateFromSsrInitialState() {
  const el = document.querySelector('script#sc-initial-state[type="application/json"]');
  if (!el || !el.textContent) return false;
  try {
    const data = JSON.parse(el.textContent);
    if (!data || typeof data !== "object" || !data.schema || !data.projection) return false;
    const ssrCellId = typeof data.cellId === "string" ? slugifyWorkspace(data.cellId) : "";
    if (ssrCellId && ssrCellId !== state.cellId) {
      // Custom-domain SSR serves the mapped Cell directly at `/` without `/s/:cellId`
      if (window.location.pathname === "/" || !window.location.pathname.startsWith("/s/")) {
        state.cellId = ssrCellId;
      } else {
        return false;
      }
    }
    state.authError = null;
    state.pendingApproval = false;
    state.pendingApprovalMessage = "";
    if (data.accessAlerts) state.accessAlerts = data.accessAlerts;
    state.catalog = data.catalog || [];
    state.packs = data.packs || [];
    state.installedAppIds = data.installedAppIds || (data.schema?.apps || []).map((a) => a.id);
    state.installedApps = data.installedApps || [];
    state.accessMode = data.accessMode || "open";
    state.tokens = data.tokens || [];
    state.events = data.events || [];
    state.presence = data.presence || [];
    state.chain = data.chain;
    state.liveDrafts = data.liveDrafts || {};
    state.envelopes = data.envelopes || [];
    applyPrimaryCellSnapshot(data.schema, data.projection);
    const notes = Object.values(state.projection?.entities?.["collab.note"] || {});
    if (!state.activeNoteId && notes.length > 0) state.activeNoteId = notes[0].id;
    applyCellUiConfig();
    syncAppUiModules();
    notifyLifecycleHooks("state");
    syncMountedWorkspaces();
    ensureValidActiveView();
    updateChrome();
    renderView();
    saveCachedCellSnapshot(state.cellId, data);
    return true;
  } catch {
    return false;
  }
}

async function fetchInitialFallback() {
  try {
    const res = await cellFetch(`/api/cells/${encodeURIComponent(state.cellId)}/state`);
    if (res.status === 401 || res.status === 403) {
      const errJson = await res.json().catch(() => ({}));
      if (errJson.pendingApproval || errJson.code === "approval_required") {
        state.pendingApproval = true;
        state.pendingApprovalMessage = errJson.error || "Waiting for workspace admin approval for this device.";
        state.authError = null;
      } else {
        state.pendingApproval = false;
        state.authError = errJson.error || "Access token required for this workspace.";
      }
      renderView();
      return;
    }
    if (!res.ok) {
      if (res.status >= 500) await hydrateFromCachedCellSnapshot(state.cellId);
      return;
    }
    const data = await res.json();
    state.authError = null;
    state.pendingApproval = false;
    state.pendingApprovalMessage = "";
    if (data.accessAlerts) state.accessAlerts = data.accessAlerts;
    saveCachedCellSnapshot(state.cellId, data);
    if (!state.rawProjection) {
      state.catalog = data.catalog || [];
      state.packs = data.packs || [];
      state.installedAppIds = data.installedAppIds || (data.schema?.apps || []).map((a) => a.id);
      state.installedApps = data.installedApps || [];
      state.accessMode = data.accessMode || "open";
      state.tokens = data.tokens || [];
      state.events = data.events || [];
      state.presence = data.presence || [];
      state.chain = data.chain;
      state.liveDrafts = data.liveDrafts || {};
      state.envelopes = data.envelopes || [];
      applyPrimaryCellSnapshot(data.schema, data.projection);
      const notes = Object.values(state.projection?.entities?.["collab.note"] || {});
      if (!state.activeNoteId && notes.length > 0) state.activeNoteId = notes[0].id;
      applyCellUiConfig();
      syncAppUiModules();
      notifyLifecycleHooks("state");
      syncMountedWorkspaces();
      ensureValidActiveView();
      updateChrome();
      renderView();
      maybeRedeemPendingInvite();
    }
  } catch {
    await hydrateFromCachedCellSnapshot(state.cellId);
  }
}

function resolveTargetShardAndCleanPayload(intentId, rawPayload = {}) {
  let targetCellId = rawPayload?.__targetCell ? slugifyWorkspace(rawPayload.__targetCell) : "";
  const cleanPayload = {};
  for (const [k, v] of Object.entries(rawPayload || {})) {
    if (k === "__targetCell" || k === "__idempotencyKey") continue;
    if (typeof v === "string") {
      const sh = parseShardedId(v);
      if (sh) {
        if (!targetCellId) targetCellId = sh.cellId;
        cleanPayload[k] = sh.rawId;
        continue;
      }
      if (k === "roomKey" && v.startsWith("record:")) {
        const parts = v.split(":");
        if (parts.length >= 3) {
          const roomSh = parseShardedId(parts.slice(2).join(":"));
          if (roomSh) {
            if (!targetCellId) targetCellId = roomSh.cellId;
            cleanPayload[k] = `record:${parts[1]}:${roomSh.rawId}`;
            continue;
          }
        }
      }
    }
    cleanPayload[k] = v;
  }
  if (!targetCellId && !state.rawSchema?.intents?.[intentId]) {
    for (const slug of getActiveMountedWorkspaces()) {
      const entry = mountedCellStore.get(slug);
      if (entry?.schema?.intents?.[intentId]) {
        targetCellId = slug;
        break;
      }
    }
  }
  return { targetCellId: targetCellId || state.cellId, cleanPayload };
}

// ---------- Browser WebCrypto Handle Keypair & Envelope Signing (ECDSA P-256) ----------
let cryptoIdentityPromise = null;

function canonicalJsonClient(value) {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJsonClient(item)).join(",")}]`;
  }
  const keys = Object.keys(value)
    .filter((k) => value[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJsonClient(value[k])}`).join(",")}}`;
}

function bytesToBase64UrlClient(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlToBytesClient(b64url) {
  const normalized = String(b64url || "").replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + "=".repeat(padLen);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

async function sha256HexClient(input) {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

function openKeystoreDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open("sc_handle_keystore_v1", 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("keys")) {
        db.createObjectStore("keys");
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("IndexedDB open failed"));
  });
}

async function ensureCryptoIdentity() {
  if (state.cryptoIdentity) return state.cryptoIdentity;
  if (cryptoIdentityPromise) return cryptoIdentityPromise;
  cryptoIdentityPromise = (async () => {
    if (!globalThis.crypto?.subtle) return null;
    let pair = null;
    let encPair = null;
    let db = null;
    try {
      db = await openKeystoreDb();
      pair = await new Promise((resolve) => {
        const tx = db.transaction("keys", "readonly");
        const getReq = tx.objectStore("keys").get("primary_p256");
        getReq.onsuccess = () => resolve(getReq.result || null);
        getReq.onerror = () => resolve(null);
      });
      encPair = await new Promise((resolve) => {
        const tx = db.transaction("keys", "readonly");
        const getReq = tx.objectStore("keys").get("primary_ecdh_p256");
        getReq.onsuccess = () => resolve(getReq.result || null);
        getReq.onerror = () => resolve(null);
      });
    } catch { /* fallback to ephemeral session keypair */ }

    if (!pair?.privateKey || !pair?.publicKey) {
      pair = await crypto.subtle.generateKey(
        { name: "ECDSA", namedCurve: "P-256" },
        false,
        ["sign", "verify"],
      );
      if (db) {
        try {
          await new Promise((resolve) => {
            const tx = db.transaction("keys", "readwrite");
            tx.objectStore("keys").put(pair, "primary_p256");
            tx.oncomplete = () => resolve(true);
            tx.onerror = () => resolve(false);
          });
        } catch { /* ignore storage quota errors */ }
      }
    }

    if (!encPair?.privateKey || !encPair?.publicKey) {
      encPair = await crypto.subtle.generateKey(
        { name: "ECDH", namedCurve: "P-256" },
        false,
        ["deriveBits"],
      );
      if (db) {
        try {
          await new Promise((resolve) => {
            const tx = db.transaction("keys", "readwrite");
            tx.objectStore("keys").put(encPair, "primary_ecdh_p256");
            tx.oncomplete = () => resolve(true);
            tx.onerror = () => resolve(false);
          });
        } catch { /* ignore storage quota errors */ }
      }
    }

    const rawPub = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
    const pubKeyToken = `p256_${bytesToBase64UrlClient(rawPub)}`;
    const did = `did:p256:${(await sha256HexClient(pubKeyToken)).slice(0, 24)}`;

    const rawEncPub = new Uint8Array(await crypto.subtle.exportKey("raw", encPair.publicKey));
    const encPubKeyToken = `ep256_${bytesToBase64UrlClient(rawEncPub)}`;
    const encKeyId = (await sha256HexClient(encPubKeyToken)).slice(0, 16);

    const identity = {
      did,
      pubKeyToken,
      privateKey: pair.privateKey,
      publicKey: pair.publicKey,
      encPubKeyToken,
      encKeyId,
      encPrivateKey: encPair.privateKey,
      encPublicKey: encPair.publicKey,
    };
    state.cryptoIdentity = identity;
    return identity;
  })().catch(() => null);
  return cryptoIdentityPromise;
}

ensureCryptoIdentity();

function coercePayloadForClientSigning(intentDef, rawPayload) {
  if (!intentDef || !Array.isArray(intentDef.fields)) return null;
  const normalized = {};
  for (const field of intentDef.fields) {
    const rawValue = rawPayload?.[field.name];
    const isEmpty =
      rawValue === undefined ||
      rawValue === null ||
      (typeof rawValue === "string" && rawValue.trim() === "");
    if (isEmpty) {
      if (field.required) return null;
      if (field.defaultValue !== undefined) normalized[field.name] = field.defaultValue;
      continue;
    }
    switch (field.type) {
      case "string":
      case "text":
      case "ref":
      case "email":
      case "date":
      case "enum":
        normalized[field.name] = String(rawValue).trim();
        break;
      case "boolean":
        if (typeof rawValue === "boolean") normalized[field.name] = rawValue;
        else if (rawValue === "true") normalized[field.name] = true;
        else if (rawValue === "false") normalized[field.name] = false;
        else return null;
        break;
      case "number":
      case "currency":
      case "integer": {
        const num = typeof rawValue === "number" ? rawValue : Number(rawValue);
        if (!Number.isFinite(num)) return null;
        normalized[field.name] = num;
        break;
      }
      default:
        normalized[field.name] = rawValue;
    }
  }
  return normalized;
}

async function signClientMaterial(privateKey, material) {
  const bytes = new TextEncoder().encode(material);
  const sigBuf = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, privateKey, bytes);
  return bytesToBase64UrlClient(new Uint8Array(sigBuf));
}

async function bindMySigningKey() {
  const id = await ensureCryptoIdentity();
  if (!id) {
    toast("WebCrypto keypair unavailable in this browser.", "error");
    return null;
  }
  const canon = normalizeAlias(state.alias, "");
  if (!canon || IGNORED_SYSTEM_HANDLES.has(canon)) {
    toast("Set a custom @handle first before binding your keys.");
    return null;
  }
  const existing = findContactByHandle(canon);
  if (existing) {
    await dispatchIntent("core.updateContact", {
      contactId: existing.id,
      alias: canon,
      type: String(existing.data?.type || "peer"),
      ...(existing.data?.email ? { email: String(existing.data.email) } : {}),
      ...(existing.data?.notes ? { notes: String(existing.data.notes) } : {}),
      ...(existing.data?.remoteCell ? { remoteCell: String(existing.data.remoteCell) } : {}),
      signingPubKey: id.pubKeyToken,
      ...(id.encPubKeyToken ? { encryptionPubKey: id.encPubKeyToken } : {}),
    });
  } else {
    await dispatchIntent("core.createContact", {
      alias: canon,
      type: canon.startsWith("#") ? "group" : "peer",
      signingPubKey: id.pubKeyToken,
      ...(id.encPubKeyToken ? { encryptionPubKey: id.encPubKeyToken } : {}),
    });
  }
  toast(`Bound signing & E2EE keys (${id.did.slice(0, 17)}…) to ${canon}!`, "success");
  return id;
}

async function importClientEncPubKey(token) {
  const rawBytes = base64UrlToBytesClient(String(token).trim().slice("ep256_".length));
  return crypto.subtle.importKey("raw", rawBytes, { name: "ECDH", namedCurve: "P-256" }, true, []);
}

async function deriveClientWrapKey(privKey, peerPubKey, saltIv, kid) {
  const sharedBits = await crypto.subtle.deriveBits({ name: "ECDH", public: peerPubKey }, privKey, 256);
  const hkdfBase = await crypto.subtle.importKey("raw", sharedBits, "HKDF", false, ["deriveKey"]);
  const info = new TextEncoder().encode(`sovereign-cell-enc-v1:${kid}`);
  return crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: saltIv, info },
    hkdfBase,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

function collectEncryptionKeysForHandle(rawHandle) {
  const canon = normalizeAlias(rawHandle, "");
  if (!canon) return [];
  const contact = findContactByHandle(canon);
  const handleSet = new Set([canon]);
  if (contact) {
    const cur = normalizeAlias(contact.data?.alias, "");
    if (cur) handleSet.add(cur);
    const prior = String(contact.data?.previousAliases || "");
    if (prior) {
      prior
        .split(",")
        .map((p) => normalizeAlias(p, ""))
        .filter(Boolean)
        .forEach((p) => handleSet.add(p));
    }
  }
  const endpoints = Object.values(state.projection?.entities?.["devices.endpoint"] || {});
  const revokedEncKeys = new Set();
  const trustedEncKeys = new Set();
  for (const ep of endpoints) {
    const ek = typeof ep.data?.encryptionPubKey === "string" ? ep.data.encryptionPubKey.trim() : "";
    if (!ek) continue;
    const status = String(ep.data?.trustStatus || "trusted");
    if (status === "revoked") {
      revokedEncKeys.add(ek);
      continue;
    }
    const owner = normalizeAlias(ep.data?.ownerAlias, "");
    if (status === "trusted" && owner && handleSet.has(owner)) {
      trustedEncKeys.add(ek);
    }
  }
  const contactEnc =
    typeof contact?.data?.encryptionPubKey === "string" ? contact.data.encryptionPubKey.trim() : "";
  if (contactEnc && !revokedEncKeys.has(contactEnc)) {
    trustedEncKeys.add(contactEnc);
  }
  return [...trustedEncKeys].filter((k) => k.startsWith("ep256_") && k.length > 80);
}

async function sealClientTextForRecipients(plaintext, recipientEncKeys = []) {
  const id = await ensureCryptoIdentity();
  const selfExtraKeys = collectEncryptionKeysForHandle(state.alias);
  const expanded = [];
  for (const item of recipientEncKeys || []) {
    const s = String(item || "").trim();
    if (!s) continue;
    if (s.startsWith("@") || s.startsWith("#")) {
      expanded.push(...collectEncryptionKeysForHandle(s));
    } else {
      expanded.push(s);
    }
  }
  const keys = Array.from(
    new Set(
      [...expanded, ...selfExtraKeys, id?.encPubKeyToken || ""]
        .map((k) => String(k || "").trim())
        .filter((k) => k.startsWith("ep256_") && k.length > 80),
    ),
  );
  if (keys.length === 0) {
    throw new Error("Bind an E2EE encryption key first before sealing.");
  }

  const ephPair = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, false, ["deriveBits"]);
  const ephRaw = new Uint8Array(await crypto.subtle.exportKey("raw", ephPair.publicKey));
  const ephToken = `ep256_${bytesToBase64UrlClient(ephRaw)}`;
  const cekBytes = crypto.getRandomValues(new Uint8Array(32));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const aad = new TextEncoder().encode(ephToken);
  const cekKey = await crypto.subtle.importKey("raw", cekBytes, { name: "AES-GCM" }, false, ["encrypt"]);
  const ctBuf = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: aad },
    cekKey,
    new TextEncoder().encode(String(plaintext)),
  );

  const rcpts = [];
  for (const rk of keys) {
    const kid = (await sha256HexClient(rk)).slice(0, 16);
    const peerPub = await importClientEncPubKey(rk);
    const wrapKey = await deriveClientWrapKey(ephPair.privateKey, peerPub, iv, kid);
    const wiv = crypto.getRandomValues(new Uint8Array(12));
    const wBuf = await crypto.subtle.encrypt({ name: "AES-GCM", iv: wiv }, wrapKey, cekBytes);
    rcpts.push({
      kid,
      wiv: bytesToBase64UrlClient(wiv),
      wcek: bytesToBase64UrlClient(new Uint8Array(wBuf)),
    });
  }

  const box = {
    eph: ephToken,
    iv: bytesToBase64UrlClient(iv),
    ct: bytesToBase64UrlClient(new Uint8Array(ctBuf)),
    rcpts,
  };
  const sealed = `enc:v1:${bytesToBase64UrlClient(new TextEncoder().encode(JSON.stringify(box)))}`;
  decryptedSealedCache.set(sealed, String(plaintext));
  return sealed;
}

async function unsealClientToken(sealedToken) {
  const id = await ensureCryptoIdentity();
  if (!id?.encPrivateKey || !id?.encKeyId) return null;
  const rawBytes = base64UrlToBytesClient(sealedToken.slice("enc:v1:".length));
  const box = JSON.parse(new TextDecoder().decode(rawBytes));
  const entry = (box?.rcpts || []).find((r) => r.kid === id.encKeyId);
  if (!entry) return null;
  const iv = base64UrlToBytesClient(box.iv);
  const ephPub = await importClientEncPubKey(box.eph);
  const wrapKey = await deriveClientWrapKey(id.encPrivateKey, ephPub, iv, id.encKeyId);
  const cekBuf = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: base64UrlToBytesClient(entry.wiv) },
    wrapKey,
    base64UrlToBytesClient(entry.wcek),
  );
  const cekKey = await crypto.subtle.importKey("raw", cekBuf, { name: "AES-GCM" }, false, ["decrypt"]);
  const ptBuf = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv, additionalData: new TextEncoder().encode(box.eph) },
    cekKey,
    base64UrlToBytesClient(box.ct),
  );
  return new TextDecoder().decode(ptBuf);
}

let unsealRenderScheduled = false;

function queueClientUnseal(token) {
  if (pendingUnsealTokens.has(token) || decryptedSealedCache.has(token)) return;
  pendingUnsealTokens.add(token);
  unsealClientToken(token)
    .then((pt) => {
      decryptedSealedCache.set(token, pt);
    })
    .catch(() => {
      decryptedSealedCache.set(token, null);
    })
    .finally(() => {
      pendingUnsealTokens.delete(token);
      if (!unsealRenderScheduled) {
        unsealRenderScheduled = true;
        setTimeout(() => {
          unsealRenderScheduled = false;
          renderView();
          if (state.activeInspector && isPopoverPanelOpen(recordDrawerEl)) {
            refreshRecordDrawer(true);
          }
        }, 16);
      }
    });
}

async function mintClientCapabilityGrant(spec = {}) {
  const id = await ensureCryptoIdentity();
  if (!id?.privateKey) {
    throw new Error("WebCrypto signing key unavailable.");
  }
  const myCanon = normalizeAlias(state.alias, "");
  const myContact = myCanon ? findContactByHandle(myCanon) : null;
  if (!myContact?.data?.signingPubKey) {
    await bindMySigningKey();
  }
  const sub = normalizeAlias(spec.sub || "@peer");
  const scopes = Array.isArray(spec.scopes) && spec.scopes.length > 0 ? spec.scopes : ["write"];
  const iat = new Date().toISOString();
  const expDays = Number(spec.expDays ?? 30);
  const exp = new Date(Date.now() + expDays * 86400000).toISOString();
  const claims = {
    v: 1,
    jti: `grt_${crypto.randomUUID().slice(0, 12)}`,
    cellId: state.cellId,
    iss: id.did,
    issPubKey: id.pubKeyToken,
    issAlias: normalizeAlias(state.alias),
    sub,
    scopes,
    ...(Array.isArray(spec.allowedIntents) && spec.allowedIntents.length > 0
      ? { allowedIntents: spec.allowedIntents }
      : {}),
    iat,
    exp,
  };
  const material = `sovereign-cell-grant/v1\n${canonicalJsonClient(claims)}`;
  const sig = await signClientMaterial(id.privateKey, material);
  const encodedClaims = bytesToBase64UrlClient(new TextEncoder().encode(JSON.stringify(claims)));
  const grantToken = `scgrant_${encodedClaims}.${sig}`;
  const url = new URL(location.origin);
  url.pathname = "/";
  url.searchParams.set("cell", state.cellId);
  url.searchParams.set("peer", sub);
  url.hash = `token=${encodeURIComponent(grantToken)}`;
  return { grantToken, url: url.toString(), claims };
}

async function sendCrossSpaceEnvelope(spec = {}) {
  const toCell = slugifyWorkspace(spec.toCell || "");
  if (!toCell) {
    throw new Error("Enter a valid target Space handle (e.g. @northwind-hq).");
  }
  if (toCell === state.cellId) {
    throw new Error("Choose a target Space different from the current Space.");
  }
  const id = await ensureCryptoIdentity();
  const fromCell = state.cellId;
  const fromAlias = normalizeAlias(state.alias);
  const toAlias = spec.toAlias ? normalizeAlias(spec.toAlias, "") || undefined : undefined;
  const kind = spec.kind || "message";
  const srcEntity = spec.sourceEntityId ? String(spec.sourceEntityId).trim() : "";
  const srcRecord = spec.sourceRecordId ? String(spec.sourceRecordId).trim() : "";
  const recData = srcEntity && srcRecord ? state.projection?.entities?.[srcEntity]?.[srcRecord]?.data || {} : {};
  const today = todayIso();

  let summary = String(spec.message || "").trim();
  let suggestedIntentId = typeof spec.suggestedIntentId === "string" && spec.suggestedIntentId ? spec.suggestedIntentId : "chat.sendMessage";
  let suggestedPayload = spec.suggestedPayload && typeof spec.suggestedPayload === "object" ? { ...spec.suggestedPayload } : {};

  if (spec.suggestedIntentId && spec.suggestedPayload && typeof spec.suggestedPayload === "object") {
    if (!summary) summary = `${kind} envelope from ${fromAlias} (@${fromCell})`;
  } else if (kind === "order" || srcEntity === "business.order") {
    const srcDir = String(recData.direction || "purchase");
    const flippedDir = srcDir === "purchase" ? "sale" : "purchase";
    const orderCode = String(recData.orderCode || `ORD-${Date.now().toString(36).slice(-4).toUpperCase()}`);
    const totalAmount = Math.max(0, Number(recData.totalAmount || 0));
    const dueDate = recData.dueDate || today;
    const sumText = String(recData.summary || summary || `Cross-space ${flippedDir} order ${orderCode}`);
    summary = `${srcDir === "purchase" ? "Purchase Order" : "Sales Order"} ${orderCode}: ${sumText} (${totalAmount})`;
    suggestedIntentId = "business.createOrder";
    suggestedPayload = {
      orderCode,
      direction: flippedDir,
      counterpartyRef: fromAlias,
      summary: `${sumText} (from @${fromCell})`,
      totalAmount,
      effectiveDate: today,
      dueDate,
      status: "draft",
    };
  } else if (kind === "invoice" || srcEntity === "invoicing.invoice") {
    const invNo = String(recData.invoiceNumber || `INV-${Date.now().toString(36).slice(-4).toUpperCase()}`);
    const totalAmount = Math.max(0.01, Number(recData.totalAmount || 1));
    const dueDate = recData.dueDate || today;
    summary = `Invoice ${invNo} from ${fromAlias} (@${fromCell}) for ${totalAmount}`;
    suggestedIntentId = "business.recordExpense";
    suggestedPayload = {
      expenseCode: `BILL-${invNo}`,
      vendorRef: fromAlias,
      costCategory: "materials",
      amount: totalAmount,
      effectiveDate: today,
      dueDate,
      note: `Inbound invoice ${invNo} from ${fromAlias} (@${fromCell})`,
    };
  } else if (kind === "booking") {
    const passRef = String(recData.alias || `PASS-${Date.now().toString(36).slice(-4).toUpperCase()}`);
    const partySize = Math.max(1, Math.round(Number(recData.partySize || 1)));
    const totalNzdDue = Math.max(0, Number(recData.totalNzdDue || 0));
    summary = summary || `Booking ${passRef} from ${fromAlias} (@${fromCell}) · party ${partySize}${totalNzdDue > 0 ? ` · ${totalNzdDue} NZD` : ""}`;
    suggestedIntentId = "tour.createBooking";
    suggestedPayload = {
      alias: passRef,
      ...(recData.stopRef ? { stopRef: String(recData.stopRef) } : {}),
      guestAlias: String(recData.guestAlias || fromAlias),
      guestCell: `@${fromCell}`,
      ...(recData.guestEmail ? { guestEmail: String(recData.guestEmail) } : {}),
      ...(recData.guestPhone ? { guestPhone: String(recData.guestPhone) } : {}),
      partySize,
      ...(recData.podPayMode ? { podPayMode: String(recData.podPayMode) } : {}),
      ...(recData.sessionRefsCsv ? { sessionRefsCsv: String(recData.sessionRefsCsv) } : {}),
      ...(recData.stayRef ? { stayRef: String(recData.stayRef) } : {}),
      ...(recData.stayNights !== undefined ? { stayNights: Math.max(0, Number(recData.stayNights)) } : {}),
      ...(recData.dietaryNotes ? { dietaryNotes: String(recData.dietaryNotes) } : {}),
      ...(recData.swapOfferings ? { swapOfferings: String(recData.swapOfferings) } : {}),
      ...(recData.paymentMethod ? { paymentMethod: String(recData.paymentMethod) } : {}),
      totalNzdDue,
      ...(recData.requestedDate ? { requestedDate: String(recData.requestedDate) } : {}),
      ...(recData.requestedTime ? { requestedTime: String(recData.requestedTime) } : {}),
      ...(recData.timeRequestNote ? { timeRequestNote: String(recData.timeRequestNote) } : {}),
    };
  } else if (kind === "receipt") {
    const passRef = String(recData.alias || `RCP-${Date.now().toString(36).slice(-4).toUpperCase()}`);
    const slug = passRef.toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 24) || "pass";
    summary = summary || `Receipt ${passRef} from ${fromAlias} (@${fromCell})`;
    const customContent = typeof spec.receiptContent === "string" && spec.receiptContent.trim() ? spec.receiptContent.trim() : "";
    const lines = customContent
      ? [customContent, ...(srcEntity && srcRecord ? [``, `[[embed:@${fromCell}/${srcEntity}:${srcRecord}]]`] : [])]
      : [
          `# ${summary}`,
          ``,
          `From: ${fromAlias} (@${fromCell})`,
          ...(recData.arrivalSecrets ? [`Arrival: ${String(recData.arrivalSecrets)}`] : []),
          ...(srcEntity && srcRecord ? [`[[embed:@${fromCell}/${srcEntity}:${srcRecord}]]`] : []),
        ];
    suggestedIntentId = "collab.createNote";
    suggestedPayload = {
      alias: typeof spec.receiptAlias === "string" && spec.receiptAlias.trim() ? spec.receiptAlias.trim() : `#receipt-${slug}`,
      content: lines.join("\n"),
    };
  } else if (kind === "listing") {
    const title = String(recData.title || summary || `Listing from @${fromCell}`).trim();
    const rawSlug = String(recData.alias || `#stop-${fromCell}`).trim();
    summary = `Listing "${title}" from ${fromAlias} (@${fromCell})`;
    suggestedIntentId = "tour.createStop";
    // Privacy invariant: NEVER include bank account, settlement instructions, arrivalSecrets, or host contact fields.
    suggestedPayload = {
      alias: rawSlug.startsWith("#") ? rawSlug : `#${rawSlug}`,
      title,
      ...(recData.legRef ? { legRef: String(recData.legRef) } : {}),
      region: String(recData.region || ""),
      town: String(recData.town || ""),
      datesText: String(recData.datesText || recData.startDate || today),
      startDate: String(recData.startDate || today),
      endDate: String(recData.endDate || recData.startDate || today),
      ...(recData.landScale ? { landScale: String(recData.landScale) } : {}),
      ...(recData.publicArea ? { publicArea: String(recData.publicArea) } : {}),
      ...(recData.landVision ? { landVision: String(recData.landVision) } : {}),
      ...(recData.siteHistory ? { siteHistory: String(recData.siteHistory) } : {}),
      ...(recData.featuresCsv ? { featuresCsv: String(recData.featuresCsv) } : {}),
      ...(recData.heroImage ? { heroImage: String(recData.heroImage) } : {}),
      stewardAlias: String(recData.stewardAlias || fromAlias),
      ...(recData.hostBio ? { hostBio: String(recData.hostBio) } : {}),
      ...(recData.hostAvatar ? { hostAvatar: String(recData.hostAvatar) } : {}),
      hostCell: `@${fromCell}`,
    };
  } else if (kind === "invite") {
    const recipient = normalizeAlias(recData.recipientAlias || "@grower", "@grower");
    const note = String(recData.inviteNote || summary || `Invited from @${fromCell}`).trim();
    summary = `Invite from ${fromAlias} (@${fromCell}) for ${recipient}`;
    suggestedIntentId = "tour.createHostInvite";
    suggestedPayload = {
      ...(recData.alias ? { alias: String(recData.alias) } : {}),
      inviterAlias: fromAlias,
      recipientAlias: recipient,
      ...(recData.suggestedRegion ? { suggestedRegion: String(recData.suggestedRegion) } : {}),
      targetCell: `@${fromCell}`,
      inviteNote: note,
    };
  } else if (kind === "contact-card") {
    summary = `Handle & key card from ${fromAlias} (Space @${fromCell})${summary ? ` — ${summary}` : ""}`;
    suggestedIntentId = "core.createContact";
    suggestedPayload = {
      alias: fromAlias,
      type: "partner",
      remoteCell: `@${fromCell}`,
      ...(id?.pubKeyToken ? { signingPubKey: id.pubKeyToken } : {}),
      notes: spec.message
        ? `${spec.message} (Linked Space @${fromCell})`
        : `Federated handle linked to Space @${fromCell}.`,
    };
  } else {
    const msgText = summary || "Hello from our linked Space!";
    summary = msgText;
    suggestedIntentId = "chat.sendMessage";
    suggestedPayload = {
      roomKey: "#general",
      roomLabel: "#general",
      scopeKind: "workspace",
      kind: "message",
      body: `[Envelope from ${fromAlias} · @${fromCell}] ${msgText}`,
    };
  }

  const envId = `env_${crypto.randomUUID().slice(0, 12)}`;
  const createdAt = new Date().toISOString();
  const coreFields = {
    id: envId,
    fromCell,
    toCell,
    fromAlias,
    fromActorId: id?.did || `cell:${fromCell}`,
    ...(toAlias ? { toAlias } : {}),
    kind,
    summary,
    suggestedIntentId,
    suggestedPayload,
    ...(srcEntity ? { sourceEntityId: srcEntity } : {}),
    ...(srcRecord ? { sourceRecordId: srcRecord } : {}),
    createdAt,
    ...(id?.pubKeyToken ? { senderPubKey: id.pubKeyToken } : {}),
  };

  const material = `sovereign-cell-envelope/v1\n${canonicalJsonClient(coreFields)}`;
  const hash = await sha256HexClient(material);
  const signature = id?.privateKey ? await signClientMaterial(id.privateKey, material) : undefined;
  const wire = {
    format: "sovereign-cell-envelope/v1",
    ...coreFields,
    ...(signature ? { signature } : {}),
    hash,
  };

  const res = await cellFetch(`/api/cells/${encodeURIComponent(fromCell)}/envelopes/send`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ wire }),
  });
  const json = await res.json();
  if (!res.ok || !json.ok) {
    throw new Error(json.error || "Failed to deliver cross-Space Envelope.");
  }
  if (json.envelopes) state.envelopes = json.envelopes;
  rememberWorkspace(toCell);
  updateChrome();
  renderView();
  return json;
}

async function resolveInboundEnvelope(envelopeId, action = "accept") {
  const res = await cellFetch(
    `/api/cells/${encodeURIComponent(state.cellId)}/envelopes/${encodeURIComponent(envelopeId)}/resolve`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action,
        actor: {
          id: state.cryptoIdentity?.did,
          alias: state.alias,
        },
      }),
    },
  );
  const json = await res.json();
  if (!res.ok || !json.ok) {
    throw new Error(json.error || `Could not ${action} envelope.`);
  }
  if (json.state) {
    state.envelopes = json.state.envelopes || state.envelopes;
    state.events = json.state.events || state.events;
    state.chain = json.state.chain || state.chain;
    applyPrimaryCellSnapshot(json.state.schema || state.rawSchema, json.state.projection || state.rawProjection);
  }
  updateChrome();
  renderView();
  return json;
}

async function dispatchIntent(intentId, payload) {
  const { targetCellId, cleanPayload } = resolveTargetShardAndCleanPayload(intentId, payload);
  const isRemoteShard = targetCellId !== state.cellId;
  const targetSchema = isRemoteShard
    ? mountedCellStore.get(targetCellId)?.schema
    : state.rawSchema || state.schema;
  const intentDef = targetSchema?.intents?.[intentId] || null;
  const effectiveDate =
    (typeof cleanPayload.effectiveDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(cleanPayload.effectiveDate.trim())
      ? cleanPayload.effectiveDate.trim()
      : "") || todayIso();

  const cryptoId = await ensureCryptoIdentity();
  const actorAlias = normalizeAlias(state.alias);
  let actorId = cryptoId?.did || (state.sessionId ? `session:${state.sessionId}` : undefined);
  let actorPubKey;
  let actorSig;

  if (cryptoId?.privateKey && intentDef) {
    const preNormalized = coercePayloadForClientSigning(intentDef, cleanPayload);
    if (preNormalized) {
      const material = `sovereign-cell-intent/v1\n${canonicalJsonClient({
        cellId: targetCellId,
        intentId,
        effectiveDate,
        actorId: cryptoId.did,
        actorAlias,
        payload: preNormalized,
      })}`;
      actorPubKey = cryptoId.pubKeyToken;
      actorSig = await signClientMaterial(cryptoId.privateKey, material);
      actorId = cryptoId.did;
    }
  }

  const idempotencyKey =
    typeof payload?.__idempotencyKey === "string" && payload.__idempotencyKey.trim()
      ? payload.__idempotencyKey.trim()
      : `idem_${crypto.randomUUID().replace(/-/g, "")}`;

  const envelope = {
    intentId,
    payload: cleanPayload,
    effectiveDate,
    idempotencyKey,
    ...(actorPubKey ? { actorPubKey } : {}),
    ...(actorSig ? { actorSig } : {}),
    actor: {
      id: actorId,
      alias: actorAlias,
      ...(actorPubKey ? { pubKey: actorPubKey } : {}),
    },
  };
  const enqueueOffline = () => {
    const queue = loadOfflineQueue();
    queue.push({
      ...envelope,
      baseSeq: Number(state.projection?.lastSeq ?? 0),
    });
    saveOfflineQueue(queue);
    const targetEntityId = state.schema?.intents?.[intentId]?.targetEntityId;
    if (targetEntityId && state.projection?.entities) {
      if (!state.projection.entities[targetEntityId]) state.projection.entities[targetEntityId] = {};
      const tempId = `offline-${Date.now()}`;
      state.projection.entities[targetEntityId][tempId] = {
        id: tempId,
        entityId: targetEntityId,
        data: { ...cleanPayload, authorAlias: state.alias, status: cleanPayload.status || "planned", _offline: true },
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        createdBy: state.alias,
        comments: [],
      };
      updateChrome();
      renderView();
      if (state.pendingDialogIntent && isPopoverPanelOpen(intentDialog)) renderIntentFormSidePane(false);
    }
    toast("Saved offline — will sync automatically when reconnected.");
    return { ok: true, queued: true };
  };

  if (!isRemoteShard && typeof navigator !== "undefined" && navigator.onLine === false) {
    return enqueueOffline();
  }

  let res;
  try {
    res = await cellFetch(
      `/api/cells/${encodeURIComponent(targetCellId)}/intents`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify(envelope),
      },
      targetCellId,
    );
  } catch (err) {
    if (!isRemoteShard && err instanceof TypeError) {
      return enqueueOffline();
    }
    throw err;
  }
  if (!isRemoteShard && (res.status === 502 || res.status === 503 || res.status === 504)) {
    return enqueueOffline();
  }
  const data = await res.json();
  if (!res.ok || !data.ok) {
    if (res.status === 409 && !isRemoteShard) {
      fetchInitialFallback();
    }
    throw new Error(data.error || "Could not save — please check your entries.");
  }
  if (isRemoteShard) {
    if (data.projection || data.schema) {
      const prev = mountedCellStore.get(targetCellId) || {};
      mountedCellStore.set(targetCellId, {
        ...prev,
        status: "ready",
        schema: data.schema || prev.schema,
        projection: data.projection || prev.projection,
        events: data.events || prev.events || [],
      });
      rebuildEffectiveState();
      updateChrome();
      renderView();
      if (state.activeInspector && isPopoverPanelOpen(recordDrawerEl)) {
        refreshRecordDrawer(true);
      }
    } else {
      await fetchMountedCellSnapshot(targetCellId);
    }
    return data;
  }
  if (data.schema && (!state.ws || state.ws.readyState !== WebSocket.OPEN)) {
    if (data.installedAppIds) state.installedAppIds = data.installedAppIds;
    else if (data.schema?.apps) state.installedAppIds = data.schema.apps.map((a) => a.id);
    if (data.installedApps) state.installedApps = data.installedApps;
    if (data.events) state.events = data.events;
    if (data.chain) state.chain = data.chain;
    applyPrimaryCellSnapshot(data.schema, data.projection || state.rawProjection);
    applyCellUiConfig();
    syncAppUiModules();
    ensureValidActiveView();
    updateChrome();
    renderView();
  }
  return data;
}

// ---------- Views ----------
function getInstalledDependentApps(appId) {
  const installed = new Set(state.installedAppIds || []);
  const byId = new Map(state.catalog.map((a) => [a.id, a]));
  const dependents = [];
  const dependsOn = (candidateId, targetId, seen = new Set()) => {
    if (seen.has(candidateId)) return false;
    seen.add(candidateId);
    const entry = byId.get(candidateId);
    if (!entry) return false;
    for (const depId of entry.dependencies || []) {
      if (depId === targetId) return true;
      if (installed.has(depId) && dependsOn(depId, targetId, seen)) return true;
    }
    return false;
  };
  for (const id of installed) {
    if (id !== appId && dependsOn(id, appId)) dependents.push(id);
  }
  return dependents;
}

function getMissingDependencies(appId) {
  const installed = new Set(state.installedAppIds || []);
  const byId = new Map(state.catalog.map((a) => [a.id, a]));
  const missing = [];
  const visited = new Set();
  const visit = (id) => {
    if (installed.has(id) || visited.has(id)) return;
    visited.add(id);
    const entry = byId.get(id);
    for (const depId of entry?.dependencies || []) visit(depId);
    if (id !== appId) missing.push(id);
  };
  visit(appId);
  return missing;
}

const PACK_WORLD_META = {
  social: { icon: "♥", accent: "#e11d48", tagline: "Social-first feed, circle stories, gatherings, profiles & local market" },
  family: { icon: "🏡", accent: "#d97706", tagline: "Households, trusted contacts, shared plans & family updates" },
  friends: { icon: "🟣", accent: "#7c3aed", tagline: "Friends & acquaintances projects, live chats & DMs, 1-click invites, tabs & gear" },
  business: { icon: "⚡", accent: "#2563eb", tagline: "Orders, stock, invoices, tasks, and cashflow" },
  projects: { icon: "⌘", accent: "#4338ca", tagline: "Software projects, deployment logs, feature roadmaps & linked release notes" },
  tribal: { icon: "🏛", accent: "#0f766e", tagline: "Shared commons, stewardship, and group proposals" },
  trade: { icon: "⚖", accent: "#0d9488", tagline: "Offers, wants, and mutual credit clearing" },
  "family-barter": { icon: "🧺", accent: "#0d9488", tagline: "Neighborhood offers, wants, and direct swaps" },
  site: { icon: "🌐", accent: "#0284c7", tagline: "Living public websites at /s/<space> backed by verified live Space records" },
  tour: { icon: "🌿", accent: "#2D5A27", tagline: "Regional tour stops, multi-mode sessions, off-grid stays, Aotearoa map, roadtrip & living /s/ webpage" },
  demo: { icon: "✦", accent: "#4f46e5", tagline: "Tasks, chat, notes, directory, stock & invoices" },
};

function renderAppsView() {
  const stackSummary = collectAppStackSummary();
  const installedSet = new Set(stackSummary.installedIds);
  const isEmptySpace = installedSet.size === 0;
  const hasDomainEvents = state.events.some((e) => e.appId !== "kernel");
  const hasSeedableInstalled = state.catalog.some((a) => installedSet.has(a.id) && a.hasSeedData);
  const availableCatalog = [...state.catalog]
    .filter((a) => !installedSet.has(a.id))
    .sort((a, b) => a.label.localeCompare(b.label));
  const packsList = Array.isArray(state.packs) ? state.packs : [];
  const renderWorldCardsGrid = () =>
    `<div class="world-launchpad-grid">
      ${packsList
        .map((pack) => {
          const meta = PACK_WORLD_META[pack.id] || { icon: "◎", accent: "#4f46e5", tagline: pack.description };
          const packInstalled = (pack.appIds || []).every((id) => installedSet.has(id));
          return `
          <article class="world-card" style="--world-accent:${meta.accent}">
            <div class="world-card-head">
              <span class="world-card-icon" aria-hidden="true">${meta.icon}</span>
              ${packInstalled ? `<span class="badge badge-ok">Active</span>` : ""}
            </div>
            <h3>${escapeHtml(pack.label)}</h3>
            <p>${escapeHtml(meta.tagline || pack.description)}</p>
            <div class="world-card-foot" style="justify-content:flex-end">
              <button type="button" class="world-launch-btn${packInstalled ? " is-active-world" : ""}" data-install-pack="${escapeHtml(pack.id)}" ${packInstalled && hasDomainEvents ? "disabled" : ""}>${packInstalled ? "Active" : "Start"}</button>
            </div>
          </article>`;
        })
        .join("")}
    </div>`;

  const renderAvailableCard = (app) => {
    const missingDeps = getMissingDependencies(app.id);
    const addCounts = [
      (app.entities || []).length > 0 ? `${app.entities.length} ent` : "",
      (app.registers || []).length > 0 ? `${app.registers.length} led` : "",
      (app.intents || []).length > 0 ? `${app.intents.length} act` : "",
    ]
      .filter(Boolean)
      .join(" · ");
    return `
      <article class="card app-catalog-card">
        <header>
          <div class="app-catalog-title-row">
            <h2>${escapeHtml(app.label)}</h2>
            <span class="badge mono">${escapeHtml(app.category || "addon")}</span>
          </div>
        </header>

        <div class="app-catalog-body">
          <p class="page-desc" style="margin:0">${escapeHtml(app.description)}</p>
          <div class="app-stack-meta-chips">
            ${addCounts ? `<span class="badge">${escapeHtml(addCounts)}</span>` : ""}
            ${missingDeps.length > 0 ? `<span class="app-stack-dep-chip mono">adds req: ${escapeHtml(missingDeps.join(", "))}</span>` : ""}
            ${(app.traitExtensions || []).length > 0 ? `<span class="app-stack-dep-chip mono">extends ${escapeHtml(app.traitExtensions.map((x) => x.targetEntityId).join(", "))}</span>` : ""}
          </div>
        </div>

        <footer style="justify-content:flex-end">
          <div class="app-card-actions">
            <button type="button" class="btn btn-secondary btn-sm" data-install-app="${escapeHtml(app.id)}">+ Add</button>
          </div>
        </footer>
      </article>`;
  };

  if (isEmptySpace) {
    const curEmptySlug = String(state.cellId || "space");
    const launchpadHtml =
      packsList.length === 0
        ? ""
        : `<section class="world-launchpad" aria-label="Choose a starting setup">
            <div class="world-launchpad-top">
              <div>
                <h1 class="world-launchpad-title">Set up @${escapeHtml(curEmptySlug)}</h1>
                <p class="world-launchpad-sub">Pick a calm starting setup — or start with just Chat &amp; Notes and add tools later.</p>
              </div>
              <div class="row-actions-cell" style="flex-wrap:wrap;gap:0.5rem">
                <button type="button" class="btn btn-primary btn-sm" data-install-minimal-current="1">Start Minimal (Chat + Notes)</button>
                <label class="launchpad-seed-pill" for="launchpad-seed-toggle">
                  <input id="launchpad-seed-toggle" type="checkbox" ${(state.launchpadSeedSample ?? state.cellId === "demo") ? "checked" : ""}>
                  <span>Sample data</span>
                </label>
              </div>
            </div>
            ${renderWorldCardsGrid()}
          </section>`;
    return `
      ${launchpadHtml}
      ${
        availableCatalog.length === 0
          ? renderEmptyState({
              icon: "⊞",
              title: "No apps available",
              desc: "No app modules are registered on this host.",
            })
          : `<details class="card" style="padding:0.85rem 1.05rem">
               <summary style="cursor:pointer;font-weight:750;font-size:0.9rem">Or pick individual app modules (${availableCatalog.length})</summary>
               <div class="apps-catalog-grid" style="margin-block-start:0.85rem">${availableCatalog.map(renderAvailableCard).join("")}</div>
             </details>`
      }
    `;
  }

  const t = stackSummary.totals;
  const activeFilter = state.appsFilter || "all";
  const query = (state.appsQuery || "").trim().toLowerCase();
  const categories = ["all", ...new Set(availableCatalog.map((a) => a.category || "addon"))];
  const filteredCatalog = availableCatalog.filter((app) => {
    if (activeFilter !== "all" && (app.category || "addon") !== activeFilter) return false;
    if (!query) return true;
    return `${app.id} ${app.label} ${app.description} ${app.category}`.toLowerCase().includes(query);
  });

  const activeLayersHtml = stackSummary.layers
    .filter((layer) => layer.apps.length > 0)
    .map(
      (layer) => `<section class="app-stack-layer">
        <div class="app-stack-layer-head">
          <h2>${escapeHtml(layer.label)}</h2>
          <span class="badge">${layer.apps.length}</span>
        </div>
        <div class="app-stack-layer-grid">
          ${layer.apps
            .map((app) => {
              const openAttr =
                app.target.kind === "shell"
                  ? `data-switch-shell="${escapeHtml(app.target.shellId)}" data-switch-tab="home"`
                  : `data-nav="${escapeHtml(app.target.view)}"`;
              const extTargets = [...new Set((app.traitExtensions || []).map((x) => x.targetEntityId))];
              const pinMismatch = app.pin && !app.pin.versionMatch;
              return `<article class="card app-stack-card">
                <header>
                  <div class="app-catalog-title-row">
                    <h3>${escapeHtml(app.label)}</h3>
                    <span class="badge mono ${pinMismatch ? "badge-warn" : "badge-ok"}">${pinMismatch ? `pin v${escapeHtml(app.version)}` : `v${escapeHtml(app.version)}`}</span>
                  </div>
                  <span class="activity-meta mono">${escapeHtml(app.id)}${app.shellLabels.length > 0 ? ` · ${escapeHtml(app.shellLabels[0])} shell` : ""}</span>
                </header>
                <div class="app-stack-meta-chips">
                  ${app.entities.length > 0 ? `<span class="badge">${app.entities.length} entit${app.entities.length === 1 ? "y" : "ies"}</span>` : ""}
                  ${app.registers.length > 0 ? `<span class="badge">${app.registers.length} ledger${app.registers.length === 1 ? "" : "s"}</span>` : ""}
                  ${app.intents.length > 0 ? `<span class="badge">${app.intents.length} action${app.intents.length === 1 ? "" : "s"}</span>` : ""}
                  ${app.dependencies.length > 0 ? `<span class="app-stack-dep-chip mono">req: ${escapeHtml(app.dependencies.join(", "))}</span>` : ""}
                  ${app.dependents.length > 0 ? `<span class="app-stack-dep-chip mono">used by: ${escapeHtml(app.dependents.join(", "))}</span>` : ""}
                  ${extTargets.length > 0 ? `<span class="app-stack-dep-chip mono">extends: ${escapeHtml(extTargets.join(", "))}</span>` : ""}
                </div>
                <footer style="justify-content:flex-end">
                  <div class="app-card-actions">
                    <button type="button" class="btn btn-secondary btn-sm" data-uninstall-app="${escapeHtml(app.id)}" data-uninstall-dependents="${escapeHtml(app.dependents.join(","))}">Remove</button>
                    <button type="button" class="btn btn-primary btn-sm" ${openAttr}>Open</button>
                  </div>
                </footer>
              </article>`;
            })
            .join("")}
        </div>
      </section>`,
    )
    .join("");

  const mountedStacksHtml =
    stackSummary.mountedStacks.length > 0
      ? `<section class="app-stack-section" aria-label="Mounted space stacks">
          <div class="surface-bar">
            <div class="surface-title-inline">
              <h2>Mounted Space Stacks</h2>
              <span class="badge">${stackSummary.mountedStacks.length} cross-space</span>
            </div>
            <button type="button" class="btn btn-secondary btn-sm" data-nav="cross-space">Open Cross-Space Hub →</button>
          </div>
          <div class="cross-space-grid">
            ${stackSummary.mountedStacks
              .map(
                (ms) => `<article class="card cross-space-card">
                  <header>
                    <div class="row-actions-cell" style="justify-content:space-between;flex-wrap:wrap">
                      <span class="mono" style="font-weight:750"><span class="cross-space-status-dot is-${escapeHtml(ms.status)}" aria-hidden="true"></span>@${escapeHtml(ms.slug)}</span>
                      <span class="badge ${ms.status === "ready" ? "badge-ok" : ms.status === "restricted" ? "badge-danger" : ""}">${escapeHtml(ms.status === "ready" ? "Live" : ms.status === "restricted" ? "Restricted" : "Loading")}</span>
                    </div>
                  </header>
                  <div class="stack-pill-wrap">
                    ${
                      ms.apps.length > 0
                        ? ms.apps
                            .map(
                              (a) => `<span class="stack-mini-pill${a.isExtra ? " is-extra" : ""}" title="${a.isExtra ? "Contributed uniquely by @" + escapeHtml(ms.slug) : "Shared with @" + escapeHtml(state.cellId)}">${escapeHtml(a.label)}${a.isExtra ? " +" : ""}</span>`,
                            )
                            .join("")
                        : `<span class="hint">No apps reported.</span>`
                    }
                  </div>
                  <footer style="justify-content:space-between">
                    <span class="activity-meta">${ms.extraCount > 0 ? `+${ms.extraCount} extra app${ms.extraCount === 1 ? "" : "s"}` : "Matches local stack"}</span>
                    <div class="row-actions-cell">
                      <button type="button" class="btn btn-secondary btn-sm" data-toggle-mount-space="${escapeHtml(ms.slug)}">Unmount</button>
                      <button type="button" class="btn btn-primary btn-sm" data-switch-workspace="${escapeHtml(ms.slug)}">Switch ↗</button>
                    </div>
                  </footer>
                </article>`,
              )
              .join("")}
          </div>
        </section>`
      : "";

  return `
    <div class="surface-bar">
      <div class="surface-title-inline">
        <h1>App Stack</h1>
        <span class="badge mono">@${escapeHtml(state.cellId)}</span>
        <span class="badge badge-ok">${t.apps} active</span>
      </div>
      <div class="row-actions-cell">
        <button type="button" class="btn btn-secondary btn-sm" data-nav="cross-space">⇄ Cross-Space</button>
        ${
          hasSeedableInstalled && !hasDomainEvents
            ? `<button id="seed-demo-btn" type="button" class="btn btn-primary btn-sm">Load sample data</button>`
            : ""
        }
      </div>
    </div>

    <div class="app-stack-kpis">
      <span class="ledger-kpi-pill"><span class="activity-meta">Apps</span> <strong class="mono">${t.apps}</strong></span>
      <span class="ledger-kpi-pill"><span class="activity-meta">Entities</span> <strong class="mono">${t.entities}</strong></span>
      <span class="ledger-kpi-pill"><span class="activity-meta">Traits</span> <strong class="mono">${t.traits}${t.traitExtensions > 0 ? ` (+${t.traitExtensions} ext)` : ""}</strong></span>
      <span class="ledger-kpi-pill"><span class="activity-meta">Ledgers</span> <strong class="mono">${t.registers}</strong></span>
      <span class="ledger-kpi-pill"><span class="activity-meta">MCP Tools</span> <strong class="mono">${t.mcpTools}</strong></span>
      ${t.shells > 0 ? `<span class="ledger-kpi-pill"><span class="activity-meta">Shells</span> <strong class="mono">${t.shells}</strong></span>` : ""}
    </div>

    <div class="app-stack-layers">${activeLayersHtml}</div>

    ${mountedStacksHtml}

    ${
      availableCatalog.length > 0
        ? `<section class="app-stack-section" aria-label="Available app catalog">
            <div class="surface-bar">
              <div class="surface-title-inline">
                <h2>Available Catalog</h2>
                <span class="badge">${availableCatalog.length}</span>
              </div>
              <div class="row-actions-cell">
                <input id="apps-catalog-search" type="search" class="omnibar-select" value="${escapeHtml(state.appsQuery || "")}" placeholder="Filter catalog…" aria-label="Filter available apps">
              </div>
            </div>
            ${
              categories.length > 2
                ? `<div class="filter-pills" role="group" aria-label="Filter apps by category">
                    ${categories
                      .map(
                        (cat) => `<button type="button" class="filter-pill" data-apps-filter="${escapeHtml(cat)}" aria-pressed="${activeFilter === cat}">${cat === "all" ? "All" : escapeHtml(cat)}</button>`,
                      )
                      .join("")}
                  </div>`
                : ""
            }
            ${
              filteredCatalog.length === 0
                ? `<p class="hint">No available apps match this filter.</p>`
                : `<div class="apps-catalog-grid">${filteredCatalog.map(renderAvailableCard).join("")}</div>`
            }
          </section>`
        : ""
    }

    ${
      packsList.length > 0
        ? `<details class="launchpad-compact-disclosure">
            <summary>Starter setups (${packsList.length})</summary>
            <div style="margin-block-end:0.65rem">
              <label class="launchpad-seed-pill" for="launchpad-seed-toggle" style="padding:0.26rem 0.65rem">
                <input id="launchpad-seed-toggle" type="checkbox" ${(state.launchpadSeedSample ?? state.cellId === "demo") ? "checked" : ""}>
                <span>Include sample data</span>
              </label>
            </div>
            ${renderWorldCardsGrid()}
          </details>`
        : ""
    }
  `;
}

function wireAppsFilterHandlers(scopeEl = document) {
  scopeEl.querySelectorAll("[data-apps-filter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.appsFilter = btn.dataset.appsFilter || "all";
      renderView();
    });
  });
  const searchEl = scopeEl.querySelector("#apps-catalog-search");
  searchEl?.addEventListener("input", () => {
    state.appsQuery = searchEl.value;
    renderView();
  });
}

function renderCrossSpaceView() {
  const cs = collectCrossSpaceSummary();
  const localApps = (state.rawSchema?.apps || []).map((a) => a.label || a.id);
  const allSpacesCards = [];

  allSpacesCards.push({
    slug: state.cellId,
    role: "primary",
    status: "ready",
    appLabels: localApps,
    recordCount: null,
    contactAliases: [],
    embedCount: 0,
    envelopeCount: 0,
  });

  const seenSlugs = new Set([state.cellId]);
  for (const m of cs.activeMounts) {
    seenSlugs.add(m.slug);
    const linkedMeta = cs.linkedRemoteSpaces.find((r) => r.slug === m.slug);
    allSpacesCards.push({
      slug: m.slug,
      role: "mounted",
      status: m.status,
      appLabels: m.appLabels,
      recordCount: m.recordCount,
      registerRowCount: m.registerRowCount,
      contactAliases: linkedMeta?.contactAliases || [],
      embedCount: linkedMeta?.embedCount || 0,
      envelopeCount: linkedMeta?.envelopeCount || 0,
    });
  }
  for (const r of cs.linkedRemoteSpaces) {
    if (seenSlugs.has(r.slug)) continue;
    seenSlugs.add(r.slug);
    allSpacesCards.push({
      slug: r.slug,
      role: r.isKnownWorkspace ? "sibling" : "linked",
      status: r.cachedStatus === "ready" ? "ready" : r.cachedStatus === "restricted" ? "restricted" : "unmounted",
      appLabels: r.cachedAppLabels || [],
      recordCount: null,
      contactAliases: r.contactAliases,
      embedCount: r.embedCount,
      envelopeCount: r.envelopeCount,
    });
  }
  for (const s of cs.unmountedSiblings) {
    if (seenSlugs.has(s.slug)) continue;
    seenSlugs.add(s.slug);
    allSpacesCards.push({
      slug: s.slug,
      role: "sibling",
      status: s.status === "ready" ? "ready" : s.status === "restricted" ? "restricted" : "unmounted",
      appLabels: s.appLabels || [],
      recordCount: null,
      contactAliases: [],
      embedCount: 0,
      envelopeCount: 0,
    });
  }

  const targetOptions = [...seenSlugs].filter((s) => s !== state.cellId);
  const resolvedOrOutbound = cs.allEnvelopes.filter(
    (env) => !(env.direction === "inbound" && env.status === "pending"),
  );
  const otherSiblingsCount = Math.max(0, state.workspaces.length - 1);
  const allMounted = otherSiblingsCount > 0 && cs.activeMounts.length === otherSiblingsCount;

  return `
    <div class="surface-bar">
      <div class="surface-title-inline">
        <h1>Cross-Space</h1>
        <span class="badge mono">@${escapeHtml(state.cellId)}</span>
      </div>
      <div class="row-actions-cell">
        <button type="button" class="btn btn-secondary btn-sm" data-nav="apps">⊞ App Stack</button>
        ${
          otherSiblingsCount > 0
            ? `<button type="button" class="btn btn-secondary btn-sm" id="cross-space-mount-all-btn">${allMounted ? "Scope to local only" : `Mount all (${otherSiblingsCount})`}</button>`
            : ""
        }
        <button type="button" class="btn btn-primary btn-sm" id="cross-space-open-dialog-btn">+ New or open space…</button>
      </div>
    </div>

    <div class="app-stack-kpis">
      <span class="ledger-kpi-pill"><span class="activity-meta">Mounted Spaces</span> <strong class="mono">${cs.activeMounts.length}</strong></span>
      <span class="ledger-kpi-pill"><span class="activity-meta">Pending Envelopes</span> <strong class="mono">${cs.pendingInboundEnvelopes.length}</strong></span>
      <span class="ledger-kpi-pill"><span class="activity-meta">Linked Spaces</span> <strong class="mono">${cs.linkedRemoteSpaces.length}</strong></span>
      <span class="ledger-kpi-pill"><span class="activity-meta">Merged Remote Records</span> <strong class="mono">${cs.remoteRecordCount}${cs.remoteRegisterRowCount > 0 ? ` · ${cs.remoteRegisterRowCount} rows` : ""}</strong></span>
    </div>

    <section class="app-stack-section" aria-label="Spaces and live multi-shard mounts">
      <div class="surface-bar">
        <div class="surface-title-inline">
          <h2>Spaces &amp; Live Mounts</h2>
          <span class="badge">${allSpacesCards.length}</span>
        </div>
      </div>
      <form id="cross-space-mount-form" class="inline-create-strip" aria-label="Mount a remote space by handle">
        <input id="cross-space-mount-input" type="text" class="mono" placeholder="Mount @space-handle…" maxlength="48" autocomplete="off" autocapitalize="none" spellcheck="false" required>
        <button type="submit" class="btn btn-primary btn-sm">+ Mount Space</button>
      </form>
      <div class="cross-space-grid">
        ${allSpacesCards
          .map((card) => {
            const isPrimary = card.role === "primary";
            const isMounted = card.role === "mounted";
            const statusLabel = isPrimary
              ? "Primary"
              : isMounted
                ? card.status === "restricted"
                  ? "Mounted · Restricted"
                  : card.status === "loading"
                    ? "Mounted · Loading"
                    : "Mounted · Live"
                : card.status === "restricted"
                  ? "Restricted"
                  : card.role === "linked"
                    ? "Linked"
                    : "Unmounted";
            const linkTags = [
              card.contactAliases.length > 0 ? `${card.contactAliases.length} handle${card.contactAliases.length === 1 ? "" : "s"}` : "",
              card.embedCount > 0 ? `${card.embedCount} embed${card.embedCount === 1 ? "" : "s"}` : "",
              card.envelopeCount > 0 ? `${card.envelopeCount} env` : "",
            ].filter(Boolean);
            return `<article class="card cross-space-card${isMounted ? " is-mounted" : ""}">
              <header>
                <div class="row-actions-cell" style="justify-content:space-between;flex-wrap:wrap">
                  <span class="mono" style="font-weight:750"><span class="cross-space-status-dot is-${escapeHtml(isPrimary ? "ready" : card.status)}" aria-hidden="true"></span>@${escapeHtml(card.slug)}</span>
                  <span class="badge ${isPrimary || (isMounted && card.status === "ready") ? "badge-ok" : card.status === "restricted" ? "badge-danger" : ""}">${escapeHtml(statusLabel)}</span>
                </div>
              </header>
              <div class="stack-pill-wrap">
                ${
                  card.appLabels.length > 0
                    ? card.appLabels.slice(0, 8).map((lbl) => `<span class="stack-mini-pill">${escapeHtml(lbl)}</span>`).join("")
                    : `<span class="hint">App stack unavailable until mounted.</span>`
                }
                ${card.appLabels.length > 8 ? `<span class="stack-mini-pill">+${card.appLabels.length - 8} more</span>` : ""}
              </div>
              ${
                card.recordCount !== null || linkTags.length > 0
                  ? `<div class="activity-meta">${[
                      card.recordCount !== null ? `${card.recordCount} record${card.recordCount === 1 ? "" : "s"}` : "",
                      card.registerRowCount ? `${card.registerRowCount} ledger row${card.registerRowCount === 1 ? "" : "s"}` : "",
                      ...linkTags,
                    ]
                      .filter(Boolean)
                      .join(" · ")}</div>`
                  : ""
              }
              <footer style="justify-content:flex-end">
                ${
                  isPrimary
                    ? `<button type="button" class="btn btn-secondary btn-sm" data-nav="apps">Inspect Stack</button>`
                    : `<div class="row-actions-cell" style="flex-wrap:wrap">
                        <button type="button" class="btn btn-secondary btn-sm" data-cs-prefill-target="${escapeHtml(card.slug)}">⇄ Envelope</button>
                        <button type="button" class="btn ${isMounted ? "btn-secondary" : "btn-primary"} btn-sm" data-toggle-mount-space="${escapeHtml(card.slug)}">${isMounted ? "Unmount" : "+ Mount"}</button>
                        <button type="button" class="btn btn-secondary btn-sm" data-switch-workspace="${escapeHtml(card.slug)}">Switch ↗</button>
                      </div>`
                }
              </footer>
            </article>`;
          })
          .join("")}
      </div>
    </section>

    <section class="app-stack-section" aria-label="Cross-space envelopes">
      <div class="surface-bar">
        <div class="surface-title-inline">
          <h2>Cross-Space Envelopes</h2>
          <span class="badge ${cs.pendingInboundEnvelopes.length > 0 ? "badge-warn" : ""}">${cs.pendingInboundEnvelopes.length} pending</span>
        </div>
      </div>

      <form id="cross-space-send-envelope-form" class="inline-create-strip" aria-label="Send a signed cross-space envelope">
        <input id="cs-env-target" type="text" class="mono" list="cross-space-targets" placeholder="@target-space" maxlength="48" autocomplete="off" autocapitalize="none" spellcheck="false" required>
        <datalist id="cross-space-targets">
          ${targetOptions.map((s) => `<option value="@${escapeHtml(s)}"></option>`).join("")}
        </datalist>
        <select id="cs-env-kind" aria-label="Envelope kind">
          <option value="message">Message</option>
          <option value="contact-card">Contact card</option>
          <option value="booking">Booking</option>
          <option value="receipt">Receipt / Pass</option>
          <option value="listing">Listing / Stop</option>
          <option value="invite">Invite</option>
          <option value="order">Order</option>
          <option value="invoice">Invoice</option>
          <option value="trade-offer">Trade offer</option>
        </select>
        <input id="cs-env-message" type="text" placeholder="Summary or message…" maxlength="280" required>
        <button type="submit" class="btn btn-primary btn-sm">Send Envelope</button>
      </form>

      ${
        cs.pendingInboundEnvelopes.length === 0
          ? `<p class="hint" style="margin:0">No pending inbound envelopes for @${escapeHtml(state.cellId)}.</p>`
          : `<div class="cross-space-env-list">
              ${cs.pendingInboundEnvelopes
                .map(
                  (env) => `<article class="card cross-space-envelope-card">
                    <div class="row-actions-cell" style="justify-content:space-between;flex-wrap:wrap">
                      <div class="row-actions-cell" style="flex-wrap:wrap">
                        ${renderHandleChip(env.fromAlias)}
                        <button type="button" class="shard-origin-pill mono" data-switch-workspace="${escapeHtml(env.fromCell)}">← @${escapeHtml(env.fromCell)}</button>
                        <span class="badge">${escapeHtml(env.kind)}</span>
                        ${env.verifiedSignature ? `<span class="badge badge-ok">🛡 ECDSA P-256 Verified</span>` : `<span class="badge badge-warn">Unsigned</span>`}
                      </div>
                      <span class="activity-meta">${escapeHtml((env.createdAt || "").slice(0, 16).replace("T", " "))}</span>
                    </div>
                    <p style="margin:0.35rem 0;font-size:0.88rem">${escapeHtml(env.summary)}</p>
                    <div class="row-actions-cell" style="justify-content:space-between;flex-wrap:wrap">
                      <span class="activity-meta mono">SHA-256 ${escapeHtml((env.hash || "").slice(0, 14))}…${env.suggestedIntentId ? ` · maps to ${escapeHtml(env.suggestedIntentId)}` : ""}</span>
                      <div class="row-actions-cell">
                        <button type="button" class="btn btn-secondary btn-sm" data-resolve-envelope-id="${escapeHtml(env.id)}" data-resolve-envelope-action="reject">Decline</button>
                        <button type="button" class="btn btn-primary btn-sm" data-resolve-envelope-id="${escapeHtml(env.id)}" data-resolve-envelope-action="accept">Accept into Space</button>
                      </div>
                    </div>
                  </article>`,
                )
                .join("")}
            </div>`
      }

      ${
        resolvedOrOutbound.length > 0
          ? `<details class="launchpad-compact-disclosure">
              <summary>Outbound &amp; resolved history (${resolvedOrOutbound.length})</summary>
              <div class="cross-space-env-list">
                ${resolvedOrOutbound
                  .slice(0, 20)
                  .map(
                    (env) => `<div class="cross-space-env-hist-row">
                      <div class="row-actions-cell" style="flex-wrap:wrap">
                        <span class="badge">${escapeHtml(env.direction)}</span>
                        <span class="badge ${env.status === "accepted" ? "badge-ok" : env.status === "rejected" ? "badge-danger" : ""}">${escapeHtml(env.status)}</span>
                        <button type="button" class="link-btn mono" data-switch-workspace="${escapeHtml(env.direction === "outbound" ? env.toCell : env.fromCell)}">${escapeHtml(env.direction === "outbound" ? `→ @${env.toCell}` : `← @${env.fromCell}`)}</button>
                        <span>${escapeHtml(env.summary)}</span>
                      </div>
                      ${env.verifiedSignature ? `<span class="badge badge-ok">🛡 Signed</span>` : ""}
                    </div>`,
                  )
                  .join("")}
              </div>
            </details>`
          : ""
      }
    </section>

    <section class="app-stack-section" aria-label="Linked remote handles and cross-space embeds">
      <div class="surface-bar">
        <div class="surface-title-inline">
          <h2>Linked Handles &amp; Live Embeds</h2>
          <span class="badge">${cs.linkedContacts.length + cs.crossSpaceEmbeds.length}</span>
        </div>
      </div>

      ${
        cs.linkedContacts.length === 0 && cs.crossSpaceEmbeds.length === 0
          ? `<p class="hint" style="margin:0">No remote handles or cross-space <code>[[embed:@space/entity:id]]</code> references recorded in @${escapeHtml(state.cellId)} yet.</p>`
          : `<div class="cross-space-grid">
              ${cs.linkedContacts
                .map(
                  (c) => `<article class="card cross-space-card">
                    <header>
                      <div class="row-actions-cell" style="justify-content:space-between;flex-wrap:wrap">
                        <button type="button" class="record-title-btn mono" data-inspect-entity="core.contact" data-inspect-record="${escapeHtml(c.id)}">${escapeHtml(c.alias)}</button>
                        <span class="badge">${escapeHtml(c.type)}</span>
                      </div>
                    </header>
                    <div class="row-actions-cell" style="flex-wrap:wrap">
                      <button type="button" class="shard-origin-pill mono" data-switch-workspace="${escapeHtml(c.targetCell)}">⇄ @${escapeHtml(c.targetCell)}</button>
                      ${c.verifiedKey ? `<span class="badge badge-ok">🛡 Key</span>` : ""}
                    </div>
                    <footer style="justify-content:flex-end">
                      <div class="row-actions-cell">
                        <button type="button" class="btn btn-secondary btn-sm" data-toggle-mount-space="${escapeHtml(c.targetCell)}">${cs.activeMounts.some((m) => m.slug === c.targetCell) ? "Unmount" : "+ Mount"}</button>
                        <button type="button" class="btn btn-primary btn-sm" data-switch-workspace="${escapeHtml(c.targetCell)}">Switch ↗</button>
                      </div>
                    </footer>
                  </article>`,
                )
                .join("")}
            </div>
            ${
              cs.crossSpaceEmbeds.length > 0
                ? `<div class="cross-space-embed-list">
                    ${cs.crossSpaceEmbeds
                      .map(
                        (em) => `<article class="card cross-space-embed-row">
                          <div class="row-actions-cell" style="justify-content:space-between;flex-wrap:wrap">
                            <span class="activity-meta">Referenced in <button type="button" class="link-btn" data-inspect-entity="${escapeHtml(em.fromEntityId)}" data-inspect-record="${escapeHtml(em.fromRecordId)}">${escapeHtml(em.fromEntityLabel)}: ${escapeHtml(em.fromTitle)}</button></span>
                            <button type="button" class="shard-origin-pill mono" data-switch-workspace="${escapeHtml(em.targetCell)}">→ @${escapeHtml(em.targetCell)}</button>
                          </div>
                          <sc-record-embed cell="${escapeHtml(em.targetCell)}" entity="${escapeHtml(em.targetEntityId)}" record="${escapeHtml(em.targetRecordId)}"></sc-record-embed>
                        </article>`,
                      )
                      .join("")}
                  </div>`
                : ""
            }`
      }
    </section>
  `;
}

function wireCrossSpaceHandlers(scopeEl = document) {
  scopeEl.querySelector("#cross-space-open-dialog-btn")?.addEventListener("click", () => {
    openWorkspaceDialog();
  });
  scopeEl.querySelector("#cross-space-mount-all-btn")?.addEventListener("click", () => {
    toggleMountAllWorkspaces();
  });
  scopeEl.querySelector("#cross-space-mount-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const input = scopeEl.querySelector("#cross-space-mount-input");
    const slug = slugifyWorkspace(input?.value || "");
    if (!slug) {
      toast("Enter a valid space handle.", "error");
      return;
    }
    if (slug === state.cellId) {
      toast(`@${slug} is already the primary space.`, "info");
      return;
    }
    if (getActiveMountedWorkspaces().includes(slug)) {
      toast(`@${slug} is already mounted.`, "info");
      if (input) input.value = "";
      return;
    }
    toggleMountWorkspace(slug);
    if (input) input.value = "";
  });
  scopeEl.querySelectorAll("[data-cs-prefill-target]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const targetInput = scopeEl.querySelector("#cs-env-target");
      const msgInput = scopeEl.querySelector("#cs-env-message");
      if (targetInput) targetInput.value = `@${btn.dataset.csPrefillTarget || ""}`;
      msgInput?.focus();
    });
  });
  scopeEl.querySelector("#cross-space-send-envelope-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const toCell = slugifyWorkspace(scopeEl.querySelector("#cs-env-target")?.value || "");
    const kind = scopeEl.querySelector("#cs-env-kind")?.value || "message";
    const message = (scopeEl.querySelector("#cs-env-message")?.value || "").trim();
    if (!toCell || toCell === state.cellId) {
      toast("Enter a different target @space handle.", "error");
      return;
    }
    if (!message) {
      toast("Enter a message or summary.", "error");
      return;
    }
    const submitBtn = form.querySelector('button[type="submit"]');
    if (submitBtn) submitBtn.disabled = true;
    try {
      await sendCrossSpaceEnvelope({ toCell, kind, message });
      form.reset();
      updateChrome();
      renderView();
    } catch (err) {
      toast(err.message || "Could not send envelope.", "error");
      if (submitBtn) submitBtn.disabled = false;
    }
  });
}

function renderWaitingRoom() {
  const hints = getClientDeviceHints();
  const did = state.cryptoIdentity?.did || "Generating device key…";
  return `
    <section class="card waiting-room-card" aria-labelledby="waiting-room-title">
      <div class="card-title-row">
        <h1 id="waiting-room-title">Waiting for approval</h1>
        <span class="badge badge-warn">Pending</span>
      </div>
      <p class="page-desc">
        ${escapeHtml(state.pendingApprovalMessage || `Your request to join @${state.cellId} is waiting for an admin to approve this device.`)}
      </p>
      <div class="dev-meta">Device: <strong>${escapeHtml(hints.platformLabel || "Browser")}</strong></div>
      <div class="dev-meta">Device ID: <code class="mono">${escapeHtml(did)}</code></div>
      <p class="hint" style="margin:0">Keep this tab open — it will enter automatically as soon as you're approved. No workspace data is loaded until then.</p>
      <div class="dialog-actions" style="justify-content:space-between">
        <button type="button" id="waiting-room-open-space-btn" class="btn btn-secondary">Open another Space</button>
        <button type="button" id="waiting-room-retry-btn" class="btn btn-primary">Check status</button>
      </div>
    </section>
  `;
}

function renderAuthGate() {
  return `
    <section class="card auth-gate-card">
      <div class="card-title-row">
        <h1>Sign In to @${escapeHtml(state.cellId)}</h1>
        <span class="badge badge-warn">Locked</span>
      </div>
      <p class="page-desc" style="margin-block-end:0.85rem">
        ${escapeHtml(state.authError || `Workspace @${state.cellId} requires a scoped access token or invite link.`)}
      </p>
      <form id="auth-gate-form">
        <div class="field" style="margin-block-end:0.8rem">
          <label for="auth-gate-token-input">Invite Link or Access Token</label>
          <span class="hint">Paste a full invite/visitor link or raw <code>sc_</code> / <code>scgrant_</code> token. Stored in this tab's sessionStorage only.</span>
          <input id="auth-gate-token-input" type="password" required autofocus autocomplete="off" class="mono" placeholder="https://…#token=scgrant_… or sc_…">
        </div>
        <div class="dialog-actions" style="justify-content:space-between">
          <button type="button" id="auth-gate-open-space-btn" class="btn btn-secondary">Open another Space</button>
          <button type="submit" class="btn btn-primary">Unlock Workspace</button>
        </div>
      </form>
    </section>
  `;
}

function getEntitySlot(entityId) {
  const def = state.schema?.entities?.[entityId];
  const overrideSlot = state.projection?.uiConfig?.entityViews?.[entityId]?.slot;
  return overrideSlot || viewOverrideRegistry.get(entityId) || def?.viewMode || "table";
}

function getAvailableSlotsForEntity(entityId) {
  const def = state.schema?.entities?.[entityId];
  const slots = [];
  // Prefer registered custom slots that apply to this entity
  for (const extra of listSlots()) {
    if (!extra.appliesTo || extra.appliesTo(def, state.schema)) {
      if (def?.viewMode === extra.name) slots.unshift({ name: extra.name, label: extra.label });
      else slots.push({ name: extra.name, label: extra.label });
    }
  }
  const defaults = [
    { name: "table", label: "Table" },
    { name: "cards", label: "Cards" },
    { name: "board", label: "Board" },
  ];
  if (def?.viewMode === "feed" && !slots.some((s) => s.name === "feed")) {
    slots.unshift({ name: "feed", label: "Feed" });
  }
  if (def?.viewMode === "notes" && !slots.some((s) => s.name === "notes")) {
    slots.unshift({ name: "notes", label: "Notes" });
  }
  for (const d of defaults) {
    if (!slots.some((s) => s.name === d.name)) slots.push(d);
  }
  return slots;
}

function renderSlotSwitcher(entityId) {
  const activeSlot = getEntitySlot(entityId);
  const slots = getAvailableSlotsForEntity(entityId);
  return `
    <div class="slot-switcher" role="group" aria-label="View layout">
      ${slots
        .map(
          (slot) => `<button
            type="button"
            class="slot-btn${slot.name === activeSlot ? " active" : ""}"
            data-entity-slot-entity="${escapeHtml(entityId)}"
            data-entity-slot="${escapeHtml(slot.name)}"
            aria-pressed="${slot.name === activeSlot}"
          >${escapeHtml(slot.label)}</button>`,
        )
        .join("")}
    </div>
  `;
}

const ENTITY_UPDATE_INTENT_MAP = {
  "core.contact": { intentId: "core.updateContact", idField: "contactId" },
  "inventory.product": { intentId: "inventory.updateProduct", idField: "productId" },
  "family.household": { intentId: "family.updateHousehold", idField: "householdId" },
  "friends.circle": { intentId: "friends.updateCircle", idField: "circleId" },
  "friends.project": { intentId: "friends.updateProject", idField: "projectId" },
  "barter.listing": { intentId: "barter.updateListing", idField: "listingId" },
  "trade.listing": { intentId: "trade.updateListing", idField: "listingId" },
  "tribal.clan": { intentId: "tribal.updateClan", idField: "clanId" },
  "tribal.commons": { intentId: "tribal.updateCommons", idField: "commonsId" },
  "business.unit": { intentId: "business.updateUnit", idField: "unitId" },
  "social.post": { intentId: "social.updatePost", idField: "postId" },
  "collab.note": { intentId: "collab.updateNote", idField: "id" },
};

function getEntityUpdateSpec(entityId) {
  const spec = ENTITY_UPDATE_INTENT_MAP[entityId];
  if (!spec) return null;
  const intent = state.schema?.intents?.[spec.intentId];
  if (!intent) return null;
  return { ...spec, intent };
}

function buildUpdatePayloadForRecord(entityId, rec, patchOverrides = {}) {
  const spec = getEntityUpdateSpec(entityId);
  if (!spec || !rec) return null;
  const payload = { [spec.idField]: rec.id };
  for (const f of spec.intent.fields || []) {
    if (f.name === spec.idField) continue;
    const raw = Object.hasOwn(patchOverrides, f.name) ? patchOverrides[f.name] : rec.data?.[f.name];
    if (raw === undefined || raw === null || raw === "") {
      if (f.required && f.defaultValue !== undefined) {
        payload[f.name] = f.defaultValue;
      }
      continue;
    }
    if (f.type === "boolean") {
      payload[f.name] = raw === true || raw === "true" || raw === "1";
    } else if (["number", "integer", "currency"].includes(f.type)) {
      const n = Number(raw);
      if (Number.isFinite(n)) payload[f.name] = n;
    } else {
      payload[f.name] = String(raw);
    }
  }
  return { intentId: spec.intentId, payload };
}

function canMoveBoardLane(entityId, groupField) {
  if (!groupField) return false;
  const laneHandler = boardLaneHandlerRegistry.get(entityId);
  if (laneHandler?.canMove?.(groupField, state)) return true;
  if (entityId === "business.order" && groupField === "status" && state.schema?.intents?.["business.advanceOrder"]) {
    return true;
  }
  const spec = getEntityUpdateSpec(entityId);
  return Boolean(spec && (spec.intent.fields || []).some((f) => f.name === groupField));
}

async function dispatchBoardLaneTransition(entityId, rec, groupField, targetGroup) {
  if (!rec || !groupField || String(rec.data?.[groupField] ?? "") === String(targetGroup)) return false;
  const laneHandler = boardLaneHandlerRegistry.get(entityId);
  if (laneHandler?.transition) {
    return Boolean(await laneHandler.transition(rec, groupField, targetGroup, state));
  }
  if (entityId === "business.order" && groupField === "status") {
    if (targetGroup === "draft") {
      toast("Confirmed orders move forward to confirmed, fulfilled, billed, or cancelled.");
      return false;
    }
    await dispatchIntent("business.advanceOrder", {
      orderRef: rec.id,
      nextStatus: targetGroup,
      effectiveDate: todayIso(),
    });
    return true;
  }
  const built = buildUpdatePayloadForRecord(entityId, rec, { [groupField]: targetGroup });
  if (!built) return false;
  await dispatchIntent(built.intentId, built.payload);
  return true;
}

function renderInlineEntityQuickCreateHtml(entityId) {
  const def = state.schema?.entities?.[entityId];
  const createIntent = def?.createIntentId ? state.schema?.intents?.[def.createIntentId] : null;
  if (!def || !createIntent) return "";
  const reqFields = (createIntent.fields || []).filter((f) => f.required);
  if (reqFields.length === 0 || reqFields.length > 5) return "";
  const controlsHtml = reqFields
    .map((f) => {
      if (f.type === "enum") {
        return `<select name="${escapeHtml(f.name)}" aria-label="${escapeHtml(f.label)}">
          ${(f.options || [])
            .map((opt) => `<option value="${escapeHtml(opt)}" ${opt === f.defaultValue ? "selected" : ""}>${escapeHtml(opt)}</option>`)
            .join("")}
        </select>`;
      }
      if (f.type === "ref" && f.refTrait) {
        const opts = getRecordsWithTrait(f.refTrait);
        if (opts.length === 0) return "";
        return `<select name="${escapeHtml(f.name)}" aria-label="${escapeHtml(f.label)}" required>
          ${opts
            .map((o) => `<option value="${escapeHtml(o.record.id)}">${escapeHtml(o.record.data?.[o.def?.titleField || "alias"] || o.record.id)}</option>`)
            .join("")}
        </select>`;
      }
      if (f.type === "ref" && f.refEntity) {
        const opts = Object.values(state.projection?.entities?.[f.refEntity] || {});
        const refDef = state.schema?.entities?.[f.refEntity];
        if (opts.length === 0) return "";
        return `<select name="${escapeHtml(f.name)}" aria-label="${escapeHtml(f.label)}" required>
          ${opts
            .map((r) => `<option value="${escapeHtml(r.id)}">${escapeHtml(r.data?.[refDef?.titleField || "alias"] || r.id)}</option>`)
            .join("")}
        </select>`;
      }
      if (f.type === "date") {
        return `<input type="date" name="${escapeHtml(f.name)}" value="${escapeHtml(todayIso())}" aria-label="${escapeHtml(f.label)}" required>`;
      }
      if (["number", "integer", "currency"].includes(f.type)) {
        const defVal = f.defaultValue !== undefined ? String(f.defaultValue) : "";
        const step = f.type === "integer" ? "1" : f.step !== undefined ? String(f.step) : "0.01";
        return `<input type="number" name="${escapeHtml(f.name)}" value="${escapeHtml(defVal)}" ${f.min !== undefined ? `min="${f.min}"` : ""} step="${escapeHtml(step)}" placeholder="${escapeHtml(f.label)}" aria-label="${escapeHtml(f.label)}" required>`;
      }
      return `<input type="text" name="${escapeHtml(f.name)}" class="${f.name === "alias" ? "mono" : ""}" placeholder="${escapeHtml(f.placeholder || `+ ${f.label}`)}" aria-label="${escapeHtml(f.label)}" required>`;
    });
  if (controlsHtml.some((c) => !c)) return "";
  return `<form class="inline-create-strip" data-auto-inline-create="${escapeHtml(createIntent.id)}" aria-label="Quick ${escapeHtml(createIntent.label)}">
    ${controlsHtml.join("")}
    <button type="submit" class="btn btn-primary btn-sm">${escapeHtml(createIntent.label)}</button>
  </form>`;
}

function wireInlineEntityQuickCreate(scopeEl) {
  scopeEl.querySelectorAll("[data-auto-inline-create]").forEach((form) => {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const intentId = form.dataset.autoInlineCreate;
      const intent = state.schema?.intents?.[intentId];
      if (!intent) return;
      const fd = new FormData(form);
      const payload = {};
      for (const f of intent.fields || []) {
        const raw = fd.get(f.name);
        if (raw === null || raw === "") {
          if (f.defaultValue !== undefined) payload[f.name] = f.defaultValue;
          else if (f.type === "date" && f.required) payload[f.name] = todayIso();
          continue;
        }
        if (["number", "integer", "currency"].includes(f.type)) {
          payload[f.name] = Number(raw);
        } else if (f.name === "alias") {
          const s = String(raw).trim();
          const prefix = String(f.placeholder || "@").startsWith("#") ? "#" : "@";
          payload[f.name] = s.startsWith("@") || s.startsWith("#") ? s : `${prefix}${s.toLowerCase().replace(/\s+/g, "-")}`;
        } else {
          payload[f.name] = String(raw).trim();
        }
      }
      const btn = form.querySelector('button[type="submit"]');
      if (btn) btn.disabled = true;
      try {
        await dispatchIntent(intentId, payload);
        form.reset();
        toast(`${intent.label} saved.`, "success");
      } catch (err) {
        toast(err.message, "error");
      } finally {
        if (btn) btn.disabled = false;
      }
    });
  });
}

function getEntityGroupField(entityId) {
  const def = state.schema?.entities?.[entityId];
  const override = state.projection?.uiConfig?.entityViews?.[entityId];
  if (override?.groupByField) return override.groupByField;
  const fields = def?.allFields || def?.fields || [];
  const statusEnum = fields.find((f) => f.type === "enum" && f.name === "status");
  if (statusEnum) return statusEnum.name;
  const firstEnum = fields.find((f) => f.type === "enum");
  return firstEnum ? firstEnum.name : null;
}

function renderEntityCardsView(entityId) {
  const def = state.schema.entities[entityId];
  const records = Object.values(state.projection.entities[entityId] || {});
  const baseCols =
    def.effectiveListColumns ||
    def.listColumns ||
    def.fields.slice(0, 4).map((f) => ({ field: f.name, label: f.label, format: "text" }));
  const extraCols = getEntityExtraColumns(entityId);
  const cols = [...baseCols, ...extraCols.map((c) => ({ field: c.key, label: c.label, format: c.format, getValue: c.getValue }))];
  const titleCol = cols.find((c) => c.field === def.titleField) || cols[0];
  const detailCols = cols.filter((c) => c !== titleCol).slice(0, 6);
  const createIntent = def.createIntentId ? state.schema.intents[def.createIntentId] : null;
  const extraActions = (def.actionIntentIds || []).map((id) => state.schema.intents[id]).filter(Boolean);
  const entityRowActions = (def.rowActionIntents || [])
    .map((spec) => ({ spec, intent: state.schema.intents?.[spec.intentId] }))
    .filter((item) => Boolean(item.intent));
  const inlineQuickHtml = renderInlineEntityQuickCreateHtml(entityId);

  const formatAnyCol = (rec, c) =>
    c.getValue ? formatCellValue(c.getValue(rec, state), c.format, c.field, def) : formatCellValue(rec.data[c.field], c.format, c.field, def);

  return `
    <div class="surface-bar">
      <div class="surface-title-inline">
        <h1>${escapeHtml(def.pluralLabel)}</h1>
        <span class="badge">${records.length}</span>
        ${renderSurfaceShardSummary(records)}
      </div>
      <div class="row-actions-cell">
        ${records.length > 0 ? `<input id="table-search-input" type="search" class="omnibar-select" placeholder="Filter ${escapeHtml(def.pluralLabel.toLowerCase())}…" aria-label="Filter ${escapeHtml(def.pluralLabel.toLowerCase())}">` : ""}
        <span id="search-count-label" class="activity-meta" aria-live="polite"></span>
        ${renderSlotSwitcher(entityId)}
        ${renderArchivedToggle(entityId)}
        ${extraActions
          .slice(0, 2)
          .map((a) => `<button type="button" class="btn btn-secondary btn-sm" data-intent="${escapeHtml(a.id)}">${escapeHtml(a.label)}</button>`)
          .join("")}
        ${!inlineQuickHtml && createIntent ? `<button type="button" class="btn btn-primary btn-sm" data-intent="${escapeHtml(createIntent.id)}">${escapeHtml(createIntent.label)}</button>` : ""}
      </div>
    </div>
    ${inlineQuickHtml}
    ${
      records.length === 0
        ? renderEmptyState({
            icon: "⊞",
            title: `No ${def.pluralLabel.toLowerCase()} yet`,
            desc: def.description,
            actionHtml: !inlineQuickHtml && createIntent
              ? `<button type="button" class="btn btn-primary btn-sm" data-intent="${escapeHtml(createIntent.id)}">${escapeHtml(createIntent.label)}</button>`
              : "",
          })
        : `<div class="entity-cards-grid">
            ${records
              .map((rec) => {
                const titleVal = titleCol ? formatAnyCol(rec, titleCol) : escapeHtml(rec.id);
                const badgeCol = detailCols.find((c) => c.format === "badge");
                const dlCols = detailCols.filter((c) => c !== badgeCol);
                const ctxActions = getRecordExtraActions(entityId, rec).slice(0, 2);
                return `
                  <article class="card entity-card">
                    <header>
                      <h3 class="mono"><button type="button" class="record-title-btn mono" data-inspect-entity="${escapeHtml(entityId)}" data-inspect-record="${escapeHtml(rec.id)}">${titleVal}</button>${renderOriginCellPill(rec._originCell)}</h3>
                      ${badgeCol ? formatAnyCol(rec, badgeCol) : ""}
                    </header>
                    ${
                      dlCols.length > 0
                        ? `<dl>
                            ${dlCols
                              .map((c) => `<dt>${escapeHtml(c.label)}</dt><dd>${formatAnyCol(rec, c)}</dd>`)
                              .join("")}
                          </dl>`
                        : ""
                    }
                    <footer>
                      ${entityRowActions
                        .filter(({ spec }) => !spec.whenField || String(rec.data?.[spec.whenField] ?? "") === String(spec.whenValue ?? ""))
                        .map(({ spec, intent }) => {
                          const prefill = JSON.stringify({ [spec.refField]: rec.id });
                          return `<button type="button" class="btn btn-primary btn-sm" data-intent="${escapeHtml(intent.id)}" data-prefill="${escapeHtml(prefill)}">${escapeHtml(intent.label)}</button>`;
                        })
                        .join("")}
                      ${ctxActions
                        .map(
                          (a) => `<button type="button" class="btn ${a.primary ? "btn-primary" : "btn-secondary"} btn-sm" data-intent="${escapeHtml(a.intentId)}" data-prefill="${escapeHtml(JSON.stringify(a.prefill || {}))}">${escapeHtml(a.label)}</button>`,
                        )
                        .join("")}
                      ${renderUnifiedCollabChip(entityId, rec.id)}
                    </footer>
                  </article>`;
              })
              .join("")}
          </div>`
    }
  `;
}

function renderEntityBoardView(entityId) {
  const def = state.schema.entities[entityId];
  const records = Object.values(state.projection.entities[entityId] || {});
  const groupField = getEntityGroupField(entityId);
  const movable = canMoveBoardLane(entityId, groupField);
  const cols =
    def.effectiveListColumns ||
    def.listColumns ||
    def.fields.slice(0, 4).map((f) => ({ field: f.name, label: f.label, format: "text" }));
  const titleCol = cols.find((c) => c.field === def.titleField) || cols[0];
  const createIntent = def.createIntentId ? state.schema.intents[def.createIntentId] : null;
  const inlineQuickHtml = renderInlineEntityQuickCreateHtml(entityId);

  const buckets = new Map();
  if (groupField) {
    const fieldDef = (def.allFields || def.fields || []).find((f) => f.name === groupField);
    for (const opt of fieldDef?.options || []) {
      buckets.set(opt, []);
    }
  }
  if (records.length === 0 && buckets.size === 0) {
    buckets.set("All", []);
  }
  for (const rec of records) {
    const key = groupField ? String(rec.data?.[groupField] ?? "Unassigned") : "All";
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(rec);
  }
  const laneNames = Array.from(buckets.keys());

  return `
    <div class="surface-bar">
      <div class="surface-title-inline">
        <h1>${escapeHtml(def.pluralLabel)}</h1>
        <span class="badge">${records.length}${groupField ? ` · by ${escapeHtml(groupField)}` : ""}</span>
        ${renderSurfaceShardSummary(records)}
      </div>
      <div class="row-actions-cell">
        ${records.length > 0 ? `<input id="table-search-input" type="search" class="omnibar-select" placeholder="Filter board…" aria-label="Filter board">` : ""}
        <span id="search-count-label" class="activity-meta" aria-live="polite"></span>
        ${renderSlotSwitcher(entityId)}
        ${!inlineQuickHtml && createIntent ? `<button type="button" class="btn btn-primary btn-sm" data-intent="${escapeHtml(createIntent.id)}">${escapeHtml(createIntent.label)}</button>` : ""}
      </div>
    </div>
    ${inlineQuickHtml}
    ${
      records.length === 0
        ? renderEmptyState({
            icon: "▦",
            title: `No ${def.pluralLabel.toLowerCase()} yet`,
            desc: def.description,
            actionHtml: !inlineQuickHtml && createIntent
              ? `<button type="button" class="btn btn-primary btn-sm" data-intent="${escapeHtml(createIntent.id)}">${escapeHtml(createIntent.label)}</button>`
              : "",
          })
        : `<div class="entity-board" data-board-entity="${escapeHtml(entityId)}" data-board-field="${escapeHtml(groupField || "")}">
            ${Array.from(buckets.entries())
              .map(([groupName, items], laneIdx) => {
                const prevLane = laneIdx > 0 ? laneNames[laneIdx - 1] : "";
                const nextLane = laneIdx < laneNames.length - 1 ? laneNames[laneIdx + 1] : "";
                return `
                <section class="board-column" data-board-lane="${escapeHtml(groupName)}">
                  <div class="board-column-header">
                    <span>${escapeHtml(groupName)}</span>
                    <span class="badge">${items.length}</span>
                  </div>
                  <div class="board-column-cards">
                    ${
                      items.length === 0
                        ? `<p class="hint" style="margin:0">${movable ? "Drop card here" : "No records"}</p>`
                        : items
                            .map((rec) => {
                              const titleVal = titleCol
                                ? formatCellValue(rec.data[titleCol.field], titleCol.format, titleCol.field, def)
                                : escapeHtml(rec.id);
                              const metaCols = cols
                                .filter((c) => c !== titleCol && c.field !== groupField)
                                .slice(0, 3);
                              return `
                                <article class="card entity-card" data-board-record="${escapeHtml(rec.id)}" data-board-current="${escapeHtml(groupName)}">
                                  <header>
                                    <div class="row-actions-cell">
                                      ${
                                        movable
                                          ? `<button type="button" class="widget-ctrl-btn drag-handle board-card-drag-handle" data-board-drag-handle="${escapeHtml(rec.id)}" aria-label="Drag ${escapeHtml(String(rec.data?.[def.titleField || "alias"] || rec.id))} to another column">⠿</button>`
                                          : ""
                                      }
                                      <h3 class="mono"><button type="button" class="record-title-btn mono" data-inspect-entity="${escapeHtml(entityId)}" data-inspect-record="${escapeHtml(rec.id)}">${titleVal}</button>${renderOriginCellPill(rec._originCell)}</h3>
                                    </div>
                                  </header>
                                  ${
                                    metaCols.length > 0
                                      ? `<dl>
                                          ${metaCols
                                            .map(
                                              (c) => `<dt>${escapeHtml(c.label)}</dt><dd>${formatCellValue(rec.data[c.field], c.format, c.field, def)}</dd>`,
                                            )
                                            .join("")}
                                        </dl>`
                                      : ""
                                  }
                                  <footer>
                                    <div class="row-actions-cell">
                                      ${
                                        movable && prevLane
                                          ? `<button type="button" class="widget-ctrl-btn" data-board-step-rec="${escapeHtml(rec.id)}" data-board-step-lane="${escapeHtml(prevLane)}" aria-label="Move to ${escapeHtml(prevLane)}" title="Move to ${escapeHtml(prevLane)}">←</button>`
                                          : ""
                                      }
                                      ${
                                        movable && nextLane
                                          ? `<button type="button" class="widget-ctrl-btn" data-board-step-rec="${escapeHtml(rec.id)}" data-board-step-lane="${escapeHtml(nextLane)}" aria-label="Move to ${escapeHtml(nextLane)}" title="Move to ${escapeHtml(nextLane)}">→</button>`
                                          : ""
                                      }
                                    </div>
                                    ${renderUnifiedCollabChip(entityId, rec.id)}
                                  </footer>
                                </article>`;
                            })
                            .join("")
                    }
                  </div>
                </section>`;
              })
              .join("")}
          </div>`
    }
  `;
}

function wireEntityBoardDrag(scopeEl) {
  const board = scopeEl.querySelector("[data-board-entity]");
  if (!board) return;
  const entityId = board.dataset.boardEntity;
  const groupField = board.dataset.boardField;
  if (!entityId || !groupField || !canMoveBoardLane(entityId, groupField)) return;

  board.querySelectorAll("[data-board-step-rec]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const rec = state.projection?.entities?.[entityId]?.[btn.dataset.boardStepRec];
      const nextLane = btn.dataset.boardStepLane;
      if (!rec || !nextLane) return;
      btn.disabled = true;
      try {
        const moved = await dispatchBoardLaneTransition(entityId, rec, groupField, nextLane);
        if (moved) announceSpatialMove(`Moved to ${nextLane}`);
      } catch (err) {
        toast(err.message, "error");
        btn.disabled = false;
      }
    });
  });

  let activePointerId = null;
  board.querySelectorAll("[data-board-drag-handle]").forEach((handle) => {
    handle.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || activePointerId !== null) return;
      const card = handle.closest("[data-board-record]");
      if (!card) return;
      const recordId = card.dataset.boardRecord;
      const originLane = card.dataset.boardCurrent;
      const startX = event.clientX;
      const startY = event.clientY;
      activePointerId = event.pointerId;
      handle.setPointerCapture(event.pointerId);
      let dragging = false;
      let targetLaneEl = null;

      const clearHighlights = () => {
        board.querySelectorAll(".board-column.is-drop-target").forEach((c) => c.classList.remove("is-drop-target"));
      };

      const cleanup = () => {
        activePointerId = null;
        document.documentElement.classList.remove("is-reordering-items");
        document.removeEventListener("keydown", onKeyDown);
        card.classList.remove("is-dragging-card");
        card.style.translate = "";
        clearHighlights();
      };

      const onKeyDown = (ke) => {
        if (ke.key === "Escape") {
          ke.preventDefault();
          cleanup();
          announceSpatialMove("Move cancelled");
        }
      };

      handle.onpointermove = (me) => {
        if (me.pointerId !== activePointerId) return;
        const dx = me.clientX - startX;
        const dy = me.clientY - startY;
        if (!dragging && Math.hypot(dx, dy) > 5) {
          dragging = true;
          document.documentElement.classList.add("is-reordering-items");
          card.classList.add("is-dragging-card");
          document.addEventListener("keydown", onKeyDown);
        }
        if (!dragging) return;
        card.style.translate = `${dx}px ${dy}px`;
        clearHighlights();
        const hit = document.elementFromPoint(me.clientX, me.clientY)?.closest?.("[data-board-lane]");
        targetLaneEl = hit && board.contains(hit) && hit.dataset.boardLane !== originLane ? hit : null;
        if (targetLaneEl) targetLaneEl.classList.add("is-drop-target");
      };

      handle.onpointerup = async (ue) => {
        if (ue.pointerId !== activePointerId) return;
        const destLane = dragging && targetLaneEl ? targetLaneEl.dataset.boardLane : "";
        handle.onpointermove = null;
        handle.onpointerup = null;
        handle.onpointercancel = null;
        cleanup();
        if (destLane && destLane !== originLane) {
          const rec = state.projection?.entities?.[entityId]?.[recordId];
          try {
            const ok = await dispatchBoardLaneTransition(entityId, rec, groupField, destLane);
            if (ok) {
              toast(`Moved to ${destLane}.`, "success");
              setTimeout(() => announceSpatialMove(`Moved to ${destLane}`), 500);
            }
          } catch (err) {
            toast(err.message, "error");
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
}

function renderSingleSurfaceInto(paneEl, viewId) {
  let mountedCustomSlot = null;
  let activeEntityDefForWidgets = null;

  if (viewId === "apps") {
    paneEl.innerHTML = renderAppsView();
    wireAppsFilterHandlers(paneEl);
  } else if (viewId === "cross-space") {
    paneEl.innerHTML = renderCrossSpaceView();
    wireCrossSpaceHandlers(paneEl);
  } else if (viewId === "overview") {
    paneEl.innerHTML = renderOverview();
    wireOverviewHandlers(paneEl);
  } else if (viewId === "registers") {
    paneEl.innerHTML = renderRegistersView();
    wireRegistersHandlers(paneEl);
  } else if (viewId === "events") {
    paneEl.innerHTML = renderEventsView();
    wireEventsHandlers(paneEl);
    wireTableSearch(paneEl);
  } else if (viewId === "schema") {
    paneEl.innerHTML = renderSchemaView();
    wireBuilderHandlers(paneEl);
  } else if (ENTITY_VIEW_RE.test(viewId)) {
    const entityId = viewId.slice("entity:".length);
    const entityDef = state.schema.entities[entityId];
    if (!entityDef) {
      paneEl.innerHTML = renderAppsView();
      wireAppsFilterHandlers(paneEl);
    } else {
      activeEntityDefForWidgets = entityDef;
      const slot = getEntitySlot(entityId);
      const customSlot = customSlotRegistry.get(slot);
      if (customSlot) {
        const html = customSlot.render(entityId, {
          def: entityDef,
          records: Object.values(state.projection.entities[entityId] || {}),
          projection: state.projection,
          schema: state.schema,
          slotSwitcherHtml: renderSlotSwitcher(entityId),
          escapeHtml,
        });
        paneEl.innerHTML = String(html ?? "");
        if (customSlot.mount) mountedCustomSlot = { slot: customSlot, entityId };
      } else if (slot === "board") {
        paneEl.innerHTML = renderEntityBoardView(entityId);
        wireInlineEntityQuickCreate(paneEl);
        wireEntityBoardDrag(paneEl);
        wireTableSearch(paneEl);
      } else if (slot === "cards") {
        paneEl.innerHTML = renderEntityCardsView(entityId);
        wireInlineEntityQuickCreate(paneEl);
        wireTableSearch(paneEl);
      } else {
        paneEl.innerHTML = renderEntityView(entityId);
        wireInlineEntityQuickCreate(paneEl);
        wireTableSearch(paneEl);
      }
    }
  } else {
    paneEl.innerHTML = renderAppsView();
    wireAppsFilterHandlers(paneEl);
  }

  if (mountedCustomSlot) {
    mountedCustomSlot.slot.mount(paneEl, mountedCustomSlot.entityId, {
      projection: state.projection,
      schema: state.schema,
      dispatchIntent,
    });
  }
  if (activeEntityDefForWidgets) {
    mountTraitWidgets(paneEl, activeEntityDefForWidgets);
  }
  for (const wrapperFn of viewWrapperRegistry.values()) {
    try { wrapperFn(paneEl, { activeView: viewId, workspaceMode: state.workspaceMode, state }); } catch { /* isolate middleware errors */ }
  }
}

const wiredSurfaceElements = new WeakSet();
function claimWire(el) {
  if (!el || wiredSurfaceElements.has(el)) return false;
  wiredSurfaceElements.add(el);
  return true;
}

function wireUniversalSurfaceActions(root) {
  root.querySelectorAll("[data-shell-tab]").forEach((btn) => {
    if (!claimWire(btn)) return;
    btn.addEventListener("click", () => {
      setShellTab(btn.dataset.shellTab, btn.dataset.shellId || "");
    });
  });

  root.querySelectorAll("[data-switch-shell]").forEach((btn) => {
    if (!claimWire(btn)) return;
    btn.addEventListener("click", () => {
      const focusPatch = {};
      if (btn.dataset.focusHousehold) focusPatch.householdId = btn.dataset.focusHousehold;
      if (btn.dataset.focusContact) focusPatch.contactId = btn.dataset.focusContact;
      if (btn.dataset.focusProject) focusPatch.projectId = btn.dataset.focusProject;
      if (btn.dataset.focusEntity) focusPatch.entityId = btn.dataset.focusEntity;
      if (btn.dataset.focusRecord) focusPatch.recordId = btn.dataset.focusRecord;
      if (Object.keys(focusPatch).length > 0) setFocus(focusPatch);
      switchShell(btn.dataset.switchShell, btn.dataset.persistShell === "true", btn.dataset.switchTab || "", {
        pushReturn: btn.dataset.noReturn !== "true",
      });
    });
  });

  root.querySelectorAll("[data-inbox-toggle-key]").forEach((btn) => {
    if (!claimWire(btn)) return;
    btn.addEventListener("click", () => {
      const key = btn.dataset.inboxToggleKey;
      if (!key) return;
      const nowDone = toggleInboxDismissed(key);
      toast(nowDone ? "Dismissed from Inbox." : "Restored to Inbox.", "success");
      updateChrome();
      renderView();
    });
  });

  root.querySelectorAll("[data-open-note]").forEach((btn) => {
    if (!claimWire(btn)) return;
    btn.addEventListener("click", () => {
      state.activeNoteId = btn.dataset.openNote;
      navigateTo("entity:collab.note");
    });
  });

  root.querySelectorAll("[data-entity-slot]").forEach((btn) => {
    if (!claimWire(btn)) return;
    btn.addEventListener("click", async () => {
      const entityId = btn.dataset.entitySlotEntity;
      const entitySlot = btn.dataset.entitySlot;
      if (!entityId || !entitySlot) return;
      btn.disabled = true;
      try {
        await dispatchIntent("kernel.configureUi", { entityId, entitySlot });
      } catch (err) {
        toast(err.message);
        btn.disabled = false;
      }
    });
  });

  root.querySelectorAll("[data-toggle-archived]").forEach((btn) => {
    if (!claimWire(btn)) return;
    btn.addEventListener("click", () => toggleShowArchived());
  });

  root.querySelectorAll("[data-nav]").forEach((btn) => {
    if (!claimWire(btn)) return;
    btn.addEventListener("click", (e) => {
      if (e.shiftKey) {
        toggleSplitView(btn.dataset.nav);
      } else {
        navigateTo(btn.dataset.nav);
      }
    });
  });

  root.querySelectorAll("[data-switch-workspace]").forEach((btn) => {
    if (!claimWire(btn)) return;
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const target = btn.dataset.switchWorkspace;
      if (target) switchWorkspace(target);
    });
  });

  root.querySelectorAll("[data-toggle-mount-space]").forEach((btn) => {
    if (!claimWire(btn)) return;
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const target = btn.dataset.toggleMountSpace;
      if (target) toggleMountWorkspace(target);
    });
  });

  root.querySelectorAll("[data-resolve-envelope-id]").forEach((btn) => {
    if (!claimWire(btn)) return;
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const envId = btn.dataset.resolveEnvelopeId;
      const action = btn.dataset.resolveEnvelopeAction || "accept";
      if (!envId) return;
      btn.disabled = true;
      try {
        await resolveInboundEnvelope(envId, action);
        updateChrome();
        renderView();
      } catch (err) {
        toast(err.message || "Could not resolve envelope.", "error");
        btn.disabled = false;
      }
    });
  });

  root.querySelectorAll("[data-split-view]").forEach((btn) => {
    if (!claimWire(btn)) return;
    btn.addEventListener("click", () => toggleSplitView(btn.dataset.splitView));
  });

  root.querySelectorAll("[data-open-chat-room]").forEach((btn) => {
    if (!claimWire(btn)) return;
    btn.addEventListener("click", () => {
      let spec = {};
      const raw = btn.dataset.openChatRoom || "";
      if (raw.startsWith("{")) {
        try { spec = JSON.parse(raw); } catch { spec = { roomKey: raw }; }
      } else {
        spec = {
          roomKey: raw,
          roomLabel: btn.dataset.roomLabel || raw,
          scopeKind: btn.dataset.scopeKind || (raw.startsWith("record:") ? "record" : "workspace"),
          targetEntityId: btn.dataset.targetEntity || "",
          targetRecordId: btn.dataset.targetRecord || "",
          preferTab: btn.dataset.preferTab === "true",
        };
      }
      openChatRoom(spec);
    });
  });

  root.querySelectorAll("[data-one-click-invite]").forEach((btn) => {
    if (!claimWire(btn)) return;
    btn.addEventListener("click", () => {
      let spec = {};
      const raw = btn.dataset.oneClickInvite || "";
      if (raw.startsWith("{")) {
        try { spec = JSON.parse(raw); } catch { spec = {}; }
      } else if (raw) {
        spec = { recipientAlias: raw };
      }
      oneClickInvite(spec, btn);
    });
  });

  root.querySelectorAll("[data-launch-pack-space]").forEach((btn) => {
    if (!claimWire(btn)) return;
    btn.addEventListener("click", async () => {
      const packId = btn.dataset.launchPackSpace || "friends";
      btn.disabled = true;
      try {
        await launchQuickPackSpace(packId);
      } finally {
        btn.disabled = false;
      }
    });
  });

  root.querySelectorAll("[data-direct-intent]").forEach((btn) => {
    if (!claimWire(btn)) return;
    btn.addEventListener("click", async () => {
      const intentId = btn.dataset.directIntent;
      if (!intentId) return;
      let payload = {};
      if (btn.dataset.directPayload) {
        try { payload = JSON.parse(btn.dataset.directPayload); } catch { payload = {}; }
      }
      if (!payload.effectiveDate && state.schema?.intents?.[intentId]?.supportsEffectiveDate) {
        payload.effectiveDate = todayIso();
      }
      btn.disabled = true;
      try {
        await dispatchIntent(intentId, payload);
        if (btn.dataset.directToast) toast(btn.dataset.directToast, "success");
      } catch (err) {
        toast(err.message, "error");
        btn.disabled = false;
      }
    });
  });

  root.querySelectorAll("[data-intent]").forEach((btn) => {
    if (!claimWire(btn)) return;
    btn.addEventListener("click", () => {
      let prefill = {};
      if (btn.dataset.prefill) {
        try { prefill = JSON.parse(btn.dataset.prefill); } catch { prefill = {}; }
      }
      openIntentDialog(btn.dataset.intent, prefill);
    });
  });

  root.querySelectorAll("[data-comment-entity]").forEach((btn) => {
    if (!claimWire(btn)) return;
    btn.addEventListener("click", () =>
      openCommentsDialog(btn.dataset.commentEntity, btn.dataset.commentRecord),
    );
  });
  root.querySelectorAll("[data-inspect-entity]").forEach((btn) => {
    if (!claimWire(btn)) return;
    btn.addEventListener("click", () => {
      openRecordDrawer(btn.dataset.inspectEntity, btn.dataset.inspectRecord, btn.dataset.inspectTab || "details");
    });
  });
  root.querySelectorAll("[data-sort-field]").forEach((btn) => {
    if (!claimWire(btn)) return;
    btn.addEventListener("click", () => {
      const eid = btn.dataset.sortEntity;
      const field = btn.dataset.sortField;
      if (!eid || !field) return;
      const prev = state.entitySort?.[eid];
      state.entitySort[eid] =
        prev && prev.field === field
          ? { field, dir: prev.dir === "asc" ? "desc" : "asc" }
          : { field, dir: "asc" };
      renderView();
    });
  });

  root.querySelectorAll("[data-install-app]").forEach((btn) => {
    if (!claimWire(btn)) return;
    btn.addEventListener("click", async () => {
      const appId = btn.dataset.installApp;
      btn.disabled = true;
      try {
        await dispatchIntent("kernel.installApp", { appId, autoInstallDeps: true });
      } catch (err) {
        toast(err.message);
        btn.disabled = false;
      }
    });
  });
  root.querySelectorAll("[data-uninstall-app]").forEach((btn) => {
    if (!claimWire(btn)) return;
    btn.addEventListener("click", async () => {
      const appId = btn.dataset.uninstallApp;
      const deps = btn.dataset.uninstallDependents
        ? btn.dataset.uninstallDependents.split(",").filter(Boolean)
        : [];
      const cascade = deps.length > 0;
      if (cascade) {
        const ok = confirm(
          `Uninstalling "${appId}" will also uninstall dependent app(s): ${deps.join(", ")}.\n\nHistorical events stay preserved in the log. Continue?`,
        );
        if (!ok) return;
      }
      btn.disabled = true;
      try {
        await dispatchIntent("kernel.uninstallApp", { appId, cascade });
      } catch (err) {
        toast(err.message);
        btn.disabled = false;
      }
    });
  });

  const applyPackResult = (json, labelFallback, packId = "") => {
    const wasEmpty = (state.installedAppIds?.length ?? 0) === 0;
    if (json.state) {
      state.catalog = json.state.catalog || state.catalog;
      if (json.state.packs) state.packs = json.state.packs;
      state.installedAppIds = json.state.installedAppIds || [];
      state.events = json.state.events || [];
      state.chain = json.state.chain;
      state.liveDrafts = json.state.liveDrafts || {};
      applyPrimaryCellSnapshot(json.state.schema, json.state.projection);
      const notes = Object.values(state.projection?.entities?.["collab.note"] || {});
      if (!state.activeNoteId && notes.length > 0) state.activeNoteId = notes[0].id;
      if (wasEmpty && (state.schema?.apps?.length ?? 0) > 0) {
        state.activeView = "overview";
      }
      applyCellUiConfig();
      const preferredShell = PACK_DEFAULT_SHELL[packId || json.pack?.id || ""];
      if (preferredShell) {
        state.shellOverride = preferredShell;
        state.shellTabs[`${state.cellId}:${preferredShell}`] = "home";
        saveJsonStorage("sc_shell_tabs", state.shellTabs);
      }
      syncAppUiModules();
      ensureValidActiveView();
      updateChrome();
      renderView();
      maybeRedeemPendingInvite();
    }
    toast(
      json.installed?.length > 0 || json.seeded > 0
        ? `Activated ${json.pack?.label || labelFallback} (${json.installed?.length || 0} module(s), ${json.seeded || 0} live record(s)).`
        : `${json.pack?.label || labelFallback} is already active.`,
      "success",
    );
  };

  const seedToggleEl = root.querySelector("#launchpad-seed-toggle");
  if (seedToggleEl && claimWire(seedToggleEl)) {
    seedToggleEl.addEventListener("change", () => {
      state.launchpadSeedSample = Boolean(seedToggleEl.checked);
    });
  }

  const shouldSeedLaunchpad = () => {
    const toggle = root.querySelector("#launchpad-seed-toggle");
    return toggle ? Boolean(toggle.checked) : (state.launchpadSeedSample ?? state.cellId === "demo");
  };

  root.querySelectorAll("[data-install-demo-suite]").forEach((demoBtn) => {
    if (!claimWire(demoBtn)) return;
    demoBtn.addEventListener("click", async () => {
      demoBtn.disabled = true;
      try {
        const res = await cellFetch(`/api/cells/${encodeURIComponent(state.cellId)}/demo-suite`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ actor: { alias: state.alias }, includeSampleData: shouldSeedLaunchpad() }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Could not install demo suite.");
        applyPackResult(json, "Demo Suite");
      } catch (err) {
        toast(err.message);
        demoBtn.disabled = false;
      }
    });
  });
  root.querySelectorAll("[data-install-minimal-current]").forEach((minBtn) => {
    if (!claimWire(minBtn)) return;
    minBtn.addEventListener("click", async () => {
      minBtn.disabled = true;
      minBtn.textContent = "Starting…";
      try {
        for (const appId of ["core", "chat", "collab"]) {
          await dispatchIntent("kernel.installApp", { appId, autoInstallDeps: true });
        }
        if (shouldSeedLaunchpad()) {
          await cellFetch(`/api/cells/${encodeURIComponent(state.cellId)}/seed`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ actor: { alias: state.alias } }),
          });
        }
        await syncAppUiModules();
        updateChrome();
        renderView();
        toast("Activated Minimal Chat & Notes!", "success");
      } catch (err) {
        toast(err.message, "error");
        minBtn.disabled = false;
        minBtn.textContent = "Start Minimal (Chat + Notes)";
      }
    });
  });

  root.querySelectorAll("[data-install-pack]").forEach((packBtn) => {
    if (!claimWire(packBtn)) return;
    packBtn.addEventListener("click", async () => {
      const packId = packBtn.dataset.installPack;
      if (!packId) return;
      packBtn.disabled = true;
      try {
        const res = await cellFetch(`/api/cells/${encodeURIComponent(state.cellId)}/packs/${encodeURIComponent(packId)}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ actor: { alias: state.alias }, includeSampleData: shouldSeedLaunchpad() }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || `Could not install "${packId}" pack.`);
        applyPackResult(json, packId);
      } catch (err) {
        toast(err.message);
        packBtn.disabled = false;
      }
    });
  });
  root.querySelectorAll("[data-install-family-suite]").forEach((famBtn) => {
    if (!claimWire(famBtn)) return;
    famBtn.addEventListener("click", async () => {
      famBtn.disabled = true;
      try {
        const res = await cellFetch(`/api/cells/${encodeURIComponent(state.cellId)}/family-suite`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ actor: { alias: state.alias }, includeSampleData: shouldSeedLaunchpad() }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Could not install Family Suite.");
        applyPackResult(json, "Family Suite");
      } catch (err) {
        toast(err.message);
        famBtn.disabled = false;
      }
    });
  });

  const seedBtn = root.querySelector("#seed-demo-btn");
  if (seedBtn && claimWire(seedBtn)) {
    seedBtn.addEventListener("click", async () => {
      seedBtn.disabled = true;
      try {
        const res = await cellFetch(`/api/cells/${encodeURIComponent(state.cellId)}/seed`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ actor: { alias: state.alias } }),
        });
        const json = await res.json();
        toast(json.seeded > 0 ? "Loaded sample aliased data!" : "This space already has data.");
      } catch (err) {
        toast(err.message);
        seedBtn.disabled = false;
      }
    });
  }
  const replayBtn = root.querySelector("#replay-registers-btn");
  if (replayBtn && claimWire(replayBtn)) {
    replayBtn.addEventListener("click", async () => {
      const res = await cellFetch(`/api/cells/${encodeURIComponent(state.cellId)}/replay`, {
        method: "POST",
      });
      const json = await res.json();
      toast(
        json.chain?.valid
          ? `Totals recalculated — all ${json.replayedCount} changes verified.`
          : "Warning: history check found an issue.",
      );
    });
  }
}

let lastRenderedViewSignature = "";

function captureViewUiSnapshot(root) {
  const activeShell = getActiveShell();
  const shellSig = activeShell && !isSystemUtilityView(state.activeView) ? `${activeShell.id}:${getShellTab(activeShell.id)}` : "";
  const sig = `${state.cellId}::${state.activeView}::${shellSig}::${state.splitView || ""}::${state.workspaceMode}`;
  const sameSurface = sig === lastRenderedViewSignature;
  lastRenderedViewSignature = sig;
  if (!sameSurface || !root) return null;

  const openDetailsSummaries = new Set();
  root.querySelectorAll("details[open] > summary").forEach((s) => {
    const key = s.textContent?.trim();
    if (key) openDetailsSummaries.add(key);
  });

  const scrollPositions = new Map();
  root.querySelectorAll(".table-wrapper, .spatial-split-body, .mcp-output-box").forEach((el, idx) => {
    if (el.scrollTop > 0 || el.scrollLeft > 0) {
      const key = el.id || `${el.className}#${idx}`;
      scrollPositions.set(key, { top: el.scrollTop, left: el.scrollLeft });
    }
  });

  let focusedKey = "";
  let selStart = null;
  let selEnd = null;
  const activeEl = document.activeElement;
  if (activeEl && root.contains(activeEl) && activeEl.matches?.("input, textarea, select")) {
    const parentFormId = activeEl.closest("form")?.id || "";
    focusedKey = activeEl.id ? `#${activeEl.id}` : activeEl.name ? `${parentFormId}[name=${activeEl.name}]` : "";
    if (typeof activeEl.selectionStart === "number") {
      selStart = activeEl.selectionStart;
      selEnd = activeEl.selectionEnd;
    }
  }

  const dirtyInputs = new Map();
  root.querySelectorAll("input, textarea").forEach((inp) => {
    if (inp.type === "hidden" || inp.type === "checkbox" || inp.type === "radio" || inp.type === "range") return;
    if (inp.dataset?.collabNote) return;
    if (!inp.value) return;
    const parentFormId = inp.closest("form")?.id || "";
    const key = inp.id ? `#${inp.id}` : inp.name ? `${parentFormId}[name=${inp.name}]` : "";
    if (key) dirtyInputs.set(key, inp.value);
  });

  return {
    winX: window.scrollX,
    winY: window.scrollY,
    openDetailsSummaries,
    scrollPositions,
    dirtyInputs,
    focusedKey,
    selStart,
    selEnd,
  };
}

function restoreViewUiSnapshot(root, snap) {
  if (!snap || !root) return;
  if (snap.openDetailsSummaries.size > 0) {
    root.querySelectorAll("details > summary").forEach((s) => {
      const key = s.textContent?.trim();
      if (key && snap.openDetailsSummaries.has(key)) {
        s.parentElement.open = true;
      }
    });
  }

  const resolveByKey = (key) => {
    if (!key) return null;
    if (key.startsWith("#")) return root.querySelector(`#${CSS.escape(key.slice(1))}`);
    const m = /^([^[]*)\[name=(.+)\]$/.exec(key);
    if (!m) return null;
    const scope = m[1] ? root.querySelector(`#${CSS.escape(m[1])}`) : root;
    return scope?.querySelector(`[name="${CSS.escape(m[2])}"]`) || null;
  };

  for (const [key, val] of snap.dirtyInputs.entries()) {
    const el = resolveByKey(key);
    if (el && !el.value) el.value = val;
  }

  if (snap.focusedKey) {
    const focusEl = resolveByKey(snap.focusedKey);
    if (focusEl) {
      focusEl.focus({ preventScroll: true });
      if (typeof snap.selStart === "number" && typeof focusEl.setSelectionRange === "function") {
        try { focusEl.setSelectionRange(snap.selStart, snap.selEnd ?? snap.selStart); } catch { /* ignore */ }
      }
    }
  }

  root.querySelectorAll(".table-wrapper, .spatial-split-body, .mcp-output-box").forEach((el, idx) => {
    const key = el.id || `${el.className}#${idx}`;
    const pos = snap.scrollPositions.get(key);
    if (pos) {
      el.scrollTop = pos.top;
      el.scrollLeft = pos.left;
    }
  });
  if (window.scrollY !== snap.winY || window.scrollX !== snap.winX) {
    window.scrollTo(snap.winX, snap.winY);
  }
}

function renderView() {
  const root = document.getElementById("view-root");
  if (state.pendingApproval && !state.projection) {
    root.innerHTML = renderWaitingRoom();
    document.getElementById("waiting-room-open-space-btn")?.addEventListener("click", () => {
      openWorkspaceDialog();
    });
    document.getElementById("waiting-room-retry-btn")?.addEventListener("click", () => {
      fetchInitialFallback();
      connectWebSocket();
    });
    return;
  }
  if (state.authError && !state.projection) {
    root.innerHTML = renderAuthGate();
    document.getElementById("auth-gate-open-space-btn")?.addEventListener("click", () => {
      openWorkspaceDialog();
    });
    const authForm = document.getElementById("auth-gate-form");
    if (authForm) {
      authForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const input = document.getElementById("auth-gate-token-input");
        const raw = input?.value?.trim() || "";
        if (!raw) return;
        const parsed = parseInviteOrTokenInput(raw);
        if (parsed.token) {
          setCellToken(parsed.token, parsed.cellId || state.cellId);
        }
        if (parsed.peer && isGuestAlias(state.alias)) {
          const normPeer = normalizeAlias(parsed.peer);
          state.alias = normPeer;
          try { localStorage.setItem("sc_user_alias", normPeer); } catch { /* ignore */ }
        }
        if (parsed.invite || parsed.peer || parsed.project) {
          state.pendingInvite = {
            inviteId: parsed.invite,
            peerAlias: parsed.peer ? normalizeAlias(parsed.peer) : "",
            projectId: parsed.project,
            roomKey: "",
            redeemed: false,
          };
        }
        if (parsed.cellId && parsed.cellId !== state.cellId) {
          switchWorkspace(parsed.cellId);
          return;
        }
        state.authError = null;
        fetchInitialFallback();
        connectWebSocket();
      });
    }
    return;
  }
  if (!state.schema || !state.projection) {
    root.innerHTML = renderLoadingSkeleton();
    return;
  }

  ensureValidActiveView();
  const uiSnap = captureViewUiSnapshot(root);

  // Apply app-owned Whole-UI Shell or surface canvas mode & signature accent
  const layoutBodyEl = document.getElementById("layout-body");
  const activeShell = getActiveShell();
  const inFullShell = Boolean(activeShell && !isSystemUtilityView(state.activeView));

  if (inFullShell && activeShell) {
    if (layoutBodyEl) {
      layoutBodyEl.dataset.activeApp = activeShell.appId;
      layoutBodyEl.dataset.activeShell = activeShell.id;
      layoutBodyEl.dataset.canvasMode = "full-shell";
      layoutBodyEl.classList.add("is-full-shell");
      layoutBodyEl.classList.remove("has-split-stage");
      const cellAccent = state.projection?.uiConfig?.accentColor;
      const dark =
        document.querySelector('meta[name="color-scheme"]')?.content === "dark" ||
        (document.querySelector('meta[name="color-scheme"]')?.content !== "light" &&
          matchMedia("(prefers-color-scheme: dark)").matches);
      const chosenAccent = cellAccent || (dark && activeShell.accentDark ? activeShell.accentDark : activeShell.accent);
      layoutBodyEl.style.setProperty("--app-accent", chosenAccent);
      if (!cellAccent && activeShell.accent) {
        document.documentElement.style.setProperty("--brand", chosenAccent);
        document.documentElement.style.setProperty("--brand-hover", darkenHex(activeShell.accent));
      }
    }
    const shellCtx = {
      shell: activeShell,
      tab: getShellTab(activeShell.id),
      requestedView: state.activeView !== "overview" ? state.activeView : "",
      inbox: getInboxSummary(),
      unclaimedEntities: getUnclaimedEntities(activeShell.claimedEntities),
    };
    root.innerHTML = String(activeShell.render(state, shellCtx) || "");
    if (activeShell.mount) {
      activeShell.mount(root, state, shellCtx);
    }
    wireUniversalSurfaceActions(root);
    for (const wrapperFn of viewWrapperRegistry.values()) {
      try {
        wrapperFn(root, {
          activeView: state.activeView,
          activeShell,
          shellTab: shellCtx.tab,
          workspaceMode: state.workspaceMode,
          inFullShell: true,
          state,
        });
      } catch { /* isolate middleware errors */ }
    }
    restoreViewUiSnapshot(root, uiSnap);
    if (state.activeInspector && isPopoverPanelOpen(recordDrawerEl)) {
      refreshRecordDrawer(true);
    }
    return;
  }

  let activeAppId = "";
  let activeCanvasMode = "standard";
  if (ENTITY_VIEW_RE.test(state.activeView)) {
    const eid = state.activeView.slice("entity:".length);
    const eDef = state.schema?.entities?.[eid];
    if (eDef) {
      activeAppId = eDef.appId || "";
      const surf = appSurfaceRegistry.get(activeAppId);
      if (surf?.canvasMode) activeCanvasMode = surf.canvasMode;
    }
  } else if (state.activeView === "overview") {
    activeCanvasMode = "inbox";
  }
  const hasSplit = Boolean(
    state.splitView &&
      state.workspaceMode === "standard" &&
      isValidView(state.splitView),
  );
  if (hasSplit) activeCanvasMode = "wide";

  if (layoutBodyEl) {
    layoutBodyEl.classList.remove("is-full-shell");
    delete layoutBodyEl.dataset.activeShell;
    if (activeAppId) layoutBodyEl.dataset.activeApp = activeAppId;
    else delete layoutBodyEl.dataset.activeApp;
    layoutBodyEl.dataset.canvasMode = activeCanvasMode;
    layoutBodyEl.classList.toggle("has-split-stage", hasSplit);
    const cellAccent = state.projection?.uiConfig?.accentColor;
    if (!cellAccent) {
      document.documentElement.style.removeProperty("--brand");
      document.documentElement.style.removeProperty("--brand-hover");
    }
    const surf = activeAppId ? appSurfaceRegistry.get(activeAppId) : null;
    if (!cellAccent && surf?.accent) {
      const dark = document.querySelector('meta[name="color-scheme"]')?.content === "dark" ||
        (document.querySelector('meta[name="color-scheme"]')?.content !== "light" &&
          matchMedia("(prefers-color-scheme: dark)").matches);
      layoutBodyEl.style.setProperty("--app-accent", dark && surf.accentDark ? surf.accentDark : surf.accent);
    } else {
      layoutBodyEl.style.removeProperty("--app-accent");
    }
  }

  const useAlternateMode =
    (state.schema?.apps?.length ?? 0) > 0 &&
    state.activeView !== "apps" &&
    state.activeView !== "cross-space" &&
    state.activeView !== "schema" &&
    state.activeView !== "events" &&
    (state.workspaceMode === "chat-first" || state.workspaceMode === "workbench");

  if (useAlternateMode && state.workspaceMode === "chat-first") {
    root.innerHTML = renderChatFirstWorkspace();
    wireChatFirstHandlers();
  } else if (useAlternateMode && state.workspaceMode === "workbench") {
    root.innerHTML = renderWorkbenchWorkspace();
    wireWorkbenchHandlers();
  } else if (hasSplit) {
    const splitPct = Math.max(25, Math.min(75, Number(state.workbenchSplit || 52)));
    root.innerHTML = `
      <div class="spatial-split-stage" id="spatial-split-stage" style="--split-primary:${splitPct}%">
        <section class="spatial-split-pane" aria-label="${escapeHtml(getViewTitle(state.activeView))}">
          <div class="spatial-split-pane-bar">
            <span class="spatial-split-pane-label"><span class="canvas-widget-dot"></span> ${escapeHtml(getViewTitle(state.activeView))}</span>
            <div class="row-actions-cell">
              <button type="button" class="widget-ctrl-btn" id="split-swap-panes-btn" title="Swap left and right surfaces">⇄ Swap</button>
              <button type="button" class="widget-ctrl-btn" id="split-focus-left-btn" title="Close split and keep ${escapeHtml(getViewTitle(state.activeView))}">Maximize ↗</button>
            </div>
          </div>
          <div class="spatial-split-body" id="split-pane-primary"></div>
        </section>
        <div class="split-resizer" id="spatial-split-resizer" role="separator" aria-orientation="vertical" aria-label="Resize split surfaces" aria-valuemin="25" aria-valuemax="75" aria-valuenow="${splitPct}" tabindex="0"></div>
        <section class="spatial-split-pane" aria-label="${escapeHtml(getViewTitle(state.splitView))}">
          <div class="spatial-split-pane-bar">
            <span class="spatial-split-pane-label"><span class="canvas-widget-dot" style="--widget-accent:var(--brand)"></span> ${escapeHtml(getViewTitle(state.splitView))}</span>
            <div class="row-actions-cell">
              <button type="button" class="widget-ctrl-btn" id="split-focus-right-btn" title="Focus ${escapeHtml(getViewTitle(state.splitView))} full width">Focus ↗</button>
              <button type="button" class="widget-ctrl-btn" id="split-close-right-btn" aria-label="Close split surface" title="Close split surface">✕</button>
            </div>
          </div>
          <div class="spatial-split-body" id="split-pane-secondary"></div>
        </section>
      </div>`;
    const primaryBody = document.getElementById("split-pane-primary");
    const secondaryBody = document.getElementById("split-pane-secondary");
    if (primaryBody) renderSingleSurfaceInto(primaryBody, state.activeView);
    if (secondaryBody) renderSingleSurfaceInto(secondaryBody, state.splitView);
    wireSplitResizer(document.getElementById("spatial-split-resizer"), document.getElementById("spatial-split-stage"));
    document.getElementById("split-swap-panes-btn")?.addEventListener("click", () => {
      const nextPrimary = state.splitView;
      state.splitView = state.activeView;
      state.activeView = nextPrimary;
      syncUrlViewAndSplit(true);
      updateChrome();
      renderView();
    });
    document.getElementById("split-focus-left-btn")?.addEventListener("click", () => {
      state.splitView = null;
      syncUrlViewAndSplit(true);
      updateChrome();
      renderView();
    });
    document.getElementById("split-focus-right-btn")?.addEventListener("click", () => {
      const target = state.splitView;
      state.splitView = null;
      navigateTo(target);
    });
    document.getElementById("split-close-right-btn")?.addEventListener("click", () => {
      state.splitView = null;
      syncUrlViewAndSplit(true);
      updateChrome();
      renderView();
    });
  } else {
    renderSingleSurfaceInto(root, state.activeView);
  }

  wireUniversalSurfaceActions(root);
  restoreViewUiSnapshot(root, uiSnap);

  if (state.activeInspector && isPopoverPanelOpen(recordDrawerEl)) {
    refreshRecordDrawer(true);
  }
}

function wireTableSearch(scopeEl = document) {
  const input = scopeEl.querySelector("#table-search-input") || document.getElementById("table-search-input");
  if (!input) return;
  input.value = state.searchQuery;
  const applyFilter = () => {
    const q = input.value.trim().toLowerCase();
    state.searchQuery = q;
    let shown = 0;

    const tbody = scopeEl.querySelector(".table-wrapper tbody");
    if (tbody) {
      for (const row of tbody.querySelectorAll("tr")) {
        const match = !q || row.textContent.toLowerCase().includes(q);
        row.hidden = !match;
        if (match) shown += 1;
      }
    }

    const cardsGrid = scopeEl.querySelector(".entity-cards-grid");
    if (cardsGrid) {
      for (const card of cardsGrid.querySelectorAll(".entity-card")) {
        const match = !q || card.textContent.toLowerCase().includes(q);
        card.hidden = !match;
        if (match) shown += 1;
      }
    }

    const board = scopeEl.querySelector(".entity-board");
    if (board) {
      for (const col of board.querySelectorAll(".board-column")) {
        let colShown = 0;
        for (const card of col.querySelectorAll(".entity-card")) {
          const match = !q || card.textContent.toLowerCase().includes(q);
          card.hidden = !match;
          if (match) {
            colShown += 1;
            shown += 1;
          }
        }
        const badge = col.querySelector(".board-column-header .badge");
        if (badge) badge.textContent = String(colShown);
      }
    }

    const status = scopeEl.querySelector("#search-count-label") || document.getElementById("search-count-label");
    if (status) status.textContent = q ? `${shown} match${shown === 1 ? "" : "es"}` : "";
  };
  input.addEventListener("input", applyFilter);
  if (state.searchQuery) applyFilter();
}

// ---------- Inbox Triage & Prioritized Cross-Entity To-Do Engine ----------
function getDismissedInboxKeys(cellId = state.cellId) {
  try {
    const raw = JSON.parse(sessionStorage.getItem(`sc_inbox_done_${cellId}`) || "[]");
    return new Set(Array.isArray(raw) ? raw.map(String) : []);
  } catch {
    return new Set();
  }
}

function saveDismissedInboxKeys(set, cellId = state.cellId) {
  try {
    sessionStorage.setItem(`sc_inbox_done_${cellId}`, JSON.stringify(Array.from(set)));
  } catch { /* ignore storage restrictions */ }
}

function toggleInboxDismissed(key, cellId = state.cellId) {
  const set = getDismissedInboxKeys(cellId);
  if (set.has(key)) set.delete(key);
  else set.add(key);
  saveDismissedInboxKeys(set, cellId);
  return set.has(key);
}

function clearDismissedInbox(cellId = state.cellId) {
  try {
    sessionStorage.removeItem(`sc_inbox_done_${cellId}`);
  } catch { /* ignore */ }
}

function buildInboxItems() {
  if (!state.schema || !state.projection) return [];
  const items = [];
  const entities = state.projection.entities || {};
  const registers = state.projection.registers || {};
  const schemaEntities = state.schema.entities || {};
  const intents = state.schema.intents || {};
  const today = todayIso();

  const push = (item) => {
    const nextItem = {
      entityId: "system",
      entityLabel: "Workspace",
      meta: "",
      secondaryNav: null,
      commentTarget: null,
      openNoteId: null,
      primaryAction: null,
      ...item,
    };
    if (getActiveMountedWorkspaces().length > 0 && item.entityId !== "apps" && item.entityId !== "schema" && item.entityId !== "events") {
      const sh = parseShardedId(String(item.recordId || ""));
      const origin = sh?.cellId || state.cellId;
      const prefix = `@${origin}`;
      if (!String(nextItem.meta || "").includes(prefix)) {
        nextItem.meta = nextItem.meta ? `${prefix} · ${nextItem.meta}` : prefix;
      }
    }
    items.push(nextItem);
  };

  // --- URGENT (score 90-100) ---
  if (state.chain?.valid === false) {
    push({
      id: "sys:chain-broken",
      key: `sys:chain-broken:${state.chain.brokenAtSeq ?? "x"}`,
      priority: "urgent",
      score: 100,
      entityId: "events",
      entityLabel: "Security",
      title: "History integrity check flagged an issue",
      reason: state.chain.reason || `Check event #${state.chain.brokenAtSeq ?? "?"}.`,
      meta: "SHA-256 log verification",
      primaryAction: { label: "Inspect History", nav: "events" },
    });
  }

  const violations = state.projection.sandboxViolations || [];
  if (violations.length > 0) {
    push({
      id: "sys:sandbox",
      key: `sys:sandbox:${violations.length}`,
      priority: "urgent",
      score: 98,
      entityId: "schema",
      entityLabel: "Sandbox",
      title: `${violations.length} blocked app permission violation${violations.length === 1 ? "" : "s"}`,
      reason: violations[violations.length - 1].reason || "An app tried an unpermitted mutation.",
      meta: "Studio & Builders",
      primaryAction: { label: "Review Sandbox", nav: "schema", builderTab: "sandbox" },
    });
  }

  const pendingInboundEnvelopes = (state.envelopes || []).filter(
    (env) => env.direction === "inbound" && env.status === "pending",
  );
  for (const env of pendingInboundEnvelopes.slice(0, 6)) {
    push({
      id: `env:${env.id}`,
      key: `env:${env.id}:${env.status}`,
      priority: "todo",
      score: 88,
      entityId: "core.contact",
      entityLabel: "Envelope",
      title: `Inbound ${env.kind} from ${env.fromAlias} (@${env.fromCell})`,
      reason: env.summary,
      meta: env.verifiedSignature ? "🛡 ECDSA P-256 verified" : "Cross-space envelope",
      primaryAction: {
        label: "Review Envelope",
        switchShell: "people",
        switchTab: "envelopes",
      },
    });
  }

  // Surface direct @mentions of the current user's @handle (or prior handles) in Inbox
  const selfCanonForInbox = normalizeAlias(state.alias, "");
  if (selfCanonForInbox && !IGNORED_SYSTEM_HANDLES.has(selfCanonForInbox)) {
    const selfContact = findContactByHandle(selfCanonForInbox);
    const myHandleSet = new Set([
      selfCanonForInbox,
      ...String(selfContact?.data?.previousAliases || "")
        .split(",")
        .map((p) => normalizeAlias(p, ""))
        .filter(Boolean),
    ]);
    const recentMsgs = Object.values(entities["chat.message"] || {})
      .filter((m) => {
        const author = normalizeAlias(m.data?.authorAlias || m.createdBy || "", "");
        if (myHandleSet.has(author)) return false;
        const body = String(m.data?.body || "");
        if (!body.includes("@") || body.startsWith("enc:v1:")) return false;
        INLINE_MENTION_RE.lastIndex = 0;
        let hit = false;
        let mm;
        while ((mm = INLINE_MENTION_RE.exec(body)) !== null) {
          if (myHandleSet.has(normalizeAlias(mm[2], ""))) {
            hit = true;
            break;
          }
        }
        return hit;
      })
      .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")))
      .slice(0, 4);

    for (const m of recentMsgs) {
      const roomLabel = String(m.data?.roomLabel || m.data?.roomKey || "#general");
      push({
        id: `mention:${m.id}`,
        key: `mention:${m.id}`,
        priority: "todo",
        score: 84,
        entityId: "chat.channel",
        entityLabel: "Mention",
        title: `${m.data?.authorAlias || "@peer"} mentioned you in ${roomLabel}`,
        reason: String(m.data?.body || "").slice(0, 140),
        meta: (m.createdAt || "").slice(0, 10),
        primaryAction: {
          label: "Open Chat",
          nav: "entity:chat.channel",
        },
      });
    }
  }

  for (const providerFn of inboxProviderRegistry.values()) {
    try { providerFn(state, push); } catch { /* isolate provider errors */ }
  }

  // Generic conditional rowActionIntents for any custom/future entity (skipping records already surfaced by an app provider)
  const surfacedRecords = new Set(
    items.filter((it) => it.entityId && it.recordId).map((it) => `${it.entityId}:${it.recordId}`),
  );
  const existingItemKeys = new Set(items.map((it) => `${it.entityId}:${it.title}`));
  for (const def of Object.values(schemaEntities)) {
    if (def.navHidden) continue;
    const rowActions = (def.rowActionIntents || []).filter((spec) => spec.whenField && intents[spec.intentId]);
    if (rowActions.length === 0) continue;
    for (const rec of Object.values(entities[def.id] || {})) {
      if (surfacedRecords.has(`${def.id}:${rec.id}`)) continue;
      for (const spec of rowActions) {
        if (String(rec.data?.[spec.whenField] ?? "") === String(spec.whenValue ?? "")) {
          const actionIntent = intents[spec.intentId];
          const label = String(rec.data?.[def.titleField || "alias"] ?? rec.id);
          const title = `${actionIntent.label}: ${label}`;
          if (existingItemKeys.has(`${def.id}:${title}`)) continue;
          push({
            id: `rowact:${def.id}:${rec.id}:${spec.intentId}`,
            key: `rowact:${def.id}:${rec.id}:${spec.intentId}:${String(rec.data?.[spec.whenField] ?? "")}`,
            priority: "todo",
            score: 64,
            entityId: def.id,
            recordId: rec.id,
            entityLabel: def.pluralLabel,
            title,
            reason: `${def.label} status is "${spec.whenValue}".`,
            meta: rec.createdAt?.slice(0, 10) || "",
            primaryAction: { label: actionIntent.label, intentId: actionIntent.id, prefill: { [spec.refField]: rec.id } },
            secondaryNav: `entity:${def.id}`,
          });
        }
      }
    }
  }

  // --- REVIEW / FOLLOW-UP (score 30-59) ---
  // Active discussion threads across ALL entities
  for (const def of Object.values(schemaEntities)) {
    for (const rec of Object.values(entities[def.id] || {})) {
      if ((rec.comments?.length || 0) > 0) {
        const lastComment = rec.comments[rec.comments.length - 1];
        const titleLabel = String(rec.data?.[def.titleField || "alias"] ?? rec.id);
        push({
          id: `comments:${def.id}:${rec.id}`,
          key: `comments:${def.id}:${rec.id}:${rec.comments.length}`,
          priority: "review",
          score: 48,
          entityId: def.id,
          recordId: rec.id,
          entityLabel: def.pluralLabel,
          title: `Thread on ${titleLabel}`,
          reason: `${lastComment.authorAlias}: "${String(lastComment.body || "").slice(0, 72)}"`,
          meta: `${rec.comments.length} comment${rec.comments.length === 1 ? "" : "s"}`,
          commentTarget: { entityId: def.id, recordId: rec.id },
          primaryAction: { label: `Open (${rec.comments.length})`, commentEntity: def.id, commentRecord: rec.id },
          secondaryNav: `entity:${def.id}`,
        });
      }
    }
  }

  // Onboarding nudges for empty installed entities (cap to 2 so Inbox stays focused)
  let emptyNudges = 0;
  for (const def of Object.values(schemaEntities)) {
    if (def.navHidden || emptyNudges >= 2) continue;
    const count = Object.keys(entities[def.id] || {}).length;
    const createIntent = def.createIntentId ? intents[def.createIntentId] : null;
    if (count === 0 && createIntent) {
      emptyNudges += 1;
      push({
        id: `setup:${def.id}`,
        key: `setup:${def.id}:0`,
        priority: "review",
        score: 30,
        entityId: def.id,
        entityLabel: def.pluralLabel,
        title: `Add your first ${def.label.toLowerCase()}`,
        reason: def.description,
        meta: "",
        primaryAction: { label: createIntent.label, intentId: createIntent.id },
        secondaryNav: `entity:${def.id}`,
      });
    }
  }

  // Contextual app installation suggestions (no persistent sidebar nav clutter)
  const installedIds = new Set(state.installedAppIds || []);
  const uninstalled = (state.catalog || []).filter((a) => !installedIds.has(a.id));
  const readySuggestions = uninstalled.filter((a) =>
    (a.dependencies || []).every((depId) => installedIds.has(depId)),
  );
  const suggestedApps = (readySuggestions.length > 0 ? readySuggestions : uninstalled).slice(0, 2);
  for (const app of suggestedApps) {
    push({
      id: `suggest:app:${app.id}`,
      key: `suggest:app:${app.id}:${app.version}`,
      priority: "review",
      score: 25,
      entityId: "apps",
      entityLabel: "Suggestion",
      title: `Add ${app.label}`,
      reason: app.description,
      meta: "",
      primaryAction: { label: `+ Add ${app.label}`, installAppId: app.id },
      secondaryNav: "apps",
    });
  }

  return items.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.title.localeCompare(b.title);
  });
}

function computeDirectActionPayload(act) {
  if (!act) return null;
  if (act.directPayload && act.intentId) return act.directPayload;
  if (!act.intentId) return null;
  const pre = act.prefill || {};
  const today = todayIso();
  if (act.intentId === "invoicing.recordPayment" && pre.customerId && Number(pre.amount) > 0) {
    return { customerId: pre.customerId, amount: Number(pre.amount), method: pre.method || "bank", effectiveDate: today };
  }
  if (act.intentId === "friends.returnItem" && pre.loanId) {
    return { loanId: pre.loanId, effectiveDate: today };
  }
  if (act.intentId === "friends.settleTab" && pre.tabId) {
    return { tabId: pre.tabId, effectiveDate: today };
  }
  if (act.intentId === "barter.settleSwap" && pre.swapId) {
    return { swapId: pre.swapId, outcome: pre.outcome || "completed", markListingFulfilled: "keep-open", effectiveDate: today };
  }
  if (act.intentId === "trade.settleExchange" && pre.exchangeId) {
    return { exchangeId: pre.exchangeId, outcome: pre.outcome || "completed", markListingFulfilled: "keep-open", effectiveDate: today };
  }
  if (act.intentId === "tribal.closeProposal" && pre.proposalRef) {
    return { proposalRef: pre.proposalRef, effectiveDate: today };
  }
  if (act.intentId === "business.payExpense" && pre.expenseRef) {
    return { expenseRef: pre.expenseRef, method: pre.method || "bank", effectiveDate: today };
  }
  if (act.intentId === "inventory.receiveGoods" && pre.productId) {
    const prod = state.projection?.entities?.["inventory.product"]?.[pre.productId];
    const unitCost = Number(pre.unitCost ?? prod?.data?.listPrice ?? 25);
    return { productId: pre.productId, warehouse: pre.warehouse || "Main", quantity: Number(pre.quantity || 10), unitCost, effectiveDate: today };
  }
  return null;
}

function renderInboxRowHtml(item, isDone, grouped = false) {
  const priBadge = grouped
    ? ""
    : item.priority === "urgent"
      ? `<span class="badge badge-danger">Urgent</span>`
      : item.priority === "todo"
        ? `<span class="badge badge-warn">To Do</span>`
        : "";

  let primaryBtnHtml = "";
  const act = item.primaryAction;
  if (act) {
    const directPayload = !isDone ? computeDirectActionPayload(act) : null;
    if (directPayload && act.intentId) {
      const quickLabel =
        act.intentId === "inventory.receiveGoods"
          ? `Restock +${directPayload.quantity}`
          : act.intentId === "invoicing.recordPayment"
            ? `Collect ${formatCurrency(directPayload.amount)}`
            : act.label;
      primaryBtnHtml = `<button type="button" class="btn ${item.priority === "urgent" ? "btn-primary" : "btn-secondary"} btn-sm" data-direct-intent="${escapeHtml(act.intentId)}" data-direct-payload="${escapeHtml(JSON.stringify(directPayload))}">${escapeHtml(quickLabel)}</button>`;
    } else if (act.intentId) {
      const prefillAttr = act.prefill ? ` data-prefill="${escapeHtml(JSON.stringify(act.prefill))}"` : "";
      primaryBtnHtml = `<button type="button" class="btn ${item.priority === "urgent" && !isDone ? "btn-primary" : "btn-secondary"} btn-sm" data-intent="${escapeHtml(act.intentId)}"${prefillAttr}>${escapeHtml(act.label)}</button>`;
    } else if (act.commentEntity && act.commentRecord) {
      primaryBtnHtml = `<button type="button" class="btn btn-secondary btn-sm" data-comment-entity="${escapeHtml(act.commentEntity)}" data-comment-record="${escapeHtml(act.commentRecord)}">${escapeHtml(act.label)}</button>`;
    } else if (act.openNoteId) {
      primaryBtnHtml = `<button type="button" class="btn btn-primary btn-sm" data-open-note="${escapeHtml(act.openNoteId)}">${escapeHtml(act.label)}</button>`;
    } else if (act.installAppId) {
      primaryBtnHtml = `<button type="button" class="btn btn-secondary btn-sm" data-install-app="${escapeHtml(act.installAppId)}">${escapeHtml(act.label)}</button>`;
    } else if (act.switchShell) {
      primaryBtnHtml = `<button type="button" class="btn btn-primary btn-sm" data-switch-shell="${escapeHtml(act.switchShell)}" data-switch-tab="${escapeHtml(act.switchTab || "home")}">${escapeHtml(act.label)}</button>`;
    } else if (act.nav) {
      const tabAttr = act.builderTab ? ` data-builder-jump="${escapeHtml(act.builderTab)}"` : "";
      primaryBtnHtml = `<button type="button" class="btn btn-secondary btn-sm" data-nav="${escapeHtml(act.nav)}"${tabAttr}>${escapeHtml(act.label)}</button>`;
    }
  }

  const showAllAppsLink = item.secondaryNav === "apps";
  const secondaryHtml = showAllAppsLink
    ? `<button type="button" class="link-btn inbox-view-link" data-nav="apps">All apps</button>`
    : "";

  const checkDirectPayload = !isDone && item.checkDirectAction && act?.intentId ? computeDirectActionPayload(act) : null;

  return `
    <div class="inbox-row priority-${escapeHtml(item.priority)}${isDone ? " is-done" : ""}" data-inbox-row>
      <button
        type="button"
        class="inbox-check-btn"
        ${checkDirectPayload ? `data-direct-intent="${escapeHtml(act.intentId)}" data-direct-payload="${escapeHtml(JSON.stringify(checkDirectPayload))}" data-direct-toast="${escapeHtml(item.checkDirectToast || "Completed.")}"` : `data-inbox-toggle-key="${escapeHtml(item.key)}"`}
        aria-label="${escapeHtml(isDone ? `Restore ${item.title}` : `Mark ${item.title} done`)}"
        title="${isDone ? "Restore" : checkDirectPayload ? "Complete (E)" : "Dismiss (E)"}"
      >${isDone ? uiIcon("restore") : uiIcon("check")}</button>
      <div class="inbox-row-main">
        <div class="inbox-row-top">
          ${priBadge}
          <span class="badge">${escapeHtml(item.entityLabel)}</span>
          ${
            item.recordId && item.entityId && state.schema?.entities?.[item.entityId]
              ? `<button type="button" class="inbox-title-btn" data-inspect-entity="${escapeHtml(item.entityId)}" data-inspect-record="${escapeHtml(item.recordId)}">${escapeHtml(item.title)}</button>`
              : `<span class="inbox-row-title">${escapeHtml(item.title)}</span>`
          }
        </div>
        <p class="inbox-row-reason">${escapeHtml(item.reason)}${item.meta ? ` <span class="activity-meta">· ${escapeHtml(item.meta)}</span>` : ""}</p>
      </div>
      <div class="inbox-row-actions">
        ${secondaryHtml}
        ${primaryBtnHtml}
      </div>
    </div>
  `;
}

function renderOverview() {
  const schemaEntities = Object.values(state.schema.entities || {});
  const registers = state.projection.registers || {};
  const hasDomainEvents = state.events.some((e) => e.appId !== "kernel");
  const installedSet = new Set(state.installedAppIds || []);
  const hasSeedableInstalled = state.catalog.some((a) => installedSet.has(a.id) && a.hasSeedData);

  const allItems = buildInboxItems();
  const dismissedSet = getDismissedInboxKeys();
  const activeItems = allItems.filter((it) => !dismissedSet.has(it.key));
  const doneItems = allItems.filter((it) => dismissedSet.has(it.key));

  const urgentCount = activeItems.filter((it) => it.priority === "urgent").length;
  const todoCount = activeItems.filter((it) => it.priority === "todo").length;
  const reviewCount = activeItems.filter((it) => it.priority === "review").length;

  const filter = state.inboxFilter || "all";
  const entityFilter = state.inboxEntity || "all";
  const mineOnly = Boolean(state.inboxMineOnly);
  const myAlias = String(state.alias || "").toLowerCase();
  const query = (state.inboxQuery || "").trim().toLowerCase();
  const hasMineItems = Boolean(
    myAlias && activeItems.some((it) => `${it.title} ${it.reason} ${it.meta}`.toLowerCase().includes(myAlias)),
  );

  const sourceList = filter === "done" ? doneItems : activeItems;
  const visibleItems = sourceList.filter((it) => {
    if (filter !== "all" && filter !== "done" && it.priority !== filter) return false;
    if (entityFilter !== "all" && it.entityId !== entityFilter) return false;
    if (mineOnly && myAlias) {
      if (!`${it.title} ${it.reason} ${it.meta}`.toLowerCase().includes(myAlias)) return false;
    }
    if (query) {
      return `${it.title} ${it.reason} ${it.entityLabel} ${it.meta}`.toLowerCase().includes(query);
    }
    return true;
  });

  // Only show meaningful non-zero summary pills (max 3, zero clutter)
  const summaryPills = [];
  if (registers["invoicing.arLedger"]) {
    const owed = registers["invoicing.arLedger"].reduce((s, r) => s + Number(r.values.balanceDue || 0), 0);
    if (owed > 0) summaryPills.push(`<button type="button" class="pulse-chip" data-nav="entity:invoicing.invoice">Owed <strong>${escapeHtml(formatCurrency(owed))}</strong></button>`);
  }
  if (registers["inventory.stockLedger"]) {
    const lowCount = registers["inventory.stockLedger"].filter((r) => Number(r.values.onHand ?? 0) <= 5).length;
    if (lowCount > 0) summaryPills.push(`<button type="button" class="pulse-chip" data-nav="entity:inventory.product">Low stock <strong>${lowCount}</strong></button>`);
  }
  if (registers["friends.loanLedger"]) {
    const outCount = registers["friends.loanLedger"].reduce((s, r) => s + Number(r.values.borrowedOut || 0), 0);
    if (outCount > 0) summaryPills.push(`<button type="button" class="pulse-chip" data-nav="entity:friends.circle">Gear out <strong>${escapeHtml(formatNumber(outCount))}</strong></button>`);
  }
  if (registers["tribal.governanceLedger"]) {
    const openProps = registers["tribal.governanceLedger"].filter((r) => r.values.outcome === "Open").length;
    if (openProps > 0) summaryPills.push(`<button type="button" class="pulse-chip" data-nav="entity:tribal.proposal">Open proposals <strong>${openProps}</strong></button>`);
  }
  if (registers["business.cashflowLedger"] && summaryPills.length < 3) {
    const net = registers["business.cashflowLedger"].reduce((s, r) => s + Number(r.values.netCashflow || 0), 0);
    if (net !== 0) summaryPills.push(`<button type="button" class="pulse-chip" data-nav="registers">Net <strong>${escapeHtml(formatCurrency(net))}</strong></button>`);
  }
  if (state.projection.entities?.["devices.endpoint"] && summaryPills.length < 3) {
    const pendingDev = Object.values(state.projection.entities["devices.endpoint"]).filter((d) => d.data?.trustStatus === "pending").length;
    if (pendingDev > 0) summaryPills.push(`<button type="button" class="pulse-chip" data-nav="entity:devices.endpoint">Pending devices <strong>${pendingDev}</strong></button>`);
  }
  if (registers["trade.clearingLedger"] && summaryPills.length < 3) {
    const activeTrades = Object.values(state.projection.entities?.["trade.exchange"] || {}).filter((e) => ["proposed", "accepted", "disputed"].includes(e.data?.status)).length;
    if (activeTrades > 0) summaryPills.push(`<button type="button" class="pulse-chip" data-nav="entity:trade.listing">Active trades <strong>${activeTrades}</strong></button>`);
  }
  if (registers["projects.deploymentLedger"] && summaryPills.length < 3) {
    const depTotal = registers["projects.deploymentLedger"].reduce((s, r) => s + Number(r.values.totalDeployments || 0), 0);
    if (depTotal > 0) summaryPills.push(`<button type="button" class="pulse-chip" data-nav="entity:projects.deployment">Deploys <strong>${escapeHtml(formatNumber(depTotal))}</strong></button>`);
  }

  const entityOptionsMap = new Map();
  for (const it of allItems) {
    if (it.entityId && it.entityId !== "system" && !entityOptionsMap.has(it.entityId)) {
      const schemaLabel = schemaEntities.find((e) => e.id === it.entityId)?.pluralLabel;
      entityOptionsMap.set(it.entityId, schemaLabel || it.entityLabel);
    }
  }

  let bodyHtml = "";
  if (visibleItems.length === 0) {
    if (filter === "done") {
      bodyHtml = renderEmptyState({
        icon: "✓",
        title: "No dismissed items",
        actionHtml: `<button type="button" class="btn btn-secondary btn-sm" data-inbox-filter="all">Back to Inbox</button>`,
      });
    } else if (entityFilter !== "all" || query || filter !== "all" || mineOnly) {
      bodyHtml = renderEmptyState({
        icon: "⌕",
        title: "Nothing matches this filter",
        actionHtml: `<button type="button" class="btn btn-secondary btn-sm" id="inbox-clear-filters-btn">Show all</button>`,
      });
    } else {
      bodyHtml = renderEmptyState({
        icon: "✓",
        title: "All caught up",
        desc: `Nothing needs attention in @${state.cellId} right now.`,
      });
    }
  } else if (filter === "all" && !query) {
    const urgentGroup = visibleItems.filter((it) => it.priority === "urgent");
    const todoGroup = visibleItems.filter((it) => it.priority === "todo");
    const reviewGroup = visibleItems.filter((it) => it.priority === "review");
    const renderSection = (label, list) =>
      list.length === 0
        ? ""
        : `<section class="inbox-section">
            <div class="inbox-section-label"><span>${escapeHtml(label)}</span> <span class="badge">${list.length}</span></div>
            <div class="inbox-list">${list.map((it) => renderInboxRowHtml(it, false, true)).join("")}</div>
          </section>`;
    bodyHtml = [
      renderSection("Needs Attention", urgentGroup),
      renderSection("To Do", todoGroup),
      renderSection("Updates & Suggestions", reviewGroup),
    ]
      .filter(Boolean)
      .join("");
  } else {
    bodyHtml = `<div class="inbox-list">${visibleItems.map((it) => renderInboxRowHtml(it, filter === "done", false)).join("")}</div>`;
  }

  const dueOffset = Number(state.omnibarDueOffset ?? 0);
  const actionTotal = urgentCount + todoCount;
  const statusText =
    urgentCount > 0
      ? `${urgentCount} urgent${todoCount > 0 ? ` · ${todoCount} to do` : ""}`
      : todoCount > 0
        ? `${todoCount} to do`
        : "All clear";

  const crossSummary = collectCrossSpaceSummary();
  const crossSpaceStripHtml =
    crossSummary.activeMounts.length > 0 || crossSummary.pendingInboundEnvelopes.length > 0
      ? `<div class="cross-space-overview-strip" role="region" aria-label="Cross-space activity">
          ${crossSummary.activeMounts
            .map(
              (m) => `<span class="shard-origin-pill is-strip mono">
                <button type="button" class="link-btn mono" data-switch-workspace="${escapeHtml(m.slug)}" title="Switch to @${escapeHtml(m.slug)}"><span class="cross-space-status-dot is-${escapeHtml(m.status)}" aria-hidden="true"></span>⊕ @${escapeHtml(m.slug)}</button>
                <button type="button" class="strip-unmount-btn" data-toggle-mount-space="${escapeHtml(m.slug)}" aria-label="Unmount @${escapeHtml(m.slug)}" title="Unmount @${escapeHtml(m.slug)}">×</button>
              </span>`,
            )
            .join("")}
          ${
            crossSummary.pendingInboundEnvelopes.length > 0
              ? `<button type="button" class="badge badge-warn" data-nav="cross-space">⇄ ${crossSummary.pendingInboundEnvelopes.length} pending envelope${crossSummary.pendingInboundEnvelopes.length === 1 ? "" : "s"}</button>`
              : ""
          }
          <button type="button" class="link-btn" style="margin-inline-start:auto;font-size:0.78rem" data-nav="cross-space">Open Cross-Space Hub →</button>
        </div>`
      : "";

  return `
    <div class="inbox-shell">
      <div class="inbox-header">
        <div class="inbox-header-title">
          <h1>Inbox</h1>
          <span class="activity-meta">${escapeHtml(statusText)}</span>
        </div>
        <div class="row-actions-cell">
          ${summaryPills.slice(0, 3).join("")}
          ${
            hasSeedableInstalled && !hasDomainEvents
              ? `<button id="seed-demo-btn" type="button" class="btn btn-primary btn-sm">Load sample data</button>`
              : ""
          }
        </div>
      </div>

      ${crossSpaceStripHtml}

      <div data-overview-quick-bars>
        ${Array.from(overviewQuickBarRegistry.values())
          .filter((b) => {
            try { return Boolean(b.shouldShow(state)); } catch { return false; }
          })
          .sort((a, b) => a.order - b.order)
          .map((b) => `<div data-overview-quick-bar="${escapeHtml(b.id)}">${b.render(state)}</div>`)
          .join("")}
      </div>

      ${
        allItems.length > 0 || filter !== "all" || query
          ? `<div class="inbox-filter-bar">
              <div class="filter-pills" role="group" aria-label="Filter inbox">
                <button type="button" class="filter-pill" data-inbox-filter="all" aria-pressed="${filter === "all"}">All${activeItems.length > 0 ? ` (${activeItems.length})` : ""}</button>
                ${urgentCount > 0 || filter === "urgent" ? `<button type="button" class="filter-pill" data-inbox-filter="urgent" aria-pressed="${filter === "urgent"}">Urgent (${urgentCount})</button>` : ""}
                ${todoCount > 0 || filter === "todo" ? `<button type="button" class="filter-pill" data-inbox-filter="todo" aria-pressed="${filter === "todo"}">To Do (${todoCount})</button>` : ""}
                ${reviewCount > 0 || filter === "review" ? `<button type="button" class="filter-pill" data-inbox-filter="review" aria-pressed="${filter === "review"}">Updates (${reviewCount})</button>` : ""}
                ${hasMineItems || mineOnly ? `<button type="button" class="filter-pill" id="inbox-mine-toggle" aria-pressed="${mineOnly}">Mine</button>` : ""}
                ${doneItems.length > 0 || filter === "done" ? `<button type="button" class="filter-pill" data-inbox-filter="done" aria-pressed="${filter === "done"}">Done (${doneItems.length})</button>` : ""}
              </div>
              <div class="inbox-filter-controls">
                ${
                  entityOptionsMap.size > 1
                    ? `<select id="inbox-entity-select" class="inbox-entity-select" aria-label="Filter by area">
                        <option value="all" ${entityFilter === "all" ? "selected" : ""}>All areas</option>
                        ${Array.from(entityOptionsMap.entries())
                          .map(([id, label]) => `<option value="${escapeHtml(id)}" ${entityFilter === id ? "selected" : ""}>${escapeHtml(label)}</option>`)
                          .join("")}
                      </select>`
                    : ""
                }
                ${
                  allItems.length > 4 || query
                    ? `<input id="inbox-search-input" class="inbox-filter-search" type="search" value="${escapeHtml(state.inboxQuery)}" placeholder="Filter…" aria-label="Filter inbox">`
                    : ""
                }
                ${
                  filter === "done" && doneItems.length > 0
                    ? `<button type="button" class="link-btn" id="inbox-restore-all-btn">Restore all</button>`
                    : ""
                }
              </div>
            </div>`
          : ""
      }

      ${bodyHtml}
      ${
        filter === "all" && !query
          ? (() => {
              const recentMilestones = getFeedActivityEvents({ mode: "milestones", limit: 5 });
              if (recentMilestones.length === 0) return "";
              const hasSocialShell = listEligibleShells().some((s) => s.id === "social");
              return `<section class="inbox-section" style="margin-block-start:1rem" aria-label="Recent activity">
                <div class="inbox-section-label">
                  <span>Recent Activity</span>
                  <span class="row-actions-cell" style="gap:0.6rem;margin-inline-start:auto">
                    <button type="button" class="link-btn" style="font-size:0.74rem;text-transform:none;letter-spacing:0" data-nav="events">Full log</button>
                    ${hasSocialShell ? `<button type="button" class="link-btn" style="font-size:0.74rem;text-transform:none;letter-spacing:0" data-switch-shell="social" data-switch-tab="home">Social Feed →</button>` : ""}
                  </span>
                </div>
                <div class="card" style="padding:0.65rem 0.85rem;display:flex;flex-direction:column;gap:0.35rem">
                  ${recentMilestones
                    .map((ev) => {
                      const appInfo = (state.schema?.apps || []).find((a) => a.id === ev.appId);
                      const badgeLabel = ev.appId === "kernel" ? "system" : appInfo?.label || ev.appId || "event";
                      const target = extractEventRecordTarget(ev);
                      const stamp = String(ev.createdAt || ev.effectiveDate || "");
                      const timeShort = stamp.length >= 16 ? `${stamp.slice(5, 10)} ${stamp.slice(11, 16)}` : stamp.slice(0, 10);
                      return `<div class="row-actions-cell" style="justify-content:space-between;gap:0.5rem;font-size:0.8rem;padding-block:0.15rem;border-block-start:1px solid color-mix(in srgb, var(--border) 45%, transparent)">
                        <div class="row-actions-cell" style="flex-wrap:wrap;gap:0.35rem;min-inline-size:0">
                          <span class="badge" style="font-size:0.66rem;padding:0.08rem 0.36rem">${escapeHtml(badgeLabel)}</span>
                          <span class="mono" style="font-size:0.72rem;color:var(--muted)">${escapeHtml(ev.actorAlias || "@system")}</span>
                          <span>${escapeHtml(describeEventPlain(ev))}</span>
                        </div>
                        <div class="row-actions-cell" style="flex-shrink:0;gap:0.35rem">
                          ${timeShort ? `<span class="activity-meta" style="font-size:0.7rem">${escapeHtml(timeShort)}</span>` : ""}
                          ${target ? `<button type="button" class="link-btn mono" style="padding:0;font-size:0.75rem" data-inspect-entity="${escapeHtml(target.entityId)}" data-inspect-record="${escapeHtml(target.recordId)}" title="Inspect record">↗</button>` : ""}
                        </div>
                      </div>`;
                    })
                    .join("")}
                </div>
              </section>`;
            })()
          : ""
      }
    </div>
  `;
}

function wireOverviewHandlers(scopeEl = document) {
  for (const bar of overviewQuickBarRegistry.values()) {
    const slotEl = scopeEl.querySelector(`[data-overview-quick-bar="${CSS.escape(bar.id)}"]`);
    if (slotEl && bar.mount) {
      try { bar.mount(slotEl, state); } catch { /* isolate bar errors */ }
    }
  }

  const searchInp = scopeEl.querySelector("#inbox-search-input");
  searchInp?.addEventListener("input", () => {
    state.inboxQuery = searchInp.value;
    const pos = searchInp.selectionStart;
    renderView();
    const next = document.getElementById("inbox-search-input");
    if (next) {
      next.focus({ preventScroll: true });
      if (typeof pos === "number") next.setSelectionRange(pos, pos);
    }
  });

  scopeEl.querySelectorAll("[data-inbox-filter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.inboxFilter = btn.dataset.inboxFilter || "all";
      renderView();
    });
  });
  const entitySel = scopeEl.querySelector("#inbox-entity-select");
  if (entitySel) {
    entitySel.addEventListener("change", () => {
      state.inboxEntity = entitySel.value || "all";
      renderView();
    });
  }
  scopeEl.querySelector("#inbox-restore-all-btn")?.addEventListener("click", () => {
    clearDismissedInbox();
    if (state.inboxFilter === "done") state.inboxFilter = "all";
    toast("Restored dismissed items.", "success");
    updateChrome();
    renderView();
  });
  scopeEl.querySelector("#inbox-mine-toggle")?.addEventListener("click", () => {
    state.inboxMineOnly = !state.inboxMineOnly;
    renderView();
  });
  scopeEl.querySelector("#inbox-clear-filters-btn")?.addEventListener("click", () => {
    state.inboxFilter = "all";
    state.inboxEntity = "all";
    state.inboxMineOnly = false;
    state.inboxQuery = "";
    renderView();
  });
  scopeEl.querySelectorAll("[data-open-note]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.activeNoteId = btn.dataset.openNote;
      navigateTo("entity:collab.note");
    });
  });
  scopeEl.querySelectorAll("[data-builder-jump]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.builderTab = btn.dataset.builderJump || "protocol";
    });
  });
}

function renderEntityView(entityId) {
  const def = state.schema.entities[entityId];
  const rawRecords = Object.values(state.projection.entities[entityId] || {});
  const baseCols =
    def.effectiveListColumns ||
    def.listColumns ||
    def.fields.slice(0, 4).map((f) => ({ field: f.name, label: f.label, format: "text" }));
  const extraCols = getEntityExtraColumns(entityId);
  const cols = [...baseCols, ...extraCols.map((c) => ({ field: c.key, label: c.label, format: c.format, getValue: c.getValue }))];
  const sortSpec = state.entitySort?.[entityId] || null;
  const records = sortSpec
    ? [...rawRecords].sort((a, b) => {
        const col = cols.find((c) => c.field === sortSpec.field);
        const av = col?.getValue ? col.getValue(a, state) : a.data?.[sortSpec.field];
        const bv = col?.getValue ? col.getValue(b, state) : b.data?.[sortSpec.field];
        const cmp =
          typeof av === "number" && typeof bv === "number"
            ? av - bv
            : String(av ?? "").localeCompare(String(bv ?? ""), undefined, { numeric: true });
        return sortSpec.dir === "desc" ? -cmp : cmp;
      })
    : rawRecords;
  const captionId = `caption-${entityId.replace(/\./g, "-")}`;
  const createIntent = def.createIntentId ? state.schema.intents[def.createIntentId] : null;
  const entityRowActions = (def.rowActionIntents || [])
    .map((spec) => ({ spec, intent: state.schema.intents?.[spec.intentId] }))
    .filter((item) => Boolean(item.intent));
  const fallbackSecondary = !createIntent
    ? (def.actionIntentIds || []).map((id) => state.schema.intents[id]).filter(Boolean).slice(0, 1)
    : [];

  const inlineQuickHtml = renderInlineEntityQuickCreateHtml(entityId);

  return `
    <div class="surface-bar">
      <div class="surface-title-inline">
        <h1>${escapeHtml(def.pluralLabel)}</h1>
        <span class="badge">${records.length}</span>
        ${renderSurfaceShardSummary(records)}
      </div>
      <div class="row-actions-cell">
        ${records.length > 0 ? `<input id="table-search-input" type="search" class="omnibar-select" placeholder="Filter ${escapeHtml(def.pluralLabel.toLowerCase())}…" aria-label="Filter ${escapeHtml(def.pluralLabel.toLowerCase())}">` : ""}
        <span id="search-count-label" class="activity-meta" aria-live="polite"></span>
        ${renderSlotSwitcher(entityId)}
        ${renderArchivedToggle(entityId)}
        ${fallbackSecondary
          .map((a) => `<button type="button" class="btn btn-secondary btn-sm" data-intent="${escapeHtml(a.id)}">${escapeHtml(a.label)}</button>`)
          .join("")}
        ${
          !inlineQuickHtml && createIntent
            ? `<button type="button" class="btn btn-primary btn-sm" data-intent="${escapeHtml(createIntent.id)}">
                ${escapeHtml(createIntent.label)}
              </button>`
            : ""
        }
      </div>
    </div>

    ${inlineQuickHtml}

    ${
      records.length === 0
        ? renderEmptyState({
            icon: "▤",
            title: `No ${def.pluralLabel.toLowerCase()} yet`,
            desc: def.description,
            actionHtml: !inlineQuickHtml && createIntent
              ? `<button type="button" class="btn btn-primary btn-sm" data-intent="${escapeHtml(createIntent.id)}">${escapeHtml(createIntent.label)}</button>`
              : "",
          })
        : `
          <div tabindex="0" role="region" aria-labelledby="${captionId}" class="table-wrapper">
            <table>
              <caption id="${captionId}" class="visually-hidden">${escapeHtml(def.pluralLabel)} (${records.length})</caption>
              <thead>
                <tr>
                  ${cols
                    .map((c) => {
                      const isSorted = sortSpec?.field === c.field;
                      const arrow = isSorted ? (sortSpec.dir === "desc" ? "↓" : "↑") : "↕";
                      return `<th><button type="button" class="sort-th-btn${isSorted ? " is-sorted" : ""}" data-sort-entity="${escapeHtml(entityId)}" data-sort-field="${escapeHtml(c.field)}">${escapeHtml(c.label)} <span class="sort-arrow" aria-hidden="true">${arrow}</span></button></th>`;
                    })
                    .join("")}
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                ${records
                  .map((rec) => {
                    const ctxActions = getRecordExtraActions(entityId, rec).slice(0, 2);
                    return `
                  <tr>
                    ${cols
                      .map((c, idx) => {
                        const rawVal = c.getValue ? c.getValue(rec, state) : rec.data[c.field];
                        const val = formatCellValue(rawVal, c.format, c.field, def);
                        return idx === 0
                          ? `<th scope="row" class="mono"><button type="button" class="record-title-btn mono" data-inspect-entity="${escapeHtml(entityId)}" data-inspect-record="${escapeHtml(rec.id)}">${val}</button>${renderOriginCellPill(rec._originCell)}</th>`
                          : `<td data-label="${escapeHtml(c.label)}">${val}</td>`;
                      })
                      .join("")}
                    <td data-label="Actions">
                      <div class="row-actions-cell">
                        ${entityRowActions
                          .filter(({ spec }) => !spec.whenField || String(rec.data?.[spec.whenField] ?? "") === String(spec.whenValue ?? ""))
                          .map(({ spec, intent }) => {
                            const prefill = JSON.stringify({ [spec.refField]: rec.id });
                            return `<button type="button" class="btn btn-primary btn-sm" data-intent="${escapeHtml(intent.id)}" data-prefill="${escapeHtml(prefill)}">${escapeHtml(intent.label)}</button>`;
                          })
                          .join("")}
                        ${ctxActions
                          .map(
                            (a) => `<button type="button" class="btn ${a.primary ? "btn-primary" : "btn-secondary"} btn-sm" data-intent="${escapeHtml(a.intentId)}" data-prefill="${escapeHtml(JSON.stringify(a.prefill || {}))}">${escapeHtml(a.label)}</button>`,
                          )
                          .join("")}
                        ${renderUnifiedCollabChip(entityId, rec.id)}
                      </div>
                    </td>
                  </tr>`;
                  })
                  .join("")}
              </tbody>
            </table>
          </div>`
    }
  `;
}

function resolveRegisterRowInspectTarget(row) {
  const v = row?.values || {};
  const candidates = [
    ["inventory.product", v.productId],
    ["core.contact", v.customerId || v.contactId],
    ["family.household", v.householdId],
    ["tribal.commons", v.commonsRef],
    ["tribal.proposal", v.proposalRef],
    ["business.unit", v.unitRef || v.unitId],
  ];
  for (const [eid, rid] of candidates) {
    if (rid && state.projection?.entities?.[eid]?.[rid]) {
      return { entityId: eid, recordId: String(rid) };
    }
  }
  const gk = String(row?.groupKey || "").split("::")[0];
  if (gk) {
    for (const [eid, bucket] of Object.entries(state.projection?.entities || {})) {
      if (bucket?.[gk]) return { entityId: eid, recordId: gk };
    }
  }
  return null;
}

function renderRegisterTable(registerId, filterQuery = "") {
  const def = state.schema.registers[registerId];
  const allRows = state.projection.registers[registerId] || [];
  const q = filterQuery.trim().toLowerCase();
  const rows = q
    ? allRows.filter((r) => JSON.stringify(r.values || {}).toLowerCase().includes(q))
    : allRows;
  const captionId = `caption-${registerId.replace(/\./g, "-")}`;

  if (allRows.length === 0) {
    return `<section class="ledger-cockpit-card">
      <div class="surface-title-inline"><h2 style="margin:0;font-size:1rem">${escapeHtml(def.label)}</h2><span class="badge">0 rows</span></div>
      <p class="hint" style="margin:0">${escapeHtml(def.description)} — no entries recorded yet.</p>
    </section>`;
  }

  // Compute max magnitudes per numeric/currency column for proportional visual bars
  const colMax = {};
  const kpiTotals = [];
  for (const c of def.columns) {
    if (c.format === "currency" || c.format === "number") {
      let maxAbs = 0;
      let sum = 0;
      for (const r of allRows) {
        const n = Number(r.values?.[c.key] ?? 0);
        if (Number.isFinite(n)) {
          maxAbs = Math.max(maxAbs, Math.abs(n));
          sum += n;
        }
      }
      colMax[c.key] = maxAbs;
      if (c.format === "currency" || /total|net|balance|onhand|hours|score|pool/i.test(c.key)) {
        kpiTotals.push({ label: c.label, format: c.format, sum });
      }
    }
  }

  return `
    <section class="ledger-cockpit-card">
      <div class="surface-bar">
        <div class="surface-title-inline">
          <h2 style="margin:0;font-size:1.02rem">${escapeHtml(def.label)}</h2>
          <span class="activity-meta">${escapeHtml(def.description)}</span>
          ${renderSurfaceShardSummary(allRows)}
        </div>
        <span class="badge">${rows.length}</span>
      </div>
      ${
        kpiTotals.length > 0
          ? `<div class="ledger-kpi-strip">
              ${kpiTotals
                .slice(0, 4)
                .map(
                  (k) => `<span class="ledger-kpi-pill"><span class="activity-meta">${escapeHtml(k.label)}</span> <strong class="mono">${k.format === "currency" ? escapeHtml(formatCurrency(k.sum)) : escapeHtml(formatNumber(k.sum))}</strong></span>`,
                )
                .join("")}
            </div>`
          : ""
      }
      ${
        rows.length === 0
          ? `<p class="hint" style="margin:0">No rows match "${escapeHtml(filterQuery)}".</p>`
          : `<div tabindex="0" role="region" aria-labelledby="${captionId}" class="table-wrapper">
              <table>
                <caption id="${captionId}" class="visually-hidden">${escapeHtml(def.label)}</caption>
                <thead>
                  <tr>
                    ${def.columns.map((c) => `<th>${escapeHtml(c.label)}</th>`).join("")}
                  </tr>
                </thead>
                <tbody>
                  ${rows
                    .map((row) => {
                      const inspect = resolveRegisterRowInspectTarget(row);
                      return `
                    <tr>
                      ${def.columns
                        .map((c, idx) => {
                          const raw = row.values[c.key];
                          const val = formatCellValue(raw, c.format, c.key);
                          if (idx === 0) {
                            return inspect
                              ? `<th scope="row" class="mono"><button type="button" class="record-title-btn mono" data-inspect-entity="${escapeHtml(inspect.entityId)}" data-inspect-record="${escapeHtml(inspect.recordId)}">${val}</button>${renderOriginCellPill(row._originCell)}</th>`
                              : `<th scope="row" class="mono">${val}${renderOriginCellPill(row._originCell)}</th>`;
                          }
                          if ((c.format === "currency" || c.format === "number") && colMax[c.key] > 0) {
                            const num = Number(raw ?? 0);
                            const pct = Math.min(100, Math.round((Math.abs(num) / colMax[c.key]) * 100));
                            const tone = num < 0 ? "var(--danger)" : "var(--accent)";
                            return `<td data-label="${escapeHtml(c.label)}"><span class="ledger-bar-cell mono" style="--bar-pct:${pct}%;--bar-tone:${tone}">${val}</span></td>`;
                          }
                          return `<td data-label="${escapeHtml(c.label)}">${val}</td>`;
                        })
                        .join("")}
                    </tr>`;
                    })
                    .join("")}
                </tbody>
              </table>
            </div>`
      }
    </section>
  `;
}

function renderRegistersView() {
  const registers = Object.values(state.schema.registers || {});

  return `
    <div class="surface-bar">
      <div class="surface-title-inline">
        <h1>Ledgers</h1>
        <span class="badge">${registers.length}</span>
      </div>
      <div class="row-actions-cell">
        ${registers.length > 0 ? `<input id="registers-filter-input" type="search" class="omnibar-select" value="${escapeHtml(state.registersQuery || "")}" placeholder="Filter ledgers…" aria-label="Filter ledgers">` : ""}
      </div>
    </div>

    ${
      registers.length === 0
        ? renderEmptyState({
            icon: "≡",
            title: "No ledgers active",
            desc: "Add Stock, Invoices, Family, Friends, Tribal, Trade, or Business apps to track balances automatically.",
            actionHtml: `<button type="button" class="btn btn-primary btn-sm" data-nav="apps">Browse Apps</button>`,
          })
        : `<div class="ledger-cockpit-grid">${registers.map((reg) => renderRegisterTable(reg.id, state.registersQuery || "")).join("")}</div>`
    }
  `;
}

function wireRegistersHandlers(scopeEl = document) {
  const inp = scopeEl.querySelector("#registers-filter-input");
  inp?.addEventListener("input", () => {
    state.registersQuery = inp.value;
    const pos = inp.selectionStart;
    renderView();
    const next = scopeEl.querySelector("#registers-filter-input");
    if (next) {
      next.focus({ preventScroll: true });
      if (typeof pos === "number") next.setSelectionRange(pos, pos);
    }
  });
}

function renderNotesSidebarHtml() {
  const notes = Object.values(state.projection.entities["collab.note"] || {});
  if (notes.length === 0) return `<p class="page-desc">No notes yet.</p>`;
  return notes
    .map((n) => {
      const working = getNoteWorkingCopy(n.id);
      return `
      <button type="button" class="note-item ${n.id === state.activeNoteId ? "active" : ""}" data-select-note="${escapeHtml(n.id)}">
        <div class="note-item-title mono">${escapeHtml(working.alias || "#note")}</div>
        <div class="note-item-meta">${working.isDirty ? "Draft" : "Saved"}</div>
      </button>`;
    })
    .join("");
}

function refreshNoteSidebarOnly() {
  const list = document.getElementById("notes-sidebar-list");
  if (!list) return;
  list.innerHTML = renderNotesSidebarHtml();
  list.querySelectorAll("[data-select-note]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.activeNoteId = btn.dataset.selectNote;
      sendWs({ type: "presence:set", activeNoteId: state.activeNoteId });
      renderView();
    });
  });
}

function renderEventsView() {
  const total = state.events.length;
  const rows = state.events.slice().reverse();

  return `
    <div class="surface-bar">
      <div class="surface-title-inline">
        <h1>History</h1>
        <span class="badge">${total}</span>
      </div>
      <div class="row-actions-cell">
        ${total > 0 ? `<input id="history-search-input" type="search" class="omnibar-select" placeholder="Filter history…" aria-label="Filter history">` : ""}
        <button type="button" id="export-cell-bundle-btn" class="btn btn-secondary btn-sm">
          Export JSON
        </button>
      </div>
    </div>

    ${
      total === 0
        ? renderEmptyState({
            icon: "◷",
            title: "No activity yet",
            desc: "Changes across your space appear here in chronological order.",
          })
        : `<div class="chain-event-list" id="chain-event-list">
            ${rows
              .map(
                (ev) => `<article class="chain-event-row" data-history-seq="${ev.seq}">
                  <strong>${escapeHtml(describeEventPlain(ev))}</strong>
                  <span class="activity-meta"><span class="mono">${escapeHtml(ev.actorAlias)}</span> · ${escapeHtml(ev.effectiveDate)}</span>
                </article>`,
              )
              .join("")}
          </div>`
    }
  `;
}

function wireEventsHandlers(scopeEl = document) {
  const searchInput = scopeEl.querySelector("#history-search-input");
  searchInput?.addEventListener("input", (e) => {
    if (isImeComposing(e)) return;
    const q = searchInput.value.trim().toLowerCase();
    scopeEl.querySelectorAll(".chain-event-row").forEach((row) => {
      row.hidden = Boolean(q && !row.textContent.toLowerCase().includes(q));
    });
  });
  const exportBtn = scopeEl.querySelector("#export-cell-bundle-btn");
  if (exportBtn && claimWire(exportBtn)) {
    exportBtn.addEventListener("click", async () => {
      exportBtn.disabled = true;
      try {
        const res = await cellFetch(`/api/cells/${encodeURIComponent(state.cellId)}/export`);
        if (!res.ok) {
          const errJson = await res.json().catch(() => ({}));
          throw new Error(errJson.error || "Could not export workspace backup.");
        }
        const blob = await res.blob();
        const blobUrl = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = blobUrl;
        link.download = `sovereign-cell-${state.cellId}.json`;
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(blobUrl), 2000);
        toast("Exported verified JSON backup.", "success");
      } catch (err) {
        toast(err.message || "Export failed.", "error");
      } finally {
        exportBtn.disabled = false;
      }
    });
  }
}

function renderSchemaView() {
  const installedApps = state.schema.apps || [];
  const uiCfg = state.projection?.uiConfig || {};
  const schemaEntities = Object.values(state.schema.entities || {}).filter((e) => !e.navHidden);
  const viewOptions = [
    { id: "", label: "Default (Inbox)" },
    ...(installedApps.length > 0 ? [{ id: "overview", label: "Inbox" }] : []),
    ...schemaEntities.map((e) => ({ id: `entity:${e.id}`, label: e.pluralLabel })),
    ...(Object.keys(state.schema.registers || {}).length > 0 ? [{ id: "registers", label: "Ledgers" }] : []),
    { id: "apps", label: "Apps" },
  ];
  const accentPresets = ["#4f46e5", "#0284c7", "#0f766e", "#059669", "#d97706", "#7c3aed", "#be123c", "#334155"];
  const tokens = state.tokens || [];
  const activeAdmins = tokens.filter((t) => !t.revokedAt && (t.scopes || []).includes("admin")).length;
  const origin = location.origin;
  const rawTab = state.builderTab || "ui";
  const activeTab = rawTab === "bridges" ? "bridges" : rawTab === "protocol" || rawTab === "sandbox" ? "protocol" : "ui";
  const themePref = getStoredColorScheme();
  const sysScheme = getResolvedSystemScheme();
  const tools = state.schema.mcpTools || [];
  const selectedTool = tools.find((t) => t.name === state.mcpSelectedTool) || tools.find((t) => !t.intentId?.startsWith("kernel.")) || tools[0] || null;

  const tabs = [
    { id: "ui", label: "Appearance" },
    { id: "bridges", label: "Access" },
    { id: "protocol", label: "Developer & API" },
  ];

  const uiPanel = `
    <div class="card">
      <div class="ui-config-grid">
        <div class="field">
          <label>Theme</label>
          <div class="theme-choice-group" role="group" aria-label="Color scheme">
            <button type="button" class="theme-choice-btn" data-theme-pref="system" aria-pressed="${themePref === "system"}">System (${sysScheme})</button>
            <button type="button" class="theme-choice-btn" data-theme-pref="light" aria-pressed="${themePref === "light"}">Light</button>
            <button type="button" class="theme-choice-btn" data-theme-pref="dark" aria-pressed="${themePref === "dark"}">Dark</button>
          </div>
        </div>

        <div class="field">
          <label>Density</label>
          <div class="theme-choice-group" role="group" aria-label="Layout density">
            <button type="button" class="theme-choice-btn" data-instant-density="comfortable" aria-pressed="${uiCfg.density !== "compact"}">Comfortable</button>
            <button type="button" class="theme-choice-btn" data-instant-density="compact" aria-pressed="${uiCfg.density === "compact"}">Compact</button>
          </div>
        </div>

        <div class="field">
          <label>Accent Color</label>
          <div class="accent-presets">
            ${accentPresets
              .map(
                (c) => `<button type="button" class="accent-swatch" data-instant-accent="${c}" style="background:${c};${(uiCfg.accentColor || "") === c ? "outline:2px solid var(--text);outline-offset:2px" : ""}" aria-label="Apply accent ${c}" title="${c}"></button>`,
              )
              .join("")}
            <button type="button" class="omnibar-chip" data-instant-accent="">Auto</button>
          </div>
        </div>
      </div>

      <form id="ui-config-form" style="margin-block-start:0.5rem">
        <div class="ui-config-grid">
          <div class="field">
            <label for="ui-brand-label">Workspace Title (optional)</label>
            <input id="ui-brand-label" name="brandLabel" type="text" maxlength="40" value="${escapeHtml(uiCfg.brandLabel || "")}" placeholder="Shown next to ◎">
          </div>
          <div class="field">
            <label for="ui-active-shell">Primary App Experience</label>
            <select id="ui-active-shell" name="activeShell">
              <option value="auto" ${!uiCfg.activeShell ? "selected" : ""}>Automatic (best for installed apps)</option>
              ${listEligibleShells()
                .map(
                  (sh) => `<option value="${escapeHtml(sh.id)}" ${uiCfg.activeShell === sh.id ? "selected" : ""}>${escapeHtml(sh.label)} — ${escapeHtml(sh.tagline || sh.appId)}</option>`,
                )
                .join("")}
              <option value="classic" ${uiCfg.activeShell === "classic" ? "selected" : ""}>Minimal Inbox &amp; Tabs</option>
            </select>
          </div>
          <div class="field">
            <label for="ui-default-view">Opening View</label>
            <select id="ui-default-view" name="defaultView">
              ${viewOptions.map((v) => `<option value="${escapeHtml(v.id)}" ${(uiCfg.defaultView || "") === v.id ? "selected" : ""}>${escapeHtml(v.label)}</option>`).join("")}
            </select>
          </div>
        </div>
        <div class="dialog-actions" style="justify-content:flex-start">
          <button type="submit" class="btn btn-primary btn-sm">Save</button>
          <button type="button" class="btn btn-secondary btn-sm" id="ui-reset-btn">Reset to defaults</button>
        </div>
      </form>
    </div>
  `;

  const bridgesPanel = `
    <div class="card">
      <div class="card-title-row">
        <h2>Workspace Access</h2>
        <span class="badge ${state.accessMode === "token-required" ? "badge-ok" : ""}">
          ${state.accessMode === "token-required" ? "Token required" : "Open"}
        </span>
      </div>
      <div class="token-secret-row" style="margin-block-end:0.85rem">
        <button type="button" class="btn btn-secondary btn-sm" id="toggle-access-mode-btn">
          ${state.accessMode === "token-required" ? "Switch to Open Access" : "Require Access Token"}
        </button>
        ${state.accessMode !== "token-required" && activeAdmins === 0 ? `<span class="hint">Create an <code>admin</code> token first so you are not locked out.</span>` : ""}
      </div>

      ${
        state.lastCreatedTokenSecret
          ? `<div class="token-secret-box">
              <strong>Copy your new token now — it is shown once:</strong>
              <div class="token-secret-row">
                <code class="mono" id="created-token-secret">${escapeHtml(state.lastCreatedTokenSecret)}</code>
                <button type="button" class="btn btn-primary btn-sm" id="copy-token-secret-btn">Copy</button>
                <button type="button" class="btn btn-secondary btn-sm" id="dismiss-token-secret-btn">Dismiss</button>
              </div>
              <pre class="code-block" style="margin:0">${escapeHtml(`curl -H "Authorization: Bearer ${state.lastCreatedTokenSecret}" "${origin}/api/cells/${state.cellId}/state"`)}</pre>
            </div>`
          : ""
      }

      <form id="create-token-form" style="margin-block-end:0.9rem">
        <div class="ui-config-grid">
          <div class="field">
            <label for="token-label-input">Label</label>
            <input id="token-label-input" name="label" type="text" required maxlength="32" placeholder="@scanner">
          </div>
          <div class="field">
            <label for="token-scope-select">Permission</label>
            <select id="token-scope-select" name="scope">
              <option value="read">Read only</option>
              <option value="write">Read &amp; write</option>
              <option value="admin">Admin</option>
            </select>
          </div>
          <div class="field">
            <label for="token-intents-input">Restrict actions (optional)</label>
            <input id="token-intents-input" name="allowedIntents" type="text" placeholder="e.g. inventory.receiveGoods">
          </div>
        </div>
        <button type="submit" class="btn btn-primary btn-sm">Create Token</button>
      </form>

      ${
        tokens.length === 0
          ? `<p class="hint" style="margin:0">No tokens created yet.</p>`
          : `<div tabindex="0" role="region" aria-label="Access tokens" class="table-wrapper">
              <table>
                <thead>
                  <tr>
                    <th>Label</th>
                    <th>Permission</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  ${tokens
                    .map(
                      (t) => `<tr>
                        <th scope="row" class="mono">${escapeHtml(t.label)}</th>
                        <td data-label="Permission">${(t.scopes || []).map((s) => `<span class="badge mono">${escapeHtml(s)}</span>`).join(" ")}</td>
                        <td data-label="Status"><span class="badge ${t.revokedAt ? "badge-danger" : "badge-ok"}">${t.revokedAt ? "Revoked" : "Active"}</span></td>
                        <td data-label="Action">
                          ${
                            t.revokedAt
                              ? `<span class="hint">—</span>`
                              : `<button type="button" class="btn btn-secondary btn-sm" data-revoke-token="${escapeHtml(t.id)}">Revoke</button>`
                          }
                        </td>
                      </tr>`,
                    )
                    .join("")}
                </tbody>
              </table>
            </div>`
      }
    </div>
  `;

  const toolProps = selectedTool?.inputSchema?.properties || {};
  const toolReq = new Set(selectedTool?.inputSchema?.required || []);
  const mcpFieldsHtml = Object.entries(toolProps)
    .map(([propName, propSpec]) => {
      const isReq = toolReq.has(propName);
      const spec = propSpec || {};
      if (Array.isArray(spec.enum) && spec.enum.length > 0) {
        return `<div class="record-inline-edit-row">
          <label for="mcp-arg-${escapeHtml(propName)}">${escapeHtml(propName)}${isReq ? " *" : ""}</label>
          <select id="mcp-arg-${escapeHtml(propName)}" name="${escapeHtml(propName)}">
            ${spec.enum.map((opt) => `<option value="${escapeHtml(String(opt))}">${escapeHtml(String(opt))}</option>`).join("")}
          </select>
        </div>`;
      }
      if (spec.type === "boolean") {
        return `<label class="checkbox-field"><input type="checkbox" name="${escapeHtml(propName)}" value="true"> <span>${escapeHtml(propName)}</span></label>`;
      }
      const inputType = spec.type === "number" || spec.type === "integer" ? "number" : "text";
      const defVal = propName === "effectiveDate" || propName === "dueDate" ? todayIso() : "";
      return `<div class="record-inline-edit-row">
        <label for="mcp-arg-${escapeHtml(propName)}">${escapeHtml(propName)}${isReq ? " *" : ""}</label>
        <input id="mcp-arg-${escapeHtml(propName)}" name="${escapeHtml(propName)}" type="${inputType}" value="${escapeHtml(defVal)}" placeholder="${escapeHtml(spec.description || propName)}" ${isReq ? "required" : ""}>
      </div>`;
    })
    .join("");

  const protocolPanel = `
    <div class="card">
      <div class="card-title-row">
        <h2>API &amp; MCP Tools</h2>
        <span class="badge">${tools.length} tools</span>
      </div>
      <div class="mcp-playground-grid">
        <form id="mcp-playground-form" class="record-inline-edit-form">
          <div class="record-inline-edit-row">
            <label for="mcp-playground-tool">Tool</label>
            <select id="mcp-playground-tool" class="mono">
              ${tools
                .map(
                  (t) => `<option value="${escapeHtml(t.name)}" ${t.name === selectedTool?.name ? "selected" : ""}>${escapeHtml(t.name)}</option>`,
                )
                .join("")}
            </select>
          </div>
          ${selectedTool ? `<p class="hint" style="margin:0">${escapeHtml(selectedTool.description || "")}</p>` : ""}
          ${mcpFieldsHtml || `<p class="hint" style="margin:0">No parameters required.</p>`}
          <div class="row-actions-cell">
            <button type="submit" class="btn btn-primary btn-sm" ${!selectedTool ? "disabled" : ""}>Run</button>
          </div>
        </form>
        <div>
          <div class="record-section-title">Response</div>
          <div id="mcp-playground-output" class="mcp-output-box">${escapeHtml(
            state.mcpLastOutput ||
              JSON.stringify(
                selectedTool || { info: "Select a tool to inspect or run." },
                null,
                2,
              ),
          )}</div>
        </div>
      </div>
    </div>
  `;

  return `
    <div class="surface-bar">
      <div class="surface-title-inline">
        <h1>Settings</h1>
        <span class="badge mono">@${escapeHtml(state.cellId)}</span>
      </div>
    </div>

    <div class="studio-tabs" role="tablist" aria-label="Settings sections">
      ${tabs
        .map(
          (t) => `<button type="button" role="tab" class="studio-tab${activeTab === t.id ? " active" : ""}" data-builder-tab="${t.id}" aria-selected="${activeTab === t.id}">${escapeHtml(t.label)}</button>`,
        )
        .join("")}
    </div>

    ${activeTab === "bridges" ? bridgesPanel : activeTab === "protocol" ? protocolPanel : uiPanel}
  `;
}

function wireBuilderHandlers(scopeEl = document) {
  scopeEl.querySelectorAll("[data-builder-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.builderTab = btn.dataset.builderTab || "ui";
      renderView();
    });
  });
  scopeEl.querySelectorAll("[data-theme-pref]").forEach((btn) => {
    btn.addEventListener("click", () => {
      setColorSchemePreference(btn.dataset.themePref || "system");
      toast(`Appearance set to ${btn.dataset.themePref}.`, "success");
    });
  });
  scopeEl.querySelectorAll("[data-instant-accent]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const hex = btn.dataset.instantAccent || "";
      btn.disabled = true;
      try {
        await dispatchIntent("kernel.configureUi", { accentColor: hex });
        toast(hex ? `Accent set to ${hex}.` : "Using automatic domain accents.", "success");
      } catch (err) {
        toast(err.message, "error");
        btn.disabled = false;
      }
    });
  });
  scopeEl.querySelectorAll("[data-instant-density]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const density = btn.dataset.instantDensity || "comfortable";
      btn.disabled = true;
      try {
        await dispatchIntent("kernel.configureUi", { density });
        toast(`Density set to ${density}.`, "success");
      } catch (err) {
        toast(err.message, "error");
        btn.disabled = false;
      }
    });
  });
  scopeEl.querySelectorAll("[data-studio-stage]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const mode = btn.dataset.studioStage || "standard";
      state.workspaceMode = mode;
      try { localStorage.setItem("sc_workspace_mode", mode); } catch { /* ignore */ }
      updateChrome();
      renderView();
      toast(`Stage arrangement set to ${mode}.`, "success");
    });
  });

  const uiForm = scopeEl.querySelector("#ui-config-form");
  if (uiForm) {
    uiForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(uiForm);
      try {
        const chosenShell = String(fd.get("activeShell") ?? "auto").trim();
        state.shellOverride = chosenShell === "auto" ? "" : chosenShell;
        await dispatchIntent("kernel.configureUi", {
          brandLabel: String(fd.get("brandLabel") ?? "").trim(),
          accentColor: String(fd.get("accentColor") ?? "").trim(),
          activeShell: chosenShell,
          defaultView: String(fd.get("defaultView") ?? "").trim(),
        });
        toast("Workspace UI updated.", "success");
      } catch (err) {
        toast(err.message, "error");
      }
    });
  }
  const resetUiBtn = scopeEl.querySelector("#ui-reset-btn");
  if (resetUiBtn) {
    resetUiBtn.addEventListener("click", async () => {
      resetUiBtn.disabled = true;
      try {
        await dispatchIntent("kernel.configureUi", { reset: true });
        toast("Workspace UI reset to defaults.", "success");
      } catch (err) {
        toast(err.message, "error");
        resetUiBtn.disabled = false;
      }
    });
  }

  // Interactive MCP Playground
  const mcpToolSel = scopeEl.querySelector("#mcp-playground-tool");
  mcpToolSel?.addEventListener("change", () => {
    state.mcpSelectedTool = mcpToolSel.value;
    state.mcpLastOutput = "";
    renderView();
  });
  const mcpForm = scopeEl.querySelector("#mcp-playground-form");
  mcpForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const tools = state.schema?.mcpTools || [];
    const tool = tools.find((t) => t.name === (mcpToolSel?.value || state.mcpSelectedTool)) || tools[0];
    if (!tool) return;
    const fd = new FormData(mcpForm);
    const props = tool.inputSchema?.properties || {};
    const payload = {};
    for (const [key, spec] of Object.entries(props)) {
      if (spec?.type === "boolean") {
        if (fd.get(key) === "true") payload[key] = true;
        continue;
      }
      const raw = fd.get(key);
      if (raw === null || raw === "") continue;
      payload[key] = spec?.type === "number" || spec?.type === "integer" ? Number(raw) : String(raw);
    }
    const btn = mcpForm.querySelector('button[type="submit"]');
    if (btn) btn.disabled = true;
    try {
      const res = await dispatchIntent(tool.intentId, payload);
      state.mcpSelectedTool = tool.name;
      state.mcpLastOutput = JSON.stringify(
        {
          ok: true,
          tool: tool.name,
          intentId: tool.intentId,
          event: res?.event || res?.events?.[0] || null,
          chainHead: state.chain?.headHash || null,
        },
        null,
        2,
      );
      toast(`Executed ${tool.name}.`, "success");
      renderView();
    } catch (err) {
      state.mcpLastOutput = JSON.stringify({ ok: false, tool: tool.name, error: err.message }, null, 2);
      toast(err.message, "error");
      renderView();
    }
  });

  const toggleAccessBtn = document.getElementById("toggle-access-mode-btn");
  if (toggleAccessBtn) {
    toggleAccessBtn.addEventListener("click", async () => {
      const nextMode = state.accessMode === "token-required" ? "open" : "token-required";
      toggleAccessBtn.disabled = true;
      try {
        const res = await cellFetch(`/api/cells/${encodeURIComponent(state.cellId)}/access`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ accessMode: nextMode }),
        });
        const json = await res.json();
        if (!res.ok || !json.ok) throw new Error(json.error || "Could not update access mode.");
        state.accessMode = json.accessMode;
        state.tokens = json.tokens || state.tokens;
        toast(nextMode === "token-required" ? "Workspace locked — token now required." : "Workspace set to open access.");
        renderView();
      } catch (err) {
        toast(err.message);
        toggleAccessBtn.disabled = false;
      }
    });
  }

  const copySecretBtn = document.getElementById("copy-token-secret-btn");
  if (copySecretBtn) {
    copySecretBtn.addEventListener("click", async () => {
      if (!state.lastCreatedTokenSecret) return;
      try {
        await navigator.clipboard.writeText(state.lastCreatedTokenSecret);
        toast("Token secret copied.");
      } catch {
        toast("Select and copy the token secret manually.");
      }
    });
  }
  const dismissSecretBtn = document.getElementById("dismiss-token-secret-btn");
  if (dismissSecretBtn) {
    dismissSecretBtn.addEventListener("click", () => {
      state.lastCreatedTokenSecret = null;
      renderView();
    });
  }

  const createTokenForm = document.getElementById("create-token-form");
  if (createTokenForm) {
    createTokenForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(createTokenForm);
      const label = String(fd.get("label") ?? "").trim();
      const scope = String(fd.get("scope") ?? "read");
      const rawIntents = String(fd.get("allowedIntents") ?? "").trim();
      const allowedIntents = rawIntents
        ? rawIntents.split(",").map((s) => s.trim()).filter(Boolean)
        : undefined;
      try {
        const res = await cellFetch(`/api/cells/${encodeURIComponent(state.cellId)}/tokens`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            label,
            scopes: [scope],
            allowedIntents,
            actor: { alias: state.alias },
          }),
        });
        const json = await res.json();
        if (!res.ok || !json.ok) throw new Error(json.error || "Could not create token.");
        state.lastCreatedTokenSecret = json.secret;
        state.tokens = json.tokens || state.tokens;
        state.accessMode = json.accessMode || state.accessMode;
        toast(`Created ${scope} token ${json.token?.label || label}.`);
        renderView();
      } catch (err) {
        toast(err.message);
      }
    });
  }

  document.querySelectorAll("[data-revoke-token]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const tokenId = btn.dataset.revokeToken;
      if (!tokenId) return;
      btn.disabled = true;
      try {
        const res = await cellFetch(
          `/api/cells/${encodeURIComponent(state.cellId)}/tokens/${encodeURIComponent(tokenId)}`,
          { method: "DELETE" },
        );
        const json = await res.json();
        if (!res.ok || !json.ok) throw new Error(json.error || "Could not revoke token.");
        state.tokens = json.tokens || state.tokens;
        toast("Token revoked.");
        renderView();
      } catch (err) {
        toast(err.message);
        btn.disabled = false;
      }
    });
  });
}

// ---------- Workspace Dropdown Popover & Switcher Dialog ----------
const switchWorkspaceBtn = document.getElementById("switch-workspace-btn");
const workspacePopover = document.getElementById("workspace-popover");
const workspaceDropdownList = document.getElementById("workspace-dropdown-list");
const workspaceDialog = document.getElementById("workspace-dialog");
const workspaceForm = document.getElementById("workspace-form");
const workspaceInput = document.getElementById("workspace-alias-input");
const workspacePreview = document.getElementById("workspace-slug-preview");
const workspaceSubmitBtn = document.getElementById("workspace-submit-btn");

function positionWorkspacePopoverFallback() {
  if (CSS.supports("position-area: block-end")) return;
  const triggerRect = switchWorkspaceBtn.getBoundingClientRect();
  const popRect = workspacePopover.getBoundingClientRect();
  const gap = 6;
  const margin = 8;
  let left = triggerRect.left;
  if (left + popRect.width > window.innerWidth - margin) {
    left = Math.max(margin, window.innerWidth - popRect.width - margin);
  }
  left = Math.max(margin, left);
  let top = triggerRect.bottom + gap;
  if (top + popRect.height > window.innerHeight - margin && triggerRect.top - gap - popRect.height >= margin) {
    top = triggerRect.top - gap - popRect.height;
  }
  workspacePopover.style.left = `${left}px`;
  workspacePopover.style.top = `${top}px`;
}

function hideWorkspacePopover(restoreFocus = false) {
  if (workspacePopover && typeof workspacePopover.hidePopover === "function" && workspacePopover.matches(":popover-open")) {
    workspacePopover.hidePopover();
  }
  if (restoreFocus && switchWorkspaceBtn) {
    switchWorkspaceBtn.focus();
  }
}

workspacePopover.addEventListener("toggle", (e) => {
  const isOpen = e.newState === "open";
  switchWorkspaceBtn.setAttribute("aria-expanded", isOpen ? "true" : "false");
  if (isOpen) {
    renderWorkspaceDropdown();
    positionWorkspacePopoverFallback();
  }
});

workspaceDropdownList.addEventListener("click", async (e) => {
  const removeBtn = e.target.closest("[data-remove-workspace]");
  if (removeBtn) {
    e.stopPropagation();
    const slug = removeBtn.dataset.removeWorkspace;
    if (!slug || slug === "demo" || slug === state.cellId) return;
    if (!confirm(`Delete workspace @${slug} and remove it from your list? This permanently wipes its data on the server.`)) {
      return;
    }
    removeBtn.disabled = true;
    try {
      const res = await cellFetch(`/api/cells/${encodeURIComponent(slug)}`, { method: "DELETE" });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error || `Could not delete @${slug}.`);
      }
      forgetWorkspace(slug);
      toast(`Deleted @${slug}.`);
    } catch (err) {
      toast(err.message);
      removeBtn.disabled = false;
    }
    return;
  }
  const mountBtn = e.target.closest("[data-mount-workspace]");
  if (mountBtn) {
    e.stopPropagation();
    toggleMountWorkspace(mountBtn.dataset.mountWorkspace);
    return;
  }
  const item = e.target.closest("[data-workspace-slug]");
  if (!item) return;
  const slug = item.dataset.workspaceSlug;
  hideWorkspacePopover(true);
  switchWorkspace(slug);
});

document.getElementById("workspace-mount-all-btn")?.addEventListener("click", (e) => {
  e.stopPropagation();
  toggleMountAllWorkspaces();
});

document.getElementById("dropdown-open-dialog-btn").addEventListener("click", () => {
  hideWorkspacePopover(false);
  openWorkspaceDialog();
});

function createRandomWorkspace() {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  const slug = `space-${arr[0].toString(36).slice(0, 6)}`;
  switchWorkspace(slug);
  toast(`Created @${slug} and added it to your workspace dropdown!`);
}

const SPACE_TEMPLATE_LABELS = {
  social: "Social Feed",
  projects: "Projects & Deploys",
  friends: "Friends & Projects",
  business: "Operations",
  family: "Family Hearth",
  trade: "Marketplace",
  tribal: "Civic Assembly",
  tour: "Permaculture Tour",
  blank: "Blank Space",
};

function syncWorkspaceTemplateButtons() {
  document.querySelectorAll("[data-space-template]").forEach((btn) => {
    const active = btn.dataset.spaceTemplate === state.selectedSpaceTemplate;
    btn.setAttribute("aria-pressed", active ? "true" : "false");
  });
}

function updateWorkspacePreview() {
  const slug = slugifyWorkspace(workspaceInput.value);
  const tpl = state.selectedSpaceTemplate || "social";
  const tplLabel = SPACE_TEMPLATE_LABELS[tpl] || tpl;
  if (slug && state.workspaces.includes(slug)) {
    workspacePreview.textContent = `Existing space · ${location.origin}/?cell=${slug}`;
    workspaceSubmitBtn.textContent = `Open @${slug}`;
    return;
  }
  if (!slug) {
    workspacePreview.textContent =
      tpl === "blank"
        ? "Auto-generates an empty space handle"
        : `Auto-generates a new @${tpl}-… shard preloaded with ${tplLabel}`;
    workspaceSubmitBtn.textContent = tpl === "blank" ? "Create Blank Space" : `Start ${tplLabel}`;
    return;
  }
  workspacePreview.textContent =
    tpl === "blank"
      ? `Opens or creates @${slug} · ${location.origin}/?cell=${slug}`
      : `Creates @${slug} with ${tplLabel} · ${location.origin}/?cell=${slug}`;
  workspaceSubmitBtn.textContent = tpl === "blank" ? `Open @${slug}` : `Start @${slug}`;
}

function openWorkspaceDialog() {
  workspaceInput.value = "";
  syncWorkspaceTemplateButtons();
  updateWorkspacePreview();
  workspaceDialog.showModal();
}

document.getElementById("workspace-template-grid")?.addEventListener("click", (e) => {
  const chip = e.target.closest("[data-space-template]");
  if (!chip) return;
  state.selectedSpaceTemplate = chip.dataset.spaceTemplate || "social";
  syncWorkspaceTemplateButtons();
  updateWorkspacePreview();
});

workspaceInput.addEventListener("input", updateWorkspacePreview);
document.getElementById("workspace-dialog-close").addEventListener("click", () => closeTopLayer(workspaceDialog));
document.getElementById("workspace-cancel-btn").addEventListener("click", () => closeTopLayer(workspaceDialog));
attachAnimatedCancel(workspaceDialog);
workspaceDialog.addEventListener("close", () => { workspaceDialog.returnValue = ""; });

document.getElementById("quick-demo-btn").addEventListener("click", () => {
  workspaceDialog.close("demo");
  switchWorkspace("demo");
});

workspaceForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const rawInput = (workspaceInput.value || "").trim();
  const slug = slugifyWorkspace(rawInput);
  if (rawInput && !slug) {
    workspaceInput.classList.add("user-invalid-fallback");
    syncAria(workspaceInput);
    workspaceInput.focus();
    return;
  }
  const tpl = state.selectedSpaceTemplate || "social";
  workspaceDialog.close(slug || tpl);
  if (slug && state.workspaces.includes(slug)) {
    switchWorkspace(slug);
    return;
  }
  if (tpl && tpl !== "blank") {
    launchQuickPackSpace(tpl, slug, tpl === "tour");
    return;
  }
  if (!slug) {
    createRandomWorkspace();
    return;
  }
  const { added } = switchWorkspace(slug);
  if (added) {
    toast(`Opened @${slug} — added to your spaces menu.`);
  }
});

// ---------- Unified Join / Sign In Sheet (keeps legacy #alias-* IDs intact) ----------
const aliasDialog = document.getElementById("alias-dialog");
const aliasForm = document.getElementById("alias-form");
document.getElementById("alias-dialog-close").addEventListener("click", () => closeTopLayer(aliasDialog));
document.getElementById("alias-cancel-btn").addEventListener("click", () => closeTopLayer(aliasDialog));
aliasDialog?.querySelectorAll("[data-join-tab]").forEach((btn) => {
  btn.addEventListener("click", () => setJoinDialogTab(btn.dataset.joinTab));
});
document.getElementById("alias-open-crm-btn")?.addEventListener("click", async () => {
  const draftVal = document.getElementById("alias-input")?.value || state.alias;
  const cleaned = normalizeAlias(draftVal);
  if (cleaned && cleaned !== state.alias) {
    state.alias = cleaned;
    try { localStorage.setItem("sc_user_alias", cleaned); } catch { /* ignore */ }
    sendWs({ type: "presence:set", alias: cleaned });
    updateChrome();
  }
  aliasDialog.close("crm");
  await openOrClaimHandle(state.alias, { preferShell: true });
});
document.getElementById("topbar-account-btn")?.addEventListener("click", () => {
  openJoinDialog({ mode: "join" });
});
document.getElementById("alias-input")?.addEventListener("input", () => {
  updateHandleLiveStatus();
});
document.getElementById("alias-signout-btn")?.addEventListener("click", () => {
  state.alias = "@guest";
  try { localStorage.setItem("sc_user_alias", "@guest"); } catch { /* ignore */ }
  sendWs({ type: "presence:set", alias: "@guest" });
  updateChrome();
  renderView();
  aliasDialog.close("signout");
  toast("Switched to Guest mode.", "info");
});
document.getElementById("alias-signin-passkey-btn")?.addEventListener("click", async () => {
  const statusEl = document.getElementById("alias-passkey-status");
  if (typeof window.PublicKeyCredential !== "function" || !navigator.credentials?.get) {
    if (statusEl) statusEl.textContent = "Passkeys are not supported in this browser.";
    return;
  }
  const saved = loadSavedHandles();
  const inputHandle = normalizeAlias(document.getElementById("alias-input")?.value || "", "");
  const preferredEntry = saved.find((x) => x.alias === inputHandle && x.passkeyCredId);
  const credentialId =
    preferredEntry?.passkeyCredId ||
    (() => {
      try {
        return localStorage.getItem("sc_passkey_cred") || undefined;
      } catch {
        return undefined;
      }
    })();
  try {
    const res = await window.SovereignCellUI.signInWithPasskey({
      cellId: state.cellId,
      credentialId,
    });
    const matchedCredId = res?.credentialId || credentialId || "";
    const matchedEntry = matchedCredId ? saved.find((x) => x.passkeyCredId === matchedCredId) : null;
    const targetHandle = normalizeAlias(
      res?.handle || matchedEntry?.alias || (!isGuestAlias(inputHandle) ? inputHandle : !isGuestAlias(state.alias) ? state.alias : ""),
      "",
    );
    if (!targetHandle) {
      if (statusEl) statusEl.textContent = "Passkey verified — enter your @handle to finish.";
      return;
    }
    state.alias = targetHandle;
    if (matchedCredId) rememberSavedHandle(targetHandle, matchedCredId);
    try { localStorage.setItem("sc_user_alias", targetHandle); } catch { /* ignore */ }
    sendWs({ type: "presence:set", alias: targetHandle });
    updateChrome();
    renderView();
    aliasDialog.close("passkey");
    toast(`Signed in as ${targetHandle} with Passkey.`, "success");
  } catch (err) {
    if (err?.name === "NotAllowedError" || err?.name === "AbortError") {
      if (statusEl) statusEl.textContent = "Passkey sign-in cancelled.";
    } else if (statusEl) {
      statusEl.textContent = err?.message || "Could not verify passkey.";
    }
  }
});
document.getElementById("alias-bind-passkey-btn")?.addEventListener("click", async () => {
  const statusEl = document.getElementById("alias-passkey-status");
  if (typeof window.PublicKeyCredential !== "function" || !navigator.credentials?.create) {
    if (statusEl) statusEl.textContent = "Passkeys are not supported in this browser.";
    return;
  }
  const cryptoId = await ensureCryptoIdentity();
  const rawInput = document.getElementById("alias-input")?.value || state.alias;
  const cleanedHandle = normalizeAlias(rawInput, "@peer");
  try {
    const res = await window.SovereignCellUI.registerPasskey({
      cellId: state.cellId,
      handle: cleanedHandle,
      label: "Browser Passkey",
    });
    const credIdB64 = String(res?.credentialId || res?.passkey?.credentialId || "");
    if (!credIdB64) {
      if (statusEl) statusEl.textContent = "Passkey registered, but credential ID was missing.";
      return;
    }
    try { localStorage.setItem("sc_passkey_cred", credIdB64); } catch { /* ignore */ }
    if (!isGuestAlias(cleanedHandle)) rememberSavedHandle(cleanedHandle, credIdB64);
    if (statusEl) statusEl.textContent = "Server-verified Passkey registered for this Space.";
    const signInPasskeyBtn = document.getElementById("alias-signin-passkey-btn");
    if (signInPasskeyBtn) signInPasskeyBtn.hidden = false;
    if (cryptoId?.did && !isGuestAlias(cleanedHandle) && state.schema?.intents?.["devices.registerDevice"]) {
      const existing = Object.values(state.projection?.entities?.["devices.endpoint"] || {}).find(
        (ep) =>
          ep?.data?.archived !== true &&
          String(ep?.data?.deviceDid || "") === cryptoId.did &&
          normalizeAlias(ep?.data?.ownerAlias || "", "") === cleanedHandle,
      );
      if (existing) {
        try {
          await registerCurrentDeviceForHandle(cleanedHandle, { forceUpdate: true, passkeyCredId: credIdB64 });
        } catch { /* ignore read-only */ }
      }
    }
    toast("Server-verified Passkey bound to this handle.", "success");
  } catch (err) {
    if (err?.name === "NotAllowedError" || err?.name === "AbortError") {
      if (statusEl) statusEl.textContent = "Passkey setup cancelled — you can try again anytime.";
    } else {
      if (statusEl) statusEl.textContent = err?.message || "Could not register passkey on this origin.";
    }
  }
});
document.getElementById("join-token-form")?.addEventListener("submit", (e) => {
  e.preventDefault();
  const input = document.getElementById("join-token-input");
  const raw = input?.value?.trim() || "";
  if (!raw) return;
  const parsed = parseInviteOrTokenInput(raw);
  if (parsed.token) {
    setCellToken(parsed.token, parsed.cellId || state.cellId);
  }
  if (parsed.peer && isGuestAlias(state.alias)) {
    const normPeer = normalizeAlias(parsed.peer);
    state.alias = normPeer;
    try { localStorage.setItem("sc_user_alias", normPeer); } catch { /* ignore */ }
    sendWs({ type: "presence:set", alias: normPeer });
  }
  if (parsed.invite || parsed.peer || parsed.project) {
    state.pendingInvite = {
      inviteId: parsed.invite,
      peerAlias: parsed.peer ? normalizeAlias(parsed.peer) : "",
      projectId: parsed.project,
      roomKey: "",
      redeemed: false,
    };
  }
  aliasDialog.close("token");
  if (parsed.cellId && parsed.cellId !== state.cellId) {
    switchWorkspace(parsed.cellId);
    return;
  }
  state.authError = null;
  fetchInitialFallback();
  connectWebSocket();
  toast("Access credentials applied.", "success");
});
document.getElementById("join-pair-form")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const input = document.getElementById("join-pair-handle-input");
  const resultEl = document.getElementById("join-pair-result");
  const targetHandle = normalizeAlias(input?.value || "", "");
  if (!targetHandle || isGuestAlias(targetHandle)) {
    toast("Enter your existing @handle first.", "error");
    return;
  }
  try {
    state.alias = targetHandle;
    try { localStorage.setItem("sc_user_alias", targetHandle); } catch { /* ignore */ }
    sendWs({ type: "presence:set", alias: targetHandle });
    const reg = await registerCurrentDeviceForHandle(targetHandle, { trustStatus: "pending" });
    updateChrome();
    renderView();
    if (resultEl) {
      const approvalUrl = `${location.origin}/?cell=${encodeURIComponent(state.cellId)}&shell=devices&tab=home`;
      resultEl.hidden = false;
      resultEl.innerHTML = `
        <span>${reg?.trustStatus === "pending" ? `Pairing requested for <strong class="mono">${escapeHtml(targetHandle)}</strong>.` : `Registered for <strong class="mono">${escapeHtml(targetHandle)}</strong>.`}</span>
        <button type="button" class="btn btn-secondary btn-sm" id="join-copy-approval-btn">Copy Approval Link</button>`;
      document.getElementById("join-copy-approval-btn")?.addEventListener("click", (ev) => {
        copyTextWithFeedback(approvalUrl, ev.currentTarget, "Copied Approval Link");
      });
    }
    toast(`Pairing request created for ${targetHandle}.`, "success");
  } catch (err) {
    toast(err?.message || "Could not request device pairing.", "error");
  }
});
attachAnimatedCancel(aliasDialog);
aliasDialog.addEventListener("close", () => { aliasDialog.returnValue = ""; });
aliasForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!aliasForm.checkValidity()) {
    const inp = document.getElementById("alias-input");
    if (inp) {
      inp.classList.add("user-invalid-fallback");
      inp.setAttribute("aria-invalid", "true");
      inp.focus();
    }
    return;
  }
  const aliasInp = document.getElementById("alias-input");
  aliasInp?.classList.remove("user-invalid-fallback");
  aliasInp?.removeAttribute("aria-invalid");
  const prevAlias = normalizeAlias(state.alias, "");
  const cleaned = normalizeAlias(document.getElementById("alias-input").value);
  state.alias = cleaned;
  try { localStorage.setItem("sc_user_alias", cleaned); } catch { /* ignore */ }
  if (!isGuestAlias(cleaned)) rememberSavedHandle(cleaned);
  sendWs({ type: "presence:set", alias: cleaned });

  const syncCrm = Boolean(document.getElementById("alias-sync-crm")?.checked);
  if (syncCrm && !IGNORED_SYSTEM_HANDLES.has(cleaned) && state.schema?.intents?.["core.createContact"]) {
    const cryptoId = await ensureCryptoIdentity();
    const existingNew = findContactByHandle(cleaned);
    const existingPrev = prevAlias && prevAlias !== cleaned ? findContactByHandle(prevAlias) : null;
    try {
      if (!existingNew && existingPrev && state.schema.intents["core.updateContact"]) {
        await dispatchIntent("core.updateContact", {
          contactId: existingPrev.id,
          alias: cleaned,
          type: String(existingPrev.data?.type || "peer"),
          ...(existingPrev.data?.email ? { email: String(existingPrev.data.email) } : {}),
          ...(existingPrev.data?.notes ? { notes: String(existingPrev.data.notes) } : {}),
          ...(existingPrev.data?.remoteCell ? { remoteCell: String(existingPrev.data.remoteCell) } : {}),
          ...(cryptoId?.pubKeyToken ? { signingPubKey: cryptoId.pubKeyToken } : {}),
          ...(cryptoId?.encPubKeyToken ? { encryptionPubKey: cryptoId.encPubKeyToken } : {}),
        });
      } else if (!existingNew) {
        await dispatchIntent("core.createContact", {
          alias: cleaned,
          type: cleaned.startsWith("#") ? "group" : "peer",
          ...(cryptoId?.pubKeyToken ? { signingPubKey: cryptoId.pubKeyToken } : {}),
          ...(cryptoId?.encPubKeyToken ? { encryptionPubKey: cryptoId.encPubKeyToken } : {}),
        });
      }
    } catch { /* keep handle saved locally even if space is read-only */ }
  }

  const regDevice = Boolean(document.getElementById("alias-register-device")?.checked);
  const regRowHidden = Boolean(document.getElementById("alias-register-device-row")?.hidden);
  if (regDevice && !regRowHidden && !isGuestAlias(cleaned) && state.schema?.intents?.["devices.registerDevice"]) {
    try {
      const regRes = await registerCurrentDeviceForHandle(cleaned);
      if (regRes && !regRes.reused && regRes.trustStatus === "pending") {
        toast("Device added as pending — approve it from one of your trusted devices.", "info");
      }
    } catch { /* keep handle saved even if read-only */ }
  }

  updateChrome();
  renderView();
  aliasDialog.close("saved");
  toast(`Handle set to ${cleaned}`, "success");
});

// ---------- Non-Modal Top-Layer Panels & Accessible Drag Engine (dialog Rule 2 + drag guide) ----------
function isPopoverPanelOpen(el) {
  if (!el) return false;
  try {
    if (typeof el.matches === "function" && el.matches(":popover-open")) return true;
  } catch { /* ignore */ }
  return Boolean(el.open);
}

function openPopoverPanel(el) {
  if (!el || isPopoverPanelOpen(el)) return;
  if (typeof el.showPopover === "function") {
    try {
      el.showPopover();
      return;
    } catch { /* fall through */ }
  }
  if (typeof el.show === "function" && !el.open) {
    el.show();
  }
}

function closePopoverPanel(el) {
  if (!el) return;
  if (typeof el.hidePopover === "function") {
    try {
      if (el.matches(":popover-open")) el.hidePopover();
    } catch { /* ignore */ }
  }
  if (el.open && typeof el.close === "function") {
    el.close();
  }
}

function announceSpatialMove(msg) {
  const liveEl = document.getElementById("spatial-live-announcer");
  if (!liveEl) return;
  liveEl.textContent = msg;
  setTimeout(() => {
    if (liveEl.textContent === msg) liveEl.textContent = "";
  }, 1100);
}

function wireDraggablePanel(panelEl, handleBtn, panelName, onEnterFloat) {
  if (!panelEl || !handleBtn) return;
  handleBtn.hidden = false;
  let offsetX = 0;
  let offsetY = 0;
  let startX = 0;
  let startY = 0;
  let hasMoved = false;

  const moveTo = (left, top) => {
    const maxLeft = Math.max(8, window.innerWidth - panelEl.offsetWidth - 8);
    const maxTop = Math.max(8, window.innerHeight - panelEl.offsetHeight - 8);
    panelEl.style.margin = "0";
    panelEl.style.right = "auto";
    panelEl.style.bottom = "auto";
    panelEl.style.left = `${Math.max(8, Math.min(left, maxLeft))}px`;
    panelEl.style.top = `${Math.max(8, Math.min(top, maxTop))}px`;
  };

  handleBtn.addEventListener("pointerdown", (event) => {
    const control = event.target.closest("button, input, select, textarea, a");
    if (event.button !== 0 || (control && control !== handleBtn)) return;
    const rect = panelEl.getBoundingClientRect();
    offsetX = event.clientX - rect.left;
    offsetY = event.clientY - rect.top;
    startX = event.clientX;
    startY = event.clientY;
    hasMoved = false;
    handleBtn.setPointerCapture(event.pointerId);
  });

  handleBtn.addEventListener("pointermove", (event) => {
    if (!handleBtn.hasPointerCapture(event.pointerId)) return;
    if (!hasMoved && Math.hypot(event.clientX - startX, event.clientY - startY) < 4) return;
    if (!hasMoved) {
      hasMoved = true;
      if (onEnterFloat) onEnterFloat();
    }
    handleBtn.classList.add("dragging");
    moveTo(event.clientX - offsetX, event.clientY - offsetY);
  });

  handleBtn.addEventListener("lostpointercapture", () => {
    if (handleBtn.classList.contains("dragging")) {
      handleBtn.classList.remove("dragging");
      announceSpatialMove(`${panelName} repositioned`);
    }
  });

  handleBtn.addEventListener("keydown", (event) => {
    const deltas = { ArrowLeft: [-15, 0, "moved left"], ArrowRight: [15, 0, "moved right"], ArrowUp: [0, -15, "moved up"], ArrowDown: [0, 15, "moved down"] };
    const hit = deltas[event.key];
    if (!hit) return;
    event.preventDefault();
    if (onEnterFloat) onEnterFloat();
    const rect = panelEl.getBoundingClientRect();
    moveTo(rect.left + hit[0], rect.top + hit[1]);
    announceSpatialMove(`${panelName} ${hit[2]}`);
  });

  window.addEventListener("resize", () => {
    if (!isPopoverPanelOpen(panelEl) || !panelEl.style.left) return;
    const rect = panelEl.getBoundingClientRect();
    moveTo(rect.left, rect.top);
  });
}

// ---------- Non-Modal Floating Action Composer ----------
const intentDialog = document.getElementById("intent-dialog");
const intentForm = document.getElementById("intent-form");
const intentFieldsContainer = document.getElementById("intent-form-fields");
const intentHelper = document.getElementById("intent-dialog-helper");
const intentServerError = document.getElementById("intent-form-server-error");
const intentPaneToggleBtn = document.getElementById("intent-pane-toggle-btn");
const intentPaneToggleLabel = document.getElementById("intent-pane-toggle-label");
const intentFormSidePane = document.getElementById("intent-form-side-pane");
let pendingDialogPrefill = {};

function closeIntentComposer() {
  closePopoverPanel(intentDialog);
  intentDialog?.classList.remove("has-form-side-pane");
  if (intentFormSidePane) {
    intentFormSidePane.hidden = true;
    intentFormSidePane.innerHTML = "";
  }
  state.pendingDialogIntent = null;
  pendingDialogPrefill = {};
}

function openIntentDialog(intentId, prefill = {}) {
  const intent = state.schema?.intents?.[intentId];
  if (!intent) return;

  state.pendingDialogIntent = intent;
  pendingDialogPrefill = prefill || {};
  document.getElementById("intent-dialog-title").textContent = intent.label;
  document.getElementById("intent-dialog-desc").textContent = intent.description;
  intentServerError.hidden = true;
  intentServerError.textContent = "";

  const helperSpec = formHelperRegistry.get(intentId);
  if (helperSpec) {
    intentHelper.hidden = false;
    intentHelper.innerHTML = String(helperSpec.render({ intent, prefill, state }) || "");
    if (helperSpec.mount) helperSpec.mount(intentHelper, { intent, prefill, state });
  } else {
    intentHelper.hidden = true;
    intentHelper.innerHTML = "";
  }

  const hasTargetEntityField = intent.fields.some((f) => f.name === "targetEntityId");
  const hasTargetRecordField = intent.fields.some((f) => f.name === "targetRecordId");
  const smartLinkedPicker =
    hasTargetEntityField &&
    hasTargetRecordField &&
    !(Object.hasOwn(prefill, "targetEntityId") && Object.hasOwn(prefill, "targetRecordId"));

  const targetTrait = intent.targetTraitId || "";
  const trackableEntities = smartLinkedPicker
    ? Object.values(state.schema?.entities || {}).filter(
        (e) =>
          !e.navHidden &&
          e.id !== intent.targetEntityId &&
          (!targetTrait || e.appliedTraits?.some((t) => t.traitId === targetTrait)),
      )
    : [];

  let focusedFirstVisible = false;
  const renderOneField = (field) => {
    const id = `if-${field.name}`;
    const hintId = `${id}-hint`;
    const errId = `${id}-error`;
    const isPrefilledLock =
      Object.hasOwn(prefill, field.name) &&
      (field.name === "targetEntityId" || field.name === "targetRecordId") &&
      !smartLinkedPicker;
    if (isPrefilledLock) {
      return { hidden: true, html: `<input id="${id}" name="${field.name}" type="hidden" value="${escapeHtml(String(prefill[field.name]))}">` };
    }
    const reqAttr = field.required ? "required" : "";
    const autofocus = !focusedFirstVisible ? "autofocus" : "";
    focusedFirstVisible = true;
    const descBy = field.hint ? `aria-describedby="${hintId}"` : "";
    const defaultVal = Object.hasOwn(prefill, field.name)
      ? String(prefill[field.name])
      : field.type === "date"
        ? todayIso()
        : field.defaultValue !== undefined
          ? String(field.defaultValue)
          : "";

    let controlHtml = "";
    if (smartLinkedPicker && field.name === "targetEntityId") {
      controlHtml = `<select id="${id}" name="${field.name}" ${autofocus} ${descBy} data-error="${errId}">
        <option value="">Workspace-wide (no linked record)</option>
        ${trackableEntities
          .map((e) => `<option value="${escapeHtml(e.id)}" ${e.id === defaultVal ? "selected" : ""}>${escapeHtml(e.pluralLabel)} (${escapeHtml(e.id)})</option>`)
          .join("")}
      </select>`;
    } else if (smartLinkedPicker && field.name === "targetRecordId") {
      const chosenEntity = String(prefill.targetEntityId || "");
      const recOptions = chosenEntity
        ? Object.values(state.projection?.entities?.[chosenEntity] || {})
        : [];
      const refDef = chosenEntity ? state.schema?.entities?.[chosenEntity] : null;
      controlHtml = `<select id="${id}" name="${field.name}" ${autofocus} ${descBy} data-error="${errId}">
        <option value="">${chosenEntity ? `Choose ${escapeHtml(refDef?.label || "record")}…` : "Select a linked entity first…"}</option>
        ${recOptions
          .map((rec) => `<option value="${escapeHtml(rec.id)}" ${rec.id === defaultVal ? "selected" : ""}>${escapeHtml(rec.data?.[refDef?.titleField || "alias"] || rec.id)}</option>`)
          .join("")}
      </select>`;
    } else if (field.type === "enum") {
      controlHtml = `<select id="${id}" name="${field.name}" ${reqAttr} ${autofocus} ${descBy} data-error="${errId}">
        ${(field.options || [])
          .map((opt) => `<option value="${escapeHtml(opt)}" ${opt === defaultVal ? "selected" : ""}>${escapeHtml(opt)}</option>`)
          .join("")}
      </select>`;
    } else if (field.type === "ref" && field.refTrait) {
      const traitOptions = getRecordsWithTrait(field.refTrait);
      const resolvedTraitVal =
        (defaultVal.startsWith("@") || defaultVal.startsWith("#"))
          ? traitOptions.find((opt) => normalizeAlias(opt.record.data?.[opt.def?.titleField || "alias"], "") === normalizeAlias(defaultVal, ""))?.record.id || defaultVal
          : defaultVal;
      controlHtml = `<select id="${id}" name="${field.name}" ${reqAttr} ${autofocus} ${descBy} data-error="${errId}">
        <option value="">Choose ${escapeHtml(field.label)}…</option>
        ${traitOptions
          .map((opt) => {
            const title = opt.record.data?.[opt.def?.titleField || "alias"] || opt.record.id;
            return `<option value="${escapeHtml(opt.record.id)}" ${opt.record.id === resolvedTraitVal ? "selected" : ""}>${escapeHtml(title)} (${escapeHtml(opt.entityLabel)})</option>`;
          })
          .join("")}
      </select>`;
    } else if (field.type === "ref") {
      const options = Object.values(state.projection?.entities?.[field.refEntity] || {});
      const refDef = state.schema?.entities?.[field.refEntity];
      const resolvedRefVal =
        (defaultVal.startsWith("@") || defaultVal.startsWith("#"))
          ? (field.refEntity === "core.contact"
              ? findContactByHandle(defaultVal)?.id
              : options.find((rec) => normalizeAlias(rec.data?.[refDef?.titleField || "alias"], "") === normalizeAlias(defaultVal, ""))?.id) || defaultVal
          : defaultVal;
      controlHtml = `<select id="${id}" name="${field.name}" ${reqAttr} ${autofocus} ${descBy} data-error="${errId}">
        <option value="">Choose ${escapeHtml(refDef?.label || field.label)}…</option>
        ${options
          .map((rec) => `<option value="${escapeHtml(rec.id)}" ${rec.id === resolvedRefVal ? "selected" : ""}>${escapeHtml(rec.data?.[refDef?.titleField || "alias"] || rec.id)}</option>`)
          .join("")}
      </select>`;
    } else if (field.type === "boolean") {
      const checked = defaultVal === "true" || defaultVal === "1" ? "checked" : "";
      controlHtml = `<label class="checkbox-field"><input id="${id}" name="${field.name}" type="checkbox" value="true" ${checked} ${autofocus} ${descBy} data-error="${errId}"> <span>${escapeHtml(field.hint || field.label)}</span></label>`;
    } else if (field.type === "text") {
      controlHtml = `<textarea id="${id}" name="${field.name}" rows="2" ${reqAttr} ${autofocus} ${descBy} data-error="${errId}" placeholder="${escapeHtml(field.placeholder || "")}">${escapeHtml(defaultVal)}</textarea>`;
    } else {
      const typeAttr =
        field.type === "email"
          ? "email"
          : field.type === "date"
            ? "date"
            : ["number", "integer", "currency"].includes(field.type)
              ? "number"
              : "text";
      const minAttr = field.min !== undefined ? `min="${field.min}"` : "";
      const maxAttr = field.max !== undefined ? `max="${field.max}"` : "";
      const stepAttr =
        field.type === "integer"
          ? 'step="1"'
          : field.step !== undefined
            ? `step="${field.step}"`
            : field.type === "currency"
              ? 'step="0.01"'
              : "";
      const isHandleIdentifier = field.name === "alias" || /Alias(?:es)?$/.test(field.name);
      const handleInputAttrs =
        typeAttr === "text" && isHandleIdentifier
          ? 'autocorrect="off" autocapitalize="none" spellcheck="false" data-handle-input="1"'
          : "";
      controlHtml = `<input id="${id}" name="${field.name}" type="${typeAttr}" ${reqAttr} ${autofocus} ${minAttr} ${maxAttr} ${stepAttr} ${handleInputAttrs} ${descBy} data-error="${errId}" value="${escapeHtml(defaultVal)}" placeholder="${escapeHtml(field.placeholder || "")}">`;
    }

    const errorText =
      field.type === "email"
        ? "Enter a valid email address like ops@example.com."
        : field.type === "number" || field.type === "currency" || field.type === "integer"
          ? `Enter a valid number${field.min !== undefined ? ` (at least ${field.min})` : ""}.`
          : `${field.label} is required.`;

    const fullSpan = field.type === "text" || field.type === "boolean" ? " field-full" : "";
    return {
      hidden: false,
      essential: Boolean(field.required || Object.hasOwn(prefill, field.name)),
      html: `
        <div class="field${fullSpan}">
          <label for="${id}">${escapeHtml(field.label)}${field.required ? " *" : ""}</label>
          ${field.hint ? `<span id="${hintId}" class="hint">${escapeHtml(field.hint)}</span>` : ""}
          ${controlHtml}
          <div id="${errId}" class="error-msg">
            <span role="img" aria-label="Error">⚠</span> ${escapeHtml(errorText)}
          </div>
        </div>`,
    };
  };

  const rendered = intent.fields.map(renderOneField);
  const hiddenHtml = rendered.filter((r) => r.hidden).map((r) => r.html).join("");
  const essential = rendered.filter((r) => !r.hidden && r.essential);
  const optional = rendered.filter((r) => !r.hidden && !r.essential);
  const primaryList = essential.length > 0 ? essential : optional;
  const secondaryList = essential.length > 0 ? optional : [];

  intentFieldsContainer.innerHTML = `
    ${hiddenHtml}
    <div class="composer-compact-grid">${primaryList.map((r) => r.html).join("")}</div>
    ${
      secondaryList.length > 0
        ? `<details class="optional-fields-disclosure">
            <summary>+ Optional details (${secondaryList.length})</summary>
            <div class="composer-compact-grid">${secondaryList.map((r) => r.html).join("")}</div>
          </details>`
        : ""
    }
  `;

  intentFieldsContainer.querySelectorAll("input, select, textarea").forEach((el) => {
    el.setAttribute("aria-invalid", "false");
  });

  if (smartLinkedPicker) {
    const entSel = document.getElementById("if-targetEntityId");
    const recSel = document.getElementById("if-targetRecordId");
    entSel?.addEventListener("change", () => {
      const chosen = entSel.value;
      if (!recSel) return;
      const refDef = chosen ? state.schema?.entities?.[chosen] : null;
      const recs = chosen ? Object.values(state.projection?.entities?.[chosen] || {}) : [];
      recSel.innerHTML = `<option value="">${chosen ? `Choose ${escapeHtml(refDef?.label || "record")}…` : "Select a linked entity first…"}</option>` +
        recs
          .map((r) => `<option value="${escapeHtml(r.id)}">${escapeHtml(r.data?.[refDef?.titleField || "alias"] || r.id)}</option>`)
          .join("");
      syncFormSidePane(false);
    });
    recSel?.addEventListener("change", () => syncFormSidePane(false));
  }

  intentFieldsContainer.querySelectorAll("select").forEach((sel) => {
    const fieldDef = intent.fields.find((f) => f.name === sel.name);
    if (fieldDef?.type === "ref") {
      sel.addEventListener("change", () => syncFormSidePane(false));
    }
  });

  state.formSidePaneOpen = false;
  renderIntentFormSidePane(true);

  openPopoverPanel(intentDialog);
  const firstInput = intentFieldsContainer.querySelector("input:not([type='hidden']), select, textarea");
  firstInput?.focus();
}

function syncFormSidePane(forceReset) {
  renderIntentFormSidePane(forceReset);
}

intentDialog?.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    e.stopPropagation();
    closeIntentComposer();
  }
});
intentPaneToggleBtn?.addEventListener("click", () => {
  state.formSidePaneOpen = !state.formSidePaneOpen;
  renderIntentFormSidePane(true);
});
document.getElementById("intent-dialog-close").addEventListener("click", () => closeIntentComposer());
document.getElementById("intent-cancel-btn").addEventListener("click", () => closeIntentComposer());

intentForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!state.pendingDialogIntent) return;
  if (!intentForm.checkValidity()) {
    const invalids = [...intentForm.querySelectorAll(":invalid")];
    for (const inv of invalids) {
      inv.classList.add("user-invalid-fallback");
      syncAria(inv);
    }
    const firstInvalid = invalids[0];
    if (firstInvalid) {
      const parentDetails = firstInvalid.closest("details");
      if (parentDetails) parentDetails.open = true;
      syncAria(firstInvalid, true);
      firstInvalid.focus();
    }
    return;
  }

  const fd = new FormData(intentForm);
  const payload = {};
  for (const field of state.pendingDialogIntent.fields) {
    if (field.type === "boolean") {
      payload[field.name] = fd.get(field.name) === "true";
      continue;
    }
    const raw = fd.get(field.name);
    if (raw === null || raw === "") continue;
    payload[field.name] = ["number", "integer", "currency"].includes(field.type) ? Number(raw) : String(raw);
  }

  const submitBtn = document.getElementById("intent-submit-btn");
  submitBtn.disabled = true;
  intentServerError.hidden = true;
  try {
    await dispatchIntent(state.pendingDialogIntent.id, payload);
    closeIntentComposer();
  } catch (err) {
    intentServerError.textContent = err.message;
    intentServerError.hidden = false;
  } finally {
    submitBtn.disabled = false;
  }
});

// ---------- Clean Single-Scroll Record Detail Sheet ----------
const recordDrawerEl = document.getElementById("record-drawer");
const recordDrawerBadge = document.getElementById("record-drawer-badge");
const recordDrawerTitle = document.getElementById("record-drawer-title");
const recordDrawerBackBtn = document.getElementById("record-drawer-back");
const recordDrawerActions = document.getElementById("record-drawer-actions");
const recordPanelDetails = document.getElementById("record-panel-details");
const recordPanelDiscussion = document.getElementById("record-panel-discussion");
const recordPanelActivities = document.getElementById("record-panel-activities");

function applyInspectorDockClass() {
  if (!recordDrawerEl) return;
  recordDrawerEl.classList.add("dock-right");
  recordDrawerEl.classList.remove("dock-left", "dock-float");
  const layoutBody = document.getElementById("layout-body");
  if (layoutBody) {
    const open = Boolean(state.activeInspector && isPopoverPanelOpen(recordDrawerEl));
    layoutBody.classList.toggle("has-inspector-right", open);
    layoutBody.classList.remove("has-inspector-left");
  }
}

function collectRecordLedgerMetrics(entityId, recordId) {
  const rec = state.projection?.entities?.[entityId]?.[recordId];
  const def = state.schema?.entities?.[entityId];
  const titleVal = rec ? String(rec.data?.[def?.titleField || "alias"] || "") : "";
  const metrics = [];
  for (const [regId, regDef] of Object.entries(state.schema?.registers || {})) {
    const rows = state.projection?.registers?.[regId] || [];
    for (const row of rows) {
      const v = row.values || {};
      const match =
        String(row.groupKey || "") === recordId ||
        String(v.productId || "") === recordId ||
        String(v.customerId || "") === recordId ||
        String(v.householdId || "") === recordId ||
        (titleVal && String(v.assigneeAlias || "") === titleVal);
      if (!match) continue;
      const kpis = (regDef.columns || [])
        .filter((c) => ["number", "currency", "badge"].includes(c.format))
        .slice(0, 4)
        .map((c) => ({
          label: c.label,
          value: v[c.key],
          format: c.format,
        }));
      if (kpis.length > 0) {
        metrics.push({ registerId: regId, registerLabel: regDef.label, kpis });
      }
      break;
    }
  }
  return metrics;
}

function collectLinkedRecords(entityId, recordId) {
  const linked = [];
  const seen = new Set();
  for (const [otherEid, otherDef] of Object.entries(state.schema?.entities || {})) {
    if (otherEid === "chat.message") continue;
    const refFields = (otherDef.allFields || otherDef.fields || []).filter(
      (f) => f.type === "ref" && (f.refEntity === entityId || (f.refTrait && (state.schema?.entities?.[entityId]?.appliedTraits || []).some((t) => t.traitId === f.refTrait))),
    );
    const otherFieldNames = new Set((otherDef.allFields || otherDef.fields || []).map((f) => f.name));
    const hasGenericLink = otherFieldNames.has("targetEntityId") && otherFieldNames.has("targetRecordId");
    if (refFields.length === 0 && !hasGenericLink) continue;
    const recs = Object.values(state.projection?.entities?.[otherEid] || {});
    for (const r of recs) {
      let matched = false;
      let relationLabel = otherDef.label;
      for (const f of refFields) {
        if (String(r.data?.[f.name] || "") === recordId) {
          matched = true;
          relationLabel = `${otherDef.label} · ${f.label}`;
          break;
        }
      }
      if (!matched && hasGenericLink) {
        if (
          String(r.data?.targetEntityId || "") === entityId &&
          String(r.data?.targetRecordId || "") === recordId
        ) {
          continue;
        }
      }
      if (!matched) continue;
      const key = `${otherEid}:${r.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      linked.push({
        entityId: otherEid,
        recordId: r.id,
        label: relationLabel,
        title: String(r.data?.[otherDef.titleField || "alias"] || r.id),
      });
    }
  }
  return linked.slice(0, 12);
}

function refreshRecordDrawer(preserveDraft = false) {
  if (!recordDrawerEl || !state.activeInspector) return;
  const { entityId, recordId } = state.activeInspector;
  const def = state.schema?.entities?.[entityId];
  const rec = state.projection?.entities?.[entityId]?.[recordId];
  if (!def || !rec) {
    closeRecordDrawer();
    return;
  }

  const draftEl = preserveDraft ? document.getElementById("drawer-composer-input") : null;
  const savedDraft = draftEl ? draftEl.value : "";

  const originShard = rec._originCell || parseShardedId(recordId)?.cellId || state.cellId;
  const rawOriginRecordId = rec._originId || parseShardedId(recordId)?.rawId || recordId;
  const title = String(rec.data?.[def.titleField || "alias"] || rawOriginRecordId);
  if (recordDrawerBackBtn) {
    recordDrawerBackBtn.hidden = !(state.inspectorHistory?.length > 0);
  }
  if (recordDrawerBadge) {
    recordDrawerBadge.textContent = originShard !== state.cellId ? `${def.label} · @${originShard}` : def.label;
  }
  if (recordDrawerTitle) recordDrawerTitle.textContent = title;

  // Primary contextual actions bar
  if (recordDrawerActions) {
    const actionsHtml = [];
    const pushDrawerAction = (actObj) => {
      const direct = computeDirectActionPayload(actObj);
      if (direct && actObj.intentId) {
        actionsHtml.push(
          `<button type="button" class="btn ${actObj.primary ? "btn-primary" : "btn-secondary"} btn-sm" data-drawer-direct="${escapeHtml(actObj.intentId)}" data-direct-payload="${escapeHtml(JSON.stringify(direct))}">${escapeHtml(actObj.label)}</button>`,
        );
      } else {
        actionsHtml.push(
          `<button type="button" class="btn ${actObj.primary ? "btn-primary" : "btn-secondary"} btn-sm" data-drawer-intent="${escapeHtml(actObj.intentId)}" data-prefill="${escapeHtml(JSON.stringify(actObj.prefill || {}))}">${escapeHtml(actObj.label)}</button>`,
        );
      }
    };
    for (const spec of def.rowActionIntents || []) {
      if (spec.whenField && String(rec.data?.[spec.whenField] ?? "") !== String(rec.whenValue ?? spec.whenValue ?? "")) continue;
      const intent = state.schema?.intents?.[spec.intentId];
      if (!intent) continue;
      pushDrawerAction({ label: intent.label, intentId: intent.id, prefill: { [spec.refField]: rec.id }, primary: true });
    }
    for (const act of getRecordExtraActions(entityId, rec)) {
      pushDrawerAction(act);
    }
    // Declarative append-only archive lifecycle (entity.archive in the IR)
    if (def.archive && originShard === state.cellId) {
      const archived = rec.data?.archived === true;
      const lifecycleIntentId = archived ? def.archive.restoreIntentId : def.archive.archiveIntentId;
      if (lifecycleIntentId && state.schema?.intents?.[lifecycleIntentId]) {
        actionsHtml.push(
          `<button type="button" class="btn btn-secondary btn-sm" data-drawer-direct="${escapeHtml(lifecycleIntentId)}" data-direct-payload="${escapeHtml(JSON.stringify({ [def.archive.refField]: rawOriginRecordId }))}">${archived ? "Restore" : "Archive"}</button>`,
        );
      }
    }
    if (state.schema?.entities?.["chat.message"]) {
      actionsHtml.push(
        `<button type="button" class="btn btn-secondary btn-sm" data-drawer-open-chat="1">💬 Room</button>`,
      );
    }
    const nativeShellHit = resolveNativeShellForEntity(entityId);
    const currentShell = getActiveShell();
    if (nativeShellHit && nativeShellHit.shell.id !== currentShell?.id) {
      actionsHtml.push(
        `<button type="button" class="btn btn-secondary btn-sm" data-drawer-open-shell="${escapeHtml(nativeShellHit.shell.id)}" data-drawer-open-tab="${escapeHtml(nativeShellHit.tab)}">↗ ${escapeHtml(nativeShellHit.shell.label)}</button>`,
      );
    }
    const crossSpaceEmbedToken = `[[embed:@${originShard}/${entityId}:${rawOriginRecordId}]]`;
    actionsHtml.push(
      `<span class="sc-copy-wrap"><button type="button" class="btn btn-secondary btn-sm" data-drawer-copy-embed="${escapeHtml(crossSpaceEmbedToken)}" title="Copy live cross-space embed token">⧉ @space Embed</button><span class="sc-copy-tip" role="status"></span></span>`,
    );
    const siblingSpaces = (state.workspaces || []).filter((s) => s !== originShard);
    if (siblingSpaces.length > 0) {
      actionsHtml.push(
        `<select id="drawer-send-to-space" class="omnibar-select" aria-label="Send live card to another space">
          <option value="">⇄ Send to @space…</option>
          ${siblingSpaces.map((s) => `<option value="${escapeHtml(s)}">@${escapeHtml(s)}</option>`).join("")}
        </select>`,
      );
    }
    recordDrawerActions.innerHTML = actionsHtml.join("");
    recordDrawerActions.querySelector("[data-drawer-copy-embed]")?.addEventListener("click", (e) => {
      const btn = e.currentTarget;
      copyTextWithFeedback(btn.dataset.drawerCopyEmbed || crossSpaceEmbedToken, btn, "Copied!");
    });
    recordDrawerActions.querySelector("#drawer-send-to-space")?.addEventListener("change", async (e) => {
      const sel = e.currentTarget;
      const dest = sel.value;
      sel.value = "";
      if (!dest) return;
      try {
        await sendRecordEnvelopeToSpace(entityId, recordId, dest);
      } catch (err) {
        toast(err.message, "error");
      }
    });
    recordDrawerActions.querySelector("[data-drawer-open-chat]")?.addEventListener("click", () => {
      closeRecordDrawer();
      openChatRoom({
        roomKey: `record:${entityId}:${recordId}`,
        roomLabel: title,
        scopeKind: "record",
        targetEntityId: entityId,
        targetRecordId: recordId,
        preferTab: true,
      });
    });
    recordDrawerActions.querySelector("[data-drawer-open-shell]")?.addEventListener("click", (e) => {
      const shId = e.currentTarget.dataset.drawerOpenShell;
      const shTab = e.currentTarget.dataset.drawerOpenTab || "home";
      closeRecordDrawer();
      switchShell(shId, false, shTab, { pushReturn: true });
    });
    recordDrawerActions.querySelectorAll("[data-drawer-intent]").forEach((btn) => {
      btn.addEventListener("click", () => {
        let prefill = {};
        try { prefill = JSON.parse(btn.dataset.prefill || "{}"); } catch { prefill = {}; }
        openIntentDialog(btn.dataset.drawerIntent, prefill);
      });
    });
    recordDrawerActions.querySelectorAll("[data-drawer-direct]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        let payload = {};
        try { payload = JSON.parse(btn.dataset.directPayload || "{}"); } catch { payload = {}; }
        btn.disabled = true;
        try {
          await dispatchIntent(btn.dataset.drawerDirect, payload);
        } catch (err) {
          toast(err.message, "error");
          btn.disabled = false;
        }
      });
    });
  }

  const discussionItems = getRecordDiscussionItems(entityId, recordId);

  // Section 1: Fields (click any editable value to edit inline) + Related Records
  if (recordPanelDetails) {
    if (!(preserveDraft && state.activeInspector.editing)) {
      const ledgerMetrics = collectRecordLedgerMetrics(entityId, recordId);
      const linked = collectLinkedRecords(entityId, recordId);
      const allFields = def.allFields || def.fields || [];
      const updateSpec = getEntityUpdateSpec(entityId);
      const editableFieldNames = new Set(
        (updateSpec?.intent?.fields || [])
          .filter((f) => f.name !== updateSpec?.idField)
          .map((f) => f.name),
      );
      const isEditing = Boolean(state.activeInspector.editing && updateSpec);

      const renderInlineEditorForm = () => {
        const editableFields = (updateSpec.intent.fields || []).filter((f) => f.name !== updateSpec.idField);
        return `<form id="drawer-inline-edit-form" class="record-inline-edit-form">
          ${editableFields
            .map((f) => {
              const curVal = rec.data?.[f.name] !== undefined && rec.data?.[f.name] !== null ? String(rec.data[f.name]) : f.defaultValue !== undefined ? String(f.defaultValue) : "";
              const fid = `die-${f.name}`;
              if (f.type === "enum") {
                return `<div class="record-inline-edit-row">
                  <label for="${escapeHtml(fid)}">${escapeHtml(f.label)}</label>
                  <select id="${escapeHtml(fid)}" name="${escapeHtml(f.name)}">
                    ${(f.options || []).map((opt) => `<option value="${escapeHtml(opt)}" ${opt === curVal ? "selected" : ""}>${escapeHtml(opt)}</option>`).join("")}
                  </select>
                </div>`;
              }
              if (f.type === "ref" && f.refEntity) {
                const opts = Object.values(state.projection?.entities?.[f.refEntity] || {});
                const refDef = state.schema?.entities?.[f.refEntity];
                return `<div class="record-inline-edit-row">
                  <label for="${escapeHtml(fid)}">${escapeHtml(f.label)}</label>
                  <select id="${escapeHtml(fid)}" name="${escapeHtml(f.name)}">
                    <option value="">—</option>
                    ${opts.map((r) => `<option value="${escapeHtml(r.id)}" ${r.id === curVal ? "selected" : ""}>${escapeHtml(r.data?.[refDef?.titleField || "alias"] || r.id)}</option>`).join("")}
                  </select>
                </div>`;
              }
              if (f.type === "text") {
                return `<div class="record-inline-edit-row">
                  <label for="${escapeHtml(fid)}">${escapeHtml(f.label)}</label>
                  <textarea id="${escapeHtml(fid)}" name="${escapeHtml(f.name)}" rows="2" placeholder="${escapeHtml(f.placeholder || "")}">${escapeHtml(curVal)}</textarea>
                </div>`;
              }
              const inputType = f.type === "date" ? "date" : f.type === "email" ? "email" : ["number", "integer", "currency"].includes(f.type) ? "number" : "text";
              const stepAttr = f.type === "integer" ? 'step="1"' : f.step !== undefined ? `step="${f.step}"` : f.type === "currency" ? 'step="0.01"' : "";
              return `<div class="record-inline-edit-row">
                <label for="${escapeHtml(fid)}">${escapeHtml(f.label)}${f.required ? " *" : ""}</label>
                <input id="${escapeHtml(fid)}" name="${escapeHtml(f.name)}" type="${inputType}" ${stepAttr} ${f.min !== undefined ? `min="${f.min}"` : ""} value="${escapeHtml(curVal)}" placeholder="${escapeHtml(f.placeholder || "")}" ${f.required ? "required" : ""}>
              </div>`;
            })
            .join("")}
          <div class="row-actions-cell" style="justify-content:flex-end">
            <button type="button" class="btn btn-secondary btn-sm" id="drawer-inline-cancel-btn">Cancel</button>
            <button type="submit" class="btn btn-primary btn-sm">Save</button>
          </div>
        </form>`;
      };

      const kvRows = allFields
        .map((f) => {
          const raw = rec.data?.[f.name];
          const isFieldEditable = editableFieldNames.has(f.name);
          if ((raw === undefined || raw === null || raw === "") && !isFieldEditable) return "";
          let valueHtml = "";
          if (f.type === "ref" && f.refEntity && raw) {
            const refLabel = resolveRefAlias(f.refEntity, String(raw));
            valueHtml = `<button type="button" class="record-title-btn mono" data-drawer-jump-entity="${escapeHtml(f.refEntity)}" data-drawer-jump-record="${escapeHtml(String(raw))}">${escapeHtml(refLabel)}</button>`;
          } else if (f.type === "ref" && f.refTrait && raw) {
            const hit = findRecordByTrait(f.refTrait, String(raw));
            const refLabel = resolveRefTraitAlias(f.refTrait, String(raw));
            valueHtml = hit
              ? `<button type="button" class="record-title-btn mono" data-drawer-jump-entity="${escapeHtml(hit.entityId)}" data-drawer-jump-record="${escapeHtml(String(raw))}">${escapeHtml(refLabel)}</button>`
              : escapeHtml(refLabel);
          } else {
            const fmt = f.type === "currency" ? "currency" : f.type === "number" || f.type === "integer" ? "number" : f.type === "enum" ? "badge" : f.type === "date" ? "date" : "text";
            const formatted = raw === undefined || raw === null || raw === "" ? `<span class="hint">+ Add ${escapeHtml(f.label.toLowerCase())}</span>` : formatCellValue(raw, fmt, f.name, def);
            valueHtml = isFieldEditable
              ? `<button type="button" class="record-editable-val" data-drawer-edit-field="${escapeHtml(f.name)}" title="Click to edit ${escapeHtml(f.label)}"><span>${formatted}</span><span class="record-edit-glyph" aria-hidden="true">✎</span></button>`
              : formatted;
          }
          return `<dt>${escapeHtml(f.label)}</dt><dd>${valueHtml}</dd>`;
        })
        .filter(Boolean)
        .join("");

      const customInspectorFn = inspectorRendererRegistry.get(entityId);
      let customHeroHtml = "";
      let customHeroMount = null;
      if (customInspectorFn) {
        try {
          const res = customInspectorFn(rec, def, state);
          if (typeof res === "string") {
            customHeroHtml = res;
          } else if (res && typeof res === "object") {
            customHeroHtml = String(res.html || "");
            customHeroMount = typeof res.mount === "function" ? res.mount : null;
          }
        } catch { /* isolate app renderer errors */ }
      }

      recordPanelDetails.innerHTML = `
        ${customHeroHtml ? `<div class="record-custom-hero">${customHeroHtml}</div>` : ""}
        ${ledgerMetrics
          .map(
            (m) => `<div style="margin-block-end:0.85rem">
              <div class="record-section-title">${escapeHtml(m.registerLabel)}</div>
              <div class="record-ledger-strip">
                ${m.kpis
                  .map(
                    (k) => `<div class="record-kpi-card">
                      <span class="record-kpi-label">${escapeHtml(k.label)}</span>
                      <span class="record-kpi-value mono">${formatCellValue(k.value, k.format)}</span>
                    </div>`,
                  )
                  .join("")}
              </div>
            </div>`,
          )
          .join("")}
        <div>
          ${
            isEditing
              ? renderInlineEditorForm()
              : `<dl class="record-drawer-kv">${kvRows || `<dt>Name</dt><dd class="mono">${escapeHtml(title)}</dd>`}</dl>`
          }
        </div>
        ${
          linked.length > 0
            ? `<div class="record-sheet-section" style="margin-block-start:0.85rem">
                <div class="record-section-title" style="margin:0">Related (${linked.length})</div>
                <div class="record-linked-list">
                  ${linked
                    .map(
                      (l) => `<button type="button" class="record-linked-chip" data-drawer-jump-entity="${escapeHtml(l.entityId)}" data-drawer-jump-record="${escapeHtml(l.recordId)}">
                        <span><strong class="mono">${escapeHtml(l.title)}</strong></span>
                        <span class="badge">${escapeHtml(l.label)}</span>
                      </button>`,
                    )
                    .join("")}
                </div>
              </div>`
            : ""
        }
      `;

      const enterInlineEdit = (focusFieldName = "") => {
        state.activeInspector.editing = true;
        state.activeInspector.focusField = focusFieldName;
        refreshRecordDrawer(false);
        const targetEl = focusFieldName
          ? recordPanelDetails.querySelector(`#die-${CSS.escape(focusFieldName)}`)
          : recordPanelDetails.querySelector("#drawer-inline-edit-form input, #drawer-inline-edit-form select, #drawer-inline-edit-form textarea");
        targetEl?.focus();
        targetEl?.select?.();
      };

      recordPanelDetails.querySelectorAll("[data-drawer-edit-field]").forEach((btn) => {
        btn.addEventListener("click", () => enterInlineEdit(btn.dataset.drawerEditField || ""));
      });

      const inlineForm = recordPanelDetails.querySelector("#drawer-inline-edit-form");
      if (inlineForm && updateSpec) {
        inlineForm.addEventListener("keydown", (ke) => {
          if (ke.key === "Escape") {
            ke.preventDefault();
            ke.stopPropagation();
            state.activeInspector.editing = false;
            refreshRecordDrawer(false);
          } else if (ke.key === "Enter" && ke.target?.tagName !== "TEXTAREA") {
            ke.preventDefault();
            if (isImeComposing(ke)) return;
            inlineForm.requestSubmit();
          }
        });
        recordPanelDetails.querySelector("#drawer-inline-cancel-btn")?.addEventListener("click", () => {
          state.activeInspector.editing = false;
          refreshRecordDrawer(false);
        });
        inlineForm.addEventListener("submit", async (e) => {
          e.preventDefault();
          const fd = new FormData(inlineForm);
          const patch = {};
          for (const f of updateSpec.intent.fields || []) {
            if (f.name === updateSpec.idField) continue;
            const raw = fd.get(f.name);
            patch[f.name] = raw !== null ? String(raw) : "";
          }
          const built = buildUpdatePayloadForRecord(entityId, rec, patch);
          if (!built) return;
          const saveBtn = inlineForm.querySelector('button[type="submit"]');
          if (saveBtn) saveBtn.disabled = true;
          try {
            await dispatchIntent(built.intentId, built.payload);
            state.activeInspector.editing = false;
            toast("Saved.", "success");
            refreshRecordDrawer(false);
          } catch (err) {
            toast(err.message, "error");
            if (saveBtn) saveBtn.disabled = false;
          }
        });
      }

      recordPanelDetails.querySelectorAll("[data-drawer-jump-entity]").forEach((btn) => {
        btn.addEventListener("click", () => {
          openRecordDrawer(btn.dataset.drawerJumpEntity, btn.dataset.drawerJumpRecord, "details", true);
        });
      });
      if (customHeroMount) {
        try { customHeroMount(recordPanelDetails, { rec, def, state }); } catch { /* isolate errors */ }
      }
    }
  }

  // Section 2: Follow-ups / pluggable record sections
  if (recordPanelActivities) {
    if (recordSectionRegistry.size > 0) {
      const ctx = { entityId, recordId, def, rec, state };
      const sections = Array.from(recordSectionRegistry.values())
        .filter((s) => {
          try { return Boolean(s.shouldShow(ctx)); } catch { return false; }
        })
        .sort((a, b) => a.order - b.order);
      if (sections.length === 0) {
        recordPanelActivities.innerHTML = "";
      } else {
        const keepIds = new Set(sections.map((s) => s.id));
        for (const child of Array.from(recordPanelActivities.children)) {
          const sid = child.dataset?.recordSection;
          if (!sid || !keepIds.has(sid)) child.remove();
        }
        for (const sec of sections) {
          let slot = recordPanelActivities.querySelector(`[data-record-section="${CSS.escape(sec.id)}"]`);
          if (!slot) {
            slot = document.createElement("div");
            slot.className = "record-section-slot";
            slot.dataset.recordSection = sec.id;
            recordPanelActivities.appendChild(slot);
          }
          try {
            const html = sec.render(ctx, slot);
            if (typeof html === "string") {
              slot.innerHTML = html;
            }
            if (sec.mount) sec.mount(slot, ctx);
          } catch { /* isolate record section errors */ }
        }
      }
    } else {
      recordPanelActivities.innerHTML = "";
    }
  }

  // Section 3: Inline Comments, Item Chat & Pluggable Composer Channels
  if (recordPanelDiscussion) {
    const canChat = Boolean(state.schema?.intents?.["chat.sendMessage"]);
    const canComment = Boolean(state.schema?.intents?.["core.addComment"]);
    const activeChannels = Array.from(composerChannelRegistry.values())
      .filter((ch) => {
        try {
          return Boolean(ch.isAvailable(state, { entityId, recordId, def, rec }));
        } catch {
          return false;
        }
      })
      .sort((a, b) => a.order - b.order);
    const selectedChannel = activeChannels.find(
      (ch) => ch.id === state.activeInspector?.composerMode,
    );
    const composerMode = selectedChannel
      ? selectedChannel.id
      : !canChat && !canComment && activeChannels.length > 0
        ? activeChannels[0].id
        : "chat";
    const activeChannel = activeChannels.find((ch) => ch.id === composerMode) || null;
    if (!canChat && !canComment && activeChannels.length === 0 && discussionItems.length === 0) {
      recordPanelDiscussion.innerHTML = "";
    } else {
      const timelineHtml =
        discussionItems.length === 0
          ? ""
          : `<div class="record-timeline">
              ${discussionItems
                .map((item) => {
                  if (typeof item.renderHtml === "function") {
                    try {
                      return item.renderHtml((text) => renderTextWithEmbeds(text, "record-msg-body"));
                    } catch {
                      /* fallback to generic item */
                    }
                  }
                  return `<div class="record-timeline-item">
                    <div class="record-timeline-meta">
                      ${renderHandleChip(item.authorAlias || "@peer")}
                      <span>${escapeHtml(item.createdAt ? new Date(item.createdAt).toLocaleDateString() : "")}</span>
                    </div>
                    <div class="record-timeline-body">${renderTextWithEmbeds(item.body, "record-msg-body")}</div>
                  </div>`;
                })
                .join("")}
            </div>`;

      const showChannelTabs =
        activeChannels.length > 1 || (activeChannels.length > 0 && (canChat || canComment));
      const modeSwitchHtml = showChannelTabs
        ? `<div class="record-composer-modes" role="group" aria-label="Message channel">
             ${canChat || canComment ? `<button type="button" class="filter-pill" data-drawer-compose-mode="chat" aria-pressed="${composerMode === "chat" ? "true" : "false"}">Chat</button>` : ""}
             ${activeChannels
               .map(
                 (ch) =>
                   `<button type="button" class="filter-pill" data-drawer-compose-mode="${escapeHtml(ch.id)}" aria-pressed="${composerMode === ch.id ? "true" : "false"}">${escapeHtml(ch.label)}</button>`,
               )
               .join("")}
           </div>`
        : "";
      const channelFieldsHtml = activeChannel
        ? activeChannel.renderFields({ entityId, recordId, def, rec, title, state })
        : "";
      const placeholder = activeChannel ? activeChannel.placeholder : "Add a comment…";
      const submitLabel = activeChannel ? activeChannel.submitLabel : "Comment";
      const rows = activeChannel ? activeChannel.rows : 2;
      const submitCls = activeChannel ? "btn-primary" : "btn-secondary";

      const composerHtml =
        canChat || canComment || activeChannels.length > 0
          ? `<form id="drawer-composer-form" class="record-composer" style="border:0;padding:0">
              ${modeSwitchHtml}
              ${channelFieldsHtml}
              <label for="drawer-composer-input" class="visually-hidden">${escapeHtml(placeholder)}</label>
              <textarea id="drawer-composer-input" rows="${rows}" required placeholder="${escapeHtml(placeholder)}">${escapeHtml(savedDraft)}</textarea>
              <div class="record-composer-bar" style="justify-content:flex-end">
                <button type="submit" class="btn ${submitCls} btn-sm">${escapeHtml(submitLabel)}</button>
              </div>
            </form>`
          : "";

      const sectionTitle =
        activeChannels.find((ch) => ch.sectionTitle)?.sectionTitle || "Comments";
      recordPanelDiscussion.innerHTML = `<div class="record-sheet-section">
        <div class="record-section-title" style="margin:0">${escapeHtml(sectionTitle)}${discussionItems.length > 0 ? ` (${discussionItems.length})` : ""}</div>
        ${timelineHtml}
        ${composerHtml}
      </div>`;

      recordPanelDiscussion.querySelectorAll("[data-drawer-compose-mode]").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (state.activeInspector) {
            state.activeInspector.composerMode = btn.dataset.drawerComposeMode || "chat";
          }
          refreshRecordDrawer(true);
        });
      });

      const drawerComposerForm = recordPanelDiscussion.querySelector("#drawer-composer-form");
      const drawerComposerInput = recordPanelDiscussion.querySelector("#drawer-composer-input");
      drawerComposerInput?.addEventListener("keydown", (ke) => {
        const allowEnter = activeChannel ? activeChannel.submitOnEnter : true;
        if (ke.key === "Enter" && !ke.shiftKey && allowEnter) {
          ke.preventDefault();
          if (isImeComposing(ke)) return;
          drawerComposerForm?.requestSubmit();
        }
      });
      drawerComposerForm?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const input = recordPanelDiscussion.querySelector("#drawer-composer-input");
        const body = (input?.value || "").trim();
        if (!body) return;
        const submitBtn = e.target.querySelector('button[type="submit"]');
        if (submitBtn) submitBtn.disabled = true;
        try {
          if (activeChannel) {
            const ok = await activeChannel.onSubmit({
              entityId,
              recordId,
              def,
              rec,
              title,
              state,
              panelEl: recordPanelDiscussion,
              body,
            });
            if (ok === false) {
              if (submitBtn) submitBtn.disabled = false;
              return;
            }
          } else if (canChat) {
            await dispatchIntent("chat.sendMessage", {
              roomKey: `record:${entityId}:${recordId}`,
              roomLabel: title,
              scopeKind: "record",
              targetEntityId: entityId,
              targetRecordId: recordId,
              kind: "message",
              body,
            });
          } else {
            await dispatchIntent("core.addComment", {
              targetEntityId: entityId,
              targetRecordId: recordId,
              body,
            });
          }
          if (input) input.value = "";
          refreshRecordDrawer(false);
        } catch (err) {
          toast(err.message);
          if (submitBtn) submitBtn.disabled = false;
        }
      });
    }
  }
}

function openRecordDrawer(entityId, recordId, initialTab = "details", pushHistory = false) {
  if (!recordDrawerEl || !entityId || !recordId) return;
  const def = state.schema?.entities?.[entityId];
  const rec = state.projection?.entities?.[entityId]?.[recordId];
  if (!def || !rec) {
    toast("Record not found.");
    return;
  }
  if (pushHistory && state.activeInspector) {
    state.inspectorHistory = [...(state.inspectorHistory || []), { ...state.activeInspector }];
  } else if (!pushHistory) {
    state.inspectorHistory = [];
  }
  state.activeInspector = {
    entityId,
    recordId,
    tab: initialTab || "details",
  };
  setFocus({
    entityId,
    recordId,
    ...(rec.data?.customerId || rec.data?.counterpartyRef || rec.data?.contactId
      ? { contactId: String(rec.data.customerId || rec.data.counterpartyRef || rec.data.contactId) }
      : {}),
    ...(rec.data?.householdId || rec.data?.householdRef
      ? { householdId: String(rec.data.householdId || rec.data.householdRef) }
      : {}),
  });
  applyInspectorDockClass();
  refreshRecordDrawer(false);
  openPopoverPanel(recordDrawerEl);
  applyInspectorDockClass();
  if (initialTab === "discussion") {
    document.getElementById("drawer-composer-input")?.focus();
  } else if (initialTab === "activities") {
    recordPanelActivities?.scrollIntoView({ block: "nearest" });
  }
}

function closeRecordDrawer() {
  closePopoverPanel(recordDrawerEl);
  state.activeInspector = null;
  state.inspectorHistory = [];
  applyInspectorDockClass();
}

if (recordDrawerEl) {
  applyInspectorDockClass();
  recordDrawerEl.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      closeRecordDrawer();
    }
  });
  recordDrawerEl.addEventListener("toggle", (e) => {
    if (e.newState === "closed") {
      state.activeInspector = null;
      state.inspectorHistory = [];
    }
    applyInspectorDockClass();
  });
  recordDrawerBackBtn?.addEventListener("click", () => {
    const prev = state.inspectorHistory?.pop();
    if (!prev) return;
    state.activeInspector = prev;
    refreshRecordDrawer(false);
  });
  document.getElementById("record-drawer-close")?.addEventListener("click", () => closeRecordDrawer());
}

// Safari closedby="any" light-dismiss fallback
if (!("closedBy" in HTMLDialogElement.prototype)) {
  const outsideDialog = (e, dialog) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
    let pressedOutside = false;
    dialog.addEventListener("pointerdown", (e) => { pressedOutside = outsideDialog(e, dialog); });
    dialog.addEventListener("pointerup", (e) => {
      if (pressedOutside && outsideDialog(e, dialog)) closeTopLayer(dialog);
    });
  }
}

// ---------- Legacy Comments Helper (routes directly into Unified Record Inspector) ----------
function openCommentsDialog(entityId, recordId) {
  openRecordDrawer(entityId, recordId, "discussion");
}

// ---------- Quick Jump Command Palette (Cmd/Ctrl+K) ----------
const commandDialog = document.getElementById("command-dialog");
const commandInput = document.getElementById("command-input");
const commandResults = document.getElementById("command-results");
const openCommandBtn = document.getElementById("open-command-btn");
const shortcutKbd = document.getElementById("command-shortcut-kbd");
if (shortcutKbd && /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent)) {
  shortcutKbd.textContent = "⌘K";
}

let commandFiltered = [];
let commandActiveIdx = 0;

function buildCommandItems() {
  const items = [];
  const installedApps = state.schema?.apps || [];
  const entities = Object.values(state.schema?.entities || {}).filter((e) => !e.navHidden);
  const registers = Object.values(state.schema?.registers || {});

  const eligibleShells = listEligibleShells();
  for (const sh of eligibleShells) {
    items.push({
      group: "Experiences",
      title: `${sh.label} Experience`,
      desc: sh.tagline || `Switch whole UI to ${sh.label}`,
      hint: "shell",
      run: () => switchShell(sh.id, false),
    });
  }

  if (installedApps.length > 0) {
    items.push({ group: "Views", title: "Inbox", desc: "Prioritized tasks, alerts & updates", hint: "view", run: () => navigateTo("overview") });
  }
  for (const e of entities) {
    items.push({
      group: "Views",
      title: e.pluralLabel,
      desc: e.description,
      hint: e.appId,
      run: () => navigateTo(`entity:${e.id}`),
    });
  }
  items.push({
    group: "Views",
    title: "App Stack",
    desc: `Inspect stack & catalog (${installedApps.length} installed)`,
    hint: "view",
    run: () => navigateTo("apps"),
  });
  const csCmd = collectCrossSpaceSummary();
  items.push({
    group: "Views",
    title: "Cross-Space",
    desc: `${csCmd.activeMounts.length} mounted · ${csCmd.pendingInboundEnvelopes.length} pending envelope(s) · ${csCmd.linkedRemoteSpaces.length} linked`,
    hint: "view",
    run: () => navigateTo("cross-space"),
  });
  if (registers.length > 0) {
    items.push({ group: "Views", title: "Ledgers", desc: `${registers.length} balance sheet(s)`, hint: "view", run: () => navigateTo("registers") });
  }
  items.push(
    { group: "Views", title: "History", desc: `${state.events.length} recorded changes`, hint: "view", run: () => navigateTo("events") },
    { group: "Views", title: "Settings", desc: "Appearance, access & API", hint: "view", run: () => navigateTo("schema") },
  );

  for (const [eid, eDef] of Object.entries(state.schema?.entities || {})) {
    if (eid === "chat.message") continue;
    for (const rec of Object.values(state.projection?.entities?.[eid] || {}).slice(0, 25)) {
      const title = String(rec.data?.[eDef.titleField || "alias"] || rec.id);
      const originSuffix = rec._originCell && rec._originCell !== state.cellId ? ` · @${rec._originCell}` : "";
      items.push({
        group: "Records",
        title,
        desc: `${eDef.label}${originSuffix}`,
        hint: "open",
        run: () => openRecordDrawer(eid, rec.id, "details"),
      });
    }
  }

  for (const intent of Object.values(state.schema?.intents || {})) {
    if (intent.category === "kernel" || intent.id === "core.addComment" || intent.id === "collab.updateNote") continue;
    items.push({
      group: "Actions",
      title: intent.label,
      desc: intent.description,
      hint: intent.appId,
      run: () => openIntentDialog(intent.id),
    });
  }

  const mountedSetForCmd = new Set(getActiveMountedWorkspaces());
  for (const slug of state.workspaces) {
    if (slug === state.cellId) continue;
    const isMounted = mountedSetForCmd.has(slug);
    items.push({
      group: "Spaces",
      title: `@${slug}`,
      desc: isMounted ? "Mounted · Switch space" : "Switch space",
      hint: "space",
      run: () => switchWorkspace(slug),
    });
    if (!isMounted) {
      items.push({
        group: "Spaces",
        title: `Mount @${slug}`,
        desc: `Merge @${slug} live into unified views`,
        hint: "mount",
        run: () => toggleMountWorkspace(slug),
      });
    }
  }
  items.push(
    {
      group: "Spaces",
      title: "Start Social Feed Space",
      desc: "Spin up a fresh Social-first feed, circle stories & local barter space in one click",
      hint: "1-click",
      run: () => launchQuickPackSpace("social"),
    },
    {
      group: "Spaces",
      title: "Start Friends & Projects Space",
      desc: "Spin up a fresh Friends & Acquaintances projects + chats space in one click",
      hint: "1-click",
      run: () => launchQuickPackSpace("friends"),
    },
    {
      group: "Spaces",
      title: "New space",
      desc: "Create a fresh space",
      hint: "new",
      run: () => createRandomWorkspace(),
    },
    {
      group: "Quick",
      title: "One-click invite link",
      desc: "Copy an instant join & chat link for friends or acquaintances",
      hint: "invite",
      run: () => oneClickInvite({ skipIntent: true }),
    },
    {
      group: "Quick",
      title: "Copy link",
      desc: "Copy link to this view",
      hint: "share",
      run: () => copyShareLink(),
    },
    {
      group: "Quick",
      title: "Theme: System",
      desc: `Currently ${getResolvedSystemScheme()}`,
      hint: "theme",
      run: () => { setColorSchemePreference("system"); toast("Theme set to system.", "success"); },
    },
    {
      group: "Quick",
      title: "Theme: Light",
      desc: "Use light appearance",
      hint: "theme",
      run: () => { setColorSchemePreference("light"); toast("Light theme enabled.", "success"); },
    },
    {
      group: "Quick",
      title: "Theme: Dark",
      desc: "Use dark appearance",
      hint: "theme",
      run: () => { setColorSchemePreference("dark"); toast("Dark theme enabled.", "success"); },
    },
  );
  return items;
}

function renderCommandResults() {
  if (!commandResults) return;
  const q = (commandInput?.value || "").trim().toLowerCase();
  const all = buildCommandItems();
  commandFiltered = q
    ? all.filter((it) => `${it.group} ${it.title} ${it.desc} ${it.hint}`.toLowerCase().includes(q))
    : all;
  if (commandActiveIdx >= commandFiltered.length) commandActiveIdx = 0;

  if (commandFiltered.length === 0) {
    commandResults.innerHTML = `<div class="command-empty">No matches for "${escapeHtml(commandInput.value)}".</div>`;
    return;
  }

  let lastGroup = "";
  commandResults.innerHTML = commandFiltered
    .map((it, idx) => {
      const groupHtml =
        it.group !== lastGroup
          ? `<div class="command-group-label" role="presentation">${escapeHtml(it.group)}</div>`
          : "";
      lastGroup = it.group;
      return `${groupHtml}
        <button type="button" class="command-item${idx === commandActiveIdx ? " active" : ""}" role="option" aria-selected="${idx === commandActiveIdx}" data-cmd-idx="${idx}">
          <span class="command-item-main">
            <span class="command-item-title">${escapeHtml(it.title)}</span>
            <span class="command-item-desc">${escapeHtml(it.desc)}</span>
          </span>
          <span class="kbd">${escapeHtml(it.hint)}</span>
        </button>`;
    })
    .join("");
}

function executeCommandAt(idx) {
  const item = commandFiltered[idx];
  if (!item) return;
  closeTopLayer(commandDialog);
  item.run();
}

function openCommandPalette() {
  if (!commandDialog) return;
  if (commandDialog.open) {
    closeTopLayer(commandDialog);
    return;
  }
  commandInput.value = "";
  commandActiveIdx = 0;
  renderCommandResults();
  commandDialog.showModal();
  commandInput.focus();
}

if (commandDialog) {
  attachAnimatedCancel(commandDialog);
  commandDialog.addEventListener("close", () => { commandDialog.returnValue = ""; });
  document.getElementById("command-dialog-close")?.addEventListener("click", () => closeTopLayer(commandDialog));
  openCommandBtn?.addEventListener("click", openCommandPalette);
  commandInput?.addEventListener("input", () => {
    commandActiveIdx = 0;
    renderCommandResults();
  });
  commandInput?.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (commandFiltered.length > 0) {
        commandActiveIdx = (commandActiveIdx + 1) % commandFiltered.length;
        renderCommandResults();
        commandResults.querySelector(`[data-cmd-idx="${commandActiveIdx}"]`)?.scrollIntoView({ block: "nearest" });
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (commandFiltered.length > 0) {
        commandActiveIdx = (commandActiveIdx - 1 + commandFiltered.length) % commandFiltered.length;
        renderCommandResults();
        commandResults.querySelector(`[data-cmd-idx="${commandActiveIdx}"]`)?.scrollIntoView({ block: "nearest" });
      }
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (isImeComposing(e)) return;
      executeCommandAt(commandActiveIdx);
    }
  });
  commandResults?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-cmd-idx]");
    if (btn) executeCommandAt(Number(btn.dataset.cmdIdx));
  });
}

document.addEventListener("keydown", (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    openCommandPalette();
    return;
  }
  if (
    e.key === "/" &&
    !e.metaKey &&
    !e.ctrlKey &&
    !e.altKey &&
    !document.querySelector("dialog[open]")
  ) {
    const tag = document.activeElement?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || document.activeElement?.isContentEditable) {
      return;
    }
    const searchEl = document.querySelector('#view-root input[type="search"]');
    if (searchEl) {
      e.preventDefault();
      searchEl.focus();
      searchEl.select?.();
    }
  }
});

// ---------- Generic Dock Host, Form Side-Pane Host & Built-in Block Renderers ----------
function renderWorkspaceDock() {
  const dock = document.getElementById("workspace-dock");
  if (!dock) return;
  const eligible = Array.from(dockRegistry.values()).filter((d) => {
    try { return Boolean(d.shouldShow(state)); } catch { return false; }
  });
  const active = eligible.find((d) => d.id === state.activeDockId) || eligible[0] || null;
  const showHere = Boolean(active && state.dockOpen);
  dock.hidden = !showHere;
  if (!showHere) return;
  state.activeDockId = active.id;

  const tabsHtml =
    eligible.length > 1
      ? `<div class="dock-tabs" role="tablist" aria-label="Side dock tabs">${eligible
          .map(
            (d) => `<button type="button" class="dock-tab${d.id === active.id ? " active" : ""}" role="tab" aria-selected="${d.id === active.id}" data-dock-tab="${escapeHtml(d.id)}">${escapeHtml(d.label)}</button>`,
          )
          .join("")}</div>`
      : "";

  if (dock.dataset.mountedDockId !== active.id) {
    dock.dataset.mountedDockId = active.id;
    dock.innerHTML = `${tabsHtml}<div class="dock-body"></div>`;
    dock.querySelectorAll("[data-dock-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.activeDockId = btn.dataset.dockTab;
        renderWorkspaceDock();
      });
    });
  }
  const body = dock.querySelector(".dock-body") || dock;
  active.render(body, state);
}

function renderIntentFormSidePane(forceReset = false) {
  if (!intentFormSidePane || !state.pendingDialogIntent) return;
  const eligible = Array.from(formPaneRegistry.values()).filter((p) => {
    try { return Boolean(p.shouldShow(state.pendingDialogIntent, state)); } catch { return false; }
  });
  const active = eligible.find((p) => p.id === state.activeFormPaneId) || eligible[0] || null;
  const showPane = Boolean(active && state.formSidePaneOpen);

  if (intentPaneToggleBtn) {
    intentPaneToggleBtn.hidden = eligible.length === 0;
    intentPaneToggleBtn.setAttribute("aria-pressed", String(Boolean(showPane)));
  }
  if (intentPaneToggleLabel && active) intentPaneToggleLabel.textContent = active.label;
  intentDialog.classList.toggle("has-form-side-pane", showPane);
  intentFormSidePane.hidden = !showPane;
  if (!showPane || !active) return;

  state.activeFormPaneId = active.id;
  if (intentFormSidePane.dataset.mountedPaneId !== active.id || forceReset) {
    intentFormSidePane.dataset.mountedPaneId = active.id;
    const tabsHtml =
      eligible.length > 1
        ? `<div class="dock-tabs" role="tablist">${eligible
            .map(
              (p) => `<button type="button" class="dock-tab${p.id === active.id ? " active" : ""}" role="tab" aria-selected="${p.id === active.id}" data-fpane-tab="${escapeHtml(p.id)}">${escapeHtml(p.label)}</button>`,
            )
            .join("")}</div>`
        : "";
    intentFormSidePane.innerHTML = `${tabsHtml}<div class="fpane-body"></div>`;
    intentFormSidePane.querySelectorAll("[data-fpane-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.activeFormPaneId = btn.dataset.fpaneTab;
        renderIntentFormSidePane(true);
      });
    });
  }
  const body = intentFormSidePane.querySelector(".fpane-body") || intentFormSidePane;
  active.render(body, {
    intent: state.pendingDialogIntent,
    prefill: pendingDialogPrefill,
    formEl: intentForm,
    forceReset,
    state,
  });
}

// Built-in generic block renderers (zero app names)
registerBlockRenderer("inbox", {
  label: "Dashboard Inbox",
  appliesTo: (st) => (st?.schema?.apps?.length ?? 0) > 0,
  render: () => {
    const items = buildInboxItems();
    const dismissed = getDismissedInboxKeys();
    const active = items.filter((it) => !dismissed.has(it.key)).slice(0, 12);
    if (active.length === 0) {
      return `<p class="page-desc" style="margin:0.5rem 0">All caught up — zero open alerts.</p>`;
    }
    return `<div class="inbox-list">${active.map((it) => renderInboxRowHtml(it, false)).join("")}</div>`;
  },
});

registerBlockRenderer("entity", {
  label: "Entity Records",
  appliesTo: (st) => Object.keys(st?.schema?.entities || {}).length > 0,
  render: (spec) => {
    const entityId = spec?.entityId;
    const def = state.schema?.entities?.[entityId];
    if (!def) return `<p class="page-desc">Select an installed entity.</p>`;
    const records = Object.values(state.projection?.entities?.[entityId] || {}).slice(0, 12);
    const cols = (def.effectiveListColumns || def.listColumns || []).slice(0, 3);
    const createIntent = def.createIntentId ? state.schema.intents[def.createIntentId] : null;
    return `
      <div class="block-entity">
        <div class="block-toolbar">
          <span class="badge">${records.length} ${escapeHtml(def.pluralLabel.toLowerCase())}</span>
          <div class="row-actions-cell">
            <button type="button" class="btn btn-secondary btn-sm" data-nav="entity:${escapeHtml(entityId)}">Open</button>
            ${createIntent ? `<button type="button" class="btn btn-primary btn-sm" data-intent="${escapeHtml(createIntent.id)}">${escapeHtml(createIntent.label)}</button>` : ""}
          </div>
        </div>
        ${
          records.length === 0
            ? `<p class="page-desc">No ${escapeHtml(def.pluralLabel.toLowerCase())} yet.</p>`
            : `<div class="block-record-list">
                ${records
                  .map(
                    (rec) => `<div class="block-record-row">
                      <div class="block-record-main">
                        <strong class="mono">${escapeHtml(rec.data?.[def.titleField] || rec.id)}</strong>
                        ${cols
                          .filter((c) => c.field !== def.titleField)
                          .slice(0, 2)
                          .map((c) => `<span class="activity-meta">${formatCellValue(rec.data?.[c.field], c.format, c.field, def)}</span>`)
                          .join(" ")}
                      </div>
                      <div class="row-actions-cell">
                        ${renderTraitRowWidgets(def, rec.id)}
                      </div>
                    </div>`,
                  )
                  .join("")}
              </div>`
        }
      </div>`;
  },
  mount: (el, spec) => {
    const def = state.schema?.entities?.[spec?.entityId];
    if (def) mountTraitWidgets(el, def);
  },
});

registerBlockRenderer("register", {
  label: "Ledger",
  appliesTo: (st) => Object.keys(st?.schema?.registers || {}).length > 0,
  render: (spec) => {
    const regId = spec?.registerId || Object.keys(state.schema?.registers || {})[0];
    if (!regId) return `<p class="page-desc">No ledgers installed.</p>`;
    return renderRegisterTable(regId);
  },
});

// ---------- Switchable Workspace Mode 2: Chat-First OS ----------
function getAvailableBlockChoices() {
  const choices = [];
  for (const r of blockRendererRegistry.values()) {
    if (!r.appliesTo(state)) continue;
    if (r.kind === "entity") {
      for (const ent of Object.values(state.schema?.entities || {})) {
        if (ent.navHidden) continue;
        choices.push({ id: `entity:${ent.id}`, kind: "entity", entityId: ent.id, label: ent.pluralLabel });
      }
    } else if (r.kind === "register") {
      for (const reg of Object.values(state.schema?.registers || {})) {
        choices.push({ id: `register:${reg.id}`, kind: "register", registerId: reg.id, label: `Ledger: ${reg.label}` });
      }
    } else {
      choices.push({ id: r.kind, kind: r.kind, label: r.label });
    }
  }
  return choices;
}

function renderBlockByChoice(choice) {
  if (!choice) return `<p class="page-desc">Select a block to display.</p>`;
  const renderer = blockRendererRegistry.get(choice.kind);
  if (!renderer) return `<p class="page-desc">Block unavailable.</p>`;
  return renderer.render(choice, state);
}

function mountBlockByChoice(el, choice) {
  if (!el || !choice) return;
  const renderer = blockRendererRegistry.get(choice.kind);
  if (renderer?.mount) {
    try { renderer.mount(el, choice, state); } catch { /* ignore */ }
  }
}

function wireSplitResizer(resizerEl, containerEl, onUpdate) {
  if (!resizerEl || !containerEl) return;
  const apply = (pct) => {
    const clamped = Math.max(25, Math.min(75, Math.round(pct)));
    state.workbenchSplit = clamped;
    containerEl.style.setProperty("--split-primary", `${clamped}%`);
    resizerEl.setAttribute("aria-valuenow", String(clamped));
    if (onUpdate) onUpdate(clamped);
  };
  resizerEl.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    resizerEl.setPointerCapture?.(e.pointerId);
    const onMove = (ev) => {
      const rect = containerEl.getBoundingClientRect();
      if (rect.width <= 0) return;
      apply(((ev.clientX - rect.left) / rect.width) * 100);
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  });
  resizerEl.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") { e.preventDefault(); apply((state.workbenchSplit || 58) - 4); }
    if (e.key === "ArrowRight") { e.preventDefault(); apply((state.workbenchSplit || 58) + 4); }
  });
}

function renderChatFirstWorkspace() {
  const choices = getAvailableBlockChoices().filter((c) => c.kind !== "chat");
  const primaryBlock =
    blockRendererRegistry.has("chat") && blockRendererRegistry.get("chat").appliesTo(state)
      ? { kind: "chat", roomKey: "#general", roomLabel: "#general", scopeKind: "workspace" }
      : { kind: "inbox" };
  const activeDeck = choices.find((c) => c.id === state.chatFirstDeckBlock) || choices[0] || null;
  if (activeDeck) state.chatFirstDeckBlock = activeDeck.id;
  const split = Math.max(25, Math.min(75, Number(state.workbenchSplit || 58)));

  return `
    <div class="chat-first-shell" style="--split-primary:${split}%">
      <section class="chat-first-primary card" aria-label="Primary conversation surface">
        ${renderBlockByChoice(primaryBlock)}
      </section>
      <div class="split-resizer" role="separator" aria-orientation="vertical" aria-label="Resize conversation and context deck" aria-valuemin="25" aria-valuemax="75" aria-valuenow="${split}" tabindex="0"></div>
      <aside class="chat-first-deck card" aria-label="Live context deck">
        <div class="workbench-pane-head">
          <div class="filter-pills">
            ${choices
              .slice(0, 6)
              .map(
                (c) => `<button type="button" class="filter-pill" aria-pressed="${activeDeck?.id === c.id}" data-cf-deck="${escapeHtml(c.id)}">${escapeHtml(c.label)}</button>`,
              )
              .join("")}
          </div>
        </div>
        <div class="chat-first-deck-body">
          ${renderBlockByChoice(activeDeck)}
        </div>
      </aside>
    </div>`;
}

function wireChatFirstHandlers() {
  const root = document.getElementById("view-root");
  if (!root) return;
  wireSplitResizer(root.querySelector(".split-resizer"), root.querySelector(".chat-first-shell"));
  root.querySelectorAll("[data-cf-deck]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.chatFirstDeckBlock = btn.dataset.cfDeck;
      renderView();
    });
  });
  const choices = getAvailableBlockChoices().filter((c) => c.kind !== "chat");
  const activeDeck = choices.find((c) => c.id === state.chatFirstDeckBlock) || choices[0] || null;
  mountBlockByChoice(root.querySelector(".chat-first-deck-body"), activeDeck);
}

// ---------- Switchable Workspace Mode 3: Persisted Drag-Resizable Tiling Workbench ----------
function ensureWorkbenchPanes() {
  const choices = getAvailableBlockChoices();
  if (Array.isArray(state.workbenchPanes) && state.workbenchPanes.length > 0) {
    const valid = state.workbenchPanes.filter((id) => choices.some((c) => c.id === id));
    if (valid.length > 0) return valid;
  }
  const preferred = [];
  if (choices.some((c) => c.id === "chat")) preferred.push("chat");
  if (choices.some((c) => c.id === "activities")) preferred.push("activities");
  if (choices.some((c) => c.id === "inbox")) preferred.push("inbox");
  const firstEnt = choices.find((c) => c.kind === "entity");
  if (firstEnt && !preferred.includes(firstEnt.id)) preferred.push(firstEnt.id);
  const defaultCount = state.workbenchLayout === "2-col" ? 2 : 3;
  state.workbenchPanes = preferred.length > 0 ? preferred.slice(0, defaultCount) : choices.slice(0, defaultCount).map((c) => c.id);
  return state.workbenchPanes;
}

function renderWorkbenchWorkspace() {
  const choices = getAvailableBlockChoices();
  const panes = ensureWorkbenchPanes();
  const split = Math.max(25, Math.min(75, Number(state.workbenchSplit || 50)));
  const useResizable = state.workbenchLayout === "2-col" && panes.length === 2;
  return `
    <div class="page-header">
      <div>
        <h1>Tiling Workbench</h1>
        <p class="page-desc">Arrange any installed apps, live chat, activities, ledgers, and records side-by-side — save the layout directly to this workspace.</p>
      </div>
      <div class="header-actions">
        <div class="slot-switcher" role="group" aria-label="Workbench layout">
          <button type="button" class="slot-btn${state.workbenchLayout === "2-col" ? " active" : ""}" data-wb-layout="2-col">2-Col</button>
          <button type="button" class="slot-btn${state.workbenchLayout === "3-col" ? " active" : ""}" data-wb-layout="3-col">3-Col</button>
          <button type="button" class="slot-btn${state.workbenchLayout === "grid" ? " active" : ""}" data-wb-layout="grid">2×2</button>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" id="wb-save-layout-btn">Save Layout</button>
        <button type="button" class="btn btn-primary btn-sm" id="wb-add-pane-btn">+ Add Pane</button>
      </div>
    </div>
    <div class="workbench-grid layout-${escapeHtml(state.workbenchLayout)}${useResizable ? " is-resizable" : ""}"${useResizable ? ` style="--split-primary:${split}%"` : ""}>
      ${panes
        .map((choiceId, idx) => {
          const choice = choices.find((c) => c.id === choiceId) || choices[0];
          const divider =
            useResizable && idx === 0
              ? `<div class="split-resizer" role="separator" aria-orientation="vertical" aria-label="Resize workbench panes" aria-valuemin="25" aria-valuemax="75" aria-valuenow="${split}" tabindex="0"></div>`
              : "";
          return `<section class="workbench-pane card" data-wb-pane-idx="${idx}">
            <div class="workbench-pane-head">
              <select class="inbox-entity-select" data-wb-select-idx="${idx}" aria-label="Select pane block">
                ${choices
                  .map(
                    (c) => `<option value="${escapeHtml(c.id)}" ${c.id === choice?.id ? "selected" : ""}>${escapeHtml(c.label)}</option>`,
                  )
                  .join("")}
              </select>
              ${panes.length > 1 ? `<button type="button" class="icon-btn" data-wb-remove-idx="${idx}" aria-label="Remove pane">✕</button>` : ""}
            </div>
            <div class="workbench-pane-body" data-wb-body-idx="${idx}">
              ${renderBlockByChoice(choice)}
            </div>
          </section>${divider}`;
        })
        .join("")}
    </div>`;
}

function wireWorkbenchHandlers() {
  const root = document.getElementById("view-root");
  if (!root) return;
  const choices = getAvailableBlockChoices();
  const panes = ensureWorkbenchPanes();
  panes.forEach((choiceId, idx) => {
    const choice = choices.find((c) => c.id === choiceId) || choices[0];
    mountBlockByChoice(root.querySelector(`[data-wb-body-idx="${idx}"]`), choice);
  });
  wireSplitResizer(root.querySelector(".split-resizer"), root.querySelector(".workbench-grid.is-resizable"));
  root.querySelectorAll("[data-wb-layout]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const nextLayout = btn.dataset.wbLayout || "2-col";
      state.workbenchLayout = nextLayout;
      if (nextLayout === "2-col" && Array.isArray(state.workbenchPanes) && state.workbenchPanes.length > 2) {
        state.workbenchPanes = state.workbenchPanes.slice(0, 2);
      } else if (nextLayout === "3-col" && Array.isArray(state.workbenchPanes) && state.workbenchPanes.length < 3) {
        const extra = choices.find((c) => !state.workbenchPanes.includes(c.id));
        if (extra) state.workbenchPanes = [...state.workbenchPanes, extra.id];
      }
      renderView();
    });
  });
  root.querySelector("#wb-save-layout-btn")?.addEventListener("click", async () => {
    try {
      await dispatchIntent("kernel.configureUi", {
        workspaceMode: "workbench",
        workbenchLayout: state.workbenchLayout,
        workbenchPanes: panes.join(","),
        workbenchSplit: Math.max(20, Math.min(80, Math.round(Number(state.workbenchSplit || 50)))),
      });
      toast("Workbench layout saved to workspace history.", "success");
    } catch (err) {
      toast(err.message);
    }
  });
  root.querySelector("#wb-add-pane-btn")?.addEventListener("click", () => {
    const next = choices.find((c) => !panes.includes(c.id)) || choices[0];
    if (next) {
      state.workbenchPanes = [...panes, next.id];
      renderView();
    }
  });
  root.querySelectorAll("[data-wb-select-idx]").forEach((sel) => {
    sel.addEventListener("change", () => {
      const idx = Number(sel.dataset.wbSelectIdx);
      state.workbenchPanes = panes.map((id, i) => (i === idx ? sel.value : id));
      renderView();
    });
  });
  root.querySelectorAll("[data-wb-remove-idx]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.dataset.wbRemoveIdx);
      state.workbenchPanes = panes.filter((_id, i) => i !== idx);
      renderView();
    });
  });
}

// =========================================================================
// BUILT-IN UNIVERSAL WHOLE-UI SHELLS: Treasury Cockpit & Split Canvas
// =========================================================================
registerShell("treasury", {
  appId: "kernel",
  label: "Treasury & Ledgers",
  tagline: "Financial, mutual-credit, stock & pool balances with quick ledger postings",
  priority: 76,
  accent: "#0f766e",
  accentDark: "#2dd4bf",
  claimedEntities: [],
  appliesTo: (st) => Object.keys(st?.schema?.registers || {}).length > 0,
  render(_st, ctx) {
    const regDefs = Object.values(state.schema?.registers || {});
    const registerIntents = Object.values(state.schema?.intents || {}).filter((i) => i.category === "register");
    let activeTab = ctx.tab || "home";
    let mountView = "";
    if (ctx.requestedView && ctx.requestedView !== "registers") {
      activeTab = `ext:${ctx.requestedView}`;
      mountView = ctx.requestedView;
    } else if (activeTab.startsWith("ext:")) {
      mountView = activeTab.slice(4);
    } else if (activeTab === "inbox") {
      mountView = "overview";
    }

    const selectedReg = activeTab.startsWith("reg:") ? activeTab.slice(4) : "";
    const visibleRegs = selectedReg ? regDefs.filter((r) => r.id === selectedReg) : regDefs;

    return `
      <div class="has-bottom-nav" style="display:flex;flex-direction:column;min-block-size:calc(100dvh - 2.6rem)" data-treasury-mount="${escapeHtml(mountView)}">
        <header class="shell-subbar">
          <nav class="shell-pill-nav row-actions-cell" style="flex-wrap:wrap" aria-label="Treasury navigation">
            <button type="button" class="filter-pill" data-shell-tab="home"${activeTab === "home" ? ' aria-current="page"' : ""}>All Ledgers (${regDefs.length})</button>
            ${regDefs
              .map((r) => {
                const tid = `reg:${r.id}`;
                return `<button type="button" class="filter-pill" data-shell-tab="${escapeHtml(tid)}"${activeTab === tid ? ' aria-current="page"' : ""}>${escapeHtml(r.label)}</button>`;
              })
              .join("")}
          </nav>
          ${
            registerIntents.length > 0 && !mountView
              ? `<div class="row-actions-cell" style="flex-wrap:wrap">
                  ${registerIntents
                    .slice(0, 4)
                    .map((i) => `<button type="button" class="btn btn-secondary btn-sm" data-intent="${escapeHtml(i.id)}">+ ${escapeHtml(i.label)}</button>`)
                    .join("")}
                </div>`
              : ""
          }
        </header>

        <div style="max-inline-size:1320px;inline-size:100%;margin-inline:auto;padding:1rem 1.25rem 2.5rem;display:flex;flex-direction:column;gap:0.9rem">
          ${
            mountView
              ? `<div id="treasury-shell-mount" class="shell-stage-container"></div>`
              : `<div class="ledger-cockpit-grid">
                  ${visibleRegs.map((r) => renderRegisterTable(r.id)).join("")}
                </div>`
          }
        </div>
        <nav class="shell-bottom-nav" aria-label="Treasury mobile navigation">
          <button type="button" data-shell-tab="home"${activeTab === "home" ? ' aria-current="page"' : ""}>
            <span>All (${regDefs.length})</span>
          </button>
          ${regDefs
            .slice(0, 3)
            .map((r) => {
              const tid = `reg:${r.id}`;
              const shortLabel = String(r.label || r.id).split(/\s+/)[0];
              return `<button type="button" data-shell-tab="${escapeHtml(tid)}"${activeTab === tid ? ' aria-current="page"' : ""}><span>${escapeHtml(shortLabel)}</span></button>`;
            })
            .join("")}
        </nav>
      </div>`;
  },
  mount(root) {
    const mv = root.querySelector("[data-treasury-mount]")?.dataset?.treasuryMount || "";
    if (mv) {
      mountSurface(root.querySelector("#treasury-shell-mount"), mv);
    }
  },
});

registerShell("canvas", {
  appId: "kernel",
  label: "Split Canvas",
  tagline: "Multi-pane side-by-side spatial workbench for wide monitors",
  priority: 72,
  accent: "#334155",
  accentDark: "#94a3b8",
  claimedEntities: [],
  appliesTo: (st) => (st?.schema?.apps?.length ?? 0) >= 2,
  render() {
    const panes = ensureWorkbenchPanes();
    const choices = getAvailableBlockChoices();
    const activeIdx = Math.max(0, Math.min(panes.length - 1, Number(state.workbenchMobilePaneIdx || 0)));
    const navItems = panes.slice(0, 3).map((choiceId, idx) => {
      const choice = choices.find((c) => c.id === choiceId);
      const shortLabel = String(choice?.label || `Pane ${idx + 1}`).split(/\s+/)[0].slice(0, 12);
      return {
        label: shortLabel,
        active: idx === activeIdx,
        attrs: `data-wb-focus-pane="${idx}"`,
      };
    });
    navItems.push({ label: "+ Pane", active: false, attrs: 'data-wb-mobile-add="1"' });
    return `<div class="canvas-shell has-bottom-nav" data-wb-mobile-active="${activeIdx}" style="max-inline-size:1480px;inline-size:100%;margin-inline:auto;padding:1rem 1.25rem 2.5rem">
      ${renderWorkbenchWorkspace()}
      ${renderShellBottomNav(navItems, "Split Canvas mobile navigation")}
    </div>`;
  },
  mount(root) {
    wireWorkbenchHandlers();
    root.querySelectorAll("[data-wb-focus-pane]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.wbFocusPane || 0);
        state.workbenchMobilePaneIdx = idx;
        const shellEl = root.querySelector(".canvas-shell");
        if (shellEl) shellEl.dataset.wbMobileActive = String(idx);
        root.querySelectorAll("[data-wb-focus-pane]").forEach((b) => {
          if (Number(b.dataset.wbFocusPane) === idx) b.setAttribute("aria-current", "page");
          else b.removeAttribute("aria-current");
        });
        root.querySelector(`[data-wb-pane-idx="${idx}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });
    root.querySelector("[data-wb-mobile-add]")?.addEventListener("click", () => {
      root.querySelector("#wb-add-pane-btn")?.click();
    });
  },
});

// ---------- Global Chrome ----------
document.getElementById("toggle-dock-btn")?.addEventListener("click", () => {
  state.dockOpen = !state.dockOpen;
  updateChrome();
});
document.getElementById("workspace-mode-switcher")?.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-workspace-mode]");
  if (btn) {
    setWorkspaceMode(btn.dataset.workspaceMode);
    hideWorkspacePopover(false);
  }
});
document.getElementById("popover-alias-btn")?.addEventListener("click", () => {
  hideWorkspacePopover(false);
  openJoinDialog({ mode: "join" });
});

// ---------- Delegated @handle Click-to-360° & Universal @Typeahead ----------
document.addEventListener("click", (e) => {
  const chip = e.target.closest?.("[data-handle-jump]");
  if (!chip) return;
  const targetHandle = chip.dataset.handleJump;
  if (!targetHandle) return;
  e.preventDefault();
  closeMentionPopover();
  openOrClaimHandle(targetHandle, { preferShell: chip.dataset.handleShell === "1" });
});

const handleMentionPopover = document.getElementById("handle-mention-popover");
let mentionState = {
  targetEl: null,
  replaceStart: 0,
  replaceEnd: 0,
  candidates: [],
  activeIndex: 0,
};

function closeMentionPopover() {
  mentionState.targetEl = null;
  mentionState.candidates = [];
  mentionState.activeIndex = 0;
  if (handleMentionPopover) {
    closePopoverPanel(handleMentionPopover);
    handleMentionPopover.innerHTML = "";
  }
}

function getHandleAutocompleteCandidates(query) {
  const q = String(query || "").toLowerCase();
  const seen = new Set();
  const out = [];
  const contacts = Object.values(state.projection?.entities?.["core.contact"] || {});
  for (const c of contacts) {
    const alias = normalizeAlias(c.data?.alias, "");
    if (!alias || seen.has(alias)) continue;
    seen.add(alias);
    const online = isHandleOnline(alias);
    const prior = String(c.data?.previousAliases || "");
    if (!q || alias.slice(1).includes(q) || prior.toLowerCase().includes(q)) {
      out.push({
        alias,
        meta: `${c.data?.type || "peer"}${online ? " · Online" : ""}`,
        claimed: true,
        online,
      });
    }
  }
  for (const d of collectDiscoveredHandles()) {
    if (seen.has(d.alias)) continue;
    seen.add(d.alias);
    if (!q || d.alias.slice(1).includes(q)) {
      out.push({
        alias: d.alias,
        meta: `${d.isOnline ? "Online · " : ""}unclaimed`,
        claimed: false,
        online: d.isOnline,
      });
    }
  }
  return out
    .sort((a, b) => Number(b.online) - Number(a.online) || Number(b.claimed) - Number(a.claimed) || a.alias.localeCompare(b.alias))
    .slice(0, 7);
}

function isEligibleMentionInput(el) {
  if (!el || el.disabled || el.readOnly) return false;
  if (el.tagName === "TEXTAREA") return true;
  if (el.tagName !== "INPUT") return false;
  const type = (el.getAttribute("type") || "text").toLowerCase();
  if (type !== "text") return false;
  const id = el.id || "";
  if (id === "alias-input" || id === "workspace-alias-input" || id === "command-input" || id === "dir-q-alias" || id === "crm-new-handle") {
    return false;
  }
  return true;
}

function detectMentionTokenAtCaret(el) {
  const val = String(el.value || "");
  const caret = typeof el.selectionStart === "number" ? el.selectionStart : val.length;
  const before = val.slice(0, caret);
  const match = /(^|[\s,([{"'])(@[a-zA-Z0-9_.-]{0,30})$/.exec(before);
  if (!match) return null;
  const token = match[2];
  const start = caret - token.length;
  return { query: token.slice(1), start, end: caret };
}

function renderMentionPopover() {
  if (!handleMentionPopover || !mentionState.targetEl || mentionState.candidates.length === 0) {
    closeMentionPopover();
    return;
  }
  handleMentionPopover.innerHTML = mentionState.candidates
    .map((cand, idx) => {
      const sel = idx === mentionState.activeIndex;
      return `<button type="button" role="option" class="handle-mention-option" data-mention-idx="${idx}" aria-selected="${sel ? "true" : "false"}">
        <span class="row-actions-cell" style="gap:0.35rem;min-inline-size:0">
          ${cand.online ? '<span class="sc-handle-live-dot" aria-hidden="true"></span>' : ""}
          <strong class="mono">${escapeHtml(cand.alias)}</strong>
        </span>
        <span class="activity-meta" style="font-size:0.72rem">${escapeHtml(cand.meta)}</span>
      </button>`;
    })
    .join("");

  if (!isPopoverPanelOpen(handleMentionPopover)) {
    openPopoverPanel(handleMentionPopover);
  } else if (typeof handleMentionPopover.hidePopover === "function" && typeof handleMentionPopover.showPopover === "function") {
    // Re-promote above any active modal dialog in top-layer order if needed
  }

  const rect = mentionState.targetEl.getBoundingClientRect();
  const popRect = handleMentionPopover.getBoundingClientRect();
  const popH = popRect.height || 180;
  const popW = popRect.width || 240;
  const spaceBelow = window.innerHeight - rect.bottom;
  const top = spaceBelow >= popH + 12 ? rect.bottom + 4 : Math.max(8, rect.top - popH - 4);
  const left = Math.max(8, Math.min(rect.left, window.innerWidth - popW - 8));
  handleMentionPopover.style.top = `${Math.round(top)}px`;
  handleMentionPopover.style.left = `${Math.round(left)}px`;
}

function applyMentionSelection(idx) {
  const el = mentionState.targetEl;
  const cand = mentionState.candidates[idx];
  if (!el || !cand) {
    closeMentionPopover();
    return;
  }
  const val = String(el.value || "");
  const isHandleOnlyField = Boolean(el.dataset?.handleInput) && !String(el.name || "").endsWith("Aliases");
  const suffix = isHandleOnlyField ? "" : " ";
  const nextVal = val.slice(0, mentionState.replaceStart) + cand.alias + suffix + val.slice(mentionState.replaceEnd);
  const nextCaret = mentionState.replaceStart + cand.alias.length + suffix.length;
  el.value = nextVal;
  closeMentionPopover();
  el.focus();
  if (typeof el.setSelectionRange === "function") {
    try { el.setSelectionRange(nextCaret, nextCaret); } catch { /* ignore */ }
  }
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

document.addEventListener("input", (e) => {
  if (isImeComposing(e)) return;
  const el = e.target;
  if (!isEligibleMentionInput(el)) return;
  const hit = detectMentionTokenAtCaret(el);
  if (!hit) {
    if (mentionState.targetEl === el) closeMentionPopover();
    return;
  }
  const candidates = getHandleAutocompleteCandidates(hit.query);
  if (candidates.length === 0) {
    closeMentionPopover();
    return;
  }
  mentionState.targetEl = el;
  mentionState.replaceStart = hit.start;
  mentionState.replaceEnd = hit.end;
  mentionState.candidates = candidates;
  mentionState.activeIndex = 0;
  renderMentionPopover();
});

document.addEventListener(
  "keydown",
  (e) => {
    if (!mentionState.targetEl || mentionState.candidates.length === 0 || !isPopoverPanelOpen(handleMentionPopover)) return;
    if (isImeComposing(e)) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      mentionState.activeIndex = (mentionState.activeIndex + 1) % mentionState.candidates.length;
      renderMentionPopover();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      mentionState.activeIndex = (mentionState.activeIndex - 1 + mentionState.candidates.length) % mentionState.candidates.length;
      renderMentionPopover();
    } else if (e.key === "Enter" || e.key === "Tab") {
      e.preventDefault();
      e.stopPropagation();
      applyMentionSelection(mentionState.activeIndex);
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      closeMentionPopover();
    }
  },
  true,
);

handleMentionPopover?.addEventListener("pointerdown", (e) => {
  const opt = e.target.closest?.("[data-mention-idx]");
  if (!opt) return;
  e.preventDefault();
  applyMentionSelection(Number(opt.dataset.mentionIdx || 0));
});

document.addEventListener("focusout", (e) => {
  if (mentionState.targetEl && e.target === mentionState.targetEl) {
    setTimeout(() => {
      if (document.activeElement !== mentionState.targetEl && !handleMentionPopover?.contains(document.activeElement)) {
        closeMentionPopover();
      }
    }, 120);
  }
});
document.getElementById("share-link-btn").addEventListener("click", () => {
  hideWorkspacePopover(false);
  copyShareLink();
});
document.querySelectorAll("[data-nav]").forEach((btn) => {
  btn.addEventListener("click", () => {
    hideWorkspacePopover(false);
    navigateTo(btn.dataset.nav);
  });
});

// Contextual domain switcher & experience switcher popovers
const shellSwitcherBtn = document.getElementById("shell-switcher-btn");
const shellSwitcherPopover = document.getElementById("shell-switcher-popover");
const shellReturnBtn = document.getElementById("shell-return-btn");
if (shellReturnBtn) {
  shellReturnBtn.addEventListener("click", () => popShellReturn());
}
if (shellSwitcherPopover && shellSwitcherBtn) {
  shellSwitcherPopover.addEventListener("toggle", (e) => {
    const isOpen = e.newState === "open";
    shellSwitcherBtn.setAttribute("aria-expanded", isOpen ? "true" : "false");
    if (isOpen && !CSS.supports("position-area: block-end")) {
      const tr = shellSwitcherBtn.getBoundingClientRect();
      const pr = shellSwitcherPopover.getBoundingClientRect();
      shellSwitcherPopover.style.left = `${Math.max(8, Math.min(tr.left, window.innerWidth - pr.width - 8))}px`;
      shellSwitcherPopover.style.top = `${tr.bottom + 6}px`;
    }
  });
  shellSwitcherPopover.addEventListener("click", (e) => {
    const toggleAddBtn = e.target.closest("[data-toggle-add-experiences]");
    if (toggleAddBtn) {
      e.stopPropagation();
      state.showAddExperiencesMenu = !state.showAddExperiencesMenu;
      updateChrome();
      shellSwitcherPopover.querySelector("[data-toggle-add-experiences]")?.focus();
      return;
    }
    const chooseBtn = e.target.closest("[data-choose-shell]");
    if (chooseBtn) {
      if (typeof shellSwitcherPopover.hidePopover === "function" && shellSwitcherPopover.matches(":popover-open")) {
        shellSwitcherPopover.hidePopover();
      }
      switchShell(chooseBtn.dataset.chooseShell, false, "", { clearReturn: true });
      return;
    }
    const activateBtn = e.target.closest("[data-activate-shell-app]");
    if (activateBtn) {
      if (typeof shellSwitcherPopover.hidePopover === "function" && shellSwitcherPopover.matches(":popover-open")) {
        shellSwitcherPopover.hidePopover();
      }
      activateCatalogExperience(activateBtn.dataset.activateShellApp, activateBtn.dataset.activateShellId);
      return;
    }
    const pinBtn = e.target.closest("[data-pin-shell]");
    if (pinBtn) {
      if (typeof shellSwitcherPopover.hidePopover === "function" && shellSwitcherPopover.matches(":popover-open")) {
        shellSwitcherPopover.hidePopover();
      }
      switchShell(pinBtn.dataset.pinShell, true, "", { clearReturn: true });
      return;
    }
    const navBtn = e.target.closest("[data-nav]");
    if (navBtn) {
      if (typeof shellSwitcherPopover.hidePopover === "function" && shellSwitcherPopover.matches(":popover-open")) {
        shellSwitcherPopover.hidePopover();
      }
      navigateTo(navBtn.dataset.nav);
    }
  });
}

function positionAnchoredPopoverFallback(triggerEl, popoverEl, align = "start") {
  if (!triggerEl || !popoverEl || CSS.supports("position-area: block-end")) return;
  const tr = triggerEl.getBoundingClientRect();
  const pr = popoverEl.getBoundingClientRect();
  const margin = 8;
  const gap = 6;
  const rawLeft = align === "end" ? tr.right - pr.width : tr.left;
  let left = Math.max(margin, Math.min(rawLeft, window.innerWidth - pr.width - margin));
  let top = tr.bottom + gap;
  if (top + pr.height > window.innerHeight - margin && tr.top - gap - pr.height >= margin) {
    top = tr.top - gap - pr.height;
  }
  popoverEl.style.left = `${left}px`;
  popoverEl.style.top = `${top}px`;
}

async function handleCellActionClick(e, closePop) {
  const navBtn = e.target.closest("[data-nav]");
  if (navBtn) {
    closePop();
    navigateTo(navBtn.dataset.nav);
    return true;
  }
  const shellBtn = e.target.closest("[data-stack-open-shell]");
  if (shellBtn) {
    closePop();
    switchShell(shellBtn.dataset.stackOpenShell, false, "", { pushReturn: true });
    return true;
  }
  const mountBtn = e.target.closest("[data-cs-mount]");
  if (mountBtn) {
    e.stopPropagation();
    toggleMountWorkspace(mountBtn.dataset.csMount);
    return true;
  }
  const unmountAllBtn = e.target.closest("[data-cs-unmount-all]");
  if (unmountAllBtn) {
    e.stopPropagation();
    state.mountedWorkspaces = [];
    saveMountedWorkspaces([]);
    syncMountedWorkspaces();
    rebuildEffectiveState();
    syncUrlViewAndSplit(true);
    updateChrome();
    renderView();
    toast("Scoped to primary space only.", "info");
    return true;
  }
  const switchBtn = e.target.closest("[data-cs-switch]");
  if (switchBtn) {
    closePop();
    switchWorkspace(switchBtn.dataset.csSwitch);
    return true;
  }
  const resolveBtn = e.target.closest("[data-cs-resolve-env]");
  if (resolveBtn) {
    e.stopPropagation();
    const envId = resolveBtn.dataset.csResolveEnv;
    const action = resolveBtn.dataset.csResolveAction || "accept";
    resolveBtn.disabled = true;
    try {
      await resolveInboundEnvelope(envId, action);
      updateChrome();
      renderView();
    } catch (err) {
      toast(err.message || "Could not resolve envelope.", "error");
      resolveBtn.disabled = false;
    }
    return true;
  }
  return false;
}

if (workspacePopover) {
  workspacePopover.addEventListener("click", (e) => {
    if (e.target.closest("#workspace-stack-section, #workspace-cross-space-section")) {
      handleCellActionClick(e, () => hideWorkspacePopover(false));
    }
  });
}

const cellAlertBtnEl = document.getElementById("cell-alert-btn");
const cellAlertPopoverEl = document.getElementById("cell-alert-popover");
if (cellAlertBtnEl && cellAlertPopoverEl) {
  cellAlertPopoverEl.addEventListener("toggle", (e) => {
    const isOpen = e.newState === "open";
    cellAlertBtnEl.setAttribute("aria-expanded", isOpen ? "true" : "false");
    if (isOpen) positionAnchoredPopoverFallback(cellAlertBtnEl, cellAlertPopoverEl, "start");
  });
  cellAlertPopoverEl.addEventListener("click", (e) => {
    handleCellActionClick(e, () => {
      if (typeof cellAlertPopoverEl.hidePopover === "function" && cellAlertPopoverEl.matches(":popover-open")) {
        cellAlertPopoverEl.hidePopover();
      }
    });
  });
}

const domainSwitcherBtn = document.getElementById("domain-switcher-btn");
const domainSwitcherPopover = document.getElementById("domain-switcher-popover");
if (domainSwitcherPopover && domainSwitcherBtn) {
  domainSwitcherPopover.addEventListener("toggle", (e) => {
    const isOpen = e.newState === "open";
    domainSwitcherBtn.setAttribute("aria-expanded", isOpen ? "true" : "false");
    if (isOpen && !CSS.supports("position-area: block-end")) {
      const tr = domainSwitcherBtn.getBoundingClientRect();
      const pr = domainSwitcherPopover.getBoundingClientRect();
      domainSwitcherPopover.style.left = `${Math.max(8, Math.min(tr.left, window.innerWidth - pr.width - 8))}px`;
      domainSwitcherPopover.style.top = `${tr.bottom + 6}px`;
    }
  });
  domainSwitcherPopover.addEventListener("click", (e) => {
    const splitBtn = e.target.closest("[data-pop-split]");
    if (splitBtn) {
      if (typeof domainSwitcherPopover.hidePopover === "function" && domainSwitcherPopover.matches(":popover-open")) {
        domainSwitcherPopover.hidePopover();
      }
      toggleSplitView(splitBtn.dataset.popSplit);
      return;
    }
    const btn = e.target.closest("[data-nav]");
    if (!btn) return;
    if (typeof domainSwitcherPopover.hidePopover === "function" && domainSwitcherPopover.matches(":popover-open")) {
      domainSwitcherPopover.hidePopover();
    }
    navigateTo(btn.dataset.nav);
  });
}

// Scroll-state query fallback for auto-hiding compact sticky bars (content-first-noise-reduction)
if (!CSS.supports("container-type", "scroll-state")) {
  let lastY = window.scrollY;
  window.addEventListener(
    "scroll",
    () => {
      const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      const y = Math.max(0, Math.min(window.scrollY, maxScroll));
      if (y === lastY) return;
      for (const bar of document.querySelectorAll(".topbar, .proj-portal-topbar, .sc-site-masthead")) {
        bar.classList.toggle("is-hidden", y > lastY && y > (bar.offsetHeight || 48));
      }
      lastY = y;
    },
    { passive: true },
  );
}

// Global Quick Capture (+) popover & keyboard-first triage (C, J/K, Enter, E)
const quickCreateBtn = document.getElementById("quick-create-btn");
const quickCreatePopover = document.getElementById("quick-create-popover");
if (quickCreatePopover && quickCreateBtn) {
  quickCreatePopover.addEventListener("toggle", (e) => {
    const isOpen = e.newState === "open";
    quickCreateBtn.setAttribute("aria-expanded", isOpen ? "true" : "false");
    if (isOpen && !CSS.supports("position-area: block-end")) {
      const tr = quickCreateBtn.getBoundingClientRect();
      const pr = quickCreatePopover.getBoundingClientRect();
      quickCreatePopover.style.left = `${Math.max(8, Math.min(tr.right - pr.width, window.innerWidth - pr.width - 8))}px`;
      quickCreatePopover.style.top = `${tr.bottom + 6}px`;
    }
  });
  quickCreatePopover.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-qc-intent]");
    if (!btn) return;
    if (typeof quickCreatePopover.hidePopover === "function" && quickCreatePopover.matches(":popover-open")) {
      quickCreatePopover.hidePopover();
    }
    openIntentDialog(btn.dataset.qcIntent);
  });
}

const presenceOverflowTrigger = document.getElementById("presence-overflow-btn");
const presencePopover = document.getElementById("presence-popover");
if (presencePopover && presenceOverflowTrigger) {
  presencePopover.addEventListener("toggle", (e) => {
    const isOpen = e.newState === "open";
    presenceOverflowTrigger.setAttribute("aria-expanded", isOpen ? "true" : "false");
    if (isOpen && !CSS.supports("position-area: block-end")) {
      const tr = presenceOverflowTrigger.getBoundingClientRect();
      const pr = presencePopover.getBoundingClientRect();
      presencePopover.style.left = `${Math.max(8, Math.min(tr.right - pr.width, window.innerWidth - pr.width - 8))}px`;
      presencePopover.style.top = `${tr.bottom + 6}px`;
    }
  });
  presencePopover.addEventListener("click", (e) => {
    const devBtn = e.target.closest("[data-presence-open-devices]");
    if (devBtn) {
      if (typeof presencePopover.hidePopover === "function" && presencePopover.matches(":popover-open")) {
        presencePopover.hidePopover();
      }
      if (shellRegistry.has("devices")) {
        switchShell("devices", false, "home", { pushReturn: true });
      } else {
        navigateTo("entity:devices.endpoint");
      }
      return;
    }
    const crmBtn = e.target.closest("[data-presence-open-crm]");
    if (crmBtn) {
      if (typeof presencePopover.hidePopover === "function" && presencePopover.matches(":popover-open")) {
        presencePopover.hidePopover();
      }
      if (shellRegistry.has("people")) {
        switchShell("people", false, "home", { pushReturn: true });
      } else {
        navigateTo("entity:core.contact");
      }
      return;
    }
    const peerBtn = e.target.closest("[data-presence-handle]");
    if (!peerBtn) return;
    const handle = peerBtn.dataset.presenceHandle;
    if (typeof presencePopover.hidePopover === "function" && presencePopover.matches(":popover-open")) {
      presencePopover.hidePopover();
    }
    if (handle) {
      openOrClaimHandle(handle);
    }
  });
}

document.addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const tag = e.target?.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.target?.isContentEditable) return;
  if (document.querySelector("dialog[open]")) return;

  if (e.key === "c" && quickCreateBtn && !quickCreateBtn.hidden && quickCreatePopover) {
    e.preventDefault();
    if (typeof quickCreatePopover.togglePopover === "function") quickCreatePopover.togglePopover();
    return;
  }

  if (state.activeView !== "overview") return;
  const rows = Array.from(document.querySelectorAll("[data-inbox-row]"));
  if (rows.length === 0) return;

  if (e.key === "j" || e.key === "ArrowDown") {
    e.preventDefault();
    state.inboxCursor = Math.min(rows.length - 1, state.inboxCursor + 1);
  } else if (e.key === "k" || e.key === "ArrowUp") {
    e.preventDefault();
    state.inboxCursor = Math.max(0, state.inboxCursor <= 0 ? 0 : state.inboxCursor - 1);
  } else if (e.key === "Enter" && state.inboxCursor >= 0 && rows[state.inboxCursor]) {
    e.preventDefault();
    const target = rows[state.inboxCursor].querySelector("[data-inspect-entity], .inbox-row-actions button");
    target?.click();
    return;
  } else if (e.key === "e" && state.inboxCursor >= 0 && rows[state.inboxCursor]) {
    e.preventDefault();
    rows[state.inboxCursor].querySelector(".inbox-check-btn")?.click();
    return;
  } else {
    return;
  }

  rows.forEach((r, idx) => r.classList.toggle("is-selected", idx === state.inboxCursor));
  rows[state.inboxCursor]?.scrollIntoView({ block: "nearest" });
});

// Manifest-driven startup: UI modules load automatically from schema.apps[].uiModuleUrl
document.getElementById("offline-queue-btn")?.addEventListener("click", () => {
  if (loadOfflineQueue().length > 0) {
    flushOfflineQueue();
    return;
  }
  const conflicts = loadOfflineConflicts();
  if (conflicts.length > 0) {
    const summary = conflicts
      .slice(-3)
      .map((c) => `${c.intentId}: ${c.error}`)
      .join(" · ");
    clearOfflineConflicts();
    toast(`Cleared ${conflicts.length} offline conflict${conflicts.length === 1 ? "" : "s"} (${summary}).`, "info");
  }
});
updateOfflineQueueBadge();
updateChrome();
if (initialFragmentCred?.token) {
  redeemInviteSecret(initialFragmentCred.token, initialCellId)
    .then((res) => {
      updateChrome();
      renderView();
      if (res?.ok) {
        fetchInitialFallback();
        connectWebSocket();
      }
    })
    .catch(() => {
      fetchInitialFallback();
      connectWebSocket();
    });
} else {
  const hydrated = hydrateFromSsrInitialState();
  if (!hydrated) {
    fetchInitialFallback();
  }
  connectWebSocket();
}

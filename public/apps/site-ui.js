// Website & Living Views (`site`) — Mostly-a-View Layer-7 Surface over Live Sovereign Cells
// Projects existing Space entities, keystroke-live notes, deterministic registers, real Intents,
// scoped `scgrant_` visitor links, Cross-Space Envelopes, registered `app-slot` views, and `<sc-sandbox-frame>` surfaces.

/** @type {any} */
let _scopedUi = null;
function getUI() {
  return _scopedUi;
}

const SITE_CSS = `
/* Chromeless Visitor Mode: hides workspace admin topbar when viewing as a public website */
html[data-site-visitor="1"] #spatial-topbar {
  display: none !important;
}
html[data-site-visitor="1"] main,
html[data-site-visitor="1"] #view-root {
  padding-block-start: 0 !important;
  max-inline-size: 100% !important;
}

.sc-site-root {
  --site-accent: #0f766e;
  --site-bg: var(--bg);
  --site-surface: var(--surface);
  --site-surface-alt: var(--surface-alt);
  --site-text: var(--text);
  --site-muted: var(--muted);
  --site-border: var(--border);
  --site-radius: 18px;
  --site-font-heading: var(--font-sans, system-ui, sans-serif);
  --site-font-body: var(--font-sans, system-ui, sans-serif);
  --site-max-w: 1160px;

  background: var(--site-bg);
  color: var(--site-text);
  font-family: var(--site-font-body);
  border-radius: var(--site-radius);
  border: 1px solid var(--site-border);
  overflow: hidden;
  display: flex;
  flex-direction: column;
}
html[data-site-visitor="1"] .sc-site-root {
  border: none;
  border-radius: 0;
  min-block-size: 100dvh;
  padding-block-end: 4.5rem;
}

/* 5 Distinct Visual Theme Presets */
.sc-site-root[data-theme="editorial"] {
  --site-bg: color-mix(in srgb, #faf7f2 70%, var(--bg));
  --site-surface: color-mix(in srgb, #ffffff 82%, var(--surface));
  --site-radius: 14px;
}
.sc-site-root[data-theme="obsidian"] {
  --site-bg: #0b1120;
  --site-surface: #111827;
  --site-surface-alt: #1e293b;
  --site-text: #f8fafc;
  --site-muted: #94a3b8;
  --site-border: rgba(148, 163, 184, 0.2);
  --site-radius: 20px;
}
.sc-site-root[data-theme="organic"] {
  --site-bg: color-mix(in srgb, #f3f6ef 68%, var(--bg));
  --site-surface: color-mix(in srgb, #ffffff 85%, var(--surface));
  --site-radius: 24px;
}
.sc-site-root[data-theme="swiss"] {
  --site-radius: 4px;
}
.sc-site-root[data-font="serif"] {
  --site-font-heading: Georgia, "Iowan Old Style", "Times New Roman", serif;
}
.sc-site-root[data-font="mono"] {
  --site-font-heading: var(--font-mono, ui-monospace, monospace);
}
.sc-site-root[data-width="wide"] {
  --site-max-w: 1380px;
}
.sc-site-root[data-width="reading"] {
  --site-max-w: 840px;
}

.sc-site-steward-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 0.85rem;
  padding: 0.55rem 1.1rem;
  background: color-mix(in srgb, var(--site-accent) 9%, var(--site-surface-alt));
  border-block-end: 1px solid var(--site-border);
  font-size: 0.8rem;
}
.sc-site-masthead {
  position: sticky;
  inset-block-start: 0;
  z-index: 25;
  background: color-mix(in srgb, var(--site-surface) 92%, transparent);
  backdrop-filter: blur(12px);
  border-block-end: 1px solid var(--site-border);
  padding: 0.72rem 1.25rem;
  transition: transform 180ms ease;
}
@container scroll-state((scrolled: bottom) and (scrollable: top)) {
  .sc-site-masthead {
    transform: translateY(-100%);
  }
}
.sc-site-masthead:focus-within {
  transform: none;
}
.sc-site-masthead.is-hidden:not(:focus-within) {
  transform: translateY(-100%);
}
.sc-site-masthead-inner {
  max-inline-size: var(--site-max-w);
  margin-inline: auto;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem 1.25rem;
}
.sc-site-brand {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  text-decoration: none;
  color: inherit;
}
.sc-site-mark {
  inline-size: 2.05rem;
  block-size: 2.05rem;
  border-radius: calc(var(--site-radius) * 0.55);
  background: var(--site-accent);
  color: #fff;
  display: grid;
  place-items: center;
  font-weight: 800;
  font-size: 0.92rem;
}
.sc-site-nav {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.35rem;
}
.sc-site-nav-btn {
  border: 1px solid transparent;
  background: transparent;
  color: var(--site-muted);
  font: inherit;
  font-size: 0.86rem;
  font-weight: 650;
  padding: 0.38rem 0.8rem;
  border-radius: 999px;
  cursor: pointer;
}
.sc-site-nav-btn:hover {
  background: var(--site-surface-alt);
  color: var(--site-text);
}
.sc-site-nav-btn[aria-current="page"] {
  background: color-mix(in srgb, var(--site-accent) 14%, var(--site-surface-alt));
  border-color: color-mix(in srgb, var(--site-accent) 38%, var(--site-border));
  color: var(--site-accent);
  font-weight: 750;
}

.sc-site-canvas {
  max-inline-size: var(--site-max-w);
  inline-size: 100%;
  margin-inline: auto;
  padding: 1.65rem 1.35rem 2.75rem;
  display: flex;
  flex-direction: column;
  gap: 2.1rem;
}
.sc-site-hero {
  position: relative;
  padding: 2.35rem 2rem;
  border-radius: var(--site-radius);
  border: 1px solid color-mix(in srgb, var(--site-accent) 28%, var(--site-border));
  background: linear-gradient(
    135deg,
    color-mix(in srgb, var(--site-accent) 12%, var(--site-surface)) 0%,
    var(--site-surface) 68%
  );
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
}
.sc-site-eyebrow {
  font-size: 0.73rem;
  font-weight: 800;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  color: var(--site-accent);
}
.sc-site-hero h1 {
  margin: 0;
  font-family: var(--site-font-heading);
  font-size: clamp(1.65rem, 3.3vw, 2.55rem);
  line-height: 1.15;
  letter-spacing: -0.02em;
}
.sc-site-lead {
  margin: 0;
  max-inline-size: 64ch;
  font-size: 1.03rem;
  line-height: 1.6;
  color: var(--site-muted);
}
.sc-site-cta-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.6rem;
  margin-block-start: 0.3rem;
}
.sc-site-btn-primary {
  border: 1px solid var(--site-accent);
  background: var(--site-accent);
  color: #fff;
  border-radius: calc(var(--site-radius) * 0.65);
  padding: 0.56rem 1.05rem;
  font: inherit;
  font-size: 0.88rem;
  font-weight: 700;
  cursor: pointer;
}
.sc-site-btn-secondary {
  border: 1px solid var(--site-border);
  background: var(--site-surface);
  color: var(--site-text);
  border-radius: calc(var(--site-radius) * 0.65);
  padding: 0.54rem 0.98rem;
  font: inherit;
  font-size: 0.86rem;
  font-weight: 650;
  cursor: pointer;
}

.sc-site-section {
  display: flex;
  flex-direction: column;
  gap: 0.95rem;
}
.sc-site-sec-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 0.6rem 1rem;
}
.sc-site-sec-head h2 {
  margin: 0.15rem 0 0;
  font-family: var(--site-font-heading);
  font-size: clamp(1.25rem, 2.2vw, 1.65rem);
}
.sc-site-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 265px), 1fr));
  gap: 0.95rem;
}
.sc-site-lanes {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 250px), 1fr));
  gap: 0.9rem;
  align-items: start;
}
.sc-site-lane {
  background: var(--site-surface-alt);
  border: 1px solid var(--site-border);
  border-radius: var(--site-radius);
  padding: 0.8rem;
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}
.sc-site-card {
  background: var(--site-surface);
  border: 1px solid var(--site-border);
  border-radius: var(--site-radius);
  padding: 1.05rem 1.15rem;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 0.75rem;
}
.sc-site-card.is-featured {
  border-color: color-mix(in srgb, var(--site-accent) 52%, var(--site-border));
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--site-accent) 18%, transparent);
}
.sc-site-card-title {
  margin: 0;
  font-family: var(--site-font-heading);
  font-size: 1.04rem;
  font-weight: 750;
}
.sc-site-price {
  font-family: var(--font-mono, monospace);
  font-size: 1.08rem;
  font-weight: 800;
  color: var(--site-accent);
}
.sc-site-meta-list {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem 0.65rem;
  font-size: 0.8rem;
  color: var(--site-muted);
}
.sc-site-article {
  background: var(--site-surface);
  border: 1px solid var(--site-border);
  border-radius: var(--site-radius);
  padding: 1.75rem 2rem;
  line-height: 1.72;
}
.sc-site-article-body {
  white-space: normal;
  font-size: 0.99rem;
  max-inline-size: 74ch;
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}
.sc-site-article-body h1,
.sc-site-article-body h2,
.sc-site-article-body h3,
.sc-site-article-body h4 {
  font-family: var(--site-font-heading);
  line-height: 1.25;
  margin: 0.75rem 0 0.1rem;
  color: var(--site-text);
}
.sc-site-article-body h1 { font-size: clamp(1.5rem, 2.6vw, 2rem); }
.sc-site-article-body h2 {
  font-size: clamp(1.2rem, 2vw, 1.45rem);
  padding-block-end: 0.3rem;
  border-block-end: 1px solid var(--site-border);
}
.sc-site-article-body h3 { font-size: 1.08rem; }
.sc-site-article-body p,
.sc-site-article-body ul,
.sc-site-article-body ol,
.sc-site-article-body blockquote,
.sc-site-article-body pre {
  margin: 0;
}
.sc-site-article-body ul,
.sc-site-article-body ol {
  padding-inline-start: 1.35rem;
  display: flex;
  flex-direction: column;
  gap: 0.32rem;
}
.sc-site-article-body blockquote {
  padding: 0.65rem 1rem;
  border-inline-start: 3px solid var(--site-accent);
  background: var(--site-surface-alt);
  border-radius: 0 10px 10px 0;
  color: var(--site-muted);
}
.sc-site-article-body code {
  font-family: var(--font-mono, monospace);
  font-size: 0.86em;
  padding: 0.12rem 0.34rem;
  border-radius: 6px;
  background: var(--site-surface-alt);
  border: 1px solid var(--site-border);
}
.sc-site-md-pre {
  padding: 0.9rem 1.05rem;
  border-radius: 12px;
  background: var(--site-surface-alt);
  border: 1px solid var(--site-border);
  overflow-x: auto;
  font-size: 0.84rem;
  line-height: 1.55;
}
.sc-site-md-pre code {
  padding: 0;
  border: 0;
  background: transparent;
}
.sc-site-article-body hr {
  border: 0;
  border-block-start: 1px solid var(--site-border);
  margin: 0.4rem 0;
}
@media print {
  .sc-site-visitor-float,
  .sc-site-steward-bar,
  [data-site-print] {
    display: none !important;
  }
  .sc-site-article {
    border: 0;
    padding: 0;
  }
}
.sc-site-form-card {
  background: var(--site-surface);
  border: 1px solid color-mix(in srgb, var(--site-accent) 32%, var(--site-border));
  border-radius: var(--site-radius);
  padding: 1.35rem 1.45rem;
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
}
.sc-site-form-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr));
  gap: 0.75rem;
}
.sc-site-input {
  inline-size: 100%;
  padding: 0.5rem 0.68rem;
  border-radius: 10px;
  border: 1px solid var(--site-border);
  background: var(--site-bg);
  color: var(--site-text);
  font: inherit;
  font-size: 0.88rem;
}
.sc-site-footer {
  border-block-start: 1px solid var(--site-border);
  background: var(--site-surface);
  padding: 1.15rem 1.35rem;
  font-size: 0.82rem;
  color: var(--site-muted);
}
.sc-site-footer-inner {
  max-inline-size: var(--site-max-w);
  margin-inline: auto;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.65rem;
}
.sc-site-visitor-float {
  position: fixed;
  inset-block-end: 1rem;
  inset-inline-end: 1rem;
  z-index: var(--z-overlay, 40);
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  max-inline-size: calc(100dvw - 1.5rem);
  gap: 0.4rem;
  padding: 0.35rem 0.55rem;
  border-radius: 999px;
  background: var(--site-surface);
  border: 1px solid var(--site-border);
  box-shadow: var(--shadow-md, 0 8px 24px rgba(0, 0, 0, 0.14));
}
@media (max-width: 820px) {
  .sc-site-visitor-float {
    inset-block-end: calc(4.75rem + env(safe-area-inset-bottom, 0px));
    inset-inline: 0.75rem;
    border-radius: 16px;
  }
}
@media (max-width: 640px) {
  .sc-site-hero {
    padding: 1.45rem 1.15rem;
  }
  .sc-site-canvas {
    padding: 1.1rem 0.9rem 2.2rem;
  }
  .sc-site-masthead {
    padding: 0.75rem 0.9rem;
  }
}
`;

const localSiteState = {
  curationEntityId: "",
  prefillIntent: null,
  lastReceipt: null,
  initialSlug: "",
  deepLinkScrolled: false,
};

function getSiteDraftKey(cellId, sectionId) {
  return `sc_site_draft_${String(cellId || "demo").toLowerCase()}_${String(sectionId || "default")}`;
}

function makeDraftIdemKey() {
  try {
    return `idem_${crypto.randomUUID().replace(/-/g, "")}`;
  } catch {
    return `idem_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  }
}

function loadSiteDraft(cellId, sectionId) {
  try {
    const raw = JSON.parse(localStorage.getItem(getSiteDraftKey(cellId, sectionId)) || "null");
    if (raw && typeof raw === "object") {
      return {
        idemKey: typeof raw.idemKey === "string" && raw.idemKey.trim() ? raw.idemKey.trim() : makeDraftIdemKey(),
        values: raw.values && typeof raw.values === "object" ? raw.values : {},
      };
    }
  } catch { /* ignore */ }
  return { idemKey: makeDraftIdemKey(), values: {} };
}

function saveSiteDraft(cellId, sectionId, formEl) {
  try {
    const key = getSiteDraftKey(cellId, sectionId);
    const existing = loadSiteDraft(cellId, sectionId);
    const fd = new FormData(formEl);
    const values = {};
    for (const [k, v] of fd.entries()) {
      if (typeof v === "string") values[k] = v;
    }
    localStorage.setItem(key, JSON.stringify({ idemKey: existing.idemKey, values }));
  } catch { /* ignore */ }
}

function clearSiteDraft(cellId, sectionId) {
  try {
    localStorage.removeItem(getSiteDraftKey(cellId, sectionId));
  } catch { /* ignore */ }
}

const PREFERRED_ENTITY_ORDER = [
  "inventory.product",
  "trade.listing",
  "barter.listing",
  "tribal.proposal",
  "social.post",
  "family.household",
  "friends.project",
  "business.order",
  "activity.task",
  "collab.note",
  "core.contact",
];

const PREFERRED_ACTION_ORDER = [
  "business.createOrder",
  "trade.createListing",
  "barter.createListing",
  "activity.schedule",
  "social.publishPost",
  "tribal.castVote",
  "core.addComment",
  "core.createContact",
];

function isVisitorModeActive() {
  return document.documentElement.dataset.siteVisitor === "1";
}

function setVisitorMode(enabled, cellId) {
  const url = new URL(location.href);
  const ui = getUI();
  if (enabled) {
    document.documentElement.dataset.siteVisitor = "1";
    url.searchParams.set("mode", "visit");
  } else {
    delete document.documentElement.dataset.siteVisitor;
    url.searchParams.delete("mode");
    const isCustomDomain = ui?.isCustomDomainMode ? ui.isCustomDomainMode() : document.documentElement?.dataset?.customDomain === "1";
    if (isCustomDomain || /^\/s\/[a-z0-9][a-z0-9_-]{0,47}/i.test(url.pathname)) {
      url.pathname = "/";
      if (cellId) url.searchParams.set("cell", cellId);
      url.searchParams.set("shell", "site");
    }
  }
  history.replaceState(history.state, "", url);
}

function safeHexColor(raw, fallback = "#0f766e") {
  const s = String(raw || "").trim();
  return /^#[0-9a-fA-F]{6}$/.test(s) ? s : fallback;
}

function getActivePages(state) {
  return Object.values(state.projection?.entities?.["site.page"] || {})
    .filter((p) => p.data?.archived !== true)
    .sort((a, b) => {
      const oa = Number(a.data?.navOrder ?? 10);
      const ob = Number(b.data?.navOrder ?? 10);
      if (oa !== ob) return oa - ob;
      return String(a.data?.slug || "").localeCompare(String(b.data?.slug || ""));
    });
}

function getPageSections(state, pageId) {
  return Object.values(state.projection?.entities?.["site.section"] || {})
    .filter((s) => s.data?.archived !== true && String(s.data?.pageRef || "") === pageId)
    .sort((a, b) => Number(a.data?.sortOrder ?? 10) - Number(b.data?.sortOrder ?? 10));
}

function pickAutoEntityId(state) {
  const entities = state.schema?.entities || {};
  for (const id of PREFERRED_ENTITY_ORDER) {
    if (!entities[id]) continue;
    const recs = Object.values(state.projection?.entities?.[id] || {}).filter(
      (r) => r.data?.archived !== true && r.data?.siteVisibility !== "hidden",
    );
    if (recs.length > 0) return id;
  }
  for (const id of PREFERRED_ENTITY_ORDER) {
    if (entities[id]) return id;
  }
  const fallback = Object.keys(entities).find((id) => !id.startsWith("site.") && !id.startsWith("devices."));
  return fallback || "";
}

function pickAutoRegisterId(state) {
  const regs = Object.keys(state.schema?.registers || {}).filter((r) => r !== "site.publicationLedger");
  const nonEmpty = regs.find((r) => (state.projection?.registers?.[r] || []).length > 0);
  return nonEmpty || regs[0] || "site.publicationLedger";
}

function pickAutoActionIntentId(state, entityId, ui = null) {
  const intents = state.schema?.intents || {};
  const defaults = ui?.listSiteActionDefaults?.() || [];
  for (const entry of defaults) {
    if (entry?.entityId === entityId && entry?.intentId && intents[entry.intentId]) {
      return entry.intentId;
    }
  }
  if (entityId === "inventory.product" && intents["business.createOrder"]) return "business.createOrder";
  if (entityId === "trade.listing" && intents["trade.proposeExchange"]) return "trade.proposeExchange";
  if (entityId === "barter.listing" && intents["barter.proposeSwap"]) return "barter.proposeSwap";
  if (entityId === "tribal.proposal" && intents["tribal.castVote"]) return "tribal.castVote";
  if (entityId === "activity.task" && intents["activity.schedule"]) return "activity.schedule";
  for (const id of PREFERRED_ACTION_ORDER) {
    if (intents[id]) return id;
  }
  return "envelope:order";
}

function buildAutoSections(state, spaceTitle) {
  const autoEntity = pickAutoEntityId(state);
  const autoRegister = pickAutoRegisterId(state);
  const autoIntent = pickAutoActionIntentId(state, autoEntity);
  const hasNotes = Boolean(state.schema?.entities?.["collab.note"]);
  const sections = [
    {
      id: "auto-hero",
      data: {
        sectionKind: "hero",
        eyebrow: "LIVING SOVEREIGN SURFACE",
        heading: `${spaceTitle} — Live Operational View`,
        body: "This website view projects live records, collaborative notes, and deterministic ledgers directly from the Space — zero separate CMS, zero dead web forms.",
        ctaLabel: autoEntity ? "Browse Live Offerings" : "Connect Directly",
        ctaTarget: autoEntity ? "#sec-auto-catalog" : "#sec-auto-action",
      },
    },
  ];
  if (autoEntity) {
    sections.push({
      id: "auto-catalog",
      data: {
        sectionKind: "entity-view",
        eyebrow: "LIVE PROJECTION",
        heading: state.schema?.entities?.[autoEntity]?.pluralLabel || "Active Offerings",
        sourceEntityId: autoEntity,
        layoutStyle: "storefront",
        filterMode: "all",
        maxItems: 9,
        actionIntentId: autoIntent,
        ctaLabel: "Select",
      },
    });
  }
  if (hasNotes && uiHasNote(state)) {
    sections.push({
      id: "auto-note",
      data: {
        sectionKind: "note-article",
        eyebrow: "LIVE COLLABORATIVE DISPATCH",
        heading: "Open Notes & Updates",
        sourceNoteRef: "auto",
      },
    });
  }
  if (autoRegister && state.schema?.registers?.[autoRegister]) {
    sections.push({
      id: "auto-ledger",
      data: {
        sectionKind: "register-view",
        eyebrow: "VERIFIED DETERMINISTIC LEDGER",
        heading: state.schema.registers[autoRegister].label || "Operational Totals",
        sourceRegisterId: autoRegister,
      },
    });
  }
  sections.push({
    id: "auto-action",
    data: {
      sectionKind: "intent-form",
      eyebrow: "DIRECT PROTOCOL ACTION",
      heading: "Transact or Reach Out Directly",
      body: "Submits a validated Intent or Cross-Space Envelope straight into the operational log — and optionally delivers a signed receipt back to your own Space.",
      actionIntentId: autoIntent,
      ctaLabel: "Send Verified Action",
    },
  });
  return sections;
}

function uiHasNote(state) {
  return Object.values(state.projection?.entities?.["collab.note"] || {}).some((n) => n.data?.archived !== true);
}

function collectSiteAllowedIntents(state, pages) {
  const allowed = new Set();
  for (const page of pages) {
    for (const sec of getPageSections(state, page.id)) {
      const raw = String(sec.data?.actionIntentId || "").trim();
      const resolved =
        raw === "auto" || !raw
          ? pickAutoActionIntentId(
              state,
              sec.data?.sourceEntityId === "auto" ? pickAutoEntityId(state) : String(sec.data?.sourceEntityId || ""),
            )
          : raw;
      if (resolved && !resolved.startsWith("envelope:") && !resolved.startsWith("kernel.") && state.schema?.intents?.[resolved]) {
        allowed.add(resolved);
      }
    }
  }
  if (allowed.size === 0) {
    const auto = pickAutoActionIntentId(state, pickAutoEntityId(state));
    if (auto && !auto.startsWith("envelope:") && state.schema?.intents?.[auto]) allowed.add(auto);
  }
  return [...allowed];
}

function deriveGenericSpaceTokens(state) {
  const nowMs = Date.now();
  const dayMs = 86_400_000;
  const catalog = Array.isArray(state.catalog) ? state.catalog : [];
  const packs = Array.isArray(state.packs) ? state.packs : [];
  const installedIds = new Set(state.installedAppIds || (state.schema?.apps || []).map((a) => a.id));

  let catalogEntities = 0;
  let catalogTraits = 0;
  let catalogIntents = 0;
  let catalogRegisters = 0;
  const categories = new Set();

  for (const app of catalog) {
    if (app.category) categories.add(app.category);
    catalogEntities += Array.isArray(app.entities) ? app.entities.length : 0;
    catalogTraits += Array.isArray(app.traits) ? app.traits.length : 0;
    catalogIntents += Array.isArray(app.intents) ? app.intents.length : 0;
    catalogRegisters += Array.isArray(app.registers) ? app.registers.length : 0;
  }

  if (catalog.length === 0 && state.schema) {
    catalogEntities = Object.keys(state.schema.entities || {}).length;
    catalogTraits = Object.keys(state.schema.traits || {}).length;
    catalogIntents = Object.keys(state.schema.intents || {}).length;
    catalogRegisters = Object.keys(state.schema.registers || {}).length;
  }

  const events = Array.isArray(state.events) ? state.events : [];
  let facts24h = 0;
  let facts7d = 0;
  for (const ev of events) {
    const t = Date.parse(ev.createdAt || "");
    if (!Number.isFinite(t)) continue;
    if (nowMs - t <= dayMs) facts24h += 1;
    if (nowMs - t <= 7 * dayMs) facts7d += 1;
  }

  return {
    "catalog.apps": catalog.length || (state.schema?.apps || []).length,
    "catalog.packs": packs.length,
    "catalog.categories": categories.size || 6,
    "catalog.entities": catalogEntities,
    "catalog.traits": catalogTraits,
    "catalog.intents": catalogIntents,
    "catalog.registers": catalogRegisters,
    "space.apps": installedIds.size,
    "space.facts": events.length,
    "space.facts24h": facts24h,
    "space.facts7d": facts7d,
  };
}

function interpolateSpaceTokens(rawText, state) {
  if (!rawText || !String(rawText).includes("{{")) return String(rawText ?? "");
  const map = deriveGenericSpaceTokens(state);
  return String(rawText).replace(/\{\{\s*([a-zA-Z0-9._-]+)\s*\}\}/g, (full, key) =>
    Object.prototype.hasOwnProperty.call(map, key) ? String(map[key]) : full,
  );
}

function lookupStockBadge(state, record) {
  const rows = state.projection?.registers?.["inventory.stockLedger"] || [];
  const match = rows.find((r) => r.groupKey === record.id || r.values?.productAlias === record.data?.alias);
  if (!match) return "";
  const onHand = Number(match.values?.onHand ?? 0);
  const status = String(match.values?.status || (onHand > 0 ? "OK" : "Out"));
  return `${onHand} in stock (${status})`;
}

function renderRecordCard(ui, state, entityDef, rec, actionIntentId, ctaLabel) {
  const esc = ui.escapeHtml;
  const d = rec.data || {};
  const isFeatured = d.siteVisibility === "featured";
  const titleVal = d[entityDef.titleField] || d.headline || d.title || d.subject || d.alias || rec.id;
  const caption =
    d.siteCaption ||
    (entityDef.titleField !== "headline" ? d.headline : "") ||
    d.description ||
    d.summary ||
    d.releaseNotes ||
    d.body ||
    d.content ||
    d.motto ||
    d.notes ||
    "";
  const priceVal =
    d.listPrice !== undefined
      ? ui.formatCurrency(d.listPrice)
      : d.unitValue !== undefined
        ? `${ui.formatNumber(d.unitValue)} cr`
        : d.amount !== undefined
          ? ui.formatCurrency(d.amount)
          : "";
  const stockBadge = entityDef.id === "inventory.product" ? lookupStockBadge(state, rec) : "";
  const statusBadge = d.status || d.stage || d.category || d.circle || d.kind || "";

  const metaBits = [];
  if (d.sku) metaBits.push(`SKU ${d.sku}`);
  if (d.environment) metaBits.push(String(d.environment));
  if (d.releaseTag) metaBits.push(String(d.releaseTag));
  if (d.versionId) metaBits.push(String(d.versionId));
  if (d.dueDate || d.scheduledFor) metaBits.push(String(d.dueDate || d.scheduledFor));
  if (stockBadge) metaBits.push(stockBadge);

  let meterHtml = "";
  if (entityDef.id === "tribal.proposal") {
    const rows = state.projection?.registers?.["tribal.governanceLedger"] || [];
    const gov = rows.find((r) => r.groupKey === rec.id);
    if (gov) {
      const app = Number(gov.values?.approvals || 0);
      const abs = Number(gov.values?.abstentions || 0);
      const blk = Number(gov.values?.blocks || 0);
      meterHtml = `<div class="sc-site-meta-list"><span class="badge badge-ok">${esc(String(app))} approve</span><span class="badge">${esc(String(abs))} abstain</span><span class="badge badge-danger">${esc(String(blk))} block</span></div>`;
    }
  }

  const decorators = ui?.listSiteCardDecorators?.() || [];
  let decoratedBadgesHtml = "";
  let decoratedFooterHtml = "";
  for (const decorate of decorators) {
    try {
      const patch = decorate?.(entityDef, rec, state);
      if (!patch) continue;
      if (typeof patch.badge === "string" && patch.badge.trim()) {
        decoratedBadgesHtml += `<span class="badge">${esc(patch.badge.trim())}</span>`;
      }
      if (Array.isArray(patch.meta)) {
        for (const m of patch.meta) {
          if (m) metaBits.push(String(m));
        }
      }
      if (typeof patch.footerHtml === "string" && patch.footerHtml.trim()) {
        decoratedFooterHtml += patch.footerHtml;
      }
    } catch {
      // Never let a single app decorator crash site rendering.
    }
  }

  const buttonLabel = ctaLabel || (actionIntentId?.startsWith("envelope:") ? "Request" : "Select");
  const actionBtnHtml = actionIntentId
    ? `<button type="button" class="sc-site-btn-secondary" style="padding:0.35rem 0.72rem;font-size:0.8rem" data-site-pick-record="${esc(entityDef.id)}:${esc(rec.id)}" data-site-pick-intent="${esc(actionIntentId)}" data-site-pick-label="${esc(String(titleVal))}">${esc(buttonLabel)} →</button>`
    : "";

  return `
    <article class="sc-site-card${isFeatured ? " is-featured" : ""}">
      <div style="display:flex;flex-direction:column;gap:0.48rem">
        <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:0.5rem">
          <h3 class="sc-site-card-title">${esc(String(titleVal))}</h3>
          <div style="display:flex;gap:0.3rem;align-items:center;flex-shrink:0">
            ${isFeatured ? `<span class="badge badge-ok">Featured</span>` : ""}
            ${statusBadge ? `<span class="badge">${esc(String(statusBadge))}</span>` : ""}
            ${decoratedBadgesHtml}
          </div>
        </div>
        ${caption ? `<p style="margin:0;font-size:0.88rem;line-height:1.5;color:var(--site-muted)">${esc(String(caption).slice(0, 220))}</p>` : ""}
        ${meterHtml}
        ${metaBits.length > 0 ? `<div class="sc-site-meta-list">${metaBits.map((b) => `<span>${esc(b)}</span>`).join("<span>·</span>")}</div>` : ""}
      </div>
      ${decoratedFooterHtml}
      ${
        priceVal || actionBtnHtml
          ? `<div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;padding-block-start:0.55rem;border-block-start:1px solid var(--site-border)">
               <span class="sc-site-price">${esc(priceVal)}</span>
               ${actionBtnHtml}
             </div>`
          : ""
      }
    </article>`;
}

function renderEntitySection(ui, state, sec) {
  const esc = ui.escapeHtml;
  const d = sec.data || {};
  const rawEntityId = String(d.sourceEntityId || "auto").trim();
  const entityId = rawEntityId === "auto" || !rawEntityId ? pickAutoEntityId(state) : rawEntityId;
  const entityDef = state.schema?.entities?.[entityId];
  if (!entityDef) {
    return `<p style="color:var(--site-muted);margin:0">Install a catalog, trade, social, or domain app to populate this live section.</p>`;
  }

  let records = Object.values(state.projection?.entities?.[entityId] || {}).filter(
    (r) =>
      r.data?.archived !== true &&
      r.data?.siteVisibility !== "hidden" &&
      !Object.values(r.data || {}).some((v) => typeof v === "string" && v.startsWith("enc:v1:")),
  );

  if (d.filterMode === "featured") {
    const featuredOnly = records.filter((r) => r.data?.siteVisibility === "featured");
    if (featuredOnly.length > 0) records = featuredOnly;
  } else if (d.filterMode === "field-match" && d.filterField) {
    records = records.filter(
      (r) => String(r.data?.[d.filterField] ?? "").toLowerCase() === String(d.filterValue ?? "").toLowerCase(),
    );
  }

  records.sort((a, b) => {
    const fa = a.data?.siteVisibility === "featured" ? 1 : 0;
    const fb = b.data?.siteVisibility === "featured" ? 1 : 0;
    if (fa !== fb) return fb - fa;
    return String(b.updatedAt || "").localeCompare(String(a.updatedAt || ""));
  });

  const limit = Math.max(1, Math.min(100, Number(d.maxItems || 12)));
  const shown = records.slice(0, limit);
  if (shown.length === 0) {
    return `<p style="color:var(--site-muted);margin:0">No public ${esc(entityDef.pluralLabel.toLowerCase())} published yet.</p>`;
  }

  const rawAction = String(d.actionIntentId || "auto").trim();
  const actionIntentId =
    rawAction === "none" ? "" : rawAction === "auto" || !rawAction ? pickAutoActionIntentId(state, entityId, ui) : rawAction;
  const layout = String(d.layoutStyle || "storefront");

  if (layout === "table") {
    const cols = (entityDef.effectiveListColumns || entityDef.listColumns || []).slice(0, 5);
    return `
      <div class="table-wrapper" tabindex="0" role="region" aria-label="${esc(entityDef.pluralLabel || entityDef.label || "Records")} table">
        <table>
          <thead>
            <tr>${cols.map((c) => `<th>${esc(c.label)}</th>`).join("")}</tr>
          </thead>
          <tbody>
            ${shown
              .map(
                (rec) => `
                <tr>
                  ${cols
                    .map((c, idx) => {
                      const val = ui.formatCellValue(rec.data?.[c.field], c.format || "text", c.field, entityDef);
                      return idx === 0
                        ? `<th scope="row">${val}</th>`
                        : `<td data-label="${esc(c.label)}">${val}</td>`;
                    })
                    .join("")}
                </tr>`,
              )
              .join("")}
          </tbody>
        </table>
      </div>`;
  }

  if (layout === "lanes") {
    const groupField =
      entityDef.allFields?.find((f) => f.type === "enum" && f.name !== "siteVisibility")?.name || "status";
    const groups = new Map();
    for (const rec of shown) {
      const key = String(rec.data?.[groupField] || "active");
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(rec);
    }
    return `
      <div class="sc-site-lanes">
        ${[...groups.entries()]
          .map(
            ([groupName, items]) => `
            <div class="sc-site-lane">
              <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.76rem;font-weight:800;text-transform:uppercase;color:var(--site-muted)">
                <span>${esc(groupName)}</span>
                <span class="badge">${items.length}</span>
              </div>
              ${items.map((rec) => renderRecordCard(ui, state, entityDef, rec, actionIntentId, d.ctaLabel)).join("")}
            </div>`,
          )
          .join("")}
      </div>`;
  }

  return `
    <div class="sc-site-grid">
      ${shown.map((rec) => renderRecordCard(ui, state, entityDef, rec, actionIntentId, d.ctaLabel)).join("")}
    </div>`;
}

function renderRegisterSection(ui, state, sec) {
  const esc = ui.escapeHtml;
  const rawReg = String(sec.data?.sourceRegisterId || "auto").trim();
  const regId = rawReg === "auto" || !rawReg ? pickAutoRegisterId(state) : rawReg;
  const regDef = state.schema?.registers?.[regId];
  const rows = state.projection?.registers?.[regId] || [];
  if (!regDef || rows.length === 0) {
    return `<p style="color:var(--site-muted);margin:0">Ledger totals will appear automatically as transactions are recorded.</p>`;
  }
  const cols = (regDef.columns || []).slice(0, 6);
  return `
    <div class="table-wrapper" tabindex="0" role="region" aria-label="${esc(regDef.label || "Ledger")} table">
      <table>
        <thead>
          <tr>${cols.map((c) => `<th>${esc(c.label)}</th>`).join("")}</tr>
        </thead>
        <tbody>
          ${rows
            .slice(0, 12)
            .map(
              (row) => `
              <tr>
                ${cols
                  .map((c, idx) => {
                    const val = ui.formatCellValue(row.values?.[c.key], c.format || "text", c.key);
                    return idx === 0
                      ? `<th scope="row">${val}</th>`
                      : `<td data-label="${esc(c.label)}">${val}</td>`;
                  })
                  .join("")}
              </tr>`,
            )
            .join("")}
        </tbody>
      </table>
    </div>`;
}

function formatInlineMarkdown(esc, rawLine) {
  const codeTokens = [];
  const withPlaceholders = String(rawLine ?? "").replace(/`([^`]+)`/g, (_m, code) => {
    const idx = codeTokens.push(`<code>${esc(code)}</code>`) - 1;
    return `\u0000CODE${idx}\u0000`;
  });
  let safe = esc(withPlaceholders);
  safe = safe.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  safe = safe.replace(/(^|[\s(])\*([^*]+)\*(?=[\s).,;:!?]|$)/g, "$1<em>$2</em>");
  return safe.replace(/\u0000CODE(\d+)\u0000/g, (_m, i) => codeTokens[Number(i)] || "");
}

function renderSafeMarkdown(ui, rawText) {
  const esc = ui.escapeHtml;
  const lines = String(rawText ?? "").split(/\r?\n/);
  const blocks = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    if (trimmed.startsWith("```")) {
      const codeLines = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(esc(lines[i]));
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push(`<pre class="sc-site-md-pre"><code>${codeLines.join("\n")}</code></pre>`);
      continue;
    }

    if (/^---+$|^\*\*\*+$/.test(trimmed)) {
      blocks.push("<hr />");
      i += 1;
      continue;
    }

    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1].length;
      blocks.push(`<h${level}>${formatInlineMarkdown(esc, headingMatch[2])}</h${level}>`);
      i += 1;
      continue;
    }

    if (
      trimmed.startsWith("|") &&
      i + 1 < lines.length &&
      /^\|\s*[: -]+/.test(lines[i + 1].trim()) &&
      lines[i + 1].includes("-")
    ) {
      const parseCells = (rowStr) =>
        rowStr
          .trim()
          .replace(/^\|/, "")
          .replace(/\|$/, "")
          .split("|")
          .map((c) => formatInlineMarkdown(esc, c.trim()));
      const headers = parseCells(trimmed);
      i += 2;
      const bodyRows = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        bodyRows.push(parseCells(lines[i]));
        i += 1;
      }
      blocks.push(
        `<div class="table-wrapper" tabindex="0" role="region" aria-label="Document table"><table><thead><tr>${headers.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${bodyRows.map((r) => `<tr>${r.map((c, idx) => (idx === 0 ? `<th scope="row">${c}</th>` : `<td data-label="${esc((headers[idx] || "").replace(/<[^>]*>/g, ""))}">${c}</td>`)).join("")}</tr>`).join("")}</tbody></table></div>`,
      );
      continue;
    }

    if (trimmed.startsWith(">")) {
      const quoteLines = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        quoteLines.push(formatInlineMarkdown(esc, lines[i].trim().replace(/^>\s?/, "")));
        i += 1;
      }
      blocks.push(`<blockquote>${quoteLines.join("<br />")}</blockquote>`);
      continue;
    }

    if (/^[-*]\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(`<li>${formatInlineMarkdown(esc, lines[i].trim().replace(/^[-*]\s+/, ""))}</li>`);
        i += 1;
      }
      blocks.push(`<ul>${items.join("")}</ul>`);
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(`<li>${formatInlineMarkdown(esc, lines[i].trim().replace(/^\d+\.\s+/, ""))}</li>`);
        i += 1;
      }
      blocks.push(`<ol>${items.join("")}</ol>`);
      continue;
    }

    const paraLines = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trim().startsWith("```") &&
      !/^(#{1,4})\s+/.test(lines[i].trim()) &&
      !/^---+$|^\*\*\*+$/.test(lines[i].trim()) &&
      !lines[i].trim().startsWith(">") &&
      !/^[-*]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim()) &&
      !(lines[i].trim().startsWith("|") && i + 1 < lines.length && /^\|\s*[: -]+/.test(lines[i + 1].trim()))
    ) {
      paraLines.push(formatInlineMarkdown(esc, lines[i].trim()));
      i += 1;
    }
    if (paraLines.length > 0) {
      blocks.push(`<p>${paraLines.join(" ")}</p>`);
    }
  }

  return blocks.join("\n");
}

function renderNoteArticleSection(ui, state, sec) {
  const esc = ui.escapeHtml;
  const ref = String(sec.data?.sourceNoteRef || "auto").trim();
  const sources = ui?.listSiteArticleSources?.() || [];
  for (const getArticle of sources) {
    try {
      const article = getArticle?.(state, ref, sec);
      if (article && typeof article.content === "string") {
        const content = interpolateSpaceTokens(article.content, state);
        const alias = String(article.alias || "@note");
        const badge = String(article.badge || "Live");
        return `
          <article class="sc-site-article" data-live-note-article="${esc(String(article.id || "source"))}">
            <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0.5rem;margin-block-end:0.9rem">
              <span class="mono" style="font-size:0.8rem;color:var(--site-muted)">Source note: ${esc(alias)}</span>
              <div style="display:flex;align-items:center;gap:0.45rem">
                <span class="badge badge-ok">${esc(badge)}</span>
                ${article.printable !== false ? `<button type="button" class="btn btn-secondary btn-sm" data-site-print>Print / PDF</button>` : ""}
              </div>
            </div>
            <div class="sc-site-article-body">${renderSafeMarkdown(ui, content)}</div>
          </article>`;
      }
    } catch {
      // Never let a single article source provider crash site rendering.
    }
  }
  const notes = Object.values(state.projection?.entities?.["collab.note"] || {}).filter(
    (n) => n.data?.archived !== true && n.data?.siteVisibility !== "hidden",
  );
  let target = null;
  if (ref && ref !== "auto") {
    target =
      notes.find((n) => n.id === ref || String(n.data?.alias || "").toLowerCase() === ref.toLowerCase()) || null;
  }
  if (!target) {
    target = ui.getPrimaryNote?.() || notes[0] || null;
  }
  if (!target) {
    const fallbackBody = interpolateSpaceTokens(String(sec.data?.body || "").trim(), state);
    return fallbackBody
      ? `<div class="sc-site-article"><div class="sc-site-article-body">${renderSafeMarkdown(ui, fallbackBody)}</div></div>`
      : `<p style="color:var(--site-muted);margin:0">Install Shared Notes or add body copy to publish live editorial dispatches.</p>`;
  }
  const working = ui.getNoteWorkingCopy?.(target.id);
  const content = interpolateSpaceTokens(String(working?.content ?? target.data?.content ?? ""), state);
  const alias = String(working?.alias ?? target.data?.alias ?? "@note");
  return `
    <article class="sc-site-article" data-live-note-article="${esc(target.id)}">
      <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0.5rem;margin-block-end:0.9rem">
        <span class="mono" style="font-size:0.8rem;color:var(--site-muted)">Source note: ${esc(alias)}</span>
        <div style="display:flex;align-items:center;gap:0.45rem">
          <span class="badge badge-ok">Keystroke-live</span>
          <button type="button" class="btn btn-secondary btn-sm" data-site-print>Print / PDF</button>
        </div>
      </div>
      <div class="sc-site-article-body">${renderSafeMarkdown(ui, content)}</div>
    </article>`;
}

function renderBentoSection(ui, state, sec) {
  const esc = ui.escapeHtml;
  const lines = interpolateSpaceTokens(String(sec.data?.body || ""), state)
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) {
    return `<p style="color:var(--site-muted);margin:0">Add lines formatted as <code>Headline | Detail | Tag</code> to render bento cards.</p>`;
  }
  return `
    <div class="sc-site-grid">
      ${lines
        .map((line) => {
          const [title, summary, tag] = line.split("|").map((s) => (s || "").trim());
          return `
            <div class="sc-site-card">
              <div style="display:flex;flex-direction:column;gap:0.4rem">
                ${tag ? `<span class="sc-site-eyebrow">${esc(tag)}</span>` : ""}
                <h3 class="sc-site-card-title">${esc(title)}</h3>
                ${summary ? `<p style="margin:0;font-size:0.88rem;color:var(--site-muted);line-height:1.5">${esc(summary)}</p>` : ""}
              </div>
            </div>`;
        })
        .join("")}
    </div>`;
}

function renderInlineIntentFormSection(ui, state, page, sec) {
  const esc = ui.escapeHtml;
  const rawAction = String(sec.data?.actionIntentId || "auto").trim();
  const resolvedAction =
    rawAction === "auto" || !rawAction ? pickAutoActionIntentId(state, pickAutoEntityId(state), ui) : rawAction;
  const forwardCell = String(page?.data?.forwardCell || "").trim().replace(/^@+/, "");
  const myHandle = String(state.alias || "@visitor");
  const hasKey = Boolean(ui.getCryptoIdentity?.()?.pubKeyToken);
  const prefill = localSiteState.prefillIntent;
  const selectedBanner =
    prefill && prefill.label
      ? `<div class="badge badge-ok" style="align-self:flex-start">Selected: ${esc(prefill.label)}</div>`
      : "";

  const draft = loadSiteDraft(state.cellId, sec.id);
  const draftVals = draft.values || {};
  const isGuest = ui.isGuestAlias ? ui.isGuestAlias(myHandle) : /^@(guest|visitor|peer-\d+)$/i.test(myHandle);

  const promoHtml =
    localSiteState.lastReceipt && isGuest
      ? `<form class="sc-site-promo-card" data-site-promo-form style="margin-block-start:0.65rem;padding-block-start:0.65rem;border-block-start:1px solid var(--site-accent);display:flex;flex-wrap:wrap;align-items:center;gap:0.45rem">
           <span style="font-size:0.8rem;font-weight:700">Keep your handle &amp; verified receipt:</span>
           <input class="sc-site-input" style="max-inline-size:11rem;padding:0.35rem 0.6rem" name="promoHandle" data-site-promo-handle placeholder="@your-handle" autocomplete="username" required />
           <button type="submit" class="sc-site-btn-primary" style="padding:0.35rem 0.75rem;font-size:0.8rem">Claim @handle</button>
           <button type="button" class="sc-site-btn-secondary" style="padding:0.35rem 0.7rem;font-size:0.8rem" data-site-open-join>Sign in / Passkey</button>
         </form>`
      : "";

  const receiptHtml = localSiteState.lastReceipt
    ? `<div style="padding:0.85rem 1rem;border-radius:12px;background:color-mix(in srgb,var(--site-accent) 12%,var(--site-surface-alt));border:1px solid var(--site-accent);font-size:0.84rem">
         <strong>Verified Protocol Action Recorded</strong>
         <div class="mono" style="margin-block-start:0.25rem;font-size:0.78rem">${esc(localSiteState.lastReceipt)}</div>
         ${promoHtml}
       </div>`
    : "";

  const isEnvelopeMode = resolvedAction.startsWith("envelope:") || Boolean(forwardCell);
  const intentDef = !isEnvelopeMode ? state.schema?.intents?.[resolvedAction] : null;

  if (!intentDef) {
    const envKind = resolvedAction.startsWith("envelope:") ? resolvedAction.slice("envelope:".length) : "order";
    const targetSpace = forwardCell || String(state.cellId || "demo");
    const envFromVal = draftVals.fromAlias ?? myHandle;
    const envCellVal = draftVals.visitorCell ?? "";
    const envMsgVal = draftVals.message ?? (prefill?.label ? `Request regarding ${prefill.label}: ` : "");
    return `
      <form class="sc-site-form-card" data-site-envelope-form="${esc(envKind)}" data-site-target-space="${esc(targetSpace)}" data-site-draft-id="${esc(sec.id)}">
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0.5rem">
          <div style="font-size:0.82rem;color:var(--site-muted)">
            Acting as <strong class="mono">${esc(myHandle)}</strong> ${hasKey ? `<span class="badge badge-ok">ECDSA did:p256 ready</span>` : `<span class="badge">Guest handle</span>`}
          </div>
          <span class="mono" style="font-size:0.76rem;color:var(--site-muted)">Signed Envelope → @${esc(targetSpace)}</span>
        </div>
        ${selectedBanner}
        ${receiptHtml}
        <div class="sc-site-form-grid">
          <div>
            <label style="display:block;font-size:0.78rem;font-weight:700;margin-block-end:0.25rem">Your @handle</label>
            <input class="sc-site-input" name="fromAlias" value="${esc(envFromVal)}" placeholder="@your-handle" required />
          </div>
          <div>
            <label style="display:block;font-size:0.78rem;font-weight:700;margin-block-end:0.25rem">Your Space (optional 2-sided receipt)</label>
            <input class="sc-site-input" name="visitorCell" value="${esc(envCellVal)}" placeholder="@your-space (receives signed copy)" />
          </div>
        </div>
        <div>
          <label style="display:block;font-size:0.78rem;font-weight:700;margin-block-end:0.25rem">Details / Request</label>
          <textarea class="sc-site-input" name="message" rows="3" required placeholder="Order items, preferred booking date, or request details...">${esc(envMsgVal)}</textarea>
        </div>
        <div style="display:flex;justify-content:flex-end">
          <button type="submit" class="sc-site-btn-primary">${esc(sec.data?.ctaLabel || "Send Signed Envelope")}</button>
        </div>
      </form>`;
  }

  const visibleFields = (intentDef.fields || []).filter((f) => !f.name.startsWith("__"));
  return `
    <form class="sc-site-form-card" data-site-intent-form="${esc(intentDef.id)}" data-site-draft-id="${esc(sec.id)}">
      <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0.5rem">
        <div style="font-size:0.82rem;color:var(--site-muted)">
          Acting as <strong class="mono">${esc(myHandle)}</strong> ${hasKey ? `<span class="badge badge-ok">ECDSA did:p256 signed</span>` : ""}
        </div>
        <span class="mono" style="font-size:0.76rem;color:var(--site-muted)">Direct Intent · ${esc(intentDef.id)}</span>
      </div>
      ${selectedBanner}
      ${receiptHtml}
      <div class="sc-site-form-grid">
        ${visibleFields
          .map((field) => {
            const prefillMatch =
              prefill && (field.refEntity === prefill.entityId || field.name === "description" || field.name === "title" || field.name === "summary");
            const preVal = prefillMatch
              ? field.refEntity === prefill.entityId
                ? prefill.recordId
                : prefill.label
              : Object.hasOwn(draftVals, field.name)
                ? draftVals[field.name]
                : field.defaultValue ?? "";
            if (field.type === "enum" && Array.isArray(field.options)) {
              return `
                <div>
                  <label style="display:block;font-size:0.78rem;font-weight:700;margin-block-end:0.25rem">${esc(field.label)}${field.required ? " *" : ""}</label>
                  <select class="sc-site-input" name="${esc(field.name)}" ${field.required ? "required" : ""}>
                    ${field.options
                      .map((opt) => `<option value="${esc(opt)}"${String(preVal) === opt ? " selected" : ""}>${esc(opt)}</option>`)
                      .join("")}
                  </select>
                </div>`;
            }
            if (field.type === "ref" && field.refEntity) {
              const opts = Object.values(state.projection?.entities?.[field.refEntity] || {}).filter(
                (r) => r.data?.archived !== true,
              );
              if (opts.length > 0) {
                return `
                  <div>
                    <label style="display:block;font-size:0.78rem;font-weight:700;margin-block-end:0.25rem">${esc(field.label)}${field.required ? " *" : ""}</label>
                    <select class="sc-site-input" name="${esc(field.name)}" ${field.required ? "required" : ""}>
                      ${!field.required ? `<option value="">— Optional —</option>` : ""}
                      ${opts
                        .map(
                          (r) =>
                            `<option value="${esc(r.id)}"${String(preVal) === r.id ? " selected" : ""}>${esc(String(r.data?.alias || r.data?.headline || r.id))}</option>`,
                        )
                        .join("")}
                    </select>
                  </div>`;
              }
            }
            if (field.type === "text") {
              return `
                <div style="grid-column:1 / -1">
                  <label style="display:block;font-size:0.78rem;font-weight:700;margin-block-end:0.25rem">${esc(field.label)}${field.required ? " *" : ""}</label>
                  <textarea class="sc-site-input" name="${esc(field.name)}" rows="3" placeholder="${esc(field.placeholder || "")}" ${field.required ? "required" : ""}>${esc(String(preVal))}</textarea>
                </div>`;
            }
            const inputType =
              field.type === "number" || field.type === "integer" || field.type === "currency"
                ? "number"
                : field.type === "date"
                  ? "date"
                  : "text";
            return `
              <div>
                <label style="display:block;font-size:0.78rem;font-weight:700;margin-block-end:0.25rem">${esc(field.label)}${field.required ? " *" : ""}</label>
                <input class="sc-site-input" type="${inputType}" step="${field.type === "integer" ? "1" : "any"}" name="${esc(field.name)}" value="${esc(String(preVal))}" placeholder="${esc(field.placeholder || "")}" ${field.required ? "required" : ""} />
              </div>`;
          })
          .join("")}
        <div>
          <label style="display:block;font-size:0.78rem;font-weight:700;margin-block-end:0.25rem">Your Space (optional 2-sided receipt)</label>
          <input class="sc-site-input" name="__visitorCell" value="${esc(draftVals.__visitorCell ?? "")}" placeholder="@your-space (sends signed receipt Envelope)" />
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:0.5rem">
        <button type="submit" class="sc-site-btn-primary">${esc(sec.data?.ctaLabel || intentDef.label)}</button>
      </div>
    </form>`;
}

function renderAppSlotSection(ui, state, sec) {
  const esc = ui.escapeHtml;
  const slotName = String(sec.data?.slotName || "").trim();
  if (!slotName) {
    return `<div class="sc-site-card"><p style="margin:0;color:var(--site-muted)">Set a <code>slotName</code> on this section to project a registered app view slot live.</p></div>`;
  }
  const spec = ui.getSiteSection?.(slotName);
  if (!spec || typeof spec.render !== "function") {
    return `<div class="sc-site-card"><p style="margin:0;color:var(--site-muted)">App view slot <code>${esc(slotName)}</code> is not registered yet. Install the matching app package to activate this live surface.</p></div>`;
  }
  return `<div class="sc-site-app-slot" data-site-app-slot="${esc(slotName)}" data-site-sec-id="${esc(sec.id)}">${spec.render(state, sec, { visitorMode: isVisitorModeActive() })}</div>`;
}

function renderCustomFrameSection(ui, sec) {
  const esc = ui.escapeHtml;
  const d = sec.data || {};
  const url = String(d.sandboxUrl || "").trim();
  if (!url) {
    return `<div class="sc-site-card"><p style="margin:0;color:var(--site-muted)">Set an HTTPS <code>sandboxUrl</code> on this section to mount a full-custom WebGL, 3D, or bespoke brand micro-frontend via <code>&lt;sc-sandbox-frame&gt;</code>.</p></div>`;
  }
  const allowed = String(d.actionIntentId || "").trim();
  const rawEntities = String(d.sourceEntityId || "").trim();
  const allowedEntities = !rawEntities || rawEntities === "auto" ? "*" : rawEntities;
  return `<sc-sandbox-frame src="${esc(url)}" title="${esc(d.heading || "Custom Surface")}" allowed-intents="${esc(allowed === "auto" ? "" : allowed)}" allowed-entities="${esc(allowedEntities)}"></sc-sandbox-frame>`;
}

function renderWebsiteSection(ui, state, page, sec, isStewardMode) {
  const esc = ui.escapeHtml;
  const d = sec.data || {};
  const kind = String(d.sectionKind || "entity-view");
  const editBtns =
    isStewardMode && !String(sec.id).startsWith("auto-")
      ? `<div style="display:flex;gap:0.35rem">
           <button type="button" class="btn btn-secondary btn-sm" data-site-edit-sec="${esc(sec.id)}">Edit</button>
           <button type="button" class="btn btn-secondary btn-sm" data-site-archive-sec="${esc(sec.id)}">Hide</button>
         </div>`
      : "";

  if (kind === "hero") {
    const heroHeading = interpolateSpaceTokens(d.heading || page?.data?.headline || "Living Website View", state);
    const heroBody = d.body
      ? interpolateSpaceTokens(d.body, state)
      : page?.data?.tagline
        ? interpolateSpaceTokens(page.data.tagline, state)
        : "";
    return `
      <section id="sec-${esc(sec.id)}" class="sc-site-hero">
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0.5rem">
          <span class="sc-site-eyebrow">${esc(d.eyebrow || page?.data?.heroBadge || "LIVE SOVEREIGN SURFACE")}</span>
          <div style="display:flex;align-items:center;gap:0.4rem">
            <span class="badge badge-ok">${state.chain?.valid !== false ? "SHA-256 Verified Live" : "Syncing"}</span>
            ${editBtns}
          </div>
        </div>
        <h1>${esc(heroHeading)}</h1>
        ${heroBody ? `<p class="sc-site-lead">${esc(heroBody)}</p>` : ""}
        <div class="sc-site-cta-row">
          ${d.ctaLabel ? `<button type="button" class="sc-site-btn-primary" data-site-jump="${esc(d.ctaTarget || "#")}">${esc(d.ctaLabel)}</button>` : ""}
          <button type="button" class="sc-site-btn-secondary" data-site-share-link>Share Link</button>
        </div>
      </section>`;
  }

  if (kind === "app-slot") {
    return `
      <section id="sec-${esc(sec.id)}" class="sc-site-section">
        ${
          editBtns
            ? `<div style="display:flex;justify-content:flex-end;gap:0.35rem;margin-block-end:0.35rem">${editBtns}</div>`
            : ""
        }
        ${renderAppSlotSection(ui, state, sec)}
      </section>`;
  }

  let innerHtml = "";
  if (kind === "entity-view") innerHtml = renderEntitySection(ui, state, sec);
  else if (kind === "register-view") innerHtml = renderRegisterSection(ui, state, sec);
  else if (kind === "note-article") innerHtml = renderNoteArticleSection(ui, state, sec);
  else if (kind === "bento") innerHtml = renderBentoSection(ui, state, sec);
  else if (kind === "intent-form") innerHtml = renderInlineIntentFormSection(ui, state, page, sec);
  else if (kind === "custom-frame") innerHtml = renderCustomFrameSection(ui, sec);

  return `
    <section id="sec-${esc(sec.id)}" class="sc-site-section">
      <div class="sc-site-sec-head">
        <div>
          ${d.eyebrow ? `<div class="sc-site-eyebrow">${esc(d.eyebrow)}</div>` : ""}
          <h2>${esc(d.heading || "Section")}</h2>
          ${kind !== "bento" && kind !== "note-article" && d.body ? `<p style="margin:0.25rem 0 0;color:var(--site-muted);font-size:0.9rem;max-inline-size:66ch">${esc(d.body)}</p>` : ""}
        </div>
        ${editBtns}
      </div>
      ${innerHtml}
    </section>`;
}

function renderStudioView(ui, state, _pages, activePage) {
  const esc = ui.escapeHtml;
  const sections = activePage ? getPageSections(state, activePage.id) : [];
  const ledgerRows = state.projection?.registers?.["site.publicationLedger"] || [];
  const isDefaultShell = state.projection?.uiConfig?.activeShell === "site";

  return `
    <div style="display:flex;flex-direction:column;gap:1rem">
      <section class="sc-site-card">
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0.75rem">
          <div>
            <h2 style="margin:0;font-size:1.15rem">Website Layout &amp; Theme Studio</h2>
            <p style="margin:0.2rem 0 0;font-size:0.86rem;color:var(--site-muted)">
              Pages and sections are thin View specs over your live Space records — zero data duplication.
            </p>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:0.45rem">
            <button type="button" class="btn btn-primary btn-sm" data-site-autocompose>Auto-Compose From Installed Apps</button>
            <button type="button" class="btn btn-secondary btn-sm" data-site-new-page>+ Page</button>
            ${activePage ? `<button type="button" class="btn btn-secondary btn-sm" data-site-new-section="${esc(activePage.id)}">+ Section</button>` : ""}
            <button type="button" class="btn btn-secondary btn-sm" data-site-make-default>${isDefaultShell ? "Default Space View ✓" : "Set as Default Space View"}</button>
            <button type="button" class="btn btn-secondary btn-sm" data-site-mint-visitor-grant>Copy Scoped Visitor Link (scgrant_)</button>
          </div>
        </div>

        ${
          activePage
            ? `<div style="display:flex;flex-wrap:wrap;align-items:center;gap:0.45rem;padding-block-start:0.65rem;border-block-start:1px solid var(--site-border)">
                 <span style="font-size:0.78rem;font-weight:700;color:var(--site-muted)">Quick Theme (${esc(activePage.data?.alias || "#page")}):</span>
                 ${["editorial", "storefront", "obsidian", "organic", "swiss"]
                   .map(
                     (th) =>
                       `<button type="button" class="filter-pill" data-site-quick-theme="${esc(th)}" data-site-page-id="${esc(activePage.id)}"${activePage.data?.theme === th ? ' aria-current="true"' : ""}>${esc(th)}</button>`,
                   )
                   .join("")}
                 <button type="button" class="btn btn-secondary btn-sm" style="margin-inline-start:auto" data-site-edit-page="${esc(activePage.id)}">Page Settings</button>
               </div>`
            : ""
        }
      </section>

      <section class="sc-site-card">
        <h3 style="margin:0;font-size:1rem">Sections on ${esc(activePage?.data?.headline || "Auto-Projected Home")} (${sections.length})</h3>
        ${
          sections.length === 0
            ? `<p style="margin:0;font-size:0.86rem;color:var(--site-muted)">Using zero-config auto-projection right now. Click <strong>Auto-Compose From Installed Apps</strong> above to materialize editable section cards.</p>`
            : `<div class="sc-site-grid">
                 ${sections
                   .map(
                     (sec) => `
                     <div class="sc-site-card">
                       <div>
                         <div style="display:flex;justify-content:space-between;gap:0.4rem">
                           <span class="mono" style="font-weight:700;font-size:0.82rem">${esc(sec.data?.alias || sec.id)}</span>
                           <span class="badge">${esc(sec.data?.sectionKind || "entity-view")}</span>
                         </div>
                         <h4 style="margin:0.35rem 0 0.2rem;font-size:0.96rem">${esc(sec.data?.heading || "")}</h4>
                         <div style="font-size:0.78rem;color:var(--site-muted)">Order ${esc(String(sec.data?.sortOrder ?? 10))} · Layout ${esc(sec.data?.layoutStyle || "default")}</div>
                       </div>
                       <div style="display:flex;gap:0.4rem">
                         <button type="button" class="btn btn-secondary btn-sm" data-site-edit-sec="${esc(sec.id)}">Edit</button>
                         <button type="button" class="btn btn-secondary btn-sm" data-site-archive-sec="${esc(sec.id)}">Archive</button>
                       </div>
                     </div>`,
                   )
                   .join("")}
               </div>`
        }
      </section>

      ${
        ledgerRows.length > 0
          ? `<section class="sc-site-card">
               <h3 style="margin:0;font-size:1rem">Website Surface Register (${ledgerRows.length})</h3>
               <div class="table-wrapper" tabindex="0" role="region" aria-label="Website surface register">
                 <table>
                   <thead><tr><th>Page</th><th>Slug</th><th>Status</th><th>Theme</th><th>Sections</th><th>Live Bindings</th><th>Standing</th></tr></thead>
                   <tbody>
                     ${ledgerRows
                       .map(
                         (r) =>
                           `<tr>
                              <th scope="row" class="mono">${esc(String(r.values?.pageAlias || ""))}</th>
                              <td data-label="Slug" class="mono">${esc(String(r.values?.slug || ""))}</td>
                              <td data-label="Status"><span class="badge">${esc(String(r.values?.status || ""))}</span></td>
                              <td data-label="Theme">${esc(String(r.values?.theme || ""))}</td>
                              <td data-label="Sections">${esc(String(r.values?.sectionCount ?? 0))}</td>
                              <td data-label="Live Bindings">${esc(String(r.values?.liveBindings ?? 0))}</td>
                              <td data-label="Standing"><span class="badge badge-ok">${esc(String(r.values?.standing || ""))}</span></td>
                            </tr>`,
                       )
                       .join("")}
                   </tbody>
                 </table>
               </div>
             </section>`
          : ""
      }
    </div>`;
}

function renderCurationView(ui, state) {
  const esc = ui.escapeHtml;
  const entities = Object.values(state.schema?.entities || {}).filter(
    (e) => e.id !== "site.page" && e.id !== "site.section",
  );
  if (entities.length === 0) {
    return ui.renderEmptyState({
      title: "No domain entities installed yet",
      desc: "Install any domain app to curate which records feature on your Website View.",
    });
  }
  const activeEid =
    entities.find((e) => e.id === localSiteState.curationEntityId)?.id || pickAutoEntityId(state) || entities[0].id;
  const entityDef = state.schema.entities[activeEid];
  const records = Object.values(state.projection?.entities?.[activeEid] || {}).filter(
    (r) => r.data?.archived !== true,
  );

  return `
    <section class="sc-site-card">
      <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0.6rem">
        <div>
          <h2 style="margin:0;font-size:1.1rem">Record Visibility Curation (<code>site.publishable</code>)</h2>
          <p style="margin:0.2rem 0 0;font-size:0.84rem;color:var(--site-muted)">Feature or hide individual Space records on the Website View without copying data.</p>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:0.35rem">
          ${entities
            .map(
              (e) =>
                `<button type="button" class="filter-pill" data-site-curate-entity="${esc(e.id)}"${e.id === activeEid ? ' aria-current="true"' : ""}>${esc(e.pluralLabel)}</button>`,
            )
            .join("")}
        </div>
      </div>

      ${
        records.length === 0
          ? `<p style="margin:0;color:var(--site-muted)">No active records in ${esc(entityDef.pluralLabel)} yet.</p>`
          : `<div class="sc-site-grid">
               ${records
                 .slice(0, 24)
                 .map((rec) => {
                   const vis = String(rec.data?.siteVisibility || "default");
                   const title = rec.data?.[entityDef.titleField] || rec.data?.alias || rec.id;
                   return `
                     <div class="sc-site-card${vis === "featured" ? " is-featured" : ""}">
                       <div style="display:flex;justify-content:space-between;align-items:center;gap:0.4rem">
                         <strong>${esc(String(title))}</strong>
                         <span class="badge ${vis === "featured" ? "badge-ok" : vis === "hidden" ? "badge-danger" : ""}">${esc(vis)}</span>
                       </div>
                       <div style="display:flex;flex-wrap:wrap;gap:0.35rem">
                         ${["featured", "default", "hidden"]
                           .map(
                             (mode) =>
                               `<button type="button" class="filter-pill" data-site-set-vis="${esc(mode)}" data-site-vis-eid="${esc(activeEid)}" data-site-vis-rid="${esc(rec.id)}"${vis === mode ? ' aria-current="true"' : ""}>${mode === "featured" ? "★ Featured" : mode}</button>`,
                           )
                           .join("")}
                       </div>
                     </div>`;
                 })
                 .join("")}
             </div>`
      }
    </section>`;
}

function wireSiteShell(root, ui) {
  const state = ui.getState();

  root.querySelectorAll("[data-shell-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      localSiteState.initialSlug = "";
    });
  });

  root.querySelectorAll("[data-site-toggle-visitor]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const next = !isVisitorModeActive();
      setVisitorMode(next, state.cellId);
      ui.renderView();
    });
  });

  root.querySelectorAll("[data-site-open-studio]").forEach((btn) => {
    btn.addEventListener("click", () => {
      setVisitorMode(false, state.cellId);
      ui.setShellTab("studio", "site");
    });
  });

  root.querySelectorAll("[data-site-ext-action]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const actionId = btn.getAttribute("data-site-ext-action") || "";
      const actions = ui.listSiteActions?.(isVisitorModeActive()) || [];
      const matched = actions.find((a) => a.id === actionId);
      if (matched && typeof matched.onClick === "function") {
        matched.onClick({ cellId: state.cellId, visitorMode: isVisitorModeActive() });
      }
    });
  });

  root.querySelectorAll("[data-site-open-space]").forEach((btn) => {
    btn.addEventListener("click", () => {
      setVisitorMode(false, state.cellId);
      ui.renderView();
      setTimeout(() => ui.openWorkspaceDialog?.(), 20);
    });
  });

  root.querySelectorAll("[data-site-print]").forEach((btn) => {
    btn.addEventListener("click", () => window.print());
  });

  root.querySelectorAll("[data-site-share-link]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const surfacePath =
        typeof ui.formatSurfacePath === "function"
          ? ui.formatSurfacePath(state.cellId)
          : `/s/${encodeURIComponent(state.cellId)}`;
      const slugUrl = `${location.origin}${surfacePath}`;
      ui.copyTextWithFeedback(slugUrl, btn, ui.isCustomDomainMode?.() ? "Copied Site Link" : "Copied /s/ Link");
    });
  });

  root.querySelectorAll("[data-site-mint-visitor-grant]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      try {
        const pages = getActivePages(state);
        const allowedIntents = collectSiteAllowedIntents(state, pages);
        const minted = await ui.mintCapabilityGrant({
          scopes: allowedIntents.length > 0 ? ["read", "write"] : ["read"],
          allowedIntents,
          expiresInHours: 24 * 14,
          bindMyKey: true,
        });
        if (!minted?.token) return;
        const surfacePath =
          typeof ui.formatSurfacePath === "function"
            ? ui.formatSurfacePath(state.cellId)
            : `/s/${encodeURIComponent(state.cellId)}`;
        const link = `${location.origin}${surfacePath}#token=${encodeURIComponent(minted.token)}`;
        ui.copyTextWithFeedback(link, btn, "Copied Scoped Link");
        ui.toast(`Copied visitor link scoped to: ${allowedIntents.join(", ") || "read-only"}.`, "success");
      } catch (err) {
        ui.toast(err?.message || "Could not mint visitor capability link.", "error");
      }
    });
  });

  root.querySelectorAll("[data-site-jump]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = String(btn.dataset.siteJump || "").trim();
      if (!target) return;
      if (target === "action:new-space") {
        setVisitorMode(false, state.cellId);
        ui.renderView();
        setTimeout(() => ui.openWorkspaceDialog?.(), 20);
      } else if (target.startsWith("#")) {
        const el = root.querySelector(target);
        el?.scrollIntoView({ behavior: "smooth", block: "start" });
      } else {
        localSiteState.initialSlug = "";
        ui.setShellTab(`page:${target}`, "site");
      }
    });
  });

  root.querySelectorAll("[data-site-pick-record]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const [entityId, recordId] = String(btn.dataset.sitePickRecord || "").split(":");
      const intentId = String(btn.dataset.sitePickIntent || "");
      const label = String(btn.dataset.sitePickLabel || recordId);
      localSiteState.prefillIntent = { entityId, recordId, intentId, label };
      ui.renderView();
      setTimeout(() => {
        const form = document.querySelector("[data-site-intent-form], [data-site-envelope-form]");
        if (form) form.scrollIntoView({ behavior: "smooth", block: "center" });
        else if (intentId && !intentId.startsWith("envelope:")) {
          ui.openIntentDialog(intentId, { [entityId]: recordId });
        }
      }, 30);
    });
  });

  root.querySelectorAll("[data-site-open-join]").forEach((btn) => {
    btn.addEventListener("click", () => {
      ui.openJoinDialog?.({
        mode: "join",
        reason: "Claim an @handle to sign actions, receive 2-sided receipts, or pair devices.",
      });
    });
  });

  root.querySelectorAll("[data-site-promo-form]").forEach((form) => {
    form.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const input = form.querySelector("[data-site-promo-handle]");
      const cleaned = ui.normalizeAlias(input?.value || "", "");
      if (!cleaned || (ui.isGuestAlias && ui.isGuestAlias(cleaned))) {
        ui.toast("Enter a short handle like @alex.", "error");
        return;
      }
      state.alias = cleaned;
      try { localStorage.setItem("sc_user_alias", cleaned); } catch { /* ignore */ }
      ui.sendWs?.({ type: "presence:set", alias: cleaned });
      if (state.schema?.intents?.["core.createContact"] && !ui.findContactByHandle?.(cleaned)) {
        try {
          const cryptoId = await ui.ensureCryptoIdentity?.();
          await ui.dispatchIntent("core.createContact", {
            alias: cleaned,
            type: "peer",
            ...(cryptoId?.pubKeyToken ? { signingPubKey: cryptoId.pubKeyToken } : {}),
            ...(cryptoId?.encPubKeyToken ? { encryptionPubKey: cryptoId.encPubKeyToken } : {}),
          });
        } catch { /* keep local handle saved */ }
      }
      if (state.schema?.intents?.["devices.registerDevice"]) {
        try {
          const cryptoId = await ui.ensureCryptoIdentity?.();
          if (cryptoId?.did) {
            const hints = ui.getDeviceHints?.() || { platformLabel: "Browser", formFactor: "desktop" };
            const base = cleaned.replace(/^@/, "").slice(0, 14) || "peer";
            await ui.dispatchIntent("devices.registerDevice", {
              alias: ui.normalizeAlias(`@${base}-${hints.formFactor}`),
              ownerAlias: cleaned,
              deviceDid: cryptoId.did,
              signingPubKey: cryptoId.pubKeyToken,
              ...(cryptoId.encPubKeyToken ? { encryptionPubKey: cryptoId.encPubKeyToken } : {}),
              platformLabel: hints.platformLabel,
              formFactor: hints.formFactor,
              trustStatus: "trusted",
              authMethod: "webcrypto",
            });
          }
        } catch { /* ignore if read-only or pending */ }
      }
      ui.updateChrome?.();
      ui.renderView?.();
      ui.toast(`Handle claimed as ${cleaned}.`, "success");
    });
  });

  root.querySelectorAll("[data-site-draft-id]").forEach((form) => {
    const draftId = String(form.dataset.siteDraftId || "");
    if (!draftId) return;
    const persist = () => saveSiteDraft(state.cellId, draftId, form);
    form.addEventListener("input", persist);
    form.addEventListener("change", persist);
  });

  if (localSiteState.prefillIntent && !localSiteState.deepLinkScrolled) {
    localSiteState.deepLinkScrolled = true;
    setTimeout(() => {
      const form = root.querySelector("[data-site-intent-form], [data-site-envelope-form]");
      form?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 60);
  }

  root.querySelectorAll("[data-site-intent-form]").forEach((form) => {
    form.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const intentId = form.dataset.siteIntentForm;
      const draftId = String(form.dataset.siteDraftId || "default");
      const draft = loadSiteDraft(state.cellId, draftId);
      const intentDef = state.schema?.intents?.[intentId];
      if (!intentDef) return;
      const fd = new FormData(form);
      const payload = { __idempotencyKey: draft.idemKey };
      for (const f of intentDef.fields || []) {
        if (!fd.has(f.name)) continue;
        const raw = String(fd.get(f.name) ?? "").trim();
        if (!raw && !f.required) continue;
        if (f.type === "number" || f.type === "currency") payload[f.name] = Number(raw);
        else if (f.type === "integer") payload[f.name] = parseInt(raw, 10);
        else if (f.type === "boolean") payload[f.name] = raw === "true" || raw === "on";
        else payload[f.name] = raw;
      }
      const visitorCell = String(fd.get("__visitorCell") || "").trim().replace(/^@+/, "");
      const submitBtn = form.querySelector('button[type="submit"]');
      if (submitBtn) submitBtn.disabled = true;
      try {
        const res = await ui.dispatchIntent(intentId, payload);
        clearSiteDraft(state.cellId, draftId);
        let receiptMsg = `${intentId} committed to SHA-256 chain`;
        if (visitorCell && visitorCell !== state.cellId) {
          try {
            await ui.sendEnvelope({
              toCell: visitorCell,
              toAlias: state.alias || "@visitor",
              kind: "order",
              message: `Verified receipt for ${intentDef.label} (${JSON.stringify(payload).slice(0, 140)})`,
              sourceEntityId: intentDef.targetEntityId || "",
              sourceRecordId: res?.event?.id || "",
            });
            receiptMsg += ` · Signed receipt Envelope delivered to @${visitorCell}`;
          } catch {
            receiptMsg += ` · (Local action saved; @${visitorCell} receipt skipped)`;
          }
        }
        localSiteState.lastReceipt = receiptMsg;
        localSiteState.prefillIntent = null;
        ui.toast("Verified action recorded.", "success");
        ui.renderView();
      } catch (err) {
        ui.toast(err?.message || "Action failed.", "error");
        if (submitBtn) submitBtn.disabled = false;
      }
    });
  });

  root.querySelectorAll("[data-site-envelope-form]").forEach((form) => {
    form.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const kind = form.dataset.siteEnvelopeForm || "order";
      const draftId = String(form.dataset.siteDraftId || "default");
      const targetSpace = form.dataset.siteTargetSpace || state.cellId;
      const fd = new FormData(form);
      const fromAlias = ui.normalizeAlias(String(fd.get("fromAlias") || state.alias || "@visitor"), "@visitor");
      const visitorCell = String(fd.get("visitorCell") || "").trim().replace(/^@+/, "");
      const message = String(fd.get("message") || "").trim();
      if (!message) return;
      const submitBtn = form.querySelector('button[type="submit"]');
      if (submitBtn) submitBtn.disabled = true;
      try {
        if (targetSpace !== state.cellId) {
          await ui.sendEnvelope({
            toCell: targetSpace,
            toAlias: `@${targetSpace}`,
            kind,
            message: `[Website ${fromAlias}] ${message}`,
          });
        } else if (state.schema?.intents?.["chat.sendMessage"]) {
          const general = Object.values(state.projection?.entities?.["chat.channel"] || {})[0];
          if (general) {
            await ui.dispatchIntent("chat.sendMessage", { channelId: general.id, body: `[Website ${fromAlias}] ${message}` });
          }
        }
        if (visitorCell && visitorCell !== state.cellId) {
          await ui.sendEnvelope({
            toCell: visitorCell,
            toAlias: fromAlias,
            kind,
            message: `Receipt from @${state.cellId}: ${message}`,
          });
        }
        clearSiteDraft(state.cellId, draftId);
        localSiteState.lastReceipt = `Signed ${kind} Envelope dispatched${visitorCell ? ` + receipt sent to @${visitorCell}` : ""}`;
        localSiteState.prefillIntent = null;
        ui.toast("Signed Envelope sent.", "success");
        ui.renderView();
      } catch (err) {
        ui.toast(err?.message || "Could not send Envelope.", "error");
        if (submitBtn) submitBtn.disabled = false;
      }
    });
  });

  root.querySelectorAll("[data-site-new-page]").forEach((btn) => {
    btn.addEventListener("click", () => ui.openIntentDialog("site.createPage", {}));
  });

  root.querySelectorAll("[data-site-edit-page]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const page = state.projection?.entities?.["site.page"]?.[btn.dataset.siteEditPage];
      if (!page) return;
      ui.openIntentDialog("site.updatePage", { pageId: page.id, ...page.data });
    });
  });

  root.querySelectorAll("[data-site-new-section]").forEach((btn) => {
    btn.addEventListener("click", () => {
      ui.openIntentDialog("site.createSection", { pageRef: btn.dataset.siteNewSection });
    });
  });

  root.querySelectorAll("[data-site-edit-sec]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const sec = state.projection?.entities?.["site.section"]?.[btn.dataset.siteEditSec];
      if (!sec) return;
      ui.openIntentDialog("site.updateSection", { sectionId: sec.id, ...sec.data });
    });
  });

  root.querySelectorAll("[data-site-archive-sec]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      await ui.dispatchIntent("site.archiveSection", { sectionId: btn.dataset.siteArchiveSec });
      ui.toast("Section hidden from page.", "info");
    });
  });

  root.querySelectorAll("[data-site-quick-theme]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const page = state.projection?.entities?.["site.page"]?.[btn.dataset.sitePageId];
      if (!page) return;
      const theme = btn.dataset.siteQuickTheme;
      await ui.dispatchIntent("site.updatePage", {
        pageId: page.id,
        alias: page.data?.alias || "#home",
        slug: page.data?.slug || "home",
        headline: page.data?.headline || "Living Space Surface",
        tagline: page.data?.tagline || "",
        theme,
        fontStyle: theme === "editorial" ? "serif" : theme === "swiss" ? "mono" : "sans",
        layoutWidth: page.data?.layoutWidth || "standard",
        accentColor: page.data?.accentColor || "#0f766e",
        status: page.data?.status || "published",
      });
    });
  });

  root.querySelectorAll("[data-site-make-default]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      await ui.dispatchIntent("kernel.configureUi", { activeShell: "site" });
      ui.toast("Website set as default Space view.", "success");
    });
  });

  root.querySelectorAll("[data-site-autocompose]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      btn.disabled = true;
      try {
        let pages = getActivePages(state);
        let homePage = pages[0];
        if (!homePage) {
          const brandTitle = state.projection?.uiConfig?.brandLabel || String(state.cellId || "space").toUpperCase();
          const created = await ui.dispatchIntent("site.createPage", {
            alias: "#home",
            slug: "home",
            headline: `${brandTitle} — Live Surface`,
            tagline: "Projected live from Space entities, collaborative notes, and deterministic registers.",
            theme: "editorial",
            fontStyle: "serif",
            layoutWidth: "standard",
            accentColor: "#0f766e",
            status: "published",
          });
          homePage = { id: created?.event?.id };
        }
        const pageId = homePage?.id;
        if (pageId) {
          const specs = buildAutoSections(state, state.projection?.uiConfig?.brandLabel || "Sovereign Space");
          let order = 10;
          for (const spec of specs) {
            await ui.dispatchIntent("site.createSection", {
              alias: `#${spec.id}`,
              pageRef: pageId,
              sortOrder: order,
              ...spec.data,
            });
            order += 10;
          }
        }
        ui.toast("Composed live website sections from installed apps.", "success");
        ui.setShellTab("home", "site");
      } catch (err) {
        ui.toast(err?.message || "Auto-compose failed.", "error");
        btn.disabled = false;
      }
    });
  });

  root.querySelectorAll("[data-site-curate-entity]").forEach((btn) => {
    btn.addEventListener("click", () => {
      localSiteState.curationEntityId = btn.dataset.siteCurateEntity;
      ui.renderView();
    });
  });

  root.querySelectorAll("[data-site-set-vis]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      await ui.dispatchIntent("site.setVisibility", {
        targetEntityId: btn.dataset.siteVisEid,
        targetRecordId: btn.dataset.siteVisRid,
        siteVisibility: btn.dataset.siteSetVis,
      });
    });
  });

  root.querySelectorAll("[data-site-app-slot]").forEach((container) => {
    const slotName = String(container.dataset.siteAppSlot || "").trim();
    const secId = String(container.dataset.siteSecId || "").trim();
    const spec = ui.getSiteSection?.(slotName);
    if (!spec || typeof spec.mount !== "function") return;
    const sec = state.projection?.entities?.["site.section"]?.[secId] || { id: secId, data: { slotName } };
    spec.mount(container, ui, state, sec);
  });
}

function registerSiteUI() {
  const ui = getUI();
  if (!ui) return;

  ui.injectStyle?.("site-ui-css", SITE_CSS);

  const bootParams = new URLSearchParams(location.search);
  const parsedRoute = ui.parseBrowserSurfaceRoute?.(location.pathname) ?? null;
  const pathSlugMatch = location.pathname.match(/^\/s\/[a-z0-9][a-z0-9_-]{0,47}\/([a-z0-9][a-z0-9_-]{0,47})\/?$/i);
  if (parsedRoute?.slug) localSiteState.initialSlug = parsedRoute.slug;
  else if (pathSlugMatch) localSiteState.initialSlug = pathSlugMatch[1].toLowerCase();
  else if (bootParams.get("page")) localSiteState.initialSlug = String(bootParams.get("page")).trim().toLowerCase();

  if (bootParams.get("action") || bootParams.get("ref")) {
    const action = String(bootParams.get("action") || "").trim();
    const ref = String(bootParams.get("ref") || "").trim();
    localSiteState.prefillIntent = {
      entityId: "",
      recordId: ref,
      intentId: action,
      label: ref || action,
    };
  }
  if (
    document.documentElement.dataset.siteVisitor === "1" ||
    bootParams.get("mode") === "visit" ||
    Boolean(parsedRoute) ||
    /^\/s\/[a-z0-9][a-z0-9_-]{0,47}/i.test(location.pathname)
  ) {
    document.documentElement.dataset.siteVisitor = "1";
  }

  ui.registerEntityUpdateSpec?.("site.page", {
    intentId: "site.updatePage",
    idField: "pageId",
  });
  ui.registerEntityUpdateSpec?.("site.section", {
    intentId: "site.updateSection",
    idField: "sectionId",
  });

  // Cross-app 1-click "Feature on Website" action on any entity carrying site.publishable
  ui.registerRecordActions?.("*", "site-visibility-action", (entityDef, record) => {
    if (!entityDef || entityDef.id === "site.page" || entityDef.id === "site.section") return [];
    const hasTrait = (entityDef.appliedTraits || []).some((t) => t.traitId === "site.publishable");
    if (!hasTrait) return [];
    const isFeatured = record?.data?.siteVisibility === "featured";
    return [
      {
        label: isFeatured ? "Unfeature on Site" : "★ Feature on Site",
        onClick: () =>
          ui.dispatchIntent("site.setVisibility", {
            targetEntityId: entityDef.id,
            targetRecordId: record.id,
            siteVisibility: isFeatured ? "default" : "featured",
          }),
      },
    ];
  });

  ui.registerShell?.("site", {
    appId: "site",
    label: "Website & Views",
    tagline: "Live multi-page website view over Space records, notes, registers & direct protocol actions",
    priority: 42,
    accent: "#0f766e",
    accentDark: "#2dd4bf",
    claimedEntities: ["site.page", "site.section"],
    appliesTo: (st) => Boolean(st?.schema?.entities?.["site.page"]),
    render(state, shellCtx) {
      const esc = ui.escapeHtml;
      const visitorMode = isVisitorModeActive();
      const rawTab = String(shellCtx?.tab || "home");
      const allPages = getActivePages(state);
      const publishedPages = visitorMode
        ? allPages.filter((p) => p.data?.status !== "draft")
        : allPages;
      const activePages = publishedPages.length > 0 ? publishedPages : allPages;

      let activePage = activePages[0] || null;
      if (rawTab.startsWith("page:")) {
        const wantedSlug = rawTab.slice("page:".length).toLowerCase();
        activePage =
          activePages.find((p) => String(p.data?.slug || "").toLowerCase() === wantedSlug) || activePage;
      } else if (rawTab === "home" && localSiteState.initialSlug) {
        activePage =
          activePages.find((p) => String(p.data?.slug || "").toLowerCase() === localSiteState.initialSlug) || activePage;
      }

      const isStudio = !visitorMode && rawTab === "studio";
      const isCuration = !visitorMode && rawTab === "curation";

      const spaceTitle =
        state.projection?.uiConfig?.brandLabel ||
        activePage?.data?.headline ||
        String(state.cellId || "space").toUpperCase();
      const theme = String(activePage?.data?.theme || "editorial");
      const fontStyle = String(activePage?.data?.fontStyle || (theme === "editorial" ? "serif" : "sans"));
      const width = String(activePage?.data?.layoutWidth || "standard");
      const accent = safeHexColor(activePage?.data?.accentColor || state.projection?.uiConfig?.accentColor, "#0f766e");

      const pageSections = activePage ? getPageSections(state, activePage.id) : [];
      const effectiveSections =
        pageSections.length > 0 ? pageSections : buildAutoSections(state, spaceTitle);

      const curSpaceSlug = String(state.cellId || "space");
      const extSiteActionsHtml = (ui.listSiteActions?.(visitorMode) || [])
        .map(
          (act) =>
            `<button type="button" class="btn btn-secondary btn-sm" data-site-ext-action="${esc(act.id)}"${act.title ? ` title="${esc(act.title)}"` : ""}>${esc(act.label)}</button>`,
        )
        .join("");
      const stewardBarHtml = !visitorMode
        ? `<div class="sc-site-steward-bar">
             <div style="display:flex;flex-wrap:wrap;align-items:center;gap:0.35rem">
               <button type="button" class="filter-pill" data-shell-tab="home"${!isStudio && !isCuration ? ' aria-current="page"' : ""}>Live Website</button>
               <button type="button" class="filter-pill" data-shell-tab="studio"${isStudio ? ' aria-current="page"' : ""}>Layout &amp; Theme Studio</button>
               <button type="button" class="filter-pill" data-shell-tab="curation"${isCuration ? ' aria-current="page"' : ""}>Curate Visibility</button>
             </div>
             <div style="display:flex;flex-wrap:wrap;align-items:center;gap:0.4rem">
               ${extSiteActionsHtml}
               <button type="button" class="btn btn-secondary btn-sm" data-site-toggle-visitor>Visitor Preview (Chromeless)</button>
               <button type="button" class="btn btn-primary btn-sm" data-site-share-link>${ui.isCustomDomainMode?.() ? "Copy Site Link" : `Copy /s/${esc(curSpaceSlug)} Link`}</button>
             </div>
           </div>`
        : `<div class="sc-site-visitor-float">
             <span class="badge badge-ok" style="align-self:center">Live Sovereign Surface</span>
             ${extSiteActionsHtml}
             <button type="button" class="btn btn-secondary btn-sm${ui.isGuestAlias?.(state.alias) ? "" : " mono"}" data-site-open-join>${ui.isGuestAlias?.(state.alias) ? "Sign in" : esc(state.alias)}</button>
             <button type="button" class="btn btn-primary btn-sm" data-site-open-space>New / Open Space</button>
             <button type="button" class="btn btn-secondary btn-sm" data-site-toggle-visitor>Workspace Studio</button>
           </div>`;

      const singleSec = !isStudio && !isCuration && effectiveSections.length === 1 ? effectiveSections[0] : null;
      const singleSlotSpec =
        singleSec && String(singleSec.data?.sectionKind || "") === "app-slot"
          ? ui.getSiteSection?.(String(singleSec.data?.slotName || "").trim())
          : null;
      if (singleSlotSpec && singleSlotSpec.fullBleed) {
        const slotName = String(singleSec.data?.slotName || "").trim();
        return `
          <div class="sc-site-root has-bottom-nav" data-theme="${esc(theme)}" data-font="${esc(fontStyle)}" data-width="${esc(width)}" style="--site-accent:${esc(accent)}">
            ${stewardBarHtml}
            <div class="sc-site-app-slot sc-site-app-slot-full" data-site-app-slot="${esc(slotName)}" data-site-sec-id="${esc(singleSec.id)}">${singleSlotSpec.render(state, singleSec, { visitorMode })}</div>
            ${
              !visitorMode
                ? `<nav class="shell-bottom-nav" aria-label="Website mobile navigation">
                     <button type="button" data-shell-tab="home"${!isStudio && !isCuration ? ' aria-current="page"' : ""}><span>Live Site</span></button>
                     <button type="button" data-shell-tab="studio"${isStudio ? ' aria-current="page"' : ""}><span>Studio</span></button>
                     <button type="button" data-shell-tab="curation"${isCuration ? ' aria-current="page"' : ""}><span>Visibility</span></button>
                     <button type="button" data-site-toggle-visitor><span>Visitor</span></button>
                   </nav>`
                : `<nav class="shell-bottom-nav" aria-label="Website mobile navigation">
                     <button type="button" data-shell-tab="home" aria-current="page"><span>Live Site</span></button>
                     <button type="button" data-site-open-studio><span>Studio</span></button>
                   </nav>`
            }
          </div>`;
      }

      const navButtonsHtml =
        activePages.length > 1
          ? activePages
              .map((p) => {
                const slug = String(p.data?.slug || "home");
                const isCurrent = !isStudio && !isCuration && activePage?.id === p.id;
                return `<button type="button" class="sc-site-nav-btn" data-shell-tab="page:${esc(slug)}"${isCurrent ? ' aria-current="page"' : ""}>${esc(p.data?.headline || p.data?.alias || slug)}</button>`;
              })
              .join("")
          : "";

      const mainCanvasHtml = isStudio
        ? renderStudioView(ui, state, allPages, activePage)
        : isCuration
          ? renderCurationView(ui, state)
          : effectiveSections.map((sec) => renderWebsiteSection(ui, state, activePage, sec, !visitorMode)).join("");

      const footerText =
        activePage?.data?.footerText ||
        "Projected live from verified Space facts — zero separate CMS database or login silo.";
      const peerOnlineCount = Math.max(1, Array.isArray(state.presence) ? state.presence.length : 1);

      return `
        <div class="sc-site-root has-bottom-nav" data-theme="${esc(theme)}" data-font="${esc(fontStyle)}" data-width="${esc(width)}" style="--site-accent:${esc(accent)}">
          ${stewardBarHtml}
          ${
            !isStudio && !isCuration
              ? `<header class="sc-site-masthead">
            <div class="sc-site-masthead-inner">
              <div class="sc-site-brand">
                <span class="sc-site-mark" aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.3">
                    <circle cx="12" cy="12" r="8.5" />
                    <circle cx="12" cy="12" r="3" fill="currentColor" stroke="none" />
                  </svg>
                </span>
                <div>
                  <div style="display:flex;align-items:center;gap:0.45rem;flex-wrap:wrap">
                    <span class="mono" style="font-weight:800;font-size:0.95rem">@${esc(curSpaceSlug)}</span>
                    <span class="badge badge-ok" style="font-size:0.7rem">● ${esc(String(peerOnlineCount))} live</span>
                  </div>
                  ${activePage?.data?.heroBadge ? `<div style="font-size:0.72rem;color:var(--site-muted)">${esc(activePage.data.heroBadge)}</div>` : ""}
                </div>
              </div>
              <nav class="sc-site-nav" aria-label="Website pages">
                ${navButtonsHtml}
              </nav>
              <div style="display:flex;flex-wrap:wrap;align-items:center;gap:0.4rem">
                ${
                  ui.isGuestAlias?.(state.alias)
                    ? `<button type="button" class="btn btn-secondary btn-sm" data-site-open-join>Sign in</button>`
                    : `<button type="button" class="btn btn-secondary btn-sm mono" data-site-open-join title="Manage handle &amp; devices">${esc(state.alias)}</button>`
                }
                ${
                  visitorMode
                    ? `<button type="button" class="btn btn-secondary btn-sm" data-site-toggle-visitor>Studio</button>
                       <button type="button" class="btn btn-primary btn-sm" data-site-open-space>+ New Space</button>`
                    : ""
                }
              </div>
            </div>
          </header>`
              : ""
          }

          <div class="sc-site-canvas">
            ${mainCanvasHtml}
          </div>

          <footer class="sc-site-footer">
            <div class="sc-site-footer-inner">
              <span>${esc(footerText)}</span>
              <span class="mono" style="font-size:0.76rem">${esc(String(state.events?.length ?? 0))} chained facts · ${state.chain?.valid !== false ? "SHA-256 verified" : "pending"}</span>
            </div>
          </footer>
          ${
            !visitorMode
              ? `<nav class="shell-bottom-nav" aria-label="Website mobile navigation">
                   <button type="button" data-shell-tab="home"${!isStudio && !isCuration ? ' aria-current="page"' : ""}><span>Live Site</span></button>
                   <button type="button" data-shell-tab="studio"${isStudio ? ' aria-current="page"' : ""}><span>Studio</span></button>
                   <button type="button" data-shell-tab="curation"${isCuration ? ' aria-current="page"' : ""}><span>Visibility</span></button>
                   <button type="button" data-site-toggle-visitor><span>Visitor</span></button>
                 </nav>`
              : `<nav class="shell-bottom-nav" aria-label="Website mobile navigation">
                   ${activePages
                     .slice(0, 3)
                     .map((p) => {
                       const slug = String(p.data?.slug || "home");
                       const isCurrent = activePage?.id === p.id;
                       const shortLabel = String(p.data?.headline || p.data?.alias || slug).split(/\s+/)[0].slice(0, 12);
                       return `<button type="button" data-shell-tab="page:${esc(slug)}"${isCurrent ? ' aria-current="page"' : ""}><span>${esc(shortLabel)}</span></button>`;
                     })
                     .join("")}
                   <button type="button" data-site-open-studio><span>Studio</span></button>
                 </nav>`
          }
        </div>`;
    },
    mount(root) {
      wireSiteShell(root, ui);
    },
  });

  ui.registerCanvasWidget?.("site-pages", {
    title: "Website & Living Views",
    accent: "#0f766e",
    span: "compact",
    order: 50,
    focusView: "entity:site.page",
    appliesTo: (st) => Boolean(st?.schema?.entities?.["site.page"]),
    render(state) {
      const esc = ui.escapeHtml;
      const pages = getActivePages(state);
      const published = pages.filter((p) => p.data?.status !== "draft").length;
      const drafts = pages.length - published;
      return `<div class="row-actions-cell" style="flex-wrap:wrap;gap:0.45rem;justify-content:space-between">
        <div class="row-actions-cell" style="gap:0.35rem;flex-wrap:wrap">
          <span class="badge badge-ok"><strong>${published}</strong>&nbsp;live</span>
          ${drafts > 0 ? `<span class="badge badge-warn"><strong>${drafts}</strong>&nbsp;draft</span>` : `<span class="badge">0 drafts</span>`}
        </div>
        <button type="button" class="link-btn" style="font-size:0.78rem" data-switch-shell="site" data-switch-tab="studio">Studio →</button>
      </div>`;
    },
  });

  ui.registerInboxProvider("site", (state, push) => {
    const pages = getActivePages(state);
    for (const p of pages) {
      if (p.data?.status !== "draft") continue;
      push({
        id: `site:draft:${p.id}`,
        key: `site:draft:${p.id}:draft`,
        priority: "review",
        score: 54,
        entityId: "site.page",
        recordId: p.id,
        entityLabel: "Website",
        title: `Draft page ready: ${p.data?.alias || p.id}`,
        reason: `${p.data?.headline || "Unpublished draft"} (/${p.data?.slug || "page"}).`,
        meta: "draft",
        primaryAction: { label: "Open Studio", switchShell: "site", switchTab: "studio" },
        secondaryNav: "entity:site.page",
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
  registerSiteUI(scope);
}

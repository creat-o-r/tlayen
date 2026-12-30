// Projects & Deployments App — Release Cockpit, Responsive Deployment Log, Feature Matrix & Linked Release Notes
// Manifest-driven ES module loaded dynamically from the installed app schema.

/** @type {any} */
let _scopedUi = null;
function getUI() {
  return _scopedUi;
}

const PROJECTS_CSS = `
/* ---------- Projects & Deployment Log Cockpit ---------- */
.proj-cockpit {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  min-inline-size: 0;
}

.proj-selector-strip {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.55rem 0.85rem;
}

.proj-pill-list {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem;
}

.proj-switch-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  min-block-size: 2rem;
  padding: 0.3rem 0.78rem;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text);
  font: inherit;
  font-size: 0.82rem;
  font-weight: 700;
  cursor: pointer;
}

.proj-switch-pill:hover {
  background: var(--surface-alt);
}

.proj-switch-pill[aria-pressed="true"] {
  background: color-mix(in srgb, #4338ca 14%, var(--surface));
  border-color: color-mix(in srgb, #4338ca 55%, var(--border));
  color: #4338ca;
}

@media (prefers-color-scheme: dark) {
  .proj-switch-pill[aria-pressed="true"] {
    color: #a5b4fc;
    border-color: color-mix(in srgb, #818cf8 55%, var(--border));
  }
}

.proj-hero-card {
  border: 1px solid var(--border);
  border-radius: 18px;
  padding: 1.1rem 1.25rem;
  background: linear-gradient(
    135deg,
    color-mix(in srgb, #4338ca 8%, var(--surface)) 0%,
    var(--surface) 62%
  );
  box-shadow: var(--shadow-sm);
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
}

.proj-hero-top {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.75rem 1rem;
}

.proj-hero-title-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
}

.proj-hero-title {
  margin: 0;
  font-size: clamp(1.25rem, 2.2vw, 1.6rem);
  font-weight: 850;
  letter-spacing: -0.02em;
}

.proj-hero-summary {
  margin: 0.3rem 0 0;
  color: var(--muted);
  font-size: 0.9rem;
  line-height: 1.5;
  max-inline-size: 76ch;
}

.proj-meta-pills {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.45rem 0.7rem;
  font-size: 0.78rem;
  color: var(--muted);
}

.proj-meta-tag {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  padding: 0.18rem 0.55rem;
  border-radius: 8px;
  background: var(--surface-alt);
  border: 1px solid var(--border);
  color: var(--text);
  font-size: 0.76rem;
}

.proj-kpi-strip {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 155px), 1fr));
  gap: 0.65rem;
}

.proj-kpi-box {
  padding: 0.68rem 0.85rem;
  border-radius: 13px;
  border: 1px solid var(--border);
  background: color-mix(in srgb, var(--surface) 90%, var(--bg));
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}

.proj-kpi-label {
  font-size: 0.68rem;
  font-weight: 750;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--muted);
}

.proj-kpi-val {
  font-size: 1.22rem;
  font-weight: 850;
  font-variant-numeric: tabular-nums;
  color: var(--text);
}

.proj-kpi-sub {
  font-size: 0.73rem;
  color: var(--muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* ---------- Accessible Single-Row Tablist (Forced-Colors Safe Underline) ---------- */
.proj-tabs-scroller {
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  overflow-x: auto;
  border-block-end: 1px solid var(--border);
  gap: 0.25rem;
  scrollbar-width: thin;
}

.proj-tab-btn {
  position: relative;
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 0.42rem;
  min-block-size: 2.5rem;
  padding: 0.55rem 0.9rem;
  border: none;
  background: transparent;
  color: var(--muted);
  font: inherit;
  font-size: 0.86rem;
  font-weight: 650;
  cursor: pointer;
  white-space: nowrap;
}

.proj-tab-btn:hover {
  color: var(--text);
}

.proj-tab-btn:focus-visible {
  outline: 2px solid #4338ca;
  outline-offset: -2px;
  border-radius: 8px 8px 0 0;
}

.proj-tab-btn[aria-selected="true"] {
  color: var(--text);
}

.proj-tab-btn[aria-selected="true"]::after {
  content: "";
  position: absolute;
  inset: auto 0 0;
  border-block-end: 3px solid #4338ca;
}

/* Do not style [role="tabpanel"] box directly because hidden="until-found" preserves outer box */
.proj-panels-stack {
  display: block;
}

.proj-tabpanel-inner {
  padding-block-start: 0.25rem;
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
}

.proj-tabs-scroller + .proj-panels-stack .proj-tabpanel-inner {
  padding-block-start: 0.9rem;
}

/* ---------- Toolbar & Filters ---------- */
.proj-filter-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 0.65rem 0.9rem;
  padding: 0.7rem 0.85rem;
  border-radius: 13px;
  border: 1px solid var(--border);
  background: var(--surface);
}

.proj-filter-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 0.6rem;
  flex: 1 1 auto;
}

.proj-filter-field {
  display: flex;
  flex-direction: column;
  gap: 0.22rem;
  min-inline-size: 130px;
}

.proj-filter-field label {
  font-size: 0.68rem;
  font-weight: 750;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--muted);
}

.proj-filter-field .omnibar-select {
  max-inline-size: none;
  inline-size: 100%;
}

/* ---------- Responsive Data Table (Sticky Headers + Container-Query Stacked Cards) ---------- */
.proj-table-wrapper {
  overflow: auto;
  max-inline-size: 100%;
  max-block-size: min(640px, 78vh);
  container-type: inline-size;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: var(--surface);
}

.proj-table-wrapper:focus-visible {
  outline: 3px solid #4338ca;
  outline-offset: 2px;
}

.proj-deploy-table {
  inline-size: 100%;
  border-collapse: separate;
  border-spacing: 0;
  font-size: 0.83rem;
  --label-2: "Env";
  --label-3: "Release";
  --label-4: "Version ID";
  --label-5: "Headline & Notes";
  --label-6: "Status";
  --label-7: "Deployed";
  --label-8: "Actions";
}

.proj-deploy-table caption {
  text-align: start;
  padding: 0.7rem 0.95rem;
  font-weight: 750;
  font-size: 0.82rem;
  color: var(--muted);
  border-block-end: 1px solid var(--border);
  background: var(--surface);
}

.proj-deploy-table thead {
  position: sticky;
  inset-block-start: 0;
  z-index: 2;
}

.proj-deploy-table thead th {
  background: var(--surface-alt);
  color: var(--muted);
  font-size: 0.69rem;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  text-align: start;
  padding: 0.55rem 0.58rem;
  border-block-end: 1px solid var(--border);
  white-space: nowrap;
}

.proj-deploy-table tbody th,
.proj-deploy-table tbody td {
  padding: 0.62rem 0.58rem;
  border-block-end: 1px solid var(--border);
  vertical-align: top;
}

.proj-deploy-table tbody th {
  position: sticky;
  inset-inline-start: 0;
  z-index: 1;
  background: var(--surface);
  font-weight: 800;
  white-space: nowrap;
  border-inline-end: 1px solid color-mix(in srgb, var(--border) 65%, transparent);
}

.proj-deploy-table tbody tr:hover td,
.proj-deploy-table tbody tr:hover th {
  background: color-mix(in srgb, var(--surface-alt) 65%, var(--surface));
}

@container (width < 680px) {
  .proj-deploy-table,
  .proj-deploy-table thead,
  .proj-deploy-table tbody,
  .proj-deploy-table tr,
  .proj-deploy-table th,
  .proj-deploy-table td {
    display: block;
  }

  .proj-deploy-table thead {
    display: none;
  }

  .proj-deploy-table tbody tr {
    margin: 0.65rem;
    border: 1px solid var(--border);
    border-radius: 12px;
    overflow: hidden;
  }

  .proj-deploy-table tbody th {
    position: sticky;
    inset-block-start: 0;
    z-index: 2;
    background: var(--surface-alt);
    border-inline-end: none;
  }

  .proj-deploy-table tbody td:nth-child(2)::before { content: var(--label-2) ": "; font-weight: 700; color: var(--muted); }
  .proj-deploy-table tbody td:nth-child(3)::before { content: var(--label-3) ": "; font-weight: 700; color: var(--muted); }
  .proj-deploy-table tbody td:nth-child(4)::before { content: var(--label-4) ": "; font-weight: 700; color: var(--muted); }
  .proj-deploy-table tbody td:nth-child(5)::before { content: var(--label-5) ": "; font-weight: 700; color: var(--muted); display: block; margin-block-end: 0.2rem; }
  .proj-deploy-table tbody td:nth-child(6)::before { content: var(--label-6) ": "; font-weight: 700; color: var(--muted); }
  .proj-deploy-table tbody td:nth-child(7)::before { content: var(--label-7) ": "; font-weight: 700; color: var(--muted); }
  .proj-deploy-table tbody td:nth-child(8)::before { content: var(--label-8) ": "; font-weight: 700; color: var(--muted); display: block; margin-block-end: 0.25rem; }
}

/* ---------- Deployment Timeline Cards & Linked Notes ---------- */
.proj-timeline {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}

.proj-deploy-card {
  border: 1px solid var(--border);
  border-radius: 16px;
  padding: 1rem 1.15rem;
  background: var(--surface);
  box-shadow: var(--shadow-sm);
  display: flex;
  flex-direction: column;
  gap: 0.7rem;
}

.proj-deploy-card.is-active-prod {
  border-color: color-mix(in srgb, #059669 55%, var(--border));
  box-shadow: inset 3px 0 0 #059669, var(--shadow-sm);
}

.proj-deploy-card-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.55rem 0.9rem;
}

.proj-deploy-headline {
  margin: 0;
  font-size: 0.98rem;
  font-weight: 780;
  color: var(--text);
}

.proj-deploy-notes-box {
  margin: 0;
  padding: 0.62rem 0.8rem;
  border-radius: 10px;
  background: var(--bg);
  border: 1px solid color-mix(in srgb, var(--border) 75%, transparent);
  font-size: 0.83rem;
  line-height: 1.55;
  color: var(--text);
  white-space: pre-wrap;
}

.proj-linked-notes-list {
  display: flex;
  flex-direction: column;
  gap: 0.48rem;
  padding-inline-start: 0.75rem;
  border-inline-start: 2px solid color-mix(in srgb, #4338ca 45%, var(--border));
}

.proj-linked-note-item {
  padding: 0.55rem 0.75rem;
  border-radius: 10px;
  background: color-mix(in srgb, #4338ca 5%, var(--surface-alt));
  border: 1px solid color-mix(in srgb, #4338ca 20%, var(--border));
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.proj-feature-chips {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.32rem;
}

.proj-feature-chip {
  display: inline-flex;
  align-items: center;
  min-block-size: 1.55rem;
  padding: 0.12rem 0.52rem;
  border-radius: 999px;
  border: 1px solid color-mix(in srgb, #4338ca 35%, var(--border));
  background: color-mix(in srgb, #4338ca 8%, var(--surface));
  color: var(--text);
  font: inherit;
  font-family: var(--font-mono);
  font-size: 0.73rem;
  cursor: pointer;
}

.proj-feature-chip:hover {
  background: color-mix(in srgb, #4338ca 16%, var(--surface));
}

.proj-features-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr));
  gap: 0.8rem;
}

.proj-feature-card {
  border: 1px solid var(--border);
  border-radius: 15px;
  padding: 0.92rem 1.05rem;
  background: var(--surface);
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
  box-shadow: var(--shadow-sm);
}

.proj-notes-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr));
  gap: 0.8rem;
}

.proj-version-copy {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  min-block-size: 1.6rem;
  padding: 0.14rem 0.48rem;
  border-radius: 7px;
  border: 1px solid var(--border);
  background: var(--bg);
  color: var(--text);
  font-family: var(--font-mono);
  font-size: 0.74rem;
  cursor: pointer;
}

.proj-version-copy:hover {
  border-color: #4338ca;
}

.proj-sync-strip {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 0.6rem 0.9rem;
  padding: 0.68rem 0.85rem;
  border-radius: 13px;
  border: 1px dashed color-mix(in srgb, #4338ca 38%, var(--border));
  background: color-mix(in srgb, #4338ca 4%, var(--bg));
}

.proj-sync-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 0.45rem;
}

/* ---------- Whole-UI Projects & Deployments Shell ---------- */
.projects-os-shell {
  display: grid;
  grid-template-columns: 242px minmax(0, 1fr);
  min-block-size: calc(100dvh - 2.6rem);
}

.projects-os-sidebar {
  position: sticky;
  inset-block-start: 2.6rem;
  block-size: calc(100dvh - 2.6rem);
  background: color-mix(in srgb, var(--surface) 93%, var(--bg));
  border-inline-end: 1px solid var(--border);
  padding: 0.95rem 0.75rem;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 0.8rem;
  overflow-y: auto;
}

.projects-os-brand {
  display: flex;
  align-items: center;
  gap: 0.55rem;
  padding: 0.2rem 0.45rem 0.55rem;
  border-block-end: 1px solid var(--border);
}

.projects-os-icon {
  inline-size: 1.95rem;
  block-size: 1.95rem;
  border-radius: 9px;
  background: linear-gradient(135deg, #4338ca, #6366f1);
  color: #fff;
  display: grid;
  place-items: center;
  font-weight: 850;
  font-size: 0.9rem;
  flex-shrink: 0;
}

.projects-os-nav {
  display: flex;
  flex-direction: column;
  gap: 0.18rem;
}

.projects-os-nav-btn {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.45rem;
  inline-size: 100%;
  min-block-size: 2.15rem;
  padding: 0.42rem 0.62rem;
  border-radius: 9px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--text);
  font: inherit;
  font-size: 0.84rem;
  font-weight: 600;
  text-align: start;
  cursor: pointer;
}

.projects-os-nav-btn:hover {
  background: var(--surface-alt);
}

.projects-os-nav-btn[aria-current="page"] {
  background: color-mix(in srgb, #4338ca 12%, var(--surface-alt));
  color: #4338ca;
  font-weight: 760;
  box-shadow: inset 3px 0 0 #4338ca;
}

@media (prefers-color-scheme: dark) {
  .projects-os-nav-btn[aria-current="page"] {
    color: #a5b4fc;
    box-shadow: inset 3px 0 0 #818cf8;
  }
}

.projects-os-stage {
  padding: 1.15rem 1.4rem 2.5rem;
  min-inline-size: 0;
  max-inline-size: 1380px;
}

.projects-os-mobile-bar {
  display: none;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem;
  padding: 0.55rem 0.85rem;
  border-block-end: 1px solid var(--border);
  background: var(--surface);
}

@media (max-width: 840px) {
  .projects-os-shell {
    grid-template-columns: minmax(0, 1fr);
  }
  .projects-os-sidebar {
    display: none;
  }
  .projects-os-mobile-bar {
    display: flex;
  }
  .projects-os-stage {
    padding: 0.85rem 0.85rem 4.5rem;
  }
}
@media (max-width: 820px) {
  .projects-os-mobile-bar {
    display: none;
  }
}

/* ---------- Development Project Site Portal & Embeddable Site Slots ---------- */
.sc-site-root:has(.proj-portal-root.is-visitor) .sc-site-visitor-float {
  display: none !important;
}
.proj-portal-root {
  display: flex;
  flex-direction: column;
  min-block-size: 100dvh;
  background: var(--site-bg, var(--bg));
  color: var(--site-text, var(--text));
}
.proj-portal-root.is-studio {
  min-block-size: 0;
}
.proj-portal-topbar {
  position: sticky;
  inset-block-start: 0;
  z-index: 25;
  background: color-mix(in srgb, var(--site-surface, var(--surface)) 92%, transparent);
  backdrop-filter: blur(12px);
  border-block-end: 1px solid var(--site-border, var(--border));
  padding: 0.48rem 1.15rem;
  transition: transform 180ms ease;
}
@container scroll-state((scrolled: bottom) and (scrollable: top)) {
  .proj-portal-topbar {
    transform: translateY(-100%);
  }
}
.proj-portal-topbar:focus-within {
  transform: none;
}
.proj-portal-topbar.is-hidden:not(:focus-within) {
  transform: translateY(-100%);
}
.proj-portal-topbar-inner {
  max-inline-size: var(--site-max-w, 1320px);
  margin-inline: auto;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 0.9rem;
}
.proj-portal-brand {
  display: inline-flex;
  align-items: center;
  gap: 0.52rem;
  min-inline-size: 0;
}
.proj-portal-mark {
  inline-size: 1.85rem;
  block-size: 1.85rem;
  border-radius: 9px;
  background: var(--site-accent, #4338ca);
  color: #fff;
  display: grid;
  place-items: center;
  flex-shrink: 0;
}
.proj-portal-canvas {
  max-inline-size: var(--site-max-w, 1320px);
  inline-size: 100%;
  margin-inline: auto;
  padding: 1rem 1.15rem 2rem;
  display: flex;
  flex-direction: column;
  gap: 0.95rem;
  flex: 1 1 auto;
}
.proj-portal-footer {
  border-block-start: 1px solid var(--site-border, var(--border));
  background: var(--site-surface, var(--surface));
  padding: 0.8rem 1.15rem;
  font-size: 0.79rem;
  color: var(--site-muted, var(--muted));
}
.proj-portal-footer-inner {
  max-inline-size: var(--site-max-w, 1320px);
  margin-inline: auto;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 1rem;
}
.proj-angle-pill-group {
  display: inline-flex;
  flex-wrap: nowrap;
  overflow-x: auto;
  max-inline-size: 100%;
  gap: 0.2rem;
  padding: 0.2rem;
  border-radius: 999px;
  background: var(--site-surface-alt, var(--surface-alt));
  border: 1px solid var(--site-border, var(--border));
  scrollbar-width: none;
}
@media (max-width: 640px) {
  .proj-angle-pill-group {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    inline-size: 100%;
    border-radius: 16px;
  }
  .proj-angle-pill-btn {
    text-align: center;
    padding: 0.36rem 0.5rem;
  }
}
.proj-angle-pill-btn {
  flex: none;
  border: 0;
  background: transparent;
  color: var(--site-muted, var(--muted));
  font: inherit;
  font-size: 0.8rem;
  font-weight: 700;
  padding: 0.34rem 0.78rem;
  border-radius: 999px;
  cursor: pointer;
  white-space: nowrap;
}
.proj-angle-pill-btn:hover {
  color: var(--site-text, var(--text));
}
.proj-angle-pill-btn[aria-pressed="true"] {
  background: var(--site-accent, #4338ca);
  color: #fff;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.14);
}
.proj-exp-hub {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}
.proj-exp-header-card {
  background: linear-gradient(
    135deg,
    color-mix(in srgb, var(--site-accent, #4338ca) 7%, var(--site-surface, var(--surface))) 0%,
    var(--site-surface, var(--surface)) 66%
  );
  border: 1px solid color-mix(in srgb, var(--site-accent, #4338ca) 24%, var(--site-border, var(--border)));
  border-radius: 16px;
  padding: 0.95rem 1.15rem;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
.proj-exp-eyebrow {
  font-size: 0.69rem;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--site-accent, #4338ca);
}
.proj-exp-title-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.55rem 1rem;
}
.proj-exp-title-row h1 {
  margin: 0;
  font-size: clamp(1.18rem, 1.9vw, 1.48rem);
  line-height: 1.2;
  letter-spacing: -0.02em;
}
.proj-exp-sub {
  margin: 0.18rem 0 0;
  color: var(--site-muted, var(--muted));
  font-size: 0.85rem;
  max-inline-size: 68ch;
  line-height: 1.45;
}
.proj-exp-target-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.45rem 0.7rem;
}
.proj-exp-slug-wrap {
  display: inline-flex;
  align-items: center;
  gap: 0.22rem;
  padding: 0.26rem 0.62rem;
  border-radius: 999px;
  border: 1px solid var(--site-border, var(--border));
  background: var(--site-bg, var(--bg));
  font-size: 0.8rem;
}
.proj-exp-slug-wrap input {
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--site-text, var(--text));
  font: inherit;
  font-family: var(--font-mono, monospace);
  inline-size: min(13.5rem, 100%);
  min-inline-size: 11.5rem;
}
.proj-goal-pill-strip {
  display: flex;
  flex-wrap: nowrap;
  overflow-x: auto;
  gap: 0.42rem;
  padding-block: 0.1rem;
  scrollbar-width: thin;
}
@media (max-width: 640px) {
  .proj-goal-pill-strip {
    flex-wrap: wrap;
    gap: 0.34rem;
  }
  .proj-goal-pill {
    padding: 0.32rem 0.64rem;
    font-size: 0.78rem;
  }
}
.proj-goal-pill {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  border: 1px solid var(--site-border, var(--border));
  background: var(--site-surface, var(--surface));
  color: var(--site-text, var(--text));
  border-radius: 999px;
  padding: 0.42rem 0.85rem;
  font: inherit;
  font-size: 0.83rem;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
  transition: border-color 130ms ease, background 130ms ease;
}
.proj-goal-pill:hover {
  border-color: color-mix(in srgb, var(--site-accent, #4338ca) 45%, var(--site-border, var(--border)));
}
.proj-goal-pill[aria-pressed="true"] {
  border-color: var(--site-accent, #4338ca);
  background: color-mix(in srgb, var(--site-accent, #4338ca) 12%, var(--site-surface, var(--surface)));
  color: var(--site-accent, #4338ca);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--site-accent, #4338ca) 28%, transparent);
}
.proj-exp-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr));
  gap: 0.8rem;
}
.proj-exp-card {
  --exp-accent: var(--site-accent, #4338ca);
  background: var(--site-surface, var(--surface));
  border: 1px solid var(--site-border, var(--border));
  box-shadow: inset 4px 0 0 var(--exp-accent);
  overflow: hidden;
  border-radius: 14px;
  padding: 0.95rem 1.05rem;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 0.65rem;
  transition: border-color 140ms ease, box-shadow 140ms ease;
}
.proj-exp-card:hover {
  border-color: color-mix(in srgb, var(--exp-accent) 55%, var(--site-border, var(--border)));
  box-shadow: inset 4px 0 0 var(--exp-accent), 0 4px 14px rgba(0, 0, 0, 0.05);
}
.proj-exp-card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}
.proj-exp-icon {
  inline-size: 1.95rem;
  block-size: 1.95rem;
  border-radius: 9px;
  background: color-mix(in srgb, var(--exp-accent) 14%, var(--site-surface-alt, var(--surface-alt)));
  color: var(--exp-accent);
  display: grid;
  place-items: center;
  font-size: 0.98rem;
  font-weight: 800;
  flex-shrink: 0;
}
.proj-exp-shell-tag {
  font-size: 0.7rem;
  font-weight: 750;
  padding: 0.14rem 0.5rem;
  border-radius: 999px;
  background: color-mix(in srgb, var(--exp-accent) 12%, var(--site-surface-alt, var(--surface-alt)));
  color: var(--exp-accent);
  white-space: nowrap;
  flex-shrink: 0;
}
.proj-exp-card h3 {
  margin: 0;
  font-size: 0.98rem;
  font-weight: 800;
  line-height: 1.24;
}
.proj-exp-card p {
  margin: 0;
  font-size: 0.82rem;
  color: var(--site-muted, var(--muted));
  line-height: 1.44;
}
.proj-exp-chip-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.28rem;
}
.proj-exp-mod-chip {
  font-size: 0.7rem;
  padding: 0.12rem 0.45rem;
  border-radius: 6px;
  background: var(--site-surface-alt, var(--surface-alt));
  border: 1px solid var(--site-border, var(--border));
  color: var(--site-muted, var(--muted));
  font-weight: 600;
}
.proj-exp-foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.4rem;
  padding-block-start: 0.55rem;
  border-block-start: 1px solid var(--site-border, var(--border));
}
.proj-exp-launch-btn {
  border: 1px solid color-mix(in srgb, var(--exp-accent) 45%, var(--site-border, var(--border)));
  background: color-mix(in srgb, var(--exp-accent) 13%, var(--site-surface, var(--surface)));
  color: var(--site-text, var(--text));
  font: inherit;
  font-size: 0.8rem;
  font-weight: 750;
  padding: 0.38rem 0.82rem;
  border-radius: 9px;
  cursor: pointer;
}
.proj-exp-launch-btn:hover {
  background: var(--exp-accent);
  border-color: var(--exp-accent);
  color: #fff;
}
.proj-exp-custom-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 215px), 1fr));
  gap: 0.55rem;
}
.proj-exp-app-tile {
  text-align: start;
  border: 1px solid var(--site-border, var(--border));
  background: var(--site-surface, var(--surface));
  color: var(--site-text, var(--text));
  border-radius: 11px;
  padding: 0.68rem 0.82rem;
  display: flex;
  flex-direction: column;
  gap: 0.28rem;
  cursor: pointer;
  font: inherit;
}
.proj-exp-app-tile[aria-pressed="true"] {
  border-color: var(--site-accent, #4338ca);
  background: color-mix(in srgb, var(--site-accent, #4338ca) 10%, var(--site-surface, var(--surface)));
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--site-accent, #4338ca) 32%, transparent);
}
.proj-exp-summary-bar {
  background: var(--site-surface, var(--surface));
  border: 1px solid color-mix(in srgb, var(--site-accent, #4338ca) 36%, var(--site-border, var(--border)));
  border-radius: 13px;
  padding: 0.72rem 1rem;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.55rem 1rem;
}
.proj-gradual-track {
  display: flex;
  flex-wrap: nowrap;
  overflow-x: auto;
  gap: 0.45rem;
  padding-block: 0.1rem;
  scrollbar-width: thin;
}
.proj-gradual-pill {
  flex: 1 0 190px;
  text-align: start;
  border: 1px solid var(--site-border, var(--border));
  background: var(--site-surface, var(--surface));
  color: var(--site-text, var(--text));
  border-radius: 12px;
  padding: 0.62rem 0.82rem;
  display: flex;
  align-items: center;
  gap: 0.55rem;
  cursor: pointer;
  font: inherit;
}
.proj-gradual-pill[aria-pressed="true"] {
  border-color: var(--site-accent, #4338ca);
  background: color-mix(in srgb, var(--site-accent, #4338ca) 11%, var(--site-surface, var(--surface)));
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--site-accent, #4338ca) 30%, transparent);
}
.proj-step-num {
  inline-size: 1.55rem;
  block-size: 1.55rem;
  border-radius: 999px;
  background: var(--site-surface-alt, var(--surface-alt));
  color: var(--site-muted, var(--muted));
  display: grid;
  place-items: center;
  font-size: 0.76rem;
  font-weight: 800;
  flex-shrink: 0;
}
.proj-gradual-pill[aria-pressed="true"] .proj-step-num {
  background: var(--site-accent, #4338ca);
  color: #fff;
}
.proj-gradual-detail {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 290px), 1fr));
  gap: 0.95rem;
  background: var(--site-surface, var(--surface));
  border: 1px solid var(--site-border, var(--border));
  border-radius: 16px;
  padding: 1.15rem 1.25rem;
}
.proj-resume-strip {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.4rem 0.75rem;
  font-size: 0.79rem;
  color: var(--site-muted, var(--muted));
}
.proj-biz-value-strip {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.4rem 0.85rem;
  padding: 0.58rem 0.9rem;
  border-radius: 12px;
  border: 1px solid var(--site-border, var(--border));
  background: color-mix(in srgb, var(--site-accent, #4338ca) 5%, var(--site-surface, var(--surface)));
  font-size: 0.78rem;
  color: var(--site-muted, var(--muted));
}
.proj-biz-value-items {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.38rem 0.85rem;
}
.proj-biz-value-items strong {
  color: var(--site-text, var(--text));
  font-weight: 720;
}
.proj-path-toggle {
  display: inline-flex;
  align-items: center;
  gap: 0.2rem;
  padding: 0.18rem;
  border-radius: 999px;
  border: 1px solid var(--site-border, var(--border));
  background: var(--site-surface-alt, var(--surface-alt));
}
.proj-path-btn {
  border: 0;
  background: transparent;
  color: var(--site-muted, var(--muted));
  font: inherit;
  font-size: 0.78rem;
  font-weight: 720;
  padding: 0.28rem 0.72rem;
  border-radius: 999px;
  cursor: pointer;
  white-space: nowrap;
}
.proj-path-btn:hover {
  color: var(--site-text, var(--text));
}
.proj-path-btn[aria-pressed="true"] {
  background: var(--site-surface, var(--surface));
  color: var(--site-accent, #4338ca);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
}

/* Single-Row Accessible Developer Workbench Tablist (Modern Web Guidance tabs) */
.proj-dev-tablist {
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  overflow-x: auto;
  border-block-end: 1px solid var(--site-border, var(--border));
  gap: 0.2rem;
  scrollbar-width: thin;
  scroll-snap-type: inline proximity;
}
.proj-dev-tab {
  position: relative;
  flex: none;
  scroll-snap-align: start;
  display: inline-flex;
  align-items: center;
  gap: 0.38rem;
  min-block-size: 2.35rem;
  padding: 0.48rem 0.82rem;
  border: 0;
  background: transparent;
  color: var(--site-muted, var(--muted));
  font: inherit;
  font-size: 0.84rem;
  font-weight: 650;
  cursor: pointer;
  white-space: nowrap;
}
.proj-dev-tab:hover {
  color: var(--site-text, var(--text));
}
.proj-dev-tab:focus-visible {
  outline: 2px solid var(--site-accent, #4338ca);
  outline-offset: -2px;
  border-radius: 8px 8px 0 0;
}
.proj-dev-tab[aria-selected="true"] {
  color: var(--site-text, var(--text));
}
.proj-dev-tab[aria-selected="true"]::after {
  content: "";
  position: absolute;
  inset: auto 0 0;
  border-block-end: 3px solid var(--site-accent, #4338ca);
}
.proj-dev-panels {
  display: block;
}
.proj-dev-panel-inner {
  padding-block-start: 0.85rem;
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}
.proj-dev-kpi-row {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 185px), 1fr));
  gap: 0.55rem;
}
.proj-dev-kpi-pill {
  padding: 0.55rem 0.78rem;
  border-radius: 11px;
  border: 1px solid var(--site-border, var(--border));
  background: var(--site-bg, var(--bg));
  display: flex;
  flex-direction: column;
  gap: 0.14rem;
}
.proj-dev-kpi-val {
  font-size: 0.96rem;
  font-weight: 820;
  font-variant-numeric: tabular-nums;
  color: var(--site-text, var(--text));
}
.proj-dev-kpi-sub {
  font-size: 0.73rem;
  color: var(--site-muted, var(--muted));
}
.proj-pulse-wrap {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}
.proj-pulse-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 210px), 1fr));
  gap: 0.7rem;
}
.proj-pulse-stat {
  background: var(--site-surface, var(--surface));
  border: 1px solid var(--site-border, var(--border));
  border-radius: 14px;
  padding: 0.85rem 0.98rem;
  display: flex;
  flex-direction: column;
  gap: 0.22rem;
}
.proj-pulse-val {
  font-size: clamp(1.22rem, 1.9vw, 1.55rem);
  font-weight: 850;
  line-height: 1.14;
  color: var(--site-text, var(--text));
}
.proj-pulse-sub {
  font-size: 0.78rem;
  color: var(--site-muted, var(--muted));
  line-height: 1.4;
}
.proj-pulse-banner {
  background: color-mix(in srgb, var(--site-accent, #4338ca) 8%, var(--site-surface, var(--surface)));
  border: 1px solid color-mix(in srgb, var(--site-accent, #4338ca) 30%, var(--site-border, var(--border)));
  border-radius: 12px;
  padding: 0.65rem 0.95rem;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.45rem 0.9rem;
  font-size: 0.8rem;
}
.proj-app-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 0.34rem;
}
.proj-app-pill {
  font-size: 0.74rem;
  padding: 0.18rem 0.52rem;
  border-radius: 999px;
  border: 1px solid var(--site-border, var(--border));
  background: var(--site-surface, var(--surface));
  color: var(--site-text, var(--text));
  font-weight: 600;
}
.proj-app-pill.is-installed {
  border-color: color-mix(in srgb, var(--site-accent, #4338ca) 48%, var(--site-border, var(--border)));
  background: color-mix(in srgb, var(--site-accent, #4338ca) 10%, var(--site-surface, var(--surface)));
}
.proj-code-pre {
  margin: 0;
  padding: 0.85rem 1rem;
  border-radius: 12px;
  background: var(--site-surface-alt, var(--surface-alt));
  border: 1px solid var(--site-border, var(--border));
  overflow-x: auto;
  font-size: 0.8rem;
  line-height: 1.52;
}
.proj-spec-card {
  background: var(--site-surface, var(--surface));
  border: 1px solid var(--site-border, var(--border));
  border-radius: 16px;
  padding: 1.35rem 1.6rem;
  line-height: 1.68;
}
.proj-spec-body {
  max-inline-size: 74ch;
  font-size: 0.95rem;
  display: flex;
  flex-direction: column;
  gap: 0.78rem;
}
.proj-spec-body h1,
.proj-spec-body h2,
.proj-spec-body h3,
.proj-spec-body h4 {
  margin: 0.65rem 0 0.1rem;
  line-height: 1.24;
}
.proj-spec-body h1 { font-size: clamp(1.38rem, 2.2vw, 1.8rem); }
.proj-spec-body h2 {
  font-size: clamp(1.12rem, 1.7vw, 1.35rem);
  padding-block-end: 0.25rem;
  border-block-end: 1px solid var(--site-border, var(--border));
}
.proj-spec-body p,
.proj-spec-body ul,
.proj-spec-body ol,
.proj-spec-body blockquote {
  margin: 0;
}
.proj-spec-body ul,
.proj-spec-body ol {
  padding-inline-start: 1.3rem;
  display: flex;
  flex-direction: column;
  gap: 0.28rem;
}
.proj-spec-body blockquote {
  padding: 0.55rem 0.9rem;
  border-inline-start: 3px solid var(--site-accent, #4338ca);
  background: var(--site-surface-alt, var(--surface-alt));
  border-radius: 0 9px 9px 0;
  color: var(--site-muted, var(--muted));
}
.proj-spec-body code {
  font-family: var(--font-mono, monospace);
  font-size: 0.85em;
  padding: 0.1rem 0.32rem;
  border-radius: 5px;
  background: var(--site-surface-alt, var(--surface-alt));
  border: 1px solid var(--site-border, var(--border));
}
.proj-spec-body .proj-code-pre code {
  padding: 0;
  border: 0;
  background: transparent;
}
.proj-phase-lanes {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 235px), 1fr));
  gap: 0.75rem;
  align-items: start;
}
.proj-phase-lane {
  background: var(--site-surface-alt, var(--surface-alt));
  border: 1px solid var(--site-border, var(--border));
  border-radius: 13px;
  padding: 0.72rem;
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
}
@media (max-width: 640px) {
  .proj-portal-topbar {
    padding: 0.45rem 0.75rem;
  }
  .proj-portal-canvas {
    padding: 0.8rem 0.75rem 1.8rem;
  }
  .proj-spec-card {
    padding: 1rem 1.05rem;
  }
}
`;

const uiState = {
  selectedProjectId: "",
  activeSectionTab: "deployments",
  deployLayout: "timeline",
  envFilter: "all",
  statusFilter: "all",
  deployQuery: "",
  deployLimit: 15,
  phaseFilter: "all",
  areaFilter: "all",
  noteKindFilter: "all",
  noteDeployFilter: "all",
  seedingSample: false,
  syncPeerSpace: "",
  syncingCrossSpace: false,
  syncPanelOpen: false,
  publishingSite: false,
  portalAngle: "life",
  portalLifeGoal: "friends-crews",
  portalBusinessGoal: "storefront-bookings",
  portalGradualPath: "life",
  portalGradualStage: 1,
  portalDevTab: "composer",
  portalSlug: "",
  portalSeedSample: true,
  portalCustomApps: ["core", "activity", "chat", "collab"],
  portalLaunching: "",
};

function statusBadgeClass(status) {
  const s = String(status || "").toLowerCase();
  if (s === "verified" || s === "shipped" || s === "live" || s === "healthy" || s === "complete") {
    return "badge badge-ok";
  }
  if (s === "degraded" || s === "rolled-back") {
    return "badge badge-danger";
  }
  if (s === "in-progress" || s === "building" || s === "staging" || s === "preview" || s === "shipping") {
    return "badge badge-warn";
  }
  return "badge";
}

function getAllProjects(state) {
  return Object.values(state.projection?.entities?.["projects.project"] || {}).sort((a, b) =>
    String(a.data?.alias || "").localeCompare(String(b.data?.alias || "")),
  );
}

function getActiveProject(state) {
  const list = getAllProjects(state);
  if (list.length === 0) return null;
  const focusId = getUI()?.getFocus?.()?.projectId || "";
  const wantedId = uiState.selectedProjectId || focusId;
  const hit = list.find((p) => p.id === wantedId);
  if (hit) return hit;
  uiState.selectedProjectId = list[0].id;
  return list[0];
}

function sortDeploymentsDesc(deployments) {
  return [...deployments].sort((a, b) => {
    const isoA = String(a.data?.deployedAtIso || a.createdAt || "");
    const isoB = String(b.data?.deployedAtIso || b.createdAt || "");
    if (isoA !== isoB) return isoB.localeCompare(isoA);
    return String(b.data?.deployCode || "").localeCompare(String(a.data?.deployCode || ""));
  });
}

function nextDeployCode(deployments) {
  let maxNum = deployments.length;
  for (const d of deployments) {
    const m = /(\d+)$/.exec(String(d.data?.deployCode || ""));
    if (m) maxNum = Math.max(maxNum, Number(m[1]));
  }
  const next = maxNum + 1;
  return `DEP-${String(next).padStart(2, "0")}`;
}

function parseFeatureHandles(raw) {
  return String(raw || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function formatShortTimestamp(iso) {
  const str = String(iso || "").trim();
  if (!str) return "—";
  if (str.includes("T")) {
    const [d, rest] = str.split("T");
    return `${d} ${rest.replace(/Z$/, "").slice(0, 8)} UTC`;
  }
  return str;
}

async function seedSampleIntoCurrentSpace(ui, btn) {
  if (uiState.seedingSample) return;
  uiState.seedingSample = true;
  if (btn) {
    btn.disabled = true;
    btn.textContent = "Loading sample…";
  }
  try {
    const state = ui.getState();
    const res = await peerSpaceFetch(state.cellId, `/api/cells/${encodeURIComponent(state.cellId)}/packs/projects`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ seed: true, actor: { alias: state.alias || "@steward" } }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || json.ok === false) {
      throw new Error(json.error || "Could not load sample project dataset.");
    }
    ui.toast("Loaded sample project, deployments, features & release notes!", "success");
    ui.renderView();
  } catch (err) {
    ui.toast(err.message || "Could not load sample project dataset.", "error");
    if (btn) {
      btn.disabled = false;
      btn.textContent = "Load Sample Project";
    }
  } finally {
    uiState.seedingSample = false;
  }
}

function normalizePeerSpaceSlug(raw) {
  const cleaned = String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/^@+/, "")
    .replace(/[^a-z0-9_-]/g, "")
    .slice(0, 48);
  return /^[a-z0-9][a-z0-9_-]{0,47}$/.test(cleaned) ? cleaned : "";
}

function peerSpaceFetch(slug, path, options = {}) {
  const headers = new Headers(options.headers || {});
  try {
    const tok = sessionStorage.getItem(`sc_token_${slug}`) || "";
    if (tok && !headers.has("Authorization")) {
      headers.set("Authorization", `Bearer ${tok}`);
    }
  } catch { /* ignore storage restrictions */ }
  return fetch(path, { ...options, headers });
}

async function signRemoteIntentIfPossible(ui, destSlug, actorAlias, intentId, payload, effectiveDate) {
  try {
    const cryptoId = await ui.ensureCryptoIdentity?.();
    if (!cryptoId?.privateKey || !cryptoId?.did || !cryptoId?.pubKeyToken) return null;
    const canonJson = (v) => {
      if (v === null || typeof v !== "object") return JSON.stringify(v);
      if (Array.isArray(v)) return `[${v.map(canonJson).join(",")}]`;
      const keys = Object.keys(v).filter((k) => v[k] !== undefined).sort();
      return `{${keys.map((k) => `${JSON.stringify(k)}:${canonJson(v[k])}`).join(",")}}`;
    };
    const eff = effectiveDate || ui.todayIso();
    const material = `sovereign-cell-intent/v1\n${canonJson({
      cellId: destSlug,
      intentId,
      effectiveDate: eff,
      actorId: cryptoId.did,
      actorAlias,
      payload,
    })}`;
    const sigBuf = await crypto.subtle.sign(
      { name: "ECDSA", hash: "SHA-256" },
      cryptoId.privateKey,
      new TextEncoder().encode(material),
    );
    let bin = "";
    const bytes = new Uint8Array(sigBuf);
    for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
    const actorSig = btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
    return {
      actorId: cryptoId.did,
      actorPubKey: cryptoId.pubKeyToken,
      actorSig,
      effectiveDate: eff,
    };
  } catch {
    return null;
  }
}

async function dispatchRemoteSpaceIntent(destSlug, actorAlias, intentId, payload, effectiveDate) {
  const ui = getUI();
  const alias = ui?.normalizeAlias ? ui.normalizeAlias(actorAlias || "@steward") : actorAlias || "@steward";
  const signed = ui ? await signRemoteIntentIfPossible(ui, destSlug, alias, intentId, payload, effectiveDate) : null;
  const eff = signed?.effectiveDate || effectiveDate;
  const idempotencyKey = `idem_${crypto.randomUUID().replace(/-/g, "")}`;
  const res = await peerSpaceFetch(destSlug, `/api/cells/${encodeURIComponent(destSlug)}/intents`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": idempotencyKey,
    },
    body: JSON.stringify({
      intentId,
      payload,
      idempotencyKey,
      ...(eff ? { effectiveDate: eff } : {}),
      ...(signed ? { actorPubKey: signed.actorPubKey, actorSig: signed.actorSig } : {}),
      actor: {
        ...(signed ? { id: signed.actorId, pubKey: signed.actorPubKey } : {}),
        alias,
      },
    }),
  });
  const json = await res.json();
  if (!res.ok || json.ok === false) {
    throw new Error(json.error || `Failed ${intentId} on @${destSlug}.`);
  }
  return json;
}

function extractEffectiveDate(rec) {
  const iso = String(rec?.data?.deployedAtIso || rec?.data?.effectiveDate || rec?.createdAt || "");
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(iso);
  return m ? m[1] : new Date().toISOString().slice(0, 10);
}

async function pullProjectFromPeerSpace(ui, rawSourceSpace, wantedHandle, btn) {
  if (uiState.syncingCrossSpace) return;
  const state = ui.getState();
  const srcSlug = normalizePeerSpaceSlug(rawSourceSpace);
  if (!srcSlug) {
    ui.toast("Enter a valid space handle (for example @demo or @peer-space).", "error");
    return;
  }
  if (srcSlug === state.cellId) {
    ui.toast(`Already inside @${srcSlug}. Enter another space handle to pull from.`, "error");
    return;
  }

  uiState.syncingCrossSpace = true;
  uiState.syncPeerSpace = `@${srcSlug}`;
  const origText = btn ? btn.textContent : "";
  if (btn) {
    btn.disabled = true;
    btn.textContent = `Pulling from @${srcSlug}…`;
  }
  try {
    const res = await peerSpaceFetch(srcSlug, `/api/cells/${encodeURIComponent(srcSlug)}/state`);
    if (!res.ok) {
      throw new Error(res.status === 401 || res.status === 403 ? `@${srcSlug} is token-gated.` : `Could not read @${srcSlug}.`);
    }
    const remoteState = await res.json();
    const remoteProjects = Object.values(remoteState?.projection?.entities?.["projects.project"] || {});
    if (remoteProjects.length === 0) {
      throw new Error(`No projects found in @${srcSlug}.`);
    }
    const targetHandle = String(wantedHandle || "#project").trim().toLowerCase();
    const remoteProj =
      remoteProjects.find((p) => String(p.data?.alias || "").toLowerCase() === targetHandle) ||
      remoteProjects[0];
    const projHandle = String(remoteProj.data?.alias || "#project");

    // 1. Upsert/merge project by #handle (deduplicates automatically into any existing local duplicate)
    await ui.dispatchIntent("projects.createProject", {
      alias: projHandle,
      summary: String(remoteProj.data?.summary || `Synced project ${projHandle}`),
      stage: String(remoteProj.data?.stage || "live"),
      runtimeTarget: String(remoteProj.data?.runtimeTarget || "cloudflare-workers-do-sqlite"),
      ...(remoteProj.data?.workerSlug ? { workerSlug: String(remoteProj.data.workerSlug) } : {}),
      ...(remoteProj.data?.currentVersion ? { currentVersion: String(remoteProj.data.currentVersion) } : {}),
      stewardAlias: String(remoteProj.data?.stewardAlias || state.alias || "@steward"),
      ...(remoteProj.data?.repoHandle ? { repoHandle: String(remoteProj.data.repoHandle) } : {}),
      linkedCell: `@${srcSlug}`,
      ...(remoteProj.data?.architectureNotes ? { architectureNotes: String(remoteProj.data.architectureNotes) } : {}),
    });

    // 2. Merge features by #handle
    const remoteFeatures = Object.values(remoteState?.projection?.entities?.["projects.feature"] || {}).filter(
      (f) => String(f.data?.projectRef || "") === remoteProj.id,
    );
    const remoteFeatHandleById = new Map();
    for (const f of remoteFeatures) {
      remoteFeatHandleById.set(f.id, String(f.data?.alias || ""));
      const eff = extractEffectiveDate(f);
      await ui.dispatchIntent("projects.addFeature", {
        projectRef: projHandle,
        alias: String(f.data?.alias || "#feature"),
        category: String(f.data?.category || "kernel"),
        phaseTag: String(f.data?.phaseTag || "phase-1-kernel"),
        status: String(f.data?.status || "shipped"),
        summary: String(f.data?.summary || ""),
        ...(f.data?.shippedInVersion ? { shippedInVersion: String(f.data.shippedInVersion) } : {}),
        ...(f.data?.ownerAlias ? { ownerAlias: String(f.data.ownerAlias) } : {}),
        ...(f.data?.details ? { details: String(f.data.details) } : {}),
        effectiveDate: eff,
      });
    }

    // 3. Merge deployments in chronological ascending order (deduplicates by versionId / deployCode)
    const remoteDeploys = Object.values(remoteState?.projection?.entities?.["projects.deployment"] || {})
      .filter((d) => String(d.data?.projectRef || "") === remoteProj.id)
      .sort((a, b) =>
        String(a.data?.deployedAtIso || a.createdAt || "").localeCompare(
          String(b.data?.deployedAtIso || b.createdAt || ""),
        ),
      );
    const remoteDeployCodeById = new Map();
    for (const d of remoteDeploys) {
      const code = String(d.data?.deployCode || d.id);
      remoteDeployCodeById.set(d.id, code);
      const eff = extractEffectiveDate(d);
      await ui.dispatchIntent("projects.logDeployment", {
        deployCode: code,
        projectRef: projHandle,
        environment: String(d.data?.environment || "production"),
        versionId: String(d.data?.versionId || code),
        ...(d.data?.releaseTag ? { releaseTag: String(d.data.releaseTag) } : {}),
        ...(d.data?.deployedAtIso ? { deployedAtIso: String(d.data.deployedAtIso) } : {}),
        deployerAlias: String(d.data?.deployerAlias || "@steward"),
        trafficPct: Number(d.data?.trafficPct ?? 100),
        status: String(d.data?.status || "verified"),
        headline: String(d.data?.headline || code),
        ...(d.data?.featuresSummary ? { featuresSummary: String(d.data.featuresSummary) } : {}),
        ...(d.data?.releaseNotes ? { releaseNotes: String(d.data.releaseNotes) } : {}),
        effectiveDate: eff,
      });
    }

    // 4. Merge deployment notes by #handle, remapping deploymentRef & featureRef via deployCode / #feature handle
    const remoteNotes = Object.values(remoteState?.projection?.entities?.["projects.note"] || {}).filter(
      (n) => String(n.data?.projectRef || "") === remoteProj.id,
    );
    for (const n of remoteNotes) {
      const depCode = remoteDeployCodeById.get(String(n.data?.deploymentRef || "")) || String(n.data?.deploymentRef || "");
      const featHandle = remoteFeatHandleById.get(String(n.data?.featureRef || "")) || "";
      if (!depCode) continue;
      await ui.dispatchIntent("projects.addDeploymentNote", {
        alias: String(n.data?.alias || "#deploy-note"),
        projectRef: projHandle,
        deploymentRef: depCode,
        ...(featHandle ? { featureRef: featHandle } : {}),
        noteKind: String(n.data?.noteKind || "release-note"),
        authorAlias: String(n.data?.authorAlias || "@steward"),
        summary: String(n.data?.summary || ""),
        body: String(n.data?.body || ""),
        effectiveDate: extractEffectiveDate(n),
      });
    }

    ui.toast(
      `Synced ${projHandle} from @${srcSlug} (${remoteDeploys.length} deploys, ${remoteFeatures.length} features, ${remoteNotes.length} notes — deduplicated)!`,
      "success",
    );
    ui.renderView();
  } catch (err) {
    ui.toast(err.message || "Cross-space pull failed.", "error");
  } finally {
    uiState.syncingCrossSpace = false;
    if (btn) {
      btn.disabled = false;
      btn.textContent = origText;
    }
  }
}

async function pushProjectToPeerSpace(ui, project, rawDestSpace, btn) {
  if (uiState.syncingCrossSpace || !project) return;
  const state = ui.getState();
  const destSlug = normalizePeerSpaceSlug(rawDestSpace);
  if (!destSlug) {
    ui.toast("Enter a destination space handle (for example @demo).", "error");
    return;
  }
  if (destSlug === state.cellId) {
    ui.toast(`Already inside @${destSlug}. Enter another space handle to push to.`, "error");
    return;
  }

  uiState.syncingCrossSpace = true;
  uiState.syncPeerSpace = `@${destSlug}`;
  const origText = btn ? btn.textContent : "";
  if (btn) {
    btn.disabled = true;
    btn.textContent = `Pushing to @${destSlug}…`;
  }
  try {
    const checkRes = await peerSpaceFetch(destSlug, `/api/cells/${encodeURIComponent(destSlug)}/state`);
    if (!checkRes.ok) {
      throw new Error(checkRes.status === 401 || checkRes.status === 403 ? `@${destSlug} is token-gated.` : `Could not reach @${destSlug}.`);
    }
    const destState = await checkRes.json();
    const destInstalled = new Set(destState?.installedAppIds || []);
    if (!destInstalled.has("projects")) {
      await dispatchRemoteSpaceIntent(destSlug, state.alias, "kernel.installApp", {
        appId: "projects",
        autoInstallDeps: true,
      });
    }

    const originSlug = project._originCell || state.cellId;
    const projHandle = String(project.data?.alias || "#project");

    await dispatchRemoteSpaceIntent(
      destSlug,
      state.alias,
      "projects.createProject",
      {
        alias: projHandle,
        summary: String(project.data?.summary || `Synced project ${projHandle}`),
        stage: String(project.data?.stage || "live"),
        runtimeTarget: String(project.data?.runtimeTarget || "cloudflare-workers-do-sqlite"),
        ...(project.data?.workerSlug ? { workerSlug: String(project.data.workerSlug) } : {}),
        ...(project.data?.currentVersion ? { currentVersion: String(project.data.currentVersion) } : {}),
        stewardAlias: String(project.data?.stewardAlias || state.alias || "@steward"),
        ...(project.data?.repoHandle ? { repoHandle: String(project.data.repoHandle) } : {}),
        linkedCell: `@${originSlug}`,
        ...(project.data?.architectureNotes ? { architectureNotes: String(project.data.architectureNotes) } : {}),
      },
      extractEffectiveDate(project),
    );

    const localFeatures = Object.values(state.projection?.entities?.["projects.feature"] || {}).filter(
      (f) => String(f.data?.projectRef || "") === project.id,
    );
    const featHandleById = new Map();
    for (const f of localFeatures) {
      featHandleById.set(f.id, String(f.data?.alias || ""));
      const eff = extractEffectiveDate(f);
      await dispatchRemoteSpaceIntent(
        destSlug,
        state.alias,
        "projects.addFeature",
        {
          projectRef: projHandle,
          alias: String(f.data?.alias || "#feature"),
          category: String(f.data?.category || "kernel"),
          phaseTag: String(f.data?.phaseTag || "phase-1-kernel"),
          status: String(f.data?.status || "shipped"),
          summary: String(f.data?.summary || ""),
          ...(f.data?.shippedInVersion ? { shippedInVersion: String(f.data.shippedInVersion) } : {}),
          ...(f.data?.ownerAlias ? { ownerAlias: String(f.data.ownerAlias) } : {}),
          ...(f.data?.details ? { details: String(f.data.details) } : {}),
          effectiveDate: eff,
        },
        eff,
      );
    }

    const localDeploys = Object.values(state.projection?.entities?.["projects.deployment"] || {})
      .filter((d) => String(d.data?.projectRef || "") === project.id)
      .sort((a, b) =>
        String(a.data?.deployedAtIso || a.createdAt || "").localeCompare(
          String(b.data?.deployedAtIso || b.createdAt || ""),
        ),
      );
    const depCodeById = new Map();
    for (const d of localDeploys) {
      const code = String(d.data?.deployCode || d.id);
      depCodeById.set(d.id, code);
      const eff = extractEffectiveDate(d);
      await dispatchRemoteSpaceIntent(
        destSlug,
        state.alias,
        "projects.logDeployment",
        {
          deployCode: code,
          projectRef: projHandle,
          environment: String(d.data?.environment || "production"),
          versionId: String(d.data?.versionId || code),
          ...(d.data?.releaseTag ? { releaseTag: String(d.data.releaseTag) } : {}),
          ...(d.data?.deployedAtIso ? { deployedAtIso: String(d.data.deployedAtIso) } : {}),
          deployerAlias: String(d.data?.deployerAlias || "@steward"),
          trafficPct: Number(d.data?.trafficPct ?? 100),
          status: String(d.data?.status || "verified"),
          headline: String(d.data?.headline || code),
          ...(d.data?.featuresSummary ? { featuresSummary: String(d.data.featuresSummary) } : {}),
          ...(d.data?.releaseNotes ? { releaseNotes: String(d.data.releaseNotes) } : {}),
          effectiveDate: eff,
        },
        eff,
      );
    }

    const localNotes = Object.values(state.projection?.entities?.["projects.note"] || {}).filter(
      (n) => String(n.data?.projectRef || "") === project.id,
    );
    for (const n of localNotes) {
      const depCode = depCodeById.get(String(n.data?.deploymentRef || "")) || String(n.data?.deploymentRef || "");
      const featHandle = featHandleById.get(String(n.data?.featureRef || "")) || "";
      if (!depCode) continue;
      const eff = extractEffectiveDate(n);
      await dispatchRemoteSpaceIntent(
        destSlug,
        state.alias,
        "projects.addDeploymentNote",
        {
          alias: String(n.data?.alias || "#deploy-note"),
          projectRef: projHandle,
          deploymentRef: depCode,
          ...(featHandle ? { featureRef: featHandle } : {}),
          noteKind: String(n.data?.noteKind || "release-note"),
          authorAlias: String(n.data?.authorAlias || "@steward"),
          summary: String(n.data?.summary || ""),
          body: String(n.data?.body || ""),
          effectiveDate: eff,
        },
        eff,
      );
    }

    ui.toast(
      `Pushed & merged ${projHandle} into @${destSlug} (${localDeploys.length} deploys, ${localFeatures.length} features, ${localNotes.length} notes)!`,
      "success",
    );
  } catch (err) {
    ui.toast(err.message || "Cross-space push failed.", "error");
  } finally {
    uiState.syncingCrossSpace = false;
    if (btn) {
      btn.disabled = false;
      btn.textContent = origText;
    }
  }
}

function renderFeatureChipsHtml(ui, rawSummary, featuresByHandle) {
  const esc = ui.escapeHtml;
  const handles = parseFeatureHandles(rawSummary);
  if (handles.length === 0) return "";
  return `<div class="proj-feature-chips">
    ${handles
      .map((h) => {
        const key = h.toLowerCase().startsWith("#") ? h.toLowerCase() : `#${h.toLowerCase()}`;
        const matched = featuresByHandle.get(key);
        if (matched) {
          return `<button type="button" class="proj-feature-chip" data-proj-open-feature="${esc(matched.id)}">${esc(matched.data?.alias || key)}</button>`;
        }
        return `<span class="proj-feature-chip">${esc(key)}</span>`;
      })
      .join("")}
  </div>`;
}

function renderDeploymentsTableHtml(ui, project, deployments, notesByDeployId, featuresByHandle) {
  const esc = ui.escapeHtml;
  if (deployments.length === 0) {
    return ui.renderEmptyState({
      icon: "🚀",
      title: "No matching deployments",
      desc: "Adjust filters or log a new deployment for this project.",
    });
  }

  return `
    <div tabindex="0" role="region" aria-labelledby="deploy-log-caption" class="proj-table-wrapper">
      <table class="proj-deploy-table">
        <caption id="deploy-log-caption">Deployment log for ${esc(project.data?.alias || "#project")} (${deployments.length} entries)</caption>
        <thead>
          <tr>
            <th scope="col">Deploy #</th>
            <th scope="col">Env</th>
            <th scope="col">Release</th>
            <th scope="col">Version ID</th>
            <th scope="col">Headline &amp; Notes</th>
            <th scope="col">Status</th>
            <th scope="col">Deployed</th>
            <th scope="col">Actions</th>
          </tr>
        </thead>
        <tbody>
          ${deployments
            .map((d) => {
              const code = String(d.data?.deployCode || d.id);
              const ver = String(d.data?.versionId || "");
              const shortVer = ver.length > 12 ? `${ver.slice(0, 8)}…` : ver || "—";
              const linkedNotes = notesByDeployId.get(d.id) || [];
              const st = String(d.data?.status || "live");
              return `
                <tr>
                  <th scope="row" class="mono">${esc(code)}</th>
                  <td><span class="badge">${esc(d.data?.environment || "production")}</span></td>
                  <td class="mono">${esc(d.data?.releaseTag || "—")}</td>
                  <td>
                    ${
                      ver
                        ? `<button type="button" class="proj-version-copy" data-copy-version="${esc(ver)}" aria-label="Copy version ${esc(ver)} for ${esc(code)}">${esc(shortVer)} <span aria-hidden="true">⧉</span></button>`
                        : "—"
                    }
                  </td>
                  <td style="min-inline-size:180px;max-inline-size:320px">
                    <div style="font-weight:750;margin-block-end:0.2rem">${esc(d.data?.headline || "")}</div>
                    ${d.data?.releaseNotes ? `<div class="activity-meta" style="line-height:1.45;margin-block-end:0.35rem">${esc(d.data.releaseNotes)}</div>` : ""}
                    ${renderFeatureChipsHtml(ui, d.data?.featuresSummary, featuresByHandle)}
                    ${
                      linkedNotes.length > 0
                        ? `<div style="margin-block-start:0.4rem;display:flex;flex-wrap:wrap;gap:0.3rem">
                            ${linkedNotes
                              .map(
                                (n) =>
                                  `<button type="button" class="btn btn-secondary btn-sm mono" data-proj-open-note="${esc(n.id)}">${esc(n.data?.alias || "#note")} · ${esc(n.data?.noteKind || "note")}</button>`,
                              )
                              .join("")}
                          </div>`
                        : ""
                    }
                  </td>
                  <td>
                    <span class="${statusBadgeClass(st)}">${esc(st)}</span>
                    ${Number(d.data?.trafficPct ?? 0) > 0 && (st === "live" || st === "verified") ? `<div class="activity-meta mono" style="margin-block-start:0.2rem">${esc(d.data.trafficPct)}%</div>` : ""}
                  </td>
                  <td class="mono" style="font-size:0.74rem;min-inline-size:96px">
                    <div>${esc(formatShortTimestamp(d.data?.deployedAtIso || d.createdAt))}</div>
                    <div class="activity-meta">${esc(d.data?.deployerAlias || "@steward")}</div>
                  </td>
                  <td>
                    <div class="row-actions-cell" style="flex-wrap:wrap">
                      <button type="button" class="btn btn-secondary btn-sm" data-proj-add-note-for="${esc(d.id)}" aria-label="+ Note for ${esc(code)}">+ Note</button>
                      ${
                        st === "live"
                          ? `<button type="button" class="btn btn-primary btn-sm" data-proj-verify-deploy="${esc(d.id)}" aria-label="Verify ${esc(code)}">Verify</button>`
                          : ""
                      }
                      <button type="button" class="btn btn-secondary btn-sm" data-proj-inspect-deploy="${esc(d.id)}" aria-label="Inspect ${esc(code)}">Inspect</button>
                    </div>
                  </td>
                </tr>`;
            })
            .join("")}
        </tbody>
      </table>
    </div>`;
}

function renderDeploymentsTimelineHtml(ui, deployments, notesByDeployId, featuresByHandle) {
  const esc = ui.escapeHtml;
  if (deployments.length === 0) {
    return ui.renderEmptyState({
      icon: "🚀",
      title: "No deployments match current filter",
      desc: "Clear filters or log a deployment to build your rollout audit trail.",
    });
  }

  return `<div class="proj-timeline">
    ${deployments
      .map((d) => {
        const code = String(d.data?.deployCode || d.id);
        const st = String(d.data?.status || "live");
        const env = String(d.data?.environment || "production");
        const isActiveProd = env === "production" && (st === "verified" || st === "live");
        const ver = String(d.data?.versionId || "");
        const linkedNotes = notesByDeployId.get(d.id) || [];

        return `
          <article class="proj-deploy-card${isActiveProd ? " is-active-prod" : ""}">
            <div class="proj-deploy-card-head">
              <div style="display:flex;flex-direction:column;gap:0.3rem;min-inline-size:0">
                <div class="row-actions-cell" style="flex-wrap:wrap;gap:0.4rem">
                  <span class="mono" style="font-weight:850;font-size:0.92rem">${esc(code)}</span>
                  ${d.data?.releaseTag ? `<span class="badge mono">${esc(d.data.releaseTag)}</span>` : ""}
                  <span class="badge">${esc(env)}</span>
                  <span class="${statusBadgeClass(st)}">${esc(st)}</span>
                  ${isActiveProd ? `<span class="badge badge-ok mono">${esc(d.data?.trafficPct ?? 100)}% active traffic</span>` : ""}
                </div>
                <h3 class="proj-deploy-headline">${esc(d.data?.headline || code)}</h3>
              </div>

              <div class="row-actions-cell" style="flex-wrap:wrap">
                ${
                  ver
                    ? `<button type="button" class="proj-version-copy" data-copy-version="${esc(ver)}" aria-label="Copy version ID ${esc(ver)} for ${esc(code)}">${esc(ver.slice(0, 12))}${ver.length > 12 ? "…" : ""} <span aria-hidden="true">⧉</span></button>`
                    : ""
                }
                <button type="button" class="btn btn-secondary btn-sm" data-proj-add-note-for="${esc(d.id)}" aria-label="+ Note for ${esc(code)}">+ Note</button>
                ${
                  st === "live"
                    ? `<button type="button" class="btn btn-primary btn-sm" data-proj-verify-deploy="${esc(d.id)}" aria-label="Verify ${esc(code)}">Verify</button>`
                    : ""
                }
                <button type="button" class="btn btn-secondary btn-sm" data-proj-inspect-deploy="${esc(d.id)}" aria-label="Inspect ${esc(code)}">Inspect</button>
              </div>
            </div>

            <div class="proj-meta-pills">
              <span>Deployed <strong class="mono">${esc(formatShortTimestamp(d.data?.deployedAtIso || d.createdAt))}</strong></span>
              <span>by ${ui.renderHandleChip(d.data?.deployerAlias || "@steward")}</span>
              ${ver ? `<span class="mono">Version UUID: ${esc(ver)}</span>` : ""}
            </div>

            ${renderFeatureChipsHtml(ui, d.data?.featuresSummary, featuresByHandle)}

            ${d.data?.releaseNotes ? `<p class="proj-deploy-notes-box">${esc(d.data.releaseNotes)}</p>` : ""}

            ${
              linkedNotes.length > 0
                ? `<div class="proj-linked-notes-list">
                    <span class="activity-meta" style="font-size:0.7rem;font-weight:800;text-transform:uppercase;letter-spacing:0.06em">Linked Deployment Notes (${linkedNotes.length})</span>
                    ${linkedNotes
                      .map(
                        (n) => `
                        <div class="proj-linked-note-item">
                          <div class="row-actions-cell" style="justify-content:space-between;flex-wrap:wrap">
                            <div class="row-actions-cell" style="flex-wrap:wrap;gap:0.35rem">
                              <strong class="mono" style="font-size:0.79rem">${esc(n.data?.alias || "#note")}</strong>
                              <span class="badge">${esc(n.data?.noteKind || "release-note")}</span>
                              ${
                                n.data?.featureRef
                                  ? `<span class="activity-meta mono">→ ${esc(ui.resolveRefAlias("projects.feature", n.data.featureRef))}</span>`
                                  : ""
                              }
                            </div>
                            <button type="button" class="link-btn" data-proj-open-note="${esc(n.id)}" aria-label="Inspect note ${esc(n.data?.alias || n.id)}">Inspect note</button>
                          </div>
                          <div style="font-weight:700;font-size:0.84rem">${esc(n.data?.summary || "")}</div>
                          <div class="activity-meta" style="font-size:0.8rem;line-height:1.5;color:var(--text)">${esc(n.data?.body || "")}</div>
                        </div>`,
                      )
                      .join("")}
                  </div>`
                : ""
            }
          </article>`;
      })
      .join("")}
  </div>`;
}

function renderFeaturesPanelHtml(ui, project, allFeatures, deploymentsByCode) {
  const esc = ui.escapeHtml;
  const pf = uiState.phaseFilter;
  const af = uiState.areaFilter;
  const filtered = allFeatures.filter((f) => {
    if (pf !== "all" && String(f.data?.phaseTag || "") !== pf) return false;
    if (af !== "all" && String(f.data?.category || "") !== af) return false;
    return true;
  });

  return `
    <div class="proj-filter-bar">
      <div class="proj-filter-controls">
        <div class="proj-filter-field">
          <label for="proj-feat-phase-filter">Roadmap Phase</label>
          <select id="proj-feat-phase-filter" class="omnibar-select">
            <option value="all" ${pf === "all" ? "selected" : ""}>All phases (${allFeatures.length})</option>
            ${[
              "phase-1-kernel",
              "phase-2-renderers",
              "phase-3-cells",
              "phase-4-edge-sync",
              "phase-5-federation",
            ]
              .map((p) => `<option value="${p}" ${pf === p ? "selected" : ""}>${p}</option>`)
              .join("")}
          </select>
        </div>
        <div class="proj-filter-field">
          <label for="proj-feat-area-filter">Architecture Area</label>
          <select id="proj-feat-area-filter" class="omnibar-select">
            <option value="all" ${af === "all" ? "selected" : ""}>All areas</option>
            ${["kernel", "protocol", "security", "sync", "domain-app", "ui-shell", "observability", "runtime"]
              .map((a) => `<option value="${a}" ${af === a ? "selected" : ""}>${a}</option>`)
              .join("")}
          </select>
        </div>
      </div>
      <button type="button" class="btn btn-primary btn-sm" data-proj-new-feature="${esc(project.id)}">+ Add Feature</button>
    </div>

    ${
      filtered.length === 0
        ? ui.renderEmptyState({
            icon: "🧩",
            title: "No features in this filter",
            desc: "Switch phase/area filters or add a new feature linked to this project.",
          })
        : `<div class="proj-features-grid">
            ${filtered
              .map((f) => {
                const st = String(f.data?.status || "planned");
                const shippedRaw = String(f.data?.shippedInVersion || "").trim();
                const codeMatch = /^(DEP-\d+)/i.exec(shippedRaw);
                const linkedDep = codeMatch ? deploymentsByCode.get(codeMatch[1].toUpperCase()) : null;
                return `
                  <article class="proj-feature-card">
                    <div class="row-actions-cell" style="justify-content:space-between;flex-wrap:wrap">
                      <strong class="mono" style="font-size:0.92rem">${esc(f.data?.alias || "#feature")}</strong>
                      <span class="${statusBadgeClass(st)}">${esc(st)}</span>
                    </div>
                    <div class="row-actions-cell" style="flex-wrap:wrap;gap:0.32rem">
                      <span class="badge">${esc(f.data?.category || "kernel")}</span>
                      <span class="badge mono">${esc(f.data?.phaseTag || "phase-1-kernel")}</span>
                      ${
                        linkedDep
                          ? `<button type="button" class="proj-feature-chip" data-proj-inspect-deploy="${esc(linkedDep.id)}">🚀 ${esc(shippedRaw)}</button>`
                          : shippedRaw
                            ? `<span class="activity-meta mono">🚀 ${esc(shippedRaw)}</span>`
                            : ""
                      }
                    </div>
                    <div style="font-weight:700;font-size:0.88rem;line-height:1.4">${esc(f.data?.summary || "")}</div>
                    ${f.data?.details ? `<div class="activity-meta" style="font-size:0.8rem;line-height:1.5">${esc(f.data.details)}</div>` : ""}
                    <div class="row-actions-cell" style="margin-block-start:auto;padding-block-start:0.35rem;justify-content:space-between">
                      <span class="activity-meta">${f.data?.ownerAlias ? ui.renderHandleChip(f.data.ownerAlias) : ""}</span>
                      <div class="row-actions-cell">
                        ${
                          st === "planned" || st === "in-progress"
                            ? `<button type="button" class="btn btn-primary btn-sm" data-proj-ship-feature="${esc(f.id)}" aria-label="Ship ${esc(f.data?.alias || f.id)}">Ship</button>`
                            : ""
                        }
                        <button type="button" class="btn btn-secondary btn-sm" data-proj-open-feature="${esc(f.id)}" aria-label="Inspect ${esc(f.data?.alias || f.id)}">Inspect</button>
                      </div>
                    </div>
                  </article>`;
              })
              .join("")}
          </div>`
    }`;
}

function renderNotesPanelHtml(ui, project, allNotes, allDeployments) {
  const esc = ui.escapeHtml;
  const kf = uiState.noteKindFilter;
  const df = uiState.noteDeployFilter;
  const filtered = allNotes.filter((n) => {
    if (kf !== "all" && String(n.data?.noteKind || "") !== kf) return false;
    if (df !== "all" && String(n.data?.deploymentRef || "") !== df) return false;
    return true;
  });

  return `
    <div class="proj-filter-bar">
      <div class="proj-filter-controls">
        <div class="proj-filter-field">
          <label for="proj-note-kind-filter">Note Kind</label>
          <select id="proj-note-kind-filter" class="omnibar-select">
            <option value="all" ${kf === "all" ? "selected" : ""}>All note kinds (${allNotes.length})</option>
            ${["release-note", "migration", "verification", "architecture", "observability", "rollback-plan"]
              .map((k) => `<option value="${k}" ${kf === k ? "selected" : ""}>${k}</option>`)
              .join("")}
          </select>
        </div>
        <div class="proj-filter-field">
          <label for="proj-note-deploy-filter">Linked Deployment</label>
          <select id="proj-note-deploy-filter" class="omnibar-select">
            <option value="all" ${df === "all" ? "selected" : ""}>All deployments</option>
            ${allDeployments
              .map(
                (d) =>
                  `<option value="${esc(d.id)}" ${df === d.id ? "selected" : ""}>${esc(d.data?.deployCode || d.id)} · ${esc(d.data?.releaseTag || "")}</option>`,
              )
              .join("")}
          </select>
        </div>
      </div>
      <button type="button" class="btn btn-primary btn-sm" data-proj-new-note="${esc(project.id)}">+ Add Deployment Note</button>
    </div>

    ${
      filtered.length === 0
        ? ui.renderEmptyState({
            icon: "📝",
            title: "No deployment notes match filter",
            desc: "Attach release notes, migration logs, or verification checks to any deployment.",
          })
        : `<div class="proj-notes-grid">
            ${filtered
              .map((n) => {
                const depCode = ui.resolveRefAlias("projects.deployment", n.data?.deploymentRef);
                const featAlias = n.data?.featureRef
                  ? ui.resolveRefAlias("projects.feature", n.data.featureRef)
                  : "";
                return `
                  <article class="proj-feature-card">
                    <div class="row-actions-cell" style="justify-content:space-between;flex-wrap:wrap">
                      <strong class="mono" style="font-size:0.88rem">${esc(n.data?.alias || "#note")}</strong>
                      <span class="badge">${esc(n.data?.noteKind || "release-note")}</span>
                    </div>
                    <div class="row-actions-cell" style="flex-wrap:wrap;gap:0.35rem">
                      <button type="button" class="proj-feature-chip" data-proj-inspect-deploy="${esc(n.data?.deploymentRef || "")}">🚀 ${esc(depCode)}</button>
                      ${
                        n.data?.featureRef
                          ? `<button type="button" class="proj-feature-chip" data-proj-open-feature="${esc(n.data.featureRef)}">${esc(featAlias)}</button>`
                          : ""
                      }
                    </div>
                    <div style="font-weight:750;font-size:0.9rem">${esc(n.data?.summary || "")}</div>
                    <p class="proj-deploy-notes-box">${esc(n.data?.body || "")}</p>
                    <div class="row-actions-cell" style="margin-block-start:auto;justify-content:space-between">
                      <span>${ui.renderHandleChip(n.data?.authorAlias || "@steward")}</span>
                      <button type="button" class="btn btn-secondary btn-sm" data-proj-open-note="${esc(n.id)}" aria-label="Inspect note ${esc(n.data?.alias || n.id)}">Inspect</button>
                    </div>
                  </article>`;
              })
              .join("")}
          </div>`
    }`;
}

function renderArchitectureAndLedgersHtml(ui, state, project) {
  const esc = ui.escapeHtml;
  const deployRow = (state.projection?.registers?.["projects.deploymentLedger"] || []).find(
    (r) => r.groupKey === project.id,
  );
  const featRow = (state.projection?.registers?.["projects.featureLedger"] || []).find(
    (r) => r.groupKey === project.id,
  );

  return `
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,310px),1fr));gap:0.9rem">
      <section class="proj-feature-card">
        <h3 style="margin:0;font-size:0.96rem">Project &amp; Architecture Notes (${esc(project.data?.alias || "#project")})</h3>
        <p class="proj-deploy-notes-box">${esc(project.data?.architectureNotes || "No architecture notes recorded yet.")}</p>
        <div class="row-actions-cell" style="justify-content:flex-end">
          <button type="button" class="btn btn-secondary btn-sm" data-proj-edit-project="${esc(project.id)}">Edit Project Details</button>
        </div>
      </section>

      <section class="proj-feature-card">
        <h3 style="margin:0;font-size:0.96rem">Deterministic Rollout &amp; Feature Registers</h3>
        <div class="proj-kpi-strip" style="margin-block-start:0.35rem">
          <div class="proj-kpi-box">
            <span class="proj-kpi-label">Deployment Health</span>
            <span class="proj-kpi-val">${esc(deployRow?.values?.healthStanding || "Healthy")}</span>
            <span class="proj-kpi-sub mono">Active: ${esc(deployRow?.values?.activeVersion || project.data?.currentVersion || "—")}</span>
          </div>
          <div class="proj-kpi-box">
            <span class="proj-kpi-label">Prod / Verified</span>
            <span class="proj-kpi-val">${esc(deployRow?.values?.prodDeployments ?? 0)} / ${esc(deployRow?.values?.verifiedCount ?? 0)}</span>
            <span class="proj-kpi-sub">Rollbacks: ${esc(deployRow?.values?.rollbackCount ?? 0)}</span>
          </div>
          <div class="proj-kpi-box">
            <span class="proj-kpi-label">Feature Delivery</span>
            <span class="proj-kpi-val">${esc(featRow?.values?.completionPct ?? 0)}%</span>
            <span class="proj-kpi-sub">${esc(featRow?.values?.shippedFeatures ?? 0)} of ${esc(featRow?.values?.totalFeatures ?? 0)} shipped</span>
          </div>
        </div>
      </section>
    </div>`;
}

function renderProjectsCockpitHtml(ui, state, forcedTab = "") {
  const esc = ui.escapeHtml;
  const projects = getAllProjects(state);

  if (projects.length === 0) {
    const otherSpaces = (state.workspaces || []).filter((s) => s !== state.cellId);
    const mountedSlugsEmpty = new Set(ui.getMountedWorkspaces ? ui.getMountedWorkspaces() : []);
    const hasMultiSpaceContext = otherSpaces.length > 0 || mountedSlugsEmpty.size > 0;
    const emptyPeerDefault = uiState.syncPeerSpace || (otherSpaces[0] ? `@${otherSpaces[0]}` : "@peer-space");
    return `
      <div class="proj-cockpit">
        <section class="proj-hero-card">
          <div class="proj-hero-top">
            <div>
              <h1 class="proj-hero-title">Projects &amp; Deployment Log</h1>
              <p class="proj-hero-summary">Track software builds, release versions, feature roadmaps, and structured deployment notes linked to each project.</p>
            </div>
            <div class="row-actions-cell" style="flex-wrap:wrap">
              <button type="button" class="btn btn-primary btn-sm" data-proj-create-btn="1">+ New Project</button>
              <button type="button" class="btn btn-secondary btn-sm" data-proj-seed-sample="1">Load Sample Project</button>
            </div>
          </div>
          <details ${hasMultiSpaceContext ? "open" : ""} style="margin-block-start:0.15rem">
            <summary class="activity-meta" style="cursor:pointer;user-select:none;font-weight:650">
              ${hasMultiSpaceContext ? "Link or sync an existing project from another space" : "Have multiple spaces? Pull or mount an existing project…"}
            </summary>
            <div class="proj-sync-strip" style="margin-block-start:0.55rem">
              <div class="proj-sync-controls">
                <div class="proj-filter-field" style="min-inline-size:150px">
                  <label for="proj-sync-space-input">Source Space</label>
                  <input id="proj-sync-space-input" type="text" class="omnibar-select mono" value="${esc(emptyPeerDefault)}" placeholder="@other-space">
                </div>
                <button type="button" class="btn btn-secondary btn-sm" data-proj-pull-space="1" data-proj-wanted-handle="">Pull Project ←</button>
                <button type="button" class="btn btn-secondary btn-sm" data-proj-mount-space="1">Mount Live</button>
              </div>
              <span class="activity-meta">Pull merges records locally; Mount streams live over WebSocket without copying.</span>
            </div>
          </details>
        </section>
      </div>`;
  }

  const project = getActiveProject(state);
  const activeTab = forcedTab || uiState.activeSectionTab || "deployments";

  const allDeployments = sortDeploymentsDesc(
    Object.values(state.projection?.entities?.["projects.deployment"] || {}).filter(
      (d) => String(d.data?.projectRef || "") === project.id,
    ),
  );
  const allFeatures = Object.values(state.projection?.entities?.["projects.feature"] || {}).filter(
    (f) => String(f.data?.projectRef || "") === project.id,
  );
  const allNotes = Object.values(state.projection?.entities?.["projects.note"] || {}).filter(
    (n) => String(n.data?.projectRef || "") === project.id,
  );

  const notesByDeployId = new Map();
  for (const n of allNotes) {
    const dId = String(n.data?.deploymentRef || "");
    if (!notesByDeployId.has(dId)) notesByDeployId.set(dId, []);
    notesByDeployId.get(dId).push(n);
  }

  const featuresByHandle = new Map();
  for (const f of allFeatures) {
    const h = String(f.data?.alias || "").toLowerCase();
    if (h) featuresByHandle.set(h, f);
  }

  const deploymentsByCode = new Map();
  for (const d of allDeployments) {
    const c = String(d.data?.deployCode || "").toUpperCase();
    if (c) deploymentsByCode.set(c, d);
  }

  const q = uiState.deployQuery.trim().toLowerCase();
  const filteredDeployments = allDeployments.filter((d) => {
    if (uiState.envFilter !== "all" && String(d.data?.environment || "") !== uiState.envFilter) return false;
    if (uiState.statusFilter !== "all" && String(d.data?.status || "") !== uiState.statusFilter) return false;
    if (!q) return true;
    const linkedNotesText = (notesByDeployId.get(d.id) || [])
      .map((n) => `${n.data?.alias || ""} ${n.data?.summary || ""} ${n.data?.body || ""}`)
      .join(" ");
    const hay = `${d.data?.deployCode || ""} ${d.data?.versionId || ""} ${d.data?.releaseTag || ""} ${d.data?.headline || ""} ${d.data?.featuresSummary || ""} ${d.data?.releaseNotes || ""} ${linkedNotesText}`.toLowerCase();
    return hay.includes(q);
  });

  const shippedCount = allFeatures.filter((f) => {
    const st = String(f.data?.status || "");
    return st === "shipped" || st === "verified";
  }).length;
  const verifiedDeploys = allDeployments.filter((d) => String(d.data?.status || "") === "verified").length;
  const latestDeploy = allDeployments[0] || null;
  const hasChat = Boolean(state.schema?.intents?.["chat.sendMessage"]);

  const tabs = [
    { id: "deployments", label: "Deployment Log", count: allDeployments.length },
    { id: "features", label: "Features & Roadmap", count: allFeatures.length },
    { id: "notes", label: "Deployment Notes", count: allNotes.length },
    { id: "ledgers", label: "Architecture & Registers", count: 2 },
  ];

  const isMountedProject = Boolean(project._originCell && project._originCell !== state.cellId);
  const originCellSlug = project._originCell || state.cellId;
  const rawProjectId = project._originId || project.id;
  const otherSpaces = (state.workspaces || []).filter((s) => s !== state.cellId);
  const mountedSlugs = new Set(ui.getMountedWorkspaces ? ui.getMountedWorkspaces() : []);
  const linkedExternalSlug = normalizePeerSpaceSlug(project.data?.linkedCell || "");
  const hasExternalLink = Boolean(linkedExternalSlug && linkedExternalSlug !== state.cellId);
  const hasMultiSpaceContext = isMountedProject || hasExternalLink || mountedSlugs.size > 0 || otherSpaces.length > 0;
  const showSyncBar = isMountedProject || hasExternalLink || uiState.syncPanelOpen;

  const defaultPeerSpace =
    uiState.syncPeerSpace ||
    (hasExternalLink ? `@${linkedExternalSlug}` : "") ||
    (isMountedProject ? `@${project._originCell}` : "") ||
    (otherSpaces[0] ? `@${otherSpaces[0]}` : "");
  const defaultPeerSlug = normalizePeerSpaceSlug(defaultPeerSpace);
  const isPeerMounted = Boolean(defaultPeerSlug && mountedSlugs.has(defaultPeerSlug));
  const liveEmbedToken =
    originCellSlug && originCellSlug !== state.cellId
      ? `[[embed:@${originCellSlug}/projects.project:${rawProjectId}]]`
      : `[[embed:projects.project:${rawProjectId}]]`;

  return `
    <div class="proj-cockpit" data-active-project-id="${esc(project.id)}" data-next-deploy-code="${esc(nextDeployCode(allDeployments))}" data-latest-deploy-id="${esc(latestDeploy?.id || "")}">
      ${
        projects.length > 1
          ? `<div class="proj-selector-strip">
              <div class="proj-pill-list" role="group" aria-label="Select project">
                ${projects
                  .map((p) => {
                    const pMounted = Boolean(p._originCell && p._originCell !== state.cellId);
                    return `
                    <button type="button" class="proj-switch-pill mono" data-proj-select="${esc(p.id)}" aria-pressed="${p.id === project.id ? "true" : "false"}">
                      <span>${esc(p.data?.alias || "#project")}</span>
                      ${pMounted ? `<span class="badge badge-warn">mounted @${esc(p._originCell)}</span>` : `<span class="badge">${esc(p.data?.stage || "live")}</span>`}
                    </button>`;
                  })
                  .join("")}
              </div>
              <div class="row-actions-cell" style="flex-wrap:wrap">
                <button type="button" class="btn btn-secondary btn-sm" data-proj-create-btn="1">+ New Project</button>
              </div>
            </div>`
          : ""
      }

      <section class="proj-hero-card" aria-labelledby="proj-hero-heading">
        <div class="proj-hero-top">
          <div>
            <div class="proj-hero-title-row">
              <h1 id="proj-hero-heading" class="proj-hero-title mono">${esc(project.data?.alias || "#project")}</h1>
              <span class="${statusBadgeClass(project.data?.stage || "live")}">${esc(project.data?.stage || "live")}</span>
              ${project.data?.currentVersion ? `<span class="badge badge-ok mono">${esc(project.data.currentVersion)}</span>` : ""}
              ${isMountedProject ? `<span class="badge badge-warn mono">Live mount from @${esc(project._originCell)}</span>` : ""}
              ${!isMountedProject && hasExternalLink ? `<span class="badge mono">Linked @${esc(linkedExternalSlug)}</span>` : ""}
            </div>
            <p class="proj-hero-summary">${esc(project.data?.summary || "")}</p>
          </div>

          <div class="row-actions-cell" style="flex-wrap:wrap">
            ${
              isMountedProject
                ? `<button type="button" class="btn btn-primary btn-sm" data-proj-pull-mounted="${esc(project._originCell)}" data-proj-wanted-handle="${esc(project.data?.alias || "")}">Import Copy</button>`
                : `<button type="button" class="btn btn-primary btn-sm" data-proj-log-deploy="${esc(project.id)}">+ Log Deployment</button>`
            }
            ${
              hasChat
                ? `<button type="button" class="btn btn-secondary btn-sm" data-proj-open-chat="${esc(project.id)}" data-proj-alias="${esc(project.data?.alias || "#project")}">Chat</button>`
                : ""
            }
            ${
              hasMultiSpaceContext
                ? `<button type="button" class="btn btn-secondary btn-sm" data-proj-toggle-sync="1" aria-expanded="${showSyncBar ? "true" : "false"}" title="Link or sync across spaces">⇄ Sync</button>`
                : ""
            }
            <button type="button" class="btn btn-secondary btn-sm" data-proj-open-site="1" title="Open or publish this project's Living Website View">🌐 Project Site</button>
            ${projects.length === 1 ? `<button type="button" class="btn btn-secondary btn-sm" data-proj-create-btn="1">+ New Project</button>` : ""}
            <button type="button" class="btn btn-secondary btn-sm" data-proj-inspect-project="${esc(project.id)}">Inspect</button>
          </div>
        </div>

        <div class="proj-meta-pills">
          ${project.data?.workerSlug ? `<span class="proj-meta-tag mono">Worker: ${esc(project.data.workerSlug)}</span>` : ""}
          ${project.data?.runtimeTarget ? `<span class="proj-meta-tag mono">Runtime: ${esc(project.data.runtimeTarget)}</span>` : ""}
          ${project.data?.repoHandle ? `<span class="proj-meta-tag mono">Repo: ${esc(project.data.repoHandle)}</span>` : ""}
          <span>Steward: ${ui.renderHandleChip(project.data?.stewardAlias || "@steward")}</span>
        </div>

        ${
          showSyncBar
            ? `<div class="proj-sync-strip">
                <div class="proj-sync-controls">
                  <div class="proj-filter-field" style="min-inline-size:145px">
                    <label for="proj-sync-space-input">Link / Sync Space</label>
                    <input
                      id="proj-sync-space-input"
                      type="text"
                      class="omnibar-select mono"
                      value="${esc(defaultPeerSpace)}"
                      placeholder="@peer-space"
                    >
                  </div>
                  <button type="button" class="btn btn-secondary btn-sm" data-proj-pull-space="1" data-proj-wanted-handle="${esc(project.data?.alias || "")}">Pull &amp; Merge ←</button>
                  <button type="button" class="btn btn-secondary btn-sm" data-proj-push-space="1">Push &amp; Merge →</button>
                  <button type="button" class="btn btn-secondary btn-sm" data-proj-mount-space="1" aria-pressed="${isPeerMounted ? "true" : "false"}">${isPeerMounted ? "Unmount Live" : "Mount Live"}</button>
                  <button type="button" class="btn btn-secondary btn-sm" data-copy-version="${esc(liveEmbedToken)}">Copy Live Embed</button>
                </div>
                <span class="activity-meta">Deduplicates by <code class="mono">#handle</code> &amp; <code class="mono">Version ID</code> across spaces.</span>
              </div>`
            : ""
        }

        <div class="proj-kpi-strip">
          <div class="proj-kpi-box">
            <span class="proj-kpi-label">Active Release</span>
            <span class="proj-kpi-val mono">${esc(latestDeploy?.data?.deployCode || project.data?.latestDeploymentCode || "—")}</span>
            <span class="proj-kpi-sub mono">${esc(project.data?.currentVersion || "No deploys yet")}</span>
          </div>
          <div class="proj-kpi-box">
            <span class="proj-kpi-label">Deployments Logged</span>
            <span class="proj-kpi-val">${esc(allDeployments.length)}</span>
            <span class="proj-kpi-sub">${esc(verifiedDeploys)} verified · ${esc(allDeployments.filter((d) => d.data?.environment === "production").length)} prod</span>
          </div>
          <div class="proj-kpi-box">
            <span class="proj-kpi-label">Project Features</span>
            <span class="proj-kpi-val">${esc(shippedCount)} / ${esc(allFeatures.length)}</span>
            <span class="proj-kpi-sub">Shipped &amp; verified capabilities</span>
          </div>
          <div class="proj-kpi-box">
            <span class="proj-kpi-label">Deployment Notes</span>
            <span class="proj-kpi-val">${esc(allNotes.length)}</span>
            <span class="proj-kpi-sub">Linked release &amp; migration notes</span>
          </div>
        </div>
      </section>

      <div>
        ${
          forcedTab
            ? ""
            : `<div class="proj-tabs-scroller" role="tablist" aria-label="Project workspace sections">
                ${tabs
                  .map((t) => {
                    const selected = activeTab === t.id;
                    return `<button
                      type="button"
                      role="tab"
                      id="proj-tab-${esc(t.id)}"
                      class="proj-tab-btn"
                      data-proj-tab="${esc(t.id)}"
                      aria-selected="${selected ? "true" : "false"}"
                      tabindex="${selected ? "0" : "-1"}"
                    >
                      <span>${esc(t.label)}</span>
                      <span class="badge">${esc(t.count)}</span>
                    </button>`;
                  })
                  .join("")}
              </div>`
        }

        <div class="proj-panels-stack">
          <div
            role="tabpanel"
            id="proj-panel-deployments"
            aria-labelledby="proj-tab-deployments"
            ${activeTab === "deployments" ? "" : 'hidden="until-found"'}
          >
            <div class="proj-tabpanel-inner">
              <div class="proj-filter-bar">
                <div class="proj-filter-controls">
                  <div class="proj-filter-field" style="min-inline-size:210px;flex:1 1 220px">
                    <label for="proj-deploy-search">Search Deployments &amp; Notes</label>
                    <input
                      id="proj-deploy-search"
                      type="search"
                      class="omnibar-select"
                      value="${esc(uiState.deployQuery)}"
                      placeholder="Filter by DEP-#, version UUID, #feature, or note…"
                    >
                  </div>
                  <div class="proj-filter-field">
                    <label for="proj-deploy-env-filter">Environment</label>
                    <select id="proj-deploy-env-filter" class="omnibar-select">
                      <option value="all" ${uiState.envFilter === "all" ? "selected" : ""}>All environments</option>
                      ${["production", "staging", "preview", "local-do"]
                        .map((env) => `<option value="${env}" ${uiState.envFilter === env ? "selected" : ""}>${env}</option>`)
                        .join("")}
                    </select>
                  </div>
                  <div class="proj-filter-field">
                    <label for="proj-deploy-status-filter">Status</label>
                    <select id="proj-deploy-status-filter" class="omnibar-select">
                      <option value="all" ${uiState.statusFilter === "all" ? "selected" : ""}>All statuses</option>
                      ${["verified", "live", "superseded", "degraded", "rolled-back"]
                        .map((st) => `<option value="${st}" ${uiState.statusFilter === st ? "selected" : ""}>${st}</option>`)
                        .join("")}
                    </select>
                  </div>
                </div>

                <div class="row-actions-cell" role="group" aria-label="Deployment log layout">
                  <button type="button" class="filter-pill" data-proj-deploy-layout="timeline" aria-pressed="${uiState.deployLayout === "timeline" ? "true" : "false"}">Timeline + Notes</button>
                  <button type="button" class="filter-pill" data-proj-deploy-layout="table" aria-pressed="${uiState.deployLayout === "table" ? "true" : "false"}">Table</button>
                </div>
              </div>

              ${(() => {
                const limit = uiState.deployLimit || 15;
                const pageDeps = filteredDeployments.slice(0, limit);
                const remaining = filteredDeployments.length - pageDeps.length;
                const listHtml =
                  uiState.deployLayout === "table"
                    ? renderDeploymentsTableHtml(ui, project, pageDeps, notesByDeployId, featuresByHandle)
                    : renderDeploymentsTimelineHtml(ui, pageDeps, notesByDeployId, featuresByHandle);
                const pagerHtml =
                  remaining > 0
                    ? `<div class="row-actions-cell" style="justify-content:center;flex-wrap:wrap;gap:0.5rem;padding-block:0.75rem">
                         <span class="activity-meta">Showing ${pageDeps.length} of ${filteredDeployments.length} deployments</span>
                         <button type="button" class="btn btn-secondary btn-sm" data-proj-deploy-more="25">Show ${Math.min(25, remaining)} more</button>
                         <button type="button" class="btn btn-secondary btn-sm" data-proj-deploy-all="1">Show all</button>
                       </div>`
                    : "";
                return listHtml + pagerHtml;
              })()}
            </div>
          </div>

          <div
            role="tabpanel"
            id="proj-panel-features"
            aria-labelledby="proj-tab-features"
            ${activeTab === "features" ? "" : 'hidden="until-found"'}
          >
            <div class="proj-tabpanel-inner">
              ${renderFeaturesPanelHtml(ui, project, allFeatures, deploymentsByCode)}
            </div>
          </div>

          <div
            role="tabpanel"
            id="proj-panel-notes"
            aria-labelledby="proj-tab-notes"
            ${activeTab === "notes" ? "" : 'hidden="until-found"'}
          >
            <div class="proj-tabpanel-inner">
              ${renderNotesPanelHtml(ui, project, allNotes, allDeployments)}
            </div>
          </div>

          <div
            role="tabpanel"
            id="proj-panel-ledgers"
            aria-labelledby="proj-tab-ledgers"
            ${activeTab === "ledgers" ? "" : 'hidden="until-found"'}
          >
            <div class="proj-tabpanel-inner">
              ${renderArchitectureAndLedgersHtml(ui, state, project)}
            </div>
          </div>
        </div>
      </div>
    </div>`;
}

function wireProjectsCockpit(root, ui) {
  if (!root) return;
  const state = ui.getState();
  const cockpitEl = root.querySelector(".proj-cockpit");
  const activeProjectId = cockpitEl?.dataset?.activeProjectId || "";
  const nextCode = cockpitEl?.dataset?.nextDeployCode || "DEP-01";
  const latestDeployId = cockpitEl?.dataset?.latestDeployId || "";

  root.querySelectorAll("[data-proj-seed-sample]").forEach((btn) => {
    btn.addEventListener("click", () => seedSampleIntoCurrentSpace(ui, btn));
  });

  root.querySelectorAll("[data-proj-deploy-more]").forEach((btn) => {
    btn.addEventListener("click", () => {
      uiState.deployLimit = (uiState.deployLimit || 15) + (Number(btn.dataset.projDeployMore) || 25);
      ui.renderView();
    });
  });

  root.querySelectorAll("[data-proj-deploy-all]").forEach((btn) => {
    btn.addEventListener("click", () => {
      uiState.deployLimit = 10000;
      ui.renderView();
    });
  });

  root.querySelectorAll("[data-proj-toggle-sync]").forEach((btn) => {
    btn.addEventListener("click", () => {
      uiState.syncPanelOpen = !uiState.syncPanelOpen;
      ui.renderView();
    });
  });

  const syncSpaceInput = root.querySelector("#proj-sync-space-input");
  syncSpaceInput?.addEventListener("input", () => {
    uiState.syncPeerSpace = syncSpaceInput.value;
  });

  root.querySelectorAll("[data-proj-pull-space]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const targetSpace = syncSpaceInput?.value || uiState.syncPeerSpace || "@peer-space";
      const wantedHandle = btn.dataset.projWantedHandle || "#project";
      pullProjectFromPeerSpace(ui, targetSpace, wantedHandle, btn);
    });
  });

  root.querySelectorAll("[data-proj-pull-mounted]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const srcCell = btn.dataset.projPullMounted || "";
      const wantedHandle = btn.dataset.projWantedHandle || "#project";
      pullProjectFromPeerSpace(ui, srcCell, wantedHandle, btn);
    });
  });

  root.querySelectorAll("[data-proj-push-space]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const targetSpace = syncSpaceInput?.value || uiState.syncPeerSpace || "@peer-space";
      const activeProj = getActiveProject(state);
      pushProjectToPeerSpace(ui, activeProj, targetSpace, btn);
    });
  });

  root.querySelectorAll("[data-proj-mount-space]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const rawSpace = syncSpaceInput?.value || uiState.syncPeerSpace || "@peer-space";
      const slug = normalizePeerSpaceSlug(rawSpace);
      if (!slug || slug === state.cellId) {
        ui.toast("Enter another space handle (for example @demo or @peer-space) to mount live.", "error");
        return;
      }
      uiState.syncPeerSpace = `@${slug}`;
      ui.toggleMountWorkspace(slug);
    });
  });

  root.querySelectorAll("[data-proj-create-btn]").forEach((btn) => {
    btn.addEventListener("click", () => {
      ui.openIntentDialog("projects.createProject", {
        stewardAlias: state.alias || "@steward",
        stage: "building",
        runtimeTarget: "cloudflare-workers-do-sqlite",
      });
    });
  });

  root.querySelectorAll("[data-proj-select]").forEach((btn) => {
    btn.addEventListener("click", () => {
      uiState.selectedProjectId = btn.dataset.projSelect || "";
      ui.setFocus?.({ projectId: uiState.selectedProjectId, entityId: "projects.project", recordId: uiState.selectedProjectId });
      ui.renderView();
    });
  });

  // Accessible tablist with selection-follows-focus & hidden="until-found" beforematch sync
  const tabBtns = Array.from(root.querySelectorAll("[data-proj-tab]"));
  const activateTab = (tabId, focusTab = false) => {
    if (!tabId) return;
    uiState.activeSectionTab = tabId;
    if (ui.getActiveShell?.()?.id === "projects" && ui.setShellTab) {
      ui.setShellTab(tabId === "deployments" ? "home" : tabId, "projects");
    } else {
      ui.renderView();
    }
    if (focusTab) {
      const nextBtn = document.getElementById(`proj-tab-${tabId}`);
      nextBtn?.focus();
      nextBtn?.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  };

  tabBtns.forEach((btn, idx) => {
    btn.addEventListener("click", () => {
      btn.scrollIntoView({ block: "nearest", inline: "nearest" });
      activateTab(btn.dataset.projTab, false);
    });
    btn.addEventListener("keydown", (e) => {
      let nextIdx = -1;
      if (e.key === "ArrowRight") nextIdx = (idx + 1) % tabBtns.length;
      else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + tabBtns.length) % tabBtns.length;
      else if (e.key === "Home") nextIdx = 0;
      else if (e.key === "End") nextIdx = tabBtns.length - 1;
      if (nextIdx >= 0) {
        e.preventDefault();
        activateTab(tabBtns[nextIdx].dataset.projTab, true);
      }
    });
  });

  ["deployments", "features", "notes", "ledgers"].forEach((tid) => {
    const panel = root.querySelector(`#proj-panel-${tid}`);
    panel?.addEventListener("beforematch", () => {
      uiState.activeSectionTab = tid;
      ui.renderView();
    });
  });

  // Filter controls
  const searchInput = root.querySelector("#proj-deploy-search");
  searchInput?.addEventListener("input", () => {
    uiState.deployQuery = searchInput.value;
    const caret = searchInput.selectionStart;
    ui.renderView();
    const refreshed = document.getElementById("proj-deploy-search");
    if (refreshed) {
      refreshed.focus();
      if (typeof caret === "number") refreshed.setSelectionRange(caret, caret);
    }
  });

  root.querySelector("#proj-deploy-env-filter")?.addEventListener("change", (e) => {
    uiState.envFilter = e.target.value || "all";
    ui.renderView();
  });

  root.querySelector("#proj-deploy-status-filter")?.addEventListener("change", (e) => {
    uiState.statusFilter = e.target.value || "all";
    ui.renderView();
  });

  root.querySelectorAll("[data-proj-deploy-layout]").forEach((btn) => {
    btn.addEventListener("click", () => {
      uiState.deployLayout = btn.dataset.projDeployLayout || "timeline";
      ui.renderView();
    });
  });

  root.querySelector("#proj-feat-phase-filter")?.addEventListener("change", (e) => {
    uiState.phaseFilter = e.target.value || "all";
    ui.renderView();
  });

  root.querySelector("#proj-feat-area-filter")?.addEventListener("change", (e) => {
    uiState.areaFilter = e.target.value || "all";
    ui.renderView();
  });

  root.querySelector("#proj-note-kind-filter")?.addEventListener("change", (e) => {
    uiState.noteKindFilter = e.target.value || "all";
    ui.renderView();
  });

  root.querySelector("#proj-note-deploy-filter")?.addEventListener("change", (e) => {
    uiState.noteDeployFilter = e.target.value || "all";
    ui.renderView();
  });

  // Action buttons
  root.querySelectorAll("[data-proj-log-deploy]").forEach((btn) => {
    btn.addEventListener("click", () => {
      ui.openIntentDialog("projects.logDeployment", {
        projectRef: btn.dataset.projLogDeploy || activeProjectId,
        deployCode: nextCode,
        environment: "production",
        deployerAlias: state.alias || "@steward",
        deployedAtIso: new Date().toISOString(),
        trafficPct: 100,
        status: "live",
        effectiveDate: ui.todayIso(),
      });
    });
  });

  root.querySelectorAll("[data-proj-new-feature]").forEach((btn) => {
    btn.addEventListener("click", () => {
      ui.openIntentDialog("projects.addFeature", {
        projectRef: btn.dataset.projNewFeature || activeProjectId,
        ownerAlias: state.alias || "@steward",
        status: "in-progress",
        effectiveDate: ui.todayIso(),
      });
    });
  });

  root.querySelectorAll("[data-proj-new-note]").forEach((btn) => {
    btn.addEventListener("click", () => {
      ui.openIntentDialog("projects.addDeploymentNote", {
        projectRef: btn.dataset.projNewNote || activeProjectId,
        ...(latestDeployId ? { deploymentRef: latestDeployId } : {}),
        authorAlias: state.alias || "@steward",
        noteKind: "release-note",
        effectiveDate: ui.todayIso(),
      });
    });
  });

  root.querySelectorAll("[data-proj-add-note-for]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const depId = btn.dataset.projAddNoteFor;
      const dep = state.projection?.entities?.["projects.deployment"]?.[depId];
      const codeSlug = String(dep?.data?.deployCode || "dep")
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, "-");
      ui.openIntentDialog("projects.addDeploymentNote", {
        alias: `#note-${codeSlug}-${(Object.keys(state.projection?.entities?.["projects.note"] || {}).length + 1)}`,
        projectRef: String(dep?.data?.projectRef || activeProjectId),
        deploymentRef: depId,
        authorAlias: state.alias || "@steward",
        noteKind: "release-note",
        effectiveDate: ui.todayIso(),
      });
    });
  });

  root.querySelectorAll("[data-proj-verify-deploy]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const depId = btn.dataset.projVerifyDeploy;
      if (!depId) return;
      btn.disabled = true;
      try {
        await ui.dispatchIntent("projects.verifyDeployment", {
          deploymentId: depId,
          nextStatus: "verified",
          verificationNote: `Verified by ${state.alias || "@steward"}`,
          effectiveDate: ui.todayIso(),
        });
        ui.toast("Deployment marked verified.", "success");
      } catch (err) {
        ui.toast(err.message, "error");
        btn.disabled = false;
      }
    });
  });

  root.querySelectorAll("[data-proj-ship-feature]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const featId = btn.dataset.projShipFeature;
      if (!featId) return;
      btn.disabled = true;
      try {
        await ui.dispatchIntent("projects.shipFeature", {
          featureId: featId,
          status: "shipped",
          note: `Marked shipped by ${state.alias || "@steward"}`,
          effectiveDate: ui.todayIso(),
        });
        ui.toast("Feature marked shipped.", "success");
      } catch (err) {
        ui.toast(err.message, "error");
        btn.disabled = false;
      }
    });
  });

  root.querySelectorAll("[data-copy-version]").forEach((btn) => {
    btn.addEventListener("click", () => {
      ui.copyTextWithFeedback(btn.dataset.copyVersion || "", btn, "Copied!");
    });
  });

  root.querySelectorAll("[data-proj-inspect-project]").forEach((btn) => {
    btn.addEventListener("click", () => {
      ui.openRecordDrawer("projects.project", btn.dataset.projInspectProject);
    });
  });

  root.querySelectorAll("[data-proj-edit-project]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const pId = btn.dataset.projEditProject;
      const rec = state.projection?.entities?.["projects.project"]?.[pId];
      if (!rec) return;
      ui.openIntentDialog("projects.updateProject", {
        projectId: rec.id,
        ...rec.data,
      });
    });
  });

  root.querySelectorAll("[data-proj-inspect-deploy]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.dataset.projInspectDeploy) {
        ui.openRecordDrawer("projects.deployment", btn.dataset.projInspectDeploy);
      }
    });
  });

  root.querySelectorAll("[data-proj-open-feature]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.dataset.projOpenFeature) {
        ui.openRecordDrawer("projects.feature", btn.dataset.projOpenFeature);
      }
    });
  });

  root.querySelectorAll("[data-proj-open-note]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.dataset.projOpenNote) {
        ui.openRecordDrawer("projects.note", btn.dataset.projOpenNote);
      }
    });
  });

  root.querySelectorAll("[data-proj-open-chat]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const pId = btn.dataset.projOpenChat;
      const pAlias = btn.dataset.projAlias || "#project";
      ui.openChatRoom({
        roomKey: `record:projects.project:${pId}`,
        roomLabel: pAlias,
        scopeKind: "record",
        targetEntityId: "projects.project",
        targetRecordId: pId,
      });
    });
  });

  root.querySelectorAll("[data-proj-open-site]").forEach((btn) => {
    btn.addEventListener("click", () => openOrPublishProjectSite(ui, btn));
  });
}

// ============================================================================
// Development Project Site Surfaces (`projects.portal`, `projects.experience-chooser`, `projects.scope-velocity`)
// Plugs cleanly into `site` via `ui.registerSiteSection(...)` while keeping `site` 100% domain-agnostic.
// ============================================================================

function normalizeProjectSiteAngle(raw) {
  const s = String(raw || "").trim().toLowerCase();
  if (s === "business" || s === "biz" || s === "ops" || s === "commerce") return "business";
  if (s === "dev" || s === "developer" || s === "developers") return "dev";
  if (s === "gradual" || s === "contextual" || s === "journey") return "gradual";
  return "life";
}

function exitProjectSiteVisitorChrome(targetCellId) {
  delete document.documentElement.dataset.siteVisitor;
  try {
    const url = new URL(location.href);
    url.searchParams.delete("mode");
    url.searchParams.delete("angle");
    if (/^\/s\/[a-z0-9][a-z0-9_-]{0,47}/i.test(url.pathname)) {
      url.pathname = "/";
      if (targetCellId) url.searchParams.set("cell", targetCellId);
    }
    history.replaceState(history.state, "", url);
  } catch { /* ignore */ }
}

function enterProjectSiteVisitorChrome(targetCellId) {
  document.documentElement.dataset.siteVisitor = "1";
  try {
    const url = new URL(location.href);
    if (targetCellId) {
      url.pathname = `/s/${encodeURIComponent(targetCellId)}`;
      url.search = "";
    } else {
      url.searchParams.set("mode", "visit");
    }
    history.replaceState(history.state, "", url);
  } catch { /* ignore */ }
}

function setProjectPortalAngle(nextRaw, ui) {
  const next = normalizeProjectSiteAngle(nextRaw);
  uiState.portalAngle = next;
  try {
    localStorage.setItem("sc_proj_site_angle", next);
  } catch { /* ignore */ }
  try {
    const url = new URL(location.href);
    if (next === "life") url.searchParams.delete("angle");
    else url.searchParams.set("angle", next);
    history.replaceState(history.state, "", url);
  } catch { /* ignore */ }
  ui?.renderView?.();
}

function formatRelativeAgo(isoStr, nowMs) {
  if (!isoStr) return "";
  const ms = Date.parse(isoStr);
  if (!Number.isFinite(ms)) return "";
  const diffSec = Math.max(0, Math.floor((nowMs - ms) / 1000));
  if (diffSec < 90) return "just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 48) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

function deriveProjectScopeAndVelocity(state) {
  const nowMs = Date.now();
  const dayMs = 86_400_000;
  const catalog = Array.isArray(state.catalog) ? state.catalog : [];
  const packs = Array.isArray(state.packs) ? state.packs : [];
  const installedIds = new Set(state.installedAppIds || (state.schema?.apps || []).map((a) => a.id));

  const catalogApps = catalog.length || (state.schema?.apps || []).length;
  const appPacks = packs.length;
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
  const spaceFacts = events.length;
  let facts24h = 0;
  let facts7d = 0;
  for (const ev of events) {
    const t = Date.parse(ev.createdAt || "");
    if (!Number.isFinite(t)) continue;
    if (nowMs - t <= dayMs) facts24h += 1;
    if (nowMs - t <= 7 * dayMs) facts7d += 1;
  }

  const projEntities = state.projection?.entities || {};
  const primaryProject = getActiveProject(state);
  const allDeployments = sortDeploymentsDesc(
    Object.values(projEntities["projects.deployment"] || {}).filter((d) => {
      if (d.data?.archived === true) return false;
      return !primaryProject || String(d.data?.projectRef || "") === primaryProject.id;
    }),
  );

  const totalDeploys = allDeployments.length;
  let deploys24h = 0;
  let deploys7d = 0;
  let verifiedDeploys = 0;
  let rollbackCount = 0;
  let earliestMs = Infinity;
  let latestMs = 0;

  for (const dep of allDeployments) {
    const st = String(dep.data?.status || "");
    if (st === "verified" || st === "live") verifiedDeploys += 1;
    if (st === "rolled-back") rollbackCount += 1;
    const ts = Date.parse(String(dep.data?.deployedAtIso || dep.createdAt || ""));
    if (Number.isFinite(ts)) {
      if (ts < earliestMs) earliestMs = ts;
      if (ts > latestMs) latestMs = ts;
      if (nowMs - ts <= dayMs) deploys24h += 1;
      if (nowMs - ts <= 7 * dayMs) deploys7d += 1;
    }
  }

  const spanDays =
    totalDeploys > 0 && Number.isFinite(earliestMs) && latestMs >= earliestMs
      ? Math.max(1, (Math.max(nowMs, latestMs) - earliestMs) / dayMs)
      : 1;
  const deploysPerDay = totalDeploys > 0 ? (totalDeploys / spanDays).toFixed(1) : "0.0";
  const latestDeploy = allDeployments[0] || null;
  const latestDeployCode = String(latestDeploy?.data?.deployCode || "");
  const latestReleaseTag = String(latestDeploy?.data?.releaseTag || "");
  const latestVersionShort = String(latestDeploy?.data?.versionId || "").slice(0, 8);
  const latestAgo = latestDeploy
    ? formatRelativeAgo(String(latestDeploy.data?.deployedAtIso || latestDeploy.createdAt || ""), nowMs)
    : "";

  const allFeatures = Object.values(projEntities["projects.feature"] || {}).filter((f) => {
    if (f.data?.archived === true) return false;
    return !primaryProject || String(f.data?.projectRef || "") === primaryProject.id;
  });
  const totalFeatures = allFeatures.length;
  const shippedFeatures = allFeatures.filter((f) => {
    const st = String(f.data?.status || "");
    return st === "shipped" || st === "verified";
  }).length;
  const featurePct = totalFeatures > 0 ? Math.round((shippedFeatures / totalFeatures) * 100) : 0;

  return {
    catalog,
    packs,
    installedIds,
    catalogApps,
    appPacks,
    catalogCategories: categories.size || 6,
    catalogEntities,
    catalogTraits,
    catalogIntents,
    catalogRegisters,
    installedApps: installedIds.size,
    spaceFacts,
    facts24h,
    facts7d,
    headHashShort: state.chain?.headHash ? String(state.chain.headHash).slice(0, 12) : "genesis",
    primaryProject,
    projectAlias: String(primaryProject?.data?.alias || `#${state.cellId || "project"}`),
    projectSummary: String(primaryProject?.data?.summary || ""),
    projectVersion: String(primaryProject?.data?.currentVersion || latestReleaseTag || ""),
    allDeployments,
    totalDeploys,
    verifiedDeploys,
    rollbackCount,
    deploys24h,
    deploys7d,
    deploysPerDay,
    latestDeployCode,
    latestReleaseTag,
    latestVersionShort,
    latestAgo,
    totalFeatures,
    shippedFeatures,
    featurePct,
  };
}

function resolveAppsWithDeps(selectedIds, catalog) {
  const byId = new Map((catalog || []).map((a) => [a.id, a]));
  const resolved = new Set();
  const visit = (id) => {
    if (!id || resolved.has(id) || !byId.has(id)) return;
    const entry = byId.get(id);
    for (const dep of entry.dependencies || []) visit(dep);
    resolved.add(id);
  };
  for (const id of selectedIds || []) visit(id);
  return resolved;
}

const PORTAL_PACK_META = {
  social: {
    icon: "♥",
    accent: "#e11d48",
    shellLabel: "Social Shell",
    tagline: "Social-first feed, circle stories, gatherings, household profiles & local barter.",
  },
  family: {
    icon: "🏡",
    accent: "#d97706",
    shellLabel: "Family Hearth",
    tagline: "Households, kinship roles, care hours, shared calendars & trusted circles.",
  },
  friends: {
    icon: "🟣",
    accent: "#7c3aed",
    shellLabel: "Crew Hub",
    tagline: "Friend crews, shared projects, live chats & DMs, 1-click invites, tabs & gear loans.",
  },
  tribal: {
    icon: "🏛",
    accent: "#15803d",
    shellLabel: "Civic Assembly",
    tagline: "Council proposals, 1-click quorum ballots, clans & shared commons pools.",
  },
  tour: {
    icon: "🌿",
    accent: "#2d5a27",
    shellLabel: "Tour & Map Shell",
    hasSitePreview: true,
    tagline: "Regional tour legs, stops, multi-mode sessions, off-grid stays, interactive map & /s/ site.",
  },
  "family-barter": {
    icon: "🧺",
    accent: "#0d9488",
    shellLabel: "Barter Board",
    tagline: "Neighborhood offers, wants, household exchanges & direct local swaps.",
  },
  site: {
    icon: "🌐",
    accent: "#0284c7",
    shellLabel: "Website & Storefront",
    hasSitePreview: true,
    tagline: "Multi-page Living Website Views at /s/<space> backed by live stock, trade & direct intents.",
  },
  trade: {
    icon: "⚖",
    accent: "#0891b2",
    shellLabel: "Marketplace",
    tagline: "Two-sided storefront for offers, wants, bilateral swaps & zero-sum mutual-credit clearing.",
  },
  business: {
    icon: "⚡",
    accent: "#2563eb",
    shellLabel: "Operations Cockpit",
    tagline: "Operating units, purchase/sales orders, inventory, invoicing, expenses & cashflow ledgers.",
  },
  demo: {
    icon: "✦",
    accent: "#4f46e5",
    shellLabel: "Workspace Suite",
    tagline: "Tasks, live chat, keystroke notes, directory handles, weighted-average stock & invoices.",
  },
  projects: {
    icon: "⌘",
    accent: "#4338ca",
    shellLabel: "Projects Cockpit",
    tagline: "Software builds, edge deployment logs, 5-phase feature roadmaps & linked release notes.",
  },
  devices: {
    icon: "🔐",
    accent: "#0f766e",
    shellLabel: "Device Manager",
    tagline: "Multi-device @handle ECDSA keys, pending-to-trusted pairing approvals & session revocation.",
  },
};

const PORTAL_LIFE_GOALS = [
  {
    id: "friends-crews",
    icon: "🟣",
    title: "Friends & Crews",
    cardIds: ["friends", "social"],
  },
  {
    id: "family-household",
    icon: "🏡",
    title: "Family & Household",
    cardIds: ["family", "family-barter"],
  },
  {
    id: "community-tours",
    icon: "🌿",
    title: "Community & Tours",
    cardIds: ["tribal", "tour"],
  },
  {
    id: "quiet-blank",
    icon: "○",
    title: "Quiet / Blank",
    cardIds: ["minimal", "blank"],
  },
];

const PORTAL_BUSINESS_GOALS = [
  {
    id: "storefront-bookings",
    icon: "🌐",
    title: "Storefront & Bookings",
    cardIds: ["site-biz", "tour-biz"],
  },
  {
    id: "ops-billing",
    icon: "⚡",
    title: "Operations & Billing",
    cardIds: ["business", "demo"],
  },
  {
    id: "b2b-trade",
    icon: "⚖",
    title: "B2B & Co-op Trade",
    cardIds: ["b2b-network", "trade"],
  },
  {
    id: "keys-clients",
    icon: "🔐",
    title: "Staff Keys & Client Rooms",
    cardIds: ["devices", "client-room"],
  },
];

const PORTAL_PLAIN_CARDS = {
  friends: {
    title: "Friends & Shared Projects",
    plainDesc: "Trips, crew projects, group chats, split tabs, and gear loans — 1-click link invite.",
    readyNow: ["Live Chat & DMs", "Shared Projects", "Split Tabs", "1-Click Invite"],
  },
  family: {
    title: "Family Circle & Household",
    plainDesc: "Household schedules, trusted directory, care coordination, and private updates.",
    readyNow: ["Household Directory", "Shared Schedule", "Stories", "Local Swaps"],
  },
  social: {
    title: "Private Circle Feed",
    plainDesc: "Calm feed, stories, gatherings, and neighborhood swaps — zero ads or algorithms.",
    readyNow: ["Circle Feed", "Gatherings", "Live Chat", "Local Swaps"],
  },
  tribal: {
    title: "Community Commons & Votes",
    plainDesc: "Shared resource pools and clear group proposals with transparent quorum tallies.",
    readyNow: ["1-Click Proposals", "Shared Pools", "Group Chat", "Shared Notes"],
  },
  tour: {
    title: "Tours, Gatherings & Stays",
    plainDesc: "Regional stops, sessions, stays, route map, and a live public /s/ event site.",
    readyNow: ["Route Map", "Sessions & Stays", "Live /s/ Site", "Group Chat"],
  },
  "family-barter": {
    title: "Neighborhood Offers & Swaps",
    plainDesc: "Post skills, produce, or gear to lend and swap directly with neighbors.",
    readyNow: ["Offers & Wants", "Direct Swaps", "Circle Chat", "Schedule"],
  },
  site: {
    title: "Living Website & Storefront",
    plainDesc: "Public /s/ website and back-office in one space — update stock or notes once.",
    readyNow: ["Public /s/ Site", "Catalog & Stock", "Direct Orders", "Live Articles"],
  },
  "site-biz": {
    packId: "site",
    title: "Living Storefront & Website",
    plainDesc: "Run your public /s/ website and back-office in one Space — update stock, prices, or articles once with zero separate CMS.",
    readyNow: ["Public /s/ Site", "Live Stock & Pricing", "Direct Customer Orders", "Zero Separate CMS"],
  },
  "tour-biz": {
    packId: "tour",
    title: "Bookings, Tours & Venues",
    plainDesc: "Manage itineraries, sessions, capacity, and stays with an instant public /s/ booking site and interactive route map.",
    readyNow: ["Public /s/ Booking Site", "Sessions & Capacity", "Interactive Route Map", "Team Chat"],
  },
  trade: {
    title: "Co-op Market & Mutual Credit",
    plainDesc: "Two-sided commercial and cooperative market for goods, services, and trade credit with automatic clearing.",
    readyNow: ["Offers & Wants", "Order Matching", "Mutual-Credit Clearing", "Audit Ledger"],
  },
  business: {
    title: "Orders, Inventory & Cashflow",
    plainDesc: "Operating units, purchase & sales orders, weighted-average stock, invoices, expenses, and cashflow ledgers.",
    readyNow: ["Sales & Purchase Orders", "Real-Time Stock", "Invoices & Expenses", "Cashflow Ledger"],
  },
  demo: {
    title: "Studio Tasks, Docs & Billing",
    plainDesc: "Client projects, team tasks, live chat, keystroke-synced specs, stock, and invoicing in one fast daily workspace.",
    readyNow: ["Tasks & Schedule", "Live Chat", "Keystroke Docs", "Client Invoices"],
  },
  devices: {
    title: "Staff & Multi-Device Keys",
    plainDesc: "Hardware-backed @handle ECDSA device keys, pending-to-trusted staff approvals, and instant session revocation.",
    readyNow: ["ECDSA Hardware Keys", "Staff Approvals", "1-Click Revocation", "Audit Trail"],
  },
};

const PORTAL_GRADUAL_PATHS = {
  life: [
    {
      stage: 1,
      shortLabel: "Quiet Start",
      title: "Start with just a handle, live chat & shared notes",
      narrative:
        "Open a calm everyday space in two seconds across phone and laptop. Start completely empty or with just Live Chat and keystroke-synced Shared Notes — zero setup, ads, or algorithms.",
      activeNow: ["Your @handle", "Live Chat", "Keystroke Notes"],
      dormantUntilNeeded: ["Schedules & Tabs", "Neighborhood Swaps", "Public /s/ Event Site", "Device Key Pairing"],
      primaryLabel: "Try Stage 1 Minimal →",
      customApps: ["core", "chat", "collab"],
      secondaryBlank: true,
    },
    {
      stage: 2,
      shortLabel: "Circle & Rhythm",
      title: "Add shared schedules, crew tabs, swaps, or community votes",
      narrative:
        "Turn on only what your circle needs — trip planning, household calendars, neighborhood barter, or transparent community proposals attach straight onto your existing @handles.",
      activeNow: ["Chat & Notes", "Crew Projects & Tabs", "Household Schedule / Votes", "Tailored Circle Shell"],
      dormantUntilNeeded: ["Public /s/ Event Site", "Multi-Device Key Pairing"],
      primaryLabel: "Try Friends Crew →",
      packId: "friends",
      altPackId: "family",
      altLabel: "Try Family Hearth →",
    },
    {
      stage: 3,
      shortLabel: "Live /s/ Event Site",
      title: "Share a public gathering, tour, or club site — zero website builder",
      narrative:
        "Publish selected notes, route maps, or gathering sessions at /s/your-space while keeping private conversations inside your circle.",
      activeNow: ["Private Circle Space", "Public /s/ Event Site", "Route Map & Sessions", "Live Updates"],
      dormantUntilNeeded: ["Multi-Device Key Pairing", "Cross-Space Envelopes"],
      primaryLabel: "Try Tour & Event Space →",
      packId: "tour",
      openAsSiteToo: true,
    },
    {
      stage: 4,
      shortLabel: "Keys & Sovereignty",
      title: "Pair phone & laptop keys, swap across circles & export anytime",
      narrative:
        "Approve trusted devices with hardware-backed ECDSA keys, exchange offers with neighboring community spaces, and download a portable SHA-256 verified backup anytime.",
      activeNow: ["Multi-Device Key Pairing", "Cross-Circle Swaps", "Scoped Guest Links", "1-Click Portable Export"],
      dormantUntilNeeded: [],
      primaryLabel: "Try Device Key Manager →",
      packId: "devices",
      switchPathTarget: "business",
      switchPathLabel: "See Business Path →",
    },
  ],
  business: [
    {
      stage: 1,
      shortLabel: "Team Room",
      title: "Start with a fast team or client room — chat & keystroke specs",
      narrative:
        "Spin up a focused studio or deal room in two seconds with live chat and collaborative notes before adding any back-office ERP complexity.",
      activeNow: ["Team @handles", "Live Chat & Decisions", "Keystroke-Synced Docs"],
      dormantUntilNeeded: ["Orders, Stock & Invoices", "Public /s/ Storefront", "B2B Partner Envelopes", "Staff Key Approvals"],
      primaryLabel: "Try Stage 1 Team Room →",
      customApps: ["core", "chat", "collab"],
      secondaryBlank: true,
    },
    {
      stage: 2,
      shortLabel: "Ops & Billing",
      title: "Attach orders, weighted-average stock, invoices & cashflow ledgers",
      narrative:
        "Add purchase & sales orders, real-time inventory, tasks, expenses, and deterministic financial registers directly onto your existing team handles and notes.",
      activeNow: ["Team Chat & Docs", "Sales & Purchase Orders", "Real-Time Stock", "Invoices & Cashflow Ledgers"],
      dormantUntilNeeded: ["Public /s/ Storefront", "B2B Partner Envelopes"],
      primaryLabel: "Try Business Operations →",
      packId: "business",
      altPackId: "demo",
      altLabel: "Try Studio Workspace →",
    },
    {
      stage: 3,
      shortLabel: "Live /s/ Storefront",
      title: "Run your public /s/ storefront & bookings from the same Space",
      narrative:
        "Project live catalog stock, pricing, bookings, and articles at /s/your-business — customer orders write straight into your ledger with zero separate CMS.",
      activeNow: ["Back-Office Operations", "Public /s/ Storefront", "Live Stock & Pricing", "Direct Customer Orders"],
      dormantUntilNeeded: ["B2B Partner Envelopes", "Staff Key Approvals & Scoped AI"],
      primaryLabel: "Try Storefront Space →",
      packId: "site",
      openAsSiteToo: true,
    },
    {
      stage: 4,
      shortLabel: "B2B, Keys & AI",
      title: "Trade across partner Spaces, approve staff keys & scope AI agents",
      narrative:
        "Exchange signed two-sided B2B orders and invoices with vendor/client Spaces, approve staff ECDSA device keys, and mint scoped capability tokens for external apps or AI agents.",
      activeNow: ["Two-Sided B2B Envelopes", "Staff ECDSA Key Approvals", "Scoped Vendor & AI Grants", "1:1 MCP Tools & Audit Export"],
      dormantUntilNeeded: [],
      primaryLabel: "Try Staff Key Manager →",
      packId: "devices",
      switchToDevLabel: "Open Developer Workbench →",
    },
  ],
};

function formatProjectSpecInlineMd(esc, rawLine) {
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

function renderProjectSpecMarkdown(ui, rawText) {
  const esc = ui.escapeHtml;
  const lines = String(rawText ?? "").split(/\r?\n/);
  const blocks = [];
  let i = 0;
  while (i < lines.length) {
    const trimmed = lines[i].trim();
    if (!trimmed) { i += 1; continue; }
    if (trimmed.startsWith("```")) {
      const codeLines = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(esc(lines[i]));
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push(`<pre class="proj-code-pre"><code>${codeLines.join("\n")}</code></pre>`);
      continue;
    }
    if (/^---+$|^\*\*\*+$/.test(trimmed)) { blocks.push("<hr style=\"border:0;border-block-start:1px solid var(--site-border,var(--border));margin:0.35rem 0\" />"); i += 1; continue; }
    const hMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (hMatch) {
      blocks.push(`<h${hMatch[1].length}>${formatProjectSpecInlineMd(esc, hMatch[2])}</h${hMatch[1].length}>`);
      i += 1;
      continue;
    }
    if (trimmed.startsWith("|") && i + 1 < lines.length && /^\|\s*[: -]+/.test(lines[i + 1].trim()) && lines[i + 1].includes("-")) {
      const parseCells = (rowStr) => rowStr.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => formatProjectSpecInlineMd(esc, c.trim()));
      const headers = parseCells(trimmed);
      i += 2;
      const bodyRows = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) { bodyRows.push(parseCells(lines[i])); i += 1; }
      blocks.push(`<div class="table-wrapper" tabindex="0" role="region" aria-label="Specification table"><table><thead><tr>${headers.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${bodyRows.map((r) => `<tr>${r.map((c, idx) => (idx === 0 ? `<th scope="row">${c}</th>` : `<td data-label="${esc((headers[idx] || "").replace(/<[^>]*>/g, ""))}">${c}</td>`)).join("")}</tr>`).join("")}</tbody></table></div>`);
      continue;
    }
    if (trimmed.startsWith(">")) {
      const qLines = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) { qLines.push(formatProjectSpecInlineMd(esc, lines[i].trim().replace(/^>\s?/, ""))); i += 1; }
      blocks.push(`<blockquote>${qLines.join("<br />")}</blockquote>`);
      continue;
    }
    if (/^[-*]\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) { items.push(`<li>${formatProjectSpecInlineMd(esc, lines[i].trim().replace(/^[-*]\s+/, ""))}</li>`); i += 1; }
      blocks.push(`<ul>${items.join("")}</ul>`);
      continue;
    }
    if (/^\d+\.\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) { items.push(`<li>${formatProjectSpecInlineMd(esc, lines[i].trim().replace(/^\d+\.\s+/, ""))}</li>`); i += 1; }
      blocks.push(`<ol>${items.join("")}</ol>`);
      continue;
    }
    const pLines = [];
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
      pLines.push(formatProjectSpecInlineMd(esc, lines[i].trim()));
      i += 1;
    }
    if (pLines.length > 0) blocks.push(`<p>${pLines.join(" ")}</p>`);
  }
  return blocks.join("\n");
}

function findProjectSpecificationNote(state, subpages) {
  const notes = Object.values(state.projection?.entities?.["collab.note"] || {}).filter(
    (n) => n.data?.archived !== true && n.data?.siteVisibility !== "hidden",
  );
  if (notes.length === 0) return null;
  const sections = Object.values(state.projection?.entities?.["site.section"] || {}).filter(
    (s) => s.data?.archived !== true && String(s.data?.sectionKind || "") === "note-article",
  );
  for (const sec of sections) {
    const ref = String(sec.data?.sourceNoteRef || "").trim().toLowerCase();
    if (!ref || ref === "auto") continue;
    const hit = notes.find((n) => n.id === ref || String(n.data?.alias || "").toLowerCase() === ref);
    if (hit) {
      const linkedPage = subpages.find((p) => p.id === String(sec.data?.pageRef || ""));
      return { note: hit, pageSlug: String(linkedPage?.data?.slug || ""), label: String(linkedPage?.data?.headline || "Protocol Spec") };
    }
  }
  const guide = notes.find((n) => String(n.data?.tag || "") === "guide");
  if (guide) return { note: guide, pageSlug: "", label: "Specification" };
  return null;
}

function renderPortalAngleSwitcherHtml(angle) {
  return `
    <div class="proj-angle-pill-group" role="group" aria-label="Choose your perspective">
      <button type="button" class="proj-angle-pill-btn" data-proj-angle="life" aria-pressed="${angle === "life" ? "true" : "false"}">For Life</button>
      <button type="button" class="proj-angle-pill-btn" data-proj-angle="business" aria-pressed="${angle === "business" ? "true" : "false"}">For Business</button>
      <button type="button" class="proj-angle-pill-btn" data-proj-angle="dev" aria-pressed="${angle === "dev" ? "true" : "false"}">For Developers</button>
      <button type="button" class="proj-angle-pill-btn" data-proj-angle="gradual" aria-pressed="${angle === "gradual" ? "true" : "false"}">Gradual</button>
    </div>`;
}

function getPublishedProjectSubpages(state) {
  return Object.values(state.projection?.entities?.["site.page"] || {})
    .filter((p) => p.data?.archived !== true && p.data?.status !== "draft" && String(p.data?.slug || "home").toLowerCase() !== "home")
    .sort((a, b) => Number(a.data?.navOrder ?? 10) - Number(b.data?.navOrder ?? 10));
}

function renderProjectScopeAndVelocityHtml(ui, state, sec, opts = {}) {
  const esc = ui.escapeHtml;
  const m = deriveProjectScopeAndVelocity(state);
  const curSlug = String(state.cellId || "space");
  const compact = Boolean(opts.compact || String(sec?.data?.layoutStyle || "") === "cards");
  const subpages = getPublishedProjectSubpages(state);
  const roadmapPage = subpages.find((p) => /roadmap|feature/i.test(`${p.data?.slug || ""} ${p.data?.headline || ""}`));

  if (compact) {
    return `
      <div class="proj-pulse-banner" data-live-scope-banner="1">
        <div style="display:flex;flex-wrap:wrap;align-items:center;gap:0.45rem 0.72rem">
          <span class="badge badge-ok">Live Runtime Telemetry</span>
          <span><strong>${esc(String(m.catalogApps))}</strong> apps · <strong>${esc(String(m.appPacks))}</strong> starter packs</span>
          <span>·</span>
          <span><strong>${esc(String(m.catalogEntities))}</strong> entities · <strong>${esc(String(m.catalogTraits))}</strong> traits · <strong>${esc(String(m.catalogRegisters))}</strong> registers · <strong>${esc(String(m.catalogIntents))}</strong> intents/MCP tools</span>
          ${
            m.totalDeploys > 0
              ? `<span>·</span><span><strong>${esc(String(m.totalDeploys))}</strong> edge releases (${esc(String(m.deploys24h))} in 24h · ~${esc(m.deploysPerDay)}/day · ${esc(String(m.rollbackCount))} rollbacks)</span>`
              : ""
          }
          ${
            m.totalFeatures > 0
              ? `<span>·</span><span><strong>${esc(String(m.shippedFeatures))}/${esc(String(m.totalFeatures))}</strong> roadmap capabilities live</span>`
              : ""
          }
        </div>
        <span class="mono" style="font-size:0.75rem;color:var(--site-muted,var(--muted))">${esc(String(m.spaceFacts))} chained facts · head ${esc(m.headHashShort)}</span>
      </div>`;
  }

  const recentDeploys = m.allDeployments.slice(0, 6);

  return `
    <div class="proj-pulse-wrap" data-live-scope-velocity="1">
      <div>
        <div class="proj-exp-eyebrow">${esc(sec?.data?.eyebrow || "LIVE RUNTIME SCOPE & DELIVERY VELOCITY")}</div>
        <h2 style="margin:0.2rem 0 0;font-size:clamp(1.22rem,2.1vw,1.58rem)">${esc(sec?.data?.heading || "Unbounded Protocol Catalog & Live Shipping Cadence")}</h2>
        <p style="margin:0.25rem 0 0;color:var(--site-muted,var(--muted));font-size:0.89rem;max-inline-size:72ch">
          Every figure below is computed live from the running <code>AppRegistry</code> and <code>@${esc(curSlug)}</code>'s SHA-256 Fact Log — zero hardcoded counts, updating automatically as new apps, schemas, and edge builds ship.
        </p>
      </div>

      <div class="proj-pulse-grid">
        <div class="proj-pulse-stat">
          <span class="proj-exp-eyebrow">OPEN APP CATALOG</span>
          <div class="proj-pulse-val">${esc(String(m.catalogApps))} Apps · ${esc(String(m.appPacks))} Packs</div>
          <div class="proj-pulse-sub">Unbounded registry (${esc(String(m.installedApps))} installed in @${esc(curSlug)}) · spaces start at 0</div>
        </div>

        <div class="proj-pulse-stat">
          <span class="proj-exp-eyebrow">COMPOSABLE ONTOLOGY</span>
          <div class="proj-pulse-val">${esc(String(m.catalogEntities))} Entities · ${esc(String(m.catalogRegisters))} Ledgers</div>
          <div class="proj-pulse-sub">${esc(String(m.catalogTraits))} composable Traits · ${esc(String(m.catalogIntents))} validated Intents &amp; 1:1 MCP tools</div>
        </div>

        ${
          m.totalDeploys > 0
            ? `<div class="proj-pulse-stat">
                 <span class="proj-exp-eyebrow">SHIPPING VELOCITY</span>
                 <div class="proj-pulse-val">${esc(String(m.totalDeploys))} Edge Releases</div>
                 <div class="proj-pulse-sub"><strong>${esc(String(m.deploys24h))}</strong> in last 24h · <strong>${esc(String(m.deploys7d))}</strong> in 7d (~${esc(m.deploysPerDay)}/day) · ${esc(String(m.rollbackCount))} rollbacks${m.latestDeployCode ? ` · ${esc(m.latestDeployCode)}${m.latestAgo ? ` (${esc(m.latestAgo)})` : ""}` : ""}</div>
               </div>`
            : `<div class="proj-pulse-stat">
                 <span class="proj-exp-eyebrow">FACT LOG VELOCITY</span>
                 <div class="proj-pulse-val">${esc(String(m.spaceFacts))} Chained Facts</div>
                 <div class="proj-pulse-sub">+${esc(String(m.facts24h))} in last 24h · +${esc(String(m.facts7d))} in 7d · head <code>${esc(m.headHashShort)}</code></div>
               </div>`
        }

        ${
          m.totalFeatures > 0
            ? `<div class="proj-pulse-stat">
                 <span class="proj-exp-eyebrow">CAPABILITY VELOCITY</span>
                 <div class="proj-pulse-val">${esc(String(m.shippedFeatures))} / ${esc(String(m.totalFeatures))} Live (${esc(String(m.featurePct))}%)</div>
                 <div class="proj-pulse-sub">${esc(String(m.spaceFacts))} chained facts (+${esc(String(m.facts24h))} in 24h)${roadmapPage ? ` · <button type="button" class="link-btn" style="font-size:0.8rem" data-shell-tab="page:${esc(String(roadmapPage.data?.slug || "roadmap"))}">Inspect Roadmap →</button>` : ""}</div>
               </div>`
            : ""
        }
      </div>

      ${
        m.catalog.length > 0
          ? `<div class="proj-exp-card" style="border-inline-start-width:1px;padding:0.95rem 1.1rem">
               <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0.5rem">
                 <span style="font-size:0.78rem;font-weight:750;color:var(--site-muted,var(--muted))">LIVE REGISTERED APPS (${esc(String(m.catalog.length))} — highlight indicates active in @${esc(curSlug)})</span>
                 <span class="mono" style="font-size:0.74rem;color:var(--site-muted,var(--muted))">Any internal or external app composes via Traits &amp; Intents</span>
               </div>
               <div class="proj-app-pills">
                 ${m.catalog
                   .map(
                     (a) =>
                       `<span class="proj-app-pill${m.installedIds.has(a.id) ? " is-installed" : ""}" title="${esc(a.description || a.id)}">${esc(a.label)} <span class="mono" style="opacity:0.68;font-size:0.7rem">v${esc(a.version)}</span></span>`,
                   )
                   .join("")}
               </div>
             </div>`
          : ""
      }

      ${
        opts.includeRecentDeploys && recentDeploys.length > 0
          ? `<div style="display:flex;flex-direction:column;gap:0.75rem">
               <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0.5rem">
                 <strong style="font-size:0.95rem">Latest Verified Edge Releases (${esc(m.projectAlias)})</strong>
                 <button type="button" class="btn btn-secondary btn-sm" data-proj-enter-cockpit="deployments">Open Full Deployment Cockpit →</button>
               </div>
               <div class="proj-exp-grid">
                 ${recentDeploys
                   .map((d) => {
                     const code = String(d.data?.deployCode || d.id);
                     const ver = String(d.data?.versionId || "");
                     const st = String(d.data?.status || "verified");
                     return `
                       <article class="proj-exp-card" style="--exp-accent:#059669">
                         <div style="display:flex;flex-direction:column;gap:0.45rem">
                           <div class="proj-exp-card-top">
                             <span class="mono" style="font-weight:850;font-size:0.88rem">${esc(code)}</span>
                             <div style="display:flex;gap:0.3rem;align-items:center">
                               ${d.data?.releaseTag ? `<span class="badge mono">${esc(String(d.data.releaseTag))}</span>` : ""}
                               <span class="${statusBadgeClass(st)}">${esc(st)}</span>
                             </div>
                           </div>
                           <h3 style="font-size:0.94rem">${esc(String(d.data?.headline || code))}</h3>
                           ${d.data?.releaseNotes ? `<p style="font-size:0.8rem">${esc(String(d.data.releaseNotes).slice(0, 180))}</p>` : ""}
                         </div>
                         <div class="proj-exp-foot">
                           <span class="mono" style="font-size:0.72rem;color:var(--site-muted,var(--muted))">${esc(formatShortTimestamp(d.data?.deployedAtIso || d.createdAt))}</span>
                           ${ver ? `<button type="button" class="proj-version-copy" data-copy-version="${esc(ver)}">${esc(ver.slice(0, 8))} ⧉</button>` : ""}
                         </div>
                       </article>`;
                   })
                   .join("")}
               </div>
             </div>`
          : ""
      }
    </div>`;
}

function renderProjectExperienceChooserHtml(ui, state, _sec, opts = {}) {
  const esc = ui.escapeHtml;
  const m = deriveProjectScopeAndVelocity(state);
  const packs = m.packs;
  const catalog = m.catalog;
  const catalogById = new Map(catalog.map((a) => [a.id, a]));
  const angle = normalizeProjectSiteAngle(uiState.portalAngle);
  const curSlug = String(state.cellId || "demo");
  const savedSpaces = Array.isArray(state.workspaces) ? state.workspaces : ["demo"];
  const showInlineAngleBar = !opts.hideHeaderAngleBar;
  const subpages = getPublishedProjectSubpages(state);

  const targetBarHtml = `
    <div class="proj-exp-target-bar">
      <label class="proj-exp-slug-wrap" title="Optional handle for your new Space">
        <span class="mono" style="color:var(--site-muted,var(--muted));font-weight:700">@</span>
        <input type="text" data-proj-exp-slug value="${esc(uiState.portalSlug)}" placeholder="space-handle (optional)" aria-label="Optional handle for new Space" />
      </label>
      <label style="display:inline-flex;align-items:center;gap:0.34rem;font-size:0.79rem;font-weight:650;cursor:pointer">
        <input type="checkbox" data-proj-exp-seed ${uiState.portalSeedSample ? "checked" : ""} />
        <span>${angle === "dev" ? "Seed data" : "Sample data"}</span>
      </label>
    </div>`;

  // Shared card builder for Life & Business perspectives
  const buildPortalOutcomeCard = (cardId) => {
    if (cardId === "minimal") {
      const busy = uiState.portalLaunching === "minimal";
      return `
        <article class="proj-exp-card" style="--exp-accent:#0f766e" data-exp-card="minimal">
          <div style="display:flex;flex-direction:column;gap:0.45rem">
            <div class="proj-exp-card-top">
              <div style="display:flex;align-items:center;gap:0.45rem">
                <span class="proj-exp-icon" aria-hidden="true">✎</span>
                <h3>Minimal Chat &amp; Notes</h3>
              </div>
              <span class="proj-exp-shell-tag">Calm Starter</span>
            </div>
            <p>Real-time chat and keystroke-synced shared notes across phone and laptop.</p>
            <div class="proj-exp-chip-row">
              <span class="proj-exp-mod-chip">Live Chat</span>
              <span class="proj-exp-mod-chip">Keystroke Notes</span>
              <span class="proj-exp-mod-chip">1-Click Link</span>
            </div>
          </div>
          <div class="proj-exp-foot" style="justify-content:flex-end">
            <button type="button" class="proj-exp-launch-btn" data-proj-launch-apps="core,chat,collab" data-proj-launch-key="minimal" ${busy ? "disabled" : ""}>${busy ? "Opening…" : "Open Space →"}</button>
          </div>
        </article>`;
    }
    if (cardId === "blank") {
      const busy = uiState.portalLaunching === "blank";
      return `
        <article class="proj-exp-card" style="--exp-accent:#475569" data-exp-card="blank">
          <div style="display:flex;flex-direction:column;gap:0.45rem">
            <div class="proj-exp-card-top">
              <div style="display:flex;align-items:center;gap:0.45rem">
                <span class="proj-exp-icon" aria-hidden="true">○</span>
                <h3>Blank Space</h3>
              </div>
              <span class="proj-exp-shell-tag">0 Apps</span>
            </div>
            <p>Start completely empty and add tools one by one only when you need them.</p>
            <div class="proj-exp-chip-row">
              <span class="proj-exp-mod-chip">Zero Clutter</span>
              <span class="proj-exp-mod-chip">Add Tools Anytime</span>
            </div>
          </div>
          <div class="proj-exp-foot">
            <button type="button" class="btn btn-secondary btn-sm" data-proj-enter-space="demo" data-proj-enter-shell="" data-proj-enter-tab="">Try @demo</button>
            <button type="button" class="proj-exp-launch-btn" data-proj-launch-blank="1" ${busy ? "disabled" : ""}>${busy ? "Opening…" : "Start Blank →"}</button>
          </div>
        </article>`;
    }
    if (cardId === "b2b-network") {
      const busy = uiState.portalLaunching === "b2b-network";
      return `
        <article class="proj-exp-card" style="--exp-accent:#1d4ed8" data-exp-card="b2b-network">
          <div style="display:flex;flex-direction:column;gap:0.45rem">
            <div class="proj-exp-card-top">
              <div style="display:flex;align-items:center;gap:0.45rem">
                <span class="proj-exp-icon" aria-hidden="true">⇄</span>
                <h3>B2B Cross-Space Orders &amp; Billing</h3>
              </div>
              <span class="proj-exp-shell-tag">Partner Network</span>
            </div>
            <p>Exchange signed two-sided purchase orders, stock updates, and invoices directly across partner Spaces — plus your own /s/ site.</p>
            <div class="proj-exp-chip-row">
              <span class="proj-exp-mod-chip">Two-Sided Envelopes</span>
              <span class="proj-exp-mod-chip">Orders &amp; Invoices</span>
              <span class="proj-exp-mod-chip">Scoped Partner Grants</span>
              <span class="proj-exp-mod-chip">Public /s/ Site</span>
            </div>
          </div>
          <div class="proj-exp-foot" style="justify-content:flex-end">
            <button type="button" class="proj-exp-launch-btn" data-proj-launch-apps="core,activity,chat,collab,inventory,invoicing,business,site" data-proj-launch-key="b2b-network" data-proj-preferred-shell="operations" ${busy ? "disabled" : ""}>${busy ? "Opening…" : "Open B2B Space →"}</button>
          </div>
        </article>`;
    }
    if (cardId === "client-room") {
      const busy = uiState.portalLaunching === "client-room";
      return `
        <article class="proj-exp-card" style="--exp-accent:#4f46e5" data-exp-card="client-room">
          <div style="display:flex;flex-direction:column;gap:0.45rem">
            <div class="proj-exp-card-top">
              <div style="display:flex;align-items:center;gap:0.45rem">
                <span class="proj-exp-icon" aria-hidden="true">✦</span>
                <h3>Private Client &amp; Deal Room</h3>
              </div>
              <span class="proj-exp-shell-tag">Client Room</span>
            </div>
            <p>Spin up an isolated Space for a client project or vendor deal — live chat, keystroke-synced specs, milestones, and client billing.</p>
            <div class="proj-exp-chip-row">
              <span class="proj-exp-mod-chip">Isolated Deal Space</span>
              <span class="proj-exp-mod-chip">Keystroke Specs</span>
              <span class="proj-exp-mod-chip">Scoped Client Links</span>
              <span class="proj-exp-mod-chip">Invoices</span>
            </div>
          </div>
          <div class="proj-exp-foot" style="justify-content:flex-end">
            <button type="button" class="proj-exp-launch-btn" data-proj-launch-apps="core,activity,chat,collab,invoicing" data-proj-launch-key="client-room" data-proj-preferred-shell="messenger" ${busy ? "disabled" : ""}>${busy ? "Opening…" : "Open Client Room →"}</button>
          </div>
        </article>`;
    }

    const override = PORTAL_PLAIN_CARDS[cardId];
    const packId = override?.packId || cardId;
    const pack = packs.find((p) => p.id === packId);
    if (!pack) return "";
    const meta = PORTAL_PACK_META[pack.id] || {
      icon: "◎",
      accent: "#4f46e5",
      shellLabel: pack.label,
    };
    const plain = override || PORTAL_PLAIN_CARDS[pack.id] || {
      title: pack.label.replace(/\s+Pack$/i, ""),
      plainDesc: pack.description,
      readyNow: (pack.appIds || []).map((id) => catalogById.get(id)?.label || id).slice(0, 4),
    };
    const hasSite = Boolean(meta.hasSitePreview || (pack.appIds || []).includes("site"));
    const busy = uiState.portalLaunching === pack.id;

    return `
      <article class="proj-exp-card" style="--exp-accent:${esc(meta.accent)}" data-exp-card="${esc(cardId)}">
        <div style="display:flex;flex-direction:column;gap:0.45rem">
          <div class="proj-exp-card-top">
            <div style="display:flex;align-items:center;gap:0.45rem">
              <span class="proj-exp-icon" aria-hidden="true">${esc(meta.icon)}</span>
              <h3>${esc(plain.title)}</h3>
            </div>
            <span class="proj-exp-shell-tag">${esc(meta.shellLabel)}</span>
          </div>
          <p>${esc(plain.plainDesc)}</p>
          <div class="proj-exp-chip-row">
            ${plain.readyNow.map((chip) => `<span class="proj-exp-mod-chip">${esc(chip)}</span>`).join("")}
          </div>
        </div>
        <div class="proj-exp-foot">
          ${
            hasSite
              ? `<button type="button" class="btn btn-secondary btn-sm" data-proj-launch-site="${esc(pack.id)}" ${busy ? "disabled" : ""}>Live /s/ Site</button>`
              : `<span></span>`
          }
          <button type="button" class="proj-exp-launch-btn" data-proj-launch-pack="${esc(pack.id)}" ${busy ? "disabled" : ""}>${busy ? "Opening…" : "Open Space →"}</button>
        </div>
      </article>`;
  };

  const userSavedList = savedSpaces.filter((s) => s && s !== curSlug);

  // =========================================================================
  // ANGLE 1: FOR LIFE (Default — Everyday Life, Friends, Family & Community)
  // =========================================================================
  if (angle === "life") {
    const activeGoal =
      PORTAL_LIFE_GOALS.find((g) => g.id === uiState.portalLifeGoal) || PORTAL_LIFE_GOALS[0];

    return `
      <div class="proj-exp-hub" data-experience-chooser="1" data-active-angle="life">
        <div class="proj-exp-header-card">
          <div class="proj-exp-title-row">
            <div>
              <h1>Spaces for everyday life, friends &amp; community</h1>
              <p class="proj-exp-sub">Live across phone &amp; laptop. Your Spaces hold your verifiable truth — any website or shared view shows only the exact fields, counters, or buttons you choose, with zero ads or lock-in.</p>
            </div>
            ${showInlineAngleBar ? renderPortalAngleSwitcherHtml(angle) : targetBarHtml}
          </div>
          ${showInlineAngleBar ? `<div style="display:flex;justify-content:flex-end">${targetBarHtml}</div>` : ""}

          <div class="proj-goal-pill-strip" role="group" aria-label="What are you setting up for everyday life?">
            ${PORTAL_LIFE_GOALS.map(
              (g) => `
              <button type="button" class="proj-goal-pill" data-proj-life-goal="${esc(g.id)}" aria-pressed="${activeGoal.id === g.id ? "true" : "false"}">
                <span aria-hidden="true">${esc(g.icon)}</span>
                <span>${esc(g.title)}</span>
              </button>`,
            ).join("")}
          </div>
        </div>

        <div class="proj-exp-grid">
          ${activeGoal.cardIds.map((cid) => buildPortalOutcomeCard(cid)).join("")}
        </div>

        <div class="proj-resume-strip">
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:0.35rem 0.5rem">
            ${
              userSavedList.length > 0
                ? `<span>Resume space:</span>
                   ${userSavedList
                     .slice(0, 5)
                     .map(
                       (s) =>
                         `<button type="button" class="btn btn-secondary btn-sm mono" data-proj-enter-space="${esc(s)}" data-proj-enter-shell="" data-proj-enter-tab="">@${esc(s)} →</button>`,
                     )
                     .join("")}`
                : `<span>Every Space starts calm and private — invite friends anytime with a link.</span>`
            }
          </div>
          <button type="button" class="link-btn" style="font-size:0.8rem" data-proj-angle="business">Running a shop, studio, or co-op? Explore For <span style="white-space:nowrap">Business&nbsp;→</span></button>
        </div>
      </div>`;
  }

  // =========================================================================
  // ANGLE 2: FOR BUSINESS (Shops, Studios, Operators, Co-ops & B2B Networks)
  // =========================================================================
  if (angle === "business") {
    const activeBizGoal =
      PORTAL_BUSINESS_GOALS.find((g) => g.id === uiState.portalBusinessGoal) || PORTAL_BUSINESS_GOALS[0];

    return `
      <div class="proj-exp-hub" data-experience-chooser="1" data-active-angle="business">
        <div class="proj-exp-header-card">
          <div class="proj-exp-title-row">
            <div>
              <h1>Run operations and your public /s/ site across one or many Spaces</h1>
              <p class="proj-exp-sub">Update stock, bookings, or articles once — your team workspace, multi-Space public website, and partner B2B trade project one tamper-evident ledger down to individual fields and live counters.</p>
            </div>
            ${showInlineAngleBar ? renderPortalAngleSwitcherHtml(angle) : targetBarHtml}
          </div>
          ${showInlineAngleBar ? `<div style="display:flex;justify-content:flex-end">${targetBarHtml}</div>` : ""}

          <div class="proj-goal-pill-strip" role="group" aria-label="What are you running for your business?">
            ${PORTAL_BUSINESS_GOALS.map(
              (g) => `
              <button type="button" class="proj-goal-pill" data-proj-biz-goal="${esc(g.id)}" aria-pressed="${activeBizGoal.id === g.id ? "true" : "false"}">
                <span aria-hidden="true">${esc(g.icon)}</span>
                <span>${esc(g.title)}</span>
              </button>`,
            ).join("")}
          </div>
        </div>

        <div class="proj-exp-grid">
          ${activeBizGoal.cardIds.map((cid) => buildPortalOutcomeCard(cid)).join("")}
        </div>

        <div class="proj-biz-value-strip">
          <div class="proj-biz-value-items">
            <span>✓ <strong>Zero separate CMS</strong> (live /s/ site)</span>
            <span>✓ <strong>Two-sided B2B Envelopes</strong></span>
            <span>✓ <strong>Scoped Client &amp; AI Grants</strong></span>
            <span>✓ <strong>1-Click Audit Export</strong></span>
          </div>
          <button type="button" class="link-btn" style="font-size:0.8rem" data-proj-angle="dev">Integrate external apps, webhooks &amp; AI →</button>
        </div>
      </div>`;
  }

  // =========================================================================
  // ANGLE 4: GRADUAL (Life Path | Business Path across 4 Connected Stages)
  // =========================================================================
  if (angle === "gradual") {
    const activePath = uiState.portalGradualPath === "business" ? "business" : "life";
    const stageList = PORTAL_GRADUAL_PATHS[activePath] || PORTAL_GRADUAL_PATHS.life;
    const curStageNum = [1, 2, 3, 4].includes(Number(uiState.portalGradualStage))
      ? Number(uiState.portalGradualStage)
      : 1;
    const st = stageList.find((s) => s.stage === curStageNum) || stageList[0];
    const busy = Boolean(uiState.portalLaunching);

    return `
      <div class="proj-exp-hub" data-experience-chooser="1" data-active-angle="gradual">
        <div class="proj-exp-header-card">
          <div class="proj-exp-title-row">
            <div>
              <h1>Start tiny — grow without migrating</h1>
              <p class="proj-exp-sub">Every new capability attaches to the same <code>@handles</code> and history — from a 2-minute room to a live storefront or B2B network.</p>
            </div>
            ${showInlineAngleBar ? renderPortalAngleSwitcherHtml(angle) : targetBarHtml}
          </div>
          ${showInlineAngleBar ? `<div style="display:flex;justify-content:flex-end">${targetBarHtml}</div>` : ""}

          <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0.5rem">
            <div class="proj-path-toggle" role="group" aria-label="Choose gradual growth path">
              <button type="button" class="proj-path-btn" data-proj-gradual-path="life" aria-pressed="${activePath === "life" ? "true" : "false"}">🏡 Life Path</button>
              <button type="button" class="proj-path-btn" data-proj-gradual-path="business" aria-pressed="${activePath === "business" ? "true" : "false"}">⚡ Business Path</button>
            </div>
            <span style="font-size:0.77rem;color:var(--site-muted,var(--muted))">Same underlying protocol · zero database migrations</span>
          </div>

          <div class="proj-gradual-track" role="group" aria-label="Gradual growth stages">
            ${stageList
              .map(
                (gs) => `
              <button type="button" class="proj-gradual-pill" data-proj-gradual-stage="${esc(String(gs.stage))}" aria-pressed="${gs.stage === st.stage ? "true" : "false"}">
                <span class="proj-step-num" aria-hidden="true">${esc(String(gs.stage))}</span>
                <span style="display:flex;flex-direction:column;gap:0.1rem;min-inline-size:0">
                  <strong style="font-size:0.84rem">${esc(gs.shortLabel)}</strong>
                </span>
              </button>`,
              )
              .join("")}
          </div>
        </div>

        <div class="proj-gradual-detail">
          <div style="display:flex;flex-direction:column;gap:0.65rem">
            <span class="proj-exp-eyebrow">${activePath === "business" ? "BUSINESS PATH" : "LIFE PATH"} · STAGE ${esc(String(st.stage))} OF 4 · ${esc(st.shortLabel.toUpperCase())}</span>
            <h2 style="margin:0;font-size:1.2rem">${esc(st.title)}</h2>
            <p style="margin:0;color:var(--site-muted,var(--muted));font-size:0.88rem;line-height:1.55">${esc(st.narrative)}</p>
            <div style="display:flex;flex-wrap:wrap;gap:0.45rem;padding-block-start:0.25rem">
              ${
                st.customApps
                  ? `<button type="button" class="btn btn-primary btn-sm" data-proj-launch-apps="${esc(st.customApps.join(","))}" data-proj-launch-key="gradual-s1" ${busy ? "disabled" : ""}>${esc(st.primaryLabel)}</button>`
                  : `<button type="button" class="btn btn-primary btn-sm" data-proj-launch-pack="${esc(st.packId)}" ${busy ? "disabled" : ""}>${esc(st.primaryLabel)}</button>`
              }
              ${
                st.secondaryBlank
                  ? `<button type="button" class="btn btn-secondary btn-sm" data-proj-launch-blank="1" ${busy ? "disabled" : ""}>0-App Blank →</button>`
                  : ""
              }
              ${
                st.altPackId
                  ? `<button type="button" class="btn btn-secondary btn-sm" data-proj-launch-pack="${esc(st.altPackId)}" ${busy ? "disabled" : ""}>${esc(st.altLabel)}</button>`
                  : ""
              }
              ${
                st.openAsSiteToo
                  ? `<button type="button" class="btn btn-secondary btn-sm" data-proj-launch-site="${esc(st.packId)}" ${busy ? "disabled" : ""}>Open /s/ Site →</button>`
                  : ""
              }
              ${
                st.switchPathTarget
                  ? `<button type="button" class="btn btn-secondary btn-sm" data-proj-gradual-path="${esc(st.switchPathTarget)}">${esc(st.switchPathLabel)}</button>`
                  : ""
              }
              ${
                st.switchToDevLabel
                  ? `<button type="button" class="btn btn-secondary btn-sm" data-proj-angle="dev">${esc(st.switchToDevLabel)}</button>`
                  : ""
              }
              ${
                st.stage < 4
                  ? `<button type="button" class="btn btn-secondary btn-sm" data-proj-gradual-stage="${esc(String(st.stage + 1))}">Stage ${esc(String(st.stage + 1))} →</button>`
                  : ""
              }
            </div>
          </div>

          <div style="display:flex;flex-direction:column;gap:0.65rem;padding:0.9rem 1rem;border-radius:13px;background:var(--site-surface-alt,var(--surface-alt));border:1px solid var(--site-border,var(--border))">
            <div>
              <div style="font-size:0.72rem;font-weight:800;text-transform:uppercase;color:var(--site-accent,#4338ca);margin-block-end:0.35rem">Active at Stage ${esc(String(st.stage))}</div>
              <div class="proj-exp-chip-row">
                ${st.activeNow.map((lbl) => `<span class="badge badge-ok">${esc(lbl)}</span>`).join("")}
              </div>
            </div>
            ${
              st.dormantUntilNeeded.length > 0
                ? `<div>
                     <div style="font-size:0.72rem;font-weight:750;text-transform:uppercase;color:var(--site-muted,var(--muted));margin-block-end:0.35rem">Hidden Until Needed (Zero Clutter)</div>
                     <div class="proj-exp-chip-row">
                       ${st.dormantUntilNeeded.map((lbl) => `<span class="proj-exp-mod-chip">${esc(lbl)}</span>`).join("")}
                     </div>
                   </div>`
                : `<div style="font-size:0.8rem;color:var(--site-muted,var(--muted))">Full stack active — while any new Space can still start at Stage 1 with zero overhead.</div>`
            }
          </div>
        </div>
      </div>`;
  }

  // =========================================================================
  // ANGLE 3: FOR DEVELOPERS (Single-Frame Workbench — 1 KPI Strip + 1 Tablist)
  // =========================================================================
  const specDoc = findProjectSpecificationNote(state, subpages);
  const allProjectFeatures = Object.values(state.projection?.entities?.["projects.feature"] || {}).filter((f) => {
    if (f.data?.archived === true) return false;
    return !m.primaryProject || String(f.data?.projectRef || "") === m.primaryProject.id;
  });

  const devTabs = [
    { id: "composer", label: `Build & Compose (${catalog.length})` },
    { id: "protocol", label: "HTTP, WS & MCP" },
    { id: "releases", label: `Releases (${m.totalDeploys})` },
    ...(allProjectFeatures.length > 0 ? [{ id: "roadmap", label: `Roadmap (${m.shippedFeatures}/${m.totalFeatures})` }] : []),
    ...(specDoc ? [{ id: "spec", label: specDoc.label }] : []),
  ];

  const validTabIds = devTabs.map((t) => t.id);
  const devTab = validTabIds.includes(uiState.portalDevTab) ? uiState.portalDevTab : "composer";

  const resolvedCustomSet = resolveAppsWithDeps(uiState.portalCustomApps, catalog);
  let customEntities = 0;
  let customTraits = 0;
  let customLedgers = 0;
  let customIntents = 0;
  for (const aid of resolvedCustomSet) {
    const appEntry = catalogById.get(aid);
    if (!appEntry) continue;
    customEntities += (appEntry.entities || []).length;
    customTraits += (appEntry.traits || []).length;
    customLedgers += (appEntry.registers || []).length;
    customIntents += (appEntry.intents || []).length;
  }

  const origin = location.origin;
  const sampleAuthoringCode = [
    "// Pure Schema IR — entities, traits, intents (1:1 MCP tools), registers & declarative ShellDef",
    'export const feedbackApp = defineApp({',
    '  id: "feedback",',
    '  version: "0.1.0",',
    '  label: "Feedback & Triage",',
    '  dependencies: ["core"],',
    '  scope: { claimedShells: ["feedback"], optionalBridges: ["chat", "site"] },',
    '  entities: [defineEntity({ id: "feedback.entry", label: "Feedback Entry", fields: [...] })],',
    '  intents:  [defineIntent({ id: "feedback.submit", label: "Submit Feedback", fields: [...] })],',
    '  registers:[defineRegister({ id: "feedback.triageLedger", label: "Triage Ledger", columns: [...] })],',
    '  shells: [{',
    '    id: "feedback", label: "Feedback Queue",',
    '    nav: [{ id: "home", label: "Triage" }, { id: "ledger", label: "Ledger" }],',
    '    views: { home: { kind: "entity", targetId: "feedback.entry" }, ledger: { kind: "register", targetId: "feedback.triageLedger" } },',
    "  }],",
    "}); // Or mount custom sandboxed views inside <sc-sandbox-frame>",
  ].join("\n");

  const sampleCurl = [
    "# 1. Inspect live Cell Schema IR, projection & SHA-256 chain (in-network or external app)",
    `curl -s ${origin}/api/cells/${curSlug}/state | jq '{apps: .installedAppIds, chain: .chain}'`,
    "",
    "# 2. Dispatch an idempotent schema-validated Intent (auto-compiled 1:1 as an MCP tool)",
    `curl -X POST ${origin}/api/cells/my-dev-cell/intents \\`,
    '  -H "Content-Type: application/json" -H "Idempotency-Key: init-collab-1" \\',
    '  -d \'{"intentId":"kernel.installApp","actor":{"alias":"@builder"},"payload":{"appId":"collab","autoInstallDeps":true}}\'',
    "",
    "# 3. Deliver a signed two-sided Cross-Space Envelope + export portable Fact Log bundle",
    `curl -X POST ${origin}/api/cells/my-dev-cell/envelopes/send -H "Content-Type: application/json" -d '{"targetCell":"partner-cell","kind":"offer","summary":"Order #104"}'`,
    `curl -LO ${origin}/api/cells/${curSlug}/export`,
  ].join("\n");

  // Roadmap phase lanes
  const phaseGroups = new Map();
  for (const f of allProjectFeatures) {
    const ph = String(f.data?.phaseTag || "phase-1-kernel");
    if (!phaseGroups.has(ph)) phaseGroups.set(ph, []);
    phaseGroups.get(ph).push(f);
  }

  const releasesPage = subpages.find((p) => /release|deploy/i.test(`${p.data?.slug || ""} ${p.data?.headline || ""}`));
  const roadmapPage = subpages.find((p) => /roadmap|feature/i.test(`${p.data?.slug || ""} ${p.data?.headline || ""}`));
  const specWorking = specDoc ? ui.getNoteWorkingCopy?.(specDoc.note.id) : null;
  const specRawContent = specDoc ? String(specWorking?.content ?? specDoc.note.data?.content ?? "") : "";

  return `
    <div class="proj-exp-hub" data-experience-chooser="1" data-active-angle="dev">
      <div class="proj-exp-header-card">
        <div class="proj-exp-title-row">
          <div>
            <div style="display:flex;align-items:center;gap:0.45rem;flex-wrap:wrap">
              <span class="proj-exp-eyebrow">${esc(m.projectAlias.toUpperCase())} WORKBENCH</span>
              ${m.latestDeployCode ? `<span class="badge badge-ok mono" style="font-size:0.7rem">${esc(m.latestDeployCode)}${m.latestAgo ? ` · ${esc(m.latestAgo)}` : ""}</span>` : ""}
            </div>
            <h1>${esc(m.projectSummary || "7-layer operational protocol — Schema IR, Declarative ShellDefs & edge Cells")}</h1>
          </div>
          ${showInlineAngleBar ? renderPortalAngleSwitcherHtml(angle) : targetBarHtml}
        </div>
        ${showInlineAngleBar ? `<div style="display:flex;justify-content:flex-end">${targetBarHtml}</div>` : ""}

        <div class="proj-dev-kpi-row" aria-label="Live runtime scope and delivery velocity">
          <div class="proj-dev-kpi-pill">
            <span class="proj-exp-eyebrow">OPEN CATALOG</span>
            <span class="proj-dev-kpi-val">${esc(String(m.catalogApps))} Apps · ${esc(String(m.appPacks))} Packs</span>
            <span class="proj-dev-kpi-sub">${esc(String(m.installedApps))} active in @${esc(curSlug)} · starts at 0</span>
          </div>
          <div class="proj-dev-kpi-pill">
            <span class="proj-exp-eyebrow">SCHEMA &amp; MCP</span>
            <span class="proj-dev-kpi-val">${esc(String(m.catalogEntities))} Entities · ${esc(String(m.catalogRegisters))} Ledgers</span>
            <span class="proj-dev-kpi-sub">${esc(String(m.catalogTraits))} Traits · ${esc(String(m.catalogIntents))} MCP tools</span>
          </div>
          <div class="proj-dev-kpi-pill">
            <span class="proj-exp-eyebrow">RELEASE VELOCITY</span>
            <span class="proj-dev-kpi-val">${esc(String(m.totalDeploys))} Edge Deploys</span>
            <span class="proj-dev-kpi-sub">${esc(String(m.deploys24h))} in 24h · ~${esc(m.deploysPerDay)}/day · ${esc(String(m.rollbackCount))} rollbacks</span>
          </div>
          <div class="proj-dev-kpi-pill">
            <span class="proj-exp-eyebrow">FACT CHAIN</span>
            <span class="proj-dev-kpi-val">${esc(String(m.spaceFacts))} Chained Facts</span>
            <span class="proj-dev-kpi-sub">${m.totalFeatures > 0 ? `${esc(String(m.shippedFeatures))}/${esc(String(m.totalFeatures))} features · ` : ""}head <code>${esc(m.headHashShort)}</code></span>
          </div>
        </div>
      </div>

      <div class="proj-dev-tablist" role="tablist" aria-label="Developer workbench views">
        ${devTabs
          .map((t) => {
            const selected = devTab === t.id;
            return `<button
              type="button"
              role="tab"
              id="proj-dev-tab-${esc(t.id)}"
              class="proj-dev-tab"
              data-proj-dev-tab="${esc(t.id)}"
              aria-selected="${selected ? "true" : "false"}"
              tabindex="${selected ? "0" : "-1"}"
            >${esc(t.label)}</button>`;
          })
          .join("")}
      </div>

      <div class="proj-dev-panels">
        <div role="tabpanel" id="proj-dev-panel-composer" aria-labelledby="proj-dev-tab-composer" ${devTab === "composer" ? "" : 'hidden="until-found"'}>
          <div class="proj-dev-panel-inner">
            <div class="proj-exp-summary-bar">
              <div>
                <div style="font-weight:800;font-size:0.9rem">
                  Composed Schema: <span>${esc(String(resolvedCustomSet.size))}</span> apps ·
                  <span>${esc(String(customEntities))}</span> entities ·
                  <span>${esc(String(customTraits))}</span> traits ·
                  <span>${esc(String(customLedgers))}</span> registers ·
                  <span>${esc(String(customIntents))}</span> MCP tools
                </div>
                <div style="font-size:0.78rem;color:var(--site-muted,var(--muted))">Toggle modules below (dependencies auto-resolve), or boot an empty 0-app Cell.</div>
              </div>
              <div style="display:flex;flex-wrap:wrap;gap:0.4rem">
                <button type="button" class="btn btn-secondary btn-sm" data-proj-custom-clear>0-App Kernel</button>
                <button type="button" class="btn btn-primary btn-sm" data-proj-launch-custom>${
                  uiState.portalLaunching === "custom"
                    ? "Provisioning…"
                    : resolvedCustomSet.size === 0
                      ? "Boot 0-App Cell →"
                      : `Provision Cell (${esc(String(resolvedCustomSet.size))} Apps) →`
                }</button>
              </div>
            </div>

            <div class="proj-exp-custom-grid" role="group" aria-label="Compose custom cell from AppRegistry">
              ${catalog
                .map((app) => {
                  const active = resolvedCustomSet.has(app.id);
                  const entCount = (app.entities || []).length;
                  const regCount = (app.registers || []).length;
                  const intCount = (app.intents || []).length;
                  return `
                    <button type="button" class="proj-exp-app-tile" data-proj-toggle-app="${esc(app.id)}" aria-pressed="${active ? "true" : "false"}">
                      <div style="display:flex;align-items:center;justify-content:space-between;gap:0.35rem;inline-size:100%">
                        <strong style="font-size:0.84rem">${esc(app.label)}</strong>
                        <span class="badge mono ${active ? "badge-ok" : ""}">${active ? `✓ ${esc(app.id)}` : `+ ${esc(app.id)}`}</span>
                      </div>
                      <span class="mono" style="font-size:0.69rem;color:var(--site-muted,var(--muted))">${esc(String(entCount))} ent · ${esc(String(regCount))} reg · ${esc(String(intCount))} mcp · v${esc(app.version)}</span>
                    </button>`;
                })
                .join("")}
            </div>

            <details style="border:1px solid var(--site-border,var(--border));border-radius:12px;padding:0.65rem 0.9rem;background:var(--site-surface,var(--surface))">
              <summary style="cursor:pointer;font-size:0.83rem;font-weight:750">Author a new App: Schema IR + Declarative ShellDef + Sandboxed UI</summary>
              <div style="display:flex;flex-direction:column;gap:0.55rem;margin-block-start:0.7rem">
                <p style="margin:0;font-size:0.81rem;color:var(--site-muted,var(--muted))">
                  Apps stay 100% pure: declare entities, composable traits, intents (auto-exposed 1:1 as HTTP endpoints and MCP tools), and deterministic registers — then bind a declarative <code>ShellDef</code> or capability-scoped <code>&lt;sc-sandbox-frame&gt;</code> view.
                </p>
                <pre class="proj-code-pre"><code>${esc(sampleAuthoringCode)}</code></pre>
              </div>
            </details>

            <details style="border:1px solid var(--site-border,var(--border));border-radius:12px;padding:0.65rem 0.9rem;background:var(--site-surface,var(--surface))">
              <summary style="cursor:pointer;font-size:0.83rem;font-weight:750">Or provision a pre-composed Starter Pack (${esc(String(packs.length))})</summary>
              <div class="proj-exp-grid" style="margin-block-start:0.75rem">
                ${packs
                  .map((pack) => {
                    const meta = PORTAL_PACK_META[pack.id] || { accent: "#4f46e5" };
                    const busy = uiState.portalLaunching === pack.id;
                    return `
                      <article class="proj-exp-card" style="--exp-accent:${esc(meta.accent)}" data-exp-card="${esc(pack.id)}">
                        <div style="display:flex;flex-direction:column;gap:0.38rem">
                          <div class="proj-exp-card-top">
                            <span class="proj-exp-shell-tag mono">pack:${esc(pack.id)}</span>
                            <span class="mono" style="font-size:0.7rem;color:var(--site-muted,var(--muted))">${esc(String((pack.appIds || []).length))} apps</span>
                          </div>
                          <h3>${esc(pack.label)}</h3>
                          <div class="proj-exp-chip-row">
                            ${(pack.appIds || []).map((aid) => `<span class="proj-exp-mod-chip mono">${esc(aid)}</span>`).join("")}
                          </div>
                        </div>
                        <div class="proj-exp-foot" style="justify-content:flex-end">
                          <button type="button" class="proj-exp-launch-btn" data-proj-launch-pack="${esc(pack.id)}" ${busy ? "disabled" : ""}>${busy ? "Starting…" : "Provision →"}</button>
                        </div>
                      </article>`;
                  })
                  .join("")}
              </div>
            </details>
          </div>
        </div>

        <div role="tabpanel" id="proj-dev-panel-protocol" aria-labelledby="proj-dev-tab-protocol" ${devTab === "protocol" ? "" : 'hidden="until-found"'}>
          <div class="proj-dev-panel-inner">
            <div class="proj-gradual-detail">
              <div style="display:flex;flex-direction:column;gap:0.65rem">
                <span class="proj-exp-eyebrow">RESILIENT LOG-FIRST PROTOCOL · ZERO LOCK-IN</span>
                <h2 style="margin:0;font-size:1.12rem">Cells hold sovereign truth. Websites &amp; workspaces are views across any Cells.</h2>
                <p style="margin:0;font-size:0.84rem;color:var(--site-muted,var(--muted));line-height:1.52">
                  Pure TypeScript micro-kernel (zero SQL, cloud, or DOM imports) · content-addressed Merkle DAG Fact Log (<code>parents[]</code>, <code>schemaVersion</code>, <code>payloadDigest</code>, <code>shred:v1:</code> crypto-shredding &amp; sealed segments) · swappable SQLite hosts (edge DO, local Node, browser WASM) · ECDSA <code>did:p256</code> &amp; <code>scgrant_</code> lenses · <strong>${esc(String(m.catalogIntents))}</strong> auto-compiled MCP tools.
                </p>
                <div style="display:flex;flex-wrap:wrap;gap:0.4rem">
                  ${specDoc ? `<button type="button" class="btn btn-primary btn-sm" data-proj-select-dev-tab="spec">Read ${esc(specDoc.label)} →</button>` : ""}
                  <button type="button" class="btn btn-secondary btn-sm" data-proj-enter-cockpit="deployments">Projects Cockpit</button>
                  <button type="button" class="btn btn-secondary btn-sm" data-proj-enter-space="${esc(curSlug)}" data-proj-enter-shell="site" data-proj-enter-tab="studio">Website Studio</button>
                </div>
              </div>
              <div>
                <pre class="proj-code-pre"><code>${esc(sampleCurl)}</code></pre>
              </div>
            </div>

            <div class="proj-exp-grid" aria-label="Layered database and multi-Cell view architecture">
              <article class="proj-exp-card" style="--exp-accent:#4f46e5">
                <div style="display:flex;flex-direction:column;gap:0.35rem">
                  <span class="proj-exp-eyebrow">1. IMMUTABLE TRUTH &amp; SURVIVAL</span>
                  <h3 style="font-size:0.93rem">Merkle DAG Log + Crypto-Shredding + Sealed Segments</h3>
                  <p style="font-size:0.8rem">Signed append-only frames link via <code>parents[]</code> and commit to <code>payloadDigest</code>, so per-subject <code>shred:v1:</code> erasure preserves full chain validity. Sealed Merkle segments replicate asynchronously across independent storage sinks and erasure-coded cold archives.</p>
                </div>
              </article>
              <article class="proj-exp-card" style="--exp-accent:#0f766e">
                <div style="display:flex;flex-direction:column;gap:0.35rem">
                  <span class="proj-exp-eyebrow">2. DUAL CONSISTENCY &amp; DISPOSABLE INDEXES</span>
                  <h3 style="font-size:0.93rem">Causal Ledgers + CRDT Collab + Pluggable Engines</h3>
                  <p style="font-size:0.8rem">Economic, stock, and governance registers fold deterministically by <code>(effectiveDate, seq)</code> while collaborative notes converge lock-free via OT/CRDTs. SQLite FTS5, Parquet/Arrow snapshots, and vector/graph projections stay disposable and rebuildable from the log.</p>
                </div>
              </article>
              <article class="proj-exp-card" style="--exp-accent:#d97706">
                <div style="display:flex;flex-direction:column;gap:0.35rem">
                  <span class="proj-exp-eyebrow">3. ANY DISTRIBUTION · MICRO-LEVEL UX</span>
                  <h3 style="font-size:0.93rem">Direct MountGraph (1–20) + Network AppViews (100k+)</h3>
                  <p style="font-size:0.8rem">Experience Views mount 1–20 Cells live via algebraic <code>ScopeLens</code> slices — down to individual fields (<code>fields</code>/<code>excludeFields</code>), single derived counters (<code>register-only</code>), single scoped buttons, and live keystrokes — or scale to massive public networks via disposable firehose <code>AppView</code> indexers.</p>
                </div>
              </article>
            </div>

            <div class="proj-exp-card" style="border-inline-start-width:1px">
              <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0.4rem">
                <span style="font-size:0.76rem;font-weight:750;color:var(--site-muted,var(--muted))">REGISTERED CATALOG APPS (${esc(String(m.catalog.length))} — highlighted = active in @${esc(curSlug)})</span>
              </div>
              <div class="proj-app-pills">
                ${m.catalog
                  .map(
                    (a) =>
                      `<span class="proj-app-pill${m.installedIds.has(a.id) ? " is-installed" : ""}" title="${esc(a.description || a.id)}">${esc(a.label)} <span class="mono" style="opacity:0.68;font-size:0.69rem">v${esc(a.version)}</span></span>`,
                  )
                  .join("")}
              </div>
            </div>
          </div>
        </div>

        <div role="tabpanel" id="proj-dev-panel-releases" aria-labelledby="proj-dev-tab-releases" ${devTab === "releases" ? "" : 'hidden="until-found"'}>
          <div class="proj-dev-panel-inner">
            <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0.5rem">
              <strong style="font-size:0.94rem">Verified Edge Releases (${esc(m.projectAlias)} · ${esc(String(m.totalDeploys))} total)</strong>
              <div style="display:flex;flex-wrap:wrap;gap:0.4rem">
                ${releasesPage ? `<button type="button" class="btn btn-secondary btn-sm" data-shell-tab="page:${esc(String(releasesPage.data?.slug || "releases"))}">Full Ledger Page ↗</button>` : ""}
                <button type="button" class="btn btn-primary btn-sm" data-proj-enter-cockpit="deployments">Open Deployment Cockpit →</button>
              </div>
            </div>
            <div class="proj-exp-grid">
              ${m.allDeployments
                .slice(0, 9)
                .map((d) => {
                  const code = String(d.data?.deployCode || d.id);
                  const ver = String(d.data?.versionId || "");
                  const st = String(d.data?.status || "verified");
                  return `
                    <article class="proj-exp-card" style="--exp-accent:#059669">
                      <div style="display:flex;flex-direction:column;gap:0.4rem">
                        <div class="proj-exp-card-top">
                          <span class="mono" style="font-weight:850;font-size:0.86rem">${esc(code)}</span>
                          <div style="display:flex;gap:0.28rem;align-items:center">
                            ${d.data?.releaseTag ? `<span class="badge mono">${esc(String(d.data.releaseTag))}</span>` : ""}
                            <span class="${statusBadgeClass(st)}">${esc(st)}</span>
                          </div>
                        </div>
                        <h3 style="font-size:0.91rem">${esc(String(d.data?.headline || code))}</h3>
                      </div>
                      <div class="proj-exp-foot">
                        <span class="mono" style="font-size:0.71rem;color:var(--site-muted,var(--muted))">${esc(formatShortTimestamp(d.data?.deployedAtIso || d.createdAt))}</span>
                        ${ver ? `<button type="button" class="proj-version-copy" data-copy-version="${esc(ver)}">${esc(ver.slice(0, 8))} ⧉</button>` : ""}
                      </div>
                    </article>`;
                })
                .join("")}
            </div>
          </div>
        </div>

        ${
          allProjectFeatures.length > 0
            ? `<div role="tabpanel" id="proj-dev-panel-roadmap" aria-labelledby="proj-dev-tab-roadmap" ${devTab === "roadmap" ? "" : 'hidden="until-found"'}>
                 <div class="proj-dev-panel-inner">
                   <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0.5rem">
                     <strong style="font-size:0.94rem">5-Phase Capability Matrix (${esc(String(m.shippedFeatures))}/${esc(String(m.totalFeatures))} live · ${esc(String(m.featurePct))}%)</strong>
                     <div style="display:flex;flex-wrap:wrap;gap:0.4rem">
                       ${roadmapPage ? `<button type="button" class="btn btn-secondary btn-sm" data-shell-tab="page:${esc(String(roadmapPage.data?.slug || "roadmap"))}">Standalone Page ↗</button>` : ""}
                       <button type="button" class="btn btn-secondary btn-sm" data-proj-enter-cockpit="features">Edit in Cockpit →</button>
                     </div>
                   </div>
                   <div class="proj-phase-lanes">
                     ${[...phaseGroups.entries()]
                       .sort(([a], [b]) => a.localeCompare(b))
                       .map(
                         ([phaseName, items]) => `
                         <div class="proj-phase-lane">
                           <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.73rem;font-weight:800;text-transform:uppercase;color:var(--site-muted,var(--muted))">
                             <span class="mono">${esc(phaseName)}</span>
                             <span class="badge">${items.length}</span>
                           </div>
                           ${items
                             .map(
                               (f) => `
                               <div class="proj-exp-card" style="padding:0.72rem 0.82rem;gap:0.35rem;border-inline-start-width:3px">
                                 <div style="display:flex;justify-content:space-between;gap:0.35rem;align-items:center">
                                   <strong class="mono" style="font-size:0.79rem">${esc(String(f.data?.alias || f.id))}</strong>
                                   <span class="${statusBadgeClass(f.data?.status)}">${esc(String(f.data?.status || "shipped"))}</span>
                                 </div>
                                 <p style="font-size:0.78rem">${esc(String(f.data?.summary || ""))}</p>
                               </div>`,
                             )
                             .join("")}
                         </div>`,
                       )
                       .join("")}
                   </div>
                 </div>
               </div>`
            : ""
        }

        ${
          specDoc
            ? `<div role="tabpanel" id="proj-dev-panel-spec" aria-labelledby="proj-dev-tab-spec" ${devTab === "spec" ? "" : 'hidden="until-found"'}>
                 <div class="proj-dev-panel-inner">
                   <article class="proj-spec-card" data-live-note-article="${esc(specDoc.note.id)}">
                     <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0.5rem;margin-block-end:0.85rem">
                       <div style="display:flex;align-items:center;gap:0.45rem;flex-wrap:wrap">
                         <span class="mono" style="font-size:0.79rem;color:var(--site-muted,var(--muted))">Source note: ${esc(String(specDoc.note.data?.alias || "#spec"))}</span>
                         <span class="badge badge-ok">Keystroke-live</span>
                       </div>
                       <div style="display:flex;align-items:center;gap:0.4rem">
                         ${specDoc.pageSlug ? `<button type="button" class="btn btn-secondary btn-sm" data-shell-tab="page:${esc(specDoc.pageSlug)}">Standalone URL ↗</button>` : ""}
                         <button type="button" class="btn btn-secondary btn-sm" data-site-print>Print / PDF</button>
                       </div>
                     </div>
                     <div class="proj-spec-body">${renderProjectSpecMarkdown(ui, specRawContent)}</div>
                   </article>
                 </div>
               </div>`
            : ""
        }
      </div>
    </div>`;
}

function renderProjectPortalSlotHtml(ui, state, sec, ctx = {}) {
  const esc = ui.escapeHtml;
  const visitorMode = Boolean(ctx?.visitorMode);
  const angle = normalizeProjectSiteAngle(uiState.portalAngle);
  const m = deriveProjectScopeAndVelocity(state);
  const curSlug = String(state.cellId || "space");
  const peerOnlineCount = Math.max(1, Array.isArray(state.presence) ? state.presence.length : 1);

  const topbarHtml = visitorMode
    ? `<header class="proj-portal-topbar">
         <div class="proj-portal-topbar-inner">
           <div class="proj-portal-brand">
             <span class="proj-portal-mark" aria-hidden="true">
               <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.3">
                 <circle cx="12" cy="12" r="8.5" />
                 <circle cx="12" cy="12" r="3" fill="currentColor" stroke="none" />
               </svg>
             </span>
             <div>
               <div style="display:flex;align-items:center;gap:0.42rem;flex-wrap:wrap">
                 <span class="mono" style="font-weight:820;font-size:0.94rem">@${esc(curSlug)}</span>
                 <span class="badge badge-ok" style="font-size:0.69rem">● ${esc(String(peerOnlineCount))} live</span>
                 ${angle === "dev" && m.latestDeployCode ? `<span class="badge mono" style="font-size:0.69rem">${esc(m.latestDeployCode)}${m.latestReleaseTag ? ` · ${esc(m.latestReleaseTag)}` : ""}</span>` : ""}
               </div>
             </div>
           </div>

           ${renderPortalAngleSwitcherHtml(angle)}

           <div style="display:flex;flex-wrap:wrap;align-items:center;gap:0.4rem">
             ${
               ui.isGuestAlias?.(state.alias)
                 ? `<button type="button" class="btn btn-secondary btn-sm" data-site-open-join>Sign in</button>`
                 : `<button type="button" class="btn btn-secondary btn-sm mono" data-site-open-join title="Manage handle &amp; devices">${esc(state.alias)}</button>`
             }
             <button type="button" class="btn btn-secondary btn-sm" data-proj-enter-cockpit="deployments">Cockpit</button>
             <button type="button" class="btn btn-primary btn-sm" data-site-open-space>+ New Space</button>
           </div>
         </div>
       </header>`
    : "";

  const footerNote =
    angle === "dev"
      ? `${m.projectAlias} · ${m.catalogApps} registered apps · ${m.totalDeploys} logged deployments · projected live from verified Space facts.`
      : angle === "business"
        ? "One Space runs your back-office operations, public /s/ website, and partner B2B trade on one SHA-256 verified ledger."
        : "Start calm and add tools only as your space grows — your history stays yours across every device.";

  const footerHtml = visitorMode
    ? `<footer class="proj-portal-footer">
         <div class="proj-portal-footer-inner">
           <span>${esc(footerNote)}</span>
           <span class="mono" style="font-size:0.75rem">${esc(String(m.spaceFacts))} chained facts · ${state.chain?.valid !== false ? "SHA-256 verified" : "pending"}</span>
         </div>
       </footer>`
    : "";

  return `
    <div class="proj-portal-root ${visitorMode ? "is-visitor" : "is-studio"}" data-proj-portal="1">
      ${topbarHtml}
      <div class="proj-portal-canvas">
        ${renderProjectExperienceChooserHtml(ui, state, sec, { hideHeaderAngleBar: visitorMode })}
      </div>
      ${footerHtml}
    </div>`;
}

function wireProjectSiteSlot(container, ui, state) {
  container.querySelectorAll("[data-proj-angle]").forEach((btn) => {
    btn.addEventListener("click", () => {
      setProjectPortalAngle(btn.dataset.projAngle || "life", ui);
    });
  });

  container.querySelectorAll("[data-proj-life-goal]").forEach((btn) => {
    btn.addEventListener("click", () => {
      uiState.portalLifeGoal = btn.dataset.projLifeGoal || "friends-crews";
      ui.renderView();
    });
  });

  container.querySelectorAll("[data-proj-biz-goal]").forEach((btn) => {
    btn.addEventListener("click", () => {
      uiState.portalBusinessGoal = btn.dataset.projBizGoal || "storefront-bookings";
      ui.renderView();
    });
  });

  container.querySelectorAll("[data-proj-gradual-path]").forEach((btn) => {
    btn.addEventListener("click", () => {
      uiState.portalGradualPath = btn.dataset.projGradualPath === "business" ? "business" : "life";
      ui.renderView();
    });
  });

  container.querySelectorAll("[data-proj-gradual-stage]").forEach((btn) => {
    btn.addEventListener("click", () => {
      uiState.portalGradualStage = Number(btn.dataset.projGradualStage || 1);
      ui.renderView();
    });
  });

  const devTabs = Array.from(container.querySelectorAll("[data-proj-dev-tab]"));
  const selectDevTab = (tabId, focusAfter = false) => {
    if (!tabId) return;
    uiState.portalDevTab = tabId;
    ui.renderView();
    const activeEl = document.getElementById(`proj-dev-tab-${tabId}`);
    try {
      activeEl?.scrollIntoView(/** @type {any} */ ({ block: "nearest", inline: "nearest", container: "nearest" }));
    } catch {
      activeEl?.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
    if (focusAfter) activeEl?.focus();
  };

  devTabs.forEach((btn, idx) => {
    btn.addEventListener("click", () => selectDevTab(btn.dataset.projDevTab || "composer", false));
    btn.addEventListener("keydown", (e) => {
      let nextIdx = -1;
      if (e.key === "ArrowRight") nextIdx = (idx + 1) % devTabs.length;
      else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + devTabs.length) % devTabs.length;
      else if (e.key === "Home") nextIdx = 0;
      else if (e.key === "End") nextIdx = devTabs.length - 1;
      if (nextIdx >= 0) {
        e.preventDefault();
        selectDevTab(devTabs[nextIdx].dataset.projDevTab, true);
      }
    });
  });

  container.querySelectorAll("[data-proj-select-dev-tab]").forEach((btn) => {
    btn.addEventListener("click", () => selectDevTab(btn.dataset.projSelectDevTab || "composer", false));
  });

  ["composer", "protocol", "releases", "roadmap", "spec"].forEach((tid) => {
    const panel = container.querySelector(`#proj-dev-panel-${tid}`);
    panel?.addEventListener("beforematch", () => {
      uiState.portalDevTab = tid;
      ui.renderView();
    });
  });

  container.querySelectorAll("[data-proj-exp-slug]").forEach((inp) => {
    inp.addEventListener("input", () => {
      uiState.portalSlug = inp.value;
    });
  });

  container.querySelectorAll("[data-proj-exp-seed]").forEach((chk) => {
    chk.addEventListener("change", () => {
      uiState.portalSeedSample = Boolean(chk.checked);
    });
  });

  container.querySelectorAll("[data-proj-launch-pack]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const packId = btn.dataset.projLaunchPack;
      if (!packId) return;
      uiState.portalLaunching = packId;
      btn.disabled = true;
      btn.textContent = "Opening…";
      exitProjectSiteVisitorChrome("");
      await ui.launchQuickPackSpace?.(packId, uiState.portalSlug, uiState.portalSeedSample);
      uiState.portalLaunching = "";
    });
  });

  container.querySelectorAll("[data-proj-launch-apps]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const apps = String(btn.dataset.projLaunchApps || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const launchKey = btn.dataset.projLaunchKey || "minimal";
      const prefShell = btn.dataset.projPreferredShell || "";
      uiState.portalLaunching = launchKey;
      btn.disabled = true;
      btn.textContent = "Opening…";
      exitProjectSiteVisitorChrome("");
      const res = await ui.launchCustomAppsSpace?.(apps, uiState.portalSlug, uiState.portalSeedSample);
      uiState.portalLaunching = "";
      if (res?.ok && prefShell) {
        await ui.switchShell?.(prefShell, false, "home");
        ui.renderView();
      }
    });
  });

  container.querySelectorAll("[data-proj-launch-site]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const packId = btn.dataset.projLaunchSite;
      if (!packId) return;
      uiState.portalLaunching = packId;
      btn.disabled = true;
      const res = await ui.launchQuickPackSpace?.(packId, uiState.portalSlug, uiState.portalSeedSample);
      uiState.portalLaunching = "";
      if (res?.ok && res.cellId) {
        enterProjectSiteVisitorChrome(res.cellId);
        await ui.switchShell?.("site", false, "home");
        ui.renderView();
      }
    });
  });

  container.querySelectorAll("[data-proj-launch-blank]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      uiState.portalLaunching = "blank";
      btn.disabled = true;
      exitProjectSiteVisitorChrome("");
      await ui.launchCustomAppsSpace?.([], uiState.portalSlug, false);
      uiState.portalLaunching = "";
    });
  });

  container.querySelectorAll("[data-proj-toggle-app]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const appId = btn.dataset.projToggleApp;
      if (!appId) return;
      const cur = new Set(uiState.portalCustomApps || []);
      if (cur.has(appId)) {
        cur.delete(appId);
        for (const entry of state.catalog || []) {
          if ((entry.dependencies || []).includes(appId)) cur.delete(entry.id);
        }
      } else {
        cur.add(appId);
      }
      uiState.portalCustomApps = [...cur];
      ui.renderView();
    });
  });

  container.querySelectorAll("[data-proj-custom-clear]").forEach((btn) => {
    btn.addEventListener("click", () => {
      uiState.portalCustomApps = [];
      ui.renderView();
    });
  });

  container.querySelectorAll("[data-proj-launch-custom]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const resolved = [...resolveAppsWithDeps(uiState.portalCustomApps, state.catalog || [])];
      uiState.portalLaunching = "custom";
      btn.disabled = true;
      exitProjectSiteVisitorChrome("");
      await ui.launchCustomAppsSpace?.(resolved, uiState.portalSlug, uiState.portalSeedSample);
      uiState.portalLaunching = "";
    });
  });

  container.querySelectorAll("[data-proj-enter-cockpit]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const targetTab = btn.dataset.projEnterCockpit || "home";
      exitProjectSiteVisitorChrome(state.cellId);
      await ui.switchShell?.("projects", false, targetTab === "deployments" ? "home" : targetTab);
      ui.renderView();
    });
  });

  container.querySelectorAll("[data-proj-enter-space]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const targetCell = btn.dataset.projEnterSpace || state.cellId;
      const targetShell = btn.dataset.projEnterShell || "";
      const targetTab = btn.dataset.projEnterTab || "home";
      exitProjectSiteVisitorChrome(targetCell);
      if (targetCell !== state.cellId) {
        ui.switchWorkspace?.(targetCell);
        if (targetShell) {
          setTimeout(() => ui.switchShell?.(targetShell, false, targetTab), 180);
        }
      } else if (targetShell) {
        await ui.switchShell?.(targetShell, false, targetTab);
        ui.renderView();
      } else {
        ui.renderView();
      }
    });
  });

  container.querySelectorAll("[data-copy-version]").forEach((btn) => {
    btn.addEventListener("click", () => {
      ui.copyTextWithFeedback(btn.dataset.copyVersion || "", btn, "Copied!");
    });
  });
}

async function openOrPublishProjectSite(ui, btn) {
  if (uiState.publishingSite) return;
  const state = ui.getState();
  const hasSiteInstalled = Boolean(state.schema?.entities?.["site.page"]);
  const existingPages = Object.values(state.projection?.entities?.["site.page"] || {}).filter(
    (p) => p.data?.archived !== true,
  );

  if (hasSiteInstalled && existingPages.length > 0) {
    await ui.switchShell?.("site", false, "home");
    ui.renderView();
    return;
  }

  uiState.publishingSite = true;
  if (btn) {
    btn.disabled = true;
    btn.textContent = "Publishing Site…";
  }
  try {
    if (!hasSiteInstalled) {
      await ui.dispatchIntent("kernel.installApp", {
        appId: "site",
        autoInstallDeps: true,
      });
    }
    const proj = getActiveProject(ui.getState());
    const projLabel = String(proj?.data?.alias || `#${state.cellId || "project"}`);
    const homeRes = await ui.dispatchIntent("site.createPage", {
      alias: "#home",
      slug: "home",
      headline: "Experiences",
      tagline: `${projLabel} — Workspace Experience Chooser & Development Project Portal`,
      theme: "storefront",
      fontStyle: "sans",
      layoutWidth: "wide",
      accentColor: "#4338ca",
      heroBadge: "Development Project Portal",
      navOrder: 1,
      status: "published",
    });
    const homeId = homeRes?.event?.id || "#home";
    await ui.dispatchIntent("site.createSection", {
      alias: "#project-portal",
      pageRef: homeId,
      sectionKind: "app-slot",
      slotName: "projects.portal",
      sortOrder: 5,
      heading: `${projLabel} Portal`,
    });

    const roadmapRes = await ui.dispatchIntent("site.createPage", {
      alias: "#roadmap",
      slug: "roadmap",
      headline: "Roadmap",
      tagline: `Live feature delivery matrix for ${projLabel}`,
      theme: "storefront",
      fontStyle: "sans",
      layoutWidth: "wide",
      accentColor: "#4338ca",
      navOrder: 2,
      status: "published",
    });
    const roadmapId = roadmapRes?.event?.id || "#roadmap";
    await ui.dispatchIntent("site.createSection", {
      alias: "#project-roadmap-ledger",
      pageRef: roadmapId,
      sectionKind: "register-view",
      sourceRegisterId: "projects.featureLedger",
      sortOrder: 10,
      heading: "Feature Completion Register",
    });
    await ui.dispatchIntent("site.createSection", {
      alias: "#project-roadmap-lanes",
      pageRef: roadmapId,
      sectionKind: "entity-view",
      sourceEntityId: "projects.feature",
      layoutStyle: "lanes",
      filterMode: "all",
      maxItems: 50,
      actionIntentId: "none",
      sortOrder: 20,
      heading: "Capabilities by Build Phase",
    });

    const releasesRes = await ui.dispatchIntent("site.createPage", {
      alias: "#releases",
      slug: "releases",
      headline: "Deployment Log",
      tagline: `Verified deployments & rollout ledger for ${projLabel}`,
      theme: "swiss",
      fontStyle: "mono",
      layoutWidth: "wide",
      accentColor: "#0f766e",
      navOrder: 3,
      status: "published",
    });
    const releasesId = releasesRes?.event?.id || "#releases";
    await ui.dispatchIntent("site.createSection", {
      alias: "#project-releases-ledger",
      pageRef: releasesId,
      sectionKind: "register-view",
      sourceRegisterId: "projects.deploymentLedger",
      sortOrder: 10,
      heading: "Deployment Rollout Register",
    });
    await ui.dispatchIntent("site.createSection", {
      alias: "#project-releases-cards",
      pageRef: releasesId,
      sectionKind: "entity-view",
      sourceEntityId: "projects.deployment",
      layoutStyle: "cards",
      filterMode: "all",
      maxItems: 50,
      actionIntentId: "none",
      sortOrder: 20,
      heading: "Recorded Edge Versions",
    });

    ui.toast(`Published Development Project Site at /s/${state.cellId}!`, "success");
    await ui.switchShell?.("site", false, "home");
    ui.renderView();
  } catch (err) {
    ui.toast(err?.message || "Could not publish Project Site.", "error");
    if (btn) {
      btn.disabled = false;
      btn.textContent = "🌐 Project Site";
    }
  } finally {
    uiState.publishingSite = false;
  }
}

function registerProjectsUI() {
  const ui = getUI();
  if (!ui) return;

  ui.injectStyle("app-projects-css", PROJECTS_CSS);

  ui.registerAppSurface?.("projects", {
    canvasMode: "wide",
    accent: "#4338ca",
    accentDark: "#818cf8",
  });

  ui.registerEntityUpdateSpec?.("projects.project", {
    intentId: "projects.updateProject",
    idField: "projectId",
  });
  ui.registerEntityUpdateSpec?.("projects.feature", {
    intentId: "projects.updateFeature",
    idField: "featureId",
  });
  ui.registerEntityUpdateSpec?.("projects.deployment", {
    intentId: "projects.updateDeployment",
    idField: "deploymentId",
  });
  ui.registerEntityUpdateSpec?.("projects.note", {
    intentId: "projects.updateDeploymentNote",
    idField: "noteId",
  });

  ui.registerShellTopicBridge?.("projects.project", {
    shellId: "projects",
    tabNames: ["home", "deployments", "features", "notes", "ledgers"],
  });

  ui.registerRecordActions?.("projects.deployment", "projects-deploy-actions", (rec) => {
    const actions = [
      {
        label: "+ Add Note",
        intentId: "projects.addDeploymentNote",
        prefill: {
          projectRef: rec.data?.projectRef || "",
          deploymentRef: rec.id,
          noteKind: "release-note",
        },
      },
    ];
    if (rec.data?.status === "live") {
      actions.push({
        label: "Verify Build",
        intentId: "projects.verifyDeployment",
        prefill: {
          deploymentId: rec.id,
          nextStatus: "verified",
        },
      });
    }
    return actions;
  });

  ui.registerRecordActions?.("projects.project", "projects-project-actions", (rec) => [
    {
      label: "+ Log Deployment",
      intentId: "projects.logDeployment",
      prefill: {
        projectRef: rec.id,
        environment: "production",
        status: "live",
      },
    },
    {
      label: "+ Add Feature",
      intentId: "projects.addFeature",
      prefill: {
        projectRef: rec.id,
        status: "in-progress",
      },
    },
  ]);

  ui.registerInspectorRenderer?.("projects.deployment", (rec, _def, state) => {
    const esc = ui.escapeHtml;
    const notes = Object.values(state.projection?.entities?.["projects.note"] || {}).filter(
      (n) => String(n.data?.deploymentRef || "") === rec.id,
    );
    const projAlias = ui.resolveRefAlias("projects.project", rec.data?.projectRef);
    return `
      <div style="display:flex;flex-direction:column;gap:0.65rem;margin-block-end:0.75rem">
        <div class="row-actions-cell" style="flex-wrap:wrap;gap:0.35rem">
          <span class="badge mono">${esc(projAlias)}</span>
          <span class="badge">${esc(rec.data?.environment || "production")}</span>
          <span class="${statusBadgeClass(rec.data?.status)}">${esc(rec.data?.status || "live")}</span>
          ${rec.data?.releaseTag ? `<span class="badge mono">${esc(rec.data.releaseTag)}</span>` : ""}
        </div>
        <div style="font-weight:750">${esc(rec.data?.headline || "")}</div>
        ${rec.data?.versionId ? `<div class="activity-meta mono">Version ID: ${esc(rec.data.versionId)}</div>` : ""}
        ${rec.data?.releaseNotes ? `<div class="proj-deploy-notes-box">${esc(rec.data.releaseNotes)}</div>` : ""}
        ${
          notes.length > 0
            ? `<div class="proj-linked-notes-list">
                <span class="activity-meta" style="font-weight:800;text-transform:uppercase;font-size:0.7rem">Linked Notes (${notes.length})</span>
                ${notes
                  .map(
                    (n) => `<div class="proj-linked-note-item">
                      <div class="row-actions-cell" style="gap:0.35rem"><strong class="mono">${esc(n.data?.alias || "#note")}</strong><span class="badge">${esc(n.data?.noteKind || "note")}</span></div>
                      <div style="font-weight:700;font-size:0.83rem">${esc(n.data?.summary || "")}</div>
                      <div class="activity-meta" style="color:var(--text)">${esc(n.data?.body || "")}</div>
                    </div>`,
                  )
                  .join("")}
              </div>`
            : ""
        }
      </div>`;
  });

  ui.registerCanvasWidget?.("projects-deployments", {
    title: "Projects & Deployment Log",
    defaultSpan: 2,
    appliesTo: (st) => Boolean(st?.schema?.entities?.["projects.project"]),
    render(state) {
      const esc = ui.escapeHtml;
      const proj = getActiveProject(state);
      if (!proj) {
        return `<div style="display:flex;align-items:center;justify-content:space-between;gap:0.75rem;flex-wrap:wrap">
          <span class="activity-meta">No projects tracked in this space yet.</span>
          <button type="button" class="btn btn-primary btn-sm" data-widget-open-projects="1">Open Projects</button>
        </div>`;
      }
      const deploys = sortDeploymentsDesc(
        Object.values(state.projection?.entities?.["projects.deployment"] || {}).filter(
          (d) => String(d.data?.projectRef || "") === proj.id,
        ),
      ).slice(0, 4);
      return `
        <div style="display:flex;flex-direction:column;gap:0.6rem">
          <div class="row-actions-cell" style="justify-content:space-between;flex-wrap:wrap">
            <div class="row-actions-cell" style="gap:0.4rem">
              <strong class="mono">${esc(proj.data?.alias || "#project")}</strong>
              ${proj.data?.currentVersion ? `<span class="badge badge-ok mono">${esc(proj.data.currentVersion)}</span>` : ""}
            </div>
            <button type="button" class="btn btn-secondary btn-sm" data-nav="entity:projects.project">Deployment Log →</button>
          </div>
          ${deploys
            .map(
              (d) => `<div class="row-actions-cell" style="justify-content:space-between;padding:0.42rem 0.6rem;border-radius:10px;border:1px solid var(--border);background:var(--bg)">
                <div style="min-inline-size:0">
                  <span class="mono" style="font-weight:750">${esc(d.data?.deployCode || d.id)}</span>
                  <span class="activity-meta"> · ${esc(d.data?.headline || "")}</span>
                </div>
                <span class="${statusBadgeClass(d.data?.status)}">${esc(d.data?.status || "live")}</span>
              </div>`,
            )
            .join("")}
        </div>`;
    },
    mount(el) {
      el.querySelector("[data-widget-open-projects]")?.addEventListener("click", () => {
        ui.navigateTo("entity:projects.project");
      });
    },
  });

  ui.registerSlot("projects-cockpit", {
    label: "Project Cockpit",
    appliesTo: (def) =>
      def.id === "projects.project" ||
      def.id === "projects.deployment" ||
      def.id === "projects.feature" ||
      def.id === "projects.note",
    render(entityId) {
      if (entityId === "projects.deployment") uiState.activeSectionTab = "deployments";
      else if (entityId === "projects.feature") uiState.activeSectionTab = "features";
      else if (entityId === "projects.note") uiState.activeSectionTab = "notes";
      return renderProjectsCockpitHtml(ui, ui.getState(), uiState.activeSectionTab);
    },
    mount(root) {
      wireProjectsCockpit(root, ui);
    },
  });

  ui.registerViewOverride?.("projects.project", "projects-cockpit");
  ui.registerViewOverride?.("projects.deployment", "projects-cockpit");

  ui.registerInboxProvider("projects", (state, push) => {
    const deployments = Object.values(state.projection?.entities?.["projects.deployment"] || {});
    for (const dep of deployments) {
      const st = String(dep.data?.status || "");
      const code = String(dep.data?.deployCode || dep.id);
      const projAlias = ui.resolveRefAlias("projects.project", dep.data?.projectRef);
      if (st === "degraded" || st === "rolled-back") {
        push({
          id: `projects:dep-alert:${dep.id}`,
          key: `projects:dep-alert:${dep.id}:${st}`,
          priority: "urgent",
          score: 94,
          entityId: "projects.deployment",
          recordId: dep.id,
          entityLabel: "Deployments",
          title: `${projAlias} ${code} is ${st}`,
          reason: String(dep.data?.headline || "Requires engineering follow-up."),
          meta: String(dep.data?.versionId || "").slice(0, 8),
        });
      } else if (st === "live") {
        push({
          id: `projects:dep-verify:${dep.id}`,
          key: `projects:dep-verify:${dep.id}`,
          priority: "todo",
          score: 68,
          entityId: "projects.deployment",
          recordId: dep.id,
          entityLabel: "Deployments",
          title: `Verify live deployment ${code} (${projAlias})`,
          reason: String(dep.data?.headline || "Run post-deploy smoke verification."),
          meta: String(dep.data?.releaseTag || ""),
          primaryAction: {
            label: "Verify",
            intentId: "projects.verifyDeployment",
            payload: {
              deploymentId: dep.id,
              nextStatus: "verified",
              effectiveDate: ui.todayIso(),
            },
          },
        });
      }
    }

    const features = Object.values(state.projection?.entities?.["projects.feature"] || {});
    for (const feat of features) {
      if (String(feat.data?.status || "") === "in-progress") {
        const projAlias = ui.resolveRefAlias("projects.project", feat.data?.projectRef);
        push({
          id: `projects:feat-wip:${feat.id}`,
          key: `projects:feat-wip:${feat.id}`,
          priority: "todo",
          score: 58,
          entityId: "projects.feature",
          recordId: feat.id,
          entityLabel: "Features",
          title: `In progress: ${feat.data?.alias || "#feature"} (${projAlias})`,
          reason: String(feat.data?.summary || ""),
          meta: String(feat.data?.phaseTag || ""),
        });
      }
    }
  });

  // =========================================================================
  // WHOLE-UI SHELL: Projects, Features & Deployment Log Experience
  // =========================================================================
  ui.registerShell?.("projects", {
    appId: "projects",
    label: "Projects & Deploys",
    tagline: "Projects, Cloudflare Workers deployment logs, feature roadmaps & linked release notes",
    priority: 91,
    accent: "#4338ca",
    accentDark: "#818cf8",
    claimedEntities: [
      "projects.project",
      "projects.deployment",
      "projects.feature",
      "projects.note",
    ],
    appliesTo: (st) => Boolean(st?.schema?.entities?.["projects.project"]),
    render(state, ctx) {
      const esc = ui.escapeHtml;
      const ents = state.schema?.entities || {};
      let activeTab = ctx.tab || "home";
      let mountView = "";

      if (ctx.requestedView) {
        if (ctx.requestedView === "entity:projects.project") activeTab = "home";
        else if (ctx.requestedView === "entity:projects.deployment") activeTab = "deployments";
        else if (ctx.requestedView === "entity:projects.feature") activeTab = "features";
        else if (ctx.requestedView === "entity:projects.note") activeTab = "notes";
        else if (ctx.requestedView === "registers") {
          activeTab = "registers";
          mountView = "registers";
        } else {
          activeTab = `ext:${ctx.requestedView}`;
          mountView = ctx.requestedView;
        }
      } else if (activeTab === "registers") {
        mountView = "registers";
      } else if (!["home", "deployments", "features", "notes", "ledgers", "registers"].includes(activeTab)) {
        activeTab = "home";
      }

      let forcedSection = "";
      if (!mountView) {
        if (activeTab === "features") forcedSection = "features";
        else if (activeTab === "notes") forcedSection = "notes";
        else if (activeTab === "ledgers") forcedSection = "ledgers";
        else forcedSection = "deployments";
        uiState.activeSectionTab = forcedSection;
      }

      const projCount = Object.keys(state.projection?.entities?.["projects.project"] || {}).length;
      const depCount = Object.keys(state.projection?.entities?.["projects.deployment"] || {}).length;
      const featCount = Object.keys(state.projection?.entities?.["projects.feature"] || {}).length;
      const noteCount = Object.keys(state.projection?.entities?.["projects.note"] || {}).length;

      return `
        <div class="projects-os-shell has-bottom-nav" data-projects-mount="${esc(mountView)}">
          <aside class="projects-os-sidebar" aria-label="Projects and deployments">
            <div style="display:flex;flex-direction:column;gap:0.8rem">
              <div class="projects-os-brand">
                <span class="projects-os-icon" aria-hidden="true">⌘</span>
                <div style="min-inline-size:0">
                  <div style="font-weight:820;font-size:0.9rem">Projects &amp; Deploys</div>
                  <div class="activity-meta" style="font-size:0.72rem">Release &amp; feature log</div>
                </div>
              </div>

              <nav class="projects-os-nav" aria-label="Project views">
                <button type="button" class="projects-os-nav-btn" data-shell-tab="home"${activeTab === "home" || activeTab === "deployments" ? ' aria-current="page"' : ""}>
                  <span>Deployment Log</span>
                  <span class="badge">${esc(depCount)}</span>
                </button>
                <button type="button" class="projects-os-nav-btn" data-shell-tab="features"${activeTab === "features" ? ' aria-current="page"' : ""}>
                  <span>Features &amp; Roadmap</span>
                  <span class="badge">${esc(featCount)}</span>
                </button>
                <button type="button" class="projects-os-nav-btn" data-shell-tab="notes"${activeTab === "notes" ? ' aria-current="page"' : ""}>
                  <span>Deployment Notes</span>
                  <span class="badge">${esc(noteCount)}</span>
                </button>
                <button type="button" class="projects-os-nav-btn" data-shell-tab="ledgers"${activeTab === "ledgers" ? ' aria-current="page"' : ""}>
                  <span>Architecture &amp; Specs</span>
                  <span class="badge">${esc(projCount)}</span>
                </button>
                <button type="button" class="projects-os-nav-btn" data-shell-tab="registers"${activeTab === "registers" ? ' aria-current="page"' : ""}>
                  <span>Rollout Registers</span>
                </button>
              </nav>
            </div>
          </aside>

          <div style="display:flex;flex-direction:column;min-inline-size:0">
            <nav class="projects-os-mobile-bar" aria-label="Projects quick sections">
              <button type="button" class="filter-pill" data-shell-tab="home"${activeTab === "home" || activeTab === "deployments" ? ' aria-current="page"' : ""}>Deployments (${esc(depCount)})</button>
              <button type="button" class="filter-pill" data-shell-tab="features"${activeTab === "features" ? ' aria-current="page"' : ""}>Features (${esc(featCount)})</button>
              <button type="button" class="filter-pill" data-shell-tab="notes"${activeTab === "notes" ? ' aria-current="page"' : ""}>Notes (${esc(noteCount)})</button>
              <button type="button" class="filter-pill" data-shell-tab="registers"${activeTab === "registers" ? ' aria-current="page"' : ""}>Registers</button>
            </nav>

            <div id="projects-shell-stage" class="projects-os-stage shell-stage-container">
              ${mountView ? "" : renderProjectsCockpitHtml(ui, state, forcedSection)}
            </div>
          </div>
          <nav class="shell-bottom-nav" aria-label="Projects mobile navigation">
            <button type="button" data-shell-tab="home"${activeTab === "home" || activeTab === "deployments" ? ' aria-current="page"' : ""}>
              <span>Deploys</span>
            </button>
            <button type="button" data-shell-tab="features"${activeTab === "features" ? ' aria-current="page"' : ""}>
              <span>Features</span>
            </button>
            <button type="button" data-shell-tab="notes"${activeTab === "notes" ? ' aria-current="page"' : ""}>
              <span>Notes</span>
            </button>
            <button type="button" data-shell-tab="registers"${activeTab === "registers" ? ' aria-current="page"' : ""}>
              <span>Registers</span>
            </button>
          </nav>
        </div>`;
    },
    mount(root) {
      const mv = root.querySelector(".projects-os-shell")?.dataset?.projectsMount || "";
      const stage = root.querySelector("#projects-shell-stage");
      if (mv && stage) {
        ui.mountSurface?.(stage, mv);
      } else {
        wireProjectsCockpit(stage || root, ui);
      }
    },
  });

  // Sync initial portal angle from ?angle= query parameter or persisted preference
  try {
    const params = new URLSearchParams(location.search);
    if (params.get("angle")) {
      uiState.portalAngle = normalizeProjectSiteAngle(params.get("angle"));
    } else {
      const saved = localStorage.getItem("sc_proj_site_angle");
      if (saved) uiState.portalAngle = normalizeProjectSiteAngle(saved);
    }
  } catch { /* ignore */ }

  // Embeddable `site` app-slots owned by `projects` for Development Project Sites
  ui.registerSiteSection?.("projects.portal", {
    fullBleed: true,
    render(state, sec, ctx) {
      return renderProjectPortalSlotHtml(ui, state, sec, ctx);
    },
    mount(container, mountUi, mountState) {
      wireProjectSiteSlot(container, mountUi || ui, mountState || ui.getState());
    },
  });

  ui.registerSiteSection?.("projects.experience-chooser", {
    fullBleed: false,
    render(state, sec) {
      return renderProjectExperienceChooserHtml(ui, state, sec);
    },
    mount(container, mountUi, mountState) {
      wireProjectSiteSlot(container, mountUi || ui, mountState || ui.getState());
    },
  });

  ui.registerSiteSection?.("projects.scope-velocity", {
    fullBleed: false,
    render(state, sec) {
      return renderProjectScopeAndVelocityHtml(ui, state, sec);
    },
    mount(container, mountUi, mountState) {
      wireProjectSiteSlot(container, mountUi || ui, mountState || ui.getState());
    },
  });
}

export function mountUi(scope, scopedUi) {
  if (scope?.signal?.aborted || !scopedUi) return;
  _scopedUi = scopedUi;
  scope?.trackDisposer?.(() => {
    if (_scopedUi === scopedUi) _scopedUi = null;
  });
  registerProjectsUI(scope);
}

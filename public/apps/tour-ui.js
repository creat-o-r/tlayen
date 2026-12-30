// Tours, Stops, Stays & Direct-Settlement Bookings (`tour`)
// Exact-copy UI of The Great Kiwi Permaculture Tour 2027 integrated seamlessly into #spatial-topbar
// + embeddable `site` app-slots (`tour.website`, `tour.map`, `tour.rollout`).

/** @type {any} */
let _scopedUi = null;
function getTourUI() {
  return _scopedUi;
}

const TOUR_FEATURES = [
  "Syntropic Agroforestry",
  "Food Forests",
  "Zone 0–5 Designs",
  "Bio-intensive Market Gardens",
  "Earthworks/Swales",
  "Natural Building/Strawbale",
  "Animal Integration",
  "Greywater/Composting Toilets",
  "Rongoā Māori",
];

const TOUR_ACTIVITY_TYPES = [
  "Guided Tour",
  "Hands-on Workbee",
  "Interactive Workshop",
  "Open Garden",
  "Shared Meal",
];

const TOUR_PRICING_MODELS = [
  "Free",
  "Koha",
  "Fixed Paid Ticket",
  "Seed/Produce Swap",
];

const TOUR_TRAVEL_STYLES = [
  { id: "Campervan", label: "Campervan", emoji: "🚐" },
  { id: "Tent & Car", label: "Tent & Car", emoji: "⛺" },
  { id: "Carpooler / Hitchhiker", label: "Carpooler", emoji: "🚗" },
  { id: "Bicycle / Transit", label: "Bicycle / Tr...", emoji: "🚲" },
  { id: "Homestay", label: "Homestay", emoji: "🏡" },
];

const NZ_BANKS = [
  "ANZ",
  "ASB",
  "BNZ",
  "Kiwibank",
  "Westpac",
  "TSB",
  "The Co-operative Bank",
];

// Inline crisp Lucide-style SVG icons matching the original Tour Planner
const KT_ICONS = {
  sprout: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 20h10"/><path d="M10 20c5.5-2.5.8-6.4 3-10"/><path d="M9.5 9.4c1.1.8 1.8 2.2 2.3 3.7-2 .4-3.5.4-4.8-.3-1.2-.6-2.3-1.9-3-4.2 2.8-.5 4.4 0 5.5.8z"/><path d="M14.1 6a7 7 0 0 0-1.1 4c1.9-.1 3.3-.6 4.3-1.4 1-1 1.6-2.3 1.7-4.6-2.7.1-4 1-4.9 2z"/></svg>`,
  compass: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>`,
  pin: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>`,
  calendar: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="18" height="18" x="3" y="4" rx="2"/><line x1="16" x2="16" y1="2" y2="6"/><line x1="8" x2="8" y1="2" y2="6"/><line x1="3" x2="21" y1="10" y2="10"/></svg>`,
  chat: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>`,
  user: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
  shield: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10"/><path d="m9 12 2 2 4-4"/></svg>`,
  invite: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="19" x2="19" y1="8" y2="14"/><line x1="22" x2="16" y1="11" y2="11"/></svg>`,
  clock: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`,
  search: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>`,
  bed: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 4v16"/><path d="M2 8h18a2 2 0 0 1 2 2v10"/><path d="M2 17h20"/><path d="M6 8v9"/></svg>`,
  sliders: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="4" x2="4" y1="21" y2="14"/><line x1="4" x2="4" y1="10" y2="3"/><line x1="12" x2="12" y1="21" y2="12"/><line x1="12" x2="12" y1="8" y2="3"/><line x1="20" x2="20" y1="21" y2="16"/><line x1="20" x2="20" y1="12" y2="3"/><line x1="2" x2="6" y1="14" y2="14"/><line x1="10" x2="14" y1="8" y2="8"/><line x1="18" x2="22" y1="16" y2="16"/></svg>`,
  trash: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>`,
  ticket: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M13 5v2"/><path d="M13 17v2"/><path d="M13 11v2"/></svg>`,
  check: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>`,
  plus: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="M12 5v14"/></svg>`,
  alert: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" x2="12" y1="8" y2="12"/><line x1="12" x2="12.01" y1="16" y2="16"/></svg>`,
};

const TOUR_SPROUT_DATA_URI = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23FFFFFF' stroke-width='2.1' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M7 20h10'/%3E%3Cpath d='M10 20c5.5-2.5.8-6.4 3-10'/%3E%3Cpath d='M9.5 9.4c1.1.8 1.8 2.2 2.3 3.7-2 .4-3.5.4-4.8-.3-1.2-.6-2.3-1.9-3-4.2 2.8-.5 4.4 0 5.5.8z'/%3E%3Cpath d='M14.1 6a7 7 0 0 0-1.1 4c1.9-.1 3.3-.6 4.3-1.4 1-1 1.6-2.3 1.7-4.6-2.7.1-4 1-4.9 2z'/%3E%3C/svg%3E")`;

const TOUR_CSS = `
/* =========================================================================
   Exact-Copy Kiwi Permaculture Tour 2027 Top Nav inside #spatial-topbar
   ========================================================================= */
.app-shell[data-active-shell="tour"] #spatial-topbar {
  background: rgba(251, 248, 243, 0.96);
  border-block-end: 1px solid #E2DAC9;
  min-block-size: 3.5rem;
  padding-block: 0.4rem;
  padding-inline: 1rem;
  backdrop-filter: blur(12px);
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.65rem;
  overflow: visible;
}
.app-shell[data-active-shell="tour"] .topbar-left {
  display: flex;
  align-items: center;
  gap: 0.85rem;
  min-inline-size: 0;
  flex: 1 1 auto;
}
.app-shell[data-active-shell="tour"] .topbar-right {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-shrink: 0;
}
/* Hide non-tour platform widgets so Roadtrip, Chat & Profile NEVER clip */
.app-shell[data-active-shell="tour"] .brand-group,
.app-shell[data-active-shell="tour"] #switch-workspace-btn,
.app-shell[data-active-shell="tour"] #open-command-btn,
.app-shell[data-active-shell="tour"] #conn-badge,
.app-shell[data-active-shell="tour"] .header-peers-wrap,
.app-shell[data-active-shell="tour"] [data-topbar-widget]:not([data-topbar-widget="tour-right-nav"]) {
  display: none !important;
}
.app-shell[data-active-shell="tour"] #shell-switcher-btn {
  border-color: transparent;
  background: transparent;
  padding: 0.18rem 0.35rem;
  gap: 0.5rem;
  border-radius: 10px;
  flex-shrink: 0;
  max-inline-size: none !important;
}
.app-shell[data-active-shell="tour"] #shell-switcher-btn:hover {
  background: #F2ECE0;
}
/* Render sprout SVG via ::after so inline background-color never erases it */
.app-shell[data-active-shell="tour"] #shell-switcher-dot {
  inline-size: 2rem;
  block-size: 2rem;
  border-radius: 10px;
  background: #2D5A27 !important;
  display: grid;
  place-items: center;
  flex-shrink: 0;
  position: relative;
}
.app-shell[data-active-shell="tour"] #shell-switcher-dot::after {
  content: "";
  display: block;
  inline-size: 18px;
  block-size: 18px;
  background: ${TOUR_SPROUT_DATA_URI} center / contain no-repeat;
}
.app-shell[data-active-shell="tour"] #shell-switcher-label {
  font-family: Georgia, "Iowan Old Style", "Fraunces", serif;
  font-weight: 700;
  font-size: 0.98rem;
  color: #1C2C19;
  max-inline-size: none;
  overflow: visible;
  text-overflow: clip;
  white-space: nowrap;
}
.app-shell[data-active-shell="tour"] #shell-switcher-btn::after {
  content: "2027";
  background: #C86446;
  color: #FFFFFF;
  font-size: 0.68rem;
  font-weight: 800;
  letter-spacing: 0.03em;
  padding: 0.16rem 0.48rem;
  border-radius: 999px;
  line-height: 1.1;
  flex-shrink: 0;
}
.app-shell[data-active-shell="tour"] #shell-switcher-btn .caret-glyph {
  display: none;
}
.app-shell[data-active-shell="tour"] #context-nav {
  display: flex !important;
  align-items: center;
  justify-content: center;
  flex: 1 1 auto;
  min-inline-size: 0;
}
.app-shell[data-active-shell="tour"] #context-domain-strip {
  display: inline-flex;
  align-items: center;
  overflow: visible;
}
@media (max-width: 1320px) {
  .app-shell[data-active-shell="tour"] #spatial-topbar {
    flex-wrap: wrap;
    row-gap: 0.45rem;
  }
  .app-shell[data-active-shell="tour"] .topbar-left {
    display: contents;
  }
  .app-shell[data-active-shell="tour"] #shell-switcher-btn {
    order: 1;
  }
  .app-shell[data-active-shell="tour"] .topbar-right {
    order: 2;
    margin-inline-start: auto;
  }
  .app-shell[data-active-shell="tour"] #context-nav {
    order: 3;
    flex: 1 1 100%;
    border-block-start: 1px solid #EAE2D3;
    padding-block-start: 0.4rem;
    justify-content: center;
  }
}
@media (max-width: 780px) {
  .app-shell[data-active-shell="tour"] #shell-switcher-label {
    max-inline-size: 11rem;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .app-shell[data-active-shell="tour"] #context-nav,
  .app-shell[data-active-shell="tour"] .kt-mode-group {
    display: none !important;
  }
}

.kt-nav-group {
  display: inline-flex;
  align-items: center;
  gap: 0.16rem;
  padding: 3px;
  border-radius: 13px;
  background: #F4EFE6;
  border: 1px solid #E2DAC9;
}
.kt-nav-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.38rem;
  border: none;
  background: transparent;
  color: #30402D;
  font: inherit;
  font-size: 0.8rem;
  font-weight: 600;
  padding: 0.4rem 0.68rem;
  border-radius: 10px;
  cursor: pointer;
  white-space: nowrap;
  line-height: 1.1;
  transition: background 0.14s ease, color 0.14s ease;
}
.kt-nav-pill:hover {
  background: #EAE2D3;
  color: #1C2C19;
}
.kt-nav-pill[aria-current="page"],
.kt-nav-pill[aria-pressed="true"] {
  background: #2D5A27;
  color: #FFFFFF;
  box-shadow: 0 1px 3px rgba(28, 44, 25, 0.18);
}
.kt-nav-count-terra {
  display: inline-grid;
  place-items: center;
  min-inline-size: 1.16rem;
  block-size: 1.16rem;
  padding-inline: 0.28rem;
  border-radius: 999px;
  background: #C86446;
  color: #FFFFFF;
  font-size: 0.66rem;
  font-weight: 800;
  line-height: 1;
}
.kt-right-nav-wrap {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
}
.kt-profile-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  border: 1px solid #DED5C4;
  background: #FFFFFF;
  color: #242E21;
  border-radius: 12px;
  padding: 0.36rem 0.68rem;
  font: inherit;
  font-size: 0.8rem;
  font-weight: 650;
  cursor: pointer;
  white-space: nowrap;
}
.kt-profile-pill:hover {
  background: #F2ECE0;
}
.kt-profile-pill[aria-current="page"] {
  border-color: #2D5A27;
  background: #E8F0E6;
}
.kt-profile-badge {
  background: #E8F0E6;
  color: #2D5A27;
  font-size: 0.72rem;
  font-weight: 700;
  padding: 0.14rem 0.45rem;
  border-radius: 7px;
  max-inline-size: 6.5rem;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* =========================================================================
   Main Tour Parchment / Sage / Terracotta Theme (Exact Copy)
   ========================================================================= */
.kt-root {
  --kt-bg: #FBF8F3;
  --kt-bg-soft: #FAF7F0;
  --kt-surface: #FFFFFF;
  --kt-hover: #F2ECE0;
  --kt-sage-soft: #E8F0E6;
  --kt-sage-border: #C9DBC2;
  --kt-accent: #2D5A27;
  --kt-accent-dark: #20401B;
  --kt-mint: #A8D59D;
  --kt-terra: #C86446;
  --kt-ink: #1C2C19;
  --kt-text: #242E21;
  --kt-muted: #52634F;
  --kt-muted-soft: #6A8064;
  --kt-border: #DED5C4;
  --kt-border-soft: #E7DFC8;
  --kt-serif: Georgia, "Iowan Old Style", "Fraunces", serif;
  --kt-sans: system-ui, -apple-system, "Segoe UI", "Plus Jakarta Sans", sans-serif;

  background: var(--kt-bg);
  color: var(--kt-text);
  font-family: var(--kt-sans);
  min-block-size: calc(100dvh - 3.5rem);
  display: flex;
  flex-direction: column;
  inline-size: 100%;
  min-inline-size: 0;
}
.kt-root.is-visitor {
  min-block-size: 100dvh;
}
.kt-visitor-header {
  position: sticky;
  inset-block-start: 0;
  z-index: 30;
  background: rgba(251, 248, 243, 0.96);
  backdrop-filter: blur(12px);
  border-block-end: 1px solid #E2DAC9;
  padding: 0.55rem 1.15rem;
}
.kt-visitor-header-inner {
  max-inline-size: 1380px;
  margin-inline: auto;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.55rem 0.9rem;
}
.kt-brand {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  border: none;
  background: transparent;
  color: var(--kt-ink);
  cursor: pointer;
  padding: 0;
  font: inherit;
}
.kt-brand-mark {
  inline-size: 2rem;
  block-size: 2rem;
  border-radius: 10px;
  background: #2D5A27;
  color: #FFFFFF;
  display: grid;
  place-items: center;
  flex-shrink: 0;
}
.kt-brand-title {
  font-family: var(--kt-serif);
  font-weight: 700;
  font-size: 0.98rem;
  color: var(--kt-ink);
}
.kt-main {
  flex: 1;
  max-inline-size: 1240px;
  inline-size: 100%;
  margin-inline: auto;
  padding: 1.5rem 1.25rem 3.5rem;
  display: flex;
  flex-direction: column;
  gap: 1.45rem;
  min-inline-size: 0;
}
.kt-live-dot {
  inline-size: 7px;
  block-size: 7px;
  border-radius: 999px;
  background: #22c55e;
  display: inline-block;
  flex-shrink: 0;
}
.kt-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.38rem;
  border-radius: 11px;
  padding: 0.52rem 0.98rem;
  font: inherit;
  font-size: 0.84rem;
  font-weight: 650;
  cursor: pointer;
  border: 1px solid var(--kt-border);
  background: var(--kt-surface);
  color: var(--kt-ink);
  text-decoration: none;
  white-space: nowrap;
}
.kt-btn:hover { background: var(--kt-hover); }
.kt-btn-primary {
  background: #2D5A27;
  border-color: #2D5A27;
  color: #FFFFFF;
}
.kt-btn-primary:hover { background: #20401B; }
.kt-btn-soft {
  background: var(--kt-sage-soft);
  border-color: var(--kt-sage-border);
  color: #2D5A27;
}
.kt-btn-terra {
  background: var(--kt-terra);
  border-color: var(--kt-terra);
  color: #FFFFFF;
}
.kt-btn-sm { padding: 0.34rem 0.68rem; font-size: 0.78rem; border-radius: 9px; }
.kt-btn-danger { background: #fef2f2; border-color: #fecaca; color: #991b1b; }
.kt-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  padding: 0.24rem 0.68rem;
  border-radius: 999px;
  background: var(--kt-sage-soft);
  border: 1px solid var(--kt-sage-border);
  color: #2D5A27;
  font-size: 0.72rem;
  font-weight: 700;
}
.kt-pill-terra { background: #faeee9; border-color: #ecc6b8; color: #9e462d; }
.kt-pill-warn { background: #fef3c7; border-color: #f59e0b; color: #92400e; }
.kt-pill-dark { background: rgba(28, 44, 25, 0.88); border-color: transparent; color: #FFFFFF; }

.kt-hero-orig {
  text-align: center;
  padding: 2.8rem 1.2rem 1.9rem;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1.05rem;
}
.kt-hero-orig h1 {
  margin: 0;
  font-family: var(--kt-serif);
  font-size: clamp(2.2rem, 5vw, 3.65rem);
  line-height: 1.07;
  letter-spacing: -0.025em;
  color: var(--kt-ink);
}
.kt-hero-orig h1 em {
  color: #2D5A27;
  font-style: italic;
}
.kt-hero-sub {
  margin: 0;
  max-inline-size: 56ch;
  font-size: 1.04rem;
  line-height: 1.56;
  color: var(--kt-muted);
}
.kt-zero-pill {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 0.42rem;
  padding: 0.46rem 0.96rem;
  border-radius: 999px;
  background: var(--kt-surface);
  border: 1px solid var(--kt-border);
  font-size: 0.8rem;
  color: var(--kt-muted);
}
.kt-zero-pill strong {
  color: #244A1F;
  display: inline-flex;
  align-items: center;
  gap: 0.28rem;
}

.kt-next-card {
  background: var(--kt-surface);
  border: 1px solid var(--kt-border);
  border-inline-start: 4px solid #C86446;
  border-radius: 16px;
  padding: 1.1rem 1.35rem;
  max-inline-size: 920px;
  inline-size: 100%;
  margin-inline: auto;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  box-shadow: 0 4px 18px rgba(28, 44, 25, 0.05);
}
.kt-cd-colon-wrap {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  padding: 0.56rem 0.9rem;
  border-radius: 12px;
  background: var(--kt-bg-soft);
  border: 1px solid var(--kt-border);
}
.kt-cd-unit { text-align: center; min-inline-size: 2.3rem; }
.kt-cd-num { font-family: var(--kt-serif); font-size: 1.35rem; font-weight: 700; color: #2D5A27; line-height: 1.05; }
.kt-cd-lbl { font-size: 0.6rem; font-weight: 700; text-transform: uppercase; color: var(--kt-muted-soft); letter-spacing: 0.04em; }
.kt-cd-colon { color: #C86446; font-weight: 800; font-size: 1rem; margin-block-end: 0.7rem; }

.kt-rollout-strip {
  display: flex;
  gap: 0.62rem;
  overflow-x: auto;
  padding-block-end: 0.35rem;
  scrollbar-width: thin;
}
.kt-leg-card {
  flex: 0 0 185px;
  text-align: left;
  background: var(--kt-surface);
  border: 1px solid var(--kt-border);
  border-radius: 13px;
  padding: 0.78rem 0.85rem;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 0.28rem;
  color: var(--kt-text);
}
.kt-leg-card:hover { background: var(--kt-hover); }
.kt-leg-card[aria-pressed="true"] { border-color: #2D5A27; background: var(--kt-sage-soft); box-shadow: 0 0 0 1px #2D5A27; }

.kt-panel {
  background: var(--kt-surface);
  border: 1px solid var(--kt-border);
  border-radius: 18px;
  padding: 1.25rem;
  display: flex;
  flex-direction: column;
  gap: 1.05rem;
  box-shadow: 0 2px 10px rgba(28, 44, 25, 0.04);
}
.kt-filter-card {
  background: var(--kt-surface);
  border: 1px solid var(--kt-border);
  border-radius: 16px;
  padding: 0.95rem 1.05rem;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
.kt-filter-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.55rem;
  align-items: center;
}
.kt-search-wrap {
  position: relative;
  flex: 1;
  min-inline-size: 220px;
}
.kt-search-wrap svg {
  position: absolute;
  inset-inline-start: 0.75rem;
  inset-block-start: 50%;
  transform: translateY(-50%);
  color: var(--kt-muted-soft);
  pointer-events: none;
}
.kt-search-wrap input {
  inline-size: 100%;
  padding-inline-start: 2.25rem;
}
.kt-input, .kt-select, .kt-textarea {
  font: inherit;
  font-size: 0.85rem;
  padding: 0.48rem 0.74rem;
  border-radius: 10px;
  border: 1px solid var(--kt-border);
  background: var(--kt-bg-soft);
  color: var(--kt-text);
}
.kt-input:focus, .kt-select:focus, .kt-textarea:focus {
  outline: 2px solid #2D5A27;
  outline-offset: 1px;
}
.kt-filter-drawer {
  border-block-start: 1px solid var(--kt-border-soft);
  padding-block-start: 0.85rem;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr));
  gap: 0.9rem;
}
.kt-filter-group-title {
  font-size: 0.7rem;
  font-weight: 800;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: var(--kt-muted);
  margin-block-end: 0.42rem;
}
.kt-filter-chip {
  font: inherit;
  font-size: 0.74rem;
  font-weight: 600;
  padding: 0.28rem 0.62rem;
  border-radius: 999px;
  border: 1px solid var(--kt-border);
  background: var(--kt-bg-soft);
  color: var(--kt-text);
  cursor: pointer;
}
.kt-filter-chip[aria-pressed="true"] {
  background: #2D5A27;
  border-color: #2D5A27;
  color: #FFFFFF;
}

.kt-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 340px), 1fr));
  gap: 1.15rem;
}
.kt-card {
  background: var(--kt-surface);
  border: 1px solid var(--kt-border);
  border-radius: 18px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  box-shadow: 0 2px 10px rgba(28, 44, 25, 0.04);
}
.kt-card-cover {
  block-size: 220px;
  background: linear-gradient(135deg, #2D5A27 0%, #4A7A42 58%, #C86446 100%);
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 0.82rem;
  color: #FFFFFF;
  overflow: hidden;
}
.kt-card-cover img {
  position: absolute;
  inset: 0;
  inline-size: 100%;
  block-size: 100%;
  object-fit: cover;
}
.kt-card-cover::after {
  content: "";
  position: absolute;
  inset-inline: 0;
  inset-block-end: 0;
  block-size: 52%;
  background: linear-gradient(to top, rgba(20, 32, 18, 0.82) 0%, rgba(20, 32, 18, 0) 100%);
  pointer-events: none;
}
.kt-card-cover > * {
  position: relative;
  z-index: 2;
}
.kt-trip-circle {
  inline-size: 2rem;
  block-size: 2rem;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.65);
  background: rgba(255, 255, 255, 0.94);
  color: #1C2C19;
  display: grid;
  place-items: center;
  cursor: pointer;
  flex-shrink: 0;
}
.kt-trip-circle.is-saved {
  background: #d97706;
  border-color: #d97706;
  color: #FFFFFF;
}
.kt-card-pad {
  padding: 1.05rem 1.15rem;
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  flex: 1;
}
.kt-card-title {
  margin: 0;
  font-family: var(--kt-serif);
  font-size: 1.2rem;
  line-height: 1.22;
  color: var(--kt-ink);
}
.kt-chips { display: flex; flex-wrap: wrap; gap: 0.3rem; }
.kt-chip {
  font-size: 0.71rem;
  font-weight: 600;
  padding: 0.2rem 0.54rem;
  border-radius: 999px;
  background: var(--kt-sage-soft);
  border: 1px solid var(--kt-sage-border);
  color: #2D5A27;
}
.kt-chip-neutral {
  background: var(--kt-bg-soft);
  border-color: var(--kt-border-soft);
  color: var(--kt-muted);
}

.kt-detail-banner-warn {
  background: #fef9ec;
  border: 1px solid #d97706;
  border-radius: 14px;
  padding: 0.9rem 1.1rem;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  color: #78350f;
}
.kt-detail-hero {
  block-size: 290px;
  border-radius: 18px;
  overflow: hidden;
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  padding: 1.5rem 1.65rem;
  background: linear-gradient(135deg, #1C2C19 0%, #2D5A27 65%, #C86446 100%);
  color: #FFFFFF;
}
.kt-detail-hero img {
  position: absolute;
  inset: 0;
  inline-size: 100%;
  block-size: 100%;
  object-fit: cover;
}
.kt-detail-hero::after {
  content: "";
  position: absolute;
  inset-inline: 0;
  inset-block-end: 0;
  block-size: 62%;
  background: linear-gradient(to top, rgba(16, 26, 15, 0.88) 0%, rgba(16, 26, 15, 0) 100%);
  pointer-events: none;
}
.kt-detail-hero > * { position: relative; z-index: 2; }
.kt-detail-hero h1 {
  margin: 0.3rem 0 0;
  font-family: var(--kt-serif);
  font-size: clamp(1.75rem, 3.6vw, 2.55rem);
  color: #FFFFFF;
}
.kt-avatar-circle {
  inline-size: 3.8rem;
  block-size: 3.8rem;
  border-radius: 999px;
  border: 2px solid #2D5A27;
  background: var(--kt-sage-soft);
  color: #2D5A27;
  display: grid;
  place-items: center;
  font-family: var(--kt-serif);
  font-size: 1.35rem;
  font-weight: 700;
  overflow: hidden;
  flex-shrink: 0;
}
.kt-avatar-circle img { inline-size: 100%; block-size: 100%; object-fit: cover; }
.kt-sub-box {
  background: var(--kt-bg-soft);
  border: 1px solid var(--kt-border-soft);
  border-radius: 13px;
  padding: 0.9rem 1.05rem;
}
.kt-session-row {
  background: var(--kt-surface);
  border: 1px solid var(--kt-border);
  border-radius: 14px;
  padding: 0.95rem 1.1rem;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.kt-session-row.is-in { border-color: #2D5A27; box-shadow: 0 0 0 1px rgba(45, 90, 39, 0.14); }
.kt-session-row.is-out { opacity: 0.6; background: var(--kt-bg-soft); }
.kt-mode-switch {
  display: inline-flex;
  background: var(--kt-bg-soft);
  border: 1px solid var(--kt-border);
  border-radius: 999px;
  padding: 2px;
}
.kt-mode-switch button {
  border: none;
  background: transparent;
  color: var(--kt-muted);
  font: inherit;
  font-size: 0.76rem;
  font-weight: 700;
  padding: 0.28rem 0.68rem;
  border-radius: 999px;
  cursor: pointer;
}
.kt-mode-switch button[aria-pressed="true"] {
  background: #2D5A27;
  color: #FFFFFF;
}
.kt-sticky-bar {
  position: sticky;
  inset-block-end: 0;
  z-index: 20;
  background: rgba(255, 255, 255, 0.96);
  backdrop-filter: blur(8px);
  border: 1px solid var(--kt-border);
  border-radius: 14px;
  padding: 0.8rem 1.1rem;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.7rem;
}

.kt-map-layout {
  display: grid;
  grid-template-columns: minmax(300px, 1.2fr) minmax(300px, 0.85fr);
  gap: 1.15rem;
  align-items: start;
}
.kt-map-panel {
  background: #F1F6EE;
  border: 1px solid #D5E2CF;
  border-radius: 18px;
  padding: 0.9rem;
  position: relative;
}
.kt-map-svg { inline-size: 100%; max-block-size: 560px; display: block; margin-inline: auto; }
.kt-map-badge {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.28rem 0.7rem;
  border-radius: 999px;
  background: #FFFFFF;
  border: 1px solid var(--kt-border-soft);
  font-size: 0.72rem;
  font-weight: 700;
  color: var(--kt-ink);
  box-shadow: 0 2px 6px rgba(28, 44, 25, 0.06);
}

.kt-kpi-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 170px), 1fr));
  gap: 0.8rem;
}
.kt-kpi {
  background: var(--kt-surface);
  border: 1px solid var(--kt-border);
  border-radius: 13px;
  padding: 0.85rem 1rem;
}
.kt-kpi-val { font-family: var(--kt-serif); font-size: 1.45rem; font-weight: 700; color: var(--kt-ink); }
.kt-kpi-lbl { font-size: 0.7rem; font-weight: 700; color: var(--kt-muted-soft); text-transform: uppercase; letter-spacing: 0.04em; }

.kt-table-wrap { overflow-x: auto; border: 1px solid var(--kt-border); border-radius: 13px; background: var(--kt-surface); }
.kt-table { inline-size: 100%; border-collapse: collapse; font-size: 0.82rem; }
.kt-table th, .kt-table td { padding: 0.6rem 0.72rem; border-block-end: 1px solid var(--kt-border-soft); text-align: left; vertical-align: top; }
.kt-table th { background: var(--kt-bg-soft); font-size: 0.7rem; text-transform: uppercase; letter-spacing: 0.04em; color: var(--kt-muted); }

.kt-chat-shell {
  background: var(--kt-surface);
  border: 1px solid var(--kt-border);
  border-radius: 16px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  min-block-size: 460px;
}
.kt-chat-messages {
  flex: 1;
  padding: 0.95rem;
  overflow-y: auto;
  max-block-size: 430px;
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  background: var(--kt-bg-soft);
}
.kt-chat-msg {
  background: var(--kt-surface);
  border: 1px solid var(--kt-border-soft);
  border-radius: 11px;
  padding: 0.62rem 0.8rem;
}
.kt-form-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr)); gap: 0.7rem; }
.kt-field label { display: block; font-size: 0.74rem; font-weight: 700; color: var(--kt-muted); margin-block-end: 0.24rem; }
.kt-field .kt-input, .kt-field .kt-select, .kt-field .kt-textarea { inline-size: 100%; }

.kt-style-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.4rem 0.72rem;
  border-radius: 10px;
  border: 1px solid var(--kt-border);
  background: var(--kt-bg-soft);
  color: var(--kt-ink);
  font: inherit;
  font-size: 0.8rem;
  font-weight: 600;
  cursor: pointer;
}
.kt-style-pill[aria-pressed="true"] {
  background: var(--kt-sage-soft);
  border-color: #2D5A27;
  color: #2D5A27;
}

.kt-cta-banner {
  background: linear-gradient(135deg, #2D5A27 0%, #20401B 100%);
  color: #FFFFFF;
  border-radius: 20px;
  padding: 1.65rem 1.85rem;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}
.kt-footer {
  background: #F7F2E8;
  border-block-start: 1px solid var(--kt-border);
  color: var(--kt-muted);
  padding: 1.5rem 1.25rem 4.6rem;
  margin-block-start: auto;
}
.kt-root.is-visitor .kt-footer {
  padding-block-end: 8.2rem;
}
.kt-footer-inner {
  max-inline-size: 1240px;
  margin-inline: auto;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.85rem 1.2rem;
  font-size: 0.82rem;
}
.kt-foot-link {
  background: none;
  border: none;
  font: inherit;
  font-size: 0.82rem;
  cursor: pointer;
  padding: 0;
  color: #2D5A27;
  font-weight: 650;
  text-decoration: none;
}
.kt-foot-link:hover { text-decoration: underline; }
.kt-fab {
  position: fixed;
  inset-block-end: 1.15rem;
  inset-inline-end: 1.15rem;
  z-index: 35;
  background: #2D5A27;
  color: #FFFFFF;
  border: none;
  border-radius: 999px;
  padding: 0.62rem 1rem;
  font: inherit;
  font-size: 0.83rem;
  font-weight: 700;
  cursor: pointer;
  box-shadow: 0 10px 26px rgba(28, 44, 25, 0.28);
  display: inline-flex;
  align-items: center;
  gap: 0.48rem;
}
.kt-root.is-visitor .kt-fab {
  inset-block-end: 4.25rem;
}
.kt-fab-dot {
  position: relative;
  display: inline-flex;
}
.kt-fab-dot::after {
  content: "";
  position: absolute;
  inset-block-start: -3px;
  inset-inline-end: -3px;
  inline-size: 8px;
  block-size: 8px;
  border-radius: 999px;
  background: #ef4444;
  border: 1.5px solid #2D5A27;
}
.kt-fab-sub {
  font-size: 0.68rem;
  font-weight: 600;
  padding: 0.16rem 0.46rem;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.16);
  color: #E8F0E6;
}
.kt-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 60;
  background: rgba(28, 44, 25, 0.55);
  display: grid;
  place-items: center;
  padding: 1rem;
}
.kt-modal {
  background: var(--kt-surface);
  color: var(--kt-text);
  border: 1px solid var(--kt-border);
  border-radius: 18px;
  max-inline-size: 600px;
  inline-size: 100%;
  max-block-size: 90vh;
  overflow-y: auto;
  padding: 1.25rem 1.35rem;
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}
@keyframes ktPing {
  0% { transform: scale(1); opacity: 0.8; }
  100% { transform: scale(1.85); opacity: 0; }
}
.kt-ping { transform-box: fill-box; transform-origin: center; animation: ktPing 1.8s ease-out infinite; }
@media (max-width: 820px) {
  .kt-map-layout { grid-template-columns: 1fr; }
  .kt-grid { grid-template-columns: 1fr; }
  .kt-main { padding: 0.9rem 0.85rem 5rem; }
  .kt-fab { inset-block-end: 4.5rem; }
}
`;

const tourLocal = {
  lastShellTab: "home",
  subView: "", // "" | "detail" | "checkout" | "public_profile"
  siteTab: "home",
  activeStopId: "",
  mapSelectedStopId: "",
  publicProfileAlias: "",
  search: "",
  regionFilter: "",
  featureFilter: "",
  activityFilter: "",
  pricingFilter: "",
  stayOnly: false,
  routeFilter: "all", // all | roadtrip | needs_pass
  filtersOpen: false,
  selectedSessions: {},
  selectedStay: {},
  requestedDate: "",
  requestedTime: "",
  chatScope: "everyone",
  chatTarget: "#tour-everyone",
  profileTab: "profile", // profile | bookings
  travelStyleDraft: "",
  hostStopId: "",
  hostSearch: "",
  hostSubView: "dashboard", // dashboard | create_stop | edit_stop | settlement
  lastBookingId: "",
  modal: "", // "" | "invite" | "proof" | "companion"
  inviteTab: "create",
  modalData: null,
  countdownTimer: null,
  rerenderFn: null,
};

function parseCsv(raw) {
  return String(raw || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function normDash(s) {
  return String(s || "").replace(/[\u2013\u2014]/g, "-").toLowerCase();
}

function safeJsonParse(raw, fallback) {
  try {
    const val = JSON.parse(String(raw || ""));
    return val ?? fallback;
  } catch {
    return fallback;
  }
}

function getTourData(state) {
  const ent = state.projection?.entities || {};
  const regs = state.projection?.registers || {};
  const legs = Object.values(ent["tour.leg"] || {})
    .filter((r) => r.data?.archived !== true)
    .sort((a, b) => Number(a.data?.sortOrder ?? 99) - Number(b.data?.sortOrder ?? 99));
  const stops = Object.values(ent["tour.stop"] || {})
    .filter((r) => r.data?.archived !== true)
    .sort((a, b) => String(a.data?.startDate || "").localeCompare(String(b.data?.startDate || "")));
  const sessions = Object.values(ent["tour.session"] || {}).filter((r) => r.data?.archived !== true);
  const stays = Object.values(ent["tour.stay"] || {}).filter((r) => r.data?.archived !== true);
  const bookings = Object.values(ent["tour.booking"] || {})
    .filter((r) => r.data?.archived !== true)
    .sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));
  const roadtripItems = Object.values(ent["tour.roadtripItem"] || {}).filter((r) => r.data?.archived !== true);
  const invites = Object.values(ent["tour.hostInvite"] || {}).filter((r) => r.data?.archived !== true);
  const contacts = Object.values(ent["core.contact"] || {}).filter((r) => r.data?.archived !== true);
  const chatMessages = Object.values(ent["chat.message"] || {})
    .filter((m) => m.data?.retracted !== true)
    .sort((a, b) => String(a.createdAt || "").localeCompare(String(b.createdAt || "")));
  const capRows = regs["tour.capacityLedger"] || [];
  const settleRows = regs["tour.settlementLedger"] || [];
  return { legs, stops, sessions, stays, bookings, roadtripItems, invites, contacts, chatMessages, capRows, settleRows };
}

function getSpotsLeft(data, kind, itemId, fallbackCap) {
  const row = data.capRows.find((r) => r.groupKey === `${kind}:${itemId}`);
  return row ? Number(row.values?.spotsLeft ?? 0) : Number(fallbackCap ?? 0);
}

function getStopSessions(data, stopId) {
  return data.sessions
    .filter((s) => String(s.data?.stopRef || "") === stopId)
    .sort((a, b) => `${a.data?.sessionDate || ""} ${a.data?.startTime || ""}`.localeCompare(`${b.data?.sessionDate || ""} ${b.data?.startTime || ""}`));
}

function getStopStays(data, stopId) {
  return data.stays.filter((s) => String(s.data?.stopRef || "") === stopId);
}

function myRoadtripStopIds(data, myAlias) {
  const norm = String(myAlias || "").toLowerCase();
  return new Set(
    data.roadtripItems
      .filter((r) => String(r.data?.travelerAlias || "").toLowerCase() === norm)
      .map((r) => String(r.data?.stopRef || "")),
  );
}

function isStopBookedByMe(data, stopId, myAlias) {
  const norm = String(myAlias || "").toLowerCase();
  return data.bookings.some(
    (b) =>
      String(b.data?.stopRef || "") === stopId &&
      String(b.data?.guestAlias || "").toLowerCase() === norm &&
      String(b.data?.status || "") !== "Cancelled",
  );
}

function ensureStopSelections(data, stopId) {
  if (!tourLocal.selectedSessions[stopId]) {
    const map = {};
    for (const s of getStopSessions(data, stopId)) map[s.id] = true;
    tourLocal.selectedSessions[stopId] = map;
  }
  return tourLocal.selectedSessions[stopId];
}

function calcStopTotal(data, stopId) {
  const sel = ensureStopSelections(data, stopId);
  const sessions = getStopSessions(data, stopId).filter((s) => sel[s.id] !== false);
  let total = 0;
  for (const s of sessions) {
    if (s.data?.pricingModel === "Fixed Paid Ticket") total += Number(s.data?.priceNzd || 0);
  }
  const staySel = tourLocal.selectedStay[stopId];
  let stayObj = null;
  let nights = 0;
  if (staySel && staySel.stayId && staySel.nights > 0) {
    stayObj = data.stays.find((st) => st.id === staySel.stayId) || null;
    if (stayObj) {
      nights = Number(staySel.nights);
      total += Number(stayObj.data?.pricePerNight || 0) * nights;
    }
  }
  return { sessions, stayObj, nights, total: Math.round(total * 100) / 100 };
}

function latLngToSvg(lat, lng) {
  const y = 72 + ((-34.2 - Number(lat)) / (47.4 - 34.2)) * 635;
  const x = 132 + ((Number(lng) - 166.3) / (178.7 - 166.3)) * 348;
  return { cx: Math.max(80, Math.min(520, x)), cy: Math.max(65, Math.min(725, y)) };
}

function computeCountdownParts(targetIso) {
  const target = new Date(`${targetIso || "2027-01-10"}T09:00:00+13:00`).getTime();
  const diff = Math.max(0, target - Date.now());
  return {
    days: Math.floor(diff / 86400000),
    hours: Math.floor((diff % 86400000) / 3600000),
    mins: Math.floor((diff % 3600000) / 60000),
    secs: Math.floor((diff % 60000) / 1000),
  };
}

function buildIcsContent(stop, booking, sessions, stayObj) {
  const dStart = String(stop.data?.startDate || "2027-01-22").replace(/-/g, "");
  const dEnd = String(stop.data?.endDate || stop.data?.startDate || "2027-01-22").replace(/-/g, "");
  const desc = [
    `Reference: ${booking.data?.alias || booking.id}`,
    `Status: ${booking.data?.status || "Confirmed"}`,
    `Sessions: ${sessions.map((s) => s.data?.title).join(", ") || "Drop-in / All"}`,
    stayObj ? `Stay: ${stayObj.data?.title} (${booking.data?.stayNights || 1} night(s))` : "",
    booking.data?.arrivalUnlocked ? `Arrival: ${stop.data?.arrivalSecrets || stop.data?.publicArea || ""}` : "",
  ]
    .filter(Boolean)
    .join("\\n");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Sovereign Cell//Tour Pass//EN",
    "BEGIN:VEVENT",
    `UID:${booking.id}@tour-pass`,
    `DTSTART;VALUE=DATE:${dStart}`,
    `DTEND;VALUE=DATE:${dEnd}`,
    `SUMMARY:${String(stop.data?.title || "Tour Stop").replace(/\r?\n/g, " ")}`,
    `LOCATION:${String(stop.data?.town || "")}, ${String(stop.data?.region || "")}, Aotearoa NZ`,
    `DESCRIPTION:${desc}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}

function downloadFile(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function compressProofFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid image format."));
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const maxDim = 960;
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          const ratio = Math.min(maxDim / w, maxDim / h);
          w = Math.round(w * ratio);
          h = Math.round(h * ratio);
        }
        canvas.width = w;
        canvas.height = h;
        canvas.getContext("2d").drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", 0.65));
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
}

function renderOriginalNavGroup(esc, state, activeTab, useTopbarAttr) {
  const data = getTourData(state);
  const myAlias = String(state.alias || "@traveler").toLowerCase();
  const roadtripCount = myRoadtripStopIds(data, myAlias).size;
  const tabAttr = useTopbarAttr ? "data-topbar-shell-tab" : "data-kt-site-tab";
  const items = [
    { id: "home", label: "Tour Events", icon: KT_ICONS.compass },
    { id: "map", label: "Interactive Map", icon: KT_ICONS.pin },
    { id: "roadtrip", label: "Roadtrip", icon: KT_ICONS.calendar, count: roadtripCount },
    { id: "chat", label: "Community Chat", icon: KT_ICONS.chat, liveDot: true },
  ];
  return `<div class="kt-nav-group" role="navigation" aria-label="Tour navigation">
    ${items
      .map((it) => {
        const isCurrent = activeTab === it.id;
        return `<button type="button" class="kt-nav-pill" ${tabAttr}="${esc(it.id)}"${isCurrent ? ' aria-current="page"' : ""}>
          ${it.icon}
          <span>${esc(it.label)}</span>
          ${it.count > 0 ? `<span class="kt-nav-count-terra">${it.count}</span>` : ""}
          ${it.liveDot ? `<span class="kt-live-dot" aria-hidden="true"></span>` : ""}
        </button>`;
      })
      .join("")}
  </div>`;
}

function renderOriginalRightControls(esc, state, activeTab, useShellTab) {
  const isHost = activeTab === "host";
  const isProfile = activeTab === "profile";
  const tabAttr = useShellTab ? "data-shell-tab" : "data-kt-site-tab";
  const handle = String(state.alias || "@traveler");
  return `<div class="kt-right-nav-wrap">
    <div class="kt-nav-group kt-mode-group" role="group" aria-label="Mode switcher">
      <button type="button" class="kt-nav-pill" ${tabAttr}="home" aria-pressed="${!isHost && !isProfile ? "true" : "false"}">${KT_ICONS.compass}<span>Tour</span></button>
      <button type="button" class="kt-nav-pill" ${tabAttr}="host" aria-pressed="${isHost ? "true" : "false"}">${KT_ICONS.sprout}<span>Host Portal</span></button>
    </div>
    <button type="button" class="kt-profile-pill" ${tabAttr}="profile"${isProfile ? ' aria-current="page"' : ""}>
      ${KT_ICONS.user}
      <span>Profile</span>
      <span class="kt-profile-badge">${esc(handle)}</span>
    </button>
  </div>`;
}

function buildTopTabs(state) {
  const data = getTourData(state);
  const myAlias = String(state.alias || "@traveler").toLowerCase();
  const tripCount = myRoadtripStopIds(data, myAlias).size;
  const pendingCount = data.bookings.filter((b) => String(b.data?.status || "") === "Pending Payment").length;
  return [
    { id: "home", label: "Tour Events" },
    { id: "map", label: "Interactive Map" },
    { id: "roadtrip", label: "Roadtrip", count: tripCount },
    { id: "chat", label: "Community Chat", liveDot: true },
    { id: "host", label: "Host Portal", count: pendingCount },
  ];
}

function renderSvgMapMarkup(esc, data, filteredStops, selectedStopId) {
  const legById = new Map(data.legs.map((l) => [l.id, l]));
  const pins = filteredStops.map((stop) => {
    const leg = legById.get(String(stop.data?.legRef || ""));
    const { cx, cy } = latLngToSvg(leg?.data?.lat ?? -37.787, leg?.data?.lng ?? 175.2793);
    const active = stop.id === selectedStopId;
    const titleShort = String(stop.data?.title || "Stop").slice(0, 22);
    const tx = cx > 395 ? cx - 172 : cx + 16;
    return `
      <g data-kt-map-select="${esc(stop.id)}" style="cursor:pointer">
        ${active ? `<circle cx="${cx}" cy="${cy}" r="18" fill="none" stroke="#2D5A27" stroke-width="2.5" class="kt-ping"></circle>` : ""}
        <circle cx="${cx}" cy="${cy}" r="${active ? 14 : 10}" fill="${active ? "#2D5A27" : "#FFFFFF"}" stroke="#2D5A27" stroke-width="2"></circle>
        <circle cx="${cx}" cy="${cy}" r="${active ? 6 : 4}" fill="${active ? "#A8D59D" : "#C86446"}"></circle>
        ${
          active
            ? `<g transform="translate(${tx}, ${Math.max(18, cy - 16)})">
                 <rect width="160" height="32" rx="6" fill="#1C2C19" opacity="0.95"></rect>
                 <text x="8" y="15" fill="#FFFFFF" font-size="10" font-weight="bold" font-family="sans-serif">${esc(titleShort)}${String(stop.data?.title || "").length > 22 ? "…" : ""}</text>
                 <text x="8" y="26" fill="#A8D59D" font-size="9" font-family="sans-serif">${esc(String(stop.data?.datesText || ""))}</text>
               </g>`
            : ""
        }
      </g>`;
  });

  return `
    <svg viewBox="0 0 600 800" class="kt-map-svg" role="img" aria-label="Aotearoa New Zealand tour map">
      <defs>
        <linearGradient id="nzLandGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#D9E6D3"></stop>
          <stop offset="100%" stop-color="#C9DBC2"></stop>
        </linearGradient>
        <filter id="ktMapShadow"><feDropShadow dx="2" dy="3" stdDeviation="3" flood-opacity="0.15"></feDropShadow></filter>
      </defs>
      <circle cx="300" cy="400" r="360" fill="none" stroke="#DDE7D8" stroke-width="1.5" stroke-dasharray="6 6"></circle>
      <circle cx="300" cy="400" r="280" fill="none" stroke="#DDE7D8" stroke-width="1" stroke-dasharray="4 4"></circle>
      <path d="M 380 70 C 420 120, 430 180, 420 220 C 460 230, 490 270, 480 320 C 450 360, 420 400, 390 430 C 360 450, 340 440, 330 410 C 300 420, 270 380, 280 340 C 260 300, 290 260, 310 240 C 300 200, 320 150, 350 110 Z" fill="url(#nzLandGrad)" stroke="#AEC7A5" stroke-width="2.5" filter="url(#ktMapShadow)"></path>
      <path d="M 310 435 C 330 450, 320 480, 300 520 C 280 570, 250 620, 210 670 C 170 700, 140 680, 130 640 C 140 590, 170 540, 200 490 C 230 450, 270 430, 310 435 Z" fill="url(#nzLandGrad)" stroke="#AEC7A5" stroke-width="2.5" filter="url(#ktMapShadow)"></path>
      <circle cx="160" cy="710" r="14" fill="#C9DBC2" stroke="#AEC7A5" stroke-width="2"></circle>
      <text x="390" y="140" fill="#6A8064" font-size="11" font-weight="bold" font-family="sans-serif">Northland</text>
      <text x="400" y="270" fill="#6A8064" font-size="11" font-weight="bold" font-family="sans-serif">Waikato / Bay of Plenty</text>
      <text x="240" y="360" fill="#6A8064" font-size="11" font-weight="bold" font-family="sans-serif">Taranaki</text>
      <text x="290" y="470" fill="#6A8064" font-size="11" font-weight="bold" font-family="sans-serif">Nelson / Tasman</text>
      <text x="180" y="620" fill="#6A8064" font-size="11" font-weight="bold" font-family="sans-serif">Central Otago</text>
      <path d="M 405 135 L 375 255 L 435 270 L 320 370 L 315 470 L 220 635" fill="none" stroke="#2D5A27" stroke-width="2" stroke-dasharray="4 4" opacity="0.5"></path>
      ${pins.join("")}
    </svg>`;
}

function renderRolloutStrip(esc, data) {
  return `
    <div class="kt-rollout-strip">
      ${data.legs
        .map((leg) => {
          const isSelected = tourLocal.regionFilter === leg.data?.title;
          const dateShort = String(leg.data?.datesText || "").replace(/,\s*2027/g, "").toUpperCase();
          return `
            <button type="button" class="kt-leg-card" data-kt-leg-filter="${esc(leg.data?.title || "")}" aria-pressed="${isSelected ? "true" : "false"}">
              <span class="kt-chip kt-chip-neutral" style="align-self:flex-start;font-size:0.63rem;padding:0.12rem 0.44rem;font-weight:800">${esc(dateShort || leg.data?.legCode || "")}</span>
              <strong style="font-family:var(--kt-serif);font-size:0.9rem;color:var(--kt-ink);line-height:1.22">${esc(leg.data?.title || "")}</strong>
              <span style="font-size:0.72rem;color:var(--kt-muted);line-height:1.3">${esc(String(leg.data?.summary || "").slice(0, 62))}${String(leg.data?.summary || "").length > 62 ? "…" : ""}</span>
            </button>`;
        })
        .join("")}
    </div>`;
}

function renderEventsView(ui, state, data) {
  const esc = ui.escapeHtml;
  const myAlias = state.alias || "@traveler";
  const roadtripSet = myRoadtripStopIds(data, myAlias);
  const firstLeg = data.legs[0];
  const cd = computeCountdownParts(firstLeg?.data?.startDate || "2027-01-10");

  const q = tourLocal.search.trim().toLowerCase();
  const filteredStops = data.stops.filter((stop) => {
    const d = stop.data || {};
    const sessions = getStopSessions(data, stop.id);
    const stays = getStopStays(data, stop.id);
    if (tourLocal.regionFilter && d.region !== tourLocal.regionFilter) return false;
    if (tourLocal.stayOnly && stays.length === 0) return false;
    if (tourLocal.routeFilter === "roadtrip" && !roadtripSet.has(stop.id)) return false;
    if (tourLocal.routeFilter === "needs_pass" && (!roadtripSet.has(stop.id) || isStopBookedByMe(data, stop.id, myAlias))) return false;
    if (tourLocal.featureFilter && !parseCsv(d.featuresCsv).some((f) => normDash(f) === normDash(tourLocal.featureFilter))) return false;
    if (tourLocal.activityFilter && !sessions.some((s) => s.data?.activityType === tourLocal.activityFilter)) return false;
    if (tourLocal.pricingFilter && !sessions.some((s) => s.data?.pricingModel === tourLocal.pricingFilter)) return false;
    if (q) {
      const hay = [d.title, d.town, d.region, d.stewardAlias, d.featuresCsv, d.landVision, ...sessions.map((s) => `${s.data?.title || ""} ${s.data?.description || ""}`)]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const needsPassCount = [...roadtripSet].filter((sid) => !isStopBookedByMe(data, sid, myAlias)).length;
  const activeFilterCount = (tourLocal.featureFilter ? 1 : 0) + (tourLocal.activityFilter ? 1 : 0) + (tourLocal.pricingFilter ? 1 : 0);

  return `
    <section class="kt-hero-orig">
      <span class="kt-pill">${KT_ICONS.sprout} Aotearoa New Zealand • Summer &amp; Autumn 2027</span>
      <h1>The Great Kiwi<br><em>Permaculture Tour</em></h1>
      <p class="kt-hero-sub">Journey across thriving food forests, syntropic agroforestry trials, strawbale homes, and bio-intensive gardens. Choose workshops, free community visits, koha sessions, and stays — with zero platform fees.</p>
      <div class="kt-zero-pill">
        <strong>${KT_ICONS.shield} Zero fees</strong>
        <span>• Guest passes, koha, and any payments are handled directly with hosts.</span>
      </div>
      <div style="display:flex;flex-wrap:wrap;justify-content:center;gap:0.65rem">
        <button type="button" class="kt-btn kt-btn-primary" style="padding:0.7rem 1.32rem;border-radius:12px" data-kt-scroll="#kt-events-list">${KT_ICONS.compass} Join as Guest (Explore Tour) →</button>
        <button type="button" class="kt-btn" style="padding:0.7rem 1.32rem;border-radius:12px" data-kt-go-tab="host">${KT_ICONS.sprout} Host an Event on the Tour</button>
      </div>
      <button type="button" class="kt-foot-link" style="color:#C86446;display:inline-flex;align-items:center;gap:0.35rem" data-kt-open-modal="invite">
        ${KT_ICONS.invite} Know a grower or educator? Invite someone to add their events →
      </button>
    </section>

    ${
      firstLeg
        ? `<section class="kt-next-card">
             <div style="flex:1;min-inline-size:230px">
               <div style="display:flex;flex-wrap:wrap;align-items:center;gap:0.55rem">
                 <span class="kt-pill kt-pill-terra">NEXT UP ON TOUR</span>
                 <span style="font-size:0.78rem;color:var(--kt-muted);display:inline-flex;align-items:center;gap:0.28rem">${KT_ICONS.calendar} ${esc(firstLeg.data?.datesText || "")}</span>
                 <button type="button" class="kt-foot-link" style="margin-inline-start:auto" data-kt-leg-filter="${esc(firstLeg.data?.title || "")}">Explore Northland Events →</button>
               </div>
               <h2 style="margin:0.4rem 0 0.22rem;font-family:var(--kt-serif);font-size:1.3rem;color:var(--kt-ink)">${esc(firstLeg.data?.legCode || "Leg 01")}: ${esc(firstLeg.data?.title || "")}</h2>
               <div style="font-size:0.82rem;color:var(--kt-muted)">${esc(firstLeg.data?.summary || "")}</div>
             </div>
             <div class="kt-cd-colon-wrap" data-kt-countdown="${esc(firstLeg.data?.startDate || "2027-01-10")}">
               <div class="kt-cd-unit"><div class="kt-cd-num" data-cd="d">${cd.days}</div><div class="kt-cd-lbl">DAYS</div></div>
               <span class="kt-cd-colon">:</span>
               <div class="kt-cd-unit"><div class="kt-cd-num" data-cd="h">${cd.hours}</div><div class="kt-cd-lbl">HOURS</div></div>
               <span class="kt-cd-colon">:</span>
               <div class="kt-cd-unit"><div class="kt-cd-num" data-cd="m">${cd.mins}</div><div class="kt-cd-lbl">MINS</div></div>
               <span class="kt-cd-colon">:</span>
               <div class="kt-cd-unit"><div class="kt-cd-num" data-cd="s">${cd.secs}</div><div class="kt-cd-lbl">SECS</div></div>
             </div>
           </section>`
        : ""
    }

    <section style="display:flex;flex-direction:column;gap:0.65rem">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem">
        <div style="font-size:0.76rem;font-weight:800;letter-spacing:0.06em;color:var(--kt-ink);display:inline-flex;align-items:center;gap:0.35rem">${KT_ICONS.clock} 2027 REGIONAL TOUR ROLLOUT TIMELINE</div>
        <button type="button" class="kt-foot-link" data-kt-clear-region>View All Regions</button>
      </div>
      ${data.legs.length > 0 ? renderRolloutStrip(esc, data) : `<div class="kt-sub-box" style="font-size:0.84rem;color:var(--kt-muted)">No regional legs seeded in this Space yet.</div>`}
    </section>

    <section id="kt-events-list" class="kt-filter-card">
      <div class="kt-filter-row">
        <div class="kt-search-wrap">
          ${KT_ICONS.search}
          <input class="kt-input" type="search" data-kt-search value="${esc(tourLocal.search)}" placeholder="Search events, sessions, hosts, rongoā, strawbale, syntropic, towns..." />
        </div>
        <select class="kt-select" data-kt-region-select>
          <option value="">All Regions (Aotearoa)</option>
          ${data.legs.map((l) => `<option value="${esc(l.data?.title || "")}"${tourLocal.regionFilter === l.data?.title ? " selected" : ""}>${esc(l.data?.title || "")}</option>`).join("")}
        </select>
        <button type="button" class="kt-btn kt-btn-sm${tourLocal.stayOnly ? " kt-btn-primary" : ""}" data-kt-toggle-stay>${KT_ICONS.bed} Has On-Site Stay</button>
        <button type="button" class="kt-btn kt-btn-sm${tourLocal.filtersOpen || activeFilterCount > 0 ? " kt-btn-primary" : ""}" data-kt-toggle-filters>${KT_ICONS.sliders} Filters${activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}</button>
      </div>

      ${
        tourLocal.filtersOpen
          ? `<div class="kt-filter-drawer">
               <div>
                 <div class="kt-filter-group-title">Permaculture Features (Design &amp; Ecology)</div>
                 <div class="kt-chips">
                   ${TOUR_FEATURES.map((f) => `<button type="button" class="kt-filter-chip" data-kt-chip-feature="${esc(f)}" aria-pressed="${normDash(tourLocal.featureFilter) === normDash(f) ? "true" : "false"}">${esc(f)}</button>`).join("")}
                 </div>
               </div>
               <div>
                 <div class="kt-filter-group-title">Session Activity Type</div>
                 <div class="kt-chips">
                   <button type="button" class="kt-filter-chip" data-kt-chip-activity="" aria-pressed="${!tourLocal.activityFilter ? "true" : "false"}">All Types</button>
                   ${TOUR_ACTIVITY_TYPES.map((a) => `<button type="button" class="kt-filter-chip" data-kt-chip-activity="${esc(a)}" aria-pressed="${tourLocal.activityFilter === a ? "true" : "false"}">${esc(a)}</button>`).join("")}
                 </div>
               </div>
               <div>
                 <div class="kt-filter-group-title">Pricing Model</div>
                 <div class="kt-chips">
                   <button type="button" class="kt-filter-chip" data-kt-chip-pricing="" aria-pressed="${!tourLocal.pricingFilter ? "true" : "false"}">All Pricing</button>
                   ${TOUR_PRICING_MODELS.map((p) => `<button type="button" class="kt-filter-chip" data-kt-chip-pricing="${esc(p)}" aria-pressed="${tourLocal.pricingFilter === p ? "true" : "false"}">${esc(p)}</button>`).join("")}
                 </div>
               </div>
             </div>`
          : ""
      }

      <div class="kt-filter-row" style="font-size:0.8rem">
        <span style="display:inline-flex;align-items:center;gap:0.3rem;color:var(--kt-muted);font-weight:650">${KT_ICONS.compass} Route Filter:</span>
        <button type="button" class="kt-filter-chip" data-kt-route-filter="all" aria-pressed="${tourLocal.routeFilter === "all" ? "true" : "false"}">All Events (${data.stops.length})</button>
        <button type="button" class="kt-filter-chip" data-kt-route-filter="roadtrip" aria-pressed="${tourLocal.routeFilter === "roadtrip" ? "true" : "false"}">In Roadtrip (${roadtripSet.size})</button>
        <button type="button" class="kt-filter-chip" style="${tourLocal.routeFilter !== "needs_pass" ? "background:#fef3c7;border-color:#f59e0b;color:#92400e" : ""}" data-kt-route-filter="needs_pass" aria-pressed="${tourLocal.routeFilter === "needs_pass" ? "true" : "false"}">Pass Needed (${needsPassCount})</button>
        ${tourLocal.search || tourLocal.regionFilter || tourLocal.featureFilter || tourLocal.activityFilter || tourLocal.pricingFilter || tourLocal.stayOnly || tourLocal.routeFilter !== "all" ? `<button type="button" class="kt-foot-link" style="margin-inline-start:auto" data-kt-clear-filters>Reset Filters</button>` : ""}
      </div>
    </section>

    <div style="font-size:0.84rem;color:var(--kt-muted)">Showing <strong style="color:var(--kt-ink)">${filteredStops.length}</strong> permaculture event${filteredStops.length === 1 ? "" : "s"}</div>

    ${
      filteredStops.length === 0
        ? `<div class="kt-panel" style="text-align:center;padding:2.4rem">
             <strong style="font-family:var(--kt-serif);font-size:1.18rem">${data.stops.length === 0 ? "No tour events loaded in this Space yet" : "No events match these filters"}</strong>
             <p style="margin:0;font-size:0.86rem;color:var(--kt-muted)">${data.stops.length === 0 ? "Register your land in Host Portal or invite growers to add their stops." : "Try clearing your filters or invite a grower in this region."}</p>
             <div style="display:flex;justify-content:center;gap:0.55rem;margin-block-start:0.4rem">
               ${data.stops.length > 0 ? `<button type="button" class="kt-btn kt-btn-sm" data-kt-clear-filters>Reset Filters</button>` : ""}
               <button type="button" class="kt-btn kt-btn-primary kt-btn-sm" data-kt-open-modal="invite">Invite a Host</button>
             </div>
           </div>`
        : `<div class="kt-grid">
             ${filteredStops
               .map((stop) => {
                 const d = stop.data || {};
                 const sessions = getStopSessions(data, stop.id);
                 const stays = getStopStays(data, stop.id);
                 const features = parseCsv(d.featuresCsv);
                 const inTrip = roadtripSet.has(stop.id);
                 const booked = isStopBookedByMe(data, stop.id, myAlias);
                 return `
                   <article class="kt-card" style="${inTrip && !booked ? "border-color:#d97706" : ""}">
                     <div class="kt-card-cover">
                       ${d.heroImage ? `<img src="${esc(d.heroImage)}" alt="${esc(d.title || "Stop")}" loading="lazy" />` : ""}
                       <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:0.4rem">
                         <div style="display:flex;flex-wrap:wrap;gap:0.32rem">
                           <span class="kt-pill kt-pill-dark" style="font-size:0.68rem">${esc(d.region || "")}</span>
                           ${inTrip && !booked ? `<span class="kt-pill" style="background:rgba(217,119,6,0.92);border-color:transparent;color:#fff;font-size:0.68rem">Pass Needed</span>` : booked ? `<span class="kt-pill" style="background:#16a34a;border-color:transparent;color:#fff;font-size:0.68rem">Booked ✓</span>` : ""}
                           ${stays.length > 0 ? `<span class="kt-pill" style="background:rgba(200,100,70,0.94);border-color:transparent;color:#fff;font-size:0.68rem">${KT_ICONS.bed} Stays</span>` : ""}
                         </div>
                         <button type="button" class="kt-trip-circle${inTrip ? " is-saved" : ""}" data-kt-toggle-trip="${esc(stop.id)}" title="${inTrip ? "In Roadtrip" : "Add to Roadtrip"}">${inTrip ? KT_ICONS.check : KT_ICONS.plus}</button>
                       </div>
                       <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.77rem;font-weight:700">
                         <span style="display:inline-flex;align-items:center;gap:0.28rem">${KT_ICONS.calendar} ${esc(d.datesText || "")}</span>
                         ${d.landScale ? `<span style="background:rgba(20,32,18,0.65);padding:0.14rem 0.5rem;border-radius:999px;font-size:0.7rem">${esc(d.landScale)}</span>` : ""}
                       </div>
                     </div>
                     <div class="kt-card-pad">
                       <div style="display:flex;align-items:center;gap:0.28rem;font-size:0.78rem;color:#C86446;font-weight:700">${KT_ICONS.pin} ${esc(d.town || "")}</div>
                       <h3 class="kt-card-title">${esc(d.title || "")}</h3>
                       <div style="font-size:0.79rem;color:var(--kt-muted)">
                         Steward: <button type="button" class="kt-foot-link" data-kt-open-profile="${esc(d.stewardAlias || "@steward")}">${esc(d.stewardAlias || "@steward")}</button>
                       </div>
                       <p style="margin:0;font-size:0.82rem;color:var(--kt-muted);line-height:1.45">${esc(String(d.landVision || "").slice(0, 120))}${String(d.landVision || "").length > 120 ? "…" : ""}</p>
                       <div class="kt-chips">
                         ${features.slice(0, 3).map((f) => `<span class="kt-chip">${esc(f)}</span>`).join("")}
                         ${features.length > 3 ? `<span class="kt-chip kt-chip-neutral">+${features.length - 3} more</span>` : ""}
                       </div>
                       ${
                         sessions.length > 0
                           ? `<div class="kt-sub-box" style="padding:0.6rem 0.72rem;font-size:0.76rem;display:flex;flex-direction:column;gap:0.22rem">
                                <strong style="color:var(--kt-ink)">Schedule (${sessions.length} session${sessions.length === 1 ? "" : "s"})</strong>
                                ${sessions.slice(0, 2).map((s) => `<div style="display:flex;justify-content:space-between;gap:0.4rem"><span>${esc(String(s.data?.title || "").slice(0, 32))}</span><strong style="color:#C86446">${s.data?.pricingModel === "Fixed Paid Ticket" ? ui.formatCurrency(s.data?.priceNzd || 0) : esc(s.data?.pricingModel || "Free")}</strong></div>`).join("")}
                                ${sessions.length > 2 ? `<span style="color:var(--kt-muted-soft)">+ ${sessions.length - 2} more session(s)</span>` : ""}
                              </div>`
                           : ""
                       }
                       <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;margin-block-start:auto;padding-block-start:0.5rem;border-block-start:1px solid var(--kt-border-soft)">
                         <button type="button" class="kt-btn kt-btn-sm" data-kt-open-event-chat="${esc(stop.id)}">${KT_ICONS.chat} Chat</button>
                         <button type="button" class="kt-btn kt-btn-primary kt-btn-sm" data-kt-open-stop="${esc(stop.id)}">Details &amp; Get Pass →</button>
                       </div>
                     </div>
                   </article>`;
               })
               .join("")}
           </div>`
    }

    <section class="kt-cta-banner">
      <div>
        <div style="font-size:0.72rem;font-weight:800;letter-spacing:0.08em;color:#A8D59D;text-transform:uppercase">Zero Fees • Free Passes, Koha &amp; Direct Support</div>
        <h2 style="margin:0.28rem 0 0;font-family:var(--kt-serif);font-size:1.5rem;color:#FFFFFF">Know a grower or educator? Add their land to 2027.</h2>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:0.55rem">
        <button type="button" class="kt-btn" data-kt-open-modal="invite">${KT_ICONS.invite} Invite a Host</button>
        <button type="button" class="kt-btn kt-btn-terra" data-kt-go-tab="host">${KT_ICONS.sprout} Register Your Land</button>
      </div>
    </section>`;
}

function renderDetailView(ui, state, data) {
  const esc = ui.escapeHtml;
  const stop = data.stops.find((s) => s.id === tourLocal.activeStopId) || data.stops[0];
  if (!stop) {
    return `<div class="kt-panel"><button type="button" class="kt-btn kt-btn-sm" data-kt-back-events>← Back to Events</button></div>`;
  }
  const d = stop.data || {};
  const sessions = getStopSessions(data, stop.id);
  const stays = getStopStays(data, stop.id);
  const features = parseCsv(d.featuresCsv);
  const selMap = ensureStopSelections(data, stop.id);
  const calc = calcStopTotal(data, stop.id);
  const myAlias = state.alias || "@traveler";
  const inTrip = myRoadtripStopIds(data, myAlias).has(stop.id);
  const booked = isStopBookedByMe(data, stop.id, myAlias);
  const staySel = tourLocal.selectedStay[stop.id] || { stayId: "", nights: 0 };

  return `
    <div class="kt-panel">
      <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0.55rem">
        <div style="display:flex;flex-wrap:wrap;align-items:center;gap:0.45rem;font-size:0.8rem">
          <button type="button" class="kt-btn kt-btn-sm" data-kt-back-events>← Back to Events</button>
          <span style="color:var(--kt-muted)">•</span>
          <span class="kt-pill">${esc(d.region || "")}</span>
          <span class="kt-chip kt-chip-neutral">${KT_ICONS.calendar} ${esc(d.datesText || "")}</span>
        </div>
        <button type="button" class="kt-btn kt-btn-sm${inTrip ? " kt-btn-primary" : ""}" data-kt-toggle-trip="${esc(stop.id)}">${inTrip ? `${KT_ICONS.check} In Roadtrip` : `${KT_ICONS.plus} Add to Roadtrip`}</button>
      </div>

      ${
        inTrip && !booked
          ? `<div class="kt-detail-banner-warn">
               <div style="display:flex;gap:0.55rem;align-items:flex-start">
                 <span style="color:#d97706;margin-block-start:2px">${KT_ICONS.alert}</span>
                 <div>
                   <strong style="font-size:0.9rem">In Your Roadtrip • Entry Pass Needed</strong>
                   <div style="font-size:0.8rem">You have added this event to your roadtrip route, but <strong>have not yet reserved an entry pass.</strong> Select your sessions below and register to secure your place.</div>
                 </div>
               </div>
               <span class="kt-pill" style="background:#d97706;border-color:transparent;color:#fff;font-size:0.68rem">PASS NEEDED</span>
             </div>`
          : ""
      }

      <section class="kt-detail-hero">
        ${d.heroImage ? `<img src="${esc(d.heroImage)}" alt="${esc(d.title || "")}" />` : ""}
        <span class="kt-pill kt-pill-dark" style="align-self:flex-start;margin-block-end:0.35rem">${KT_ICONS.calendar} ${esc(d.datesText || "")}</span>
        <div style="font-size:0.84rem;color:#FDE68A;display:flex;align-items:center;gap:0.35rem">${KT_ICONS.pin} ${esc(d.town || "")}, ${esc(d.region || "")} ${d.landScale ? `• ${esc(d.landScale)}` : ""}</div>
        <h1>${esc(d.title || "")}</h1>
      </section>

      <section class="kt-panel" style="gap:1rem">
        <div style="display:flex;flex-wrap:wrap;align-items:center;gap:1rem">
          <div class="kt-avatar-circle">
            ${d.hostAvatar ? `<img src="${esc(d.hostAvatar)}" alt="${esc(d.stewardAlias || "Host")}" referrerpolicy="no-referrer" />` : esc(String(d.stewardAlias || "S").replace(/^@/, "").slice(0, 1).toUpperCase())}
          </div>
          <div style="flex:1;min-inline-size:220px;display:flex;flex-direction:column;gap:0.25rem">
            <div style="display:flex;flex-wrap:wrap;align-items:center;gap:0.45rem">
              <span style="font-size:0.7rem;font-weight:800;letter-spacing:0.05em;color:var(--kt-muted-soft);text-transform:uppercase">LAND STEWARDS &amp; HOSTS</span>
              ${d.verified ? `<span class="kt-pill" style="font-size:0.66rem;padding:0.12rem 0.48rem">Verified Property</span>` : ""}
            </div>
            <strong style="font-family:var(--kt-serif);font-size:1.25rem;color:var(--kt-ink)">${esc(d.stewardAlias || "@steward")}</strong>
            <div style="font-size:0.84rem;color:var(--kt-muted)">${esc(d.hostBio || "Permaculture host welcoming travelers on the 2027 tour.")}</div>
            ${d.publicArea ? `<div style="font-size:0.79rem;color:#C86446;display:inline-flex;align-items:center;gap:0.28rem">${KT_ICONS.pin} ${esc(d.publicArea)}</div>` : ""}
            <div style="display:flex;flex-wrap:wrap;gap:0.45rem;margin-block-start:0.35rem">
              <button type="button" class="kt-btn kt-btn-soft kt-btn-sm" data-kt-open-profile="${esc(d.stewardAlias || "@steward")}">${KT_ICONS.user} View Host Profile</button>
              <button type="button" class="kt-btn kt-btn-sm" data-kt-open-event-chat="${esc(stop.id)}">${KT_ICONS.chat} Chat with Host &amp; Attendees (Event Channel)</button>
            </div>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,250px),1fr));gap:0.85rem">
          <div class="kt-sub-box">
            <div style="font-size:0.72rem;font-weight:800;color:#2D5A27;display:flex;align-items:center;gap:0.3rem;margin-block-end:0.35rem">${KT_ICONS.sprout} LAND VISION</div>
            <p style="margin:0;font-size:0.86rem;line-height:1.5;color:var(--kt-text);white-space:pre-line">${esc(d.landVision || "")}</p>
          </div>
          <div class="kt-sub-box">
            <div style="font-size:0.72rem;font-weight:800;color:#C86446;display:flex;align-items:center;gap:0.3rem;margin-block-end:0.35rem">${KT_ICONS.calendar} SITE HISTORY &amp; RESTORATION</div>
            <p style="margin:0;font-size:0.86rem;line-height:1.5;color:var(--kt-text)">${esc(d.siteHistory || "Regenerating the land with permaculture systems.")}</p>
          </div>
        </div>

        <div>
          <div style="font-size:0.7rem;font-weight:800;color:var(--kt-muted-soft);letter-spacing:0.05em;text-transform:uppercase;margin-block-end:0.4rem">DEMONSTRATED PERMACULTURE SYSTEMS:</div>
          <div class="kt-chips">${features.map((f) => `<span class="kt-chip">${esc(f)}</span>`).join("")}</div>
        </div>
      </section>

      <section style="display:flex;flex-direction:column;gap:0.7rem">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:0.5rem">
          <div>
            <h2 style="margin:0;font-family:var(--kt-serif);font-size:1.3rem">Event Sessions &amp; Schedule</h2>
            <span style="font-size:0.8rem;color:var(--kt-muted)">Default: All sessions are IN. Switch to OUT for any session you wish to skip.</span>
          </div>
          <div style="display:flex;gap:0.4rem">
            <button type="button" class="kt-btn kt-btn-soft kt-btn-sm" data-kt-all-sessions="${esc(stop.id)}" data-val="1">All ${sessions.length} Sessions IN</button>
            <button type="button" class="kt-btn kt-btn-sm" data-kt-all-sessions="${esc(stop.id)}" data-val="0">Mark All OUT</button>
          </div>
        </div>

        ${sessions
          .map((s) => {
            const sd = s.data || {};
            const isIn = selMap[s.id] !== false;
            const left = getSpotsLeft(data, "session", s.id, sd.capacity);
            const isOpen = sd.scheduleMode === "open";
            return `
              <div class="kt-session-row ${isIn ? "is-in" : "is-out"}">
                <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:0.5rem">
                  <div style="display:flex;flex-wrap:wrap;gap:0.3rem;align-items:center">
                    <span class="kt-pill" style="font-size:0.66rem">${isIn ? "PROFILE IN" : "OUT"}</span>
                    <span class="kt-pill kt-pill-terra" style="font-size:0.66rem">${isOpen ? "Drop-In • Open Date" : "Fixed Time"}</span>
                    <span class="kt-chip kt-chip-neutral">${esc(sd.sessionDate || "")} ${sd.startTime ? `• ${esc(sd.startTime)}–${esc(sd.endTime || "")}` : ""}</span>
                    <span class="kt-chip kt-chip-neutral">${esc(sd.activityType || "")}</span>
                  </div>
                  <div style="display:flex;gap:0.4rem;align-items:center">
                    <span class="kt-pill">${sd.pricingModel === "Fixed Paid Ticket" ? ui.formatCurrency(sd.priceNzd || 0) : esc(sd.pricingModel || "Free")}</span>
                    <div class="kt-mode-switch">
                      <button type="button" data-kt-toggle-session="${esc(s.id)}" data-stop="${esc(stop.id)}" data-val="1" aria-pressed="${isIn ? "true" : "false"}">IN</button>
                      <button type="button" data-kt-toggle-session="${esc(s.id)}" data-stop="${esc(stop.id)}" data-val="0" aria-pressed="${!isIn ? "true" : "false"}">OUT</button>
                    </div>
                  </div>
                </div>
                <strong style="font-family:var(--kt-serif);font-size:1.05rem">${esc(sd.title || "")}</strong>
                ${sd.description ? `<p style="margin:0;font-size:0.84rem;color:var(--kt-muted);white-space:pre-line">${esc(sd.description)}</p>` : ""}
                ${sd.scheduleNote ? `<div style="font-size:0.78rem;color:#2D5A27;background:var(--kt-sage-soft);padding:0.4rem 0.65rem;border-radius:8px">${esc(sd.scheduleNote)}</div>` : ""}
                <div style="font-size:0.75rem;font-weight:700;color:var(--kt-muted-soft)">Capacity: ${esc(String(sd.capacity || 0))} • ${left} spots left</div>
                ${
                  isOpen && isIn
                    ? `<div class="kt-form-grid" style="padding:0.6rem;background:var(--kt-bg-soft);border-radius:10px">
                         <div class="kt-field"><label>Preferred Arrival Date (Optional)</label><input class="kt-input" type="date" data-kt-req-date value="${esc(tourLocal.requestedDate)}" /></div>
                         <div class="kt-field"><label>Preferred Time Window (Optional)</label><input class="kt-input" type="text" data-kt-req-time value="${esc(tourLocal.requestedTime)}" placeholder="e.g. 10:30–12:00" /></div>
                       </div>`
                    : ""
                }
              </div>`;
          })
          .join("")}
      </section>

      ${
        stays.length > 0
          ? `<section style="display:flex;flex-direction:column;gap:0.65rem">
               <div>
                 <span class="kt-pill">Optional Add-on</span>
                 <h2 style="margin:0.35rem 0 0;font-family:var(--kt-serif);font-size:1.25rem">Low-Impact Overnight Accommodation</h2>
               </div>
               <div class="kt-grid">
                 ${stays
                   .map((st) => {
                     const sd = st.data || {};
                     const selected = staySel.stayId === st.id && staySel.nights > 0;
                     const left = getSpotsLeft(data, "stay", st.id, sd.capacity);
                     return `
                       <div class="kt-card kt-card-pad" style="${selected ? "border-color:#2D5A27;box-shadow:0 0 0 1px #2D5A27" : ""}">
                         <div style="display:flex;justify-content:space-between;gap:0.5rem">
                           <div>
                             <div style="font-size:0.74rem;font-weight:700;color:#C86446">${esc(sd.stayType || "")}</div>
                             <strong style="font-family:var(--kt-serif);font-size:1.05rem">${esc(sd.title || "")}</strong>
                           </div>
                           <strong style="color:#2D5A27">${ui.formatCurrency(sd.pricePerNight || 0)} / night</strong>
                         </div>
                         ${sd.description ? `<p style="margin:0;font-size:0.82rem;color:var(--kt-muted)">${esc(sd.description)}</p>` : ""}
                         <div class="kt-chips">${parseCsv(sd.facilitiesCsv).map((f) => `<span class="kt-chip kt-chip-neutral">${esc(f)}</span>`).join("")}</div>
                         <div style="display:flex;justify-content:space-between;align-items:center;margin-block-start:auto;padding-block-start:0.45rem;border-block-start:1px solid var(--kt-border-soft)">
                           <span style="font-size:0.76rem;color:var(--kt-muted-soft)">${left} spots available</span>
                           ${
                             selected
                               ? `<div style="display:flex;align-items:center;gap:0.35rem">
                                    <button type="button" class="kt-btn kt-btn-sm" data-kt-stay-nights="${esc(st.id)}" data-stop="${esc(stop.id)}" data-delta="-1">-</button>
                                    <strong style="font-size:0.82rem">${staySel.nights} night${staySel.nights === 1 ? "" : "s"}</strong>
                                    <button type="button" class="kt-btn kt-btn-sm" data-kt-stay-nights="${esc(st.id)}" data-stop="${esc(stop.id)}" data-delta="1">+</button>
                                  </div>`
                               : `<button type="button" class="kt-btn kt-btn-soft kt-btn-sm" data-kt-select-stay="${esc(st.id)}" data-stop="${esc(stop.id)}">+ Select</button>`
                           }
                         </div>
                       </div>`;
                   })
                   .join("")}
               </div>
             </section>`
          : ""
      }

      <div class="kt-sticky-bar">
        <div>
          <div style="font-size:0.74rem;font-weight:700;color:var(--kt-muted)">Total Due (${calc.sessions.length} session${calc.sessions.length === 1 ? "" : "s"}${calc.stayObj ? ` + ${calc.nights}n stay` : ""})</div>
          <div style="font-family:var(--kt-serif);font-size:1.3rem;font-weight:700;color:#2D5A27">${calc.total > 0 ? `${ui.formatCurrency(calc.total)} NZD` : "Free / Koha"}</div>
        </div>
        <div style="display:flex;gap:0.45rem">
          <button type="button" class="kt-btn kt-btn-sm" data-kt-share-stop="${esc(stop.id)}">Copy Link</button>
          <button type="button" class="kt-btn kt-btn-primary" data-kt-start-checkout="${esc(stop.id)}" ${calc.sessions.length === 0 && !calc.stayObj ? "disabled" : ""}>${calc.total > 0 ? "Register for Pass →" : "Get Free / Koha Pass →"}</button>
        </div>
      </div>
    </div>`;
}

function renderMapView(ui, state, data) {
  const esc = ui.escapeHtml;
  const filteredStops = data.stops.filter((s) => {
    if (tourLocal.regionFilter && s.data?.region !== tourLocal.regionFilter) return false;
    if (tourLocal.featureFilter && !parseCsv(s.data?.featuresCsv).some((f) => normDash(f) === normDash(tourLocal.featureFilter))) return false;
    return true;
  });
  const selected = filteredStops.find((s) => s.id === tourLocal.mapSelectedStopId) || filteredStops[0] || null;

  return `
    <div class="kt-panel">
      <div style="display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:0.75rem">
        <div>
          <div style="display:flex;align-items:center;gap:0.5rem">
            <span class="kt-pill" style="font-size:0.68rem">INTERACTIVE MAP</span>
            <span style="font-size:0.78rem;color:var(--kt-muted)">Aotearoa Tour Route 2027</span>
          </div>
          <h2 style="margin:0.28rem 0 0.15rem;font-family:var(--kt-serif);font-size:1.75rem">Permaculture Tour Map</h2>
          <p style="margin:0;font-size:0.84rem;color:var(--kt-muted)">Click pins to inspect multi-part schedules, soil micro-climates, and off-grid stays.</p>
        </div>
        <div class="kt-filter-row">
          <select class="kt-select" data-kt-region-select>
            <option value="">All Tour Regions</option>
            ${data.legs.map((l) => `<option value="${esc(l.data?.title || "")}"${tourLocal.regionFilter === l.data?.title ? " selected" : ""}>${esc(l.data?.title || "")}</option>`).join("")}
          </select>
          <select class="kt-select" data-kt-feature-select>
            <option value="">All Permaculture Features</option>
            ${TOUR_FEATURES.map((f) => `<option value="${esc(f)}"${normDash(tourLocal.featureFilter) === normDash(f) ? " selected" : ""}>${esc(f)}</option>`).join("")}
          </select>
        </div>
      </div>

      <div class="kt-map-layout">
        <div class="kt-map-panel">
          <div style="margin-block-end:0.35rem"><span class="kt-map-badge">${KT_ICONS.compass} North Island → South Island</span></div>
          ${renderSvgMapMarkup(esc, data, filteredStops, selected?.id || "")}
          <div style="margin-block-start:0.35rem"><span class="kt-map-badge">Aotearoa Permaculture Tour Route</span></div>
        </div>
        <div>
          ${
            selected
              ? (() => {
                  const sd = selected.data || {};
                  const ses = getStopSessions(data, selected.id);
                  const inTrip = myRoadtripStopIds(data, state.alias || "@traveler").has(selected.id);
                  return `
                    <article class="kt-card">
                      <div class="kt-card-cover">
                        ${sd.heroImage ? `<img src="${esc(sd.heroImage)}" alt="${esc(sd.title || "")}" />` : ""}
                        <span class="kt-pill kt-pill-dark" style="align-self:flex-start">${esc(sd.region || "")}</span>
                        <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.78rem;font-weight:700">
                          <span style="display:inline-flex;align-items:center;gap:0.28rem">${KT_ICONS.calendar} ${esc(sd.datesText || "")}</span>
                          ${sd.landScale ? `<span style="background:rgba(20,32,18,0.65);padding:0.14rem 0.5rem;border-radius:999px;font-size:0.7rem">${esc(sd.landScale)}</span>` : ""}
                        </div>
                      </div>
                      <div class="kt-card-pad">
                        <div style="display:flex;align-items:center;gap:0.25rem;font-size:0.78rem;color:#C86446;font-weight:700">${KT_ICONS.pin} ${esc(sd.town || "")}</div>
                        <h3 class="kt-card-title" style="font-size:1.3rem">${esc(sd.title || "")}</h3>
                        <p style="margin:0;font-size:0.84rem;color:var(--kt-muted);line-height:1.48">${esc(sd.landVision || "")}</p>
                        <div style="font-size:0.68rem;font-weight:800;color:var(--kt-muted-soft);letter-spacing:0.05em">PERMACULTURE SYSTEMS</div>
                        <div class="kt-chips">${parseCsv(sd.featuresCsv).map((f) => `<span class="kt-chip">${esc(f)}</span>`).join("")}</div>
                        <div class="kt-sub-box" style="padding:0.68rem 0.8rem;font-size:0.77rem;display:flex;flex-direction:column;gap:0.25rem">
                          <strong>SCHEDULE (${ses.length} SESSION${ses.length === 1 ? "" : "S"})</strong>
                          ${ses.map((x) => `<div style="display:flex;justify-content:space-between;gap:0.4rem"><span>${esc(x.data?.sessionDate || "")} • ${esc(x.data?.title || "")}</span><strong style="color:#C86446">${x.data?.pricingModel === "Fixed Paid Ticket" ? ui.formatCurrency(x.data?.priceNzd || 0) : esc(x.data?.pricingModel || "Free")}</strong></div>`).join("")}
                        </div>
                        <div style="display:flex;flex-wrap:wrap;gap:0.5rem">
                          <button type="button" class="kt-btn kt-btn-sm" style="flex:1" data-kt-toggle-trip="${esc(selected.id)}">${inTrip ? `${KT_ICONS.check} In Roadtrip` : `${KT_ICONS.plus} Add to Roadtrip`}</button>
                          <button type="button" class="kt-btn kt-btn-primary kt-btn-sm" style="flex:1.2" data-kt-open-stop="${esc(selected.id)}">Event Sessions &amp; Stays →</button>
                        </div>
                      </div>
                    </article>`;
                })()
              : `<div class="kt-sub-box">No stops match this filter yet.</div>`
          }
        </div>
      </div>
    </div>`;
}

function renderRoadtripView(ui, state, data) {
  const esc = ui.escapeHtml;
  const myAlias = String(state.alias || "@traveler");
  const tripStops = [...myRoadtripStopIds(data, myAlias)].map((id) => data.stops.find((s) => s.id === id)).filter(Boolean);
  const bookedCount = tripStops.filter((s) => isStopBookedByMe(data, s.id, myAlias)).length;

  return `
    <div class="kt-panel">
      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:0.75rem">
        <div style="display:flex;align-items:center;gap:0.7rem">
          <button type="button" class="kt-btn kt-btn-sm" data-kt-go-tab="home">← Back</button>
          <span style="inline-size:2.4rem;block-size:2.4rem;border-radius:11px;background:#faeee9;color:#C86446;display:grid;place-items:center">${KT_ICONS.calendar}</span>
          <div>
            <h2 style="margin:0;font-family:var(--kt-serif);font-size:1.45rem">My Permaculture Roadtrip</h2>
            <div style="font-size:0.8rem;color:var(--kt-muted)">${tripStops.length} events planned • ${bookedCount} passes booked</div>
          </div>
        </div>
        <button type="button" class="kt-btn kt-btn-sm" data-kt-open-bookings-tab>${KT_ICONS.ticket} My Bookings in Profile</button>
      </div>

      ${
        tripStops.length === 0
          ? `<div class="kt-sub-box" style="text-align:center;padding:2.2rem">
               <strong style="font-family:var(--kt-serif);font-size:1.1rem">Your roadtrip is empty</strong>
               <p style="margin:0.3rem 0 0.8rem;font-size:0.84rem;color:var(--kt-muted)">Tap + on any tour stop to add it to your route.</p>
               <button type="button" class="kt-btn kt-btn-primary kt-btn-sm" data-kt-go-tab="home">Explore Tour Events</button>
             </div>`
          : tripStops
              .map((stop, idx) => {
                const booked = isStopBookedByMe(data, stop.id, myAlias);
                const ses = getStopSessions(data, stop.id);
                const stays = getStopStays(data, stop.id);
                return `
                  <article class="kt-card kt-card-pad" style="gap:0.75rem">
                    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:0.5rem">
                      <div style="display:flex;align-items:flex-start;gap:0.65rem">
                        <span style="inline-size:1.75rem;block-size:1.75rem;border-radius:999px;background:var(--kt-sage-soft);color:#2D5A27;display:grid;place-items:center;font-size:0.8rem;font-weight:800;flex-shrink:0">${idx + 1}</span>
                        <div>
                          <div style="font-size:0.75rem;font-weight:700;color:#C86446">${esc(stop.data?.region || "")}</div>
                          <h3 class="kt-card-title">${esc(stop.data?.title || "")}</h3>
                          <div style="font-size:0.78rem;color:var(--kt-muted);display:flex;align-items:center;gap:0.35rem">${KT_ICONS.calendar} ${esc(stop.data?.datesText || "")} • ${esc(stop.data?.town || "")}</div>
                        </div>
                      </div>
                      <button type="button" class="kt-btn kt-btn-sm" style="border:none;color:var(--kt-muted-soft)" data-kt-toggle-trip="${esc(stop.id)}" title="Remove">${KT_ICONS.trash}</button>
                    </div>
                    <div class="kt-sub-box" style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:0.5rem;padding:0.62rem 0.85rem">
                      <span style="font-size:0.82rem;color:${booked ? "#166534" : "#9e462d"};display:inline-flex;align-items:center;gap:0.35rem;font-weight:650">${KT_ICONS.ticket} ${booked ? "Pass Confirmed ✓" : "No booking yet"}</span>
                      <button type="button" class="kt-btn kt-btn-primary kt-btn-sm" data-kt-open-stop="${esc(stop.id)}">${booked ? "View Pass →" : "Book Event →"}</button>
                    </div>
                    <div style="background:#F3F8F1;border:1px solid #D6E4D1;border-radius:12px;padding:0.68rem 0.88rem;font-size:0.78rem;display:flex;flex-direction:column;gap:0.2rem">
                      <strong style="color:#2D5A27;display:inline-flex;align-items:center;gap:0.3rem">${KT_ICONS.sprout} AVAILABLE SESSIONS (${ses.length})</strong>
                      ${ses.slice(0, 2).map((s) => `<div style="display:flex;justify-content:space-between"><span>• ${esc(s.data?.title || "")}</span><span>${s.data?.pricingModel === "Fixed Paid Ticket" ? ui.formatCurrency(s.data?.priceNzd || 0) : esc(s.data?.pricingModel || "Free")}</span></div>`).join("")}
                      ${ses.length > 2 ? `<span style="color:#2D5A27;font-weight:700">+${ses.length - 2} more sessions on site</span>` : ""}
                    </div>
                    ${
                      stays.length > 0
                        ? `<div class="kt-sub-box" style="padding:0.68rem 0.88rem;font-size:0.78rem;display:flex;flex-direction:column;gap:0.2rem">
                             <strong style="color:var(--kt-ink);display:inline-flex;align-items:center;gap:0.3rem">${KT_ICONS.bed} FARM STAY &amp; CAMPING</strong>
                             ${stays.slice(0, 2).map((st) => `<div style="display:flex;justify-content:space-between"><span>${esc(st.data?.title || "")} (${esc(st.data?.stayType || "")})</span><strong style="color:#C86446">${ui.formatCurrency(st.data?.pricePerNight || 0)} NZD/night</strong></div>`).join("")}
                           </div>`
                        : ""
                    }
                    <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.78rem;color:var(--kt-muted)">
                      <span>Tap to customize sessions &amp; stay</span>
                      <button type="button" class="kt-foot-link" data-kt-open-stop="${esc(stop.id)}">Inspect Event →</button>
                    </div>
                  </article>`;
              })
              .join("")
      }
    </div>`;
}

function renderProfileView(ui, state, data) {
  const esc = ui.escapeHtml;
  const myAlias = String(state.alias || "@traveler");
  const myNorm = myAlias.toLowerCase();
  const myBookings = data.bookings.filter((b) => String(b.data?.guestAlias || "").toLowerCase() === myNorm);
  const myContact = data.contacts.find((c) => String(c.data?.alias || "").toLowerCase() === myNorm) || null;
  const cd = myContact?.data || {};
  const activeStyle = tourLocal.travelStyleDraft || cd.travelStyle || "Campervan";

  return `
    <div class="kt-panel">
      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:0.65rem">
        <div style="display:flex;flex-wrap:wrap;align-items:center;gap:0.55rem">
          <button type="button" class="kt-btn kt-btn-sm" data-kt-go-tab="home">← Back to Tour</button>
          <div class="kt-nav-group">
            <button type="button" class="kt-nav-pill" data-kt-profile-tab="bookings" aria-pressed="${tourLocal.profileTab === "bookings" ? "true" : "false"}">${KT_ICONS.ticket} My Bookings <span style="opacity:0.8">${myBookings.length}</span></button>
            <button type="button" class="kt-nav-pill" data-kt-profile-tab="profile" aria-pressed="${tourLocal.profileTab === "profile" ? "true" : "false"}">${KT_ICONS.user} Traveler Profile</button>
          </div>
        </div>
        <div style="display:flex;gap:0.45rem">
          <button type="button" class="kt-btn kt-btn-sm" data-kt-open-workspace>Spaces</button>
          <button type="button" class="kt-btn kt-btn-soft kt-btn-sm" data-kt-open-modal="invite">${KT_ICONS.invite} Invite Host</button>
        </div>
      </div>

      <div class="kt-sub-box" style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0.75rem">
        <div style="display:flex;align-items:center;gap:0.75rem">
          <div class="kt-avatar-circle" style="inline-size:2.9rem;block-size:2.9rem;background:#2D5A27;color:#fff;font-size:1.15rem">${esc(myAlias.replace(/^@/, "").slice(0, 1).toUpperCase())}</div>
          <div>
            <div style="display:flex;align-items:center;gap:0.45rem">
              <strong style="font-family:var(--kt-serif);font-size:1.15rem">Traveler Profile</strong>
              <span class="kt-pill" style="font-size:0.68rem">Shared Community Profile</span>
            </div>
            <div style="font-size:0.8rem;color:var(--kt-muted)">${esc(myAlias)} • ${esc(cd.homeRegion || "Aotearoa NZ")}</div>
          </div>
        </div>
        <button type="button" class="kt-btn kt-btn-soft kt-btn-sm" data-kt-open-profile="${esc(myAlias)}">View Public Profile</button>
      </div>

      ${
        tourLocal.profileTab === "bookings"
          ? myBookings.length === 0
            ? `<div class="kt-sub-box" style="text-align:center;padding:2.2rem">No bookings yet for ${esc(myAlias)}.</div>`
            : myBookings
                .map((b) => {
                  const bd = b.data || {};
                  const stop = data.stops.find((s) => s.id === bd.stopRef);
                  return `
                    <article class="kt-card kt-card-pad">
                      <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem">
                        <div>
                          <span class="mono" style="font-size:0.76rem;color:var(--kt-muted)">${esc(bd.alias || b.id)}</span>
                          <h3 class="kt-card-title">${esc(stop?.data?.title || "Tour Stop")}</h3>
                        </div>
                        <span class="kt-pill ${bd.status === "Confirmed" ? "" : bd.status === "Cancelled" ? "kt-pill-terra" : "kt-pill-warn"}">${esc(bd.status || "")}</span>
                      </div>
                      ${bd.arrivalUnlocked && stop ? `<div style="padding:0.6rem 0.8rem;border-radius:10px;background:var(--kt-sage-soft);font-size:0.82rem;color:#2D5A27"><strong>Arrival Details Unlocked:</strong> ${esc(stop.data?.arrivalSecrets || stop.data?.publicArea || "")}</div>` : ""}
                      <div style="display:flex;flex-wrap:wrap;gap:0.4rem">
                        ${stop ? `<button type="button" class="kt-btn kt-btn-sm" data-kt-download-ics="${esc(b.id)}">Add to Calendar (.ics)</button>` : ""}
                        ${bd.status === "Pending Payment" ? `<label class="kt-btn kt-btn-soft kt-btn-sm" style="cursor:pointer">Upload Proof<input type="file" accept="image/*" data-kt-upload-proof="${esc(b.id)}" hidden /></label>` : ""}
                        ${bd.status !== "Cancelled" ? `<button type="button" class="kt-btn kt-btn-danger kt-btn-sm" data-kt-cancel-booking="${esc(b.id)}">Cancel Reservation</button>` : ""}
                      </div>
                    </article>`;
                })
                .join("")
          : `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,310px),1fr));gap:1rem;align-items:start">
               <form class="kt-card kt-card-pad" data-kt-profile-form="${esc(myContact?.id || "")}">
                 <div style="display:flex;align-items:center;gap:0.55rem">
                   <span style="inline-size:2.1rem;block-size:2.1rem;border-radius:999px;background:#2D5A27;color:#fff;display:grid;place-items:center">${KT_ICONS.user}</span>
                   <div>
                     <strong style="font-size:0.84rem;letter-spacing:0.03em">TOUR PROFILE &amp; CONTACT DETAILS</strong>
                     <div style="font-size:0.75rem;color:var(--kt-muted)">Used for farm check-in, workshop attendance &amp; dietary needs</div>
                   </div>
                 </div>
                 <div class="kt-form-grid">
                   <div class="kt-field"><label>Community Alias *</label><input class="kt-input" name="alias" value="${esc(myAlias)}" readonly /></div>
                   <div class="kt-field"><label>Home Region</label><input class="kt-input" name="homeRegion" value="${esc(cd.homeRegion || "")}" placeholder="e.g. Auckland / Tāmaki Makaurau" /></div>
                 </div>
                 <div class="kt-field">
                   <label>Travel Style &amp; Vehicle</label>
                   <div class="kt-chips">
                     ${TOUR_TRAVEL_STYLES.map((st) => `<button type="button" class="kt-style-pill" data-kt-pick-style="${esc(st.id)}" aria-pressed="${activeStyle === st.id ? "true" : "false"}"><span>${st.emoji}</span><span>${esc(st.label)}</span></button>`).join("")}
                   </div>
                 </div>
                 <div class="kt-form-grid">
                   <div class="kt-field"><label>Dietary Requirements</label><input class="kt-input" name="dietaryNotes" value="${esc(cd.dietaryNotes || "")}" placeholder="e.g. Vegetarian, Gluten-Free" /></div>
                   <div class="kt-field"><label>Emergency Contact</label><input class="kt-input" name="emergencyContact" value="${esc(cd.emergencyContact || "")}" placeholder="e.g. +64 21 000 0000" /></div>
                 </div>
                 <div class="kt-field"><label>Community Bio (shown on Public Profile)</label><textarea class="kt-textarea" name="bio" rows="2" placeholder="Share your permaculture interests, soil work, or what you're excited to learn…">${esc(cd.bio || "")}</textarea></div>
                 <div class="kt-field"><label>Seed &amp; Plant Swap Offerings</label><input class="kt-input" name="seedSwaps" value="${esc(cd.seedSwaps || "")}" placeholder="e.g. Heritage Kūmara, heirloom vegetable seeds" /></div>
                 <label style="display:flex;align-items:center;gap:0.45rem;font-size:0.8rem"><input type="checkbox" name="showBookingsPublic"${cd.showBookingsPublic ? " checked" : ""} /> Show Bookings on Public Profile</label>
                 <div style="display:flex;justify-content:flex-end"><button type="submit" class="kt-btn kt-btn-primary">Save Traveler Profile</button></div>
               </form>

               <div class="kt-card kt-card-pad" style="gap:0.8rem">
                 <div style="display:flex;align-items:center;gap:0.55rem">
                   <span style="inline-size:2.1rem;block-size:2.1rem;border-radius:999px;background:#faeee9;color:#C86446;display:grid;place-items:center">${KT_ICONS.invite}</span>
                   <div>
                     <strong style="font-size:0.84rem;letter-spacing:0.03em">TRAVELING COMPANIONS (OPTIONAL)</strong>
                     <div style="font-size:0.75rem;color:var(--kt-muted)">Add companions if others are joining your tour.</div>
                   </div>
                 </div>
                 <div class="kt-sub-box" style="font-size:0.8rem;color:var(--kt-muted)">
                   <strong style="color:var(--kt-ink);display:block;margin-block-end:0.2rem">Allow Authorized Companions to Book on Behalf</strong>
                   Companions marked with booking permissions can reserve workshop seats and farm stays under your tour group.
                 </div>
                 <div class="kt-sub-box" style="text-align:center;color:var(--kt-muted);font-size:0.82rem;padding:1.4rem">
                   Traveling solo (no companions registered).
                 </div>
               </div>
             </div>`
      }
    </div>`;
}

function renderChatView(ui, state, data) {
  const esc = ui.escapeHtml;
  const scope = tourLocal.chatScope;
  let roomKey = "#tour-everyone";
  let roomLabel = "Everyone";
  if (scope === "region") {
    roomKey = tourLocal.chatTarget.startsWith("#region-") ? tourLocal.chatTarget : `#region-${String(data.legs[0]?.data?.title || "general").toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
    const leg = data.legs.find((l) => `#region-${String(l.data?.title || "").toLowerCase().replace(/[^a-z0-9]+/g, "-")}` === roomKey);
    roomLabel = leg ? leg.data?.title : roomKey;
  } else if (scope === "event") {
    const stop = data.stops.find((s) => s.data?.alias === tourLocal.chatTarget || s.id === tourLocal.chatTarget) || data.stops[0];
    if (stop) {
      roomKey = String(stop.data?.alias || `#stop-${stop.id}`);
      roomLabel = String(stop.data?.title || roomKey);
    }
  }
  const msgs = data.chatMessages.filter((m) => String(m.data?.roomKey || "") === roomKey);

  return `
    <div class="kt-chat-shell">
      <div style="padding:0.75rem 1rem;border-block-end:1px solid var(--kt-border);display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0.5rem;background:var(--kt-bg-soft)">
        <div style="display:flex;flex-wrap:wrap;align-items:center;gap:0.55rem">
          <div class="kt-mode-switch">
            <button type="button" data-kt-chat-scope="everyone" aria-pressed="${scope === "everyone" ? "true" : "false"}">Everyone</button>
            <button type="button" data-kt-chat-scope="region" aria-pressed="${scope === "region" ? "true" : "false"}">Region</button>
            <button type="button" data-kt-chat-scope="event" aria-pressed="${scope === "event" ? "true" : "false"}">Event</button>
          </div>
          ${
            scope === "region"
              ? `<select class="kt-select" data-kt-chat-target>${data.legs.map((l) => {
                  const rk = `#region-${String(l.data?.title || "").toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
                  return `<option value="${esc(rk)}"${roomKey === rk ? " selected" : ""}>${esc(l.data?.title || "")}</option>`;
                }).join("")}</select>`
              : scope === "event"
                ? `<select class="kt-select" data-kt-chat-target>${data.stops.map((s) => `<option value="${esc(s.data?.alias || s.id)}"${roomKey === s.data?.alias ? " selected" : ""}>${esc(s.data?.title || "")}</option>`).join("")}</select>`
                : `<span style="font-size:0.82rem;color:var(--kt-muted);display:inline-flex;align-items:center;gap:0.35rem"><span class="kt-live-dot"></span> ${esc(roomLabel)}</span>`
          }
        </div>
      </div>
      <div class="kt-chat-messages">
        ${
          msgs.length === 0
            ? `<div style="margin:auto;color:var(--kt-muted);font-size:0.85rem">No messages in ${esc(roomLabel)} yet. Say kia ora below!</div>`
            : msgs
                .map((m) => `
                  <div class="kt-chat-msg">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;margin-block-end:0.2rem">
                      <button type="button" class="kt-foot-link" data-kt-open-profile="${esc(m.createdBy || "@traveler")}">${esc(m.createdBy || "@traveler")}</button>
                      <span style="font-size:0.7rem;color:var(--kt-muted-soft)">${esc(String(m.createdAt || "").slice(0, 16).replace("T", " "))}</span>
                    </div>
                    <div style="font-size:0.87rem;line-height:1.45;white-space:pre-wrap">${esc(m.data?.body || "")}</div>
                  </div>`)
                .join("")
        }
      </div>
      <form data-kt-chat-form data-room-key="${esc(roomKey)}" data-room-label="${esc(roomLabel)}" style="padding:0.72rem 0.95rem;border-block-start:1px solid var(--kt-border);display:flex;gap:0.5rem;background:var(--kt-surface)">
        <input class="kt-input" style="flex:1" name="body" placeholder="Message ${esc(roomLabel)} as ${esc(state.alias || "@traveler")}… (Press Enter to send)" required />
        <button type="submit" class="kt-btn kt-btn-primary kt-btn-sm">Send</button>
      </form>
    </div>`;
}

function renderCheckoutView(ui, state, data) {
  const esc = ui.escapeHtml;
  const stop = data.stops.find((s) => s.id === tourLocal.activeStopId) || data.stops[0];
  if (!stop) return `<div class="kt-panel">Select a stop first.</div>`;

  if (tourLocal.lastBookingId) {
    const booking = data.bookings.find((b) => b.id === tourLocal.lastBookingId);
    if (booking) {
      const bd = booking.data || {};
      const sesIds = parseCsv(bd.sessionRefsCsv);
      const bookedSes = data.sessions.filter((s) => sesIds.includes(s.id));
      const stayObj = bd.stayRef ? data.stays.find((st) => st.id === bd.stayRef) : null;
      return `
        <section class="kt-panel" style="max-inline-size:700px;margin-inline:auto">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <span class="kt-pill ${bd.status === "Confirmed" ? "" : "kt-pill-warn"}">${bd.status === "Confirmed" ? "Confirmed ✓" : "Pending Payment"}</span>
            <strong class="mono" style="color:#2D5A27">${esc(bd.alias || booking.id)}</strong>
          </div>
          <h2 style="margin:0;font-family:var(--kt-serif)">${esc(stop.data?.title || "")}</h2>
          <div style="font-size:0.84rem;color:var(--kt-muted)">
            Sessions: ${bookedSes.map((s) => esc(s.data?.title || "")).join(", ") || "None"}
            ${stayObj ? ` • Stay: ${esc(stayObj.data?.title || "")} (${bd.stayNights || 1}n)` : ""}
            • Total: <strong>${bd.totalNzdDue > 0 ? `${ui.formatCurrency(bd.totalNzdDue)} NZD` : "Free / Koha"}</strong>
          </div>
          ${
            bd.arrivalUnlocked
              ? `<div style="padding:0.8rem;border-radius:12px;background:var(--kt-sage-soft);font-size:0.84rem;color:#2D5A27"><strong>Arrival Unlocked:</strong> ${esc(stop.data?.arrivalSecrets || stop.data?.publicArea || "")}</div>`
              : `<div class="kt-sub-box" style="font-size:0.83rem;display:grid;gap:0.25rem">
                   <strong>Direct NZ Bank Transfer</strong>
                   <div>Bank: ${esc(stop.data?.bankTitle || "Contact host")} • Alias: ${esc(stop.data?.bankAccountAlias || stop.data?.stewardAlias || "")}</div>
                   <div>Account: <span class="mono">${esc(stop.data?.bankAccountNumber || "Awaiting host details")}</span> • Ref: <span class="mono">${esc(bd.alias || "")}</span></div>
                   <label style="margin-block-start:0.35rem;font-size:0.78rem;font-weight:700">Upload Proof Screenshot<input type="file" accept="image/*" data-kt-upload-proof="${esc(booking.id)}" style="display:block;margin-block-start:0.25rem" /></label>
                   ${bd.paymentProofUrl ? `<div style="color:#2D5A27;font-weight:700">✓ Proof Attached</div>` : ""}
                 </div>`
          }
          <div style="display:flex;flex-wrap:wrap;gap:0.45rem">
            <button type="button" class="kt-btn kt-btn-primary kt-btn-sm" data-kt-download-ics="${esc(booking.id)}">Add to Calendar (.ics)</button>
            <button type="button" class="kt-btn kt-btn-soft kt-btn-sm" data-kt-open-bookings-tab>View in My Bookings</button>
            <button type="button" class="kt-btn kt-btn-sm" data-kt-back-events>Done</button>
          </div>
        </section>`;
    }
  }

  const calc = calcStopTotal(data, stop.id);
  const hasSwap = calc.sessions.some((s) => s.data?.pricingModel === "Seed/Produce Swap");

  return `
    <div style="max-inline-size:740px;margin-inline:auto;width:100%;display:flex;flex-direction:column;gap:0.75rem">
      <button type="button" class="kt-btn kt-btn-sm" style="align-self:flex-start" data-kt-open-stop="${esc(stop.id)}">← Back to Stop</button>
      <form class="kt-panel" data-kt-booking-form="${esc(stop.id)}">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.4rem">
          <h2 style="margin:0;font-family:var(--kt-serif)">Register Pass — ${esc(stop.data?.title || "")}</h2>
          <span class="kt-pill">${calc.total > 0 ? `${ui.formatCurrency(calc.total)} NZD` : "Free / Koha"}</span>
        </div>
        <div class="kt-form-grid">
          <div class="kt-field"><label>Guest Handle *</label><input class="kt-input" name="guestAlias" value="${esc(state.alias || "@traveler")}" required /></div>
          <div class="kt-field"><label>Email *</label><input class="kt-input" name="guestEmail" type="email" required /></div>
          <div class="kt-field"><label>Mobile Phone *</label><input class="kt-input" name="guestPhone" required /></div>
          <div class="kt-field"><label>Party Size</label><input class="kt-input" name="partySize" type="number" min="1" max="20" value="1" /></div>
        </div>
        <div class="kt-form-grid">
          <div class="kt-field"><label>Pod Payment</label><select class="kt-select" name="podPayMode"><option value="together">Pay together</option><option value="separate">Pay separately</option></select></div>
          ${calc.total > 0 ? `<div class="kt-field"><label>Payment Method</label><select class="kt-select" name="paymentMethod"><option value="bank_transfer">NZ Bank Transfer</option>${stop.data?.acceptsCash ? `<option value="cash_on_arrival">Cash on Arrival</option>` : ""}</select></div>` : ""}
        </div>
        <div class="kt-field"><label>Dietary / Access Notes</label><input class="kt-input" name="dietaryNotes" /></div>
        ${hasSwap ? `<div class="kt-field"><label>Seeds / Produce to Swap</label><input class="kt-input" name="swapOfferings" /></div>` : ""}
        <div class="kt-field"><label>Your Space (optional receipt Envelope)</label><input class="kt-input" name="visitorCell" placeholder="@your-space" /></div>
        <div style="display:flex;justify-content:flex-end"><button type="submit" class="kt-btn kt-btn-primary">${calc.total > 0 ? "Submit Registration & Generate Reference" : "Get Free / Koha Pass"}</button></div>
      </form>
    </div>`;
}

function renderHostPortalView(ui, state, data) {
  const esc = ui.escapeHtml;
  const activeStop = data.stops.find((s) => s.id === tourLocal.hostStopId) || data.stops[0] || null;
  const stopBookings = activeStop ? data.bookings.filter((b) => String(b.data?.stopRef || "") === activeStop.id) : [];
  const q = tourLocal.hostSearch.trim().toLowerCase();
  const visibleBookings = stopBookings.filter((b) => !q || `${b.data?.alias || ""} ${b.data?.guestAlias || ""} ${b.data?.status || ""}`.toLowerCase().includes(q));
  const settleRow = activeStop ? data.settleRows.find((r) => r.groupKey === activeStop.id) : null;

  if (tourLocal.hostSubView === "create_stop" || (tourLocal.hostSubView === "edit_stop" && activeStop)) {
    const editing = tourLocal.hostSubView === "edit_stop" ? activeStop : null;
    const ed = editing?.data || safeJsonParse(localStorage.getItem("kt_stop_draft_v1"), {});
    const draftFeats = new Set(parseCsv(ed.featuresCsv).map(normDash));
    return `
      <form class="kt-panel" data-kt-stop-form="${esc(editing?.id || "")}">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <h2 style="margin:0;font-family:var(--kt-serif)">${editing ? "Edit Tour Stop" : "Register Your Land / Event"}</h2>
          <button type="button" class="kt-btn kt-btn-sm" data-kt-host-sub="dashboard">Cancel</button>
        </div>
        <div class="kt-form-grid">
          <div class="kt-field"><label>Title *</label><input class="kt-input" name="title" value="${esc(ed.title || "")}" required /></div>
          <div class="kt-field"><label>Region *</label><select class="kt-select" name="legRef" required>${data.legs.map((l) => `<option value="${esc(l.id)}"${ed.legRef === l.id ? " selected" : ""}>${esc(l.data?.title || "")}</option>`).join("")}</select></div>
          <div class="kt-field"><label>Town *</label><input class="kt-input" name="town" value="${esc(ed.town || "")}" required /></div>
          <div class="kt-field"><label>Start Date *</label><input class="kt-input" name="startDate" type="date" value="${esc(ed.startDate || "2027-01-25")}" required /></div>
          <div class="kt-field"><label>End Date *</label><input class="kt-input" name="endDate" type="date" value="${esc(ed.endDate || "2027-01-26")}" required /></div>
          <div class="kt-field"><label>Display Dates *</label><input class="kt-input" name="datesText" value="${esc(ed.datesText || "Jan 25–26, 2027")}" required /></div>
          <div class="kt-field"><label>Scale</label><input class="kt-input" name="landScale" value="${esc(ed.landScale || "")}" /></div>
          <div class="kt-field"><label>Steward Handle *</label><input class="kt-input" name="stewardAlias" value="${esc(ed.stewardAlias || state.alias || "@steward")}" required /></div>
        </div>
        <div class="kt-field"><label>Hero Image URL (optional)</label><input class="kt-input" name="heroImage" value="${esc(ed.heroImage || "")}" placeholder="/assets/tour/..." /></div>
        <div class="kt-field"><label>Public Area</label><input class="kt-input" name="publicArea" value="${esc(ed.publicArea || "")}" /></div>
        <div class="kt-field"><label>Private Arrival Directions (unlocked on Confirmed)</label><textarea class="kt-textarea" name="arrivalSecrets" rows="2">${esc(ed.arrivalSecrets || "")}</textarea></div>
        <div class="kt-field"><label>Land Vision *</label><textarea class="kt-textarea" name="landVision" rows="2" required>${esc(ed.landVision || "")}</textarea></div>
        <div class="kt-field"><label>Site History</label><textarea class="kt-textarea" name="siteHistory" rows="2">${esc(ed.siteHistory || "")}</textarea></div>
        <div class="kt-field"><label>Features</label><div class="kt-chips">${TOUR_FEATURES.map((f) => `<label class="kt-chip" style="cursor:pointer"><input type="checkbox" name="features" value="${esc(f)}"${draftFeats.has(normDash(f)) ? " checked" : ""} /> ${esc(f)}</label>`).join("")}</div></div>
        <div style="display:flex;justify-content:flex-end"><button type="submit" class="kt-btn kt-btn-primary">${editing ? "Save Changes" : "Publish Stop"}</button></div>
      </form>`;
  }

  if (tourLocal.hostSubView === "settlement" && activeStop) {
    const sd = activeStop.data || {};
    return `
      <form class="kt-panel" data-kt-settlement-form="${esc(activeStop.id)}" style="max-inline-size:660px">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <h2 style="margin:0;font-family:var(--kt-serif)">Bank Details — ${esc(sd.title || "")}</h2>
          <button type="button" class="kt-btn kt-btn-sm" data-kt-host-sub="dashboard">Back</button>
        </div>
        <div class="kt-chips">${NZ_BANKS.map((b) => `<button type="button" class="kt-btn kt-btn-sm" data-kt-bank-preset="${esc(b)}">${esc(b)}</button>`).join("")}</div>
        <div class="kt-form-grid">
          <div class="kt-field"><label>Bank Title</label><input class="kt-input" name="bankTitle" value="${esc(sd.bankTitle || "")}" /></div>
          <div class="kt-field"><label>Account Alias</label><input class="kt-input" name="bankAccountAlias" value="${esc(sd.bankAccountAlias || sd.stewardAlias || "")}" /></div>
          <div class="kt-field"><label>Account Number</label><input class="kt-input mono" name="bankAccountNumber" value="${esc(sd.bankAccountNumber || "")}" /></div>
        </div>
        <div class="kt-field"><label>Transfer Instructions</label><textarea class="kt-textarea" name="bankInstructions" rows="2">${esc(sd.bankInstructions || "")}</textarea></div>
        <label style="display:flex;align-items:center;gap:0.45rem;font-size:0.84rem"><input type="checkbox" name="acceptsCash"${sd.acceptsCash ? " checked" : ""} /> Accept Cash on Arrival</label>
        <div style="display:flex;justify-content:flex-end"><button type="submit" class="kt-btn kt-btn-primary">Save Settlement Details</button></div>
      </form>`;
  }

  return `
    <div class="kt-panel">
      <div class="kt-filter-row" style="justify-content:space-between">
        <div>
          <span class="kt-pill">Host Portal • Direct Settlements (0% Platform Fee)</span>
          <h2 style="margin:0.3rem 0 0;font-family:var(--kt-serif);font-size:1.55rem">${esc(activeStop?.data?.title || "Host Dashboard")}</h2>
        </div>
        <div class="kt-filter-row">
          ${data.stops.length > 1 ? `<select class="kt-select" data-kt-host-stop-select>${data.stops.map((s) => `<option value="${esc(s.id)}"${activeStop?.id === s.id ? " selected" : ""}>${esc(s.data?.title || "")}</option>`).join("")}</select>` : ""}
          <button type="button" class="kt-btn kt-btn-primary kt-btn-sm" data-kt-host-sub="create_stop">+ Add Event</button>
          ${activeStop ? `<button type="button" class="kt-btn kt-btn-sm" data-kt-host-sub="edit_stop">Edit Event</button>` : ""}
          ${activeStop ? `<button type="button" class="kt-btn kt-btn-sm kt-btn-soft" data-kt-add-session="${esc(activeStop.id)}">+ Session</button>` : ""}
          ${activeStop ? `<button type="button" class="kt-btn kt-btn-sm kt-btn-soft" data-kt-add-stay="${esc(activeStop.id)}">+ Stay</button>` : ""}
          ${activeStop ? `<button type="button" class="kt-btn kt-btn-sm" data-kt-host-sub="settlement">Bank Details</button>` : ""}
          <button type="button" class="kt-btn kt-btn-sm" data-kt-open-modal="invite">Invite Host</button>
        </div>
      </div>

      <div class="kt-kpi-grid">
        <div class="kt-kpi"><div class="kt-kpi-lbl">Total Registrations</div><div class="kt-kpi-val">${Number(settleRow?.values?.registrations ?? 0)}</div></div>
        <div class="kt-kpi"><div class="kt-kpi-lbl">Pending Bank Payment</div><div class="kt-kpi-val" style="color:#C86446">${Number(settleRow?.values?.pendingCount ?? 0)}</div></div>
        <div class="kt-kpi"><div class="kt-kpi-lbl">Confirmed Attendees</div><div class="kt-kpi-val" style="color:#2D5A27">${Number(settleRow?.values?.confirmedCount ?? 0)}</div></div>
        <div class="kt-kpi"><div class="kt-kpi-lbl">Cleared Revenue (NZD)</div><div class="kt-kpi-val" style="color:#2D5A27">${ui.formatCurrency(Number(settleRow?.values?.clearedNzd ?? 0))}</div></div>
      </div>

      <div class="kt-filter-row" style="justify-content:space-between">
        <input class="kt-input" type="search" data-kt-host-search value="${esc(tourLocal.hostSearch)}" placeholder="Search reference, alias…" />
        ${activeStop ? `<button type="button" class="kt-btn kt-btn-sm" data-kt-manual-booking="${esc(activeStop.id)}">+ Log Companion / Manual Entry</button>` : ""}
      </div>

      <div class="kt-table-wrap">
        <table class="kt-table">
          <thead><tr><th>Guest Alias</th><th>Reference</th><th>Party</th><th>Total Due</th><th>Proof</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            ${
              visibleBookings.length === 0
                ? `<tr><td colspan="7" style="text-align:center;color:var(--kt-muted);padding:1.4rem">No registrations yet.</td></tr>`
                : visibleBookings
                    .map((b) => {
                      const bd = b.data || {};
                      return `
                        <tr>
                          <td><strong>${esc(bd.guestAlias || "")}</strong><div style="font-size:0.74rem;color:var(--kt-muted)">${esc(bd.guestEmail || "")} ${esc(bd.guestPhone || "")}</div></td>
                          <td class="mono">${esc(bd.alias || b.id)}</td>
                          <td>${bd.partySize || 1}</td>
                          <td>${bd.totalNzdDue > 0 ? ui.formatCurrency(bd.totalNzdDue) : "Free / Koha"}</td>
                          <td>${bd.paymentProofUrl ? `<button type="button" class="kt-btn kt-btn-sm" data-kt-view-proof="${esc(b.id)}">View Proof</button>` : "—"}</td>
                          <td><span class="kt-pill ${bd.status === "Confirmed" ? "" : bd.status === "Cancelled" ? "kt-pill-terra" : "kt-pill-warn"}">${esc(bd.status || "")}</span></td>
                          <td>
                            <div style="display:flex;flex-wrap:wrap;gap:0.28rem">
                              ${bd.status === "Pending Payment" ? `<button type="button" class="kt-btn kt-btn-primary kt-btn-sm" data-kt-confirm-booking="${esc(b.id)}">Confirm Payment</button>` : ""}
                              ${bd.status === "Confirmed" ? `<button type="button" class="kt-btn kt-btn-sm" data-kt-revert-booking="${esc(b.id)}">Revert</button>` : ""}
                              ${bd.timeRequestStatus === "requested" ? `<button type="button" class="kt-btn kt-btn-soft kt-btn-sm" data-kt-confirm-time="${esc(b.id)}">Confirm Time</button>` : ""}
                              ${bd.status !== "Cancelled" ? `<button type="button" class="kt-btn kt-btn-danger kt-btn-sm" data-kt-cancel-booking="${esc(b.id)}">Cancel</button>` : ""}
                            </div>
                          </td>
                        </tr>`;
                    })
                    .join("")
            }
          </tbody>
        </table>
      </div>
    </div>`;
}

function renderPublicProfileView(ui, state, data) {
  const esc = ui.escapeHtml;
  const target = String(tourLocal.publicProfileAlias || state.alias || "@sine").toLowerCase();
  const contact = data.contacts.find((c) => String(c.data?.alias || "").toLowerCase() === target);
  const hosted = data.stops.filter((s) => String(s.data?.stewardAlias || "").toLowerCase() === target);
  const attending = data.bookings.filter((b) => String(b.data?.guestAlias || "").toLowerCase() === target && String(b.data?.status || "") !== "Cancelled");
  const msgs = data.chatMessages.filter((m) => String(m.createdBy || "").toLowerCase() === target);
  const channels = new Set(msgs.map((m) => m.data?.roomKey)).size;
  const avatar = contact?.data?.avatarUrl || hosted[0]?.data?.hostAvatar || "";

  return `
    <div class="kt-panel">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <button type="button" class="kt-btn kt-btn-sm" data-kt-back-events>← Back to Tour Events</button>
        <button type="button" class="kt-btn kt-btn-sm" data-kt-copy-profile="${esc(target)}">Copy Profile Link</button>
      </div>
      <div style="display:flex;align-items:center;gap:0.95rem">
        <div class="kt-avatar-circle">${avatar ? `<img src="${esc(avatar)}" alt="${esc(target)}" referrerpolicy="no-referrer" />` : esc(target.replace(/^@/, "").slice(0, 1).toUpperCase())}</div>
        <div>
          <span class="kt-pill">${hosted.length > 0 ? "Host Steward & Tour Traveler" : "Tour Traveler"}</span>
          <h2 style="margin:0.25rem 0 0;font-family:var(--kt-serif);font-size:1.55rem">${esc(target)}</h2>
          <div style="font-size:0.82rem;color:var(--kt-muted)">${esc(contact?.data?.homeRegion || "Aotearoa NZ")} ${contact?.data?.travelStyle ? `• ${esc(contact.data.travelStyle)}` : ""}</div>
        </div>
      </div>
      <p style="margin:0;font-size:0.9rem;color:var(--kt-muted)">${esc(contact?.data?.bio || hosted[0]?.data?.hostBio || "Permaculture tour participant.")}</p>
      <div class="kt-kpi-grid">
        <div class="kt-kpi"><div class="kt-kpi-lbl">Hosted Stops</div><div class="kt-kpi-val">${hosted.length}</div></div>
        <div class="kt-kpi"><div class="kt-kpi-lbl">Stops Attending</div><div class="kt-kpi-val">${attending.length}</div></div>
        <div class="kt-kpi"><div class="kt-kpi-lbl">Chat Messages</div><div class="kt-kpi-val">${msgs.length}</div></div>
        <div class="kt-kpi"><div class="kt-kpi-lbl">Channels Active</div><div class="kt-kpi-val">${channels}</div></div>
      </div>
      ${
        hosted.length > 0
          ? `<div class="kt-grid">${hosted.map((s) => `<article class="kt-card kt-card-pad"><span class="kt-pill" style="align-self:flex-start">${esc(s.data?.datesText || "")}</span><h3 class="kt-card-title">${esc(s.data?.title || "")}</h3><button type="button" class="kt-btn kt-btn-primary kt-btn-sm" style="align-self:flex-start" data-kt-open-stop="${esc(s.id)}">View Stop →</button></article>`).join("")}</div>`
          : ""
      }
    </div>`;
}

function renderModal(ui, state, data) {
  const esc = ui.escapeHtml;
  if (tourLocal.modal === "invite") {
    return `
      <div class="kt-modal-backdrop" data-kt-close-modal-bg>
        <div class="kt-modal" role="dialog" aria-modal="true" aria-label="Invite a host">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <h2 style="margin:0;font-family:var(--kt-serif)">Invite Someone to Add Their Events</h2>
            <button type="button" class="kt-btn kt-btn-sm" data-kt-close-modal>✕</button>
          </div>
          <div class="kt-mode-switch" style="align-self:flex-start">
            <button type="button" data-kt-invite-tab="create" aria-pressed="${tourLocal.inviteTab === "create" ? "true" : "false"}">Create Invite</button>
            <button type="button" data-kt-invite-tab="sent" aria-pressed="${tourLocal.inviteTab === "sent" ? "true" : "false"}">Sent Invites (${data.invites.length})</button>
          </div>
          ${
            tourLocal.inviteTab === "create"
              ? `<form data-kt-invite-form style="display:flex;flex-direction:column;gap:0.7rem">
                   <div class="kt-form-grid">
                     <div class="kt-field"><label>Your Alias *</label><input class="kt-input" name="inviterAlias" value="${esc(state.alias || "@host")}" required /></div>
                     <div class="kt-field"><label>Recipient Alias *</label><input class="kt-input" name="recipientAlias" placeholder="@grower" required /></div>
                     <div class="kt-field"><label>Suggested Tour Region</label><select class="kt-select" name="suggestedRegion">${data.legs.map((l) => `<option value="${esc(l.data?.title || "")}">${esc(l.data?.title || "")}</option>`).join("")}</select></div>
                     <div class="kt-field"><label>Recipient Email (optional)</label><input class="kt-input" name="recipientEmail" type="email" /></div>
                   </div>
                   <div class="kt-field"><label>Direct Note (0/500)</label><textarea class="kt-textarea" name="inviteNote" maxlength="500" rows="2"></textarea></div>
                   <div style="display:flex;justify-content:flex-end"><button type="submit" class="kt-btn kt-btn-primary">Create Invite Link</button></div>
                 </form>`
              : `<div style="display:flex;flex-direction:column;gap:0.5rem">
                   ${data.invites.map((inv) => `<div class="kt-sub-box" style="display:flex;justify-content:space-between;align-items:center;padding:0.6rem 0.8rem"><div><strong>${esc(inv.data?.recipientAlias || "")}</strong> <span class="mono" style="font-size:0.75rem;color:var(--kt-muted)">${esc(inv.data?.alias || "")}</span></div><div style="display:flex;gap:0.3rem;align-items:center"><span class="kt-chip kt-chip-neutral">${esc(inv.data?.status || "pending")}</span>${inv.data?.status === "pending" ? `<button type="button" class="kt-btn kt-btn-danger kt-btn-sm" data-kt-revoke-invite="${esc(inv.id)}">Revoke</button>` : ""}</div></div>`).join("")}
                 </div>`
          }
        </div>
      </div>`;
  }
  if (tourLocal.modal === "proof" && tourLocal.modalData?.url) {
    return `
      <div class="kt-modal-backdrop" data-kt-close-modal-bg>
        <div class="kt-modal" role="dialog" aria-modal="true" aria-label="Payment proof">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <h2 style="margin:0;font-family:var(--kt-serif)">Payment Proof</h2>
            <button type="button" class="kt-btn kt-btn-sm" data-kt-close-modal>✕</button>
          </div>
          <img src="${esc(tourLocal.modalData.url)}" alt="Transfer proof" style="max-inline-size:100%;border-radius:10px" />
        </div>
      </div>`;
  }
  return "";
}

function renderTourApp(ui, state, opts = {}) {
  const esc = ui.escapeHtml;
  const data = getTourData(state);
  const mode = opts.mode || "shell"; // "shell" | "site-visitor" | "site-studio"
  const tabs = buildTopTabs(state);
  const activeTab = mode === "shell" ? (opts.tab || "home") : tourLocal.siteTab;
  const roadtripCount = myRoadtripStopIds(data, state.alias || "@traveler").size;
  const cellParam = encodeURIComponent(state.cellId || "kiwi-tour-2027");

  let bodyHtml = "";
  if (tourLocal.subView === "detail") bodyHtml = renderDetailView(ui, state, data);
  else if (tourLocal.subView === "checkout") bodyHtml = renderCheckoutView(ui, state, data);
  else if (tourLocal.subView === "public_profile") bodyHtml = renderPublicProfileView(ui, state, data);
  else if (activeTab === "map") bodyHtml = renderMapView(ui, state, data);
  else if (activeTab === "roadtrip") bodyHtml = renderRoadtripView(ui, state, data);
  else if (activeTab === "profile") bodyHtml = renderProfileView(ui, state, data);
  else if (activeTab === "chat") bodyHtml = renderChatView(ui, state, data);
  else if (activeTab === "host") bodyHtml = renderHostPortalView(ui, state, data);
  else bodyHtml = renderEventsView(ui, state, data);

  const headerHtml =
    mode === "site-visitor"
      ? `<header class="kt-visitor-header">
           <div class="kt-visitor-header-inner">
             <button type="button" class="kt-brand" data-kt-site-tab="home">
               <span class="kt-brand-mark" aria-hidden="true">${KT_ICONS.sprout}</span>
               <span class="kt-brand-title">The Great Kiwi Permaculture Tour</span>
               <span style="background:#C86446;color:#fff;font-size:0.68rem;font-weight:800;padding:0.16rem 0.48rem;border-radius:999px">2027</span>
             </button>
             ${renderOriginalNavGroup(esc, state, activeTab, false)}
             ${renderOriginalRightControls(esc, state, activeTab, false)}
           </div>
         </header>`
      : mode === "site-studio"
        ? `<div style="max-inline-size:1240px;inline-size:100%;margin-inline:auto;padding:0.65rem 1.25rem 0;display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:0.5rem">
             ${renderOriginalNavGroup(esc, state, activeTab, false)}
             ${renderOriginalRightControls(esc, state, activeTab, false)}
           </div>`
        : "";

  const mobileBottomNavHtml =
    mode === "shell"
      ? `<nav class="shell-bottom-nav" aria-label="Tour mobile navigation">
           ${tabs
             .map(
               (t) =>
                 `<button type="button" data-shell-tab="${esc(t.id)}"${activeTab === t.id && !tourLocal.subView ? ' aria-current="page"' : ""}><span>${esc(t.label)}</span></button>`,
             )
             .join("")}
         </nav>`
      : "";

  const footerHtml = `
    <footer class="kt-footer">
      <div class="kt-footer-inner">
        <div>
          <strong style="font-family:var(--kt-serif);font-size:0.98rem;color:var(--kt-ink)">The Great Kiwi Permaculture Tour · 2027</strong>
          <div style="font-size:0.76rem;color:var(--kt-muted-soft);margin-block-start:0.15rem">Built for rural low-bandwidth resilience • Zero platform fees</div>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:0.85rem;align-items:center">
          <button type="button" class="kt-foot-link" data-kt-go-tab="home">Explore Stops</button>
          <button type="button" class="kt-foot-link" data-kt-go-tab="map">Interactive Map</button>
          <button type="button" class="kt-foot-link" data-kt-go-tab="roadtrip">Roadtrip (${roadtripCount})</button>
          <button type="button" class="kt-foot-link" data-kt-go-tab="profile">Profile</button>
          <button type="button" class="kt-foot-link" data-kt-go-tab="host">Host Portal</button>
          <button type="button" class="kt-foot-link" data-kt-open-workspace>Spaces</button>
          <a class="kt-foot-link" href="/s/${cellParam}">Living Website</a>
        </div>
      </div>
    </footer>`;

  const fabHtml =
    activeTab !== "chat"
      ? `<button type="button" class="kt-fab" data-kt-go-tab="chat">
           <span class="kt-fab-dot">${KT_ICONS.chat}</span>
           <span>Group Chat</span>
           <span class="kt-fab-sub">Everyone · Region · Event</span>
         </button>`
      : "";

  return `
    <div class="kt-root${mode === "site-visitor" ? " is-visitor" : ""}${mode === "shell" ? " has-bottom-nav" : ""}" data-kt-mode="${esc(mode)}">
      ${headerHtml}
      <div class="kt-main">${bodyHtml}</div>
      ${footerHtml}
      ${fabHtml}
      ${mobileBottomNavHtml}
      ${renderModal(ui, state, data)}
    </div>`;
}

function wireTourApp(root, ui, mode = "shell") {
  document.title = "The Great Kiwi Permaculture Tour 2027";
  const rerender = () => {
    if (tourLocal.rerenderFn) tourLocal.rerenderFn();
    else ui.renderView();
  };

  const goTopTab = (tabId) => {
    tourLocal.subView = "";
    tourLocal.lastBookingId = "";
    if (mode === "shell") ui.setShellTab(tabId, "tour");
    else {
      tourLocal.siteTab = tabId;
      rerender();
    }
  };

  if (tourLocal.countdownTimer) {
    clearInterval(tourLocal.countdownTimer);
    tourLocal.countdownTimer = null;
  }
  const cdWrap = root.querySelector("[data-kt-countdown]");
  if (cdWrap) {
    const targetIso = cdWrap.getAttribute("data-kt-countdown") || "2027-01-10";
    tourLocal.countdownTimer = setInterval(() => {
      if (!cdWrap.isConnected) {
        clearInterval(tourLocal.countdownTimer);
        tourLocal.countdownTimer = null;
        return;
      }
      const p = computeCountdownParts(targetIso);
      const dEl = cdWrap.querySelector('[data-cd="d"]');
      const hEl = cdWrap.querySelector('[data-cd="h"]');
      const mEl = cdWrap.querySelector('[data-cd="m"]');
      const sEl = cdWrap.querySelector('[data-cd="s"]');
      if (dEl) dEl.textContent = String(p.days);
      if (hEl) hEl.textContent = String(p.hours);
      if (mEl) mEl.textContent = String(p.mins);
      if (sEl) sEl.textContent = String(p.secs);
    }, 1000);
  }

  const state = ui.getState();
  const data = getTourData(state);

  root.querySelectorAll("[data-kt-site-tab]").forEach((btn) => btn.addEventListener("click", () => goTopTab(btn.dataset.ktSiteTab || "home")));
  root.querySelectorAll("[data-kt-go-tab]").forEach((btn) => btn.addEventListener("click", () => goTopTab(btn.dataset.ktGoTab || "home")));
  root.querySelectorAll("[data-kt-open-bookings-tab]").forEach((btn) =>
    btn.addEventListener("click", () => {
      tourLocal.profileTab = "bookings";
      goTopTab("profile");
    }),
  );
  root.querySelectorAll("[data-kt-back-events]").forEach((btn) =>
    btn.addEventListener("click", () => {
      tourLocal.subView = "";
      tourLocal.lastBookingId = "";
      if (mode === "shell") ui.setShellTab("home", "tour");
      else rerender();
    }),
  );
  root.querySelectorAll("[data-kt-open-workspace]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const dlg = document.querySelector("#workspace-dialog");
      if (dlg && typeof dlg.showModal === "function") dlg.showModal();
    }),
  );
  root.querySelectorAll("[data-kt-scroll]").forEach((btn) =>
    btn.addEventListener("click", () => root.querySelector(btn.dataset.ktScroll)?.scrollIntoView({ behavior: "smooth", block: "start" })),
  );

  root.querySelectorAll("[data-kt-leg-filter]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const next = btn.dataset.ktLegFilter || "";
      tourLocal.regionFilter = tourLocal.regionFilter === next ? "" : next;
      rerender();
    }),
  );
  root.querySelector("[data-kt-clear-region]")?.addEventListener("click", () => {
    tourLocal.regionFilter = "";
    rerender();
  });

  const searchEl = root.querySelector("[data-kt-search]");
  searchEl?.addEventListener("input", () => {
    tourLocal.search = searchEl.value;
    rerender();
  });
  root.querySelectorAll("[data-kt-region-select]").forEach((sel) => sel.addEventListener("change", () => { tourLocal.regionFilter = sel.value; rerender(); }));
  root.querySelectorAll("[data-kt-feature-select]").forEach((sel) => sel.addEventListener("change", () => { tourLocal.featureFilter = sel.value; rerender(); }));
  root.querySelector("[data-kt-toggle-stay]")?.addEventListener("click", () => { tourLocal.stayOnly = !tourLocal.stayOnly; rerender(); });
  root.querySelector("[data-kt-toggle-filters]")?.addEventListener("click", () => { tourLocal.filtersOpen = !tourLocal.filtersOpen; rerender(); });
  root.querySelectorAll("[data-kt-chip-feature]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const f = btn.dataset.ktChipFeature || "";
      tourLocal.featureFilter = normDash(tourLocal.featureFilter) === normDash(f) ? "" : f;
      rerender();
    }),
  );
  root.querySelectorAll("[data-kt-chip-activity]").forEach((btn) => btn.addEventListener("click", () => { tourLocal.activityFilter = btn.dataset.ktChipActivity || ""; rerender(); }));
  root.querySelectorAll("[data-kt-chip-pricing]").forEach((btn) => btn.addEventListener("click", () => { tourLocal.pricingFilter = btn.dataset.ktChipPricing || ""; rerender(); }));
  root.querySelectorAll("[data-kt-route-filter]").forEach((btn) => btn.addEventListener("click", () => { tourLocal.routeFilter = btn.dataset.ktRouteFilter || "all"; rerender(); }));
  root.querySelector("[data-kt-clear-filters]")?.addEventListener("click", () => {
    tourLocal.search = "";
    tourLocal.regionFilter = "";
    tourLocal.featureFilter = "";
    tourLocal.activityFilter = "";
    tourLocal.pricingFilter = "";
    tourLocal.stayOnly = false;
    tourLocal.routeFilter = "all";
    rerender();
  });

  root.querySelectorAll("[data-kt-open-stop]").forEach((btn) =>
    btn.addEventListener("click", () => {
      tourLocal.activeStopId = btn.dataset.ktOpenStop || "";
      tourLocal.subView = "detail";
      tourLocal.lastBookingId = "";
      rerender();
    }),
  );
  root.querySelectorAll("[data-kt-map-select]").forEach((el) =>
    el.addEventListener("click", () => {
      tourLocal.mapSelectedStopId = el.getAttribute("data-kt-map-select") || "";
      rerender();
    }),
  );
  root.querySelectorAll("[data-kt-toggle-trip]").forEach((btn) =>
    btn.addEventListener("click", async () => {
      await ui.dispatchIntent("tour.toggleRoadtripStop", {
        travelerAlias: state.alias || "@traveler",
        stopRef: btn.dataset.ktToggleTrip,
      });
    }),
  );
  root.querySelectorAll("[data-kt-open-event-chat]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const stop = data.stops.find((s) => s.id === btn.dataset.ktOpenEventChat);
      tourLocal.chatScope = "event";
      tourLocal.chatTarget = String(stop?.data?.alias || stop?.id || "");
      goTopTab("chat");
    }),
  );
  root.querySelectorAll("[data-kt-open-profile]").forEach((btn) =>
    btn.addEventListener("click", () => {
      tourLocal.publicProfileAlias = btn.dataset.ktOpenProfile || "";
      tourLocal.subView = "public_profile";
      rerender();
    }),
  );
  root.querySelectorAll("[data-kt-all-sessions]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const stopId = btn.dataset.ktAllSessions;
      const val = btn.dataset.val === "1";
      const map = ensureStopSelections(data, stopId);
      for (const s of getStopSessions(data, stopId)) map[s.id] = val;
      rerender();
    }),
  );
  root.querySelectorAll("[data-kt-toggle-session]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const map = ensureStopSelections(data, btn.dataset.stop);
      map[btn.dataset.ktToggleSession] = btn.dataset.val === "1";
      rerender();
    }),
  );
  root.querySelectorAll("[data-kt-select-stay]").forEach((btn) =>
    btn.addEventListener("click", () => {
      tourLocal.selectedStay[btn.dataset.stop] = { stayId: btn.dataset.ktSelectStay, nights: 1 };
      rerender();
    }),
  );
  root.querySelectorAll("[data-kt-stay-nights]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const stopId = btn.dataset.stop;
      const cur = tourLocal.selectedStay[stopId] || { stayId: btn.dataset.ktStayNights, nights: 1 };
      const next = cur.nights + Number(btn.dataset.delta || 0);
      if (next <= 0) delete tourLocal.selectedStay[stopId];
      else tourLocal.selectedStay[stopId] = { stayId: btn.dataset.ktStayNights, nights: next };
      rerender();
    }),
  );
  root.querySelector("[data-kt-req-date]")?.addEventListener("change", (ev) => { tourLocal.requestedDate = ev.target.value; });
  root.querySelector("[data-kt-req-time]")?.addEventListener("input", (ev) => { tourLocal.requestedTime = ev.target.value; });
  root.querySelectorAll("[data-kt-share-stop]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const url = `${location.origin}/s/${encodeURIComponent(state.cellId || "kiwi-tour-2027")}?stop=${encodeURIComponent(btn.dataset.ktShareStop || "")}`;
      ui.copyTextWithFeedback(url, btn, "Copied");
    }),
  );
  root.querySelectorAll("[data-kt-start-checkout]").forEach((btn) =>
    btn.addEventListener("click", () => {
      tourLocal.activeStopId = btn.dataset.ktStartCheckout || "";
      tourLocal.lastBookingId = "";
      tourLocal.subView = "checkout";
      rerender();
    }),
  );

  // Profile tab & style pills
  root.querySelectorAll("[data-kt-profile-tab]").forEach((btn) =>
    btn.addEventListener("click", () => {
      tourLocal.profileTab = btn.dataset.ktProfileTab || "profile";
      rerender();
    }),
  );
  root.querySelectorAll("[data-kt-pick-style]").forEach((btn) =>
    btn.addEventListener("click", () => {
      tourLocal.travelStyleDraft = btn.dataset.ktPickStyle || "Campervan";
      rerender();
    }),
  );

  // Chat handlers
  root.querySelectorAll("[data-kt-chat-scope]").forEach((btn) =>
    btn.addEventListener("click", () => {
      tourLocal.chatScope = btn.dataset.ktChatScope || "everyone";
      if (tourLocal.chatScope === "everyone") tourLocal.chatTarget = "#tour-everyone";
      else if (tourLocal.chatScope === "region" && data.legs[0]) {
        tourLocal.chatTarget = `#region-${String(data.legs[0].data?.title || "").toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
      } else if (tourLocal.chatScope === "event" && data.stops[0]) {
        tourLocal.chatTarget = String(data.stops[0].data?.alias || data.stops[0].id);
      }
      rerender();
    }),
  );
  root.querySelector("[data-kt-chat-target]")?.addEventListener("change", (ev) => { tourLocal.chatTarget = ev.target.value; rerender(); });
  root.querySelector("[data-kt-chat-form]")?.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const form = ev.currentTarget;
    const body = String(new FormData(form).get("body") || "").trim();
    if (!body) return;
    await ui.dispatchIntent("chat.sendMessage", {
      roomKey: form.dataset.roomKey || "#tour-everyone",
      roomLabel: form.dataset.roomLabel || "Everyone",
      scopeKind: "workspace",
      body,
      kind: "message",
    });
    form.reset();
  });

  // Booking form
  root.querySelector("[data-kt-booking-form]")?.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const form = ev.currentTarget;
    const stopId = form.dataset.ktBookingForm;
    const fd = new FormData(form);
    const calc = calcStopTotal(data, stopId);
    const res = await ui.dispatchIntent("tour.createBooking", {
      stopRef: stopId,
      guestAlias: ui.normalizeAlias(String(fd.get("guestAlias") || state.alias || "@traveler"), "@traveler"),
      guestEmail: String(fd.get("guestEmail") || "").trim(),
      guestPhone: String(fd.get("guestPhone") || "").trim(),
      partySize: Math.max(1, Number(fd.get("partySize") || 1)),
      podPayMode: String(fd.get("podPayMode") || "together"),
      sessionRefsCsv: calc.sessions.map((s) => s.id).join(","),
      ...(calc.stayObj ? { stayRef: calc.stayObj.id, stayNights: calc.nights } : { stayNights: 0 }),
      dietaryNotes: String(fd.get("dietaryNotes") || "").trim(),
      swapOfferings: String(fd.get("swapOfferings") || "").trim(),
      paymentMethod: calc.total > 0 ? String(fd.get("paymentMethod") || "bank_transfer") : "free_koha",
      totalNzdDue: calc.total,
      requestedDate: tourLocal.requestedDate,
      requestedTime: tourLocal.requestedTime,
    });
    const visitorCell = String(fd.get("visitorCell") || "").trim().replace(/^@+/, "");
    if (visitorCell && visitorCell !== state.cellId) {
      try { await ui.sendEnvelope({ toCell: visitorCell, toAlias: state.alias || "@traveler", kind: "order", message: `Tour pass receipt (${res?.event?.id || ""}) — NZD ${calc.total}` }); } catch {}
    }
    if (res?.event?.id) {
      tourLocal.lastBookingId = res.event.id;
      ui.toast("Pass saved!", "success");
      rerender();
    }
  });

  root.querySelectorAll("[data-kt-download-ics]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const b = data.bookings.find((x) => x.id === btn.dataset.ktDownloadIcs);
      const stop = b ? data.stops.find((s) => s.id === b.data?.stopRef) : null;
      if (!b || !stop) return;
      const sesIds = parseCsv(b.data?.sessionRefsCsv);
      const ses = data.sessions.filter((s) => sesIds.includes(s.id));
      const stayObj = b.data?.stayRef ? data.stays.find((st) => st.id === b.data.stayRef) : null;
      downloadFile(`${String(b.data?.alias || "tour-pass").toLowerCase()}.ics`, buildIcsContent(stop, b, ses, stayObj), "text/calendar;charset=utf-8");
    }),
  );

  root.querySelectorAll("[data-kt-upload-proof]").forEach((input) =>
    input.addEventListener("change", async () => {
      const file = input.files?.[0];
      if (!file) return;
      try {
        const dataUrl = await compressProofFile(file);
        await ui.dispatchIntent("tour.attachPaymentProof", { bookingId: input.dataset.ktUploadProof, paymentProofUrl: dataUrl });
        ui.toast("Proof attached.", "success");
      } catch (err) {
        ui.toast(err?.message || "Upload failed.", "error");
      }
    }),
  );

  // Host handlers
  root.querySelector("[data-kt-host-stop-select]")?.addEventListener("change", (ev) => { tourLocal.hostStopId = ev.target.value; rerender(); });
  root.querySelector("[data-kt-host-search]")?.addEventListener("input", (ev) => { tourLocal.hostSearch = ev.target.value; rerender(); });
  root.querySelectorAll("[data-kt-host-sub]").forEach((btn) => btn.addEventListener("click", () => { tourLocal.hostSubView = btn.dataset.ktHostSub || "dashboard"; rerender(); }));
  root.querySelectorAll("[data-kt-add-session]").forEach((btn) => btn.addEventListener("click", () => ui.openIntentDialog("tour.createSession", { stopRef: btn.dataset.ktAddSession })));
  root.querySelectorAll("[data-kt-add-stay]").forEach((btn) => btn.addEventListener("click", () => ui.openIntentDialog("tour.createStay", { stopRef: btn.dataset.ktAddStay })));
  root.querySelectorAll("[data-kt-manual-booking]").forEach((btn) =>
    btn.addEventListener("click", () => ui.openIntentDialog("tour.createBooking", { stopRef: btn.dataset.ktManualBooking, isHostCompanion: true, totalNzdDue: 0 })),
  );
  root.querySelectorAll("[data-kt-confirm-booking]").forEach((btn) =>
    btn.addEventListener("click", async () => {
      await ui.dispatchIntent("tour.confirmBooking", { bookingId: btn.dataset.ktConfirmBooking });
      ui.toast("Confirmed — arrival unlocked.", "success");
    }),
  );
  root.querySelectorAll("[data-kt-revert-booking]").forEach((btn) =>
    btn.addEventListener("click", async () => { await ui.dispatchIntent("tour.revertBookingPending", { bookingId: btn.dataset.ktRevertBooking }); }),
  );
  root.querySelectorAll("[data-kt-confirm-time]").forEach((btn) =>
    btn.addEventListener("click", async () => { await ui.dispatchIntent("tour.confirmArrivalTime", { bookingId: btn.dataset.ktConfirmTime }); }),
  );
  root.querySelectorAll("[data-kt-cancel-booking]").forEach((btn) =>
    btn.addEventListener("click", async () => { await ui.dispatchIntent("tour.cancelBooking", { bookingId: btn.dataset.ktCancelBooking }); }),
  );
  root.querySelectorAll("[data-kt-view-proof]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const b = data.bookings.find((x) => x.id === btn.dataset.ktViewProof);
      if (!b?.data?.paymentProofUrl) return;
      tourLocal.modal = "proof";
      tourLocal.modalData = { url: b.data.paymentProofUrl };
      rerender();
    }),
  );
  root.querySelectorAll("[data-kt-bank-preset]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const inp = root.querySelector('form[data-kt-settlement-form] input[name="bankTitle"]');
      if (inp) inp.value = btn.dataset.ktBankPreset || "";
    }),
  );
  root.querySelector("[data-kt-settlement-form]")?.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const form = ev.currentTarget;
    const fd = new FormData(form);
    await ui.dispatchIntent("tour.updateSettlement", {
      stopId: form.dataset.ktSettlementForm,
      bankTitle: String(fd.get("bankTitle") || "").trim(),
      bankAccountAlias: String(fd.get("bankAccountAlias") || "").trim(),
      bankAccountNumber: String(fd.get("bankAccountNumber") || "").trim(),
      bankInstructions: String(fd.get("bankInstructions") || "").trim(),
      acceptsCash: fd.get("acceptsCash") === "on",
    });
    tourLocal.hostSubView = "dashboard";
    ui.toast("Settlement saved.", "success");
    rerender();
  });

  const stopForm = root.querySelector("[data-kt-stop-form]");
  if (stopForm) {
    stopForm.addEventListener("input", () => {
      if (!stopForm.dataset.ktStopForm) {
        const fd = new FormData(stopForm);
        const draft = Object.fromEntries(fd.entries());
        draft.featuresCsv = fd.getAll("features").join(",");
        try { localStorage.setItem("kt_stop_draft_v1", JSON.stringify(draft)); } catch {}
      }
    });
    stopForm.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const fd = new FormData(stopForm);
      const legId = String(fd.get("legRef") || "");
      const leg = data.legs.find((l) => l.id === legId);
      const title = String(fd.get("title") || "").trim();
      const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 28) || "stop";
      const payload = {
        alias: `#stop-${slug}`,
        title,
        legRef: legId,
        region: String(leg?.data?.title || "Waikato / Coromandel"),
        town: String(fd.get("town") || "").trim(),
        startDate: String(fd.get("startDate") || "2027-01-25"),
        endDate: String(fd.get("endDate") || "2027-01-26"),
        datesText: String(fd.get("datesText") || "").trim(),
        landScale: String(fd.get("landScale") || "").trim(),
        heroImage: String(fd.get("heroImage") || "").trim(),
        stewardAlias: ui.normalizeAlias(String(fd.get("stewardAlias") || state.alias || "@steward"), "@steward"),
        publicArea: String(fd.get("publicArea") || "").trim(),
        arrivalSecrets: String(fd.get("arrivalSecrets") || "").trim(),
        landVision: String(fd.get("landVision") || "").trim(),
        siteHistory: String(fd.get("siteHistory") || "").trim(),
        featuresCsv: fd.getAll("features").join(","),
      };
      if (stopForm.dataset.ktStopForm) {
        await ui.dispatchIntent("tour.updateStop", { stopId: stopForm.dataset.ktStopForm, ...payload });
        ui.toast("Stop updated.", "success");
      } else {
        const res = await ui.dispatchIntent("tour.createStop", payload);
        try { localStorage.removeItem("kt_stop_draft_v1"); } catch {}
        if (res?.event?.id) tourLocal.hostStopId = res.event.id;
        ui.toast("Stop published.", "success");
      }
      tourLocal.hostSubView = "dashboard";
      rerender();
    });
  }

  // Profile form
  root.querySelector("[data-kt-profile-form]")?.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const form = ev.currentTarget;
    const fd = new FormData(form);
    let contactId = form.dataset.ktProfileForm;
    if (!contactId) {
      const created = await ui.dispatchIntent("core.createContact", {
        alias: ui.normalizeAlias(state.alias || "@traveler", "@traveler"),
        type: "unit",
        notes: String(fd.get("bio") || "").trim(),
      });
      contactId = created?.event?.id || "";
    }
    if (contactId) {
      await ui.dispatchIntent("tour.updateTravelerProfile", {
        contactId,
        homeRegion: String(fd.get("homeRegion") || "").trim(),
        travelStyle: tourLocal.travelStyleDraft || "Campervan",
        bio: String(fd.get("bio") || "").trim(),
        seedSwaps: String(fd.get("seedSwaps") || "").trim(),
        emergencyContact: String(fd.get("emergencyContact") || "").trim(),
        dietaryNotes: String(fd.get("dietaryNotes") || "").trim(),
        showBookingsPublic: fd.get("showBookingsPublic") === "on",
      });
      ui.toast("Traveler profile saved.", "success");
    }
  });

  root.querySelectorAll("[data-kt-copy-profile]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const url = `${location.origin}/s/${encodeURIComponent(state.cellId || "kiwi-tour-2027")}?profile=${encodeURIComponent(btn.dataset.ktCopyProfile || "")}`;
      ui.copyTextWithFeedback(url, btn, "Copied");
    }),
  );

  // Modals
  root.querySelectorAll("[data-kt-open-modal]").forEach((btn) => btn.addEventListener("click", () => { tourLocal.modal = btn.dataset.ktOpenModal || ""; rerender(); }));
  root.querySelectorAll("[data-kt-close-modal]").forEach((btn) => btn.addEventListener("click", () => { tourLocal.modal = ""; tourLocal.modalData = null; rerender(); }));
  root.querySelector("[data-kt-close-modal-bg]")?.addEventListener("click", (ev) => {
    if (ev.target === ev.currentTarget) { tourLocal.modal = ""; tourLocal.modalData = null; rerender(); }
  });
  root.querySelectorAll("[data-kt-invite-tab]").forEach((btn) => btn.addEventListener("click", () => { tourLocal.inviteTab = btn.dataset.ktInviteTab || "create"; rerender(); }));
  root.querySelector("[data-kt-invite-form]")?.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const fd = new FormData(ev.currentTarget);
    await ui.dispatchIntent("tour.createHostInvite", {
      inviterAlias: ui.normalizeAlias(String(fd.get("inviterAlias") || state.alias || "@host"), "@host"),
      recipientAlias: ui.normalizeAlias(String(fd.get("recipientAlias") || "@grower"), "@grower"),
      suggestedRegion: String(fd.get("suggestedRegion") || "").trim(),
      recipientEmail: String(fd.get("recipientEmail") || "").trim(),
      inviteNote: String(fd.get("inviteNote") || "").trim(),
    });
    tourLocal.inviteTab = "sent";
    ui.toast("Invite created.", "success");
    rerender();
  });
  root.querySelectorAll("[data-kt-revoke-invite]").forEach((btn) =>
    btn.addEventListener("click", async () => { await ui.dispatchIntent("tour.updateHostInviteStatus", { inviteId: btn.dataset.ktRevokeInvite, status: "revoked" }); }),
  );
}

function registerTourUI() {
  const ui = getTourUI();
  if (!ui) return;

  ui.injectStyle?.("tour-ui-css", TOUR_CSS);

  ui.registerEntityUpdateSpec?.("tour.stop", { intentId: "tour.updateStop", idField: "stopId" });
  ui.registerEntityUpdateSpec?.("tour.leg", { intentId: "tour.updateLeg", idField: "legId" });
  ui.registerEntityUpdateSpec?.("tour.session", { intentId: "tour.updateSession", idField: "sessionId" });
  ui.registerEntityUpdateSpec?.("tour.stay", { intentId: "tour.updateStay", idField: "stayId" });

  // Right-side Tour | Host Portal + Profile pill inside #topbar-widgets
  ui.registerTopbarWidget?.("tour-right-nav", {
    order: 10,
    shouldShow: () => ui.getActiveShell?.()?.id === "tour",
    render(st) {
      const activeTab = ui.getShellTab?.("tour") || "home";
      return renderOriginalRightControls(ui.escapeHtml, st, activeTab, true);
    },
    mount(el) {
      el.querySelectorAll("[data-shell-tab]").forEach((btn) => {
        btn.addEventListener("click", () => {
          tourLocal.subView = "";
          tourLocal.lastBookingId = "";
          ui.setShellTab?.(btn.dataset.shellTab, "tour");
        });
      });
    },
  });

  // Seamless platform-native Whole-UI Shell
  ui.registerShell?.("tour", {
    appId: "tour",
    label: "The Great Kiwi Permaculture Tour",
    tagline: "Stops, map, roadtrip, chat & host portal",
    priority: 45,
    accent: "#2D5A27",
    accentDark: "#4ade80",
    claimedEntities: [
      "tour.leg",
      "tour.stop",
      "tour.session",
      "tour.stay",
      "tour.booking",
      "tour.roadtripItem",
      "tour.hostInvite",
    ],
    appliesTo: (st) => Boolean(st?.schema?.entities?.["tour.stop"]),
    topbarTabs: (st) => buildTopTabs(st),
    renderTopbarNav: (st, ctx) => renderOriginalNavGroup(ui.escapeHtml, st, String(ctx?.tab || "home"), true),
    render(state, shellCtx) {
      const tab = String(shellCtx?.tab || "home");
      if (tab !== tourLocal.lastShellTab) {
        tourLocal.lastShellTab = tab;
        tourLocal.subView = "";
        tourLocal.lastBookingId = "";
      }
      return renderTourApp(ui, state, { mode: "shell", tab });
    },
    mount(root) {
      tourLocal.rerenderFn = () => ui.renderView();
      wireTourApp(root, ui, "shell");
    },
  });

  // Embeddable `site` app-slots (chromeless `/s/:cellId` Living Website Views)
  ui.registerSiteSection?.("tour.website", {
    fullBleed: true,
    render(state, _sec, ctx) {
      const mode = ctx?.visitorMode ? "site-visitor" : "site-studio";
      return renderTourApp(ui, state, { mode });
    },
    mount(container, slotUi) {
      const mode = container.querySelector(".kt-root")?.getAttribute("data-kt-mode") || "site-visitor";
      tourLocal.rerenderFn = () => slotUi.renderView();
      wireTourApp(container, slotUi, mode);
    },
  });

  ui.registerSiteSection?.("tour.map", {
    render(state) {
      const data = getTourData(state);
      return `<div class="kt-root" style="min-block-size:auto;padding:0.75rem">${renderMapView(ui, state, data)}</div>`;
    },
    mount(container, slotUi) {
      tourLocal.rerenderFn = () => slotUi.renderView();
      wireTourApp(container, slotUi, "site-studio");
    },
  });

  ui.registerSiteSection?.("tour.rollout", {
    render(state) {
      const data = getTourData(state);
      return `<div class="kt-root" style="min-block-size:auto;padding:0.5rem">${renderRolloutStrip(ui.escapeHtml, data)}</div>`;
    },
    mount(container, slotUi) {
      tourLocal.rerenderFn = () => slotUi.renderView();
      wireTourApp(container, slotUi, "site-studio");
    },
  });
}

export function mountUi(scope, scopedUi) {
  if (scope?.signal?.aborted || !scopedUi) return;
  _scopedUi = scopedUi;
  scope?.trackDisposer?.(() => {
    if (_scopedUi === scopedUi) _scopedUi = null;
  });
  registerTourUI(scope);
}

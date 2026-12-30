// Family Barter — Calm, Content-First Neighborhood Barter Marketplace
// Left-rail shell matching Social, human-readable listing cards, context-aware actions,
// and bespoke 2-step Post/Edit and Trade native <dialog> sheets immune to live WS re-renders.

/** @type {any} */
let _scopedUi = null;
function getUI() {
  return _scopedUi;
}

const CATEGORIES = {
  produce: { label: "Produce", icon: "🥕", defaultUnit: "basket" },
  crafts: { label: "Crafts", icon: "🧶", defaultUnit: "item" },
  tools: { label: "Tools", icon: "🔧", defaultUnit: "session" },
  skills: { label: "Skills", icon: "🛠", defaultUnit: "hour" },
  care: { label: "Care", icon: "💛", defaultUnit: "hour" },
};

const UNIT_LABELS = {
  basket: ["basket", "baskets"],
  loaf: ["loaf", "loaves"],
  hour: ["hour", "hours"],
  item: ["item", "items"],
  jar: ["jar", "jars"],
  session: ["session", "sessions"],
};

const ICONS = {
  browse: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9l1.5-5h13L20 9"/><path d="M4 9v10a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V9"/><path d="M4 9a2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0"/></svg>',
  swaps: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h13l-3-3M20 16H7l3 3"/></svg>',
  wallet: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v18M4 7h16"/><path d="M6 7l-2.5 6a3 3 0 0 0 5 0L6 7zM18 7l-2.5 6a3 3 0 0 0 5 0L18 7z"/></svg>',
  households: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M9.5 20v-6h5v6"/></svg>',
  chat: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
  alerts: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></svg>',
  directory: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.4 3.4-5.5 6.5-5.5s5.7 2.1 6.5 5.5"/><circle cx="17.5" cy="9" r="2.5"/><path d="M17.5 14c2.1 0 3.7 1.2 4.3 3.5"/></svg>',
  ext: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 10h16M10 10v10"/></svg>',
  search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
  grid: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/></svg>',
  split: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4v16"/></svg>',
};

const CHAT_SVG = '<svg viewBox="0 0 24 24" class="ui-inline-icon" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';

const BARTER_CSS = `
/* ---------- Barter Design Tokens ---------- */
:root {
  --barter-accent: #0d9488;
  --barter-accent-strong: #0f766e;
  --barter-accent-soft: color-mix(in srgb, #0d9488 12%, transparent);
  --barter-accent-border: color-mix(in srgb, #0d9488 38%, var(--border));
  --barter-want: #b45309;
  --barter-want-soft: color-mix(in srgb, #d97706 13%, transparent);
  --barter-want-border: color-mix(in srgb, #d97706 38%, var(--border));
  --barter-danger: #c62828;
}
@media (prefers-color-scheme: dark) {
  :root {
    --barter-accent: #2dd4bf;
    --barter-accent-strong: #14b8a6;
    --barter-accent-soft: color-mix(in srgb, #2dd4bf 14%, transparent);
    --barter-accent-border: color-mix(in srgb, #2dd4bf 40%, var(--border));
    --barter-want: #fbbf24;
    --barter-want-soft: color-mix(in srgb, #fbbf24 14%, transparent);
    --barter-want-border: color-mix(in srgb, #fbbf24 40%, var(--border));
    --barter-danger: #f87171;
  }
}

/* ---------- Left-Rail Whole-UI Shell ---------- */
.barter-shell {
  display: grid;
  grid-template-columns: 232px minmax(0, 1fr);
  min-block-size: calc(100dvh - 2.6rem);
  inline-size: 100%;
  max-inline-size: 1360px;
  margin-inline: auto;
}

.barter-rail-left {
  position: sticky;
  inset-block-start: 2.6rem;
  block-size: calc(100dvh - 2.6rem);
  padding: 1rem 0.85rem;
  border-inline-end: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 1rem;
  overflow-y: auto;
}

.barter-rail-top {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.barter-nav-list {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}

.barter-nav-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.55rem;
  inline-size: 100%;
  padding: 0.55rem 0.78rem;
  border: 1px solid transparent;
  border-radius: 999px;
  background: transparent;
  color: var(--text);
  font: inherit;
  font-size: 0.91rem;
  font-weight: 590;
  cursor: pointer;
  text-align: start;
  transition: background-color 0.12s ease, border-color 0.12s ease;
}
.barter-nav-item:hover {
  background: var(--surface-alt);
}
.barter-nav-item:focus-visible {
  outline: 2px solid var(--barter-accent);
  outline-offset: 2px;
}
.barter-nav-item[aria-current="page"] {
  font-weight: 780;
  color: var(--barter-accent);
  background: var(--barter-accent-soft);
  border-color: var(--barter-accent-border);
  box-shadow: none;
}
.barter-nav-label {
  display: inline-flex;
  align-items: center;
  gap: 0.62rem;
  min-inline-size: 0;
}
.barter-nav-label svg {
  inline-size: 1.12rem;
  block-size: 1.12rem;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.9;
  stroke-linecap: round;
  stroke-linejoin: round;
  flex-shrink: 0;
}

.barter-post-cta {
  inline-size: 100%;
  padding: 0.64rem 1rem;
  border-radius: 999px;
  border: none;
  background: linear-gradient(135deg, #0d9488, #0f766e);
  color: #fff;
  font: inherit;
  font-size: 0.89rem;
  font-weight: 740;
  cursor: pointer;
  box-shadow: 0 6px 16px color-mix(in srgb, #0d9488 26%, transparent);
}
.barter-post-cta:hover {
  filter: brightness(1.06);
}
.barter-post-cta:focus-visible {
  outline: 2px solid var(--barter-accent);
  outline-offset: 2px;
}

.barter-wallet-card {
  display: flex;
  flex-direction: column;
  gap: 0.52rem;
  padding: 0.72rem 0.78rem;
  border-radius: 15px;
  border: 1px solid var(--border);
  background: var(--surface);
  box-shadow: var(--shadow-sm);
}
.barter-wallet-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}
.barter-wallet-who {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  min-inline-size: 0;
}
.barter-wallet-switch {
  inline-size: 100%;
  border: 1px solid var(--border);
  border-radius: 9px;
  padding: 0.34rem 0.5rem;
  background: var(--bg);
  color: var(--text);
  font: inherit;
  font-size: 0.78rem;
}

.barter-avatar {
  inline-size: 1.95rem;
  block-size: 1.95rem;
  border-radius: 50%;
  background: linear-gradient(135deg, #0d9488, #14b8a6);
  color: #fff;
  font-size: 0.7rem;
  font-weight: 800;
  display: grid;
  place-items: center;
  flex-shrink: 0;
}
.barter-avatar.is-sm {
  inline-size: 1.5rem;
  block-size: 1.5rem;
  font-size: 0.62rem;
}
.barter-avatar.is-alt {
  background: linear-gradient(135deg, #d97706, #f59e0b);
}

.barter-main {
  min-inline-size: 0;
  padding: 1.15rem 1.35rem 2.75rem;
  display: flex;
  flex-direction: column;
  gap: 0.95rem;
}

/* ---------- Mobile Bar & Bottom Nav ---------- */
.barter-mobile-bar {
  display: none;
  align-items: center;
  justify-content: space-between;
  gap: 0.45rem;
  padding: 0.55rem 0.75rem;
  border-block-end: 1px solid var(--border);
  background: color-mix(in srgb, var(--surface) 94%, transparent);
  position: sticky;
  inset-block-start: 2.55rem;
  z-index: 14;
}
.barter-mobile-left {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  min-inline-size: 0;
  flex: 1 1 auto;
}
.barter-mobile-left select {
  max-inline-size: 9.5rem;
  padding: 0.28rem 0.45rem;
  border-radius: 9px;
  border: 1px solid var(--border);
  background: var(--bg);
  color: var(--text);
  font-size: 0.79rem;
}
.barter-mobile-right {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  flex-shrink: 0;
}
.barter-more-popover {
  min-inline-size: 13.5rem;
  max-inline-size: min(19rem, calc(100dvw - 1.5rem));
  padding: 0.4rem;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: var(--surface);
  color: var(--text);
  box-shadow: 0 12px 30px rgba(5, 10, 18, 0.2);
}
.barter-more-popover:is(:popover-open, .\:popover-open) {
  display: flex;
  flex-direction: column;
  gap: 0.16rem;
}
@supports (position-area: block-end) {
  .barter-more-popover {
    position: absolute;
    inset: auto;
    height: auto;
    margin: 0;
    margin-block-start: 0.35rem;
    position-area: block-end span-inline-start;
    position-try-fallbacks: flip-block, flip-inline, flip-block flip-inline;
  }
}
@supports not (position-area: block-end) {
  .barter-more-popover {
    position: fixed;
    inset: auto;
    margin: 0;
  }
}
.barter-popover-item {
  inline-size: 100%;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.46rem 0.6rem;
  border: 1px solid transparent;
  border-radius: 9px;
  background: transparent;
  color: var(--text);
  font: inherit;
  font-size: 0.84rem;
  font-weight: 580;
  text-align: start;
  cursor: pointer;
}
.barter-popover-item:hover {
  background: var(--surface-alt);
}
.barter-popover-item[aria-current="page"] {
  background: var(--barter-accent-soft);
  color: var(--barter-accent);
  border-color: var(--barter-accent-border);
  font-weight: 760;
}
.barter-popover-item svg {
  inline-size: 1rem;
  block-size: 1rem;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.9;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.barter-bottom-svg {
  inline-size: 1.12rem;
  block-size: 1.12rem;
  display: grid;
  place-items: center;
}
.barter-bottom-svg svg {
  inline-size: 100%;
  block-size: 100%;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.9;
  stroke-linecap: round;
  stroke-linejoin: round;
}
@media (max-width: 820px) {
  .barter-shell {
    grid-template-columns: minmax(0, 1fr);
  }
  .barter-rail-left {
    display: none;
  }
  .barter-mobile-bar {
    display: flex;
  }
  .barter-main {
    padding: 0.85rem 0.85rem 2.25rem;
  }
}

/* ---------- Browse Search & Filter Header ---------- */
.barter-browse {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
  container-type: inline-size;
}

.barter-search-header {
  display: flex;
  flex-direction: column;
  gap: 0.58rem;
}

.barter-search-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.55rem;
}

.barter-search-box {
  position: relative;
  flex: 1 1 220px;
  min-inline-size: 0;
  display: flex;
  align-items: center;
}
.barter-search-box svg {
  position: absolute;
  inset-inline-start: 0.82rem;
  inline-size: 0.96rem;
  block-size: 0.96rem;
  fill: none;
  stroke: var(--muted);
  stroke-width: 2;
  stroke-linecap: round;
  pointer-events: none;
}
.barter-search-box input {
  inline-size: 100%;
  padding: 0.54rem 2.1rem 0.54rem 2.3rem;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text);
  font: inherit;
  font-size: 0.9rem;
}
.barter-search-box input:focus {
  outline: none;
  border-color: var(--barter-accent);
  box-shadow: 0 0 0 3px var(--barter-accent-soft);
}
.barter-search-clear {
  position: absolute;
  inset-inline-end: 0.45rem;
  border: none;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
  padding: 0.2rem 0.38rem;
  border-radius: 999px;
  font-size: 0.85rem;
}
.barter-search-clear:hover {
  color: var(--text);
  background: var(--surface-alt);
}

.barter-seg {
  display: inline-flex;
  padding: 0.16rem;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--surface-alt);
  gap: 0.1rem;
  flex-shrink: 0;
}
.barter-seg button {
  border: 1px solid transparent;
  background: transparent;
  color: var(--muted);
  font: inherit;
  font-size: 0.8rem;
  font-weight: 640;
  padding: 0.28rem 0.72rem;
  border-radius: 999px;
  cursor: pointer;
  white-space: nowrap;
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
}
.barter-seg button:hover {
  color: var(--text);
}
.barter-seg button[aria-pressed="true"] {
  background: var(--surface);
  color: var(--text);
  border-color: var(--border);
  font-weight: 760;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.08);
}
.barter-seg button svg {
  inline-size: 0.88rem;
  block-size: 0.88rem;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.9;
}

.barter-cats-row {
  display: flex;
  align-items: center;
  gap: 0.38rem;
  overflow-x: auto;
  scrollbar-width: none;
  padding-block-end: 0.1rem;
}
.barter-cats-row::-webkit-scrollbar {
  display: none;
}
@media (max-width: 640px) {
  .barter-cats-row {
    flex-wrap: wrap;
    overflow-x: visible;
  }
}
.barter-cat-chip {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  padding: 0.3rem 0.72rem;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--muted);
  font: inherit;
  font-size: 0.8rem;
  font-weight: 620;
  cursor: pointer;
  white-space: nowrap;
}
.barter-cat-chip:hover {
  background: var(--surface-alt);
  color: var(--text);
}
.barter-cat-chip[aria-pressed="true"] {
  background: var(--barter-accent-soft);
  border-color: var(--barter-accent-border);
  color: var(--barter-accent);
  font-weight: 760;
}
.barter-cat-chip.is-spacer {
  margin-inline-start: auto;
}

/* ---------- Slim 1-Line Contextual Strips ---------- */
.barter-strip {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 0.85rem;
  padding: 0.58rem 0.9rem;
  border-radius: 14px;
  border: 1px solid var(--barter-accent-border);
  background: var(--barter-accent-soft);
  font-size: 0.84rem;
}
.barter-strip.is-match {
  border-color: var(--barter-want-border);
  background: var(--barter-want-soft);
}
.barter-strip-copy {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.35rem 0.55rem;
  min-inline-size: 0;
}
.barter-strip-actions {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  flex-shrink: 0;
}

/* ---------- Marketplace Listing Cards ---------- */
.barter-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 278px), 1fr));
  gap: 0.95rem;
}
.barter-split {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1rem;
  align-items: start;
}
@media (max-width: 820px) {
  .barter-split {
    grid-template-columns: minmax(0, 1fr);
  }
}
@supports (container-type: inline-size) {
  @container (max-width: 680px) {
    .barter-split {
      grid-template-columns: minmax(0, 1fr);
    }
  }
}
.barter-split-col {
  display: flex;
  flex-direction: column;
  gap: 0.7rem;
  padding: 0.8rem;
  border-radius: 16px;
  border: 1px solid var(--border);
  background: color-mix(in srgb, var(--surface) 78%, var(--bg));
}
.barter-split-head {
  font-size: 0.73rem;
  font-weight: 760;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--muted);
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.barter-card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 16px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  box-shadow: var(--shadow-sm);
  transition: border-color 0.14s ease, box-shadow 0.14s ease;
}
.barter-card:hover {
  border-color: color-mix(in srgb, var(--barter-accent) 45%, var(--border));
  box-shadow: 0 6px 18px rgba(15, 23, 42, 0.07);
}
.barter-card.is-inactive {
  opacity: 0.78;
}
.barter-card-body {
  padding: 0.95rem 1.05rem;
  display: flex;
  flex-direction: column;
  gap: 0.58rem;
  flex: 1 1 auto;
}
.barter-card-eyebrow {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}
.barter-card-tags {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  flex-wrap: wrap;
}
.barter-kind-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.16rem 0.5rem;
  border-radius: 999px;
  font-size: 0.72rem;
  font-weight: 720;
  background: var(--barter-accent-soft);
  color: var(--barter-accent);
}
.barter-kind-pill.is-want {
  background: var(--barter-want-soft);
  color: var(--barter-want);
}
.barter-kind-pill.is-muted {
  background: var(--surface-alt);
  color: var(--muted);
}
.barter-price {
  font-family: var(--font-mono);
  font-size: 0.84rem;
  font-weight: 800;
  color: var(--barter-accent);
  white-space: nowrap;
}
.barter-price.is-want {
  color: var(--barter-want);
}
.barter-price.is-direct {
  font-family: inherit;
  font-size: 0.78rem;
  font-weight: 680;
  color: var(--muted);
}
.barter-card-title {
  margin: 0;
  font-size: 1.06rem;
  font-weight: 760;
  line-height: 1.28;
  letter-spacing: -0.01em;
}
.barter-card-title button {
  border: none;
  background: transparent;
  padding: 0;
  color: var(--text);
  font: inherit;
  text-align: start;
  cursor: pointer;
}
.barter-card-title button:hover {
  color: var(--barter-accent);
}
.barter-card-qty {
  font-size: 0.82rem;
  font-weight: 620;
  color: var(--muted);
}
.barter-card-desc {
  margin: 0;
  font-size: 0.86rem;
  line-height: 1.48;
  color: var(--muted);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.barter-card-seller {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  margin-block-start: auto;
  padding-block-start: 0.25rem;
}
.barter-card-seller-btn {
  border: none;
  background: transparent;
  padding: 0;
  color: var(--text);
  font-family: var(--font-mono);
  font-size: 0.78rem;
  font-weight: 640;
  cursor: pointer;
}
.barter-card-seller-btn:hover {
  color: var(--barter-accent);
  text-decoration: underline;
}
.barter-card-foot {
  padding: 0.62rem 1rem;
  border-block-start: 1px solid var(--border);
  background: color-mix(in srgb, var(--bg) 70%, var(--surface));
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}
.barter-trade-btn {
  padding: 0.36rem 0.92rem;
  border-radius: 999px;
  border: none;
  background: #0d9488;
  color: #fff;
  font: inherit;
  font-size: 0.82rem;
  font-weight: 740;
  cursor: pointer;
  white-space: nowrap;
}
.barter-trade-btn:hover {
  background: #0f766e;
}
.barter-trade-btn.is-want {
  background: #b45309;
}
.barter-trade-btn.is-want:hover {
  background: #92400e;
}
.barter-trade-btn:focus-visible {
  outline: 2px solid var(--barter-accent);
  outline-offset: 2px;
}

/* ---------- Swap Handshake Cards & Balances ---------- */
.barter-swap-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 330px), 1fr));
  gap: 0.85rem;
}
.barter-swap-card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 16px;
  padding: 0.95rem 1.05rem;
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
  box-shadow: var(--shadow-sm);
}
.barter-swap-flow {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: center;
  gap: 0.6rem;
}
.barter-swap-side {
  border: 1px solid var(--border);
  border-radius: 11px;
  padding: 0.55rem 0.68rem;
  background: var(--bg);
  display: flex;
  flex-direction: column;
  gap: 0.16rem;
  min-inline-size: 0;
}
.barter-swap-arrow {
  inline-size: 1.9rem;
  block-size: 1.9rem;
  border-radius: 50%;
  background: var(--barter-accent-soft);
  color: var(--barter-accent);
  display: grid;
  place-items: center;
  font-weight: 800;
  flex-shrink: 0;
}
@media (max-width: 600px) {
  .barter-swap-flow {
    grid-template-columns: minmax(0, 1fr);
  }
  .barter-swap-arrow {
    justify-self: center;
    rotate: 90deg;
  }
}

.barter-kpi-strip {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 160px), 1fr));
  gap: 0.75rem;
}
.barter-kpi {
  border: 1px solid var(--border);
  border-radius: 15px;
  padding: 0.8rem 0.95rem;
  background: var(--surface);
  display: flex;
  flex-direction: column;
  gap: 0.18rem;
}
.barter-kpi-label {
  font-size: 0.72rem;
  font-weight: 720;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--muted);
}
.barter-kpi-val {
  font-size: 1.28rem;
  font-weight: 840;
  font-variant-numeric: tabular-nums;
}
.barter-axis-track {
  position: relative;
  block-size: 10px;
  border-radius: 999px;
  background: var(--surface-alt);
  overflow: hidden;
}
.barter-axis-zero {
  position: absolute;
  inset-block: 0;
  inset-inline-start: 50%;
  inline-size: 2px;
  background: var(--muted);
  z-index: 2;
}
.barter-axis-dot {
  position: absolute;
  inset-block-start: 50%;
  inset-inline-start: 50%;
  inline-size: 9px;
  block-size: 9px;
  translate: -50% -50%;
  border-radius: 50%;
  background: var(--barter-accent);
  z-index: 3;
}
.barter-axis-bar {
  position: absolute;
  inset-block: 0;
  border-radius: 999px;
}

.barter-onboard-card {
  border: 1px dashed var(--barter-accent-border);
  border-radius: 18px;
  padding: 1.6rem 1.35rem;
  background: var(--barter-accent-soft);
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 0.6rem;
}

/* ---------- Bespoke Post & Trade Native Modal Dialogs ---------- */
dialog.barter-dialog {
  inline-size: min(520px, calc(100dvw - 1.5rem));
  max-block-size: min(90dvh, 760px);
  padding: 1.25rem 1.35rem;
  border-radius: 18px;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text);
  box-shadow: 0 24px 54px rgba(5, 10, 18, 0.28);
  overflow: auto;
}
dialog.barter-dialog[open] {
  display: flex;
  flex-direction: column;
  gap: 0.95rem;
}
dialog.barter-dialog:modal {
  overscroll-behavior: contain;
}
dialog.barter-dialog::backdrop {
  background: rgba(5, 10, 18, 0.52);
  overflow: hidden;
  overscroll-behavior: contain;
}
.barter-dialog-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.75rem;
}
.barter-dialog-head h1 {
  margin: 0;
  font-size: 1.18rem;
  font-weight: 800;
}
.barter-dialog-form {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}
.barter-type-toggle {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.45rem;
  padding: 0.24rem;
  border-radius: 12px;
  background: var(--surface-alt);
  border: 1px solid var(--border);
}
.barter-type-toggle button {
  padding: 0.48rem 0.75rem;
  border-radius: 9px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--muted);
  font: inherit;
  font-size: 0.88rem;
  font-weight: 700;
  cursor: pointer;
}
.barter-type-toggle button[aria-pressed="true"] {
  background: var(--surface);
  color: var(--text);
  border-color: var(--border);
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.1);
}
.barter-cat-picker {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 0.35rem;
}
@media (max-width: 480px) {
  .barter-cat-picker {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
.barter-cat-opt {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.16rem;
  padding: 0.44rem 0.3rem;
  border-radius: 10px;
  border: 1px solid var(--border);
  background: var(--bg);
  color: var(--text);
  font: inherit;
  font-size: 0.74rem;
  font-weight: 650;
  cursor: pointer;
}
.barter-cat-opt[aria-pressed="true"] {
  background: var(--barter-accent-soft);
  border-color: var(--barter-accent);
  color: var(--barter-accent);
  font-weight: 780;
}
.barter-row-3 {
  display: grid;
  grid-template-columns: minmax(0, 0.75fr) minmax(0, 1fr) minmax(0, 1fr);
  gap: 0.55rem;
}
.barter-chip-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.32rem;
}
.barter-preset-chip {
  padding: 0.2rem 0.55rem;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--bg);
  color: var(--muted);
  font: inherit;
  font-size: 0.74rem;
  font-weight: 650;
  cursor: pointer;
}
.barter-preset-chip:hover {
  border-color: var(--barter-accent);
  color: var(--barter-accent);
}
.barter-target-summary {
  padding: 0.75rem 0.9rem;
  border-radius: 12px;
  border: 1px solid var(--border);
  background: var(--bg);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.7rem;
}
.barter-pick-list {
  display: flex;
  flex-direction: column;
  gap: 0.38rem;
  max-block-size: 160px;
  overflow-y: auto;
}
.barter-pick-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.5rem 0.7rem;
  border-radius: 10px;
  border: 1px solid var(--border);
  background: var(--bg);
  color: var(--text);
  font: inherit;
  font-size: 0.84rem;
  text-align: start;
  cursor: pointer;
}
.barter-pick-card[aria-pressed="true"] {
  border-color: var(--barter-accent);
  background: var(--barter-accent-soft);
}
.barter-balance-preview {
  padding: 0.65rem 0.82rem;
  border-radius: 11px;
  border: 1px solid var(--border);
  background: var(--bg);
  font-size: 0.82rem;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}
.barter-dialog-foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding-block-start: 0.65rem;
  border-block-start: 1px solid var(--border);
}
.barter-dialog-error {
  padding: 0.48rem 0.7rem;
  border-radius: 9px;
  background: var(--danger-bg);
  color: var(--danger);
  font-size: 0.82rem;
  font-weight: 560;
}
`;

// ---------- Shared State ----------
const uiState = {
  activeHouseholdId: "",
  typeFilter: "all", // all | offer | want
  categoryFilter: "all", // all | produce | crafts | tools | skills | care
  onlyMine: false,
  showFulfilled: false,
  layoutMode: "grid", // grid | split
  swapFilter: "open", // open | history | all
  query: "",
};

// ---------- Formatting Helpers ----------
function humanizeAlias(raw) {
  const cleaned = String(raw || "").trim().replace(/^[#@]+/, "");
  if (!cleaned) return "Listing";
  return cleaned
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function slugifyToAlias(raw) {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("#")) {
    return `#${trimmed.slice(1).toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "")}`;
  }
  const slug = trimmed
    .toLowerCase()
    .replace(/[^a-z0-9\s-]+/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 40);
  return slug ? `#${slug}` : "#listing";
}

function formatQuantityUnit(ui, qty, unit) {
  const num = Number(qty ?? 1);
  const pair = UNIT_LABELS[String(unit || "item")] || [String(unit || "item"), `${unit || "item"}s`];
  return `${ui.formatNumber(num)} ${num === 1 ? pair[0] : pair[1]}`;
}

function householdInitials(alias) {
  const clean = String(alias || "HH").replace(/^[@#]/, "").replace(/house$/i, "").replace(/-/g, " ").trim();
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length >= 2) return `${words[0][0]}${words[1][0]}`.toUpperCase();
  return (clean || "HH").slice(0, 2).toUpperCase();
}

function getCategoryMeta(cat) {
  return CATEGORIES[String(cat || "produce")] || { label: String(cat || "Other"), icon: "📦", defaultUnit: "item" };
}

function nextSwapCode(state) {
  let maxNum = 100;
  for (const sw of Object.values(state?.projection?.entities?.["barter.swap"] || {})) {
    const m = /^SWP-(\d+)$/i.exec(String(sw.data?.swapCode || "").trim());
    if (m) {
      const n = Number(m[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `SWP-${maxNum + 1}`;
}

function getHouseholdBalance(state, hhId) {
  const rows = state?.projection?.registers?.["barter.tradeLedger"] || [];
  const row = rows.find((r) => String(r.values?.householdId || r.groupKey || "") === hhId);
  const hh = state?.projection?.entities?.["family.household"]?.[hhId];
  const rawLimit = hh?.data?.barterCreditLimit;
  const limit = rawLimit !== undefined && rawLimit !== null ? Number(rawLimit) : 100;
  return {
    net: Number(row?.values?.netCredits ?? 0),
    earned: Number(row?.values?.creditsEarned ?? 0),
    spent: Number(row?.values?.creditsSpent ?? 0),
    swaps: Number(row?.values?.completedSwaps ?? 0),
    limit: Math.max(1, limit),
    standing: String(row?.values?.standing || "Balanced"),
  };
}

function buildListingEditPrefill(rec) {
  return {
    listingId: rec.id,
    alias: String(rec.data?.alias || ""),
    listingType: String(rec.data?.listingType || "offer"),
    category: String(rec.data?.category || "produce"),
    quantity: Number(rec.data?.quantity ?? 1),
    unit: String(rec.data?.unit || "item"),
    creditValue: Number(rec.data?.creditValue ?? 0),
    status: String(rec.data?.status || "available"),
    ...(rec.data?.seekingNote ? { seekingNote: String(rec.data.seekingNote) } : {}),
  };
}

function buildListingStatusPayload(rec, nextStatus) {
  return {
    ...buildListingEditPrefill(rec),
    status: nextStatus,
  };
}

function buildSwapPrefillForListing(ui, state, rec, activeHhId = "") {
  const hhId = String(rec.data?.householdId || "");
  const isWant = String(rec.data?.listingType || "offer") === "want";
  const otherHh = activeHhId && activeHhId !== hhId ? activeHhId : "";
  const summary = `${formatQuantityUnit(ui, rec.data?.quantity, rec.data?.unit)} ${humanizeAlias(rec.data?.alias)}`;
  const base = {
    swapCode: nextSwapCode(state),
    listingId: rec.id,
    offeredSummary: summary,
    creditTransfer: Number(rec.data?.creditValue ?? 0),
    effectiveDate: ui.todayIso(),
  };
  if (isWant) {
    return { ...base, ...(otherHh ? { fromHouseholdId: otherHh } : {}), toHouseholdId: hhId };
  }
  return { ...base, fromHouseholdId: hhId, ...(otherHh ? { toHouseholdId: otherHh } : {}) };
}

function renderDiscussionCount(ui, entityId, recordId, commentsCount) {
  const state = ui.getState();
  const roomKey = `record:${entityId}:${recordId}`;
  const chatCount = Object.values(state.projection?.entities?.["chat.message"] || {}).filter(
    (m) => String(m.data?.roomKey || "") === roomKey,
  ).length;
  return (commentsCount || 0) + chatCount;
}

// ---------- Native Body-Mounted <dialog> Helpers ----------
function ensureBodyDialog(id, className = "barter-dialog") {
  let dialog = document.getElementById(id);
  if (!dialog) {
    dialog = document.createElement("dialog");
    dialog.id = id;
    dialog.className = className;
    dialog.setAttribute("closedby", "any");
    document.body.appendChild(dialog);
    dialog.addEventListener("close", () => {
      dialog.returnValue = "";
    });
    if (!("closedBy" in HTMLDialogElement.prototype)) {
      const outside = (e) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      let pressedOutside = false;
      dialog.addEventListener("pointerdown", (e) => { pressedOutside = outside(e); });
      dialog.addEventListener("pointerup", (e) => {
        if (pressedOutside && outside(e)) dialog.close();
      });
    }
  }
  return dialog;
}

function openPostDialog(ui, state, opts = {}) {
  const esc = ui.escapeHtml;
  const editRec = opts.editRecord || null;
  const isEdit = Boolean(editRec);
  const households = Object.values(state.projection?.entities?.["family.household"] || {});
  if (!isEdit && households.length === 0) {
    if (state.schema?.intents?.["family.createHousehold"]) {
      ui.openIntentDialog("family.createHousehold", {});
    } else {
      ui.toast("Create a household first to post listings.");
    }
    return;
  }

  let listingType = isEdit ? String(editRec.data?.listingType || "offer") : (opts.listingType || "offer");
  let category = isEdit ? String(editRec.data?.category || "produce") : "produce";
  let unitTouched = isEdit;
  let currentUnit = isEdit ? String(editRec.data?.unit || "basket") : getCategoryMeta(category).defaultUnit;
  const initialHh = isEdit
    ? String(editRec.data?.householdId || "")
    : (opts.householdId || uiState.activeHouseholdId || households[0]?.id || "");
  const initialTitle = isEdit ? humanizeAlias(editRec.data?.alias || "") : "";
  const initialQty = isEdit ? Number(editRec.data?.quantity ?? 1) : 1;
  const initialCredits = isEdit ? Number(editRec.data?.creditValue ?? 10) : 10;
  const initialNote = isEdit ? String(editRec.data?.seekingNote || "") : "";
  const initialStatus = isEdit ? String(editRec.data?.status || "available") : "available";

  const dialog = ensureBodyDialog("barter-post-dialog");
  dialog.setAttribute("aria-labelledby", "barter-post-title");

  dialog.innerHTML = `
    <div class="barter-dialog-head">
      <div>
        <h1 id="barter-post-title">${isEdit ? "Edit Listing" : "Post to Barter Market"}</h1>
        <p class="dialog-desc">${isEdit ? "Update details, value, or mark fulfilled." : "Share what your household has to offer or needs from the circle."}</p>
      </div>
      <button type="button" class="icon-btn icon-btn-sm" data-dialog-close aria-label="Close">✕</button>
    </div>

    <form id="barter-post-form" class="barter-dialog-form">
      <div class="barter-type-toggle" role="group" aria-label="Listing type">
        <button type="button" data-bp-type="offer" aria-pressed="${listingType === "offer"}">Offering</button>
        <button type="button" data-bp-type="want" aria-pressed="${listingType === "want"}">Looking for</button>
      </div>

      ${
        !isEdit
          ? `<div class="field">
              <label for="bp-household">Household</label>
              <select id="bp-household" name="householdId" required>
                ${households.map((h) => `<option value="${esc(h.id)}" ${h.id === initialHh ? "selected" : ""}>${esc(h.data?.alias || h.id)}</option>`).join("")}
              </select>
            </div>`
          : ""
      }

      <div class="field">
        <label for="bp-title" id="bp-title-label">${listingType === "want" ? "What are you looking for?" : "What are you offering?"}</label>
        <input id="bp-title" name="title" type="text" required autofocus value="${esc(initialTitle)}" placeholder="${listingType === "want" ? "e.g. Extension ladder for gutters" : "e.g. Fresh sourdough loaves"}">
        <span class="hint mono" id="bp-slug-preview">${initialTitle ? `Handle: ${esc(slugifyToAlias(initialTitle))}` : "Handle is created automatically"}</span>
      </div>

      <div class="field">
        <span class="label" style="font-size:0.84rem;font-weight:600;margin-block-end:0.2rem">Category</span>
        <div class="barter-cat-picker" role="group" aria-label="Category">
          ${Object.entries(CATEGORIES)
            .map(
              ([key, meta]) => `<button type="button" class="barter-cat-opt" data-bp-cat="${key}" aria-pressed="${category === key}">
                <span aria-hidden="true">${meta.icon}</span>
                <span>${esc(meta.label)}</span>
              </button>`,
            )
            .join("")}
        </div>
      </div>

      <div class="barter-row-3">
        <div class="field">
          <label for="bp-qty">Qty</label>
          <input id="bp-qty" name="quantity" type="number" min="0.5" step="0.5" required value="${esc(initialQty)}">
        </div>
        <div class="field">
          <label for="bp-unit">Unit</label>
          <select id="bp-unit" name="unit" required>
            ${Object.keys(UNIT_LABELS)
              .map((u) => `<option value="${u}" ${u === currentUnit ? "selected" : ""}>${u}</option>`)
              .join("")}
          </select>
        </div>
        <div class="field">
          <label for="bp-credits">Credits</label>
          <input id="bp-credits" name="creditValue" type="number" min="0" step="1" required value="${esc(initialCredits)}">
        </div>
      </div>

      <div class="barter-chip-row" role="group" aria-label="Quick credit presets">
        <button type="button" class="barter-preset-chip" data-bp-cr="0">Direct swap (0)</button>
        <button type="button" class="barter-preset-chip" data-bp-cr="5">5 cr</button>
        <button type="button" class="barter-preset-chip" data-bp-cr="10">10 cr</button>
        <button type="button" class="barter-preset-chip" data-bp-cr="20">20 cr</button>
      </div>

      <div class="field">
        <label for="bp-note">Details <span class="hint" style="display:inline">(optional)</span></label>
        <textarea id="bp-note" name="seekingNote" rows="2" placeholder="Timing, pickup notes, or what you'd like in return…">${esc(initialNote)}</textarea>
      </div>

      ${
        isEdit
          ? `<div class="field">
              <label for="bp-status">Status</label>
              <select id="bp-status" name="status" required>
                <option value="available" ${initialStatus === "available" ? "selected" : ""}>Available</option>
                <option value="fulfilled" ${initialStatus === "fulfilled" ? "selected" : ""}>Fulfilled</option>
                <option value="paused" ${initialStatus === "paused" ? "selected" : ""}>Paused</option>
              </select>
            </div>`
          : ""
      }

      <div id="bp-error" class="barter-dialog-error" role="alert" hidden></div>

      <div class="barter-dialog-foot">
        <span class="hint" style="margin:0">${isEdit ? "Updates stay in the hash-chained log." : "0 credits = pure direct swap."}</span>
        <div class="row-actions-cell">
          <button type="button" class="btn btn-secondary btn-sm" data-dialog-close>Cancel</button>
          <button type="submit" id="bp-submit-btn" class="btn btn-primary btn-sm">${isEdit ? "Save Changes" : listingType === "want" ? "Post Request" : "Post Offer"}</button>
        </div>
      </div>
    </form>
  `;

  const titleEl = dialog.querySelector("#bp-title");
  const slugPreview = dialog.querySelector("#bp-slug-preview");
  const titleLabel = dialog.querySelector("#bp-title-label");
  const submitBtn = dialog.querySelector("#bp-submit-btn");
  const unitEl = dialog.querySelector("#bp-unit");
  const creditsEl = dialog.querySelector("#bp-credits");
  const errEl = dialog.querySelector("#bp-error");

  dialog.querySelectorAll("[data-dialog-close]").forEach((btn) => {
    btn.addEventListener("click", () => dialog.close("cancel"));
  });

  dialog.querySelectorAll("[data-bp-type]").forEach((btn) => {
    btn.addEventListener("click", () => {
      listingType = btn.dataset.bpType === "want" ? "want" : "offer";
      dialog.querySelectorAll("[data-bp-type]").forEach((b) => {
        b.setAttribute("aria-pressed", String(b.dataset.bpType === listingType));
      });
      if (titleLabel) titleLabel.textContent = listingType === "want" ? "What are you looking for?" : "What are you offering?";
      if (titleEl) titleEl.placeholder = listingType === "want" ? "e.g. Extension ladder for gutters" : "e.g. Fresh sourdough loaves";
      if (!isEdit && submitBtn) submitBtn.textContent = listingType === "want" ? "Post Request" : "Post Offer";
    });
  });

  dialog.querySelectorAll("[data-bp-cat]").forEach((btn) => {
    btn.addEventListener("click", () => {
      category = btn.dataset.bpCat || "produce";
      dialog.querySelectorAll("[data-bp-cat]").forEach((b) => {
        b.setAttribute("aria-pressed", String(b.dataset.bpCat === category));
      });
      if (!unitTouched && unitEl) {
        currentUnit = getCategoryMeta(category).defaultUnit;
        unitEl.value = currentUnit;
      }
    });
  });

  unitEl?.addEventListener("change", () => {
    unitTouched = true;
    currentUnit = unitEl.value;
  });

  dialog.querySelectorAll("[data-bp-cr]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (creditsEl) creditsEl.value = btn.dataset.bpCr || "0";
    });
  });

  titleEl?.addEventListener("input", () => {
    const slug = slugifyToAlias(titleEl.value);
    if (slugPreview) {
      slugPreview.textContent = slug ? `Handle: ${slug}` : "Handle is created automatically";
    }
  });

  dialog.querySelector("#barter-post-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const rawTitle = (titleEl?.value || "").trim();
    if (!rawTitle) {
      titleEl?.focus();
      return;
    }
    const alias = isEdit && rawTitle === humanizeAlias(editRec.data?.alias)
      ? String(editRec.data.alias)
      : slugifyToAlias(rawTitle);
    const quantity = Math.max(0.5, Number(dialog.querySelector("#bp-qty")?.value || 1));
    const unit = unitEl?.value || getCategoryMeta(category).defaultUnit;
    const creditValue = Math.max(0, Number(creditsEl?.value || 0));
    const seekingNote = (dialog.querySelector("#bp-note")?.value || "").trim();

    if (submitBtn) submitBtn.disabled = true;
    if (errEl) errEl.hidden = true;
    try {
      if (isEdit) {
        const status = dialog.querySelector("#bp-status")?.value || "available";
        await ui.dispatchIntent("barter.updateListing", {
          listingId: editRec.id,
          alias,
          listingType,
          category,
          quantity,
          unit,
          creditValue,
          status,
          ...(seekingNote ? { seekingNote } : {}),
        });
        ui.toast(`Updated ${humanizeAlias(alias)}.`, "success");
      } else {
        const householdId = dialog.querySelector("#bp-household")?.value || initialHh;
        await ui.dispatchIntent("barter.createListing", {
          alias,
          householdId,
          listingType,
          category,
          quantity,
          unit,
          creditValue,
          ...(seekingNote ? { seekingNote } : {}),
        });
        ui.toast(`Posted ${humanizeAlias(alias)}.`, "success");
      }
      dialog.close("saved");
    } catch (err) {
      if (errEl) {
        errEl.textContent = err.message;
        errEl.hidden = false;
      }
      if (submitBtn) submitBtn.disabled = false;
    }
  });

  if (!dialog.open) dialog.showModal();
}

function openTradeDialog(ui, state, targetRec, preferredHhId = "") {
  const esc = ui.escapeHtml;
  const households = Object.values(state.projection?.entities?.["family.household"] || {});
  const targetHhId = String(targetRec.data?.householdId || "");
  const targetHhAlias = ui.resolveRefAlias("family.household", targetHhId);
  const isWant = String(targetRec.data?.listingType || "offer") === "want";
  const targetCredits = Number(targetRec.data?.creditValue ?? 0);
  const cat = getCategoryMeta(targetRec.data?.category);
  const targetTitle = humanizeAlias(targetRec.data?.alias);
  const targetSummary = `${formatQuantityUnit(ui, targetRec.data?.quantity, targetRec.data?.unit)} ${targetTitle}`;

  const otherHouseholds = households.filter((h) => h.id !== targetHhId);
  if (otherHouseholds.length === 0) {
    ui.toast("Add a second household to propose a trade between households.");
    return;
  }

  let myHhId = otherHouseholds.some((h) => h.id === preferredHhId)
    ? preferredHhId
    : otherHouseholds[0].id;
  let tradeMode = targetCredits > 0 ? "credits" : "swap"; // credits | swap
  let selectedMyListingId = "";
  let customOfferText = "";
  let creditAdjust = tradeMode === "credits" ? targetCredits : 0;

  const dialog = ensureBodyDialog("barter-trade-dialog");
  dialog.setAttribute("aria-labelledby", "barter-trade-title");

  function renderDialogBody() {
    const myListings = Object.values(state.projection?.entities?.["barter.listing"] || {}).filter(
      (r) => r.id !== targetRec.id && String(r.data?.householdId || "") === myHhId && String(r.data?.status || "available") === "available",
    );
    const myHhAlias = ui.resolveRefAlias("family.household", myHhId);
    const myBal = getHouseholdBalance(state, myHhId);
    const targetBal = getHouseholdBalance(state, targetHhId);

    const creditsVal = tradeMode === "credits" ? targetCredits : Math.max(0, Number(creditAdjust || 0));
    const myDelta = isWant ? creditsVal : -creditsVal;
    const myAfter = Math.round((myBal.net + myDelta) * 100) / 100;
    const overLimit = myAfter < -myBal.limit;

    dialog.innerHTML = `
      <div class="barter-dialog-head">
        <div>
          <h1 id="barter-trade-title">${isWant ? "Fulfill Request" : "Propose Trade"}</h1>
          <p class="dialog-desc">Trading as <strong>${esc(myHhAlias)}</strong> with <strong>${esc(targetHhAlias)}</strong></p>
        </div>
        <button type="button" class="icon-btn icon-btn-sm" data-dialog-close aria-label="Close">✕</button>
      </div>

      <div class="barter-target-summary">
        <div style="min-inline-size:0">
          <div class="barter-kind-pill${isWant ? " is-want" : ""}" style="margin-block-end:0.3rem">${cat.icon} ${isWant ? "Looking for" : "Offering"} · ${esc(cat.label)}</div>
          <div style="font-weight:760;font-size:0.98rem">${esc(targetTitle)}</div>
          <div class="activity-meta">${esc(formatQuantityUnit(ui, targetRec.data?.quantity, targetRec.data?.unit))} · ${esc(targetHhAlias)}</div>
        </div>
        <span class="barter-price${isWant ? " is-want" : ""}">${targetCredits > 0 ? `${ui.formatNumber(targetCredits)} cr` : "Direct swap"}</span>
      </div>

      <form id="barter-trade-form" class="barter-dialog-form">
        ${
          otherHouseholds.length > 1
            ? `<div class="field">
                <label for="bt-hh">Your household</label>
                <select id="bt-hh" name="myHouseholdId">
                  ${otherHouseholds.map((h) => `<option value="${esc(h.id)}" ${h.id === myHhId ? "selected" : ""}>${esc(h.data?.alias || h.id)}</option>`).join("")}
                </select>
              </div>`
            : ""
        }

        <div class="barter-type-toggle" role="group" aria-label="Trade method">
          <button type="button" data-bt-mode="swap" aria-pressed="${tradeMode === "swap"}">⇄ Direct Swap</button>
          <button type="button" data-bt-mode="credits" aria-pressed="${tradeMode === "credits"}">⚖ Mutual Credits (${ui.formatNumber(targetCredits)} cr)</button>
        </div>

        ${
          tradeMode === "swap"
            ? `${
                myListings.length > 0
                  ? `<div class="field">
                      <span style="font-size:0.84rem;font-weight:600;margin-block-end:0.2rem">Pick one of your listings <span class="hint" style="display:inline">(optional)</span></span>
                      <div class="barter-pick-list" role="group" aria-label="Your available listings">
                        ${myListings
                          .map((ml) => {
                            const mCat = getCategoryMeta(ml.data?.category);
                            const mCr = Number(ml.data?.creditValue ?? 0);
                            const selected = selectedMyListingId === ml.id;
                            return `<button type="button" class="barter-pick-card" data-bt-pick="${esc(ml.id)}" aria-pressed="${selected}">
                              <span>${mCat.icon} <strong>${esc(humanizeAlias(ml.data?.alias))}</strong> <span class="activity-meta">· ${esc(formatQuantityUnit(ui, ml.data?.quantity, ml.data?.unit))}</span></span>
                              <span class="mono" style="font-size:0.78rem;font-weight:700">${ui.formatNumber(mCr)} cr</span>
                            </button>`;
                          })
                          .join("")}
                      </div>
                    </div>`
                  : ""
              }
              <div class="field">
                <label for="bt-offer">${isWant ? "What you will provide" : "What you offer in return"}</label>
                <input id="bt-offer" name="customOffer" type="text" autofocus required value="${esc(customOfferText)}" placeholder="e.g. 2 jars apple butter or 1h mending">
              </div>
              <div class="field">
                <label for="bt-adjust">Mutual credit difference <span class="hint" style="display:inline">(optional)</span></label>
                <input id="bt-adjust" name="creditAdjust" type="number" min="0" step="1" value="${esc(creditsVal)}">
                <div class="barter-chip-row" style="margin-block-start:0.3rem">
                  <button type="button" class="barter-preset-chip" data-bt-adj="0">Even swap (0)</button>
                  <button type="button" class="barter-preset-chip" data-bt-adj="5">+5 cr</button>
                  <button type="button" class="barter-preset-chip" data-bt-adj="10">+10 cr</button>
                </div>
              </div>`
            : `<div class="barter-balance-preview">
                <div class="row-actions-cell" style="justify-content:space-between">
                  <span><strong>${esc(myHhAlias)}</strong> after trade</span>
                  <span class="mono" style="font-weight:780;color:${overLimit ? "var(--barter-danger)" : myAfter >= 0 ? "var(--barter-accent)" : "var(--barter-want)"}">
                    ${myBal.net >= 0 ? "+" : ""}${ui.formatNumber(myBal.net)} → ${myAfter >= 0 ? "+" : ""}${ui.formatNumber(myAfter)} cr
                  </span>
                </div>
                <div class="row-actions-cell" style="justify-content:space-between">
                  <span><strong>${esc(targetHhAlias)}</strong> after trade</span>
                  <span class="mono" style="font-weight:700">
                    ${targetBal.net >= 0 ? "+" : ""}${ui.formatNumber(targetBal.net)} → ${targetBal.net - myDelta >= 0 ? "+" : ""}${ui.formatNumber(targetBal.net - myDelta)} cr
                  </span>
                </div>
                ${
                  overLimit
                    ? `<span class="badge badge-danger" style="align-self:flex-start;margin-block-start:0.2rem">Exceeds ±${ui.formatNumber(myBal.limit)} cr limit</span>`
                    : `<span class="hint" style="margin:0">Community credit stays balanced at 0 cr net.</span>`
                }
              </div>`
        }

        <div id="bt-error" class="barter-dialog-error" role="alert" hidden></div>

        <div class="barter-dialog-foot">
          <button type="button" class="link-btn" style="padding:0;font-size:0.78rem" data-bt-advanced>Advanced form…</button>
          <div class="row-actions-cell">
            <button type="button" class="btn btn-secondary btn-sm" data-dialog-close>Cancel</button>
            <button type="submit" id="bt-submit-btn" class="btn btn-primary btn-sm">Send Trade Proposal</button>
          </div>
        </div>
      </form>
    `;

    dialog.querySelectorAll("[data-dialog-close]").forEach((b) => {
      b.addEventListener("click", () => dialog.close("cancel"));
    });

    dialog.querySelector("#bt-hh")?.addEventListener("change", (e) => {
      myHhId = e.target.value;
      selectedMyListingId = "";
      renderDialogBody();
    });

    dialog.querySelectorAll("[data-bt-mode]").forEach((b) => {
      b.addEventListener("click", () => {
        tradeMode = b.dataset.btMode === "swap" ? "swap" : "credits";
        if (tradeMode === "credits") creditAdjust = targetCredits;
        renderDialogBody();
      });
    });

    dialog.querySelectorAll("[data-bt-pick]").forEach((b) => {
      b.addEventListener("click", () => {
        const lid = b.dataset.btPick || "";
        if (selectedMyListingId === lid) {
          selectedMyListingId = "";
          customOfferText = "";
          creditAdjust = 0;
        } else {
          selectedMyListingId = lid;
          const ml = state.projection?.entities?.["barter.listing"]?.[lid];
          if (ml) {
            customOfferText = `${formatQuantityUnit(ui, ml.data?.quantity, ml.data?.unit)} ${humanizeAlias(ml.data?.alias)}`;
            creditAdjust = Math.max(0, targetCredits - Number(ml.data?.creditValue ?? 0));
          }
        }
        renderDialogBody();
      });
    });

    dialog.querySelector("#bt-offer")?.addEventListener("input", (e) => {
      customOfferText = e.target.value;
      selectedMyListingId = "";
    });

    dialog.querySelector("#bt-adjust")?.addEventListener("input", (e) => {
      creditAdjust = Math.max(0, Number(e.target.value || 0));
    });

    dialog.querySelectorAll("[data-bt-adj]").forEach((b) => {
      b.addEventListener("click", () => {
        creditAdjust = Number(b.dataset.btAdj || 0);
        const inp = dialog.querySelector("#bt-adjust");
        if (inp) inp.value = String(creditAdjust);
      });
    });

    dialog.querySelector("[data-bt-advanced]")?.addEventListener("click", () => {
      const prefill = buildSwapPrefillForListing(ui, state, targetRec, myHhId);
      dialog.close("advanced");
      ui.openIntentDialog("barter.proposeSwap", prefill);
    });

    dialog.querySelector("#barter-trade-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const errEl = dialog.querySelector("#bt-error");
      const submitBtn = dialog.querySelector("#bt-submit-btn");
      const finalCredits = tradeMode === "credits" ? targetCredits : Math.max(0, Number(creditAdjust || 0));
      const offerText = tradeMode === "swap"
        ? (dialog.querySelector("#bt-offer")?.value || "").trim()
        : `${ui.formatNumber(finalCredits)} mutual credits`;

      if (tradeMode === "swap" && !offerText) {
        dialog.querySelector("#bt-offer")?.focus();
        return;
      }

      const payload = {
        swapCode: nextSwapCode(state),
        listingId: targetRec.id,
        fromHouseholdId: isWant ? myHhId : targetHhId,
        toHouseholdId: isWant ? targetHhId : myHhId,
        offeredSummary: isWant ? offerText : targetSummary,
        receivedSummary: isWant ? targetSummary : offerText,
        creditTransfer: finalCredits,
        effectiveDate: ui.todayIso(),
      };

      if (submitBtn) submitBtn.disabled = true;
      if (errEl) errEl.hidden = true;
      try {
        await ui.dispatchIntent("barter.proposeSwap", payload);
        ui.toast(`Sent trade proposal ${payload.swapCode}.`, "success");
        dialog.close("saved");
      } catch (err) {
        if (errEl) {
          errEl.textContent = err.message;
          errEl.hidden = false;
        }
        if (submitBtn) submitBtn.disabled = false;
      }
    });
  }

  renderDialogBody();
  if (!dialog.open) dialog.showModal();
}

// ---------- Card & Section Renderers ----------
function renderListingCardHtml(ui, state, entityId, rec, activeHhId = "") {
  const esc = ui.escapeHtml;
  const hhId = String(rec.data?.householdId || "");
  const hhAlias = ui.resolveRefAlias("family.household", hhId);
  const listingType = String(rec.data?.listingType || "offer");
  const status = String(rec.data?.status || "available");
  const isWant = listingType === "want";
  const isAvailable = status === "available";
  const isMine = Boolean(activeHhId && hhId === activeHhId);
  const cat = getCategoryMeta(rec.data?.category);
  const credits = Number(rec.data?.creditValue ?? 0);
  const discCount = renderDiscussionCount(ui, entityId, rec.id, rec.comments?.length || 0);
  const canUpdate = Boolean(state.schema?.intents?.["barter.updateListing"]);
  const canSwap = Boolean(state.schema?.intents?.["barter.proposeSwap"]);
  const nextStatus = isAvailable ? "fulfilled" : "available";
  const statusPayload = esc(JSON.stringify(buildListingStatusPayload(rec, nextStatus)));

  return `<article class="barter-card${isAvailable ? "" : " is-inactive"}">
    <div class="barter-card-body">
      <div class="barter-card-eyebrow">
        <div class="barter-card-tags">
          <span class="barter-kind-pill${!isAvailable ? " is-muted" : isWant ? " is-want" : ""}">
            <span aria-hidden="true">${cat.icon}</span>
            <span>${!isAvailable ? esc(status) : isWant ? "Looking for" : "Offering"}</span>
          </span>
          <span class="badge">${esc(cat.label)}</span>
        </div>
        <span class="barter-price${credits === 0 ? " is-direct" : isWant ? " is-want" : ""}">
          ${credits > 0 ? `${ui.formatNumber(credits)} cr` : "Direct swap"}
        </span>
      </div>

      <div>
        <h3 class="barter-card-title">
          <button type="button" data-inspect-entity="${esc(entityId)}" data-inspect-record="${esc(rec.id)}">${esc(humanizeAlias(rec.data?.alias))}</button>
        </h3>
        <div class="barter-card-qty">${esc(formatQuantityUnit(ui, rec.data?.quantity, rec.data?.unit))}</div>
      </div>

      ${rec.data?.seekingNote ? `<p class="barter-card-desc">${esc(rec.data.seekingNote)}</p>` : ""}

      <div class="barter-card-seller">
        <span class="barter-avatar is-sm${isWant ? " is-alt" : ""}" aria-hidden="true">${esc(householdInitials(hhAlias))}</span>
        <button type="button" class="barter-card-seller-btn" data-inspect-entity="family.household" data-inspect-record="${esc(hhId)}">${esc(hhAlias)}</button>
        ${isMine ? `<span class="badge" style="font-size:0.68rem">You</span>` : ""}
      </div>
    </div>

    <div class="barter-card-foot">
      <button type="button" class="record-collab-chip${discCount > 0 ? " has-activity" : ""}" data-inspect-entity="${esc(entityId)}" data-inspect-record="${esc(rec.id)}" data-inspect-tab="discussion" title="Discussion">
        ${CHAT_SVG} ${discCount}
      </button>
      <div class="row-actions-cell">
        ${
          isMine && canUpdate
            ? `<button type="button" class="btn btn-secondary btn-sm" data-barter-open-edit="${esc(rec.id)}">Edit</button>
               <button type="button" class="btn btn-secondary btn-sm" data-direct-intent="barter.updateListing" data-direct-payload="${statusPayload}" data-direct-toast="${isAvailable ? "Marked fulfilled" : "Reopened listing"}">${isAvailable ? "✓ Done" : "↺ Reopen"}</button>`
            : isAvailable && canSwap
              ? `<button type="button" class="barter-trade-btn${isWant ? " is-want" : ""}" data-barter-open-trade="${esc(rec.id)}">${isWant ? "Fulfill" : "Trade"}</button>`
              : canUpdate
                ? `<button type="button" class="btn btn-secondary btn-sm" data-barter-open-edit="${esc(rec.id)}">Edit</button>`
                : ""
        }
      </div>
    </div>
  </article>`;
}

function renderSwapFlowHtml(ui, sw, showFooter = true) {
  const state = ui.getState();
  const esc = ui.escapeHtml;
  const today = ui.todayIso();
  const fromId = String(sw.data?.fromHouseholdId || "");
  const toId = String(sw.data?.toHouseholdId || "");
  const fromAlias = ui.resolveRefAlias("family.household", fromId);
  const toAlias = ui.resolveRefAlias("family.household", toId);
  const listingId = String(sw.data?.listingId || "");
  const listingRec = listingId ? state.projection?.entities?.["barter.listing"]?.[listingId] : null;
  const status = String(sw.data?.status || "proposed");
  const isProposed = status === "proposed";
  const discCount = renderDiscussionCount(ui, "barter.swap", sw.id, sw.comments?.length || 0);
  const credits = Number(sw.data?.creditTransfer || 0);
  const settlePayload = esc(
    JSON.stringify({
      swapId: sw.id,
      outcome: "completed",
      markListingFulfilled: "keep-open",
      effectiveDate: today,
    }),
  );
  const cancelPayload = esc(
    JSON.stringify({
      swapId: sw.id,
      outcome: "cancelled",
      markListingFulfilled: "keep-open",
      effectiveDate: today,
    }),
  );
  const settlePrefill = esc(JSON.stringify({ swapId: sw.id, effectiveDate: today }));

  return `<article class="barter-swap-card">
    <div class="row-actions-cell" style="justify-content:space-between;flex-wrap:wrap;gap:0.4rem">
      <div class="row-actions-cell" style="flex-wrap:wrap">
        <button type="button" class="record-title-btn mono" data-inspect-entity="barter.swap" data-inspect-record="${esc(sw.id)}">${esc(sw.data?.swapCode || sw.id)}</button>
        ${ui.formatCellValue(status, "badge")}
        ${
          listingRec
            ? `<button type="button" class="badge record-title-btn" data-inspect-entity="barter.listing" data-inspect-record="${esc(listingId)}" title="View listing">${esc(humanizeAlias(listingRec.data?.alias))}</button>`
            : ""
        }
      </div>
      <span class="barter-price">${credits > 0 ? `${ui.formatNumber(credits)} cr` : "Direct swap"}</span>
    </div>

    <div class="barter-swap-flow">
      <div class="barter-swap-side">
        <button type="button" class="barter-card-seller-btn" data-inspect-entity="family.household" data-inspect-record="${esc(fromId)}">${esc(fromAlias)}</button>
        <span style="font-size:0.84rem">${esc(sw.data?.offeredSummary || "Goods / skill")}</span>
      </div>
      <div class="barter-swap-arrow" aria-hidden="true">⇄</div>
      <div class="barter-swap-side">
        <button type="button" class="barter-card-seller-btn" data-inspect-entity="family.household" data-inspect-record="${esc(toId)}">${esc(toAlias)}</button>
        <span style="font-size:0.84rem">${esc(sw.data?.receivedSummary || (credits > 0 ? `${ui.formatNumber(credits)} mutual credits` : "Direct exchange"))}</span>
      </div>
    </div>

    ${
      sw.data?.note
        ? `<div class="activity-meta">“${esc(sw.data.note)}”${sw.data?.settledDate ? ` · ${esc(sw.data.settledDate)}` : ""}</div>`
        : sw.data?.settledDate
          ? `<div class="activity-meta">Settled ${esc(sw.data.settledDate)}</div>`
          : ""
    }

    ${
      showFooter
        ? `<div class="row-actions-cell" style="justify-content:space-between;flex-wrap:wrap;gap:0.45rem;padding-block-start:0.45rem;border-block-start:1px solid var(--border)">
            <div class="row-actions-cell">
              <button type="button" class="record-collab-chip${discCount > 0 ? " has-activity" : ""}" data-inspect-entity="barter.swap" data-inspect-record="${esc(sw.id)}" data-inspect-tab="discussion">${CHAT_SVG} ${discCount}</button>
              ${
                state.schema?.entities?.["chat.message"]
                  ? `<button type="button" class="omnibar-chip" data-open-chat-room="record:barter.swap:${esc(sw.id)}" data-room-label="${esc(sw.data?.swapCode || sw.id)}" data-scope-kind="record" data-target-entity="barter.swap" data-target-record="${esc(sw.id)}" title="Open swap thread in Messenger">↗ Chat</button>`
                  : ""
              }
            </div>
            <div class="row-actions-cell" style="flex-wrap:wrap">
              ${
                isProposed && state.schema?.intents?.["barter.settleSwap"]
                  ? `<button type="button" class="btn btn-secondary btn-sm" data-direct-intent="barter.settleSwap" data-direct-payload="${cancelPayload}" data-direct-toast="Cancelled ${esc(sw.data?.swapCode || sw.id)}">Cancel</button>
                     <button type="button" class="btn btn-secondary btn-sm" data-intent="barter.settleSwap" data-prefill="${settlePrefill}">Note…</button>
                     <button type="button" class="btn btn-primary btn-sm" data-direct-intent="barter.settleSwap" data-direct-payload="${settlePayload}" data-direct-toast="Completed ${esc(sw.data?.swapCode || sw.id)}">✓ Complete Handshake</button>`
                  : `<span class="activity-meta">${esc(sw.data?.effectiveDate || sw.createdAt?.slice(0, 10) || "")}</span>`
              }
            </div>
          </div>`
        : ""
    }
  </article>`;
}

function renderBalanceCardHtml(ui, row, canProposeSwap) {
  const esc = ui.escapeHtml;
  const v = row.values || {};
  const hhId = String(v.householdId || row.groupKey || "");
  const alias = String(v.householdAlias || hhId);
  const net = Number(v.netCredits || 0);
  const earned = Number(v.creditsEarned || 0);
  const spent = Number(v.creditsSpent || 0);
  const limit = Math.max(1, Number(v.creditLimit || 100));
  const standing = String(v.standing || "Balanced");
  const halfPct = Math.min(50, Math.round((Math.abs(net) / limit) * 50));
  const leftPct = net >= 0 ? 50 : 50 - halfPct;
  const color = standing === "Over Limit" ? "var(--barter-danger)" : net >= 0 ? "var(--barter-accent)" : "var(--barter-want)";
  const badgeClass = standing === "Over Limit" ? "badge-danger" : net >= 0 ? "badge-ok" : "badge-warn";
  const swapPrefill = esc(JSON.stringify({ swapCode: nextSwapCode(ui.getState()), fromHouseholdId: hhId, effectiveDate: ui.todayIso() }));

  return `<article class="barter-swap-card">
    <div class="row-actions-cell" style="justify-content:space-between;flex-wrap:wrap">
      <div class="row-actions-cell">
        <span class="barter-avatar is-sm" aria-hidden="true">${esc(householdInitials(alias))}</span>
        <button type="button" class="barter-card-seller-btn" data-inspect-entity="family.household" data-inspect-record="${esc(hhId)}">${esc(alias)}</button>
        <span class="badge ${badgeClass}">${esc(standing)}</span>
      </div>
      <span class="barter-price${net < 0 ? " is-want" : ""}">${net >= 0 ? "+" : ""}${ui.formatNumber(net)} cr</span>
    </div>
    <div class="barter-axis-track" aria-label="Balance ${net} out of plus or minus ${limit}">
      <div class="barter-axis-zero"></div>
      ${
        net === 0
          ? `<div class="barter-axis-dot"></div>`
          : `<div class="barter-axis-bar" style="inset-inline-start:${leftPct}%;inline-size:${Math.max(3, halfPct)}%;background:${color}"></div>`
      }
    </div>
    <div class="row-actions-cell" style="justify-content:space-between;flex-wrap:wrap">
      <span class="activity-meta">+${ui.formatNumber(earned)} earned · −${ui.formatNumber(spent)} spent · ${ui.formatNumber(v.completedSwaps || 0)} swaps · ±${ui.formatNumber(limit)} cr</span>
      ${canProposeSwap ? `<button type="button" class="btn btn-secondary btn-sm" data-intent="barter.proposeSwap" data-prefill="${swapPrefill}">Propose Trade</button>` : ""}
    </div>
  </article>`;
}

function renderBrowseAreaHtml(ui, state, entityId, activeHhId, { includeShellSwapJump = true, slotSwitcherHtml = "" } = {}) {
  const esc = ui.escapeHtml;
  const households = Object.values(state.projection?.entities?.["family.household"] || {});
  const allListings = Object.values(state.projection?.entities?.[entityId] || {}).sort((a, b) =>
    String(b.createdAt || "").localeCompare(String(a.createdAt || "")),
  );
  const availableListings = allListings.filter((r) => String(r.data?.status || "available") === "available");
  const inactiveCount = allListings.length - availableListings.length;
  const openSwaps = Object.values(state.projection?.entities?.["barter.swap"] || {}).filter(
    (s) => s.data?.status === "proposed",
  );

  // Suggest one smart match between available offer & want of different households
  let topMatch = null;
  const availOffers = availableListings.filter((r) => String(r.data?.listingType || "offer") === "offer");
  const availWants = availableListings.filter((r) => String(r.data?.listingType || "offer") === "want");
  for (const offer of availOffers) {
    const match = availWants.find(
      (want) =>
        want.data?.category &&
        want.data.category === offer.data?.category &&
        want.data?.householdId &&
        offer.data?.householdId &&
        want.data.householdId !== offer.data.householdId,
    );
    if (match) {
      topMatch = { offer, want: match };
      break;
    }
  }

  const scoped = uiState.showFulfilled ? allListings : availableListings;
  const q = uiState.query.trim().toLowerCase();
  const filtered = scoped.filter((rec) => {
    const lt = String(rec.data?.listingType || "offer");
    if (uiState.typeFilter !== "all" && lt !== uiState.typeFilter) return false;
    if (uiState.categoryFilter !== "all" && String(rec.data?.category || "") !== uiState.categoryFilter) return false;
    if (uiState.onlyMine && activeHhId && String(rec.data?.householdId || "") !== activeHhId) return false;
    if (!q) return true;
    const hh = ui.resolveRefAlias("family.household", String(rec.data?.householdId || ""));
    return `${humanizeAlias(rec.data?.alias)} ${rec.data?.alias || ""} ${rec.data?.seekingNote || ""} ${hh} ${rec.data?.category || ""}`
      .toLowerCase()
      .includes(q);
  });

  const searchInputId = includeShellSwapJump ? "barter-shell-search" : "board-search-input";

  const listingsContent =
    households.length === 0
      ? `<div class="barter-onboard-card">
          <div style="font-size:1.75rem" aria-hidden="true">🏡</div>
          <h2 style="margin:0;font-size:1.1rem">Set up your first household</h2>
          <p class="page-desc" style="margin:0;max-inline-size:44ch">Create a household to post offers, ask neighbors for help, and track zero-sum mutual credits.</p>
          ${state.schema?.intents?.["family.createHousehold"] ? `<button type="button" class="btn btn-primary" data-intent="family.createHousehold">+ Create Your Household</button>` : ""}
        </div>`
      : filtered.length === 0
        ? ui.renderEmptyState({
            icon: "⇄",
            title: "No listings match right now",
            desc: "Try clearing a filter or post something new to the neighborhood.",
            actionHtml: `<button type="button" class="btn btn-primary btn-sm" data-barter-open-post="offer">+ Post Offer or Want</button>`,
          })
        : uiState.layoutMode === "split"
          ? (() => {
              const offers = filtered.filter((r) => String(r.data?.listingType || "offer") === "offer");
              const wants = filtered.filter((r) => String(r.data?.listingType || "offer") === "want");
              return `<div class="barter-split">
                <section class="barter-split-col" aria-label="Offers">
                  <div class="barter-split-head"><span>Offering</span><span>${offers.length}</span></div>
                  ${offers.length === 0 ? `<p class="hint" style="margin:0">No offers match.</p>` : offers.map((r) => renderListingCardHtml(ui, state, entityId, r, activeHhId)).join("")}
                </section>
                <section class="barter-split-col" aria-label="Wants">
                  <div class="barter-split-head"><span>Looking for</span><span>${wants.length}</span></div>
                  ${wants.length === 0 ? `<p class="hint" style="margin:0">No requests match.</p>` : wants.map((r) => renderListingCardHtml(ui, state, entityId, r, activeHhId)).join("")}
                </section>
              </div>`;
            })()
          : `<div class="barter-grid">${filtered.map((r) => renderListingCardHtml(ui, state, entityId, r, activeHhId)).join("")}</div>`;

  const firstSwap = openSwaps[0] || null;
  const firstSwapSettle = firstSwap
    ? esc(
        JSON.stringify({
          swapId: firstSwap.id,
          outcome: "completed",
          markListingFulfilled: "keep-open",
          effectiveDate: ui.todayIso(),
        }),
      )
    : "";

  return `
    <div class="barter-browse">
      <div class="barter-search-header">
        <div class="barter-search-row">
          <div class="barter-search-box">
            ${ICONS.search}
            <input id="${searchInputId}" type="search" value="${esc(uiState.query)}" placeholder="Search sourdough, tools, skills, @household…" aria-label="Search barter listings">
            ${uiState.query ? `<button type="button" class="barter-search-clear" data-barter-clear-search aria-label="Clear search">✕</button>` : ""}
          </div>

          <div class="barter-seg" role="group" aria-label="Listing type">
            <button type="button" data-barter-type="all" aria-pressed="${uiState.typeFilter === "all"}">All</button>
            <button type="button" data-barter-type="offer" aria-pressed="${uiState.typeFilter === "offer"}">Offers</button>
            <button type="button" data-barter-type="want" aria-pressed="${uiState.typeFilter === "want"}">Wants</button>
          </div>

          ${
            activeHhId
              ? `<button type="button" class="barter-cat-chip" data-barter-mine aria-pressed="${uiState.onlyMine}">Mine</button>`
              : ""
          }

          <div class="barter-seg" role="group" aria-label="Layout">
            <button type="button" data-barter-layout="grid" aria-pressed="${uiState.layoutMode === "grid"}" title="Grid view">${ICONS.grid}</button>
            <button type="button" data-barter-layout="split" aria-pressed="${uiState.layoutMode === "split"}" title="Offers vs Wants split">${ICONS.split}</button>
          </div>

          ${slotSwitcherHtml}
          ${!includeShellSwapJump && households.length > 0 && state.schema?.intents?.["barter.createListing"] ? `<button type="button" class="btn btn-primary btn-sm" data-barter-open-post="offer">+ Post</button>` : ""}
        </div>

        <div class="barter-cats-row" role="group" aria-label="Filter by category">
          <button type="button" class="barter-cat-chip" data-barter-cat="all" aria-pressed="${uiState.categoryFilter === "all"}">All categories</button>
          ${Object.entries(CATEGORIES)
            .map(
              ([key, meta]) => `<button type="button" class="barter-cat-chip" data-barter-cat="${key}" aria-pressed="${uiState.categoryFilter === key}">
                <span aria-hidden="true">${meta.icon}</span><span>${esc(meta.label)}</span>
              </button>`,
            )
            .join("")}
          ${
            inactiveCount > 0
              ? `<button type="button" class="barter-cat-chip is-spacer" data-barter-show-fulfilled aria-pressed="${uiState.showFulfilled}">
                  ${uiState.showFulfilled ? "Hide fulfilled" : `Show fulfilled (${inactiveCount})`}
                </button>`
              : ""
          }
        </div>
      </div>

      ${
        firstSwap && state.schema?.intents?.["barter.settleSwap"]
          ? `<div class="barter-strip" role="status">
              <div class="barter-strip-copy">
                <strong aria-hidden="true">🤝</strong>
                <span><strong>${openSwaps.length} swap${openSwaps.length === 1 ? "" : "s"} waiting:</strong>
                  ${esc(ui.resolveRefAlias("family.household", String(firstSwap.data?.fromHouseholdId || "")))} ⇄ ${esc(ui.resolveRefAlias("family.household", String(firstSwap.data?.toHouseholdId || "")))}
                  · <span class="mono">${ui.formatNumber(firstSwap.data?.creditTransfer || 0)} cr</span>
                </span>
              </div>
              <div class="barter-strip-actions">
                <button type="button" class="btn btn-primary btn-sm" data-direct-intent="barter.settleSwap" data-direct-payload="${firstSwapSettle}" data-direct-toast="Completed ${esc(firstSwap.data?.swapCode || "swap")}">✓ Complete</button>
                ${
                  includeShellSwapJump
                    ? `<button type="button" class="btn btn-secondary btn-sm" data-shell-tab="swaps">Review →</button>`
                    : `<button type="button" class="btn btn-secondary btn-sm" data-inspect-entity="barter.swap" data-inspect-record="${esc(firstSwap.id)}">View</button>`
                }
              </div>
            </div>`
          : ""
      }

      ${
        topMatch && state.schema?.intents?.["barter.proposeSwap"]
          ? `<div class="barter-strip is-match">
              <div class="barter-strip-copy">
                <span aria-hidden="true">✨</span>
                <span><strong>Match:</strong> ${esc(humanizeAlias(topMatch.offer.data?.alias))} ⇄ ${esc(humanizeAlias(topMatch.want.data?.alias))} <span class="activity-meta">(${esc(getCategoryMeta(topMatch.offer.data?.category).label)})</span></span>
              </div>
              <div class="barter-strip-actions">
                <button type="button" class="btn btn-secondary btn-sm" data-barter-open-trade="${esc(topMatch.offer.id)}">Trade →</button>
              </div>
            </div>`
          : ""
      }

      ${listingsContent}
    </div>`;
}

function wireBrowseHandlers(root, ui, state, activeHhId, searchInputId) {
  const searchEl = root.querySelector(`#${searchInputId}`);
  searchEl?.addEventListener("input", () => {
    uiState.query = searchEl.value;
    const pos = searchEl.selectionStart;
    ui.renderView();
    const refreshed = document.getElementById(searchInputId);
    if (refreshed) {
      refreshed.focus();
      if (typeof pos === "number") refreshed.setSelectionRange(pos, pos);
    }
  });

  root.querySelector("[data-barter-clear-search]")?.addEventListener("click", () => {
    uiState.query = "";
    ui.renderView();
    document.getElementById(searchInputId)?.focus();
  });

  root.querySelectorAll("[data-barter-type]").forEach((btn) => {
    btn.addEventListener("click", () => {
      uiState.typeFilter = btn.dataset.barterType || "all";
      ui.renderView();
    });
  });

  root.querySelectorAll("[data-barter-cat]").forEach((btn) => {
    btn.addEventListener("click", () => {
      uiState.categoryFilter = btn.dataset.barterCat || "all";
      ui.renderView();
    });
  });

  root.querySelector("[data-barter-mine]")?.addEventListener("click", () => {
    uiState.onlyMine = !uiState.onlyMine;
    ui.renderView();
  });

  root.querySelector("[data-barter-show-fulfilled]")?.addEventListener("click", () => {
    uiState.showFulfilled = !uiState.showFulfilled;
    ui.renderView();
  });

  root.querySelectorAll("[data-barter-layout]").forEach((btn) => {
    btn.addEventListener("click", () => {
      uiState.layoutMode = btn.dataset.barterLayout === "split" ? "split" : "grid";
      ui.renderView();
    });
  });

  root.querySelectorAll("[data-barter-open-post]").forEach((btn) => {
    btn.addEventListener("click", () => {
      openPostDialog(ui, ui.getState(), {
        listingType: btn.dataset.barterOpenPost || "offer",
        householdId: activeHhId,
      });
    });
  });

  root.querySelectorAll("[data-barter-open-edit]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const rec = ui.getState().projection?.entities?.["barter.listing"]?.[btn.dataset.barterOpenEdit];
      if (rec) openPostDialog(ui, ui.getState(), { editRecord: rec });
    });
  });

  root.querySelectorAll("[data-barter-open-trade]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const rec = ui.getState().projection?.entities?.["barter.listing"]?.[btn.dataset.barterOpenTrade];
      if (rec) openTradeDialog(ui, ui.getState(), rec, activeHhId);
    });
  });
}

function positionMobileMorePopoverFallback(triggerEl, popoverEl) {
  if (CSS.supports("position-area: block-end")) return;
  const tr = triggerEl.getBoundingClientRect();
  const pr = popoverEl.getBoundingClientRect();
  const margin = 8;
  const left = Math.max(margin, Math.min(window.innerWidth - pr.width - margin, tr.right - pr.width));
  const top = tr.bottom + 6 + pr.height <= window.innerHeight - margin ? tr.bottom + 6 : Math.max(margin, tr.top - 6 - pr.height);
  popoverEl.style.left = `${left}px`;
  popoverEl.style.top = `${top}px`;
}

export function registerBarterUI() {
  const ui = getUI();
  if (!ui) return;

  ui.injectStyle?.("barter", BARTER_CSS);
  ui.registerAppSurface?.("barter", { canvasMode: "wide", accent: "#0d9488", accentDark: "#2dd4bf" });

  ui.registerEntityUpdateSpec?.("barter.listing", {
    intentId: "barter.updateListing",
    idField: "listingId",
  });

  ui.registerRecordActions?.("barter.listing", "barter-listing-actions", (rec, state) => {
    const out = [];
    const status = String(rec.data?.status || "available");
    if (status === "available" && state?.schema?.intents?.["barter.proposeSwap"]) {
      out.push({
        label: "⇄ Match Swap",
        intentId: "barter.proposeSwap",
        prefill: buildSwapPrefillForListing(ui, state, rec, uiState.activeHouseholdId),
        primary: true,
      });
    }
    if (state?.schema?.intents?.["barter.updateListing"]) {
      out.push({
        label: "Edit Listing",
        intentId: "barter.updateListing",
        prefill: buildListingEditPrefill(rec),
      });
    }
    return out;
  });

  ui.registerRecordActions?.("barter.swap", "barter-swap-actions", (rec, state) => {
    if (String(rec.data?.status || "proposed") !== "proposed") return [];
    if (!state?.schema?.intents?.["barter.settleSwap"]) return [];
    return [
      {
        label: "Settle Swap",
        intentId: "barter.settleSwap",
        prefill: { swapId: rec.id, effectiveDate: ui.todayIso() },
        primary: true,
      },
    ];
  });

  ui.registerInspectorRenderer?.("barter.swap", (rec) => renderSwapFlowHtml(ui, rec, false));

  // Live Home Canvas Widget: Barter Ticker
  ui.registerCanvasWidget?.("barter-ticker", {
    title: "Neighborhood Barter",
    accent: "#0d9488",
    span: "normal",
    order: 38,
    focusView: "entity:barter.listing",
    appliesTo: (st) => Boolean(st?.schema?.entities?.["barter.listing"]),
    render(state) {
      const esc = ui.escapeHtml;
      const today = ui.todayIso();
      const proposedSwaps = Object.values(state.projection?.entities?.["barter.swap"] || {}).filter(
        (s) => s.data?.status === "proposed",
      );
      const listings = Object.values(state.projection?.entities?.["barter.listing"] || {})
        .filter((l) => String(l.data?.status || "available") === "available")
        .slice(0, 3);
      return `<div style="display:flex;flex-direction:column;gap:0.45rem">
        ${proposedSwaps
          .slice(0, 2)
          .map((sw) => {
            const fromA = ui.resolveRefAlias("family.household", String(sw.data?.fromHouseholdId || ""));
            const toA = ui.resolveRefAlias("family.household", String(sw.data?.toHouseholdId || ""));
            const payload = esc(
              JSON.stringify({ swapId: sw.id, outcome: "completed", markListingFulfilled: "keep-open", effectiveDate: today }),
            );
            return `<div class="barter-swap-card" style="padding:0.55rem 0.72rem;box-shadow:none">
              <div class="row-actions-cell" style="justify-content:space-between">
                <span style="font-size:0.8rem"><strong>${esc(fromA)} ⇄ ${esc(toA)}</strong> <span class="mono">(${ui.formatNumber(sw.data?.creditTransfer || 0)} cr)</span></span>
                ${state.schema?.intents?.["barter.settleSwap"] ? `<button type="button" class="btn btn-primary btn-sm" data-direct-intent="barter.settleSwap" data-direct-payload="${payload}" data-direct-toast="Settled swap">✓ Done</button>` : ""}
              </div>
            </div>`;
          })
          .join("")}
        ${listings
          .map((rec) => {
            const isWant = rec.data?.listingType === "want";
            const cat = getCategoryMeta(rec.data?.category);
            return `<div class="row-actions-cell" style="justify-content:space-between;padding:0.38rem 0.58rem;border:1px solid var(--border);border-radius:10px;background:var(--bg)">
              <div class="row-actions-cell">
                <span aria-hidden="true">${cat.icon}</span>
                <button type="button" class="record-title-btn" data-inspect-entity="barter.listing" data-inspect-record="${esc(rec.id)}">${esc(humanizeAlias(rec.data?.alias))}</button>
              </div>
              <span class="barter-price${isWant ? " is-want" : ""}">${ui.formatNumber(rec.data?.creditValue || 0)} cr</span>
            </div>`;
          })
          .join("")}
        ${proposedSwaps.length === 0 && listings.length === 0 ? `<p class="page-desc" style="margin:0">Post offers or wants to open neighborhood mutual credit.</p>` : ""}
      </div>`;
    },
  });

  // Standalone Entity Slot (when mounted inside Social/Family/Minimal)
  ui.registerSlot("barter-board", {
    label: "Barter Board",
    appliesTo: (def) => def.id === "barter.listing",
    render(entityId, ctx) {
      const state = ui.getState();
      const households = Object.values(state.projection?.entities?.["family.household"] || {});
      const activeHhId = uiState.activeHouseholdId || households[0]?.id || "";
      return renderBrowseAreaHtml(ui, state, entityId, activeHhId, {
        includeShellSwapJump: false,
        slotSwitcherHtml: ctx.slotSwitcherHtml || "",
      });
    },
    mount(root) {
      const state = ui.getState();
      const households = Object.values(state.projection?.entities?.["family.household"] || {});
      const activeHhId = uiState.activeHouseholdId || households[0]?.id || "";
      wireBrowseHandlers(root, ui, state, activeHhId, "board-search-input");
    },
  });

  ui.registerViewOverride?.("barter.listing", "barter-board");

  ui.registerInboxProvider("barter", (state, push) => {
    const registers = state.projection?.registers || {};
    const entities = state.projection?.entities || {};
    const intents = state.schema?.intents || {};

    for (const row of registers["barter.tradeLedger"] || []) {
      const v = row.values || {};
      if (v.standing === "Over Limit") {
        const hhId = String(v.householdId || row.groupKey || "");
        const hhAlias = String(v.householdAlias || hhId || "household");
        push({
          id: `barter:limit:${row.groupKey}`,
          key: `barter:limit:${row.groupKey}:${v.netCredits ?? 0}`,
          priority: "urgent",
          score: 91,
          entityId: "family.household",
          recordId: hhId,
          entityLabel: "Barter",
          title: `Credit limit exceeded: ${hhAlias}`,
          reason: `Net balance ${ui.formatNumber(v.netCredits)} exceeds ±${ui.formatNumber(v.creditLimit)} cr.`,
          meta: "Balances",
          primaryAction: intents["barter.proposeSwap"]
            ? { label: "Propose Swap", intentId: "barter.proposeSwap", prefill: { fromHouseholdId: hhId, swapCode: nextSwapCode(state) } }
            : { label: "Open Barter", nav: "entity:barter.listing" },
          secondaryNav: "entity:barter.listing",
        });
      }
    }

    for (const swap of Object.values(entities["barter.swap"] || {})) {
      if (swap.data?.status === "proposed") {
        const code = String(swap.data.swapCode || swap.id);
        const fromAlias = ui.resolveRefAlias("family.household", String(swap.data.fromHouseholdId || ""));
        const toAlias = ui.resolveRefAlias("family.household", String(swap.data.toHouseholdId || ""));
        push({
          id: `swap:proposed:${swap.id}`,
          key: `swap:proposed:${swap.id}:proposed`,
          priority: "todo",
          score: 80,
          entityId: "barter.swap",
          recordId: swap.id,
          entityLabel: "Barter",
          title: `Settle swap ${code}`,
          reason: `${fromAlias} ⇄ ${toAlias}: ${swap.data.offeredSummary || "trade offer"} (${ui.formatNumber(swap.data.creditTransfer || 0)} cr).`,
          meta: swap.data.effectiveDate || swap.createdAt?.slice(0, 10) || "",
          primaryAction: intents["barter.settleSwap"]
            ? { label: "Complete Swap", intentId: "barter.settleSwap", prefill: { swapId: swap.id } }
            : { label: "Open Barter", nav: "entity:barter.listing" },
          secondaryNav: "entity:barter.listing",
        });
      }
    }
  });

  // Whole-UI Left-Rail Neighborhood Barter Market Shell
  ui.registerShell?.("barter", {
    appId: "barter",
    label: "Barter Market",
    tagline: "Neighborhood storefront, easy swaps & zero-sum mutual credits",
    priority: 89,
    accent: "#0d9488",
    accentDark: "#2dd4bf",
    claimedEntities: ["barter.listing", "barter.swap"],
    appliesTo: (st) => Boolean(st?.schema?.entities?.["barter.listing"]),
    render(state, ctx) {
      const esc = ui.escapeHtml;
      const households = Object.values(state.projection?.entities?.["family.household"] || {});
      const availableCount = Object.values(state.projection?.entities?.["barter.listing"] || {}).filter(
        (r) => String(r.data?.status || "available") === "available",
      ).length;
      const allSwaps = Object.values(state.projection?.entities?.["barter.swap"] || {}).sort((a, b) =>
        String(b.createdAt || "").localeCompare(String(a.createdAt || "")),
      );
      const openSwaps = allSwaps.filter((s) => s.data?.status === "proposed");
      const settledSwaps = allSwaps.filter((s) => s.data?.status !== "proposed");
      const tradeRows = state.projection?.registers?.["barter.tradeLedger"] || [];

      const focusHhId = ui.getFocus?.()?.householdId || "";
      const activeHh =
        households.find((h) => h.id === uiState.activeHouseholdId) ||
        (focusHhId ? households.find((h) => h.id === focusHhId) : null) ||
        households[0] ||
        null;
      if (activeHh) uiState.activeHouseholdId = activeHh.id;
      const activeBal = activeHh ? getHouseholdBalance(state, activeHh.id) : { net: 0, limit: 100 };

      let activeTab = ctx.tab || "home";
      let mountView = "";
      if (ctx.requestedView) {
        if (ctx.requestedView === "entity:barter.listing") activeTab = "home";
        else if (ctx.requestedView === "entity:barter.swap") activeTab = "swaps";
        else if (ctx.requestedView === "registers") activeTab = "wallet";
        else {
          mountView = ctx.requestedView;
          activeTab = `ext:${ctx.requestedView}`;
        }
      } else if (!["home", "swaps", "wallet"].includes(activeTab)) {
        activeTab = "home";
      }

      const primaryNav = [
        { id: "home", label: "Browse", icon: ICONS.browse, badge: availableCount, warn: false },
        { id: "swaps", label: "Swaps", icon: ICONS.swaps, badge: openSwaps.length, warn: openSwaps.length > 0 },
        { id: "wallet", label: "Balances", icon: ICONS.wallet, badge: 0, warn: false },
      ];

      let mainHtml = "";
      if (mountView) {
        mainHtml = `<div id="barter-shell-stage" class="shell-stage-container"></div>`;
      } else if (activeTab === "swaps") {
        const sf = uiState.swapFilter || "open";
        const shownSwaps = sf === "open" ? openSwaps : sf === "history" ? settledSwaps : allSwaps;
        mainHtml = `
          <div class="surface-bar">
            <div class="surface-title-inline">
              <h1>Swaps</h1>
              <span class="badge ${openSwaps.length > 0 ? "badge-warn" : "badge-ok"}">${openSwaps.length} waiting</span>
            </div>
            <div class="row-actions-cell" style="flex-wrap:wrap">
              <div class="barter-seg" role="group" aria-label="Filter swaps">
                <button type="button" data-barter-swap-filter="open" aria-pressed="${sf === "open"}">Waiting (${openSwaps.length})</button>
                <button type="button" data-barter-swap-filter="history" aria-pressed="${sf === "history"}">History (${settledSwaps.length})</button>
                <button type="button" data-barter-swap-filter="all" aria-pressed="${sf === "all"}">All (${allSwaps.length})</button>
              </div>
              ${
                state.schema?.intents?.["barter.proposeSwap"]
                  ? `<button type="button" class="btn btn-primary btn-sm" data-intent="barter.proposeSwap" data-prefill="${esc(JSON.stringify({ swapCode: nextSwapCode(state), ...(activeHh ? { fromHouseholdId: activeHh.id } : {}), effectiveDate: ui.todayIso() }))}">+ Propose Trade</button>`
                  : ""
              }
            </div>
          </div>
          ${
            shownSwaps.length === 0
              ? ui.renderEmptyState({
                  icon: "⇄",
                  title: sf === "open" ? "No swaps waiting right now" : "No swaps recorded yet",
                  desc: "Tap Trade on any listing in Browse to propose a swap.",
                  actionHtml: `<button type="button" class="btn btn-primary btn-sm" data-shell-tab="home">Browse Listings</button>`,
                })
              : `<div class="barter-swap-grid">${shownSwaps.map((sw) => renderSwapFlowHtml(ui, sw, true)).join("")}</div>`
          }`;
      } else if (activeTab === "wallet") {
        const netSum = Math.round(tradeRows.reduce((s, r) => s + Number(r.values?.netCredits || 0), 0) * 100) / 100;
        const completedCount = tradeRows.reduce((s, r) => s + Number(r.values?.completedSwaps || 0), 0) / 2;
        const canProposeSwap = Boolean(state.schema?.intents?.["barter.proposeSwap"]);
        mainHtml = `
          <div class="surface-bar">
            <div class="surface-title-inline">
              <h1>Mutual Credit Balances</h1>
              <span class="badge">${tradeRows.length} households</span>
            </div>
            <div class="row-actions-cell">
              <button type="button" class="btn btn-secondary btn-sm" data-switch-shell="treasury" data-switch-tab="reg:barter.tradeLedger">↗ Ledgers</button>
              ${
                canProposeSwap
                  ? `<button type="button" class="btn btn-primary btn-sm" data-intent="barter.proposeSwap" data-prefill="${esc(JSON.stringify({ swapCode: nextSwapCode(state), ...(activeHh ? { fromHouseholdId: activeHh.id } : {}), effectiveDate: ui.todayIso() }))}">+ Propose Trade</button>`
                  : ""
              }
            </div>
          </div>
          <div class="barter-kpi-strip">
            <div class="barter-kpi">
              <span class="barter-kpi-label">Community Balance</span>
              <span class="barter-kpi-val mono" style="color:${netSum === 0 ? "var(--barter-accent)" : "var(--barter-danger)"}">${netSum === 0 ? "0 cr ✓" : `${netSum} cr`}</span>
            </div>
            <div class="barter-kpi">
              <span class="barter-kpi-label">Completed Swaps</span>
              <span class="barter-kpi-val">${ui.formatNumber(completedCount)}</span>
            </div>
            <div class="barter-kpi">
              <span class="barter-kpi-label">Active Households</span>
              <span class="barter-kpi-val">${tradeRows.length}</span>
            </div>
          </div>
          ${
            tradeRows.length === 0
              ? ui.renderEmptyState({
                  icon: "⚖",
                  title: "No settled swaps yet",
                  desc: "Complete your first swap to see balanced household credit meters.",
                })
              : `<div class="barter-swap-grid">${tradeRows.map((r) => renderBalanceCardHtml(ui, r, canProposeSwap)).join("")}</div>`
          }`;
      } else {
        mainHtml = renderBrowseAreaHtml(ui, state, "barter.listing", activeHh?.id || "", {
          includeShellSwapJump: true,
        });
      }

      const activeAlias = activeHh ? String(activeHh.data?.alias || activeHh.id) : "";
      const mobileBottomTabs = [
        { id: "home", label: "Browse", icon: ICONS.browse },
        { id: "swaps", label: openSwaps.length > 0 ? `Swaps (${openSwaps.length})` : "Swaps", icon: ICONS.swaps },
        { id: "wallet", label: "Balances", icon: ICONS.wallet },
      ];

      return `
        <div class="barter-shell has-bottom-nav" data-barter-mount="${esc(mountView)}">
          <aside class="barter-rail-left">
            <div class="barter-rail-top">
              <nav class="barter-nav-list" aria-label="Barter navigation">
                ${primaryNav
                  .map(
                    (item) => `<button type="button" class="barter-nav-item" data-shell-tab="${esc(item.id)}"${activeTab === item.id ? ' aria-current="page"' : ""}>
                      <span class="barter-nav-label">${item.icon}<span>${esc(item.label)}</span></span>
                      ${item.badge > 0 ? `<span class="badge ${item.warn ? "badge-warn" : ""}">${item.badge}</span>` : ""}
                    </button>`,
                  )
                  .join("")}
              </nav>

              ${
                households.length > 0 && state.schema?.intents?.["barter.createListing"]
                  ? `<button type="button" class="barter-post-cta" data-barter-open-post="offer">+ Post Offer or Want</button>`
                  : state.schema?.intents?.["family.createHousehold"]
                    ? `<button type="button" class="barter-post-cta" data-intent="family.createHousehold">+ Add Household</button>`
                    : ""
              }
            </div>

            ${
              activeHh
                ? `<div class="barter-wallet-card">
                    <div class="barter-wallet-head">
                      <div class="barter-wallet-who">
                        <span class="barter-avatar is-sm" aria-hidden="true">${esc(householdInitials(activeAlias))}</span>
                        <span class="mono" style="font-size:0.8rem;font-weight:720;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(activeAlias)}</span>
                      </div>
                      <span class="badge ${activeBal.net >= 0 ? "badge-ok" : "badge-warn"} mono">${activeBal.net >= 0 ? "+" : ""}${ui.formatNumber(activeBal.net)} cr</span>
                    </div>
                    ${
                      households.length > 1
                        ? `<select id="barter-active-hh" class="barter-wallet-switch mono" aria-label="Switch trading household">
                            ${households.map((h) => `<option value="${esc(h.id)}" ${h.id === activeHh.id ? "selected" : ""}>Trading as ${esc(h.data?.alias || h.id)}</option>`).join("")}
                          </select>`
                        : ""
                    }
                  </div>`
                : ""
            }
          </aside>

          <div style="min-inline-size:0;display:flex;flex-direction:column">
            <div class="barter-mobile-bar">
              <div class="barter-mobile-left">
                ${
                  households.length > 0
                    ? `<select id="barter-mobile-hh" class="mono" aria-label="Trading household">
                        ${households.map((h) => `<option value="${esc(h.id)}" ${h.id === activeHh?.id ? "selected" : ""}>${esc(h.data?.alias || h.id)}</option>`).join("")}
                      </select>
                      <span class="badge ${activeBal.net >= 0 ? "badge-ok" : "badge-warn"} mono">${activeBal.net >= 0 ? "+" : ""}${ui.formatNumber(activeBal.net)} cr</span>`
                    : `<span style="font-weight:720;font-size:0.88rem">Barter Market</span>`
                }
              </div>
              <div class="barter-mobile-right">
                ${
                  households.length > 0 && state.schema?.intents?.["barter.createListing"]
                    ? `<button type="button" class="btn btn-primary btn-sm" data-barter-open-post="offer">+ Post</button>`
                    : ""
                }
              </div>
            </div>

            <div class="barter-main">
              ${mainHtml}
            </div>
          </div>

          <nav class="shell-bottom-nav" aria-label="Barter mobile navigation">
            ${mobileBottomTabs
              .map(
                (t) => `<button type="button" data-shell-tab="${esc(t.id)}"${activeTab === t.id ? ' aria-current="page"' : ""}>
                  <span class="barter-bottom-svg">${t.icon}</span>
                  <span>${esc(t.label)}</span>
                </button>`,
              )
              .join("")}
          </nav>
        </div>`;
    },
    mount(root, state) {
      const switchHh = (nextId) => {
        uiState.activeHouseholdId = nextId;
        ui.setFocus?.({ householdId: nextId, entityId: "family.household", recordId: nextId });
        ui.renderView();
      };
      root.querySelector("#barter-active-hh")?.addEventListener("change", (e) => switchHh(e.target.value));
      root.querySelector("#barter-mobile-hh")?.addEventListener("change", (e) => switchHh(e.target.value));

      // Post button in left rail & mobile bar (browse empty-state CTA is wired by wireBrowseHandlers)
      root
        .querySelectorAll(".barter-rail-left [data-barter-open-post], .barter-mobile-bar [data-barter-open-post]")
        .forEach((btn) => {
          btn.addEventListener("click", () => {
            openPostDialog(ui, ui.getState(), {
              listingType: btn.dataset.barterOpenPost || "offer",
              householdId: uiState.activeHouseholdId,
            });
          });
        });

      const moreBtn = root.querySelector("#barter-mobile-more-btn");
      const morePop = root.querySelector("#barter-mobile-more-popover");
      if (moreBtn && morePop) {
        morePop.addEventListener("toggle", (e) => {
          const isOpen = e.newState === "open";
          moreBtn.setAttribute("aria-expanded", String(isOpen));
          if (isOpen) positionMobileMorePopoverFallback(moreBtn, morePop);
        });
        morePop.querySelectorAll("button").forEach((b) => {
          b.addEventListener("click", () => {
            if (typeof morePop.hidePopover === "function" && morePop.matches(":popover-open")) {
              morePop.hidePopover();
            }
          });
        });
      }

      const mv = root.querySelector("[data-barter-mount]")?.dataset?.barterMount || "";
      if (mv) {
        ui.mountSurface?.(root.querySelector("#barter-shell-stage"), mv);
        return;
      }

      root.querySelectorAll("[data-barter-swap-filter]").forEach((btn) => {
        btn.addEventListener("click", () => {
          uiState.swapFilter = btn.dataset.barterSwapFilter || "open";
          ui.renderView();
        });
      });

      wireBrowseHandlers(root, ui, state, uiState.activeHouseholdId, "barter-shell-search");
    },
  });
}

export function mountUi(scope, scopedUi) {
  if (scope?.signal?.aborted || !scopedUi) return;
  _scopedUi = scopedUi;
  scope?.trackDisposer?.(() => {
    if (_scopedUi === scopedUi) _scopedUi = null;
  });
  registerBarterUI(scope);
}

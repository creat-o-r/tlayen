// Layer 7 App UI Module: Sovereign Heatmaps, Session Replays & UX Voice Feedback (`insights`)
// 100% self-contained opt-in App UI:
// - Uses generic Layer-6 App Streams & Binary Blobs via `ui.getAppStorageClient("insights")`
// - Uses generic Layer-7 Host Hooks (`registerLifecycleHook`, `registerTopbarWidget`, `registerSiteAction`, `registerStageSlot`)
// - Dispatches real Layer-5 Intents (`insights.updatePolicy`, `insights.logFinding`)
// - Zero telemetry runs unless `insights` is installed in the active Space!
// - Zero brand leaks, zero Core Boundary forbidden terms.

const DEFAULT_POLICY = Object.freeze({
  enabled: true,
  recordSite: true,
  recordWorkspace: true,
  captureDom: true,
  captureHeatmap: true,
  allowUxFeedbackAudio: true,
  maskAllInputs: true,
  maxSessions: 60,
});

const OPT_OUT_KEY = "sc_insights_opt_out_v1";
const INTERACTIVE_TAGS = new Set(["A", "BUTTON", "INPUT", "SELECT", "TEXTAREA", "LABEL", "SUMMARY", "OPTION", "VIDEO", "AUDIO"]);
const BLOCKED_TAGS = new Set(["script", "noscript", "iframe", "object", "embed", "applet", "base", "meta"]);
const BLOCKED_ATTRS = new Set(["srcdoc", "formaction", "nonce", "integrity", "autofocus"]);
const SECRET_RE = /(?:scgrant_[A-Za-z0-9_-]{8,}|sc_[A-Za-z0-9_-]{8,}|Bearer\s+[A-Za-z0-9._-]{8,}|token=[A-Za-z0-9._-]{8,})/gi;

const INSIGHTS_CSS = `
/* ---------- Insights & UX Feedback Studio (App-Owned CSS) ---------- */
.sc-ins-shell-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.65rem;
  margin-block-end: 0.9rem;
}
.sc-ins-kpi-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(145px, 100%), 1fr));
  gap: 0.65rem;
  margin-block-end: 0.95rem;
}
.sc-ins-kpi {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 0.72rem 0.88rem;
  display: flex;
  flex-direction: column;
  gap: 0.16rem;
}
.sc-ins-kpi-label {
  font-size: 0.72rem;
  color: var(--muted);
  text-transform: uppercase;
  letter-spacing: 0.04em;
  font-weight: 600;
}
.sc-ins-kpi-val {
  font-size: 1.32rem;
  font-weight: 750;
  line-height: 1.15;
  font-variant-numeric: tabular-nums;
}
.sc-ins-kpi-sub {
  font-size: 0.72rem;
  color: var(--muted);
}

.sc-ins-split {
  display: grid;
  grid-template-columns: minmax(min(270px, 100%), 325px) minmax(0, 1fr);
  gap: 0.95rem;
  align-items: start;
}
@media (max-width: 940px) {
  .sc-ins-split {
    grid-template-columns: minmax(0, 1fr);
  }
}

.sc-ins-list-pane {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 14px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}
.sc-ins-list-head {
  padding: 0.7rem 0.85rem;
  border-block-end: 1px solid var(--border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  flex-wrap: wrap;
}
.sc-ins-list-scroll {
  max-block-size: 620px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
}
.sc-ins-sess-row {
  appearance: none;
  border: none;
  border-block-end: 1px solid var(--border);
  background: transparent;
  color: var(--text);
  text-align: start;
  padding: 0.68rem 0.85rem;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  inline-size: 100%;
  transition: background 120ms ease;
}
.sc-ins-sess-row:hover {
  background: var(--surface-alt);
}
.sc-ins-sess-row.is-active {
  background: color-mix(in srgb, var(--accent) 11%, var(--surface));
  box-shadow: inset 3px 0 0 var(--accent);
}
.sc-ins-sess-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.4rem;
  font-size: 0.82rem;
}
.sc-ins-sess-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 0.32rem 0.5rem;
  font-size: 0.73rem;
  color: var(--muted);
}

.sc-ins-stage-card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 14px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}
.sc-ins-stage-head {
  padding: 0.72rem 0.95rem;
  border-block-end: 1px solid var(--border);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.55rem;
}
.sc-ins-viewport-wrap {
  position: relative;
  background: #0b1120;
  inline-size: 100%;
  block-size: 510px;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
}
.sc-ins-stage-scaler {
  position: relative;
  transform-origin: top left;
  background: var(--bg);
  box-shadow: 0 18px 46px rgba(0, 0, 0, 0.45);
  border-radius: 6px;
  overflow: hidden;
}
.sc-ins-replay-frame {
  border: 0;
  display: block;
  background: #ffffff;
  pointer-events: none;
}
.sc-ins-cursor-dot {
  position: absolute;
  inline-size: 16px;
  block-size: 16px;
  border-radius: 999px;
  background: #ef4444;
  border: 2.5px solid #ffffff;
  box-shadow: 0 2px 10px rgba(239, 68, 68, 0.7);
  transform: translate(-50%, -50%);
  pointer-events: none;
  z-index: 8;
  transition: left 55ms linear, top 55ms linear;
}
.sc-ins-click-ripple {
  position: absolute;
  inline-size: 28px;
  block-size: 28px;
  border-radius: 999px;
  border: 3px solid #f97316;
  background: rgba(249, 115, 22, 0.25);
  transform: translate(-50%, -50%) scale(0.4);
  pointer-events: none;
  z-index: 9;
  animation: scInsRipple 580ms ease-out forwards;
}
.sc-ins-click-ripple.is-rage {
  border-color: #ef4444;
  background: rgba(239, 68, 68, 0.35);
}
.sc-ins-click-ripple.is-dead {
  border-color: #eab308;
  background: rgba(234, 179, 8, 0.3);
}
@keyframes scInsRipple {
  to {
    transform: translate(-50%, -50%) scale(1.9);
    opacity: 0;
  }
}

.sc-ins-controls {
  padding: 0.75rem 0.95rem;
  border-block-start: 1px solid var(--border);
  background: var(--surface-alt);
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
}
.sc-ins-controls-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.55rem;
}
.sc-ins-timeline-wrap {
  position: relative;
  flex: 1 1 240px;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}
.sc-ins-markers-bar {
  position: relative;
  block-size: 8px;
  inline-size: 100%;
  pointer-events: none;
}
.sc-ins-marker-pip {
  position: absolute;
  inset-block-start: 0;
  inline-size: 5px;
  block-size: 8px;
  border-radius: 2px;
  transform: translateX(-50%);
}
.sc-ins-marker-pip.is-click { background: #3b82f6; }
.sc-ins-marker-pip.is-rage { background: #ef4444; }
.sc-ins-marker-pip.is-dead { background: #f59e0b; }
.sc-ins-marker-pip.is-nav { background: #10b981; }
.sc-ins-marker-pip.is-note { background: #a855f7; inline-size: 7px; }

/* Accessible Range Slider (Modern Web Guidance: separate WebKit/Firefox pseudo-elements + fallback) */
.sc-range-slider {
  --progress: 0%;
  -webkit-appearance: none;
  appearance: none;
  inline-size: 100%;
  block-size: 24px;
  background: transparent;
  cursor: pointer;
  margin: 0;
}
.sc-range-slider::-webkit-slider-runnable-track {
  block-size: 6px;
  border-radius: 999px;
  background: linear-gradient(
    to right,
    var(--accent) 0%,
    var(--accent) var(--progress),
    color-mix(in srgb, var(--border) 85%, transparent) var(--progress),
    color-mix(in srgb, var(--border) 85%, transparent) 100%
  );
}
.sc-range-slider::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  inline-size: 16px;
  block-size: 16px;
  border-radius: 999px;
  background: var(--accent);
  border: 2px solid var(--surface);
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.35);
  margin-block-start: -5px;
}
.sc-range-slider::-moz-range-track {
  block-size: 6px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--border) 85%, transparent);
}
.sc-range-slider::-moz-range-progress {
  block-size: 6px;
  border-radius: 999px;
  background: var(--accent);
}
.sc-range-slider::-moz-range-thumb {
  inline-size: 16px;
  block-size: 16px;
  border-radius: 999px;
  background: var(--accent);
  border: 2px solid var(--surface);
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.35);
}
@supports not (opacity: progress(1, 0, 100)) {
  .sc-range-slider::-webkit-slider-runnable-track {
    background: linear-gradient(
      to right,
      var(--accent) 0%,
      var(--accent) var(--progress),
      color-mix(in srgb, var(--border) 85%, transparent) var(--progress)
    );
  }
}

.sc-ins-audio-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.65rem;
  padding: 0.65rem 0.95rem;
  background: color-mix(in srgb, #ec4899 9%, var(--surface));
  border-block-start: 1px solid color-mix(in srgb, #ec4899 28%, var(--border));
}
.sc-ins-audio-bar audio {
  flex: 1 1 220px;
  block-size: 34px;
  min-inline-size: 180px;
}
.sc-ins-notes-strip {
  padding: 0.65rem 0.95rem;
  border-block-start: 1px solid var(--border);
  background: var(--surface);
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}
.sc-ins-note-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.45rem;
  padding: 0.4rem 0.6rem;
  border-radius: 9px;
  border: 1px solid color-mix(in srgb, #a855f7 30%, var(--border));
  background: color-mix(in srgb, #a855f7 8%, var(--surface));
  font-size: 0.78rem;
}

.sc-ins-hm-stage {
  position: relative;
  inline-size: 100%;
  block-size: 560px;
  overflow: auto;
  background: #0b1120;
  display: flex;
  justify-content: center;
  align-items: flex-start;
  padding: 0.75rem;
}
.sc-ins-hm-canvas {
  position: absolute;
  inset: 0;
  inline-size: 100%;
  block-size: 100%;
  pointer-events: none;
  z-index: 6;
}
.sc-ins-funnel-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(280px, 100%), 1fr));
  gap: 0.9rem;
  margin-block-start: 0.9rem;
}
.sc-ins-scroll-band {
  display: grid;
  grid-template-columns: 44px 1fr 48px;
  align-items: center;
  gap: 0.55rem;
  font-size: 0.78rem;
  margin-block-end: 0.4rem;
}
.sc-ins-scroll-track {
  block-size: 10px;
  border-radius: 999px;
  background: var(--surface-alt);
  overflow: hidden;
  border: 1px solid var(--border);
}
.sc-ins-scroll-fill {
  block-size: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #3b82f6, #10b981);
}

/* Live In-Page Heatmap Overlay */
.sc-ins-live-canvas {
  position: fixed;
  inset: 0;
  inline-size: 100dvw;
  block-size: 100dvh;
  pointer-events: none;
  z-index: 9990;
}
.sc-ins-live-hud {
  position: fixed;
  inset-block-end: max(1rem, env(safe-area-inset-bottom, 0px));
  inset-inline-start: 50%;
  transform: translateX(-50%);
  z-index: 9995;
  background: color-mix(in srgb, var(--surface) 95%, transparent);
  backdrop-filter: blur(14px);
  border: 1px solid var(--border);
  border-radius: 999px;
  padding: 0.45rem 0.85rem;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.28);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.45rem;
  max-inline-size: calc(100dvw - 1.5rem);
  font-size: 0.8rem;
}

/* Floating UX Feedback Mode HUD (Voice + Session Sync) */
.sc-uxfb-root {
  position: fixed;
  inset-block-end: max(1rem, env(safe-area-inset-bottom, 0px));
  inset-inline-end: max(1rem, env(safe-area-inset-right, 0px));
  z-index: 9996;
  inline-size: min(355px, calc(100dvw - 1.5rem));
  background: color-mix(in srgb, var(--surface) 96%, transparent);
  backdrop-filter: blur(16px);
  color: var(--text);
  border: 1px solid var(--border);
  border-radius: 16px;
  box-shadow: 0 18px 48px rgba(0, 0, 0, 0.34);
  overflow: hidden;
  font-size: 0.82rem;
}
.sc-uxfb-root.is-minimized {
  inline-size: auto;
  border-radius: 999px;
}
.sc-uxfb-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.62rem 0.85rem;
  border-block-end: 1px solid var(--border);
  background: color-mix(in srgb, #ec4899 10%, var(--surface-alt));
}
.sc-uxfb-dot {
  inline-size: 9px;
  block-size: 9px;
  border-radius: 999px;
  background: #64748b;
  display: inline-block;
  flex-shrink: 0;
}
.sc-uxfb-dot.is-live {
  background: #ef4444;
  box-shadow: 0 0 0 4px rgba(239, 68, 68, 0.24);
  animation: scUxfbPulse 1.3s ease-in-out infinite;
}
.sc-uxfb-dot.is-paused {
  background: #f59e0b;
}
@keyframes scUxfbPulse {
  0%, 100% { transform: scale(1); opacity: 1; }
  50% { transform: scale(1.22); opacity: 0.65; }
}
.sc-uxfb-body {
  padding: 0.78rem 0.85rem;
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}
.sc-uxfb-meter {
  display: grid;
  grid-template-columns: repeat(12, 1fr);
  align-items: end;
  gap: 3px;
  block-size: 32px;
  padding: 4px 6px;
  border-radius: 10px;
  background: var(--surface-alt);
  border: 1px solid var(--border);
}
.sc-uxfb-bar {
  background: linear-gradient(180deg, #ec4899, #8b5cf6);
  border-radius: 3px;
  min-block-size: 3px;
  block-size: 14%;
  transition: block-size 75ms ease-out;
}
.sc-uxfb-tag-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem;
}
.sc-uxfb-tag {
  appearance: none;
  border: 1px solid var(--border);
  background: var(--surface-alt);
  color: var(--text);
  border-radius: 999px;
  padding: 0.22rem 0.55rem;
  font-size: 0.72rem;
  font-weight: 600;
  cursor: pointer;
}
.sc-uxfb-tag.is-active {
  background: color-mix(in srgb, #ec4899 16%, var(--surface));
  border-color: #ec4899;
  color: #ec4899;
}
.sc-uxfb-note-form {
  display: flex;
  gap: 0.35rem;
}
.sc-uxfb-note-form input {
  flex: 1 1 auto;
  min-inline-size: 0;
  padding: 0.38rem 0.58rem;
  border-radius: 9px;
  border: 1px solid var(--border);
  background: var(--bg);
  color: var(--text);
  font-size: 0.78rem;
}
.sc-uxfb-pill-list {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  max-block-size: 112px;
  overflow-y: auto;
}
.sc-uxfb-pill {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  font-size: 0.73rem;
  padding: 0.26rem 0.5rem;
  border-radius: 8px;
  background: var(--surface-alt);
  border: 1px solid var(--border);
}
.sc-uxfb-fab {
  position: fixed;
  inset-block-end: max(1rem, env(safe-area-inset-bottom, 0px));
  inset-inline-end: max(1rem, env(safe-area-inset-right, 0px));
  z-index: 9992;
  border-radius: 999px;
  padding: 0.55rem 0.9rem;
  border: 1px solid color-mix(in srgb, #ec4899 45%, var(--border));
  background: color-mix(in srgb, var(--surface) 94%, transparent);
  backdrop-filter: blur(12px);
  color: var(--text);
  font-weight: 650;
  font-size: 0.8rem;
  cursor: pointer;
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.22);
}
.sc-ins-topbar-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  min-block-size: var(--target-size, 24px);
}
.sc-ins-topbar-btn.is-live {
  border-color: #ef4444;
  color: #ef4444;
}
.sc-ins-live-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.28rem;
  font-size: 0.7rem;
  font-weight: 700;
  padding: 0.1rem 0.42rem;
  border-radius: 999px;
  background: color-mix(in srgb, #10b981 16%, var(--surface));
  color: #059669;
  border: 1px solid color-mix(in srgb, #10b981 36%, transparent);
}
.sc-ins-live-dot {
  inline-size: 6px;
  block-size: 6px;
  border-radius: 999px;
  background: #10b981;
  display: inline-block;
}
.sc-ins-hero-card {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.65rem;
  padding: 0.78rem 0.9rem;
  border-radius: 12px;
  border: 1px solid color-mix(in srgb, #ec4899 30%, var(--border));
  background: color-mix(in srgb, #ec4899 7%, var(--surface));
}
.sc-ins-drawer-list {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}
.sc-ins-drawer-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.45rem;
  padding: 0.5rem 0.65rem;
  border-radius: 10px;
  border: 1px solid var(--border);
  background: var(--surface-alt);
  font-size: 0.8rem;
}
.sc-uxfb-prompt-box {
  padding: 0.55rem 0.7rem;
  border-radius: 10px;
  border: 1px solid color-mix(in srgb, #ec4899 35%, var(--border));
  background: color-mix(in srgb, #ec4899 9%, var(--surface-alt));
  font-size: 0.78rem;
  line-height: 1.4;
}
.sc-ins-link-preview {
  padding: 0.5rem 0.65rem;
  border-radius: 9px;
  border: 1px solid var(--border);
  background: var(--surface-alt);
  font-size: 0.76rem;
  word-break: break-all;
}
`;

// ---------- Shared Utilities ----------
function escHtml(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function fmtMs(ms) {
  const sec = Math.max(0, Math.round((Number(ms) || 0) / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function fmtBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

function fmtAgo(iso) {
  const ts = Date.parse(String(iso || ""));
  if (!Number.isFinite(ts)) return "";
  const sec = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (sec < 60) return `${sec}s ago`;
  if (sec < 3600) return `${Math.floor(sec / 60)}m ago`;
  if (sec < 86400) return `${Math.floor(sec / 3600)}h ago`;
  return `${Math.floor(sec / 86400)}d ago`;
}

function makeSessionId() {
  const rand =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID().replace(/-/g, "").slice(0, 14)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  return `rec_${rand}`;
}

function redactSecrets(text) {
  return String(text ?? "").replace(SECRET_RE, "[redacted]");
}

function maskSecretValue(val) {
  const len = Math.max(1, Math.min(18, String(val ?? "").length));
  return "•".repeat(len);
}

function sanitizeAttrValue(attr, val, maskAllInputs) {
  const k = String(attr || "").toLowerCase();
  if (!k || k.startsWith("on") || BLOCKED_ATTRS.has(k)) return null;
  let v = String(val ?? "").slice(0, 1200);
  if (k === "href" || k === "src" || k === "xlink:href" || k === "action") {
    const trimmed = v.trim().toLowerCase();
    if (trimmed.startsWith("javascript:") || trimmed.startsWith("vbscript:") || trimmed.startsWith("data:text/html")) {
      return null;
    }
  }
  if (k === "style") {
    v = v.replace(/expression\s*\([^)]*\)/gi, "").replace(/javascript:/gi, "").replace(/url\(\s*['"]?\s*javascript:/gi, "url(");
  }
  if (k === "value" && maskAllInputs) {
    return maskSecretValue(v);
  }
  return redactSecrets(v);
}

function isOptedOutLocally() {
  try {
    return localStorage.getItem(OPT_OUT_KEY) === "1";
  } catch {
    return false;
  }
}

function setOptedOutLocally(flag) {
  try {
    if (flag) localStorage.setItem(OPT_OUT_KEY, "1");
    else localStorage.removeItem(OPT_OUT_KEY);
  } catch {
    // ignore
  }
}

function getPolicyFromRaw(rec) {
  if (!rec || typeof rec !== "object") return { ...DEFAULT_POLICY };
  return {
    enabled: rec.enabled !== undefined ? Boolean(rec.enabled) : DEFAULT_POLICY.enabled,
    recordSite: rec.recordSite !== undefined ? Boolean(rec.recordSite) : DEFAULT_POLICY.recordSite,
    recordWorkspace: rec.recordWorkspace !== undefined ? Boolean(rec.recordWorkspace) : DEFAULT_POLICY.recordWorkspace,
    captureDom: rec.captureDom !== undefined ? Boolean(rec.captureDom) : DEFAULT_POLICY.captureDom,
    captureHeatmap: rec.captureHeatmap !== undefined ? Boolean(rec.captureHeatmap) : DEFAULT_POLICY.captureHeatmap,
    allowUxFeedbackAudio:
      rec.allowUxFeedbackAudio !== undefined ? Boolean(rec.allowUxFeedbackAudio) : DEFAULT_POLICY.allowUxFeedbackAudio,
    maskAllInputs: rec.maskAllInputs !== undefined ? Boolean(rec.maskAllInputs) : DEFAULT_POLICY.maskAllInputs,
    maxSessions: Math.max(10, Math.min(200, Number(rec.maxSessions ?? DEFAULT_POLICY.maxSessions) || 60)),
  };
}

function getPolicyFromState(st) {
  const rec = st?.projection?.entities?.["insights.policy"]?.["insights.policy:default"]?.data;
  return getPolicyFromRaw(rec);
}

function readUxLinkParams() {
  try {
    const sp = new URLSearchParams(location.search || "");
    const hp = new URLSearchParams((location.hash || "").replace(/^#/, ""));
    const rawFlag = (sp.get("ux") || sp.get("ux_feedback") || hp.get("ux") || hp.get("ux_feedback") || "")
      .trim()
      .toLowerCase();
    const enabled = rawFlag === "1" || rawFlag === "true" || rawFlag === "voice" || rawFlag === "record" || rawFlag === "yes";
    const rawPrompt = sp.get("ux_prompt") || hp.get("ux_prompt") || "";
    const prompt = redactSecrets(String(rawPrompt).trim().slice(0, 220));
    return { enabled, prompt };
  } catch {
    return { enabled: false, prompt: "" };
  }
}

function isPolicySurfaceAllowed(policy, surface) {
  if (!policy?.enabled) return false;
  if (surface === "site" || surface === "tour") return Boolean(policy.recordSite);
  return Boolean(policy.recordWorkspace);
}

function injectStandaloneStyle() {
  if (typeof document === "undefined") return;
  if (document.head.querySelector('style[data-app-style="sc-insights-ui-css"]')) return;
  const el = document.createElement("style");
  el.dataset.appStyle = "sc-insights-ui-css";
  el.textContent = INSIGHTS_CSS;
  document.head.appendChild(el);
}

function buildSelector(el) {
  if (!el || el.nodeType !== 1) return "";
  const tag = String(el.tagName || "div").toLowerCase();
  if (el.id) return `${tag}#${String(el.id).slice(0, 32)}`;
  const cls = typeof el.className === "string"
    ? el.className.trim().split(/\s+/).filter((c) => c && !c.startsWith("is-")).slice(0, 2).join(".")
    : "";
  return `${tag}${cls ? `.${cls}` : ""}`.slice(0, 90);
}

function buildElLabel(el) {
  if (!el || el.nodeType !== 1) return "";
  const raw = el.getAttribute("aria-label") || el.getAttribute("title") || el.textContent || el.getAttribute("placeholder") || "";
  return redactSecrets(String(raw).replace(/\s+/g, " ").trim().slice(0, 64));
}

function isInteractiveNode(el) {
  let cur = el;
  let depth = 0;
  while (cur && cur.nodeType === 1 && depth < 5) {
    if (INTERACTIVE_TAGS.has(cur.tagName)) return true;
    const role = (cur.getAttribute("role") || "").toLowerCase();
    if (role === "button" || role === "link" || role === "tab" || role === "menuitem" || role === "checkbox" || role === "switch") {
      return true;
    }
    if (cur.hasAttribute("data-nav") || cur.hasAttribute("data-intent") || cur.hasAttribute("popovertarget") || cur.hasAttribute("tabindex")) {
      return true;
    }
    cur = cur.parentElement;
    depth += 1;
  }
  return false;
}

function isNoRecordNode(node) {
  let cur = node && node.nodeType === 1 ? node : node?.parentElement;
  while (cur && cur.nodeType === 1) {
    if (cur.hasAttribute("data-sc-no-record") || cur.classList?.contains("sc-no-record")) return true;
    cur = cur.parentElement;
  }
  return false;
}

// ---------- Sanitized DOM Snapshot + Mutation + Heatmap Recorder ----------
function createSessionRecorder(opts) {
  const getStorage = opts.getStorage;
  const getSurface = opts.getSurface;
  const getPageKey = opts.getPageKey;
  const getActorAlias = opts.getActorAlias;
  const getDeviceDid = opts.getDeviceDid || (() => null);
  const getWsSessionId = opts.getWsSessionId || (() => null);
  const getTabId = opts.getTabId || (() => null);
  const getPlatformLabel = opts.getPlatformLabel || (() => "Web");
  const getPolicy = opts.getPolicy;

  let running = false;
  let sessionId = "";
  let startedEpoch = 0;
  let startedIso = "";
  let entryPath = "/";
  let lastPath = "/";
  let maxScrollPct = 0;
  let clickCount = 0;
  let rageClickCount = 0;
  let deadClickCount = 0;
  let eventCount = 0;
  let feedbackNoteCount = 0;
  let hasSnapshot = false;
  let nodeIdSeq = 1;
  let nodeIds = new WeakMap();
  let pendingEvents = [];
  let pendingPoints = [];
  let recentClicks = [];
  let lastMoveTs = 0;
  let lastScrollTs = 0;
  let observer = null;
  let flushTimer = null;
  let flushing = false;
  let listeners = [];

  function getNodeId(node) {
    let id = nodeIds.get(node);
    if (!id) {
      id = nodeIdSeq++;
      nodeIds.set(node, id);
    }
    return id;
  }

  function serializeNode(node, depth, budget, maskAllInputs) {
    if (!node || depth > 22 || budget.count > 1600) return null;
    if (node.nodeType === 3) {
      const parentTag = node.parentElement?.tagName?.toLowerCase() || "";
      if (parentTag === "script" || parentTag === "noscript") return null;
      const raw = String(node.nodeValue ?? "");
      if (!raw.trim() && parentTag !== "style" && parentTag !== "pre") return null;
      budget.count += 1;
      const text =
        parentTag === "textarea" && maskAllInputs
          ? maskSecretValue(raw)
          : parentTag === "style"
            ? raw.slice(0, 12000)
            : redactSecrets(raw.slice(0, 600));
      return { id: getNodeId(node), t: 3, text };
    }
    if (node.nodeType !== 1) return null;
    const el = /** @type {Element} */ (node);
    const tag = String(el.tagName || "").toLowerCase();
    if (!tag || BLOCKED_TAGS.has(tag) || el.hasAttribute("data-sc-no-record") || el.classList?.contains("sc-no-record")) {
      return null;
    }
    if (tag === "link") {
      const rel = (el.getAttribute("rel") || "").toLowerCase();
      if (rel !== "stylesheet") return null;
    }
    budget.count += 1;
    const attrs = {};
    for (const a of Array.from(el.attributes || [])) {
      const clean = sanitizeAttrValue(a.name, a.value, maskAllInputs);
      if (clean !== null) attrs[a.name.toLowerCase()] = clean;
    }
    if ((tag === "input" || tag === "select") && "value" in el) {
      const v = /** @type {HTMLInputElement} */ (el).value;
      if (v) attrs.value = maskAllInputs ? maskSecretValue(v) : redactSecrets(String(v).slice(0, 120));
    }
    const out = { id: getNodeId(el), t: 1, tag };
    if (Object.keys(attrs).length > 0) out.attrs = attrs;
    if (tag === "textarea") {
      const v = /** @type {HTMLTextAreaElement} */ (el).value || el.textContent || "";
      out.text = maskAllInputs ? maskSecretValue(v) : redactSecrets(String(v).slice(0, 400));
      return out;
    }
    const ch = [];
    for (const child of Array.from(el.childNodes || [])) {
      const s = serializeNode(child, depth + 1, budget, maskAllInputs);
      if (s) ch.push(s);
      if (budget.count > 1600) break;
    }
    if (ch.length > 0) out.ch = ch;
    return out;
  }

  function pushEvent(ev) {
    if (!running) return;
    pendingEvents.push(ev);
    eventCount += 1;
    if (pendingEvents.length >= 60) flush(false);
  }

  function captureSnapshot(reason = "init") {
    const policy = getPolicy();
    if (!running || !policy.captureDom) return;
    const pageKey = getPageKey();
    const budget = { count: 0 };
    const root = serializeNode(document.documentElement, 0, budget, policy.maskAllInputs !== false);
    if (!root) return;
    hasSnapshot = true;
    pushEvent({
      t: Math.max(0, Date.now() - startedEpoch),
      k: "snap",
      reason,
      w: window.innerWidth || 1280,
      h: window.innerHeight || 800,
      page: pageKey,
      node: root,
    });
  }

  function computeScrollPct() {
    const docH = Math.max(document.documentElement.scrollHeight || 0, document.body?.scrollHeight || 0, window.innerHeight || 1);
    const pct = Math.min(100, Math.max(0, Math.round(((window.scrollY + window.innerHeight) / docH) * 100)));
    if (pct > maxScrollPct) maxScrollPct = pct;
    return pct;
  }

  async function flush(keepalive = false, extraMeta = null) {
    if (!running && !extraMeta) return;
    if (flushing && !keepalive && !extraMeta) return;
    const storage = getStorage();
    if (!storage || !sessionId) return;
    if (pendingEvents.length === 0 && pendingPoints.length === 0 && !extraMeta) return;

    const eventsBatch = pendingEvents.splice(0, 120);
    const pointsBatch = pendingPoints.splice(0, 120);
    const items = [];
    if (eventsBatch.length > 0) {
      items.push({ kind: "events", payload: eventsBatch });
    }
    for (const pt of pointsBatch) {
      items.push({ kind: "point", payload: pt });
    }

    const nowIso = new Date().toISOString();
    const policy = getPolicy();
    const metaPatch = {
      surface: getSurface(),
      actorAlias: getActorAlias() || "@visitor",
      deviceDid: getDeviceDid(),
      wsSessionId: getWsSessionId(),
      tabId: getTabId(),
      platformLabel: getPlatformLabel(),
      entryPath,
      lastPath,
      viewportW: window.innerWidth || 1280,
      viewportH: window.innerHeight || 800,
      startedAt: startedIso,
      endedAt: nowIso,
      durationMs: Math.max(0, Date.now() - startedEpoch),
      clickCount,
      rageClickCount,
      deadClickCount,
      maxScrollPct,
      eventCount,
      hasSnapshot,
      feedbackNoteCount,
      ...(extraMeta || {}),
    };

    flushing = true;
    try {
      await storage.appendStream(
        "sessions",
        sessionId,
        {
          metaPatch,
          items,
          maxStreams: policy.maxSessions || 60,
        },
        { keepalive },
      );
    } catch {
      // Never disturb host UX if transient network hiccup occurs
    } finally {
      flushing = false;
    }
  }

  function addListener(target, evt, fn, options) {
    target.addEventListener(evt, fn, options);
    listeners.push(() => target.removeEventListener(evt, fn, options));
  }

  function start() {
    if (running) return;
    if (isOptedOutLocally()) return;
    const policy = getPolicy();
    if (!isPolicySurfaceAllowed(policy, getSurface())) return;

    running = true;
    sessionId = makeSessionId();
    startedEpoch = Date.now();
    startedIso = new Date(startedEpoch).toISOString();
    entryPath = getPageKey();
    lastPath = entryPath;
    maxScrollPct = computeScrollPct();
    clickCount = 0;
    rageClickCount = 0;
    deadClickCount = 0;
    eventCount = 0;
    feedbackNoteCount = 0;
    hasSnapshot = false;
    nodeIdSeq = 1;
    nodeIds = new WeakMap();
    pendingEvents = [];
    pendingPoints = [];
    recentClicks = [];

    captureSnapshot("start");

    // Click + Rage + Dead-Click detection
    addListener(
      document,
      "click",
      (e) => {
        if (!running) return;
        const target = /** @type {Element | null} */ (e.target instanceof Element ? e.target : null);
        if (!target || isNoRecordNode(target)) return;
        const now = Date.now();
        const t = Math.max(0, now - startedEpoch);
        const vpW = window.innerWidth || 1280;
        const vpH = window.innerHeight || 800;
        const docH = Math.max(document.documentElement.scrollHeight || 0, vpH);
        const xPct = Math.round((e.clientX / Math.max(1, vpW)) * 10000) / 100;
        const yPx = Math.round(e.clientY + window.scrollY);
        const yPct = Math.round((yPx / Math.max(1, docH)) * 10000) / 100;

        recentClicks = recentClicks.filter((c) => now - c.ts <= 900);
        const nearby = recentClicks.filter((c) => Math.hypot(c.x - e.clientX, c.y - e.clientY) <= 42);
        recentClicks.push({ x: e.clientX, y: e.clientY, ts: now });

        let kind = "click";
        if (nearby.length >= 2) {
          kind = "rage";
          rageClickCount += 1;
        } else if (!isInteractiveNode(target)) {
          kind = "dead";
          deadClickCount += 1;
        }
        clickCount += 1;
        const sel = buildSelector(target);
        const label = buildElLabel(target);
        const pageKey = getPageKey();
        lastPath = pageKey;

        pushEvent({
          t,
          k: "c",
          x: Math.round(e.clientX),
          y: Math.round(e.clientY),
          xPct,
          yPct,
          kind,
          sel,
          label,
        });
        if (getPolicy().captureHeatmap) {
          pendingPoints.push({
            surface: getSurface(),
            pageKey,
            kind,
            xPct,
            yPx,
            yPct,
            vpW,
            vpH,
            selector: sel,
            elLabel: label,
            t,
          });
        }
      },
      true,
    );

    // Throttled pointer movement
    addListener(
      document,
      "pointermove",
      (e) => {
        if (!running) return;
        const now = Date.now();
        if (now - lastMoveTs < 140) return;
        lastMoveTs = now;
        const vpW = window.innerWidth || 1280;
        const vpH = window.innerHeight || 800;
        const docH = Math.max(document.documentElement.scrollHeight || 0, vpH);
        const xPct = Math.round((e.clientX / Math.max(1, vpW)) * 10000) / 100;
        const yPx = Math.round(e.clientY + window.scrollY);
        const yPct = Math.round((yPx / Math.max(1, docH)) * 10000) / 100;
        const t = Math.max(0, now - startedEpoch);
        pushEvent({ t, k: "mv", x: Math.round(e.clientX), y: Math.round(e.clientY) });
        if (getPolicy().captureHeatmap && Math.random() < 0.35) {
          pendingPoints.push({
            surface: getSurface(),
            pageKey: getPageKey(),
            kind: "move",
            xPct,
            yPx,
            yPct,
            vpW,
            vpH,
            selector: "",
            elLabel: "",
            t,
          });
        }
      },
      { passive: true },
    );

    // Throttled scroll tracking
    addListener(
      window,
      "scroll",
      () => {
        if (!running) return;
        const now = Date.now();
        if (now - lastScrollTs < 180) return;
        lastScrollTs = now;
        const pct = computeScrollPct();
        pushEvent({
          t: Math.max(0, now - startedEpoch),
          k: "sc",
          x: Math.round(window.scrollX),
          y: Math.round(window.scrollY),
          pct,
        });
      },
      { passive: true },
    );

    // Resize
    addListener(window, "resize", () => {
      if (!running) return;
      pushEvent({
        t: Math.max(0, Date.now() - startedEpoch),
        k: "rz",
        w: window.innerWidth || 1280,
        h: window.innerHeight || 800,
      });
    });

    // MutationObserver (incremental sanitized DOM mutations)
    if (policy.captureDom && typeof MutationObserver !== "undefined") {
      observer = new MutationObserver((mutations) => {
        if (!running || !getPolicy().captureDom) return;
        const t = Math.max(0, Date.now() - startedEpoch);
        const mask = getPolicy().maskAllInputs !== false;
        let ops = 0;
        for (const m of mutations) {
          if (ops > 35) break;
          if (isNoRecordNode(m.target)) continue;
          if (m.type === "attributes" && m.target instanceof Element && m.attributeName) {
            const clean = sanitizeAttrValue(m.attributeName, m.target.getAttribute(m.attributeName), mask);
            if (clean === null) continue;
            pushEvent({ t, k: "m:attr", id: getNodeId(m.target), attr: m.attributeName.toLowerCase(), val: clean });
            ops += 1;
          } else if (m.type === "characterData") {
            const txt = redactSecrets(String(m.target.nodeValue ?? "").slice(0, 400));
            pushEvent({ t, k: "m:text", id: getNodeId(m.target), text: txt });
            ops += 1;
          } else if (m.type === "childList") {
            const parentId = getNodeId(m.target);
            for (const rem of Array.from(m.removedNodes)) {
              const rid = nodeIds.get(rem);
              if (rid) {
                pushEvent({ t, k: "m:rem", pid: parentId, id: rid });
                ops += 1;
              }
            }
            for (const add of Array.from(m.addedNodes)) {
              if (isNoRecordNode(add)) continue;
              const budget = { count: 0 };
              const ser = serializeNode(add, 0, budget, mask);
              if (ser) {
                pushEvent({ t, k: "m:add", pid: parentId, node: ser });
                ops += 1;
              }
            }
          }
        }
      });
      observer.observe(document.body || document.documentElement, {
        subtree: true,
        childList: true,
        attributes: true,
        characterData: true,
      });
    }

    // Flush on visibility change / unload
    addListener(document, "visibilitychange", () => {
      if (document.visibilityState === "hidden") flush(true);
    });
    addListener(window, "pagehide", () => flush(true));

    flushTimer = setInterval(() => flush(false), 3500);
    setTimeout(() => flush(false), 900);
  }

  function stop() {
    if (!running) return;
    flush(true);
    running = false;
    if (observer) {
      observer.disconnect();
      observer = null;
    }
    if (flushTimer) {
      clearInterval(flushTimer);
      flushTimer = null;
    }
    for (const off of listeners) {
      try { off(); } catch { /* ignore */ }
    }
    listeners = [];
  }

  function onNavigation(nextPageKey) {
    if (!running) return;
    const pk = String(nextPageKey || getPageKey());
    if (pk === lastPath) return;
    lastPath = pk;
    pushEvent({ t: Math.max(0, Date.now() - startedEpoch), k: "nav", page: pk });
    setTimeout(() => {
      if (running) captureSnapshot("nav");
    }, 140);
  }

  function recordMarker(tag, text) {
    if (!running) start();
    if (!running) return null;
    const t = Math.max(0, Date.now() - startedEpoch);
    const cleanTag = ["bug", "confusing", "idea", "love", "note"].includes(tag) ? tag : "note";
    const cleanText = redactSecrets(String(text || "").trim().slice(0, 280));
    if (!cleanText) return null;
    feedbackNoteCount += 1;
    const ev = { t, k: "note", tag: cleanTag, text: cleanText, page: getPageKey() };
    pushEvent(ev);
    flush(false);
    return ev;
  }

  function recordAudioLifecycle(kind, extra = {}) {
    if (!running) return 0;
    const t = Math.max(0, Date.now() - startedEpoch);
    pushEvent({ t, k: kind, ...extra });
    flush(false);
    return t;
  }

  function syncAudioMeta(audioPatch) {
    return flush(false, audioPatch);
  }

  function getInfo() {
    return {
      running,
      sessionId,
      startedEpoch,
      elapsedMs: running ? Math.max(0, Date.now() - startedEpoch) : 0,
      pageKey: lastPath,
    };
  }

  return {
    start,
    stop,
    flush,
    onNavigation,
    recordMarker,
    recordAudioLifecycle,
    syncAudioMeta,
    getInfo,
    ensureStarted() {
      if (!running) start();
      return getInfo();
    },
  };
}

// ---------- Thermal 2D Canvas Heatmap Renderer ----------
function buildThermalPalette() {
  const pal = new Uint8ClampedArray(256 * 4);
  const stops = [
    [0.0, [0, 0, 255, 0]],
    [0.2, [59, 130, 246, 130]],
    [0.45, [16, 185, 129, 180]],
    [0.7, [250, 204, 21, 220]],
    [0.88, [249, 115, 22, 242]],
    [1.0, [239, 68, 68, 255]],
  ];
  for (let i = 0; i < 256; i += 1) {
    const t = i / 255;
    let a = stops[0];
    let b = stops[stops.length - 1];
    for (let s = 0; s < stops.length - 1; s += 1) {
      if (t >= stops[s][0] && t <= stops[s + 1][0]) {
        a = stops[s];
        b = stops[s + 1];
        break;
      }
    }
    const span = Math.max(0.0001, /** @type {number} */ (b[0]) - /** @type {number} */ (a[0]));
    const f = (t - /** @type {number} */ (a[0])) / span;
    const ca = /** @type {number[]} */ (a[1]);
    const cb = /** @type {number[]} */ (b[1]);
    pal[i * 4] = Math.round(ca[0] + (cb[0] - ca[0]) * f);
    pal[i * 4 + 1] = Math.round(ca[1] + (cb[1] - ca[1]) * f);
    pal[i * 4 + 2] = Math.round(ca[2] + (cb[2] - ca[2]) * f);
    pal[i * 4 + 3] = Math.round(ca[3] + (cb[3] - ca[3]) * f);
  }
  return pal;
}

const THERMAL_PALETTE = buildThermalPalette();

function renderThermalCanvas(canvas, points, { width, height, radius = 34, opacity = 0.72, mode = "click", scrollBands = [] }) {
  if (!canvas) return;
  const w = Math.max(100, Math.round(width || canvas.clientWidth || 800));
  const h = Math.max(100, Math.round(height || canvas.clientHeight || 500));
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.clearRect(0, 0, w, h);

  if (mode === "scroll") {
    const bands = scrollBands.length > 0 ? scrollBands : [25, 50, 75, 100].map((d) => ({ depthPct: d, reachPct: 0 }));
    const bandH = h / bands.length;
    bands.forEach((b, idx) => {
      const y = idx * bandH;
      const reach = Math.max(0, Math.min(100, Number(b.reachPct) || 0));
      const hue = Math.round((reach / 100) * 125);
      ctx.fillStyle = `hsla(${hue}, 82%, 48%, ${Math.max(0.18, opacity * 0.55)})`;
      ctx.fillRect(0, y, w, bandH);
      ctx.strokeStyle = "rgba(255,255,255,0.65)";
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(0, y + bandH);
      ctx.lineTo(w, y + bandH);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "rgba(15, 23, 42, 0.84)";
      ctx.fillRect(14, y + 10, 178, 28);
      ctx.fillStyle = "#f8fafc";
      ctx.font = "600 12px system-ui, sans-serif";
      ctx.fillText(`${b.depthPct}% depth · ${reach}% reached`, 24, y + 28);
    });
    return;
  }

  if (!points || points.length === 0) return;
  const off = document.createElement("canvas");
  off.width = w;
  off.height = h;
  const octx = off.getContext("2d");
  if (!octx) return;

  const r = Math.max(12, Math.min(80, Number(radius) || 34));
  const baseAlpha = Math.max(0.14, Math.min(0.65, 3.2 / Math.sqrt(points.length + 4)));
  for (const pt of points) {
    const x = Math.max(0, Math.min(w, ((Number(pt.xPct) || 0) / 100) * w));
    const y = Math.max(0, Math.min(h, Number(pt.yPx) || ((Number(pt.yPct) || 0) / 100) * h));
    const weight = pt.kind === "rage" ? 1.55 : pt.kind === "dead" ? 1.25 : 1;
    const grad = octx.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, `rgba(0,0,0,${Math.min(1, baseAlpha * weight)})`);
    grad.addColorStop(1, "rgba(0,0,0,0)");
    octx.fillStyle = grad;
    octx.beginPath();
    octx.arc(x, y, r, 0, Math.PI * 2);
    octx.fill();
  }

  const img = octx.getImageData(0, 0, w, h);
  const data = img.data;
  const op = Math.max(0.1, Math.min(1, Number(opacity) || 0.72));
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3];
    if (a === 0) continue;
    const idx = a * 4;
    data[i] = THERMAL_PALETTE[idx];
    data[i + 1] = THERMAL_PALETTE[idx + 1];
    data[i + 2] = THERMAL_PALETTE[idx + 2];
    data[i + 3] = Math.round(THERMAL_PALETTE[idx + 3] * op);
  }
  ctx.putImageData(img, 0, 0);

  if (mode === "rage") {
    for (const pt of points) {
      if (pt.kind !== "rage" && pt.kind !== "dead") continue;
      const x = Math.max(0, Math.min(w, ((Number(pt.xPct) || 0) / 100) * w));
      const y = Math.max(0, Math.min(h, Number(pt.yPx) || ((Number(pt.yPct) || 0) / 100) * h));
      ctx.strokeStyle = pt.kind === "rage" ? "#ef4444" : "#f59e0b";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(x, y, 10, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

// ---------- Client-Side Heatmap Aggregator over Generic Layer-6 Streams ----------
function aggregateHeatmap(streams, itemRows, { pageKey = "", mode = "click" } = {}) {
  const allPoints = (itemRows || [])
    .map((row) => ({
      ...(row?.payload && typeof row.payload === "object" ? row.payload : {}),
      sessionId: row.streamKey,
    }))
    .filter((pt) => pt.pageKey);

  const pageCounts = new Map();
  for (const s of streams || []) {
    const pk = String(s.meta?.entryPath || s.meta?.lastPath || "/");
    pageCounts.set(pk, (pageCounts.get(pk) || 0) + 1);
  }
  for (const pt of allPoints) {
    pageCounts.set(pt.pageKey, (pageCounts.get(pt.pageKey) || 0) + 1);
  }
  const pages = Array.from(pageCounts.entries())
    .map(([pk, count]) => ({ pageKey: pk, count }))
    .sort((a, b) => b.count - a.count);

  const selectedPage = pageKey && pageCounts.has(pageKey) ? pageKey : pages[0]?.pageKey || "/";
  const matchingSessions = (streams || []).filter((s) => {
    const ep = String(s.meta?.entryPath || "");
    const lp = String(s.meta?.lastPath || "");
    return ep === selectedPage || lp === selectedPage;
  });

  const pagePoints = allPoints.filter((pt) => pt.pageKey === selectedPage);
  const filteredPoints = pagePoints.filter((pt) => {
    if (mode === "move") return pt.kind === "move";
    if (mode === "rage") return pt.kind === "rage" || pt.kind === "dead";
    if (mode === "click") return pt.kind === "click" || pt.kind === "rage" || pt.kind === "dead";
    return true;
  });

  let clickCount = 0;
  let rageClickCount = 0;
  let deadClickCount = 0;
  let moveCount = 0;
  const elMap = new Map();
  for (const pt of pagePoints) {
    if (pt.kind === "move") {
      moveCount += 1;
      continue;
    }
    clickCount += 1;
    if (pt.kind === "rage") rageClickCount += 1;
    if (pt.kind === "dead") deadClickCount += 1;
    const key = `${pt.selector || "element"}||${pt.elLabel || ""}`;
    const cur = elMap.get(key) || { selector: pt.selector || "element", elLabel: pt.elLabel || "", clicks: 0, rageClicks: 0, deadClicks: 0 };
    cur.clicks += 1;
    if (pt.kind === "rage") cur.rageClicks += 1;
    if (pt.kind === "dead") cur.deadClicks += 1;
    elMap.set(key, cur);
  }

  const topElements = Array.from(elMap.values())
    .sort((a, b) => b.clicks - a.clicks)
    .slice(0, 12);

  const denom = Math.max(1, matchingSessions.length);
  const scrollBands = [25, 50, 75, 100].map((depthPct) => {
    const reached = matchingSessions.filter((s) => Number(s.meta?.maxScrollPct || 0) >= depthPct).length;
    return {
      depthPct,
      reachPct: matchingSessions.length > 0 ? Math.round((reached / denom) * 100) : 0,
    };
  });

  const avgScrollPct =
    matchingSessions.length > 0
      ? Math.round(matchingSessions.reduce((acc, s) => acc + Number(s.meta?.maxScrollPct || 0), 0) / matchingSessions.length)
      : 0;

  const snapStream = matchingSessions.find((s) => Boolean(s.meta?.hasSnapshot)) || (streams || []).find((s) => Boolean(s.meta?.hasSnapshot));

  return {
    pages,
    selectedPage,
    sessionCount: matchingSessions.length,
    clickCount,
    rageClickCount,
    deadClickCount,
    moveCount,
    avgScrollPct,
    scrollBands,
    topElements,
    points: filteredPoints,
    snapshotSessionId: snapStream?.streamKey || null,
  };
}

// ---------- Safe Sandboxed DOM Reconstructor (strips autofocus & scripts) ----------
function reconstructDomIntoIframe(iframeEl, snapNode) {
  const doc = iframeEl?.contentDocument;
  if (!doc || !snapNode) return new Map();
  const map = new Map();

  function buildNode(spec) {
    if (!spec || typeof spec !== "object") return null;
    if (spec.t === 3) {
      const tn = doc.createTextNode(String(spec.text || ""));
      if (spec.id) map.set(spec.id, tn);
      return tn;
    }
    const tag = String(spec.tag || "").toLowerCase();
    if (!tag || BLOCKED_TAGS.has(tag)) return null;
    let el;
    try {
      el = doc.createElement(tag);
    } catch {
      return null;
    }
    if (spec.id) map.set(spec.id, el);
    if (spec.attrs && typeof spec.attrs === "object") {
      for (const [k, v] of Object.entries(spec.attrs)) {
        const lower = String(k).toLowerCase();
        if (lower.startsWith("on") || BLOCKED_ATTRS.has(lower)) continue;
        try {
          el.setAttribute(lower, String(v));
        } catch {
          // ignore invalid attribute
        }
      }
    }
    if (tag === "textarea" && typeof spec.text === "string") {
      el.textContent = spec.text;
    } else if (Array.isArray(spec.ch)) {
      for (const child of spec.ch) {
        const built = buildNode(child);
        if (built) el.appendChild(built);
      }
    }
    return el;
  }

  doc.open();
  doc.write("<!doctype html><html><head></head><body></body></html>");
  doc.close();
  if (snapNode.tag === "html") {
    if (snapNode.id) map.set(snapNode.id, doc.documentElement);
    for (const child of snapNode.ch || []) {
      const built = buildNode(child);
      if (!built) continue;
      if (child.tag === "head" && doc.head) doc.documentElement.replaceChild(built, doc.head);
      else if (child.tag === "body" && doc.body) doc.documentElement.replaceChild(built, doc.body);
      else doc.documentElement.appendChild(built);
    }
  } else {
    const built = buildNode(snapNode);
    if (built && doc.body) doc.body.appendChild(built);
  }
  return map;
}

function applyMutationToIframe(iframeEl, nodeMap, ev) {
  const doc = iframeEl?.contentDocument;
  if (!doc || !nodeMap) return;
  if (ev.k === "m:attr") {
    const el = nodeMap.get(ev.id);
    const lower = String(ev.attr || "").toLowerCase();
    if (el && el.nodeType === 1 && lower && !lower.startsWith("on") && !BLOCKED_ATTRS.has(lower)) {
      try {
        el.setAttribute(lower, String(ev.val ?? ""));
      } catch { /* ignore */ }
    }
  } else if (ev.k === "m:text") {
    const n = nodeMap.get(ev.id);
    if (n) n.nodeValue = String(ev.text ?? "");
  } else if (ev.k === "m:rem") {
    const n = nodeMap.get(ev.id);
    if (n?.parentNode) n.parentNode.removeChild(n);
    nodeMap.delete(ev.id);
  } else if (ev.k === "m:add" && ev.node) {
    const parent = nodeMap.get(ev.pid);
    if (!parent) return;
    const build = (spec) => {
      if (!spec || typeof spec !== "object") return null;
      if (spec.t === 3) {
        const tn = doc.createTextNode(String(spec.text || ""));
        if (spec.id) nodeMap.set(spec.id, tn);
        return tn;
      }
      const tag = String(spec.tag || "").toLowerCase();
      if (!tag || BLOCKED_TAGS.has(tag)) return null;
      let el;
      try { el = doc.createElement(tag); } catch { return null; }
      if (spec.id) nodeMap.set(spec.id, el);
      for (const [k, v] of Object.entries(spec.attrs || {})) {
        const lower = String(k).toLowerCase();
        if (lower.startsWith("on") || BLOCKED_ATTRS.has(lower)) continue;
        try { el.setAttribute(lower, String(v)); } catch { /* ignore */ }
      }
      for (const ch of spec.ch || []) {
        const c = build(ch);
        if (c) el.appendChild(c);
      }
      return el;
    };
    const built = build(ev.node);
    if (built) parent.appendChild(built);
  }
}

function flattenReplayEvents(items) {
  const out = [];
  for (const row of items || []) {
    if (row.kind !== "events") continue;
    if (Array.isArray(row.payload)) out.push(...row.payload);
    else if (row.payload && typeof row.payload === "object") out.push(row.payload);
  }
  out.sort((a, b) => (Number(a.t) || 0) - (Number(b.t) || 0));
  return out;
}

// ---------- Floating UX Feedback Mode HUD (Voice + Timestamped Markers) ----------
function createUxFeedbackController({ recorder, getStorage, getPolicy, onWatchReplay, onToast, onStatusChange }) {
  let rootEl = null;
  let phase = "closed"; // closed | consent | recording | uploading | done | error
  let minimized = false;
  let silentMode = false;
  let selectedTag = "bug";
  let activePrompt = "";
  let pinnedNotes = [];
  let errorMsg = "";
  let mediaStream = null;
  let mediaRecorder = null;
  let audioChunks = [];
  let audioCtx = null;
  let analyser = null;
  let meterRaf = 0;
  let timerId = null;
  let audioStartEpoch = 0;
  let audioOffsetMs = 0;
  let audioDurationMs = 0;
  let paused = false;
  let muted = false;
  let previewUrl = "";
  let completedSessionId = "";

  function cleanupAudioHardware() {
    if (meterRaf) {
      cancelAnimationFrame(meterRaf);
      meterRaf = 0;
    }
    if (timerId) {
      clearInterval(timerId);
      timerId = null;
    }
    if (mediaStream) {
      for (const tr of mediaStream.getTracks()) {
        try { tr.stop(); } catch { /* ignore */ }
      }
      mediaStream = null;
    }
    if (audioCtx) {
      try { audioCtx.close(); } catch { /* ignore */ }
      audioCtx = null;
      analyser = null;
    }
  }

  function updateMeterLoop() {
    if (!analyser || !rootEl || phase !== "recording") return;
    const bars = rootEl.querySelectorAll(".sc-uxfb-bar");
    const bins = new Uint8Array(analyser.frequencyBinCount);
    const tick = () => {
      if (!analyser || phase !== "recording") return;
      analyser.getByteFrequencyData(bins);
      const step = Math.max(1, Math.floor(bins.length / Math.max(1, bars.length)));
      bars.forEach((bar, i) => {
        const val = muted || paused ? 0 : bins[i * step] || 0;
        const pct = Math.max(10, Math.min(100, Math.round((val / 255) * 100)));
        /** @type {HTMLElement} */ (bar).style.blockSize = `${pct}%`;
      });
      meterRaf = requestAnimationFrame(tick);
    };
    meterRaf = requestAnimationFrame(tick);
  }

  function chooseAudioMime() {
    if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") {
      return "audio/webm";
    }
    const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"];
    return candidates.find((m) => MediaRecorder.isTypeSupported(m)) || "audio/webm";
  }

  async function startCapture(withVoice) {
    errorMsg = "";
    silentMode = !withVoice;
    paused = false;
    muted = false;
    pinnedNotes = [];
    audioChunks = [];
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      previewUrl = "";
    }

    const info = recorder.ensureStarted();
    completedSessionId = info.sessionId;
    audioStartEpoch = Date.now();

    if (withVoice) {
      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function") {
        errorMsg = "Microphone API unavailable in this browser context. You can still use Silent UX Notes Only.";
        phase = "error";
        render();
        return;
      }
      try {
        mediaStream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        });
      } catch (err) {
        errorMsg = err?.name === "NotAllowedError"
          ? "Microphone permission was declined. Switch to Silent UX Notes Only or allow mic access."
          : `Could not access microphone: ${err?.message || "device unavailable"}`;
        phase = "error";
        render();
        return;
      }
      try {
        const mime = chooseAudioMime();
        mediaRecorder = new MediaRecorder(mediaStream, mime ? { mimeType: mime } : undefined);
        mediaRecorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) audioChunks.push(ev.data);
        };
        mediaRecorder.start(500);
        audioOffsetMs = recorder.recordAudioLifecycle("audio:start", { mime });

        const AudioCtor = window.AudioContext || /** @type {any} */ (window).webkitAudioContext;
        if (AudioCtor) {
          audioCtx = new AudioCtor();
          const src = audioCtx.createMediaStreamSource(mediaStream);
          analyser = audioCtx.createAnalyser();
          analyser.fftSize = 64;
          src.connect(analyser);
        }
      } catch (err) {
        cleanupAudioHardware();
        errorMsg = `Audio recorder could not start: ${err?.message || "unsupported codec"}`;
        phase = "error";
        render();
        return;
      }
    }

    phase = "recording";
    if (activePrompt) {
      recorder.flush(false, { uxPrompt: activePrompt });
    }
    onStatusChange?.(true);
    timerId = setInterval(() => {
      const el = rootEl?.querySelector("[data-uxfb-timer]");
      if (el) el.textContent = fmtMs(Date.now() - audioStartEpoch);
    }, 500);
    render();
    if (withVoice && analyser) updateMeterLoop();
  }

  async function finishCapture() {
    if (phase !== "recording") return;
    audioDurationMs = Math.max(500, Date.now() - audioStartEpoch);
    phase = "uploading";
    onStatusChange?.(false);
    render();

    const info = recorder.getInfo();
    completedSessionId = info.sessionId || completedSessionId;

    if (!silentMode && mediaRecorder) {
      const mime = mediaRecorder.mimeType || "audio/webm";
      await new Promise((resolve) => {
        mediaRecorder.onstop = resolve;
        try {
          if (mediaRecorder.state !== "inactive") mediaRecorder.stop();
          else resolve(undefined);
        } catch {
          resolve(undefined);
        }
      });
      cleanupAudioHardware();
      recorder.recordAudioLifecycle("audio:stop", { durationMs: audioDurationMs });

      const blob = new Blob(audioChunks, { type: mime });
      if (blob.size > 0) {
        previewUrl = URL.createObjectURL(blob);
        try {
          const storage = getStorage();
          const blobKey = `audio_${completedSessionId}`;
          await storage.uploadBlob(blobKey, blob, {
            mime,
            meta: { sessionId: completedSessionId, durationMs: audioDurationMs, offsetMs: audioOffsetMs },
          });
          await recorder.syncAudioMeta({
            hasAudio: true,
            audioBlobKey: blobKey,
            audioMime: mime,
            audioDurationMs,
            audioOffsetMs,
            audioBytes: blob.size,
          });
          onToast?.("UX voice commentary synced to session replay.", "success");
        } catch (err) {
          errorMsg = `Audio upload failed: ${err?.message || "network error"}`;
          phase = "error";
          render();
          return;
        }
      }
    } else {
      cleanupAudioHardware();
      await recorder.flush(false);
      onToast?.("UX feedback notes saved to session replay.", "success");
    }

    phase = "done";
    render();
  }

  function close() {
    cleanupAudioHardware();
    if (mediaRecorder && mediaRecorder.state !== "inactive") {
      try { mediaRecorder.stop(); } catch { /* ignore */ }
    }
    mediaRecorder = null;
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      previewUrl = "";
    }
    phase = "closed";
    minimized = false;
    onStatusChange?.(false);
    if (rootEl) {
      rootEl.remove();
      rootEl = null;
    }
  }

  function open(openOpts = {}) {
    const policy = getPolicy();
    if (!policy.allowUxFeedbackAudio) {
      onToast?.("UX Feedback Mode is paused in Insights → Recorder policy.", "info");
      return;
    }
    if (typeof openOpts?.prompt === "string" && openOpts.prompt.trim()) {
      activePrompt = redactSecrets(openOpts.prompt.trim().slice(0, 220));
    }
    if (phase === "closed") {
      phase = "consent";
      minimized = false;
    } else {
      minimized = false;
    }
    render();
  }

  function render() {
    if (phase === "closed") {
      if (rootEl) {
        rootEl.remove();
        rootEl = null;
      }
      return;
    }
    if (!rootEl) {
      rootEl = document.createElement("aside");
      rootEl.className = "sc-uxfb-root";
      rootEl.setAttribute("data-sc-no-record", "1");
      rootEl.setAttribute("aria-label", "UX Feedback Mode");
      document.body.appendChild(rootEl);
    }
    rootEl.classList.toggle("is-minimized", minimized);

    if (minimized) {
      rootEl.innerHTML = `
        <div class="sc-uxfb-head" style="border-block-end:none;padding:0.48rem 0.78rem">
          <span style="display:inline-flex;align-items:center;gap:0.45rem;font-weight:650">
            <span class="sc-uxfb-dot ${phase === "recording" ? (paused ? "is-paused" : "is-live") : ""}"></span>
            <span>UX Feedback</span>
            ${phase === "recording" ? `<span class="mono" data-uxfb-timer>${fmtMs(Date.now() - audioStartEpoch)}</span>` : ""}
          </span>
          <button type="button" class="btn btn-secondary btn-sm" data-uxfb-expand="1">Expand</button>
        </div>`;
      rootEl.querySelector("[data-uxfb-expand]")?.addEventListener("click", () => {
        minimized = false;
        render();
        if (phase === "recording" && analyser) updateMeterLoop();
      });
      return;
    }

    let bodyHtml = "";
    if (phase === "consent") {
      bodyHtml = `
        ${activePrompt ? `<div class="sc-uxfb-prompt-box"><strong>Test prompt:</strong> ${escHtml(activePrompt)}</div>` : ""}
        <p style="margin:0;color:var(--muted);line-height:1.45">
          Think aloud while navigating. Your voice commentary and timestamped UX pins sync directly with the sanitized session replay stored inside this Space.
        </p>
        <div style="display:flex;flex-direction:column;gap:0.42rem">
          <button type="button" class="btn btn-primary btn-sm" data-uxfb-start-voice="1">🎙 Start Voice + Replay Recording</button>
          <button type="button" class="btn btn-secondary btn-sm" data-uxfb-start-silent="1">📌 Silent UX Notes Only (No Mic)</button>
        </div>`;
    } else if (phase === "recording") {
      const tags = [
        ["bug", "Bug"],
        ["confusing", "Confusing"],
        ["idea", "Idea"],
        ["love", "Love"],
      ];
      bodyHtml = `
        ${activePrompt ? `<div class="sc-uxfb-prompt-box" style="padding:0.4rem 0.58rem;font-size:0.74rem"><strong>Prompt:</strong> ${escHtml(activePrompt)}</div>` : ""}
        <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem">
          <span class="badge">${silentMode ? "Silent Notes" : muted ? "Mic Muted" : paused ? "Paused" : "Live Voice"}</span>
          <strong class="mono" data-uxfb-timer>${fmtMs(Date.now() - audioStartEpoch)}</strong>
        </div>
        ${
          !silentMode
            ? `<div class="sc-uxfb-meter" aria-hidden="true">${Array.from({ length: 12 }, () => '<span class="sc-uxfb-bar"></span>').join("")}</div>`
            : ""
        }
        <div class="sc-uxfb-tag-row">
          ${tags
            .map(
              ([id, lbl]) =>
                `<button type="button" class="sc-uxfb-tag${selectedTag === id ? " is-active" : ""}" data-uxfb-tag="${id}">${lbl}</button>`,
            )
            .join("")}
        </div>
        <form class="sc-uxfb-note-form" data-uxfb-note-form="1">
          <input type="text" name="note" placeholder="Pin a timestamped UX observation…" autocomplete="off" />
          <button type="submit" class="btn btn-secondary btn-sm">Pin</button>
        </form>
        ${
          pinnedNotes.length > 0
            ? `<div class="sc-uxfb-pill-list">${pinnedNotes
                .slice(-4)
                .map(
                  (n) =>
                    `<div class="sc-uxfb-pill"><span class="mono">${fmtMs(n.t)}</span><span class="badge">${escHtml(n.tag)}</span><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escHtml(n.text)}</span></div>`,
                )
                .join("")}</div>`
            : ""
        }
        <div style="display:flex;flex-wrap:wrap;gap:0.35rem;justify-content:space-between">
          <div style="display:flex;gap:0.35rem">
            ${
              !silentMode
                ? `<button type="button" class="btn btn-secondary btn-sm" data-uxfb-mute="1">${muted ? "Unmute" : "Mute"}</button>
                   <button type="button" class="btn btn-secondary btn-sm" data-uxfb-pause="1">${paused ? "Resume" : "Pause"}</button>`
                : ""
            }
          </div>
          <button type="button" class="btn btn-primary btn-sm" data-uxfb-stop="1">Stop & Save</button>
        </div>`;
    } else if (phase === "uploading") {
      bodyHtml = `<p style="margin:0;color:var(--muted)">Saving audio blob & syncing UX markers to Space storage…</p>`;
    } else if (phase === "done") {
      bodyHtml = `
        <p style="margin:0;font-weight:600">Saved to session <span class="mono">${escHtml(completedSessionId.slice(0, 14))}</span> (${pinnedNotes.length} pinned note${pinnedNotes.length === 1 ? "" : "s"}).</p>
        ${previewUrl ? `<audio controls src="${escHtml(previewUrl)}" style="inline-size:100%;block-size:34px"></audio>` : ""}
        <div style="display:flex;flex-wrap:wrap;gap:0.4rem">
          ${onWatchReplay ? `<button type="button" class="btn btn-primary btn-sm" data-uxfb-watch="1">Watch Replay</button>` : ""}
          <button type="button" class="btn btn-secondary btn-sm" data-uxfb-again="1">Record Another</button>
        </div>`;
    } else if (phase === "error") {
      bodyHtml = `
        <p style="margin:0;color:#ef4444;line-height:1.4">${escHtml(errorMsg || "Recording error.")}</p>
        <div style="display:flex;flex-wrap:wrap;gap:0.4rem">
          <button type="button" class="btn btn-secondary btn-sm" data-uxfb-start-silent="1">Use Silent UX Notes</button>
          <button type="button" class="btn btn-secondary btn-sm" data-uxfb-again="1">Back</button>
        </div>`;
    }

    rootEl.innerHTML = `
      <div class="sc-uxfb-head">
        <span style="display:inline-flex;align-items:center;gap:0.45rem;font-weight:700">
          <span class="sc-uxfb-dot ${phase === "recording" ? (paused ? "is-paused" : "is-live") : ""}"></span>
          <span>UX Feedback Mode</span>
        </span>
        <div style="display:flex;gap:0.25rem">
          <button type="button" class="btn btn-secondary btn-sm" data-uxfb-min="1" title="Minimize">_</button>
          <button type="button" class="btn btn-secondary btn-sm" data-uxfb-close="1" title="Close">✕</button>
        </div>
      </div>
      <div class="sc-uxfb-body">${bodyHtml}</div>`;

    rootEl.querySelector("[data-uxfb-min]")?.addEventListener("click", () => {
      minimized = true;
      render();
    });
    rootEl.querySelector("[data-uxfb-close]")?.addEventListener("click", () => close());
    rootEl.querySelector("[data-uxfb-start-voice]")?.addEventListener("click", () => startCapture(true));
    rootEl.querySelector("[data-uxfb-start-silent]")?.addEventListener("click", () => startCapture(false));
    rootEl.querySelector("[data-uxfb-stop]")?.addEventListener("click", () => finishCapture());
    rootEl.querySelector("[data-uxfb-again]")?.addEventListener("click", () => {
      phase = "consent";
      render();
    });
    rootEl.querySelector("[data-uxfb-watch]")?.addEventListener("click", () => {
      const sid = completedSessionId;
      close();
      onWatchReplay?.(sid);
    });
    rootEl.querySelector("[data-uxfb-mute]")?.addEventListener("click", () => {
      muted = !muted;
      if (mediaStream) {
        for (const tr of mediaStream.getAudioTracks()) tr.enabled = !muted;
      }
      render();
    });
    rootEl.querySelector("[data-uxfb-pause]")?.addEventListener("click", () => {
      if (!mediaRecorder) return;
      if (!paused && mediaRecorder.state === "recording") {
        mediaRecorder.pause();
        paused = true;
      } else if (paused && mediaRecorder.state === "paused") {
        mediaRecorder.resume();
        paused = false;
      }
      render();
    });
    rootEl.querySelectorAll("[data-uxfb-tag]").forEach((btn) => {
      btn.addEventListener("click", () => {
        selectedTag = btn.getAttribute("data-uxfb-tag") || "note";
        render();
      });
    });
    rootEl.querySelector("[data-uxfb-note-form]")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const input = /** @type {HTMLInputElement | null} */ (rootEl?.querySelector('input[name="note"]'));
      const val = input?.value?.trim() || "";
      if (!val) return;
      const ev = recorder.recordMarker(selectedTag, val);
      if (ev) {
        pinnedNotes.push(ev);
        if (input) input.value = "";
        render();
        if (phase === "recording" && analyser) updateMeterLoop();
      }
    });
  }

  return {
    open,
    close,
    toggle() {
      if (phase === "closed") open();
      else if (minimized) {
        minimized = false;
        render();
      } else close();
    },
    isRecording: () => phase === "recording",
  };
}

// ---------- Live In-Page Heatmap Overlay ----------
function createLiveOverlayController({ getStorage, getPageKey, onToast }) {
  let active = false;
  let mode = "click";
  let opacity = 0.72;
  let canvasEl = null;
  let hudEl = null;
  let cachedStreams = [];
  let cachedItems = [];
  let onResizeOrScroll = null;

  function draw() {
    if (!active || !canvasEl) return;
    const agg = aggregateHeatmap(cachedStreams, cachedItems, { pageKey: getPageKey(), mode });
    const shifted = agg.points.map((pt) => ({
      ...pt,
      yPx: (Number(pt.yPx) || 0) - window.scrollY,
    }));
    renderThermalCanvas(canvasEl, shifted, {
      width: window.innerWidth,
      height: window.innerHeight,
      radius: 36,
      opacity,
      mode,
      scrollBands: agg.scrollBands,
    });
    const stat = hudEl?.querySelector("[data-live-stat]");
    if (stat) stat.textContent = `${agg.selectedPage} · ${agg.clickCount} clicks · ${agg.sessionCount} sessions`;
  }

  async function refreshData() {
    try {
      const storage = getStorage();
      const [sRes, iRes] = await Promise.all([
        storage.listStreams("sessions", 120),
        storage.listStreamItems("sessions", { kind: "point", limit: 4000 }),
      ]);
      cachedStreams = sRes.streams || [];
      cachedItems = iRes.items || [];
      draw();
    } catch (err) {
      onToast?.(err?.message || "Could not load live heatmap points.", "error");
    }
  }

  function close() {
    active = false;
    if (canvasEl) {
      canvasEl.remove();
      canvasEl = null;
    }
    if (hudEl) {
      hudEl.remove();
      hudEl = null;
    }
    if (onResizeOrScroll) {
      window.removeEventListener("scroll", onResizeOrScroll);
      window.removeEventListener("resize", onResizeOrScroll);
      onResizeOrScroll = null;
    }
  }

  async function open(initialMode = "click") {
    mode = initialMode;
    if (active) {
      await refreshData();
      return;
    }
    active = true;
    canvasEl = document.createElement("canvas");
    canvasEl.className = "sc-ins-live-canvas";
    canvasEl.setAttribute("data-sc-no-record", "1");
    document.body.appendChild(canvasEl);

    hudEl = document.createElement("div");
    hudEl.className = "sc-ins-live-hud";
    hudEl.setAttribute("data-sc-no-record", "1");
    hudEl.innerHTML = `
      <strong>Live Heatmap</strong>
      <span class="activity-meta mono" data-live-stat>Loading…</span>
      <select data-live-mode aria-label="Heatmap layer" style="padding:0.2rem 0.45rem;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text)">
        <option value="click"${mode === "click" ? " selected" : ""}>Clicks</option>
        <option value="move"${mode === "move" ? " selected" : ""}>Attention</option>
        <option value="rage"${mode === "rage" ? " selected" : ""}>Rage & Dead</option>
        <option value="scroll"${mode === "scroll" ? " selected" : ""}>Scroll Depth</option>
      </select>
      <button type="button" class="btn btn-secondary btn-sm" data-live-refresh="1">Refresh</button>
      <button type="button" class="btn btn-primary btn-sm" data-live-close="1">Close Overlay</button>`;
    document.body.appendChild(hudEl);

    hudEl.querySelector("[data-live-mode]")?.addEventListener("change", (e) => {
      mode = /** @type {HTMLSelectElement} */ (e.target).value;
      draw();
    });
    hudEl.querySelector("[data-live-refresh]")?.addEventListener("click", () => refreshData());
    hudEl.querySelector("[data-live-close]")?.addEventListener("click", () => close());

    onResizeOrScroll = () => draw();
    window.addEventListener("scroll", onResizeOrScroll, { passive: true });
    window.addEventListener("resize", onResizeOrScroll);
    await refreshData();
  }

  return {
    open,
    close,
    toggle: () => (active ? close() : open(mode)),
    isActive: () => active,
  };
}

// ---------- Host Integration (Layer 7 Workspace + Declarative Shell Slots) ----------
function initHostInsights(ui) {
  ui.injectStyle("sc-insights-ui-css", INSIGHTS_CSS);

  const storage = ui.getAppStorageClient("insights");
  const studioState = {
    surfaceFilter: "all",
    voiceOnly: false,
    liveOnly: false,
    skipIdle: true,
    pendingSeekMs: /** @type {number | null} */ (null),
    selectedSessionId: "",
    streams: [],
    selectedStream: null,
    selectedEvents: [],
    heatmapMode: "click",
    heatmapPage: "",
    heatmapOpacity: 0.72,
    heatmapRadius: 34,
    heatmapPoints: [],
    heatmapSnapshotNode: null,
    heatmapSnapshotSize: { w: 1280, h: 800 },
  };

  function isStreamLiveNow(stream, st) {
    if (!stream) return false;
    if (recorder.getInfo().running && stream.streamKey === recorder.getInfo().sessionId) return true;
    const m = stream.meta || {};
    const presence = st?.presence || [];
    if (m.wsSessionId && presence.some((p) => p.sessionId === m.wsSessionId)) return true;
    if (m.tabId && presence.some((p) => p.tabId && p.tabId === m.tabId)) return true;
    if (m.deviceDid && presence.some((p) => p.deviceId && p.deviceId === m.deviceDid)) {
      const ageMs = Date.now() - Date.parse(String(stream.updatedAt || ""));
      if (Number.isFinite(ageMs) && ageMs < 90000) return true;
    }
    return false;
  }

  function getLinkedFindingsForSession(sessionId, st) {
    if (!sessionId) return [];
    const bucket = st?.projection?.entities?.["insights.finding"] || {};
    return Object.values(bucket)
      .filter((rec) => String(rec?.data?.sessionRef || "") === String(sessionId))
      .sort((a, b) => Number(a?.data?.timestampMs || 0) - Number(b?.data?.timestampMs || 0));
  }

  function openReplayAt(sessionId, seekMs = 0) {
    if (!sessionId) return;
    studioState.selectedSessionId = String(sessionId);
    studioState.pendingSeekMs = Math.max(0, Number(seekMs) || 0);
    ui.closeRecordDrawer?.();
    ui.switchShell("insights", false, "replays");
  }

  let activePlayTimer = null;
  let activeAudioEl = null;

  function stopReplayPlayback() {
    if (activePlayTimer) {
      clearInterval(activePlayTimer);
      activePlayTimer = null;
    }
    if (activeAudioEl) {
      try { activeAudioEl.pause(); } catch { /* ignore */ }
      activeAudioEl = null;
    }
  }

  function currentSurface() {
    const st = ui.getState();
    const sh = ui.getActiveShell();
    if (document.documentElement.dataset.siteVisitor === "1" || sh?.id === "site") return "site";
    if (sh?.id === "tour") return "tour";
    if (st?.activeView === "overview" && sh?.id === "insights") return "workspace";
    return "workspace";
  }

  function currentPageKey() {
    const st = ui.getState();
    const sh = ui.getActiveShell();
    if (document.documentElement.dataset.siteVisitor === "1" || sh?.id === "site") {
      return `/s/${st?.cellId || "demo"}`;
    }
    if (sh?.id) {
      const tab = ui.getShellTab(sh.id) || "home";
      return `/shell/${sh.id}/${tab}`;
    }
    return `/view/${st?.activeView || "overview"}`;
  }

  const recorder = createSessionRecorder({
    getStorage: () => storage,
    getSurface: currentSurface,
    getPageKey: currentPageKey,
    getActorAlias: () => ui.getState()?.alias || "@team",
    getDeviceDid: () => ui.getCryptoIdentity()?.did || null,
    getWsSessionId: () => ui.getState()?.sessionId || null,
    getTabId: () => ui.getTabId?.() || null,
    getPlatformLabel: () => ui.getDeviceHints()?.platformLabel || "Web",
    getPolicy: () => getPolicyFromState(ui.getState()),
  });

  const liveOverlay = createLiveOverlayController({
    getStorage: () => storage,
    getPageKey: currentPageKey,
    onToast: (msg, tone) => ui.toast(msg, tone),
  });

  const uxFeedback = createUxFeedbackController({
    recorder,
    getStorage: () => storage,
    getPolicy: () => getPolicyFromState(ui.getState()),
    onToast: (msg, tone) => ui.toast(msg, tone),
    onStatusChange: () => {
      const btn = document.querySelector("[data-insights-topbar-ux]");
      if (btn) btn.classList.toggle("is-live", uxFeedback.isRecording());
    },
    onWatchReplay: (sid) => {
      studioState.selectedSessionId = sid;
      ui.switchShell("insights", false, "replays");
    },
  });

  let autoOpenedFromUrl = false;

  function maybeAutoOpenUxFromUrl(st) {
    if (autoOpenedFromUrl) return;
    if (!(st?.installedAppIds || []).includes("insights")) return;
    if (isOptedOutLocally()) return;
    const lp = readUxLinkParams();
    if (!lp.enabled) return;
    const policy = getPolicyFromState(st);
    if (!policy.allowUxFeedbackAudio) return;
    autoOpenedFromUrl = true;
    setTimeout(() => {
      uxFeedback.open({ prompt: lp.prompt });
    }, 260);
  }

  function syncRecorderLifecycle(st) {
    const installed = (st?.installedAppIds || []).includes("insights");
    if (!installed) {
      recorder.stop();
      liveOverlay.close();
      uxFeedback.close();
      return;
    }
    const policy = getPolicyFromState(st);
    const allowed = !isOptedOutLocally() && isPolicySurfaceAllowed(policy, currentSurface());
    if (allowed) {
      if (!recorder.getInfo().running) recorder.start();
    } else if (recorder.getInfo().running) {
      recorder.stop();
    }
    maybeAutoOpenUxFromUrl(st);
  }

  // Generic Layer-7 Lifecycle Hook — runs ONLY when `insights` is installed, disposes cleanly on uninstall
  ui.registerLifecycleHook("insights.recorder", {
    appId: "insights",
    onStateUpdate: (st) => syncRecorderLifecycle(st),
    onNavigate: (st) => {
      syncRecorderLifecycle(st);
      recorder.onNavigation(currentPageKey());
    },
    onWorkspaceChange: (st) => {
      recorder.stop();
      liveOverlay.close();
      uxFeedback.close();
      studioState.selectedSessionId = "";
      studioState.streams = [];
      syncRecorderLifecycle(st);
    },
    onDispose: () => {
      stopReplayPlayback();
      recorder.stop();
      liveOverlay.close();
      uxFeedback.close();
    },
  });

  // Compact Topbar Widget (visible ONLY when `insights` is installed)
  ui.registerTopbarWidget("insights.ux-trigger", {
    order: 45,
    shouldShow: (st) => (st?.installedAppIds || []).includes("insights"),
    render: () => {
      const live = uxFeedback.isRecording();
      return `<button type="button" class="btn btn-secondary btn-sm sc-ins-topbar-btn${live ? " is-live" : ""}" data-insights-topbar-ux="1" title="UX Feedback Mode (Voice + Replay)">🎙 UX</button>`;
    },
    mount: (slotEl) => {
      slotEl.querySelector("[data-insights-topbar-ux]")?.addEventListener("click", () => uxFeedback.toggle());
    },
  });

  // Generic Site Actions (injected cleanly into the site surface without coupling!)
  ui.registerSiteAction("insights.feedback", {
    appId: "insights",
    label: "🎙 Feedback",
    title: "Record think-aloud UX voice feedback synced with session replay",
    visitorVisible: true,
    order: 20,
    shouldShow: (st) => getPolicyFromState(st).allowUxFeedbackAudio,
    onClick: () => uxFeedback.open(),
  });
  ui.registerSiteAction("insights.heatmap", {
    appId: "insights",
    label: "Heatmap",
    title: "Toggle live click/scroll heatmap overlay on this site",
    visitorVisible: false,
    order: 30,
    onClick: () => liveOverlay.toggle(),
  });

  // ---------- Stage Slot 1: Session Replays (`insights-replays`) ----------
  function mountReplaysSlot(rootEl) {
    stopReplayPlayback();
    const host = rootEl.querySelector("[data-ins-replays-host]");
    if (!host) return;

    async function loadAndRender() {
      host.innerHTML = `<p class="page-desc">Loading recorded sessions from Space storage…</p>`;
      try {
        const res = await storage.listStreams("sessions", 100);
        studioState.streams = res.streams || [];
      } catch (err) {
        host.innerHTML = `<div class="card" style="padding:1rem"><p class="page-desc" style="margin:0;color:#ef4444">${escHtml(err?.message || "Could not load sessions.")}</p></div>`;
        return;
      }

      const curState = ui.getState();
      const filtered = studioState.streams.filter((s) => {
        const m = s.meta || {};
        if (studioState.surfaceFilter !== "all" && m.surface !== studioState.surfaceFilter) return false;
        if (studioState.voiceOnly && !m.hasAudio && !(Number(m.feedbackNoteCount) > 0)) return false;
        if (studioState.liveOnly && !isStreamLiveNow(s, curState)) return false;
        return true;
      });

      if (!studioState.selectedSessionId || !filtered.some((s) => s.streamKey === studioState.selectedSessionId)) {
        studioState.selectedSessionId = filtered[0]?.streamKey || "";
      }

      const totalSessions = studioState.streams.length;
      const liveSessions = studioState.streams.filter((s) => isStreamLiveNow(s, curState)).length;
      const voiceSessions = studioState.streams.filter((s) => Boolean(s.meta?.hasAudio)).length;
      const totalClicks = studioState.streams.reduce((a, s) => a + Number(s.meta?.clickCount || 0), 0);
      const rageClicks = studioState.streams.reduce((a, s) => a + Number(s.meta?.rageClickCount || 0), 0);
      const totalNotes = studioState.streams.reduce((a, s) => a + Number(s.meta?.feedbackNoteCount || 0), 0);

      host.innerHTML = `
        <div class="sc-ins-shell-bar">
          <div class="row-actions-cell" style="flex-wrap:wrap">
            <select data-ins-surface aria-label="Filter surface" style="padding:0.35rem 0.6rem;border-radius:9px;border:1px solid var(--border);background:var(--surface);color:var(--text)">
              <option value="all"${studioState.surfaceFilter === "all" ? " selected" : ""}>All surfaces</option>
              <option value="site"${studioState.surfaceFilter === "site" ? " selected" : ""}>Public /s/ Sites</option>
              <option value="workspace"${studioState.surfaceFilter === "workspace" ? " selected" : ""}>Workspace UI</option>
              <option value="tour"${studioState.surfaceFilter === "tour" ? " selected" : ""}>Tour Guide</option>
            </select>
            <button type="button" class="btn ${studioState.voiceOnly ? "btn-primary" : "btn-secondary"} btn-sm" data-ins-voice-filter="1">🎙 Voice / UX Notes (${voiceSessions})</button>
            <button type="button" class="btn ${studioState.liveOnly ? "btn-primary" : "btn-secondary"} btn-sm" data-ins-live-filter="1">● Live Now (${liveSessions})</button>
          </div>
          <div class="row-actions-cell" style="flex-wrap:wrap">
            <button type="button" class="btn btn-primary btn-sm" data-ins-open-uxfb="1">🎙 UX Feedback Mode</button>
            <button type="button" class="btn btn-secondary btn-sm" data-ins-share-link="1">🔗 Share Test Link</button>
            <button type="button" class="btn btn-secondary btn-sm" data-ins-live-hm="1">Live Heatmap Overlay</button>
            <button type="button" class="btn btn-secondary btn-sm" data-ins-refresh="1">Refresh</button>
          </div>
        </div>

        <div class="sc-ins-kpi-grid">
          <div class="sc-ins-kpi"><span class="sc-ins-kpi-label">Sessions</span><span class="sc-ins-kpi-val">${totalSessions}</span><span class="sc-ins-kpi-sub">${liveSessions} live · ${voiceSessions} voice</span></div>
          <div class="sc-ins-kpi"><span class="sc-ins-kpi-label">Clicks</span><span class="sc-ins-kpi-val">${totalClicks}</span><span class="sc-ins-kpi-sub">${rageClicks} rage clicks</span></div>
          <div class="sc-ins-kpi"><span class="sc-ins-kpi-label">UX Pins</span><span class="sc-ins-kpi-val">${totalNotes}</span><span class="sc-ins-kpi-sub">Timestamped markers</span></div>
          <div class="sc-ins-kpi"><span class="sc-ins-kpi-label">Recorder</span><span class="sc-ins-kpi-val">${recorder.getInfo().running ? "Live" : "Paused"}</span><span class="sc-ins-kpi-sub mono">${escHtml(recorder.getInfo().sessionId.slice(0, 12) || "idle")}</span></div>
        </div>

        <div class="sc-ins-split">
          <div class="sc-ins-list-pane">
            <div class="sc-ins-list-head">
              <strong>Recorded Sessions (${filtered.length})</strong>
            </div>
            <div class="sc-ins-list-scroll">
              ${
                filtered.length === 0
                  ? `<p class="page-desc" style="padding:1rem;margin:0">No matching sessions yet. Click around or open UX Feedback Mode to record one.</p>`
                  : filtered
                      .map((s) => {
                        const m = s.meta || {};
                        const active = s.streamKey === studioState.selectedSessionId;
                        const isLive = isStreamLiveNow(s, curState);
                        const linkedCount = getLinkedFindingsForSession(s.streamKey, curState).length;
                        return `<button type="button" class="sc-ins-sess-row${active ? " is-active" : ""}" data-ins-pick="${escHtml(s.streamKey)}">
                          <div class="sc-ins-sess-top">
                            <span style="display:inline-flex;align-items:center;gap:0.35rem;min-inline-size:0">
                              <strong class="mono">${escHtml(m.actorAlias || "@visitor")}</strong>
                              ${isLive ? `<span class="sc-ins-live-pill"><span class="sc-ins-live-dot" aria-hidden="true"></span>Live</span>` : ""}
                            </span>
                            <span class="activity-meta">${escHtml(fmtAgo(s.updatedAt))}</span>
                          </div>
                          <div class="sc-ins-sess-meta">
                            <span class="badge">${escHtml(m.surface || "workspace")}</span>
                            <span>${escHtml(fmtMs(m.durationMs))}</span>
                            <span>${Number(m.clickCount || 0)} clicks</span>
                            ${m.hasAudio ? `<span class="badge" style="background:color-mix(in srgb,#ec4899 16%,var(--surface));color:#ec4899">🎙 ${escHtml(fmtMs(m.audioDurationMs))}</span>` : ""}
                            ${Number(m.feedbackNoteCount || 0) > 0 ? `<span class="badge">📌 ${Number(m.feedbackNoteCount)}</span>` : ""}
                            ${linkedCount > 0 ? `<span class="badge badge-ok">📋 ${linkedCount}</span>` : ""}
                            ${Number(m.rageClickCount || 0) > 0 ? `<span class="badge badge-danger">🔥 ${Number(m.rageClickCount)}</span>` : ""}
                          </div>
                          <div class="sc-ins-sess-meta mono" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escHtml(m.entryPath || "/")}</div>
                        </button>`;
                      })
                      .join("")
              }
            </div>
          </div>

          <div class="sc-ins-stage-card" data-ins-player-pane="1">
            <div class="sc-ins-stage-head"><strong>Select a session to replay</strong></div>
            <p class="page-desc" style="padding:1.2rem">Choose any recorded session on the left to watch its sanitized DOM replay and listen to synced voice commentary.</p>
          </div>
        </div>`;

      host.querySelector("[data-ins-surface]")?.addEventListener("change", (e) => {
        studioState.surfaceFilter = /** @type {HTMLSelectElement} */ (e.target).value;
        loadAndRender();
      });
      host.querySelector("[data-ins-voice-filter]")?.addEventListener("click", () => {
        studioState.voiceOnly = !studioState.voiceOnly;
        loadAndRender();
      });
      host.querySelector("[data-ins-live-filter]")?.addEventListener("click", () => {
        studioState.liveOnly = !studioState.liveOnly;
        loadAndRender();
      });
      host.querySelector("[data-ins-open-uxfb]")?.addEventListener("click", () => uxFeedback.open());
      host.querySelector("[data-ins-share-link]")?.addEventListener("click", () => ui.switchShell("insights", false, "settings"));
      host.querySelector("[data-ins-live-hm]")?.addEventListener("click", () => liveOverlay.toggle());
      host.querySelector("[data-ins-refresh]")?.addEventListener("click", () => loadAndRender());
      host.querySelectorAll("[data-ins-pick]").forEach((btn) => {
        btn.addEventListener("click", () => {
          studioState.selectedSessionId = btn.getAttribute("data-ins-pick") || "";
          host.querySelectorAll("[data-ins-pick]").forEach((b) =>
            b.classList.toggle("is-active", b.getAttribute("data-ins-pick") === studioState.selectedSessionId),
          );
          renderPlayer(host.querySelector("[data-ins-player-pane]"), studioState.selectedSessionId, loadAndRender);
        });
      });

      if (studioState.selectedSessionId) {
        await renderPlayer(host.querySelector("[data-ins-player-pane]"), studioState.selectedSessionId, loadAndRender);
      }
    }

    loadAndRender();
  }

  async function renderPlayer(paneEl, sessionId, reloadList) {
    stopReplayPlayback();
    if (!paneEl || !sessionId) return;
    paneEl.innerHTML = `<div class="sc-ins-stage-head"><strong>Loading replay…</strong></div>`;
    let streamData;
    try {
      streamData = await storage.getStream("sessions", sessionId, "events");
    } catch (err) {
      paneEl.innerHTML = `<div class="sc-ins-stage-head"><strong>Could not load replay</strong></div><p class="page-desc" style="padding:1rem">${escHtml(err?.message || "Missing session.")}</p>`;
      return;
    }

    const stream = streamData.stream;
    const m = stream?.meta || {};
    const events = flattenReplayEvents(streamData.items || []);
    const snaps = events.filter((e) => e.k === "snap" && e.node);
    const notes = events.filter((e) => e.k === "note");
    const maxT = Math.max(1000, Number(m.durationMs || 0), events.length > 0 ? Number(events[events.length - 1].t || 0) : 0);
    const vpW = Math.max(320, Number(m.viewportW || 1280));
    const vpH = Math.max(320, Number(m.viewportH || 800));
    const audioOffsetMs = Number(m.audioOffsetMs || 0);
    const hasAudio = Boolean(m.hasAudio && m.audioBlobKey);
    const audioUrl = hasAudio ? storage.getBlobUrl(m.audioBlobKey) : "";

    const markerPips = events
      .filter((e) => e.k === "c" || e.k === "nav" || e.k === "note")
      .slice(0, 120)
      .map((e) => {
        const left = Math.max(0, Math.min(100, ((Number(e.t) || 0) / maxT) * 100));
        const cls =
          e.k === "note"
            ? "is-note"
            : e.k === "nav"
              ? "is-nav"
              : e.kind === "rage"
                ? "is-rage"
                : e.kind === "dead"
                  ? "is-dead"
                  : "is-click";
        return `<span class="sc-ins-marker-pip ${cls}" style="inset-inline-start:${left.toFixed(2)}%"></span>`;
      })
      .join("");

    const curState = ui.getState();
    const isLive = isStreamLiveNow(stream, curState);
    const linkedFindings = getLinkedFindingsForSession(sessionId, curState);
    const actorChip = ui.renderHandleChip
      ? ui.renderHandleChip(m.actorAlias || "@visitor")
      : `<strong class="mono">${escHtml(m.actorAlias || "@visitor")}</strong>`;

    paneEl.innerHTML = `
      <div class="sc-ins-stage-head">
        <div style="display:flex;align-items:center;gap:0.45rem;flex-wrap:wrap">
          ${actorChip}
          ${isLive ? `<span class="sc-ins-live-pill"><span class="sc-ins-live-dot" aria-hidden="true"></span>Live session</span>` : ""}
          <span class="activity-meta"> · ${escHtml(m.entryPath || "/")} · ${vpW}×${vpH} · ${escHtml(fmtBytes(stream.byteLen))}</span>
        </div>
        <div class="row-actions-cell">
          <button type="button" class="btn btn-secondary btn-sm" data-ins-del-sess="1">Delete</button>
        </div>
      </div>

      <div class="sc-ins-viewport-wrap" data-ins-vp-wrap="1">
        ${
          snaps.length === 0
            ? `<p class="page-desc" style="color:#cbd5e1">No DOM snapshot captured for this session (heatmap/audio metadata only).</p>`
            : `<div class="sc-ins-stage-scaler" data-ins-scaler="1" style="inline-size:${vpW}px;block-size:${vpH}px">
                 <iframe class="sc-ins-replay-frame" data-ins-iframe="1" sandbox="allow-same-origin" title="Sanitized Session Replay" style="inline-size:${vpW}px;block-size:${vpH}px"></iframe>
                 <div class="sc-ins-cursor-dot" data-ins-cursor="1" style="left:50%;top:50%;opacity:0"></div>
               </div>`
        }
      </div>

      ${
        hasAudio
          ? `<div class="sc-ins-audio-bar">
               <span class="badge" style="background:#ec4899;color:#fff">🎙 Voice Commentary</span>
               <span class="activity-meta mono">${escHtml(fmtMs(m.audioDurationMs))} · ${escHtml(fmtBytes(m.audioBytes))}</span>
               <audio controls preload="metadata" src="${escHtml(audioUrl)}" data-ins-audio="1"></audio>
             </div>`
          : ""
      }

      <div class="sc-ins-controls">
        <div class="sc-ins-controls-row">
          <button type="button" class="btn btn-primary btn-sm" data-ins-play="1">▶ Play</button>
          <select data-ins-speed aria-label="Playback speed" style="padding:0.26rem 0.45rem;border-radius:8px;border:1px solid var(--border);background:var(--surface);color:var(--text)">
            <option value="1" selected>1×</option>
            <option value="2">2×</option>
            <option value="4">4×</option>
          </select>
          <label style="display:inline-flex;align-items:center;gap:0.3rem;font-size:0.75rem;color:var(--muted);white-space:nowrap">
            <input type="checkbox" data-ins-skip-idle="1"${studioState.skipIdle ? " checked" : ""} />
            Skip idle
          </label>
          <div class="sc-ins-timeline-wrap">
            <div class="sc-ins-markers-bar" aria-hidden="true">${markerPips}</div>
            <input type="range" class="sc-range-slider" data-ins-scrub="1" min="0" max="${maxT}" value="0" aria-label="Replay timeline" />
          </div>
          <span class="mono" style="font-size:0.78rem;min-inline-size:84px;text-align:end" data-ins-clock="1">0:00 / ${fmtMs(maxT)}</span>
        </div>
      </div>

      ${
        notes.length > 0
          ? `<div class="sc-ins-notes-strip">
               <strong style="font-size:0.78rem">UX Feedback Markers (${notes.length})</strong>
               ${notes
                 .map(
                   (n, idx) => `<div class="sc-ins-note-row">
                     <div style="display:flex;align-items:center;gap:0.45rem;flex-wrap:wrap">
                       <button type="button" class="btn btn-secondary btn-sm mono" data-ins-jump="${Number(n.t || 0)}">${fmtMs(n.t)}</button>
                       <span class="badge">${escHtml(n.tag || "note")}</span>
                       <span>${escHtml(n.text || "")}</span>
                     </div>
                     <button type="button" class="btn btn-secondary btn-sm" data-ins-promote="${idx}">Promote → UX Finding</button>
                   </div>`,
                 )
                 .join("")}
             </div>`
          : ""
      }
      ${
        linkedFindings.length > 0
          ? `<div class="sc-ins-notes-strip">
               <strong style="font-size:0.78rem">Linked UX Findings (${linkedFindings.length})</strong>
               ${linkedFindings
                 .map(
                   (f) => `<div class="sc-ins-note-row">
                     <div style="display:flex;align-items:center;gap:0.45rem;flex-wrap:wrap">
                       <button type="button" class="btn btn-secondary btn-sm mono" data-ins-jump="${Number(f.data?.timestampMs || 0)}">${fmtMs(f.data?.timestampMs || 0)}</button>
                       <span class="badge">${escHtml(f.data?.tag || "note")}</span>
                       <span class="badge ${f.data?.status === "resolved" ? "badge-ok" : "badge-warn"}">${escHtml(f.data?.status || "open")}</span>
                       <strong class="mono">${escHtml(f.data?.alias || f.id)}</strong>
                       <span>${escHtml(f.data?.summary || "")}</span>
                     </div>
                     <button type="button" class="btn btn-secondary btn-sm" data-ins-open-finding="${escHtml(f.id)}">Inspect →</button>
                   </div>`,
                 )
                 .join("")}
             </div>`
          : ""
      }`;

    const vpWrap = paneEl.querySelector("[data-ins-vp-wrap]");
    const scaler = /** @type {HTMLElement | null} */ (paneEl.querySelector("[data-ins-scaler]"));
    const iframe = /** @type {HTMLIFrameElement | null} */ (paneEl.querySelector("[data-ins-iframe]"));
    const cursor = /** @type {HTMLElement | null} */ (paneEl.querySelector("[data-ins-cursor]"));
    const scrub = /** @type {HTMLInputElement | null} */ (paneEl.querySelector("[data-ins-scrub]"));
    const clock = paneEl.querySelector("[data-ins-clock]");
    const playBtn = paneEl.querySelector("[data-ins-play]");
    const speedSel = /** @type {HTMLSelectElement | null} */ (paneEl.querySelector("[data-ins-speed]"));
    const skipIdleBox = /** @type {HTMLInputElement | null} */ (paneEl.querySelector("[data-ins-skip-idle]"));
    const audioEl = /** @type {HTMLAudioElement | null} */ (paneEl.querySelector("[data-ins-audio]"));
    activeAudioEl = audioEl;

    function fitScaler() {
      if (!vpWrap || !scaler) return;
      const availW = Math.max(240, vpWrap.clientWidth - 20);
      const availH = Math.max(220, vpWrap.clientHeight - 20);
      const scale = Math.min(1, availW / vpW, availH / vpH);
      scaler.style.transform = `scale(${scale.toFixed(4)})`;
      scaler.style.marginInlineStart = `${Math.round((availW - vpW * scale) / 2)}px`;
      scaler.style.marginBlockStart = `${Math.round((availH - vpH * scale) / 2)}px`;
    }
    fitScaler();

    let nodeMap = new Map();
    let curT = 0;
    let playing = false;
    let appliedIdx = 0;

    function applyEventVisual(ev, showRipple) {
      if (ev.k === "snap" && ev.node && iframe) {
        nodeMap = reconstructDomIntoIframe(iframe, ev.node);
      } else if (ev.k?.startsWith("m:") && iframe) {
        applyMutationToIframe(iframe, nodeMap, ev);
      } else if ((ev.k === "mv" || ev.k === "c") && cursor) {
        cursor.style.opacity = "1";
        cursor.style.left = `${Number(ev.x || 0)}px`;
        cursor.style.top = `${Number(ev.y || 0)}px`;
        if (ev.k === "c" && showRipple && scaler) {
          const rip = document.createElement("span");
          rip.className = `sc-ins-click-ripple${ev.kind === "rage" ? " is-rage" : ev.kind === "dead" ? " is-dead" : ""}`;
          rip.style.left = `${Number(ev.x || 0)}px`;
          rip.style.top = `${Number(ev.y || 0)}px`;
          scaler.appendChild(rip);
          setTimeout(() => rip.remove(), 620);
        }
      } else if (ev.k === "sc" && iframe?.contentWindow) {
        try { iframe.contentWindow.scrollTo(Number(ev.x || 0), Number(ev.y || 0)); } catch { /* ignore */ }
      }
    }

    function updateScrubUi() {
      if (scrub) {
        scrub.value = String(Math.round(curT));
        const pct = Math.max(0, Math.min(100, (curT / maxT) * 100));
        scrub.style.setProperty("--progress", `${pct.toFixed(1)}%`);
      }
      if (clock) clock.textContent = `${fmtMs(curT)} / ${fmtMs(maxT)}`;
    }

    function seekTo(targetMs) {
      curT = Math.max(0, Math.min(maxT, Number(targetMs) || 0));
      nodeMap = new Map();
      appliedIdx = 0;
      let startIdx = 0;
      for (let i = 0; i < events.length; i += 1) {
        if (events[i].k === "snap" && Number(events[i].t || 0) <= curT) startIdx = i;
      }
      if (events[startIdx]?.k === "snap") {
        applyEventVisual(events[startIdx], false);
        appliedIdx = startIdx + 1;
      } else if (snaps[0]) {
        applyEventVisual(snaps[0], false);
      }
      while (appliedIdx < events.length && Number(events[appliedIdx].t || 0) <= curT) {
        applyEventVisual(events[appliedIdx], false);
        appliedIdx += 1;
      }
      if (audioEl) {
        const audioSec = Math.max(0, (curT - audioOffsetMs) / 1000);
        try {
          if (Number.isFinite(audioEl.duration)) {
            audioEl.currentTime = Math.min(audioEl.duration, audioSec);
          } else {
            audioEl.currentTime = audioSec;
          }
        } catch { /* ignore */ }
      }
      updateScrubUi();
    }

    function togglePlay() {
      if (playing) {
        playing = false;
        stopReplayPlayback();
        if (playBtn) playBtn.textContent = "▶ Play";
        return;
      }
      if (curT >= maxT) seekTo(0);
      playing = true;
      if (playBtn) playBtn.textContent = "⏸ Pause";
      const speed = Number(speedSel?.value || 1) || 1;
      if (audioEl) {
        audioEl.playbackRate = speed;
        if (curT >= audioOffsetMs) {
          audioEl.play().catch(() => {});
        }
      }
      let lastTick = performance.now();
      activePlayTimer = setInterval(() => {
        if (!playing) return;
        const now = performance.now();
        const dt = (now - lastTick) * (Number(speedSel?.value || 1) || 1);
        lastTick = now;
        curT = Math.min(maxT, curT + dt);

        // Skip-Idle (> 2s gap fast-forward) when voice audio is not actively playing
        const audioActive = Boolean(audioEl && !audioEl.paused && !audioEl.ended);
        if (studioState.skipIdle && !audioActive && appliedIdx < events.length) {
          const nextT = Number(events[appliedIdx]?.t || 0);
          if (nextT - curT > 2000) {
            curT = Math.max(curT, nextT - 350);
          }
        }

        if (audioEl && audioEl.paused && curT >= audioOffsetMs && curT < audioOffsetMs + (Number(m.audioDurationMs) || maxT)) {
          audioEl.playbackRate = Number(speedSel?.value || 1) || 1;
          audioEl.play().catch(() => {});
        }
        while (appliedIdx < events.length && Number(events[appliedIdx].t || 0) <= curT) {
          applyEventVisual(events[appliedIdx], true);
          appliedIdx += 1;
        }
        updateScrubUi();
        if (curT >= maxT) {
          playing = false;
          stopReplayPlayback();
          if (playBtn) playBtn.textContent = "▶ Replay";
        }
      }, 50);
    }

    const initialSeek = studioState.pendingSeekMs !== null ? studioState.pendingSeekMs : 0;
    studioState.pendingSeekMs = null;
    seekTo(initialSeek);

    playBtn?.addEventListener("click", () => togglePlay());
    scrub?.addEventListener("input", () => seekTo(Number(scrub.value || 0)));
    speedSel?.addEventListener("change", () => {
      if (audioEl) audioEl.playbackRate = Number(speedSel.value || 1) || 1;
    });
    skipIdleBox?.addEventListener("change", () => {
      studioState.skipIdle = Boolean(skipIdleBox.checked);
    });
    paneEl.querySelectorAll("[data-ins-jump]").forEach((btn) => {
      btn.addEventListener("click", () => seekTo(Number(btn.getAttribute("data-ins-jump") || 0)));
    });
    paneEl.querySelectorAll("[data-ins-open-finding]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const fid = btn.getAttribute("data-ins-open-finding");
        if (fid) ui.openRecordDrawer("insights.finding", fid, "details");
      });
    });
    paneEl.querySelectorAll("[data-ins-promote]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const idx = Number(btn.getAttribute("data-ins-promote") || 0);
        const note = notes[idx];
        if (!note) return;
        const slug = String(note.text || "ux-note")
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "")
          .slice(0, 26);
        try {
          await ui.dispatchIntent("insights.logFinding", {
            alias: `#ux-${slug || "note"}-${Math.floor(Date.now() % 1000)}`,
            tag: note.tag || "note",
            pageKey: note.page || m.entryPath || "/",
            summary: note.text || "UX Feedback moment",
            sessionRef: sessionId,
            timestampMs: Number(note.t || 0),
          });
          ui.toast("Promoted UX marker to auditable UX Finding!", "success");
        } catch (err) {
          ui.toast(err?.message || "Could not log UX finding.", "error");
        }
      });
    });
    paneEl.querySelector("[data-ins-del-sess]")?.addEventListener("click", async () => {
      try {
        await storage.deleteStream("sessions", sessionId);
        if (m.audioBlobKey) await storage.deleteBlob(m.audioBlobKey).catch(() => {});
        studioState.selectedSessionId = "";
        ui.toast("Deleted session replay.", "info");
        reloadList();
      } catch (err) {
        ui.toast(err?.message || "Could not delete session.", "error");
      }
    });
  }

  // ---------- Stage Slot 2: Heatmaps (`insights-heatmaps`) ----------
  function mountHeatmapsSlot(rootEl) {
    const host = rootEl.querySelector("[data-ins-heatmaps-host]");
    if (!host) return;

    async function loadAndRender() {
      host.innerHTML = `<p class="page-desc">Aggregating heatmap points from Space storage…</p>`;
      let streams = [];
      let items = [];
      try {
        const [sRes, iRes] = await Promise.all([
          storage.listStreams("sessions", 150),
          storage.listStreamItems("sessions", { kind: "point", limit: 5000 }),
        ]);
        streams = sRes.streams || [];
        items = iRes.items || [];
      } catch (err) {
        host.innerHTML = `<div class="card" style="padding:1rem"><p class="page-desc" style="color:#ef4444">${escHtml(err?.message || "Could not load heatmap.")}</p></div>`;
        return;
      }

      const agg = aggregateHeatmap(streams, items, {
        pageKey: studioState.heatmapPage,
        mode: studioState.heatmapMode,
      });
      studioState.heatmapPage = agg.selectedPage;

      let snapNode = null;
      let vpW = 1280;
      let vpH = 800;
      if (agg.snapshotSessionId) {
        try {
          const snapRes = await storage.getStream("sessions", agg.snapshotSessionId, "events");
          vpW = Math.max(360, Number(snapRes.stream?.meta?.viewportW || 1280));
          vpH = Math.max(360, Number(snapRes.stream?.meta?.viewportH || 800));
          const evs = flattenReplayEvents(snapRes.items || []);
          snapNode = evs.find((e) => e.k === "snap" && e.node)?.node || null;
        } catch { /* ignore */ }
      }

      host.innerHTML = `
        <div class="sc-ins-shell-bar">
          <div class="row-actions-cell" style="flex-wrap:wrap">
            <select data-hm-page aria-label="Select page" style="padding:0.35rem 0.6rem;border-radius:9px;border:1px solid var(--border);background:var(--surface);color:var(--text)">
              ${
                agg.pages.length > 0
                  ? agg.pages
                      .map(
                        (p) =>
                          `<option value="${escHtml(p.pageKey)}"${p.pageKey === agg.selectedPage ? " selected" : ""}>${escHtml(p.pageKey)} (${p.count})</option>`,
                      )
                      .join("")
                  : `<option value="/">/ (0)</option>`
              }
            </select>
            <select data-hm-mode aria-label="Heatmap mode" style="padding:0.35rem 0.6rem;border-radius:9px;border:1px solid var(--border);background:var(--surface);color:var(--text)">
              <option value="click"${studioState.heatmapMode === "click" ? " selected" : ""}>Click Map</option>
              <option value="move"${studioState.heatmapMode === "move" ? " selected" : ""}>Move / Attention</option>
              <option value="scroll"${studioState.heatmapMode === "scroll" ? " selected" : ""}>Scroll Depth</option>
              <option value="rage"${studioState.heatmapMode === "rage" ? " selected" : ""}>Rage & Dead Clicks</option>
            </select>
          </div>
          <div class="row-actions-cell" style="flex-wrap:wrap">
            <label style="display:inline-flex;align-items:center;gap:0.35rem;font-size:0.78rem">
              Opacity
              <input type="range" class="sc-range-slider" data-hm-opacity min="20" max="100" value="${Math.round(studioState.heatmapOpacity * 100)}" style="inline-size:90px" />
            </label>
            <label style="display:inline-flex;align-items:center;gap:0.35rem;font-size:0.78rem">
              Radius
              <input type="range" class="sc-range-slider" data-hm-radius min="14" max="68" value="${studioState.heatmapRadius}" style="inline-size:90px" />
            </label>
            <button type="button" class="btn btn-primary btn-sm" data-hm-live="1">Open Live Overlay</button>
          </div>
        </div>

        <div class="sc-ins-kpi-grid">
          <div class="sc-ins-kpi"><span class="sc-ins-kpi-label">Sessions</span><span class="sc-ins-kpi-val">${agg.sessionCount}</span><span class="sc-ins-kpi-sub">On ${escHtml(agg.selectedPage)}</span></div>
          <div class="sc-ins-kpi"><span class="sc-ins-kpi-label">Clicks</span><span class="sc-ins-kpi-val">${agg.clickCount}</span><span class="sc-ins-kpi-sub">${agg.moveCount} move samples</span></div>
          <div class="sc-ins-kpi"><span class="sc-ins-kpi-label">Rage / Dead</span><span class="sc-ins-kpi-val">${agg.rageClickCount} / ${agg.deadClickCount}</span><span class="sc-ins-kpi-sub">Friction signals</span></div>
          <div class="sc-ins-kpi"><span class="sc-ins-kpi-label">Avg Scroll</span><span class="sc-ins-kpi-val">${agg.avgScrollPct}%</span><span class="sc-ins-kpi-sub">Page depth reached</span></div>
        </div>

        <div class="sc-ins-stage-card">
          <div class="sc-ins-stage-head">
            <strong>Thermal Canvas · ${escHtml(agg.selectedPage)}</strong>
            <span class="activity-meta">${agg.points.length} plotted points</span>
          </div>
          <div class="sc-ins-hm-stage">
            <div class="sc-ins-stage-scaler" data-hm-scaler="1" style="inline-size:${vpW}px;block-size:${vpH}px">
              <iframe class="sc-ins-replay-frame" data-hm-iframe="1" sandbox="allow-same-origin" title="Heatmap Page Backdrop" style="inline-size:${vpW}px;block-size:${vpH}px"></iframe>
              <canvas class="sc-ins-hm-canvas" data-hm-canvas="1"></canvas>
            </div>
          </div>
        </div>

        <div class="sc-ins-funnel-grid">
          <div class="card" style="padding:0.9rem">
            <h3 style="margin:0 0 0.65rem;font-size:0.92rem">Scroll Depth Funnel</h3>
            ${agg.scrollBands
              .map(
                (b) => `<div class="sc-ins-scroll-band">
                  <span class="mono">${b.depthPct}%</span>
                  <div class="sc-ins-scroll-track"><div class="sc-ins-scroll-fill" style="inline-size:${b.reachPct}%"></div></div>
                  <span class="mono" style="text-align:end">${b.reachPct}%</span>
                </div>`,
              )
              .join("")}
          </div>

          <div class="card" style="padding:0.9rem">
            <h3 style="margin:0 0 0.65rem;font-size:0.92rem">Top Clicked Elements</h3>
            ${
              agg.topElements.length === 0
                ? `<p class="page-desc" style="margin:0">No clicks recorded on this page yet.</p>`
                : `<div class="table-wrapper" tabindex="0" role="region" aria-label="Top clicked elements">
                     <table class="data-table">
                       <thead><tr><th>Element</th><th>Label</th><th>Clicks</th><th>Rage</th></tr></thead>
                       <tbody>
                         ${agg.topElements
                           .map(
                             (el) => `<tr>
                               <td class="mono">${escHtml(el.selector)}</td>
                               <td>${escHtml(el.elLabel || "—")}</td>
                               <td class="mono">${el.clicks}</td>
                               <td class="mono">${el.rageClicks}</td>
                             </tr>`,
                           )
                           .join("")}
                       </tbody>
                     </table>
                   </div>`
            }
          </div>
        </div>`;

      const iframe = /** @type {HTMLIFrameElement | null} */ (host.querySelector("[data-hm-iframe]"));
      const canvas = /** @type {HTMLCanvasElement | null} */ (host.querySelector("[data-hm-canvas]"));
      const scaler = /** @type {HTMLElement | null} */ (host.querySelector("[data-hm-scaler]"));
      const stage = host.querySelector(".sc-ins-hm-stage");
      if (snapNode && iframe) {
        reconstructDomIntoIframe(iframe, snapNode);
      }
      if (scaler && stage) {
        const scale = Math.min(1, Math.max(0.35, (stage.clientWidth - 28) / vpW));
        scaler.style.transform = `scale(${scale.toFixed(4)})`;
      }

      const redraw = () => {
        renderThermalCanvas(canvas, agg.points, {
          width: vpW,
          height: vpH,
          radius: studioState.heatmapRadius,
          opacity: studioState.heatmapOpacity,
          mode: studioState.heatmapMode,
          scrollBands: agg.scrollBands,
        });
      };
      redraw();

      host.querySelector("[data-hm-page]")?.addEventListener("change", (e) => {
        studioState.heatmapPage = /** @type {HTMLSelectElement} */ (e.target).value;
        loadAndRender();
      });
      host.querySelector("[data-hm-mode]")?.addEventListener("change", (e) => {
        studioState.heatmapMode = /** @type {HTMLSelectElement} */ (e.target).value;
        loadAndRender();
      });
      host.querySelector("[data-hm-opacity]")?.addEventListener("input", (e) => {
        studioState.heatmapOpacity = Number(/** @type {HTMLInputElement} */ (e.target).value || 72) / 100;
        redraw();
      });
      host.querySelector("[data-hm-radius]")?.addEventListener("input", (e) => {
        studioState.heatmapRadius = Number(/** @type {HTMLInputElement} */ (e.target).value || 34);
        redraw();
      });
      host.querySelector("[data-hm-live]")?.addEventListener("click", () => liveOverlay.open(studioState.heatmapMode));
    }

    loadAndRender();
  }

  // ---------- Stage Slot 3: Recorder Policy, Share UX Test Links & Data Controls (`insights-settings`) ----------
  function buildContextTargets(st) {
    const cellId = encodeURIComponent(String(st?.cellId || "demo"));
    const installed = new Set(st?.installedAppIds || []);
    const targets = [];

    if (installed.has("tour")) {
      targets.push({
        id: "tour",
        label: "Tour Website (Standalone)",
        surface: "tour",
        path: `/tour.html?cell=${cellId}`,
      });
    }
    if (installed.has("site")) {
      targets.push({
        id: "site:home",
        label: `Public Site (/s/${st?.cellId || "demo"})`,
        surface: "site",
        path: `/s/${cellId}`,
      });
      const pages = Object.values(st?.projection?.entities?.["site.page"] || {})
        .filter((p) => p?.data?.archived !== true && p?.data?.status !== "draft" && p?.data?.slug)
        .sort((a, b) => Number(a?.data?.navOrder ?? 99) - Number(b?.data?.navOrder ?? 99));
      for (const p of pages) {
        const slug = String(p.data.slug || "").trim().toLowerCase();
        if (!slug) continue;
        targets.push({
          id: `site:${slug}`,
          label: `Site Page: ${p.data.headline || slug} (/s/${st?.cellId || "demo"}/${slug})`,
          surface: "site",
          path: `/s/${cellId}/${encodeURIComponent(slug)}`,
        });
      }
    }

    targets.push({
      id: "workspace:default",
      label: `Workspace (@${st?.cellId || "demo"})`,
      surface: "workspace",
      path: `/?cell=${cellId}`,
    });

    for (const sh of ui.listShells?.() || []) {
      if (!sh?.id || sh.id === "insights" || sh.id === "site") continue;
      targets.push({
        id: `shell:${sh.id}`,
        label: `Shell: ${sh.label || sh.id}`,
        surface: sh.id === "tour" ? "tour" : "workspace",
        path: `/?cell=${cellId}&shell=${encodeURIComponent(sh.id)}`,
      });
    }
    return targets;
  }

  function mountSettingsSlot(rootEl, st) {
    const host = rootEl.querySelector("[data-ins-settings-host]");
    if (!host) return;
    const policy = getPolicyFromState(st);
    const optedOut = isOptedOutLocally();
    const targets = buildContextTargets(st);
    const isPrivate = (st?.accessMode || "open") !== "open";

    host.innerHTML = `
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr));gap:0.95rem">
        <div class="card" style="padding:1rem;display:flex;flex-direction:column;gap:0.7rem" data-ins-link-builder="1">
          <h3 style="margin:0;font-size:0.98rem">🔗 Share UX Test Link</h3>
          <p class="page-desc" style="margin:0">Send a direct link to any installed surface in this Space. Landing on <code>?ux=1</code> immediately opens the UX Feedback consent card with your optional prompt.</p>
          <label style="display:flex;flex-direction:column;gap:0.28rem;font-size:0.8rem">
            <span>Target Surface</span>
            <select data-ins-link-target style="padding:0.38rem 0.55rem;border-radius:9px;border:1px solid var(--border);background:var(--bg);color:var(--text)">
              ${targets.map((t) => `<option value="${escHtml(t.id)}">${escHtml(t.label)}</option>`).join("")}
            </select>
          </label>
          <label style="display:flex;flex-direction:column;gap:0.28rem;font-size:0.8rem">
            <span>Optional Tester Prompt</span>
            <input type="text" data-ins-link-prompt placeholder="e.g. Try booking a tour stop and think aloud" maxlength="220" style="padding:0.38rem 0.55rem;border-radius:9px;border:1px solid var(--border);background:var(--bg);color:var(--text)" />
          </label>
          <div class="sc-ins-link-preview mono" data-ins-link-preview></div>
          <div data-ins-link-warn style="font-size:0.76rem;color:#d97706"></div>
          <div style="display:flex;flex-wrap:wrap;gap:0.45rem">
            <button type="button" class="btn btn-primary btn-sm" data-ins-link-copy="1">Copy UX Test Link</button>
            <button type="button" class="btn btn-secondary btn-sm" data-ins-link-open="1">Open Preview ↗</button>
          </div>
        </div>

        <form class="card" style="padding:1rem;display:flex;flex-direction:column;gap:0.65rem" data-ins-policy-form="1">
          <h3 style="margin:0;font-size:0.98rem">Space Recorder Policy (Auditable)</h3>
          <p class="page-desc" style="margin:0">Saved as a hash-chained <code>insights.policy</code> record for this Space. Uninstall <strong>Heatmaps, Replays &amp; UX Voice</strong> at any time to disable recording completely.</p>
          <label style="display:flex;align-items:center;gap:0.5rem"><input type="checkbox" name="enabled"${policy.enabled ? " checked" : ""} /> Recording enabled</label>
          <label style="display:flex;align-items:center;gap:0.5rem"><input type="checkbox" name="recordSite"${policy.recordSite ? " checked" : ""} /> Record public /s/ visitor sites &amp; tour guides</label>
          <label style="display:flex;align-items:center;gap:0.5rem"><input type="checkbox" name="recordWorkspace"${policy.recordWorkspace ? " checked" : ""} /> Record workspace UI interactions</label>
          <label style="display:flex;align-items:center;gap:0.5rem"><input type="checkbox" name="captureDom"${policy.captureDom ? " checked" : ""} /> Capture sanitized DOM snapshots &amp; mutations</label>
          <label style="display:flex;align-items:center;gap:0.5rem"><input type="checkbox" name="captureHeatmap"${policy.captureHeatmap ? " checked" : ""} /> Capture click, move &amp; scroll heatmaps</label>
          <label style="display:flex;align-items:center;gap:0.5rem"><input type="checkbox" name="allowUxFeedbackAudio"${policy.allowUxFeedbackAudio ? " checked" : ""} /> Allow opt-in UX Feedback voice audio</label>
          <label style="display:flex;align-items:center;gap:0.5rem"><input type="checkbox" name="maskAllInputs"${policy.maskAllInputs ? " checked" : ""} /> Mask all input &amp; textarea values</label>
          <label style="display:flex;align-items:center;gap:0.5rem">
            Retention cap (10–200 sessions)
            <input type="number" name="maxSessions" min="10" max="200" value="${policy.maxSessions}" style="inline-size:84px;padding:0.28rem 0.45rem;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text)" />
          </label>
          <div>
            <button type="submit" class="btn btn-primary btn-sm">Save Policy</button>
          </div>
        </form>

        <div class="card" style="padding:1rem;display:flex;flex-direction:column;gap:0.75rem">
          <h3 style="margin:0;font-size:0.98rem">Browser Privacy &amp; Erasable Storage</h3>
          <p class="page-desc" style="margin:0">Session streams &amp; audio blobs live in Space-local SQLite — never sent to third-party SaaS and cleanly erasable at any time.</p>
          <label style="display:flex;align-items:center;gap:0.5rem">
            <input type="checkbox" data-ins-opt-out="1"${optedOut ? " checked" : ""} />
            Do-Not-Record this browser locally
          </label>
          <div style="display:flex;flex-wrap:wrap;gap:0.45rem">
            <button type="button" class="btn btn-secondary btn-sm" data-ins-export="1">Export Sessions JSON</button>
            <button type="button" class="btn btn-danger btn-sm" data-ins-clear-all="1">Erase All Streams &amp; Audio</button>
          </div>
        </div>
      </div>`;

    const targetSel = /** @type {HTMLSelectElement | null} */ (host.querySelector("[data-ins-link-target]"));
    const promptInput = /** @type {HTMLInputElement | null} */ (host.querySelector("[data-ins-link-prompt]"));
    const previewEl = host.querySelector("[data-ins-link-preview]");
    const warnEl = host.querySelector("[data-ins-link-warn]");
    const copyBtn = host.querySelector("[data-ins-link-copy]");
    const openBtn = host.querySelector("[data-ins-link-open]");

    const computeShareUrl = () => {
      const t = targets.find((x) => x.id === targetSel?.value) || targets[0];
      const u = new URL(t.path, location.origin);
      u.searchParams.set("ux", "1");
      const pr = String(promptInput?.value || "").trim().slice(0, 220);
      if (pr) u.searchParams.set("ux_prompt", pr);
      return { url: u.toString(), target: t };
    };

    const refreshPreview = () => {
      const { url, target } = computeShareUrl();
      if (previewEl) previewEl.textContent = url;
      if (warnEl) {
        const warns = [];
        if (!policy.allowUxFeedbackAudio) {
          warns.push("UX Feedback voice mode is disabled in Recorder Policy.");
        }
        if (!policy.enabled) {
          warns.push("Recording is disabled in Recorder Policy.");
        } else if ((target.surface === "site" || target.surface === "tour") && !policy.recordSite) {
          warns.push("Site/Tour recording is paused in Recorder Policy.");
        } else if (target.surface === "workspace" && !policy.recordWorkspace) {
          warns.push("Workspace recording is paused in Recorder Policy.");
        }
        if (isPrivate) {
          warns.push("This Space is restricted — append a #token=<invite> grant for external testers.");
        }
        warnEl.textContent = warns.join(" ");
      }
    };
    refreshPreview();
    targetSel?.addEventListener("change", refreshPreview);
    promptInput?.addEventListener("input", refreshPreview);
    copyBtn?.addEventListener("click", () => {
      const { url } = computeShareUrl();
      ui.copyTextWithFeedback(url, copyBtn, "Copied!");
    });
    openBtn?.addEventListener("click", () => {
      const { url } = computeShareUrl();
      window.open(url, "_blank", "noopener");
    });

    host.querySelector("[data-ins-policy-form]")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(/** @type {HTMLFormElement} */ (e.target));
      try {
        await ui.dispatchIntent("insights.updatePolicy", {
          enabled: fd.get("enabled") === "on",
          recordSite: fd.get("recordSite") === "on",
          recordWorkspace: fd.get("recordWorkspace") === "on",
          captureDom: fd.get("captureDom") === "on",
          captureHeatmap: fd.get("captureHeatmap") === "on",
          allowUxFeedbackAudio: fd.get("allowUxFeedbackAudio") === "on",
          maskAllInputs: fd.get("maskAllInputs") === "on",
          maxSessions: Number(fd.get("maxSessions") || 60),
        });
        ui.toast("Recorder policy updated.", "success");
      } catch (err) {
        ui.toast(err?.message || "Could not save policy.", "error");
      }
    });

    host.querySelector("[data-ins-opt-out]")?.addEventListener("change", (e) => {
      const checked = Boolean(/** @type {HTMLInputElement} */ (e.target).checked);
      setOptedOutLocally(checked);
      syncRecorderLifecycle(ui.getState());
      ui.toast(checked ? "Local browser recording paused." : "Local browser recording re-enabled.", "info");
    });

    host.querySelector("[data-ins-export]")?.addEventListener("click", async () => {
      try {
        const res = await storage.listStreams("sessions", 200);
        const blob = new Blob([JSON.stringify(res.streams || [], null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `insights-sessions-${ui.getState()?.cellId || "space"}.json`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } catch (err) {
        ui.toast(err?.message || "Export failed.", "error");
      }
    });

    host.querySelector("[data-ins-clear-all]")?.addEventListener("click", async () => {
      try {
        await Promise.all([storage.clearNamespace("sessions"), storage.clearBlobs()]);
        studioState.streams = [];
        studioState.selectedSessionId = "";
        ui.toast("Erased all session streams and voice blobs for this Space.", "info");
      } catch (err) {
        ui.toast(err?.message || "Could not erase streams.", "error");
      }
    });
  }

  // Register Declarative Shell Stage Slots matching `src/apps/insights.ts`
  ui.registerStageSlot("insights-replays", {
    render: () => `<div data-ins-replays-host="1"></div>`,
    mount: (rootEl) => mountReplaysSlot(rootEl),
  });
  ui.registerStageSlot("insights-heatmaps", {
    render: () => `<div data-ins-heatmaps-host="1"></div>`,
    mount: (rootEl) => mountHeatmapsSlot(rootEl),
  });
  ui.registerStageSlot("insights-settings", {
    render: () => `<div data-ins-settings-host="1"></div>`,
    mount: (rootEl, st) => mountSettingsSlot(rootEl, st),
  });

  // Cross-App Integration 1: Custom Inspector Hero for `insights.finding` (jump straight to Replay timestamp or Heatmap!)
  ui.registerInspectorRenderer("insights.finding", (rec) => {
    const sid = String(rec?.data?.sessionRef || "").trim();
    const tsMs = Math.max(0, Number(rec?.data?.timestampMs || 0));
    const pageKey = String(rec?.data?.pageKey || "/");
    return {
      html: `<div class="sc-ins-hero-card">
        <div style="display:flex;flex-direction:column;gap:0.2rem">
          <strong style="font-size:0.86rem">Linked Session Evidence</strong>
          <span class="activity-meta mono">${escHtml(pageKey)}${sid ? ` · ${escHtml(sid.slice(0, 14))} @ ${escHtml(fmtMs(tsMs))}` : " · Manual finding"}</span>
        </div>
        <div class="row-actions-cell" style="flex-wrap:wrap">
          ${sid ? `<button type="button" class="btn btn-primary btn-sm" data-ins-hero-watch="1">▶ Watch Replay at ${escHtml(fmtMs(tsMs))}</button>` : ""}
          <button type="button" class="btn btn-secondary btn-sm" data-ins-hero-hm="1">Open Heatmap</button>
        </div>
      </div>`,
      mount(heroEl) {
        heroEl.querySelector("[data-ins-hero-watch]")?.addEventListener("click", () => openReplayAt(sid, tsMs));
        heroEl.querySelector("[data-ins-hero-hm]")?.addEventListener("click", () => {
          studioState.heatmapPage = pageKey;
          ui.closeRecordDrawer?.();
          ui.switchShell("insights", false, "heatmaps");
        });
      },
    };
  });

  // Cross-App Integration 2: Recorded Sessions section inside `core.contact` and `devices.endpoint` drawers
  ui.registerRecordSection("insights.sessions", {
    order: 35,
    shouldShow: ({ entityId, state: st }) =>
      Boolean(st?.installedAppIds?.includes("insights")) &&
      (entityId === "core.contact" || entityId === "devices.endpoint"),
    render: ({ entityId }) => `
      <div class="drawer-section" style="margin-block-start:0.85rem">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;margin-block-end:0.45rem">
          <strong style="font-size:0.85rem">${entityId === "devices.endpoint" ? "Recorded Device Sessions" : "Recorded Sessions & Voice UX"}</strong>
          <button type="button" class="btn btn-secondary btn-sm" data-ins-sec-all="1">All Replays →</button>
        </div>
        <div class="sc-ins-drawer-list" data-ins-sec-list="1">
          <p class="page-desc" style="margin:0">Loading matching sessions…</p>
        </div>
      </div>`,
    mount: async (slotEl, { entityId, rec, state: st }) => {
      slotEl.querySelector("[data-ins-sec-all]")?.addEventListener("click", () => {
        ui.closeRecordDrawer?.();
        ui.switchShell("insights", false, "replays");
      });
      const listEl = slotEl.querySelector("[data-ins-sec-list]");
      if (!listEl || !rec) return;
      try {
        const res = await storage.listStreams("sessions", 100);
        const all = res.streams || [];
        const contactAlias = ui.normalizeAlias(rec.data?.alias, "");
        const deviceDid = String(rec.data?.deviceDid || "").trim();
        const ownerAlias = ui.normalizeAlias(rec.data?.ownerAlias, "");
        const matched = all.filter((s) => {
          const m = s.meta || {};
          if (entityId === "devices.endpoint") {
            if (deviceDid && m.deviceDid === deviceDid) return true;
            return Boolean(!deviceDid && ownerAlias && ui.normalizeAlias(m.actorAlias, "") === ownerAlias);
          }
          return Boolean(contactAlias && ui.normalizeAlias(m.actorAlias, "") === contactAlias);
        });
        if (matched.length === 0) {
          listEl.innerHTML = `<p class="page-desc" style="margin:0">No recorded sessions linked yet.</p>`;
          return;
        }
        listEl.innerHTML = matched
          .slice(0, 6)
          .map((s) => {
            const m = s.meta || {};
            const live = isStreamLiveNow(s, st);
            return `<div class="sc-ins-drawer-row">
              <div style="display:flex;flex-wrap:wrap;align-items:center;gap:0.35rem">
                ${live ? `<span class="sc-ins-live-pill"><span class="sc-ins-live-dot" aria-hidden="true"></span>Live</span>` : ""}
                <span class="badge">${escHtml(m.surface || "workspace")}</span>
                <span class="mono">${escHtml(m.entryPath || "/")}</span>
                <span class="activity-meta">${escHtml(fmtMs(m.durationMs))} · ${Number(m.clickCount || 0)} clicks</span>
                ${m.hasAudio ? `<span class="badge" style="background:color-mix(in srgb,#ec4899 16%,var(--surface));color:#ec4899">🎙 ${escHtml(fmtMs(m.audioDurationMs))}</span>` : ""}
              </div>
              <button type="button" class="btn btn-primary btn-sm" data-ins-sec-watch="${escHtml(s.streamKey)}">▶ Watch</button>
            </div>`;
          })
          .join("");
        listEl.querySelectorAll("[data-ins-sec-watch]").forEach((btn) => {
          btn.addEventListener("click", () => openReplayAt(btn.getAttribute("data-ins-sec-watch") || "", 0));
        });
      } catch {
        listEl.innerHTML = `<p class="page-desc" style="margin:0">Could not load sessions.</p>`;
      }
    },
  });

  // Cross-App Integration 3: Space Canvas Widget + Split Canvas Tiling Block (`insights-pulse`)
  const renderPulseHtml = (st) => {
    const findings = Object.values(st?.projection?.entities?.["insights.finding"] || {});
    const openFindings = findings.filter((f) => f.data?.status !== "resolved").length;
    const livePresence = (st?.presence || []).length;
    const recInfo = recorder.getInfo();
    return `
      <div style="display:flex;flex-direction:column;gap:0.65rem">
        <div style="display:flex;flex-wrap:wrap;gap:0.55rem;align-items:center">
          <span class="sc-ins-live-pill"><span class="sc-ins-live-dot" aria-hidden="true"></span>${livePresence} online</span>
          <span class="badge ${openFindings > 0 ? "badge-warn" : "badge-ok"}">${openFindings} open UX finding${openFindings === 1 ? "" : "s"}</span>
          <span class="activity-meta mono">${recInfo.running ? `Recording ${escHtml(recInfo.sessionId.slice(0, 10))}` : "Recorder paused"}</span>
        </div>
        <div class="row-actions-cell" style="flex-wrap:wrap">
          <button type="button" class="btn btn-primary btn-sm" data-ins-cw-replays="1">Replays</button>
          <button type="button" class="btn btn-secondary btn-sm" data-ins-cw-hm="1">Heatmaps</button>
          <button type="button" class="btn btn-secondary btn-sm" data-ins-cw-uxfb="1">🎙 UX Feedback</button>
        </div>
      </div>`;
  };
  const mountPulseEl = (el) => {
    el.querySelector("[data-ins-cw-replays]")?.addEventListener("click", () => ui.switchShell("insights", false, "replays"));
    el.querySelector("[data-ins-cw-hm]")?.addEventListener("click", () => ui.switchShell("insights", false, "heatmaps"));
    el.querySelector("[data-ins-cw-uxfb]")?.addEventListener("click", () => uxFeedback.open());
  };

  ui.registerCanvasWidget("insights-pulse", {
    title: "Insights & UX Feedback",
    accent: "#ec4899",
    span: "normal",
    order: 52,
    focusView: "entity:insights.finding",
    appliesTo: (st) => Boolean(st?.installedAppIds?.includes("insights")),
    render: (st) => renderPulseHtml(st),
    mount: (el) => mountPulseEl(el),
  });

  ui.registerBlockRenderer("insights-pulse", {
    label: "Insights & UX Pulse",
    appliesTo: (st) => Boolean(st?.installedAppIds?.includes("insights")),
    render: () => renderPulseHtml(ui.getState()),
    mount: (el) => mountPulseEl(el),
  });

  ui.registerInboxProvider("insights", (state, push) => {
    const intents = state.schema?.intents || {};
    const findings = Object.values(state.projection?.entities?.["insights.finding"] || {})
      .filter((f) => f.data?.status === "open")
      .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")))
      .slice(0, 4);
    for (const f of findings) {
      const isBug = f.data?.tag === "bug";
      push({
        id: `insights:finding:${f.id}`,
        key: `insights:finding:${f.id}:${f.data?.status}`,
        priority: isBug ? "todo" : "review",
        score: isBug ? 72 : 52,
        entityId: "insights.finding",
        recordId: f.id,
        entityLabel: "UX Findings",
        title: `${f.data?.tag || "finding"}: ${f.data?.alias || f.id}`,
        reason: `${f.data?.pageKey || "/"} — ${String(f.data?.summary || "").slice(0, 96)}`,
        meta: String(f.data?.tag || "open"),
        primaryAction: intents["insights.resolveFinding"]
          ? { label: "Resolve", intentId: "insights.resolveFinding", prefill: { findingId: f.id, status: "resolved" } }
          : { label: "Open Insights", switchShell: "insights", switchTab: "findings" },
        secondaryNav: "entity:insights.finding",
      });
    }
  });

  // Start immediately if `insights` is already installed in the active Space
  syncRecorderLifecycle(ui.getState());
}

// ---------- Standalone Mount (e.g. public/tour.html when `insights` is installed in that Space) ----------
export function mountStandaloneInsights(opts) {
  injectStandaloneStyle();
  const cellId = encodeURIComponent(String(opts?.cellId || "demo"));
  const base = `/api/cells/${cellId}/apps/insights`;
  const getHeaders = () => ({ ...(opts?.getAuthHeaders?.() || {}) });

  const standaloneStorage = {
    async appendStream(namespace, streamKey, body, fetchOpts = {}) {
      const res = await fetch(`${base}/streams/${encodeURIComponent(namespace)}/${encodeURIComponent(streamKey)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getHeaders() },
        body: JSON.stringify(body),
        keepalive: Boolean(fetchOpts.keepalive),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) throw new Error(json.error || "Could not append stream.");
      return json;
    },
    async uploadBlob(blobKey, blob, uploadOpts = {}) {
      const mime = uploadOpts.mime || blob?.type || "application/octet-stream";
      const headers = { "Content-Type": mime, "X-Blob-Mime": mime, ...getHeaders() };
      if (uploadOpts.meta) headers["X-Blob-Meta"] = JSON.stringify(uploadOpts.meta);
      const res = await fetch(`${base}/blobs/${encodeURIComponent(blobKey)}`, {
        method: "POST",
        headers,
        body: blob,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) throw new Error(json.error || "Could not upload audio blob.");
      return json;
    },
  };

  const policy = getPolicyFromRaw(opts?.policy);
  const surface = opts?.surface || "tour";

  const recorder = createSessionRecorder({
    getStorage: () => standaloneStorage,
    getSurface: () => surface,
    getPageKey: () => opts?.getPageKey?.() || location.pathname,
    getActorAlias: () => opts?.getActorAlias?.() || "@traveler",
    getPolicy: () => policy,
  });

  const uxFeedback = createUxFeedbackController({
    recorder,
    getStorage: () => standaloneStorage,
    getPolicy: () => policy,
    onWatchReplay: null,
    onToast: typeof opts?.toast === "function" ? opts.toast : null,
  });

  if (isPolicySurfaceAllowed(policy, surface) && !isOptedOutLocally()) {
    recorder.start();
  }
  window.addEventListener("sc:standalone-nav", (ev) => {
    const pageKey = /** @type {CustomEvent} */ (ev).detail?.pageKey;
    if (pageKey) recorder.onNavigation(pageKey);
  });

  if (policy.allowUxFeedbackAudio && !document.querySelector("[data-sc-standalone-uxfb-fab]")) {
    const fab = document.createElement("button");
    fab.type = "button";
    fab.className = "sc-uxfb-fab";
    fab.setAttribute("data-sc-no-record", "1");
    fab.setAttribute("data-sc-standalone-uxfb-fab", "1");
    fab.textContent = "🎙 UX Feedback";
    fab.addEventListener("click", () => uxFeedback.open());
    document.body.appendChild(fab);
  }

  // Exact context auto-open when arriving via ?ux=1 (respects policy & local opt-out)
  const lp = readUxLinkParams();
  if (lp.enabled && policy.allowUxFeedbackAudio && !isOptedOutLocally()) {
    setTimeout(() => {
      uxFeedback.open({ prompt: lp.prompt });
    }, 260);
  }

  return { recorder, uxFeedback };
}

// Auto-register when loaded inside the Layer-7 Sovereign Cell Host
if (typeof window !== "undefined" && window.SovereignCellUI) {
  initHostInsights(window.SovereignCellUI);
}

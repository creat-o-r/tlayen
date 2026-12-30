// Layer 7 Core Browser Module: Sandboxed Third-Party App Frame (<sc-sandbox-frame>)
// Isolates external apps inside strict sandboxed iframes with explicit intent allowlists.

export function parseSafeSandboxUrl(rawSrc) {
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

export function defineSandboxFrameElement({ getState, escapeHtml, dispatchIntent }) {
  if (customElements.get("sc-sandbox-frame")) return;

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
      const state = getState();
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
        const state = getState();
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

  customElements.define("sc-sandbox-frame", ScSandboxFrame);
}

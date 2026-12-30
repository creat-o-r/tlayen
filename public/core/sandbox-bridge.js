/**
 * Sandboxed External App Micro-Frontend Bridge (`public/core/sandbox-bridge.js`)
 *
 * Mounts untrusted third-party apps inside `<iframe sandbox="allow-scripts">`
 * (never `allow-same-origin`) and exposes a strict, capability-scoped
 * `postMessage` RPC bridge bound to a per-frame cryptographic nonce and
 * `event.source === iframe.contentWindow`.
 *
 * Zero dependencies — works identically on Cloudflare Workers, Node, Bun,
 * Deno, and pure static hosts.
 */

export const SANDBOX_PROTOCOL = "sovereign-cell-sandbox/v1";

function randomNonce() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `sbx_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
}

export function createSandboxMessageHandler(opts) {
  const {
    nonce,
    expectedSource,
    policy,
    handlers = {},
    reply = () => {},
  } = opts || {};

  const capSet = new Set(Array.isArray(policy?.allowedCapabilities) ? policy.allowedCapabilities : []);
  const intentSet = new Set(Array.isArray(policy?.allowedIntents) ? policy.allowedIntents : []);
  const entitySet = new Set(Array.isArray(policy?.allowedEntities) ? policy.allowedEntities : []);

  return async function handleMessage(event) {
    if (!event || (expectedSource && event.source !== expectedSource)) return { handled: false };
    const msg = event.data;
    if (!msg || typeof msg !== "object" || msg.protocol !== SANDBOX_PROTOCOL) return { handled: false };
    if (msg.nonce !== nonce) return { handled: false };

    const reqId = msg.reqId;
    const method = String(msg.method || "");
    const params = msg.params && typeof msg.params === "object" ? msg.params : {};
    const respond = (body) => reply({ protocol: SANDBOX_PROTOCOL, nonce, reqId, ...body });

    try {
      if (method === "hello") {
        respond({
          ok: true,
          appRef: policy?.appRef || "",
          capabilities: Array.from(capSet),
          allowedIntents: Array.from(intentSet),
          allowedEntities: Array.from(entitySet),
        });
        return { handled: true };
      }

      if (method === "getProjection") {
        if (!capSet.has("read:projection")) {
          respond({ ok: false, error: 'Capability "read:projection" denied.' });
          return { handled: true };
        }
        const full = (await handlers.getProjection?.()) || { entities: {}, registers: {} };
        const filteredEntities = {};
        for (const [eid, recs] of Object.entries(full.entities || {})) {
          if (entitySet.size === 0 || entitySet.has(eid)) {
            filteredEntities[eid] = recs;
          }
        }
        const registers = capSet.has("read:registers") ? full.registers || {} : {};
        respond({ ok: true, projection: { entities: filteredEntities, registers } });
        return { handled: true };
      }

      if (method === "dispatchIntent") {
        if (!capSet.has("write:intent")) {
          respond({ ok: false, error: 'Capability "write:intent" denied.' });
          return { handled: true };
        }
        const intentId = String(params.intentId || "").trim();
        if (!intentId || !intentSet.has(intentId)) {
          respond({ ok: false, error: `Intent "${intentId}" is not permitted by app manifest.` });
          return { handled: true };
        }
        const result = await handlers.dispatchIntent?.(intentId, params.payload || {}, params.opts || {});
        respond({ ok: true, result });
        return { handled: true };
      }

      if (method === "sendEnvelope") {
        if (!capSet.has("write:envelope")) {
          respond({ ok: false, error: 'Capability "write:envelope" denied.' });
          return { handled: true };
        }
        const result = await handlers.sendEnvelope?.(params);
        respond({ ok: true, result });
        return { handled: true };
      }

      if (method === "toast") {
        if (!capSet.has("ui:toast")) {
          respond({ ok: false, error: 'Capability "ui:toast" denied.' });
          return { handled: true };
        }
        handlers.toast?.(String(params.message || "").slice(0, 240), String(params.kind || "info"));
        respond({ ok: true });
        return { handled: true };
      }

      respond({ ok: false, error: `Unknown sandbox RPC method "${method}".` });
      return { handled: true };
    } catch (err) {
      respond({ ok: false, error: err instanceof Error ? err.message : String(err) });
      return { handled: true };
    }
  };
}

export function mountSandboxedApp(container, opts) {
  const { src, srcdoc, policy, handlers = {}, title } = opts || {};
  if (!container || typeof document === "undefined") {
    throw new Error("mountSandboxedApp requires a DOM container.");
  }
  const nonce = randomNonce();
  const iframe = document.createElement("iframe");
  iframe.setAttribute("sandbox", policy?.sandboxAttr || "allow-scripts");
  iframe.setAttribute("referrerpolicy", "no-referrer");
  iframe.setAttribute("data-sc-sandbox-app", String(policy?.appRef || "external"));
  iframe.title = String(title || policy?.appRef || "Sandboxed Sovereign Cell App");
  iframe.style.cssText = "width:100%;min-height:240px;border:0;display:block;background:transparent;";
  if (typeof srcdoc === "string") {
    iframe.srcdoc = srcdoc;
  } else if (typeof src === "string" && src.trim()) {
    iframe.src = src;
  }

  const onMessage = createSandboxMessageHandler({
    nonce,
    expectedSource: null,
    policy,
    handlers,
    reply: (payload) => iframe.contentWindow?.postMessage(payload, "*"),
  });

  const wrappedListener = (event) => {
    if (event.source !== iframe.contentWindow) return;
    void onMessage(event);
  };

  window.addEventListener("message", wrappedListener);
  container.appendChild(iframe);

  const initFrame = () => {
    iframe.contentWindow?.postMessage(
      {
        protocol: SANDBOX_PROTOCOL,
        nonce,
        method: "init",
        appRef: policy?.appRef || "",
        capabilities: policy?.allowedCapabilities || [],
      },
      "*",
    );
  };
  iframe.addEventListener("load", initFrame);

  return {
    iframe,
    nonce,
    destroy() {
      iframe.removeEventListener("load", initFrame);
      window.removeEventListener("message", wrappedListener);
      iframe.remove();
    },
  };
}

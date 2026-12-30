// Access & Devices — "This device" status, Waiting Room approvals, preset invite links,
// multi-device @handle keys, 4-tier live sessions, and privacy-safe access activity log.
// Manifest-driven Layer 7 ES module loaded dynamically from the installed app schema.

/** @type {any} */
let _scopedUi = null;
function getUI() {
  return _scopedUi;
}

const DEVICES_CSS = `
.dev-shell { display: flex; flex-direction: column; gap: 1rem; min-inline-size: 0; }
.dev-tabs { display: flex; flex-wrap: wrap; gap: 0.4rem; }
.dev-tab-btn {
  display: inline-flex; align-items: center; gap: 0.35rem;
  border: 1px solid var(--border); border-radius: 999px;
  background: var(--surface); color: var(--text);
  padding: 0.38rem 0.85rem; font-size: 0.82rem; font-weight: 650;
  cursor: pointer;
}
.dev-tab-btn[aria-pressed="true"] {
  background: var(--brand); border-color: var(--brand); color: #fff;
}
.dev-tab-count {
  font-size: 0.7rem; font-weight: 800; line-height: 1;
  padding: 0.14rem 0.42rem; border-radius: 999px;
  background: color-mix(in srgb, #f59e0b 24%, transparent); color: #b45309;
}
.dev-tab-btn[aria-pressed="true"] .dev-tab-count {
  background: rgba(255, 255, 255, 0.24); color: #fff;
}
.dev-card {
  border: 1px solid var(--border);
  border-radius: 16px;
  background: var(--surface);
  padding: 1rem 1.1rem;
  display: flex;
  flex-direction: column;
  gap: 0.7rem;
  min-inline-size: 0;
}
.dev-hero {
  background: linear-gradient(135deg, color-mix(in srgb, #0f766e 9%, var(--surface)) 0%, var(--surface) 65%);
}
.dev-alert-card {
  border-color: color-mix(in srgb, #f59e0b 55%, var(--border));
  background: color-mix(in srgb, #f59e0b 6%, var(--surface));
}
.dev-row-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem 0.75rem; }
.dev-title { margin: 0; font-size: 1.05rem; }
.dev-meta { font-size: 0.78rem; color: var(--muted); overflow-wrap: anywhere; }
.dev-list { display: flex; flex-direction: column; gap: 0.5rem; margin: 0; padding: 0; list-style: none; }
.dev-item {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 0.75rem;
  padding: 0.65rem 0.75rem;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--surface-alt);
}
.dev-item-main { display: flex; align-items: center; gap: 0.6rem; min-inline-size: 0; flex: 1 1 14rem; }
.dev-icon {
  inline-size: 2.1rem; block-size: 2.1rem; border-radius: 10px;
  display: grid; place-items: center; flex-shrink: 0;
  background: color-mix(in srgb, #0f766e 16%, var(--surface)); color: #0f766e; font-weight: 800;
}
.dev-icon-warn {
  background: color-mix(in srgb, #f59e0b 18%, var(--surface)); color: #b45309;
}
.dev-actions { display: flex; flex-wrap: wrap; gap: 0.35rem; align-items: center; }
.dev-online-dot {
  display: inline-block; inline-size: 0.5rem; block-size: 0.5rem; border-radius: 50%;
  background: var(--success); margin-inline-end: 0.3rem;
}
.dev-note { font-size: 0.8rem; color: var(--muted); margin: 0; }
.dev-table { inline-size: 100%; border-collapse: collapse; font-size: 0.84rem; }
.dev-table th, .dev-table td { text-align: start; padding: 0.45rem 0.55rem; border-block-end: 1px solid var(--border); }
.dev-actions .btn-danger { background: var(--danger-bg); color: var(--danger); border-color: currentColor; }
.dev-presets { display: grid; grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr)); gap: 0.55rem; }
.dev-preset-btn {
  display: flex; flex-direction: column; align-items: flex-start; gap: 0.2rem;
  text-align: start; padding: 0.7rem 0.8rem;
  border: 1px solid var(--border); border-radius: 12px;
  background: var(--surface-alt); color: var(--text); cursor: pointer;
}
.dev-preset-btn:hover { border-color: var(--brand); background: var(--surface); }
.dev-preset-name { font-weight: 700; font-size: 0.86rem; }
.dev-preset-desc { font-size: 0.74rem; color: var(--muted); line-height: 1.3; }
.dev-secret-box {
  display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem;
  padding: 0.65rem 0.75rem; border-radius: 12px;
  border: 1px dashed color-mix(in srgb, #f59e0b 65%, var(--border));
  background: color-mix(in srgb, #f59e0b 8%, var(--surface));
}
.dev-secret-val { flex: 1 1 12rem; font-size: 0.76rem; overflow-wrap: anywhere; }
.dev-filters { display: flex; flex-wrap: wrap; gap: 0.35rem; }
`;

const FORM_ICON = { desktop: "D", mobile: "M", tablet: "T", pwa: "A", cli: ">", bridge: "B" };

const PRESET_CARDS = [
  {
    id: "invite_single",
    name: "1:1 Invite",
    desc: "1 device, 7-day expiry. Alerts if forwarded.",
    scopes: ["write"],
  },
  {
    id: "invite_group",
    name: "Open Group Link",
    desc: "Up to 25 devices, 48-hour expiry.",
    scopes: ["write"],
  },
  {
    id: "waiting_room",
    name: "Waiting Room Link",
    desc: "Holds new devices until you approve.",
    scopes: ["write"],
  },
  {
    id: "pair_device",
    name: "Pair My Device",
    desc: "15-minute link requiring approval.",
    scopes: ["admin"],
  },
  {
    id: "automation",
    name: "Automation / MCP",
    desc: "Long-lived secret, tracked separately.",
    scopes: ["write"],
  },
];

const uiState = {
  activeTab: "devices", // devices | invites | sessions | activity
  logFilter: "all", // all | alerts | unknown | exports | automation
  logLoadedFor: "",
  logLoading: false,
  logError: "",
  logEntries: [],
  mintedLink: "",
  mintedPreset: "",
  mintedLabel: "",
  mintedSecret: "",
};

function shortId(v, n = 14) {
  const s = String(v || "");
  return s.length > n ? `${s.slice(0, n)}…` : s;
}

function formatWhen(iso) {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  } catch {
    return String(iso).slice(0, 16);
  }
}

function collectContext(ui, state) {
  const myId = ui.getCryptoIdentity?.() || null;
  const myDid = myId?.did || "";
  const myKey = myId?.pubKeyToken || "";
  const myHandle = ui.normalizeAlias(state.alias || "", "");
  const endpoints = Object.values(state.projection?.entities?.["devices.endpoint"] || {});
  const presence = state.presence || [];
  const tokens = state.tokens || [];
  const onlineByDevice = new Map();
  for (const p of presence) {
    if (!p.deviceId) continue;
    onlineByDevice.set(p.deviceId, (onlineByDevice.get(p.deviceId) || 0) + 1);
  }
  const myContact = myHandle ? ui.findContactByHandle(myHandle) : null;
  const myEndpoints = endpoints.filter(
    (ep) => ui.normalizeAlias(ep.data?.ownerAlias || "", "") === myHandle,
  );
  const thisEndpoint = endpoints.find(
    (ep) =>
      String(ep.data?.deviceDid || "") === myDid &&
      ui.normalizeAlias(ep.data?.ownerAlias || "", "") === myHandle,
  );
  const pinnedKey = String(myContact?.data?.signingPubKey || "").trim();
  const trustedKeys = new Set(
    myEndpoints
      .filter((ep) => ep.data?.trustStatus === "trusted" && ep.data?.signingPubKey)
      .map((ep) => String(ep.data.signingPubKey).trim()),
  );
  if (pinnedKey) trustedKeys.add(pinnedKey);
  const handleHasKeys = trustedKeys.size > 0;
  const thisKeyTrusted = Boolean(myKey && trustedKeys.has(myKey));

  const waitingRoomRequests = [];
  for (const t of tokens) {
    if (t.revokedAt) continue;
    for (const req of t.pendingDevices || []) {
      waitingRoomRequests.push({
        tokenId: t.id,
        tokenLabel: t.label || "Invite link",
        ...req,
      });
    }
  }
  const alerts = state.accessAlerts || ui.getAccessAlerts?.() || null;
  return {
    myId,
    myDid,
    myKey,
    myHandle,
    endpoints,
    presence,
    tokens,
    onlineByDevice,
    myEndpoints,
    thisEndpoint,
    handleHasKeys,
    thisKeyTrusted,
    waitingRoomRequests,
    alerts,
  };
}

function trustBadge(status, esc) {
  const s = String(status || "trusted");
  const cls = s === "trusted" ? "badge badge-ok" : s === "pending" ? "badge badge-warn" : "badge badge-danger";
  const label = s === "trusted" ? "Trusted" : s === "pending" ? "Pending approval" : "Revoked";
  return `<span class="${cls}">${esc(label)}</span>`;
}

function tierBadge(tier, esc) {
  const t = String(tier || "unknown");
  if (t === "trusted") return `<span class="badge badge-ok">Trusted</span>`;
  if (t === "automation") return `<span class="badge">Automation</span>`;
  if (t === "pending") return `<span class="badge badge-warn">Pending</span>`;
  return `<span class="badge badge-warn">${esc("Unverified")}</span>`;
}

function renderTabs(ui, ctx) {
  const esc = ui.escapeHtml;
  const pendingCount =
    ctx.waitingRoomRequests.length +
    ctx.myEndpoints.filter((ep) => ep.data?.trustStatus === "pending").length;
  const unknownLive = ctx.presence.filter((p) => !p.pendingApproval && (p.tier || "unknown") === "unknown").length;
  const alertCount = Number(ctx.alerts?.badgeCount || 0);
  const tabs = [
    { id: "devices", label: "Devices", count: pendingCount },
    { id: "invites", label: "Invites & Links", count: 0 },
    { id: "sessions", label: "Live Sessions", count: unknownLive },
    { id: "activity", label: "Activity & Alerts", count: alertCount },
  ];
  return `
    <div class="dev-tabs" role="group" aria-label="Access and device views">
      ${tabs
        .map(
          (t) => `<button type="button" class="dev-tab-btn" data-dev-tab="${esc(t.id)}" aria-pressed="${uiState.activeTab === t.id ? "true" : "false"}">
            <span>${esc(t.label)}</span>
            ${t.count > 0 ? `<span class="dev-tab-count">${esc(String(t.count))}</span>` : ""}
          </button>`,
        )
        .join("")}
    </div>`;
}

function renderThisDevice(ui, ctx) {
  const esc = ui.escapeHtml;
  const hints = ui.getDeviceHints?.() || { platformLabel: "Browser", formFactor: "desktop" };
  const ep = ctx.thisEndpoint;
  const status = ep ? String(ep.data?.trustStatus || "trusted") : "";
  const tabsHere = ctx.onlineByDevice.get(ctx.myDid) || 1;

  let actionHtml = "";
  let explainer = "";
  const isGuest = !ctx.myHandle || Boolean(ui.isGuestAlias?.(ctx.myHandle));
  if (isGuest) {
    explainer = "Sign in with an @handle first, then register this browser to it.";
    actionHtml = `<button type="button" class="btn btn-primary btn-sm" data-dev-open-join="1">Sign in / Claim @handle</button>`;
  } else if (!ctx.myId) {
    explainer = "This browser can't create device keys (WebCrypto unavailable), so it can't be registered.";
  } else if (!ep) {
    if (ctx.handleHasKeys && !ctx.thisKeyTrusted) {
      explainer = `${ctx.myHandle} already has trusted devices. This device will be added as pending until you approve it from one of them.`;
      actionHtml = `<button type="button" class="btn btn-primary btn-sm" data-dev-register="pending">Request pairing</button>`;
    } else {
      explainer = `Binds this browser's signing and encryption keys to ${ctx.myHandle} so it can sign as you and read your sealed notes.`;
      actionHtml = `<button type="button" class="btn btn-primary btn-sm" data-dev-register="trusted">Register this device</button>`;
    }
  } else if (status === "pending") {
    explainer = "Waiting for approval. Open Device Manager on one of your trusted devices and approve this one.";
  } else if (status === "revoked") {
    explainer = "This device was revoked. It can no longer sign as you. Ask an admin or a trusted device to re-approve it.";
  } else {
    explainer = "This device is trusted for your @handle.";
  }

  return `
    <section class="dev-card dev-hero" aria-labelledby="dev-this-title">
      <div class="dev-row-head">
        <div class="dev-item-main">
          <span class="dev-icon" aria-hidden="true">${esc(FORM_ICON[hints.formFactor] || "D")}</span>
          <div style="min-inline-size:0">
            <h2 id="dev-this-title" class="dev-title">This device</h2>
            <div class="dev-meta">${esc(hints.platformLabel)} · ${esc(hints.formFactor)} · ${esc(String(tabsHere))} open tab${tabsHere === 1 ? "" : "s"}</div>
          </div>
        </div>
        ${ep ? trustBadge(status, esc) : `<span class="badge">Not registered</span>`}
      </div>
      <div class="dev-meta">Handle: <span class="mono">${isGuest ? "Not signed in" : esc(ctx.myHandle)}</span>${ep ? ` · Endpoint: <span class="mono">${esc(ep.data?.alias || "")}</span>` : ""}</div>
      <div class="dev-meta">Device ID: <span class="mono">${esc(shortId(ctx.myDid, 30) || "—")}</span></div>
      <p class="dev-note">${esc(explainer)}</p>
      ${actionHtml ? `<div class="dev-actions">${actionHtml}</div>` : ""}
      <p class="dev-note">Browsers never reveal your account email, OS login, or hardware serial to web pages. The label above comes from privacy-preserving browser hints; the device ID is a key this browser generated.</p>
    </section>`;
}

function renderWaitingRoomCard(ui, ctx) {
  if (ctx.waitingRoomRequests.length === 0) return "";
  const esc = ui.escapeHtml;
  return `
    <section class="dev-card dev-alert-card" aria-labelledby="dev-wr-title">
      <h2 id="dev-wr-title" class="dev-title">Waiting room (${ctx.waitingRoomRequests.length})</h2>
      <p class="dev-note">These devices opened a Waiting Room or Pairing link and cannot see workspace data until you approve them.</p>
      <ul class="dev-list">
        ${ctx.waitingRoomRequests
          .map(
            (r) => `<li class="dev-item">
              <div class="dev-item-main">
                <span class="dev-icon dev-icon-warn" aria-hidden="true">${esc(FORM_ICON[r.formFactor] || "?")}</span>
                <div style="min-inline-size:0">
                  <div style="font-weight:700">${esc(r.platformLabel || "Unknown browser")} <span class="badge badge-warn">Waiting</span></div>
                  <div class="dev-meta">Link: <strong>${esc(r.tokenLabel)}</strong>${r.colo ? ` · edge ${esc(r.colo)}` : ""} · ${esc(formatWhen(r.requestedAt))}</div>
                  <div class="dev-meta mono">${esc(shortId(r.deviceDid, 28))}</div>
                </div>
              </div>
              <div class="dev-actions">
                <button type="button" class="btn btn-primary btn-sm" data-dev-wr-approve="${esc(r.tokenId)}" data-dev-wr-did="${esc(r.deviceDid)}">Approve</button>
                <button type="button" class="btn btn-secondary btn-sm" data-dev-wr-deny="${esc(r.tokenId)}" data-dev-wr-did="${esc(r.deviceDid)}">Deny</button>
              </div>
            </li>`,
          )
          .join("")}
      </ul>
    </section>`;
}

function renderEndpointItem(ui, ctx, ep, state) {
  const esc = ui.escapeHtml;
  const status = String(ep.data?.trustStatus || "trusted");
  const did = String(ep.data?.deviceDid || "");
  const isThis = Boolean(did && did === ctx.myDid);
  const online = ctx.onlineByDevice.get(did) || 0;
  const owner = ui.normalizeAlias(ep.data?.ownerAlias || "", "");
  const isGuest = !ctx.myHandle || Boolean(ui.isGuestAlias?.(ctx.myHandle));
  const canManage = !isGuest && owner === ctx.myHandle;
  const actions = [];
  if (canManage && status === "pending" && !isThis) {
    actions.push(`<button type="button" class="btn btn-primary btn-sm" data-dev-approve="${esc(ep.id)}">Approve</button>`);
  }
  if (canManage && status === "revoked") {
    actions.push(`<button type="button" class="btn btn-secondary btn-sm" data-dev-approve="${esc(ep.id)}">Re-approve</button>`);
  }
  if (canManage && online > 0 && !isThis) {
    actions.push(`<button type="button" class="btn btn-secondary btn-sm" data-dev-disconnect-device="${esc(did)}">Disconnect</button>`);
  }
  if (canManage && status !== "revoked") {
    actions.push(`<button type="button" class="btn btn-secondary btn-sm" data-dev-revoke="${esc(ep.id)}" data-dev-revoke-label="${esc(ep.data?.alias || "device")}">${isThis ? "Revoke this device" : "Revoke"}</button>`);
  }
  return `
    <li class="dev-item">
      <div class="dev-item-main">
        <span class="dev-icon" aria-hidden="true">${esc(FORM_ICON[ep.data?.formFactor] || "D")}</span>
        <div style="min-inline-size:0">
          <div style="font-weight:700" class="mono">${esc(ep.data?.alias || ep.id)}${isThis ? ` <span class="badge badge-ok">This device</span>` : ""}</div>
          <div class="dev-meta">${online > 0 ? `<span class="dev-online-dot" aria-hidden="true"></span>Online · ` : ""}${esc(ep.data?.platformLabel || "Unknown client")} · owner <span class="mono">${esc(owner)}</span></div>
          <div class="dev-meta">Registered ${esc(formatWhen(ep.createdAt))}${ep.data?.encryptionPubKey ? " · E2EE key" : ""}${status === "revoked" && ep.data?.revokedReason ? ` · ${esc(ep.data.revokedReason)}` : ""}</div>
        </div>
      </div>
      <div class="dev-actions">
        ${trustBadge(status, esc)}
        ${actions.join("")}
      </div>
    </li>`;
}

function renderDevicesTab(ui, state, ctx) {
  const esc = ui.escapeHtml;
  const mine = ctx.myEndpoints
    .slice()
    .sort((a, b) => (a.data?.deviceDid === ctx.myDid ? -1 : b.data?.deviceDid === ctx.myDid ? 1 : 0));
  const others = ctx.endpoints.filter((ep) => !ctx.myEndpoints.includes(ep));
  const pendingMine = mine.filter((ep) => ep.data?.trustStatus === "pending");
  return `
    ${renderWaitingRoomCard(ui, ctx)}
    ${renderThisDevice(ui, ctx)}
    ${
      pendingMine.length > 0
        ? `<section class="dev-card" aria-labelledby="dev-pending-title">
             <h2 id="dev-pending-title" class="dev-title">Pairing requests (${pendingMine.length})</h2>
             <p class="dev-note">Only approve devices you recognise. Approval lets that device sign as ${esc(ctx.myHandle)} and read sealed notes sent to you from now on.</p>
             <ul class="dev-list">${pendingMine.map((ep) => renderEndpointItem(ui, ctx, ep, state)).join("")}</ul>
           </section>`
        : ""
    }
    <section class="dev-card" aria-labelledby="dev-mine-title">
      <h2 id="dev-mine-title" class="dev-title">Your devices${ctx.myHandle && !ui.isGuestAlias?.(ctx.myHandle) ? ` · ${esc(ctx.myHandle)}` : ""}</h2>
      ${
        !ctx.myHandle || ui.isGuestAlias?.(ctx.myHandle)
          ? `<p class="dev-note">Sign in with an @handle to register this device.</p>`
          : mine.length === 0
            ? `<p class="dev-note">No devices registered for your handle yet.</p>`
            : `<ul class="dev-list">${mine.map((ep) => renderEndpointItem(ui, ctx, ep, state)).join("")}</ul>`
      }
    </section>
    ${
      others.length > 0
        ? `<section class="dev-card" aria-labelledby="dev-others-title">
             <h2 id="dev-others-title" class="dev-title">Other members' devices (${others.length})</h2>
             <ul class="dev-list">${others.map((ep) => renderEndpointItem(ui, ctx, ep, state)).join("")}</ul>
           </section>`
        : ""
    }`;
}

function renderInvitesTab(ui, state, ctx) {
  const esc = ui.escapeHtml;
  const locked = state.accessMode === "token-required";
  const activeTokens = ctx.tokens.filter((t) => !t.revokedAt);
  const revokedTokens = ctx.tokens.filter((t) => t.revokedAt);

  const mintedBox =
    uiState.mintedLink || uiState.mintedSecret
      ? `<div class="dev-secret-box" role="status">
           <div style="min-inline-size:0; flex:1 1 14rem">
             <div style="font-weight:700; font-size:0.82rem">${esc(uiState.mintedLabel || "Created")} — shown once</div>
             <div class="dev-secret-val mono">${esc(uiState.mintedPreset === "automation" ? uiState.mintedSecret : uiState.mintedLink)}</div>
           </div>
           <div class="dev-actions">
             <button type="button" class="btn btn-primary btn-sm" data-dev-copy-minted="1">Copy</button>
             <button type="button" class="btn btn-secondary btn-sm" data-dev-dismiss-minted="1">Dismiss</button>
           </div>
         </div>`
      : "";

  return `
    <section class="dev-card" aria-labelledby="dev-inv-mode-title">
      <div class="dev-row-head">
        <div>
          <h2 id="dev-inv-mode-title" class="dev-title">Invites &amp; Links</h2>
          <p class="dev-note">${locked ? "Workspace is locked — visitors need an invite link or token." : "Workspace is open — anyone with the URL can join. Minting an invite or locking restricts access."}</p>
        </div>
        <div class="dev-actions">
          <span class="badge ${locked ? "badge-ok" : "badge-warn"}">${locked ? "Locked" : "Open"}</span>
          <button type="button" class="btn btn-secondary btn-sm" data-dev-toggle-lock="${locked ? "open" : "token-required"}">${locked ? "Set Open" : "Lock Workspace"}</button>
        </div>
      </div>
      <div style="display:flex; flex-direction:column; gap:0.3rem; max-inline-size:22rem">
        <label for="dev-invite-label" class="dev-meta" style="font-weight:650">Optional label or @handle</label>
        <input id="dev-invite-label" type="text" class="mono" placeholder="e.g. @alex or Summer BBQ" autocorrect="off" autocapitalize="none" spellcheck="false" autocomplete="off">
      </div>
      <div class="dev-presets">
        ${PRESET_CARDS.map(
          (p) => `<button type="button" class="dev-preset-btn" data-dev-mint-preset="${esc(p.id)}">
            <span class="dev-preset-name">${esc(p.name)}</span>
            <span class="dev-preset-desc">${esc(p.desc)}</span>
          </button>`,
        ).join("")}
      </div>
      ${mintedBox}
      <p class="dev-note">Invite secrets travel in the URL <code>#fragment</code> (never sent in HTTP logs or referrers) and are wiped from the address bar as soon as they open.</p>
    </section>

    <section class="dev-card" aria-labelledby="dev-active-creds-title">
      <h2 id="dev-active-creds-title" class="dev-title">Active links &amp; tokens (${activeTokens.length})</h2>
      ${
        activeTokens.length === 0
          ? `<p class="dev-note">No active tokens yet.</p>`
          : `<ul class="dev-list">
              ${activeTokens
                .map((t) => {
                  const p = t.policy || {};
                  const expired = Boolean(p.expiresAt && new Date(p.expiresAt).toISOString() < new Date().toISOString());
                  const badges = [];
                  if (p.paused) badges.push(`<span class="badge badge-warn">Paused</span>`);
                  if (expired) badges.push(`<span class="badge badge-danger">Expired</span>`);
                  if (p.isAutomation) badges.push(`<span class="badge">Automation</span>`);
                  if (p.requireApproval) badges.push(`<span class="badge badge-warn">Waiting room</span>`);
                  if (p.bindFirstDevice) badges.push(`<span class="badge">1st-device bound</span>`);
                  const usage = p.maxUses
                    ? `${t.useCount || 0} / ${p.maxUses} uses`
                    : `${t.useCount || 0} uses`;
                  const devices = `${t.distinctDeviceCount || 0} device${t.distinctDeviceCount === 1 ? "" : "s"}`;
                  return `<li class="dev-item">
                    <div class="dev-item-main">
                      <span class="dev-icon" aria-hidden="true">${esc(p.isAutomation ? ">" : "#")}</span>
                      <div style="min-inline-size:0">
                        <div style="font-weight:700">${esc(t.label || t.id)} <span class="badge">${esc((t.scopes || []).join(","))}</span> ${badges.join(" ")}</div>
                        <div class="dev-meta">${esc(usage)} · ${esc(devices)}${t.lastColo ? ` · edge ${esc(t.lastColo)}` : ""}${t.lastUsedAt ? ` · last used ${esc(formatWhen(t.lastUsedAt))}` : " · unused"}</div>
                        ${p.expiresAt ? `<div class="dev-meta">Expires ${esc(formatWhen(p.expiresAt))}</div>` : ""}
                      </div>
                    </div>
                    <div class="dev-actions">
                      <button type="button" class="btn btn-secondary btn-sm" data-dev-toggle-pause="${esc(t.id)}" data-dev-paused="${p.paused ? "0" : "1"}">${p.paused ? "Resume" : "Pause"}</button>
                      <button type="button" class="btn btn-secondary btn-sm" data-dev-revoke-token="${esc(t.id)}" data-dev-revoke-token-label="${esc(t.label || t.id)}">Revoke</button>
                    </div>
                  </li>`;
                })
                .join("")}
            </ul>`
      }
      ${
        revokedTokens.length > 0
          ? `<div class="dev-meta" style="margin-block-start:0.25rem">${revokedTokens.length} revoked token${revokedTokens.length === 1 ? "" : "s"} archived.</div>`
          : ""
      }
    </section>`;
}

function renderSessions(ui, state, ctx) {
  const esc = ui.escapeHtml;
  const myTab = ui.getTabId?.() || "";
  const rows = ctx.presence
    .slice()
    .sort((a, b) => String(a.alias).localeCompare(String(b.alias)));
  if (rows.length === 0) {
    return `<section class="dev-card"><p class="dev-note">No live sessions right now.</p></section>`;
  }
  return `
    <section class="dev-card" aria-labelledby="dev-sessions-title">
      <h2 id="dev-sessions-title" class="dev-title">Live sessions (${rows.length})</h2>
      <p class="dev-note">Each open tab is a session. Sessions prove their browser key silently over WebSocket; unverified sessions haven't bound a trusted key yet.</p>
      <ul class="dev-list">
        ${rows
          .map((p) => {
            const isThisTab = p.sessionId === state.sessionId;
            const isThisDevice = Boolean(p.deviceId && p.deviceId === ctx.myDid);
            const selfBadge = isThisTab
              ? `<span class="badge badge-ok">This tab</span>`
              : isThisDevice
                ? `<span class="badge badge-ok">This device</span>`
                : "";
            const tier = p.tier || (p.pendingApproval ? "pending" : p.isAutomation ? "automation" : "unknown");
            return `
              <li class="dev-item">
                <div class="dev-item-main">
                  <span class="dev-icon ${tier === "unknown" || tier === "pending" ? "dev-icon-warn" : ""}" aria-hidden="true">${esc(FORM_ICON[p.formFactor] || "?")}</span>
                  <div style="min-inline-size:0">
                    <div style="font-weight:700" class="mono">${esc(p.alias || "@peer")} ${selfBadge} ${tierBadge(tier, esc)}</div>
                    <div class="dev-meta">${esc(p.platformLabel || "Unknown client")}${p.colo ? ` · edge ${esc(p.colo)}` : ""} · ${esc(p.activeView === "mounted" ? "background mount" : p.activeView || "")}</div>
                    <div class="dev-meta">Connected ${esc(formatWhen(p.connectedAt))}${p.deviceId ? ` · device ${esc(shortId(p.deviceId, 18))}` : ""}${p.deviceVerified ? " · key verified" : ""}</div>
                  </div>
                </div>
                <div class="dev-actions">
                  ${isThisTab ? "" : `<button type="button" class="btn btn-secondary btn-sm" data-dev-disconnect-session="${esc(p.sessionId)}">Disconnect</button>`}
                </div>
              </li>`;
          })
          .join("")}
      </ul>
      <p class="dev-note mono" style="font-size:0.72rem">Tab ID ${esc(myTab)}</p>
    </section>`;
}

function isAlertEntry(e) {
  return (
    e.outcome === "denied" ||
    e.detail === "multi_device_reuse" ||
    e.detail === "device_bound_mismatch" ||
    e.detail === "revoked_key" ||
    e.detail === "bad_ws_sig" ||
    (e.kind === "export" && e.tier === "unknown")
  );
}

function renderActivityTab(ui, state) {
  const esc = ui.escapeHtml;
  const filters = [
    { id: "all", label: "All" },
    { id: "alerts", label: "Alerts" },
    { id: "unknown", label: "Unknown" },
    { id: "exports", label: "Exports" },
    { id: "automation", label: "Automation" },
  ];
  const filtered = uiState.logEntries.filter((e) => {
    if (uiState.logFilter === "alerts") return isAlertEntry(e);
    if (uiState.logFilter === "unknown") return e.tier === "unknown";
    if (uiState.logFilter === "exports") return e.kind === "export";
    if (uiState.logFilter === "automation") return e.tier === "automation" || e.clientKind === "script";
    return true;
  });

  let bodyHtml = "";
  if (uiState.logLoading) {
    bodyHtml = `<p class="dev-note">Loading access activity…</p>`;
  } else if (uiState.logError) {
    bodyHtml = `<p class="dev-note">${esc(uiState.logError)}</p>`;
  } else if (filtered.length === 0) {
    bodyHtml = `<p class="dev-note">No matching activity recorded yet.</p>`;
  } else {
    bodyHtml = `
      <div style="overflow-x:auto" role="region" aria-labelledby="dev-act-title" tabindex="0">
        <table class="dev-table">
          <thead>
            <tr>
              <th scope="col">Time</th>
              <th scope="col">Event</th>
              <th scope="col">Status</th>
              <th scope="col">Actor / Device</th>
              <th scope="col">Edge</th>
              <th scope="col">Detail</th>
            </tr>
          </thead>
          <tbody>
            ${filtered
              .slice(0, 120)
              .map(
                (e) => `<tr>
                  <td style="white-space:nowrap">${esc(formatWhen(e.ts))}</td>
                  <td class="mono">${esc(e.kind)}</td>
                  <td>${tierBadge(e.tier, esc)}${e.outcome === "denied" ? ` <span class="badge badge-danger">Denied</span>` : ""}</td>
                  <td class="mono">${esc(e.claimedAlias || "—")}${e.verifiedDid ? `<div class="dev-meta">${esc(shortId(e.verifiedDid, 18))}</div>` : e.platformLabel ? `<div class="dev-meta">${esc(e.platformLabel)}</div>` : ""}</td>
                  <td class="mono">${esc(e.colo || "—")}</td>
                  <td class="dev-meta">${esc(e.detail || e.authKind || "")}</td>
                </tr>`,
              )
              .join("")}
          </tbody>
        </table>
      </div>`;
  }

  return `
    <section class="dev-card" aria-labelledby="dev-act-title">
      <div class="dev-row-head">
        <div>
          <h2 id="dev-act-title" class="dev-title">Activity &amp; Alerts</h2>
          <p class="dev-note">Privacy-safe log (capped at 1,000 events, no raw IPs or secrets). Routine reads coalesce per device every 5 minutes.</p>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" data-dev-refresh-log="1">Refresh</button>
      </div>
      <div class="dev-filters" role="group" aria-label="Filter activity log">
        ${filters
          .map(
            (f) => `<button type="button" class="dev-tab-btn" data-dev-log-filter="${esc(f.id)}" aria-pressed="${uiState.logFilter === f.id ? "true" : "false"}">${esc(f.label)}</button>`,
          )
          .join("")}
      </div>
      ${bodyHtml}
      <p class="dev-note">Honest limit: downloaded exports work offline and can't report future opens. ${state.accessMode === "token-required" ? "Viewing this log requires admin access." : ""}</p>
    </section>`;
}

function suggestEndpointAlias(ui, handle, hints) {
  const base = String(handle || "@me").replace(/^[@#]/, "");
  const plat = String(hints.platformLabel || "device")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 16);
  return ui.normalizeAlias(`@${base}-${plat || "device"}`.slice(0, 31), "@device");
}

async function loadAccessLog(ui, force = false) {
  const cellId = ui.getState()?.cellId || "";
  if (!cellId || !ui.fetchAccessLog) return;
  if (!force && uiState.logLoadedFor === cellId && !uiState.logError) return;
  if (uiState.logLoading) return;
  uiState.logLoading = true;
  uiState.logError = "";
  try {
    const json = await ui.fetchAccessLog(200);
    uiState.logEntries = Array.isArray(json.entries) ? json.entries : [];
    uiState.logLoadedFor = cellId;
  } catch (err) {
    uiState.logError = err.message || "Admin scope required to view access activity.";
  } finally {
    uiState.logLoading = false;
    ui.renderView?.();
  }
}

function wireDevicesShell(root, ui) {
  root.querySelectorAll("[data-dev-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      uiState.activeTab = btn.dataset.devTab || "devices";
      if (uiState.activeTab === "activity") {
        loadAccessLog(ui, false);
      }
      ui.renderView?.();
    });
  });

  root.querySelectorAll("[data-dev-log-filter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      uiState.logFilter = btn.dataset.devLogFilter || "all";
      ui.renderView?.();
    });
  });

  root.querySelectorAll("[data-dev-refresh-log]").forEach((btn) => {
    btn.addEventListener("click", () => {
      loadAccessLog(ui, true);
    });
  });

  root.querySelectorAll("[data-dev-register]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const desired = btn.dataset.devRegister === "pending" ? "pending" : "trusted";
      btn.disabled = true;
      try {
        const id = await ui.ensureCryptoIdentity();
        if (!id) throw new Error("Device keys are unavailable in this browser.");
        const state = ui.getState();
        const handle = ui.normalizeAlias(state.alias || "", "");
        const hints = ui.getDeviceHints();
        await ui.dispatchIntent("devices.registerDevice", {
          alias: suggestEndpointAlias(ui, handle, hints),
          ownerAlias: handle,
          deviceDid: id.did,
          signingPubKey: id.pubKeyToken,
          ...(id.encPubKeyToken ? { encryptionPubKey: id.encPubKeyToken } : {}),
          platformLabel: hints.platformLabel,
          formFactor: hints.formFactor,
          trustStatus: desired,
          authMethod: "webcrypto",
        });
        ui.toast(
          desired === "pending"
            ? "Pairing requested — approve it from one of your trusted devices."
            : "This device is now registered and trusted.",
          "success",
        );
      } catch (err) {
        ui.toast(err.message, "error");
        btn.disabled = false;
      }
    });
  });

  root.querySelectorAll("[data-dev-wr-approve]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      btn.disabled = true;
      try {
        await ui.updateCredentialPolicy(btn.dataset.devWrApprove, {
          approveDeviceDid: btn.dataset.devWrDid,
        });
        ui.toast("Device approved — they can now enter.", "success");
      } catch (err) {
        ui.toast(err.message, "error");
        btn.disabled = false;
      }
    });
  });

  root.querySelectorAll("[data-dev-wr-deny]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      btn.disabled = true;
      try {
        await ui.updateCredentialPolicy(btn.dataset.devWrDeny, {
          denyDeviceDid: btn.dataset.devWrDid,
        });
        ui.toast("Device denied and disconnected.", "info");
      } catch (err) {
        ui.toast(err.message, "error");
        btn.disabled = false;
      }
    });
  });

  root.querySelectorAll("[data-dev-toggle-lock]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      btn.disabled = true;
      try {
        const nextMode = btn.dataset.devToggleLock;
        await ui.setAccessMode(nextMode);
        ui.toast(
          nextMode === "token-required"
            ? "Workspace locked — invite or token required."
            : "Workspace set to open access.",
          "success",
        );
      } catch (err) {
        ui.toast(err.message, "error");
        btn.disabled = false;
      }
    });
  });

  root.querySelectorAll("[data-dev-mint-preset]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const presetId = btn.dataset.devMintPreset || "invite_single";
      const presetMeta = PRESET_CARDS.find((p) => p.id === presetId) || PRESET_CARDS[0];
      const labelInput = root.querySelector("#dev-invite-label");
      const rawLabel = labelInput ? String(labelInput.value || "").trim() : "";
      btn.disabled = true;
      try {
        const created = await ui.createCredential({
          preset: presetId,
          label: rawLabel || presetMeta.name,
          scopes: presetMeta.scopes,
        });
        const secret = created.secret || "";
        const link = presetId === "automation"
          ? ""
          : ui.buildInviteUrl(secret, { preset: presetId });
        uiState.mintedPreset = presetId;
        uiState.mintedLabel = rawLabel || presetMeta.name;
        uiState.mintedSecret = secret;
        uiState.mintedLink = link;
        if (link) {
          await ui.copyTextWithFeedback?.(link, btn, "Copied");
          ui.toast(`${presetMeta.name} link created and copied.`, "success");
        } else {
          ui.toast("Automation secret created — copy it now.", "success");
        }
        ui.renderView?.();
      } catch (err) {
        ui.toast(err.message, "error");
        btn.disabled = false;
      }
    });
  });

  root.querySelectorAll("[data-dev-copy-minted]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const text = uiState.mintedPreset === "automation" ? uiState.mintedSecret : uiState.mintedLink;
      if (!text) return;
      await ui.copyTextWithFeedback?.(text, btn, "Copied");
    });
  });

  root.querySelectorAll("[data-dev-dismiss-minted]").forEach((btn) => {
    btn.addEventListener("click", () => {
      uiState.mintedLink = "";
      uiState.mintedSecret = "";
      uiState.mintedPreset = "";
      uiState.mintedLabel = "";
      ui.renderView?.();
    });
  });

  root.querySelectorAll("[data-dev-toggle-pause]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      btn.disabled = true;
      const pause = btn.dataset.devPaused === "1";
      try {
        await ui.updateCredentialPolicy(btn.dataset.devTogglePause, { paused: pause });
        ui.toast(pause ? "Link paused — active sockets disconnected." : "Link resumed.", "info");
      } catch (err) {
        ui.toast(err.message, "error");
        btn.disabled = false;
      }
    });
  });

  root.querySelectorAll("[data-dev-revoke-token]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (btn.dataset.devConfirm !== "1") {
        btn.dataset.devConfirm = "1";
        btn.textContent = "Confirm revoke";
        btn.classList.add("btn-danger");
        setTimeout(() => {
          if (btn.isConnected && btn.dataset.devConfirm === "1") {
            btn.dataset.devConfirm = "";
            btn.textContent = "Revoke";
            btn.classList.remove("btn-danger");
          }
        }, 5000);
        return;
      }
      btn.disabled = true;
      try {
        await ui.revokeCredential(btn.dataset.devRevokeToken);
        ui.toast("Credential revoked.", "success");
      } catch (err) {
        ui.toast(err.message, "error");
        btn.disabled = false;
      }
    });
  });

  root.querySelectorAll("[data-dev-approve]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      btn.disabled = true;
      try {
        await ui.dispatchIntent("devices.approveDevice", { endpointId: btn.dataset.devApprove });
        ui.toast("Device approved.", "success");
      } catch (err) {
        ui.toast(err.message, "error");
        btn.disabled = false;
      }
    });
  });

  root.querySelectorAll("[data-dev-revoke]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (btn.dataset.devConfirm !== "1") {
        btn.dataset.devConfirm = "1";
        btn.textContent = `Confirm revoke ${btn.dataset.devRevokeLabel || ""}`.trim();
        btn.classList.add("btn-danger");
        setTimeout(() => {
          if (btn.isConnected && btn.dataset.devConfirm === "1") {
            btn.dataset.devConfirm = "";
            btn.textContent = "Revoke";
            btn.classList.remove("btn-danger");
          }
        }, 5000);
        return;
      }
      btn.disabled = true;
      try {
        await ui.dispatchIntent("devices.revokeDevice", {
          endpointId: btn.dataset.devRevoke,
          revokedReason: "Revoked in Device Manager",
        });
        ui.toast("Device revoked. Its key can no longer sign for this handle.", "success");
      } catch (err) {
        ui.toast(err.message, "error");
        btn.disabled = false;
      }
    });
  });

  root.querySelectorAll("[data-dev-disconnect-session]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      btn.disabled = true;
      try {
        const res = await ui.disconnectSession({ sessionId: btn.dataset.devDisconnectSession });
        ui.toast(`Disconnected ${res.disconnected || 0} session(s).`, "success");
      } catch (err) {
        ui.toast(err.message, "error");
        btn.disabled = false;
      }
    });
  });

  root.querySelectorAll("[data-dev-open-join]").forEach((btn) => {
    btn.addEventListener("click", () => {
      ui.openJoinDialog?.({ mode: "join" });
    });
  });

  root.querySelectorAll("[data-dev-disconnect-device]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      btn.disabled = true;
      try {
        const res = await ui.disconnectSession({ deviceId: btn.dataset.devDisconnectDevice });
        ui.toast(`Disconnected ${res.disconnected || 0} session(s).`, "success");
      } catch (err) {
        ui.toast(err.message, "error");
        btn.disabled = false;
      }
    });
  });
}

function ensureDeviceKeysReady(ui) {
  if (!ui.getCryptoIdentity?.()) {
    ui.ensureCryptoIdentity?.().then((id) => {
      if (id) ui.renderView();
    });
  }
}

function registerDevicesUI() {
  const ui = getUI();
  if (!ui) return;
  ui.injectStyle?.("devices-ui-css", DEVICES_CSS);

  ui.registerStageSlot?.("devices-home", {
    render(state) {
      const ctx = collectContext(ui, state);
      let body = "";
      if (uiState.activeTab === "invites") body = renderInvitesTab(ui, state, ctx);
      else if (uiState.activeTab === "sessions") body = renderSessions(ui, state, ctx);
      else if (uiState.activeTab === "activity") body = renderActivityTab(ui, state);
      else body = renderDevicesTab(ui, state, ctx);
      return `<div class="dev-shell">${renderTabs(ui, ctx)}${body}</div>`;
    },
    mount(root) {
      wireDevicesShell(root, ui);
      ensureDeviceKeysReady(ui);
      if (uiState.activeTab === "activity") {
        loadAccessLog(ui, false);
      }
    },
  });

  ui.registerStageSlot?.("devices-sessions", {
    render(state) {
      const ctx = collectContext(ui, state);
      return `<div class="dev-shell">${renderSessions(ui, state, ctx)}</div>`;
    },
    mount(root) {
      wireDevicesShell(root, ui);
      ensureDeviceKeysReady(ui);
    },
  });

  ui.registerCanvasWidget?.("devices-status", {
    title: "Devices & Access",
    accent: "#0f766e",
    span: "compact",
    order: 48,
    focusView: "entity:devices.endpoint",
    appliesTo: (st) => Boolean(st?.schema?.entities?.["devices.endpoint"]),
    render(state) {
      const esc = ui.escapeHtml;
      const list = Object.values(state.projection?.entities?.["devices.endpoint"] || {});
      const trusted = list.filter((d) => d.data?.trustStatus === "trusted").length;
      const pending = list.filter((d) => d.data?.trustStatus === "pending").length;
      return `<div class="row-actions-cell" style="flex-wrap:wrap;gap:0.45rem;justify-content:space-between">
        <div class="row-actions-cell" style="gap:0.35rem;flex-wrap:wrap">
          <span class="badge badge-ok"><strong>${trusted}</strong>&nbsp;trusted</span>
          ${pending > 0 ? `<span class="badge badge-warn"><strong>${pending}</strong>&nbsp;pending</span>` : `<span class="badge">0 pending</span>`}
        </div>
        <button type="button" class="link-btn" style="font-size:0.78rem" data-switch-shell="devices" data-switch-tab="home">Manage →</button>
      </div>`;
    },
  });

  ui.registerInboxProvider("devices", (state, push) => {
    const intents = state.schema?.intents || {};
    const endpoints = Object.values(state.projection?.entities?.["devices.endpoint"] || {});
    for (const ep of endpoints) {
      if (ep.data?.trustStatus !== "pending") continue;
      push({
        id: `devices:pending:${ep.id}`,
        key: `devices:pending:${ep.id}:pending`,
        priority: "todo",
        score: 82,
        entityId: "devices.endpoint",
        recordId: ep.id,
        entityLabel: "Devices",
        title: `Approve device ${ep.data?.alias || ep.id}`,
        reason: `${ep.data?.ownerAlias || "@peer"} waiting on ${ep.data?.platformLabel || ep.data?.formFactor || "device"}.`,
        meta: ep.data?.formFactor || "pending",
        primaryAction: intents["devices.approveDevice"]
          ? { label: "Approve", intentId: "devices.approveDevice", prefill: { endpointId: ep.id } }
          : { label: "Open Devices", switchShell: "devices", switchTab: "home" },
        secondaryNav: "entity:devices.endpoint",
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
  registerDevicesUI(scope);
}

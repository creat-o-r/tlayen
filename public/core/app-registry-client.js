/**
 * External App Registry Client Loader (`public/core/app-registry-client.js`)
 *
 * Closes the loop between `src/kernel/app-registry.ts` (manifest & SHA-256 contract)
 * and `public/core/sandbox-bridge.js` (capability-scoped iframe RPC bridge):
 *   1. Fetches and validates an external `sovereign-cell-app/v1` manifest.
 *   2. Fetches the app bundle bytes and verifies its `sha256:` integrity digest
 *      via Web Crypto BEFORE creating any iframe.
 *   3. Computes the monotonically narrowed sandbox policy and mounts it safely
 *      via `mountSandboxedApp()`.
 */

import { mountSandboxedApp } from "./sandbox-bridge.js";

const MANIFEST_FORMAT = "sovereign-cell-app/v1";
const APP_ID_RE = /^[a-z][a-z0-9._-]{0,63}$/;
const SEMVER_RE = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const SHA256_RE = /^sha256:[0-9a-f]{64}$/;
const VALID_CAPS = new Set([
  "read:projection",
  "read:registers",
  "read:events",
  "write:intent",
  "write:envelope",
  "ui:toast",
  "ui:navigate",
  "ui:subscribe",
]);

async function sha256HexBytes(bytes) {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function validateExternalManifestClient(raw) {
  const errors = [];
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { valid: false, errors: ["Manifest must be a JSON object."] };
  }
  if (raw.format !== MANIFEST_FORMAT) errors.push(`format must be "${MANIFEST_FORMAT}".`);
  if (typeof raw.appId !== "string" || !APP_ID_RE.test(raw.appId.toLowerCase())) {
    errors.push("Invalid appId.");
  }
  if (typeof raw.version !== "string" || !SEMVER_RE.test(raw.version)) {
    errors.push("Invalid semver version.");
  }
  if (typeof raw.label !== "string" || !raw.label.trim()) {
    errors.push("label is required.");
  }
  if (typeof raw.integrity !== "string" || !SHA256_RE.test(raw.integrity.toLowerCase())) {
    errors.push('integrity must be "sha256:<64-hex>".');
  }
  if (typeof raw.entryUrl !== "string" || !/^https:\/\/|^\/[^/]/.test(raw.entryUrl)) {
    errors.push("entryUrl must be HTTPS or root-relative.");
  }
  const caps = Array.isArray(raw.capabilities) ? raw.capabilities : [];
  for (const c of caps) {
    if (!VALID_CAPS.has(c)) errors.push(`Unknown capability "${c}".`);
  }
  if (caps.includes("write:intent") && (!Array.isArray(raw.allowedIntents) || raw.allowedIntents.length === 0)) {
    errors.push('write:intent requires a non-empty allowedIntents array.');
  }
  return errors.length > 0 ? { valid: false, errors } : { valid: true, manifest: raw };
}

export async function loadVerifiedExternalApp(opts) {
  const {
    manifestUrl,
    manifest: preloadedManifest,
    fetchImpl = fetch,
    grantedCapabilities = [],
    grantedIntents = null,
    grantedEntities = null,
  } = opts || {};

  let manifest = preloadedManifest;
  if (!manifest) {
    if (!manifestUrl || !/^https:\/\/|^\/[^/]/.test(manifestUrl)) {
      throw new Error("manifestUrl must be HTTPS or same-origin root-relative.");
    }
    const res = await fetchImpl(manifestUrl);
    if (!res.ok) throw new Error(`Failed to fetch app manifest (HTTP ${res.status}).`);
    manifest = await res.json();
  }

  const check = validateExternalManifestClient(manifest);
  if (!check.valid) {
    throw new Error(`Invalid external app manifest: ${check.errors.join("; ")}`);
  }

  const bundleRes = await fetchImpl(manifest.entryUrl);
  if (!bundleRes.ok) throw new Error(`Failed to fetch app bundle (HTTP ${bundleRes.status}).`);
  const bytes = new Uint8Array(await bundleRes.arrayBuffer());
  const actualIntegrity = `sha256:${await sha256HexBytes(bytes)}`;
  if (actualIntegrity !== manifest.integrity.toLowerCase()) {
    throw new Error(
      `Refusing to mount untrusted app "${manifest.appId}@${manifest.version}": expected ${manifest.integrity}, got ${actualIntegrity}.`,
    );
  }

  const grantedSet = new Set(grantedCapabilities);
  const allowedCapabilities = (manifest.capabilities || []).filter((c) => grantedSet.has(c));
  const reqIntents = Array.isArray(manifest.allowedIntents) ? manifest.allowedIntents : [];
  const allowedIntents = Array.isArray(grantedIntents)
    ? reqIntents.filter((id) => grantedIntents.includes(id))
    : reqIntents;
  const reqEntities = Array.isArray(manifest.allowedEntities) ? manifest.allowedEntities : [];
  const allowedEntities = Array.isArray(grantedEntities)
    ? reqEntities.filter((id) => grantedEntities.includes(id))
    : reqEntities;

  const html = new TextDecoder().decode(bytes);
  return {
    manifest,
    srcdoc: html,
    policy: {
      appRef: `${manifest.appId}@${manifest.version}#${actualIntegrity}`,
      sandboxAttr: "allow-scripts",
      allowedCapabilities,
      allowedIntents,
      allowedEntities,
      referrerPolicy: "no-referrer",
    },
  };
}

export async function mountVerifiedExternalApp(container, opts) {
  const loaded = await loadVerifiedExternalApp(opts);
  const mounted = mountSandboxedApp(container, {
    srcdoc: loaded.srcdoc,
    policy: loaded.policy,
    handlers: opts?.handlers || {},
    title: loaded.manifest.label,
  });
  return { ...mounted, manifest: loaded.manifest, policy: loaded.policy };
}

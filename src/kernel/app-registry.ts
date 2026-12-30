/**
 * Layer 4 Pure Circle-0 Module: Content-Addressed External App Registry
 *
 * Enables decentralized third-party app building without modifying host code:
 *   - Parses & formats pinned app references: `appId@version#sha256:<hex>`
 *   - Verifies bundle bytes against expected SHA-256 digest via Web Crypto
 *   - Validates `ExternalAppManifest` contracts (capabilities, intents, UI entry)
 *   - Computes monotonic sandbox capability intersection & iframe allow policies
 *
 * Zero SQL, HTTP, cloud, DOM, or app-specific dependencies.
 */

import { sha256Hex } from "./identity";

export const EXTERNAL_APP_MANIFEST_FORMAT = "sovereign-cell-app/v1" as const;

export const APP_CAPABILITIES = [
  "read:projection",
  "read:registers",
  "read:events",
  "write:intent",
  "write:envelope",
  "ui:toast",
  "ui:navigate",
  "ui:subscribe",
] as const;

export type AppCapability = (typeof APP_CAPABILITIES)[number];

export interface ParsedAppRef {
  appId: string;
  version: string;
  sha256?: string;
  canonical: string;
}

export interface ExternalAppManifest {
  format: typeof EXTERNAL_APP_MANIFEST_FORMAT;
  appId: string;
  version: string;
  label: string;
  description?: string;
  integrity: `sha256:${string}`;
  entryUrl?: string;
  sandboxMode: "iframe-sandbox" | "wasm-isolate" | "trusted-esm";
  capabilities: AppCapability[];
  allowedIntents?: string[];
  allowedEntities?: string[];
  authorDid?: string;
  homepage?: string;
}

export interface SandboxFramePolicy {
  appRef: string;
  sandboxAttr: string;
  allowedCapabilities: AppCapability[];
  allowedIntents: string[];
  allowedEntities: string[];
  referrerPolicy: "no-referrer";
}

const APP_ID_RE = /^[a-z][a-z0-9._-]{0,63}$/;
const SEMVER_RE = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const SHA256_HEX_RE = /^[0-9a-f]{64}$/;
const CAPABILITY_SET = new Set<string>(APP_CAPABILITIES);
const FORBIDDEN_CORE_TERM_RE = /\b(person|personal|legal|legalName|citizen|resident|corporation)\b/i;

export function parseAppRef(raw: string): ParsedAppRef | null {
  const input = String(raw ?? "").trim();
  if (!input) return null;

  const hashIdx = input.indexOf("#");
  const head = hashIdx >= 0 ? input.slice(0, hashIdx) : input;
  const fragment = hashIdx >= 0 ? input.slice(hashIdx + 1) : "";

  const atIdx = head.indexOf("@");
  if (atIdx <= 0) return null;
  const appId = head.slice(0, atIdx).toLowerCase();
  const version = head.slice(atIdx + 1);
  if (!APP_ID_RE.test(appId) || !SEMVER_RE.test(version)) return null;

  let sha256: string | undefined;
  if (fragment) {
    if (!fragment.startsWith("sha256:")) return null;
    const hex = fragment.slice("sha256:".length).toLowerCase();
    if (!SHA256_HEX_RE.test(hex)) return null;
    sha256 = hex;
  }

  return {
    appId,
    version,
    ...(sha256 ? { sha256 } : {}),
    canonical: sha256 ? `${appId}@${version}#sha256:${sha256}` : `${appId}@${version}`,
  };
}

export async function sha256HexBytes(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await crypto.subtle.digest("SHA-256", copy.buffer as ArrayBuffer);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function verifyAppBundleIntegrity(
  bundle: string | Uint8Array,
  expectedIntegrity: string,
): Promise<{ valid: boolean; actualIntegrity: `sha256:${string}`; reason?: string }> {
  const raw = String(expectedIntegrity ?? "").trim().toLowerCase();
  const expectedHex = raw.startsWith("sha256:") ? raw.slice("sha256:".length) : raw;
  const actualHex =
    typeof bundle === "string" ? await sha256Hex(bundle) : await sha256HexBytes(bundle);
  const actualIntegrity = `sha256:${actualHex}` as const;

  if (!SHA256_HEX_RE.test(expectedHex)) {
    return {
      valid: false,
      actualIntegrity,
      reason: `Expected SHA-256 integrity digest must be 64 lowercase hex characters (got "${expectedIntegrity}").`,
    };
  }
  if (actualHex !== expectedHex) {
    return {
      valid: false,
      actualIntegrity,
      reason: `Bundle integrity mismatch: expected sha256:${expectedHex}, got ${actualIntegrity}.`,
    };
  }
  return { valid: true, actualIntegrity };
}

export function validateExternalAppManifest(
  raw: unknown,
): { valid: true; manifest: ExternalAppManifest } | { valid: false; errors: string[] } {
  const errors: string[] = [];
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { valid: false, errors: ["Manifest must be a JSON object."] };
  }
  const m = raw as Record<string, unknown>;

  if (m.format !== EXTERNAL_APP_MANIFEST_FORMAT) {
    errors.push(`format must be "${EXTERNAL_APP_MANIFEST_FORMAT}".`);
  }

  const appId = typeof m.appId === "string" ? m.appId.trim().toLowerCase() : "";
  if (!APP_ID_RE.test(appId)) {
    errors.push("appId must match /^[a-z][a-z0-9._-]{0,63}$/.");
  }

  const version = typeof m.version === "string" ? m.version.trim() : "";
  if (!SEMVER_RE.test(version)) {
    errors.push("version must be valid semver (e.g. 1.0.0).");
  }

  const label = typeof m.label === "string" ? m.label.trim() : "";
  if (!label) {
    errors.push("label is required.");
  }

  const integrity = typeof m.integrity === "string" ? m.integrity.trim().toLowerCase() : "";
  if (!integrity.startsWith("sha256:") || !SHA256_HEX_RE.test(integrity.slice("sha256:".length))) {
    errors.push('integrity must be formatted as "sha256:<64-hex>".');
  }

  const sandboxMode =
    m.sandboxMode === "iframe-sandbox" || m.sandboxMode === "wasm-isolate" || m.sandboxMode === "trusted-esm"
      ? m.sandboxMode
      : null;
  if (!sandboxMode) {
    errors.push('sandboxMode must be "iframe-sandbox", "wasm-isolate", or "trusted-esm".');
  }

  const rawCaps = Array.isArray(m.capabilities) ? m.capabilities : [];
  const capabilities: AppCapability[] = [];
  for (const cap of rawCaps) {
    if (typeof cap !== "string" || !CAPABILITY_SET.has(cap)) {
      errors.push(`Unknown capability "${String(cap)}".`);
    } else if (!capabilities.includes(cap as AppCapability)) {
      capabilities.push(cap as AppCapability);
    }
  }

  const allowedIntents = Array.isArray(m.allowedIntents)
    ? Array.from(new Set(m.allowedIntents.filter((x): x is string => typeof x === "string" && x.trim().length > 0).map((x) => x.trim())))
    : undefined;

  const allowedEntities = Array.isArray(m.allowedEntities)
    ? Array.from(new Set(m.allowedEntities.filter((x): x is string => typeof x === "string" && x.trim().length > 0).map((x) => x.trim())))
    : undefined;

  if (capabilities.includes("write:intent") && (!allowedIntents || allowedIntents.length === 0)) {
    errors.push('Manifest requesting "write:intent" must declare a non-empty allowedIntents list.');
  }

  const description = typeof m.description === "string" ? m.description.trim() : undefined;
  const entryUrl = typeof m.entryUrl === "string" ? m.entryUrl.trim() : undefined;
  if (entryUrl && !/^https:\/\/|^\/[^/]/.test(entryUrl)) {
    errors.push("entryUrl must be an HTTPS URL or same-origin root-relative path.");
  }

  if (FORBIDDEN_CORE_TERM_RE.test(appId) || FORBIDDEN_CORE_TERM_RE.test(label)) {
    errors.push("appId and label must obey CORE_NOTES boundary invariants (opaque IDs and @/# handles).");
  }

  if (errors.length > 0 || !sandboxMode) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    manifest: {
      format: EXTERNAL_APP_MANIFEST_FORMAT,
      appId,
      version,
      label,
      ...(description ? { description } : {}),
      integrity: integrity as `sha256:${string}`,
      ...(entryUrl ? { entryUrl } : {}),
      sandboxMode,
      capabilities,
      ...(allowedIntents ? { allowedIntents } : {}),
      ...(allowedEntities ? { allowedEntities } : {}),
      ...(typeof m.authorDid === "string" && m.authorDid.trim() ? { authorDid: m.authorDid.trim() } : {}),
      ...(typeof m.homepage === "string" && m.homepage.trim() ? { homepage: m.homepage.trim() } : {}),
    },
  };
}

export function intersectCapabilities(
  requested: readonly AppCapability[],
  hostGrant: readonly AppCapability[],
): AppCapability[] {
  const grantedSet = new Set(hostGrant);
  return Array.from(new Set(requested.filter((cap) => grantedSet.has(cap))));
}

export function buildSandboxFramePolicy(
  manifest: ExternalAppManifest,
  hostGrantedCapabilities: readonly AppCapability[] = manifest.capabilities,
  hostAllowedIntents?: readonly string[],
  hostAllowedEntities?: readonly string[],
): SandboxFramePolicy {
  const allowedCapabilities = intersectCapabilities(manifest.capabilities, hostGrantedCapabilities);
  const reqIntents = manifest.allowedIntents ?? [];
  const allowedIntents = hostAllowedIntents
    ? reqIntents.filter((id) => hostAllowedIntents.includes(id))
    : [...reqIntents];
  const reqEntities = manifest.allowedEntities ?? [];
  const allowedEntities = hostAllowedEntities
    ? reqEntities.filter((id) => hostAllowedEntities.includes(id))
    : [...reqEntities];

  return {
    appRef: `${manifest.appId}@${manifest.version}#${manifest.integrity}`,
    // Never grant allow-same-origin alongside allow-scripts for untrusted external apps.
    sandboxAttr: "allow-scripts",
    allowedCapabilities,
    allowedIntents,
    allowedEntities,
    referrerPolicy: "no-referrer",
  };
}

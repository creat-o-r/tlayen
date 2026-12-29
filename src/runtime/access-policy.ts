/**
 * Layer 6 Runtime Adapter: Composable Credential Policies, WS Device Proofs & Access Audit Classifier
 * Keeps Layer 1 (`src/kernel/access.ts`, `src/kernel/identity.ts`) completely untouched.
 * Zero SQL, HTTP, DOM, or app-specific references.
 */

import type { AccessConstraintHook } from "../kernel/access";
import {
  deriveDidFromPubKey,
  isValidSigningPubKeyFormat,
  verifyCanonicalMaterial,
} from "../kernel/identity";

export interface CredentialPolicy {
  expiresAt?: string;
  maxUses?: number;
  bindFirstDevice?: boolean;
  requireApproval?: boolean;
  paused?: boolean;
  isAutomation?: boolean;
}

export type CredentialPresetId =
  | "invite_single"
  | "invite_group"
  | "waiting_room"
  | "pair_device"
  | "automation";

export interface PendingDeviceRequest {
  deviceDid: string;
  platformLabel?: string;
  formFactor?: string;
  requestedAt: string;
  colo?: string;
}

export interface TokenPolicyMeta {
  policy: CredentialPolicy;
  useCount: number;
  boundDeviceDid: string | null;
  seenDevices: string[];
  approvedDevices: string[];
  pendingDevices: PendingDeviceRequest[];
  lastUsedAt: string | null;
  lastColo: string | null;
}

export type AccessLogKind =
  | "ws_connect"
  | "state_read"
  | "export"
  | "intent"
  | "invite_redeem"
  | "auth_fail"
  | "policy_denied"
  | "token_updated";

export type AccessAuthKind = "open" | "token" | "grant" | "signed_key" | "none";
export type AccessOutcome = "ok" | "pending" | "denied";
export type TrustTier = "trusted" | "automation" | "pending" | "unknown";

export interface AccessLogEntry {
  id: number;
  ts: string;
  kind: AccessLogKind;
  authKind: AccessAuthKind;
  credId: string | null;
  claimedAlias: string | null;
  verifiedDid: string | null;
  deviceVerified: boolean;
  clientKind: "browser" | "script";
  platformLabel: string | null;
  colo: string | null;
  outcome: AccessOutcome;
  detail: string | null;
  tier: TrustTier;
}

export const ACCESS_LOG_MAX_ROWS = 1000;
export const ACCESS_LOG_COALESCE_MS = 5 * 60 * 1000;
export const MAX_SEEN_DEVICES_PER_TOKEN = 25;
export const WS_NONCE_TTL_MS = 60 * 1000;

export function emptyTokenPolicyMeta(): TokenPolicyMeta {
  return {
    policy: {},
    useCount: 0,
    boundDeviceDid: null,
    seenDevices: [],
    approvedDevices: [],
    pendingDevices: [],
    lastUsedAt: null,
    lastColo: null,
  };
}

export function sanitizeCredentialPolicy(raw: unknown): CredentialPolicy {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const obj = raw as Record<string, unknown>;
  const policy: CredentialPolicy = {};
  if (typeof obj.expiresAt === "string" && obj.expiresAt.trim()) {
    const ms = Date.parse(obj.expiresAt.trim());
    if (Number.isFinite(ms)) policy.expiresAt = new Date(ms).toISOString();
  }
  if (typeof obj.maxUses === "number" && Number.isFinite(obj.maxUses) && obj.maxUses >= 1) {
    policy.maxUses = Math.min(10000, Math.trunc(obj.maxUses));
  }
  if (obj.bindFirstDevice === true) policy.bindFirstDevice = true;
  if (obj.requireApproval === true) policy.requireApproval = true;
  if (obj.paused === true) policy.paused = true;
  if (obj.isAutomation === true) policy.isAutomation = true;
  return policy;
}

export function resolveCredentialPreset(
  preset: unknown,
  rawPolicy?: unknown,
  nowMs = Date.now(),
): CredentialPolicy {
  const base = sanitizeCredentialPolicy(rawPolicy);
  const id = typeof preset === "string" ? preset.trim() : "";
  const inMs = (hours: number) => new Date(nowMs + hours * 3600 * 1000).toISOString();

  let presetDefaults: CredentialPolicy = {};
  switch (id) {
    case "invite_single":
      presetDefaults = { maxUses: 1, bindFirstDevice: true, expiresAt: inMs(24 * 7) };
      break;
    case "invite_group":
      presetDefaults = { maxUses: 25, bindFirstDevice: false, expiresAt: inMs(48) };
      break;
    case "waiting_room":
      presetDefaults = { bindFirstDevice: true, requireApproval: true, expiresAt: inMs(24 * 7) };
      break;
    case "pair_device":
      presetDefaults = { maxUses: 1, bindFirstDevice: true, requireApproval: true, expiresAt: inMs(0.25) };
      break;
    case "automation":
      presetDefaults = { isAutomation: true, bindFirstDevice: false };
      break;
    default:
      presetDefaults = {};
  }

  return {
    ...presetDefaults,
    ...base,
  };
}

export function isPolicyExpired(policy: CredentialPolicy, nowIso = new Date().toISOString()): boolean {
  if (!policy.expiresAt) return false;
  return nowIso > policy.expiresAt;
}

export interface PolicyEvalResult {
  ok: boolean;
  status?: number;
  code?: "paused" | "expired" | "device_bound_mismatch" | "max_uses_reached" | "approval_required";
  error?: string;
  pendingApproval?: boolean;
  anomaly?: boolean;
}

/**
 * Evaluates optional Layer 6 runtime policy options on top of Layer 1's `evaluateAccess`.
 */
export function evaluateCredentialPolicy(
  meta: TokenPolicyMeta,
  ctx: {
    deviceDid?: string | null;
    isTrustedDevice?: boolean;
    nowIso?: string;
    isRedeem?: boolean;
  },
): PolicyEvalResult {
  const { policy } = meta;
  const nowIso = ctx.nowIso ?? new Date().toISOString();
  const deviceDid = (ctx.deviceDid ?? "").trim() || null;

  if (policy.paused) {
    return {
      ok: false,
      status: 403,
      code: "paused",
      error: "This invite or access link is temporarily paused.",
    };
  }

  if (isPolicyExpired(policy, nowIso)) {
    return {
      ok: false,
      status: 401,
      code: "expired",
      error: "This invite or access link has expired.",
    };
  }

  if (
    policy.bindFirstDevice &&
    meta.boundDeviceDid &&
    deviceDid &&
    meta.boundDeviceDid !== deviceDid &&
    !meta.approvedDevices.includes(deviceDid)
  ) {
    return {
      ok: false,
      status: 403,
      code: "device_bound_mismatch",
      error: "This single-device invite was already claimed on another device.",
      anomaly: true,
    };
  }

  const isAlreadyKnownDevice = Boolean(
    deviceDid &&
      (meta.boundDeviceDid === deviceDid ||
        meta.seenDevices.includes(deviceDid) ||
        meta.approvedDevices.includes(deviceDid)),
  );

  if (policy.maxUses !== undefined && !isAlreadyKnownDevice) {
    if (ctx.isRedeem && meta.useCount >= policy.maxUses) {
      return {
        ok: false,
        status: 403,
        code: "max_uses_reached",
        error: policy.maxUses === 1
          ? "This single-use invite was already used on another device."
          : `This group invite reached its limit of ${policy.maxUses} devices.`,
        anomaly: policy.maxUses === 1,
      };
    }
    if (!ctx.isRedeem && meta.useCount >= policy.maxUses && meta.seenDevices.length > 0 && deviceDid) {
      return {
        ok: false,
        status: 403,
        code: "max_uses_reached",
        error: policy.maxUses === 1
          ? "This single-use invite was already used on another device."
          : `This group invite reached its limit of ${policy.maxUses} devices.`,
        anomaly: policy.maxUses === 1,
      };
    }
  }

  if (policy.requireApproval) {
    const approved = Boolean(
      ctx.isTrustedDevice || (deviceDid && meta.approvedDevices.includes(deviceDid)),
    );
    if (!approved) {
      return {
        ok: false,
        status: 403,
        code: "approval_required",
        pendingApproval: true,
        error: "Waiting for workspace admin approval for this device.",
      };
    }
  }

  return { ok: true };
}

/**
 * Adapts Layer 6 `CredentialPolicy` evaluation directly into Layer 1's neutral
 * `AccessConstraintHook` contract so `evaluateAccess({ constraintHooks })`
 * enforces any stack's policy options without baking them into Core.
 */
export function createCredentialPolicyHook(
  getMeta: (tokenId: string) => TokenPolicyMeta | null | undefined,
  opts: { isRedeem?: boolean; isTrustedDevice?: boolean } = {},
): AccessConstraintHook {
  return (ctx) => {
    if (ctx.authKind !== "token" || !ctx.tokenId) {
      return { ok: true };
    }
    const meta = getMeta(ctx.tokenId);
    if (!meta) return { ok: true };
    const deviceDid =
      typeof ctx.attributes?.deviceDid === "string" ? ctx.attributes.deviceDid : null;
    const isTrusted =
      ctx.attributes?.isTrustedDevice === true || opts.isTrustedDevice === true;
    const res = evaluateCredentialPolicy(meta, {
      deviceDid,
      isTrustedDevice: isTrusted,
      nowIso: ctx.nowIso,
      isRedeem: opts.isRedeem,
    });
    if (res.ok) return { ok: true };
    return {
      ok: false,
      status: res.status,
      code: res.code,
      error: res.error,
      pending: res.pendingApproval,
      anomaly: res.anomaly,
    };
  };
}

export function buildWsChallengeMaterial(cellId: string, nonce: string): string {
  return `sovereign-cell-ws/v1\n${cellId.trim().toLowerCase()}\n${nonce.trim()}`;
}

export function generateWsChallengeNonce(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export async function verifyWsDeviceProof(input: {
  cellId: string;
  nonce: string;
  nonceIssuedAt?: string;
  pubKey: string;
  sig: string;
  nowMs?: number;
}): Promise<{ ok: boolean; did?: string; pubKey?: string; error?: string }> {
  const pubKey = String(input.pubKey ?? "").trim();
  const sig = String(input.sig ?? "").trim();
  const nonce = String(input.nonce ?? "").trim();
  if (!nonce || !pubKey || !sig) {
    return { ok: false, error: "Missing WebSocket challenge proof fields." };
  }
  if (!isValidSigningPubKeyFormat(pubKey)) {
    return { ok: false, error: "Invalid ECDSA P-256 public key format." };
  }
  if (input.nonceIssuedAt) {
    const issuedMs = Date.parse(input.nonceIssuedAt);
    const nowMs = input.nowMs ?? Date.now();
    if (!Number.isFinite(issuedMs) || nowMs - issuedMs > WS_NONCE_TTL_MS) {
      return { ok: false, error: "WebSocket authentication challenge expired." };
    }
  }
  const material = buildWsChallengeMaterial(input.cellId, nonce);
  const valid = await verifyCanonicalMaterial(pubKey, material, sig);
  if (!valid) {
    return { ok: false, error: "Invalid WebSocket ECDSA device proof signature." };
  }
  const did = await deriveDidFromPubKey(pubKey);
  return { ok: true, did, pubKey };
}

export function classifyAccessTier(input: {
  deviceVerified?: boolean;
  isTrustedKey?: boolean;
  isAutomation?: boolean;
  isPending?: boolean;
  outcome?: AccessOutcome;
}): TrustTier {
  if (input.isPending || input.outcome === "pending") return "pending";
  if (input.deviceVerified && input.isTrustedKey) return "trusted";
  if (input.isAutomation) return "automation";
  return "unknown";
}

export function isHighSignalAnomaly(entry: {
  kind: AccessLogKind;
  outcome: AccessOutcome;
  tier: TrustTier;
  detail?: string | null;
}): boolean {
  if (entry.detail === "multi_device_reuse" || entry.detail === "device_bound_mismatch") return true;
  if (entry.detail === "revoked_key" || entry.detail === "bad_ws_sig") return true;
  if (entry.kind === "export" && entry.tier === "unknown") return true;
  if (entry.kind === "auth_fail" || entry.kind === "policy_denied") return true;
  return false;
}

export function summarizeAccessAlerts(input: {
  entries: AccessLogEntry[];
  liveSessions: Array<{ tier?: TrustTier; pendingApproval?: boolean }>;
  pendingApprovalsCount: number;
}): {
  unknownLiveCount: number;
  pendingCount: number;
  anomalyCount: number;
  badgeCount: number;
  recentExportUnknown: number;
  recentDenied: number;
} {
  const unknownLiveCount = input.liveSessions.filter(
    (s) => !s.pendingApproval && s.tier === "unknown",
  ).length;
  const recentWindowMs = 24 * 3600 * 1000;
  const cutoff = Date.now() - recentWindowMs;
  let anomalyCount = 0;
  let recentExportUnknown = 0;
  let recentDenied = 0;
  for (const e of input.entries) {
    const tsMs = Date.parse(e.ts);
    if (Number.isFinite(tsMs) && tsMs < cutoff) continue;
    if (isHighSignalAnomaly(e)) anomalyCount += 1;
    if (e.kind === "export" && e.tier === "unknown") recentExportUnknown += 1;
    if (e.outcome === "denied") recentDenied += 1;
  }
  const badgeCount = unknownLiveCount + input.pendingApprovalsCount + (recentExportUnknown > 0 ? 1 : 0);
  return {
    unknownLiveCount,
    pendingCount: input.pendingApprovalsCount,
    anomalyCount,
    badgeCount,
    recentExportUnknown,
    recentDenied,
  };
}

/**
 * Layer 1/5: Pure Access Token & Scope Evaluation Engine
 * Zero Cloudflare, HTTP, SQL, or DOM dependencies.
 * Secrets are hashed via Web Crypto SHA-256 before persistence and never enter the Fact Log.
 */

import {
  base64UrlToBytes,
  bytesToBase64Url,
  canonicalJson,
  createEventId,
  deriveDidFromPubKey,
  isValidSigningPubKeyFormat,
  normalizeHandle,
  sha256Hex,
  signCanonicalMaterial,
  verifyCanonicalMaterial,
} from "./identity";
import {
  cloneScopeLens,
  intersectScopePatterns,
  matchesScopePattern,
  narrowScopeLens,
  type ScopeLensSpec,
} from "./lens";

export type AccessScope = "read" | "write" | "admin";
export type CellAccessMode = "open" | "public-read" | "token-required";

export const MAX_GRANT_DELEGATION_HOPS = 4;

export interface CapabilityGrantClaims {
  v: 1;
  jti: string;
  cellId: string;
  iss: string;
  issPubKey: string;
  issAlias: string;
  sub: string;
  subPubKey?: string;
  scopes: AccessScope[];
  allowedIntents?: string[];
  lens?: ScopeLensSpec;
  iat: string;
  exp?: string;
}

export interface CapabilityGrantHopClaims {
  jti: string;
  sub?: string;
  subPubKey?: string;
  scopes?: AccessScope[];
  allowedIntents?: string[];
  lens?: ScopeLensSpec;
  iat: string;
  exp?: string;
}

const GRANT_PREFIX = "scgrant_";
const HOP_SEP = "~";

export function buildCapabilityGrantMaterial(claims: CapabilityGrantClaims): string {
  return `sovereign-cell-grant/v1\n${canonicalJson({
    v: claims.v,
    jti: claims.jti,
    cellId: claims.cellId,
    iss: claims.iss,
    issPubKey: claims.issPubKey,
    issAlias: claims.issAlias,
    sub: claims.sub,
    ...(claims.subPubKey ? { subPubKey: claims.subPubKey } : {}),
    scopes: claims.scopes,
    ...(claims.allowedIntents && claims.allowedIntents.length > 0
      ? { allowedIntents: claims.allowedIntents }
      : {}),
    ...(claims.lens ? { lens: claims.lens } : {}),
    iat: claims.iat,
    ...(claims.exp ? { exp: claims.exp } : {}),
  })}`;
}

export function buildCapabilityGrantHopMaterial(
  prevSig: string,
  hop: CapabilityGrantHopClaims,
): string {
  return `sovereign-cell-grant-hop/v1\n${prevSig}\n${canonicalJson({
    jti: hop.jti,
    ...(hop.sub ? { sub: hop.sub } : {}),
    ...(hop.subPubKey ? { subPubKey: hop.subPubKey } : {}),
    ...(hop.scopes ? { scopes: hop.scopes } : {}),
    ...(hop.allowedIntents ? { allowedIntents: hop.allowedIntents } : {}),
    ...(hop.lens ? { lens: hop.lens } : {}),
    iat: hop.iat,
    ...(hop.exp ? { exp: hop.exp } : {}),
  })}`;
}

export async function mintSignedCapabilityGrant(
  issuerPrivateKey: CryptoKey,
  input: {
    jti?: string;
    cellId: string;
    issPubKey: string;
    issAlias: string;
    sub: string;
    subPubKey?: string;
    scopes: AccessScope[];
    allowedIntents?: string[];
    lens?: ScopeLensSpec;
    iat?: string;
    exp?: string;
  },
): Promise<string> {
  if (!isValidSigningPubKeyFormat(input.issPubKey)) {
    throw new Error("Invalid issuer signing public key.");
  }
  if (input.subPubKey && !isValidSigningPubKeyFormat(input.subPubKey)) {
    throw new Error("Invalid delegate subPubKey format.");
  }
  const iss = await deriveDidFromPubKey(input.issPubKey);
  const claims: CapabilityGrantClaims = {
    v: 1,
    jti: input.jti?.trim() || `grt_${createEventId().slice(0, 12)}`,
    cellId: input.cellId.trim().toLowerCase(),
    iss,
    issPubKey: input.issPubKey.trim(),
    issAlias: normalizeHandle(input.issAlias) || "@owner",
    sub: normalizeHandle(input.sub) || "@peer",
    ...(input.subPubKey ? { subPubKey: input.subPubKey.trim() } : {}),
    scopes: Array.from(new Set(input.scopes)),
    ...(input.allowedIntents && input.allowedIntents.length > 0
      ? { allowedIntents: Array.from(new Set(input.allowedIntents)) }
      : {}),
    ...(input.lens ? { lens: cloneScopeLens(input.lens) } : {}),
    iat: input.iat || new Date().toISOString(),
    ...(input.exp ? { exp: input.exp } : {}),
  };
  const material = buildCapabilityGrantMaterial(claims);
  const sig = await signCanonicalMaterial(issuerPrivateKey, material);
  const encodedClaims = bytesToBase64Url(new TextEncoder().encode(JSON.stringify(claims)));
  return `${GRANT_PREFIX}${encodedClaims}.${sig}`;
}

export async function attenuateSignedCapabilityGrant(
  parentGrant: string,
  delegatePrivateKey: CryptoKey,
  hop: Omit<CapabilityGrantHopClaims, "jti" | "iat"> & { jti?: string; iat?: string },
): Promise<string> {
  const trimmed = parentGrant.trim();
  if (!trimmed.startsWith(GRANT_PREFIX)) {
    throw new Error("Parent token is not a signed capability grant.");
  }
  const segments = trimmed.slice(GRANT_PREFIX.length).split(HOP_SEP);
  if (segments.length >= 1 + MAX_GRANT_DELEGATION_HOPS) {
    throw new Error(`Maximum grant delegation depth (${MAX_GRANT_DELEGATION_HOPS}) reached.`);
  }
  const lastSeg = segments[segments.length - 1];
  const lastDot = lastSeg.indexOf(".");
  if (lastDot === -1) {
    throw new Error("Malformed parent capability grant.");
  }
  const prevSig = lastSeg.slice(lastDot + 1);
  if (hop.subPubKey && !isValidSigningPubKeyFormat(hop.subPubKey)) {
    throw new Error("Invalid next-hop subPubKey format.");
  }
  const hopClaims: CapabilityGrantHopClaims = {
    jti: hop.jti?.trim() || `grt_${createEventId().slice(0, 12)}`,
    ...(hop.sub ? { sub: normalizeHandle(hop.sub) || "@peer" } : {}),
    ...(hop.subPubKey ? { subPubKey: hop.subPubKey.trim() } : {}),
    ...(hop.scopes ? { scopes: Array.from(new Set(hop.scopes)) } : {}),
    ...(hop.allowedIntents ? { allowedIntents: Array.from(new Set(hop.allowedIntents)) } : {}),
    ...(hop.lens ? { lens: cloneScopeLens(hop.lens) } : {}),
    iat: hop.iat || new Date().toISOString(),
    ...(hop.exp ? { exp: hop.exp } : {}),
  };
  const hopSig = await signCanonicalMaterial(
    delegatePrivateKey,
    buildCapabilityGrantHopMaterial(prevSig, hopClaims),
  );
  const encodedHop = bytesToBase64Url(new TextEncoder().encode(JSON.stringify(hopClaims)));
  return `${trimmed}${HOP_SEP}${encodedHop}.${hopSig}`;
}

export function extractCapabilityGrantChainJtis(rawGrantOrJti: string): string[] {
  const trimmed = rawGrantOrJti.trim();
  if (!trimmed) return [];
  if (!trimmed.startsWith(GRANT_PREFIX)) {
    return /^[A-Za-z0-9._:-]{1,128}$/.test(trimmed) ? [trimmed] : [];
  }
  const segments = trimmed.slice(GRANT_PREFIX.length).split(HOP_SEP);
  const jtis: string[] = [];
  for (const seg of segments) {
    const dotIdx = seg.indexOf(".");
    if (dotIdx === -1) return [];
    try {
      const parsed = JSON.parse(
        new TextDecoder().decode(base64UrlToBytes(seg.slice(0, dotIdx))),
      ) as { jti?: unknown };
      const jti = typeof parsed?.jti === "string" ? parsed.jti.trim() : "";
      if (!/^[A-Za-z0-9._:-]{1,128}$/.test(jti)) return [];
      jtis.push(jti);
    } catch {
      return [];
    }
  }
  return jtis;
}

export function extractCapabilityGrantJti(rawGrantOrJti: string): string | null {
  const chain = extractCapabilityGrantChainJtis(rawGrantOrJti);
  return chain.length > 0 ? chain[0] : null;
}

export async function verifySignedCapabilityGrant(
  rawGrant: string,
  opts: {
    cellId?: string;
    trustedIssuerPubKeys?: readonly string[];
    revokedGrantIds?: readonly string[];
    nowIso?: string;
  } = {},
): Promise<{
  ok: boolean;
  status?: number;
  error?: string;
  claims?: CapabilityGrantClaims;
  chainJtis?: string[];
}> {
  const trimmed = rawGrant.trim();
  if (!trimmed.startsWith(GRANT_PREFIX)) {
    return { ok: false, status: 401, error: "Not a signed capability grant." };
  }
  const segments = trimmed.slice(GRANT_PREFIX.length).split(HOP_SEP);
  if (segments.length > 1 + MAX_GRANT_DELEGATION_HOPS) {
    return {
      ok: false,
      status: 403,
      error: `Capability grant delegation chain exceeds max hops (${MAX_GRANT_DELEGATION_HOPS}).`,
    };
  }
  const rootDot = segments[0].indexOf(".");
  if (rootDot === -1) {
    return { ok: false, status: 401, error: "Malformed capability grant token." };
  }
  const claimsPart = segments[0].slice(0, rootDot);
  let prevSig = segments[0].slice(rootDot + 1);
  let claims: CapabilityGrantClaims;
  try {
    const jsonStr = new TextDecoder().decode(base64UrlToBytes(claimsPart));
    claims = JSON.parse(jsonStr) as CapabilityGrantClaims;
  } catch {
    return { ok: false, status: 401, error: "Invalid capability grant encoding." };
  }

  if (
    !claims ||
    claims.v !== 1 ||
    !claims.jti ||
    !claims.cellId ||
    !claims.iss ||
    !isValidSigningPubKeyFormat(claims.issPubKey) ||
    !Array.isArray(claims.scopes)
  ) {
    return { ok: false, status: 401, error: "Incomplete capability grant claims." };
  }

  if (opts.cellId && claims.cellId !== opts.cellId.trim().toLowerCase()) {
    return {
      ok: false,
      status: 403,
      error: `Capability grant is scoped to Space "@${claims.cellId}", not "@${opts.cellId}".`,
    };
  }

  const revokedSet = new Set(opts.revokedGrantIds ?? []);
  if (revokedSet.has(claims.jti)) {
    return { ok: false, status: 401, error: "Capability grant has been revoked." };
  }

  const nowIso = opts.nowIso ?? new Date().toISOString();
  if (claims.exp && isIsoExpired(claims.exp, nowIso)) {
    return { ok: false, status: 401, error: "Capability grant has expired." };
  }

  const trusted = new Set((opts.trustedIssuerPubKeys ?? []).map((k) => k.trim()).filter(Boolean));
  if (!trusted.has(claims.issPubKey.trim())) {
    return {
      ok: false,
      status: 401,
      error: "Capability grant issuer key is not an authorized signer for this Space.",
    };
  }

  const expectedDid = await deriveDidFromPubKey(claims.issPubKey);
  if (claims.iss !== expectedDid) {
    return { ok: false, status: 401, error: "Capability grant issuer DID mismatch." };
  }

  const sigValid = await verifyCanonicalMaterial(
    claims.issPubKey,
    buildCapabilityGrantMaterial(claims),
    prevSig,
  );
  if (!sigValid) {
    return { ok: false, status: 401, error: "Capability grant ECDSA signature verification failed." };
  }

  const chainJtis: string[] = [claims.jti];
  let effectiveSub = claims.sub;
  let effectiveSubPubKey = claims.subPubKey;
  let effectiveScopes: AccessScope[] = Array.from(new Set(claims.scopes));
  let effectiveAllowedIntents: string[] | undefined =
    claims.allowedIntents && claims.allowedIntents.length > 0
      ? Array.from(new Set(claims.allowedIntents))
      : undefined;
  let effectiveLens: ScopeLensSpec | undefined = cloneScopeLens(claims.lens);

  for (let i = 1; i < segments.length; i += 1) {
    const hopDot = segments[i].indexOf(".");
    if (hopDot === -1) {
      return { ok: false, status: 401, error: `Malformed delegation hop #${i}.` };
    }
    if (!effectiveSubPubKey || !isValidSigningPubKeyFormat(effectiveSubPubKey)) {
      return {
        ok: false,
        status: 403,
        error: `Delegation hop #${i} is invalid because parent grant does not bind a delegate subPubKey.`,
      };
    }
    let hop: CapabilityGrantHopClaims;
    try {
      hop = JSON.parse(
        new TextDecoder().decode(base64UrlToBytes(segments[i].slice(0, hopDot))),
      ) as CapabilityGrantHopClaims;
    } catch {
      return { ok: false, status: 401, error: `Invalid delegation hop #${i} encoding.` };
    }
    const hopSig = segments[i].slice(hopDot + 1);
    if (!hop || !hop.jti || !hop.iat) {
      return { ok: false, status: 401, error: `Incomplete delegation hop #${i} claims.` };
    }
    if (revokedSet.has(hop.jti)) {
      return { ok: false, status: 401, error: `Delegation hop #${i} has been revoked.` };
    }
    if (hop.exp && isIsoExpired(hop.exp, nowIso)) {
      return { ok: false, status: 401, error: `Delegation hop #${i} has expired.` };
    }
    const hopOk = await verifyCanonicalMaterial(
      effectiveSubPubKey,
      buildCapabilityGrantHopMaterial(prevSig, hop),
      hopSig,
    );
    if (!hopOk) {
      return {
        ok: false,
        status: 401,
        error: `Delegation hop #${i} ECDSA signature verification failed.`,
      };
    }

    chainJtis.push(hop.jti);
    if (hop.sub) effectiveSub = hop.sub;
    effectiveSubPubKey = hop.subPubKey;

    if (Array.isArray(hop.scopes)) {
      const parentSet = new Set(effectiveScopes);
      effectiveScopes = Array.from(new Set(hop.scopes)).filter((s) => parentSet.has(s));
    }
    if (hop.allowedIntents !== undefined) {
      effectiveAllowedIntents = intersectScopePatterns(effectiveAllowedIntents, hop.allowedIntents);
    }
    if (hop.lens !== undefined) {
      effectiveLens = narrowScopeLens(effectiveLens, hop.lens);
    }
    prevSig = hopSig;
  }

  return {
    ok: true,
    chainJtis,
    claims: {
      ...claims,
      sub: effectiveSub,
      ...(effectiveSubPubKey ? { subPubKey: effectiveSubPubKey } : {}),
      scopes: effectiveScopes,
      ...(effectiveAllowedIntents !== undefined ? { allowedIntents: effectiveAllowedIntents } : {}),
      ...(effectiveLens !== undefined ? { lens: effectiveLens } : {}),
    },
  };
}

export function constantTimeEqual(a: string, b: string): boolean {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const maxLen = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < maxLen; i += 1) {
    const ca = i < a.length ? a.charCodeAt(i) : 0;
    const cb = i < b.length ? b.charCodeAt(i) : 0;
    diff |= ca ^ cb;
  }
  return diff === 0;
}

export function isIsoExpired(expIso: string, nowIso?: string): boolean {
  const expMs = Date.parse(expIso);
  if (!Number.isFinite(expMs)) return true; // fail closed on malformed expiry timestamps
  const nowMs = nowIso ? Date.parse(nowIso) : Date.now();
  if (!Number.isFinite(nowMs)) return true;
  return nowMs > expMs;
}

export interface StoredAccessToken {
  id: string;
  label: string;
  tokenHash: string;
  scopes: AccessScope[];
  allowedIntents?: string[];
  createdAt: string;
  createdBy: string;
  revokedAt: string | null;
  expiresAt?: string | null;
}

export interface PublicAccessToken {
  id: string;
  label: string;
  scopes: AccessScope[];
  allowedIntents?: string[];
  createdAt: string;
  createdBy: string;
  revokedAt: string | null;
  expiresAt?: string | null;
}

/** JSON/RPC-safe metadata map returned by composable AccessConstraintHooks. */
export type AccessMetaValue = string | number | boolean | null;
export type AccessMetaMap = Record<string, AccessMetaValue>;

export interface AccessCheckResult {
  ok: boolean;
  status?: number;
  code?: string;
  error?: string;
  pending?: boolean;
  anomaly?: boolean;
  authenticated?: boolean;
  tokenId?: string;
  grantJti?: string;
  grantChainJtis?: string[];
  principalAlias?: string;
  scopes: AccessScope[];
  allowedIntents?: string[];
  lens?: ScopeLensSpec;
  meta?: AccessMetaMap;
}

/**
 * Neutral extension contract allowing any stack or runtime scope to map intents
 * to required scopes without forking Core.
 */
export type ScopeResolver = (intentId: string) => AccessScope;

/**
 * Neutral context handed to composable AccessConstraintHook evaluators after
 * Core verifies credential authenticity and baseline scopes.
 */
export interface AccessConstraintContext {
  authKind: "open" | "token" | "grant";
  accessMode: CellAccessMode;
  requiredScope: AccessScope;
  intentId?: string;
  cellId?: string;
  tokenId?: string;
  grantJti?: string;
  principalAlias?: string;
  scopes: readonly AccessScope[];
  allowedIntents?: readonly string[];
  lens?: ScopeLensSpec;
  nowIso: string;
  attributes?: AccessMetaMap;
}

export interface AccessConstraintResult {
  ok: boolean;
  status?: number;
  code?: string;
  error?: string;
  pending?: boolean;
  anomaly?: boolean;
  meta?: AccessMetaMap;
}

/**
 * Composable policy hook so any stack (single-use invites, waiting rooms,
 * device binding, quotas, org SSO, automation lanes) plugs directly into
 * Layer 1 `evaluateAccess` without baking policy assumptions into Core.
 */
export type AccessConstraintHook = (
  ctx: AccessConstraintContext,
) => AccessConstraintResult | Promise<AccessConstraintResult>;

export function generateRawAccessToken(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `sc_${hex}`;
}

export async function hashAccessToken(rawToken: string): Promise<string> {
  return sha256Hex(rawToken.trim());
}

export function extractBearerToken(
  authHeader: string | null,
  xCellToken: string | null,
  queryToken?: string | null,
): string | null {
  if (authHeader) {
    const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
    if (match && match[1].trim()) {
      return match[1].trim();
    }
  }
  if (xCellToken && xCellToken.trim()) {
    return xCellToken.trim();
  }
  if (queryToken && queryToken.trim()) {
    return queryToken.trim();
  }
  return null;
}

export function hasRequiredScope(
  scopes: readonly AccessScope[],
  required: AccessScope,
): boolean {
  if (scopes.includes("admin")) return true;
  if (required === "write") return scopes.includes("write");
  if (required === "read") return scopes.includes("read") || scopes.includes("write");
  return false;
}

export function requiredScopeForIntent(
  intentId: string,
  resolver?: ScopeResolver,
): AccessScope {
  if (resolver) return resolver(intentId);
  return intentId.startsWith("kernel.") ? "admin" : "write";
}

function checkScopesAndIntents(input: {
  label: "Grant" | "Token";
  scopes: readonly AccessScope[];
  requiredScope: AccessScope;
  intentId?: string;
  allowedIntents?: readonly string[];
  lens?: ScopeLensSpec;
}): AccessCheckResult | null {
  if (!hasRequiredScope(input.scopes, input.requiredScope)) {
    return {
      ok: false,
      status: 403,
      code: "insufficient_scope",
      error: `${input.label} scope insufficient. Requires "${input.requiredScope}" scope.`,
      scopes: [...input.scopes],
      allowedIntents: input.allowedIntents ? [...input.allowedIntents] : undefined,
      ...(input.lens ? { lens: cloneScopeLens(input.lens) } : {}),
    };
  }
  if (
    input.intentId &&
    input.allowedIntents &&
    input.allowedIntents.length > 0 &&
    !matchesScopePattern(input.allowedIntents, input.intentId)
  ) {
    return {
      ok: false,
      status: 403,
      code: "intent_not_allowed",
      error: `${input.label} is not permitted to dispatch intent "${input.intentId}".`,
      scopes: [...input.scopes],
      allowedIntents: [...input.allowedIntents],
      ...(input.lens ? { lens: cloneScopeLens(input.lens) } : {}),
    };
  }
  if (
    input.intentId &&
    input.lens?.intents !== undefined &&
    !matchesScopePattern(input.lens.intents, input.intentId)
  ) {
    return {
      ok: false,
      status: 403,
      code: "lens_denied",
      error: `${input.label} Scope Lens does not permit intent "${input.intentId}".`,
      scopes: [...input.scopes],
      allowedIntents: input.allowedIntents ? [...input.allowedIntents] : undefined,
      lens: cloneScopeLens(input.lens),
    };
  }
  return null;
}

async function runConstraintHooks(
  hooks: readonly AccessConstraintHook[] | undefined,
  ctx: AccessConstraintContext,
  base: AccessCheckResult,
): Promise<AccessCheckResult> {
  if (!hooks || hooks.length === 0) return base;
  let mergedMeta: AccessMetaMap | undefined = base.meta;
  for (const hook of hooks) {
    const res = await hook(ctx);
    if (res.meta) {
      mergedMeta = { ...(mergedMeta ?? {}), ...res.meta };
    }
    if (!res.ok) {
      return {
        ...base,
        ok: false,
        status: res.status ?? 403,
        code: res.code,
        error: res.error ?? "Access denied by policy constraint.",
        pending: res.pending,
        anomaly: res.anomaly,
        ...(mergedMeta ? { meta: mergedMeta } : {}),
      };
    }
  }
  return mergedMeta ? { ...base, meta: mergedMeta } : base;
}

export function toPublicAccessToken(token: StoredAccessToken): PublicAccessToken {
  const pub: PublicAccessToken = {
    id: token.id,
    label: token.label,
    scopes: [...token.scopes],
    createdAt: token.createdAt,
    createdBy: token.createdBy,
    revokedAt: token.revokedAt,
    ...(token.expiresAt ? { expiresAt: token.expiresAt } : {}),
  };
  if (token.allowedIntents && token.allowedIntents.length > 0) {
    pub.allowedIntents = [...token.allowedIntents];
  }
  return pub;
}

export async function evaluateAccess(input: {
  accessMode: CellAccessMode;
  requiredScope: AccessScope;
  intentId?: string;
  rawToken: string | null;
  tokens: readonly StoredAccessToken[];
  cellId?: string;
  trustedIssuerPubKeys?: readonly string[];
  revokedGrantIds?: readonly string[];
  nowIso?: string;
  /** Optional composable policy hooks executed after baseline authentication & scope checks. */
  constraintHooks?: readonly AccessConstraintHook[];
  /** Optional caller attributes passed through to constraint hooks (device DID, region, etc.). */
  attributes?: AccessMetaMap;
}): Promise<AccessCheckResult> {
  const cleanedToken = input.rawToken?.trim() || null;
  const nowIso = input.nowIso ?? new Date().toISOString();

  if (cleanedToken && cleanedToken.startsWith(GRANT_PREFIX)) {
    const grantRes = await verifySignedCapabilityGrant(cleanedToken, {
      cellId: input.cellId,
      trustedIssuerPubKeys: input.trustedIssuerPubKeys,
      revokedGrantIds: input.revokedGrantIds,
      nowIso,
    });
    if (!grantRes.ok || !grantRes.claims) {
      return {
        ok: false,
        status: grantRes.status ?? 401,
        code: "invalid_grant",
        error: grantRes.error ?? "Invalid capability grant.",
        scopes: [],
      };
    }
    const claims = grantRes.claims;
    const denied = checkScopesAndIntents({
      label: "Grant",
      scopes: claims.scopes,
      requiredScope: input.requiredScope,
      intentId: input.intentId,
      allowedIntents: claims.allowedIntents,
      lens: claims.lens,
    });
    if (denied) return denied;

    const okResult: AccessCheckResult = {
      ok: true,
      authenticated: true,
      grantJti: claims.jti,
      grantChainJtis: grantRes.chainJtis,
      principalAlias: claims.sub,
      scopes: [...claims.scopes],
      allowedIntents: claims.allowedIntents ? [...claims.allowedIntents] : undefined,
      ...(claims.lens ? { lens: cloneScopeLens(claims.lens) } : {}),
    };
    return runConstraintHooks(
      input.constraintHooks,
      {
        authKind: "grant",
        accessMode: input.accessMode,
        requiredScope: input.requiredScope,
        intentId: input.intentId,
        cellId: input.cellId,
        grantJti: claims.jti,
        principalAlias: claims.sub,
        scopes: okResult.scopes,
        allowedIntents: okResult.allowedIntents,
        lens: okResult.lens,
        nowIso,
        attributes: input.attributes,
      },
      okResult,
    );
  }

  if (cleanedToken) {
    const hashed = await hashAccessToken(cleanedToken);
    const match = input.tokens.find((t) => t.revokedAt === null && constantTimeEqual(t.tokenHash, hashed));
    if (!match) {
      return {
        ok: false,
        status: 401,
        code: "invalid_token",
        error: "Invalid or revoked access token.",
        scopes: [],
      };
    }
    if (match.expiresAt && isIsoExpired(match.expiresAt, nowIso)) {
      return {
        ok: false,
        status: 401,
        code: "token_expired",
        error: "Access token has expired.",
        scopes: [],
      };
    }

    const denied = checkScopesAndIntents({
      label: "Token",
      scopes: match.scopes,
      requiredScope: input.requiredScope,
      intentId: input.intentId,
      allowedIntents: match.allowedIntents,
    });
    if (denied) return denied;

    const okResult: AccessCheckResult = {
      ok: true,
      authenticated: true,
      tokenId: match.id,
      principalAlias: match.label,
      scopes: [...match.scopes],
      allowedIntents: match.allowedIntents ? [...match.allowedIntents] : undefined,
    };
    return runConstraintHooks(
      input.constraintHooks,
      {
        authKind: "token",
        accessMode: input.accessMode,
        requiredScope: input.requiredScope,
        intentId: input.intentId,
        cellId: input.cellId,
        tokenId: match.id,
        principalAlias: match.label,
        scopes: okResult.scopes,
        allowedIntents: okResult.allowedIntents,
        nowIso,
        attributes: input.attributes,
      },
      okResult,
    );
  }

  if (input.accessMode === "open") {
    const okResult: AccessCheckResult = {
      ok: true,
      authenticated: false,
      scopes: ["read", "write", "admin"],
    };
    return runConstraintHooks(
      input.constraintHooks,
      {
        authKind: "open",
        accessMode: input.accessMode,
        requiredScope: input.requiredScope,
        intentId: input.intentId,
        cellId: input.cellId,
        scopes: okResult.scopes,
        nowIso,
        attributes: input.attributes,
      },
      okResult,
    );
  }

  if (input.accessMode === "public-read") {
    if (input.requiredScope === "read") {
      const okResult: AccessCheckResult = {
        ok: true,
        authenticated: false,
        scopes: ["read"],
      };
      return runConstraintHooks(
        input.constraintHooks,
        {
          authKind: "open",
          accessMode: input.accessMode,
          requiredScope: input.requiredScope,
          intentId: input.intentId,
          cellId: input.cellId,
          scopes: okResult.scopes,
          nowIso,
          attributes: input.attributes,
        },
        okResult,
      );
    }
    return {
      ok: false,
      status: 401,
      code: "token_required",
      error: `Access token required for "${input.requiredScope}" scope on this public-read workspace.`,
      scopes: ["read"],
    };
  }

  return {
    ok: false,
    status: 401,
    code: "token_required",
    error: "Access token required for this workspace.",
    scopes: [],
  };
}

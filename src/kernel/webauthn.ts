/**
 * Layer 1/3: Pure Mainstream 3-Tier Identity Ladder Primitives
 *   - Tier 0: Zero-login guest (`did:p256` + `scgrant_`, see identity.ts & access.ts)
 *   - Tier 1: Server-verified synced WebAuthn Passkeys (ES256 / ECDSA P-256) +
 *             Portable `@handle` Home Identity Cell Claims (`scid_v1_`)
 *   - Tier 2: Privacy-safe Edge Email OTP challenges (stores ONLY salted SHA-256
 *             emailHash & codeHash outside the immutable Fact Log — zero PII in `events`)
 *
 * Zero Cloudflare, Node, SQL, DOM, or third-party crypto dependencies.
 */

import { constantTimeEqual } from "./access";
import {
  base64UrlToBytes,
  bytesToBase64Url,
  canonicalJson,
  deriveDidFromPubKey,
  normalizeHandle,
  sha256Hex,
  signCanonicalMaterial,
  verifyCanonicalMaterial,
} from "./identity";

export const HOME_IDENTITY_CLAIM_PREFIX = "scid_v1_";
export const HOME_IDENTITY_CLAIM_FORMAT = "sovereign-cell-home-identity/v1";

// ---------- ECDSA P-256 ASN.1 DER <-> IEEE P1363 Raw (r || s) Converters ----------

/**
 * Converts a WebAuthn ASN.1 DER-encoded ECDSA P-256 signature (`30 len 02 rLen r 02 sLen s`)
 * into the 64-byte raw IEEE P1363 `(r || s)` format required by WebCrypto `ECDSA`.
 */
export function derSignatureToRawP256(der: Uint8Array): Uint8Array {
  if (der.byteLength === 64 && der[0] !== 0x30) {
    return der;
  }
  if (der.byteLength < 8 || der[0] !== 0x30) {
    throw new Error("Invalid ASN.1 DER ECDSA signature header.");
  }
  let offset = 2;
  let seqLen = der[1];
  if (seqLen & 0x80) {
    const lenBytes = seqLen & 0x7f;
    if (lenBytes === 0 || lenBytes > 4 || 2 + lenBytes > der.byteLength) {
      throw new Error("Invalid ASN.1 DER ECDSA signature length encoding.");
    }
    seqLen = 0;
    for (let i = 0; i < lenBytes; i += 1) {
      seqLen = (seqLen << 8) | der[2 + i];
    }
    offset = 2 + lenBytes;
  }
  if (seqLen < 6 || offset + seqLen !== der.byteLength) {
    throw new Error("Invalid ASN.1 DER ECDSA signature length.");
  }

  if (offset + 2 > der.byteLength || der[offset] !== 0x02) {
    throw new Error("Invalid ASN.1 DER signature (missing R integer tag).");
  }
  const rLen = der[offset + 1];
  const rStart = offset + 2;
  if (rLen === 0 || rStart + rLen > der.byteLength) {
    throw new Error("Invalid ASN.1 DER signature (invalid R length).");
  }
  const rSlice = der.subarray(rStart, rStart + rLen);
  if ((rSlice[0] & 0x80) !== 0) {
    throw new Error("Invalid ASN.1 DER signature (negative R integer).");
  }
  if (rLen > 1 && rSlice[0] === 0 && (rSlice[1] & 0x80) === 0) {
    throw new Error("Invalid ASN.1 DER signature (non-minimal R padding).");
  }

  offset = rStart + rLen;
  if (offset + 2 > der.byteLength || der[offset] !== 0x02) {
    throw new Error("Invalid ASN.1 DER signature (missing S integer tag).");
  }
  const sLen = der[offset + 1];
  const sStart = offset + 2;
  if (sLen === 0 || sStart + sLen !== der.byteLength) {
    throw new Error("Invalid ASN.1 DER signature (invalid S length or trailing bytes).");
  }
  const sSlice = der.subarray(sStart, sStart + sLen);
  if ((sSlice[0] & 0x80) !== 0) {
    throw new Error("Invalid ASN.1 DER signature (negative S integer).");
  }
  if (sLen > 1 && sSlice[0] === 0 && (sSlice[1] & 0x80) === 0) {
    throw new Error("Invalid ASN.1 DER signature (non-minimal S padding).");
  }

  const out = new Uint8Array(64);
  const copyComponent = (src: Uint8Array, destOffset: number) => {
    let start = 0;
    while (start < src.byteLength && src[start] === 0) start += 1;
    const trimmed = src.subarray(start);
    if (trimmed.byteLength > 32) {
      throw new Error("ECDSA P-256 signature component exceeds 32 bytes.");
    }
    out.set(trimmed, destOffset + (32 - trimmed.byteLength));
  };
  copyComponent(rSlice, 0);
  copyComponent(sSlice, 32);
  return out;
}

/**
 * Encodes a 64-byte raw IEEE P1363 P-256 signature into standard WebAuthn ASN.1 DER format.
 */
export function rawP256ToDerSignature(raw: Uint8Array): Uint8Array {
  if (raw.byteLength !== 64) {
    throw new Error("Expected 64-byte raw P-256 signature.");
  }
  const encodeInt = (slice: Uint8Array): Uint8Array => {
    let start = 0;
    while (start < slice.byteLength - 1 && slice[start] === 0) start += 1;
    const trimmed = slice.subarray(start);
    const needsPad = (trimmed[0] & 0x80) !== 0;
    const res = new Uint8Array((needsPad ? 1 : 0) + trimmed.byteLength);
    if (needsPad) res[0] = 0x00;
    res.set(trimmed, needsPad ? 1 : 0);
    return res;
  };
  const r = encodeInt(raw.subarray(0, 32));
  const s = encodeInt(raw.subarray(32, 64));
  const seqLen = 2 + r.byteLength + 2 + s.byteLength;
  const out = new Uint8Array(2 + seqLen);
  let pos = 0;
  out[pos++] = 0x30;
  out[pos++] = seqLen;
  out[pos++] = 0x02;
  out[pos++] = r.byteLength;
  out.set(r, pos);
  pos += r.byteLength;
  out[pos++] = 0x02;
  out[pos++] = s.byteLength;
  out.set(s, pos);
  return out;
}

// ---------- Tier 1A: Server-Verified WebAuthn Passkeys (ES256 / P-256) ----------

export interface StoredPasskeyRecord {
  credentialId: string;
  /** Uncompressed 65-byte raw P-256 public key (base64url) or SPKI DER (base64url) */
  pubKeyB64Url: string;
  keyFormat: "raw" | "spki";
  handle: string;
  label?: string;
  signCount: number;
  createdAt: string;
  lastUsedAt?: string;
  transports?: string[];
}

export interface WebAuthnChallengeRecord {
  challengeId: string;
  challenge: string;
  rpId: string;
  createdAt: string;
  expiresAt: string;
}

export interface ParsedAuthenticatorData {
  rpIdHashHex: string;
  flags: number;
  userPresent: boolean;
  userVerified: boolean;
  backupEligible: boolean;
  backupState: boolean;
  attestedCredentialData: boolean;
  signCount: number;
}

export function generateWebAuthnChallenge(
  rpId: string,
  ttlSeconds = 300,
): WebAuthnChallengeRecord {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  const now = Date.now();
  return {
    challengeId: `wk_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`,
    challenge: bytesToBase64Url(bytes),
    rpId: rpId.trim().toLowerCase(),
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + Math.max(30, ttlSeconds) * 1000).toISOString(),
  };
}

export function parseAuthenticatorData(authData: Uint8Array): ParsedAuthenticatorData {
  if (authData.byteLength < 37) {
    throw new Error("authenticatorData must be at least 37 bytes.");
  }
  const rpIdHashHex = Array.from(authData.subarray(0, 32), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
  const flags = authData[32];
  const view = new DataView(authData.buffer, authData.byteOffset, authData.byteLength);
  const signCount = view.getUint32(33, false);
  return {
    rpIdHashHex,
    flags,
    userPresent: (flags & 0x01) !== 0,
    userVerified: (flags & 0x04) !== 0,
    backupEligible: (flags & 0x08) !== 0,
    backupState: (flags & 0x10) !== 0,
    attestedCredentialData: (flags & 0x40) !== 0,
    signCount,
  };
}

async function importPasskeyP256PublicKey(
  pubKeyB64Url: string,
  keyFormat: "raw" | "spki" = "raw",
): Promise<CryptoKey> {
  const bytes = base64UrlToBytes(pubKeyB64Url);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return crypto.subtle.importKey(
    keyFormat,
    copy,
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["verify"],
  );
}

/**
 * Cryptographically verifies a WebAuthn `navigator.credentials.get()` ES256 assertion:
 *   1. Validates `clientDataJSON` (`type === "webauthn.get"`, `challenge`, `origin`).
 *   2. Validates `rpIdHash === SHA-256(rpId)` and User Presence (`UP`) flag.
 *   3. Enforces monotonic `signCount` anti-clone check when `previousSignCount > 0`.
 *   4. Verifies ECDSA P-256 / SHA-256 signature over `authenticatorData || SHA-256(clientDataJSON)`.
 */
export async function verifyWebAuthnAssertion(input: {
  pubKeyB64Url: string;
  keyFormat?: "raw" | "spki";
  rpId: string;
  expectedOrigin: string;
  expectedChallenge: string;
  clientDataJSONB64Url: string;
  authenticatorDataB64Url: string;
  signatureB64Url: string;
  previousSignCount?: number;
  requireUserVerification?: boolean;
}): Promise<{
  ok: boolean;
  reason?: string;
  signCount: number;
  userVerified: boolean;
  backupState: boolean;
}> {
  try {
    const clientDataBytes = base64UrlToBytes(input.clientDataJSONB64Url);
    const clientData = JSON.parse(new TextDecoder().decode(clientDataBytes)) as {
      type?: string;
      challenge?: string;
      origin?: string;
    };
    if (clientData.type !== "webauthn.get") {
      return { ok: false, reason: "Invalid WebAuthn clientData.type.", signCount: 0, userVerified: false, backupState: false };
    }
    if (!constantTimeEqual(String(clientData.challenge ?? ""), input.expectedChallenge)) {
      return { ok: false, reason: "WebAuthn challenge mismatch.", signCount: 0, userVerified: false, backupState: false };
    }
    const cleanOrigin = input.expectedOrigin.replace(/\/+$/, "");
    if (String(clientData.origin || "").replace(/\/+$/, "") !== cleanOrigin) {
      return { ok: false, reason: `WebAuthn origin mismatch (expected ${cleanOrigin}).`, signCount: 0, userVerified: false, backupState: false };
    }

    const authDataBytes = base64UrlToBytes(input.authenticatorDataB64Url);
    const parsedAuth = parseAuthenticatorData(authDataBytes);
    const expectedRpHash = await sha256Hex(input.rpId.trim().toLowerCase());
    if (!constantTimeEqual(parsedAuth.rpIdHashHex, expectedRpHash)) {
      return { ok: false, reason: "WebAuthn rpIdHash mismatch.", signCount: parsedAuth.signCount, userVerified: parsedAuth.userVerified, backupState: parsedAuth.backupState };
    }
    if (!parsedAuth.userPresent) {
      return { ok: false, reason: "WebAuthn User Presence (UP) flag is not set.", signCount: parsedAuth.signCount, userVerified: parsedAuth.userVerified, backupState: parsedAuth.backupState };
    }
    if (input.requireUserVerification && !parsedAuth.userVerified) {
      return { ok: false, reason: "WebAuthn User Verification (UV) flag required.", signCount: parsedAuth.signCount, userVerified: parsedAuth.userVerified, backupState: parsedAuth.backupState };
    }

    const prevCount = Math.max(0, Number(input.previousSignCount ?? 0));
    if (prevCount > 0 && parsedAuth.signCount <= prevCount) {
      return {
        ok: false,
        reason: `WebAuthn signCount rollback detected (got ${parsedAuth.signCount}, previous ${prevCount}).`,
        signCount: parsedAuth.signCount,
        userVerified: parsedAuth.userVerified,
        backupState: parsedAuth.backupState,
      };
    }

    const clientDataCopy = new Uint8Array(clientDataBytes.byteLength);
    clientDataCopy.set(clientDataBytes);
    const clientDataHash = new Uint8Array(await crypto.subtle.digest("SHA-256", clientDataCopy));
    const signedPayload = new Uint8Array(authDataBytes.byteLength + clientDataHash.byteLength);
    signedPayload.set(authDataBytes, 0);
    signedPayload.set(clientDataHash, authDataBytes.byteLength);

    const rawSig = derSignatureToRawP256(base64UrlToBytes(input.signatureB64Url));
    const sigCopy = new Uint8Array(rawSig.byteLength);
    sigCopy.set(rawSig);
    const pubKey = await importPasskeyP256PublicKey(input.pubKeyB64Url, input.keyFormat ?? "raw");
    const valid = await crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      pubKey,
      sigCopy,
      signedPayload,
    );
    if (!valid) {
      return { ok: false, reason: "WebAuthn ECDSA signature verification failed.", signCount: parsedAuth.signCount, userVerified: parsedAuth.userVerified, backupState: parsedAuth.backupState };
    }

    return {
      ok: true,
      signCount: parsedAuth.signCount,
      userVerified: parsedAuth.userVerified,
      backupState: parsedAuth.backupState,
    };
  } catch (err) {
    return {
      ok: false,
      reason: err instanceof Error ? err.message : String(err),
      signCount: 0,
      userVerified: false,
      backupState: false,
    };
  }
}

/**
 * Generates a realistic WebAuthn ES256 assertion (clientDataJSON + authenticatorData + DER signature)
 * for deterministic verification in tests and CLI tools.
 */
export async function createWebAuthnAssertion(input: {
  privateKey: CryptoKey;
  rpId: string;
  origin: string;
  challenge: string;
  signCount?: number;
  userVerified?: boolean;
  backupState?: boolean;
}): Promise<{
  clientDataJSONB64Url: string;
  authenticatorDataB64Url: string;
  signatureB64Url: string;
}> {
  const clientDataBytes = new TextEncoder().encode(
    JSON.stringify({
      type: "webauthn.get",
      challenge: input.challenge,
      origin: input.origin.replace(/\/+$/, ""),
      crossOrigin: false,
    }),
  );
  const rpHashBytes = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input.rpId.trim().toLowerCase())),
  );
  const authData = new Uint8Array(37);
  authData.set(rpHashBytes, 0);
  let flags = 0x01; // UP
  if (input.userVerified !== false) flags |= 0x04; // UV
  if (input.backupState) flags |= 0x18; // BE | BS
  authData[32] = flags;
  new DataView(authData.buffer).setUint32(33, Math.max(0, input.signCount ?? 1), false);

  const clientHash = new Uint8Array(await crypto.subtle.digest("SHA-256", clientDataBytes));
  const signedPayload = new Uint8Array(authData.byteLength + clientHash.byteLength);
  signedPayload.set(authData, 0);
  signedPayload.set(clientHash, authData.byteLength);

  const rawSig = new Uint8Array(
    await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, input.privateKey, signedPayload),
  );
  const derSig = rawP256ToDerSignature(rawSig);

  return {
    clientDataJSONB64Url: bytesToBase64Url(clientDataBytes),
    authenticatorDataB64Url: bytesToBase64Url(authData),
    signatureB64Url: bytesToBase64Url(derSig),
  };
}

// ---------- Tier 1B: Portable `@handle` Home Identity Cell Claims (`scid_v1_`) ----------

export interface HomeIdentityClaimPayload {
  format: typeof HOME_IDENTITY_CLAIM_FORMAT;
  handle: string;
  did: string;
  pubKeyToken: string;
  homeCellId: string;
  homeOrigin?: string;
  passkeyIds?: string[];
  issuedAt: string;
  expiresAt?: string;
}

export async function mintHomeCellIdentityClaim(
  privateKey: CryptoKey,
  input: {
    handle: string;
    pubKeyToken: string;
    homeCellId: string;
    homeOrigin?: string;
    passkeyIds?: string[];
    ttlSeconds?: number;
  },
): Promise<{ token: string; payload: HomeIdentityClaimPayload }> {
  const handle = normalizeHandle(input.handle, "@");
  if (!handle) throw new Error("Valid @handle is required for a Home Identity Cell claim.");
  const did = await deriveDidFromPubKey(input.pubKeyToken);
  const now = Date.now();
  const payload: HomeIdentityClaimPayload = {
    format: HOME_IDENTITY_CLAIM_FORMAT,
    handle,
    did,
    pubKeyToken: input.pubKeyToken.trim(),
    homeCellId: input.homeCellId.trim().toLowerCase(),
    ...(input.homeOrigin ? { homeOrigin: input.homeOrigin.replace(/\/+$/, "") } : {}),
    ...(input.passkeyIds && input.passkeyIds.length > 0 ? { passkeyIds: [...input.passkeyIds] } : {}),
    issuedAt: new Date(now).toISOString(),
    ...(input.ttlSeconds
      ? { expiresAt: new Date(now + Math.max(60, input.ttlSeconds) * 1000).toISOString() }
      : {}),
  };
  const sig = await signCanonicalMaterial(
    privateKey,
    `${HOME_IDENTITY_CLAIM_FORMAT}\n${canonicalJson(payload)}`,
  );
  const encoded = bytesToBase64Url(new TextEncoder().encode(JSON.stringify({ payload, sig })));
  return { token: `${HOME_IDENTITY_CLAIM_PREFIX}${encoded}`, payload };
}

export async function verifyHomeCellIdentityClaim(
  token: string,
  nowMs = Date.now(),
): Promise<{ ok: boolean; payload?: HomeIdentityClaimPayload; reason?: string }> {
  const trimmed = String(token ?? "").trim();
  if (!trimmed.startsWith(HOME_IDENTITY_CLAIM_PREFIX)) {
    return { ok: false, reason: "Invalid Home Identity Cell claim prefix." };
  }
  try {
    const raw = new TextDecoder().decode(
      base64UrlToBytes(trimmed.slice(HOME_IDENTITY_CLAIM_PREFIX.length)),
    );
    const parsed = JSON.parse(raw) as { payload?: HomeIdentityClaimPayload; sig?: string };
    const payload = parsed.payload;
    if (!payload || payload.format !== HOME_IDENTITY_CLAIM_FORMAT || !parsed.sig) {
      return { ok: false, reason: "Malformed Home Identity Cell claim." };
    }
    if (payload.expiresAt && Date.parse(payload.expiresAt) < nowMs) {
      return { ok: false, reason: "Home Identity Cell claim has expired." };
    }
    const expectedDid = await deriveDidFromPubKey(payload.pubKeyToken);
    if (expectedDid !== payload.did) {
      return { ok: false, reason: "Home Identity Cell DID does not match pubKeyToken." };
    }
    const sigOk = await verifyCanonicalMaterial(
      payload.pubKeyToken,
      `${HOME_IDENTITY_CLAIM_FORMAT}\n${canonicalJson(payload)}`,
      parsed.sig,
    );
    if (!sigOk) {
      return { ok: false, reason: "Home Identity Cell claim signature invalid." };
    }
    return { ok: true, payload };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) };
  }
}

// ---------- Tier 2: Privacy-Safe Edge Email OTP (Zero PII in Fact Log) ----------

export interface EphemeralEmailOtpRecord {
  challengeId: string;
  /** Salted SHA-256 hash of `cellId + ":" + normalizedEmail` — raw email NEVER stored */
  emailHash: string;
  salt: string;
  /** SHA-256 hash of `salt + ":" + emailHash + ":" + code` */
  codeHash: string;
  createdAt: string;
  expiresAt: string;
  attempts: number;
  maxAttempts: number;
}

export async function hashEmailForCell(cellId: string, email: string): Promise<string> {
  const normalized = String(email ?? "").trim().toLowerCase();
  if (!normalized || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    throw new Error("Valid email address is required.");
  }
  return sha256Hex(`${cellId.trim().toLowerCase()}:${normalized}`);
}

export async function createEmailOtpChallenge(input: {
  cellId: string;
  email: string;
  ttlSeconds?: number;
  maxAttempts?: number;
}): Promise<{ record: EphemeralEmailOtpRecord; code: string }> {
  const emailHash = await hashEmailForCell(input.cellId, input.email);
  const randBytes = new Uint8Array(16);
  crypto.getRandomValues(randBytes);
  const salt = bytesToBase64Url(randBytes);
  const numBytes = new Uint32Array(1);
  const unbiasedLimit = 4_294_000_000;
  let value = unbiasedLimit;
  while (value >= unbiasedLimit) {
    crypto.getRandomValues(numBytes);
    value = numBytes[0];
  }
  const code = String(value % 1_000_000).padStart(6, "0");
  const codeHash = await sha256Hex(`${salt}:${emailHash}:${code}`);
  const now = Date.now();
  const ttl = Math.max(60, Math.min(900, input.ttlSeconds ?? 600));
  return {
    code,
    record: {
      challengeId: `otp_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`,
      emailHash,
      salt,
      codeHash,
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + ttl * 1000).toISOString(),
      attempts: 0,
      maxAttempts: Math.max(1, Math.min(10, input.maxAttempts ?? 5)),
    },
  };
}

export async function verifyEmailOtpChallenge(input: {
  cellId: string;
  record: EphemeralEmailOtpRecord;
  email: string;
  code: string;
  nowMs?: number;
}): Promise<{ ok: boolean; reason?: string; emailHash?: string }> {
  const now = input.nowMs ?? Date.now();
  if (Date.parse(input.record.expiresAt) < now) {
    return { ok: false, reason: "Verification code has expired." };
  }
  if (input.record.attempts >= input.record.maxAttempts) {
    return { ok: false, reason: "Too many failed verification attempts." };
  }
  let emailHash: string;
  try {
    emailHash = await hashEmailForCell(input.cellId, input.email);
  } catch {
    return { ok: false, reason: "Invalid email address." };
  }
  if (!constantTimeEqual(emailHash, input.record.emailHash)) {
    return { ok: false, reason: "Email does not match verification challenge." };
  }
  const cleanCode = String(input.code ?? "").trim();
  const candidateHash = await sha256Hex(`${input.record.salt}:${emailHash}:${cleanCode}`);
  if (!constantTimeEqual(candidateHash, input.record.codeHash)) {
    return { ok: false, reason: "Invalid verification code." };
  }
  return { ok: true, emailHash };
}

/**
 * Layer 6 Runtime Adapter: Shared 3-Tier Identity Ladder `/api/cells/:cellId/auth` Handler
 * Runs identically across Cloudflare Durable Objects, Node 22 (`node:sqlite`), and Bun 1.2 (`bun:sqlite`).
 * Stores ephemeral challenges, passkey public keys, and zero-PII salted OTP hashes exclusively
 * in mutable `cell_meta` (NEVER inside the immutable Fact Log `events` table).
 */

import type { CellAccessMode } from "../kernel/access";
import { normalizeHandle } from "../kernel/identity";
import {
  createEmailOtpChallenge,
  generateWebAuthnChallenge,
  hashEmailForCell,
  verifyEmailOtpChallenge,
  verifyHomeCellIdentityClaim,
  verifyWebAuthnAssertion,
  type EphemeralEmailOtpRecord,
  type StoredPasskeyRecord,
  type WebAuthnChallengeRecord,
} from "../kernel/webauthn";

export interface AuthMetaStore {
  getMeta(key: string): string | null;
  setMeta(key: string, value: string): void;
}

interface TrustedHomeRecord {
  pubKeyToken: string;
  homeCellId?: string;
  handle?: string;
  addedAt: string;
}

interface OtpAllowRecord {
  emailHash: string;
  handle?: string;
  addedAt: string;
}

const PASSKEYS_META_KEY = "auth_passkeys_json";
const TRUSTED_HOMES_META_KEY = "auth_trusted_homes_json";
const OTP_ALLOWLIST_META_KEY = "auth_otp_allowlist_json";

function readJsonArray<T>(store: AuthMetaStore, key: string): T[] {
  const raw = store.getMeta(key);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function readPasskeys(store: AuthMetaStore): StoredPasskeyRecord[] {
  return readJsonArray<StoredPasskeyRecord>(store, PASSKEYS_META_KEY);
}

function writePasskeys(store: AuthMetaStore, list: StoredPasskeyRecord[]): void {
  store.setMeta(PASSKEYS_META_KEY, JSON.stringify(list));
}

function readTrustedHomes(store: AuthMetaStore): TrustedHomeRecord[] {
  return readJsonArray<TrustedHomeRecord>(store, TRUSTED_HOMES_META_KEY);
}

function writeTrustedHomes(store: AuthMetaStore, list: TrustedHomeRecord[]): void {
  store.setMeta(TRUSTED_HOMES_META_KEY, JSON.stringify(list));
}

function readOtpAllowlist(store: AuthMetaStore): OtpAllowRecord[] {
  return readJsonArray<OtpAllowRecord>(store, OTP_ALLOWLIST_META_KEY);
}

function writeOtpAllowlist(store: AuthMetaStore, list: OtpAllowRecord[]): void {
  store.setMeta(OTP_ALLOWLIST_META_KEY, JSON.stringify(list));
}

function resolveAllowedRpId(hostRpId: string, requestedRaw: unknown): string {
  const host = String(hostRpId || "").trim().toLowerCase();
  const req = String(requestedRaw ?? "").trim().toLowerCase();
  if (!req || req === host) return host;
  // Allow only a registrable parent suffix of the current host (e.g. "example.com" for "app.example.com")
  if (req.includes(".") && host.endsWith(`.${req}`)) return req;
  return host;
}

export function getCellAuthStatus(cellId: string, store: AuthMetaStore) {
  const passkeys = readPasskeys(store);
  const trustedHomes = readTrustedHomes(store);
  const otpAllowlist = readOtpAllowlist(store);
  return {
    cellId,
    tiers: ["guest-did", "passkey", "home-cell", "email-otp"],
    passkeyCount: passkeys.length,
    trustedHomeCount: trustedHomes.length,
    otpAllowlistCount: otpAllowlist.length,
    passkeys: passkeys.map((p) => ({
      credentialId: p.credentialId,
      handle: p.handle,
      label: p.label ?? null,
      signCount: p.signCount,
      createdAt: p.createdAt,
      lastUsedAt: p.lastUsedAt ?? null,
    })),
  };
}

export interface AuthSessionMintResult {
  secret: string;
  token: Record<string, unknown>;
}

export async function handleCellAuthOperation(input: {
  cellId: string;
  body: Record<string, unknown>;
  store: AuthMetaStore;
  rpId: string;
  origin: string;
  canWrite: boolean;
  accessMode?: CellAccessMode;
  allowSandboxOtp?: boolean;
  issueSessionToken?: (spec: {
    label: string;
    handle: string;
    scopes: Array<"read" | "write" | "admin">;
  }) => Promise<AuthSessionMintResult>;
  queueOtpEmail?: (spec: {
    toAddress: string;
    subject: string;
    body: string;
  }) => Promise<boolean>;
}): Promise<{ status: number; body: Record<string, unknown> }> {
  const op = String(input.body.op ?? "").trim();
  const accessMode: CellAccessMode = input.accessMode ?? "open";

  if (op === "passkey.challenge") {
    const requestedRpId = resolveAllowedRpId(input.rpId, input.body.rpId);
    const rec = generateWebAuthnChallenge(requestedRpId, 300);
    input.store.setMeta(`auth_challenge:${rec.challengeId}`, JSON.stringify(rec));
    return {
      status: 200,
      body: {
        ok: true,
        challengeId: rec.challengeId,
        challenge: rec.challenge,
        rpId: rec.rpId,
        expiresAt: rec.expiresAt,
      },
    };
  }

  if (op === "passkey.register") {
    if (!input.canWrite) {
      return { status: 403, body: { ok: false, error: "Write authorization required to register a passkey." } };
    }
    const credentialId = String(input.body.credentialId ?? "").trim();
    const pubKeyB64Url = String(input.body.pubKeyB64Url ?? "").trim();
    const keyFormat = input.body.keyFormat === "spki" ? "spki" : "raw";
    const handle = normalizeHandle(input.body.handle ?? "@member", "@") || "@member";
    const label = String(input.body.label ?? "").trim().slice(0, 64) || undefined;
    if (!credentialId || !pubKeyB64Url) {
      return { status: 400, body: { ok: false, error: "credentialId and pubKeyB64Url are required." } };
    }
    const passkeys = readPasskeys(input.store);
    const existingIdx = passkeys.findIndex((p) => p.credentialId === credentialId);
    const nextRec: StoredPasskeyRecord = {
      credentialId,
      pubKeyB64Url,
      keyFormat,
      handle,
      ...(label ? { label } : {}),
      signCount: Math.max(0, Number(input.body.signCount ?? 0)),
      createdAt: existingIdx >= 0 ? passkeys[existingIdx].createdAt : new Date().toISOString(),
    };
    if (existingIdx >= 0) passkeys[existingIdx] = nextRec;
    else passkeys.push(nextRec);
    writePasskeys(input.store, passkeys);
    return {
      status: 201,
      body: {
        ok: true,
        credential: {
          credentialId: nextRec.credentialId,
          handle: nextRec.handle,
          label: nextRec.label ?? null,
          signCount: nextRec.signCount,
          createdAt: nextRec.createdAt,
        },
      },
    };
  }

  if (op === "passkey.verify") {
    const challengeId = String(input.body.challengeId ?? "").trim();
    const credentialId = String(input.body.credentialId ?? "").trim();
    const clientDataJSONB64Url = String(input.body.clientDataJSON ?? input.body.clientDataJSONB64Url ?? "").trim();
    const authenticatorDataB64Url = String(input.body.authenticatorData ?? input.body.authenticatorDataB64Url ?? "").trim();
    const signatureB64Url = String(input.body.signature ?? input.body.signatureB64Url ?? "").trim();
    if (!challengeId || !credentialId || !clientDataJSONB64Url || !authenticatorDataB64Url || !signatureB64Url) {
      return { status: 400, body: { ok: false, error: "Missing WebAuthn assertion fields." } };
    }
    const rawChallenge = input.store.getMeta(`auth_challenge:${challengeId}`);
    if (!rawChallenge) {
      return { status: 400, body: { ok: false, error: "Unknown or already-consumed WebAuthn challenge." } };
    }
    let challengeRec: WebAuthnChallengeRecord;
    try {
      challengeRec = JSON.parse(rawChallenge) as WebAuthnChallengeRecord;
    } catch {
      return { status: 400, body: { ok: false, error: "Corrupted WebAuthn challenge state." } };
    }
    // Single-use anti-replay consumption
    input.store.setMeta(`auth_challenge:${challengeId}`, "");
    if (Date.parse(challengeRec.expiresAt) < Date.now()) {
      return { status: 400, body: { ok: false, error: "WebAuthn challenge has expired." } };
    }
    const passkeys = readPasskeys(input.store);
    const credIdx = passkeys.findIndex((p) => p.credentialId === credentialId);
    if (credIdx < 0) {
      return { status: 404, body: { ok: false, error: "Passkey credential not registered in this Cell." } };
    }
    const cred = passkeys[credIdx];
    const expectedOrigin = String(input.body.origin ?? input.origin).trim() || input.origin;
    const verified = await verifyWebAuthnAssertion({
      pubKeyB64Url: cred.pubKeyB64Url,
      keyFormat: cred.keyFormat,
      rpId: challengeRec.rpId,
      expectedOrigin,
      expectedChallenge: challengeRec.challenge,
      clientDataJSONB64Url,
      authenticatorDataB64Url,
      signatureB64Url,
      previousSignCount: cred.signCount,
    });
    if (!verified.ok) {
      return { status: 401, body: { ok: false, error: verified.reason || "Passkey verification failed." } };
    }
    passkeys[credIdx] = {
      ...cred,
      signCount: Math.max(cred.signCount, verified.signCount),
      lastUsedAt: new Date().toISOString(),
    };
    writePasskeys(input.store, passkeys);
    const session = input.issueSessionToken
      ? await input.issueSessionToken({
          label: `Passkey ${cred.handle}${cred.label ? ` (${cred.label})` : ""}`,
          handle: cred.handle,
          scopes: ["read", "write"],
        })
      : null;
    return {
      status: 200,
      body: {
        ok: true,
        verified: true,
        tier: "passkey",
        credentialId: cred.credentialId,
        handle: cred.handle,
        signCount: passkeys[credIdx].signCount,
        userVerified: verified.userVerified,
        ...(session ? { sessionToken: session.secret, token: session.token } : {}),
      },
    };
  }

  if (op === "home.trust") {
    if (!input.canWrite) {
      return { status: 403, body: { ok: false, error: "Write authorization required to trust a Home Identity Cell." } };
    }
    const pubKeyToken = String(input.body.pubKeyToken ?? "").trim();
    if (!pubKeyToken) {
      return { status: 400, body: { ok: false, error: "pubKeyToken is required." } };
    }
    const homeCellId = String(input.body.homeCellId ?? "").trim() || undefined;
    const handle = input.body.handle ? normalizeHandle(input.body.handle, "@") || undefined : undefined;
    const list = readTrustedHomes(input.store);
    const nextRec: TrustedHomeRecord = {
      pubKeyToken,
      homeCellId,
      handle,
      addedAt: new Date().toISOString(),
    };
    const idx = list.findIndex((h) => h.pubKeyToken === pubKeyToken);
    if (idx >= 0) list[idx] = nextRec;
    else list.push(nextRec);
    writeTrustedHomes(input.store, list);
    return { status: 201, body: { ok: true, trustedHome: nextRec, trustedHomeCount: list.length } };
  }

  if (op === "home.verify") {
    const token = String(input.body.token ?? "").trim();
    const res = await verifyHomeCellIdentityClaim(token);
    if (!res.ok || !res.payload) {
      return { status: 401, body: { ok: false, error: res.reason || "Invalid Home Identity Cell claim." } };
    }
    const trustedHomes = readTrustedHomes(input.store);
    const isTrustedHome = trustedHomes.some((h) => h.pubKeyToken === res.payload!.pubKeyToken);
    let session: AuthSessionMintResult | null = null;
    let sessionBlockedReason: string | undefined;
    if (input.issueSessionToken && input.body.issueSession === true) {
      if (accessMode === "token-required" && !isTrustedHome && !input.canWrite) {
        sessionBlockedReason = "Home Identity Cell is not on this private space's trusted allowlist.";
      } else {
        const scopes: Array<"read" | "write" | "admin"> =
          accessMode === "public-read" && !isTrustedHome && !input.canWrite ? ["read"] : ["read", "write"];
        session = await input.issueSessionToken({
          label: `Home Cell ${res.payload.handle} (@${res.payload.homeCellId})`,
          handle: res.payload.handle,
          scopes,
        });
      }
    }
    return {
      status: 200,
      body: {
        ok: true,
        verified: true,
        tier: "home-cell",
        trusted: isTrustedHome,
        claim: res.payload,
        ...(session ? { sessionToken: session.secret, token: session.token } : {}),
        ...(sessionBlockedReason ? { sessionBlockedReason } : {}),
      },
    };
  }

  if (op === "otp.allow") {
    if (!input.canWrite) {
      return { status: 403, body: { ok: false, error: "Write authorization required to allowlist an email hash." } };
    }
    const rawEmail = String(input.body.email ?? "").trim();
    let emailHash = String(input.body.emailHash ?? "").trim().toLowerCase();
    if (!emailHash && rawEmail) {
      if (!rawEmail.includes("@")) {
        return { status: 400, body: { ok: false, error: "Valid email or emailHash is required." } };
      }
      emailHash = await hashEmailForCell(input.cellId, rawEmail);
    }
    if (!emailHash) {
      return { status: 400, body: { ok: false, error: "email or emailHash is required." } };
    }
    const handle = input.body.handle ? normalizeHandle(input.body.handle, "@") || undefined : undefined;
    const list = readOtpAllowlist(input.store);
    const nextRec: OtpAllowRecord = {
      emailHash,
      handle,
      addedAt: new Date().toISOString(),
    };
    const idx = list.findIndex((entry) => entry.emailHash === emailHash);
    if (idx >= 0) list[idx] = nextRec;
    else list.push(nextRec);
    writeOtpAllowlist(input.store, list);
    return { status: 201, body: { ok: true, emailHash, otpAllowlistCount: list.length } };
  }

  if (op === "otp.request") {
    const email = String(input.body.email ?? "").trim();
    try {
      const { record, code } = await createEmailOtpChallenge({
        cellId: input.cellId,
        email,
        ttlSeconds: 600,
      });
      input.store.setMeta(`auth_otp:${record.challengeId}`, JSON.stringify(record));
      let delivery: "mail" | "sandbox" = "sandbox";
      if (input.queueOtpEmail) {
        try {
          const queued = await input.queueOtpEmail({
            toAddress: email,
            subject: `Sign-in code for @${input.cellId}`,
            body: `Your one-time verification code is ${code}. It expires in 10 minutes.`,
          });
          if (queued) delivery = "mail";
        } catch {
          delivery = "sandbox";
        }
      }
      return {
        status: 200,
        body: {
          ok: true,
          challengeId: record.challengeId,
          emailHash: record.emailHash,
          expiresAt: record.expiresAt,
          delivery,
          ...(input.allowSandboxOtp !== false ? { sandboxCode: code } : {}),
        },
      };
    } catch (err) {
      return { status: 400, body: { ok: false, error: err instanceof Error ? err.message : String(err) } };
    }
  }

  if (op === "otp.verify") {
    const challengeId = String(input.body.challengeId ?? "").trim();
    const email = String(input.body.email ?? "").trim();
    const code = String(input.body.code ?? "").trim();
    if (!challengeId || !email || !code) {
      return { status: 400, body: { ok: false, error: "challengeId, email, and code are required." } };
    }
    const raw = input.store.getMeta(`auth_otp:${challengeId}`);
    if (!raw) {
      return { status: 400, body: { ok: false, error: "Unknown or expired OTP challenge." } };
    }
    let rec: EphemeralEmailOtpRecord;
    try {
      rec = JSON.parse(raw) as EphemeralEmailOtpRecord;
    } catch {
      return { status: 400, body: { ok: false, error: "Corrupted OTP challenge." } };
    }
    const res = await verifyEmailOtpChallenge({
      cellId: input.cellId,
      record: rec,
      email,
      code,
    });
    if (!res.ok) {
      rec.attempts += 1;
      input.store.setMeta(`auth_otp:${challengeId}`, JSON.stringify(rec));
      return { status: 401, body: { ok: false, error: res.reason || "Invalid verification code." } };
    }
    // Wipe ephemeral challenge immediately on verification
    input.store.setMeta(`auth_otp:${challengeId}`, "");
    const allowlist = readOtpAllowlist(input.store);
    const matchedAllow = allowlist.find((e) => e.emailHash === res.emailHash);
    const isAllowlisted = Boolean(matchedAllow);
    let session: AuthSessionMintResult | null = null;
    let sessionBlockedReason: string | undefined;
    if (input.issueSessionToken) {
      if (accessMode === "token-required" && !isAllowlisted && !input.canWrite) {
        sessionBlockedReason = "Email is not allowlisted to unlock this private space.";
      } else {
        const scopes: Array<"read" | "write" | "admin"> =
          accessMode === "public-read" && !isAllowlisted && !input.canWrite ? ["read"] : ["read", "write"];
        session = await input.issueSessionToken({
          label: `Email OTP (${String(res.emailHash || "").slice(0, 8)})`,
          handle: matchedAllow?.handle || `@otp-${String(res.emailHash || "peer").slice(0, 8)}`,
          scopes,
        });
      }
    }
    return {
      status: 200,
      body: {
        ok: true,
        verified: true,
        tier: "email-otp",
        allowlisted: isAllowlisted,
        emailHash: res.emailHash,
        ...(session ? { sessionToken: session.secret, token: session.token } : {}),
        ...(sessionBlockedReason ? { sessionBlockedReason } : {}),
      },
    };
  }

  return { status: 400, body: { ok: false, error: `Unsupported auth operation "${op}".` } };
}

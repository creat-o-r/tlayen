/**
 * Layer 6 Runtime Adapter: Shared 3-Tier Identity Ladder `/api/cells/:cellId/auth` Handler
 * Runs identically across Cloudflare Durable Objects, Node 22 (`node:sqlite`), and Bun 1.2 (`bun:sqlite`).
 * Stores ephemeral challenges, passkey public keys, and zero-PII salted OTP hashes exclusively
 * in mutable `cell_meta` (NEVER inside the immutable Fact Log `events` table).
 */

import { normalizeHandle } from "../kernel/identity";
import {
  createEmailOtpChallenge,
  generateWebAuthnChallenge,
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

const PASSKEYS_META_KEY = "auth_passkeys_json";

function readPasskeys(store: AuthMetaStore): StoredPasskeyRecord[] {
  const raw = store.getMeta(PASSKEYS_META_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoredPasskeyRecord[]) : [];
  } catch {
    return [];
  }
}

function writePasskeys(store: AuthMetaStore, list: StoredPasskeyRecord[]): void {
  store.setMeta(PASSKEYS_META_KEY, JSON.stringify(list));
}

export function getCellAuthStatus(cellId: string, store: AuthMetaStore) {
  const passkeys = readPasskeys(store);
  return {
    cellId,
    tiers: ["guest-did", "passkey", "home-cell", "email-otp"],
    passkeyCount: passkeys.length,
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

export async function handleCellAuthOperation(input: {
  cellId: string;
  body: Record<string, unknown>;
  store: AuthMetaStore;
  rpId: string;
  origin: string;
  canWrite: boolean;
  allowSandboxOtp?: boolean;
}): Promise<{ status: number; body: Record<string, unknown> }> {
  const op = String(input.body.op ?? "").trim();

  if (op === "passkey.challenge") {
    const requestedRpId = String(input.body.rpId ?? input.rpId).trim().toLowerCase() || input.rpId;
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
      },
    };
  }

  if (op === "home.verify") {
    const token = String(input.body.token ?? "").trim();
    const res = await verifyHomeCellIdentityClaim(token);
    if (!res.ok) {
      return { status: 401, body: { ok: false, error: res.reason || "Invalid Home Identity Cell claim." } };
    }
    return {
      status: 200,
      body: {
        ok: true,
        verified: true,
        tier: "home-cell",
        claim: res.payload,
      },
    };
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
      return {
        status: 200,
        body: {
          ok: true,
          challengeId: record.challengeId,
          emailHash: record.emailHash,
          expiresAt: record.expiresAt,
          delivery: "sandbox",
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
    return {
      status: 200,
      body: {
        ok: true,
        verified: true,
        tier: "email-otp",
        emailHash: res.emailHash,
      },
    };
  }

  return { status: 400, body: { ok: false, error: `Unsupported auth operation "${op}".` } };
}

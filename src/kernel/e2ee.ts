/**
 * Layer 4 Pure Kernel Module: Blind-Relay E2EE Epochs & Cross-Host Federation Discovery
 *
 * Implements:
 *   1. Rotatable AES-256-GCM Cell epoch DEKs wrapped via ECDH P-256 + HKDF-SHA256
 *      (reusing `sealTextForRecipients` / `unsealTextWithPrivateKey` from `identity.ts`).
 *   2. Blind-relay event payload sealing (`_relay: "e2ee:v1"`) with AAD binding
 *      `(cellId, epoch, parents[])` so untrusted relays verify Merkle-DAG hashes and
 *      ECDSA signatures over ciphertext without ever holding decryption keys.
 *   3. Canonical `.well-known/sovereign-cell.json` federation manifest builder &
 *      SSRF-safe origin validator.
 *
 * Zero SQL, HTTP, cloud, DOM, or app-specific dependencies.
 */

import {
  GENESIS_HASH,
  base64UrlToBytes,
  bytesToBase64Url,
  computeEventHash,
  computePayloadDigest,
  sealTextForRecipients,
  sha256Hex,
  unsealTextWithPrivateKey,
} from "./identity";
import type { NewStoredEvent } from "./storage";

export const BLIND_RELAY_MARKER = "e2ee:v1";

export interface RelayEpochEnvelope {
  /** Monotonic epoch identifier (e.g. "ep_0001_ab12cd34") */
  epochId: string;
  epochNumber: number;
  prevEpochId: string | null;
  createdAt: string;
  /** Recipient-wrapped epoch DEK (`enc:v1:...` using ECDH P-256 + HKDF + AES-256-GCM) */
  wrappedKeyBox: string;
}

export interface BlindRelayPayload {
  _relay: typeof BLIND_RELAY_MARKER;
  epoch: string;
  iv: string;
  ct: string;
}

export function isBlindRelayPayload(raw: unknown): raw is BlindRelayPayload {
  if (!raw || typeof raw !== "object") return false;
  const obj = raw as Record<string, unknown>;
  return (
    obj._relay === BLIND_RELAY_MARKER &&
    typeof obj.epoch === "string" &&
    obj.epoch.length > 0 &&
    typeof obj.iv === "string" &&
    obj.iv.length > 0 &&
    typeof obj.ct === "string" &&
    obj.ct.length > 0
  );
}

function buildEpochAad(cellId: string, epochId: string, parents: readonly string[]): Uint8Array {
  const normParents = parents.length > 0 ? parents : [GENESIS_HASH];
  return new TextEncoder().encode(`sc-relay-v1\n${cellId}\n${epochId}\n${normParents.join(",")}`);
}

async function importAesKeyFromBytes(dekBytes: Uint8Array): Promise<CryptoKey> {
  if (dekBytes.byteLength !== 32) {
    throw new Error("Epoch DEK must be exactly 32 bytes (AES-256-GCM).");
  }
  return crypto.subtle.importKey(
    "raw",
    dekBytes.buffer.slice(dekBytes.byteOffset, dekBytes.byteOffset + dekBytes.byteLength) as ArrayBuffer,
    { name: "AES-GCM" },
    false,
    ["encrypt", "decrypt"],
  );
}

export async function createRelayEpoch(input: {
  epochNumber?: number;
  prevEpochId?: string | null;
  recipientEncPubKeys: readonly string[];
  createdAt?: string;
}): Promise<{ epoch: RelayEpochEnvelope; dekBytes: Uint8Array }> {
  const epochNumber = Math.max(1, Math.trunc(input.epochNumber ?? 1));
  const dekBytes = crypto.getRandomValues(new Uint8Array(32));
  const saltHex = (await sha256Hex(bytesToBase64Url(dekBytes))).slice(0, 8);
  const epochId = `ep_${String(epochNumber).padStart(4, "0")}_${saltHex}`;
  const wrappedKeyBox = await sealTextForRecipients(
    bytesToBase64Url(dekBytes),
    input.recipientEncPubKeys,
  );
  return {
    epoch: {
      epochId,
      epochNumber,
      prevEpochId: input.prevEpochId ?? null,
      createdAt: input.createdAt ?? new Date().toISOString(),
      wrappedKeyBox,
    },
    dekBytes,
  };
}

/**
 * Rotate to a fresh epoch DEK excluding revoked members (forward secrecy for future frames).
 */
export async function rotateRelayEpoch(input: {
  previousEpoch: RelayEpochEnvelope;
  remainingRecipientEncPubKeys: readonly string[];
  createdAt?: string;
}): Promise<{ epoch: RelayEpochEnvelope; dekBytes: Uint8Array }> {
  return createRelayEpoch({
    epochNumber: input.previousEpoch.epochNumber + 1,
    prevEpochId: input.previousEpoch.epochId,
    recipientEncPubKeys: input.remainingRecipientEncPubKeys,
    createdAt: input.createdAt,
  });
}

export async function unwrapRelayEpochKey(
  epoch: RelayEpochEnvelope,
  recipientPrivateKey: CryptoKey,
  recipientEncPubKeyToken: string,
): Promise<Uint8Array | null> {
  const b64 = await unsealTextWithPrivateKey(
    epoch.wrappedKeyBox,
    recipientPrivateKey,
    recipientEncPubKeyToken,
  );
  if (!b64) return null;
  try {
    const bytes = base64UrlToBytes(b64);
    return bytes.byteLength === 32 ? bytes : null;
  } catch {
    return null;
  }
}

export async function sealRelayPayload(input: {
  cellId: string;
  epochId: string;
  parents: readonly string[];
  dekBytes: Uint8Array;
  plaintextPayload: Record<string, unknown>;
}): Promise<BlindRelayPayload> {
  const key = await importAesKeyFromBytes(input.dekBytes);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const aad = buildEpochAad(input.cellId, input.epochId, input.parents);
  const pt = new TextEncoder().encode(JSON.stringify(input.plaintextPayload));
  const ctBuf = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: iv.buffer as ArrayBuffer, additionalData: aad as BufferSource },
    key,
    pt,
  );
  return {
    _relay: BLIND_RELAY_MARKER,
    epoch: input.epochId,
    iv: bytesToBase64Url(iv),
    ct: bytesToBase64Url(new Uint8Array(ctBuf)),
  };
}

export async function openRelayPayload(input: {
  cellId: string;
  parents: readonly string[];
  dekBytes: Uint8Array;
  sealed: BlindRelayPayload;
}): Promise<Record<string, unknown> | null> {
  try {
    if (!isBlindRelayPayload(input.sealed)) return null;
    const iv = base64UrlToBytes(input.sealed.iv);
    if (iv.byteLength !== 12) return null;
    const ct = base64UrlToBytes(input.sealed.ct);
    const key = await importAesKeyFromBytes(input.dekBytes);
    const aad = buildEpochAad(input.cellId, input.sealed.epoch, input.parents);
    const ptBuf = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: iv.buffer as ArrayBuffer, additionalData: aad as BufferSource },
      key,
      ct.buffer as ArrayBuffer,
    );
    const parsed = JSON.parse(new TextDecoder().decode(ptBuf));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/**
 * Construct a blind-relay DAG event frame whose Merkle hash covers ciphertext + parents[]
 * so untrusted relays can verify integrity without ever decrypting payloads.
 */
export async function buildBlindRelayEventFrame(input: {
  id: string;
  cellId: string;
  intentId: string;
  appId: string;
  effectiveDate: string;
  createdAt?: string;
  actorId: string;
  actorAlias: string;
  parents: readonly string[];
  epochId: string;
  dekBytes: Uint8Array;
  plaintextPayload: Record<string, unknown>;
  schemaVersion?: number;
}): Promise<NewStoredEvent> {
  const parents = input.parents.length > 0 ? [...input.parents] : [GENESIS_HASH];
  const createdAt = input.createdAt ?? new Date().toISOString();
  const sealed = await sealRelayPayload({
    cellId: input.cellId,
    epochId: input.epochId,
    parents,
    dekBytes: input.dekBytes,
    plaintextPayload: input.plaintextPayload,
  });
  const payload = sealed as unknown as Record<string, unknown>;
  const payloadDigest = await computePayloadDigest(payload);
  const schemaVersion = input.schemaVersion ?? 1;
  const eventBody = {
    id: input.id,
    cellId: input.cellId,
    intentId: input.intentId,
    appId: input.appId,
    schemaVersion,
    effectiveDate: input.effectiveDate,
    createdAt,
    actorId: input.actorId,
    actorAlias: input.actorAlias,
    payloadDigest,
  };
  const hash = await computeEventHash(parents, eventBody);
  return {
    ...eventBody,
    encryption: { mode: "blind-relay", epoch: input.epochId },
    payload,
    parents,
    prevHash: parents[0] ?? GENESIS_HASH,
    hash,
  };
}

// ---------- Cross-Host Federation Discovery (.well-known/sovereign-cell.json) ----------

export interface FederationManifest {
  protocol: "sovereign-cell/v1";
  runtime: string;
  origin: string;
  endpoints: {
    health: string;
    catalog: string;
    schema: string;
    cellState: string;
    cellEvents: string;
    cellEnvelopes: string;
    cellWs: string;
    mcp: string;
  };
  capabilities: string[];
  crypto: {
    hash: string;
    signature: string;
    keyAgreement: string;
    cipher: string;
  };
  catalogApps: string[];
  generatedAt: string;
}

export function buildFederationManifest(input: {
  origin: string;
  runtime: string;
  catalogApps: readonly string[];
  generatedAt?: string;
}): FederationManifest {
  const cleanOrigin = input.origin.replace(/\/+$/, "");
  return {
    protocol: "sovereign-cell/v1",
    runtime: input.runtime,
    origin: cleanOrigin,
    endpoints: {
      health: `${cleanOrigin}/api/health`,
      catalog: `${cleanOrigin}/api/catalog`,
      schema: `${cleanOrigin}/api/schema`,
      cellState: `${cleanOrigin}/api/cells/{cellId}/state`,
      cellEvents: `${cleanOrigin}/api/cells/{cellId}/events`,
      cellEnvelopes: `${cleanOrigin}/api/cells/{cellId}/envelopes`,
      cellWs: `${cleanOrigin.replace(/^http/, "ws")}/ws/cells/{cellId}`,
      mcp: `${cleanOrigin}/api/cells/{cellId}/mcp`,
    },
    capabilities: [
      "merkle-dag-v2",
      "scope-lens",
      "crdt-hlc-rga",
      "blind-relay-e2ee-v1",
      "envelope-v1",
      "mcp-jsonrpc-2.0",
    ],
    crypto: {
      hash: "SHA-256",
      signature: "ECDSA-P256",
      keyAgreement: "ECDH-P256+HKDF-SHA256",
      cipher: "AES-256-GCM",
    },
    catalogApps: [...input.catalogApps],
    generatedAt: input.generatedAt ?? new Date().toISOString(),
  };
}

function isPrivateOrLoopbackHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (h === "localhost" || h.endsWith(".localhost") || h === "0.0.0.0" || h === "::1") return true;
  if (h.startsWith("fc") || h.startsWith("fd") || h.startsWith("fe80:")) return true;
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
  if (!ipv4) return false;
  const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
  if (a === 10 || a === 127 || a === 0) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  return false;
}

export function validateFederationOrigin(
  rawUrl: string,
  opts?: { allowLocalhost?: boolean; allowlist?: readonly string[] },
): { ok: true; origin: string } | { ok: false; error: string } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { ok: false, error: "Invalid federation origin URL." };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: "Federation origins must not contain embedded credentials." };
  }
  const isLocal = isPrivateOrLoopbackHost(parsed.hostname);
  if (parsed.protocol !== "https:") {
    if (!(opts?.allowLocalhost && parsed.protocol === "http:" && isLocal)) {
      return { ok: false, error: "Federation origins must use HTTPS." };
    }
  }
  if (isLocal && !opts?.allowLocalhost) {
    return { ok: false, error: "Private, loopback, and link-local federation origins are blocked." };
  }
  if (opts?.allowlist && opts.allowlist.length > 0) {
    const allowed = opts.allowlist.some(
      (entry) => entry.replace(/\/+$/, "").toLowerCase() === parsed.origin.toLowerCase(),
    );
    if (!allowed) {
      return { ok: false, error: `Federation origin "${parsed.origin}" is not in the allowlist.` };
    }
  }
  return { ok: true, origin: parsed.origin };
}

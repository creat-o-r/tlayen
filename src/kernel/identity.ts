/**
 * Layer 1: Identity & Hash-Chained Integrity
 * Pure Web Crypto primitives (works identically in Workers, Node 22+, and browsers).
 */

export type PrincipalRole = "owner" | "member" | "guest";

export interface Principal {
  id: string;
  alias: string;
  role: PrincipalRole;
  pubKey?: string;
}

export const GENESIS_HASH = "GENESIS";

/**
 * Normalizes a raw `@alias` or `#handle` token to canonical lowercase form.
 * Returns `""` if no alphanumeric handle body remains.
 */
export function normalizeHandle(raw: unknown, defaultPrefix: "@" | "#" = "@"): string {
  const trimmed = String(raw ?? "").trim();
  if (!trimmed) return "";
  const prefix: "@" | "#" = trimmed.startsWith("#")
    ? "#"
    : trimmed.startsWith("@")
      ? "@"
      : defaultPrefix;
  const maxBody = prefix === "#" ? 44 : 31;
  const body = trimmed
    .replace(/^[@#]+/, "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9_.-]/g, "")
    .replace(/^-+|-+$/g, "")
    .slice(0, maxBody);
  return body ? `${prefix}${body}` : "";
}

/**
 * Parses a comma-separated list of handles into a deduplicated canonical array.
 */
export function parseHandleSet(raw: unknown, defaultPrefix: "@" | "#" = "@"): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of String(raw ?? "").split(",")) {
    const canon = normalizeHandle(part, defaultPrefix);
    if (canon && !seen.has(canon)) {
      seen.add(canon);
      out.push(canon);
    }
  }
  return out;
}

export function createEventId(): string {
  return crypto.randomUUID();
}

const MAX_CANONICAL_JSON_DEPTH = 64;

export function canonicalJson(value: unknown, depth = 0, seen?: WeakSet<object>): string {
  if (depth > MAX_CANONICAL_JSON_DEPTH) {
    throw new RangeError(`canonicalJson exceeded maximum nesting depth (${MAX_CANONICAL_JSON_DEPTH}).`);
  }
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  const activeSeen = seen ?? new WeakSet<object>();
  if (activeSeen.has(value)) {
    throw new TypeError("canonicalJson cannot serialize circular object references.");
  }
  activeSeen.add(value);
  try {
    if (Array.isArray(value)) {
      return `[${value.map((item) => canonicalJson(item, depth + 1, activeSeen)).join(",")}]`;
    }
    const obj = value as Record<string, unknown>;
    const keys = Object.keys(obj)
      .filter((k) => obj[k] !== undefined)
      .sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k], depth + 1, activeSeen)}`).join(",")}}`;
  } finally {
    activeSeen.delete(value);
  }
}

export async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function computePayloadDigest(
  payload: Record<string, unknown> | null | undefined,
): Promise<string> {
  return sha256Hex(canonicalJson(payload ?? {}));
}

export async function computeEventHash(
  parents: string | readonly string[],
  eventBody: Record<string, unknown>,
): Promise<string> {
  const parentList = Array.isArray(parents)
    ? parents.map((p) => String(p).trim()).filter(Boolean)
    : [String(parents).trim()].filter(Boolean);
  const normalizedParents = parentList.length > 0 ? parentList : [GENESIS_HASH];
  const material = `${canonicalJson(normalizedParents)}\n${canonicalJson(eventBody)}`;
  return sha256Hex(material);
}

// ---------- Layer 1 Cryptographic Handle Primitives (ECDSA P-256 / SHA-256) ----------

const PUBKEY_PREFIX = "p256_";

export function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function base64UrlToBytes(b64url: string): Uint8Array {
  const normalized = b64url.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + "=".repeat(padLen);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export function isValidSigningPubKeyFormat(raw: unknown): boolean {
  if (typeof raw !== "string") return false;
  const trimmed = raw.trim();
  if (!trimmed.startsWith(PUBKEY_PREFIX)) return false;
  const body = trimmed.slice(PUBKEY_PREFIX.length);
  return /^[A-Za-z0-9_-]{80,96}$/.test(body);
}

export async function generateHandleSigningKeyPair(extractable = true): Promise<{
  privateKey: CryptoKey;
  publicKey: CryptoKey;
  pubKeyToken: string;
  did: string;
}> {
  const pair = (await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    extractable,
    ["sign", "verify"],
  )) as CryptoKeyPair;
  const rawPub = new Uint8Array((await crypto.subtle.exportKey("raw", pair.publicKey)) as ArrayBuffer);
  const pubKeyToken = `${PUBKEY_PREFIX}${bytesToBase64Url(rawPub)}`;
  const did = await deriveDidFromPubKey(pubKeyToken);
  return {
    privateKey: pair.privateKey,
    publicKey: pair.publicKey,
    pubKeyToken,
    did,
  };
}

export async function deriveDidFromPubKey(pubKeyToken: string): Promise<string> {
  const digest = await sha256Hex(pubKeyToken.trim());
  return `did:p256:${digest.slice(0, 24)}`;
}

export async function importSigningPublicKey(pubKeyToken: string): Promise<CryptoKey> {
  const trimmed = pubKeyToken.trim();
  if (!isValidSigningPubKeyFormat(trimmed)) {
    throw new Error("Invalid signing public key token format.");
  }
  const rawBytes = base64UrlToBytes(trimmed.slice(PUBKEY_PREFIX.length));
  return crypto.subtle.importKey(
    "raw",
    rawBytes.buffer as ArrayBuffer,
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["verify"],
  );
}

export function buildSignedIntentMaterial(input: {
  cellId: string;
  intentId: string;
  effectiveDate: string;
  actorId: string;
  actorAlias: string;
  payload: Record<string, unknown>;
}): string {
  return `sovereign-cell-intent/v1\n${canonicalJson({
    cellId: input.cellId,
    intentId: input.intentId,
    effectiveDate: input.effectiveDate,
    actorId: input.actorId,
    actorAlias: input.actorAlias,
    payload: input.payload,
  })}`;
}

export async function signCanonicalMaterial(
  privateKey: CryptoKey,
  material: string,
): Promise<string> {
  const data = new TextEncoder().encode(material);
  const sigBuf = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    privateKey,
    data,
  );
  return bytesToBase64Url(new Uint8Array(sigBuf));
}

export async function verifyCanonicalMaterial(
  pubKeyToken: string,
  material: string,
  signatureB64Url: string,
): Promise<boolean> {
  try {
    if (!isValidSigningPubKeyFormat(pubKeyToken) || !signatureB64Url) return false;
    const pubKey = await importSigningPublicKey(pubKeyToken);
    const sigBytes = base64UrlToBytes(signatureB64Url.trim());
    const data = new TextEncoder().encode(material);
    return await crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      pubKey,
      sigBytes.buffer as ArrayBuffer,
      data,
    );
  } catch {
    return false;
  }
}

export async function signIntentClaim(
  privateKey: CryptoKey,
  input: {
    cellId: string;
    intentId: string;
    effectiveDate: string;
    actorId: string;
    actorAlias: string;
    payload: Record<string, unknown>;
  },
): Promise<string> {
  return signCanonicalMaterial(privateKey, buildSignedIntentMaterial(input));
}

export async function verifyIntentClaim(
  pubKeyToken: string,
  input: {
    cellId: string;
    intentId: string;
    effectiveDate: string;
    actorId: string;
    actorAlias: string;
    payload: Record<string, unknown>;
  },
  signatureB64Url: string,
): Promise<boolean> {
  const expectedDid = await deriveDidFromPubKey(pubKeyToken);
  if (input.actorId !== expectedDid) return false;
  return verifyCanonicalMaterial(pubKeyToken, buildSignedIntentMaterial(input), signatureB64Url);
}

// ---------- Opt-In Multi-Recipient Sealed Boxes (ECDH P-256 + HKDF + AES-256-GCM) ----------

const ENC_PUBKEY_PREFIX = "ep256_";
const SEALED_TOKEN_PREFIX = "enc:v1:";

export interface SealedBoxEnvelope {
  eph: string;
  iv: string;
  ct: string;
  rcpts: Array<{
    kid: string;
    wiv: string;
    wcek: string;
  }>;
}

export function isValidEncryptionPubKeyFormat(raw: unknown): boolean {
  if (typeof raw !== "string") return false;
  const trimmed = raw.trim();
  if (!trimmed.startsWith(ENC_PUBKEY_PREFIX)) return false;
  const body = trimmed.slice(ENC_PUBKEY_PREFIX.length);
  return /^[A-Za-z0-9_-]{80,96}$/.test(body);
}

export function isSealedCiphertext(raw: unknown): boolean {
  return typeof raw === "string" && raw.trim().startsWith(SEALED_TOKEN_PREFIX);
}

export async function deriveEncryptionKeyId(encPubKeyToken: string): Promise<string> {
  return (await sha256Hex(encPubKeyToken.trim())).slice(0, 16);
}

export async function generateHandleEncryptionKeyPair(extractable = true): Promise<{
  privateKey: CryptoKey;
  publicKey: CryptoKey;
  encPubKeyToken: string;
  keyId: string;
}> {
  const pair = (await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" },
    extractable,
    ["deriveBits"],
  )) as CryptoKeyPair;
  const rawPub = new Uint8Array(
    (await crypto.subtle.exportKey("raw", pair.publicKey)) as ArrayBuffer,
  );
  const encPubKeyToken = `${ENC_PUBKEY_PREFIX}${bytesToBase64Url(rawPub)}`;
  const keyId = await deriveEncryptionKeyId(encPubKeyToken);
  return {
    privateKey: pair.privateKey,
    publicKey: pair.publicKey,
    encPubKeyToken,
    keyId,
  };
}

export async function importEncryptionPublicKey(encPubKeyToken: string): Promise<CryptoKey> {
  const trimmed = encPubKeyToken.trim();
  if (!isValidEncryptionPubKeyFormat(trimmed)) {
    throw new Error("Invalid ECDH P-256 encryption public key format.");
  }
  const rawBytes = base64UrlToBytes(trimmed.slice(ENC_PUBKEY_PREFIX.length));
  return crypto.subtle.importKey(
    "raw",
    rawBytes.buffer as ArrayBuffer,
    { name: "ECDH", namedCurve: "P-256" },
    true,
    [],
  );
}

async function deriveAesWrapKeyFromEcdh(
  privateKey: CryptoKey,
  peerPublicKey: CryptoKey,
  saltIv: Uint8Array,
  recipientKeyId: string,
): Promise<CryptoKey> {
  const sharedBits = await crypto.subtle.deriveBits(
    { name: "ECDH", public: peerPublicKey } as unknown as SubtleCryptoDeriveKeyAlgorithm,
    privateKey,
    256,
  );
  const hkdfBase = await crypto.subtle.importKey("raw", sharedBits, "HKDF", false, ["deriveKey"]);
  const info = new TextEncoder().encode(`sovereign-cell-enc-v1:${recipientKeyId}`);
  return crypto.subtle.deriveKey(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: saltIv.buffer as ArrayBuffer,
      info,
    },
    hkdfBase,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

export async function sealTextForRecipients(
  plaintext: string,
  recipientEncPubKeyTokens: readonly string[],
): Promise<string> {
  const uniquePubKeys = Array.from(
    new Set(recipientEncPubKeyTokens.map((k) => k.trim()).filter(isValidEncryptionPubKeyFormat)),
  );
  if (uniquePubKeys.length === 0) {
    throw new Error("At least one valid recipient ep256_... encryption key is required.");
  }

  const eph = await generateHandleEncryptionKeyPair(true);
  const cekBytes = crypto.getRandomValues(new Uint8Array(32));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const aad = new TextEncoder().encode(eph.encPubKeyToken);
  const cekKey = await crypto.subtle.importKey(
    "raw",
    cekBytes.buffer as ArrayBuffer,
    { name: "AES-GCM" },
    false,
    ["encrypt"],
  );
  const ctBuf = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: iv.buffer as ArrayBuffer, additionalData: aad },
    cekKey,
    new TextEncoder().encode(plaintext),
  );

  const rcpts: SealedBoxEnvelope["rcpts"] = [];
  for (const rcptToken of uniquePubKeys) {
    const kid = await deriveEncryptionKeyId(rcptToken);
    const peerPub = await importEncryptionPublicKey(rcptToken);
    const wrapKey = await deriveAesWrapKeyFromEcdh(eph.privateKey, peerPub, iv, kid);
    const wrapIv = crypto.getRandomValues(new Uint8Array(12));
    const wrappedBuf = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv: wrapIv.buffer as ArrayBuffer },
      wrapKey,
      cekBytes.buffer as ArrayBuffer,
    );
    rcpts.push({
      kid,
      wiv: bytesToBase64Url(wrapIv),
      wcek: bytesToBase64Url(new Uint8Array(wrappedBuf)),
    });
  }

  const box: SealedBoxEnvelope = {
    eph: eph.encPubKeyToken,
    iv: bytesToBase64Url(iv),
    ct: bytesToBase64Url(new Uint8Array(ctBuf)),
    rcpts,
  };
  const encodedBox = bytesToBase64Url(new TextEncoder().encode(JSON.stringify(box)));
  return `${SEALED_TOKEN_PREFIX}${encodedBox}`;
}

export async function unsealTextWithPrivateKey(
  sealedToken: string,
  recipientPrivateKey: CryptoKey,
  recipientEncPubKeyToken: string,
): Promise<string | null> {
  try {
    if (!isSealedCiphertext(sealedToken)) return null;
    const rawJsonBytes = base64UrlToBytes(sealedToken.trim().slice(SEALED_TOKEN_PREFIX.length));
    const box = JSON.parse(new TextDecoder().decode(rawJsonBytes)) as SealedBoxEnvelope;
    if (!box || !isValidEncryptionPubKeyFormat(box.eph) || !Array.isArray(box.rcpts)) return null;

    const myKid = await deriveEncryptionKeyId(recipientEncPubKeyToken);
    const entry = box.rcpts.find((r) => r.kid === myKid);
    if (!entry) return null;

    const iv = base64UrlToBytes(box.iv);
    const ephPub = await importEncryptionPublicKey(box.eph);
    const wrapKey = await deriveAesWrapKeyFromEcdh(recipientPrivateKey, ephPub, iv, myKid);
    const wrapIv = base64UrlToBytes(entry.wiv);
    const wrappedCek = base64UrlToBytes(entry.wcek);
    const cekBuf = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: wrapIv.buffer as ArrayBuffer },
      wrapKey,
      wrappedCek.buffer as ArrayBuffer,
    );

    const cekKey = await crypto.subtle.importKey(
      "raw",
      cekBuf,
      { name: "AES-GCM" },
      false,
      ["decrypt"],
    );
    const aad = new TextEncoder().encode(box.eph);
    const ctBytes = base64UrlToBytes(box.ct);
    const ptBuf = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: iv.buffer as ArrayBuffer, additionalData: aad },
      cekKey,
      ctBytes.buffer as ArrayBuffer,
    );
    return new TextDecoder().decode(ptBuf);
  } catch {
    return null;
  }
}

// ---------- Per-Subject Crypto-Shredding Envelopes (AES-256-GCM, shred:v1:) ----------

const SHRED_TOKEN_PREFIX = "shred:v1:";
const SHRED_KEY_ID_RE = /^[A-Za-z0-9._:-]{1,64}$/;

export function isShreddedCiphertext(raw: unknown): boolean {
  return typeof raw === "string" && raw.trim().startsWith(SHRED_TOKEN_PREFIX);
}

export function extractShredKeyId(raw: unknown): string | null {
  if (!isShreddedCiphertext(raw)) return null;
  const body = String(raw).trim().slice(SHRED_TOKEN_PREFIX.length);
  const firstColon = body.indexOf(":");
  if (firstColon <= 0) return null;
  const keyId = body.slice(0, firstColon);
  return SHRED_KEY_ID_RE.test(keyId) ? keyId : null;
}

export function generateSubjectShredKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return bytesToBase64Url(bytes);
}

export async function shredSealText(
  plaintext: string,
  keyId: string,
  rawKeyB64Url: string,
): Promise<string> {
  const cleanKeyId = keyId.trim();
  if (!SHRED_KEY_ID_RE.test(cleanKeyId)) {
    throw new Error("Invalid shred keyId format.");
  }
  const keyBytes = base64UrlToBytes(rawKeyB64Url.trim());
  if (keyBytes.byteLength !== 32) {
    throw new Error("Subject shred key must be 32 bytes (256-bit AES-GCM).");
  }
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const aad = new TextEncoder().encode(`${SHRED_TOKEN_PREFIX}${cleanKeyId}`);
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    keyBytes.buffer as ArrayBuffer,
    { name: "AES-GCM" },
    false,
    ["encrypt"],
  );
  const ctBuf = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: iv.buffer as ArrayBuffer, additionalData: aad },
    cryptoKey,
    new TextEncoder().encode(plaintext),
  );
  return `${SHRED_TOKEN_PREFIX}${cleanKeyId}:${bytesToBase64Url(iv)}:${bytesToBase64Url(new Uint8Array(ctBuf))}`;
}

export async function shredUnsealText(
  shredToken: string,
  rawKeyB64Url: string | null | undefined,
): Promise<string | null> {
  try {
    if (!rawKeyB64Url || !isShreddedCiphertext(shredToken)) return null;
    const body = shredToken.trim().slice(SHRED_TOKEN_PREFIX.length);
    const parts = body.split(":");
    if (parts.length !== 3) return null;
    const [keyId, ivB64, ctB64] = parts;
    if (!SHRED_KEY_ID_RE.test(keyId)) return null;
    const keyBytes = base64UrlToBytes(rawKeyB64Url.trim());
    if (keyBytes.byteLength !== 32) return null;
    const iv = base64UrlToBytes(ivB64);
    const ct = base64UrlToBytes(ctB64);
    const aad = new TextEncoder().encode(`${SHRED_TOKEN_PREFIX}${keyId}`);
    const cryptoKey = await crypto.subtle.importKey(
      "raw",
      keyBytes.buffer as ArrayBuffer,
      { name: "AES-GCM" },
      false,
      ["decrypt"],
    );
    const ptBuf = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: iv.buffer as ArrayBuffer, additionalData: aad },
      cryptoKey,
      ct.buffer as ArrayBuffer,
    );
    return new TextDecoder().decode(ptBuf);
  } catch {
    return null;
  }
}


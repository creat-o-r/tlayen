/**
 * Layer 1/2: Pure Shamir M-of-N Secret Sharing over GF(2^8) (`sovereign-cell-shamir/v1`)
 * Enables threshold recovery of org root signing keys and `cell_shred_keys` master backups
 * with zero third-party crypto dependencies.
 */

import { gfAdd, gfDiv, gfMul } from "./erasure";
import { base64UrlToBytes, bytesToBase64Url } from "./identity";

export const SHAMIR_FORMAT = "sovereign-cell-shamir/v1";
export const SHAMIR_TOKEN_PREFIX = "scshare_v1_";

export interface ShamirShare {
  format: typeof SHAMIR_FORMAT;
  /** 1-indexed x-coordinate (1..255) */
  x: number;
  threshold: number;
  totalShares: number;
  secretByteLength: number;
  /** SHA-256 hex digest of the original secret for tamper/mismatch detection on combine */
  secretDigest: string;
  dataB64Url: string;
  label?: string;
  keyId?: string;
}

async function sha256BytesHex(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const buf = await crypto.subtle.digest("SHA-256", copy);
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

function evalPolyGF(coeffs: Uint8Array, x: number): number {
  let acc = 0;
  for (let i = coeffs.length - 1; i >= 0; i -= 1) {
    acc = gfAdd(gfMul(acc, x), coeffs[i]);
  }
  return acc;
}

/**
 * Splits a secret byte array into `totalShares` cryptographic Shamir shares requiring
 * any `threshold` distinct shares to reconstruct.
 */
export async function splitSecretShamir(
  secret: Uint8Array,
  threshold: number,
  totalShares: number,
  meta?: { label?: string; keyId?: string },
): Promise<ShamirShare[]> {
  if (secret.byteLength === 0) {
    throw new Error("Cannot split an empty secret.");
  }
  if (
    !Number.isInteger(threshold) ||
    !Number.isInteger(totalShares) ||
    threshold < 2 ||
    totalShares < threshold ||
    totalShares > 255
  ) {
    throw new Error(
      `Invalid Shamir parameters (threshold=${threshold}, totalShares=${totalShares}); require 2 <= M <= N <= 255.`,
    );
  }

  const secretDigest = await sha256BytesHex(secret);
  const shareBuffers = Array.from({ length: totalShares }, () => new Uint8Array(secret.byteLength));
  const randomCoeffs = new Uint8Array(threshold - 1);
  const poly = new Uint8Array(threshold);

  for (let byteIdx = 0; byteIdx < secret.byteLength; byteIdx += 1) {
    poly[0] = secret[byteIdx];
    crypto.getRandomValues(randomCoeffs);
    for (let c = 1; c < threshold; c += 1) {
      poly[c] = randomCoeffs[c - 1];
    }
    for (let s = 0; s < totalShares; s += 1) {
      const x = s + 1;
      shareBuffers[s][byteIdx] = evalPolyGF(poly, x);
    }
  }

  return shareBuffers.map((buf, idx) => ({
    format: SHAMIR_FORMAT,
    x: idx + 1,
    threshold,
    totalShares,
    secretByteLength: secret.byteLength,
    secretDigest,
    dataB64Url: bytesToBase64Url(buf),
    ...(meta?.label ? { label: meta.label } : {}),
    ...(meta?.keyId ? { keyId: meta.keyId } : {}),
  }));
}

export function encodeShamirShareToken(share: ShamirShare): string {
  const bytes = new TextEncoder().encode(JSON.stringify(share));
  return `${SHAMIR_TOKEN_PREFIX}${bytesToBase64Url(bytes)}`;
}

export function decodeShamirShareToken(token: string): ShamirShare {
  const trimmed = String(token ?? "").trim();
  if (!trimmed.startsWith(SHAMIR_TOKEN_PREFIX)) {
    throw new Error("Invalid Shamir share token prefix.");
  }
  const raw = new TextDecoder().decode(base64UrlToBytes(trimmed.slice(SHAMIR_TOKEN_PREFIX.length)));
  const parsed = JSON.parse(raw) as ShamirShare;
  if (!parsed || parsed.format !== SHAMIR_FORMAT) {
    throw new Error("Unsupported Shamir share format.");
  }
  return parsed;
}

/**
 * Reconstructs the original secret via Lagrange interpolation at x = 0 over GF(2^8)
 * from any M distinct shares, verifying the SHA-256 `secretDigest` commitment.
 */
export async function combineSecretShamir(
  sharesInput: readonly (ShamirShare | string)[],
): Promise<Uint8Array> {
  const parsed = sharesInput.map((s) => (typeof s === "string" ? decodeShamirShareToken(s) : s));
  if (parsed.length === 0) {
    throw new Error("At least threshold Shamir shares are required.");
  }

  const ref = parsed[0];
  if (ref.format !== SHAMIR_FORMAT) {
    throw new Error("Unsupported Shamir share format.");
  }

  const byX = new Map<number, { share: ShamirShare; bytes: Uint8Array }>();
  for (const s of parsed) {
    if (
      s.format !== SHAMIR_FORMAT ||
      s.threshold !== ref.threshold ||
      s.secretByteLength !== ref.secretByteLength ||
      s.secretDigest !== ref.secretDigest
    ) {
      throw new Error("Shamir shares do not belong to the same secret split.");
    }
    if (!Number.isInteger(s.x) || s.x < 1 || s.x > 255) {
      throw new Error(`Invalid Shamir share coordinate x=${s.x}.`);
    }
    const bytes = base64UrlToBytes(s.dataB64Url);
    if (bytes.byteLength !== ref.secretByteLength) {
      throw new Error("Shamir share payload length mismatch.");
    }
    if (!byX.has(s.x)) {
      byX.set(s.x, { share: s, bytes });
    }
  }

  const unique = Array.from(byX.values());
  if (unique.length < ref.threshold) {
    throw new Error(
      `Insufficient unique Shamir shares: need ${ref.threshold}, got ${unique.length}.`,
    );
  }

  const chosen = unique.slice(0, ref.threshold);
  const k = chosen.length;
  const xs = chosen.map((c) => c.share.x);

  // Precompute Lagrange basis coefficients L_i(0) over GF(2^8)
  const lagrangeAtZero = new Uint8Array(k);
  for (let i = 0; i < k; i += 1) {
    let num = 1;
    let den = 1;
    for (let j = 0; j < k; j += 1) {
      if (i === j) continue;
      num = gfMul(num, xs[j]);
      den = gfMul(den, gfAdd(xs[i], xs[j]));
    }
    lagrangeAtZero[i] = gfDiv(num, den);
  }

  const out = new Uint8Array(ref.secretByteLength);
  for (let b = 0; b < ref.secretByteLength; b += 1) {
    let acc = 0;
    for (let i = 0; i < k; i += 1) {
      acc = gfAdd(acc, gfMul(chosen[i].bytes[b], lagrangeAtZero[i]));
    }
    out[b] = acc;
  }

  const actualDigest = await sha256BytesHex(out);
  if (actualDigest !== ref.secretDigest) {
    throw new Error("Reconstructed secret failed SHA-256 commitment verification (corrupted or mismatched share).");
  }
  return out;
}

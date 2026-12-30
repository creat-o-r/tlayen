/**
 * Layer 2: Pure GF(2^8) Systematic Cauchy Reed-Solomon Erasure Coding (`sovereign-cell-erasure/v1`)
 * Enables k-of-n survivability (default 4-of-6) with per-shard SHA-256 bit-rot verification
 * and autonomous parity healing. Zero external dependencies — runs identically on
 * Cloudflare Workers, Node 22, Bun, and Browser Web Workers.
 */

import { base64UrlToBytes, bytesToBase64Url } from "./identity";

export const ERASURE_FORMAT = "sovereign-cell-erasure/v1";

// GF(2^8) tables using irreducible primitive polynomial x^8 + x^4 + x^3 + x^2 + 1 (0x11d)
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);

(() => {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

export function gfAdd(a: number, b: number): number {
  return (a ^ b) & 0xff;
}

export function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

export function gfDiv(a: number, b: number): number {
  if (b === 0) throw new Error("GF(2^8) division by zero.");
  if (a === 0) return 0;
  return GF_EXP[(GF_LOG[a] + 255 - GF_LOG[b]) % 255];
}

export function gfInv(a: number): number {
  if (a === 0) throw new Error("GF(2^8) inverse of zero.");
  return GF_EXP[255 - GF_LOG[a]];
}

async function sha256BytesHex(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const buf = await crypto.subtle.digest("SHA-256", copy);
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Builds the n x k systematic Cauchy encoding matrix over GF(2^8):
 * - Top k rows form the k x k identity matrix (shards 0..k-1 are literal data slices).
 * - Bottom (n - k) rows use Cauchy entries C[r, c] = 1 / ((k + r) XOR c), guaranteeing
 *   that EVERY k x k submatrix is invertible for any 1 <= k <= n <= 255.
 */
function buildEncodingMatrix(k: number, n: number): Uint8Array[] {
  const rows: Uint8Array[] = [];
  for (let r = 0; r < k; r += 1) {
    const row = new Uint8Array(k);
    row[r] = 1;
    rows.push(row);
  }
  for (let r = 0; r < n - k; r += 1) {
    const row = new Uint8Array(k);
    const x = k + r;
    for (let c = 0; c < k; c += 1) {
      row[c] = gfInv(x ^ c);
    }
    rows.push(row);
  }
  return rows;
}

function invertMatrixGF(matrix: Uint8Array[]): Uint8Array[] {
  const k = matrix.length;
  const aug = matrix.map((row, r) => {
    const next = new Uint8Array(k * 2);
    next.set(row, 0);
    next[k + r] = 1;
    return next;
  });

  for (let col = 0; col < k; col += 1) {
    let pivot = col;
    while (pivot < k && aug[pivot][col] === 0) pivot += 1;
    if (pivot === k) {
      throw new Error("Singular erasure coding matrix; shards cannot be inverted.");
    }
    if (pivot !== col) {
      const tmp = aug[col];
      aug[col] = aug[pivot];
      aug[pivot] = tmp;
    }
    const invPivot = gfInv(aug[col][col]);
    for (let j = 0; j < k * 2; j += 1) {
      aug[col][j] = gfMul(aug[col][j], invPivot);
    }
    for (let r = 0; r < k; r += 1) {
      if (r === col) continue;
      const factor = aug[r][col];
      if (factor === 0) continue;
      for (let j = 0; j < k * 2; j += 1) {
        aug[r][j] ^= gfMul(factor, aug[col][j]);
      }
    }
  }

  return aug.map((row) => row.slice(k));
}

export interface ErasureShard {
  format: typeof ERASURE_FORMAT;
  segmentCid: string;
  index: number;
  k: number;
  n: number;
  originalByteLength: number;
  shardByteLength: number;
  payloadDigest: string;
  shardDigest: string;
  dataB64Url: string;
}

export interface ErasureShardSet {
  format: typeof ERASURE_FORMAT;
  segmentCid: string;
  k: number;
  n: number;
  originalByteLength: number;
  shardByteLength: number;
  payloadDigest: string;
  shards: ErasureShard[];
}

export async function encodeErasureShards(
  data: Uint8Array,
  opts: { segmentCid: string; k?: number; n?: number },
): Promise<ErasureShardSet> {
  const k = opts.k ?? 4;
  const n = opts.n ?? 6;
  if (!Number.isInteger(k) || !Number.isInteger(n) || k < 1 || n < k || n > 255) {
    throw new Error(`Invalid Reed-Solomon parameters (k=${k}, n=${n}); require 1 <= k <= n <= 255.`);
  }
  const originalByteLength = data.byteLength;
  const shardByteLength = Math.max(1, Math.ceil(originalByteLength / k));
  const payloadDigest = await sha256BytesHex(data);

  // Split data into k padded data shards
  const dataShards: Uint8Array[] = [];
  for (let i = 0; i < k; i += 1) {
    const slice = new Uint8Array(shardByteLength);
    const start = i * shardByteLength;
    if (start < originalByteLength) {
      const end = Math.min(start + shardByteLength, originalByteLength);
      slice.set(data.subarray(start, end), 0);
    }
    dataShards.push(slice);
  }

  const matrix = buildEncodingMatrix(k, n);
  const shards: ErasureShard[] = [];

  for (let idx = 0; idx < n; idx += 1) {
    let raw: Uint8Array;
    if (idx < k) {
      raw = dataShards[idx];
    } else {
      raw = new Uint8Array(shardByteLength);
      const coeffs = matrix[idx];
      for (let c = 0; c < k; c += 1) {
        const coeff = coeffs[c];
        if (coeff === 0) continue;
        const src = dataShards[c];
        for (let b = 0; b < shardByteLength; b += 1) {
          raw[b] ^= gfMul(coeff, src[b]);
        }
      }
    }
    const shardDigest = await sha256BytesHex(raw);
    shards.push({
      format: ERASURE_FORMAT,
      segmentCid: opts.segmentCid,
      index: idx,
      k,
      n,
      originalByteLength,
      shardByteLength,
      payloadDigest,
      shardDigest,
      dataB64Url: bytesToBase64Url(raw),
    });
  }

  return {
    format: ERASURE_FORMAT,
    segmentCid: opts.segmentCid,
    k,
    n,
    originalByteLength,
    shardByteLength,
    payloadDigest,
    shards,
  };
}

export async function verifyErasureShard(shard: ErasureShard): Promise<boolean> {
  if (!shard || shard.format !== ERASURE_FORMAT) return false;
  if (!Number.isInteger(shard.index) || shard.index < 0 || shard.index >= shard.n) return false;
  try {
    const bytes = base64UrlToBytes(shard.dataB64Url);
    if (bytes.byteLength !== shard.shardByteLength) return false;
    const digest = await sha256BytesHex(bytes);
    return digest === shard.shardDigest;
  } catch {
    return false;
  }
}

export async function decodeErasureShards(
  shards: readonly ErasureShard[],
  expectedPayloadDigest?: string,
): Promise<Uint8Array> {
  const healthyByIndex = new Map<number, { shard: ErasureShard; bytes: Uint8Array }>();
  for (const shard of shards) {
    if (healthyByIndex.has(shard.index)) continue;
    if (await verifyErasureShard(shard)) {
      healthyByIndex.set(shard.index, {
        shard,
        bytes: base64UrlToBytes(shard.dataB64Url),
      });
    }
  }

  const healthy = Array.from(healthyByIndex.values()).sort((a, b) => a.shard.index - b.shard.index);
  if (healthy.length === 0) {
    throw new Error("No valid erasure shards available for reconstruction.");
  }

  const ref = healthy[0].shard;
  const { k, n, originalByteLength, shardByteLength, payloadDigest } = ref;
  const matching = healthy.filter(
    (h) =>
      h.shard.k === k &&
      h.shard.n === n &&
      h.shard.originalByteLength === originalByteLength &&
      h.shard.shardByteLength === shardByteLength &&
      h.shard.payloadDigest === payloadDigest,
  );
  if (matching.length < k) {
    throw new Error(
      `Insufficient healthy erasure shards: need at least ${k}, found ${matching.length}.`,
    );
  }

  const chosen = matching.slice(0, k);
  const fullMatrix = buildEncodingMatrix(k, n);
  const subMatrix = chosen.map((c) => fullMatrix[c.shard.index]);
  const inv = invertMatrixGF(subMatrix);

  const recovered = new Uint8Array(k * shardByteLength);
  for (let row = 0; row < k; row += 1) {
    const outOffset = row * shardByteLength;
    const invRow = inv[row];
    for (let col = 0; col < k; col += 1) {
      const coeff = invRow[col];
      if (coeff === 0) continue;
      const src = chosen[col].bytes;
      for (let b = 0; b < shardByteLength; b += 1) {
        recovered[outOffset + b] ^= gfMul(coeff, src[b]);
      }
    }
  }

  const trimmed = recovered.subarray(0, originalByteLength);
  const actualDigest = await sha256BytesHex(trimmed);
  const expected = expectedPayloadDigest ?? payloadDigest;
  if (actualDigest !== expected) {
    throw new Error("Reconstructed erasure payload SHA-256 digest mismatch.");
  }
  return trimmed;
}

/**
 * Reconstructs original bytes from surviving healthy shards and regenerates a complete,
 * verified set of all `n` shards, identifying which shard indices were missing or corrupted.
 */
export async function healErasureShards(
  shards: readonly ErasureShard[],
): Promise<{
  data: Uint8Array;
  healedSet: ErasureShardSet;
  replacedIndices: number[];
}> {
  const healthyIndices = new Set<number>();
  let template: ErasureShard | null = null;
  for (const s of shards) {
    if (await verifyErasureShard(s)) {
      healthyIndices.add(s.index);
      if (!template) template = s;
    }
  }
  if (!template) {
    throw new Error("Cannot heal erasure shard set: zero valid shards.");
  }
  const data = await decodeErasureShards(shards, template.payloadDigest);
  const healedSet = await encodeErasureShards(data, {
    segmentCid: template.segmentCid,
    k: template.k,
    n: template.n,
  });
  const replacedIndices: number[] = [];
  for (let idx = 0; idx < template.n; idx += 1) {
    if (!healthyIndices.has(idx)) replacedIndices.push(idx);
  }
  return { data, healedSet, replacedIndices };
}

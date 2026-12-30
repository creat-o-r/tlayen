/**
 * Layer 3: Sealed Content-Addressed Fact Log Segments (`sovereign-cell-segment/v1`)
 * Pure Web Crypto Merkle tree & NDJSON segment packager/verifier.
 * Zero Cloudflare, HTTP, SQL, or DOM dependencies.
 */

import {
  GENESIS_HASH,
  canonicalJson,
  isValidSigningPubKeyFormat,
  sha256Hex,
  signCanonicalMaterial,
  verifyCanonicalMaterial,
} from "./identity";
import type { StoredEvent } from "./storage";

export const SEGMENT_FORMAT = "sovereign-cell-segment/v1";

export interface SegmentManifestCore {
  format: typeof SEGMENT_FORMAT;
  cellId: string;
  cid: string;
  seqStart: number;
  seqEnd: number;
  eventCount: number;
  merkleRoot: string;
  headHashes: string[];
  prevManifestCid: string | null;
  byteLength: number;
  sealedAt: string;
  signerPubKey?: string;
}

export interface SegmentManifest extends SegmentManifestCore {
  manifestHash: string;
  signature?: string;
}

export interface SealedSegment {
  manifest: SegmentManifest;
  ndjson: string;
}

export interface SegmentVerificationResult {
  valid: boolean;
  eventCount?: number;
  merkleRoot?: string;
  cid?: string;
  verifiedSignature?: boolean;
  reason?: string;
}

/**
 * Computes a deterministic binary SHA-256 Merkle root over an ordered list of leaf hashes.
 */
export async function computeMerkleRoot(hashes: readonly string[]): Promise<string> {
  if (hashes.length === 0) return GENESIS_HASH;
  let level: string[] = [];
  for (const h of hashes) {
    level.push(await sha256Hex(`leaf:${h}`));
  }
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i];
      const right = i + 1 < level.length ? level[i + 1] : left;
      next.push(await sha256Hex(`node:${left}:${right}`));
    }
    level = next;
  }
  return level[0];
}

/**
 * Computes DAG tips (events whose hash is not referenced as a parent by any later event in the slice).
 */
export function computeSegmentHeadHashes(events: readonly StoredEvent[]): string[] {
  if (events.length === 0) return [GENESIS_HASH];
  const referenced = new Set<string>();
  for (const ev of events) {
    for (const parent of ev.parents ?? [ev.prevHash]) {
      referenced.add(parent);
    }
  }
  const heads = events.filter((ev) => !referenced.has(ev.hash)).map((ev) => ev.hash);
  return heads.length > 0 ? heads : [events[events.length - 1].hash];
}

export function buildSegmentManifestMaterial(core: SegmentManifestCore): string {
  return `${SEGMENT_FORMAT}\n${canonicalJson({
    format: core.format,
    cellId: core.cellId,
    cid: core.cid,
    seqStart: core.seqStart,
    seqEnd: core.seqEnd,
    eventCount: core.eventCount,
    merkleRoot: core.merkleRoot,
    headHashes: core.headHashes,
    prevManifestCid: core.prevManifestCid,
    byteLength: core.byteLength,
    sealedAt: core.sealedAt,
    ...(core.signerPubKey ? { signerPubKey: core.signerPubKey } : {}),
  })}`;
}

/**
 * Packs an ordered slice of immutable Fact Log events into a content-addressed NDJSON segment
 * with a binary Merkle root and optionally ECDSA-signed manifest.
 */
export async function sealEventSegment(input: {
  cellId: string;
  events: readonly StoredEvent[];
  prevManifestCid?: string | null;
  sealedAt?: string;
  signerPrivateKey?: CryptoKey;
  signerPubKey?: string;
}): Promise<SealedSegment> {
  if (input.events.length === 0) {
    throw new Error("Cannot seal an empty event segment.");
  }
  const sorted = [...input.events].sort((a, b) => a.seq - b.seq);
  const ndjson = sorted.map((ev) => canonicalJson(ev)).join("\n") + "\n";
  const byteLength = new TextEncoder().encode(ndjson).byteLength;
  const contentHash = await sha256Hex(ndjson);
  const cid = `seg_${contentHash}`;
  const merkleRoot = await computeMerkleRoot(sorted.map((ev) => ev.hash));
  const headHashes = computeSegmentHeadHashes(sorted);

  const core: SegmentManifestCore = {
    format: SEGMENT_FORMAT,
    cellId: input.cellId.trim().toLowerCase(),
    cid,
    seqStart: sorted[0].seq,
    seqEnd: sorted[sorted.length - 1].seq,
    eventCount: sorted.length,
    merkleRoot,
    headHashes,
    prevManifestCid: input.prevManifestCid ?? null,
    byteLength,
    sealedAt: input.sealedAt ?? new Date().toISOString(),
    ...(input.signerPubKey ? { signerPubKey: input.signerPubKey.trim() } : {}),
  };

  const material = buildSegmentManifestMaterial(core);
  const manifestHash = await sha256Hex(material);
  let signature: string | undefined;
  if (input.signerPrivateKey && core.signerPubKey) {
    signature = await signCanonicalMaterial(input.signerPrivateKey, material);
  }

  return {
    ndjson,
    manifest: {
      ...core,
      manifestHash,
      ...(signature ? { signature } : {}),
    },
  };
}

/**
 * Verifies a sealed NDJSON segment against its manifest (CID, byteLength, event count,
 * Merkle root, manifest hash, and optional ECDSA P-256 manifest signature).
 */
export async function verifySealedSegment(
  ndjson: string,
  manifest: SegmentManifest,
): Promise<SegmentVerificationResult> {
  if (!manifest || manifest.format !== SEGMENT_FORMAT) {
    return { valid: false, reason: "Unsupported segment manifest format." };
  }
  const byteLength = new TextEncoder().encode(ndjson).byteLength;
  if (byteLength !== manifest.byteLength) {
    return { valid: false, reason: "Segment byteLength mismatch." };
  }
  const expectedCid = `seg_${await sha256Hex(ndjson)}`;
  if (expectedCid !== manifest.cid) {
    return { valid: false, reason: "Segment content CID mismatch (corrupted or tampered)." };
  }

  const lines = ndjson
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length !== manifest.eventCount) {
    return { valid: false, reason: "Segment eventCount mismatch." };
  }

  const events: StoredEvent[] = [];
  for (const line of lines) {
    try {
      events.push(JSON.parse(line) as StoredEvent);
    } catch {
      return { valid: false, reason: "Malformed JSON frame inside segment NDJSON." };
    }
  }
  if (events.length === 0) {
    return { valid: false, reason: "Segment contains zero events." };
  }
  if (events[0].seq !== manifest.seqStart || events[events.length - 1].seq !== manifest.seqEnd) {
    return { valid: false, reason: "Segment sequence bounds mismatch." };
  }

  const expectedRoot = await computeMerkleRoot(events.map((e) => e.hash));
  if (expectedRoot !== manifest.merkleRoot) {
    return { valid: false, reason: "Segment Merkle root mismatch." };
  }

  const material = buildSegmentManifestMaterial(manifest);
  const expectedManifestHash = await sha256Hex(material);
  if (expectedManifestHash !== manifest.manifestHash) {
    return { valid: false, reason: "Segment manifestHash mismatch." };
  }

  let verifiedSignature = false;
  if (manifest.signerPubKey || manifest.signature) {
    if (!manifest.signerPubKey || !manifest.signature) {
      return { valid: false, reason: "Incomplete segment manifest signature metadata." };
    }
    if (!isValidSigningPubKeyFormat(manifest.signerPubKey)) {
      return { valid: false, reason: "Invalid segment signerPubKey format." };
    }
    const sigOk = await verifyCanonicalMaterial(manifest.signerPubKey, material, manifest.signature);
    if (!sigOk) {
      return { valid: false, reason: "Segment manifest ECDSA signature verification failed." };
    }
    verifiedSignature = true;
  }

  return {
    valid: true,
    eventCount: events.length,
    merkleRoot: expectedRoot,
    cid: expectedCid,
    verifiedSignature,
  };
}

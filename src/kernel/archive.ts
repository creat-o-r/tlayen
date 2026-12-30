/**
 * Layer 2/3: Pure Survivable Storage Fabric Orchestrator (`ArchiveSink` Port, Replication,
 * Autonomous Bit-Rot Scrubber & Parity Self-Healing, and Archive Restore)
 * Zero Cloudflare, HTTP, SQL, or DOM dependencies.
 */

import {
  decodeErasureShards,
  encodeErasureShards,
  healErasureShards,
  verifyErasureShard,
  type ErasureShard,
} from "./erasure";
import {
  sealEventSegment,
  verifySealedSegment,
  type SealedSegment,
  type SegmentManifest,
} from "./segments";
import type { StoredEvent } from "./storage";

export const ARCHIVE_INDEX_FORMAT = "sovereign-cell-archive-index/v1";

export type ArchiveSinkKind = "r2" | "s3" | "fs" | "memory";

export interface ArchiveIndexManifest {
  format: typeof ARCHIVE_INDEX_FORMAT;
  cellId: string;
  updatedAt: string;
  lastSealedSeq: number;
  headHashes: string[];
  segments: SegmentManifest[];
  erasure?: { k: number; n: number };
}

/**
 * Runtime-agnostic storage fabric port implemented by R2, SigV4 S3/B2/MinIO,
 * Local/NAS FS, and Memory adapters.
 */
export interface ArchiveSink {
  readonly id: string;
  readonly kind: ArchiveSinkKind;
  putSegment(cellId: string, cid: string, ndjson: string, manifest: SegmentManifest): Promise<void>;
  getSegment(cellId: string, cid: string): Promise<{ ndjson: string; manifest: SegmentManifest } | null>;
  putIndex(cellId: string, index: ArchiveIndexManifest): Promise<void>;
  getIndex(cellId: string): Promise<ArchiveIndexManifest | null>;
  putShard?(cellId: string, segmentCid: string, shard: ErasureShard): Promise<void>;
  getShard?(cellId: string, segmentCid: string, index: number): Promise<ErasureShard | null>;
  listShards?(cellId: string, segmentCid: string): Promise<ErasureShard[]>;
}

export interface SinkSealStatus {
  sinkId: string;
  kind: ArchiveSinkKind;
  ok: boolean;
  sealedSegments: number;
  shardsUploaded: number;
  error?: string;
}

export interface SealAndReplicateResult {
  cellId: string;
  newlySealedSegments: SegmentManifest[];
  lastSealedSeq: number;
  index: ArchiveIndexManifest | null;
  sinkStatuses: SinkSealStatus[];
}

export interface ScrubIssue {
  sinkId: string;
  segmentCid: string;
  kind: "missing-segment" | "corrupt-segment" | "missing-shard" | "corrupt-shard" | "missing-index";
  shardIndex?: number;
  healed: boolean;
  detail: string;
}

export interface ScrubAndHealReport {
  cellId: string;
  scrubbedAt: string;
  checkedSinks: number;
  checkedSegments: number;
  corruptedDetected: number;
  healedCount: number;
  unrecoverableCount: number;
  healthy: boolean;
  issues: ScrubIssue[];
}

/**
 * Pure in-memory ArchiveSink with fault-injection helpers for deterministic chaos testing.
 */
export class MemoryArchiveSink implements ArchiveSink {
  readonly kind: ArchiveSinkKind = "memory";
  private readonly segments = new Map<string, { ndjson: string; manifest: SegmentManifest }>();
  private readonly indexes = new Map<string, ArchiveIndexManifest>();
  private readonly shards = new Map<string, ErasureShard>();

  constructor(readonly id: string) {}

  private segKey(cellId: string, cid: string): string {
    return `${cellId}::${cid}`;
  }

  private shardKey(cellId: string, cid: string, idx: number): string {
    return `${cellId}::${cid}::${idx}`;
  }

  async putSegment(cellId: string, cid: string, ndjson: string, manifest: SegmentManifest): Promise<void> {
    this.segments.set(this.segKey(cellId, cid), { ndjson, manifest: structuredClone(manifest) });
  }

  async getSegment(cellId: string, cid: string): Promise<{ ndjson: string; manifest: SegmentManifest } | null> {
    const hit = this.segments.get(this.segKey(cellId, cid));
    return hit ? { ndjson: hit.ndjson, manifest: structuredClone(hit.manifest) } : null;
  }

  async putIndex(cellId: string, index: ArchiveIndexManifest): Promise<void> {
    this.indexes.set(cellId, structuredClone(index));
  }

  async getIndex(cellId: string): Promise<ArchiveIndexManifest | null> {
    const hit = this.indexes.get(cellId);
    return hit ? structuredClone(hit) : null;
  }

  async putShard(cellId: string, segmentCid: string, shard: ErasureShard): Promise<void> {
    this.shards.set(this.shardKey(cellId, segmentCid, shard.index), structuredClone(shard));
  }

  async getShard(cellId: string, segmentCid: string, index: number): Promise<ErasureShard | null> {
    const hit = this.shards.get(this.shardKey(cellId, segmentCid, index));
    return hit ? structuredClone(hit) : null;
  }

  async listShards(cellId: string, segmentCid: string): Promise<ErasureShard[]> {
    const prefix = `${cellId}::${segmentCid}::`;
    const out: ErasureShard[] = [];
    for (const [k, v] of this.shards.entries()) {
      if (k.startsWith(prefix)) out.push(structuredClone(v));
    }
    return out.sort((a, b) => a.index - b.index);
  }

  /** Fault-injection helper for chaos tests: simulates silent disk bit-rot in a stored segment. */
  __corruptSegmentForTest(cellId: string, cid: string, mutatedNdjson: string): void {
    const hit = this.segments.get(this.segKey(cellId, cid));
    if (hit) hit.ndjson = mutatedNdjson;
  }

  /** Fault-injection helper for chaos tests: deletes a segment from this sink. */
  __deleteSegmentForTest(cellId: string, cid: string): void {
    this.segments.delete(this.segKey(cellId, cid));
  }

  /** Fault-injection helper for chaos tests: corrupts a stored Reed-Solomon shard. */
  __corruptShardForTest(cellId: string, cid: string, index: number): void {
    const hit = this.shards.get(this.shardKey(cellId, cid, index));
    if (hit && hit.dataB64Url.length > 0) {
      hit.dataB64Url = (hit.dataB64Url[0] === "A" ? "B" : "A") + hit.dataB64Url.slice(1);
    }
  }

  /** Fault-injection helper for chaos tests: deletes a stored Reed-Solomon shard. */
  __deleteShardForTest(cellId: string, cid: string, index: number): void {
    this.shards.delete(this.shardKey(cellId, cid, index));
  }
}

/**
 * Slices unsealed events into content-addressed Merkle segments, optionally generates
 * k-of-n Reed-Solomon erasure shards, and replicates asynchronously across all sinks.
 */
export async function sealAndReplicateSegments(input: {
  cellId: string;
  events: readonly StoredEvent[];
  sinks: readonly ArchiveSink[];
  existingIndex?: ArchiveIndexManifest | null;
  segmentSize?: number;
  erasure?: { k: number; n: number } | false;
  signerPrivateKey?: CryptoKey;
  signerPubKey?: string;
}): Promise<SealAndReplicateResult> {
  const cellId = input.cellId.trim().toLowerCase();
  const segmentSize = Math.max(1, Math.floor(input.segmentSize ?? 50));
  const sorted = [...input.events].sort((a, b) => a.seq - b.seq);

  // Discover latest existing index across sinks if not provided
  let baseIndex: ArchiveIndexManifest | null = input.existingIndex ?? null;
  if (!baseIndex) {
    for (const sink of input.sinks) {
      try {
        const idx = await sink.getIndex(cellId);
        if (idx && (!baseIndex || idx.lastSealedSeq > baseIndex.lastSealedSeq)) {
          baseIndex = idx;
        }
      } catch {
        // Ignore unavailable sink during discovery
      }
    }
  }

  const prevSegments = baseIndex ? [...baseIndex.segments] : [];
  const lastSealedSeq = baseIndex?.lastSealedSeq ?? 0;
  let prevManifestCid = prevSegments.length > 0 ? prevSegments[prevSegments.length - 1].cid : null;

  const unsealed = sorted.filter((ev) => ev.seq > lastSealedSeq);
  const newlySealed: SealedSegment[] = [];
  for (let i = 0; i < unsealed.length; i += segmentSize) {
    const chunk = unsealed.slice(i, i + segmentSize);
    const sealed = await sealEventSegment({
      cellId,
      events: chunk,
      prevManifestCid,
      signerPrivateKey: input.signerPrivateKey,
      signerPubKey: input.signerPubKey,
    });
    newlySealed.push(sealed);
    prevManifestCid = sealed.manifest.cid;
  }

  if (newlySealed.length === 0 && !baseIndex) {
    return {
      cellId,
      newlySealedSegments: [],
      lastSealedSeq: 0,
      index: null,
      sinkStatuses: input.sinks.map((s) => ({
        sinkId: s.id,
        kind: s.kind,
        ok: true,
        sealedSegments: 0,
        shardsUploaded: 0,
      })),
    };
  }

  const erasureSpec = input.erasure === false ? undefined : input.erasure ?? { k: 4, n: 6 };
  const shardsByCid = new Map<string, ErasureShard[]>();
  if (erasureSpec) {
    const encoder = new TextEncoder();
    for (const seg of newlySealed) {
      const shardSet = await encodeErasureShards(encoder.encode(seg.ndjson), {
        segmentCid: seg.manifest.cid,
        k: erasureSpec.k,
        n: erasureSpec.n,
      });
      shardsByCid.set(seg.manifest.cid, shardSet.shards);
    }
  }

  const allSegments = [...prevSegments, ...newlySealed.map((s) => s.manifest)];
  const nextIndex: ArchiveIndexManifest = {
    format: ARCHIVE_INDEX_FORMAT,
    cellId,
    updatedAt: new Date().toISOString(),
    lastSealedSeq:
      allSegments.length > 0 ? allSegments[allSegments.length - 1].seqEnd : lastSealedSeq,
    headHashes:
      allSegments.length > 0 ? allSegments[allSegments.length - 1].headHashes : [],
    segments: allSegments,
    ...(erasureSpec ? { erasure: erasureSpec } : {}),
  };

  const sinkStatuses: SinkSealStatus[] = [];
  for (const sink of input.sinks) {
    let sealedCount = 0;
    let shardsUploaded = 0;
    try {
      for (const seg of newlySealed) {
        await sink.putSegment(cellId, seg.manifest.cid, seg.ndjson, seg.manifest);
        sealedCount += 1;
        const shards = shardsByCid.get(seg.manifest.cid);
        if (shards && sink.putShard) {
          for (const shard of shards) {
            await sink.putShard(cellId, seg.manifest.cid, shard);
            shardsUploaded += 1;
          }
        }
      }
      await sink.putIndex(cellId, nextIndex);
      sinkStatuses.push({
        sinkId: sink.id,
        kind: sink.kind,
        ok: true,
        sealedSegments: sealedCount,
        shardsUploaded,
      });
    } catch (err) {
      sinkStatuses.push({
        sinkId: sink.id,
        kind: sink.kind,
        ok: false,
        sealedSegments: sealedCount,
        shardsUploaded,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return {
    cellId,
    newlySealedSegments: newlySealed.map((s) => s.manifest),
    lastSealedSeq: nextIndex.lastSealedSeq,
    index: nextIndex,
    sinkStatuses,
  };
}

/**
 * Autonomous bit-rot scrubber: inspects every segment and erasure shard across all configured sinks,
 * detects silent corruption or missing objects via SHA-256 + Merkle root verification, reconstructs
 * authoritative bytes from healthy mirrors OR k-of-n Reed-Solomon parity, and auto-heals damaged sinks.
 */
export async function scrubAndHealArchive(input: {
  cellId: string;
  sinks: readonly ArchiveSink[];
  referenceIndex?: ArchiveIndexManifest | null;
}): Promise<ScrubAndHealReport> {
  const cellId = input.cellId.trim().toLowerCase();
  const scrubbedAt = new Date().toISOString();
  const issues: ScrubIssue[] = [];

  // 1. Discover the highest-watermarked authoritative index across all sinks
  let bestIndex: ArchiveIndexManifest | null = input.referenceIndex ?? null;
  const sinkIndexes = new Map<string, ArchiveIndexManifest | null>();
  for (const sink of input.sinks) {
    try {
      const idx = await sink.getIndex(cellId);
      sinkIndexes.set(sink.id, idx);
      if (idx && (!bestIndex || idx.lastSealedSeq > bestIndex.lastSealedSeq)) {
        bestIndex = idx;
      }
    } catch {
      sinkIndexes.set(sink.id, null);
    }
  }

  if (!bestIndex) {
    return {
      cellId,
      scrubbedAt,
      checkedSinks: input.sinks.length,
      checkedSegments: 0,
      corruptedDetected: 0,
      healedCount: 0,
      unrecoverableCount: 0,
      healthy: true,
      issues: [],
    };
  }

  // Heal missing or stale index manifests on sinks
  for (const sink of input.sinks) {
    const idx = sinkIndexes.get(sink.id);
    if (!idx || idx.lastSealedSeq < bestIndex.lastSealedSeq) {
      let healed = false;
      try {
        await sink.putIndex(cellId, bestIndex);
        healed = true;
      } catch {
        healed = false;
      }
      issues.push({
        sinkId: sink.id,
        segmentCid: "index",
        kind: "missing-index",
        healed,
        detail: healed
          ? `Restored archive index watermark to seq ${bestIndex.lastSealedSeq}.`
          : `Failed to restore archive index on sink "${sink.id}".`,
      });
    }
  }

  const decoder = new TextDecoder();
  const encoder = new TextEncoder();

  // 2. Scrub every sealed segment across every sink
  for (const manifest of bestIndex.segments) {
    const cid = manifest.cid;
    let authoritativeNdjson: string | null = null;
    const damagedSegmentSinks: Array<{ sink: ArchiveSink; kind: "missing-segment" | "corrupt-segment"; detail: string }> = [];
    const pooledShards: ErasureShard[] = [];

    for (const sink of input.sinks) {
      try {
        const stored = await sink.getSegment(cellId, cid);
        if (!stored) {
          damagedSegmentSinks.push({
            sink,
            kind: "missing-segment",
            detail: `Segment ${cid} missing on sink "${sink.id}".`,
          });
        } else {
          const check = await verifySealedSegment(stored.ndjson, manifest);
          if (check.valid) {
            if (!authoritativeNdjson) authoritativeNdjson = stored.ndjson;
          } else {
            damagedSegmentSinks.push({
              sink,
              kind: "corrupt-segment",
              detail: check.reason ?? `Segment ${cid} failed verification on sink "${sink.id}".`,
            });
          }
        }
      } catch (err) {
        damagedSegmentSinks.push({
          sink,
          kind: "missing-segment",
          detail: err instanceof Error ? err.message : String(err),
        });
      }

      if (sink.listShards) {
        try {
          const shards = await sink.listShards(cellId, cid);
          pooledShards.push(...shards);
        } catch {
          // ignore
        }
      }
    }

    // If no intact full segment mirror exists, reconstruct from k-of-n Reed-Solomon parity shards!
    if (!authoritativeNdjson && pooledShards.length > 0) {
      try {
        const reconstructedBytes = await decodeErasureShards(pooledShards);
        const candidateNdjson = decoder.decode(reconstructedBytes);
        const check = await verifySealedSegment(candidateNdjson, manifest);
        if (check.valid) {
          authoritativeNdjson = candidateNdjson;
        }
      } catch {
        // insufficient healthy shards
      }
    }

    // Heal damaged segment mirrors
    for (const dmg of damagedSegmentSinks) {
      let healed = false;
      if (authoritativeNdjson) {
        try {
          await dmg.sink.putSegment(cellId, cid, authoritativeNdjson, manifest);
          healed = true;
        } catch {
          healed = false;
        }
      }
      issues.push({
        sinkId: dmg.sink.id,
        segmentCid: cid,
        kind: dmg.kind,
        healed,
        detail: dmg.detail,
      });
    }

    // 3. Scrub & heal Reed-Solomon erasure shards on every shard-capable sink
    if (bestIndex.erasure) {
      const { k, n } = bestIndex.erasure;
      let canonicalShards: ErasureShard[] | null = null;
      if (authoritativeNdjson) {
        const set = await encodeErasureShards(encoder.encode(authoritativeNdjson), {
          segmentCid: cid,
          k,
          n,
        });
        canonicalShards = set.shards;
      } else if (pooledShards.length >= k) {
        try {
          const healed = await healErasureShards(pooledShards);
          canonicalShards = healed.healedSet.shards;
        } catch {
          canonicalShards = null;
        }
      }

      for (const sink of input.sinks) {
        if (!sink.getShard || !sink.putShard) continue;
        for (let idx = 0; idx < n; idx += 1) {
          const shard = await sink.getShard(cellId, cid, idx);
          const isValid = shard ? await verifyErasureShard(shard) : false;
          if (isValid) continue;

          const issueKind = shard ? "corrupt-shard" : "missing-shard";
          let healed = false;
          if (canonicalShards && canonicalShards[idx]) {
            try {
              await sink.putShard(cellId, cid, canonicalShards[idx]);
              healed = true;
            } catch {
              healed = false;
            }
          }
          issues.push({
            sinkId: sink.id,
            segmentCid: cid,
            kind: issueKind,
            shardIndex: idx,
            healed,
            detail: shard
              ? `Bit-rot detected on shard #${idx} of ${cid} on sink "${sink.id}".`
              : `Missing shard #${idx} of ${cid} on sink "${sink.id}".`,
          });
        }
      }
    }
  }

  const corruptedDetected = issues.length;
  const healedCount = issues.filter((i) => i.healed).length;
  const unrecoverableCount = corruptedDetected - healedCount;

  return {
    cellId,
    scrubbedAt,
    checkedSinks: input.sinks.length,
    checkedSegments: bestIndex.segments.length,
    corruptedDetected,
    healedCount,
    unrecoverableCount,
    healthy: unrecoverableCount === 0,
    issues,
  };
}

/**
 * Recovers the complete verified ordered Fact Log (`StoredEvent[]`) for a Cell from one or more
 * ArchiveSinks, transparently falling back to k-of-n Reed-Solomon reconstruction if full segment
 * mirrors are corrupted or missing.
 */
export async function restoreEventsFromArchive(input: {
  cellId: string;
  sinks: readonly ArchiveSink[];
  referenceIndex?: ArchiveIndexManifest | null;
}): Promise<{
  cellId: string;
  events: StoredEvent[];
  recoveredSegments: number;
  reconstructedViaErasure: number;
}> {
  const cellId = input.cellId.trim().toLowerCase();
  let bestIndex: ArchiveIndexManifest | null = input.referenceIndex ?? null;
  if (!bestIndex) {
    for (const sink of input.sinks) {
      try {
        const idx = await sink.getIndex(cellId);
        if (idx && (!bestIndex || idx.lastSealedSeq > bestIndex.lastSealedSeq)) {
          bestIndex = idx;
        }
      } catch {
        // ignore
      }
    }
  }
  if (!bestIndex) {
    throw new Error(`No archive index found for Cell "@${cellId}".`);
  }

  const decoder = new TextDecoder();
  const allEvents: StoredEvent[] = [];
  let reconstructedViaErasure = 0;

  for (const manifest of bestIndex.segments) {
    let validNdjson: string | null = null;
    for (const sink of input.sinks) {
      try {
        const stored = await sink.getSegment(cellId, manifest.cid);
        if (stored) {
          const check = await verifySealedSegment(stored.ndjson, manifest);
          if (check.valid) {
            validNdjson = stored.ndjson;
            break;
          }
        }
      } catch {
        // try next sink
      }
    }

    if (!validNdjson) {
      const pooledShards: ErasureShard[] = [];
      for (const sink of input.sinks) {
        if (!sink.listShards) continue;
        try {
          pooledShards.push(...(await sink.listShards(cellId, manifest.cid)));
        } catch {
          // ignore
        }
      }
      const bytes = await decodeErasureShards(pooledShards);
      const candidate = decoder.decode(bytes);
      const check = await verifySealedSegment(candidate, manifest);
      if (!check.valid) {
        throw new Error(
          `Reconstructed segment ${manifest.cid} failed manifest verification: ${check.reason}`,
        );
      }
      validNdjson = candidate;
      reconstructedViaErasure += 1;
    }

    const lines = validNdjson
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    for (const line of lines) {
      allEvents.push(JSON.parse(line) as StoredEvent);
    }
  }

  allEvents.sort((a, b) => a.seq - b.seq);
  return {
    cellId,
    events: allEvents,
    recoveredSegments: bestIndex.segments.length,
    reconstructedViaErasure,
  };
}

/**
 * Layer 2 Runtime Adapter (Node 22 & Bun): Local / NAS / Cold-Directory Filesystem ArchiveSink
 * Writes content-addressed NDJSON segments, signed manifests, archive index, and k-of-n
 * Reed-Solomon shards atomically via temp-file rename so interrupted writes never corrupt archives.
 * Enforces strict CID, shard-index, and root-directory boundary validation against path traversal.
 */

import fs from "node:fs";
import path from "node:path";

const SAFE_CID_RE = /^seg_[0-9a-f]{64}$/;

function assertSafeCid(cid) {
  const clean = String(cid ?? "").trim();
  if (!SAFE_CID_RE.test(clean)) {
    throw new Error(`Invalid archive segment CID "${clean}" (rejected for path safety).`);
  }
  return clean;
}

function assertSafeShardIndex(index) {
  const num = Number(index);
  if (!Number.isInteger(num) || num < 0 || num > 255) {
    throw new Error(`Invalid archive shard index "${index}" (must be integer 0..255).`);
  }
  return num;
}

function atomicWriteFileSync(targetPath, content) {
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  const tmpPath = `${targetPath}.tmp-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  fs.writeFileSync(tmpPath, content, "utf8");
  fs.renameSync(tmpPath, targetPath);
}

export class FsArchiveSink {
  constructor(rootDir, id = "fs-local") {
    this.rootDir = path.resolve(rootDir);
    this.id = id;
    this.kind = "fs";
  }

  resolveSafePath(...segments) {
    const resolved = path.resolve(this.rootDir, ...segments);
    if (resolved !== this.rootDir && !resolved.startsWith(this.rootDir + path.sep)) {
      throw new Error(`Archive path escapes root directory: ${resolved}`);
    }
    return resolved;
  }

  cellDir(cellId) {
    const clean = String(cellId).trim().toLowerCase().replace(/[^a-z0-9_-]/g, "_");
    if (!clean || clean === "." || clean === "..") {
      throw new Error(`Invalid cellId "${cellId}" for FsArchiveSink.`);
    }
    return this.resolveSafePath(clean);
  }

  async putSegment(cellId, cid, ndjson, manifest) {
    const safeCid = assertSafeCid(cid);
    const segDir = this.resolveSafePath(this.cellDir(cellId), "segments");
    atomicWriteFileSync(this.resolveSafePath(segDir, `${safeCid}.ndjson`), ndjson);
    atomicWriteFileSync(
      this.resolveSafePath(segDir, `${safeCid}.manifest.json`),
      JSON.stringify(manifest, null, 2),
    );
  }

  async getSegment(cellId, cid) {
    const safeCid = assertSafeCid(cid);
    const segDir = this.resolveSafePath(this.cellDir(cellId), "segments");
    const ndjsonPath = this.resolveSafePath(segDir, `${safeCid}.ndjson`);
    const manifestPath = this.resolveSafePath(segDir, `${safeCid}.manifest.json`);
    if (!fs.existsSync(ndjsonPath) || !fs.existsSync(manifestPath)) return null;
    try {
      return {
        ndjson: fs.readFileSync(ndjsonPath, "utf8"),
        manifest: JSON.parse(fs.readFileSync(manifestPath, "utf8")),
      };
    } catch {
      return null;
    }
  }

  async putIndex(cellId, index) {
    atomicWriteFileSync(
      this.resolveSafePath(this.cellDir(cellId), "index.json"),
      JSON.stringify(index, null, 2),
    );
  }

  async getIndex(cellId) {
    const p = this.resolveSafePath(this.cellDir(cellId), "index.json");
    if (!fs.existsSync(p)) return null;
    try {
      return JSON.parse(fs.readFileSync(p, "utf8"));
    } catch {
      return null;
    }
  }

  async putShard(cellId, segmentCid, shard) {
    const safeCid = assertSafeCid(segmentCid);
    const safeIdx = assertSafeShardIndex(shard?.index);
    const shardDir = this.resolveSafePath(this.cellDir(cellId), "shards", safeCid);
    atomicWriteFileSync(
      this.resolveSafePath(shardDir, `${safeIdx}.shard.json`),
      JSON.stringify(shard, null, 2),
    );
  }

  async getShard(cellId, segmentCid, index) {
    const safeCid = assertSafeCid(segmentCid);
    const safeIdx = assertSafeShardIndex(index);
    const p = this.resolveSafePath(this.cellDir(cellId), "shards", safeCid, `${safeIdx}.shard.json`);
    if (!fs.existsSync(p)) return null;
    try {
      return JSON.parse(fs.readFileSync(p, "utf8"));
    } catch {
      return null;
    }
  }

  async listShards(cellId, segmentCid) {
    const safeCid = assertSafeCid(segmentCid);
    const shardDir = this.resolveSafePath(this.cellDir(cellId), "shards", safeCid);
    if (!fs.existsSync(shardDir)) return [];
    const out = [];
    for (const f of fs.readdirSync(shardDir)) {
      if (!/^\d{1,3}\.shard\.json$/.test(f)) continue;
      try {
        out.push(JSON.parse(fs.readFileSync(this.resolveSafePath(shardDir, f), "utf8")));
      } catch {
        // Skip unreadable JSON; scrubber will detect missing/corrupted index
      }
    }
    return out.sort((a, b) => a.index - b.index);
  }
}

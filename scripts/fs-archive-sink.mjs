/**
 * Layer 2 Runtime Adapter (Node 22 & Bun): Local / NAS / Cold-Directory Filesystem ArchiveSink
 * Writes content-addressed NDJSON segments, signed manifests, archive index, and k-of-n
 * Reed-Solomon shards atomically via temp-file rename so interrupted writes never corrupt archives.
 */

import fs from "node:fs";
import path from "node:path";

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

  cellDir(cellId) {
    const clean = String(cellId).trim().toLowerCase().replace(/[^a-z0-9_-]/g, "_");
    return path.join(this.rootDir, clean);
  }

  async putSegment(cellId, cid, ndjson, manifest) {
    const segDir = path.join(this.cellDir(cellId), "segments");
    atomicWriteFileSync(path.join(segDir, `${cid}.ndjson`), ndjson);
    atomicWriteFileSync(path.join(segDir, `${cid}.manifest.json`), JSON.stringify(manifest, null, 2));
  }

  async getSegment(cellId, cid) {
    const segDir = path.join(this.cellDir(cellId), "segments");
    const ndjsonPath = path.join(segDir, `${cid}.ndjson`);
    const manifestPath = path.join(segDir, `${cid}.manifest.json`);
    if (!fs.existsSync(ndjsonPath) || !fs.existsSync(manifestPath)) return null;
    return {
      ndjson: fs.readFileSync(ndjsonPath, "utf8"),
      manifest: JSON.parse(fs.readFileSync(manifestPath, "utf8")),
    };
  }

  async putIndex(cellId, index) {
    atomicWriteFileSync(path.join(this.cellDir(cellId), "index.json"), JSON.stringify(index, null, 2));
  }

  async getIndex(cellId) {
    const p = path.join(this.cellDir(cellId), "index.json");
    if (!fs.existsSync(p)) return null;
    return JSON.parse(fs.readFileSync(p, "utf8"));
  }

  async putShard(cellId, segmentCid, shard) {
    const shardDir = path.join(this.cellDir(cellId), "shards", segmentCid);
    atomicWriteFileSync(path.join(shardDir, `${shard.index}.shard.json`), JSON.stringify(shard, null, 2));
  }

  async getShard(cellId, segmentCid, index) {
    const p = path.join(this.cellDir(cellId), "shards", segmentCid, `${index}.shard.json`);
    if (!fs.existsSync(p)) return null;
    try {
      return JSON.parse(fs.readFileSync(p, "utf8"));
    } catch {
      return null;
    }
  }

  async listShards(cellId, segmentCid) {
    const shardDir = path.join(this.cellDir(cellId), "shards", segmentCid);
    if (!fs.existsSync(shardDir)) return [];
    const out = [];
    for (const f of fs.readdirSync(shardDir)) {
      if (!f.endsWith(".shard.json")) continue;
      try {
        out.push(JSON.parse(fs.readFileSync(path.join(shardDir, f), "utf8")));
      } catch {
        // Skip unreadable JSON; scrubber will detect missing/corrupted index
      }
    }
    return out.sort((a, b) => a.index - b.index);
  }
}

/**
 * Layer 2 Runtime Adapter: Cloudflare R2 Bucket ArchiveSink
 * Stores immutable content-addressed segments, manifests, index, and k-of-n erasure shards
 * under deterministic keys: `<prefix>/<cellId>/segments/<cid>.ndjson`, `<cid>.manifest.json`,
 * `shards/<cid>/<index>.shard.json`, and `index.json`.
 */

import type { ArchiveIndexManifest, ArchiveSink } from "../../kernel/archive";
import type { ErasureShard } from "../../kernel/erasure";
import type { SegmentManifest } from "../../kernel/segments";

export interface R2ArchiveSinkOptions {
  id?: string;
  prefix?: string;
}

export class R2ArchiveSink implements ArchiveSink {
  readonly id: string;
  readonly kind = "r2" as const;
  private readonly prefix: string;

  constructor(
    private readonly bucket: R2Bucket,
    opts: R2ArchiveSinkOptions = {},
  ) {
    this.id = opts.id?.trim() || "r2-primary";
    this.prefix = (opts.prefix ?? "cells").replace(/^\/+|\/+$/g, "");
  }

  private base(cellId: string): string {
    const clean = cellId.trim().toLowerCase();
    return this.prefix ? `${this.prefix}/${clean}` : clean;
  }

  async putSegment(
    cellId: string,
    cid: string,
    ndjson: string,
    manifest: SegmentManifest,
  ): Promise<void> {
    const root = this.base(cellId);
    await Promise.all([
      this.bucket.put(`${root}/segments/${cid}.ndjson`, ndjson, {
        httpMetadata: { contentType: "application/x-ndjson; charset=utf-8" },
      }),
      this.bucket.put(`${root}/segments/${cid}.manifest.json`, JSON.stringify(manifest), {
        httpMetadata: { contentType: "application/json; charset=utf-8" },
      }),
    ]);
  }

  async getSegment(
    cellId: string,
    cid: string,
  ): Promise<{ ndjson: string; manifest: SegmentManifest } | null> {
    const root = this.base(cellId);
    const [segObj, manObj] = await Promise.all([
      this.bucket.get(`${root}/segments/${cid}.ndjson`),
      this.bucket.get(`${root}/segments/${cid}.manifest.json`),
    ]);
    if (!segObj || !manObj) return null;
    const [ndjson, manText] = await Promise.all([segObj.text(), manObj.text()]);
    return { ndjson, manifest: JSON.parse(manText) as SegmentManifest };
  }

  async putIndex(cellId: string, index: ArchiveIndexManifest): Promise<void> {
    await this.bucket.put(`${this.base(cellId)}/index.json`, JSON.stringify(index), {
      httpMetadata: { contentType: "application/json; charset=utf-8" },
    });
  }

  async getIndex(cellId: string): Promise<ArchiveIndexManifest | null> {
    const obj = await this.bucket.get(`${this.base(cellId)}/index.json`);
    if (!obj) return null;
    return JSON.parse(await obj.text()) as ArchiveIndexManifest;
  }

  async putShard(cellId: string, segmentCid: string, shard: ErasureShard): Promise<void> {
    await this.bucket.put(
      `${this.base(cellId)}/shards/${segmentCid}/${shard.index}.shard.json`,
      JSON.stringify(shard),
      { httpMetadata: { contentType: "application/json; charset=utf-8" } },
    );
  }

  async getShard(cellId: string, segmentCid: string, index: number): Promise<ErasureShard | null> {
    const obj = await this.bucket.get(
      `${this.base(cellId)}/shards/${segmentCid}/${index}.shard.json`,
    );
    if (!obj) return null;
    return JSON.parse(await obj.text()) as ErasureShard;
  }

  async listShards(cellId: string, segmentCid: string): Promise<ErasureShard[]> {
    const prefix = `${this.base(cellId)}/shards/${segmentCid}/`;
    const out: ErasureShard[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < 100; page += 1) {
      const listed = await this.bucket.list(cursor ? { prefix, cursor } : { prefix });
      for (const item of listed.objects) {
        const obj = await this.bucket.get(item.key);
        if (!obj) continue;
        try {
          out.push(JSON.parse(await obj.text()) as ErasureShard);
        } catch {
          // Ignore malformed shard
        }
      }
      if (!listed.truncated || !listed.cursor) break;
      cursor = listed.cursor;
    }
    return out.sort((a, b) => a.index - b.index);
  }
}

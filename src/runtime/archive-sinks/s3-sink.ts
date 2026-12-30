/**
 * Layer 2 Runtime Adapter: Pure WebCrypto AWS Signature Version 4 (`AWS4-HMAC-SHA256`) S3 Sink
 * Works with AWS S3, Backblaze B2, Cloudflare R2 S3 API, MinIO, and Garage across
 * Cloudflare Workers, Node 22, and Bun with zero AWS SDK dependencies.
 */

import type { ArchiveIndexManifest, ArchiveSink } from "../../kernel/archive";
import type { ErasureShard } from "../../kernel/erasure";
import type { SegmentManifest } from "../../kernel/segments";

export interface S3ArchiveSinkConfig {
  id?: string;
  /** Endpoint origin, e.g. "https://s3.us-west-004.backblazeb2.com" or "http://127.0.0.1:9000" */
  endpoint: string;
  bucket: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  prefix?: string;
  /** Use path-style URLs (`endpoint/bucket/key`) — default true for universal S3/B2/MinIO/Garage compat */
  pathStyle?: boolean;
}

const enc = new TextEncoder();

function toHex(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

async function sha256HexBytes(data: Uint8Array): Promise<string> {
  const copy = new Uint8Array(data.byteLength);
  copy.set(data);
  return toHex(await crypto.subtle.digest("SHA-256", copy));
}

async function hmacSha256(key: Uint8Array, message: string): Promise<Uint8Array> {
  const keyCopy = new Uint8Array(key.byteLength);
  keyCopy.set(key);
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    keyCopy,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", cryptoKey, enc.encode(message));
  return new Uint8Array(sig);
}

function encodeRfc3986(str: string): string {
  return encodeURIComponent(str).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

function formatAmzDate(date: Date): { amzDate: string; dateStamp: string } {
  const iso = date.toISOString().replace(/[:-]|\.\d{3}/g, "");
  return {
    amzDate: iso, // YYYYMMDDTHHMMSSZ
    dateStamp: iso.slice(0, 8), // YYYYMMDD
  };
}

/**
 * Pure WebCrypto AWS Signature Version 4 request signer (`AWS4-HMAC-SHA256`).
 */
export async function signAwsV4Request(input: {
  method: "GET" | "PUT" | "HEAD" | "DELETE";
  url: string;
  region: string;
  service?: string;
  accessKeyId: string;
  secretAccessKey: string;
  body?: string | Uint8Array;
  contentType?: string;
  now?: Date;
}): Promise<{ url: string; headers: Record<string, string>; canonicalRequest: string }> {
  const parsed = new URL(input.url);
  const service = input.service ?? "s3";
  const { amzDate, dateStamp } = formatAmzDate(input.now ?? new Date());
  const bodyBytes =
    input.body === undefined
      ? new Uint8Array(0)
      : typeof input.body === "string"
        ? enc.encode(input.body)
        : input.body;
  const payloadHash = await sha256HexBytes(bodyBytes);

  const canonicalUri = parsed.pathname
    .split("/")
    .map((seg) => encodeRfc3986(decodeURIComponent(seg)))
    .join("/");

  const queryPairs: Array<[string, string]> = [];
  parsed.searchParams.forEach((v, k) => {
    queryPairs.push([encodeRfc3986(k), encodeRfc3986(v)]);
  });
  queryPairs.sort((a, b) => (a[0] === b[0] ? (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0) : a[0] < b[0] ? -1 : 1));
  const canonicalQuery = queryPairs.map(([k, v]) => `${k}=${v}`).join("&");

  const headersToSign: Record<string, string> = {
    host: parsed.host,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
  };
  if (input.contentType) {
    headersToSign["content-type"] = input.contentType;
  }

  const sortedHeaderKeys = Object.keys(headersToSign).sort();
  const canonicalHeaders = sortedHeaderKeys.map((k) => `${k}:${headersToSign[k].trim()}\n`).join("");
  const signedHeaders = sortedHeaderKeys.join(";");

  const canonicalRequest = [
    input.method,
    canonicalUri,
    canonicalQuery,
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const scope = `${dateStamp}/${input.region}/${service}/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    scope,
    await sha256HexBytes(enc.encode(canonicalRequest)),
  ].join("\n");

  const kDate = await hmacSha256(enc.encode(`AWS4${input.secretAccessKey}`), dateStamp);
  const kRegion = await hmacSha256(kDate, input.region);
  const kService = await hmacSha256(kRegion, service);
  const kSigning = await hmacSha256(kService, "aws4_request");
  const signature = toHex(await hmacSha256(kSigning, stringToSign));

  const authorization = `AWS4-HMAC-SHA256 Credential=${input.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  return {
    url: parsed.toString(),
    canonicalRequest,
    headers: {
      ...headersToSign,
      Authorization: authorization,
    },
  };
}

export class S3ArchiveSink implements ArchiveSink {
  readonly id: string;
  readonly kind = "s3" as const;
  private readonly endpoint: string;
  private readonly prefix: string;
  private readonly pathStyle: boolean;

  constructor(
    private readonly config: S3ArchiveSinkConfig,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {
    this.id = config.id?.trim() || `s3-${config.bucket}`;
    this.endpoint = config.endpoint.replace(/\/+$/, "");
    this.prefix = (config.prefix ?? "cells").replace(/^\/+|\/+$/g, "");
    this.pathStyle = config.pathStyle !== false;
  }

  private objectUrl(key: string): string {
    const cleanKey = key.replace(/^\/+/, "");
    if (this.pathStyle) {
      return `${this.endpoint}/${encodeURIComponent(this.config.bucket)}/${cleanKey}`;
    }
    const u = new URL(this.endpoint);
    u.hostname = `${this.config.bucket}.${u.hostname}`;
    u.pathname = `/${cleanKey}`;
    return u.toString();
  }

  private base(cellId: string): string {
    const clean = cellId.trim().toLowerCase();
    return this.prefix ? `${this.prefix}/${clean}` : clean;
  }

  private async putText(key: string, body: string, contentType: string): Promise<void> {
    const signed = await signAwsV4Request({
      method: "PUT",
      url: this.objectUrl(key),
      region: this.config.region,
      accessKeyId: this.config.accessKeyId,
      secretAccessKey: this.config.secretAccessKey,
      body,
      contentType,
    });
    const res = await this.fetchImpl(signed.url, {
      method: "PUT",
      headers: signed.headers,
      body,
    });
    if (!res.ok) {
      throw new Error(`S3 PUT ${key} failed (${res.status}): ${await res.text()}`);
    }
  }

  private async getText(key: string): Promise<string | null> {
    const signed = await signAwsV4Request({
      method: "GET",
      url: this.objectUrl(key),
      region: this.config.region,
      accessKeyId: this.config.accessKeyId,
      secretAccessKey: this.config.secretAccessKey,
    });
    const res = await this.fetchImpl(signed.url, {
      method: "GET",
      headers: signed.headers,
    });
    if (res.status === 404) return null;
    if (!res.ok) {
      throw new Error(`S3 GET ${key} failed (${res.status}): ${await res.text()}`);
    }
    return res.text();
  }

  async putSegment(
    cellId: string,
    cid: string,
    ndjson: string,
    manifest: SegmentManifest,
  ): Promise<void> {
    const root = this.base(cellId);
    await Promise.all([
      this.putText(`${root}/segments/${cid}.ndjson`, ndjson, "application/x-ndjson; charset=utf-8"),
      this.putText(
        `${root}/segments/${cid}.manifest.json`,
        JSON.stringify(manifest),
        "application/json; charset=utf-8",
      ),
    ]);
  }

  async getSegment(
    cellId: string,
    cid: string,
  ): Promise<{ ndjson: string; manifest: SegmentManifest } | null> {
    const root = this.base(cellId);
    const [ndjson, manText] = await Promise.all([
      this.getText(`${root}/segments/${cid}.ndjson`),
      this.getText(`${root}/segments/${cid}.manifest.json`),
    ]);
    if (ndjson === null || manText === null) return null;
    return { ndjson, manifest: JSON.parse(manText) as SegmentManifest };
  }

  async putIndex(cellId: string, index: ArchiveIndexManifest): Promise<void> {
    await this.putText(
      `${this.base(cellId)}/index.json`,
      JSON.stringify(index),
      "application/json; charset=utf-8",
    );
  }

  async getIndex(cellId: string): Promise<ArchiveIndexManifest | null> {
    const text = await this.getText(`${this.base(cellId)}/index.json`);
    return text ? (JSON.parse(text) as ArchiveIndexManifest) : null;
  }

  async putShard(cellId: string, segmentCid: string, shard: ErasureShard): Promise<void> {
    await this.putText(
      `${this.base(cellId)}/shards/${segmentCid}/${shard.index}.shard.json`,
      JSON.stringify(shard),
      "application/json; charset=utf-8",
    );
  }

  async getShard(cellId: string, segmentCid: string, index: number): Promise<ErasureShard | null> {
    const text = await this.getText(
      `${this.base(cellId)}/shards/${segmentCid}/${index}.shard.json`,
    );
    if (!text) return null;
    try {
      return JSON.parse(text) as ErasureShard;
    } catch {
      return null;
    }
  }

  async listShards(cellId: string, segmentCid: string, maxShards = 32): Promise<ErasureShard[]> {
    // Scan full slot range in bounded parallel batches so losing shards 0..3 never hides parity shards
    const out: ErasureShard[] = [];
    const limit = Math.max(1, Math.min(256, Math.trunc(maxShards)));
    const batchSize = 8;
    for (let start = 0; start < limit; start += batchSize) {
      const end = Math.min(limit, start + batchSize);
      const batch = await Promise.all(
        Array.from({ length: end - start }, (_, i) => this.getShard(cellId, segmentCid, start + i)),
      );
      for (const shard of batch) {
        if (shard) out.push(shard);
      }
    }
    return out;
  }
}

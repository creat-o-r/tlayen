/**
 * Layer 6 Generic App-Scoped Ephemeral Streams & Binary Blobs Primitives
 * Strictly domain-agnostic: stores erasable app streams (keyed by appId/namespace/streamKey)
 * and binary media/data blobs (keyed by appId/blobKey) with bounded retention and HTTP Range support.
 * Zero domain knowledge — apps own their own schemas, sanitization, and aggregation.
 */

export const APP_STORAGE_LIMITS = {
  MAX_STREAMS_CAP: 200,
  MIN_STREAMS_CAP: 10,
  DEFAULT_MAX_STREAMS: 60,
  MAX_STREAM_BYTES: 512 * 1024,
  MAX_ITEM_BYTES: 192 * 1024,
  MAX_ITEMS_PER_APPEND: 300,
  MAX_ITEMS_PER_NAMESPACE: 15000,
  MAX_BLOB_BYTES: 4 * 1024 * 1024,
  BLOB_CHUNK_BYTES: 512 * 1024,
  MAX_BLOBS_PER_APP: 80,
  MAX_META_BYTES: 16 * 1024,
} as const;

export const APP_STORAGE_OUTSIDE_LENS = {
  ok: false,
  error: "This app's files are outside the active Scope Lens.",
} as const;

export interface AppStreamRecord {
  appId: string;
  namespace: string;
  streamKey: string;
  meta: Record<string, unknown>;
  byteLen: number;
  itemCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AppStreamItemRecord {
  id: number;
  appId: string;
  namespace: string;
  streamKey: string;
  seq: number;
  kind: string;
  payload: unknown;
  byteLen: number;
  createdAt: string;
}

export interface AppBlobRecord {
  appId: string;
  blobKey: string;
  mime: string;
  byteLen: number;
  meta: Record<string, unknown>;
  createdAt: string;
  bytes: Uint8Array;
}

const SEGMENT_RE = /^[a-z0-9][a-z0-9._-]{0,63}$/i;

export function sanitizeStorageSegment(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  return SEGMENT_RE.test(trimmed) ? trimmed : null;
}

export function sanitizeItemKind(raw: unknown): string {
  const cleaned = String(raw ?? "item")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9:._-]/g, "")
    .slice(0, 32);
  return cleaned || "item";
}

// Allow safe binary & media MIME types only — never HTML/SVG/JS to prevent stored XSS
const SAFE_BLOB_MIME_RE =
  /^(?:audio\/(?:webm|ogg|mp4|mpeg|wav|aac|x-m4a)|video\/(?:webm|mp4)|image\/(?:png|jpeg|jpg|webp|gif|avif)|application\/(?:octet-stream|pdf|json))(?:\s*;\s*codecs=[a-z0-9,._-]+)?$/i;

export function sanitizeSafeBlobMime(raw: unknown): string {
  const cleaned = String(raw ?? "")
    .trim()
    .toLowerCase()
    .slice(0, 80);
  if (SAFE_BLOB_MIME_RE.test(cleaned)) return cleaned;
  return "application/octet-stream";
}

export function sanitizeMetaObject(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  try {
    const json = JSON.stringify(raw);
    if (new TextEncoder().encode(json).byteLength > APP_STORAGE_LIMITS.MAX_META_BYTES) {
      return {};
    }
    return JSON.parse(json) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export function parseHttpByteRange(
  rangeHeader: string | null,
  totalLength: number,
): { start: number; end: number } | null {
  if (!rangeHeader || totalLength <= 0) return null;
  const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
  if (!match) return null;
  const startRaw = match[1];
  const endRaw = match[2];
  if (!startRaw && !endRaw) return null;
  let start = 0;
  let end = totalLength - 1;
  if (!startRaw && endRaw) {
    const suffix = Number(endRaw);
    if (!Number.isFinite(suffix) || suffix <= 0) return null;
    start = Math.max(0, totalLength - suffix);
  } else {
    start = Number(startRaw);
    if (!Number.isFinite(start) || start < 0 || start >= totalLength) return null;
    if (endRaw) {
      const parsedEnd = Number(endRaw);
      if (!Number.isFinite(parsedEnd) || parsedEnd < start) return null;
      end = Math.min(totalLength - 1, parsedEnd);
    }
  }
  return { start, end };
}

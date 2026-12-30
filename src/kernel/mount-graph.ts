/**
 * Layer 1/4: First-Class Multi-Cell MountGraph Specification & Symmetric Record URIs
 * Pure Circle-0 types and URI helpers. Zero domain coupling, zero I/O, zero Cloudflare/DOM deps.
 */

import type { EnvelopeKind } from "./envelope";
import type { CellProjection, CompiledCellSchema } from "./ir";
import type { LensAccessScope, MountSliceMode, ScopeLensSpec } from "./lens";

const CELL_SLUG_RE = /^[a-z0-9][a-z0-9_-]{0,47}$/;

export interface CellUri {
  cellId: string;
  origin?: string;
}

export interface ParsedRecordUri {
  cellId: string;
  entityId: string;
  recordId: string;
}

export function normalizeCellSlug(raw: string): string {
  return String(raw ?? "").trim().replace(/^@+/, "").toLowerCase();
}

export function parseCellUri(raw: string): CellUri | null {
  const trimmed = String(raw ?? "").trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("cell://")) {
    const rest = trimmed.slice("cell://".length);
    const slashIdx = rest.indexOf("/");
    if (slashIdx <= 0) return null;
    const origin = rest.slice(0, slashIdx).trim();
    const cellId = normalizeCellSlug(rest.slice(slashIdx + 1));
    if (!origin || !CELL_SLUG_RE.test(cellId)) return null;
    return { cellId, origin };
  }
  const cellId = normalizeCellSlug(trimmed);
  if (!CELL_SLUG_RE.test(cellId)) return null;
  return { cellId };
}

export function formatCellUri(uri: CellUri): string {
  const cellId = normalizeCellSlug(uri.cellId);
  return uri.origin ? `cell://${uri.origin}/@${cellId}` : `@${cellId}`;
}

/**
 * Symmetric canonical Record URI across all mounted Cells: `@cellId::entityId::recordId`.
 * Local and remote Cells use the exact same addressing scheme so views, joins, and embeds
 * never break when a Cell moves from local to remote or federated.
 */
export function formatRecordUri(cellId: string, entityId: string, recordId: string): string {
  const cleanCell = normalizeCellSlug(cellId);
  const cleanEntity = String(entityId ?? "").trim();
  const cleanRecord = String(recordId ?? "").trim();
  return `@${cleanCell}::${cleanEntity}::${cleanRecord}`;
}

export function parseRecordUri(raw: string): ParsedRecordUri | null {
  const trimmed = String(raw ?? "").trim();
  if (!trimmed.startsWith("@")) return null;
  const firstSep = trimmed.indexOf("::");
  if (firstSep <= 1) return null;
  const secondSep = trimmed.indexOf("::", firstSep + 2);
  if (secondSep <= firstSep + 2) return null;
  const cellId = normalizeCellSlug(trimmed.slice(1, firstSep));
  const entityId = trimmed.slice(firstSep + 2, secondSep).trim();
  const recordId = trimmed.slice(secondSep + 2).trim();
  if (!CELL_SLUG_RE.test(cellId) || !entityId || !recordId) return null;
  return { cellId, entityId, recordId };
}

export type MountStatus = "live" | "cached-offline" | "restricted" | "unreachable";

export interface MountSpec {
  /** Local view alias for this mount (e.g. "hub", "host", "guest", "ledger") */
  alias: string;
  /** Target Cell slug or URI */
  cellId: string;
  origin?: string;
  /** Declarative attenuation lens applied to this mount */
  lens?: ScopeLensSpec;
  /** Convenience slice mode shorthand merged into lens */
  mode?: MountSliceMode;
  /** When false (default), an offline/restricted mount degrades gracefully instead of blocking the view */
  required?: boolean;
  /** Opaque reference to a client-held capability grant or token (never a raw secret) */
  credentialRef?: string;
}

export interface MountedCellSnapshot {
  alias: string;
  cellId: string;
  status: MountStatus;
  schema?: CompiledCellSchema;
  projection?: CellProjection;
  effectiveLens?: ScopeLensSpec;
  scopes?: readonly LensAccessScope[];
  allowedIntents?: readonly string[];
  error?: string;
  cachedAt?: string;
}

export interface CrossCellJoinSpec {
  id: string;
  leftMount: string;
  leftEntityId: string;
  /** Field in left record's `data` (or `"id"` / `"_uri"`) */
  leftField: string;
  rightMount: string;
  rightEntityId: string;
  /** Field in right record's `data` (or `"id"` / `"_uri"`) */
  rightField: string;
  /** Attached join key inside `record._joined[asField]` */
  asField: string;
  cardinality?: "one" | "many";
}

export type RollupOp = "count" | "sum" | "avg" | "min" | "max";

export interface CrossCellRollupSpec {
  id: string;
  /** Optional subset of mount aliases; omit to aggregate across all available mounts */
  sourceMounts?: readonly string[];
  /** Aggregate over entity records of this entityId */
  entityId?: string;
  /** Or aggregate over register rows of this registerId */
  registerId?: string;
  /** Numeric field name in `record.data` or `row.values` (optional for `count`) */
  field?: string;
  op: RollupOp;
  /** Optional grouping field name in `record.data` or `row.values` */
  groupBy?: string;
}

export interface WriteRouteSpec {
  id: string;
  actionLabel: string;
  /** Mount alias that owns the target intent */
  targetMount: string;
  /** Intent ID to dispatch when caller holds direct write scope on targetMount */
  intentId: string;
  /** Signed Envelope kind to use when caller lacks direct write scope on targetMount */
  envelopeKind?: EnvelopeKind;
  /** Optional second mount alias to receive a local receipt/copy */
  receiptMount?: string;
  receiptIntentId?: string;
}

export interface ExperienceViewSpec {
  id: string;
  title: string;
  description?: string;
  mounts: readonly MountSpec[];
  joins?: readonly CrossCellJoinSpec[];
  rollups?: readonly CrossCellRollupSpec[];
  writeRoutes?: readonly WriteRouteSpec[];
  /** Optional post-composition lens applied uniformly across the composed view */
  compositeLens?: ScopeLensSpec;
}

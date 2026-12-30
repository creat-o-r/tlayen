/**
 * Layer 4 Pure Circle-0 Module: Disposable `ProjectionIndexer` Port & Extractors
 *
 * Keeps derived search/index engines strictly downstream of the immutable Fact Log:
 *   - Drop all index tables/files at any time and `rebuild()` deterministically from `events`.
 *   - Works identically for SQLite FTS5, DuckDB/Parquet, Vector/Graph, and Browser OPFS.
 *   - Includes pure `buildJsonLdExport()` deriving JSON-LD `@context` from traits/schema.
 *
 * Zero SQL, HTTP, cloud, DOM, or app-specific dependencies.
 */

import type { CellProjection, CompiledCellSchema, EntityRecord } from "./ir";

export interface IndexedEntityDocument {
  cellId: string;
  entityId: string;
  recordId: string;
  title: string;
  searchText: string;
  updatedSeq: number;
  updatedAt: string;
  dataJson: string;
}

export interface IndexSearchHit {
  cellId: string;
  entityId: string;
  recordId: string;
  title: string;
  snippet: string;
  score: number;
  updatedSeq: number;
  updatedAt: string;
}

export interface ProjectionIndexer {
  readonly name: string;
  reset(cellId: string): Promise<void> | void;
  upsertDocuments(cellId: string, docs: readonly IndexedEntityDocument[]): Promise<void> | void;
  rebuild(
    cellId: string,
    projection: CellProjection,
    schema: CompiledCellSchema,
  ): Promise<{ indexedCount: number }> | { indexedCount: number };
  search(
    cellId: string,
    query: string,
    opts?: { entityId?: string; limit?: number },
  ): Promise<IndexSearchHit[]> | IndexSearchHit[];
}

function collectSearchableStrings(value: unknown, out: string[], depth = 0): void {
  if (depth > 4 || value === null || value === undefined) return;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed && !trimmed.startsWith("enc:v1:") && !trimmed.startsWith("shred:v1:")) {
      out.push(trimmed);
    }
    return;
  }
  if (typeof value === "number" || typeof value === "boolean") {
    out.push(String(value));
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectSearchableStrings(item, out, depth + 1);
    return;
  }
  if (typeof value === "object") {
    for (const v of Object.values(value as Record<string, unknown>)) {
      collectSearchableStrings(v, out, depth + 1);
    }
  }
}

export function extractEntityDocument(
  cellId: string,
  entityId: string,
  record: EntityRecord,
  schema: CompiledCellSchema,
  updatedSeq = 0,
): IndexedEntityDocument {
  const def = schema.entities[entityId];
  const data = record.data ?? {};
  const titleKey = def?.titleField ?? "title";
  const rawTitle = data[titleKey] ?? data.title ?? data.headline ?? data.subject ?? data.alias ?? record.id;
  const title = String(rawTitle ?? record.id).trim().slice(0, 240) || record.id;

  const tokens: string[] = [entityId, record.id, title];
  collectSearchableStrings(data, tokens);
  const searchText = tokens.join(" ").slice(0, 8192);

  return {
    cellId,
    entityId,
    recordId: record.id,
    title,
    searchText,
    updatedSeq,
    updatedAt: record.updatedAt ?? "",
    dataJson: JSON.stringify(data),
  };
}

export function extractIndexDocuments(
  cellId: string,
  projection: CellProjection,
  schema: CompiledCellSchema,
  updatedSeq = 0,
): IndexedEntityDocument[] {
  const docs: IndexedEntityDocument[] = [];
  for (const [entityId, records] of Object.entries(projection.entities ?? {})) {
    for (const record of Object.values(records ?? {})) {
      docs.push(extractEntityDocument(cellId, entityId, record, schema, updatedSeq));
    }
  }
  docs.sort((a, b) => a.entityId.localeCompare(b.entityId) || a.recordId.localeCompare(b.recordId));
  return docs;
}

export function buildJsonLdExport(
  cellId: string,
  projection: CellProjection,
  schema: CompiledCellSchema,
  baseUrl = "",
): Record<string, unknown> {
  const cleanBase = baseUrl.replace(/\/+$/, "");
  const context: Record<string, unknown> = {
    sc: "https://sovereign-cell.org/vocab/v1#",
    id: "@id",
    type: "@type",
  };
  const graph: Array<Record<string, unknown>> = [];

  for (const [entityId, def] of Object.entries(schema.entities ?? {})) {
    context[entityId] = `sc:${entityId}`;
    const bucket = projection.entities?.[entityId] ?? {};
    for (const rec of Object.values(bucket)) {
      const nodeId = cleanBase
        ? `${cleanBase}/s/${encodeURIComponent(cellId)}#${encodeURIComponent(entityId)}:${encodeURIComponent(rec.id)}`
        : `@${cellId}::${entityId}::${rec.id}`;
      graph.push({
        id: nodeId,
        type: entityId,
        "sc:traits": def.traits ?? [],
        "sc:updatedAt": rec.updatedAt,
        ...rec.data,
      });
    }
  }

  return {
    "@context": context,
    "@graph": graph,
  };
}

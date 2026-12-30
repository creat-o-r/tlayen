/**
 * Layer 6 Disposable SQLite Projection & FTS5 Indexer
 *
 * Uses the shared 1-method `SqlExecutor` port so it runs identically on
 * Cloudflare Durable Object SQLite, Node 22 `node:sqlite`, Bun `bun:sqlite`,
 * and Deno 2. Safe to drop and `rebuild()` from the immutable Fact Log at any time.
 *
 * Creates Milestone 5 disposable tables:
 *   - `cell_idx_entities`
 *   - `cell_idx_fts` (FTS5 when compiled into the host SQLite; graceful fallback otherwise)
 */

import {
  extractIndexDocuments,
  type IndexSearchHit,
  type IndexedEntityDocument,
  type ProjectionIndexer,
} from "../kernel/indexer";
import type { CellProjection, CompiledCellSchema } from "../kernel/ir";
import type { SqlExecutor } from "./sqlite-store";

export class SqliteProjectionIndexer implements ProjectionIndexer {
  readonly name = "sqlite-fts5";
  private ftsAvailable: boolean | null = null;

  constructor(private readonly sql: SqlExecutor) {}

  ensureSchema(): void {
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS cell_idx_entities (
        cell_id TEXT NOT NULL,
        entity_id TEXT NOT NULL,
        record_id TEXT NOT NULL,
        title TEXT NOT NULL,
        search_text TEXT NOT NULL,
        updated_seq INTEGER NOT NULL,
        updated_at TEXT NOT NULL,
        data_json TEXT NOT NULL,
        PRIMARY KEY (cell_id, entity_id, record_id)
      );
      CREATE INDEX IF NOT EXISTS idx_cell_idx_entities_cell_entity
        ON cell_idx_entities (cell_id, entity_id);
    `);

    if (this.ftsAvailable === null) {
      try {
        this.sql.exec(`
          CREATE VIRTUAL TABLE IF NOT EXISTS cell_idx_fts
          USING fts5(cell_id UNINDEXED, entity_id UNINDEXED, record_id UNINDEXED, title, search_text);
        `);
        this.ftsAvailable = true;
      } catch {
        this.ftsAvailable = false;
      }
    }
  }

  hasFts5(): boolean {
    this.ensureSchema();
    return this.ftsAvailable === true;
  }

  reset(cellId: string): void {
    this.ensureSchema();
    this.sql.exec("DELETE FROM cell_idx_entities WHERE cell_id = ?", cellId);
    if (this.ftsAvailable) {
      this.sql.exec("DELETE FROM cell_idx_fts WHERE cell_id = ?", cellId);
    }
  }

  upsertDocuments(cellId: string, docs: readonly IndexedEntityDocument[]): void {
    this.ensureSchema();
    for (const doc of docs) {
      this.sql.exec(
        `INSERT OR REPLACE INTO cell_idx_entities
          (cell_id, entity_id, record_id, title, search_text, updated_seq, updated_at, data_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        cellId,
        doc.entityId,
        doc.recordId,
        doc.title,
        doc.searchText,
        doc.updatedSeq,
        doc.updatedAt,
        doc.dataJson,
      );
      if (this.ftsAvailable) {
        this.sql.exec(
          "DELETE FROM cell_idx_fts WHERE cell_id = ? AND entity_id = ? AND record_id = ?",
          cellId,
          doc.entityId,
          doc.recordId,
        );
        this.sql.exec(
          `INSERT INTO cell_idx_fts (cell_id, entity_id, record_id, title, search_text)
           VALUES (?, ?, ?, ?, ?)`,
          cellId,
          doc.entityId,
          doc.recordId,
          doc.title,
          doc.searchText,
        );
      }
    }
  }

  rebuild(
    cellId: string,
    projection: CellProjection,
    schema: CompiledCellSchema,
  ): { indexedCount: number } {
    this.reset(cellId);
    const docs = extractIndexDocuments(cellId, projection, schema);
    this.upsertDocuments(cellId, docs);
    return { indexedCount: docs.length };
  }

  search(
    cellId: string,
    query: string,
    opts: { entityId?: string; limit?: number } = {},
  ): IndexSearchHit[] {
    this.ensureSchema();
    const cleaned = String(query ?? "").trim();
    const limit = Math.max(1, Math.min(200, Math.floor(opts.limit ?? 25)));
    if (!cleaned) return [];

    if (this.ftsAvailable) {
      const ftsQuery = cleaned
        .replace(/["'()*:^~]/g, " ")
        .split(/\s+/)
        .filter(Boolean)
        .map((tok) => `"${tok}"*`)
        .join(" ");
      if (!ftsQuery) return [];
      const rows = opts.entityId
        ? this.sql.exec(
            `SELECT e.cell_id, e.entity_id, e.record_id, e.title, e.search_text, e.updated_seq, e.updated_at, bm25(cell_idx_fts) AS rank
             FROM cell_idx_fts
             JOIN cell_idx_entities e
               ON e.cell_id = cell_idx_fts.cell_id
              AND e.entity_id = cell_idx_fts.entity_id
              AND e.record_id = cell_idx_fts.record_id
             WHERE cell_idx_fts.cell_id = ? AND cell_idx_fts.entity_id = ? AND cell_idx_fts MATCH ?
             ORDER BY rank ASC
             LIMIT ?`,
            cellId,
            opts.entityId,
            ftsQuery,
            limit,
          )
        : this.sql.exec(
            `SELECT e.cell_id, e.entity_id, e.record_id, e.title, e.search_text, e.updated_seq, e.updated_at, bm25(cell_idx_fts) AS rank
             FROM cell_idx_fts
             JOIN cell_idx_entities e
               ON e.cell_id = cell_idx_fts.cell_id
              AND e.entity_id = cell_idx_fts.entity_id
              AND e.record_id = cell_idx_fts.record_id
             WHERE cell_idx_fts.cell_id = ? AND cell_idx_fts MATCH ?
             ORDER BY rank ASC
             LIMIT ?`,
            cellId,
            ftsQuery,
            limit,
          );
      return rows.toArray().map((r) => ({
        cellId: String(r.cell_id),
        entityId: String(r.entity_id),
        recordId: String(r.record_id),
        title: String(r.title),
        snippet: String(r.search_text ?? "").slice(0, 200),
        score: Number(r.rank ?? 0),
        updatedSeq: Number(r.updated_seq ?? 0),
        updatedAt: String(r.updated_at ?? ""),
      }));
    }

    const pattern = `%${cleaned.toLowerCase()}%`;
    const rows = opts.entityId
      ? this.sql.exec(
          `SELECT cell_id, entity_id, record_id, title, search_text, updated_seq, updated_at
           FROM cell_idx_entities
           WHERE cell_id = ? AND entity_id = ? AND lower(search_text) LIKE ?
           ORDER BY updated_seq DESC
           LIMIT ?`,
          cellId,
          opts.entityId,
          pattern,
          limit,
        )
      : this.sql.exec(
          `SELECT cell_id, entity_id, record_id, title, search_text, updated_seq, updated_at
           FROM cell_idx_entities
           WHERE cell_id = ? AND lower(search_text) LIKE ?
           ORDER BY updated_seq DESC
           LIMIT ?`,
          cellId,
          pattern,
          limit,
        );
    return rows.toArray().map((r) => ({
      cellId: String(r.cell_id),
      entityId: String(r.entity_id),
      recordId: String(r.record_id),
      title: String(r.title),
      snippet: String(r.search_text ?? "").slice(0, 200),
      score: 0,
      updatedSeq: Number(r.updated_seq ?? 0),
      updatedAt: String(r.updated_at ?? ""),
    }));
  }
}

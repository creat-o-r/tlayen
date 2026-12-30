import { describe, expect, it } from "vitest";
import { createCellEngine } from "../src/apps";
import { MemoryFactLogStore } from "../src/kernel/storage";
import { buildJsonLdExport, extractIndexDocuments } from "../src/kernel/indexer";
import { SqliteProjectionIndexer } from "../src/runtime/sqlite-indexer";
import { buildCellEventsPage, formatCdcStreamResponse } from "../src/runtime/cell-coordinator";
import type { Principal } from "../src/kernel/identity";
import type { SqlExecutor } from "../src/runtime/sqlite-store";

const ACTOR: Principal = { id: "did:p256:owner", alias: "@owner", role: "owner" };

async function loadNodeSqlite(): Promise<SqlExecutor & { close: () => void }> {
  const sqliteMod = "node:sqlite";
  const mod = (await import(/* @vite-ignore */ sqliteMod)) as {
    DatabaseSync: new (path: string) => {
      exec: (sql: string) => void;
      prepare: (sql: string) => {
        run: (...params: unknown[]) => unknown;
        all: (...params: unknown[]) => Array<Record<string, unknown>>;
      };
      close: () => void;
    };
  };
  const db = new mod.DatabaseSync(":memory:");
  return {
    exec<T = Record<string, unknown>>(sql: string, ...bindings: unknown[]) {
      if (bindings.length === 0) {
        db.exec(sql);
        return { toArray: () => [] as T[] };
      }
      const stmt = db.prepare(sql);
      const isRead = /^\s*SELECT\b/i.test(sql);
      if (isRead) {
        const rows = stmt.all(...bindings) as unknown as T[];
        return { toArray: () => rows };
      }
      stmt.run(...bindings);
      return { toArray: () => [] as T[] };
    },
    close: () => db.close(),
  };
}

describe("Milestone 5 Foundation: ProjectionIndexer, FTS5, JSON-LD & Cursor CDC", () => {
  it("extracts index documents, rebuilds SQLite FTS5/LIKE index from scratch, and emits JSON-LD", async () => {
    const store = new MemoryFactLogStore();
    const engine = createCellEngine("idx-cell", store);
    await engine.dispatchIntent({ intentId: "kernel.installApp", payload: { appId: "collab" }, actor: ACTOR });
    await engine.dispatchIntent({
      intentId: "collab.createNote",
      payload: { alias: "@roadmap", tag: "guide", content: "Decentralized Roadmap: content-addressed apps and FTS5." },
      actor: ACTOR,
    });
    const projection = engine.computeProjection();
    const docs = extractIndexDocuments("idx-cell", projection, engine.schema);
    expect(docs.length).toBe(1);
    expect(docs[0].searchText).toContain("content-addressed");

    const sql = await loadNodeSqlite();
    try {
      const indexer = new SqliteProjectionIndexer(sql);
      const rebuilt = indexer.rebuild("idx-cell", projection, engine.schema);
      expect(rebuilt.indexedCount).toBe(1);

      const hits = indexer.search("idx-cell", "decentralized");
      expect(hits.length).toBe(1);
      expect(hits[0].entityId).toBe("collab.note");

      // Dropping/resetting and rebuilding produces exact parity
      indexer.reset("idx-cell");
      expect(indexer.search("idx-cell", "decentralized")).toEqual([]);
      expect(indexer.rebuild("idx-cell", projection, engine.schema).indexedCount).toBe(1);
      expect(indexer.search("idx-cell", "FTS5").length).toBe(1);
    } finally {
      sql.close();
    }

    const jsonLd = buildJsonLdExport("idx-cell", projection, engine.schema, "https://node.example.org");
    expect((jsonLd["@context"] as Record<string, unknown>)["collab.note"]).toBe("sc:collab.note");
    expect((jsonLd["@graph"] as Array<Record<string, unknown>>).length).toBe(1);
  });

  it("formats cursor-resumable CDC stream responses as SSE and NDJSON with headers", async () => {
    const store = new MemoryFactLogStore();
    const engine = createCellEngine("cdc-cell", store);
    await engine.dispatchIntent({ intentId: "kernel.installApp", payload: { appId: "collab" }, actor: ACTOR });
    await engine.dispatchIntent({
      intentId: "collab.createNote",
      payload: { alias: "@first", title: "First Note", tag: "guide", content: "one" },
      actor: ACTOR,
    });

    const page = buildCellEventsPage({
      cellId: "cdc-cell",
      engine,
      store,
      opts: { afterSeq: 0, limit: 1 },
    });
    expect(page.hasMore).toBe(true);
    expect(page.nextAfterSeq).toBe(1);

    const sseRes = formatCdcStreamResponse(page, { format: "sse" });
    expect(sseRes.headers.get("Content-Type")).toContain("text/event-stream");
    expect(sseRes.headers.get("X-SC-Has-More")).toBe("1");
    expect(sseRes.headers.get("X-SC-Next-After-Seq")).toBe("1");
    const sseBody = await sseRes.text();
    expect(sseBody).toContain("event: cell.event");
    expect(sseBody).toContain("event: cell.cursor");

    const ndjsonRes = formatCdcStreamResponse(page, { format: "ndjson" });
    expect(ndjsonRes.headers.get("Content-Type")).toContain("application/x-ndjson");
    const lines = (await ndjsonRes.text()).trim().split("\n").map((l) => JSON.parse(l) as Record<string, unknown>);
    expect(lines.length).toBe(2);
    expect(lines[1].type).toBe("cursor");
    expect(lines[1].hasMore).toBe(true);
  });
});

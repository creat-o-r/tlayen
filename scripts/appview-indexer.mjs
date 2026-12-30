#!/usr/bin/env node
/**
 * Reference Disposable Network `AppView` Firehose Aggregator (Milestone 5)
 *
 * Subscribes to 1..N Sovereign Cells via cursor-resumable NDJSON CDC streams:
 *   GET <origin>/api/cells/<cellId>/events/stream?format=ndjson&afterSeq=<cursor>
 *
 * Persists a disposable, rebuildable local SQLite index (`appview_cursors`,
 * `appview_events`, `appview_fts` FTS5 w/ LIKE fallback) — zero vendor lock-in.
 *
 * Usage:
 *   node scripts/appview-indexer.mjs --target https://host.example/api/cells/demo --db ./appview.sqlite
 *   node scripts/appview-indexer.mjs --db ./appview.sqlite --query "roadmap"
 */

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { DatabaseSync } from "node:sqlite";

export function openAppViewDb(dbPath = ":memory:") {
  if (dbPath !== ":memory:") {
    fs.mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec(`
    CREATE TABLE IF NOT EXISTS appview_cursors (
      source_key TEXT PRIMARY KEY,
      after_seq INTEGER NOT NULL DEFAULT 0,
      head_hash TEXT,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS appview_events (
      source_key TEXT NOT NULL,
      cell_id TEXT NOT NULL,
      seq INTEGER NOT NULL,
      event_id TEXT NOT NULL,
      intent_id TEXT NOT NULL,
      app_id TEXT NOT NULL,
      actor_alias TEXT NOT NULL,
      effective_date TEXT NOT NULL,
      hash TEXT NOT NULL,
      search_text TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      PRIMARY KEY (source_key, seq)
    );
  `);
  let hasFts5 = false;
  try {
    db.exec(`
      CREATE VIRTUAL TABLE IF NOT EXISTS appview_fts
      USING fts5(source_key UNINDEXED, cell_id UNINDEXED, seq UNINDEXED, intent_id, search_text);
    `);
    hasFts5 = true;
  } catch {
    hasFts5 = false;
  }
  return { db, hasFts5 };
}

export function ingestCdcNdjsonBatch(handle, sourceKey, ndjsonText) {
  const { db, hasFts5 } = handle;
  const lines = String(ndjsonText || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  let ingested = 0;
  let nextAfterSeq = null;
  let headHash = null;
  let hasMore = false;
  let cellId = sourceKey;

  const insertEvent = db.prepare(`
    INSERT OR IGNORE INTO appview_events
      (source_key, cell_id, seq, event_id, intent_id, app_id, actor_alias, effective_date, hash, search_text, payload_json)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertFts = hasFts5
    ? db.prepare(`INSERT INTO appview_fts (source_key, cell_id, seq, intent_id, search_text) VALUES (?, ?, ?, ?, ?)`)
    : null;

  for (const line of lines) {
    let parsed;
    try {
      parsed = JSON.parse(line);
    } catch {
      continue;
    }
    if (parsed?.type === "cursor") {
      if (parsed.cellId) cellId = String(parsed.cellId);
      if (typeof parsed.nextAfterSeq === "number") nextAfterSeq = parsed.nextAfterSeq;
      if (typeof parsed.headHash === "string") headHash = parsed.headHash;
      hasMore = Boolean(parsed.hasMore);
      continue;
    }
    if (typeof parsed?.seq !== "number" || !parsed?.id) continue;
    cellId = String(parsed.cellId || cellId);
    const payloadJson = JSON.stringify(parsed.payload ?? {});
    const searchText = `${parsed.intentId || ""} ${parsed.actorAlias || ""} ${payloadJson}`.slice(0, 8192);
    const info = insertEvent.run(
      sourceKey,
      cellId,
      parsed.seq,
      String(parsed.id),
      String(parsed.intentId || ""),
      String(parsed.appId || ""),
      String(parsed.actorAlias || ""),
      String(parsed.effectiveDate || ""),
      String(parsed.hash || ""),
      searchText,
      payloadJson,
    );
    if (info.changes > 0) {
      ingested += 1;
      if (insertFts) {
        insertFts.run(sourceKey, cellId, parsed.seq, String(parsed.intentId || ""), searchText);
      }
    }
    if (nextAfterSeq === null || parsed.seq > nextAfterSeq) nextAfterSeq = parsed.seq;
    if (parsed.hash) headHash = String(parsed.hash);
  }

  if (nextAfterSeq !== null) {
    db.prepare(`
      INSERT OR REPLACE INTO appview_cursors (source_key, after_seq, head_hash, updated_at)
      VALUES (?, ?, ?, ?)
    `).run(sourceKey, nextAfterSeq, headHash, new Date().toISOString());
  }

  return { ingested, nextAfterSeq, headHash, hasMore };
}

export function searchAppView(handle, query, limit = 25) {
  const { db, hasFts5 } = handle;
  const cleaned = String(query || "").trim();
  if (!cleaned) return [];
  const cap = Math.max(1, Math.min(200, Math.floor(limit)));
  if (hasFts5) {
    const fts = cleaned
      .replace(/["'()*:^~]/g, " ")
      .split(/\s+/)
      .filter(Boolean)
      .map((tok) => `"${tok}"*`)
      .join(" ");
    if (!fts) return [];
    return db
      .prepare(
        `SELECT e.source_key, e.cell_id, e.seq, e.intent_id, e.actor_alias, e.effective_date, e.hash
         FROM appview_fts
         JOIN appview_events e
           ON e.source_key = appview_fts.source_key AND e.seq = appview_fts.seq
         WHERE appview_fts MATCH ?
         LIMIT ?`,
      )
      .all(fts, cap);
  }
  return db
    .prepare(
      `SELECT source_key, cell_id, seq, intent_id, actor_alias, effective_date, hash
       FROM appview_events
       WHERE lower(search_text) LIKE ?
       ORDER BY seq DESC
       LIMIT ?`,
    )
    .all(`%${cleaned.toLowerCase()}%`, cap);
}

async function syncTarget(handle, targetBaseUrl, token, maxPages = 50) {
  const clean = targetBaseUrl.replace(/\/+$/, "");
  const row = handle.db
    .prepare("SELECT after_seq FROM appview_cursors WHERE source_key = ?")
    .get(clean);
  let cursor = Number(row?.after_seq || 0);
  let totalIngested = 0;
  const headers = token ? { Authorization: `Bearer ${token}` } : {};

  for (let i = 0; i < maxPages; i += 1) {
    const res = await fetch(`${clean}/events/stream?format=ndjson&afterSeq=${cursor}&limit=500`, {
      headers,
    });
    if (!res.ok) throw new Error(`CDC stream ${clean} failed with HTTP ${res.status}.`);
    const body = await res.text();
    const out = ingestCdcNdjsonBatch(handle, clean, body);
    totalIngested += out.ingested;
    if (!out.hasMore || out.nextAfterSeq === null || out.nextAfterSeq <= cursor) break;
    cursor = out.nextAfterSeq;
  }
  return { sourceKey: clean, totalIngested, cursor };
}

async function cli() {
  const args = process.argv.slice(2);
  const getFlag = (name) => {
    const idx = args.indexOf(name);
    return idx >= 0 ? args[idx + 1] : null;
  };
  const dbPath = getFlag("--db") || "./appview.sqlite";
  const target = getFlag("--target");
  const token = getFlag("--token") || process.env.SC_TOKEN || "";
  const query = getFlag("--query");
  const handle = openAppViewDb(dbPath);
  try {
    if (target) {
      const result = await syncTarget(handle, target, token);
      console.log(JSON.stringify({ ok: true, mode: "sync", ...result, fts5: handle.hasFts5 }));
    }
    if (query) {
      const hits = searchAppView(handle, query);
      console.log(JSON.stringify({ ok: true, mode: "search", count: hits.length, hits }));
    }
  } finally {
    handle.db.close();
  }
}

const isDirect = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);
if (isDirect) {
  cli().catch((err) => {
    console.error("AppView indexer failed:", err);
    process.exit(1);
  });
}

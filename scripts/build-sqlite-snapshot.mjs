#!/usr/bin/env node
/**
 * Downloadable Read-Only SQLite Snapshot Builder (Milestone 5)
 *
 * Converts any Sovereign Cell JSON export bundle into a portable, self-contained,
 * FTS5-indexed SQLite snapshot file suitable for offline archival, DuckDB/SQLite CLI
 * inspection, IPFS/S3 distribution, or zero-backend reuse.
 *
 * Usage:
 *   node scripts/build-sqlite-snapshot.mjs --input bundle.json --output snapshot.sqlite
 */

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { DatabaseSync } from "node:sqlite";

export function buildSqliteSnapshot(bundle, outPath = ":memory:") {
  if (!bundle || typeof bundle !== "object" || !Array.isArray(bundle.events)) {
    throw new Error("Expected a Sovereign Cell export bundle object with an events array.");
  }
  if (outPath !== ":memory:") {
    fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
    if (fs.existsSync(outPath)) fs.unlinkSync(outPath);
  }

  const db = new DatabaseSync(outPath);
  db.exec(`
    PRAGMA journal_mode = DELETE;
    CREATE TABLE snapshot_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE TABLE events (
      seq INTEGER PRIMARY KEY,
      id TEXT NOT NULL,
      cell_id TEXT NOT NULL,
      intent_id TEXT NOT NULL,
      app_id TEXT NOT NULL,
      schema_version INTEGER NOT NULL,
      effective_date TEXT NOT NULL,
      created_at TEXT NOT NULL,
      actor_id TEXT NOT NULL,
      actor_alias TEXT NOT NULL,
      payload_digest TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      parents_json TEXT NOT NULL,
      prev_hash TEXT NOT NULL,
      hash TEXT NOT NULL
    );
  `);

  let hasFts5 = false;
  try {
    db.exec(`
      CREATE VIRTUAL TABLE snapshot_fts
      USING fts5(seq UNINDEXED, intent_id, actor_alias, payload_json);
    `);
    hasFts5 = true;
  } catch {
    hasFts5 = false;
  }

  const insertEvent = db.prepare(`
    INSERT INTO events (
      seq, id, cell_id, intent_id, app_id, schema_version,
      effective_date, created_at, actor_id, actor_alias,
      payload_digest, payload_json, parents_json, prev_hash, hash
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertFts = hasFts5
    ? db.prepare(`INSERT INTO snapshot_fts (seq, intent_id, actor_alias, payload_json) VALUES (?, ?, ?, ?)`)
    : null;

  for (const ev of bundle.events) {
    const payloadJson = JSON.stringify(ev.payload ?? {});
    const parentsJson = JSON.stringify(
      Array.isArray(ev.parents) && ev.parents.length > 0 ? ev.parents : [ev.prevHash || "GENESIS"],
    );
    insertEvent.run(
      Number(ev.seq),
      String(ev.id),
      String(ev.cellId || bundle.cellId || ""),
      String(ev.intentId || ""),
      String(ev.appId || ""),
      Number(ev.schemaVersion ?? 1),
      String(ev.effectiveDate || ""),
      String(ev.createdAt || ""),
      String(ev.actorId || ""),
      String(ev.actorAlias || ""),
      String(ev.payloadDigest || ""),
      payloadJson,
      parentsJson,
      String(ev.prevHash || "GENESIS"),
      String(ev.hash || ""),
    );
    if (insertFts) {
      insertFts.run(Number(ev.seq), String(ev.intentId || ""), String(ev.actorAlias || ""), payloadJson);
    }
  }

  const last = bundle.events[bundle.events.length - 1];
  const insertMeta = db.prepare("INSERT OR REPLACE INTO snapshot_meta (key, value) VALUES (?, ?)");
  insertMeta.run("format", "sovereign-cell-sqlite-snapshot/v1");
  insertMeta.run("cellId", String(bundle.cellId || ""));
  insertMeta.run("eventCount", String(bundle.events.length));
  insertMeta.run("headHash", String(last?.hash || "GENESIS"));
  insertMeta.run("hasFts5", hasFts5 ? "1" : "0");
  insertMeta.run("generatedAt", new Date().toISOString());

  if (outPath !== ":memory:") {
    db.exec("PRAGMA query_only = ON; VACUUM;");
    db.close();
    return { outPath: path.resolve(outPath), eventCount: bundle.events.length, headHash: last?.hash || "GENESIS", hasFts5 };
  }
  return { db, eventCount: bundle.events.length, headHash: last?.hash || "GENESIS", hasFts5 };
}

function cli() {
  const args = process.argv.slice(2);
  const getFlag = (name) => {
    const idx = args.indexOf(name);
    return idx >= 0 ? args[idx + 1] : null;
  };
  const inputPath = getFlag("--input");
  const outPath = getFlag("--output") || "./snapshot.sqlite";
  if (!inputPath) {
    console.error("Usage: node scripts/build-sqlite-snapshot.mjs --input <bundle.json> [--output <snapshot.sqlite>]");
    process.exit(2);
  }
  const bundle = JSON.parse(fs.readFileSync(inputPath, "utf8"));
  const result = buildSqliteSnapshot(bundle, outPath);
  console.log(JSON.stringify({ ok: true, ...result }));
}

const isDirect = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);
if (isDirect) {
  try {
    cli();
  } catch (err) {
    console.error("Snapshot build failed:", err);
    process.exit(1);
  }
}

#!/usr/bin/env node
/**
 * Zero-Cloud Sovereign Cell Recovery CLI (`npm run archive:recover`)
 *
 * Restores a complete, cryptographically verified `sovereign-cell-bundle/v1` from one or more
 * cold archive directories (NAS / USB / S3-downloaded mirror) with zero cloud dependency.
 * If full segment files are damaged or deleted, transparently reconstructs exact segment bytes
 * from any k surviving Reed-Solomon parity shards and verifies every SHA-256 hash, Merkle DAG
 * parent link, payloadDigest, and ECDSA signature before emitting the recovered bundle.
 *
 * Optionally pushes the recovered bundle directly into any live Cloudflare, Node, or Bun host
 * via `POST /api/cells/:cellId/import`.
 *
 * Usage:
 *   node scripts/recover-cell.mjs --dir ./cold-archive [--dir ./mirror2] --cell <cellId> [--out recovered.json]
 *   node scripts/recover-cell.mjs --dir ./cold-archive --cell <cellId> --import-url http://127.0.0.1:8788/api/cells/restored/import [--token <adminSecret>]
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { FsArchiveSink } from "./fs-archive-sink.mjs";
import { loadArchiveKernel } from "./load-archive-kernel.mjs";

export async function recoverBundleFromArchiveDirs({
  archiveDirs,
  cellId,
  importUrl = null,
  token = null,
  outFile = null,
}) {
  const dirs = Array.isArray(archiveDirs) ? archiveDirs : [archiveDirs];
  if (dirs.length === 0) {
    throw new Error("At least one archive directory is required.");
  }
  const cleanCellId = String(cellId ?? "").trim().toLowerCase();
  if (!cleanCellId) {
    throw new Error("--cell <cellId> is required.");
  }

  const kernel = await loadArchiveKernel();
  const sinks = dirs.map((dir, i) => new FsArchiveSink(path.resolve(dir), `fs-${i + 1}`));
  const restored = await kernel.restoreEventsFromArchive({
    cellId: cleanCellId,
    sinks,
  });

  // Rebuild and cryptographically verify the recovered Fact Log in a clean shadow engine
  const shadowStore = new kernel.MemoryFactLogStore();
  const shadowEngine = kernel.createCellEngine(cleanCellId, shadowStore);
  const candidateBundle = {
    format: "sovereign-cell-bundle/v1",
    exportedAt: new Date().toISOString(),
    cellId: cleanCellId,
    apps: [],
    installedApps: [],
    headHash: restored.events[restored.events.length - 1]?.hash ?? "GENESIS",
    chainValid: false,
    eventCount: restored.events.length,
    events: restored.events,
  };
  const verifiedImport = await shadowEngine.importBundle(candidateBundle);
  if (!verifiedImport.ok) {
    throw new Error(
      `Recovered events failed full cryptographic verification: ${verifiedImport.error ?? "unknown error"}`,
    );
  }

  const bundle = await shadowEngine.exportBundle();
  if (!bundle.chainValid) {
    throw new Error("Recovered Cell bundle failed final chain verification.");
  }

  if (outFile) {
    const absOut = path.resolve(outFile);
    fs.mkdirSync(path.dirname(absOut), { recursive: true });
    fs.writeFileSync(absOut, JSON.stringify(bundle, null, 2), "utf8");
  }

  let importResponse = null;
  if (importUrl) {
    const headers = { "Content-Type": "application/json" };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(importUrl, {
      method: "POST",
      headers,
      body: JSON.stringify(bundle),
    });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = { raw: text };
    }
    if (!res.ok) {
      throw new Error(`Remote import to ${importUrl} failed (HTTP ${res.status}): ${text}`);
    }
    importResponse = json;
  }

  return {
    cellId: cleanCellId,
    recoveredSegments: restored.recoveredSegments,
    reconstructedViaErasure: restored.reconstructedViaErasure,
    eventCount: bundle.eventCount,
    headHash: bundle.headHash,
    chainValid: bundle.chainValid,
    outFile: outFile ? path.resolve(outFile) : null,
    importResponse,
    bundle,
  };
}

export async function recoverBundleFromArchiveDir({
  archiveDir,
  cellId,
  importUrl = null,
  token = null,
  outFile = null,
}) {
  return recoverBundleFromArchiveDirs({
    archiveDirs: [archiveDir],
    cellId,
    importUrl,
    token,
    outFile,
  });
}

function parseArgs(argv) {
  const opts = {
    dirs: [],
    cellId: null,
    outFile: null,
    importUrl: null,
    token: null,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--dir" || arg === "-d") opts.dirs.push(argv[++i]);
    else if (arg === "--cell" || arg === "-c") opts.cellId = argv[++i];
    else if (arg === "--out" || arg === "-o") opts.outFile = argv[++i];
    else if (arg === "--import-url") opts.importUrl = argv[++i];
    else if (arg === "--token" || arg === "-t") opts.token = argv[++i];
    else if (arg === "--help" || arg === "-h") opts.help = true;
  }
  return opts;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help || opts.dirs.length === 0 || !opts.cellId) {
    console.log(
      [
        "Usage:",
        "  node scripts/recover-cell.mjs --dir <archiveDir> [--dir <mirrorDir>] --cell <cellId> [--out recovered.json] [--import-url <url>] [--token <secret>]",
      ].join("\n"),
    );
    process.exit(opts.help ? 0 : 1);
  }

  const res = await recoverBundleFromArchiveDirs({
    archiveDirs: opts.dirs,
    cellId: opts.cellId,
    outFile: opts.outFile,
    importUrl: opts.importUrl,
    token: opts.token,
  });
  const { bundle: _omit, ...summary } = res;
  console.log(JSON.stringify(summary, null, 2));
}

const isDirect = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirect) {
  main().catch((err) => {
    console.error(`[recover-cell] ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  });
}

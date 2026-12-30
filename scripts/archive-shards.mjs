#!/usr/bin/env node
/**
 * Zero-Cloud Cold Archive Packer (`npm run archive:shards`)
 *
 * Reads a `sovereign-cell-bundle/v1` JSON file (or fetches one from a live Cell `/export` URL),
 * slices its verified Fact Log into content-addressed Merkle segments, encodes systematic
 * k-of-n Reed-Solomon erasure shards (default 4-of-6), and replicates atomically into one or
 * more local/NAS/USB archive directories via `FsArchiveSink`.
 *
 * Usage:
 *   node scripts/archive-shards.mjs --input bundle.json --out ./cold-archive [--out ./usb-mirror] [--k 4] [--n 6] [--segment-size 50]
 *   node scripts/archive-shards.mjs --url http://127.0.0.1:8787/api/cells/my-cell/export [--token ...] --out ./cold-archive
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { FsArchiveSink } from "./fs-archive-sink.mjs";
import { loadArchiveKernel } from "./load-archive-kernel.mjs";

export async function archiveBundleToDirs({
  bundle,
  outDirs,
  k = 4,
  n = 6,
  segmentSize = 50,
  erasure = true,
}) {
  if (!bundle || bundle.format !== "sovereign-cell-bundle/v1" || !Array.isArray(bundle.events)) {
    throw new Error('Expected a valid "sovereign-cell-bundle/v1" object with events[].');
  }
  const dirs = Array.isArray(outDirs) ? outDirs : [outDirs];
  if (dirs.length === 0) {
    throw new Error("At least one output archive directory is required.");
  }

  const kernel = await loadArchiveKernel();
  const cellId = String(bundle.cellId || bundle.events[0]?.cellId || "default")
    .trim()
    .toLowerCase();

  // Cryptographically verify the bundle before archiving so corrupt history is never sealed
  const shadowStore = new kernel.MemoryFactLogStore();
  const shadowEngine = kernel.createCellEngine(cellId, shadowStore);
  const imported = await shadowEngine.importBundle(bundle);
  if (!imported.ok) {
    throw new Error(`Refusing to archive invalid bundle: ${imported.error ?? "verification failed"}`);
  }

  const sinks = dirs.map((dir, i) => new FsArchiveSink(path.resolve(dir), `fs-${i + 1}`));
  const result = await kernel.sealAndReplicateSegments({
    cellId,
    events: shadowStore.getAllEvents(),
    sinks,
    segmentSize,
    erasure: erasure ? { k, n } : false,
  });

  return {
    cellId,
    headHash: imported.headHash,
    eventCount: shadowStore.getAllEvents().length,
    outDirs: dirs.map((d) => path.resolve(d)),
    ...result,
  };
}

export async function archiveBundleToDir({
  bundle,
  outDir,
  k = 4,
  n = 6,
  segmentSize = 50,
  erasure = true,
}) {
  return archiveBundleToDirs({ bundle, outDirs: [outDir], k, n, segmentSize, erasure });
}

function parseArgs(argv) {
  const opts = {
    input: null,
    url: null,
    token: null,
    outDirs: [],
    k: 4,
    n: 6,
    segmentSize: 50,
    noErasure: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--input" || arg === "-i") opts.input = argv[++i];
    else if (arg === "--url" || arg === "-u") opts.url = argv[++i];
    else if (arg === "--token" || arg === "-t") opts.token = argv[++i];
    else if (arg === "--out" || arg === "-o") opts.outDirs.push(argv[++i]);
    else if (arg === "--k") opts.k = Number(argv[++i]);
    else if (arg === "--n") opts.n = Number(argv[++i]);
    else if (arg === "--segment-size") opts.segmentSize = Number(argv[++i]);
    else if (arg === "--no-erasure") opts.noErasure = true;
    else if (arg === "--help" || arg === "-h") opts.help = true;
  }
  return opts;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help || (!opts.input && !opts.url) || opts.outDirs.length === 0) {
    console.log(
      [
        "Usage:",
        "  node scripts/archive-shards.mjs --input <bundle.json> --out <dir> [--out <dir2>] [--k 4] [--n 6] [--segment-size 50]",
        "  node scripts/archive-shards.mjs --url <http://.../api/cells/:id/export> [--token <secret>] --out <dir>",
      ].join("\n"),
    );
    process.exit(opts.help ? 0 : 1);
  }

  let bundle;
  if (opts.input) {
    bundle = JSON.parse(fs.readFileSync(path.resolve(opts.input), "utf8"));
  } else {
    const headers = opts.token ? { Authorization: `Bearer ${opts.token}` } : {};
    const res = await fetch(opts.url, { headers });
    if (!res.ok) {
      throw new Error(`Failed to fetch export from ${opts.url}: HTTP ${res.status} ${await res.text()}`);
    }
    bundle = await res.json();
  }

  const report = await archiveBundleToDirs({
    bundle,
    outDirs: opts.outDirs,
    k: opts.k,
    n: opts.n,
    segmentSize: opts.segmentSize,
    erasure: !opts.noErasure,
  });
  console.log(JSON.stringify(report, null, 2));
}

const isDirect = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirect) {
  main().catch((err) => {
    console.error(`[archive-shards] ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  });
}

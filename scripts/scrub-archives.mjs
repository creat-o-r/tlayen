#!/usr/bin/env node
/**
 * Autonomous Cold-Archive Bit-Rot Scrubber & Self-Healer CLI (`npm run archive:scrub`)
 *
 * Inspects 1..N filesystem archive directories for a Cell, detects silent bit-rot or missing
 * segments/shards via SHA-256 + Merkle root verification, automatically heals damaged copies
 * from healthy mirrors or k-of-n Reed-Solomon parity, and outputs a JSON `ScrubAndHealReport`.
 *
 * Usage:
 *   node scripts/scrub-archives.mjs --dir ./cold-archive [--dir ./usb-mirror] --cell <cellId>
 */

import path from "node:path";
import { fileURLToPath } from "node:url";
import { FsArchiveSink } from "./fs-archive-sink.mjs";
import { loadArchiveKernel } from "./load-archive-kernel.mjs";

export async function scrubArchiveDirs({ dirs, cellId }) {
  const dirList = Array.isArray(dirs) ? dirs : [dirs];
  if (dirList.length === 0) {
    throw new Error("At least one archive directory is required.");
  }
  const cleanCellId = String(cellId ?? "").trim().toLowerCase();
  if (!cleanCellId) {
    throw new Error("--cell <cellId> is required.");
  }

  const kernel = await loadArchiveKernel();
  const sinks = dirList.map((dir, i) => new FsArchiveSink(path.resolve(dir), `fs-${i + 1}`));
  return kernel.scrubAndHealArchive({ cellId: cleanCellId, sinks });
}

function parseArgs(argv) {
  const opts = { dirs: [], cellId: null };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--dir" || arg === "-d") opts.dirs.push(argv[++i]);
    else if (arg === "--cell" || arg === "-c") opts.cellId = argv[++i];
    else if (arg === "--help" || arg === "-h") opts.help = true;
  }
  return opts;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help || opts.dirs.length === 0 || !opts.cellId) {
    console.log(
      "Usage:\n  node scripts/scrub-archives.mjs --dir <archiveDir> [--dir <mirrorDir>] --cell <cellId>",
    );
    process.exit(opts.help ? 0 : 1);
  }

  const report = await scrubArchiveDirs({ dirs: opts.dirs, cellId: opts.cellId });
  console.log(JSON.stringify(report, null, 2));
  if (!report.healthy) {
    process.exit(2);
  }
}

const isDirect = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirect) {
  main().catch((err) => {
    console.error(`[scrub-archives] ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  });
}

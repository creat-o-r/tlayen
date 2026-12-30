/**
 * Loads the pure Circle-0 Storage Fabric & CellEngine kernel modules directly from TypeScript
 * via in-memory esbuild bundling so zero-cloud Node CLIs run the exact canonical kernel code.
 */

import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

let cachedPromise = null;

export function loadArchiveKernel() {
  if (!cachedPromise) {
    cachedPromise = (async () => {
      const entrySource = `
        export { createCellEngine } from "./src/apps/index.ts";
        export { MemoryFactLogStore } from "./src/kernel/storage.ts";
        export {
          ARCHIVE_INDEX_FORMAT,
          MemoryArchiveSink,
          sealAndReplicateSegments,
          scrubAndHealArchive,
          restoreEventsFromArchive,
        } from "./src/kernel/archive.ts";
        export {
          encodeErasureShards,
          decodeErasureShards,
          healErasureShards,
          verifyErasureShard,
        } from "./src/kernel/erasure.ts";
        export {
          splitSecretShamir,
          combineSecretShamir,
          encodeShamirShareToken,
          decodeShamirShareToken,
        } from "./src/kernel/recovery.ts";
        export { sealEventSegment, verifySealedSegment } from "./src/kernel/segments.ts";
      `;
      const res = await build({
        stdin: { contents: entrySource, resolveDir: ROOT, loader: "ts" },
        bundle: true,
        format: "esm",
        platform: "node",
        target: "node22",
        write: false,
      });
      const code = res.outputFiles[0].text;
      const dataUrl = `data:text/javascript;base64,${Buffer.from(code, "utf8").toString("base64")}`;
      return import(dataUrl);
    })();
  }
  return cachedPromise;
}

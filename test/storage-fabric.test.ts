import { describe, expect, it } from "vitest";
import { createCellEngine, installApps } from "../src/apps";
import {
  MemoryArchiveSink,
  restoreEventsFromArchive,
  scrubAndHealArchive,
  sealAndReplicateSegments,
  type ScrubAndHealReport,
} from "../src/kernel/archive";
import {
  decodeErasureShards,
  encodeErasureShards,
  gfDiv,
  gfInv,
  gfMul,
  healErasureShards,
  verifyErasureShard,
} from "../src/kernel/erasure";
import { generateHandleSigningKeyPair, signIntentClaim } from "../src/kernel/identity";
import {
  combineSecretShamir,
  decodeShamirShareToken,
  encodeShamirShareToken,
  splitSecretShamir,
} from "../src/kernel/recovery";
import { MemoryFactLogStore } from "../src/kernel/storage";
import { S3ArchiveSink, signAwsV4Request } from "../src/runtime/archive-sinks/s3-sink";

async function loadColdArchiveHelpers(): Promise<{
  fs: {
    mkdtempSync(prefix: string): string;
    rmSync(p: string, opts: { recursive: boolean; force: boolean }): void;
    unlinkSync(p: string): void;
    writeFileSync(p: string, data: string, encoding: string): void;
    existsSync(p: string): boolean;
  };
  os: { tmpdir(): string };
  path: { join(...parts: string[]): string };
  archiveBundleToDir(opts: {
    bundle: unknown;
    outDir: string;
    k?: number;
    n?: number;
    segmentSize?: number;
  }): Promise<{ newlySealedSegments: Array<{ cid: string }> }>;
  recoverBundleFromArchiveDir(opts: {
    archiveDir: string;
    cellId: string;
    outFile?: string;
  }): Promise<{
    reconstructedViaErasure: number;
    chainValid: boolean;
    headHash: string;
    eventCount: number;
  }>;
  scrubArchiveDirs(opts: { dirs: string[]; cellId: string }): Promise<ScrubAndHealReport>;
}> {
  const fsMod = "node:fs";
  const osMod = "node:os";
  const pathMod = "node:path";
  const archiveMod = "../scripts/archive-shards.mjs";
  const recoverMod = "../scripts/recover-cell.mjs";
  const scrubMod = "../scripts/scrub-archives.mjs";
  const [fs, os, path, archive, recover, scrub] = await Promise.all([
    import(/* @vite-ignore */ fsMod),
    import(/* @vite-ignore */ osMod),
    import(/* @vite-ignore */ pathMod),
    import(/* @vite-ignore */ archiveMod),
    import(/* @vite-ignore */ recoverMod),
    import(/* @vite-ignore */ scrubMod),
  ]);
  return {
    fs: fs.default ?? fs,
    os: os.default ?? os,
    path: path.default ?? path,
    archiveBundleToDir: archive.archiveBundleToDir,
    recoverBundleFromArchiveDir: recover.recoverBundleFromArchiveDir,
    scrubArchiveDirs: scrub.scrubArchiveDirs,
  };
}

function makeDeterministicBytes(len: number): Uint8Array {
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    out[i] = (i * 131 + 17) & 0xff;
  }
  return out;
}

describe("Milestone 2: Survivable Storage Fabric (Reed-Solomon, Shamir, SigV4 S3, Chaos Scrubber & Recovery)", () => {
  it("encodes, verifies, reconstructs, and heals systematic 4-of-6 Cauchy Reed-Solomon shards across edge payload sizes", async () => {
    // Sanity check GF(2^8) field inverses
    for (let x = 1; x < 256; x += 1) {
      expect(gfMul(x, gfInv(x))).toBe(1);
      expect(gfDiv(x, x)).toBe(1);
    }

    for (const size of [0, 1, 17, 4096, 32768]) {
      const payload = makeDeterministicBytes(size);
      const set = await encodeErasureShards(payload, {
        segmentCid: `seg_size_${size}`,
        k: 4,
        n: 6,
      });
      expect(set.shards).toHaveLength(6);
      for (const s of set.shards) {
        expect(await verifyErasureShard(s)).toBe(true);
      }

      // Drop data shard #0 and corrupt data shard #1 so BOTH parity shards (#4 & #5) are required
      const damaged = structuredClone(set.shards.slice(1));
      damaged[0].dataB64Url =
        (damaged[0].dataB64Url[0] === "A" ? "B" : "A") + damaged[0].dataB64Url.slice(1);
      expect(await verifyErasureShard(damaged[0])).toBe(false);

      const recovered = await decodeErasureShards(damaged, set.payloadDigest);
      expect(Array.from(recovered)).toEqual(Array.from(payload));

      const healed = await healErasureShards(damaged);
      expect(healed.replacedIndices).toEqual([0, 1]);
      expect(healed.healedSet.shards).toHaveLength(6);
      for (const s of healed.healedSet.shards) {
        expect(await verifyErasureShard(s)).toBe(true);
      }

      // Fewer than k=4 valid shards must fail loudly
      await expect(decodeErasureShards(set.shards.slice(0, 3))).rejects.toThrow(
        /Insufficient healthy erasure shards/i,
      );
    }
  });

  it("splits and combines secrets with Shamir M-of-N over GF(2^8), verifying scshare_v1_ tokens and rejecting tampering or quorum shortfall", async () => {
    const secret = new Uint8Array(32);
    crypto.getRandomValues(secret);

    const shares3of5 = await splitSecretShamir(secret, 3, 5, {
      label: "org-root-key",
      keyId: "key_root_01",
    });
    expect(shares3of5).toHaveLength(5);

    const tokens = shares3of5.map(encodeShamirShareToken);
    expect(tokens.every((t) => t.startsWith("scshare_v1_"))).toBe(true);

    // Any 3 distinct shares (e.g. #1, #3, #5) reconstruct the exact secret
    const recoveredA = await combineSecretShamir([tokens[0], tokens[2], tokens[4]]);
    expect(Array.from(recoveredA)).toEqual(Array.from(secret));

    // Another 3-share subset (#2, #4, #5) also reconstructs identically
    const recoveredB = await combineSecretShamir([shares3of5[1], shares3of5[3], shares3of5[4]]);
    expect(Array.from(recoveredB)).toEqual(Array.from(secret));

    // 2-of-3 split round-trip
    const shares2of3 = await splitSecretShamir(secret, 2, 3);
    const recovered2of3 = await combineSecretShamir([shares2of3[0], shares2of3[2]]);
    expect(Array.from(recovered2of3)).toEqual(Array.from(secret));

    // M-1 shares must fail
    await expect(combineSecretShamir([tokens[0], tokens[1]])).rejects.toThrow(
      /Insufficient unique Shamir shares: need 3/i,
    );

    // Tampered share payload fails SHA-256 secretDigest commitment
    const tampered = decodeShamirShareToken(tokens[0]);
    tampered.dataB64Url =
      (tampered.dataB64Url[0] === "A" ? "B" : "A") + tampered.dataB64Url.slice(1);
    await expect(combineSecretShamir([tampered, shares3of5[1], shares3of5[2]])).rejects.toThrow(
      /SHA-256 commitment verification/i,
    );
  });

  it("signs canonical AWS Signature Version 4 requests and round-trips segments, index, and shards via S3ArchiveSink", async () => {
    const fixedDate = new Date("2026-12-30T03:00:00.000Z");
    const signed = await signAwsV4Request({
      method: "PUT",
      url: "https://s3.us-west-004.backblazeb2.com/sovereign-vault/cells/demo/index.json?version=1",
      region: "us-west-004",
      accessKeyId: "AKIAEXAMPLE00001",
      secretAccessKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
      body: '{"ok":true}',
      contentType: "application/json; charset=utf-8",
      now: fixedDate,
    });
    expect(signed.headers["x-amz-date"]).toBe("20261230T030000Z");
    expect(signed.headers["x-amz-content-sha256"]).toMatch(/^[a-f0-9]{64}$/);
    expect(signed.headers.Authorization).toMatch(
      /^AWS4-HMAC-SHA256 Credential=AKIAEXAMPLE00001\/20261230\/us-west-004\/s3\/aws4_request, SignedHeaders=content-type;host;x-amz-content-sha256;x-amz-date, Signature=[a-f0-9]{64}$/,
    );

    // Mock S3 HTTP store asserting every PUT/GET carries valid AWS4-HMAC-SHA256 Authorization
    const bucketObjects = new Map<string, string>();
    const mockFetch: typeof fetch = async (input, init) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      const method = (init?.method ?? "GET").toUpperCase();
      const headers = new Headers(init?.headers);
      const auth = headers.get("Authorization") ?? "";
      expect(auth.startsWith("AWS4-HMAC-SHA256 Credential=TESTKEY/")).toBe(true);
      expect(headers.get("x-amz-content-sha256")).toMatch(/^[a-f0-9]{64}$/);

      if (method === "PUT") {
        bucketObjects.set(url, typeof init?.body === "string" ? init.body : "");
        return new Response("", { status: 200 });
      }
      if (method === "GET") {
        const hit = bucketObjects.get(url);
        if (hit === undefined) return new Response("Not Found", { status: 404 });
        return new Response(hit, { status: 200 });
      }
      return new Response("Method Not Allowed", { status: 405 });
    };

    const s3Sink = new S3ArchiveSink(
      {
        id: "b2-eu-vault",
        endpoint: "https://s3.eu-central-003.backblazeb2.com",
        bucket: "cell-archive",
        region: "eu-central-003",
        accessKeyId: "TESTKEY",
        secretAccessKey: "TESTSECRET",
      },
      mockFetch,
    );

    const store = new MemoryFactLogStore();
    const engine = createCellEngine("s3-cell", store);
    const s3Owner = { id: "u:owner", alias: "@owner", role: "owner" as const };
    await installApps(engine, ["collab"], s3Owner);
    await engine.dispatchIntent({
      intentId: "collab.createNote",
      payload: {
        alias: "#vault-note",
        tag: "ops",
        content: "Stored in S3 via pure WebCrypto SigV4",
      },
      actor: s3Owner,
    });

    const sealed = await sealAndReplicateSegments({
      cellId: "s3-cell",
      events: store.getAllEvents(),
      sinks: [s3Sink],
      segmentSize: 10,
      erasure: { k: 4, n: 6 },
    });
    expect(sealed.sinkStatuses[0].ok).toBe(true);
    expect(sealed.sinkStatuses[0].shardsUploaded).toBe(6);

    const restored = await restoreEventsFromArchive({ cellId: "s3-cell", sinks: [s3Sink] });
    expect(restored.events.length).toBe(store.getAllEvents().length);
    expect(restored.events[restored.events.length - 1].hash).toBe(store.getLastEvent()?.hash);
  });

  it("passes Multi-Sink Chaos & Bit-Rot Fault-Injection Gate: heals multi-sink corruption and survives 100% mirror loss via 4-of-6 parity", async () => {
    const store = new MemoryFactLogStore();
    const engine = createCellEngine("chaos-cell", store);
    const ownerKeys = await generateHandleSigningKeyPair();
    const unsignedOwner = { id: "u:owner", alias: "@owner", role: "owner" as const };
    const signedOwner = {
      id: ownerKeys.did,
      alias: "@owner",
      role: "owner" as const,
      pubKey: ownerKeys.pubKeyToken,
    };

    await installApps(engine, ["collab"], unsignedOwner);

    // Emit 25+ total events including cryptographically signed intents and backdated registers
    const noteIds: string[] = [];
    for (let i = 1; i <= 12; i += 1) {
      const payload = {
        alias: `#signed-note-${i}`,
        tag: "roadmap",
        content: `Immutable payload ${i}`,
      };
      const effectiveDate = `2026-01-${String(i).padStart(2, "0")}`;
      const sig = await signIntentClaim(ownerKeys.privateKey, {
        cellId: "chaos-cell",
        intentId: "collab.createNote",
        effectiveDate,
        actorId: signedOwner.id,
        actorAlias: signedOwner.alias,
        payload,
      });
      const res = await engine.dispatchIntent({
        intentId: "collab.createNote",
        payload,
        effectiveDate,
        actor: signedOwner,
        actorPubKey: ownerKeys.pubKeyToken,
        actorSig: sig,
      });
      const createdId = Object.keys(res.projection.entities["collab.note"] ?? {}).at(-1);
      if (createdId) noteIds.push(createdId);
    }
    for (let i = 0; i < 12; i += 1) {
      await engine.dispatchIntent({
        intentId: "collab.updateNote",
        payload: {
          id: noteIds[i],
          alias: `#signed-note-${i + 1}`,
          tag: "roadmap",
          content: `Updated body revision ${i + 1}`,
        },
        actor: unsignedOwner,
      });
    }

    const originalEvents = store.getAllEvents();
    expect(originalEvents.length).toBeGreaterThanOrEqual(25);
    const originalChain = await engine.verifyChain();
    expect(originalChain.valid).toBe(true);

    // Replicate across 3 independent sinks with 4-of-6 erasure shards (segmentSize = 10 => 3 segments)
    const sink1 = new MemoryArchiveSink("r2-primary");
    const sink2 = new MemoryArchiveSink("b2-eu-west");
    const sink3 = new MemoryArchiveSink("nas-cold");
    const sinks = [sink1, sink2, sink3];

    const sealed = await sealAndReplicateSegments({
      cellId: "chaos-cell",
      events: originalEvents,
      sinks,
      segmentSize: 10,
      erasure: { k: 4, n: 6 },
    });
    expect(sealed.newlySealedSegments.length).toBe(3);
    expect(sealed.sinkStatuses.every((s) => s.ok)).toBe(true);

    const seg0Cid = sealed.newlySealedSegments[0].cid;
    const seg1Cid = sealed.newlySealedSegments[1].cid;

    // Phase 1 Chaos: corrupt seg0 on sink1, delete seg0 on sink2, corrupt 2 shards on sink3
    sink1.__corruptSegmentForTest("chaos-cell", seg0Cid, '{"tampered":true}\n');
    sink2.__deleteSegmentForTest("chaos-cell", seg0Cid);
    sink3.__corruptShardForTest("chaos-cell", seg0Cid, 0);
    sink3.__corruptShardForTest("chaos-cell", seg1Cid, 4);

    const scrubReport = await scrubAndHealArchive({ cellId: "chaos-cell", sinks });
    expect(scrubReport.corruptedDetected).toBe(4);
    expect(scrubReport.healedCount).toBe(4);
    expect(scrubReport.unrecoverableCount).toBe(0);
    expect(scrubReport.healthy).toBe(true);

    // Re-scrub must report zero remaining issues
    const secondScrub = await scrubAndHealArchive({ cellId: "chaos-cell", sinks });
    expect(secondScrub.corruptedDetected).toBe(0);
    expect(secondScrub.healthy).toBe(true);

    // Phase 2 Catastrophic Mirror Loss: corrupt/delete ALL 3 full mirrors of seg0 AND destroy 2 of 6 shards on EVERY sink
    for (const s of sinks) {
      s.__corruptSegmentForTest("chaos-cell", seg0Cid, "BIT_ROT_TOTAL_MIRROR_LOSS");
      s.__deleteShardForTest("chaos-cell", seg0Cid, 0);
      s.__corruptShardForTest("chaos-cell", seg0Cid, 1);
    }

    const restored = await restoreEventsFromArchive({ cellId: "chaos-cell", sinks });
    expect(restored.reconstructedViaErasure).toBe(1);
    expect(restored.events.length).toBe(originalEvents.length);

    // Import recovered events into a brand-new CellEngine and prove identical headHash + valid signatures
    const freshStore = new MemoryFactLogStore();
    const freshEngine = createCellEngine("chaos-cell", freshStore);
    const imported = await freshEngine.importBundle({
      format: "sovereign-cell-bundle/v1",
      exportedAt: new Date().toISOString(),
      cellId: "chaos-cell",
      apps: [],
      installedApps: [],
      headHash: restored.events[restored.events.length - 1].hash,
      chainValid: false,
      eventCount: restored.events.length,
      events: restored.events,
    });
    expect(imported.ok).toBe(true);
    expect(imported.headHash).toBe(originalChain.headHash);
    expect((await freshEngine.verifyChain()).valid).toBe(true);
  });

  it("packs, scrubs/heals bit-rot on disk, and recovers verified bundles with zero-cloud FsArchiveSink CLIs", async () => {
    const {
      fs,
      os,
      path,
      archiveBundleToDir,
      recoverBundleFromArchiveDir,
      scrubArchiveDirs,
    } = await loadColdArchiveHelpers();
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "tlayen-m2-cold-"));
    try {
      const store = new MemoryFactLogStore();
      const engine = createCellEngine("cold-disk-cell", store);
      const coldOwner = { id: "u:owner", alias: "@owner", role: "owner" as const };
      await installApps(engine, ["collab"], coldOwner);
      for (let i = 1; i <= 14; i += 1) {
        await engine.dispatchIntent({
          intentId: "collab.createNote",
          payload: {
            alias: `#cold-note-${i}`,
            tag: "ops",
            content: `Durable line ${i}`,
          },
          actor: coldOwner,
        });
      }
      const originalBundle = await engine.exportBundle();
      expect(originalBundle.chainValid).toBe(true);

      // Pack bundle into 4-of-6 shards on disk (segmentSize = 5 => 3 segments)
      const archiveDir = path.join(tmpDir, "archive-a");
      const packed = await archiveBundleToDir({
        bundle: originalBundle,
        outDir: archiveDir,
        k: 4,
        n: 6,
        segmentSize: 5,
      });
      expect(packed.newlySealedSegments.length).toBe(Math.ceil(originalBundle.eventCount / 5));

      const seg0Cid = packed.newlySealedSegments[0].cid;
      const cellRoot = path.join(archiveDir, "cold-disk-cell");
      const seg0File = path.join(cellRoot, "segments", `${seg0Cid}.ndjson`);
      const shard0File = path.join(cellRoot, "shards", seg0Cid, "0.shard.json");
      const shard1File = path.join(cellRoot, "shards", seg0Cid, "1.shard.json");

      // Delete full segment on disk, delete shard #0, corrupt shard #1 (4 of 6 shards survive!)
      fs.unlinkSync(seg0File);
      fs.unlinkSync(shard0File);
      fs.writeFileSync(shard1File, '{"corrupted":true}', "utf8");

      // Autonomous disk scrubber detects all 3 faults and self-heals from the 4 surviving parity shards
      const scrub = await scrubArchiveDirs({ dirs: [archiveDir], cellId: "cold-disk-cell" });
      expect(scrub.corruptedDetected).toBe(3);
      expect(scrub.healedCount).toBe(3);
      expect(scrub.unrecoverableCount).toBe(0);
      expect(scrub.healthy).toBe(true);
      expect(fs.existsSync(seg0File)).toBe(true);
      expect(fs.existsSync(shard0File)).toBe(true);

      // Now delete full segment + 2 shards again and recover directly via recover-cell CLI helper
      fs.unlinkSync(seg0File);
      fs.unlinkSync(shard0File);
      fs.writeFileSync(shard1File, "NOT_JSON_BIT_ROT", "utf8");

      const outBundlePath = path.join(tmpDir, "recovered-bundle.json");
      const recovered = await recoverBundleFromArchiveDir({
        archiveDir,
        cellId: "cold-disk-cell",
        outFile: outBundlePath,
      });
      expect(recovered.reconstructedViaErasure).toBe(1);
      expect(recovered.chainValid).toBe(true);
      expect(recovered.headHash).toBe(originalBundle.headHash);
      expect(recovered.eventCount).toBe(originalBundle.eventCount);
      expect(fs.existsSync(outBundlePath)).toBe(true);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

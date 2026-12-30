import { describe, expect, it } from "vitest";
import { createCellEngine } from "../src/apps";
import { MemoryFactLogStore } from "../src/kernel/storage";
import { sha256HexBytes } from "../src/kernel/app-registry";
import type { Principal } from "../src/kernel/identity";

const ACTOR: Principal = { id: "did:p256:alice", alias: "@alice", role: "owner" };

describe("Wave v0.3.27: Go Standalone Verifier, SQLite Snapshot CLI & External App Loader", () => {
  it("verifies a real Sovereign Cell Merkle-DAG bundle with the zero-dep Go CLI and rejects tampering", async () => {
    const store = new MemoryFactLogStore();
    const engine = createCellEngine("go-verify", store);
    await engine.dispatchIntent({ intentId: "kernel.installApp", payload: { appId: "collab" }, actor: ACTOR });
    await engine.dispatchIntent({
      intentId: "collab.createNote",
      payload: {
        alias: "@interop",
        tag: "guide",
        content: 'HTML chars <script>&"test" + unicode ✓',
      },
      actor: ACTOR,
    });
    const bundle = await engine.exportBundle();
    const cpMod = "node:child_process";
    const { spawnSync } = (await import(/* @vite-ignore */ cpMod)) as {
      spawnSync: (cmd: string, args: string[], opts: { input: string; encoding: string }) => {
        status: number | null;
        stdout: string;
        stderr: string;
      };
    };

    const okRun = spawnSync("go", ["run", "tools/verify-log/main.go", "-"], {
      input: JSON.stringify(bundle),
      encoding: "utf8",
    });
    expect(okRun.status, okRun.stderr || okRun.stdout).toBe(0);
    const parsedOk = JSON.parse(okRun.stdout.trim()) as { ok: boolean; checked: number; headHash: string };
    expect(parsedOk.ok).toBe(true);
    expect(parsedOk.checked).toBe(bundle.events.length);
    expect(parsedOk.headHash).toBe(bundle.events[bundle.events.length - 1].hash);

    // Tamper 1 event payload and confirm Go verifier rejects with exit code 1
    const tampered = structuredClone(bundle);
    tampered.events[tampered.events.length - 1].payload = {
      ...tampered.events[tampered.events.length - 1].payload,
      content: "EVIL TAMPERED",
    };
    const badRun = spawnSync("go", ["run", "tools/verify-log/main.go", "-"], {
      input: JSON.stringify(tampered),
      encoding: "utf8",
    });
    expect(badRun.status).toBe(1);
    const parsedBad = JSON.parse(badRun.stdout.trim()) as { ok: boolean; error: string };
    expect(parsedBad.ok).toBe(false);
    expect(parsedBad.error).toContain("payloadDigest mismatch");
  }, 20000);

  it("builds an FTS5-indexed portable SQLite snapshot from a Cell export bundle", async () => {
    const store = new MemoryFactLogStore();
    const engine = createCellEngine("snap-cell", store);
    await engine.dispatchIntent({ intentId: "kernel.installApp", payload: { appId: "collab" }, actor: ACTOR });
    await engine.dispatchIntent({
      intentId: "collab.createNote",
      payload: { alias: "@archive", tag: "guide", content: "Offline portable SQLite snapshot" },
      actor: ACTOR,
    });
    const bundle = await engine.exportBundle();
    const snapPath = "../scripts/build-sqlite-snapshot.mjs";
    const { buildSqliteSnapshot } = (await import(/* @vite-ignore */ snapPath)) as {
      buildSqliteSnapshot: (b: unknown, out: string) => {
        db: {
          prepare: (s: string) => { get: (...a: unknown[]) => Record<string, unknown>; all: (...a: unknown[]) => Array<Record<string, unknown>> };
          close: () => void;
        };
        eventCount: number;
        headHash: string;
        hasFts5: boolean;
      };
    };

    const snap = buildSqliteSnapshot(bundle, ":memory:");
    try {
      expect(snap.eventCount).toBe(bundle.events.length);
      expect(snap.headHash).toBe(bundle.events[bundle.events.length - 1].hash);
      const countRow = snap.db.prepare("SELECT COUNT(*) AS n FROM events").get();
      expect(Number(countRow.n)).toBe(bundle.events.length);
      const metaRow = snap.db.prepare("SELECT value FROM snapshot_meta WHERE key = 'format'").get();
      expect(metaRow.value).toBe("sovereign-cell-sqlite-snapshot/v1");
    } finally {
      snap.db.close();
    }
  });

  it("verifies external app SHA-256 integrity before mounting in public/core/app-registry-client.js", async () => {
    const loaderPath = "../public/core/app-registry-client.js";
    const { loadVerifiedExternalApp } = (await import(/* @vite-ignore */ loaderPath)) as {
      loadVerifiedExternalApp: (opts: unknown) => Promise<{
        policy: { sandboxAttr: string; allowedCapabilities: string[]; allowedIntents: string[] };
      }>;
    };
    const html = "<!doctype html><html><body>Hello External App</body></html>";
    const bytes = new TextEncoder().encode(html);
    const digest = await sha256HexBytes(bytes);

    const manifest = {
      format: "sovereign-cell-app/v1",
      appId: "community.widget",
      version: "1.0.0",
      label: "Community Widget",
      integrity: `sha256:${digest}`,
      entryUrl: "https://apps.example.org/widget.html",
      capabilities: ["read:projection", "write:intent", "ui:toast"],
      allowedIntents: ["widget.add", "widget.remove"],
      allowedEntities: ["widget.item"],
    };

    const loaded = await loadVerifiedExternalApp({
      manifest,
      grantedCapabilities: ["read:projection", "write:intent"],
      grantedIntents: ["widget.add"],
      fetchImpl: async () => new Response(bytes, { status: 200 }),
    });
    expect(loaded.policy.sandboxAttr).toBe("allow-scripts");
    expect(loaded.policy.allowedCapabilities).toEqual(["read:projection", "write:intent"]);
    expect(loaded.policy.allowedIntents).toEqual(["widget.add"]);

    await expect(
      loadVerifiedExternalApp({
        manifest,
        grantedCapabilities: ["read:projection"],
        fetchImpl: async () => new Response("TAMPERED", { status: 200 }),
      }),
    ).rejects.toThrow(/expected sha256:/);
  });
});

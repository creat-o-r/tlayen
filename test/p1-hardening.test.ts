import { describe, expect, it } from "vitest";
import { R2ArchiveSink } from "../src/runtime/archive-sinks/r2-sink";
import { S3ArchiveSink } from "../src/runtime/archive-sinks/s3-sink";
import { resolveCorsHeaders } from "../src/runtime/routing";
import { handleSurfaceRequest } from "../src/runtime/surface-router";
import { createStandaloneHost, type StandaloneCellStore } from "../src/runtime/standalone-host";
import type { ErasureShard } from "../src/kernel/erasure";

function makeShard(index: number): ErasureShard {
  return {
    format: "sovereign-cell-erasure/v1",
    segmentCid: "seg_test",
    index,
    k: 4,
    n: 8,
    originalByteLength: 10,
    shardByteLength: 4,
    payloadDigest: "digest_payload",
    shardDigest: `digest_${index}`,
    dataB64Url: "AAAA",
  };
}

async function loadNodeStore(): Promise<new (dbPath?: string) => StandaloneCellStore> {
  const storeMod = "../scripts/node-sqlite-store.mjs";
  const mod = await import(/* @vite-ignore */ storeMod);
  return mod.NodeSqliteFactLogStore;
}

describe("P1 Hardening: Archive Pagination, Configurable CORS & Slim SSR", () => {
  it("S3ArchiveSink.listShards does not stop after 4 consecutive missing shards (0..3 lost)", async () => {
    const present = new Map<number, ErasureShard>([
      [4, makeShard(4)],
      [5, makeShard(5)],
      [6, makeShard(6)],
      [7, makeShard(7)],
    ]);
    const sink = new S3ArchiveSink(
      {
        endpoint: "https://s3.example.test",
        bucket: "test-bucket",
        region: "auto",
        accessKeyId: "AKIAEXAMPLE",
        secretAccessKey: "SECRETEXAMPLE",
      },
      async (url) => {
        const m = /\/(\d+)\.shard\.json$/.exec(String(url));
        const idx = m ? Number(m[1]) : -1;
        const shard = present.get(idx);
        if (!shard) return new Response("Not Found", { status: 404 });
        return new Response(JSON.stringify(shard), { status: 200 });
      },
    );
    const shards = await sink.listShards("cell-a", "seg_test", 12);
    expect(shards.map((s) => s.index)).toEqual([4, 5, 6, 7]);
  });

  it("R2ArchiveSink.listShards follows truncated cursor pagination across multiple pages", async () => {
    const objects = new Map<string, string>([
      ["cells/cell-a/shards/seg_1/2.shard.json", JSON.stringify(makeShard(2))],
      ["cells/cell-a/shards/seg_1/0.shard.json", JSON.stringify(makeShard(0))],
      ["cells/cell-a/shards/seg_1/1.shard.json", JSON.stringify(makeShard(1))],
    ]);
    const keys = Array.from(objects.keys());
    const bucket = {
      async list(opts?: { prefix?: string; cursor?: string }) {
        const page = opts?.cursor ? Number(opts.cursor) : 0;
        const key = keys[page];
        const hasMore = page + 1 < keys.length;
        return {
          objects: key ? [{ key }] : [],
          truncated: hasMore,
          cursor: hasMore ? String(page + 1) : undefined,
        };
      },
      async get(key: string) {
        const val = objects.get(key);
        if (val === undefined) return null;
        return { text: async () => val };
      },
    } as unknown as R2Bucket;

    const sink = new R2ArchiveSink(bucket);
    const shards = await sink.listShards("cell-a", "seg_1");
    expect(shards.map((s) => s.index)).toEqual([0, 1, 2]);
  });

  it("resolveCorsHeaders and StandaloneHost enforce optional ALLOWED_ORIGINS allowlist", async () => {
    const base = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    };
    expect(resolveCorsHeaders("https://anything.example", "", base)["Access-Control-Allow-Origin"]).toBe("*");

    const allowed = resolveCorsHeaders(
      "https://app.example",
      "https://app.example, https://studio.example/",
      base,
    );
    expect(allowed["Access-Control-Allow-Origin"]).toBe("https://app.example");
    expect(allowed.Vary).toBe("Origin");

    const denied = resolveCorsHeaders(
      "https://evil.example",
      "https://app.example",
      base,
    );
    expect(denied["Access-Control-Allow-Origin"]).toBeUndefined();
    expect(denied.Vary).toBe("Origin");

    const NodeSqliteFactLogStore = await loadNodeStore();
    const host = createStandaloneHost({
      createStore: () => new NodeSqliteFactLogStore(":memory:"),
      readBaseHtml: async () => "<!doctype html><html><head></head><body></body></html>",
      allowedOrigins: "https://allowed.example",
    });

    const okRes = await host.handleRequest(
      new Request("http://127.0.0.1/api/health", {
        headers: { Origin: "https://allowed.example" },
      }),
    );
    expect(okRes.headers.get("Access-Control-Allow-Origin")).toBe("https://allowed.example");
    expect(okRes.headers.get("Vary")).toBe("Origin");

    const badRes = await host.handleRequest(
      new Request("http://127.0.0.1/api/health", {
        headers: { Origin: "https://evil.example" },
      }),
    );
    expect(badRes.headers.get("Access-Control-Allow-Origin")).toBeNull();
    host.closeAll();
  });

  it("SurfaceRouter slims #sc-initial-state by dropping raw events tail and registerHistory", async () => {
    const res = await handleSurfaceRequest({
      method: "GET",
      url: new URL("https://example.test/s/demo"),
      headers: new Headers(),
      adapters: [
        {
          appId: "site",
          adapter: {
            shellId: "site",
            routePrefix: "/s",
            resolveMeta: () => ({ title: "Demo Site", description: "Test" }),
          },
        },
      ],
      loadCellSurface: async () => ({
        authorized: true,
        authenticated: false,
        state: {
          cellId: "demo",
          eventsTotal: 42,
          events: [{ seq: 1, id: "e1", payload: { body: "x".repeat(50_000) } }],
          schema: {
            apps: [],
            entities: {},
            intents: {},
            registers: {},
            shells: [],
            mcpTools: [],
          } as never,
          projection: {
            entities: { "demo.item": { i1: { id: "i1", entityId: "demo.item", data: { title: "Keep me" }, createdAt: "", updatedAt: "", createdBy: "@a", comments: [] } } },
            registers: { "demo.reg": [{ groupKey: "k", values: { n: 1 } }] },
            registerHistory: { "demo.reg": [{ eventId: "e1", data: { huge: "y".repeat(50_000) } }] },
            uiConfig: {},
            sandboxViolations: [],
            lastSeq: 42,
            eventCount: 42,
            replayedAt: "",
          } as never,
        },
      }),
      readBaseHtml: async () =>
        '<!doctype html><html><head><title>x</title></head><body><div id="view-root" class="view-root"><div class="empty-state"><p>Opening space…</p></div></div></body></html>',
    });

    expect(res).not.toBeNull();
    const html = await res!.text();
    const match = /<script id="sc-initial-state" type="application\/json">([\s\S]*?)<\/script>/.exec(html);
    expect(match).not.toBeNull();
    const hydrated = JSON.parse(match![1]);
    expect(hydrated.events).toEqual([]);
    expect(hydrated.eventsTruncated).toBe(true);
    expect(hydrated.eventsTotal).toBe(42);
    expect(hydrated.projection.registerHistory).toEqual({});
    expect(hydrated.projection.entities["demo.item"].i1.data.title).toBe("Keep me");
    expect(hydrated.projection.registers["demo.reg"]).toHaveLength(1);
    expect(html.length).toBeLessThan(5_000);
  });

  it("S3ArchiveSink.listShards skips corrupt shard JSON and SurfaceRouter redirects /tour.html -> /s/tour (301)", async () => {
    const sink = new S3ArchiveSink(
      {
        endpoint: "https://s3.example.test",
        bucket: "test-bucket",
        region: "auto",
        accessKeyId: "AKIAEXAMPLE",
        secretAccessKey: "SECRETEXAMPLE",
      },
      async (url) => {
        const m = /\/(\d+)\.shard\.json$/.exec(String(url));
        const idx = m ? Number(m[1]) : -1;
        if (idx === 1) return new Response("{not valid json", { status: 200 });
        if (idx === 2) return new Response(JSON.stringify(makeShard(2)), { status: 200 });
        return new Response("Not Found", { status: 404 });
      },
    );
    const shards = await sink.listShards("cell-a", "seg_test", 8);
    expect(shards.map((s) => s.index)).toEqual([2]);

    const redirectRes = await handleSurfaceRequest({
      method: "GET",
      url: new URL("https://example.test/tour.html"),
      headers: new Headers(),
      adapters: [
        {
          appId: "site",
          adapter: {
            shellId: "site",
            routePrefix: "/s",
            resolveMeta: () => ({ title: "Demo" }),
          },
        },
      ],
      loadCellSurface: async () => ({ authorized: false, status: 404 }),
      readBaseHtml: async () => null,
    });
    expect(redirectRes?.status).toBe(301);
    expect(redirectRes?.headers.get("Location")).toBe("https://example.test/s/tour");
  });
});

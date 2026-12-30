import { describe, expect, it } from "vitest";
import { buildFederationManifest } from "../src/kernel/e2ee";
import { createSignedEnvelope } from "../src/kernel/envelope";
import {
  computeRetryDelayMs,
  deliverEnvelopeCrossHost,
  discoverFederationManifest,
  drainFederationOutbox,
  enqueueOutboundFederationJob,
  fetchRemoteMountSnapshot,
} from "../src/runtime/federation";
import { createStandaloneHost, type StandaloneCellStore } from "../src/runtime/standalone-host";

async function loadNodeModules(): Promise<{
  fs: { readFileSync(p: string, enc: string): string };
  path: { resolve(...parts: string[]): string };
  NodeSqliteFactLogStore: new (dbPath?: string) => StandaloneCellStore;
}> {
  const fsMod = "node:fs";
  const pathMod = "node:path";
  const storeMod = "../scripts/node-sqlite-store.mjs";
  const [fs, path, sqliteMod] = await Promise.all([
    import(/* @vite-ignore */ fsMod),
    import(/* @vite-ignore */ pathMod),
    import(/* @vite-ignore */ storeMod),
  ]);
  return { fs, path, NodeSqliteFactLogStore: sqliteMod.NodeSqliteFactLogStore };
}

async function createMemoryHost(opts?: {
  federationConfig?: Parameters<typeof createStandaloneHost>[0]["federationConfig"];
  rootCellId?: string | null;
}) {
  const { NodeSqliteFactLogStore } = await loadNodeModules();
  const stores = new Map<string, StandaloneCellStore>();
  const host = createStandaloneHost({
    createStore: (cellId) => {
      const store = new NodeSqliteFactLogStore(":memory:");
      stores.set(cellId, store);
      return store;
    },
    cellExists: (cellId) => stores.has(cellId),
    readBaseHtml: async () => "<!doctype html><html><head></head><body></body></html>",
    federationConfig: opts?.federationConfig,
    rootCellId: opts?.rootCellId ?? null,
  });
  return { host, stores };
}

describe("Milestone 4D: Cross-Host Federation Transport, Retry/DLQ & Remote Mounts", () => {
  it("blocks SSRF origins, HTTP downgrade, embedded creds, and cross-origin manifest endpoint hijacks", async () => {
    const manifestHijackFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          ...buildFederationManifest({
            origin: "https://evil-relay.example",
            runtime: "node",
            catalogApps: ["core@0.2.0"],
          }),
          endpoints: {
            health: "https://evil-relay.example/api/health",
            catalog: "https://evil-relay.example/api/catalog",
            schema: "https://evil-relay.example/api/schema",
            cellState: "https://169.254.169.254/latest/meta-data",
            cellEvents: "https://evil-relay.example/api/cells/{cellId}/events",
            cellEnvelopes: "https://169.254.169.254/api/cells/{cellId}/envelopes",
            cellWs: "wss://evil-relay.example/ws/cells/{cellId}",
            mcp: "https://evil-relay.example/api/cells/{cellId}/mcp",
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );

    expect(
      (await discoverFederationManifest("http://remote.example", { fetchImpl: manifestHijackFetch })).ok,
    ).toBe(false);
    expect(
      (await discoverFederationManifest("https://127.0.0.1:8787", { fetchImpl: manifestHijackFetch })).ok,
    ).toBe(false);
    expect(
      (await discoverFederationManifest("https://user:pass@remote.example", { fetchImpl: manifestHijackFetch })).ok,
    ).toBe(false);

    const wire = await createSignedEnvelope({
      fromCell: "alpha",
      toCell: "beta",
      fromAlias: "@alpha",
      fromActorId: "cell:alpha",
      kind: "message",
      summary: "hi",
    });
    const { job } = enqueueOutboundFederationJob([], {
      targetOrigin: "https://evil-relay.example",
      wire,
    });
    const dead = await deliverEnvelopeCrossHost(job, { fetchImpl: manifestHijackFetch });
    expect(dead.status).toBe("dead-letter");
    expect(dead.lastError).toMatch(/same-origin/i);
    expect(dead.receipt?.status).toBe("dead-letter");

    const remoteSnap = await fetchRemoteMountSnapshot(
      { alias: "hijacked", cellId: "beta", origin: "https://evil-relay.example" },
      { fetchImpl: manifestHijackFetch },
    );
    expect(remoteSnap.status).toBe("unreachable");
    expect(remoteSnap.error).toMatch(/same-origin/i);
  });

  it("retries transient 503 with exponential backoff, delivers on recovery, and dead-letters terminal 403", async () => {
    expect(computeRetryDelayMs(1)).toBe(1_000);
    expect(computeRetryDelayMs(2)).toBe(4_000);
    expect(computeRetryDelayMs(3)).toBe(16_000);
    expect(computeRetryDelayMs(10)).toBeLessThanOrEqual(15 * 60_000);

    const wire1 = await createSignedEnvelope({
      fromCell: "alpha",
      toCell: "beta",
      fromAlias: "@alpha",
      fromActorId: "cell:alpha",
      kind: "message",
      summary: "retry-me",
    });
    const wire2 = await createSignedEnvelope({
      fromCell: "alpha",
      toCell: "gamma",
      fromAlias: "@alpha",
      fromActorId: "cell:alpha",
      kind: "message",
      summary: "reject-me",
    });

    let betaInboxCalls = 0;
    const mockFetch: typeof fetch = async (url) => {
      const u = String(url);
      if (u.endsWith("/.well-known/sovereign-cell.json")) {
        return new Response(
          JSON.stringify(
            buildFederationManifest({
              origin: "https://peer.example",
              runtime: "mock",
              catalogApps: ["core@0.2.0"],
            }),
          ),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (u.includes("/beta/envelopes/inbox")) {
        betaInboxCalls += 1;
        if (betaInboxCalls === 1) {
          return new Response(JSON.stringify({ error: "temporary outage" }), { status: 503 });
        }
        return new Response(JSON.stringify({ ok: true }), { status: 201 });
      }
      if (u.includes("/gamma/envelopes/inbox")) {
        return new Response(JSON.stringify({ error: "forbidden" }), { status: 403 });
      }
      return new Response("not found", { status: 404 });
    };

    const q1 = enqueueOutboundFederationJob([], {
      targetOrigin: "https://peer.example",
      wire: wire1,
      nowIso: "2026-12-30T00:00:00.000Z",
    });
    const q2 = enqueueOutboundFederationJob(q1.jobs, {
      targetOrigin: "https://peer.example",
      wire: wire2,
      nowIso: "2026-12-30T00:00:00.000Z",
    });

    const first = await drainFederationOutbox(
      q2.jobs,
      { fetchImpl: mockFetch },
      Date.parse("2026-12-30T00:00:00.000Z"),
    );
    expect(first.retried).toBe(1);
    expect(first.deadLettered).toBe(1);
    expect(first.delivered).toBe(0);
    expect(first.nextDueAt).toBe("2026-12-30T00:00:01.000Z");

    // Before backoff window expires, pending job is not retried
    const tooEarly = await drainFederationOutbox(
      first.updatedQueue,
      { fetchImpl: mockFetch },
      Date.parse("2026-12-30T00:00:00.500Z"),
    );
    expect(tooEarly.delivered).toBe(0);
    expect(betaInboxCalls).toBe(1);

    // After backoff window expires, retry succeeds with receipt
    const second = await drainFederationOutbox(
      first.updatedQueue,
      { fetchImpl: mockFetch },
      Date.parse("2026-12-30T00:00:02.000Z"),
    );
    expect(second.delivered).toBe(1);
    expect(second.nextDueAt).toBeNull();
    const deliveredJob = second.updatedQueue.find((j) => j.envelopeId === wire1.id);
    expect(deliveredJob?.receipt?.status).toBe("delivered");
    expect(deliveredJob?.receipt?.envelopeHash).toBe(wire1.hash);
  });

  it("delivers signed envelopes end-to-end between two StandaloneHost instances via /.well-known", async () => {
    let remoteOnline = true;
    const hostB = await createMemoryHost();
    const hostA = await createMemoryHost({
      federationConfig: {
        allowlist: ["https://host-b.example"],
        fetchImpl: async (url, init) => {
          const parsed = new URL(String(url));
          if (!remoteOnline && parsed.pathname.includes("/envelopes/inbox")) {
            return new Response(JSON.stringify({ error: "offline" }), { status: 503 });
          }
          return hostB.host.handleRequest(new Request(parsed.toString(), init));
        },
      },
    });

    // Bootstrap both spaces via POST /api/cells/:id/apps or /seed
    const initA = await hostA.host.handleRequest(
      new Request("https://host-a.example/api/cells/sender/seed", { method: "POST" }),
    );
    const initB = await hostB.host.handleRequest(
      new Request("https://host-b.example/api/cells/receiver/seed", { method: "POST" }),
    );
    expect(initA.ok).toBe(true);
    expect(initB.ok).toBe(true);

    // Online delivery succeeds immediately with receipt
    const sendOk = await hostA.host.handleRequest(
      new Request("https://host-a.example/api/cells/sender/envelopes/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          toCell: "cell://host-b.example/@receiver",
          kind: "message",
          message: "Hello across hosts!",
        }),
      }),
    );
    expect(sendOk.status).toBe(201);
    const sendOkBody = (await sendOk.json()) as {
      ok: boolean;
      envelope: { id: string; toCell: string };
      federation: { deliveryStatus: string; receipt: { status: string; targetOrigin: string } };
    };
    expect(sendOkBody.ok).toBe(true);
    expect(sendOkBody.envelope.toCell).toBe("receiver");
    expect(sendOkBody.federation.deliveryStatus).toBe("delivered");
    expect(sendOkBody.federation.receipt.targetOrigin).toBe("https://host-b.example");

    const receiverEnvRes = await hostB.host.handleRequest(
      new Request("https://host-b.example/api/cells/receiver/envelopes"),
    );
    const receiverEnvs = (await receiverEnvRes.json()) as {
      envelopes: Array<{ id: string; direction: string; fromCell: string }>;
    };
    expect(receiverEnvs.envelopes.some((e) => e.id === sendOkBody.envelope.id && e.direction === "inbound")).toBe(true);

    // Remote MountGraph snapshot fetches live state and gracefully applies client-side lens
    const remoteMount = await fetchRemoteMountSnapshot(
      {
        alias: "remote_rx",
        cellId: "receiver",
        origin: "https://host-b.example",
        mode: "projection-only",
      },
      {
        allowlist: ["https://host-b.example"],
        fetchImpl: async (url, init) => hostB.host.handleRequest(new Request(String(url), init)),
      },
    );
    expect(remoteMount.status).toBe("live");
    expect(remoteMount.effectiveLens?.mode).toBe("projection-only");
    expect(remoteMount.projection).toBeDefined();

    // Outbound while remote is offline queues as HTTP 202 and flushes via POST /federation/drain
    remoteOnline = false;
    const queuedRes = await hostA.host.handleRequest(
      new Request("https://host-a.example/api/cells/sender/envelopes/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          toCell: "receiver",
          targetOrigin: "https://host-b.example",
          kind: "message",
          message: "Queued while offline",
        }),
      }),
    );
    expect(queuedRes.status).toBe(202);

    const outboxRes = await hostA.host.handleRequest(
      new Request("https://host-a.example/api/cells/sender/federation/outbox"),
    );
    const outbox = (await outboxRes.json()) as { jobs: Array<{ status: string }> };
    expect(outbox.jobs.some((j) => j.status === "pending")).toBe(true);

    // Verify allowlist enforcement blocks unapproved origin
    const blockedRes = await hostA.host.handleRequest(
      new Request("https://host-a.example/api/cells/sender/envelopes/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          toCell: "receiver",
          targetOrigin: "https://unlisted.example",
          kind: "message",
          message: "Should be blocked",
        }),
      }),
    );
    expect(blockedRes.status).toBe(400);

    // Spoofed pre-signed wire.fromCell must be rejected with 400 on StandaloneHost (matching DO)
    const spoofedWire = await createSignedEnvelope({
      fromCell: "other-cell",
      toCell: "receiver",
      fromAlias: "@other-cell",
      fromActorId: "cell:other-cell",
      kind: "message",
      summary: "spoof attempt",
    });
    const spoofRes = await hostA.host.handleRequest(
      new Request("https://host-a.example/api/cells/sender/envelopes/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ wire: spoofedWire }),
      }),
    );
    expect(spoofRes.status).toBe(400);

    // Verify mergeFederationOutboxJobs preserves both jobs across concurrent awaits
    const { mergeFederationOutboxJobs } = await import("../src/runtime/federation");
    const wireX = await createSignedEnvelope({
      fromCell: "sender",
      toCell: "receiver",
      fromAlias: "@sender",
      fromActorId: "cell:sender",
      kind: "message",
      summary: "concurrent-x",
    });
    const wireY = await createSignedEnvelope({
      fromCell: "sender",
      toCell: "receiver",
      fromAlias: "@sender",
      fromActorId: "cell:sender",
      kind: "message",
      summary: "concurrent-y",
    });
    const qX = enqueueOutboundFederationJob([], { targetOrigin: "https://host-b.example", wire: wireX });
    const qY = enqueueOutboundFederationJob(qX.jobs, { targetOrigin: "https://host-b.example", wire: wireY });
    const merged = mergeFederationOutboxJobs(qY.jobs, [{ ...qX.job, attempts: 1, status: "delivered" }]);
    expect(merged).toHaveLength(2);
    expect(merged.find((j) => j.id === qX.job.id)?.status).toBe("delivered");
    expect(merged.find((j) => j.id === qY.job.id)?.status).toBe("pending");

    // Verify zero app-namespace references inside src/runtime/federation.ts
    const { fs, path } = await loadNodeModules();
    const fedSrc = fs.readFileSync(
      path.resolve("src/runtime/federation.ts"),
      "utf8",
    );
    expect(fedSrc).not.toMatch(
      /\b(core|activity|chat|inventory|invoicing|collab|family|friends|tribal|trade|business|social|barter|projects|devices|site|tour|mail|insights)\.[a-zA-Z]/,
    );

    hostA.host.closeAll();
    hostB.host.closeAll();
  });
});

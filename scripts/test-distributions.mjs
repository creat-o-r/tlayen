#!/usr/bin/env node
/**
 * Dual-Host Live Distribution Matrix E2E Runner
 *
 * Boots BOTH real sovereign hosts side-by-side:
 *   1. Cloudflare Workers + SQLite Durable Objects (`wrangler dev` / `workerd` + `env.ASSETS`)
 *   2. Standalone Node 22 + persistent `node:sqlite` (`scripts/dev-local.mjs`)
 *
 * Exercises live HTTP, WebSockets, Web Surface SSR (`/s/:cellId`, `sitemap.xml`, `feed.json`),
 * concurrent write mutex, `"public-read"` mode, algebraic `ScopeLens` (`register-only` + `excludeFields`),
 * cursor-paginated `GET /events`, multi-Cell `MountGraph` / `ViewKernel` composition + graceful degradation,
 * cross-Cell signed Envelopes, and bidirectional verified Export <-> Import (`Cloudflare DO` <-> `Node SQLite`).
 */

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import WebSocket from "ws";
import { archiveBundleToDir } from "./archive-shards.mjs";
import { createLocalDevServer } from "./dev-local.mjs";
import { recoverBundleFromArchiveDir } from "./recover-cell.mjs";
import { scrubArchiveDirs } from "./scrub-archives.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      const port = typeof addr === "object" && addr ? addr.port : 0;
      srv.close(() => resolve(port));
    });
  });
}

async function loadKernelHelpers() {
  const entrySource = `
    export { generateHandleSigningKeyPair, signIntentClaim } from "./src/kernel/identity.ts";
    export { mintSignedCapabilityGrant } from "./src/kernel/access.ts";
    export { composeMountedView, resolveWriteRoute } from "./src/kernel/view-kernel.ts";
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
}

async function apiJson(baseUrl, relPath, { method = "GET", body, headers = {} } = {}) {
  const reqHeaders = { ...headers };
  let payload;
  if (body !== undefined) {
    reqHeaders["Content-Type"] = "application/json";
    payload = typeof body === "string" ? body : JSON.stringify(body);
  }
  const res = await fetch(`${baseUrl}${relPath}`, { method, headers: reqHeaders, body: payload });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, headers: res.headers, text, json };
}

async function waitForServer(baseUrl, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(`${baseUrl}/api/cells/health-probe/state`);
      if (r.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Server at ${baseUrl} did not become ready within ${timeoutMs}ms`);
}

function startWranglerHost(port, persistDir) {
  const logs = [];
  const wranglerBin = path.join(ROOT, "node_modules", "wrangler", "bin", "wrangler.js");
  const child = spawn(
    process.execPath,
    [wranglerBin, "dev", "--port", String(port), "--ip", "127.0.0.1", "--persist-to", persistDir],
    {
      cwd: ROOT,
      detached: true,
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, CI: "true", NO_D1_WARNING: "true" },
    },
  );
  child.stdout.on("data", (d) => logs.push(String(d)));
  child.stderr.on("data", (d) => logs.push(String(d)));
  const killGroup = (sig) => {
    try {
      if (child.pid) process.kill(-child.pid, sig);
    } catch {
      try {
        child.kill(sig);
      } catch {
        // ignore
      }
    }
  };
  return {
    child,
    logs,
    async stop() {
      if (child.exitCode === null) {
        killGroup("SIGTERM");
        await new Promise((resolve) => {
          const timer = setTimeout(() => {
            killGroup("SIGKILL");
            resolve();
          }, 2500);
          child.once("exit", () => {
            clearTimeout(timer);
            resolve();
          });
        });
      }
    },
  };
}

function startBunHost(port, dataDir) {
  const logs = [];
  const child = spawn("bun", ["run", path.join(ROOT, "scripts", "dev-bun.ts")], {
    cwd: ROOT,
    detached: true,
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, PORT: String(port), TLAYEN_DATA_DIR: dataDir },
  });
  child.stdout.on("data", (d) => logs.push(String(d)));
  child.stderr.on("data", (d) => logs.push(String(d)));
  const killGroup = (sig) => {
    try {
      if (child.pid) process.kill(-child.pid, sig);
    } catch {
      try {
        child.kill(sig);
      } catch {
        // ignore
      }
    }
  };
  return {
    child,
    logs,
    async stop() {
      if (child.exitCode === null) {
        killGroup("SIGTERM");
        await new Promise((resolve) => {
          const timer = setTimeout(() => {
            killGroup("SIGKILL");
            resolve();
          }, 2500);
          child.once("exit", () => {
            clearTimeout(timer);
            resolve();
          });
        });
      }
    },
  };
}

async function runHostDistributionSuite({ label, prefix, baseUrl, supportsFullSsr, kernel }) {
  const passed = [];
  const step = async (name, fn) => {
    const t0 = Date.now();
    await fn();
    const dt = Date.now() - t0;
    passed.push({ name, dt });
    console.log(`  ✓ [${label}] ${name} (${dt}ms)`);
  };

  // 1. Solo Sovereign Cell + Concurrent Write Stress + Untrusted __eventId Guard
  await step("1. Solo Cell: concurrent writes (no chain forks) + untrusted __eventId blocked", async () => {
    const cellId = `${prefix}-solo`;
    const inst = await apiJson(baseUrl, `/api/cells/${cellId}/intents`, {
      method: "POST",
      body: {
        intentId: "kernel.installApp",
        payload: { appId: "collab", autoInstallDeps: true },
        actor: { id: "u-1", alias: "@steward", role: "owner" },
      },
    });
    assert.equal(inst.status, 201, `installApp failed: ${inst.text}`);

    // Fire 8 concurrent writes simultaneously over real HTTP
    const writes = await Promise.all(
      Array.from({ length: 8 }, (_, idx) =>
        apiJson(baseUrl, `/api/cells/${cellId}/intents`, {
          method: "POST",
          body: {
            intentId: "collab.createNote",
            effectiveDate: "2026-07-01",
            payload: {
              __eventId: `forged-id-${idx}`,
              alias: `#burst-${idx + 1}`,
              tag: "ops",
              content: `Concurrent note ${idx + 1}`,
            },
            actor: { id: "u-1", alias: "@steward", role: "owner" },
          },
        }),
      ),
    );
    for (const w of writes) {
      assert.equal(w.status, 201, `Concurrent write failed: ${w.text}`);
      assert.ok(
        !String(w.json?.event?.id ?? "").startsWith("forged-id-"),
        `Client __eventId should be ignored on external HTTP transport, got ${w.json?.event?.id}`,
      );
    }

    const state = await apiJson(baseUrl, `/api/cells/${cellId}/state`);
    assert.equal(state.status, 200);
    assert.equal(state.json.chain.valid, true, `Chain invalid after concurrent burst: ${state.json.chain.reason}`);
    assert.equal(Object.keys(state.json.projection.entities["collab.note"] ?? {}).length, 8);
  });

  // 2. Public-Read Living Website + Edge SSR (/s/:cellId, sitemap.xml, feed.json)
  await step("2. Public-Read Web Distribution + Live SSR surface check", async () => {
    const cellId = `${prefix}-web`;
    const inst = await apiJson(baseUrl, `/api/cells/${cellId}/intents`, {
      method: "POST",
      body: {
        intentId: "kernel.installApp",
        payload: { appId: "site", autoInstallDeps: true },
        actor: { id: "u-1", alias: "@steward", role: "owner" },
      },
    });
    assert.equal(inst.status, 201, `site install failed: ${inst.text}`);

    const pageRes = await apiJson(baseUrl, `/api/cells/${cellId}/intents`, {
      method: "POST",
      body: {
        intentId: "site.createPage",
        effectiveDate: "2026-07-02",
        payload: {
          alias: "#home",
          slug: "home",
          headline: "Sovereign Distribution Portal",
          tagline: "Live public-read web surface",
          theme: "editorial",
          status: "published",
        },
        actor: { id: "u-1", alias: "@steward", role: "owner" },
      },
    });
    assert.equal(pageRes.status, 201, `site.createPage failed: ${pageRes.text}`);

    // Mint admin token & switch to public-read
    const tokRes = await apiJson(baseUrl, `/api/cells/${cellId}/tokens`, {
      method: "POST",
      body: { label: "@steward", scopes: ["read", "write", "admin"] },
    });
    assert.equal(tokRes.status, 201, `create token failed: ${tokRes.text}`);
    const adminToken = tokRes.json.secret;
    assert.ok(typeof adminToken === "string" && adminToken.startsWith("sc_"), "Expected raw admin token secret");

    const modeRes = await apiJson(baseUrl, `/api/cells/${cellId}/access`, {
      method: "POST",
      headers: { Authorization: `Bearer ${adminToken}` },
      body: { accessMode: "public-read" },
    });
    assert.equal(modeRes.status, 200, `setAccessMode(public-read) failed: ${modeRes.text}`);
    assert.equal(modeRes.json.accessMode, "public-read");

    // Anonymous read MUST succeed
    const anonState = await apiJson(baseUrl, `/api/cells/${cellId}/state`);
    assert.equal(anonState.status, 200, `Anonymous read should succeed in public-read mode: ${anonState.text}`);

    // Anonymous write MUST be rejected (401)
    const anonWrite = await apiJson(baseUrl, `/api/cells/${cellId}/intents`, {
      method: "POST",
      body: {
        intentId: "site.createPage",
        payload: {
          alias: "#spam",
          slug: "spam",
          headline: "Spam",
          theme: "editorial",
          status: "published",
        },
        actor: { id: "anon", alias: "@anon", role: "member" },
      },
    });
    assert.equal(anonWrite.status, 401, `Anonymous write must be 401 in public-read mode, got ${anonWrite.status}`);

    // Authenticated write MUST succeed
    const authedWrite = await apiJson(baseUrl, `/api/cells/${cellId}/intents`, {
      method: "POST",
      headers: { Authorization: `Bearer ${adminToken}` },
      body: {
        intentId: "site.createPage",
        effectiveDate: "2026-07-03",
        payload: {
          alias: "#about",
          slug: "about",
          headline: "About This Distribution",
          tagline: "Published with admin credential.",
          theme: "editorial",
          status: "published",
        },
        actor: { id: "u-1", alias: "@steward", role: "owner" },
      },
    });
    assert.equal(authedWrite.status, 201, `Authed write failed: ${authedWrite.text}`);

    // Live Web Surface HTML check (/s/:cellId)
    const htmlRes = await fetch(`${baseUrl}/s/${cellId}`);
    assert.equal(htmlRes.status, 200, `GET /s/${cellId} returned ${htmlRes.status}`);
    const html = await htmlRes.text();
    assert.ok(html.includes("<html") || html.includes("<!doctype html"), "Expected HTML document from /s/:cellId");
    if (supportsFullSsr) {
      // Full SSR injects semantic title + prehydrated state + sitemap & feed
      assert.ok(
        html.includes("Sovereign Distribution Portal") || html.includes("sc-initial-state"),
        `${label} SSR /s/:cellId should embed page title or prehydrated state`,
      );
      const sitemapRes = await fetch(`${baseUrl}/s/${cellId}/sitemap.xml`);
      assert.equal(sitemapRes.status, 200, `sitemap.xml failed: ${sitemapRes.status}`);
      const sitemapXml = await sitemapRes.text();
      assert.ok(sitemapXml.includes("<urlset"), "Expected valid XML urlset from sitemap.xml");

      const feedRes = await fetch(`${baseUrl}/s/${cellId}/feed.json`);
      assert.equal(feedRes.status, 200, `feed.json failed: ${feedRes.status}`);
      const feedJson = await feedRes.json();
      assert.ok(Array.isArray(feedJson.items) && feedJson.items.length >= 1, "Expected JSON Feed items");
    }
  });

  // 3. Algebraic ScopeLens (register-only + excludeFields) + Cursor-Paginated GET /events
  await step("3. Algebraic ScopeLens (register-only + excludeFields) + cursor-paginated /events", async () => {
    const cellId = `${prefix}-lens`;
    const stewardKeys = await kernel.generateHandleSigningKeyPair();

    await apiJson(baseUrl, `/api/cells/${cellId}/intents`, {
      method: "POST",
      body: {
        intentId: "kernel.installApp",
        payload: { appId: "tour", autoInstallDeps: true },
        actor: { id: stewardKeys.did, alias: "@steward", role: "owner" },
      },
    });
    const dispatchSigned = async (intentId, effectiveDate, payload) => {
      const sig = await kernel.signIntentClaim(stewardKeys.privateKey, {
        cellId,
        intentId,
        effectiveDate,
        actorId: stewardKeys.did,
        actorAlias: "@steward",
        payload,
      });
      return apiJson(baseUrl, `/api/cells/${cellId}/intents`, {
        method: "POST",
        body: {
          intentId,
          effectiveDate,
          payload,
          actor: { id: stewardKeys.did, alias: "@steward", role: "owner", pubKey: stewardKeys.pubKeyToken },
          actorPubKey: stewardKeys.pubKeyToken,
          actorSig: sig,
        },
      });
    };

    // Bind steward signing key on core.contact with ECDSA proof-of-possession so scgrant_ issuer is trusted
    const contactRes = await dispatchSigned("core.createContact", "2027-01-01", {
      alias: "@steward",
      type: "peer",
      signingPubKey: stewardKeys.pubKeyToken,
    });
    assert.equal(contactRes.status, 201, `bind steward contact failed: ${contactRes.text}`);

    const legRes = await dispatchSigned("tour.createLeg", "2027-01-10", {
      alias: "#leg-1",
      title: "Northland",
      island: "North Island",
      datesText: "Feb 1–5",
      startDate: "2027-02-01",
      endDate: "2027-02-05",
    });
    assert.equal(legRes.status, 201, `createLeg failed: ${legRes.text}`);
    const legId = legRes.json.event.id;

    const stopRes = await dispatchSigned("tour.createStop", "2027-02-01", {
      legRef: legId,
      alias: "#kerikeri",
      title: "Kerikeri Orchard",
      region: "Northland",
      town: "Kerikeri",
      datesText: "Feb 1–2",
      startDate: "2027-02-01",
      endDate: "2027-02-02",
      stewardAlias: "@steward",
      bankAccountNumber: "02-9999-9999999-00",
      arrivalSecrets: "Gate 4242",
    });
    assert.equal(stopRes.status, 201, `createStop failed: ${stopRes.text}`);

    // Cursor pagination over GET /events
    const p1 = await apiJson(baseUrl, `/api/cells/${cellId}/events?limit=2`);
    assert.equal(p1.status, 200, `GET /events failed: ${p1.text}`);
    assert.equal(p1.json.events.length, 2);
    assert.equal(p1.json.hasMore, true);
    assert.ok(p1.json.nextAfterSeq >= 2);

    const p2 = await apiJson(baseUrl, `/api/cells/${cellId}/events?afterSeq=${p1.json.nextAfterSeq}&limit=50`);
    assert.equal(p2.status, 200);
    assert.equal(p2.json.hasMore, false);
    assert.equal(p1.json.events.length + p2.json.events.length, p1.json.totalCount);

    // Mint register-only scgrant_ -> ZERO entities and ZERO raw events leaked!
    const regGrant = await kernel.mintSignedCapabilityGrant(stewardKeys.privateKey, {
      cellId,
      issPubKey: stewardKeys.pubKeyToken,
      issAlias: "@steward",
      sub: "@public-counter",
      scopes: ["read"],
      lens: { mode: "register-only" },
    });
    const regState = await apiJson(baseUrl, `/api/cells/${cellId}/state`, {
      headers: { Authorization: `Bearer ${regGrant}` },
    });
    assert.equal(regState.status, 200, `register-only state failed: ${regState.text}`);
    assert.deepEqual(Object.keys(regState.json.projection.entities), []);
    assert.ok(Object.keys(regState.json.schema.registers).length > 0);

    const regEvents = await apiJson(baseUrl, `/api/cells/${cellId}/events?limit=50`, {
      headers: { Authorization: `Bearer ${regGrant}` },
    });
    assert.equal(regEvents.status, 200);
    assert.deepEqual(regEvents.json.events, []);

    // Mint field-redacted scgrant_ -> strips bankAccountNumber and arrivalSecrets
    const redactGrant = await kernel.mintSignedCapabilityGrant(stewardKeys.privateKey, {
      cellId,
      issPubKey: stewardKeys.pubKeyToken,
      issAlias: "@steward",
      sub: "@visitor",
      scopes: ["read"],
      lens: {
        entities: ["tour.stop"],
        excludeFields: { "tour.stop": ["bankAccountNumber", "arrivalSecrets"] },
      },
    });
    const redactState = await apiJson(baseUrl, `/api/cells/${cellId}/state`, {
      headers: { Authorization: `Bearer ${redactGrant}` },
    });
    assert.equal(redactState.status, 200);
    const stops = Object.values(redactState.json.projection.entities["tour.stop"] ?? {});
    assert.equal(stops.length, 1);
    assert.equal(stops[0].data.title, "Kerikeri Orchard");
    assert.equal(stops[0].data.bankAccountNumber, undefined);
    assert.equal(stops[0].data.arrivalSecrets, undefined);
  });

  // 4. Multi-Cell MountGraph / ViewKernel Composition (Hub + Host + Offline Degraded + Write Routing)
  await step("4. Multi-Cell Topology: 3-Cell MountGraph join, rollup, offline stub & write route", async () => {
    const hubId = `${prefix}-hub`;
    const hostId = `${prefix}-host`;

    for (const cid of [hubId, hostId]) {
      const r = await apiJson(baseUrl, `/api/cells/${cid}/intents`, {
        method: "POST",
        body: {
          intentId: "kernel.installApp",
          payload: { appId: "tour", autoInstallDeps: true },
          actor: { id: "u-1", alias: "@steward", role: "owner" },
        },
      });
      assert.equal(r.status, 201);
    }

    const hubLeg = await apiJson(baseUrl, `/api/cells/${hubId}/intents`, {
      method: "POST",
      body: {
        intentId: "tour.createLeg",
        effectiveDate: "2027-01-10",
        payload: {
          alias: "#leg-north",
          title: "Northland",
          island: "North Island",
          datesText: "Feb 1–5",
          startDate: "2027-02-01",
          endDate: "2027-02-05",
        },
        actor: { id: "u-1", alias: "@steward", role: "owner" },
      },
    });
    const hubStop = await apiJson(baseUrl, `/api/cells/${hubId}/intents`, {
      method: "POST",
      body: {
        intentId: "tour.createStop",
        effectiveDate: "2027-02-01",
        payload: {
          legRef: hubLeg.json.event.id,
          alias: "#raglan",
          title: "Raglan Food Forest",
          region: "Waikato",
          town: "Raglan",
          datesText: "Feb 4–5",
          startDate: "2027-02-04",
          endDate: "2027-02-05",
          stewardAlias: "@raglan",
        },
        actor: { id: "u-1", alias: "@steward", role: "owner" },
      },
    });
    assert.equal(hubStop.status, 201);

    const hostLeg = await apiJson(baseUrl, `/api/cells/${hostId}/intents`, {
      method: "POST",
      body: {
        intentId: "tour.createLeg",
        effectiveDate: "2027-01-10",
        payload: {
          alias: "#leg-north",
          title: "Northland",
          island: "North Island",
          datesText: "Feb 1–5",
          startDate: "2027-02-01",
          endDate: "2027-02-05",
        },
        actor: { id: "u-1", alias: "@raglan", role: "owner" },
      },
    });
    const hostStop = await apiJson(baseUrl, `/api/cells/${hostId}/intents`, {
      method: "POST",
      body: {
        intentId: "tour.createStop",
        effectiveDate: "2027-02-01",
        payload: {
          legRef: hostLeg.json.event.id,
          alias: "#raglan",
          title: "Raglan Food Forest",
          region: "Waikato",
          town: "Raglan",
          datesText: "Feb 4–5",
          startDate: "2027-02-04",
          endDate: "2027-02-05",
          stewardAlias: "@raglan",
        },
        actor: { id: "u-1", alias: "@raglan", role: "owner" },
      },
    });
    const bk1 = await apiJson(baseUrl, `/api/cells/${hostId}/intents`, {
      method: "POST",
      body: {
        intentId: "tour.createBooking",
        effectiveDate: "2027-02-02",
        payload: {
          alias: "PASS-R1",
          stopRef: hostStop.json.event.id,
          guestAlias: "@maya",
          guestEmail: "maya@secret.nz",
          partySize: 3,
          totalNzdDue: 150,
        },
        actor: { id: "u-1", alias: "@raglan", role: "owner" },
      },
    });
    assert.equal(bk1.status, 201);

    // Fetch live states from both sovereign Cells and compose via ViewKernel
    const [hubState, hostState] = await Promise.all([
      apiJson(baseUrl, `/api/cells/${hubId}/state`),
      apiJson(baseUrl, `/api/cells/${hostId}/state`),
    ]);

    const viewSpec = {
      id: "view.live-tour",
      title: "Live Multi-Cell Tour",
      mounts: [
        { alias: "hub", cellId: hubId, required: true },
        {
          alias: "host",
          cellId: hostId,
          lens: { excludeFields: { "tour.booking": ["guestEmail"] } },
        },
        { alias: "offlineHost", cellId: `${prefix}-offline`, required: false },
      ],
      joins: [
        {
          id: "join.stops",
          leftMount: "hub",
          leftEntityId: "tour.stop",
          leftField: "alias",
          rightMount: "host",
          rightEntityId: "tour.stop",
          rightField: "alias",
          asField: "hostMirror",
          cardinality: "one",
        },
      ],
      rollups: [
        {
          id: "rollup.guests",
          sourceMounts: ["host", "offlineHost"],
          entityId: "tour.booking",
          field: "partySize",
          op: "sum",
        },
      ],
      writeRoutes: [
        {
          id: "route.book",
          actionLabel: "Request Spot",
          targetMount: "host",
          intentId: "tour.createBooking",
          envelopeKind: "booking",
          receiptMount: "hub",
        },
      ],
    };

    const snapshots = [
      {
        alias: "hub",
        cellId: hubId,
        status: "live",
        schema: hubState.json.schema,
        projection: hubState.json.projection,
        scopes: ["read"],
      },
      {
        alias: "host",
        cellId: hostId,
        status: "live",
        schema: hostState.json.schema,
        projection: hostState.json.projection,
        scopes: ["read"],
      },
      { alias: "offlineHost", cellId: `${prefix}-offline`, status: "unreachable", error: "Offline" },
    ];

    const composed = kernel.composeMountedView(viewSpec, snapshots);
    assert.equal(composed.healthy, true);
    assert.equal(composed.partial, true);
    assert.equal(composed.rollups["rollup.guests"].total, 3);
    assert.deepEqual(composed.rollups["rollup.guests"].missingMounts, ["offlineHost"]);

    const hostBookings = Object.values(composed.byMount.host["tour.booking"] ?? {});
    assert.equal(hostBookings.length, 1);
    assert.equal(hostBookings[0].data.guestEmail, undefined);

    const routePlan = kernel.resolveWriteRoute(viewSpec, "route.book", snapshots);
    assert.equal(routePlan.ok, true);
    assert.equal(routePlan.mode, "signed-envelope");
  });

  // 5. Real-Time WebSocket Update Verification
  await step("5. Realtime WebSocket push on live intent dispatch", async () => {
    const cellId = `${prefix}-ws`;
    await apiJson(baseUrl, `/api/cells/${cellId}/intents`, {
      method: "POST",
      body: {
        intentId: "kernel.installApp",
        payload: { appId: "collab", autoInstallDeps: true },
        actor: { id: "u-1", alias: "@steward", role: "owner" },
      },
    });

    const wsUrl = baseUrl.replace(/^http/, "ws") + `/ws/cells/${cellId}?alias=@watcher`;
    const ws = new WebSocket(wsUrl);
    const received = [];

    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("WS open/sync timeout")), 6000);
      ws.on("error", (err) => {
        clearTimeout(timer);
        reject(err);
      });
      ws.on("message", (buf) => {
        const msg = JSON.parse(String(buf));
        received.push(msg);
        if (msg.type === "cell:sync" || msg.type === "cell:init") {
          clearTimeout(timer);
          resolve();
        }
      });
    });

    const updatePromise = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("WS cell:update timeout")), 6000);
      const onMsg = (buf) => {
        const msg = JSON.parse(String(buf));
        if (msg.type === "cell:update" && msg.event?.intentId === "collab.createNote") {
          clearTimeout(timer);
          ws.off("message", onMsg);
          resolve(msg);
        }
      };
      ws.on("message", onMsg);
    });

    const disp = await apiJson(baseUrl, `/api/cells/${cellId}/intents`, {
      method: "POST",
      body: {
        intentId: "collab.createNote",
        effectiveDate: "2026-07-04",
        payload: { alias: "#live-ping", tag: "ops", content: "Hello over WS!" },
        actor: { id: "u-1", alias: "@steward", role: "owner" },
      },
    });
    assert.equal(disp.status, 201);

    const wsUpdate = await updatePromise;
    assert.equal(wsUpdate.event.payload.alias, "#live-ping");
    ws.close();
  });

  return passed;
}

async function main() {
  console.log("🚀 Starting 3-Host Live Distribution Matrix E2E Suite (Cloudflare DO + Node 22 + Bun 1.2)...\n");
  const kernel = await loadKernelHelpers();
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "tlayen-dist-e2e-"));
  const cfPersistDir = path.join(tmpRoot, "wrangler-state");
  const nodeDataDir = path.join(tmpRoot, "node-sqlite-data");
  const bunDataDir = path.join(tmpRoot, "bun-sqlite-data");

  const CF_PORT = await getFreePort();
  const NODE_PORT = await getFreePort();
  const BUN_PORT = await getFreePort();
  const cfUrl = `http://127.0.0.1:${CF_PORT}`;
  const nodeUrl = `http://127.0.0.1:${NODE_PORT}`;
  const bunUrl = `http://127.0.0.1:${BUN_PORT}`;

  const wranglerProc = startWranglerHost(CF_PORT, cfPersistDir);
  let bunProc = startBunHost(BUN_PORT, bunDataDir);
  let nodeServer = null;

  try {
    console.log(
      `⏳ Booting 3 sovereign hosts:\n` +
        `   • Host A (Cloudflare workerd / V8 + DO SQLite): ${cfUrl}\n` +
        `   • Host B (Node 22 / V8 + node:sqlite):          ${nodeUrl}\n` +
        `   • Host C (Bun 1.2 / JSC + bun:sqlite):          ${bunUrl}`,
    );
    nodeServer = await createLocalDevServer({ port: NODE_PORT, host: "127.0.0.1", dataDir: nodeDataDir });
    await Promise.all([
      waitForServer(cfUrl, 25000),
      waitForServer(nodeUrl, 10000),
      waitForServer(bunUrl, 15000),
    ]);
    console.log("✅ All 3 sovereign hosts are live!\n");

    console.log("━━━ Host A: Cloudflare Workers + SQLite Durable Objects (workerd / V8) ━━━");
    await runHostDistributionSuite({
      label: "Cloudflare DO",
      prefix: "cf",
      baseUrl: cfUrl,
      supportsFullSsr: true,
      kernel,
    });

    console.log("\n━━━ Host B: Standalone Node 22 + Persistent node:sqlite (V8) ━━━");
    await runHostDistributionSuite({
      label: "Node SQLite",
      prefix: "nd",
      baseUrl: nodeUrl,
      supportsFullSsr: false,
      kernel,
    });

    console.log("\n━━━ Host C: Standalone Bun 1.2 + Persistent bun:sqlite (JavaScriptCore) ━━━");
    await runHostDistributionSuite({
      label: "Bun SQLite",
      prefix: "bn",
      baseUrl: bunUrl,
      supportsFullSsr: true,
      kernel,
    });

    console.log("\n━━━ 3-Way Sovereign Portability Ring (Cloudflare DO → Node SQLite → Bun SQLite → Cloudflare DO) ━━━");
    const migCell = "sovereign-portable";
    // 1. Born on Cloudflare DO
    await apiJson(cfUrl, `/api/cells/${migCell}/intents`, {
      method: "POST",
      body: {
        intentId: "kernel.installApp",
        payload: { appId: "collab", autoInstallDeps: true },
        actor: { id: "u-1", alias: "@steward", role: "owner" },
      },
    });
    const cfNote = await apiJson(cfUrl, `/api/cells/${migCell}/intents`, {
      method: "POST",
      body: {
        intentId: "collab.createNote",
        effectiveDate: "2026-08-01",
        payload: { alias: "#born-on-cf", tag: "roadmap", content: "Created inside Cloudflare Durable Object" },
        actor: { id: "u-1", alias: "@steward", role: "owner" },
      },
    });
    assert.equal(cfNote.status, 201);

    const cfExport = await apiJson(cfUrl, `/api/cells/${migCell}/export`);
    assert.equal(cfExport.status, 200);
    assert.equal(cfExport.json.chainValid, true);
    const cfBundle = cfExport.json;

    // 2. Tampered bundle MUST be rejected by both Node and Bun hosts
    const tampered = structuredClone(cfBundle);
    tampered.events[tampered.events.length - 1].payload.content = "EVIL TAMPER";
    const [badNode, badBun] = await Promise.all([
      apiJson(nodeUrl, `/api/cells/${migCell}/import`, { method: "POST", body: tampered }),
      apiJson(bunUrl, `/api/cells/${migCell}/import`, { method: "POST", body: tampered }),
    ]);
    assert.equal(badNode.status, 400, `Node must reject tampered import, got ${badNode.status}`);
    assert.equal(badBun.status, 400, `Bun must reject tampered import, got ${badBun.status}`);

    // 3. Cloudflare DO → Node SQLite verified import + append event
    const cfToNode = await apiJson(nodeUrl, `/api/cells/${migCell}/import`, { method: "POST", body: cfBundle });
    assert.equal(cfToNode.status, 200, `Cloudflare -> Node import failed: ${cfToNode.text}`);
    assert.equal(cfToNode.json.importedCount, cfBundle.eventCount);
    assert.equal(cfToNode.json.headHash, cfBundle.headHash);
    console.log(`  ✓ Cloudflare DO → Node SQLite verified import (${cfBundle.eventCount} events, headHash parity)`);

    const ndNote = await apiJson(nodeUrl, `/api/cells/${migCell}/intents`, {
      method: "POST",
      body: {
        intentId: "collab.createNote",
        effectiveDate: "2026-08-02",
        payload: { alias: "#grown-on-node", tag: "ops", content: "Appended on standalone Node 22 SQLite" },
        actor: { id: "u-1", alias: "@steward", role: "owner" },
      },
    });
    assert.equal(ndNote.status, 201);

    // 4. Node SQLite → Bun SQLite (JavaScriptCore!) verified import + append event
    const nodeExport = await apiJson(nodeUrl, `/api/cells/${migCell}/export`);
    assert.equal(nodeExport.status, 200);
    const nodeToBun = await apiJson(bunUrl, `/api/cells/${migCell}/import`, {
      method: "POST",
      body: nodeExport.json,
    });
    assert.equal(nodeToBun.status, 200, `Node -> Bun import failed: ${nodeToBun.text}`);
    assert.equal(nodeToBun.json.importedCount, nodeExport.json.eventCount);
    assert.equal(nodeToBun.json.headHash, nodeExport.json.headHash);
    console.log(`  ✓ Node SQLite → Bun SQLite (JSC) verified import (${nodeExport.json.eventCount} events, headHash parity)`);

    const bunNote = await apiJson(bunUrl, `/api/cells/${migCell}/intents`, {
      method: "POST",
      body: {
        intentId: "collab.createNote",
        effectiveDate: "2026-08-03",
        payload: { alias: "#grown-on-bun", tag: "guide", content: "Appended on standalone Bun 1.2 bun:sqlite" },
        actor: { id: "u-1", alias: "@steward", role: "owner" },
      },
    });
    assert.equal(bunNote.status, 201);

    // 5. Bun SQLite → Cloudflare DO fast-forward import (+2 events across JSC -> V8!)
    const bunExport = await apiJson(bunUrl, `/api/cells/${migCell}/export`);
    assert.equal(bunExport.status, 200);
    const bunToCf = await apiJson(cfUrl, `/api/cells/${migCell}/import`, {
      method: "POST",
      body: bunExport.json,
    });
    assert.equal(bunToCf.status, 200, `Bun -> Cloudflare fast-forward import failed: ${bunToCf.text}`);
    assert.equal(bunToCf.json.importedCount, 2);
    assert.equal(bunToCf.json.skippedCount, cfBundle.eventCount);
    assert.equal(bunToCf.json.headHash, bunExport.json.headHash);
    console.log(
      `  ✓ Bun SQLite → Cloudflare DO fast-forward import (+2 events, skipped ${cfBundle.eventCount}, identical headHash across V8 & JSC)`,
    );

    // 6. Verify disk persistence across full restarts on BOTH Node SQLite and Bun SQLite
    await nodeServer.close();
    nodeServer = await createLocalDevServer({ port: NODE_PORT, host: "127.0.0.1", dataDir: nodeDataDir });
    await waitForServer(nodeUrl, 10000);
    const nodeAfterRestart = await apiJson(nodeUrl, `/api/cells/${migCell}/state`);
    assert.equal(nodeAfterRestart.status, 200);
    assert.equal(nodeAfterRestart.json.chain.valid, true);
    assert.equal(nodeAfterRestart.json.chain.headHash, nodeExport.json.headHash);
    assert.equal(Object.keys(nodeAfterRestart.json.projection.entities["collab.note"] ?? {}).length, 2);
    console.log("  ✓ Node SQLite restart durability verified (identical headHash & 2 notes persisted on disk)");

    await bunProc.stop();
    bunProc = startBunHost(BUN_PORT, bunDataDir);
    await waitForServer(bunUrl, 15000);
    const bunAfterRestart = await apiJson(bunUrl, `/api/cells/${migCell}/state`);
    assert.equal(bunAfterRestart.status, 200);
    assert.equal(bunAfterRestart.json.chain.valid, true);
    assert.equal(bunAfterRestart.json.chain.headHash, bunExport.json.headHash);
    assert.equal(Object.keys(bunAfterRestart.json.projection.entities["collab.note"] ?? {}).length, 3);
    console.log("  ✓ Bun SQLite restart durability verified (identical headHash & 3 notes persisted on disk)");

    // 7. Milestone 2 Live Chaos Gate: Cloudflare DO /archive status + 4-of-6 Reed-Solomon Chaos Recovery into Bun SQLite
    console.log("\n[Milestone 2 Chaos Gate] Cloudflare DO → 4-of-6 Reed-Solomon Archive → Bit-Rot/Loss → Bun SQLite Recovery");
    const cfArchiveStatus = await apiJson(cfUrl, `/api/cells/${migCell}/archive`);
    assert.equal(cfArchiveStatus.status, 200, `Cloudflare DO /archive failed: ${cfArchiveStatus.text}`);
    assert.equal(cfArchiveStatus.json.cellId, migCell);
    console.log(`  ✓ Cloudflare DO GET /archive verified (configuredSinks: ${cfArchiveStatus.json.configuredSinks?.length ?? 0})`);

    const cfLatestExport = await apiJson(cfUrl, `/api/cells/${migCell}/export`);
    assert.equal(cfLatestExport.status, 200);
    const chaosArchiveDir = path.join(tmpRoot, "m2-chaos-archive");
    const packed = await archiveBundleToDir({
      bundle: cfLatestExport.json,
      outDir: chaosArchiveDir,
      k: 4,
      n: 6,
      segmentSize: 2,
    });
    assert.ok(packed.newlySealedSegments.length >= 2, "Expected >= 2 sealed segments for chaos test");

    // Destroy full segment #0, delete shard #0, and corrupt shard #1 (leaving exactly 4 of 6 shards intact)
    const seg0Cid = packed.newlySealedSegments[0].cid;
    const cellArchiveRoot = path.join(chaosArchiveDir, migCell);
    const seg0Ndjson = path.join(cellArchiveRoot, "segments", `${seg0Cid}.ndjson`);
    const shard0Path = path.join(cellArchiveRoot, "shards", seg0Cid, "0.shard.json");
    const shard1Path = path.join(cellArchiveRoot, "shards", seg0Cid, "1.shard.json");
    fs.unlinkSync(seg0Ndjson);
    fs.unlinkSync(shard0Path);
    fs.writeFileSync(shard1Path, '{"corrupted":true,"bitRot":1}', "utf8");

    const recoveredCellId = `chaos-recovered-${Date.now()}`;
    const recovered = await recoverBundleFromArchiveDir({
      archiveDir: chaosArchiveDir,
      cellId: migCell,
      importUrl: `${bunUrl}/api/cells/${recoveredCellId}/import`,
    });
    assert.equal(recovered.reconstructedViaErasure, 1, "Expected segment #0 to be reconstructed via Reed-Solomon parity");
    assert.equal(recovered.chainValid, true);
    assert.equal(recovered.headHash, cfLatestExport.json.headHash);

    const bunRecoveredState = await apiJson(bunUrl, `/api/cells/${recoveredCellId}/state`);
    assert.equal(bunRecoveredState.status, 200);
    assert.equal(bunRecoveredState.json.chain.valid, true);
    assert.equal(bunRecoveredState.json.chain.headHash, cfLatestExport.json.headHash);
    assert.equal(Object.keys(bunRecoveredState.json.projection.entities["collab.note"] ?? {}).length, 3);
    console.log(
      `  ✓ Zero-cloud 4-of-6 Reed-Solomon recovery → Bun SQLite live import passed (identical headHash ${recovered.headHash.slice(0, 12)}…)`,
    );

    const scrubReport = await scrubArchiveDirs({ dirs: [chaosArchiveDir], cellId: migCell });
    assert.equal(scrubReport.healthy, true);
    assert.equal(scrubReport.corruptedDetected, 3);
    assert.equal(scrubReport.healedCount, 3);
    assert.equal(scrubReport.unrecoverableCount, 0);
    console.log("  ✓ Autonomous cold-archive bit-rot scrubber auto-healed all 3 injected disk faults");

    console.log("\n🎉 ALL 3-HOST DISTRIBUTION MATRIX + MILESTONE 2 CHAOS RECOVERY TESTS PASSED (Cloudflare DO + Node 22 + Bun 1.2)!");
  } catch (err) {
    console.error("\n❌ Distribution Matrix E2E failed:", err);
    if (wranglerProc.logs.length > 0) {
      console.error("\n--- Wrangler stderr/stdout tail ---\n" + wranglerProc.logs.join("").slice(-1500));
    }
    if (bunProc.logs.length > 0) {
      console.error("\n--- Bun stderr/stdout tail ---\n" + bunProc.logs.join("").slice(-1500));
    }
    process.exitCode = 1;
  } finally {
    if (nodeServer) {
      await nodeServer.close();
    }
    await Promise.all([wranglerProc.stop(), bunProc.stop()]);
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
}

main().then(() => process.exit(process.exitCode ?? 0));

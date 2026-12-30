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
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import WebSocket from "ws";
import { archiveBundleToDir } from "./archive-shards.mjs";
import { createLocalDevServer } from "./dev-local.mjs";
import { importSiteIntoCell } from "./import-site.mjs";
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
    export { bytesToBase64Url, generateHandleSigningKeyPair, signIntentClaim } from "./src/kernel/identity.ts";
    export { mintSignedCapabilityGrant } from "./src/kernel/access.ts";
    export { composeMountedView, resolveWriteRoute } from "./src/kernel/view-kernel.ts";
    export { createWebAuthnAssertion, mintHomeCellIdentityClaim } from "./src/kernel/webauthn.ts";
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

function startBunHost(port, dataDir, customDomainsJson = "") {
  const logs = [];
  const child = spawn("bun", ["run", path.join(ROOT, "scripts", "dev-bun.ts")], {
    cwd: ROOT,
    detached: true,
    stdio: ["ignore", "pipe", "pipe"],
    env: {
      ...process.env,
      PORT: String(port),
      TLAYEN_DATA_DIR: dataDir,
      ...(customDomainsJson ? { CUSTOM_DOMAINS_JSON: customDomainsJson } : {}),
    },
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

    // Lensed credential MUST be blocked from dumping raw Fact Log via GET /export (403)
    const lensedExport = await apiJson(baseUrl, `/api/cells/${cellId}/export`, {
      headers: { Authorization: `Bearer ${redactGrant}` },
    });
    assert.equal(lensedExport.status, 403, `Lensed GET /export must be 403, got ${lensedExport.status}`);

    // Live WebSocket ScopeLens isolation + raw "ping" -> "pong" heartbeat on ALL 3 HOSTS!
    const lensedWsUrl =
      baseUrl.replace(/^http/, "ws") + `/ws/cells/${cellId}?token=${encodeURIComponent(redactGrant)}`;
    const lensedWs = new WebSocket(lensedWsUrl);
    const initialMsg = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("Lensed WS init/sync timeout")), 6000);
      lensedWs.on("error", (err) => {
        clearTimeout(timer);
        reject(err);
      });
      lensedWs.on("message", (buf) => {
        const txt = String(buf);
        if (txt === "pong") return;
        const msg = JSON.parse(txt);
        if (msg.type === "cell:sync" || msg.type === "cell:init") {
          clearTimeout(timer);
          resolve(msg);
        }
      });
    });
    const initSerialized = JSON.stringify(initialMsg);
    assert.ok(!initSerialized.includes("02-9999-9999999-00"), "Lensed WS initial sync leaked bankAccountNumber!");
    assert.ok(!initSerialized.includes("Gate 4242"), "Lensed WS initial sync leaked arrivalSecrets!");

    // Raw "ping" -> "pong" heartbeat check
    const pongPromise = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("WS raw ping/pong timeout")), 4000);
      const onMsg = (buf) => {
        if (String(buf) === "pong") {
          clearTimeout(timer);
          lensedWs.off("message", onMsg);
          resolve();
        }
      };
      lensedWs.on("message", onMsg);
    });
    lensedWs.send("ping");
    await pongPromise;

    // Live WS cell:update broadcast MUST ALSO redact excluded fields!
    const updatePromise = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("Lensed WS cell:update timeout")), 6000);
      const onMsg = (buf) => {
        const txt = String(buf);
        if (txt === "pong") return;
        const msg = JSON.parse(txt);
        if (msg.type === "cell:update") {
          clearTimeout(timer);
          lensedWs.off("message", onMsg);
          resolve(msg);
        }
      };
      lensedWs.on("message", onMsg);
    });
    const liveStop = await dispatchSigned("tour.createStop", "2027-02-12", {
      legRef: legId,
      alias: "#raglan-live",
      title: "Raglan Live Stop",
      region: "Waikato",
      town: "Raglan",
      datesText: "Feb 12-13",
      startDate: "2027-02-12",
      endDate: "2027-02-13",
      stewardAlias: "@steward",
      bankAccountNumber: "99-9999-9999999-99",
      arrivalSecrets: "TOP-SECRET-GATE-9999",
    });
    assert.equal(liveStop.status, 201, `liveStop failed: ${liveStop.text}`);
    const wsUpdate = await updatePromise;
    const updSerialized = JSON.stringify(wsUpdate);
    assert.ok(updSerialized.includes("Raglan Live Stop"), "Lensed WS update should include non-redacted stop title");
    assert.ok(!updSerialized.includes("99-9999-9999999-99"), "Lensed WS cell:update leaked bankAccountNumber!");
    assert.ok(!updSerialized.includes("TOP-SECRET-GATE-9999"), "Lensed WS cell:update leaked arrivalSecrets!");
    lensedWs.close();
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

  const customDomainsJson = JSON.stringify({ "orchard.local": "orchard-custom" });
  const wranglerProc = startWranglerHost(CF_PORT, cfPersistDir);
  let bunProc = startBunHost(BUN_PORT, bunDataDir, customDomainsJson);
  let nodeServer = null;

  try {
    console.log(
      `⏳ Booting 3 sovereign hosts:\n` +
        `   • Host A (Cloudflare workerd / V8 + DO SQLite): ${cfUrl}\n` +
        `   • Host B (Node 22 / V8 + node:sqlite):          ${nodeUrl}\n` +
        `   • Host C (Bun 1.2 / JSC + bun:sqlite):          ${bunUrl}`,
    );
    nodeServer = await createLocalDevServer({
      port: NODE_PORT,
      host: "127.0.0.1",
      dataDir: nodeDataDir,
      customDomainsJson,
    });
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
      supportsFullSsr: true,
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

    // 7. Milestone 2 Live Chaos Gate: 3-Host /archive Parity + 4-of-6 Reed-Solomon Chaos Recovery into Bun SQLite
    console.log("\n[Milestone 2 Chaos Gate] 3-Host /archive Parity → 4-of-6 Reed-Solomon Archive → Bit-Rot/Loss → Bun SQLite Recovery");
    const [cfArchiveStatus, nodeArchiveStatus, bunArchiveStatus] = await Promise.all([
      apiJson(cfUrl, `/api/cells/${migCell}/archive`),
      apiJson(nodeUrl, `/api/cells/${migCell}/archive`),
      apiJson(bunUrl, `/api/cells/${migCell}/archive`),
    ]);
    assert.equal(cfArchiveStatus.status, 200, `Cloudflare DO /archive failed: ${cfArchiveStatus.text}`);
    assert.equal(nodeArchiveStatus.status, 200, `Node 22 /archive failed: ${nodeArchiveStatus.text}`);
    assert.equal(bunArchiveStatus.status, 200, `Bun 1.2 /archive failed: ${bunArchiveStatus.text}`);
    assert.equal(cfArchiveStatus.json.cellId, migCell);
    assert.equal(nodeArchiveStatus.json.cellId, migCell);
    assert.equal(bunArchiveStatus.json.cellId, migCell);
    console.log(
      `  ✓ 3-Host GET /archive parity verified across Cloudflare DO, Node 22 & Bun 1.2 (configuredSinks: ${cfArchiveStatus.json.configuredSinks?.length ?? 0})`,
    );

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

    // 8. Milestone 3 Live Gate: Fail-Closed TRUST_PROXY=0 + Reverse-Proxy Custom-Domain SSR + Locked-Space 3-Tier Identity Ladder
    console.log("\n[Milestone 3 Live Gate] Fail-Closed Proxy + Reverse-Proxy SSR + Locked-Space 3-Tier Identity Ladder");
    // 8.0 Verify fail-closed default (TRUST_PROXY=0 on Bun & Cloudflare DO): spoofed X-Forwarded-Host must NOT hijack routing!
    const spoofRes = await fetch(`${bunUrl}/`, {
      headers: {
        "x-forwarded-proto": "https",
        "x-forwarded-host": "orchard.local",
        forwarded: "proto=https;host=orchard.local",
      },
    });
    const spoofHtml = await spoofRes.text();
    assert.ok(!spoofHtml.includes("https://orchard.local"), "Default TRUST_PROXY=0 host MUST ignore spoofed Forwarded/X-Forwarded-Host headers!");

    // 8.0b Verify Cloudflare DO fail-closed sandbox OTP & write-auth on POST /blobs (anonymous on public-read -> 401!)
    const cfOtpDefault = await apiJson(cfUrl, `/api/cells/cf-web/auth`, {
      method: "POST",
      body: { op: "otp.request", email: "failclosed@example.org" },
    });
    assert.equal(cfOtpDefault.status, 200);
    assert.equal(cfOtpDefault.json.sandboxCode, undefined, "Cloudflare DO MUST NOT expose sandboxCode by default!");

    const anonBlobUpload = await fetch(`${cfUrl}/api/cells/cf-web/apps/site/blobs/hack.bin`, {
      method: "POST",
      headers: { "Content-Type": "application/octet-stream" },
      body: new Uint8Array([1, 2, 3]),
    });
    assert.equal(anonBlobUpload.status, 401, `Anonymous POST /blobs on public-read Cell must be 401, got ${anonBlobUpload.status}`);
    console.log("  ✓ Fail-closed defaults verified live (TRUST_PROXY=0 anti-spoof, sandboxCode hidden, POST /blobs requires write auth)");

    await nodeServer.close();
    nodeServer = await createLocalDevServer({
      port: NODE_PORT,
      host: "127.0.0.1",
      dataDir: nodeDataDir,
      customDomainsJson,
      trustProxy: true,
      allowSandboxOtp: true,
    });
    await waitForServer(nodeUrl, 10000);

    // 8a. External Web Importer populates `orchard-custom` on Node SQLite
    const importedSite = await importSiteIntoCell({
      html: `<!doctype html><html><head><title>Orchard Guild</title><meta name="description" content="Community harvest & orchard journal"></head><body><h1>Orchard Guild</h1><p>Open seasonal harvest calendar and shared pantry records for the whole valley.</p><h2>Autumn Harvest</h2><p>Pressing cider and curing walnuts every Saturday morning.</p></body></html>`,
      targetUrl: nodeUrl,
      cellId: "orchard-custom",
      slug: "home",
    });
    assert.equal(importedSite.dispatched.length, 4);

    // 8b. Real HTTP Reverse-Proxy Front simulating Caddy/Nginx TLS termination (`X-Forwarded-*` AND RFC 7239 `Forwarded`)
    const PROXY_PORT = await getFreePort();
    const proxyServer = http.createServer((req, res) => {
      const target = new URL(req.url || "/", nodeUrl);
      const useRfc7239 = target.searchParams.get("rfc7239") === "1";
      const fwdHeaders = useRfc7239
        ? {
            host: "orchard.local",
            forwarded: "for=203.0.113.10;proto=https;host=orchard.local",
          }
        : {
            host: "orchard.local",
            "x-forwarded-proto": "https",
            "x-forwarded-host": "orchard.local",
          };
      const upstreamReq = http.request(
        {
          hostname: "127.0.0.1",
          port: NODE_PORT,
          path: target.pathname + target.search,
          method: req.method,
          headers: {
            ...req.headers,
            ...fwdHeaders,
          },
        },
        (upRes) => {
          res.writeHead(upRes.statusCode || 502, upRes.headers);
          upRes.pipe(res);
        },
      );
      upstreamReq.on("error", (e) => {
        res.writeHead(502);
        res.end(String(e));
      });
      req.pipe(upstreamReq);
    });
    await new Promise((resolve) => proxyServer.listen(PROXY_PORT, "127.0.0.1", resolve));
    try {
      const proxyHome = await fetch(`http://127.0.0.1:${PROXY_PORT}/`);
      const proxyHtml = await proxyHome.text();
      assert.equal(proxyHome.status, 200);
      assert.ok(proxyHtml.includes('data-site-visitor="1"'), "Custom-domain SSR must set visitor mode");
      assert.ok(proxyHtml.includes('data-custom-domain="1"'), "Custom-domain SSR must set data-custom-domain=\"1\"");
      assert.ok(proxyHtml.includes('<link rel="canonical" href="https://orchard.local/">'), "Custom-domain canonical URL must honor X-Forwarded-Proto/Host");
      assert.ok(proxyHtml.includes('<script type="application/ld+json">'), "SSR must inject Schema.org JSON-LD");
      assert.ok(proxyHtml.includes('"url":"https://orchard.local/"'), "JSON-LD must carry reverse-proxy HTTPS custom domain URL");
      assert.ok(proxyHtml.includes('<script id="sc-initial-state" type="application/json">'), "SSR must embed #sc-initial-state for zero-flash hydration");
      assert.ok(!proxyHtml.includes("Opening space…"), "SSR must replace Opening space placeholder");

      // Also verify RFC 7239 Forwarded header parity
      const rfcHome = await fetch(`http://127.0.0.1:${PROXY_PORT}/?rfc7239=1`);
      const rfcHtml = await rfcHome.text();
      assert.equal(rfcHome.status, 200);
      assert.ok(rfcHtml.includes('data-custom-domain="1"'), "RFC 7239 Forwarded SSR must set data-custom-domain=\"1\"");
      assert.ok(rfcHtml.includes('<link rel="canonical" href="https://orchard.local/">'), "RFC 7239 Forwarded must resolve https://orchard.local/");

      const proxySitemap = await (await fetch(`http://127.0.0.1:${PROXY_PORT}/sitemap.xml`)).text();
      assert.ok(proxySitemap.includes("<urlset") && proxySitemap.includes("https://orchard.local"), "Reverse-proxy sitemap.xml must use public HTTPS origin");
      console.log("  ✓ Reverse-Proxy Custom-Domain Front verified (X-Forwarded-* + RFC 7239 Forwarded + data-custom-domain + JSON-LD + #sc-initial-state + sitemap.xml)");
    } finally {
      await new Promise((resolve) => proxyServer.close(resolve));
    }

    // 8c. Live End-to-End Locked-Space 3-Tier Identity Ladder across all 3 hosts:
    //     Tier 1A: Real ES256 WebAuthn Passkey on Cloudflare DO unlocking a token-required Cell!
    const pkPair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
    const pkRaw = new Uint8Array(await crypto.subtle.exportKey("raw", pkPair.publicKey));
    const pkB64 = kernel.bytesToBase64Url(pkRaw);
    const authCell = "identity-ladder-live";
    await apiJson(cfUrl, `/api/cells/${authCell}/intents`, {
      method: "POST",
      body: {
        intentId: "kernel.installApp",
        payload: { appId: "collab", autoInstallDeps: true },
        actor: { id: "u-1", alias: "@steward", role: "owner" },
      },
    });
    const cfReg = await apiJson(cfUrl, `/api/cells/${authCell}/auth`, {
      method: "POST",
      body: {
        op: "passkey.register",
        credentialId: "cred_live_cf_01",
        pubKeyB64Url: pkB64,
        handle: "@steward",
        label: "Hardware Passkey",
        signCount: 1,
      },
    });
    assert.equal(cfReg.status, 201, `CF passkey.register failed: ${cfReg.text}`);

    // Lock the Cloudflare Cell (`accessMode: "token-required"`) and verify anonymous GET /state is 401
    const cfAdminTok = await apiJson(cfUrl, `/api/cells/${authCell}/tokens`, {
      method: "POST",
      body: { label: "@steward-bootstrap", scopes: ["read", "write", "admin"] },
    });
    assert.equal(cfAdminTok.status, 201);
    const cfLock = await apiJson(cfUrl, `/api/cells/${authCell}/access`, {
      method: "POST",
      headers: { Authorization: `Bearer ${cfAdminTok.json.secret}` },
      body: { accessMode: "token-required" },
    });
    assert.equal(cfLock.status, 200);
    const cfAnonLocked = await apiJson(cfUrl, `/api/cells/${authCell}/state`);
    assert.equal(cfAnonLocked.status, 401, "Locked Cloudflare Cell must reject anonymous GET /state");

    // Now sign in anonymously via WebAuthn Passkey -> receive real sessionToken -> unlock Cell!
    const cfChal = await apiJson(cfUrl, `/api/cells/${authCell}/auth`, {
      method: "POST",
      body: { op: "passkey.challenge" },
    });
    assert.equal(cfChal.status, 200);
    const liveAssertion = await kernel.createWebAuthnAssertion({
      privateKey: pkPair.privateKey,
      rpId: cfChal.json.rpId,
      origin: cfUrl,
      challenge: cfChal.json.challenge,
      signCount: 2,
      userVerified: true,
    });
    const cfVerify = await apiJson(cfUrl, `/api/cells/${authCell}/auth`, {
      method: "POST",
      body: {
        op: "passkey.verify",
        challengeId: cfChal.json.challengeId,
        credentialId: "cred_live_cf_01",
        clientDataJSON: liveAssertion.clientDataJSONB64Url,
        authenticatorData: liveAssertion.authenticatorDataB64Url,
        signature: liveAssertion.signatureB64Url,
      },
    });
    assert.equal(cfVerify.status, 200, `CF passkey.verify failed: ${cfVerify.text}`);
    assert.equal(cfVerify.json.verified, true);
    assert.equal(cfVerify.json.tier, "passkey");
    const pkSessionToken = cfVerify.json.sessionToken;
    assert.ok(typeof pkSessionToken === "string" && pkSessionToken.startsWith("sc_"), `Expected minted Passkey sessionToken, got ${cfVerify.text}`);

    const cfUnlockedState = await apiJson(cfUrl, `/api/cells/${authCell}/state`, {
      headers: { Authorization: `Bearer ${pkSessionToken}` },
    });
    assert.equal(cfUnlockedState.status, 200, `Passkey sessionToken must unlock GET /state: ${cfUnlockedState.text}`);
    const cfUnlockedWrite = await apiJson(cfUrl, `/api/cells/${authCell}/intents`, {
      method: "POST",
      headers: { Authorization: `Bearer ${pkSessionToken}` },
      body: {
        intentId: "collab.createNote",
        effectiveDate: "2026-09-01",
        payload: { alias: "#passkey-note", tag: "ops", content: "Written using minted Passkey sessionToken!" },
        actor: { id: "u-passkey", alias: "@steward", role: "owner" },
      },
    });
    assert.equal(cfUnlockedWrite.status, 201, `Passkey sessionToken must authorize write intent: ${cfUnlockedWrite.text}`);

    // Anti-replay check
    const cfReplay = await apiJson(cfUrl, `/api/cells/${authCell}/auth`, {
      method: "POST",
      body: {
        op: "passkey.verify",
        challengeId: cfChal.json.challengeId,
        credentialId: "cred_live_cf_01",
        clientDataJSON: liveAssertion.clientDataJSONB64Url,
        authenticatorData: liveAssertion.authenticatorDataB64Url,
        signature: liveAssertion.signatureB64Url,
      },
    });
    assert.equal(cfReplay.status, 400, "Replayed WebAuthn challenge must be rejected");
    console.log("  ✓ Cloudflare DO Tier-1A Locked-Space Passkey sign-in minted sessionToken, unlocked state & write, and blocked replay");

    //     Tier 1B: Portable Home Identity Cell claim (`scid_v1_`) verified live on Bun 1.2 (JavaScriptCore!)
    const homeKeys = await kernel.generateHandleSigningKeyPair();
    const { token: homeToken } = await kernel.mintHomeCellIdentityClaim(homeKeys.privateKey, {
      handle: "@steward",
      pubKeyToken: homeKeys.pubKeyToken,
      homeCellId: "steward-home",
      homeOrigin: "https://steward.example",
      passkeyIds: ["cred_live_cf_01"],
      ttlSeconds: 3600,
    });
    const bunHomeVerify = await apiJson(bunUrl, `/api/cells/${authCell}/auth`, {
      method: "POST",
      body: { op: "home.verify", token: homeToken, issueSession: true },
    });
    assert.equal(bunHomeVerify.status, 200, `Bun home.verify failed: ${bunHomeVerify.text}`);
    assert.equal(bunHomeVerify.json.tier, "home-cell");
    assert.equal(bunHomeVerify.json.claim.handle, "@steward");
    assert.ok(typeof bunHomeVerify.json.sessionToken === "string" && bunHomeVerify.json.sessionToken.startsWith("sc_"), "Bun home.verify must mint sessionToken on open cell");
    console.log("  ✓ Bun 1.2 (JSC) Tier-1B Portable Home Identity Cell claim (scid_v1_) verified & minted sessionToken");

    //     Tier 2: Zero-PII Edge Email OTP on a locked Node 22 Cell:
    //             1) Unlisted stranger email MUST NOT mint a sessionToken (anti-bypass guard!)
    //             2) Allowlisted email hash (`otp.allow` stores ONLY hash, zero plaintext email!) DOES unlock the Cell!
    const nodeAdminTok = await apiJson(nodeUrl, `/api/cells/${authCell}/tokens`, {
      method: "POST",
      body: { label: "@node-bootstrap", scopes: ["read", "write", "admin"] },
    });
    assert.equal(nodeAdminTok.status, 201);
    const nodeLock = await apiJson(nodeUrl, `/api/cells/${authCell}/access`, {
      method: "POST",
      headers: { Authorization: `Bearer ${nodeAdminTok.json.secret}` },
      body: { accessMode: "token-required" },
    });
    assert.equal(nodeLock.status, 200);
    const nodeAnonLocked = await apiJson(nodeUrl, `/api/cells/${authCell}/state`);
    assert.equal(nodeAnonLocked.status, 401, "Locked Node Cell must reject anonymous GET /state");

    // 1) Stranger email OTP MUST NOT unlock a locked Cell
    const strangerReq = await apiJson(nodeUrl, `/api/cells/${authCell}/auth`, {
      method: "POST",
      body: { op: "otp.request", email: "stranger@unlisted.org" },
    });
    assert.equal(strangerReq.status, 200);
    const strangerVer = await apiJson(nodeUrl, `/api/cells/${authCell}/auth`, {
      method: "POST",
      body: {
        op: "otp.verify",
        challengeId: strangerReq.json.challengeId,
        email: "stranger@unlisted.org",
        code: strangerReq.json.sandboxCode,
      },
    });
    assert.equal(strangerVer.status, 200);
    assert.equal(strangerVer.json.sessionToken, undefined, "Unlisted email MUST NOT receive a sessionToken on a locked Cell");
    assert.ok(strangerVer.json.sessionBlockedReason, "Expected sessionBlockedReason for unlisted email on locked Cell");

    // 2) Steward allowlists member email via zero-PII hash (`otp.allow`), then member signs in and unlocks Cell
    const allowRes = await apiJson(nodeUrl, `/api/cells/${authCell}/auth`, {
      method: "POST",
      headers: { Authorization: `Bearer ${nodeAdminTok.json.secret}` },
      body: { op: "otp.allow", email: "zero-pii@example.org", handle: "@member" },
    });
    assert.equal(allowRes.status, 201, `otp.allow failed: ${allowRes.text}`);

    const otpReq = await apiJson(nodeUrl, `/api/cells/${authCell}/auth`, {
      method: "POST",
      body: { op: "otp.request", email: "zero-pii@example.org" },
    });
    assert.equal(otpReq.status, 200);
    const otpVer = await apiJson(nodeUrl, `/api/cells/${authCell}/auth`, {
      method: "POST",
      body: {
        op: "otp.verify",
        challengeId: otpReq.json.challengeId,
        email: "zero-pii@example.org",
        code: otpReq.json.sandboxCode,
      },
    });
    assert.equal(otpVer.status, 200);
    assert.equal(otpVer.json.tier, "email-otp");
    assert.equal(otpVer.json.allowlisted, true);
    const otpSessionToken = otpVer.json.sessionToken;
    assert.ok(typeof otpSessionToken === "string" && otpSessionToken.startsWith("sc_"), `Expected minted OTP sessionToken, got ${otpVer.text}`);

    const nodeUnlockedState = await apiJson(nodeUrl, `/api/cells/${authCell}/state`, {
      headers: { Authorization: `Bearer ${otpSessionToken}` },
    });
    assert.equal(nodeUnlockedState.status, 200, `OTP sessionToken must unlock GET /state: ${nodeUnlockedState.text}`);

    const authEvents = await apiJson(nodeUrl, `/api/cells/${authCell}/events`, {
      headers: { Authorization: `Bearer ${otpSessionToken}` },
    });
    assert.equal(authEvents.status, 200);
    assert.ok(!authEvents.text.includes("zero-pii@example.org"), "Raw email must NEVER enter Fact Log");
    console.log("  ✓ Node 22 Tier-2 Locked-Space Zero-PII Email OTP blocked stranger, unlocked allowlisted member & kept Fact Log PII-free");

    // 8d. Verify DELETE /api/cells/:id requires authenticated admin AND deletes SQLite files from disk (no resurrection!)
    const delCell = "ephemeral-delete-me";
    await apiJson(nodeUrl, `/api/cells/${delCell}/intents`, {
      method: "POST",
      body: {
        intentId: "kernel.installApp",
        payload: { appId: "collab", autoInstallDeps: true },
        actor: { id: "u-1", alias: "@steward", role: "owner" },
      },
    });
    const anonDel = await apiJson(nodeUrl, `/api/cells/${delCell}`, { method: "DELETE" });
    assert.equal(anonDel.status, 403, `Anonymous DELETE /api/cells/:id must be 403, got ${anonDel.status}`);
    const delTok = await apiJson(nodeUrl, `/api/cells/${delCell}/tokens`, {
      method: "POST",
      body: { label: "@deleter", scopes: ["read", "write", "admin"] },
    });
    assert.equal(delTok.status, 201);
    const authedDel = await apiJson(nodeUrl, `/api/cells/${delCell}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${delTok.json.secret}` },
    });
    assert.equal(authedDel.status, 200, `Authenticated DELETE failed: ${authedDel.text}`);
    assert.equal(fs.existsSync(path.join(nodeDataDir, `${delCell}.sqlite`)), false, "Deleted Cell .sqlite file must be unlinked from disk!");
    const afterDelState = await apiJson(nodeUrl, `/api/cells/${delCell}/state`);
    assert.equal(afterDelState.status, 200);
    assert.equal(afterDelState.json.events.length, 0, "Deleted Cell must not resurrect old events!");
    console.log("  ✓ Node 22 DELETE /api/cells/:id enforced admin auth and unlinked SQLite files from disk (zero resurrection)");

    // 8e. Cross-Host Federation Discovery Manifest (/.well-known/sovereign-cell.json) parity across all 3 hosts
    for (const [label, baseUrl] of [
      ["Cloudflare DO", cfUrl],
      ["Node 22", nodeUrl],
      ["Bun 1.2", bunUrl],
    ]) {
      const wellKnown = await apiJson(baseUrl, "/.well-known/sovereign-cell.json");
      assert.equal(wellKnown.status, 200, `[${label}] /.well-known/sovereign-cell.json failed: ${wellKnown.status}`);
      assert.equal(wellKnown.json?.protocol, "sovereign-cell/v1", `[${label}] wrong federation protocol`);
      assert.ok(wellKnown.json?.capabilities?.includes("crdt-hlc-rga"), `[${label}] missing crdt-hlc-rga capability`);
      assert.ok(wellKnown.json?.capabilities?.includes("blind-relay-e2ee-v1"), `[${label}] missing blind-relay-e2ee-v1 capability`);
      assert.ok(String(wellKnown.json?.endpoints?.cellWs || "").includes("/ws/cells/{cellId}"), `[${label}] missing cellWs template`);
    }
    console.log("  ✓ 3-Host /.well-known/sovereign-cell.json federation manifests verified (Cloudflare DO + Node 22 + Bun 1.2)");

    // 8f. Fail-closed SSRF federation guard & outbox endpoint parity across all 3 hosts
    const fedCellId = `fed-ssrf-${Date.now().toString(36)}`;
    for (const [label, baseUrl] of [
      ["Cloudflare DO", cfUrl],
      ["Node 22", nodeUrl],
      ["Bun 1.2", bunUrl],
    ]) {
      const seedRes = await apiJson(baseUrl, `/api/cells/${fedCellId}/seed`, { method: "POST" });
      assert.equal(seedRes.status, 200, `[${label}] seed failed for ${fedCellId}`);
      const outboxRes = await apiJson(baseUrl, `/api/cells/${fedCellId}/federation/outbox`);
      assert.equal(outboxRes.status, 200, `[${label}] GET /federation/outbox failed: ${outboxRes.status}`);
      assert.ok(Array.isArray(outboxRes.json?.jobs), `[${label}] outbox jobs must be an array`);
      const ssrfRes = await apiJson(baseUrl, `/api/cells/${fedCellId}/envelopes/send`, {
        method: "POST",
        body: JSON.stringify({
          toCell: "remote-target",
          targetOrigin: "http://127.0.0.1:1",
          kind: "message",
          message: "SSRF probe",
        }),
      });
      assert.equal(ssrfRes.status, 400, `[${label}] must reject loopback HTTP federation origin (got ${ssrfRes.status})`);
    }
    console.log("  ✓ 3-Host federation outbox parity & fail-closed SSRF rejection verified (Cloudflare DO + Node 22 + Bun 1.2)");

    // 8g. M5 Interop & E2EE Epoch 3-Host Parity (CDC NDJSON, JSON-LD, CSV, Parquet-schema, e2ee/epochs)
    for (const [label, baseUrl] of [
      ["Cloudflare DO", cfUrl],
      ["Node 22", nodeUrl],
      ["Bun 1.2", bunUrl],
    ]) {
      const cdcRes = await fetch(`${baseUrl}/api/cells/${fedCellId}/events/stream?format=ndjson&afterSeq=0&limit=10`);
      assert.equal(cdcRes.status, 200, `[${label}] CDC /events/stream failed: ${cdcRes.status}`);
      assert.ok((cdcRes.headers.get("content-type") || "").includes("application/x-ndjson"), `[${label}] CDC missing ndjson content-type`);
      const cdcBody = await cdcRes.text();
      assert.ok(cdcBody.includes('"type":"cursor"'), `[${label}] CDC missing cursor frame`);

      const ldRes = await fetch(`${baseUrl}/api/cells/${fedCellId}/export?format=jsonld`);
      assert.equal(ldRes.status, 200, `[${label}] JSON-LD export failed: ${ldRes.status}`);
      assert.ok((ldRes.headers.get("content-type") || "").includes("application/ld+json"), `[${label}] JSON-LD wrong content-type`);
      const ldJson = await ldRes.json();
      assert.ok(ldJson["@context"] && Array.isArray(ldJson["@graph"]), `[${label}] JSON-LD missing @context/@graph`);

      const csvRes = await fetch(`${baseUrl}/api/cells/${fedCellId}/export?format=csv`);
      assert.equal(csvRes.status, 200, `[${label}] CSV export failed: ${csvRes.status}`);
      assert.ok((csvRes.headers.get("content-type") || "").includes("text/csv"), `[${label}] CSV wrong content-type`);

      const pqRes = await fetch(`${baseUrl}/api/cells/${fedCellId}/export?format=parquet-schema`);
      assert.equal(pqRes.status, 200, `[${label}] parquet-schema export failed: ${pqRes.status}`);
      const pqJson = await pqRes.json();
      assert.equal(pqJson.format, "sovereign-cell-parquet-schema/v1", `[${label}] wrong parquet-schema format`);

      const epRes = await apiJson(baseUrl, `/api/cells/${fedCellId}/e2ee/epochs`);
      assert.equal(epRes.status, 200, `[${label}] GET /e2ee/epochs failed: ${epRes.status}`);
      assert.equal(epRes.json?.ok, true, `[${label}] /e2ee/epochs ok !== true`);
    }
    console.log("  ✓ 3-Host CDC stream, JSON-LD, CSV, Parquet-schema & E2EE epochs parity verified (Cloudflare DO + Node 22 + Bun 1.2)");

    console.log("\n🎉 ALL 3-HOST DISTRIBUTION MATRIX + MILESTONE 2 CHAOS + MILESTONE 3 PROXY/SSR/IDENTITY + MILESTONE 4 FEDERATION + M5 PARITY TESTS PASSED!");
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

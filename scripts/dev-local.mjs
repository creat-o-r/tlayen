/**
 * Host-agnostic local Node dev server for Sovereign Cell workspaces.
 * Avoids platform-specific workerd proxy issues in headless Windows shells while
 * running the exact same pure TypeScript Kernel, Schema IR, 17 AppPackages,
 * multi-hop scgrant_ & Scope Lens authorization, cross-Space Envelopes,
 * live keystroke OT drafts, Streamable Push MCP (JSON-RPC + SSE), and WebSockets.
 */

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { WebSocketServer } from "ws";
import { NodeSqliteFactLogStore } from "./node-sqlite-store.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const PUBLIC_DIR = path.join(ROOT, "public");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".ico": "image/x-icon",
};

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, X-Cell-Token, Idempotency-Key, X-Expected-Seq, If-Match, MCP-Session-Id, Range, X-Blob-Mime, X-Blob-Meta",
  "Access-Control-Max-Age": "86400",
};

async function loadProtocolBundle() {
  const entrySource = `
    export { APP_PACKS, APP_REGISTRY, createCellEngine, getAppPack, installAppPack, installDemoSuite, installFamilySuite, seedInstalledApps } from "./src/apps/index.ts";
    export { composeApps } from "./src/kernel/compose.ts";
    export { CausalConflictError, IntentValidationError } from "./src/kernel/engine.ts";
    export { MemoryFactLogStore } from "./src/kernel/storage.ts";
    export {
      evaluateAccess,
      extractBearerToken,
      extractCapabilityGrantJti,
      generateRawAccessToken,
      hasRequiredScope,
      hashAccessToken,
      requiredScopeForIntent,
      toPublicAccessToken,
    } from "./src/kernel/access.ts";
    export { filterEventsThroughLens, hasDataRestrictionOnLens, projectCellThroughLens } from "./src/kernel/lens.ts";
    export { applyTextPatch, transformPatch } from "./src/kernel/collab-text.ts";
    export {
      createSignedEnvelope,
      normalizeTargetCellSlug,
      verifyEnvelopeIntegrity,
    } from "./src/kernel/envelope.ts";
    export {
      buildMcpToolsChangedNotification,
      buildMcpResourcesChangedNotification,
      buildMcpResourceUpdatedNotification,
      handleCellMcpJsonRpc,
    } from "./src/kernel/mcp.ts";
    export {
      buildSiteJsonLd,
      injectSiteHtmlMeta,
      normalizeCellId,
      parseSitePath,
      parseSurfacePath,
      renderSiteJsonFeed,
      renderSiteSitemapXml,
      resolveCustomDomainSurfacePath,
      resolvePublicOrigin,
    } from "./src/runtime/routing.ts";
    export { getCellAuthStatus, handleCellAuthOperation } from "./src/runtime/auth-routes.ts";
    export {
      APP_STORAGE_LIMITS,
      parseHttpByteRange,
      sanitizeItemKind,
      sanitizeMetaObject,
      sanitizeSafeBlobMime,
      sanitizeStorageSegment,
    } from "./src/runtime/app-storage.ts";
  `;
  const result = await build({
    stdin: { contents: entrySource, resolveDir: ROOT, loader: "ts" },
    bundle: true,
    format: "esm",
    platform: "node",
    target: "node22",
    write: false,
  });
  const code = result.outputFiles[0].text;
  const dataUrl = `data:text/javascript;base64,${Buffer.from(code, "utf8").toString("base64")}`;
  return await import(dataUrl);
}

function sendJson(res, status, data, extraHeaders = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...CORS_HEADERS,
    ...extraHeaders,
  });
  res.end(body);
}

function readBody(req, limitBytes = 256 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > limitBytes) {
        reject(Object.assign(new Error("Request body exceeds 256 KB limit."), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function readBinaryBody(req, limitBytes = 4 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > limitBytes) {
        reject(Object.assign(new Error("Audio recording exceeds 4 MB limit."), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

export async function createLocalDevServer({
  port = Number(process.env.PORT || 8787),
  host = "127.0.0.1",
  dataDir = process.env.TLAYEN_DATA_DIR || path.join(ROOT, ".tlayen-data"),
  customDomainsJson = process.env.CUSTOM_DOMAINS_JSON || "",
} = {}) {
  const proto = await loadProtocolBundle();
  const cells = new Map();

  function runSerializedWrite(cell, fn) {
    const prev = cell.writeTail;
    let release;
    cell.writeTail = new Promise((resolve) => {
      release = resolve;
    });
    return prev.then(fn).finally(() => release());
  }

  function getCell(cellId) {
    let cell = cells.get(cellId);
    if (!cell) {
      const dbPath =
        dataDir === ":memory:" ? ":memory:" : path.join(dataDir, `${cellId}.sqlite`);
      const store = new NodeSqliteFactLogStore(dbPath);
      const savedMode = store.getMeta("accessMode");
      const accessMode =
        savedMode === "token-required" || savedMode === "public-read" ? savedMode : "open";
      cell = {
        id: cellId,
        store,
        writeTail: Promise.resolve(),
        sockets: new Set(),
        mcpClients: new Set(),
        sseResponses: new Set(),
        presence: new Map(),
        liveDrafts: {},
        recentOps: new Map(),
        accessMode,
        tokens: [],
        revokedGrants: [],
        envelopes: [],
        appStreams: new Map(), // `${appId}:${ns}:${key}` -> { stream, items }
        appBlobs: new Map(),   // `${appId}:${key}` -> { blob, buf }
        nextItemId: 1,
      };
      cells.set(cellId, cell);
    }
    return cell;
  }

  function getTrustedIssuerPubKeys(cell) {
    const engine = proto.createCellEngine(cell.id, cell.store);
    return engine.collectSigningKeyPosture().grantIssuers;
  }

  async function authorizeCell(cell, requiredScope, req, url, intentId) {
    const rawToken = proto.extractBearerToken(
      req.headers.authorization || null,
      typeof req.headers["x-cell-token"] === "string" ? req.headers["x-cell-token"] : null,
      url.searchParams.get("token"),
    );
    const isGrant = Boolean(rawToken && rawToken.trim().startsWith("scgrant_"));
    return proto.evaluateAccess({
      accessMode: cell.accessMode,
      requiredScope,
      intentId,
      rawToken,
      tokens: cell.tokens,
      cellId: cell.id,
      ...(isGrant
        ? {
            trustedIssuerPubKeys: getTrustedIssuerPubKeys(cell),
            revokedGrantIds: cell.revokedGrants.map((g) => g.jti),
          }
        : {}),
    });
  }

  function broadcastWs(cell, msg, excludeWs) {
    const json = JSON.stringify(msg);
    for (const ws of cell.sockets) {
      if (excludeWs && ws === excludeWs) continue;
      if (ws.readyState === 1) ws.send(json);
    }
  }

  function pushMcp(cell, notification) {
    const json = JSON.stringify(notification);
    for (const sseRes of cell.sseResponses) {
      try {
        sseRes.write(`event: message\ndata: ${json}\n\n`);
      } catch {
        cell.sseResponses.delete(sseRes);
      }
    }
    for (const ws of cell.mcpClients) {
      if (ws.readyState === 1) ws.send(json);
    }
  }

  function emitMcpUpdate(cell, { seq, headHash, intentId, schemaChanged }) {
    if (schemaChanged) {
      pushMcp(cell, proto.buildMcpToolsChangedNotification());
      pushMcp(cell, proto.buildMcpResourcesChangedNotification());
    }
    pushMcp(
      cell,
      proto.buildMcpResourceUpdatedNotification(`cell://${cell.id}/state/summary`, {
        ...(seq !== undefined ? { seq } : {}),
        ...(headHash ? { headHash } : {}),
        ...(intentId ? { intentId } : {}),
      }),
    );
  }

  async function buildState(cell, auth) {
    const engine = proto.createCellEngine(cell.id, cell.store);
    const installedApps = engine.getInstalledApps();
    let schema = engine.schema;
    let projection = engine.computeProjection();
    if (auth && (auth.lens || (auth.allowedIntents && auth.allowedIntents.length > 0) || auth.authenticated)) {
      const lensed = proto.projectCellThroughLens({
        schema,
        projection,
        lens: auth.lens,
        scopes: auth.scopes,
        allowedIntents: auth.allowedIntents,
      });
      schema = lensed.schema;
      projection = lensed.projection;
    }
    return {
      cellId: cell.id,
      schema,
      catalog: proto.APP_REGISTRY.listCatalog(),
      packs: proto.APP_PACKS,
      installedAppIds: installedApps.map((p) => p.appId),
      installedApps,
      missingAppIds: engine.getMissingAppIds(),
      accessMode: cell.accessMode,
      tokens: cell.tokens.map(proto.toPublicAccessToken),
      projection,
      events: cell.store.getAllEvents(),
      presence: [...cell.presence.values()],
      chain: await engine.verifyChain({ fromCheckpoint: true }),
      liveDrafts: cell.liveDrafts,
      envelopes: cell.envelopes,
    };
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || "/", `http://${req.headers.host || `${host}:${port}`}`);
    const pathname = url.pathname;

    if (pathname.startsWith("/api/") && req.method === "OPTIONS") {
      res.writeHead(204, CORS_HEADERS);
      res.end();
      return;
    }

    try {
      if (pathname === "/api/health" && req.method === "GET") {
        const empty = proto.composeApps([]);
        sendJson(res, 200, {
          ok: true,
          runtime: "node-local-dev",
          schemaVersion: empty.version,
          catalogApps: proto.APP_REGISTRY.listCatalog().map((a) => `${a.id}@${a.version}`),
          timestamp: new Date().toISOString(),
        });
        return;
      }

      if (pathname === "/api/catalog" && req.method === "GET") {
        sendJson(res, 200, {
          version: "sovereign-cell-ir/v1",
          apps: proto.APP_REGISTRY.listCatalog(),
          packs: proto.APP_PACKS,
        });
        return;
      }

      if (pathname === "/api/schema" && req.method === "GET") {
        const cellParam = url.searchParams.get("cell");
        if (cellParam) {
          const cid = proto.normalizeCellId(cellParam);
          if (!cid) return sendJson(res, 400, { error: "Invalid cellId." });
          const cell = getCell(cid);
          const auth = await authorizeCell(cell, "read", req, url);
          if (!auth.ok) return sendJson(res, auth.status || 401, { ok: false, error: auth.error });
          const st = await buildState(cell, auth);
          return sendJson(res, 200, {
            ...st.schema,
            installedAppIds: st.installedAppIds,
            installedApps: st.installedApps,
            catalog: st.catalog,
          });
        }
        return sendJson(res, 200, {
          ...proto.composeApps([]),
          installedAppIds: [],
          catalog: proto.APP_REGISTRY.listCatalog(),
        });
      }

      // Generic App-Scoped Binary Blobs (Layer 6 Primitive): /api/cells/:cellId/apps/:appId/blobs(/:blobKey)
      const appBlobMatch = /^\/api\/cells\/([^/]+)\/apps\/([^/]+)\/blobs(?:\/([^/]+))?$/.exec(pathname);
      if (appBlobMatch) {
        const cid = proto.normalizeCellId(decodeURIComponent(appBlobMatch[1]));
        if (!cid) return sendJson(res, 400, { error: "Invalid cellId." });
        const cell = getCell(cid);
        const appId = proto.sanitizeStorageSegment(decodeURIComponent(appBlobMatch[2]));
        const blobKey = appBlobMatch[3] ? proto.sanitizeStorageSegment(decodeURIComponent(appBlobMatch[3])) : "";
        if (!appId || (appBlobMatch[3] && !blobKey)) return sendJson(res, 400, { ok: false, error: "Invalid app blob key." });
        const engine = proto.createCellEngine(cid, cell.store);
        if (!engine.getInstalledAppIds().includes(appId)) {
          return sendJson(res, 404, { ok: false, error: `App "${appId}" is not installed in this space.` });
        }
        const mapKey = `${appId}:${blobKey}`;

        if (!blobKey && req.method === "DELETE") {
          const auth = await authorizeCell(cell, "admin", req, url);
          if (!auth.ok) return sendJson(res, auth.status || 401, { ok: false, error: auth.error });
          let blobsDeleted = 0;
          for (const k of [...cell.appBlobs.keys()]) {
            if (k.startsWith(`${appId}:`)) {
              cell.appBlobs.delete(k);
              blobsDeleted += 1;
            }
          }
          return sendJson(res, 200, { ok: true, cellId: cid, blobsDeleted });
        }
        if (blobKey && req.method === "POST") {
          const auth = await authorizeCell(cell, "read", req, url);
          if (!auth.ok) return sendJson(res, auth.status || 401, { ok: false, error: auth.error });
          const buf = await readBinaryBody(req, proto.APP_STORAGE_LIMITS.MAX_BLOB_BYTES);
          if (!buf.length) return sendJson(res, 400, { ok: false, error: "Empty binary payload." });
          const mime = proto.sanitizeSafeBlobMime(req.headers["x-blob-mime"] || req.headers["content-type"]);
          let meta = {};
          if (typeof req.headers["x-blob-meta"] === "string") {
            try { meta = proto.sanitizeMetaObject(JSON.parse(req.headers["x-blob-meta"])); } catch { meta = {}; }
          }
          const blob = { appId, blobKey, mime, byteLen: buf.length, meta, createdAt: new Date().toISOString() };
          cell.appBlobs.set(mapKey, { blob, buf });
          return sendJson(res, 201, { ok: true, cellId: cid, blob });
        }
        if (blobKey && req.method === "GET") {
          const auth = await authorizeCell(cell, "read", req, url);
          if (!auth.ok) return sendJson(res, auth.status || 401, { ok: false, error: auth.error });
          const rec = cell.appBlobs.get(mapKey);
          if (!rec) return sendJson(res, 404, { ok: false, error: "Blob not found." });
          const total = rec.buf.length;
          const range = proto.parseHttpByteRange(typeof req.headers.range === "string" ? req.headers.range : null, total);
          if (range) {
            const slice = rec.buf.subarray(range.start, range.end + 1);
            res.writeHead(206, {
              "Content-Type": rec.blob.mime,
              "Accept-Ranges": "bytes",
              "Content-Range": `bytes ${range.start}-${range.end}/${total}`,
              "Content-Length": String(slice.length),
              "Cache-Control": "private, max-age=3600",
              ...CORS_HEADERS,
            });
            res.end(slice);
            return;
          }
          res.writeHead(200, {
            "Content-Type": rec.blob.mime,
            "Accept-Ranges": "bytes",
            "Content-Length": String(total),
            "Cache-Control": "private, max-age=3600",
            ...CORS_HEADERS,
          });
          res.end(rec.buf);
          return;
        }
        if (blobKey && req.method === "DELETE") {
          const auth = await authorizeCell(cell, "admin", req, url);
          if (!auth.ok) return sendJson(res, auth.status || 401, { ok: false, error: auth.error });
          const deleted = cell.appBlobs.delete(mapKey);
          return sendJson(res, deleted ? 200 : 404, deleted ? { ok: true, cellId: cid, blobKey, deleted: true } : { ok: false, error: "Blob not found." });
        }
        return sendJson(res, 405, { error: "Method not allowed." });
      }

      // Generic App-Scoped Ephemeral Streams (Layer 6 Primitive): /api/cells/:cellId/apps/:appId/streams/:namespace(/:streamKey)
      const appStreamMatch = /^\/api\/cells\/([^/]+)\/apps\/([^/]+)\/streams\/([^/]+)(?:\/([^/]+))?$/.exec(pathname);
      if (appStreamMatch) {
        const cid = proto.normalizeCellId(decodeURIComponent(appStreamMatch[1]));
        if (!cid) return sendJson(res, 400, { error: "Invalid cellId." });
        const cell = getCell(cid);
        const appId = proto.sanitizeStorageSegment(decodeURIComponent(appStreamMatch[2]));
        const ns = proto.sanitizeStorageSegment(decodeURIComponent(appStreamMatch[3]));
        const rawKey = appStreamMatch[4] ? decodeURIComponent(appStreamMatch[4]) : "";
        const streamKey = rawKey && rawKey !== "_items" ? proto.sanitizeStorageSegment(rawKey) : rawKey;
        if (!appId || !ns || (rawKey && !streamKey)) {
          return sendJson(res, 400, { ok: false, error: "Invalid app stream key." });
        }
        const engine = proto.createCellEngine(cid, cell.store);
        if (!engine.getInstalledAppIds().includes(appId)) {
          return sendJson(res, 404, { ok: false, error: `App "${appId}" is not installed in this space.` });
        }
        const nsPrefix = `${appId}:${ns}:`;

        if (!streamKey && req.method === "GET") {
          const auth = await authorizeCell(cell, "read", req, url);
          if (!auth.ok) return sendJson(res, auth.status || 401, { ok: false, error: auth.error });
          const limit = Math.max(1, Math.min(200, Number(url.searchParams.get("limit") || 80)));
          const streams = [...cell.appStreams.entries()]
            .filter(([k]) => k.startsWith(nsPrefix))
            .map(([, v]) => v.stream)
            .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
            .slice(0, limit);
          return sendJson(res, 200, { ok: true, cellId: cid, appId, namespace: ns, streams });
        }
        if (!streamKey && req.method === "DELETE") {
          const auth = await authorizeCell(cell, "admin", req, url);
          if (!auth.ok) return sendJson(res, auth.status || 401, { ok: false, error: auth.error });
          let streamsDeleted = 0;
          for (const k of [...cell.appStreams.keys()]) {
            if (k.startsWith(nsPrefix)) {
              cell.appStreams.delete(k);
              streamsDeleted += 1;
            }
          }
          return sendJson(res, 200, { ok: true, cellId: cid, streamsDeleted });
        }
        if (streamKey === "_items" && req.method === "GET") {
          const auth = await authorizeCell(cell, "read", req, url);
          if (!auth.ok) return sendJson(res, auth.status || 401, { ok: false, error: auth.error });
          const kind = url.searchParams.get("kind") ? proto.sanitizeItemKind(url.searchParams.get("kind")) : "";
          const limit = Math.max(1, Math.min(8000, Number(url.searchParams.get("limit") || 2000)));
          const allItems = [];
          for (const [k, rec] of cell.appStreams.entries()) {
            if (!k.startsWith(nsPrefix)) continue;
            for (const it of rec.items) {
              if (!kind || it.kind === kind) allItems.push(it);
            }
          }
          allItems.sort((a, b) => b.id - a.id);
          return sendJson(res, 200, { ok: true, cellId: cid, appId, namespace: ns, items: allItems.slice(0, limit) });
        }
        const mapKey = `${nsPrefix}${streamKey}`;
        if (streamKey && req.method === "POST") {
          const auth = await authorizeCell(cell, "read", req, url);
          if (!auth.ok) return sendJson(res, auth.status || 401, { ok: false, error: auth.error });
          const body = JSON.parse((await readBody(req)).trim() || "{}");
          const nowIso = new Date().toISOString();
          const existing = cell.appStreams.get(mapKey) || {
            stream: { appId, namespace: ns, streamKey, meta: {}, byteLen: 0, itemCount: 0, createdAt: nowIso, updatedAt: nowIso },
            items: [],
          };
          let itemsStored = 0;
          let capped = false;
          for (const rawItem of Array.isArray(body.items) ? body.items.slice(0, 300) : []) {
            const payloadJson = JSON.stringify(rawItem?.payload ?? null);
            const byteLen = Buffer.byteLength(payloadJson, "utf8");
            if (byteLen > proto.APP_STORAGE_LIMITS.MAX_ITEM_BYTES || existing.stream.byteLen + byteLen > proto.APP_STORAGE_LIMITS.MAX_STREAM_BYTES) {
              capped = true;
              continue;
            }
            existing.items.push({
              id: cell.nextItemId++,
              appId,
              namespace: ns,
              streamKey,
              seq: existing.items.length + 1,
              kind: proto.sanitizeItemKind(rawItem?.kind),
              payload: rawItem?.payload ?? null,
              byteLen,
              createdAt: nowIso,
            });
            existing.stream.byteLen += byteLen;
            existing.stream.itemCount += 1;
            itemsStored += 1;
          }
          existing.stream.meta = proto.sanitizeMetaObject({
            ...existing.stream.meta,
            ...(body.metaPatch ? proto.sanitizeMetaObject(body.metaPatch) : {}),
          });
          existing.stream.updatedAt = nowIso;
          cell.appStreams.set(mapKey, existing);
          return sendJson(res, 201, { ok: true, cellId: cid, stream: existing.stream, itemsStored, capped });
        }
        if (streamKey && req.method === "GET") {
          const auth = await authorizeCell(cell, "read", req, url);
          if (!auth.ok) return sendJson(res, auth.status || 401, { ok: false, error: auth.error });
          const rec = cell.appStreams.get(mapKey);
          if (!rec) return sendJson(res, 404, { ok: false, error: "Stream not found." });
          const kind = url.searchParams.get("kind") ? proto.sanitizeItemKind(url.searchParams.get("kind")) : "";
          const items = kind ? rec.items.filter((i) => i.kind === kind) : rec.items;
          return sendJson(res, 200, { ok: true, cellId: cid, stream: rec.stream, items });
        }
        if (streamKey && req.method === "DELETE") {
          const auth = await authorizeCell(cell, "admin", req, url);
          if (!auth.ok) return sendJson(res, auth.status || 401, { ok: false, error: auth.error });
          const deleted = cell.appStreams.delete(mapKey);
          return sendJson(res, deleted ? 200 : 404, deleted ? { ok: true, cellId: cid, streamKey, deleted: true } : { ok: false, error: "Stream not found." });
        }
        return sendJson(res, 405, { error: "Method not allowed." });
      }

      // Token revocation: DELETE /api/cells/:cellId/tokens/:tokenId
      const revokeMatch = /^\/api\/cells\/([^/]+)\/tokens\/([^/]+)$/.exec(pathname);
      if (revokeMatch && req.method === "DELETE") {
        const cid = proto.normalizeCellId(decodeURIComponent(revokeMatch[1]));
        if (!cid) return sendJson(res, 400, { error: "Invalid cellId." });
        const cell = getCell(cid);
        const auth = await authorizeCell(cell, "admin", req, url);
        if (!auth.ok) return sendJson(res, auth.status || 401, { ok: false, error: auth.error });
        const tokenId = decodeURIComponent(revokeMatch[2]);
        const target = cell.tokens.find((t) => t.id === tokenId && t.revokedAt === null);
        if (!target) return sendJson(res, 404, { ok: false, error: "Token not found or already revoked." });
        target.revokedAt = new Date().toISOString();
        return sendJson(res, 200, { ok: true, tokens: cell.tokens.map(proto.toPublicAccessToken) });
      }

      // Envelope resolution: POST /api/cells/:cellId/envelopes/:envelopeId/resolve
      const envResolveMatch = /^\/api\/cells\/([^/]+)\/envelopes\/([^/]+)\/resolve$/.exec(pathname);
      if (envResolveMatch && req.method === "POST") {
        const cid = proto.normalizeCellId(decodeURIComponent(envResolveMatch[1]));
        if (!cid) return sendJson(res, 400, { error: "Invalid cellId." });
        const cell = getCell(cid);
        const auth = await authorizeCell(cell, "write", req, url);
        if (!auth.ok) return sendJson(res, auth.status || 401, { ok: false, error: auth.error });
        const envId = decodeURIComponent(envResolveMatch[2]);
        const env = cell.envelopes.find((e) => e.id === envId && e.direction === "inbound");
        if (!env) return sendJson(res, 404, { ok: false, error: "Inbound envelope not found." });
        const body = JSON.parse((await readBody(req)).trim() || "{}");
        env.status = body.action === "reject" ? "rejected" : "accepted";
        env.resolvedAt = new Date().toISOString();
        const st = await buildState(cell);
        broadcastWs(cell, { type: "cell:sync", ...st });
        return sendJson(res, 200, { ok: true, envelope: env, state: st });
      }

      // Envelope send & inbox: POST /api/cells/:cellId/envelopes/(send|inbox)
      const envActionMatch = /^\/api\/cells\/([^/]+)\/envelopes\/(send|inbox)$/.exec(pathname);
      if (envActionMatch && req.method === "POST") {
        const cid = proto.normalizeCellId(decodeURIComponent(envActionMatch[1]));
        if (!cid) return sendJson(res, 400, { error: "Invalid cellId." });
        const action = envActionMatch[2];
        const cell = getCell(cid);
        const body = JSON.parse((await readBody(req)).trim() || "{}");

        if (action === "inbox") {
          const check = await proto.verifyEnvelopeIntegrity(body);
          if (!check.ok) return sendJson(res, 400, { ok: false, error: check.error });
          const stored = {
            ...body,
            direction: "inbound",
            status: "pending",
            verifiedSignature: Boolean(check.verifiedSignature),
            acceptedEventId: null,
            resolvedAt: null,
          };
          cell.envelopes.unshift(stored);
          const st = await buildState(cell);
          broadcastWs(cell, { type: "cell:sync", ...st });
          return sendJson(res, 201, { ok: true, envelope: stored });
        }

        const auth = await authorizeCell(cell, "write", req, url);
        if (!auth.ok) return sendJson(res, auth.status || 401, { ok: false, error: auth.error });
        const toCell = proto.normalizeTargetCellSlug(body.toCell);
        if (!toCell) return sendJson(res, 400, { ok: false, error: "Invalid target cell handle." });
        const wire = await proto.createSignedEnvelope({
          fromCell: cid,
          toCell,
          fromAlias: body.fromAlias || auth.principalAlias || "@local",
          fromActorId: body.fromActorId || "peer:local",
          kind: body.kind || "note.share",
          summary: body.summary || "Shared record",
          suggestedIntentId: body.suggestedIntentId,
          suggestedPayload: body.suggestedPayload,
          sourceEntityId: body.sourceEntityId,
          sourceRecordId: body.sourceRecordId,
          toAlias: body.toAlias,
          senderPubKey: body.senderPubKey,
          signature: body.signature,
        });
        const outbound = {
          ...wire,
          direction: "outbound",
          status: "sent",
          verifiedSignature: Boolean(wire.signature),
          acceptedEventId: null,
          resolvedAt: null,
        };
        cell.envelopes.unshift(outbound);
        const target = getCell(toCell);
        const inbound = {
          ...wire,
          direction: "inbound",
          status: "pending",
          verifiedSignature: Boolean(wire.signature),
          acceptedEventId: null,
          resolvedAt: null,
        };
        target.envelopes.unshift(inbound);
        broadcastWs(target, { type: "cell:sync", ...(await buildState(target)) });
        return sendJson(res, 201, { ok: true, envelope: outbound });
      }

      const packMatch = /^\/api\/cells\/([^/]+)\/packs\/([^/]+)$/.exec(pathname);
      if (packMatch && req.method === "POST") {
        const cid = proto.normalizeCellId(decodeURIComponent(packMatch[1]));
        if (!cid) return sendJson(res, 400, { error: "Invalid cellId." });
        const packId = decodeURIComponent(packMatch[2]).trim().toLowerCase();
        if (!proto.getAppPack(packId)) return sendJson(res, 404, { ok: false, error: `Unknown pack "${packId}".` });
        const cell = getCell(cid);
        const auth = await authorizeCell(cell, "admin", req, url);
        if (!auth.ok) return sendJson(res, auth.status || 401, { ok: false, error: auth.error });
        const bodyText = await readBody(req);
        const body = bodyText.trim() ? JSON.parse(bodyText) : {};
        const engine = proto.createCellEngine(cid, cell.store);
        const actor = {
          id: body.actor?.id || "system:local",
          alias: body.actor?.alias || "@local",
          role: "owner",
        };
        const includeSample = typeof body.includeSampleData === "boolean" ? body.includeSampleData : true;
        const result = await proto.installAppPack(engine, packId, actor, includeSample);
        const state = await buildState(cell);
        if (result.installed.length > 0 || result.seeded > 0) {
          broadcastWs(cell, { type: "cell:sync", ...state });
          emitMcpUpdate(cell, {
            seq: state.projection.lastSeq,
            headHash: state.chain.headHash,
            schemaChanged: result.installed.length > 0,
          });
        }
        return sendJson(res, 200, { ...result, state });
      }

      const cellMatch =
        /^\/api\/cells\/([^/]+)\/(state|intents|dry-run|mcp|seed|demo-suite|family-suite|replay|events|export|import|auth|tokens|access|envelopes|grants|sessions)$/.exec(
          pathname,
        );
      if (cellMatch) {
        const cid = proto.normalizeCellId(decodeURIComponent(cellMatch[1]));
        if (!cid) return sendJson(res, 400, { error: "Invalid cellId." });
        const action = cellMatch[2];
        const cell = getCell(cid);
        const engine = proto.createCellEngine(cid, cell.store);

        if (action === "state" && req.method === "GET") {
          const auth = await authorizeCell(cell, "read", req, url);
          if (!auth.ok) return sendJson(res, auth.status || 401, { ok: false, error: auth.error });
          return sendJson(res, 200, await buildState(cell, auth));
        }
        if (action === "auth" && req.method === "GET") {
          const auth = await authorizeCell(cell, "read", req, url);
          if (!auth.ok) return sendJson(res, auth.status || 401, { ok: false, error: auth.error });
          return sendJson(res, 200, { ok: true, ...proto.getCellAuthStatus(cid, cell.store) });
        }
        if (action === "auth" && req.method === "POST") {
          const body = JSON.parse((await readBody(req)).trim() || "{}");
          const writeAuth = await authorizeCell(cell, "write", req, url);
          const { origin: reqOrigin, hostname: reqHost } = proto.resolvePublicOrigin(url, req.headers);
          const result = await runSerializedWrite(cell, () =>
            proto.handleCellAuthOperation({
              cellId: cid,
              body,
              store: cell.store,
              rpId: reqHost || url.hostname,
              origin: reqOrigin,
              canWrite: Boolean(writeAuth.ok),
              allowSandboxOtp: process.env.MAIL_SANDBOX_RETURN_OTP !== "0",
            }),
          );
          return sendJson(res, result.status, result.body);
        }
        if (action === "tokens" && req.method === "GET") {
          const auth = await authorizeCell(cell, "read", req, url);
          if (!auth.ok) return sendJson(res, auth.status || 401, { ok: false, error: auth.error });
          return sendJson(res, 200, {
            accessMode: cell.accessMode,
            tokens: cell.tokens.map(proto.toPublicAccessToken),
          });
        }
        if (action === "tokens" && req.method === "POST") {
          const auth = await authorizeCell(cell, "admin", req, url);
          if (!auth.ok) return sendJson(res, auth.status || 401, { ok: false, error: auth.error });
          const body = JSON.parse((await readBody(req)).trim() || "{}");
          const rawToken = proto.generateRawAccessToken();
          const tokenHash = await proto.hashAccessToken(rawToken);
          const stored = {
            id: `tok_${crypto.randomUUID().slice(0, 12)}`,
            label: String(body.label || "local-token").slice(0, 64),
            tokenHash,
            scopes: Array.isArray(body.scopes) && body.scopes.length > 0 ? body.scopes : ["read"],
            ...(Array.isArray(body.allowedIntents) && body.allowedIntents.length > 0
              ? { allowedIntents: body.allowedIntents.map(String) }
              : {}),
            createdAt: new Date().toISOString(),
            createdBy: auth.principalAlias || "@local",
            revokedAt: null,
          };
          cell.tokens.push(stored);
          return sendJson(res, 201, {
            ok: true,
            token: proto.toPublicAccessToken(stored),
            secret: rawToken,
            accessMode: cell.accessMode,
            tokens: cell.tokens.map(proto.toPublicAccessToken),
          });
        }
        if (action === "access" && req.method === "POST") {
          const auth = await authorizeCell(cell, "admin", req, url);
          if (!auth.ok) return sendJson(res, auth.status || 401, { ok: false, error: auth.error });
          const body = JSON.parse((await readBody(req)).trim() || "{}");
          const mode = String(body.accessMode ?? body.mode ?? "");
          if (mode !== "open" && mode !== "public-read" && mode !== "token-required") {
            return sendJson(res, 400, {
              ok: false,
              error: 'accessMode must be "open", "public-read", or "token-required".',
            });
          }
          cell.accessMode = mode;
          cell.store.setMeta("accessMode", mode);
          return sendJson(res, 200, {
            ok: true,
            accessMode: cell.accessMode,
            tokens: cell.tokens.map(proto.toPublicAccessToken),
          });
        }
        if (action === "envelopes" && req.method === "GET") {
          const auth = await authorizeCell(cell, "read", req, url);
          if (!auth.ok) return sendJson(res, auth.status || 401, { ok: false, error: auth.error });
          return sendJson(res, 200, { ok: true, envelopes: cell.envelopes });
        }
        if (action === "grants" && req.method === "GET") {
          const auth = await authorizeCell(cell, "read", req, url);
          if (!auth.ok) return sendJson(res, auth.status || 401, { ok: false, error: auth.error });
          return sendJson(res, 200, { ok: true, revokedGrants: cell.revokedGrants });
        }
        if (action === "grants" && req.method === "POST") {
          const auth = await authorizeCell(cell, "admin", req, url);
          if (!auth.ok) return sendJson(res, auth.status || 401, { ok: false, error: auth.error });
          const body = JSON.parse((await readBody(req)).trim() || "{}");
          const jti = proto.extractCapabilityGrantJti(String(body.grant ?? body.jti ?? ""));
          if (!jti) return sendJson(res, 400, { ok: false, error: "Provide valid grant or jti." });
          const entry = {
            jti,
            ...(body.reason ? { reason: String(body.reason) } : {}),
            revokedBy: auth.principalAlias || "@local",
            revokedAt: new Date().toISOString(),
          };
          cell.revokedGrants.push(entry);
          return sendJson(res, 200, { ok: true, revokedGrant: entry, revokedGrants: cell.revokedGrants });
        }
        if (action === "sessions" && req.method === "GET") {
          const auth = await authorizeCell(cell, "read", req, url);
          if (!auth.ok) return sendJson(res, auth.status || 401, { ok: false, error: auth.error });
          return sendJson(res, 200, { ok: true, sessions: [...cell.presence.values()] });
        }
        if (action === "export" && req.method === "GET") {
          const auth = await authorizeCell(cell, "read", req, url);
          if (!auth.ok) return sendJson(res, auth.status || 401, { ok: false, error: auth.error });
          return sendJson(res, 200, await engine.exportBundle());
        }
        if (action === "replay" && req.method === "POST") {
          const auth = await authorizeCell(cell, "write", req, url);
          if (!auth.ok) return sendJson(res, auth.status || 401, { ok: false, error: auth.error });
          cell.store.clearCheckpoint();
          const st = await buildState(cell, auth);
          return sendJson(res, 200, { ok: true, chain: st.chain, projection: st.projection });
        }
        if (action === "mcp" && req.method === "GET") {
          const auth = await authorizeCell(cell, "read", req, url);
          if (!auth.ok) return sendJson(res, auth.status || 401, { ok: false, error: auth.error });
          res.writeHead(200, {
            "Content-Type": "text/event-stream; charset=utf-8",
            "Cache-Control": "no-cache, no-transform",
            Connection: "keep-alive",
            ...CORS_HEADERS,
          });
          cell.sseResponses.add(res);
          const last = cell.store.getLastEvent();
          res.write(`event: endpoint\ndata: /api/cells/${cid}/mcp\n\n`);
          res.write(
            `event: message\ndata: ${JSON.stringify({
              jsonrpc: "2.0",
              method: "notifications/resources/updated",
              params: {
                uri: `cell://${cid}/state/summary`,
                _meta: { seq: last ? last.seq : 0, installedAppIds: engine.getInstalledAppIds() },
              },
            })}\n\n`,
          );
          req.on("close", () => cell.sseResponses.delete(res));
          return;
        }
        if (action === "mcp" && req.method === "POST") {
          const auth = await authorizeCell(cell, "read", req, url);
          if (!auth.ok) return sendJson(res, auth.status || 401, { ok: false, error: auth.error });
          const rawBody = await readBody(req);
          const rpc = rawBody.trim() ? JSON.parse(rawBody) : {};
          const isAdmin = Boolean(auth.authenticated && auth.scopes.includes("admin"));
          const response = await proto.handleCellMcpJsonRpc(
            engine,
            rpc,
            {
              scopes: auth.scopes,
              allowedIntents: auth.allowedIntents,
              lens: auth.lens,
              actor: {
                id: `mcp:${auth.principalAlias || "@mcp"}`,
                alias: auth.principalAlias || "@mcp",
                role: isAdmin ? "owner" : "member",
              },
              lockedWorkspaceNonAdmin: cell.accessMode !== "open" && !isAdmin,
            },
            {
              dispatchIntent: async (dispatchReq) => {
                try {
                  const resEv = await engine.dispatchIntent(dispatchReq);
                  const chain = await engine.verifyChain({ fromCheckpoint: true });
                  if (!resEv.deduplicated) {
                    const st = await buildState(cell);
                    broadcastWs(cell, { type: "cell:update", event: resEv.event, deltaEvents: resEv.events, ...st });
                    emitMcpUpdate(cell, {
                      seq: resEv.event.seq,
                      headHash: chain.headHash,
                      intentId: resEv.event.intentId,
                      schemaChanged:
                        resEv.event.intentId === "kernel.installApp" ||
                        resEv.event.intentId === "kernel.uninstallApp",
                    });
                  }
                  return {
                    ok: true,
                    ...(resEv.deduplicated ? { deduplicated: true } : {}),
                    event: resEv.event,
                    projection: resEv.projection,
                  };
                } catch (err) {
                  if (err instanceof proto.CausalConflictError) {
                    return {
                      ok: false,
                      conflict: true,
                      error: err.message,
                      currentSeq: err.currentSeq,
                      currentHeadHash: err.currentHeadHash,
                      missedEvents: err.missedEvents,
                    };
                  }
                  if (err instanceof proto.IntentValidationError) {
                    return { ok: false, error: err.message, issues: err.issues };
                  }
                  return { ok: false, error: err instanceof Error ? err.message : String(err) };
                }
              },
            },
          );
          if (response === null) {
            res.writeHead(202, CORS_HEADERS);
            res.end();
            return;
          }
          return sendJson(res, 200, response);
        }
        if (action === "dry-run" && req.method === "POST") {
          const auth = await authorizeCell(cell, "read", req, url);
          if (!auth.ok) return sendJson(res, auth.status || 401, { ok: false, error: auth.error });
          const rawBody = await readBody(req);
          const input = rawBody.trim() ? JSON.parse(rawBody) : {};
          const actor = {
            id: input.actor?.id || "peer:dry-run",
            alias: input.actor?.alias || auth.principalAlias || "@dry-run",
            role: "owner",
          };
          const list = Array.isArray(input.intents)
            ? input.intents
            : input.intentId
              ? [
                  {
                    intentId: input.intentId,
                    payload: input.payload ?? {},
                    expectedSeq: input.expectedSeq,
                    expectedHeadHash: input.expectedHeadHash,
                    causality: input.causality,
                  },
                ]
              : [];
          const sim = await engine.simulateIntents({
            intents: list.map((x) => ({
              intentId: String(x.intentId ?? ""),
              payload: x.payload ?? {},
              actor,
              effectiveDate: x.effectiveDate,
              expectedSeq: x.expectedSeq,
              expectedHeadHash: x.expectedHeadHash,
              causality: x.causality,
              lens: auth.lens,
            })),
          });
          return sendJson(res, sim.ok ? 200 : sim.conflict ? 409 : 400, sim);
        }
        if (action === "intents" && req.method === "POST") {
          const rawBody = await readBody(req);
          const input = rawBody.trim() ? JSON.parse(rawBody) : {};
          const intentId = String(input.intentId ?? "");
          const auth = await authorizeCell(cell, proto.requiredScopeForIntent(intentId), req, url, intentId);
          if (!auth.ok) return sendJson(res, auth.status || 401, { ok: false, error: auth.error });
          const headerSeq = req.headers["x-expected-seq"];
          const expectedSeq =
            typeof input.expectedSeq === "number"
              ? input.expectedSeq
              : typeof headerSeq === "string" && /^\d+$/.test(headerSeq.trim())
                ? Number(headerSeq.trim())
                : undefined;
          const ifMatch =
            typeof req.headers["if-match"] === "string"
              ? req.headers["if-match"].trim().replace(/^"|"$/g, "")
              : undefined;
          const expectedHeadHash =
            typeof input.expectedHeadHash === "string" ? input.expectedHeadHash : ifMatch || undefined;
          const idempotencyKey =
            typeof input.idempotencyKey === "string"
              ? input.idempotencyKey
              : typeof req.headers["idempotency-key"] === "string"
                ? req.headers["idempotency-key"]
                : undefined;
          const isAdmin = Boolean(auth.authenticated && auth.scopes.includes("admin"));
          const actor = {
            id: input.actor?.id || `peer:${crypto.randomUUID()}`,
            alias: auth.authenticated && auth.principalAlias ? auth.principalAlias : input.actor?.alias || "@local",
            role: isAdmin ? "owner" : "member",
          };
          if (input.dryRun === true || url.searchParams.get("dryRun") === "1") {
            const sim = await engine.simulateIntents({
              intents: [
                {
                  intentId,
                  payload: input.payload ?? {},
                  actor,
                  effectiveDate: input.effectiveDate,
                  expectedSeq,
                  expectedHeadHash,
                  causality: input.causality,
                  lens: auth.lens,
                },
              ],
            });
            return sendJson(res, sim.ok ? 200 : sim.conflict ? 409 : 400, sim);
          }
          try {
            const resEv = await runSerializedWrite(cell, () =>
              engine.dispatchIntent({
                intentId,
                payload: input.payload ?? {},
                actor,
                effectiveDate: input.effectiveDate,
                actorPubKey: input.actorPubKey ?? input.actor?.pubKey,
                actorSig: input.actorSig,
                idempotencyKey,
                expectedSeq,
                expectedHeadHash,
                causality: input.causality,
                lens: auth.lens,
                maxAgentHops: auth.lens?.maxHops,
                allowExplicitEventId: false,
              }),
            );
            const st = await buildState(cell, auth);
            if (!resEv.deduplicated) {
              const fullSt = await buildState(cell);
              broadcastWs(cell, { type: "cell:update", event: resEv.event, deltaEvents: resEv.events, ...fullSt });
              emitMcpUpdate(cell, {
                seq: resEv.event.seq,
                headHash: fullSt.chain.headHash,
                intentId: resEv.event.intentId,
                schemaChanged:
                  resEv.event.intentId === "kernel.installApp" ||
                  resEv.event.intentId === "kernel.uninstallApp",
              });
            }
            return sendJson(res, resEv.deduplicated ? 200 : 201, {
              ok: true,
              ...(resEv.deduplicated ? { deduplicated: true } : {}),
              event: resEv.event,
              ...st,
            });
          } catch (err) {
            if (err instanceof proto.CausalConflictError) {
              return sendJson(res, 409, {
                ok: false,
                conflict: true,
                error: err.message,
                expectedSeq: err.expectedSeq,
                expectedHeadHash: err.expectedHeadHash,
                currentSeq: err.currentSeq,
                currentHeadHash: err.currentHeadHash,
                missedEvents: err.missedEvents,
              });
            }
            if (err instanceof proto.IntentValidationError) {
              return sendJson(res, 400, { ok: false, error: err.message, issues: err.issues });
            }
            throw err;
          }
        }
        if (action === "events" && req.method === "GET") {
          const auth = await authorizeCell(cell, "read", req, url);
          if (!auth.ok) return sendJson(res, auth.status || 401, { ok: false, error: auth.error });
          const afterSeqRaw = url.searchParams.get("afterSeq");
          const beforeSeqRaw = url.searchParams.get("beforeSeq");
          const limitRaw = url.searchParams.get("limit");
          const page = cell.store.getEventsPaginated({
            ...(afterSeqRaw !== null && afterSeqRaw !== "" ? { afterSeq: Number(afterSeqRaw) } : {}),
            ...(beforeSeqRaw !== null && beforeSeqRaw !== "" ? { beforeSeq: Number(beforeSeqRaw) } : {}),
            ...(limitRaw !== null && limitRaw !== "" ? { limit: Number(limitRaw) } : {}),
          });
          let events = page.events;
          if (auth.lens && proto.hasDataRestrictionOnLens(auth.lens)) {
            const fullSchema = engine.schema;
            const fullProj = engine.computeProjection();
            const lensed = proto.projectCellThroughLens({
              schema: fullSchema,
              projection: fullProj,
              lens: auth.lens,
            });
            events = proto.filterEventsThroughLens(page.events, {
              fullSchema,
              lensedSchema: lensed.schema,
              lensedProjection: lensed.projection,
              lens: auth.lens,
            });
          }
          return sendJson(res, 200, {
            ok: true,
            cellId: cell.id,
            events,
            hasMore: page.hasMore,
            nextAfterSeq: page.nextAfterSeq,
            totalCount: page.totalCount,
          });
        }
        if (action === "import" && req.method === "POST") {
          const auth = await authorizeCell(cell, "admin", req, url);
          if (!auth.ok) return sendJson(res, auth.status || 401, { ok: false, error: auth.error });
          const rawBody = await readBody(req);
          let bundle;
          try {
            bundle = JSON.parse(rawBody);
          } catch {
            return sendJson(res, 400, { ok: false, error: "Invalid JSON bundle payload." });
          }
          const result = await runSerializedWrite(cell, () => engine.importBundle(bundle));
          if (!result.ok) {
            return sendJson(res, 400, result);
          }
          const st = await buildState(cell);
          if (result.importedCount > 0) {
            broadcastWs(cell, { type: "cell:sync", ...st });
            emitMcpUpdate(cell, {
              seq: st.projection.lastSeq,
              headHash: st.chain.headHash,
              schemaChanged: true,
            });
          }
          return sendJson(res, 200, { ...result, state: st });
        }
        if ((action === "demo-suite" || action === "family-suite" || action === "seed") && req.method === "POST") {
          const auth = await authorizeCell(cell, "admin", req, url);
          if (!auth.ok) return sendJson(res, auth.status || 401, { ok: false, error: auth.error });
          const rawBody = await readBody(req);
          const body = rawBody.trim() ? JSON.parse(rawBody) : {};
          const actor = { id: body.actor?.id || "system:local", alias: body.actor?.alias || "@local", role: "owner" };
          const result = await runSerializedWrite(cell, () =>
            action === "demo-suite"
              ? proto.installDemoSuite(engine, actor, body.includeSampleData !== false)
              : action === "family-suite"
                ? proto.installFamilySuite(engine, actor, body.includeSampleData !== false)
                : proto.seedInstalledApps(engine, actor).then((seeded) => ({ seeded })),
          );
          const st = await buildState(cell);
          broadcastWs(cell, { type: "cell:sync", ...st });
          emitMcpUpdate(cell, {
            seq: st.projection.lastSeq,
            headHash: st.chain.headHash,
            schemaChanged: action !== "seed",
          });
          return sendJson(res, 200, { ...result, state: st });
        }
      }

      if (pathname.startsWith("/api/")) {
        return sendJson(res, 404, { error: "API endpoint not found." });
      }

      // Living Website SSR, custom-domain Host routing, JSON-LD, #sc-initial-state, sitemap.xml & feed.json parity
      const { origin: publicOrigin, hostname: publicHostname } = proto.resolvePublicOrigin(url, req.headers);
      const registeredAdapters = proto.APP_REGISTRY.listPackages()
        .map((p) => ({ appId: p.def.id, adapter: p.surfaceAdapter }))
        .filter((e) => Boolean(e.adapter));
      const defaultAdapter = registeredAdapters[0]?.adapter;
      const customDomainRoute =
        req.method === "GET" && defaultAdapter && customDomainsJson
          ? proto.resolveCustomDomainSurfacePath(
              pathname,
              publicHostname,
              customDomainsJson,
              defaultAdapter.routePrefix,
            )
          : null;

      const surfaceRoute =
        customDomainRoute ??
        (req.method === "GET"
          ? proto.parseSurfacePath(
              pathname,
              registeredAdapters.map((e) => e.adapter.routePrefix),
            )
          : null);

      if (surfaceRoute) {
        const matched = registeredAdapters.find((e) => e.adapter.routePrefix === surfaceRoute.prefix);
        if (matched) {
          const { adapter } = matched;
          const cell = getCell(surfaceRoute.cellId);
          const auth = await authorizeCell(cell, "read", req, url);
          if (surfaceRoute.special === "sitemap.xml" || surfaceRoute.special === "feed.json") {
            if (!auth.ok) return sendJson(res, auth.status || 401, { ok: false, error: auth.error });
            const st = await buildState(cell, auth);
            if (surfaceRoute.special === "sitemap.xml") {
              const routes = adapter.listPublishedRoutes?.({
                cellId: surfaceRoute.cellId,
                projection: st.projection,
              }) ?? [{ slug: "", path: `${adapter.routePrefix}/${surfaceRoute.cellId}` }];
              res.writeHead(200, { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "no-store" });
              res.end(proto.renderSiteSitemapXml(publicOrigin, routes));
              return;
            }
            const meta = adapter.resolveMeta({
              cellId: surfaceRoute.cellId,
              slug: null,
              projection: st.projection,
            });
            const items = adapter.listFeedItems?.({
              cellId: surfaceRoute.cellId,
              projection: st.projection,
            }) ?? [];
            res.writeHead(200, { "Content-Type": "application/feed+json; charset=utf-8", "Cache-Control": "no-store" });
            res.end(
              proto.renderSiteJsonFeed(publicOrigin, {
                title: meta.title || `@${surfaceRoute.cellId}`,
                description: meta.description,
                homePath: `${adapter.routePrefix}/${surfaceRoute.cellId}`,
                feedPath: `${adapter.routePrefix}/${surfaceRoute.cellId}/feed.json`,
                items,
              }),
            );
            return;
          }

          const indexHtml = fs.readFileSync(path.join(PUBLIC_DIR, "index.html"), "utf8");
          if (auth.ok) {
            const st = await buildState(cell, auth);
            const meta = adapter.resolveMeta({
              cellId: surfaceRoute.cellId,
              slug: surfaceRoute.slug,
              projection: st.projection,
            });
            const canonicalUrl = customDomainRoute
              ? `${publicOrigin}${surfaceRoute.slug ? `/${surfaceRoute.slug}` : "/"}`
              : meta.canonicalPath
                ? `${publicOrigin}${meta.canonicalPath}`
                : undefined;
            const ssrFallbackHtml = adapter.renderSsrFallback?.({
              cellId: surfaceRoute.cellId,
              slug: surfaceRoute.slug,
              schema: st.schema,
              projection: st.projection,
            });
            const jsonLd = proto.buildSiteJsonLd({
              cellId: surfaceRoute.cellId,
              title: meta.title || `@${surfaceRoute.cellId}`,
              description: meta.description,
              url: `${publicOrigin}${pathname}`,
              canonicalUrl,
              slug: surfaceRoute.slug,
            });
            const html = proto.injectSiteHtmlMeta(indexHtml, {
              title: meta.title || `@${surfaceRoute.cellId}`,
              description: meta.description,
              url: `${publicOrigin}${pathname}`,
              canonicalUrl,
              visitorMode: meta.visitorMode ?? true,
              ssrFallbackHtml,
              initialStateJson: JSON.stringify(st),
              jsonLd,
            });
            res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
            res.end(html);
            return;
          }
          const lockedHtml = proto.injectSiteHtmlMeta(indexHtml, {
            title: `@${surfaceRoute.cellId}`,
            visitorMode: true,
          });
          res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
          res.end(lockedHtml);
          return;
        }
      }

      // Serve static assets with SPA fallback
      const relPath = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
      const candidate = path.resolve(PUBLIC_DIR, relPath);
      if (candidate.startsWith(PUBLIC_DIR) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        const ext = path.extname(candidate).toLowerCase();
        res.writeHead(200, {
          "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
          "Cache-Control": "no-store",
        });
        fs.createReadStream(candidate).pipe(res);
        return;
      }

      const indexHtml = fs.readFileSync(path.join(PUBLIC_DIR, "index.html"), "utf8");
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
      res.end(indexHtml);
    } catch (err) {
      const status = typeof err?.status === "number" ? err.status : 500;
      sendJson(res, status, { ok: false, error: err instanceof Error ? err.message : String(err) });
    }
  });

  const wss = new WebSocketServer({ noServer: true });
  server.on("upgrade", (req, socket, head) => {
    const url = new URL(req.url || "/", `http://${req.headers.host || `${host}:${port}`}`);
    const match = /^\/ws\/cells\/([^/]+)$/.exec(url.pathname);
    if (!match) {
      socket.destroy();
      return;
    }
    const cid = proto.normalizeCellId(decodeURIComponent(match[1]));
    if (!cid) {
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, async (ws) => {
      const cell = getCell(cid);
      const auth = await authorizeCell(cell, "read", req, url);
      if (!auth.ok) {
        ws.close(4001, auth.error || "Unauthorized");
        return;
      }
      const sessionId = crypto.randomUUID();
      const isMcp = url.searchParams.get("mode") === "mcp";
      cell.sockets.add(ws);
      if (isMcp) cell.mcpClients.add(ws);
      cell.presence.set(sessionId, {
        sessionId,
        alias: auth.principalAlias || url.searchParams.get("alias") || "@guest",
        color: url.searchParams.get("color") || "#0ea5e9",
        activeView: url.searchParams.get("view") || "overview",
        activeNoteId: null,
        connectedAt: new Date().toISOString(),
      });
      const st = await buildState(cell, auth);
      ws.send(JSON.stringify({ type: "cell:init", sessionId, ...st }));
      broadcastWs(cell, { type: "presence", presence: [...cell.presence.values()] });

      ws.on("message", async (raw) => {
        const text = raw.toString("utf8");
        if (text === "ping") {
          ws.send("pong");
          return;
        }
        try {
          const msg = JSON.parse(text);
          if (msg.jsonrpc === "2.0" && typeof msg.method === "string") {
            cell.mcpClients.add(ws);
            const engine = proto.createCellEngine(cid, cell.store);
            const reply = await proto.handleCellMcpJsonRpc(engine, msg, {
              scopes: auth.scopes,
              allowedIntents: auth.allowedIntents,
              lens: auth.lens,
              actor: { id: `mcp:${sessionId}`, alias: auth.principalAlias || "@mcp", role: "member" },
            });
            if (reply) ws.send(JSON.stringify(reply));
          } else if (msg.type === "draft:patch" && typeof msg.noteId === "string" && msg.op) {
            if (!proto.hasRequiredScope(auth.scopes, "write")) {
              ws.send(JSON.stringify({ type: "error", error: "Write scope required to edit live notes." }));
              return;
            }
            const noteId = msg.noteId;
            const field = msg.field === "alias" ? "alias" : "content";
            const existing = cell.liveDrafts[noteId] || {
              noteId,
              alias: "",
              content: "",
              rev: 0,
              updatedBy: "@guest",
              updatedAt: new Date().toISOString(),
            };
            const history = cell.recentOps.get(noteId) || [];
            let op = msg.op;
            const baseRev = Number(msg.baseRev ?? existing.rev);
            if (baseRev < existing.rev) {
              for (const past of history) {
                if (past.rev > baseRev && past.field === field) {
                  op = proto.transformPatch(op, past.op);
                }
              }
            }
            const nextVal = proto.applyTextPatch(existing[field], op);
            const updated = {
              ...existing,
              [field]: nextVal,
              rev: existing.rev + 1,
              updatedBy: auth.principalAlias || url.searchParams.get("alias") || "@guest",
              updatedAt: new Date().toISOString(),
            };
            cell.liveDrafts[noteId] = updated;
            history.push({ rev: updated.rev, field, op });
            if (history.length > 64) history.shift();
            cell.recentOps.set(noteId, history);
            broadcastWs(cell, { type: "draft:update", draft: updated, field, op, sessionId }, ws);
          } else if (msg.type === "presence:set") {
            const cur = cell.presence.get(sessionId);
            if (cur) {
              if (typeof msg.alias === "string") cur.alias = msg.alias;
              if (typeof msg.activeView === "string") cur.activeView = msg.activeView;
              broadcastWs(cell, { type: "presence", presence: [...cell.presence.values()] });
            }
          }
        } catch {
          ws.send(JSON.stringify({ type: "error", error: "Invalid JSON message." }));
        }
      });
      ws.on("close", () => {
        cell.sockets.delete(ws);
        cell.mcpClients.delete(ws);
        cell.presence.delete(sessionId);
        broadcastWs(cell, { type: "presence", presence: [...cell.presence.values()] });
      });
    });
  });

  await new Promise((resolve) => server.listen(port, host, resolve));
  const address = server.address();
  const actualPort = typeof address === "object" && address ? address.port : port;
  return {
    server,
    wss,
    port: actualPort,
    url: `http://${host}:${actualPort}`,
    async close() {
      for (const cell of cells.values()) {
        for (const sseRes of cell.sseResponses) sseRes.end();
        for (const ws of cell.sockets) ws.close();
        cell.store?.close?.();
      }
      await new Promise((resolve) => wss.close(() => resolve()));
      server.closeAllConnections?.();
      await new Promise((resolve) => server.close(() => resolve()));
    },
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  createLocalDevServer()
    .then(({ url }) => {
      console.log(`Local dev server listening at ${url}`);
    })
    .catch((err) => {
      console.error("Failed to start local dev server:", err);
      process.exit(1);
    });
}

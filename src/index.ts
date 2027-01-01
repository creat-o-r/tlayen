/**
 * Cloudflare Worker Entrypoint
 * Routes API RPC calls and WebSocket upgrades to per-Cell SovereignCellDO instances.
 */

import { APP_PACKS, APP_REGISTRY, getAppPack } from "./apps";
import { extractBearerToken, requiredScopeForIntent } from "./kernel/access";
import { composeApps } from "./kernel/compose";
import { buildFederationManifest } from "./kernel/e2ee";
import { SovereignCellDO } from "./runtime/cell-do";
import {
  createJsonDomainResolver,
  isProtectedRootCell,
  normalizeCellId,
  resolveCorsHeaders,
  resolvePublicOrigin,
} from "./runtime/routing";
import { parseFederationConfigFromEnv } from "./runtime/federation";
import { handleSurfaceRequest } from "./runtime/surface-router";
import { hasDataRestrictionOnLens, lensCoversAppStorage } from "./kernel/lens";
import type { CellProjection, CompiledCellSchema } from "./kernel/ir";
import { formatCdcStreamResponse, formatCellExportResponse } from "./runtime/cell-coordinator";
import { APP_STORAGE_LIMITS, APP_STORAGE_OUTSIDE_LENS, parseHttpByteRange } from "./runtime/app-storage";

export { SovereignCellDO, normalizeCellId };

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Cell-Token, X-Device-Did, X-Device-Platform, Idempotency-Key, X-Expected-Seq, If-Match, MCP-Session-Id, Range, X-Blob-Mime, X-Blob-Meta",
  "Access-Control-Max-Age": "86400",
};

function withCors(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [k, v] of Object.entries(CORS_HEADERS)) {
    headers.set(k, v);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function applyConfiguredCors(
  response: Response,
  requestOrigin: string | null,
  allowedOriginsRaw: string | undefined,
): Response {
  if (!allowedOriginsRaw || !allowedOriginsRaw.trim()) return response;
  if (!response.headers.has("Access-Control-Allow-Origin")) return response;
  const headers = new Headers(response.headers);
  headers.delete("Access-Control-Allow-Origin");
  const resolved = resolveCorsHeaders(requestOrigin, allowedOriginsRaw, CORS_HEADERS);
  for (const [k, v] of Object.entries(resolved)) {
    headers.set(k, v);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function jsonResponse(data: unknown, status = 200): Response {
  return withCors(
    new Response(JSON.stringify(data), {
      status,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
      },
    }),
  );
}

function rawJsonResponse(body: string, status = 200, extraHeaders?: Record<string, string>): Response {
  return withCors(
    new Response(body, {
      status,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        ...extraHeaders,
      },
    }),
  );
}

class RequestBodyError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "RequestBodyError";
  }
}

const MAX_BODY_BYTES = 256 * 1024;

async function readJsonBody(request: Request): Promise<Record<string, unknown>> {
  const contentLength = Number(request.headers.get("Content-Length") ?? "0");
  if (contentLength > MAX_BODY_BYTES) {
    throw new RequestBodyError("Request body exceeds 256 KB limit.", 413);
  }
  const text = await request.text();
  if (new TextEncoder().encode(text).byteLength > MAX_BODY_BYTES) {
    throw new RequestBodyError("Request body exceeds 256 KB limit.", 413);
  }
  if (!text.trim()) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new RequestBodyError("Invalid JSON request body.", 400);
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new RequestBodyError("Expected a JSON object body.", 400);
  }
  return parsed as Record<string, unknown>;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const allowedOrigins = (env as unknown as { ALLOWED_ORIGINS?: string }).ALLOWED_ORIGINS;
    const response = await handleWorkerFetch(request, env);
    return applyConfiguredCors(response, request.headers.get("Origin"), allowedOrigins);
  },
} satisfies ExportedHandler<Env>;

async function handleWorkerFetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;

    if (pathname.startsWith("/api/") || pathname.startsWith("/ws/")) {
      console.log(
        JSON.stringify({
          event: "request",
          method: request.method,
          path: pathname,
        }),
      );
    }

    if (pathname.startsWith("/api/") && request.method === "OPTIONS") {
      return withCors(new Response(null, { status: 204 }));
    }

    try {
      // Cross-host federation discovery manifest
      if (pathname === "/.well-known/sovereign-cell.json" && request.method === "GET") {
        const trustProxy = (env as unknown as { TRUST_PROXY?: string }).TRUST_PROXY === "1";
        const { origin } = resolvePublicOrigin(url, request.headers, { trustProxy });
        return jsonResponse(
          buildFederationManifest({
            origin,
            runtime: "cloudflare-workers-durable-objects",
            catalogApps: APP_REGISTRY.listCatalog().map((a) => `${a.id}@${a.version}`),
          }),
        );
      }

      // Health check
      if (pathname === "/api/health" && request.method === "GET") {
        const emptySchema = composeApps([]);
        return jsonResponse({
          ok: true,
          runtime: "cloudflare-workers-durable-objects",
          schemaVersion: emptySchema.version,
          catalogApps: APP_REGISTRY.listCatalog().map((a) => `${a.id}@${a.version}`),
          timestamp: new Date().toISOString(),
        });
      }

      // Installable app catalog
      if (pathname === "/api/catalog" && request.method === "GET") {
        return jsonResponse({
          version: "sovereign-cell-ir/v1",
          apps: APP_REGISTRY.listCatalog(),
          packs: APP_PACKS,
        });
      }

      // Compiled Schema IR & MCP tools (per-cell when ?cell= is provided, else empty kernel IR + catalog)
      if (pathname === "/api/schema" && request.method === "GET") {
        const cellParam = url.searchParams.get("cell");
        if (cellParam) {
          const cellId = normalizeCellId(cellParam);
          if (!cellId) {
            return jsonResponse(
              { error: "Invalid cellId. Use lowercase letters, numbers, '-' or '_' (max 48 chars)." },
              400,
            );
          }
          const stub = env.SOVEREIGN_CELL.getByName(cellId);
          const rawToken = extractBearerToken(
            request.headers.get("Authorization"),
            request.headers.get("X-Cell-Token"),
            url.searchParams.get("token"),
          );
          const auth = await stub.authorize(cellId, "read", rawToken);
          if (!auth.ok) {
            return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
          }
          const state = JSON.parse(await stub.getState(cellId)) as {
            schema: unknown;
            catalog: unknown;
            installedAppIds: unknown;
            installedApps: unknown;
          };
          return jsonResponse({
            ...(state.schema as Record<string, unknown>),
            installedAppIds: state.installedAppIds,
            installedApps: state.installedApps,
            catalog: state.catalog,
          });
        }
        return jsonResponse({
          ...composeApps([]),
          installedAppIds: [],
          catalog: APP_REGISTRY.listCatalog(),
        });
      }

      // Hibernatable WebSocket upgrade per Cell: GET /ws/cells/:cellId
      const wsMatch = /^\/ws\/cells\/([^/]+)$/.exec(pathname);
      if (wsMatch) {
        if (request.method !== "GET") {
          return jsonResponse({ error: "Method not allowed." }, 405);
        }
        const upgradeHeader = request.headers.get("Upgrade");
        if (!upgradeHeader || upgradeHeader.toLowerCase() !== "websocket") {
          return new Response("Worker expected Upgrade: websocket", { status: 426 });
        }
        const cellId = normalizeCellId(decodeURIComponent(wsMatch[1]));
        if (!cellId) {
          return jsonResponse(
            { error: "Invalid cellId. Use lowercase letters, numbers, '-' or '_' (max 48 chars)." },
            400,
          );
        }
        const stub = env.SOVEREIGN_CELL.getByName(cellId);
        const wsUrl = new URL(request.url);
        wsUrl.searchParams.set("cellId", cellId);
        return stub.fetch(new Request(wsUrl.toString(), request));
      }

      // Token policy update (pause/resume/edit/approve waiting device): POST /api/cells/:cellId/tokens/:tokenId/policy
      const tokenPolicyMatch = /^\/api\/cells\/([^/]+)\/tokens\/([^/]+)\/policy$/.exec(pathname);
      if (tokenPolicyMatch) {
        if (request.method !== "POST") {
          return jsonResponse({ error: "Method not allowed." }, 405);
        }
        const cellId = normalizeCellId(decodeURIComponent(tokenPolicyMatch[1]));
        if (!cellId) {
          return jsonResponse(
            { error: "Invalid cellId. Use lowercase letters, numbers, '-' or '_' (max 48 chars)." },
            400,
          );
        }
        const tokenId = decodeURIComponent(tokenPolicyMatch[2]);
        const stub = env.SOVEREIGN_CELL.getByName(cellId);
        const rawToken = extractBearerToken(
          request.headers.get("Authorization"),
          request.headers.get("X-Cell-Token"),
          url.searchParams.get("token"),
        );
        const auth = await stub.authorize(cellId, "admin", rawToken);
        if (!auth.ok) {
          return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
        }
        const input = await readJsonBody(request);
        const result = await stub.updateTokenPolicy(cellId, tokenId, JSON.stringify(input));
        return rawJsonResponse(result.body, result.status);
      }

      // Token revocation: DELETE /api/cells/:cellId/tokens/:tokenId
      const revokeMatch = /^\/api\/cells\/([^/]+)\/tokens\/([^/]+)$/.exec(pathname);
      if (revokeMatch) {
        if (request.method !== "DELETE") {
          return jsonResponse({ error: "Method not allowed." }, 405);
        }
        const cellId = normalizeCellId(decodeURIComponent(revokeMatch[1]));
        if (!cellId) {
          return jsonResponse(
            { error: "Invalid cellId. Use lowercase letters, numbers, '-' or '_' (max 48 chars)." },
            400,
          );
        }
        const tokenId = decodeURIComponent(revokeMatch[2]);
        const stub = env.SOVEREIGN_CELL.getByName(cellId);
        const rawToken = extractBearerToken(
          request.headers.get("Authorization"),
          request.headers.get("X-Cell-Token"),
          url.searchParams.get("token"),
        );
        const auth = await stub.authorize(cellId, "admin", rawToken);
        if (!auth.ok) {
          return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
        }
        const result = await stub.revokeToken(cellId, tokenId);
        return rawJsonResponse(result.body, result.status);
      }

      // Pack installer: POST /api/cells/:cellId/packs/:packId
      const packMatch = /^\/api\/cells\/([^/]+)\/packs\/([^/]+)$/.exec(pathname);
      if (packMatch) {
        if (request.method !== "POST") {
          return jsonResponse({ error: "Method not allowed." }, 405);
        }
        const cellId = normalizeCellId(decodeURIComponent(packMatch[1]));
        if (!cellId) {
          return jsonResponse(
            { error: "Invalid cellId. Use lowercase letters, numbers, '-' or '_' (max 48 chars)." },
            400,
          );
        }
        const packId = decodeURIComponent(packMatch[2]).trim().toLowerCase();
        if (!getAppPack(packId)) {
          return jsonResponse({ ok: false, error: `Unknown pack "${packId}".` }, 404);
        }
        const stub = env.SOVEREIGN_CELL.getByName(cellId);
        const rawToken = extractBearerToken(
          request.headers.get("Authorization"),
          request.headers.get("X-Cell-Token"),
          url.searchParams.get("token"),
        );
        const auth = await stub.authorize(cellId, "admin", rawToken);
        if (!auth.ok) {
          return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
        }
        const body = await readJsonBody(request);
        const actorRaw = (body.actor ?? {}) as Record<string, unknown>;
        const includeSampleData = typeof body.includeSampleData === "boolean" ? body.includeSampleData : cellId === "demo";
        const result = await stub.installPack(
          cellId,
          packId,
          typeof actorRaw.alias === "string"
            ? actorRaw.alias
            : typeof actorRaw.name === "string"
              ? actorRaw.name
              : undefined,
          typeof actorRaw.id === "string" ? actorRaw.id : undefined,
          includeSampleData,
        );
        return rawJsonResponse(result.body, result.status);
      }

      // Cross-Space Envelope resolution: POST /api/cells/:cellId/envelopes/:envelopeId/resolve
      const envResolveMatch = /^\/api\/cells\/([^/]+)\/envelopes\/([^/]+)\/resolve$/.exec(pathname);
      if (envResolveMatch) {
        if (request.method !== "POST") {
          return jsonResponse({ error: "Method not allowed." }, 405);
        }
        const cellId = normalizeCellId(decodeURIComponent(envResolveMatch[1]));
        if (!cellId) {
          return jsonResponse(
            { error: "Invalid cellId. Use lowercase letters, numbers, '-' or '_' (max 48 chars)." },
            400,
          );
        }
        const envelopeId = decodeURIComponent(envResolveMatch[2]);
        const stub = env.SOVEREIGN_CELL.getByName(cellId);
        const rawToken = extractBearerToken(
          request.headers.get("Authorization"),
          request.headers.get("X-Cell-Token"),
          url.searchParams.get("token"),
        );
        const auth = await stub.authorize(cellId, "write", rawToken);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
        const input = await readJsonBody(request);
        const actorRaw = (input.actor ?? {}) as Record<string, unknown>;
        const result = await stub.resolveEnvelope(
          cellId,
          envelopeId,
          JSON.stringify({
            action: input.action,
            isAdmin: Boolean(auth.authenticated && auth.scopes.includes("admin")),
            allowedIntents: auth.allowedIntents,
            ...(auth.lens ? { lens: auth.lens } : {}),
            actor: {
              id: typeof actorRaw.id === "string" ? actorRaw.id : undefined,
              alias:
                auth.principalAlias ??
                (typeof actorRaw.alias === "string" ? actorRaw.alias : undefined),
            },
          }),
        );
        return rawJsonResponse(result.body, result.status);
      }

      // Cross-Space Envelope send & inbox: POST /api/cells/:cellId/envelopes/(send|inbox)
      const envActionMatch = /^\/api\/cells\/([^/]+)\/envelopes\/(send|inbox)$/.exec(pathname);
      if (envActionMatch) {
        if (request.method !== "POST") {
          return jsonResponse({ error: "Method not allowed." }, 405);
        }
        const cellId = normalizeCellId(decodeURIComponent(envActionMatch[1]));
        if (!cellId) {
          return jsonResponse(
            { error: "Invalid cellId. Use lowercase letters, numbers, '-' or '_' (max 48 chars)." },
            400,
          );
        }
        const envAction = envActionMatch[2];
        const stub = env.SOVEREIGN_CELL.getByName(cellId);
        const input = await readJsonBody(request);

        if (envAction === "inbox") {
          const result = await stub.receiveEnvelope(cellId, JSON.stringify(input));
          return rawJsonResponse(result.body, result.status);
        }

        // envAction === "send"
        const rawToken = extractBearerToken(
          request.headers.get("Authorization"),
          request.headers.get("X-Cell-Token"),
          url.searchParams.get("token"),
        );
        const auth = await stub.authorize(cellId, "write", rawToken);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
        const prepared = await stub.prepareAndStoreOutboundEnvelope(
          cellId,
          JSON.stringify(input),
          JSON.stringify({
            scopes: auth.scopes,
            allowedIntents: auth.allowedIntents,
            ...(auth.lens ? { lens: auth.lens } : {}),
          }),
        );
        if (!prepared.ok || !prepared.toCell || !prepared.wireJson) {
          return rawJsonResponse(prepared.body, prepared.status);
        }
        if (prepared.targetOrigin) {
          const fedRes = await stub.enqueueAndDeliverFederationEnvelope(
            cellId,
            prepared.targetOrigin,
            prepared.wireJson,
          );
          const merged = {
            ...JSON.parse(prepared.body),
            federation: JSON.parse(fedRes.body),
          };
          return jsonResponse(merged, fedRes.status);
        }
        const targetStub = env.SOVEREIGN_CELL.getByName(prepared.toCell);
        const delivered = await targetStub.receiveEnvelope(prepared.toCell, prepared.wireJson);
        if (!delivered.ok) {
          return rawJsonResponse(delivered.body, delivered.status);
        }
        return rawJsonResponse(prepared.body, prepared.status);
      }

      // Cross-Host Federation Outbox & Retry Drain: GET /federation/outbox | POST /federation/drain
      const fedMatch = /^\/api\/cells\/([^/]+)\/federation\/(outbox|drain)$/.exec(pathname);
      if (fedMatch) {
        const cellId = normalizeCellId(decodeURIComponent(fedMatch[1]));
        if (!cellId) {
          return jsonResponse(
            { error: "Invalid cellId. Use lowercase letters, numbers, '-' or '_' (max 48 chars)." },
            400,
          );
        }
        const fedAction = fedMatch[2];
        const stub = env.SOVEREIGN_CELL.getByName(cellId);
        const rawToken = extractBearerToken(
          request.headers.get("Authorization"),
          request.headers.get("X-Cell-Token"),
          url.searchParams.get("token"),
        );
        const auth = await stub.authorize(cellId, "admin", rawToken);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 403);
        if (fedAction === "outbox" && request.method === "GET") {
          return jsonResponse(await stub.getFederationOutbox(cellId));
        }
        if (fedAction === "drain" && request.method === "POST") {
          return jsonResponse(await stub.drainFederationOutboxNow(cellId));
        }
        return jsonResponse({ error: "Method not allowed." }, 405);
      }

      // Generic App-Scoped Binary Blobs (Layer 6 Primitive): /api/cells/:cellId/apps/:appId/blobs(/:blobKey)
      const appBlobMatch = /^\/api\/cells\/([^/]+)\/apps\/([^/]+)\/blobs(?:\/([^/]+))?$/.exec(pathname);
      if (appBlobMatch) {
        const cellId = normalizeCellId(decodeURIComponent(appBlobMatch[1]));
        if (!cellId) {
          return jsonResponse(
            { error: "Invalid cellId. Use lowercase letters, numbers, '-' or '_' (max 48 chars)." },
            400,
          );
        }
        const appId = decodeURIComponent(appBlobMatch[2]);
        const blobKey = appBlobMatch[3] ? decodeURIComponent(appBlobMatch[3]) : "";
        const stub = env.SOVEREIGN_CELL.getByName(cellId);
        const rawToken = extractBearerToken(
          request.headers.get("Authorization"),
          request.headers.get("X-Cell-Token"),
          url.searchParams.get("token"),
        );

        if (!blobKey && request.method === "DELETE") {
          const auth = await stub.authorize(cellId, "admin", rawToken);
          if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
          if (!lensCoversAppStorage(auth.lens, appId)) return jsonResponse(APP_STORAGE_OUTSIDE_LENS, 403);
          const result = await stub.clearAppBlobs(cellId, appId);
          return rawJsonResponse(result.body, result.status);
        }
        if (blobKey && request.method === "POST") {
          const auth = await stub.authorize(cellId, "write", rawToken);
          if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
          if (!lensCoversAppStorage(auth.lens, appId)) return jsonResponse(APP_STORAGE_OUTSIDE_LENS, 403);
          const contentLen = Number(request.headers.get("Content-Length") ?? "0");
          if (contentLen > APP_STORAGE_LIMITS.MAX_BLOB_BYTES) {
            return jsonResponse({ ok: false, error: "Blob exceeds 4 MB limit." }, 413);
          }
          const buf = await request.arrayBuffer();
          if (buf.byteLength > APP_STORAGE_LIMITS.MAX_BLOB_BYTES) {
            return jsonResponse({ ok: false, error: "Blob exceeds 4 MB limit." }, 413);
          }
          let meta: Record<string, unknown> = {};
          const rawMeta = request.headers.get("X-Blob-Meta");
          if (rawMeta) {
            try {
              meta = JSON.parse(rawMeta) as Record<string, unknown>;
            } catch {
              meta = {};
            }
          }
          const result = await stub.uploadAppBlob(
            cellId,
            appId,
            blobKey,
            new Uint8Array(buf),
            JSON.stringify({
              mime: request.headers.get("X-Blob-Mime") || request.headers.get("Content-Type") || "application/octet-stream",
              meta,
            }),
          );
          return rawJsonResponse(result.body, result.status);
        }
        if (blobKey && request.method === "GET") {
          const auth = await stub.authorize(cellId, "read", rawToken);
          if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
          if (!lensCoversAppStorage(auth.lens, appId)) return jsonResponse(APP_STORAGE_OUTSIDE_LENS, 403);
          const blob = await stub.getAppBlob(cellId, appId, blobKey);
          if (!blob.ok || !blob.bytes) {
            return jsonResponse({ ok: false, error: blob.error || "Blob not found." }, blob.status);
          }
          const total = blob.bytes.byteLength;
          const range = parseHttpByteRange(request.headers.get("Range"), total);
          if (range) {
            const slice = blob.bytes.subarray(range.start, range.end + 1);
            return withCors(
              new Response(slice, {
                status: 206,
                headers: {
                  "Content-Type": blob.mime || "application/octet-stream",
                  "Accept-Ranges": "bytes",
                  "Content-Range": `bytes ${range.start}-${range.end}/${total}`,
                  "Content-Length": String(slice.byteLength),
                  "Cache-Control": "private, max-age=3600",
                  "X-Content-Type-Options": "nosniff",
                  "Content-Security-Policy": "sandbox",
                },
              }),
            );
          }
          return withCors(
            new Response(blob.bytes, {
              status: 200,
              headers: {
                "Content-Type": blob.mime || "application/octet-stream",
                "Accept-Ranges": "bytes",
                "Content-Length": String(total),
                "Cache-Control": "private, max-age=3600",
                "X-Content-Type-Options": "nosniff",
                "Content-Security-Policy": "sandbox",
              },
            }),
          );
        }
        if (blobKey && request.method === "DELETE") {
          const auth = await stub.authorize(cellId, "admin", rawToken);
          if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
          if (!lensCoversAppStorage(auth.lens, appId)) return jsonResponse(APP_STORAGE_OUTSIDE_LENS, 403);
          const result = await stub.deleteAppBlob(cellId, appId, blobKey);
          return rawJsonResponse(result.body, result.status);
        }
        return jsonResponse({ error: "Method not allowed." }, 405);
      }

      // Generic App-Scoped Ephemeral Streams (Layer 6 Primitive): /api/cells/:cellId/apps/:appId/streams/:namespace(/:streamKey)
      const appStreamMatch = /^\/api\/cells\/([^/]+)\/apps\/([^/]+)\/streams\/([^/]+)(?:\/([^/]+))?$/.exec(pathname);
      if (appStreamMatch) {
        const cellId = normalizeCellId(decodeURIComponent(appStreamMatch[1]));
        if (!cellId) {
          return jsonResponse(
            { error: "Invalid cellId. Use lowercase letters, numbers, '-' or '_' (max 48 chars)." },
            400,
          );
        }
        const appId = decodeURIComponent(appStreamMatch[2]);
        const namespace = decodeURIComponent(appStreamMatch[3]);
        const streamKey = appStreamMatch[4] ? decodeURIComponent(appStreamMatch[4]) : "";
        const stub = env.SOVEREIGN_CELL.getByName(cellId);
        const rawToken = extractBearerToken(
          request.headers.get("Authorization"),
          request.headers.get("X-Cell-Token"),
          url.searchParams.get("token"),
        );

        if (!streamKey && request.method === "GET") {
          const auth = await stub.authorize(cellId, "read", rawToken);
          if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
          if (!lensCoversAppStorage(auth.lens, appId)) return jsonResponse(APP_STORAGE_OUTSIDE_LENS, 403);
          const limitParam = Number(url.searchParams.get("limit") ?? "80");
          const result = await stub.listAppStreams(
            cellId,
            appId,
            namespace,
            Number.isFinite(limitParam) ? limitParam : 80,
          );
          return rawJsonResponse(result.body, result.status);
        }
        if (!streamKey && request.method === "DELETE") {
          const auth = await stub.authorize(cellId, "admin", rawToken);
          if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
          if (!lensCoversAppStorage(auth.lens, appId)) return jsonResponse(APP_STORAGE_OUTSIDE_LENS, 403);
          const result = await stub.clearAppNamespace(cellId, appId, namespace);
          return rawJsonResponse(result.body, result.status);
        }
        if (streamKey === "_items" && request.method === "GET") {
          const auth = await stub.authorize(cellId, "read", rawToken);
          if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
          if (!lensCoversAppStorage(auth.lens, appId)) return jsonResponse(APP_STORAGE_OUTSIDE_LENS, 403);
          const kindParam = url.searchParams.get("kind") || undefined;
          const limitParam = Number(url.searchParams.get("limit") ?? "2000");
          const result = await stub.listAppStreamItems(
            cellId,
            appId,
            namespace,
            kindParam,
            Number.isFinite(limitParam) ? limitParam : 2000,
          );
          return rawJsonResponse(result.body, result.status);
        }
        if (streamKey && request.method === "POST") {
          const auth = await stub.authorize(cellId, "write", rawToken);
          if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
          if (!lensCoversAppStorage(auth.lens, appId)) return jsonResponse(APP_STORAGE_OUTSIDE_LENS, 403);
          const input = await readJsonBody(request);
          const result = await stub.appendAppStream(cellId, appId, namespace, streamKey, JSON.stringify(input));
          return rawJsonResponse(result.body, result.status);
        }
        if (streamKey && request.method === "GET") {
          const auth = await stub.authorize(cellId, "read", rawToken);
          if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
          if (!lensCoversAppStorage(auth.lens, appId)) return jsonResponse(APP_STORAGE_OUTSIDE_LENS, 403);
          const kindParam = url.searchParams.get("kind") || undefined;
          const result = await stub.getAppStream(cellId, appId, namespace, streamKey, kindParam);
          return rawJsonResponse(result.body, result.status);
        }
        if (streamKey && request.method === "DELETE") {
          const auth = await stub.authorize(cellId, "admin", rawToken);
          if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
          if (!lensCoversAppStorage(auth.lens, appId)) return jsonResponse(APP_STORAGE_OUTSIDE_LENS, 403);
          const result = await stub.deleteAppStream(cellId, appId, namespace, streamKey);
          return rawJsonResponse(result.body, result.status);
        }
        return jsonResponse({ error: "Method not allowed." }, 405);
      }

      // Delete / wipe a workspace: DELETE /api/cells/:cellId
      const deleteCellMatch = /^\/api\/cells\/([^/]+)$/.exec(pathname);
      if (deleteCellMatch && request.method === "DELETE") {
        const cellId = normalizeCellId(decodeURIComponent(deleteCellMatch[1]));
        if (!cellId) {
          return jsonResponse(
            { error: "Invalid cellId. Use lowercase letters, numbers, '-' or '_' (max 48 chars)." },
            400,
          );
        }
        if (isProtectedRootCell(cellId, (env as unknown as { ROOT_CELL_ID?: string }).ROOT_CELL_ID)) {
          return jsonResponse(
            { ok: false, error: "The configured root Space is protected from deletion." },
            403,
          );
        }
        const stub = env.SOVEREIGN_CELL.getByName(cellId);
        const rawToken = extractBearerToken(
          request.headers.get("Authorization"),
          request.headers.get("X-Cell-Token"),
          url.searchParams.get("token"),
        );
        const auth = await stub.authorize(cellId, "admin", rawToken);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
        if (!auth.authenticated) {
          return jsonResponse(
            { ok: false, error: "Deleting a Space requires an authenticated admin token or grant." },
            403,
          );
        }
        const result = await stub.deleteCell(cellId);
        return rawJsonResponse(result.body, result.status);
      }

      // Cell REST endpoints: /api/cells/:cellId/:action
      const cellMatch = /^\/api\/cells\/([^/]+)\/(state|intents|dry-run|mcp|seed|demo-suite|family-suite|replay|events\/stream|events|export|import|archive|auth|tokens|access|access-log|invites\/redeem|envelopes|e2ee\/epochs|grants|sessions)$/.exec(pathname);
      if (cellMatch) {
        const cellId = normalizeCellId(decodeURIComponent(cellMatch[1]));
        if (!cellId) {
          return jsonResponse(
            { error: "Invalid cellId. Use lowercase letters, numbers, '-' or '_' (max 48 chars)." },
            400,
          );
        }
        const action = cellMatch[2];
        const stub = env.SOVEREIGN_CELL.getByName(cellId);
        const rawToken = extractBearerToken(
          request.headers.get("Authorization"),
          request.headers.get("X-Cell-Token"),
          url.searchParams.get("token"),
        );

        const coloRaw = (request as Request & { cf?: { colo?: unknown } }).cf?.colo;
        const reqColo = typeof coloRaw === "string" && /^[A-Z]{2,6}$/.test(coloRaw.trim()) ? coloRaw.trim() : undefined;
        const reqDeviceDid = request.headers.get("X-Device-Did")?.trim() || undefined;
        const reqPlatform = request.headers.get("X-Device-Platform")?.trim() || undefined;

        if (action === "invites/redeem" && request.method === "POST") {
          const input = await readJsonBody(request);
          const result = await stub.redeemInvite(cellId, JSON.stringify(input), reqColo);
          return rawJsonResponse(result.body, result.status);
        }

        if (action === "access-log" && request.method === "GET") {
          const auth = await stub.authorize(cellId, "admin", rawToken);
          if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
          const limitParam = Number(url.searchParams.get("limit") ?? "200");
          const body = await stub.listAccessLog(
            cellId,
            Number.isFinite(limitParam) ? limitParam : 200,
          );
          return rawJsonResponse(body);
        }

        if (action === "state" && request.method === "GET") {
          const auth = await stub.authorize(
            cellId,
            "read",
            rawToken,
            undefined,
            JSON.stringify({
              kind: "state_read",
              deviceDid: reqDeviceDid,
              platformLabel: reqPlatform,
              colo: reqColo,
              clientKind: reqDeviceDid ? "browser" : "script",
            }),
          );
          if (!auth.ok) {
            return jsonResponse(
              { ok: false, error: auth.error, ...(auth.pendingApproval ? { pendingApproval: true } : {}), ...(auth.code ? { code: auth.code } : {}) },
              auth.status ?? 401,
            );
          }
          const lensJson =
            auth.lens || (auth.allowedIntents && auth.allowedIntents.length > 0) || auth.authenticated
              ? JSON.stringify({
                  lens: auth.lens,
                  scopes: auth.scopes,
                  allowedIntents: auth.allowedIntents,
                })
              : undefined;
          const body = await stub.getState(cellId, lensJson);
          return rawJsonResponse(body);
        }

        if (action === "tokens" && request.method === "GET") {
          const auth = await stub.authorize(cellId, "admin", rawToken);
          if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
          const body = await stub.listTokens(cellId);
          return rawJsonResponse(body);
        }

        if (action === "tokens" && request.method === "POST") {
          const auth = await stub.authorize(cellId, "admin", rawToken);
          if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
          const input = await readJsonBody(request);
          const actorRaw = (input.actor ?? {}) as Record<string, unknown>;
          const result = await stub.createToken(
            cellId,
            JSON.stringify({
              label: input.label,
              scopes: input.scopes,
              allowedIntents: input.allowedIntents,
              preset: input.preset,
              policy: input.policy,
              actorAlias:
                typeof actorRaw.alias === "string"
                  ? actorRaw.alias
                  : auth.principalAlias,
            }),
          );
          return rawJsonResponse(result.body, result.status);
        }

        if (action === "access" && request.method === "POST") {
          const auth = await stub.authorize(cellId, "admin", rawToken);
          if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
          const input = await readJsonBody(request);
          const result = await stub.setAccessMode(cellId, String(input.accessMode ?? input.mode ?? ""));
          return rawJsonResponse(result.body, result.status);
        }

        if (action === "envelopes" && request.method === "GET") {
          const auth = await stub.authorize(cellId, "read", rawToken);
          if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
          const body = await stub.listEnvelopes(
            cellId,
            auth.lens ? JSON.stringify(auth.lens) : undefined,
          );
          return rawJsonResponse(body);
        }

        if (action === "grants" && request.method === "GET") {
          const auth = await stub.authorize(cellId, "admin", rawToken);
          if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
          const body = await stub.listRevokedGrants(cellId);
          return rawJsonResponse(body);
        }

        if (action === "sessions" && request.method === "GET") {
          const auth = await stub.authorize(cellId, "admin", rawToken);
          if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
          const body = await stub.listSessions(cellId);
          return rawJsonResponse(body);
        }

        if (action === "sessions" && request.method === "POST") {
          const auth = await stub.authorize(cellId, "write", rawToken);
          if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
          const input = await readJsonBody(request);
          const result = await stub.disconnectSessions(cellId, JSON.stringify(input), {
            isAdmin: auth.scopes.includes("admin"),
            principalAlias: auth.principalAlias,
          });
          return rawJsonResponse(result.body, result.status);
        }

        if (action === "grants" && request.method === "POST") {
          const auth = await stub.authorize(cellId, "admin", rawToken);
          if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
          const input = await readJsonBody(request);
          const actorRaw = (input.actor ?? {}) as Record<string, unknown>;
          const result = await stub.revokeCapabilityGrant(
            cellId,
            JSON.stringify({
              jti: input.jti,
              grant: input.grant,
              reason: input.reason,
              actorAlias:
                auth.principalAlias ??
                (typeof actorRaw.alias === "string" ? actorRaw.alias : undefined),
            }),
          );
          return rawJsonResponse(result.body, result.status);
        }

        if (action === "intents" && request.method === "POST") {
          const input = await readJsonBody(request);
          const intentId = String(input.intentId ?? "");
          const actorRaw = (input.actor ?? {}) as Record<string, unknown>;
          const auth = await stub.authorize(
            cellId,
            requiredScopeForIntent(intentId),
            rawToken,
            intentId,
            JSON.stringify({
              kind: "intent",
              deviceDid: reqDeviceDid ?? (typeof actorRaw.id === "string" && actorRaw.id.startsWith("did:") ? actorRaw.id : undefined),
              platformLabel: reqPlatform,
              colo: reqColo,
              claimedAlias: typeof actorRaw.alias === "string" ? actorRaw.alias : undefined,
              clientKind: reqDeviceDid ? "browser" : "script",
            }),
          );
          if (!auth.ok) {
            return jsonResponse(
              { ok: false, error: auth.error, ...(auth.pendingApproval ? { pendingApproval: true } : {}), ...(auth.code ? { code: auth.code } : {}) },
              auth.status ?? 401,
            );
          }
          const actorPubKey =
            typeof input.actorPubKey === "string"
              ? input.actorPubKey
              : typeof actorRaw.pubKey === "string"
                ? actorRaw.pubKey
                : undefined;
          const actorSig = typeof input.actorSig === "string" ? input.actorSig : undefined;
          const headerIdempotencyKey = request.headers.get("Idempotency-Key")?.trim();
          const idempotencyKey =
            typeof input.idempotencyKey === "string" && input.idempotencyKey.trim()
              ? input.idempotencyKey.trim()
              : headerIdempotencyKey || undefined;
          const headerExpectedSeq = request.headers.get("X-Expected-Seq")?.trim();
          const parsedHeaderSeq =
            headerExpectedSeq && /^\d+$/.test(headerExpectedSeq)
              ? Number(headerExpectedSeq)
              : undefined;
          const expectedSeq =
            typeof input.expectedSeq === "number" && Number.isInteger(input.expectedSeq)
              ? input.expectedSeq
              : parsedHeaderSeq;
          const headerIfMatch = request.headers.get("If-Match")?.trim().replace(/^"|"$/g, "");
          const expectedHeadHash =
            typeof input.expectedHeadHash === "string" && input.expectedHeadHash.trim()
              ? input.expectedHeadHash.trim()
              : headerIfMatch || undefined;
          const causality =
            input.causality && typeof input.causality === "object" && !Array.isArray(input.causality)
              ? input.causality
              : undefined;
          const isDryRun =
            input.dryRun === true || url.searchParams.get("dryRun") === "1" || url.searchParams.get("dryRun") === "true";
          const isAuthenticatedAdmin = Boolean(auth.authenticated && auth.scopes.includes("admin"));
          const actorSpec = {
            id: typeof actorRaw.id === "string" ? actorRaw.id : undefined,
            pubKey: actorPubKey,
            alias:
              auth.authenticated && auth.principalAlias
                ? auth.principalAlias
                : actorSig && typeof actorRaw.alias === "string" && actorRaw.alias.trim()
                  ? actorRaw.alias
                  : typeof actorRaw.alias === "string"
                    ? actorRaw.alias
                    : typeof actorRaw.name === "string"
                      ? actorRaw.name
                      : undefined,
            role: isAuthenticatedAdmin ? "owner" : "member",
          };
          if (isDryRun) {
            const sim = await stub.simulateDryRun(
              cellId,
              JSON.stringify({
                intentId,
                payload: (input.payload ?? {}) as Record<string, unknown>,
                effectiveDate: typeof input.effectiveDate === "string" ? input.effectiveDate : undefined,
                expectedSeq,
                expectedHeadHash,
                causality,
                ...(auth.lens ? { lens: auth.lens } : {}),
                ...(auth.allowedIntents ? { allowedIntents: auth.allowedIntents } : {}),
                scopes: auth.scopes,
                callerIsAdmin: isAuthenticatedAdmin,
                actor: actorSpec,
              }),
            );
            return rawJsonResponse(sim.body, sim.status);
          }
          const result = await stub.dispatchIntent(
            cellId,
            JSON.stringify({
              intentId,
              payload: (input.payload ?? {}) as Record<string, unknown>,
              effectiveDate: typeof input.effectiveDate === "string" ? input.effectiveDate : undefined,
              actorPubKey,
              actorSig,
              idempotencyKey,
              expectedSeq,
              expectedHeadHash,
              causality,
              lens: auth.lens,
              callerIsAdmin: isAuthenticatedAdmin,
              actor: actorSpec,
            }),
          );
          return rawJsonResponse(
            result.body,
            result.ok ? (result.deduplicated ? 200 : 201) : result.conflict ? 409 : 400,
          );
        }

        if (action === "dry-run" && request.method === "POST") {
          const auth = await stub.authorize(cellId, "read", rawToken);
          if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
          const input = await readJsonBody(request);
          const isAuthenticatedAdmin = Boolean(auth.authenticated && auth.scopes.includes("admin"));
          const result = await stub.simulateDryRun(
            cellId,
            JSON.stringify({
              ...input,
              ...(auth.lens ? { lens: auth.lens } : {}),
              ...(auth.allowedIntents ? { allowedIntents: auth.allowedIntents } : {}),
              scopes: auth.scopes,
              callerIsAdmin: isAuthenticatedAdmin,
            }),
          );
          return rawJsonResponse(result.body, result.status);
        }

        if (action === "mcp" && request.method === "POST") {
          const auth = await stub.authorize(cellId, "read", rawToken);
          if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
          const rawBody = await request.text();
          const result = await stub.handleMcpPost(
            cellId,
            rawBody,
            JSON.stringify({
              scopes: auth.scopes,
              allowedIntents: auth.allowedIntents,
              lens: auth.lens,
              principalAlias: auth.principalAlias,
              authenticated: Boolean(auth.authenticated),
            }),
          );
          if (result.status === 202) {
            return withCors(new Response(null, { status: 202 }));
          }
          return rawJsonResponse(result.body, result.status);
        }

        if (action === "mcp" && request.method === "GET") {
          const auth = await stub.authorize(cellId, "read", rawToken);
          if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
          const sseUrl = new URL(request.url);
          sseUrl.pathname = "/__mcp_sse";
          sseUrl.searchParams.set("cellId", cellId);
          return withCors(await stub.fetch(new Request(sseUrl.toString(), request)));
        }

        if (action === "seed" && request.method === "POST") {
          const auth = await stub.authorize(cellId, "admin", rawToken);
          if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
          const body = await readJsonBody(request);
          const actorRaw = (body.actor ?? {}) as Record<string, unknown>;
          const resultJson = await stub.seedDemo(
            cellId,
            typeof actorRaw.alias === "string"
              ? actorRaw.alias
              : typeof actorRaw.name === "string"
                ? actorRaw.name
                : undefined,
            typeof actorRaw.id === "string" ? actorRaw.id : undefined,
          );
          return rawJsonResponse(resultJson);
        }

        if (action === "demo-suite" && request.method === "POST") {
          const auth = await stub.authorize(cellId, "admin", rawToken);
          if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
          const body = await readJsonBody(request);
          const actorRaw = (body.actor ?? {}) as Record<string, unknown>;
          const includeSampleData = typeof body.includeSampleData === "boolean" ? body.includeSampleData : cellId === "demo";
          const resultJson = await stub.installDemoSuite(
            cellId,
            typeof actorRaw.alias === "string"
              ? actorRaw.alias
              : typeof actorRaw.name === "string"
                ? actorRaw.name
                : undefined,
            typeof actorRaw.id === "string" ? actorRaw.id : undefined,
            includeSampleData,
          );
          return rawJsonResponse(resultJson);
        }

        if (action === "family-suite" && request.method === "POST") {
          const auth = await stub.authorize(cellId, "admin", rawToken);
          if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
          const body = await readJsonBody(request);
          const actorRaw = (body.actor ?? {}) as Record<string, unknown>;
          const includeSampleData = typeof body.includeSampleData === "boolean" ? body.includeSampleData : cellId === "demo";
          const resultJson = await stub.installFamilySuite(
            cellId,
            typeof actorRaw.alias === "string"
              ? actorRaw.alias
              : typeof actorRaw.name === "string"
                ? actorRaw.name
                : undefined,
            typeof actorRaw.id === "string" ? actorRaw.id : undefined,
            includeSampleData,
          );
          return rawJsonResponse(resultJson);
        }

        if (action === "replay" && request.method === "POST") {
          const auth = await stub.authorize(cellId, "write", rawToken);
          if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
          const resultJson = await stub.replayRegisters(cellId);
          return rawJsonResponse(resultJson);
        }

        if (action === "events" && request.method === "GET") {
          const auth = await stub.authorize(cellId, "read", rawToken);
          if (!auth.ok) {
            return jsonResponse(
              { ok: false, error: auth.error, ...(auth.pendingApproval ? { pendingApproval: true } : {}) },
              auth.status ?? 401,
            );
          }
          const afterSeqRaw = url.searchParams.get("afterSeq");
          const beforeSeqRaw = url.searchParams.get("beforeSeq");
          const limitRaw = url.searchParams.get("limit");
          const opts = {
            ...(afterSeqRaw !== null && afterSeqRaw !== "" ? { afterSeq: Number(afterSeqRaw) } : {}),
            ...(beforeSeqRaw !== null && beforeSeqRaw !== "" ? { beforeSeq: Number(beforeSeqRaw) } : {}),
            ...(limitRaw !== null && limitRaw !== "" ? { limit: Number(limitRaw) } : {}),
          };
          const eventsJson = await stub.getEvents(
            cellId,
            JSON.stringify(opts),
            auth.lens ? JSON.stringify(auth.lens) : undefined,
          );
          return rawJsonResponse(eventsJson);
        }

        if (action === "events/stream" && request.method === "GET") {
          const auth = await stub.authorize(cellId, "read", rawToken);
          if (!auth.ok) {
            return jsonResponse(
              { ok: false, error: auth.error, ...(auth.pendingApproval ? { pendingApproval: true } : {}) },
              auth.status ?? 401,
            );
          }
          const afterSeqRaw = url.searchParams.get("afterSeq") ?? request.headers.get("Last-Event-ID");
          const limitRaw = url.searchParams.get("limit");
          const format =
            url.searchParams.get("format") === "ndjson" ||
            (request.headers.get("Accept") || "").includes("application/x-ndjson")
              ? "ndjson"
              : "sse";
          const opts = {
            ...(afterSeqRaw !== null && afterSeqRaw !== "" ? { afterSeq: Number(afterSeqRaw) } : {}),
            ...(limitRaw !== null && limitRaw !== "" ? { limit: Number(limitRaw) } : {}),
          };
          const eventsJson = await stub.getEvents(
            cellId,
            JSON.stringify(opts),
            auth.lens ? JSON.stringify(auth.lens) : undefined,
          );
          const page = JSON.parse(eventsJson) as Parameters<typeof formatCdcStreamResponse>[0];
          return formatCdcStreamResponse(page, { format });
        }

        if (action === "export" && request.method === "GET") {
          const auth = await stub.authorize(
            cellId,
            "read",
            rawToken,
            undefined,
            JSON.stringify({
              kind: "export",
              deviceDid: reqDeviceDid,
              platformLabel: reqPlatform,
              colo: reqColo,
              clientKind: reqDeviceDid ? "browser" : "script",
            }),
          );
          if (!auth.ok) {
            return jsonResponse(
              { ok: false, error: auth.error, ...(auth.pendingApproval ? { pendingApproval: true } : {}) },
              auth.status ?? 401,
            );
          }
          if (auth.lens && hasDataRestrictionOnLens(auth.lens)) {
            return jsonResponse(
              { ok: false, error: "Lens-restricted credentials cannot export the raw Fact Log." },
              403,
            );
          }
          const bundleJson = await stub.exportBundle(cellId);
          const accept = request.headers.get("Accept") || "";
          const formatParam = (url.searchParams.get("format") || "").toLowerCase();
          const format =
            formatParam === "ndjson" || accept.includes("application/x-ndjson")
              ? "ndjson"
              : formatParam === "jsonld" || accept.includes("application/ld+json")
                ? "jsonld"
                : formatParam === "csv" || accept.includes("text/csv")
                  ? "csv"
                  : formatParam === "parquet-schema"
                    ? "parquet-schema"
                    : "json";
          if (format === "json") {
            return rawJsonResponse(bundleJson, 200, {
              "Content-Disposition": `attachment; filename="sovereign-cell-${cellId}.json"`,
            });
          }
          const bundle = JSON.parse(bundleJson) as Parameters<typeof formatCellExportResponse>[0]["bundle"];
          if (format === "jsonld" || format === "csv" || format === "parquet-schema") {
            const stateJson = await stub.getState(cellId);
            const state = JSON.parse(stateJson) as {
              projection?: Parameters<typeof formatCellExportResponse>[0]["projection"];
              schema?: Parameters<typeof formatCellExportResponse>[0]["schema"];
            };
            return formatCellExportResponse({
              cellId,
              bundle,
              projection: state.projection,
              schema: state.schema,
              entityId: url.searchParams.get("entity") ?? undefined,
              baseUrl: resolvePublicOrigin(url, request.headers, {
                trustProxy: (env as unknown as { TRUST_PROXY?: string }).TRUST_PROXY === "1",
              }).origin,
              format,
            });
          }
          return formatCellExportResponse({ cellId, bundle, format: "ndjson" });
        }

        if (action === "e2ee/epochs" && request.method === "GET") {
          const auth = await stub.authorize(cellId, "read", rawToken);
          if (!auth.ok) {
            return jsonResponse(
              { ok: false, error: auth.error, ...(auth.pendingApproval ? { pendingApproval: true } : {}) },
              auth.status ?? 401,
            );
          }
          const json = await stub.getRelayEpochs(cellId);
          return rawJsonResponse(json);
        }

        if (action === "e2ee/epochs" && request.method === "POST") {
          const auth = await stub.authorize(cellId, "admin", rawToken);
          if (!auth.ok) {
            return jsonResponse(
              { ok: false, error: auth.error, ...(auth.pendingApproval ? { pendingApproval: true } : {}) },
              auth.status ?? 401,
            );
          }
          const bodyText = await request.text();
          const result = await stub.upsertRelayEpoch(cellId, bodyText);
          return rawJsonResponse(result.body, result.status);
        }

        if (action === "import" && request.method === "POST") {
          const auth = await stub.authorize(cellId, "admin", rawToken);
          if (!auth.ok) {
            return jsonResponse(
              { ok: false, error: auth.error, ...(auth.pendingApproval ? { pendingApproval: true } : {}) },
              auth.status ?? 401,
            );
          }
          const rawBody = await request.text();
          const result = await stub.importBundle(cellId, rawBody);
          return rawJsonResponse(result.body, result.status);
        }

        if (action === "archive" && request.method === "GET") {
          const auth = await stub.authorize(cellId, "read", rawToken);
          if (!auth.ok) {
            return jsonResponse(
              { ok: false, error: auth.error, ...(auth.pendingApproval ? { pendingApproval: true } : {}) },
              auth.status ?? 401,
            );
          }
          return rawJsonResponse(await stub.getArchiveStatus(cellId));
        }

        if (action === "archive" && request.method === "POST") {
          const auth = await stub.authorize(cellId, "admin", rawToken);
          if (!auth.ok) {
            return jsonResponse(
              { ok: false, error: auth.error, ...(auth.pendingApproval ? { pendingApproval: true } : {}) },
              auth.status ?? 401,
            );
          }
          const body = await readJsonBody(request);
          const op = body.op === "scrub" ? "scrub" : "seal";
          const result = await stub.runArchiveAction(cellId, op);
          return rawJsonResponse(result.body, result.status);
        }

        if (action === "auth" && request.method === "GET") {
          const auth = await stub.authorize(cellId, "admin", rawToken);
          if (!auth.ok) {
            return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
          }
          return rawJsonResponse(await stub.getAuthStatus(cellId), 200);
        }

        if (action === "auth" && request.method === "POST") {
          const body = await readJsonBody(request);
          const writeAuth = await stub.authorize(cellId, "write", rawToken);
          const canAdmin = Boolean(writeAuth.ok && writeAuth.scopes.includes("admin"));
          const trustProxy = (env as unknown as { TRUST_PROXY?: string }).TRUST_PROXY === "1";
          const { origin: reqOrigin, hostname: reqHost } = resolvePublicOrigin(url, request.headers, {
            trustProxy,
          });
          const result = await stub.runAuthOperation(
            cellId,
            JSON.stringify(body),
            reqHost || url.hostname,
            reqOrigin,
            Boolean(writeAuth.ok),
            canAdmin,
          );
          return rawJsonResponse(result.body, result.status);
        }

        return jsonResponse({ error: "Method not allowed." }, 405);
      }

      if (pathname.startsWith("/api/")) {
        return jsonResponse({ error: "API endpoint not found." }, 404);
      }

      // Unified Surface, Custom-Domain, Multi-Cell ViewKernel SSR, JSON-LD, sitemap.xml & feed.json Router
      const envVars = env as unknown as {
        ROOT_CELL_ID?: string;
        CUSTOM_DOMAINS_JSON?: string;
        TRUST_PROXY?: string;
        FEDERATION_ALLOWLIST?: string;
        FEDERATION_ALLOW_LOCALHOST?: string;
      };
      const registeredAdapters = APP_REGISTRY.listPackages()
        .map((p) => ({ appId: p.def.id, adapter: p.surfaceAdapter }))
        .filter((entry): entry is { appId: string; adapter: NonNullable<typeof entry.adapter> } =>
          Boolean(entry.adapter),
        );
      try {
        const surfaceRes = await handleSurfaceRequest({
          method: request.method,
          url,
          headers: request.headers,
          trustProxy: envVars.TRUST_PROXY === "1",
          domainResolver: createJsonDomainResolver(envVars.CUSTOM_DOMAINS_JSON),
          rootCellId: envVars.ROOT_CELL_ID ?? null,
          federationConfig: parseFederationConfigFromEnv(envVars),
          adapters: registeredAdapters,
          loadCellSurface: async (targetCellId) => {
            const stub = env.SOVEREIGN_CELL.getByName(targetCellId);
            const rawToken = extractBearerToken(
              request.headers.get("Authorization"),
              request.headers.get("X-Cell-Token"),
              url.searchParams.get("token"),
            );
            const auth = await stub.authorize(targetCellId, "read", rawToken);
            if (!auth.ok) {
              return { authorized: false, status: auth.status, error: auth.error };
            }
            const lensJson =
              auth.lens || (auth.allowedIntents && auth.allowedIntents.length > 0) || auth.authenticated
                ? JSON.stringify({
                    lens: auth.lens,
                    scopes: auth.scopes,
                    allowedIntents: auth.allowedIntents,
                  })
                : undefined;
            const state = JSON.parse(await stub.getState(targetCellId, lensJson)) as Record<
              string,
              unknown
            > & { schema?: CompiledCellSchema; projection?: CellProjection };
            return { authorized: true, authenticated: auth.authenticated, state };
          },
          readBaseHtml: async () => {
            const assetRes = await env.ASSETS.fetch(new Request(`${url.origin}/`, { method: "GET" }));
            const ct = assetRes.headers.get("Content-Type") || "";
            return assetRes.ok && ct.includes("text/html") ? assetRes.text() : null;
          },
        });
        if (surfaceRes) return surfaceRes;
      } catch (err) {
        console.error(
          JSON.stringify({
            event: "surface_ssr_error",
            pathname,
            error: err instanceof Error ? err.message : String(err),
          }),
        );
      }

      // Serve static assets (SPA fallback handled by wrangler.jsonc assets config)
      return env.ASSETS.fetch(request);
    } catch (err) {
      if (err instanceof RequestBodyError) {
        return jsonResponse({ ok: false, error: err.message }, err.status);
      }
      console.error(
        JSON.stringify({
          event: "request_error",
          method: request.method,
          path: pathname,
          error: err instanceof Error ? err.message : String(err),
        }),
      );
      return jsonResponse(
        { error: err instanceof Error ? err.message : "Internal Server Error" },
        500,
      );
    }
}

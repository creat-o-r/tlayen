#!/usr/bin/env bun
/**
 * Host C: Native Bun Sovereign Cell Web Server (`Bun.serve()` + `bun:sqlite`)
 *
 * Runs the exact same pure TypeScript Kernel, Schema IR, AppPackages, Scope Lenses,
 * Living Website SSR (`/s/:cellId`, `sitemap.xml`, `feed.json`), verified Export/Import,
 * paginated `/events`, and native WebSockets on JavaScriptCore + `bun:sqlite` with ZERO build step.
 */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import {
  APP_PACKS,
  APP_REGISTRY,
  createCellEngine,
  installAppPack,
  installDemoSuite,
  installFamilySuite,
  seedInstalledApps,
} from "../src/apps/index";
import {
  evaluateAccess,
  extractBearerToken,
  generateRawAccessToken,
  hashAccessToken,
  requiredScopeForIntent,
  toPublicAccessToken,
  type AccessCheckResult,
  type AccessScope,
  type CellAccessMode,
  type StoredAccessToken,
} from "../src/kernel/access";
import { CausalConflictError, IntentValidationError, type CellExportBundle } from "../src/kernel/engine";
import {
  filterEventsThroughLens,
  hasDataRestrictionOnLens,
  projectCellThroughLens,
  type ScopeLensSpec,
} from "../src/kernel/lens";
import {
  buildSiteJsonLd,
  injectSiteHtmlMeta,
  normalizeCellId,
  parseSurfacePath,
  renderSiteJsonFeed,
  renderSiteSitemapXml,
  resolveCustomDomainSurfacePath,
  resolvePublicOrigin,
} from "../src/runtime/routing";
import { getCellAuthStatus, handleCellAuthOperation } from "../src/runtime/auth-routes";
import { BunSqliteFactLogStore } from "./bun-sqlite-store";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const PUBLIC_DIR = path.join(ROOT, "public");

const MIME_TYPES: Record<string, string> = {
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

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, X-Cell-Token, Idempotency-Key, X-Expected-Seq, If-Match",
  "Access-Control-Max-Age": "86400",
};

interface WsData {
  cellId: string;
  sessionId: string;
  alias: string;
  lens?: ScopeLensSpec;
  scopes?: readonly AccessScope[];
  allowedIntents?: readonly string[];
}

interface BunCellHostState {
  id: string;
  store: BunSqliteFactLogStore;
  writeTail: Promise<void>;
  sockets: Set<any>;
  accessMode: CellAccessMode;
  tokens: StoredAccessToken[];
  revokedGrants: string[];
}

function jsonResponse(data: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...CORS_HEADERS,
      ...extraHeaders,
    },
  });
}

export function createBunSovereignServer(opts?: {
  port?: number;
  host?: string;
  dataDir?: string;
}) {
  const port = opts?.port ?? Number(process.env.PORT || 8788);
  const host = opts?.host ?? "127.0.0.1";
  const dataDir = opts?.dataDir ?? process.env.TLAYEN_DATA_DIR ?? path.join(ROOT, ".tlayen-data-bun");
  const cells = new Map<string, BunCellHostState>();

  function getCell(cellId: string): BunCellHostState {
    let cell = cells.get(cellId);
    if (!cell) {
      const dbPath =
        dataDir === ":memory:" ? ":memory:" : path.join(dataDir, `${cellId}.sqlite`);
      const store = new BunSqliteFactLogStore(dbPath);
      const savedMode = store.getMeta("accessMode");
      const accessMode: CellAccessMode =
        savedMode === "token-required" || savedMode === "public-read" ? savedMode : "open";
      let tokens: StoredAccessToken[] = [];
      const savedTokens = store.getMeta("tokensJson");
      if (savedTokens) {
        try {
          tokens = JSON.parse(savedTokens) as StoredAccessToken[];
        } catch {
          tokens = [];
        }
      }
      cell = {
        id: cellId,
        store,
        writeTail: Promise.resolve(),
        sockets: new Set(),
        accessMode,
        tokens,
        revokedGrants: [],
      };
      cells.set(cellId, cell);
    }
    return cell;
  }

  function runSerializedWrite<T>(cell: BunCellHostState, fn: () => Promise<T>): Promise<T> {
    const prev = cell.writeTail;
    let release!: () => void;
    cell.writeTail = new Promise<void>((resolve) => {
      release = resolve;
    });
    return prev.then(fn).finally(() => release());
  }

  async function authorizeCell(
    cell: BunCellHostState,
    requiredScope: AccessScope,
    req: Request,
    url: URL,
    intentId?: string,
  ): Promise<AccessCheckResult> {
    const rawToken = extractBearerToken(
      req.headers.get("Authorization"),
      req.headers.get("X-Cell-Token"),
      url.searchParams.get("token"),
    );
    const isGrant = Boolean(rawToken && rawToken.trim().startsWith("scgrant_"));
    const engine = createCellEngine(cell.id, cell.store);
    return evaluateAccess({
      accessMode: cell.accessMode,
      requiredScope,
      intentId,
      rawToken,
      tokens: cell.tokens,
      cellId: cell.id,
      ...(isGrant
        ? {
            trustedIssuerPubKeys: engine.collectSigningKeyPosture().grantIssuers,
            revokedGrantIds: cell.revokedGrants,
          }
        : {}),
    });
  }

  async function buildState(cell: BunCellHostState, auth?: AccessCheckResult) {
    const engine = createCellEngine(cell.id, cell.store);
    const fullSchema = engine.schema;
    const fullProj = engine.computeProjection();
    const chain = await engine.verifyChain({ fromCheckpoint: true });
    const allEvents = cell.store.getAllEvents();
    const installedApps = engine.getInstalledApps();
    const installedAppIds = installedApps.map((p) => p.appId);
    const missingAppIds = engine.getMissingAppIds();

    let schema = fullSchema;
    let projection = fullProj;
    let events = allEvents;

    if (auth && (auth.lens || (auth.allowedIntents && auth.allowedIntents.length > 0))) {
      const lensed = projectCellThroughLens({
        schema: fullSchema,
        projection: fullProj,
        lens: auth.lens,
        scopes: auth.scopes,
        allowedIntents: auth.allowedIntents,
      });
      schema = lensed.schema;
      projection = lensed.projection;
      events = filterEventsThroughLens(allEvents, {
        fullSchema,
        lensedSchema: lensed.schema,
        lensedProjection: lensed.projection,
        lens: auth.lens,
      });
    }

    return {
      cellId: cell.id,
      schema,
      catalog: APP_REGISTRY.listCatalog(),
      packs: APP_PACKS,
      installedAppIds,
      installedApps,
      missingAppIds,
      accessMode: cell.accessMode,
      tokens: cell.tokens.map(toPublicAccessToken),
      projection,
      events,
      chain,
      liveDrafts: {},
      envelopes: [],
    };
  }

  function broadcastWs(cell: BunCellHostState, payload: Record<string, unknown>) {
    const fullJson = JSON.stringify(payload);
    for (const ws of cell.sockets) {
      try {
        ws.send(fullJson);
      } catch {
        cell.sockets.delete(ws);
      }
    }
  }

  const server = Bun.serve<WsData>({
    hostname: host,
    port,
    async fetch(req, srv) {
      const url = new URL(req.url);
      const pathname = url.pathname;

      if (req.method === "OPTIONS") {
        return new Response(null, { status: 204, headers: CORS_HEADERS });
      }

      // Native Bun WebSocket upgrade: /ws/cells/:cellId
      const wsMatch = /^\/ws\/cells\/([^/]+)$/.exec(pathname);
      if (wsMatch) {
        const cellId = normalizeCellId(decodeURIComponent(wsMatch[1]));
        if (!cellId) return jsonResponse({ error: "Invalid cellId." }, 400);
        const cell = getCell(cellId);
        const auth = await authorizeCell(cell, "read", req, url);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
        const upgraded = srv.upgrade(req, {
          data: {
            cellId,
            sessionId: crypto.randomUUID(),
            alias: url.searchParams.get("alias") || auth.principalAlias || "@guest",
            lens: auth.lens,
            scopes: auth.scopes,
            allowedIntents: auth.allowedIntents,
          },
        });
        if (upgraded) return undefined as unknown as Response;
        return jsonResponse({ error: "WebSocket upgrade failed." }, 400);
      }

      // Cell REST API: /api/cells/:cellId/:action
      const cellMatch =
        /^\/api\/cells\/([^/]+)\/(state|intents|events|export|import|auth|tokens|access|demo-suite|family-suite|seed|pack)$/.exec(
          pathname,
        );
      if (cellMatch) {
        const cellId = normalizeCellId(decodeURIComponent(cellMatch[1]));
        const action = cellMatch[2];
        if (!cellId) return jsonResponse({ error: "Invalid cellId." }, 400);
        const cell = getCell(cellId);
        const engine = createCellEngine(cell.id, cell.store);

        if (action === "state" && req.method === "GET") {
          const auth = await authorizeCell(cell, "read", req, url);
          if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
          return jsonResponse(await buildState(cell, auth));
        }

        if (action === "auth" && req.method === "GET") {
          const auth = await authorizeCell(cell, "read", req, url);
          if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
          return jsonResponse({ ok: true, ...getCellAuthStatus(cell.id, cell.store) }, 200);
        }

        if (action === "auth" && req.method === "POST") {
          const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
          const writeAuth = await authorizeCell(cell, "write", req, url);
          const { origin: reqOrigin, hostname: reqHost } = resolvePublicOrigin(url, req.headers);
          const result = await runSerializedWrite(cell, () =>
            handleCellAuthOperation({
              cellId: cell.id,
              body,
              store: cell.store,
              rpId: reqHost || url.hostname,
              origin: reqOrigin,
              canWrite: Boolean(writeAuth.ok),
              allowSandboxOtp: process.env.MAIL_SANDBOX_RETURN_OTP !== "0",
            }),
          );
          return jsonResponse(result.body, result.status);
        }

        if (action === "tokens" && req.method === "POST") {
          const auth = await authorizeCell(cell, "admin", req, url);
          if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
          const body = (await req.json().catch(() => ({}))) as {
            label?: string;
            scopes?: AccessScope[];
            allowedIntents?: string[];
          };
          const rawToken = generateRawAccessToken();
          const stored: StoredAccessToken = {
            id: `tok_${crypto.randomUUID().slice(0, 12)}`,
            label: String(body.label || "@token"),
            tokenHash: await hashAccessToken(rawToken),
            scopes: Array.isArray(body.scopes) && body.scopes.length > 0 ? body.scopes : ["read", "write"],
            ...(Array.isArray(body.allowedIntents) && body.allowedIntents.length > 0
              ? { allowedIntents: body.allowedIntents }
              : {}),
            createdAt: new Date().toISOString(),
            createdBy: auth.principalAlias || "@admin",
            revokedAt: null,
          };
          cell.tokens.push(stored);
          cell.store.setMeta("tokensJson", JSON.stringify(cell.tokens));
          return jsonResponse(
            {
              ok: true,
              token: toPublicAccessToken(stored),
              secret: rawToken,
              accessMode: cell.accessMode,
              tokens: cell.tokens.map(toPublicAccessToken),
            },
            201,
          );
        }

        if (action === "access" && req.method === "POST") {
          const auth = await authorizeCell(cell, "admin", req, url);
          if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
          const body = (await req.json().catch(() => ({}))) as { accessMode?: string; mode?: string };
          const mode = String(body.accessMode ?? body.mode ?? "");
          if (mode !== "open" && mode !== "public-read" && mode !== "token-required") {
            return jsonResponse(
              { ok: false, error: 'accessMode must be "open", "public-read", or "token-required".' },
              400,
            );
          }
          if (mode !== "open") {
            const hasAdmin = cell.tokens.some((t) => t.revokedAt === null && t.scopes.includes("admin"));
            if (!hasAdmin) {
              return jsonResponse(
                { ok: false, error: "Create at least one active admin token before locking this workspace." },
                400,
              );
            }
          }
          cell.accessMode = mode;
          cell.store.setMeta("accessMode", mode);
          return jsonResponse({
            ok: true,
            accessMode: cell.accessMode,
            tokens: cell.tokens.map(toPublicAccessToken),
          });
        }

        if (action === "intents" && req.method === "POST") {
          const input = (await req.json().catch(() => ({}))) as Record<string, any>;
          const intentId = String(input.intentId ?? "");
          const required = requiredScopeForIntent(intentId);
          const auth = await authorizeCell(cell, required, req, url, intentId);
          if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);

          const isAdmin = auth.scopes.includes("admin");
          const actor = {
            id: String(input.actor?.id || `peer:${crypto.randomUUID()}`),
            alias: String(input.actor?.alias || auth.principalAlias || "@guest"),
            role: (input.actor?.role || (isAdmin ? "owner" : "member")) as "owner" | "member",
            ...(input.actorPubKey || input.actor?.pubKey
              ? { pubKey: String(input.actorPubKey ?? input.actor?.pubKey).trim() }
              : {}),
          };

          try {
            const resEv = await runSerializedWrite(cell, () =>
              engine.dispatchIntent({
                intentId,
                payload: input.payload ?? {},
                actor,
                effectiveDate: input.effectiveDate,
                actorPubKey: input.actorPubKey ?? input.actor?.pubKey,
                actorSig: input.actorSig,
                idempotencyKey: input.idempotencyKey ?? req.headers.get("Idempotency-Key") ?? undefined,
                lockedWorkspaceNonAdmin: cell.accessMode !== "open" && !isAdmin,
                expectedSeq: input.expectedSeq,
                expectedHeadHash: input.expectedHeadHash,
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
            }
            return jsonResponse(
              {
                ok: true,
                ...(resEv.deduplicated ? { deduplicated: true } : {}),
                event: resEv.event,
                ...st,
              },
              resEv.deduplicated ? 200 : 201,
            );
          } catch (err) {
            if (err instanceof CausalConflictError) {
              return jsonResponse(
                {
                  ok: false,
                  conflict: true,
                  error: err.message,
                  currentSeq: err.currentSeq,
                  currentHeadHash: err.currentHeadHash,
                  missedEvents: err.missedEvents,
                },
                409,
              );
            }
            if (err instanceof IntentValidationError) {
              return jsonResponse({ ok: false, error: err.message, issues: err.issues }, 400);
            }
            return jsonResponse({ ok: false, error: err instanceof Error ? err.message : String(err) }, 500);
          }
        }

        if (action === "events" && req.method === "GET") {
          const auth = await authorizeCell(cell, "read", req, url);
          if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
          const afterSeqRaw = url.searchParams.get("afterSeq");
          const beforeSeqRaw = url.searchParams.get("beforeSeq");
          const limitRaw = url.searchParams.get("limit");
          const page = cell.store.getEventsPaginated({
            ...(afterSeqRaw !== null && afterSeqRaw !== "" ? { afterSeq: Number(afterSeqRaw) } : {}),
            ...(beforeSeqRaw !== null && beforeSeqRaw !== "" ? { beforeSeq: Number(beforeSeqRaw) } : {}),
            ...(limitRaw !== null && limitRaw !== "" ? { limit: Number(limitRaw) } : {}),
          });
          let events = page.events;
          if (auth.lens && hasDataRestrictionOnLens(auth.lens)) {
            const fullSchema = engine.schema;
            const fullProj = engine.computeProjection();
            const lensed = projectCellThroughLens({
              schema: fullSchema,
              projection: fullProj,
              lens: auth.lens,
            });
            events = filterEventsThroughLens(page.events, {
              fullSchema,
              lensedSchema: lensed.schema,
              lensedProjection: lensed.projection,
              lens: auth.lens,
            });
          }
          return jsonResponse({
            ok: true,
            cellId: cell.id,
            events,
            hasMore: page.hasMore,
            nextAfterSeq: page.nextAfterSeq,
            totalCount: page.totalCount,
          });
        }

        if (action === "export" && req.method === "GET") {
          const auth = await authorizeCell(cell, "read", req, url);
          if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
          const bundle = await engine.exportBundle();
          return jsonResponse(bundle, 200, {
            "Content-Disposition": `attachment; filename="sovereign-cell-${cell.id}.json"`,
          });
        }

        if (action === "import" && req.method === "POST") {
          const auth = await authorizeCell(cell, "admin", req, url);
          if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
          let bundle: CellExportBundle;
          try {
            bundle = (await req.json()) as CellExportBundle;
          } catch {
            return jsonResponse({ ok: false, error: "Invalid JSON bundle payload." }, 400);
          }
          const result = await runSerializedWrite(cell, () => engine.importBundle(bundle));
          if (!result.ok) return jsonResponse(result, 400);
          const st = await buildState(cell);
          if (result.importedCount > 0) {
            broadcastWs(cell, { type: "cell:sync", ...st });
          }
          return jsonResponse({ ...result, state: st }, 200);
        }

        if ((action === "demo-suite" || action === "family-suite" || action === "seed" || action === "pack") && req.method === "POST") {
          const auth = await authorizeCell(cell, "admin", req, url);
          if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
          const body = (await req.json().catch(() => ({}))) as Record<string, any>;
          const actor = { id: body.actor?.id || "system:bun", alias: body.actor?.alias || "@bun", role: "owner" as const };
          const result = await runSerializedWrite(cell, () =>
            action === "pack"
              ? installAppPack(engine, String(body.packId ?? ""), actor, body.includeSampleData !== false)
              : action === "demo-suite"
                ? installDemoSuite(engine, actor, body.includeSampleData !== false)
                : action === "family-suite"
                  ? installFamilySuite(engine, actor, body.includeSampleData !== false)
                  : seedInstalledApps(engine, actor).then((seeded) => ({ seeded })),
          );
          const st = await buildState(cell);
          broadcastWs(cell, { type: "cell:sync", ...st });
          return jsonResponse({ ...result, state: st }, 200);
        }

        return jsonResponse({ error: "Method not allowed." }, 405);
      }

      if (pathname.startsWith("/api/")) {
        return jsonResponse({ error: "API endpoint not found." }, 404);
      }

      // Living Website SSR, custom-domain Host routing, JSON-LD, sitemap.xml & feed.json parity via generic AppPackage.surfaceAdapter
      const { origin: publicOrigin, hostname: publicHostname } = resolvePublicOrigin(url, req.headers);
      const registeredAdapters = APP_REGISTRY.listPackages()
        .map((p) => ({ appId: p.def.id, adapter: p.surfaceAdapter }))
        .filter((e): e is { appId: string; adapter: NonNullable<typeof e.adapter> } => Boolean(e.adapter));
      const defaultAdapter = registeredAdapters[0]?.adapter;
      const customDomainsJson = process.env.CUSTOM_DOMAINS_JSON || "";
      const customDomainRoute =
        req.method === "GET" && defaultAdapter && customDomainsJson
          ? resolveCustomDomainSurfacePath(
              pathname,
              publicHostname,
              customDomainsJson,
              defaultAdapter.routePrefix,
            )
          : null;

      const surfaceRoute =
        customDomainRoute ??
        (req.method === "GET"
          ? parseSurfacePath(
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
            if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
            const st = await buildState(cell, auth);
            if (surfaceRoute.special === "sitemap.xml") {
              const routes = adapter.listPublishedRoutes?.({
                cellId: surfaceRoute.cellId,
                projection: st.projection,
              }) ?? [{ slug: "", path: `${adapter.routePrefix}/${surfaceRoute.cellId}` }];
              return new Response(renderSiteSitemapXml(publicOrigin, routes), {
                status: 200,
                headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "no-store" },
              });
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
            return new Response(
              renderSiteJsonFeed(publicOrigin, {
                title: meta.title || `@${surfaceRoute.cellId}`,
                description: meta.description,
                homePath: `${adapter.routePrefix}/${surfaceRoute.cellId}`,
                feedPath: `${adapter.routePrefix}/${surfaceRoute.cellId}/feed.json`,
                items,
              }),
              {
                status: 200,
                headers: { "Content-Type": "application/feed+json; charset=utf-8", "Cache-Control": "no-store" },
              },
            );
          }

          const baseHtml = fs.readFileSync(path.join(PUBLIC_DIR, "index.html"), "utf8");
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
            const jsonLd = buildSiteJsonLd({
              cellId: surfaceRoute.cellId,
              title: meta.title || `@${surfaceRoute.cellId}`,
              description: meta.description,
              url: `${publicOrigin}${pathname}`,
              canonicalUrl,
              slug: surfaceRoute.slug,
            });
            const html = injectSiteHtmlMeta(baseHtml, {
              title: meta.title || `@${surfaceRoute.cellId}`,
              description: meta.description,
              url: `${publicOrigin}${pathname}`,
              canonicalUrl,
              visitorMode: meta.visitorMode ?? true,
              ssrFallbackHtml,
              initialStateJson: JSON.stringify(st),
              jsonLd,
            });
            return new Response(html, {
              status: 200,
              headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
            });
          }
          return new Response(injectSiteHtmlMeta(baseHtml, { title: `@${surfaceRoute.cellId}`, visitorMode: true }), {
            status: 200,
            headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
          });
        }
      }

      // Serve static assets from public/ with SPA fallback
      const relPath = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
      const candidate = path.resolve(PUBLIC_DIR, relPath);
      if (candidate.startsWith(PUBLIC_DIR) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        const ext = path.extname(candidate).toLowerCase();
        return new Response(Bun.file(candidate), {
          status: 200,
          headers: {
            "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
            "Cache-Control": "no-store",
          },
        });
      }

      return new Response(Bun.file(path.join(PUBLIC_DIR, "index.html")), {
        status: 200,
        headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
      });
    },
    websocket: {
      async open(ws) {
        const data = ws.data;
        const cell = getCell(data.cellId);
        cell.sockets.add(ws);
        const st = await buildState(cell, {
          ok: true,
          scopes: [...(data.scopes ?? ["read"])],
          ...(data.lens ? { lens: data.lens } : {}),
          ...(data.allowedIntents ? { allowedIntents: [...data.allowedIntents] } : {}),
        });
        ws.send(JSON.stringify({ type: "cell:sync", ...st }));
      },
      message(_ws, _message) {
        // Basic ping/pong compatibility
      },
      close(ws) {
        const cell = cells.get(ws.data.cellId);
        cell?.sockets.delete(ws);
      },
    },
  });

  return {
    server,
    port: server.port,
    url: `http://${host}:${server.port}`,
    close() {
      for (const cell of cells.values()) {
        for (const ws of cell.sockets) {
          try {
            ws.close();
          } catch {
            // ignore
          }
        }
        cell.store.close();
      }
      server.stop(true);
    },
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const srv = createBunSovereignServer();
  console.log(`Bun Sovereign Cell host listening at ${srv.url}`);
  const shutdown = () => {
    srv.close();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

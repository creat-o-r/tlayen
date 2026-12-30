/**
 * Layer 6 Universal Standalone Sovereign Cell Host Runtime
 *
 * Pure Web-Standards (`Request` -> `Response`) Sovereign Cell server engine shared by:
 *   - Node 22 (`scripts/dev-local.mjs`, thin `node:http` + `ws` + `node:sqlite` adapter)
 *   - Bun 1.2 (`scripts/dev-bun.ts`, thin `Bun.serve` + native WS + `bun:sqlite` adapter)
 *   - Future Deno / Docker / Fly / Desktop / Edge containers
 *
 * Zero Node, Bun, or Cloudflare imports. Provides full REST parity with the Cloudflare
 * Worker + Durable Object runtime, unified custom-domain/reverse-proxy/ViewKernel SSR
 * via `handleSurfaceRequest`, per-socket `ScopeLens` WS broadcast filtering, WS eviction
 * hooks, and strict security defaults (fail-closed `trustProxy` & `allowSandboxOtp`).
 */

import {
  APP_PACKS,
  APP_REGISTRY,
  createCellEngine,
  getAppPack,
  installAppPack,
  installDemoSuite,
  installFamilySuite,
  seedInstalledApps,
} from "../apps";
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
} from "../kernel/access";
import {
  scrubAndHealArchive,
  sealAndReplicateSegments,
  type ArchiveSink,
} from "../kernel/archive";
import {
  CausalConflictError,
  IntentValidationError,
  type CellExportBundle,
} from "../kernel/engine";
import {
  verifyEnvelopeIntegrity,
  type StoredEnvelope,
} from "../kernel/envelope";
import {
  filterEventsThroughLens,
  hasDataRestrictionOnLens,
  projectCellThroughLens,
  type ScopeLensSpec,
} from "../kernel/lens";
import { handleCellMcpJsonRpc, type McpJsonRpcRequest } from "../kernel/mcp";
import type { EventCausality, FactLogStore, StoredEvent } from "../kernel/storage";
import { getCellAuthStatus, handleCellAuthOperation } from "./auth-routes";
import {
  createJsonDomainResolver,
  isProtectedRootCell,
  normalizeCellId,
  resolvePublicOrigin,
  type DomainResolver,
} from "./routing";
import { handleSurfaceRequest } from "./surface-router";

interface RevokedGrantEntry {
  jti: string;
  revokedAt: string;
  revokedBy: string;
  reason?: string;
}

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, X-Cell-Token, X-Device-Did, X-Device-Platform, Idempotency-Key, X-Expected-Seq, If-Match, MCP-Session-Id, Range, X-Blob-Mime, X-Blob-Meta",
  "Access-Control-Max-Age": "86400",
};

function jsonResponse(data: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...CORS_HEADERS,
      ...(extraHeaders ?? {}),
    },
  });
}

export interface StandaloneCellStore extends FactLogStore {
  getMeta(key: string): string | null;
  setMeta(key: string, value: string): void;
  deleteMeta?(key: string): void;
  listMetaByPrefix?(prefix: string): Array<{ key: string; value: string }>;
  getEventsPaginated?(opts?: {
    afterSeq?: number;
    beforeSeq?: number;
    limit?: number;
  }): {
    events: StoredEvent[];
    hasMore: boolean;
    nextAfterSeq: number | null;
    totalCount: number;
  };
  close?(): void;
}

export interface SocketEvictionRule {
  all?: boolean;
  requireAuthenticated?: boolean;
  revokedTokenId?: string;
  revokedGrantJti?: string;
  code?: number;
  reason?: string;
}

export type SocketPayloadBuilder = (
  peerAuth?: AccessCheckResult,
) => Promise<Record<string, unknown> | null> | Record<string, unknown> | null;

const MAX_PENDING_UNSIGNED_INBOUND_ENVELOPES = 100;
const MAX_PENDING_INBOUND_ENVELOPES = 200;
const STATE_EVENTS_TAIL_LIMIT = 120;
const DEFAULT_MAX_LOADED_CELLS = 64;

export interface StandaloneHostOptions {
  createStore: (cellId: string) => StandaloneCellStore;
  deleteStore?: (cellId: string) => void;
  cellExists?: (cellId: string) => boolean;
  maxLoadedCells?: number;
  readBaseHtml: () => Promise<string | null>;
  readStaticAsset?: (pathname: string) => Promise<Response | null>;
  domainResolver?: DomainResolver;
  customDomainsJson?: string | null;
  trustProxy?: boolean;
  rootCellId?: string | null;
  archiveSinks?: readonly ArchiveSink[];
  allowSandboxOtp?: boolean;
  queueOtpEmail?: (spec: { toAddress: string; subject: string; body: string }) => Promise<boolean>;
  onBroadcast?: (
    cellId: string,
    buildPayload: SocketPayloadBuilder,
    excludeSessionId?: string,
  ) => void;
  onEvictSockets?: (cellId: string, rule: SocketEvictionRule) => void;
}

export interface LiveCellRecord {
  id: string;
  store: StandaloneCellStore;
  engine: ReturnType<typeof createCellEngine>;
  accessMode: CellAccessMode;
  tokens: StoredAccessToken[];
  revokedGrants: RevokedGrantEntry[];
  envelopes: StoredEnvelope[];
  writeTail: Promise<void>;
  presence: Map<string, Record<string, unknown>>;
}

export function createStandaloneHost(opts: StandaloneHostOptions) {
  const cells = new Map<string, LiveCellRecord>();
  const maxLoadedCells = Math.max(1, Math.floor(opts.maxLoadedCells ?? DEFAULT_MAX_LOADED_CELLS));
  const domainResolver =
    opts.domainResolver ?? createJsonDomainResolver(opts.customDomainsJson ?? null);
  const archiveSinks = opts.archiveSinks ? [...opts.archiveSinks] : [];
  const trustProxy = opts.trustProxy === true;

  function persistCellSecurity(cell: LiveCellRecord): void {
    cell.store.setMeta("access_mode", cell.accessMode);
    cell.store.setMeta("tokens_json", JSON.stringify(cell.tokens));
    cell.store.setMeta("revoked_grants_json", JSON.stringify(cell.revokedGrants));
    cell.store.setMeta("envelopes_json", JSON.stringify(cell.envelopes));
  }

  function touchLru(id: string, cell: LiveCellRecord): void {
    cells.delete(id);
    cells.set(id, cell);
  }

  function evictIfNeeded(): void {
    while (cells.size >= maxLoadedCells) {
      let evictedKey: string | null = null;
      for (const [k, rec] of cells.entries()) {
        if (rec.presence.size === 0) {
          evictedKey = k;
          break;
        }
      }
      if (!evictedKey) {
        evictedKey = cells.keys().next().value ?? null;
      }
      if (!evictedKey) break;
      const victim = cells.get(evictedKey);
      cells.delete(evictedKey);
      victim?.store.close?.();
    }
  }

  function getLoadedCell(rawCellId: string): LiveCellRecord | undefined {
    const id = normalizeCellId(rawCellId);
    if (!id) return undefined;
    const hit = cells.get(id);
    if (hit) touchLru(id, hit);
    return hit;
  }

  function getCell(rawCellId: string): LiveCellRecord {
    const id = normalizeCellId(rawCellId) ?? "demo";
    let cell = cells.get(id);
    if (cell) {
      touchLru(id, cell);
      return cell;
    }
    evictIfNeeded();
    const store = opts.createStore(id);
    const savedMode = store.getMeta("access_mode");
    const accessMode: CellAccessMode =
      savedMode === "token-required" || savedMode === "public-read" ? savedMode : "open";
    const parseArr = <T>(key: string): T[] => {
      try {
        const raw = store.getMeta(key);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? (parsed as T[]) : [];
      } catch {
        return [];
      }
    };
    cell = {
      id,
      store,
      engine: createCellEngine(id, store),
      accessMode,
      tokens: parseArr<StoredAccessToken>("tokens_json"),
      revokedGrants: parseArr<RevokedGrantEntry>("revoked_grants_json"),
      envelopes: parseArr<StoredEnvelope>("envelopes_json"),
      writeTail: Promise.resolve(),
      presence: new Map(),
    };
    cells.set(id, cell);
    return cell;
  }

  function cellExistsOnHost(rawCellId: string): boolean {
    const id = normalizeCellId(rawCellId);
    if (!id) return false;
    if (cells.has(id)) return true;
    return opts.cellExists ? opts.cellExists(id) : true;
  }

  function runSerializedWrite<T>(cell: LiveCellRecord, fn: () => Promise<T>): Promise<T> {
    const prev = cell.writeTail;
    let release!: () => void;
    cell.writeTail = new Promise<void>((resolve) => {
      release = resolve;
    });
    return prev.then(fn).finally(() => release());
  }

  function broadcastPerSocket(
    cellId: string,
    buildPayload: SocketPayloadBuilder,
    excludeSessionId?: string,
  ): void {
    opts.onBroadcast?.(cellId, buildPayload, excludeSessionId);
  }

  function broadcastCellSync(cell: LiveCellRecord): void {
    broadcastPerSocket(cell.id, async (peerAuth) => {
      const st = await buildState(cell, peerAuth);
      return { type: "cell:sync", ...st };
    });
  }

  function getTrustedIssuerPubKeys(cell: LiveCellRecord): string[] {
    const engine = cell.engine;
    // Trust ONLY workspace grantIssuers (NEVER external customer/supplier/partner contacts!)
    return [...new Set(engine.collectSigningKeyPosture().grantIssuers)];
  }

  async function authorizeCell(
    cell: LiveCellRecord,
    requiredScope: AccessScope,
    headers: Headers,
    url: URL,
    intentId?: string,
  ): Promise<AccessCheckResult> {
    const rawToken = extractBearerToken(
      headers.get("Authorization"),
      headers.get("X-Cell-Token"),
      url.searchParams.get("token"),
    );
    const isGrant = Boolean(rawToken && rawToken.trim().startsWith("scgrant_"));
    return evaluateAccess({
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

  async function buildState(cell: LiveCellRecord, auth?: AccessCheckResult) {
    const engine = cell.engine;
    const rawSchema = engine.schema;
    const rawProjection = engine.computeProjection();
    const chain = await engine.verifyChain({ fromCheckpoint: true });

    let schema = rawSchema;
    let projection = rawProjection;
    const activeLens: ScopeLensSpec | undefined = auth?.lens;
    const hasRestrictedLens = Boolean(activeLens && hasDataRestrictionOnLens(activeLens));
    const hasIntentRestriction = Boolean(auth?.allowedIntents && auth.allowedIntents.length > 0);
    const allEventsCount = cell.store.getEventCount();
    const lastEv = cell.store.getLastEvent();
    const unlensedTailStart =
      lastEv && allEventsCount > STATE_EVENTS_TAIL_LIMIT
        ? Math.max(0, lastEv.seq - STATE_EVENTS_TAIL_LIMIT)
        : 0;
    let events = hasRestrictedLens
      ? cell.store.getAllEvents()
      : unlensedTailStart > 0 && cell.store.getEventsAfter
        ? cell.store.getEventsAfter(unlensedTailStart)
        : cell.store.getAllEvents();
    let eventsTotal = allEventsCount;

    if (hasRestrictedLens || hasIntentRestriction) {
      const projected = projectCellThroughLens({
        schema: rawSchema,
        projection: rawProjection,
        lens: activeLens ?? {},
        scopes: auth?.scopes,
        allowedIntents: auth?.allowedIntents,
      });
      schema = projected.schema;
      projection = projected.projection;
      if (hasRestrictedLens && activeLens) {
        events = filterEventsThroughLens(events, {
          fullSchema: rawSchema,
          lensedSchema: schema,
          lensedProjection: projection,
          lens: activeLens,
        });
        eventsTotal = events.length;
      }
    }

    const eventsTruncated =
      eventsTotal > STATE_EVENTS_TAIL_LIMIT || events.length > STATE_EVENTS_TAIL_LIMIT;
    if (events.length > STATE_EVENTS_TAIL_LIMIT) {
      events = events.slice(events.length - STATE_EVENTS_TAIL_LIMIT);
    }
    const eventsBeforeSeq = eventsTruncated && events.length > 0 ? events[0].seq : null;

    const installedApps = engine.getInstalledApps();
    const isAdmin =
      !hasRestrictedLens &&
      (cell.accessMode === "open" ||
        Boolean(auth?.authenticated && auth.scopes?.includes("admin")));

    return {
      cellId: cell.id,
      schema,
      projection,
      events,
      eventsTotal,
      eventsTruncated,
      eventsBeforeSeq,
      chain,
      catalog: APP_REGISTRY.listCatalog(),
      packs: APP_PACKS,
      installedAppIds: installedApps.map((p) => p.appId),
      installedApps,
      missingAppIds: engine.getMissingAppIds(),
      accessMode: cell.accessMode,
      tokens: isAdmin ? cell.tokens.map(toPublicAccessToken) : [],
      envelopes: hasRestrictedLens ? [] : cell.envelopes,
      presence: Array.from(cell.presence.values()),
      liveDrafts: {},
      ...(activeLens ? { activeLens } : {}),
    };
  }

  async function mintSessionToken(
    cell: LiveCellRecord,
    spec: { label: string; handle: string; scopes: AccessScope[]; expiresAt: string },
  ) {
    const rawSecret = generateRawAccessToken();
    const tokenHash = await hashAccessToken(rawSecret);
    const rec: StoredAccessToken = {
      id: `tok_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`,
      label: spec.label,
      scopes: spec.scopes,
      tokenHash,
      createdAt: new Date().toISOString(),
      createdBy: spec.handle,
      revokedAt: null,
      expiresAt: spec.expiresAt,
    };
    cell.tokens.push(rec);
    persistCellSecurity(cell);
    return {
      secret: rawSecret,
      token: toPublicAccessToken(rec) as unknown as Record<string, unknown>,
    };
  }

  async function handleRequest(request: Request): Promise<Response> {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    const pathname = url.pathname;

    if (pathname === "/api/health" && request.method === "GET") {
      return jsonResponse({
        ok: true,
        runtime: "standalone-sovereign-cell",
        schemaVersion: "sovereign-cell-ir/v1",
        catalogApps: APP_REGISTRY.listCatalog().length,
        timestamp: new Date().toISOString(),
      });
    }
    if (pathname === "/api/catalog" && request.method === "GET") {
      return jsonResponse({
        version: "sovereign-cell-ir/v1",
        apps: APP_REGISTRY.listCatalog(),
        packs: APP_PACKS,
      });
    }

    const deleteMatch = /^\/api\/cells\/([^/]+)$/.exec(pathname);
    if (deleteMatch && request.method === "DELETE") {
      const cellId = normalizeCellId(decodeURIComponent(deleteMatch[1]));
      if (!cellId) return jsonResponse({ error: "Invalid cellId." }, 400);
      if (isProtectedRootCell(cellId, opts.rootCellId)) {
        return jsonResponse({ ok: false, error: "Root Cell is protected from deletion." }, 403);
      }
      const cell = getCell(cellId);
      const auth = await authorizeCell(cell, "admin", request.headers, url);
      if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
      if (!auth.authenticated) {
        return jsonResponse(
          {
            ok: false,
            error: "Deleting a workspace requires an authenticated admin token.",
          },
          403,
        );
      }
      return runSerializedWrite(cell, async () => {
        let finalArchiveReceipt: Record<string, unknown> | null = null;
        if (archiveSinks.length > 0 && cell.store.getAllEvents().length > 0) {
          const sealed = await sealAndReplicateSegments({
            cellId: cell.id,
            events: cell.store.getAllEvents(),
            sinks: archiveSinks,
          });
          finalArchiveReceipt = {
            sealedSegments: sealed.newlySealedSegments.length,
            totalSegments: sealed.index?.segments.length ?? 0,
          };
        }
        broadcastPerSocket(cell.id, () => ({ type: "cell:deleted", cellId: cell.id }));
        opts.onEvictSockets?.(cell.id, { all: true, code: 1000, reason: "Workspace deleted" });
        cell.store.close?.();
        cells.delete(cellId);
        opts.deleteStore?.(cellId);
        return jsonResponse({ ok: true, deleted: cellId, finalArchiveReceipt });
      });
    }

    // Canonical Pack install: POST /api/cells/:cellId/packs/:packId
    const packParamMatch = /^\/api\/cells\/([^/]+)\/packs\/([^/]+)$/.exec(pathname);
    if (packParamMatch && request.method === "POST") {
      const cellId = normalizeCellId(decodeURIComponent(packParamMatch[1]));
      const packId = decodeURIComponent(packParamMatch[2]);
      if (!cellId) return jsonResponse({ error: "Invalid cellId." }, 400);
      const cell = getCell(cellId);
      const auth = await authorizeCell(cell, "admin", request.headers, url);
      if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
      const pack = getAppPack(packId);
      if (!pack) return jsonResponse({ ok: false, error: `Unknown pack "${packId}".` }, 404);
      const body = (await request.json().catch(() => ({}))) as {
        includeSampleData?: boolean;
        actor?: { id?: string; alias?: string; role?: "owner" | "member" | "guest" };
      };
      const includeSampleData =
        typeof body.includeSampleData === "boolean" ? body.includeSampleData : cellId === "demo";
      const actor = {
        id: body.actor?.id || "u-owner",
        alias: auth.principalAlias || body.actor?.alias || "@owner",
        role: "owner" as const,
      };
      return runSerializedWrite(cell, async () => {
        const engine = createCellEngine(cell.id, cell.store);
        const result = await installAppPack(engine, pack.id, actor, includeSampleData);
        const st = await buildState(cell, auth);
        broadcastCellSync(cell);
        return jsonResponse({ ...result, state: st });
      });
    }

    const tokenDelMatch = /^\/api\/cells\/([^/]+)\/tokens\/([^/]+)$/.exec(pathname);
    if (tokenDelMatch && request.method === "DELETE") {
      const cellId = normalizeCellId(decodeURIComponent(tokenDelMatch[1]));
      const tokenId = decodeURIComponent(tokenDelMatch[2]);
      if (!cellId) return jsonResponse({ error: "Invalid cellId." }, 400);
      const cell = getCell(cellId);
      const auth = await authorizeCell(cell, "admin", request.headers, url);
      if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
      return runSerializedWrite(cell, async () => {
        const target = cell.tokens.find((t) => t.id === tokenId && t.revokedAt === null);
        if (!target) {
          return jsonResponse({ ok: false, error: "Active token not found." }, 404);
        }
        if (cell.accessMode !== "open" && target.scopes.includes("admin")) {
          const otherActiveAdmins = cell.tokens.filter(
            (t) => t.id !== tokenId && t.revokedAt === null && t.scopes.includes("admin"),
          );
          if (otherActiveAdmins.length === 0) {
            return jsonResponse(
              {
                ok: false,
                error: "Cannot revoke the last active admin token while access mode is locked.",
              },
              400,
            );
          }
        }
        target.revokedAt = new Date().toISOString();
        persistCellSecurity(cell);
        opts.onEvictSockets?.(cell.id, {
          revokedTokenId: tokenId,
          code: 4001,
          reason: "Token revoked",
        });
        broadcastCellSync(cell);
        return jsonResponse({
          ok: true,
          revoked: true,
          accessMode: cell.accessMode,
          tokens: cell.tokens.map(toPublicAccessToken),
        });
      });
    }

    // Inbound envelope alias matching Cloudflare Worker: POST /api/cells/:cellId/envelopes/inbox
    const envInboxMatch = /^\/api\/cells\/([^/]+)\/envelopes\/inbox$/.exec(pathname);
    if (envInboxMatch && request.method === "POST") {
      const cellId = normalizeCellId(decodeURIComponent(envInboxMatch[1]));
      if (!cellId) return jsonResponse({ error: "Invalid cellId." }, 400);
      if (!cellExistsOnHost(cellId)) return jsonResponse({ ok: false, error: "Space not found." }, 404);
      const cell = getCell(cellId);
      const body = (await request.json().catch(() => ({}))) as Partial<StoredEnvelope>;
      if (body.toCell && normalizeCellId(body.toCell) !== cell.id) {
        return jsonResponse({ ok: false, error: `Envelope toCell does not match "@${cell.id}".` }, 400);
      }
      const check = await verifyEnvelopeIntegrity(body as StoredEnvelope);
      if (!check.valid) return jsonResponse({ ok: false, error: check.reason ?? "Invalid envelope." }, 400);
      return runSerializedWrite(cell, async () => {
        const pendingInbound = cell.envelopes.filter(
          (e) => e.direction === "inbound" && e.status === "pending",
        );
        if (pendingInbound.length >= MAX_PENDING_INBOUND_ENVELOPES) {
          return jsonResponse(
            { ok: false, error: "Inbound envelope queue is full. Resolve pending items first." },
            429,
          );
        }
        if (!check.verifiedSignature) {
          const pendingUnsigned = pendingInbound.filter((e) => !e.verifiedSignature).length;
          if (pendingUnsigned >= MAX_PENDING_UNSIGNED_INBOUND_ENVELOPES) {
            return jsonResponse(
              { ok: false, error: "Inbound unsigned envelope queue is full." },
              429,
            );
          }
        }
        const stored: StoredEnvelope = {
          ...(body as StoredEnvelope),
          id: body.id || `env_${crypto.randomUUID().slice(0, 12)}`,
          toCell: cell.id,
          direction: "inbound",
          status: "pending",
          verifiedSignature: check.verifiedSignature,
        };
        cell.envelopes.push(stored);
        persistCellSecurity(cell);
        broadcastCellSync(cell);
        return jsonResponse({ ok: true, envelope: stored }, 201);
      });
    }

    const envResolveMatch = /^\/api\/cells\/([^/]+)\/envelopes\/([^/]+)\/resolve$/.exec(pathname);
    if (envResolveMatch && request.method === "POST") {
      const cellId = normalizeCellId(decodeURIComponent(envResolveMatch[1]));
      const envId = decodeURIComponent(envResolveMatch[2]);
      if (!cellId) return jsonResponse({ error: "Invalid cellId." }, 400);
      const cell = getCell(cellId);
      const auth = await authorizeCell(cell, "write", request.headers, url);
      if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
      const body = (await request.json().catch(() => ({}))) as { action?: string; status?: string };
      return runSerializedWrite(cell, async () => {
        const envItem = cell.envelopes.find((e) => e.id === envId);
        if (!envItem) return jsonResponse({ ok: false, error: "Envelope not found." }, 404);
        const isReject = body.action === "reject" || body.status === "rejected";
        envItem.status = isReject ? "rejected" : "accepted";
        envItem.resolvedAt = new Date().toISOString();
        persistCellSecurity(cell);
        broadcastCellSync(cell);
        return jsonResponse({ ok: true, envelope: envItem });
      });
    }

    // Legacy & canonical grant revocation: POST /api/cells/:cellId/grants/revoke
    const grantRevokeMatch = /^\/api\/cells\/([^/]+)\/grants\/revoke$/.exec(pathname);
    if (grantRevokeMatch && request.method === "POST") {
      const cellId = normalizeCellId(decodeURIComponent(grantRevokeMatch[1]));
      if (!cellId) return jsonResponse({ error: "Invalid cellId." }, 400);
      const cell = getCell(cellId);
      const auth = await authorizeCell(cell, "admin", request.headers, url);
      if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
      const body = (await request.json().catch(() => ({}))) as { jti?: string; reason?: string };
      const jti = String(body.jti ?? "").trim();
      if (!jti) return jsonResponse({ ok: false, error: "jti is required." }, 400);
      return runSerializedWrite(cell, async () => {
        if (!cell.revokedGrants.some((g) => g.jti === jti)) {
          cell.revokedGrants.push({
            jti,
            revokedAt: new Date().toISOString(),
            revokedBy: auth.principalAlias ?? "@admin",
            reason: body.reason,
          });
          persistCellSecurity(cell);
        }
        opts.onEvictSockets?.(cell.id, {
          revokedGrantJti: jti,
          code: 4001,
          reason: "Grant revoked",
        });
        return jsonResponse({ ok: true, jti, revokedGrants: cell.revokedGrants });
      });
    }

    // Cell REST API: /api/cells/:cellId/:action
    const cellMatch =
      /^\/api\/cells\/([^/]+)\/(state|intents|dry-run|events|export|import|archive|auth|tokens|access|grants|envelopes|mcp|replay|seed|demo-suite|family-suite|pack)$/.exec(
        pathname,
      );
    if (cellMatch) {
      const cellId = normalizeCellId(decodeURIComponent(cellMatch[1]));
      const action = cellMatch[2];
      if (!cellId) return jsonResponse({ error: "Invalid cellId." }, 400);
      if (request.method === "GET" && !cellExistsOnHost(cellId)) {
        return jsonResponse({ ok: false, error: "Space not found." }, 404);
      }
      const cell = getCell(cellId);
      const engine = cell.engine;

      if (action === "state" && request.method === "GET") {
        const auth = await authorizeCell(cell, "read", request.headers, url);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
        return jsonResponse(await buildState(cell, auth));
      }

      if (action === "auth" && request.method === "GET") {
        const auth = await authorizeCell(cell, "admin", request.headers, url);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
        return jsonResponse({ ok: true, ...getCellAuthStatus(cell.id, cell.store) });
      }

      if (action === "auth" && request.method === "POST") {
        const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
        const writeAuth = await authorizeCell(cell, "write", request.headers, url);
        const canAdmin = Boolean(writeAuth.ok && writeAuth.scopes.includes("admin"));
        const { origin: reqOrigin, hostname: reqHost } = resolvePublicOrigin(url, request.headers, {
          trustProxy,
        });
        const result = await runSerializedWrite(cell, () =>
          handleCellAuthOperation({
            cellId: cell.id,
            body,
            store: cell.store,
            rpId: reqHost || url.hostname,
            origin: reqOrigin,
            canWrite: Boolean(writeAuth.ok),
            canAdmin,
            accessMode: cell.accessMode,
            // Fail-closed: sandbox OTP must be explicitly opted in (never write OTPs to immutable Fact Log!)
            allowSandboxOtp: opts.allowSandboxOtp === true,
            issueSessionToken: (spec) => mintSessionToken(cell, spec),
            ...(opts.queueOtpEmail ? { queueOtpEmail: opts.queueOtpEmail } : {}),
          }),
        );
        return jsonResponse(result.body, result.status);
      }

      if (action === "archive" && request.method === "GET") {
        const auth = await authorizeCell(cell, "read", request.headers, url);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
        return jsonResponse({
          ok: true,
          cellId: cell.id,
          configuredSinks: archiveSinks.map((s) => ({ id: s.id, kind: s.kind })),
          totalEvents: cell.store.getEventCount(),
        });
      }

      if (action === "archive" && request.method === "POST") {
        const auth = await authorizeCell(cell, "admin", request.headers, url);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
        if (archiveSinks.length === 0) {
          return jsonResponse({ ok: false, error: "No archive sinks configured on this host." }, 400);
        }
        const body = (await request.json().catch(() => ({}))) as { op?: string };
        if (body.op === "scrub") {
          const report = await scrubAndHealArchive({ cellId: cell.id, sinks: archiveSinks });
          return jsonResponse({ ok: true, op: "scrub", report });
        }
        const sealed = await sealAndReplicateSegments({
          cellId: cell.id,
          events: cell.store.getAllEvents(),
          sinks: archiveSinks,
        });
        return jsonResponse({ ok: true, op: "seal", sealed });
      }

      if (action === "grants" && request.method === "GET") {
        const auth = await authorizeCell(cell, "admin", request.headers, url);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
        return jsonResponse({ ok: true, revokedGrants: cell.revokedGrants });
      }

      if (action === "grants" && request.method === "POST") {
        const auth = await authorizeCell(cell, "admin", request.headers, url);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
        const body = (await request.json().catch(() => ({}))) as { jti?: string; reason?: string };
        const jti = String(body.jti ?? "").trim();
        if (!jti) return jsonResponse({ ok: false, error: "jti is required." }, 400);
        return runSerializedWrite(cell, async () => {
          if (!cell.revokedGrants.some((g) => g.jti === jti)) {
            cell.revokedGrants.push({
              jti,
              revokedAt: new Date().toISOString(),
              revokedBy: auth.principalAlias ?? "@admin",
              reason: body.reason,
            });
            persistCellSecurity(cell);
          }
          opts.onEvictSockets?.(cell.id, {
            revokedGrantJti: jti,
            code: 4001,
            reason: "Grant revoked",
          });
          return jsonResponse({ ok: true, jti, revokedGrants: cell.revokedGrants });
        });
      }

      if (action === "tokens" && request.method === "GET") {
        const auth = await authorizeCell(cell, "read", request.headers, url);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
        const isAdmin =
          cell.accessMode === "open" ||
          Boolean(auth.authenticated && auth.scopes?.includes("admin"));
        return jsonResponse({
          accessMode: cell.accessMode,
          tokens: isAdmin ? cell.tokens.map(toPublicAccessToken) : [],
        });
      }

      if (action === "tokens" && request.method === "POST") {
        const auth = await authorizeCell(cell, "admin", request.headers, url);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
        const body = (await request.json().catch(() => ({}))) as {
          label?: string;
          scopes?: AccessScope[];
          allowedIntents?: string[];
        };
        return runSerializedWrite(cell, async () => {
          const rawSecret = generateRawAccessToken();
          const tokenHash = await hashAccessToken(rawSecret);
          const rec: StoredAccessToken = {
            id: `tok_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`,
            label: String(body.label || "Access Key").trim(),
            scopes: Array.isArray(body.scopes) && body.scopes.length > 0 ? body.scopes : ["read", "write"],
            tokenHash,
            createdAt: new Date().toISOString(),
            createdBy: auth.principalAlias || "@steward",
            revokedAt: null,
            ...(Array.isArray(body.allowedIntents) ? { allowedIntents: body.allowedIntents } : {}),
          };
          cell.tokens.push(rec);
          persistCellSecurity(cell);
          broadcastCellSync(cell);
          return jsonResponse(
            {
              ok: true,
              token: toPublicAccessToken(rec),
              secret: rawSecret,
              accessMode: cell.accessMode,
              tokens: cell.tokens.map(toPublicAccessToken),
            },
            201,
          );
        });
      }

      if (action === "access" && request.method === "POST") {
        const auth = await authorizeCell(cell, "admin", request.headers, url);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
        const body = (await request.json().catch(() => ({}))) as {
          accessMode?: CellAccessMode;
          mode?: CellAccessMode;
        };
        const nextMode = body.accessMode ?? body.mode;
        if (nextMode !== "open" && nextMode !== "public-read" && nextMode !== "token-required") {
          return jsonResponse({ error: 'accessMode must be "open", "public-read", or "token-required".' }, 400);
        }
        if (nextMode !== "open") {
          const activeAdmins = cell.tokens.filter((t) => t.revokedAt === null && t.scopes.includes("admin"));
          if (activeAdmins.length === 0) {
            return jsonResponse(
              { ok: false, error: "Create at least one active admin token before locking this workspace." },
              400,
            );
          }
        }
        return runSerializedWrite(cell, async () => {
          cell.accessMode = nextMode;
          persistCellSecurity(cell);
          if (nextMode === "token-required") {
            opts.onEvictSockets?.(cell.id, {
              requireAuthenticated: true,
              code: 4001,
              reason: "Workspace locked",
            });
          }
          broadcastCellSync(cell);
          return jsonResponse({
            ok: true,
            accessMode: cell.accessMode,
            tokens: cell.tokens.map(toPublicAccessToken),
          });
        });
      }

      if (action === "events" && request.method === "GET") {
        const auth = await authorizeCell(cell, "read", request.headers, url);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
        const afterSeq = url.searchParams.has("afterSeq") ? Number(url.searchParams.get("afterSeq")) : undefined;
        const beforeSeq = url.searchParams.has("beforeSeq") ? Number(url.searchParams.get("beforeSeq")) : undefined;
        const limit = url.searchParams.has("limit") ? Number(url.searchParams.get("limit")) : 100;
        const page = cell.store.getEventsPaginated
          ? cell.store.getEventsPaginated({ afterSeq, beforeSeq, limit })
          : (() => {
              const all = cell.store.getAllEvents();
              const filtered = all.filter(
                (e) =>
                  (afterSeq === undefined || e.seq > afterSeq) &&
                  (beforeSeq === undefined || e.seq < beforeSeq),
              );
              const slice = filtered.slice(0, Math.max(1, Math.min(500, limit)));
              return {
                events: slice,
                hasMore: filtered.length > slice.length,
                nextAfterSeq: slice.length > 0 ? slice[slice.length - 1].seq : null,
                totalCount: all.length,
              };
            })();
        let events = page.events;
        if (auth.lens && hasDataRestrictionOnLens(auth.lens)) {
          const fullSchema = engine.schema;
          const projected = projectCellThroughLens({
            schema: fullSchema,
            projection: engine.computeProjection(),
            lens: auth.lens,
            scopes: auth.scopes,
            allowedIntents: auth.allowedIntents,
          });
          events = filterEventsThroughLens(page.events, {
            fullSchema,
            lensedSchema: projected.schema,
            lensedProjection: projected.projection,
            lens: auth.lens,
          });
        }
        return jsonResponse({ ok: true, cellId: cell.id, ...page, events });
      }

      if (action === "export" && request.method === "GET") {
        const auth = await authorizeCell(cell, "read", request.headers, url);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
        if (auth.lens && hasDataRestrictionOnLens(auth.lens)) {
          return jsonResponse(
            { ok: false, error: "Lens-restricted credentials cannot export the raw Fact Log." },
            403,
          );
        }
        return jsonResponse(await engine.exportBundle(), 200, {
          "Content-Disposition": `attachment; filename="sovereign-cell-${cell.id}.json"`,
        });
      }

      if (action === "import" && request.method === "POST") {
        const auth = await authorizeCell(cell, "admin", request.headers, url);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
        const bundle = (await request.json().catch(() => null)) as CellExportBundle | null;
        if (!bundle) return jsonResponse({ ok: false, error: "Invalid JSON bundle." }, 400);
        return runSerializedWrite(cell, async () => {
          const res = await engine.importBundle(bundle);
          if (!res.ok) return jsonResponse(res, 400);
          broadcastCellSync(cell);
          return jsonResponse(res, 200);
        });
      }

      if (action === "dry-run" && request.method === "POST") {
        const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
        const intentId = String(body.intentId ?? "");
        const auth = await authorizeCell(cell, "read", request.headers, url, intentId);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
        const callerIsAdmin =
          cell.accessMode === "open" || Boolean(auth.authenticated && auth.scopes?.includes("admin"));
        const rawActor = (body.actor as Record<string, unknown>) ?? {};
        const actor = {
          id: typeof rawActor.id === "string" && rawActor.id.trim() ? rawActor.id.trim() : "u:preview",
          alias:
            auth.authenticated && auth.principalAlias
              ? auth.principalAlias
              : typeof rawActor.alias === "string" && rawActor.alias.trim()
                ? rawActor.alias.trim()
                : "@preview",
          role: (callerIsAdmin ? "owner" : "member") as "owner" | "member",
        };
        const result = await engine.simulateIntents({
          intents: [
            {
              intentId,
              payload: (body.payload as Record<string, unknown>) ?? {},
              effectiveDate: body.effectiveDate ? String(body.effectiveDate) : undefined,
              actor,
              lens: auth.lens,
              lockedWorkspaceNonAdmin: cell.accessMode !== "open" && !callerIsAdmin,
            },
          ],
        });
        const status = result.ok ? 200 : result.conflict ? 409 : 400;
        if (auth.lens && hasDataRestrictionOnLens(auth.lens) && result.projection) {
          const lensed = projectCellThroughLens({
            schema: engine.schema,
            projection: result.projection,
            lens: auth.lens,
            scopes: auth.scopes,
            allowedIntents: auth.allowedIntents,
          });
          const visibleEntities = new Set(Object.keys(lensed.schema.entities));
          return jsonResponse(
            {
              ...result,
              projection: lensed.projection,
              entityDiffs: (result.entityDiffs ?? []).filter((d) => visibleEntities.has(d.entityId)),
            },
            status,
          );
        }
        return jsonResponse(result, status);
      }

      if (action === "intents" && request.method === "POST") {
        const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
        const intentId = String(body.intentId ?? "");
        const reqScope = requiredScopeForIntent(intentId);
        const auth = await authorizeCell(cell, reqScope, request.headers, url, intentId);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
        return runSerializedWrite(cell, async () => {
          try {
            const rawActor = (body.actor as Record<string, unknown>) ?? {};
            const actorPubKey =
              typeof body.actorPubKey === "string"
                ? body.actorPubKey
                : typeof rawActor.pubKey === "string"
                  ? rawActor.pubKey
                  : undefined;
            const actorSig = typeof body.actorSig === "string" ? body.actorSig : undefined;
            const idempotencyKey =
              request.headers.get("Idempotency-Key") ??
              (typeof body.idempotencyKey === "string" ? body.idempotencyKey : undefined);
            const expectedSeqHeader = request.headers.get("X-Expected-Seq")?.trim();
            const parsedHeaderSeq =
              expectedSeqHeader && /^\d+$/.test(expectedSeqHeader)
                ? Number(expectedSeqHeader)
                : undefined;
            const expectedSeq =
              typeof body.expectedSeq === "number" && Number.isInteger(body.expectedSeq)
                ? body.expectedSeq
                : parsedHeaderSeq;
            const ifMatchHeader = request.headers.get("If-Match")?.trim().replace(/^"|"$/g, "");
            const expectedHeadHash =
              ifMatchHeader ||
              (typeof body.expectedHeadHash === "string" ? body.expectedHeadHash.trim() : undefined);
            const isAuthenticatedAdmin = Boolean(auth.authenticated && auth.scopes?.includes("admin"));
            const callerIsAdmin = cell.accessMode === "open" || isAuthenticatedAdmin;
            const safeActorAlias =
              auth.authenticated && auth.principalAlias
                ? auth.principalAlias
                : typeof rawActor.alias === "string" && rawActor.alias.trim()
                  ? rawActor.alias.trim()
                  : "@guest";
            const safeActorRole: "owner" | "member" = callerIsAdmin ? "owner" : "member";

            const res = await engine.dispatchIntent({
              intentId,
              payload: (body.payload as Record<string, unknown>) ?? {},
              effectiveDate: body.effectiveDate ? String(body.effectiveDate) : undefined,
              actor: {
                id: String(rawActor.id ?? `peer:${crypto.randomUUID().slice(0, 8)}`),
                alias: safeActorAlias,
                role: safeActorRole,
                ...(actorPubKey ? { pubKey: actorPubKey } : {}),
              },
              actorPubKey,
              actorSig,
              idempotencyKey,
              expectedSeq,
              expectedHeadHash,
              causality: body.causality as EventCausality | undefined,
              lens: auth.lens,
              maxAgentHops: auth.lens?.maxHops,
              lockedWorkspaceNonAdmin: cell.accessMode !== "open" && !isAuthenticatedAdmin,
              allowExplicitEventId: false,
            });
            const chain = await engine.verifyChain({ fromCheckpoint: true });
            const installedApps = engine.getInstalledApps();
            const fullSchema = engine.schema;

            if (!res.deduplicated) {
              broadcastPerSocket(cell.id, (peerAuth) => {
                const peerLens = peerAuth?.lens;
                const peerRestricted = Boolean(peerLens && hasDataRestrictionOnLens(peerLens));
                if (peerRestricted && peerLens) {
                  const projected = projectCellThroughLens({
                    schema: fullSchema,
                    projection: res.projection,
                    lens: peerLens,
                    scopes: peerAuth?.scopes,
                    allowedIntents: peerAuth?.allowedIntents,
                  });
                  const filteredDeltas = filterEventsThroughLens(res.events, {
                    fullSchema,
                    lensedSchema: projected.schema,
                    lensedProjection: projected.projection,
                    lens: peerLens,
                  });
                  return {
                    type: "cell:update",
                    ...(filteredDeltas.length > 0
                      ? { event: filteredDeltas[filteredDeltas.length - 1] }
                      : {}),
                    deltaEvents: filteredDeltas,
                    projection: projected.projection,
                    schema: projected.schema,
                    chain,
                    installedAppIds: installedApps.map((a) => a.appId),
                    installedApps,
                    accessMode: cell.accessMode,
                  };
                }
                return {
                  type: "cell:update",
                  event: res.event,
                  deltaEvents: res.events,
                  projection: res.projection,
                  schema: fullSchema,
                  chain,
                  installedAppIds: installedApps.map((a) => a.appId),
                  installedApps,
                  accessMode: cell.accessMode,
                };
              });
            }

            let respSchema = fullSchema;
            let respProjection = res.projection;
            if (auth.lens && hasDataRestrictionOnLens(auth.lens)) {
              const projected = projectCellThroughLens({
                schema: fullSchema,
                projection: res.projection,
                lens: auth.lens,
                scopes: auth.scopes,
                allowedIntents: auth.allowedIntents,
              });
              respSchema = projected.schema;
              respProjection = projected.projection;
            }
            return jsonResponse(
              {
                ok: true,
                ...(res.deduplicated ? { deduplicated: true } : {}),
                event: res.event,
                schema: respSchema,
                projection: respProjection,
                chain,
                installedAppIds: installedApps.map((a) => a.appId),
                installedApps,
                accessMode: cell.accessMode,
              },
              res.deduplicated ? 200 : 201,
            );
          } catch (err) {
            if (err instanceof CausalConflictError) {
              return jsonResponse({ ok: false, conflict: true, error: err.message }, 409);
            }
            if (err instanceof IntentValidationError) {
              return jsonResponse({ ok: false, error: err.message, issues: err.issues }, 400);
            }
            return jsonResponse({ ok: false, error: err instanceof Error ? err.message : String(err) }, 400);
          }
        });
      }

      if (action === "envelopes" && request.method === "GET") {
        const auth = await authorizeCell(cell, "read", request.headers, url);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
        const hidden = Boolean(auth.lens && hasDataRestrictionOnLens(auth.lens));
        return jsonResponse({ ok: true, envelopes: hidden ? [] : cell.envelopes });
      }

      if (action === "envelopes" && request.method === "POST") {
        const body = (await request.json().catch(() => ({}))) as Partial<StoredEnvelope>;
        if (body.toCell && normalizeCellId(body.toCell) !== cell.id) {
          return jsonResponse({ ok: false, error: `Envelope toCell does not match "@${cell.id}".` }, 400);
        }
        const check = await verifyEnvelopeIntegrity(body as StoredEnvelope);
        if (!check.valid) return jsonResponse({ ok: false, error: check.reason ?? "Invalid envelope." }, 400);
        return runSerializedWrite(cell, async () => {
          const stored: StoredEnvelope = {
            ...(body as StoredEnvelope),
            id: body.id || `env_${crypto.randomUUID().slice(0, 12)}`,
            toCell: cell.id,
            status: "pending",
          };
          cell.envelopes.push(stored);
          persistCellSecurity(cell);
          broadcastCellSync(cell);
          return jsonResponse({ ok: true, envelope: stored }, 201);
        });
      }

      if (action === "replay" && request.method === "POST") {
        const auth = await authorizeCell(cell, "write", request.headers, url);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
        return runSerializedWrite(cell, async () => {
          cell.store.clearCheckpoint?.();
          const proj = engine.computeProjection();
          const chain = await engine.verifyChain({ fromCheckpoint: false });
          broadcastCellSync(cell);
          return jsonResponse({
            ok: true,
            projection: proj,
            chain,
            replayedCount: cell.store.getEventCount(),
          });
        });
      }

      if (action === "mcp" && request.method === "POST") {
        const auth = await authorizeCell(cell, "read", request.headers, url);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
        const body = (await request.json().catch(() => ({}))) as McpJsonRpcRequest;
        const callerIsAdmin =
          cell.accessMode === "open" || Boolean(auth.authenticated && auth.scopes?.includes("admin"));
        const mcpRes = await handleCellMcpJsonRpc(
          engine,
          body,
          {
            scopes: auth.scopes ?? ["read"],
            allowedIntents: auth.allowedIntents,
            lens: auth.lens,
            actor: {
              id: auth.tokenId ? `token:${auth.tokenId}` : "mcp:agent",
              alias: auth.principalAlias || "@agent",
              role: callerIsAdmin ? "owner" : "member",
            },
            lockedWorkspaceNonAdmin: cell.accessMode !== "open" && !callerIsAdmin,
          },
          {
            dispatchIntent: async (req) => {
              try {
                const res = await runSerializedWrite(cell, () =>
                  engine.dispatchIntent({
                    ...req,
                    allowExplicitEventId: false,
                  }),
                );
                broadcastCellSync(cell);
                return { ok: true, ...res };
              } catch (err) {
                return {
                  ok: false,
                  error: err instanceof Error ? err.message : String(err),
                };
              }
            },
          },
        );
        if (mcpRes === null) {
          return new Response(null, { status: 202, headers: CORS_HEADERS });
        }
        return jsonResponse(mcpRes);
      }

      if (
        (action === "seed" || action === "demo-suite" || action === "family-suite" || action === "pack") &&
        request.method === "POST"
      ) {
        const auth = await authorizeCell(cell, "admin", request.headers, url);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
        const body = (await request.json().catch(() => ({}))) as {
          packId?: string;
          includeSampleData?: boolean;
          actor?: { id?: string; alias?: string; role?: "owner" | "member" | "guest" };
        };
        const includeSampleData =
          typeof body.includeSampleData === "boolean" ? body.includeSampleData : cellId === "demo";
        const actor = {
          id: body.actor?.id || "u-owner",
          alias: auth.principalAlias || body.actor?.alias || "@owner",
          role: "owner" as const,
        };
        return runSerializedWrite(cell, async () => {
          let result: Record<string, unknown>;
          if (action === "pack") {
            const pack = getAppPack(body.packId ?? "");
            if (!pack) return jsonResponse({ error: `Unknown pack "${body.packId}"` }, 404);
            result = await installAppPack(engine, pack.id, actor, includeSampleData);
          } else if (action === "demo-suite") {
            result = await installDemoSuite(engine, actor, includeSampleData);
          } else if (action === "family-suite") {
            result = await installFamilySuite(engine, actor, includeSampleData);
          } else {
            result = { seeded: await seedInstalledApps(engine, actor) };
          }
          const st = await buildState(cell, auth);
          broadcastCellSync(cell);
          return jsonResponse({ ...result, state: st });
        });
      }

      return jsonResponse({ error: "Method not allowed." }, 405);
    }

    if (pathname.startsWith("/api/")) {
      return jsonResponse({ error: "API endpoint not found." }, 404);
    }

    // Unified Surface / Custom-Domain / Reverse-Proxy / Multi-Cell ViewKernel SSR Router
    const registeredAdapters = APP_REGISTRY.listPackages()
      .map((p) => ({ appId: p.def.id, adapter: p.surfaceAdapter }))
      .filter((e): e is { appId: string; adapter: NonNullable<typeof e.adapter> } => Boolean(e.adapter));

    const surfaceRes = await handleSurfaceRequest({
      method: request.method,
      url,
      headers: request.headers,
      trustProxy,
      domainResolver,
      rootCellId: opts.rootCellId ?? null,
      adapters: registeredAdapters,
      loadCellSurface: async (targetCellId) => {
        const cell = getCell(targetCellId);
        const auth = await authorizeCell(cell, "read", request.headers, url);
        if (!auth.ok) return { authorized: false, status: auth.status, error: auth.error };
        const st = await buildState(cell, auth);
        return { authorized: true, authenticated: auth.authenticated, state: st };
      },
      readBaseHtml: opts.readBaseHtml,
    });
    if (surfaceRes) return surfaceRes;

    // Static assets or SPA fallback
    if (opts.readStaticAsset) {
      const staticRes = await opts.readStaticAsset(pathname);
      if (staticRes) return staticRes;
    }

    const baseHtml = await opts.readBaseHtml();
    if (baseHtml) {
      return new Response(baseHtml, {
        status: 200,
        headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
      });
    }
    return new Response("Not Found", { status: 404 });
  }

  return {
    getCell,
    getLoadedCell,
    authorizeCell,
    buildState,
    handleRequest,
    closeAll() {
      for (const cell of cells.values()) {
        cell.store.close?.();
      }
      cells.clear();
    },
  };
}

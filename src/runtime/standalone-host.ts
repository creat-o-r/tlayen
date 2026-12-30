/**
 * Layer 6 Unified Standalone Host & Web-Standards HTTP Router (`src/runtime/standalone-host.ts`)
 *
 * ONE single Web-Standards (`Request` -> `Response`) Sovereign Cell host used by:
 *   - Standalone Node 22 (`scripts/dev-local.mjs` + `node:sqlite` + `ws`)
 *   - Standalone Bun 1.2 (`scripts/dev-bun.ts` + `bun:sqlite` + native `Bun.serve`)
 *   - Future Deno / Docker / ServiceWorker hosts
 *
 * Zero Node, Bun, or Cloudflare runtime imports — plugs into any `FactLogStore`,
 * `ArchiveSink[]`, and `DomainResolver`.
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
    "Content-Type, Authorization, X-Cell-Token, Idempotency-Key, X-Expected-Seq, If-Match, MCP-Session-Id, Range, X-Blob-Mime, X-Blob-Meta",
  "Access-Control-Max-Age": "86400",
};

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...CORS_HEADERS,
    },
  });
}

export interface StandaloneCellStore extends FactLogStore {
  getMeta(key: string): string | null;
  setMeta(key: string, value: string): void;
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

export interface StandaloneHostOptions {
  createStore: (cellId: string) => StandaloneCellStore;
  readBaseHtml: () => Promise<string | null>;
  readStaticAsset?: (pathname: string) => Promise<Response | null>;
  domainResolver?: DomainResolver;
  customDomainsJson?: string | null;
  trustProxy?: boolean;
  rootCellId?: string | null;
  archiveSinks?: readonly ArchiveSink[];
  allowSandboxOtp?: boolean;
  onBroadcast?: (cellId: string, message: Record<string, unknown>, excludeSessionId?: string) => void;
}

interface LiveCellRecord {
  id: string;
  store: StandaloneCellStore;
  accessMode: CellAccessMode;
  tokens: StoredAccessToken[];
  revokedGrants: RevokedGrantEntry[];
  envelopes: StoredEnvelope[];
  writeTail: Promise<void>;
  presence: Map<string, Record<string, unknown>>;
}

export function createStandaloneHost(opts: StandaloneHostOptions) {
  const cells = new Map<string, LiveCellRecord>();
  const domainResolver =
    opts.domainResolver ?? createJsonDomainResolver(opts.customDomainsJson ?? null);
  const archiveSinks = opts.archiveSinks ? [...opts.archiveSinks] : [];

  function persistCellSecurity(cell: LiveCellRecord): void {
    cell.store.setMeta("access_mode", cell.accessMode);
    cell.store.setMeta("tokens_json", JSON.stringify(cell.tokens));
    cell.store.setMeta("revoked_grants_json", JSON.stringify(cell.revokedGrants));
    cell.store.setMeta("envelopes_json", JSON.stringify(cell.envelopes));
  }

  function getCell(rawCellId: string): LiveCellRecord {
    const id = normalizeCellId(rawCellId) ?? "demo";
    let cell = cells.get(id);
    if (!cell) {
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
        accessMode,
        tokens: parseArr<StoredAccessToken>("tokens_json"),
        revokedGrants: parseArr<RevokedGrantEntry>("revoked_grants_json"),
        envelopes: parseArr<StoredEnvelope>("envelopes_json"),
        writeTail: Promise.resolve(),
        presence: new Map(),
      };
      cells.set(id, cell);
    }
    return cell;
  }

  function runSerializedWrite<T>(cell: LiveCellRecord, fn: () => Promise<T>): Promise<T> {
    const prev = cell.writeTail;
    let release!: () => void;
    cell.writeTail = new Promise<void>((resolve) => {
      release = resolve;
    });
    return prev.then(fn).finally(() => release());
  }

  function broadcast(cellId: string, msg: Record<string, unknown>, excludeSessionId?: string): void {
    opts.onBroadcast?.(cellId, msg, excludeSessionId);
  }

  function getTrustedIssuerPubKeys(cell: LiveCellRecord): string[] {
    const engine = createCellEngine(cell.id, cell.store);
    const posture = engine.collectSigningKeyPosture();
    return [...new Set([...posture.trusted, ...posture.grantIssuers])];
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
    const engine = createCellEngine(cell.id, cell.store);
    const rawSchema = engine.schema;
    const rawProjection = engine.computeProjection();
    const rawEvents = cell.store.getAllEvents();
    const chain = await engine.verifyChain({ fromCheckpoint: true });

    let schema = rawSchema;
    let projection = rawProjection;
    let events = rawEvents;
    const activeLens: ScopeLensSpec | undefined = auth?.lens;
    if (
      activeLens &&
      (hasDataRestrictionOnLens(activeLens) ||
        (auth?.allowedIntents && auth.allowedIntents.length > 0))
    ) {
      const projected = projectCellThroughLens({
        schema: rawSchema,
        projection: rawProjection,
        lens: activeLens,
        scopes: auth?.scopes,
        allowedIntents: auth?.allowedIntents,
      });
      schema = projected.schema;
      projection = projected.projection;
      events = filterEventsThroughLens(rawEvents, {
        fullSchema: rawSchema,
        lensedSchema: schema,
        lensedProjection: projection,
        lens: activeLens,
      });
    }

    const installedApps = engine.getInstalledApps();
    const isAdmin =
      cell.accessMode === "open" ||
      Boolean(auth?.authenticated && auth.scopes?.includes("admin"));

    return {
      cellId: cell.id,
      schema,
      projection,
      events,
      chain,
      catalog: APP_REGISTRY.listCatalog(),
      packs: APP_PACKS,
      installedAppIds: installedApps.map((p) => p.appId),
      installedApps,
      missingAppIds: engine.getMissingAppIds(),
      accessMode: cell.accessMode,
      tokens: isAdmin ? cell.tokens.map(toPublicAccessToken) : [],
      envelopes: cell.envelopes,
      presence: Array.from(cell.presence.values()),
      liveDrafts: {},
      ...(activeLens ? { activeLens } : {}),
    };
  }

  async function mintSessionToken(
    cell: LiveCellRecord,
    spec: { label: string; handle: string; scopes: AccessScope[] },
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
      return jsonResponse({ ok: true, runtime: "standalone-sovereign-cell" });
    }
    if (pathname === "/api/catalog" && request.method === "GET") {
      return jsonResponse({ apps: APP_REGISTRY.listCatalog(), packs: APP_PACKS });
    }
    if (pathname === "/api/cells" && request.method === "GET") {
      return jsonResponse({ cells: Array.from(cells.keys()) });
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
      if (archiveSinks.length > 0 && cell.store.getAllEvents().length > 0) {
        await sealAndReplicateSegments({
          cellId: cell.id,
          events: cell.store.getAllEvents(),
          sinks: archiveSinks,
        }).catch(() => {});
      }
      cell.store.close?.();
      cells.delete(cellId);
      return jsonResponse({ ok: true, deleted: cellId });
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
        const before = cell.tokens.length;
        cell.tokens = cell.tokens.filter((t) => t.id !== tokenId);
        persistCellSecurity(cell);
        return jsonResponse({
          ok: true,
          revoked: before !== cell.tokens.length,
          tokens: cell.tokens.map(toPublicAccessToken),
        });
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
      const body = (await request.json().catch(() => ({}))) as { status?: string };
      return runSerializedWrite(cell, async () => {
        const envItem = cell.envelopes.find((e) => e.id === envId);
        if (!envItem) return jsonResponse({ ok: false, error: "Envelope not found." }, 404);
        envItem.status = body.status === "rejected" ? "rejected" : "accepted";
        persistCellSecurity(cell);
        return jsonResponse({ ok: true, envelope: envItem });
      });
    }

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
        cell.revokedGrants.push({
          jti,
          revokedAt: new Date().toISOString(),
          revokedBy: auth.principalAlias ?? "@admin",
          reason: body.reason,
        });
        persistCellSecurity(cell);
        return jsonResponse({ ok: true, jti });
      });
    }

    // Cell REST API: /api/cells/:cellId/:action
    const cellMatch =
      /^\/api\/cells\/([^/]+)\/(state|intents|dry-run|events|export|import|archive|auth|tokens|access|envelopes|mcp|replay|seed|demo-suite|family-suite|pack)$/.exec(
        pathname,
      );
    if (cellMatch) {
      const cellId = normalizeCellId(decodeURIComponent(cellMatch[1]));
      const action = cellMatch[2];
      if (!cellId) return jsonResponse({ error: "Invalid cellId." }, 400);
      const cell = getCell(cellId);
      const engine = createCellEngine(cell.id, cell.store);

      if (action === "state" && request.method === "GET") {
        const auth = await authorizeCell(cell, "read", request.headers, url);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
        return jsonResponse(await buildState(cell, auth));
      }

      if (action === "auth" && request.method === "GET") {
        const auth = await authorizeCell(cell, "read", request.headers, url);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
        return jsonResponse({ ok: true, ...getCellAuthStatus(cell.id, cell.store) });
      }

      if (action === "auth" && request.method === "POST") {
        const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
        const writeAuth = await authorizeCell(cell, "write", request.headers, url);
        const { origin: reqOrigin, hostname: reqHost } = resolvePublicOrigin(url, request.headers, {
          trustProxy: opts.trustProxy,
        });
        const result = await runSerializedWrite(cell, () =>
          handleCellAuthOperation({
            cellId: cell.id,
            body,
            store: cell.store,
            rpId: reqHost || url.hostname,
            origin: reqOrigin,
            canWrite: Boolean(writeAuth.ok),
            accessMode: cell.accessMode,
            allowSandboxOtp: opts.allowSandboxOtp !== false,
            issueSessionToken: (spec) => mintSessionToken(cell, spec),
            queueOtpEmail: async ({ toAddress, subject, body: mailBody }) => {
              const curEngine = createCellEngine(cell.id, cell.store);
              if (!curEngine.schema.intents["mail.queueMessage"]) return false;
              await curEngine.dispatchIntent({
                intentId: "mail.queueMessage",
                payload: {
                  targetEntityId: "core.contact",
                  targetRecordId: "auth-otp",
                  roomKey: "system:auth-otp",
                  toAddress,
                  subject,
                  body: mailBody,
                },
                actor: { id: "system:auth", alias: "@auth", role: "owner" },
              });
              return true;
            },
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
          totalEvents: cell.store.getAllEvents().length,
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
          return jsonResponse({ ok: true, report });
        }
        const sealed = await sealAndReplicateSegments({
          cellId: cell.id,
          events: cell.store.getAllEvents(),
          sinks: archiveSinks,
        });
        return jsonResponse({ ok: true, sealed });
      }

      if (action === "tokens" && request.method === "GET") {
        const auth = await authorizeCell(cell, "read", request.headers, url);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
        return jsonResponse({
          accessMode: cell.accessMode,
          tokens: cell.tokens.map(toPublicAccessToken),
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
        return jsonResponse(await engine.exportBundle());
      }

      if (action === "import" && request.method === "POST") {
        const auth = await authorizeCell(cell, "admin", request.headers, url);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
        const bundle = (await request.json().catch(() => null)) as CellExportBundle | null;
        if (!bundle) return jsonResponse({ ok: false, error: "Invalid JSON bundle." }, 400);
        return runSerializedWrite(cell, async () => {
          const res = await engine.importBundle(bundle);
          if (!res.ok) return jsonResponse(res, 400);
          const st = await buildState(cell, auth);
          broadcast(cell.id, { type: "cell:sync", ...st });
          return jsonResponse(res, 200);
        });
      }

      if (action === "dry-run" && request.method === "POST") {
        const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
        const intentId = String(body.intentId ?? "");
        const auth = await authorizeCell(cell, "read", request.headers, url, intentId);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
        const actor = (body.actor as { id: string; alias: string; role: "owner" | "member" | "guest" }) ?? {
          id: "u:preview",
          alias: "@preview",
          role: "member",
        };
        const result = await engine.simulateIntents({
          intents: [
            {
              intentId,
              payload: (body.payload as Record<string, unknown>) ?? {},
              effectiveDate: body.effectiveDate ? String(body.effectiveDate) : undefined,
              actor,
              lens: auth.lens,
            },
          ],
        });
        return jsonResponse(result);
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
            const expectedSeqHeader = request.headers.get("X-Expected-Seq");
            const expectedSeq =
              typeof body.expectedSeq === "number"
                ? body.expectedSeq
                : expectedSeqHeader !== null && expectedSeqHeader !== ""
                  ? Number(expectedSeqHeader)
                  : undefined;
            const expectedHeadHash =
              request.headers.get("If-Match") ??
              (typeof body.expectedHeadHash === "string" ? body.expectedHeadHash : undefined);
            const callerIsAdmin =
              cell.accessMode === "open" || Boolean(auth.authenticated && auth.scopes?.includes("admin"));

            const res = await engine.dispatchIntent({
              intentId,
              payload: (body.payload as Record<string, unknown>) ?? {},
              effectiveDate: body.effectiveDate ? String(body.effectiveDate) : undefined,
              actor: {
                id: String(rawActor.id ?? `peer:${crypto.randomUUID().slice(0, 8)}`),
                alias: String(rawActor.alias ?? auth.principalAlias ?? "@guest"),
                role: (rawActor.role as "owner" | "member" | "guest") ?? "member",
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
              lockedWorkspaceNonAdmin: cell.accessMode !== "open" && !callerIsAdmin,
              allowExplicitEventId: false,
            });
            const chain = await engine.verifyChain({ fromCheckpoint: true });
            const installedApps = engine.getInstalledApps();
            if (!res.deduplicated) {
              broadcast(cell.id, {
                type: "cell:update",
                event: res.event,
                deltaEvents: res.events,
                projection: res.projection,
                schema: engine.schema,
                chain,
                installedAppIds: installedApps.map((a) => a.appId),
                installedApps,
                accessMode: cell.accessMode,
              });
            }
            return jsonResponse(
              {
                ok: true,
                ...(res.deduplicated ? { deduplicated: true } : {}),
                event: res.event,
                schema: engine.schema,
                projection: res.projection,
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
        return jsonResponse({ ok: true, envelopes: cell.envelopes });
      }

      if (action === "envelopes" && request.method === "POST") {
        const body = (await request.json().catch(() => ({}))) as Partial<StoredEnvelope>;
        const check = await verifyEnvelopeIntegrity(body as StoredEnvelope);
        if (!check.valid) return jsonResponse({ ok: false, error: check.reason ?? "Invalid envelope." }, 400);
        return runSerializedWrite(cell, async () => {
          const stored: StoredEnvelope = {
            ...(body as StoredEnvelope),
            id: body.id || `env_${crypto.randomUUID().slice(0, 12)}`,
            status: "pending",
          };
          cell.envelopes.push(stored);
          persistCellSecurity(cell);
          return jsonResponse({ ok: true, envelope: stored }, 201);
        });
      }

      if (action === "replay" && request.method === "POST") {
        const auth = await authorizeCell(cell, "read", request.headers, url);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
        const proj = engine.computeProjection();
        return jsonResponse({ ok: true, projection: proj });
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
        return jsonResponse(mcpRes ?? { jsonrpc: "2.0", result: null });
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
        const actor = {
          id: body.actor?.id || "u-owner",
          alias: body.actor?.alias || "@owner",
          role: body.actor?.role || ("owner" as const),
        };
        return runSerializedWrite(cell, async () => {
          let result: Record<string, unknown>;
          if (action === "pack") {
            const pack = getAppPack(body.packId ?? "");
            if (!pack) return jsonResponse({ error: `Unknown pack "${body.packId}"` }, 404);
            result = await installAppPack(engine, pack.id, actor, body.includeSampleData !== false);
          } else if (action === "demo-suite") {
            result = await installDemoSuite(engine, actor, body.includeSampleData !== false);
          } else if (action === "family-suite") {
            result = await installFamilySuite(engine, actor, body.includeSampleData !== false);
          } else {
            result = { seeded: await seedInstalledApps(engine, actor) };
          }
          const st = await buildState(cell, auth);
          broadcast(cell.id, { type: "cell:sync", ...st });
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
      trustProxy: opts.trustProxy,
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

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
  buildCellEventsPage,
  formatCdcStreamResponse,
  formatCellExportResponse,
  buildCellStateSnapshot,
  resolveTrustedIssuerPubKeys,
} from "./cell-coordinator";
import {
  RELAY_EPOCHS_META_KEY,
  parseRelayEpochState,
  serializeRelayEpochState,
  upsertRelayEpoch,
} from "./e2ee-relay";
import type { RelayEpochEnvelope } from "../kernel/e2ee";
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
import type { LiveDraftOpEntry, LiveDraftRecord } from "../kernel/collab-text";
import { composeApps } from "../kernel/compose";
import { buildFederationManifest } from "../kernel/e2ee";
import {
  CausalConflictError,
  IntentValidationError,
  type CellExportBundle,
} from "../kernel/engine";
import {
  buildCrossSpacePayloadSpec,
  createSignedEnvelope,
  verifyEnvelopeIntegrity,
  type EnvelopeKind,
  type StoredEnvelope,
} from "../kernel/envelope";
import { findLiveDraftEntity } from "../kernel/ir";
import {
  checkEnvelopeAgainstLens,
  filterDispatchResultThroughLens,
  filterEventsThroughLens,
  hasDataRestrictionOnLens,
  lensCoversAppStorage,
  projectCellThroughLens,
  type ScopeLensSpec,
} from "../kernel/lens";
import { handleCellMcpJsonRpc, type McpJsonRpcRequest } from "../kernel/mcp";
import type { EventCausality, FactLogStore, StoredEvent } from "../kernel/storage";
import {
  emptyTokenPolicyMeta,
  evaluateCredentialPolicy,
  sanitizeCredentialPolicy,
  summarizeAccessAlerts,
  type AccessLogEntry,
  type CredentialPolicy,
  type TokenPolicyMeta,
} from "./access-policy";
import {
  APP_STORAGE_LIMITS,
  APP_STORAGE_OUTSIDE_LENS,
  parseHttpByteRange,
  sanitizeMetaObject,
  sanitizeSafeBlobMime,
  sanitizeStorageSegment,
  type AppBlobRecord,
  type AppStreamItemRecord,
  type AppStreamRecord,
} from "./app-storage";
import { validateFederationOrigin } from "../kernel/e2ee";
import { parseCellUri } from "../kernel/mount-graph";
import { getCellAuthStatus, handleCellAuthOperation } from "./auth-routes";
import { materializeAcceptedEnvelope } from "./envelope-resolver";
import {
  deliverEnvelopeCrossHost,
  drainFederationOutbox,
  enqueueOutboundFederationJob,
  loadFederationOutbox,
  mergeFederationOutboxJobs,
  parseFederationConfigFromEnv,
  saveFederationOutbox,
  type FederationConfig,
} from "./federation";
import {
  createJsonDomainResolver,
  isProtectedRootCell,
  normalizeCellId,
  resolveCorsHeaders,
  resolvePublicOrigin,
  type DomainResolver,
} from "./routing";
import { handleSurfaceRequest } from "./surface-router";
import {
  broadcastPresence,
  buildPresenceList,
  createInitialWsSession,
  evictSameTabGhostSockets,
  handleWsClose,
  handleWsMessage,
  sanitizeAlias,
  sanitizeColor,
  sanitizeDeviceId,
  sanitizeFormFactor,
  sanitizePlatformLabel,
  sanitizeTabId,
  sanitizeView,
  sendWsOpenFrames,
  shouldEvictWsSession,
  type PresenceEntry,
  type WsProtocolDeps,
  type WsSessionRecord,
  type WsTransport,
} from "./ws-protocol";

interface RevokedGrantEntry {
  jti: string;
  revokedAt: string;
  revokedBy: string;
  reason?: string;
}

class RequestBodyError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

const MAX_BODY_BYTES = 256 * 1024;
const textEncoder = new TextEncoder();

async function readJsonBody(request: Request): Promise<Record<string, unknown>> {
  const contentLen = Number(request.headers.get("Content-Length") ?? "0");
  if (contentLen > MAX_BODY_BYTES) {
    throw new RequestBodyError("Request body exceeds 256 KB limit.", 413);
  }
  const text = await request.text();
  if (textEncoder.encode(text).byteLength > MAX_BODY_BYTES) {
    throw new RequestBodyError("Request body exceeds 256 KB limit.", 413);
  }
  if (!text.trim()) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new RequestBodyError("Invalid JSON request body.", 400);
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new RequestBodyError("Expected a JSON object body.", 400);
  }
  return parsed as Record<string, unknown>;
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
  listAccessLog?(limit?: number): AccessLogEntry[];
  appendAccessLog?(entry: Omit<AccessLogEntry, "id">): AccessLogEntry | null;
  appendAppStream?(input: {
    appId: string;
    namespace: string;
    streamKey: string;
    metaPatch?: Record<string, unknown>;
    items?: Array<{ kind?: string; payload: unknown }>;
    maxStreams?: number;
  }): { stream: AppStreamRecord; itemsStored: number; capped: boolean };
  listAppStreams?(appId: string, namespace: string, limit?: number): AppStreamRecord[];
  getAppStream?(
    appId: string,
    namespace: string,
    streamKey: string,
    kind?: string,
  ): { stream: AppStreamRecord; items: AppStreamItemRecord[] } | null;
  listAppStreamItems?(
    appId: string,
    namespace: string,
    opts?: { kind?: string; limit?: number },
  ): AppStreamItemRecord[];
  deleteAppStream?(appId: string, namespace: string, streamKey: string): boolean;
  clearAppNamespace?(appId: string, namespace: string): { streamsDeleted: number };
  saveAppBlob?(
    appId: string,
    blobKey: string,
    bytes: Uint8Array,
    opts?: { mime?: string; meta?: Record<string, unknown> },
  ): Omit<AppBlobRecord, "bytes">;
  getAppBlob?(appId: string, blobKey: string): AppBlobRecord | null;
  deleteAppBlob?(appId: string, blobKey: string): boolean;
  clearAppBlobs?(appId: string): { blobsDeleted: number };
  close?(): void;
}

export interface SocketEvictionRule {
  all?: boolean;
  sessionId?: string;
  deviceId?: string;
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
  allowedOrigins?: string | null;
  rootCellId?: string | null;
  federationConfig?: FederationConfig;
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

export interface StandaloneWsSink {
  send(json: string): void;
  close(code?: number, reason?: string): void;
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
  wsSessions: Map<string, WsSessionRecord>;
  wsSinks: Map<string, StandaloneWsSink>;
  liveDrafts: Map<string, LiveDraftRecord>;
  recentOps: Map<string, LiveDraftOpEntry[]>;
}

export function createStandaloneHost(opts: StandaloneHostOptions) {
  const cells = new Map<string, LiveCellRecord>();
  const maxLoadedCells = Math.max(1, Math.floor(opts.maxLoadedCells ?? DEFAULT_MAX_LOADED_CELLS));
  const domainResolver =
    opts.domainResolver ?? createJsonDomainResolver(opts.customDomainsJson ?? null);
  const archiveSinks = opts.archiveSinks ? [...opts.archiveSinks] : [];
  const trustProxy = opts.trustProxy === true;
  const federationConfig: FederationConfig =
    opts.federationConfig ??
    parseFederationConfigFromEnv(
      ((globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ??
        {}) as { FEDERATION_ALLOWLIST?: string; FEDERATION_ALLOW_LOCALHOST?: string },
    );

  function persistCellSecurity(cell: LiveCellRecord): void {
    cell.store.setMeta("access_mode", cell.accessMode);
    cell.store.setMeta("tokens_json", JSON.stringify(cell.tokens));
    cell.store.setMeta("revoked_grants_json", JSON.stringify(cell.revokedGrants));
    cell.store.setMeta("envelopes_json", JSON.stringify(cell.envelopes));
  }

  function loadTokenPolicyMap(cell: LiveCellRecord): Record<string, TokenPolicyMeta> {
    try {
      const raw = cell.store.getMeta("token_policies_json");
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === "object" ? (parsed as Record<string, TokenPolicyMeta>) : {};
    } catch {
      return {};
    }
  }

  function touchLru(id: string, cell: LiveCellRecord): void {
    cells.delete(id);
    cells.set(id, cell);
  }

  function evictIfNeeded(): void {
    while (cells.size >= maxLoadedCells) {
      let evictedKey: string | null = null;
      for (const [k, rec] of cells.entries()) {
        if (rec.presence.size === 0 && rec.wsSessions.size === 0) {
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
      wsSessions: new Map(),
      wsSinks: new Map(),
      liveDrafts: new Map(),
      recentOps: new Map(),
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

  function sessionToAccessCheck(session: WsSessionRecord): AccessCheckResult {
    return {
      ok: true,
      authenticated: Boolean(session.authenticated),
      scopes: session.grantedScopes ?? ["read"],
      principalAlias: session.alias,
      ...(session.tokenId ? { tokenId: session.tokenId } : {}),
      ...(session.grantJti ? { grantJti: session.grantJti } : {}),
      ...(session.grantChainJtis ? { grantChainJtis: session.grantChainJtis } : {}),
      ...(session.allowedIntents ? { allowedIntents: session.allowedIntents } : {}),
      ...(session.lens ? { lens: session.lens } : {}),
    };
  }

  function createStandaloneWsTransport(cell: LiveCellRecord): WsTransport {
    return {
      send: (sessionId, json) => {
        const sink = cell.wsSinks.get(sessionId);
        if (!sink) return;
        try {
          sink.send(json);
        } catch {
          // ignore closed socket
        }
      },
      close: (sessionId, code, reason) => {
        const sink = cell.wsSinks.get(sessionId);
        cell.wsSessions.delete(sessionId);
        cell.wsSinks.delete(sessionId);
        cell.presence.delete(sessionId);
        if (!sink) return;
        try {
          sink.close(code, reason);
        } catch {
          // ignore already-closing socket
        }
      },
      listSessions: () => Array.from(cell.wsSessions.values()),
      getSession: (sessionId) => cell.wsSessions.get(sessionId),
      saveSession: (session) => {
        cell.wsSessions.set(session.sessionId, session);
        cell.presence.set(session.sessionId, {
          sessionId: session.sessionId,
          alias: session.alias,
          color: session.color,
          activeView: session.activeView,
          activeNoteId: session.activeNoteId,
          connectedAt: session.connectedAt,
          ...(session.verifiedDeviceDid || session.deviceId
            ? { deviceId: session.verifiedDeviceDid || session.deviceId }
            : {}),
          ...(session.pendingApproval ? { pendingApproval: true } : {}),
          ...(session.platformLabel ? { platformLabel: session.platformLabel } : {}),
          ...(session.formFactor ? { formFactor: session.formFactor } : {}),
        });
      },
    };
  }

  function getCellPresenceList(cell: LiveCellRecord): Record<string, unknown>[] {
    const posture = cell.engine.collectSigningKeyPosture();
    const wsList: PresenceEntry[] = buildPresenceList(
      createStandaloneWsTransport(cell),
      posture.trusted,
    );
    const seen = new Set(wsList.map((e) => e.sessionId));
    const extras: Record<string, unknown>[] = [];
    for (const [sid, entry] of cell.presence.entries()) {
      if (!seen.has(sid)) extras.push(entry);
    }
    return [...(wsList as unknown as Record<string, unknown>[]), ...extras];
  }

  function createStandaloneWsDeps(cell: LiveCellRecord): WsProtocolDeps {
    const transport = createStandaloneWsTransport(cell);
    return {
      cellId: cell.id,
      transport,
      getStateJson: async (session) => JSON.stringify(await buildState(cell, sessionToAccessCheck(session))),
      isAuthorized: (session) => {
        if (cell.accessMode === "token-required" && !session.authenticated) {
          return { ok: false, code: 4001, reason: "Workspace locked — access token required" };
        }
        if (session.tokenId) {
          const tok = cell.tokens.find((t) => t.id === session.tokenId);
          if (!tok || tok.revokedAt !== null) {
            return { ok: false, code: 4001, reason: "Access token revoked" };
          }
          const pol = loadTokenPolicyMap(cell)[session.tokenId];
          if (pol?.policy?.paused) {
            return { ok: false, code: 4001, reason: "Access token paused" };
          }
        }
        if (session.grantJti) {
          const revokedSet = new Set(cell.revokedGrants.map((g) => g.jti));
          if (
            revokedSet.has(session.grantJti) ||
            session.grantChainJtis?.some((j) => revokedSet.has(j))
          ) {
            return { ok: false, code: 4001, reason: "Capability grant revoked" };
          }
        }
        return { ok: true };
      },
      getSigningKeyPosture: () => cell.engine.collectSigningKeyPosture(),
      getTokenPolicyMeta: (tokenId) => loadTokenPolicyMap(cell)[tokenId] ?? emptyTokenPolicyMeta(),
      executeMcp: async (msg, session) => {
        const callerIsAdmin =
          cell.accessMode === "open" ||
          Boolean(session.authenticated && session.grantedScopes?.includes("admin"));
        const res = await handleCellMcpJsonRpc(
          cell.engine,
          msg as unknown as McpJsonRpcRequest,
          {
            scopes: session.grantedScopes ?? ["read"],
            allowedIntents: session.allowedIntents,
            lens: session.lens,
            actor: {
              id: session.tokenId ? `token:${session.tokenId}` : `session:${session.sessionId}`,
              alias: session.alias || "@agent",
              role: callerIsAdmin ? "owner" : "member",
            },
            lockedWorkspaceNonAdmin: cell.accessMode !== "open" && !callerIsAdmin,
          },
          {
            dispatchIntent: async (req) => {
              try {
                const dispatched = await runSerializedWrite(cell, () =>
                  cell.engine.dispatchIntent({
                    ...req,
                    allowExplicitEventId: false,
                  }),
                );
                broadcastCellSync(cell);
                return { ok: true, ...dispatched };
              } catch (err) {
                return {
                  ok: false,
                  error: err instanceof Error ? err.message : String(err),
                };
              }
            },
          },
        );
        return res ? JSON.stringify(res) : null;
      },
      executeIntent: async (input) => {
        return runSerializedWrite(cell, async () => {
          try {
            const res = await cell.engine.dispatchIntent({
              intentId: input.intentId,
              payload: input.payload,
              effectiveDate: input.effectiveDate,
              actor: input.actor,
              actorPubKey: input.actorPubKey,
              actorSig: input.actorSig,
              idempotencyKey: input.idempotencyKey,
              lens: input.lens,
              maxAgentHops: input.lens?.maxHops,
              lockedWorkspaceNonAdmin: cell.accessMode !== "open" && !input.callerIsAdmin,
              allowExplicitEventId: false,
            });
            const draftEntity = findLiveDraftEntity(cell.engine.schema);
            if (!res.deduplicated && draftEntity && input.intentId === draftEntity.updateIntentId) {
              const noteId = String(input.payload?.[draftEntity.idField] ?? "").trim();
              if (noteId) {
                cell.liveDrafts.delete(noteId);
                cell.recentOps.delete(noteId);
              }
            }
            const chain = await cell.engine.verifyChain({ fromCheckpoint: true });
            const installedApps = cell.engine.getInstalledApps();
            const fullSchema = cell.engine.schema;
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
            return {
              ok: true,
              event: res.event,
              events: res.events,
              projection: res.projection,
              schema: fullSchema,
              chain,
              deduplicated: res.deduplicated,
            };
          } catch (err) {
            return {
              ok: false,
              error: err instanceof Error ? err.message : String(err),
              ...(err instanceof CausalConflictError ? { code: "causal_conflict" } : {}),
            };
          }
        });
      },
      getSchemaAndProjection: () => ({
        schema: cell.engine.schema,
        computeProjection: () => cell.engine.computeProjection(),
      }),
      drafts: {
        get: (noteId) => cell.liveDrafts.get(noteId) ?? null,
        upsert: (draft) => {
          cell.liveDrafts.set(draft.noteId, draft);
        },
        getRecentOps: (noteId) => cell.recentOps.get(noteId) ?? [],
        setRecentOps: (noteId, ops) => {
          cell.recentOps.set(noteId, ops);
        },
      },
    };
  }

  function evictCellSockets(cellId: string, rule: SocketEvictionRule): void {
    const cell = getLoadedCell(cellId);
    if (cell && cell.wsSessions.size > 0) {
      const transport = createStandaloneWsTransport(cell);
      let evictedAny = false;
      for (const session of [...cell.wsSessions.values()]) {
        if (!shouldEvictWsSession(session, rule)) continue;
        transport.close(session.sessionId, rule.code ?? 4001, rule.reason ?? "Session invalidated");
        evictedAny = true;
      }
      if (evictedAny) {
        broadcastPresence(createStandaloneWsDeps(cell));
      }
    }
    opts.onEvictSockets?.(cellId, rule);
  }

  function broadcastPerSocket(
    cellId: string,
    buildPayload: SocketPayloadBuilder,
    excludeSessionId?: string,
  ): void {
    const cell = getLoadedCell(cellId);
    if (cell && cell.wsSessions.size > 0) {
      const transport = createStandaloneWsTransport(cell);
      for (const session of cell.wsSessions.values()) {
        if (excludeSessionId && session.sessionId === excludeSessionId) continue;
        if (session.pendingApproval) continue;
        Promise.resolve(buildPayload(sessionToAccessCheck(session)))
          .then((msg) => {
            if (msg) transport.send(session.sessionId, JSON.stringify(msg));
          })
          .catch(() => {
            // ignore closed socket
          });
      }
    }
    opts.onBroadcast?.(cellId, buildPayload, excludeSessionId);
  }

  function broadcastCellSync(cell: LiveCellRecord): void {
    broadcastPerSocket(cell.id, async (peerAuth) => {
      const st = await buildState(cell, peerAuth);
      return { type: "cell:sync", ...st };
    });
  }

  function getTrustedIssuerPubKeys(cell: LiveCellRecord): string[] {
    return resolveTrustedIssuerPubKeys(cell.engine);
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
    const liveDrafts: Record<string, LiveDraftRecord> = {};
    for (const [noteId, draft] of cell.liveDrafts.entries()) {
      liveDrafts[noteId] = draft;
    }
    return buildCellStateSnapshot({
      cellId: cell.id,
      engine: cell.engine,
      store: cell.store,
      accessMode: cell.accessMode,
      lensAuth: auth
        ? {
            lens: auth.lens,
            scopes: auth.scopes,
            allowedIntents: auth.allowedIntents,
            authenticated: auth.authenticated,
          }
        : null,
      envelopes: cell.envelopes,
      liveDrafts,
      presence: getCellPresenceList(cell),
      getAdminTokens: () => cell.tokens.map(toPublicAccessToken),
      includeActiveLensField: true,
    });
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

    if (pathname === "/.well-known/sovereign-cell.json" && request.method === "GET") {
      const { origin } = resolvePublicOrigin(url, request.headers, { trustProxy });
      return jsonResponse(
        buildFederationManifest({
          origin,
          runtime: "standalone-sovereign-cell",
          catalogApps: APP_REGISTRY.listCatalog().map((a) => `${a.id}@${a.version}`),
        }),
      );
    }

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

    if (pathname === "/api/schema" && request.method === "GET") {
      const requestedCell = url.searchParams.get("cell");
      if (requestedCell) {
        const cellId = normalizeCellId(requestedCell);
        if (!cellId) {
          return jsonResponse(
            { error: "Invalid cellId. Use lowercase letters, numbers, '-' or '_' (max 48 chars)." },
            400,
          );
        }
        if (!cellExistsOnHost(cellId)) return jsonResponse({ ok: false, error: "Space not found." }, 404);
        const cell = getCell(cellId);
        const auth = await authorizeCell(cell, "read", request.headers, url);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
        const st = await buildState(cell, auth);
        return jsonResponse({
          ...st.schema,
          installedAppIds: st.installedAppIds,
          installedApps: st.installedApps,
          catalog: st.catalog,
        });
      }
      return jsonResponse({
        ...composeApps([]),
        installedAppIds: [],
        catalog: APP_REGISTRY.listCatalog(),
      });
    }

    const tokenPolicyMatch = /^\/api\/cells\/([^/]+)\/tokens\/([^/]+)\/policy$/.exec(pathname);
    if (tokenPolicyMatch) {
      if (request.method !== "POST") return jsonResponse({ error: "Method not allowed." }, 405);
      const cellId = normalizeCellId(decodeURIComponent(tokenPolicyMatch[1]));
      const tokenId = decodeURIComponent(tokenPolicyMatch[2]);
      if (!cellId) return jsonResponse({ error: "Invalid cellId." }, 400);
      if (!cellExistsOnHost(cellId)) return jsonResponse({ ok: false, error: "Space not found." }, 404);
      const cell = getCell(cellId);
      const auth = await authorizeCell(cell, "admin", request.headers, url);
      if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
      let body: Record<string, unknown>;
      try {
        body = await readJsonBody(request);
      } catch (err) {
        return jsonResponse(
          { ok: false, error: err instanceof Error ? err.message : "Invalid body." },
          err instanceof RequestBodyError ? err.status : 400,
        );
      }
      return runSerializedWrite(cell, async () => {
        const target = cell.tokens.find((t) => t.id === tokenId);
        if (!target) return jsonResponse({ ok: false, error: "Token not found." }, 404);
        const loadPolicies = (): Record<string, TokenPolicyMeta> => {
          try {
            const raw = cell.store.getMeta("token_policies_json");
            const parsed = raw ? JSON.parse(raw) : {};
            return parsed && typeof parsed === "object" ? (parsed as Record<string, TokenPolicyMeta>) : {};
          } catch {
            return {};
          }
        };
        const allPolicies = loadPolicies();
        const meta: TokenPolicyMeta = allPolicies[tokenId]
          ? { ...allPolicies[tokenId] }
          : emptyTokenPolicyMeta();
        if (body.policy && typeof body.policy === "object") {
          const rawPol = body.policy as Record<string, unknown>;
          const nextPol: CredentialPolicy = {
            ...meta.policy,
            ...sanitizeCredentialPolicy(rawPol),
          };
          for (const flag of ["paused", "requireApproval", "bindFirstDevice", "isAutomation"] as const) {
            if (rawPol[flag] === false) delete nextPol[flag];
          }
          meta.policy = nextPol;
        }
        if (typeof body.paused === "boolean") {
          if (body.paused) {
            meta.policy = { ...meta.policy, paused: true };
            evictCellSockets(cell.id, {
              revokedTokenId: tokenId,
              code: 4001,
              reason: "Access token paused",
            });
          } else {
            const nextPol = { ...meta.policy };
            delete nextPol.paused;
            meta.policy = nextPol;
          }
        }
        const nowIso = new Date().toISOString();
        if (typeof body.approveDeviceDid === "string" && body.approveDeviceDid.trim()) {
          const did = body.approveDeviceDid.trim();
          meta.pendingDevices = meta.pendingDevices.filter((d: { deviceDid: string }) => d.deviceDid !== did);
          if (!meta.approvedDevices.includes(did)) meta.approvedDevices.push(did);
          if (!meta.seenDevices.includes(did)) meta.seenDevices.push(did);
          meta.useCount += 1;
          if (meta.policy.bindFirstDevice && !meta.boundDeviceDid) meta.boundDeviceDid = did;
        }
        if (typeof body.denyDeviceDid === "string" && body.denyDeviceDid.trim()) {
          const did = body.denyDeviceDid.trim();
          meta.pendingDevices = meta.pendingDevices.filter((d: { deviceDid: string }) => d.deviceDid !== did);
          meta.approvedDevices = meta.approvedDevices.filter((d: string) => d !== did);
          evictCellSockets(cell.id, {
            deviceId: did,
            code: 4001,
            reason: "Device denied",
          });
        }
        allPolicies[tokenId] = meta;
        cell.store.setMeta("token_policies_json", JSON.stringify(allPolicies));
        cell.store.appendAccessLog?.({
          ts: nowIso,
          kind: "token_updated",
          authKind: "token",
          credId: tokenId,
          claimedAlias: auth.principalAlias ?? "@admin",
          verifiedDid: null,
          deviceVerified: false,
          clientKind: "browser",
          platformLabel: null,
          colo: null,
          outcome: "ok",
          detail:
            typeof body.approveDeviceDid === "string" && body.approveDeviceDid.trim()
              ? "device_approved"
              : typeof body.denyDeviceDid === "string" && body.denyDeviceDid.trim()
                ? "device_denied"
                : body.paused === true
                  ? "paused"
                  : "updated",
          tier: "trusted",
        });
        const decorated = cell.tokens.map((t) => {
          const m = allPolicies[t.id] ?? emptyTokenPolicyMeta();
          return {
            ...toPublicAccessToken(t),
            policy: m.policy,
            useCount: m.useCount,
            boundDeviceDid: m.boundDeviceDid,
            distinctDeviceCount: m.seenDevices.length,
            approvedDevices: m.approvedDevices,
            pendingDevices: m.pendingDevices,
            lastUsedAt: m.lastUsedAt,
            lastColo: m.lastColo,
          };
        });
        const targetDecorated = decorated.find((t) => t.id === tokenId);
        const pendingApprovalsCount = Object.values(allPolicies).reduce(
          (sum, m) => sum + m.pendingDevices.length,
          0,
        );
        const accessAlerts = summarizeAccessAlerts({
          entries: cell.store.listAccessLog?.(200) ?? [],
          liveSessions: Array.from(cell.presence.values()) as Array<{ tier?: "trusted" | "automation" | "pending" | "unknown"; pendingApproval?: boolean }>,
          pendingApprovalsCount,
        });
        return jsonResponse({ ok: true, token: targetDecorated, tokens: decorated, accessAlerts });
      });
    }

    const appBlobMatch = /^\/api\/cells\/([^/]+)\/apps\/([^/]+)\/blobs(?:\/([^/]+))?$/.exec(pathname);
    if (appBlobMatch) {
      const cellId = normalizeCellId(decodeURIComponent(appBlobMatch[1]));
      if (!cellId) return jsonResponse({ error: "Invalid cellId." }, 400);
      if (!cellExistsOnHost(cellId)) return jsonResponse({ ok: false, error: "Space not found." }, 404);
      const cell = getCell(cellId);
      const appId = sanitizeStorageSegment(decodeURIComponent(appBlobMatch[2]));
      const rawBlobKey = appBlobMatch[3] ? decodeURIComponent(appBlobMatch[3]) : "";
      const blobKey = rawBlobKey ? sanitizeStorageSegment(rawBlobKey) : "";
      if (!appId || (rawBlobKey && !blobKey)) {
        return jsonResponse({ ok: false, error: "Invalid appId or blobKey segment." }, 400);
      }
      if (!cell.engine.getInstalledAppIds().includes(appId)) {
        return jsonResponse({ ok: false, error: `App "${appId}" is not installed in this space.` }, 404);
      }
      if (!blobKey && request.method === "DELETE") {
        const auth = await authorizeCell(cell, "admin", request.headers, url);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
        if (!lensCoversAppStorage(auth.lens, appId)) return jsonResponse(APP_STORAGE_OUTSIDE_LENS, 403);
        const res = cell.store.clearAppBlobs?.(appId) ?? { blobsDeleted: 0 };
        return jsonResponse({ ok: true, cellId: cell.id, ...res });
      }
      if (blobKey && request.method === "POST") {
        const auth = await authorizeCell(cell, "write", request.headers, url);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
        if (!lensCoversAppStorage(auth.lens, appId)) return jsonResponse(APP_STORAGE_OUTSIDE_LENS, 403);
        if (!cell.store.saveAppBlob) {
          return jsonResponse({ ok: false, error: "Blob storage not supported on this store." }, 501);
        }
        const contentLen = Number(request.headers.get("Content-Length") ?? "0");
        if (contentLen > APP_STORAGE_LIMITS.MAX_BLOB_BYTES) {
          return jsonResponse({ ok: false, error: "Blob exceeds 4 MB limit." }, 413);
        }
        const buf = await request.arrayBuffer();
        if (buf.byteLength > APP_STORAGE_LIMITS.MAX_BLOB_BYTES) {
          return jsonResponse({ ok: false, error: "Blob exceeds 4 MB limit." }, 413);
        }
        if (buf.byteLength === 0) {
          return jsonResponse({ ok: false, error: "Empty binary payload." }, 400);
        }
        let parsedMeta: Record<string, unknown> = {};
        const metaHdr = request.headers.get("X-Blob-Meta");
        if (metaHdr) {
          try {
            parsedMeta = sanitizeMetaObject(JSON.parse(metaHdr));
          } catch {
            parsedMeta = {};
          }
        }
        const mime = sanitizeSafeBlobMime(
          request.headers.get("X-Blob-Mime") || request.headers.get("Content-Type") || "application/octet-stream",
        );
        const saved = cell.store.saveAppBlob(appId, blobKey, new Uint8Array(buf), { mime, meta: parsedMeta });
        return jsonResponse({ ok: true, cellId: cell.id, blob: saved }, 201);
      }
      if (blobKey && request.method === "GET") {
        const auth = await authorizeCell(cell, "read", request.headers, url);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
        if (!lensCoversAppStorage(auth.lens, appId)) return jsonResponse(APP_STORAGE_OUTSIDE_LENS, 403);
        const blob = cell.store.getAppBlob?.(appId, blobKey) ?? null;
        if (!blob) return jsonResponse({ ok: false, error: "Blob not found." }, 404);
        const total = blob.bytes.byteLength;
        const rangeHeader = request.headers.get("Range");
        const baseHeaders: Record<string, string> = {
          "Content-Type": blob.mime || "application/octet-stream",
          "Accept-Ranges": "bytes",
          "Cache-Control": "private, max-age=3600",
          "X-Content-Type-Options": "nosniff",
          "Content-Security-Policy": "sandbox",
          ...CORS_HEADERS,
        };
        if (rangeHeader) {
          const parsedRange = parseHttpByteRange(rangeHeader, total);
          if (parsedRange) {
            const slice = blob.bytes.subarray(parsedRange.start, parsedRange.end + 1);
            return new Response(new Uint8Array(slice), {
              status: 206,
              headers: {
                ...baseHeaders,
                "Content-Range": `bytes ${parsedRange.start}-${parsedRange.end}/${total}`,
                "Content-Length": String(slice.byteLength),
              },
            });
          }
        }
        return new Response(new Uint8Array(blob.bytes), {
          status: 200,
          headers: { ...baseHeaders, "Content-Length": String(total) },
        });
      }
      if (blobKey && request.method === "DELETE") {
        const auth = await authorizeCell(cell, "admin", request.headers, url);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
        if (!lensCoversAppStorage(auth.lens, appId)) return jsonResponse(APP_STORAGE_OUTSIDE_LENS, 403);
        const deleted = cell.store.deleteAppBlob?.(appId, blobKey) ?? false;
        if (!deleted) return jsonResponse({ ok: false, error: "Blob not found." }, 404);
        return jsonResponse({ ok: true, cellId: cell.id, blobKey, deleted: true });
      }
      return jsonResponse({ error: "Method not allowed." }, 405);
    }

    const appStreamMatch = /^\/api\/cells\/([^/]+)\/apps\/([^/]+)\/streams\/([^/]+)(?:\/([^/]+))?$/.exec(pathname);
    if (appStreamMatch) {
      const cellId = normalizeCellId(decodeURIComponent(appStreamMatch[1]));
      if (!cellId) return jsonResponse({ error: "Invalid cellId." }, 400);
      if (!cellExistsOnHost(cellId)) return jsonResponse({ ok: false, error: "Space not found." }, 404);
      const cell = getCell(cellId);
      const appId = sanitizeStorageSegment(decodeURIComponent(appStreamMatch[2]));
      const namespace = sanitizeStorageSegment(decodeURIComponent(appStreamMatch[3]));
      const rawKey = appStreamMatch[4] ? decodeURIComponent(appStreamMatch[4]) : "";
      const streamKey = rawKey && rawKey !== "_items" ? sanitizeStorageSegment(rawKey) : rawKey;
      if (!appId || !namespace || (rawKey && rawKey !== "_items" && !streamKey)) {
        return jsonResponse({ ok: false, error: "Invalid app storage segment." }, 400);
      }
      if (!cell.engine.getInstalledAppIds().includes(appId)) {
        return jsonResponse({ ok: false, error: `App "${appId}" is not installed in this space.` }, 404);
      }
      if (!streamKey && request.method === "GET") {
        const auth = await authorizeCell(cell, "read", request.headers, url);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
        if (!lensCoversAppStorage(auth.lens, appId)) return jsonResponse(APP_STORAGE_OUTSIDE_LENS, 403);
        const limit = Number(url.searchParams.get("limit") ?? "80");
        const streams = cell.store.listAppStreams?.(appId, namespace, Number.isFinite(limit) ? limit : 80) ?? [];
        return jsonResponse({ ok: true, cellId: cell.id, appId, namespace, streams });
      }
      if (!streamKey && request.method === "DELETE") {
        const auth = await authorizeCell(cell, "admin", request.headers, url);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
        if (!lensCoversAppStorage(auth.lens, appId)) return jsonResponse(APP_STORAGE_OUTSIDE_LENS, 403);
        const res = cell.store.clearAppNamespace?.(appId, namespace) ?? { streamsDeleted: 0 };
        return jsonResponse({ ok: true, cellId: cell.id, ...res });
      }
      if (streamKey === "_items" && request.method === "GET") {
        const auth = await authorizeCell(cell, "read", request.headers, url);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
        if (!lensCoversAppStorage(auth.lens, appId)) return jsonResponse(APP_STORAGE_OUTSIDE_LENS, 403);
        const kind = url.searchParams.get("kind") || undefined;
        const limit = Number(url.searchParams.get("limit") ?? "2000");
        const items =
          cell.store.listAppStreamItems?.(appId, namespace, {
            kind,
            limit: Number.isFinite(limit) ? limit : 2000,
          }) ?? [];
        return jsonResponse({ ok: true, cellId: cell.id, appId, namespace, items });
      }
      if (streamKey && request.method === "POST") {
        const auth = await authorizeCell(cell, "write", request.headers, url);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
        if (!lensCoversAppStorage(auth.lens, appId)) return jsonResponse(APP_STORAGE_OUTSIDE_LENS, 403);
        if (!cell.store.appendAppStream) {
          return jsonResponse({ ok: false, error: "Stream storage not supported on this store." }, 501);
        }
        let input: Record<string, unknown>;
        try {
          input = await readJsonBody(request);
        } catch (err) {
          return jsonResponse(
            { ok: false, error: err instanceof Error ? err.message : "Invalid body." },
            err instanceof RequestBodyError ? err.status : 400,
          );
        }
        const safeKey = sanitizeStorageSegment(streamKey);
        if (!safeKey) return jsonResponse({ ok: false, error: "Invalid streamKey segment." }, 400);
        const res = cell.store.appendAppStream({
          appId,
          namespace,
          streamKey: safeKey,
          metaPatch:
            input.metaPatch && typeof input.metaPatch === "object"
              ? (input.metaPatch as Record<string, unknown>)
              : undefined,
          items: Array.isArray(input.items)
            ? (input.items as Array<{ kind?: string; payload: unknown }>)
            : undefined,
          maxStreams: typeof input.maxStreams === "number" ? input.maxStreams : undefined,
        });
        return jsonResponse({ ok: true, cellId: cell.id, ...res }, 201);
      }
      if (streamKey && request.method === "GET") {
        const auth = await authorizeCell(cell, "read", request.headers, url);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
        if (!lensCoversAppStorage(auth.lens, appId)) return jsonResponse(APP_STORAGE_OUTSIDE_LENS, 403);
        const kind = url.searchParams.get("kind") || undefined;
        const found = cell.store.getAppStream?.(appId, namespace, streamKey, kind) ?? null;
        if (!found) return jsonResponse({ ok: false, error: "Stream not found." }, 404);
        return jsonResponse({ ok: true, cellId: cell.id, ...found });
      }
      if (streamKey && request.method === "DELETE") {
        const auth = await authorizeCell(cell, "admin", request.headers, url);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
        if (!lensCoversAppStorage(auth.lens, appId)) return jsonResponse(APP_STORAGE_OUTSIDE_LENS, 403);
        const deleted = cell.store.deleteAppStream?.(appId, namespace, streamKey) ?? false;
        if (!deleted) return jsonResponse({ ok: false, error: "Stream not found." }, 404);
        return jsonResponse({ ok: true, cellId: cell.id, streamKey, deleted: true });
      }
      return jsonResponse({ error: "Method not allowed." }, 405);
    }

    const envSendMatch = /^\/api\/cells\/([^/]+)\/envelopes\/send$/.exec(pathname);
    if (envSendMatch && request.method === "POST") {
      const cellId = normalizeCellId(decodeURIComponent(envSendMatch[1]));
      if (!cellId) return jsonResponse({ error: "Invalid cellId." }, 400);
      if (!cellExistsOnHost(cellId)) return jsonResponse({ ok: false, error: "Space not found." }, 404);
      const cell = getCell(cellId);
      const auth = await authorizeCell(cell, "write", request.headers, url);
      if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
      let input: Record<string, unknown>;
      try {
        input = await readJsonBody(request);
      } catch (err) {
        return jsonResponse(
          { ok: false, error: err instanceof Error ? err.message : "Invalid body." },
          err instanceof RequestBodyError ? err.status : 400,
        );
      }
      const parsedUri = typeof input.toCell === "string" ? parseCellUri(input.toCell) : null;
      const rawTargetOrigin =
        typeof input.targetOrigin === "string" && input.targetOrigin.trim()
          ? input.targetOrigin.trim()
          : parsedUri?.origin
            ? parsedUri.origin.startsWith("http://") || parsedUri.origin.startsWith("https://")
              ? parsedUri.origin
              : `https://${parsedUri.origin}`
            : undefined;
      let validatedTargetOrigin: string | undefined;
      if (rawTargetOrigin) {
        const originCheck = validateFederationOrigin(rawTargetOrigin, {
          allowLocalhost: federationConfig.allowLocalhost,
          allowlist: federationConfig.allowlist,
        });
        if (!originCheck.ok) {
          return jsonResponse({ ok: false, error: originCheck.error }, 400);
        }
        validatedTargetOrigin = originCheck.origin;
      }

      const rawProj = cell.engine.computeProjection();
      let wire = input.wire as StoredEnvelope | undefined;
      if (!wire) {
        const toCell = normalizeCellId(parsedUri?.cellId ?? String(input.toCell ?? ""));
        if (!toCell || toCell === cell.id) {
          return jsonResponse({ ok: false, error: "Valid target toCell different from source is required." }, 400);
        }
        const srcEntity = typeof input.sourceEntityId === "string" ? input.sourceEntityId : undefined;
        const srcRecord = typeof input.sourceRecordId === "string" ? input.sourceRecordId : undefined;
        const recData = srcEntity && srcRecord ? rawProj.entities[srcEntity]?.[srcRecord]?.data : undefined;
        const fromAlias = typeof input.fromAlias === "string" ? input.fromAlias : auth.principalAlias ?? "@member";
        const spec = buildCrossSpacePayloadSpec(
          {
            fromCell: cell.id,
            fromAlias,
            senderPubKey: typeof input.senderPubKey === "string" ? input.senderPubKey : undefined,
            kind: typeof input.kind === "string" ? (input.kind as EnvelopeKind) : "message",
            message: typeof input.message === "string" ? input.message : undefined,
            sourceEntityId: srcEntity,
            sourceRecordId: srcRecord,
            recordData: recData,
          },
          APP_REGISTRY.getEnvelopeTranslators(),
        );
        wire = (await createSignedEnvelope({
          fromCell: cell.id,
          toCell,
          fromAlias,
          fromActorId: typeof input.fromActorId === "string" ? input.fromActorId : `cell:${cell.id}`,
          toAlias: typeof input.toAlias === "string" ? input.toAlias : undefined,
          kind: spec.kind,
          summary: spec.summary,
          suggestedIntentId: spec.suggestedIntentId,
          suggestedPayload: spec.suggestedPayload,
          ...(srcEntity ? { sourceEntityId: srcEntity } : {}),
          ...(srcRecord ? { sourceRecordId: srcRecord } : {}),
          senderPubKey: typeof input.senderPubKey === "string" ? input.senderPubKey : undefined,
        })) as StoredEnvelope;
      }
      if (wire.fromCell !== cell.id) {
        return jsonResponse(
          { ok: false, error: `Envelope fromCell "${wire.fromCell}" does not match "${cell.id}".` },
          400,
        );
      }
      if (auth.lens) {
        const lensCheck = checkEnvelopeAgainstLens({
          direction: "send",
          localCellId: cell.id,
          remoteCellId: wire.toCell,
          sourceEntityId: wire.sourceEntityId,
          sourceRecordId: wire.sourceRecordId,
          fullSchema: cell.engine.schema,
          fullProjection: rawProj,
          lens: auth.lens,
        });
        if (!lensCheck.ok) {
          return jsonResponse({ ok: false, error: lensCheck.message ?? "Envelope blocked by lens." }, 403);
        }
      }
      const check = await verifyEnvelopeIntegrity(wire);
      if (!check.valid) return jsonResponse({ ok: false, error: check.reason ?? "Invalid envelope." }, 400);
      const targetId = normalizeCellId(wire.toCell);
      if (!targetId || (!validatedTargetOrigin && targetId === cell.id)) {
        return jsonResponse({ ok: false, error: "Invalid destination cell." }, 400);
      }

      const outbound: StoredEnvelope = {
        ...wire,
        direction: "outbound",
        status: "pending",
        verifiedSignature: check.verifiedSignature,
        acceptedEventId: null,
        resolvedAt: null,
      };
      if (validatedTargetOrigin) {
        let queuedJob!: ReturnType<typeof enqueueOutboundFederationJob>["job"];
        await runSerializedWrite(cell, async () => {
          cell.envelopes.push(outbound);
          persistCellSecurity(cell);
          broadcastCellSync(cell);
          const existing = loadFederationOutbox(cell.store);
          const enqueued = enqueueOutboundFederationJob(existing, {
            targetOrigin: validatedTargetOrigin,
            wire,
          });
          queuedJob = enqueued.job;
          saveFederationOutbox(cell.store, enqueued.jobs);
        });
        const attempted = await deliverEnvelopeCrossHost(queuedJob, federationConfig);
        await runSerializedWrite(cell, async () => {
          const latest = loadFederationOutbox(cell.store);
          saveFederationOutbox(cell.store, mergeFederationOutboxJobs(latest, [attempted]));
        });
        const status =
          attempted.status === "delivered" ? 201 : attempted.status === "pending" ? 202 : 502;
        return jsonResponse(
          {
            ok: attempted.status !== "dead-letter",
            envelope: outbound,
            envelopes: cell.envelopes,
            federation: {
              ok: attempted.status !== "dead-letter",
              deliveryStatus: attempted.status,
              job: attempted,
              ...(attempted.receipt ? { receipt: attempted.receipt } : {}),
              ...(attempted.lastError ? { error: attempted.lastError } : {}),
            },
          },
          status,
        );
      }

      const targetCell = getCell(targetId);
      const pendingInbound = targetCell.envelopes.filter(
        (e) => e.direction === "inbound" && e.status === "pending",
      );
      if (pendingInbound.length >= MAX_PENDING_INBOUND_ENVELOPES) {
        return jsonResponse({ ok: false, error: "Target inbound envelope queue is full." }, 429);
      }
      if (!check.verifiedSignature) {
        const pendingUnsigned = pendingInbound.filter((e) => !e.verifiedSignature).length;
        if (pendingUnsigned >= MAX_PENDING_UNSIGNED_INBOUND_ENVELOPES) {
          return jsonResponse({ ok: false, error: "Target unsigned inbound envelope queue is full." }, 429);
        }
      }
      const inbound: StoredEnvelope = {
        ...wire,
        direction: "inbound",
        status: "pending",
        verifiedSignature: check.verifiedSignature,
        acceptedEventId: null,
        resolvedAt: null,
      };
      await runSerializedWrite(cell, async () => {
        cell.envelopes.push(outbound);
        persistCellSecurity(cell);
        broadcastCellSync(cell);
      });
      await runSerializedWrite(targetCell, async () => {
        targetCell.envelopes.push(inbound);
        persistCellSecurity(targetCell);
        broadcastCellSync(targetCell);
      });
      return jsonResponse({ ok: true, envelope: outbound, envelopes: cell.envelopes }, 201);
    }

    const fedMatch = /^\/api\/cells\/([^/]+)\/federation\/(outbox|drain)$/.exec(pathname);
    if (fedMatch) {
      const cellId = normalizeCellId(decodeURIComponent(fedMatch[1]));
      if (!cellId) return jsonResponse({ error: "Invalid cellId." }, 400);
      if (!cellExistsOnHost(cellId)) return jsonResponse({ ok: false, error: "Space not found." }, 404);
      const cell = getCell(cellId);
      const auth = await authorizeCell(cell, "admin", request.headers, url);
      if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 403);
      if (fedMatch[2] === "outbox" && request.method === "GET") {
        return jsonResponse({ ok: true, jobs: loadFederationOutbox(cell.store) });
      }
      if (fedMatch[2] === "drain" && request.method === "POST") {
        const existing = loadFederationOutbox(cell.store);
        const drained = await drainFederationOutbox(existing, federationConfig);
        let merged = drained.updatedQueue;
        await runSerializedWrite(cell, async () => {
          const latest = loadFederationOutbox(cell.store);
          merged = mergeFederationOutboxJobs(latest, drained.updatedQueue);
          saveFederationOutbox(cell.store, merged);
        });
        return jsonResponse({
          ok: true,
          delivered: drained.delivered,
          retried: drained.retried,
          deadLettered: drained.deadLettered,
          nextDueAt: drained.nextDueAt,
          jobs: merged,
        });
      }
      return jsonResponse({ error: "Method not allowed." }, 405);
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
        evictCellSockets(cell.id, { all: true, code: 1000, reason: "Workspace deleted" });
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
        evictCellSockets(cell.id, {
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
      const body = (await request.json().catch(() => ({}))) as {
        action?: string;
        status?: string;
        actor?: { id?: string; alias?: string };
      };
      return runSerializedWrite(cell, async () => {
        const envItem = cell.envelopes.find((e) => e.id === envId);
        if (!envItem) return jsonResponse({ ok: false, error: "Envelope not found." }, 404);
        if (envItem.direction !== "inbound") {
          return jsonResponse({ ok: false, error: "Only inbound envelopes can be resolved." }, 400);
        }
        if (envItem.status !== "pending") {
          return jsonResponse({ ok: false, error: `Envelope is already ${envItem.status}.` }, 409);
        }
        if (auth.lens) {
          const envCheck = checkEnvelopeAgainstLens({
            direction: "resolve",
            localCellId: cell.id,
            remoteCellId: envItem.fromCell,
            sourceEntityId: envItem.sourceEntityId,
            sourceRecordId: envItem.sourceRecordId,
            suggestedIntentId: envItem.suggestedIntentId,
            suggestedPayload: envItem.suggestedPayload,
            fullSchema: cell.engine.schema,
            fullProjection: cell.engine.computeProjection(),
            lens: auth.lens,
          });
          if (!envCheck.ok) {
            return jsonResponse({ ok: false, error: envCheck.message }, 403);
          }
        }
        const resolvedAt = new Date().toISOString();
        const isReject = body.action === "reject" || body.status === "rejected";
        if (isReject) {
          envItem.status = "rejected";
          envItem.resolvedAt = resolvedAt;
          persistCellSecurity(cell);
          broadcastCellSync(cell);
          const state = await buildState(cell, auth);
          return jsonResponse({ ok: true, envelope: envItem, state });
        }
        const isAdmin =
          cell.accessMode === "open" || Boolean(auth.authenticated && auth.scopes?.includes("admin"));
        const safeAlias =
          auth.authenticated && auth.principalAlias
            ? auth.principalAlias
            : sanitizeAlias(body.actor?.alias ?? `@${cell.id}`);
        try {
          const matRes = await materializeAcceptedEnvelope({
            cellId: cell.id,
            envelope: envItem,
            actor: {
              id: body.actor?.id?.trim() || `peer:${crypto.randomUUID()}`,
              alias: safeAlias,
              role: isAdmin ? "owner" : "member",
            },
            engine: cell.engine,
            registry: APP_REGISTRY,
            isAdmin,
            allowedIntents: auth.allowedIntents,
            lens: auth.lens,
          });
          if (!matRes.ok) {
            return jsonResponse({ ok: false, error: matRes.error }, matRes.status);
          }
          envItem.status = "accepted";
          envItem.acceptedEventId = matRes.acceptedEventId;
          envItem.resolvedAt = resolvedAt;
          persistCellSecurity(cell);
          broadcastCellSync(cell);
          const state = await buildState(cell, auth);
          return jsonResponse({ ok: true, envelope: envItem, state });
        } catch (err) {
          return jsonResponse(
            {
              ok: false,
              error: err instanceof Error ? err.message : "Failed to materialize accepted envelope.",
            },
            400,
          );
        }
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
        evictCellSockets(cell.id, {
          revokedGrantJti: jti,
          code: 4001,
          reason: "Grant revoked",
        });
        return jsonResponse({ ok: true, jti, revokedGrants: cell.revokedGrants });
      });
    }

    // Cell REST API: /api/cells/:cellId/:action
    const cellMatch =
      /^\/api\/cells\/([^/]+)\/(state|intents|dry-run|events\/stream|events|export|import|archive|auth|tokens|access|access-log|sessions|grants|envelopes|e2ee\/epochs|mcp|replay|seed|demo-suite|family-suite|pack)$/.exec(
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

      if (action === "access-log" && request.method === "GET") {
        const auth = await authorizeCell(cell, "admin", request.headers, url);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
        const rawLimit = Number(url.searchParams.get("limit") ?? "200");
        const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(500, Math.floor(rawLimit))) : 200;
        const entries = cell.store.listAccessLog?.(limit) ?? [];
        let allPolicies: Record<string, TokenPolicyMeta> = {};
        try {
          const raw = cell.store.getMeta("token_policies_json");
          allPolicies = raw ? (JSON.parse(raw) as Record<string, TokenPolicyMeta>) : {};
        } catch {
          allPolicies = {};
        }
        const pendingApprovalsCount = Object.values(allPolicies).reduce(
          (sum, m) => sum + (m.pendingDevices?.length ?? 0),
          0,
        );
        const summary = summarizeAccessAlerts({
          entries,
          liveSessions: Array.from(cell.presence.values()) as Array<{ tier?: "trusted" | "automation" | "pending" | "unknown"; pendingApproval?: boolean }>,
          pendingApprovalsCount,
        });
        const tokens = cell.tokens.map((t) => {
          const m = allPolicies[t.id] ?? emptyTokenPolicyMeta();
          return {
            ...toPublicAccessToken(t),
            policy: m.policy,
            useCount: m.useCount,
            boundDeviceDid: m.boundDeviceDid,
            distinctDeviceCount: m.seenDevices.length,
            approvedDevices: m.approvedDevices,
            pendingDevices: m.pendingDevices,
            lastUsedAt: m.lastUsedAt,
            lastColo: m.lastColo,
          };
        });
        return jsonResponse({ ok: true, accessMode: cell.accessMode, entries, summary, tokens });
      }

      if (action === "sessions" && request.method === "GET") {
        const auth = await authorizeCell(cell, "admin", request.headers, url);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
        return jsonResponse({ ok: true, presence: getCellPresenceList(cell) });
      }

      if (action === "sessions" && request.method === "POST") {
        const auth = await authorizeCell(cell, "write", request.headers, url);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
        let body: Record<string, unknown>;
        try {
          body = await readJsonBody(request);
        } catch (err) {
          return jsonResponse(
            { ok: false, error: err instanceof Error ? err.message : "Invalid body." },
            err instanceof RequestBodyError ? err.status : 400,
          );
        }
        const sessionId = typeof body.sessionId === "string" ? body.sessionId.trim() : "";
        const deviceId = typeof body.deviceId === "string" ? body.deviceId.trim() : "";
        if (!sessionId && (!deviceId || !/^[A-Za-z0-9:._-]{4,96}$/.test(deviceId))) {
          return jsonResponse({ ok: false, error: "Provide sessionId or deviceId to disconnect." }, 400);
        }
        const isAdmin = auth.scopes.includes("admin");
        const callerDeviceId = typeof body.callerDeviceId === "string" ? body.callerDeviceId.trim() : "";
        let disconnected = 0;
        for (const entry of getCellPresenceList(cell)) {
          const sid = String(entry.sessionId ?? "");
          const entryDevice = String(entry.deviceId ?? "");
          const entryAlias = String(entry.alias ?? "");
          const matches = (sessionId && sid === sessionId) || (deviceId && entryDevice === deviceId);
          if (!matches) continue;
          const allowed =
            isAdmin ||
            (Boolean(auth.principalAlias) && entryAlias === auth.principalAlias) ||
            (cell.accessMode !== "token-required" && Boolean(callerDeviceId && callerDeviceId === entryDevice));
          if (!allowed) {
            return jsonResponse(
              { ok: false, error: "Admin scope required to disconnect another peer's session." },
              403,
            );
          }
          cell.presence.delete(sid);
          disconnected += 1;
        }
        if (sessionId) {
          evictCellSockets(cell.id, {
            sessionId,
            code: 4001,
            reason: "Session disconnected via Device Manager",
          });
        }
        if (deviceId) {
          evictCellSockets(cell.id, {
            deviceId,
            code: 4001,
            reason: "Session disconnected via Device Manager",
          });
        }
        if (disconnected > 0) {
          broadcastPresence(createStandaloneWsDeps(cell));
        }
        return jsonResponse({
          ok: true,
          disconnected,
          presence: getCellPresenceList(cell),
        });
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
          evictCellSockets(cell.id, {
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
            evictCellSockets(cell.id, {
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
        return jsonResponse(
          buildCellEventsPage({
            cellId: cell.id,
            engine,
            store: cell.store,
            opts: { afterSeq, beforeSeq, limit },
            lensAuth: auth.lens
              ? { lens: auth.lens, scopes: auth.scopes, allowedIntents: auth.allowedIntents }
              : null,
          }),
        );
      }

      if (action === "events/stream" && request.method === "GET") {
        const auth = await authorizeCell(cell, "read", request.headers, url);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
        const afterSeqRaw = url.searchParams.get("afterSeq") ?? request.headers.get("Last-Event-ID");
        const afterSeq = afterSeqRaw !== null && afterSeqRaw !== "" ? Number(afterSeqRaw) : undefined;
        const limit = url.searchParams.has("limit") ? Number(url.searchParams.get("limit")) : 100;
        const format =
          url.searchParams.get("format") === "ndjson" ||
          (request.headers.get("Accept") || "").includes("application/x-ndjson")
            ? "ndjson"
            : "sse";
        const page = buildCellEventsPage({
          cellId: cell.id,
          engine,
          store: cell.store,
          opts: { afterSeq, limit },
          lensAuth: auth.lens
            ? { lens: auth.lens, scopes: auth.scopes, allowedIntents: auth.allowedIntents }
            : null,
        });
        return formatCdcStreamResponse(page, { format });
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
        const bundle = await engine.exportBundle();
        return formatCellExportResponse({
          cellId: cell.id,
          bundle: bundle as unknown as Parameters<typeof formatCellExportResponse>[0]["bundle"],
          ...(format === "jsonld" || format === "csv" || format === "parquet-schema"
            ? {
                projection: engine.computeProjection(),
                schema: engine.schema,
                entityId: url.searchParams.get("entity") ?? undefined,
                baseUrl: resolvePublicOrigin(url, request.headers, { trustProxy }).origin,
              }
            : {}),
          format,
        });
      }

      if (action === "e2ee/epochs" && request.method === "GET") {
        const auth = await authorizeCell(cell, "read", request.headers, url);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
        const state = parseRelayEpochState(cell.store.getMeta(RELAY_EPOCHS_META_KEY));
        return jsonResponse({
          ok: true,
          cellId: cell.id,
          activeEpochId: state.activeEpochId,
          epochCount: Object.keys(state.epochs).length,
          epochs: state.epochs,
          updatedAt: state.updatedAt,
        });
      }

      if (action === "e2ee/epochs" && request.method === "POST") {
        const auth = await authorizeCell(cell, "admin", request.headers, url);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status ?? 401);
        const body = (await request.json().catch(() => null)) as {
          epoch?: RelayEpochEnvelope;
          makeActive?: boolean;
        } | null;
        if (!body?.epoch?.epochId || typeof body.epoch.epochNumber !== "number" || !body.epoch.wrappedKeyBox) {
          return jsonResponse({ ok: false, error: "Valid encrypted RelayEpochEnvelope is required." }, 400);
        }
        return runSerializedWrite(cell, async () => {
          const prev = parseRelayEpochState(cell.store.getMeta(RELAY_EPOCHS_META_KEY));
          const next = upsertRelayEpoch(prev, body.epoch!, body.makeActive !== false);
          cell.store.setMeta(RELAY_EPOCHS_META_KEY, serializeRelayEpochState(next));
          return jsonResponse({
            ok: true,
            cellId: cell.id,
            activeEpochId: next.activeEpochId,
            epochCount: Object.keys(next.epochs).length,
            updatedAt: next.updatedAt,
          });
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
        return jsonResponse(
          filterDispatchResultThroughLens(result, {
            schema: engine.schema,
            projection: engine.computeProjection(),
            lens: auth.lens,
            scopes: auth.scopes,
            allowedIntents: auth.allowedIntents,
          }),
          status,
        );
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
            const draftEntity = findLiveDraftEntity(engine.schema);
            if (!res.deduplicated && draftEntity && intentId === draftEntity.updateIntentId) {
              const noteId = String(
                (body.payload as Record<string, unknown> | undefined)?.[draftEntity.idField] ?? "",
              ).trim();
              if (noteId) {
                cell.liveDrafts.delete(noteId);
                cell.recentOps.delete(noteId);
              }
            }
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
      federationConfig,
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

  const wsHub = {
    async authorize(
      rawCellId: string,
      headers: Headers,
      url: URL,
    ): Promise<
      | { ok: false; status: number; error: string; code?: string }
      | {
          ok: true;
          cellId: string;
          auth: AccessCheckResult;
          deviceId?: string;
          tabId?: string;
          platformLabel?: string;
          formFactor?: string;
          activeView: string;
          alias: string;
          color: string;
          mcpClient: boolean;
          isAutomation: boolean;
          pendingApproval: boolean;
        }
    > {
      const cellId = normalizeCellId(rawCellId);
      if (!cellId) return { ok: false, status: 400, error: "Invalid cellId" };
      const cell = getCell(cellId);
      const auth = await authorizeCell(cell, "read", headers, url);
      if (!auth.ok) {
        return { ok: false, status: auth.status ?? 401, error: auth.error || "Unauthorized" };
      }
      const deviceId = sanitizeDeviceId(url.searchParams.get("deviceId"));
      const tabId = sanitizeTabId(url.searchParams.get("tabId"));
      const platformLabel = sanitizePlatformLabel(url.searchParams.get("platform"));
      const formFactor = sanitizeFormFactor(url.searchParams.get("form"));
      const activeView = sanitizeView(url.searchParams.get("view"));
      const mcpClient = url.searchParams.get("mode") === "mcp";
      let pendingApproval = false;
      let isAutomation = mcpClient;
      if (auth.tokenId) {
        const meta = loadTokenPolicyMap(cell)[auth.tokenId] ?? emptyTokenPolicyMeta();
        if (meta.policy.isAutomation) isAutomation = true;
        const pRes = evaluateCredentialPolicy(meta, { deviceDid: deviceId, isRedeem: false });
        if (!pRes.ok) {
          if (pRes.pendingApproval) {
            pendingApproval = true;
          } else {
            return {
              ok: false,
              status: pRes.status ?? 403,
              error: pRes.error ?? "Access policy denied.",
              code: pRes.code,
            };
          }
        }
      }
      const alias = sanitizeAlias(
        auth.authenticated && auth.principalAlias
          ? auth.principalAlias
          : url.searchParams.get("alias") ?? auth.principalAlias ?? "@guest",
      );
      const color = sanitizeColor(url.searchParams.get("color"));
      return {
        ok: true,
        cellId: cell.id,
        auth,
        ...(deviceId ? { deviceId } : {}),
        ...(tabId ? { tabId } : {}),
        ...(platformLabel ? { platformLabel } : {}),
        ...(formFactor ? { formFactor } : {}),
        activeView,
        alias,
        color,
        mcpClient,
        isAutomation,
        pendingApproval,
      };
    },
    async open(
      ticket: {
        cellId: string;
        auth: AccessCheckResult;
        deviceId?: string;
        tabId?: string;
        platformLabel?: string;
        formFactor?: string;
        activeView: string;
        alias: string;
        color: string;
        mcpClient: boolean;
        isAutomation: boolean;
        pendingApproval: boolean;
      },
      sink: StandaloneWsSink,
      sessionId?: string,
    ): Promise<WsSessionRecord> {
      const cell = getLoadedCell(ticket.cellId) ?? getCell(ticket.cellId);
      const session = createInitialWsSession(cell.id, {
        ...(sessionId ? { sessionId } : {}),
        alias: ticket.alias,
        color: ticket.color,
        activeView: ticket.activeView,
        deviceId: ticket.deviceId,
        tabId: ticket.tabId,
        platformLabel: ticket.platformLabel,
        formFactor: ticket.formFactor,
        authenticated: Boolean(ticket.auth.authenticated),
        tokenId: ticket.auth.tokenId,
        grantJti: ticket.auth.grantJti,
        grantChainJtis: ticket.auth.grantChainJtis,
        grantedScopes: ticket.auth.scopes,
        allowedIntents: ticket.auth.allowedIntents,
        lens: ticket.auth.lens,
        mcpClient: ticket.mcpClient,
        isAutomation: ticket.isAutomation,
        pendingApproval: ticket.pendingApproval,
      });
      const deps = createStandaloneWsDeps(cell);
      evictSameTabGhostSockets(
        deps.transport,
        session.sessionId,
        ticket.deviceId,
        ticket.tabId,
        ticket.activeView === "mounted",
      );
      cell.wsSinks.set(session.sessionId, sink);
      deps.transport.saveSession(session);
      await sendWsOpenFrames(deps, session);
      return session;
    },
    async message(rawCellId: string, sessionId: string, rawMessage: ArrayBuffer | string): Promise<void> {
      // Never call getCell() here so late frames cannot resurrect deleted cells
      const cell = getLoadedCell(rawCellId);
      if (!cell) return;
      await handleWsMessage(createStandaloneWsDeps(cell), sessionId, rawMessage);
    },
    close(rawCellId: string, sessionId: string): void {
      // Never call getCell() on close so closed sockets cannot resurrect deleted cells
      const cell = getLoadedCell(rawCellId);
      if (!cell) return;
      cell.wsSessions.delete(sessionId);
      cell.wsSinks.delete(sessionId);
      cell.presence.delete(sessionId);
      handleWsClose(createStandaloneWsDeps(cell));
    },
    evict(rawCellId: string, rule: SocketEvictionRule): void {
      evictCellSockets(rawCellId, rule);
    },
  };

  const allowedOriginsRaw =
    opts.allowedOrigins ??
    ((globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env
      ?.ALLOWED_ORIGINS ??
      null);

  return {
    getCell,
    getLoadedCell,
    authorizeCell,
    buildState,
    async handleRequest(request: Request): Promise<Response> {
      const response = await handleRequest(request);
      if (!allowedOriginsRaw || !allowedOriginsRaw.trim()) return response;
      if (!response.headers.has("Access-Control-Allow-Origin")) return response;
      const headers = new Headers(response.headers);
      headers.delete("Access-Control-Allow-Origin");
      const resolved = resolveCorsHeaders(
        request.headers.get("Origin"),
        allowedOriginsRaw,
        CORS_HEADERS,
      );
      for (const [k, v] of Object.entries(resolved)) {
        headers.set(k, v);
      }
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
      });
    },
    ws: wsHub,
    closeAll() {
      for (const cell of cells.values()) {
        for (const sink of cell.wsSinks.values()) {
          try {
            sink.close(1001, "Server shutting down");
          } catch {
            // ignore
          }
        }
        cell.wsSinks.clear();
        cell.wsSessions.clear();
        cell.store.close?.();
      }
      cells.clear();
    },
  };
}

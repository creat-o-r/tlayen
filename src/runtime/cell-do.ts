/**
 * Layer 6: Sovereign Cell Durable Object (SQLite + Hibernatable WebSockets)
 * Core uses opaque IDs and short `@alias` handles only — external overlays belong strictly in edge apps.
 */

import { DurableObject } from "cloudflare:workers";
import {
  APP_PACKS,
  APP_REGISTRY,
  createCellEngine,
  installAppPack,
  installDemoSuite,
  installFamilySuite,
  seedInstalledApps,
  type AppPackDef,
} from "../apps";
import {
  evaluateAccess,
  extractBearerToken,
  extractCapabilityGrantJti,
  generateRawAccessToken,
  hasRequiredScope,
  hashAccessToken,
  requiredScopeForIntent,
  toPublicAccessToken,
  type AccessCheckResult,
  type AccessScope,
  type CellAccessMode,
  type PublicAccessToken,
} from "../kernel/access";
import {
  applyTextPatch,
  transformPatch,
  type LiveDraftRecord,
  type TextPatchOp,
} from "../kernel/collab-text";
import {
  CausalConflictError,
  IntentValidationError,
  type CellExportBundle,
  type ChainVerificationResult,
  type DispatchIntentRequest,
} from "../kernel/engine";
import {
  buildCrossSpacePayloadSpec,
  createSignedEnvelope,
  normalizeTargetCellSlug,
  verifyEnvelopeIntegrity,
  type EnvelopeKind,
  type SignedEnvelopeWire,
  type StoredEnvelope,
} from "../kernel/envelope";
import { normalizeHandle, type Principal } from "../kernel/identity";
import type { CellProjection, CompiledCellSchema, InstalledAppPin } from "../kernel/ir";
import {
  checkEnvelopeAgainstLens,
  checkIntentAgainstLens,
  filterEnvelopesThroughLens,
  filterEventsThroughLens,
  hasDataRestrictionOnLens,
  matchesCellScopePattern,
  matchesScopePattern,
  mergeFederatedCellViews,
  narrowScopeLens,
  projectCellThroughLens,
  type ScopeLensSpec,
} from "../kernel/lens";
import {
  buildMcpResourceUpdatedNotification,
  buildMcpResourcesChangedNotification,
  buildMcpToolsChangedNotification,
  handleCellMcpJsonRpc,
  type McpJsonRpcRequest,
} from "../kernel/mcp";
import {
  scrubAndHealArchive,
  sealAndReplicateSegments,
  type ArchiveSink,
} from "../kernel/archive";
import type { AppCatalogEntry } from "../kernel/registry";
import type { EventCausality, StoredEvent } from "../kernel/storage";
import { R2ArchiveSink } from "./archive-sinks/r2-sink";
import { S3ArchiveSink, type S3ArchiveSinkConfig } from "./archive-sinks/s3-sink";
import { getCellAuthStatus, handleCellAuthOperation } from "./auth-routes";
import { SqliteFactLogStore } from "./sqlite-store";
import {
  classifyAccessTier,
  evaluateCredentialPolicy,
  generateWsChallengeNonce,
  isHighSignalAnomaly,
  resolveCredentialPreset,
  sanitizeCredentialPolicy,
  summarizeAccessAlerts,
  verifyWsDeviceProof,
  type AccessAuthKind,
  type AccessLogEntry,
  type AccessLogKind,
  type AccessOutcome,
  type CredentialPolicy,
  type PendingDeviceRequest,
  type TrustTier,
} from "./access-policy";
import {
  APP_STORAGE_LIMITS,
  sanitizeMetaObject,
  sanitizeSafeBlobMime,
  sanitizeStorageSegment,
} from "./app-storage";

export interface DecoratedPublicAccessToken extends PublicAccessToken {
  policy: CredentialPolicy;
  useCount: number;
  boundDeviceDid: string | null;
  distinctDeviceCount: number;
  approvedDevices: string[];
  pendingDevices: PendingDeviceRequest[];
  lastUsedAt: string | null;
  lastColo: string | null;
}

export interface AccessAlertSummary {
  unknownLiveCount: number;
  pendingCount: number;
  anomalyCount: number;
  badgeCount: number;
  recentExportUnknown: number;
  recentDenied: number;
}

export interface PresenceEntry {
  sessionId: string;
  alias: string;
  color: string;
  activeView: string;
  activeNoteId: string | null;
  connectedAt: string;
  deviceId?: string;
  deviceVerified?: boolean;
  tier?: TrustTier;
  pendingApproval?: boolean;
  isAutomation?: boolean;
  platformLabel?: string;
  formFactor?: string;
  colo?: string;
}

interface WsAttachment extends PresenceEntry {
  cellId: string;
  tabId?: string;
  authenticated?: boolean;
  tokenId?: string;
  grantJti?: string;
  grantedScopes?: AccessScope[];
  allowedIntents?: string[];
  lens?: ScopeLensSpec;
  mcpClient?: boolean;
  wsNonce?: string;
  wsNonceIssuedAt?: string;
  verifiedDeviceDid?: string;
  verifiedPubKey?: string;
}

export interface CellStateResponse {
  cellId: string;
  schema: CompiledCellSchema;
  catalog: AppCatalogEntry[];
  packs: AppPackDef[];
  installedAppIds: string[];
  installedApps: InstalledAppPin[];
  missingAppIds: string[];
  accessMode: CellAccessMode;
  tokens: DecoratedPublicAccessToken[];
  accessAlerts?: AccessAlertSummary;
  projection: CellProjection;
  events: StoredEvent[];
  eventsTotal?: number;
  eventsTruncated?: boolean;
  eventsBeforeSeq?: number | null;
  presence: PresenceEntry[];
  chain: ChainVerificationResult;
  liveDrafts: Record<string, LiveDraftRecord>;
  envelopes: StoredEnvelope[];
}

const SYSTEM_ACTOR: Principal = {
  id: "system:seed",
  alias: "@bootstrap",
  role: "owner",
};

const PALETTE = [
  "#0ea5e9",
  "#10b981",
  "#f59e0b",
  "#ec4899",
  "#8b5cf6",
  "#ef4444",
  "#14b8a6",
  "#6366f1",
];

function sanitizeAlias(raw: string | null): string {
  const cleaned = (raw ?? "").trim().replace(/\s+/g, "-").slice(0, 32);
  if (!cleaned) return "@guest";
  return cleaned.startsWith("@") || cleaned.startsWith("#") ? cleaned : `@${cleaned}`;
}

function sanitizeColor(raw: string | null): string {
  if (raw && /^#[0-9a-fA-F]{6}$/.test(raw)) return raw;
  const idx = crypto.getRandomValues(new Uint8Array(1))[0] % PALETTE.length;
  return PALETTE[idx];
}

const ENTITY_VIEW_RE = /^entity:[a-z0-9_.-]{1,56}$/;

function sanitizeView(raw: string | null): string {
  const allowed = new Set([
    "apps",
    "cross-space",
    "overview",
    "registers",
    "events",
    "schema",
  ]);
  if (!raw) return "overview";
  if (allowed.has(raw) || ENTITY_VIEW_RE.test(raw)) return raw;
  return "overview";
}

function sanitizeDeviceId(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  return /^[A-Za-z0-9:._-]{4,96}$/.test(trimmed) ? trimmed : undefined;
}

function sanitizeTabId(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  return /^[A-Za-z0-9._-]{4,64}$/.test(trimmed) ? trimmed : undefined;
}

function sanitizePlatformLabel(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const cleaned = raw.replace(/[^\x20-\x7E·]/g, "").trim().slice(0, 48);
  return cleaned || undefined;
}

function sanitizeFormFactor(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const norm = raw.trim().toLowerCase();
  return ["desktop", "mobile", "tablet", "pwa", "cli", "bridge"].includes(norm) ? norm : undefined;
}

const MAX_RECENT_OPS = 40;
const MAX_ALIAS_CHARS = 80;
const MAX_CONTENT_CHARS = 65536;
const MAX_PENDING_UNSIGNED_INBOUND_ENVELOPES = 100;
const MAX_PENDING_INBOUND_ENVELOPES = 200;
const STATE_EVENTS_TAIL_LIMIT = 120;
const ARCHIVE_SCRUB_INTERVAL_MS = 24 * 60 * 60 * 1000;

export class SovereignCellDO extends DurableObject<Env> {
  private readonly store: SqliteFactLogStore;
  private cachedEngine: ReturnType<typeof createCellEngine> | null = null;
  private cachedEngineCellId = "";
  private readonly mcpSseControllers = new Set<ReadableStreamDefaultController<Uint8Array>>();
  private readonly recentOps = new Map<
    string,
    Array<{ rev: number; field: "alias" | "content"; op: TextPatchOp; sessionId?: string }>
  >();
  private writeTail: Promise<void> = Promise.resolve();

  private getEngine(cellId: string): ReturnType<typeof createCellEngine> {
    if (!this.cachedEngine || this.cachedEngineCellId !== cellId) {
      this.cachedEngine = createCellEngine(cellId, this.store);
      this.cachedEngineCellId = cellId;
    }
    return this.cachedEngine;
  }

  private runSerializedWrite<T>(fn: () => Promise<T>): Promise<T> {
    const prev = this.writeTail;
    let release!: () => void;
    this.writeTail = new Promise<void>((resolve) => {
      release = resolve;
    });
    return prev.then(fn).finally(() => {
      release();
    });
  }

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.store = new SqliteFactLogStore(this.ctx.storage.sql);

    this.ctx.blockConcurrencyWhile(async () => {
      this.store.initSchema();
    });

    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  private resolveCellId(provided?: string): string {
    if (provided && provided.trim()) {
      const normalized = provided.trim().toLowerCase();
      if (this.store.getMeta("cellId") !== normalized) {
        this.store.setMeta("cellId", normalized);
      }
      return normalized;
    }
    return this.store.getMeta("cellId") ?? "demo";
  }

  private decoratePublicToken(
    token: ReturnType<SqliteFactLogStore["listAccessTokens"]>[number],
    prefetchedMeta?: ReturnType<SqliteFactLogStore["getTokenPolicyMeta"]>,
  ): DecoratedPublicAccessToken {
    const meta = prefetchedMeta ?? this.store.getTokenPolicyMeta(token.id);
    return {
      ...toPublicAccessToken(token),
      policy: meta.policy,
      useCount: meta.useCount,
      boundDeviceDid: meta.boundDeviceDid,
      distinctDeviceCount: meta.seenDevices.length,
      approvedDevices: meta.approvedDevices,
      pendingDevices: meta.pendingDevices,
      lastUsedAt: meta.lastUsedAt,
      lastColo: meta.lastColo,
    };
  }

  private getDecoratedTokens(): DecoratedPublicAccessToken[] {
    const tokens = this.store.listAccessTokens();
    if (tokens.length === 0) return [];
    const metas = this.store.listTokenPolicyMetas();
    return tokens.map((t) => this.decoratePublicToken(t, metas[t.id]));
  }

  private getPendingApprovalsCount(): number {
    let total = 0;
    for (const meta of Object.values(this.store.listTokenPolicyMetas())) {
      total += meta.pendingDevices.length;
    }
    return total;
  }

  private recordAccessLog(input: {
    kind: AccessLogKind;
    authKind: AccessAuthKind;
    credId?: string | null;
    claimedAlias?: string | null;
    verifiedDid?: string | null;
    deviceVerified?: boolean;
    clientKind?: "browser" | "script";
    platformLabel?: string | null;
    colo?: string | null;
    outcome: AccessOutcome;
    detail?: string | null;
    tier: TrustTier;
  }): AccessLogEntry | null {
    const entry = this.store.appendAccessLog({
      ts: new Date().toISOString(),
      kind: input.kind,
      authKind: input.authKind,
      credId: input.credId ?? null,
      claimedAlias: input.claimedAlias ?? null,
      verifiedDid: input.verifiedDid ?? null,
      deviceVerified: Boolean(input.deviceVerified),
      clientKind: input.clientKind ?? "browser",
      platformLabel: input.platformLabel ?? null,
      colo: input.colo ?? null,
      outcome: input.outcome,
      detail: input.detail ?? null,
      tier: input.tier,
    });
    if (entry && isHighSignalAnomaly(entry)) {
      this.broadcast(
        {
          type: "access:alert",
          entry,
          accessAlerts: this.computeAccessAlerts(),
        },
        undefined,
        { adminOnly: true },
      );
    }
    return entry;
  }

  private computeAccessAlerts(): AccessAlertSummary {
    return summarizeAccessAlerts({
      entries: this.store.listAccessLog(250),
      liveSessions: this.getPresenceList(),
      pendingApprovalsCount: this.getPendingApprovalsCount(),
    });
  }

  private getPresenceList(): PresenceEntry[] {
    const cellId = this.resolveCellId();
    const posture = createCellEngine(cellId, this.store).collectSigningKeyPosture();
    const trustedKeys = new Set(posture.trusted);
    const list: PresenceEntry[] = [];
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() as (WsAttachment & { userName?: string }) | null;
      if (!att) continue;
      const isTrustedKey = Boolean(att.verifiedPubKey && trustedKeys.has(att.verifiedPubKey));
      const isAutomation = Boolean(att.isAutomation || att.mcpClient);
      const tier = classifyAccessTier({
        deviceVerified: Boolean(att.deviceVerified),
        isTrustedKey,
        isAutomation,
        isPending: Boolean(att.pendingApproval),
      });
      list.push({
        sessionId: att.sessionId,
        alias: sanitizeAlias(att.alias ?? att.userName ?? null),
        color: att.color,
        activeView: att.activeView,
        activeNoteId: att.activeNoteId,
        connectedAt: att.connectedAt,
        ...(att.verifiedDeviceDid || att.deviceId
          ? { deviceId: att.verifiedDeviceDid || att.deviceId }
          : {}),
        deviceVerified: Boolean(att.deviceVerified && isTrustedKey),
        tier,
        ...(att.pendingApproval ? { pendingApproval: true } : {}),
        ...(isAutomation ? { isAutomation: true } : {}),
        ...(att.platformLabel ? { platformLabel: att.platformLabel } : {}),
        ...(att.formFactor ? { formFactor: att.formFactor } : {}),
        ...(att.colo ? { colo: att.colo } : {}),
      });
    }
    return list;
  }

  private evictSameTabGhostSockets(
    keepWs: WebSocket,
    deviceId?: string,
    tabId?: string,
    isMounted = false,
  ): void {
    if (!deviceId || !tabId) return;
    for (const other of this.ctx.getWebSockets()) {
      if (other === keepWs) continue;
      const att = other.deserializeAttachment() as WsAttachment | null;
      if (!att) continue;
      const otherIsMounted = att.activeView === "mounted";
      if (att.deviceId === deviceId && att.tabId === tabId && otherIsMounted === isMounted) {
        try {
          other.close(1000, "Superseded by tab reload");
        } catch {
          // ignore already-closing socket
        }
      }
    }
  }

  private closeSocketsForDeviceId(deviceId: string, reason = "Device revoked"): number {
    if (!deviceId) return 0;
    let closed = 0;
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() as WsAttachment | null;
      if (att?.deviceId === deviceId) {
        try {
          ws.close(4003, reason);
          closed += 1;
        } catch {
          // ignore
        }
      }
    }
    return closed;
  }

  private evictInvalidatedSockets(opts: {
    revokedTokenId?: string;
    revokedGrantJti?: string;
    requireAuthenticated?: boolean;
  }): number {
    let closed = 0;
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() as WsAttachment | null;
      if (!att) continue;
      let shouldClose = false;
      let reason = "Authorization invalidated";
      if (opts.requireAuthenticated && !att.authenticated) {
        shouldClose = true;
        reason = "Workspace locked — access token required";
      } else if (opts.revokedTokenId && att.tokenId === opts.revokedTokenId) {
        shouldClose = true;
        reason = "Access token revoked";
      } else if (opts.revokedGrantJti && att.grantJti === opts.revokedGrantJti) {
        shouldClose = true;
        reason = "Capability grant revoked";
      }
      if (shouldClose) {
        try {
          ws.close(4001, reason);
          closed += 1;
        } catch {
          // ignore
        }
      }
    }
    return closed;
  }

  private isWsAttachmentAuthorized(ws: WebSocket, att: WsAttachment): boolean {
    if (this.store.getAccessMode() === "token-required" && !att.authenticated) {
      try {
        ws.close(4001, "Workspace locked — access token required");
      } catch {
        // ignore
      }
      return false;
    }
    if (att.tokenId) {
      const tok = this.store.getAccessTokenById(att.tokenId);
      if (!tok || tok.revokedAt !== null) {
        try {
          ws.close(4001, "Access token revoked");
        } catch {
          // ignore
        }
        return false;
      }
    }
    if (att.grantJti && this.store.isGrantRevoked(att.grantJti)) {
      try {
        ws.close(4001, "Capability grant revoked");
      } catch {
        // ignore
      }
      return false;
    }
    return true;
  }

  private buildAttachmentLensJson(att: WsAttachment | null | undefined): string | undefined {
    if (!att) return undefined;
    if (att.lens || (att.allowedIntents && att.allowedIntents.length > 0) || att.authenticated) {
      return JSON.stringify({
        lens: att.lens,
        scopes: att.grantedScopes,
        allowedIntents: att.allowedIntents,
      });
    }
    return undefined;
  }

  private broadcastCellStateMessage(
    cellId: string,
    fullSchema: CompiledCellSchema,
    fullProjection: CellProjection,
    basePayload: {
      type: "cell:update" | "cell:sync";
      event?: StoredEvent;
      deltaEvents?: StoredEvent[];
      schema?: CompiledCellSchema;
      catalog?: AppCatalogEntry[];
      packs?: AppPackDef[];
      installedAppIds?: string[];
      installedApps?: InstalledAppPin[];
      missingAppIds?: string[];
      accessMode?: CellAccessMode;
      tokens?: unknown[];
      accessAlerts?: AccessAlertSummary;
      projection: CellProjection;
      events?: StoredEvent[];
      chain?: ChainVerificationResult;
      liveDrafts?: Record<string, LiveDraftRecord>;
      envelopes?: StoredEnvelope[];
    },
  ): void {
    const unfilteredJson = JSON.stringify(basePayload);
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() as WsAttachment | null;
      if (att?.pendingApproval) continue;
      const isRestricted = Boolean(
        att &&
          (att.lens ||
            (att.allowedIntents && att.allowedIntents.length > 0) ||
            (att.authenticated && att.grantedScopes && !att.grantedScopes.includes("admin"))),
      );
      if (!isRestricted) {
        try {
          ws.send(unfilteredJson);
        } catch (err) {
          console.error(
            JSON.stringify({
              event: "ws_send_error",
              error: err instanceof Error ? err.message : String(err),
            }),
          );
        }
        continue;
      }

      const lens = att!.lens;
      const scopes = att!.grantedScopes;
      const allowedIntents = att!.allowedIntents;
      const lensed = projectCellThroughLens({
        schema: fullSchema,
        projection: fullProjection,
        lens,
        scopes,
        allowedIntents,
      });
      const socketPayload: Record<string, unknown> = {
        ...basePayload,
        projection: lensed.projection,
      };
      if (basePayload.schema || lens) {
        socketPayload.schema = lensed.schema;
      }
      if (basePayload.deltaEvents) {
        const fDelta = filterEventsThroughLens(basePayload.deltaEvents, {
          fullSchema,
          lensedSchema: lensed.schema,
          lensedProjection: lensed.projection,
          lens,
        });
        socketPayload.deltaEvents = fDelta;
        if (basePayload.event) {
          const redactedEvent = fDelta.find((e) => e.seq === basePayload.event!.seq);
          if (redactedEvent) {
            socketPayload.event = redactedEvent;
          } else {
            delete socketPayload.event;
          }
        }
      } else if (basePayload.event) {
        const fSingle = filterEventsThroughLens([basePayload.event], {
          fullSchema,
          lensedSchema: lensed.schema,
          lensedProjection: lensed.projection,
          lens,
        });
        if (fSingle.length > 0) {
          socketPayload.event = fSingle[0];
        } else {
          delete socketPayload.event;
        }
      }
      if (basePayload.events) {
        socketPayload.events = filterEventsThroughLens(basePayload.events, {
          fullSchema,
          lensedSchema: lensed.schema,
          lensedProjection: lensed.projection,
          lens,
        });
      }
      if (basePayload.envelopes) {
        socketPayload.envelopes = filterEnvelopesThroughLens(basePayload.envelopes, {
          cellId,
          lensedSchema: lensed.schema,
          lensedProjection: lensed.projection,
          lens,
        });
      }
      if (basePayload.liveDrafts && hasDataRestrictionOnLens(lens)) {
        if (!lensed.schema.entities["collab.note"]) {
          socketPayload.liveDrafts = {};
        } else if (lens?.scopeRefs !== undefined || lens?.where !== undefined) {
          const noteBucket = lensed.projection.entities["collab.note"] ?? {};
          const filteredDrafts: Record<string, LiveDraftRecord> = {};
          for (const [nid, draft] of Object.entries(basePayload.liveDrafts)) {
            if (noteBucket[nid]) filteredDrafts[nid] = draft;
          }
          socketPayload.liveDrafts = filteredDrafts;
        }
      }
      if (hasDataRestrictionOnLens(lens) || !scopes?.includes("admin")) {
        socketPayload.tokens = [];
        delete socketPayload.accessAlerts;
      }
      try {
        ws.send(JSON.stringify(socketPayload));
      } catch (err) {
        console.error(
          JSON.stringify({
            event: "ws_send_error",
            error: err instanceof Error ? err.message : String(err),
          }),
        );
      }
    }
  }

  private broadcast(
    message: unknown,
    exclude?: WebSocket,
    opts?: { adminOnly?: boolean; allowPending?: boolean },
  ): void {
    const json = JSON.stringify(message);
    for (const ws of this.ctx.getWebSockets()) {
      if (exclude && ws === exclude) continue;
      const att = ws.deserializeAttachment() as WsAttachment | null;
      if (att?.pendingApproval && !opts?.allowPending) continue;
      if (opts?.adminOnly) {
        const scopes = att?.grantedScopes ?? [];
        if (!hasRequiredScope(scopes, "admin") || (att?.lens && hasDataRestrictionOnLens(att.lens))) {
          continue;
        }
      }
      try {
        ws.send(json);
      } catch (err) {
        console.error(
          JSON.stringify({
            event: "ws_send_error",
            error: err instanceof Error ? err.message : String(err),
          }),
        );
      }
    }
  }

  private pushMcpNotification(notification: Record<string, unknown>): void {
    const json = JSON.stringify(notification);
    if (this.mcpSseControllers.size > 0) {
      const chunk = new TextEncoder().encode(`event: message\ndata: ${json}\n\n`);
      for (const controller of this.mcpSseControllers) {
        try {
          controller.enqueue(chunk);
        } catch {
          this.mcpSseControllers.delete(controller);
        }
      }
    }
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() as WsAttachment | null;
      if (!att?.mcpClient) continue;
      try {
        ws.send(json);
      } catch {
        // Closed socket will be cleaned up by runtime
      }
    }
  }

  private emitMcpCellChanges(
    cellId: string,
    opts: { seq?: number; headHash?: string; intentId?: string; schemaChanged?: boolean },
  ): void {
    if (opts.schemaChanged) {
      this.pushMcpNotification(buildMcpToolsChangedNotification());
      this.pushMcpNotification(buildMcpResourcesChangedNotification());
    }
    this.pushMcpNotification(
      buildMcpResourceUpdatedNotification(`cell://${cellId}/state/summary`, {
        ...(opts.seq !== undefined ? { seq: opts.seq } : {}),
        ...(opts.headHash ? { headHash: opts.headHash } : {}),
        ...(opts.intentId ? { intentId: opts.intentId } : {}),
      }),
    );
  }

  private broadcastPresence(): void {
    this.broadcast({
      type: "presence:update",
      presence: this.getPresenceList(),
    });
  }

  private getTrustedGrantIssuerPubKeys(cellId: string): string[] {
    return createCellEngine(cellId, this.store).collectSigningKeyPosture().grantIssuers;
  }

  async listSessions(cellId: string): Promise<string> {
    this.resolveCellId(cellId);
    return JSON.stringify({
      ok: true,
      presence: this.getPresenceList(),
    });
  }

  async disconnectSessions(
    cellId: string,
    inputJson: string,
    opts: { isAdmin: boolean; principalAlias?: string } = { isAdmin: false },
  ): Promise<{ ok: boolean; status: number; body: string }> {
    this.resolveCellId(cellId);
    let parsed: { sessionId?: string; deviceId?: string; callerDeviceId?: string };
    try {
      parsed = JSON.parse(inputJson) as typeof parsed;
    } catch {
      return { ok: false, status: 400, body: JSON.stringify({ ok: false, error: "Invalid JSON body." }) };
    }
    const targetSessionId = typeof parsed.sessionId === "string" ? parsed.sessionId.trim() : "";
    const targetDeviceId = sanitizeDeviceId(parsed.deviceId) ?? "";
    const callerDeviceId = sanitizeDeviceId(parsed.callerDeviceId) ?? "";
    if (!targetSessionId && !targetDeviceId) {
      return {
        ok: false,
        status: 400,
        body: JSON.stringify({ ok: false, error: "Provide sessionId or deviceId to disconnect." }),
      };
    }

    let disconnected = 0;
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() as WsAttachment | null;
      if (!att) continue;
      const matches =
        (targetSessionId && att.sessionId === targetSessionId) ||
        (targetDeviceId && att.deviceId === targetDeviceId);
      if (!matches) continue;

      const isLocked = this.store.getAccessMode() === "token-required";
      const isSelfDevice = !isLocked && Boolean(callerDeviceId && att.deviceId === callerDeviceId);
      const isSelfAlias = Boolean(
        opts.principalAlias && normalizeHandle(att.alias) === normalizeHandle(opts.principalAlias),
      );
      if (!opts.isAdmin && !isSelfDevice && !isSelfAlias && isLocked) {
        return {
          ok: false,
          status: 403,
          body: JSON.stringify({
            ok: false,
            error: "Admin scope required to disconnect another peer's session.",
          }),
        };
      }
      try {
        ws.close(4001, "Session disconnected via Device Manager");
        disconnected += 1;
      } catch {
        // ignore
      }
    }

    this.broadcastPresence();
    return {
      ok: true,
      status: 200,
      body: JSON.stringify({
        ok: true,
        disconnected,
        presence: this.getPresenceList(),
      }),
    };
  }

  async authorize(
    cellId: string,
    requiredScope: AccessScope,
    rawToken: string | null,
    intentId?: string,
    ctxJson?: string,
  ): Promise<AccessCheckResult & { pendingApproval?: boolean; code?: string; isAutomation?: boolean }> {
    const id = this.resolveCellId(cellId);
    const accessMode = this.store.getAccessMode();
    const tokens = this.store.listAccessTokens();
    const isGrant = Boolean(rawToken && rawToken.trim().startsWith("scgrant_"));
    let reqCtx: {
      kind?: AccessLogKind;
      deviceDid?: string;
      platformLabel?: string;
      colo?: string;
      clientKind?: "browser" | "script";
      claimedAlias?: string;
    } = {};
    if (ctxJson) {
      try {
        reqCtx = JSON.parse(ctxJson) as typeof reqCtx;
      } catch {
        reqCtx = {};
      }
    }

    const res = await evaluateAccess({
      accessMode,
      requiredScope,
      intentId,
      rawToken,
      tokens,
      cellId: id,
      ...(isGrant
        ? {
            trustedIssuerPubKeys: this.getTrustedGrantIssuerPubKeys(id),
            revokedGrantIds: this.store.listRevokedGrantIds(),
          }
        : {}),
    });

    const authKind: AccessAuthKind = isGrant
      ? "grant"
      : rawToken && rawToken.trim()
        ? "token"
        : accessMode === "open"
          ? "open"
          : "none";

    if (!res.ok) {
      if (reqCtx.kind) {
        this.recordAccessLog({
          kind: "auth_fail",
          authKind,
          credId: res.tokenId ?? res.grantJti ?? null,
          claimedAlias: reqCtx.claimedAlias ?? res.principalAlias ?? null,
          clientKind: reqCtx.clientKind ?? "script",
          platformLabel: reqCtx.platformLabel ?? null,
          colo: reqCtx.colo ?? null,
          outcome: "denied",
          detail: res.error ?? "unauthorized",
          tier: "unknown",
        });
      }
      return res;
    }

    let isAutomation = false;
    if (res.tokenId) {
      const meta = this.store.getTokenPolicyMeta(res.tokenId);
      isAutomation = Boolean(meta.policy.isAutomation);
      const policyRes = evaluateCredentialPolicy(meta, {
        deviceDid: reqCtx.deviceDid,
        isTrustedDevice: false,
        isRedeem: false,
      });
      if (!policyRes.ok) {
        this.recordAccessLog({
          kind: "policy_denied",
          authKind: "token",
          credId: res.tokenId,
          claimedAlias: res.principalAlias ?? reqCtx.claimedAlias ?? null,
          verifiedDid: reqCtx.deviceDid ?? null,
          clientKind: reqCtx.clientKind ?? (isAutomation ? "script" : "browser"),
          platformLabel: reqCtx.platformLabel ?? null,
          colo: reqCtx.colo ?? null,
          outcome: policyRes.pendingApproval ? "pending" : "denied",
          detail: policyRes.code ?? "policy_denied",
          tier: policyRes.pendingApproval ? "pending" : "unknown",
        });
        return {
          ok: false,
          status: policyRes.status ?? 403,
          error: policyRes.error ?? "Access blocked by credential policy.",
          pendingApproval: Boolean(policyRes.pendingApproval),
          code: policyRes.code,
          scopes: [],
        };
      }
      this.store.recordTokenUse(res.tokenId, {
        deviceDid: reqCtx.deviceDid,
        colo: reqCtx.colo,
        incrementUse: false,
      });
    }

    if (reqCtx.kind) {
      const tier = classifyAccessTier({
        isAutomation,
        isTrustedKey: false,
        deviceVerified: false,
      });
      this.recordAccessLog({
        kind: reqCtx.kind,
        authKind,
        credId: res.tokenId ?? res.grantJti ?? null,
        claimedAlias: res.principalAlias ?? reqCtx.claimedAlias ?? null,
        verifiedDid: reqCtx.deviceDid ?? null,
        clientKind: reqCtx.clientKind ?? (isAutomation ? "script" : "browser"),
        platformLabel: reqCtx.platformLabel ?? null,
        colo: reqCtx.colo ?? null,
        outcome: "ok",
        tier,
      });
    }

    return {
      ...res,
      isAutomation,
    };
  }

  async listAccessLog(cellId: string, limit = 200): Promise<string> {
    this.resolveCellId(cellId);
    const entries = this.store.listAccessLog(limit);
    const summary = this.computeAccessAlerts();
    return JSON.stringify({
      ok: true,
      accessMode: this.store.getAccessMode(),
      entries,
      summary,
      tokens: this.getDecoratedTokens(),
    });
  }

  // ---------- Generic App-Scoped Ephemeral Streams & Binary Blobs (Layer 6 Primitives) ----------

  private isAppInstalledInCell(cellId: string, appId: string): boolean {
    const engine = createCellEngine(cellId, this.store);
    return engine.getInstalledAppIds().includes(appId);
  }

  async appendAppStream(
    cellId: string,
    appIdRaw: string,
    namespaceRaw: string,
    streamKeyRaw: string,
    inputJson: string,
  ): Promise<{ ok: boolean; status: number; body: string }> {
    const id = this.resolveCellId(cellId);
    const appId = sanitizeStorageSegment(appIdRaw);
    const namespace = sanitizeStorageSegment(namespaceRaw);
    const streamKey = sanitizeStorageSegment(streamKeyRaw);
    if (!appId || !namespace || !streamKey) {
      return { ok: false, status: 400, body: JSON.stringify({ ok: false, error: "Invalid app storage key." }) };
    }
    if (!this.isAppInstalledInCell(id, appId)) {
      return {
        ok: false,
        status: 404,
        body: JSON.stringify({ ok: false, error: `App "${appId}" is not installed in this space.` }),
      };
    }
    let parsed: { metaPatch?: unknown; items?: unknown; maxStreams?: unknown };
    try {
      parsed = JSON.parse(inputJson) as typeof parsed;
    } catch {
      return { ok: false, status: 400, body: JSON.stringify({ ok: false, error: "Invalid JSON body." }) };
    }
    const items = Array.isArray(parsed.items)
      ? parsed.items
          .filter((x) => x && typeof x === "object")
          .map((x) => {
            const obj = x as Record<string, unknown>;
            return {
              kind: typeof obj.kind === "string" ? obj.kind : "item",
              payload: obj.payload,
            };
          })
      : [];
    const res = this.store.appendAppStream({
      appId,
      namespace,
      streamKey,
      metaPatch: parsed.metaPatch ? sanitizeMetaObject(parsed.metaPatch) : undefined,
      items,
      maxStreams: typeof parsed.maxStreams === "number" ? parsed.maxStreams : undefined,
    });
    return {
      ok: true,
      status: 201,
      body: JSON.stringify({
        ok: true,
        cellId: id,
        stream: res.stream,
        itemsStored: res.itemsStored,
        capped: res.capped,
      }),
    };
  }

  async listAppStreams(
    cellId: string,
    appIdRaw: string,
    namespaceRaw: string,
    limit = 80,
  ): Promise<{ ok: boolean; status: number; body: string }> {
    const id = this.resolveCellId(cellId);
    const appId = sanitizeStorageSegment(appIdRaw);
    const namespace = sanitizeStorageSegment(namespaceRaw);
    if (!appId || !namespace) {
      return { ok: false, status: 400, body: JSON.stringify({ ok: false, error: "Invalid app storage namespace." }) };
    }
    if (!this.isAppInstalledInCell(id, appId)) {
      return {
        ok: false,
        status: 404,
        body: JSON.stringify({ ok: false, error: `App "${appId}" is not installed in this space.` }),
      };
    }
    const streams = this.store.listAppStreams(appId, namespace, limit);
    return {
      ok: true,
      status: 200,
      body: JSON.stringify({ ok: true, cellId: id, appId, namespace, streams }),
    };
  }

  async getAppStream(
    cellId: string,
    appIdRaw: string,
    namespaceRaw: string,
    streamKeyRaw: string,
    kind?: string,
  ): Promise<{ ok: boolean; status: number; body: string }> {
    const id = this.resolveCellId(cellId);
    const appId = sanitizeStorageSegment(appIdRaw);
    const namespace = sanitizeStorageSegment(namespaceRaw);
    const streamKey = sanitizeStorageSegment(streamKeyRaw);
    if (!appId || !namespace || !streamKey) {
      return { ok: false, status: 400, body: JSON.stringify({ ok: false, error: "Invalid app storage key." }) };
    }
    if (!this.isAppInstalledInCell(id, appId)) {
      return {
        ok: false,
        status: 404,
        body: JSON.stringify({ ok: false, error: `App "${appId}" is not installed in this space.` }),
      };
    }
    const record = this.store.getAppStream(appId, namespace, streamKey, kind);
    if (!record) {
      return { ok: false, status: 404, body: JSON.stringify({ ok: false, error: "Stream not found." }) };
    }
    return {
      ok: true,
      status: 200,
      body: JSON.stringify({ ok: true, cellId: id, ...record }),
    };
  }

  async listAppStreamItems(
    cellId: string,
    appIdRaw: string,
    namespaceRaw: string,
    kind?: string,
    limit = 2000,
  ): Promise<{ ok: boolean; status: number; body: string }> {
    const id = this.resolveCellId(cellId);
    const appId = sanitizeStorageSegment(appIdRaw);
    const namespace = sanitizeStorageSegment(namespaceRaw);
    if (!appId || !namespace) {
      return { ok: false, status: 400, body: JSON.stringify({ ok: false, error: "Invalid app storage namespace." }) };
    }
    if (!this.isAppInstalledInCell(id, appId)) {
      return {
        ok: false,
        status: 404,
        body: JSON.stringify({ ok: false, error: `App "${appId}" is not installed in this space.` }),
      };
    }
    const items = this.store.listAppStreamItems(appId, namespace, { kind, limit });
    return {
      ok: true,
      status: 200,
      body: JSON.stringify({ ok: true, cellId: id, appId, namespace, items }),
    };
  }

  async deleteAppStream(
    cellId: string,
    appIdRaw: string,
    namespaceRaw: string,
    streamKeyRaw: string,
  ): Promise<{ ok: boolean; status: number; body: string }> {
    const id = this.resolveCellId(cellId);
    const appId = sanitizeStorageSegment(appIdRaw);
    const namespace = sanitizeStorageSegment(namespaceRaw);
    const streamKey = sanitizeStorageSegment(streamKeyRaw);
    if (!appId || !namespace || !streamKey) {
      return { ok: false, status: 400, body: JSON.stringify({ ok: false, error: "Invalid app storage key." }) };
    }
    if (!this.isAppInstalledInCell(id, appId)) {
      return {
        ok: false,
        status: 404,
        body: JSON.stringify({ ok: false, error: `App "${appId}" is not installed in this space.` }),
      };
    }
    const deleted = this.store.deleteAppStream(appId, namespace, streamKey);
    if (!deleted) {
      return { ok: false, status: 404, body: JSON.stringify({ ok: false, error: "Stream not found." }) };
    }
    return { ok: true, status: 200, body: JSON.stringify({ ok: true, cellId: id, streamKey, deleted: true }) };
  }

  async clearAppNamespace(
    cellId: string,
    appIdRaw: string,
    namespaceRaw: string,
  ): Promise<{ ok: boolean; status: number; body: string }> {
    const id = this.resolveCellId(cellId);
    const appId = sanitizeStorageSegment(appIdRaw);
    const namespace = sanitizeStorageSegment(namespaceRaw);
    if (!appId || !namespace) {
      return { ok: false, status: 400, body: JSON.stringify({ ok: false, error: "Invalid app storage namespace." }) };
    }
    if (!this.isAppInstalledInCell(id, appId)) {
      return {
        ok: false,
        status: 404,
        body: JSON.stringify({ ok: false, error: `App "${appId}" is not installed in this space.` }),
      };
    }
    const res = this.store.clearAppNamespace(appId, namespace);
    return { ok: true, status: 200, body: JSON.stringify({ ok: true, cellId: id, ...res }) };
  }

  async uploadAppBlob(
    cellId: string,
    appIdRaw: string,
    blobKeyRaw: string,
    bytes: Uint8Array,
    optsJson = "{}",
  ): Promise<{ ok: boolean; status: number; body: string }> {
    const id = this.resolveCellId(cellId);
    const appId = sanitizeStorageSegment(appIdRaw);
    const blobKey = sanitizeStorageSegment(blobKeyRaw);
    if (!appId || !blobKey) {
      return { ok: false, status: 400, body: JSON.stringify({ ok: false, error: "Invalid app blob key." }) };
    }
    if (!this.isAppInstalledInCell(id, appId)) {
      return {
        ok: false,
        status: 404,
        body: JSON.stringify({ ok: false, error: `App "${appId}" is not installed in this space.` }),
      };
    }
    if (!bytes || bytes.byteLength === 0) {
      return { ok: false, status: 400, body: JSON.stringify({ ok: false, error: "Empty binary payload." }) };
    }
    if (bytes.byteLength > APP_STORAGE_LIMITS.MAX_BLOB_BYTES) {
      return { ok: false, status: 413, body: JSON.stringify({ ok: false, error: "Blob exceeds 4 MB limit." }) };
    }
    let opts: { mime?: string; meta?: Record<string, unknown> } = {};
    try {
      opts = JSON.parse(optsJson) as typeof opts;
    } catch {
      opts = {};
    }
    const saved = this.store.saveAppBlob(appId, blobKey, bytes, {
      mime: sanitizeSafeBlobMime(opts.mime),
      meta: opts.meta ? sanitizeMetaObject(opts.meta) : {},
    });
    return {
      ok: true,
      status: 201,
      body: JSON.stringify({ ok: true, cellId: id, blob: saved }),
    };
  }

  async getAppBlob(
    cellId: string,
    appIdRaw: string,
    blobKeyRaw: string,
  ): Promise<{ ok: boolean; status: number; mime?: string; bytes?: Uint8Array; error?: string }> {
    const id = this.resolveCellId(cellId);
    const appId = sanitizeStorageSegment(appIdRaw);
    const blobKey = sanitizeStorageSegment(blobKeyRaw);
    if (!appId || !blobKey) return { ok: false, status: 400, error: "Invalid app blob key." };
    if (!this.isAppInstalledInCell(id, appId)) {
      return { ok: false, status: 404, error: `App "${appId}" is not installed in this space.` };
    }
    const blob = this.store.getAppBlob(appId, blobKey);
    if (!blob) return { ok: false, status: 404, error: "Blob not found." };
    return { ok: true, status: 200, mime: blob.mime, bytes: blob.bytes };
  }

  async deleteAppBlob(
    cellId: string,
    appIdRaw: string,
    blobKeyRaw: string,
  ): Promise<{ ok: boolean; status: number; body: string }> {
    const id = this.resolveCellId(cellId);
    const appId = sanitizeStorageSegment(appIdRaw);
    const blobKey = sanitizeStorageSegment(blobKeyRaw);
    if (!appId || !blobKey) {
      return { ok: false, status: 400, body: JSON.stringify({ ok: false, error: "Invalid app blob key." }) };
    }
    if (!this.isAppInstalledInCell(id, appId)) {
      return {
        ok: false,
        status: 404,
        body: JSON.stringify({ ok: false, error: `App "${appId}" is not installed in this space.` }),
      };
    }
    const deleted = this.store.deleteAppBlob(appId, blobKey);
    if (!deleted) return { ok: false, status: 404, body: JSON.stringify({ ok: false, error: "Blob not found." }) };
    return { ok: true, status: 200, body: JSON.stringify({ ok: true, cellId: id, blobKey, deleted: true }) };
  }

  async clearAppBlobs(
    cellId: string,
    appIdRaw: string,
  ): Promise<{ ok: boolean; status: number; body: string }> {
    const id = this.resolveCellId(cellId);
    const appId = sanitizeStorageSegment(appIdRaw);
    if (!appId) {
      return { ok: false, status: 400, body: JSON.stringify({ ok: false, error: "Invalid appId." }) };
    }
    if (!this.isAppInstalledInCell(id, appId)) {
      return {
        ok: false,
        status: 404,
        body: JSON.stringify({ ok: false, error: `App "${appId}" is not installed in this space.` }),
      };
    }
    const res = this.store.clearAppBlobs(appId);
    return { ok: true, status: 200, body: JSON.stringify({ ok: true, cellId: id, ...res }) };
  }

  async redeemInvite(
    cellId: string,
    inputJson: string,
    colo?: string,
  ): Promise<{ ok: boolean; status: number; body: string }> {
    const id = this.resolveCellId(cellId);
    let parsed: {
      token?: string;
      deviceDid?: string;
      platformLabel?: string;
      formFactor?: string;
      alias?: string;
    };
    try {
      parsed = JSON.parse(inputJson) as typeof parsed;
    } catch {
      return { ok: false, status: 400, body: JSON.stringify({ ok: false, error: "Invalid JSON body." }) };
    }
    const rawToken = typeof parsed.token === "string" ? parsed.token.trim() : "";
    if (!rawToken) {
      return { ok: false, status: 400, body: JSON.stringify({ ok: false, error: "Invite token is required." }) };
    }
    const deviceDid = sanitizeDeviceId(parsed.deviceDid) ?? null;
    const platformLabel = sanitizePlatformLabel(parsed.platformLabel) ?? null;
    const formFactor = sanitizeFormFactor(parsed.formFactor) ?? "desktop";
    const claimedAlias = sanitizeAlias(parsed.alias ?? null);

    const auth = await evaluateAccess({
      accessMode: "token-required",
      requiredScope: "read",
      rawToken,
      tokens: this.store.listAccessTokens(),
      cellId: id,
    });
    if (!auth.ok || !auth.tokenId) {
      this.recordAccessLog({
        kind: "auth_fail",
        authKind: "token",
        claimedAlias,
        verifiedDid: deviceDid,
        clientKind: "browser",
        platformLabel,
        colo: colo ?? null,
        outcome: "denied",
        detail: "invalid_invite",
        tier: "unknown",
      });
      return {
        ok: false,
        status: auth.status ?? 401,
        body: JSON.stringify({ ok: false, error: auth.error || "Invalid or revoked invite link." }),
      };
    }

    const tokenId = auth.tokenId;
    const meta = this.store.getTokenPolicyMeta(tokenId);
    const policyRes = evaluateCredentialPolicy(meta, {
      deviceDid,
      isTrustedDevice: false,
      isRedeem: true,
    });

    if (!policyRes.ok) {
      if (policyRes.pendingApproval && deviceDid) {
        const exists = meta.pendingDevices.some((p) => p.deviceDid === deviceDid);
        if (!exists) {
          meta.pendingDevices = [
            ...meta.pendingDevices,
            {
              deviceDid,
              ...(platformLabel ? { platformLabel } : {}),
              formFactor,
              requestedAt: new Date().toISOString(),
              ...(colo ? { colo } : {}),
            },
          ].slice(-25);
          this.store.saveTokenPolicyMeta(tokenId, meta);
        }
        this.recordAccessLog({
          kind: "invite_redeem",
          authKind: "token",
          credId: tokenId,
          claimedAlias: auth.principalAlias ?? claimedAlias,
          verifiedDid: deviceDid,
          clientKind: "browser",
          platformLabel,
          colo: colo ?? null,
          outcome: "pending",
          detail: "approval_required",
          tier: "pending",
        });
        this.broadcast(
          {
            type: "cell:sync",
            tokens: this.getDecoratedTokens(),
            accessAlerts: this.computeAccessAlerts(),
          },
          undefined,
          { adminOnly: true },
        );
        return {
          ok: true,
          status: 202,
          body: JSON.stringify({
            ok: true,
            pendingApproval: true,
            tokenId,
            label: auth.principalAlias,
            deviceDid,
            message: "Request sent — waiting for workspace admin approval.",
          }),
        };
      }

      const detail =
        policyRes.code === "device_bound_mismatch" || policyRes.code === "max_uses_reached"
          ? "multi_device_reuse"
          : policyRes.code ?? "policy_denied";
      this.recordAccessLog({
        kind: "policy_denied",
        authKind: "token",
        credId: tokenId,
        claimedAlias: auth.principalAlias ?? claimedAlias,
        verifiedDid: deviceDid,
        clientKind: "browser",
        platformLabel,
        colo: colo ?? null,
        outcome: "denied",
        detail,
        tier: "unknown",
      });
      return {
        ok: false,
        status: policyRes.status ?? 403,
        body: JSON.stringify({
          ok: false,
          code: policyRes.code,
          error: policyRes.error || "Invite cannot be redeemed on this device.",
        }),
      };
    }

    const { isNewDevice } = this.store.recordTokenUse(tokenId, {
      deviceDid,
      colo,
      bindIfFirst: true,
      incrementUse: true,
    });
    this.recordAccessLog({
      kind: "invite_redeem",
      authKind: "token",
      credId: tokenId,
      claimedAlias: auth.principalAlias ?? claimedAlias,
      verifiedDid: deviceDid,
      clientKind: "browser",
      platformLabel,
      colo: colo ?? null,
      outcome: "ok",
      detail: isNewDevice && !meta.policy.isAutomation ? "multi_device_reuse" : null,
      tier: meta.policy.isAutomation ? "automation" : "unknown",
    });

    const updatedToken = this.store.listAccessTokens().find((t) => t.id === tokenId);
    this.broadcast(
      {
        type: "cell:sync",
        tokens: this.getDecoratedTokens(),
        accessAlerts: this.computeAccessAlerts(),
      },
      undefined,
      { adminOnly: true },
    );
    return {
      ok: true,
      status: 200,
      body: JSON.stringify({
        ok: true,
        pendingApproval: false,
        tokenId,
        label: auth.principalAlias,
        scopes: auth.scopes,
        allowedIntents: auth.allowedIntents,
        token: updatedToken ? this.decoratePublicToken(updatedToken) : undefined,
      }),
    };
  }

  async updateTokenPolicy(
    cellId: string,
    tokenId: string,
    inputJson: string,
  ): Promise<{ ok: boolean; status: number; body: string }> {
    this.resolveCellId(cellId);
    const token = this.store.listAccessTokens().find((t) => t.id === tokenId);
    if (!token) {
      return { ok: false, status: 404, body: JSON.stringify({ ok: false, error: "Token not found." }) };
    }
    let parsed: {
      policy?: unknown;
      paused?: boolean;
      approveDeviceDid?: string;
      denyDeviceDid?: string;
    };
    try {
      parsed = JSON.parse(inputJson) as typeof parsed;
    } catch {
      return { ok: false, status: 400, body: JSON.stringify({ ok: false, error: "Invalid JSON body." }) };
    }

    const meta = this.store.getTokenPolicyMeta(tokenId);
    if (parsed.policy !== undefined) {
      meta.policy = { ...meta.policy, ...sanitizeCredentialPolicy(parsed.policy) };
      if ((parsed.policy as Record<string, unknown>)?.paused === false) delete meta.policy.paused;
      if ((parsed.policy as Record<string, unknown>)?.requireApproval === false) delete meta.policy.requireApproval;
      if ((parsed.policy as Record<string, unknown>)?.bindFirstDevice === false) delete meta.policy.bindFirstDevice;
      if ((parsed.policy as Record<string, unknown>)?.isAutomation === false) delete meta.policy.isAutomation;
    }
    if (typeof parsed.paused === "boolean") {
      if (parsed.paused) meta.policy.paused = true;
      else delete meta.policy.paused;
    }
    if (typeof parsed.approveDeviceDid === "string" && parsed.approveDeviceDid.trim()) {
      const did = parsed.approveDeviceDid.trim();
      if (!meta.approvedDevices.includes(did)) {
        meta.approvedDevices = [...meta.approvedDevices, did];
      }
      meta.pendingDevices = meta.pendingDevices.filter((p) => p.deviceDid !== did);
      if (!meta.seenDevices.includes(did)) {
        meta.seenDevices = [...meta.seenDevices, did];
        meta.useCount += 1;
      }
      if (meta.policy.bindFirstDevice && !meta.boundDeviceDid) {
        meta.boundDeviceDid = did;
      }
    }
    if (typeof parsed.denyDeviceDid === "string" && parsed.denyDeviceDid.trim()) {
      const did = parsed.denyDeviceDid.trim();
      meta.pendingDevices = meta.pendingDevices.filter((p) => p.deviceDid !== did);
      meta.approvedDevices = meta.approvedDevices.filter((d) => d !== did);
      this.closeSocketsForDeviceId(did, "Access denied by workspace admin");
    }

    this.store.saveTokenPolicyMeta(tokenId, meta);
    if (meta.policy.paused) {
      this.evictInvalidatedSockets({ revokedTokenId: tokenId });
    }

    this.recordAccessLog({
      kind: "token_updated",
      authKind: "token",
      credId: tokenId,
      claimedAlias: token.label,
      outcome: "ok",
      detail: parsed.approveDeviceDid
        ? "device_approved"
        : parsed.denyDeviceDid
          ? "device_denied"
          : meta.policy.paused
            ? "paused"
            : "updated",
      tier: meta.policy.isAutomation ? "automation" : "trusted",
    });

    const tokens = this.getDecoratedTokens();
    const accessAlerts = this.computeAccessAlerts();
    this.broadcast(
      {
        type: "cell:sync",
        tokens,
        accessAlerts,
        ...(parsed.approveDeviceDid ? { approvedDeviceDid: parsed.approveDeviceDid.trim(), approvedTokenId: tokenId } : {}),
      },
      undefined,
      { adminOnly: true },
    );
    return {
      ok: true,
      status: 200,
      body: JSON.stringify({
        ok: true,
        token: this.decoratePublicToken(token),
        tokens,
        accessAlerts,
      }),
    };
  }

  async listRevokedGrants(cellId: string): Promise<string> {
    this.resolveCellId(cellId);
    return JSON.stringify({
      ok: true,
      revokedGrants: this.store.listRevokedGrants(),
    });
  }

  async revokeCapabilityGrant(
    cellId: string,
    inputJson: string,
  ): Promise<{ ok: boolean; status: number; body: string }> {
    this.resolveCellId(cellId);
    let parsed: { jti?: string; grant?: string; reason?: string; actorAlias?: string };
    try {
      parsed = JSON.parse(inputJson) as typeof parsed;
    } catch {
      return { ok: false, status: 400, body: JSON.stringify({ ok: false, error: "Invalid JSON body." }) };
    }
    const candidate = String(parsed.grant ?? parsed.jti ?? "").trim();
    const jti = extractCapabilityGrantJti(candidate);
    if (!jti) {
      return {
        ok: false,
        status: 400,
        body: JSON.stringify({
          ok: false,
          error: "Provide a valid capability grant token (scgrant_...) or grant jti to revoke.",
        }),
      };
    }
    const entry = this.store.revokeCapabilityGrant({
      jti,
      ...(typeof parsed.reason === "string" && parsed.reason.trim()
        ? { reason: parsed.reason.trim().slice(0, 200) }
        : {}),
      revokedBy: sanitizeAlias(parsed.actorAlias ?? null),
      revokedAt: new Date().toISOString(),
    });
    if (this.evictInvalidatedSockets({ revokedGrantJti: jti }) > 0) {
      this.broadcastPresence();
    }
    return {
      ok: true,
      status: 200,
      body: JSON.stringify({
        ok: true,
        revokedGrant: entry,
        revokedGrants: this.store.listRevokedGrants(),
      }),
    };
  }

  async listTokens(cellId: string): Promise<string> {
    this.resolveCellId(cellId);
    return JSON.stringify({
      accessMode: this.store.getAccessMode(),
      tokens: this.getDecoratedTokens(),
    });
  }

  async createToken(cellId: string, inputJson: string): Promise<{ ok: boolean; status: number; body: string }> {
    const id = this.resolveCellId(cellId);
    let parsed: {
      label?: string;
      scopes?: unknown;
      allowedIntents?: unknown;
      preset?: unknown;
      policy?: unknown;
      actorAlias?: string;
    };
    try {
      parsed = JSON.parse(inputJson) as typeof parsed;
    } catch {
      return { ok: false, status: 400, body: JSON.stringify({ ok: false, error: "Invalid JSON body." }) };
    }

    const label = sanitizeAlias(parsed.label ?? null);
    if (!parsed.label || !String(parsed.label).trim()) {
      return {
        ok: false,
        status: 400,
        body: JSON.stringify({ ok: false, error: "Token label is required." }),
      };
    }

    const validScopes = new Set<AccessScope>(["read", "write", "admin"]);
    const rawScopes = Array.isArray(parsed.scopes) ? parsed.scopes : ["read"];
    const scopes = Array.from(
      new Set(rawScopes.map((s) => String(s).trim()).filter((s): s is AccessScope => validScopes.has(s as AccessScope))),
    );
    if (scopes.length === 0) {
      return {
        ok: false,
        status: 400,
        body: JSON.stringify({ ok: false, error: "Select at least one valid scope (read, write, admin)." }),
      };
    }

    const allowedIntents = Array.isArray(parsed.allowedIntents)
      ? Array.from(new Set(parsed.allowedIntents.map((x) => String(x).trim()).filter(Boolean)))
      : undefined;

    const secret = generateRawAccessToken();
    const tokenHash = await hashAccessToken(secret);
    const created = this.store.createAccessToken({
      id: `tok_${crypto.randomUUID().slice(0, 12)}`,
      label,
      tokenHash,
      scopes,
      ...(allowedIntents && allowedIntents.length > 0 ? { allowedIntents } : {}),
      createdAt: new Date().toISOString(),
      createdBy: sanitizeAlias(parsed.actorAlias ?? "@owner"),
      revokedAt: null,
    });

    const policy = resolveCredentialPreset(parsed.preset, parsed.policy);
    if (Object.keys(policy).length > 0) {
      const meta = this.store.getTokenPolicyMeta(created.id);
      meta.policy = policy;
      this.store.saveTokenPolicyMeta(created.id, meta);
    }

    const state = JSON.parse(await this.getState(id)) as CellStateResponse;
    this.broadcastCellStateMessage(id, state.schema, state.projection, {
      type: "cell:sync",
      schema: state.schema,
      installedAppIds: state.installedAppIds,
      installedApps: state.installedApps,
      accessMode: state.accessMode,
      tokens: state.tokens,
      accessAlerts: state.accessAlerts,
      projection: state.projection,
      events: state.events,
      chain: state.chain,
      liveDrafts: state.liveDrafts,
    });

    return {
      ok: true,
      status: 201,
      body: JSON.stringify({
        ok: true,
        token: this.decoratePublicToken(created),
        secret,
        accessMode: state.accessMode,
        tokens: state.tokens,
      }),
    };
  }

  async revokeToken(cellId: string, tokenId: string): Promise<{ ok: boolean; status: number; body: string }> {
    const id = this.resolveCellId(cellId);
    const accessMode = this.store.getAccessMode();
    const tokens = this.store.listAccessTokens();
    const target = tokens.find((t) => t.id === tokenId && t.revokedAt === null);
    if (!target) {
      return {
        ok: false,
        status: 404,
        body: JSON.stringify({ ok: false, error: "Active token not found." }),
      };
    }

    if (accessMode !== "open" && target.scopes.includes("admin")) {
      const otherActiveAdmins = tokens.filter(
        (t) => t.id !== tokenId && t.revokedAt === null && t.scopes.includes("admin"),
      );
      if (otherActiveAdmins.length === 0) {
        return {
          ok: false,
          status: 400,
          body: JSON.stringify({
            ok: false,
            error: "Cannot revoke the last active admin token while access mode is locked.",
          }),
        };
      }
    }

    this.store.revokeAccessToken(tokenId, new Date().toISOString());
    this.evictInvalidatedSockets({ revokedTokenId: tokenId });
    this.recordAccessLog({
      kind: "token_updated",
      authKind: "token",
      credId: tokenId,
      claimedAlias: target.label,
      outcome: "ok",
      detail: "revoked",
      tier: "trusted",
    });
    const state = JSON.parse(await this.getState(id)) as CellStateResponse;
    this.broadcastCellStateMessage(id, state.schema, state.projection, {
      type: "cell:sync",
      schema: state.schema,
      installedAppIds: state.installedAppIds,
      installedApps: state.installedApps,
      accessMode: state.accessMode,
      tokens: state.tokens,
      accessAlerts: state.accessAlerts,
      projection: state.projection,
      events: state.events,
      chain: state.chain,
      liveDrafts: state.liveDrafts,
    });

    return {
      ok: true,
      status: 200,
      body: JSON.stringify({
        ok: true,
        accessMode: state.accessMode,
        tokens: state.tokens,
      }),
    };
  }

  async setAccessMode(cellId: string, modeRaw: string): Promise<{ ok: boolean; status: number; body: string }> {
    const id = this.resolveCellId(cellId);
    if (modeRaw !== "open" && modeRaw !== "public-read" && modeRaw !== "token-required") {
      return {
        ok: false,
        status: 400,
        body: JSON.stringify({
          ok: false,
          error: 'Access mode must be "open", "public-read", or "token-required".',
        }),
      };
    }
    const mode: CellAccessMode = modeRaw;

    if (mode !== "open") {
      const activeAdmins = this.store
        .listAccessTokens()
        .filter((t) => t.revokedAt === null && t.scopes.includes("admin"));
      if (activeAdmins.length === 0) {
        return {
          ok: false,
          status: 400,
          body: JSON.stringify({
            ok: false,
            error: "Create at least one active admin token before locking this workspace.",
          }),
        };
      }
    }

    this.store.setAccessMode(mode);
    if (mode === "token-required") {
      this.evictInvalidatedSockets({ requireAuthenticated: true });
    }
    const state = JSON.parse(await this.getState(id)) as CellStateResponse;
    this.broadcastCellStateMessage(id, state.schema, state.projection, {
      type: "cell:sync",
      schema: state.schema,
      installedAppIds: state.installedAppIds,
      installedApps: state.installedApps,
      accessMode: state.accessMode,
      tokens: state.tokens,
      projection: state.projection,
      events: state.events,
      chain: state.chain,
      liveDrafts: state.liveDrafts,
    });

    return {
      ok: true,
      status: 200,
      body: JSON.stringify({
        ok: true,
        accessMode: state.accessMode,
        tokens: state.tokens,
      }),
    };
  }

  async getState(cellId: string, lensJson?: string): Promise<string> {
    const id = this.resolveCellId(cellId);
    const engine = this.getEngine(id);
    const installedApps = engine.getInstalledApps();
    const installedAppIds = installedApps.map((p) => p.appId);
    const missingAppIds = engine.getMissingAppIds();
    const fullSchema = engine.schema;
    const fullProjection = engine.computeProjection();
    const accessMode = this.store.getAccessMode();
    let schema = fullSchema;
    let projection = fullProjection;
    let parsedLensAuth: {
      lens?: ScopeLensSpec;
      scopes?: AccessScope[];
      allowedIntents?: string[];
    } | null = null;
    if (lensJson && lensJson.trim()) {
      try {
        parsedLensAuth = JSON.parse(lensJson) as {
          lens?: ScopeLensSpec;
          scopes?: AccessScope[];
          allowedIntents?: string[];
        };
      } catch {
        parsedLensAuth = null;
      }
    }
    const isAdminCaller = accessMode === "open" || Boolean(parsedLensAuth?.scopes?.includes("admin"));
    const allEventsCount = this.store.getEventCount();
    const lastEv = this.store.getLastEvent();
    const unlensedTailStart =
      lastEv && allEventsCount > STATE_EVENTS_TAIL_LIMIT
        ? Math.max(0, lastEv.seq - STATE_EVENTS_TAIL_LIMIT)
        : 0;
    let events =
      parsedLensAuth?.lens && hasDataRestrictionOnLens(parsedLensAuth.lens)
        ? this.store.getAllEvents()
        : unlensedTailStart > 0 && this.store.getEventsAfter
          ? this.store.getEventsAfter(unlensedTailStart)
          : this.store.getAllEvents();
    let eventsTotal = allEventsCount;
    let envelopes = this.store.listEnvelopes();
    let liveDrafts = this.store.getAllLiveDrafts();
    let tokens = isAdminCaller ? this.getDecoratedTokens() : [];
    let accessAlerts: AccessAlertSummary | undefined = isAdminCaller ? this.computeAccessAlerts() : undefined;
    if (parsedLensAuth) {
      const lensed = projectCellThroughLens({
        schema: fullSchema,
        projection: fullProjection,
        lens: parsedLensAuth.lens,
        scopes: parsedLensAuth.scopes,
        allowedIntents: parsedLensAuth.allowedIntents,
      });
      schema = lensed.schema;
      projection = lensed.projection;
      events = filterEventsThroughLens(events, {
        fullSchema,
        lensedSchema: schema,
        lensedProjection: projection,
        lens: parsedLensAuth.lens,
      });
      if (parsedLensAuth.lens && hasDataRestrictionOnLens(parsedLensAuth.lens)) {
        eventsTotal = events.length;
      }
      envelopes = filterEnvelopesThroughLens(envelopes, {
        cellId: id,
        lensedSchema: schema,
        lensedProjection: projection,
        lens: parsedLensAuth.lens,
      });
      if (hasDataRestrictionOnLens(parsedLensAuth.lens)) {
        if (!schema.entities["collab.note"]) {
          liveDrafts = {};
        } else if (parsedLensAuth.lens?.scopeRefs !== undefined || parsedLensAuth.lens?.where !== undefined) {
          const noteBucket = projection.entities["collab.note"] ?? {};
          const filteredDrafts: Record<string, LiveDraftRecord> = {};
          for (const [nid, draft] of Object.entries(liveDrafts)) {
            if (noteBucket[nid]) filteredDrafts[nid] = draft;
          }
          liveDrafts = filteredDrafts;
        }
        if (!parsedLensAuth.scopes?.includes("admin")) {
          tokens = [];
          accessAlerts = undefined;
        }
      }
    }
    const eventsTruncated = eventsTotal > STATE_EVENTS_TAIL_LIMIT || events.length > STATE_EVENTS_TAIL_LIMIT;
    if (events.length > STATE_EVENTS_TAIL_LIMIT) {
      events = events.slice(events.length - STATE_EVENTS_TAIL_LIMIT);
    }
    const eventsBeforeSeq = eventsTruncated && events.length > 0 ? events[0].seq : null;
    const chain = await engine.verifyChain({ fromCheckpoint: true });

    const state: CellStateResponse = {
      cellId: id,
      schema,
      catalog: APP_REGISTRY.listCatalog(),
      packs: APP_PACKS,
      installedAppIds,
      installedApps,
      missingAppIds,
      accessMode,
      tokens,
      ...(accessAlerts ? { accessAlerts } : {}),
      projection,
      events,
      eventsTotal,
      eventsTruncated,
      eventsBeforeSeq,
      presence: this.getPresenceList(),
      chain,
      liveDrafts,
      envelopes,
    };
    return JSON.stringify(state);
  }

  private async executeIntentInternal(
    cellId: string,
    input: {
      intentId: string;
      payload: Record<string, unknown>;
      actor?: Partial<Principal>;
      effectiveDate?: string;
      actorPubKey?: string;
      actorSig?: string;
      idempotencyKey?: string;
      callerIsAdmin?: boolean;
      expectedSeq?: number;
      expectedHeadHash?: string;
      causality?: EventCausality;
      lens?: ScopeLensSpec;
    },
  ): Promise<{
    ok: boolean;
    deduplicated?: boolean;
    conflict?: boolean;
    expectedSeq?: number;
    expectedHeadHash?: string;
    currentSeq?: number;
    currentHeadHash?: string;
    missedEvents?: StoredEvent[];
    event?: StoredEvent;
    schema?: CompiledCellSchema;
    installedAppIds?: string[];
    installedApps?: InstalledAppPin[];
    missingAppIds?: string[];
    accessMode?: CellAccessMode;
    tokens?: PublicAccessToken[];
    projection?: CellProjection;
    chain?: ChainVerificationResult;
    envelopes?: StoredEnvelope[];
    error?: string;
    issues?: Record<string, string>;
  }> {
    return this.runSerializedWrite(async () => {
      const id = this.resolveCellId(cellId);
      const engine = createCellEngine(id, this.store);
      const accessMode = this.store.getAccessMode();
      const lockedWorkspaceNonAdmin = accessMode !== "open" && !input.callerIsAdmin;

    const actor: Principal = {
      id: input.actor?.id?.trim() || `peer:${crypto.randomUUID()}`,
      alias: sanitizeAlias(input.actor?.alias ?? null),
      role: input.actor?.role ?? "member",
      ...(input.actorPubKey || input.actor?.pubKey
        ? { pubKey: (input.actorPubKey ?? input.actor?.pubKey)?.trim() }
        : {}),
    };

    try {
      const {
        event,
        events: appendedEvents,
        projection,
        deduplicated,
      } = await engine.dispatchIntent({
        intentId: input.intentId,
        payload: input.payload ?? {},
        actor,
        effectiveDate: input.effectiveDate,
        actorPubKey: input.actorPubKey ?? input.actor?.pubKey,
        actorSig: input.actorSig,
        idempotencyKey: input.idempotencyKey,
        lockedWorkspaceNonAdmin,
        expectedSeq: input.expectedSeq,
        expectedHeadHash: input.expectedHeadHash,
        causality: input.causality,
        lens: input.lens,
        maxAgentHops: input.lens?.maxHops,
        allowExplicitEventId: false,
      });
      if (!deduplicated && input.intentId === "collab.updateNote") {
        const noteId = String(input.payload?.id ?? "").trim();
        if (noteId) {
          this.store.deleteLiveDraft(noteId);
          this.recentOps.delete(noteId);
        }
      }
      if (!deduplicated) {
        // Convenience only: sever live sockets that announced a now-revoked device ID.
        // Real enforcement is the kernel rejecting revoked signing keys on every intent.
        const { revokedDeviceIds } = engine.collectSigningKeyPosture();
        let closed = 0;
        for (const did of revokedDeviceIds) {
          closed += this.closeSocketsForDeviceId(did, "Device revoked");
        }
        if (closed > 0) this.broadcastPresence();
      }
      const isKernelEvent = event.appId === "kernel";
      const schema = engine.schema;
      const installedApps = engine.getInstalledApps();
      const installedAppIds = installedApps.map((p) => p.appId);
      const missingAppIds = engine.getMissingAppIds();
      const latestAccessMode = this.store.getAccessMode();
      const tokens = this.store.listAccessTokens().map(toPublicAccessToken);
      const chain = await engine.verifyChain({ fromCheckpoint: true });
      const liveDrafts = this.store.getAllLiveDrafts();
      const envelopes = this.store.listEnvelopes();

      if (!deduplicated) {
        this.broadcastCellStateMessage(id, schema, projection, {
          type: "cell:update",
          event,
          deltaEvents: appendedEvents,
          ...(isKernelEvent
            ? {
                schema,
                events: this.store.getAllEvents(),
                envelopes,
              }
            : {}),
          installedAppIds,
          installedApps,
          missingAppIds,
          accessMode: latestAccessMode,
          tokens,
          projection,
          chain,
          liveDrafts,
        });
        this.emitMcpCellChanges(id, {
          seq: event.seq,
          headHash: chain.headHash,
          intentId: event.intentId,
          schemaChanged:
            event.intentId === "kernel.installApp" || event.intentId === "kernel.uninstallApp",
        });
        this.scheduleArchiveAlarmIfConfigured();
      }

      return {
        ok: true,
        ...(deduplicated ? { deduplicated: true } : {}),
        event,
        schema,
        installedAppIds,
        installedApps,
        missingAppIds,
        accessMode: latestAccessMode,
        tokens,
        projection,
        chain,
        envelopes,
      };
    } catch (err) {
      if (err instanceof CausalConflictError) {
        return {
          ok: false,
          conflict: true,
          error: err.message,
          expectedSeq: err.expectedSeq,
          expectedHeadHash: err.expectedHeadHash,
          currentSeq: err.currentSeq,
          currentHeadHash: err.currentHeadHash,
          missedEvents: err.missedEvents,
        };
      }
      if (err instanceof IntentValidationError) {
        return { ok: false, error: err.message, issues: err.issues };
      }
      console.error(
        JSON.stringify({
          event: "dispatch_intent_error",
          cellId: id,
          intentId: input.intentId,
          error: err instanceof Error ? err.message : String(err),
        }),
      );
      return {
        ok: false,
        error: err instanceof Error ? err.message : "Failed to dispatch intent.",
      };
    }
    });
  }

  async dispatchIntent(
    cellId: string,
    inputJson: string,
  ): Promise<{ ok: boolean; deduplicated?: boolean; conflict?: boolean; body: string }> {
    let parsed: {
      intentId?: string;
      payload?: Record<string, unknown>;
      actor?: { id?: string; alias?: string; role?: Principal["role"]; pubKey?: string };
      effectiveDate?: string;
      actorPubKey?: string;
      actorSig?: string;
      idempotencyKey?: string;
      callerIsAdmin?: boolean;
      expectedSeq?: number;
      expectedHeadHash?: string;
      causality?: EventCausality;
      lens?: ScopeLensSpec;
    };
    try {
      parsed = JSON.parse(inputJson) as typeof parsed;
    } catch {
      return { ok: false, body: JSON.stringify({ ok: false, error: "Invalid JSON body." }) };
    }
    const res = await this.executeIntentInternal(cellId, {
      intentId: String(parsed.intentId ?? ""),
      payload: parsed.payload ?? {},
      actor: {
        id: parsed.actor?.id,
        alias: parsed.actor?.alias,
        role: parsed.actor?.role ?? "member",
        pubKey: parsed.actorPubKey ?? parsed.actor?.pubKey,
      },
      effectiveDate: parsed.effectiveDate,
      actorPubKey: parsed.actorPubKey ?? parsed.actor?.pubKey,
      actorSig: parsed.actorSig,
      idempotencyKey: parsed.idempotencyKey,
      callerIsAdmin: parsed.callerIsAdmin,
      expectedSeq: parsed.expectedSeq,
      expectedHeadHash: parsed.expectedHeadHash,
      causality: parsed.causality,
      lens: parsed.lens,
    });
    return {
      ok: res.ok,
      ...(res.deduplicated ? { deduplicated: true } : {}),
      ...(res.conflict ? { conflict: true } : {}),
      body: JSON.stringify(res),
    };
  }

  async simulateDryRun(
    cellId: string,
    inputJson: string,
  ): Promise<{ ok: boolean; status: number; body: string }> {
    const id = this.resolveCellId(cellId);
    let parsed: {
      intentId?: string;
      payload?: Record<string, unknown>;
      effectiveDate?: string;
      expectedSeq?: number;
      expectedHeadHash?: string;
      causality?: EventCausality;
      intents?: Array<{
        intentId?: string;
        payload?: Record<string, unknown>;
        effectiveDate?: string;
        expectedSeq?: number;
        expectedHeadHash?: string;
        causality?: EventCausality;
      }>;
      actor?: { id?: string; alias?: string; role?: Principal["role"] };
      callerIsAdmin?: boolean;
      lens?: ScopeLensSpec;
      allowedIntents?: string[];
      scopes?: AccessScope[];
    };
    try {
      parsed = JSON.parse(inputJson) as typeof parsed;
    } catch {
      return { ok: false, status: 400, body: JSON.stringify({ ok: false, error: "Invalid JSON body." }) };
    }
    const engine = createCellEngine(id, this.store);
    const lockedWorkspaceNonAdmin = this.store.getAccessMode() !== "open" && !parsed.callerIsAdmin;
    const actor: Principal = {
      id: parsed.actor?.id?.trim() || `peer:dry-run`,
      alias: sanitizeAlias(parsed.actor?.alias ?? "@dry-run"),
      role: parsed.callerIsAdmin ? "owner" : (parsed.actor?.role ?? "member"),
    };
    const rawList = Array.isArray(parsed.intents)
      ? parsed.intents
      : parsed.intentId
        ? [
            {
              intentId: parsed.intentId,
              payload: parsed.payload ?? {},
              effectiveDate: parsed.effectiveDate,
              expectedSeq: parsed.expectedSeq,
              expectedHeadHash: parsed.expectedHeadHash,
              causality: parsed.causality,
            },
          ]
        : [];
    const requests: DispatchIntentRequest[] = rawList.map((entry) => ({
      intentId: String(entry.intentId ?? ""),
      payload: entry.payload ?? {},
      actor,
      effectiveDate: entry.effectiveDate,
      expectedSeq: entry.expectedSeq,
      expectedHeadHash: entry.expectedHeadHash,
      causality: entry.causality,
      ...(parsed.lens ? { lens: parsed.lens } : {}),
      lockedWorkspaceNonAdmin,
    }));
    const sim = await engine.simulateIntents({ intents: requests });
    const status = sim.ok ? 200 : sim.conflict ? 409 : 400;
    if (parsed.lens && hasDataRestrictionOnLens(parsed.lens) && sim.projection) {
      const lensed = projectCellThroughLens({
        schema: engine.schema,
        projection: sim.projection,
        lens: parsed.lens,
        scopes: parsed.scopes,
        allowedIntents: parsed.allowedIntents,
      });
      const visibleEntities = new Set(Object.keys(lensed.schema.entities));
      const filteredDiffs = (sim.entityDiffs ?? []).filter((d) => visibleEntities.has(d.entityId));
      return {
        ok: sim.ok,
        status,
        body: JSON.stringify({
          ...sim,
          projection: lensed.projection,
          entityDiffs: filteredDiffs,
        }),
      };
    }
    return { ok: sim.ok, status, body: JSON.stringify(sim) };
  }

  async handleMcpPost(
    cellId: string,
    inputJson: string,
    callerJson: string,
  ): Promise<{ status: number; body: string }> {
    const id = this.resolveCellId(cellId);
    let rpc: McpJsonRpcRequest;
    let caller: {
      scopes?: AccessScope[];
      allowedIntents?: string[];
      lens?: ScopeLensSpec;
      principalAlias?: string;
      authenticated?: boolean;
    };
    try {
      rpc = JSON.parse(inputJson) as McpJsonRpcRequest;
      caller = JSON.parse(callerJson) as typeof caller;
    } catch {
      return {
        status: 400,
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: null,
          error: { code: -32700, message: "Parse error." },
        }),
      };
    }
    const scopes: AccessScope[] = Array.isArray(caller.scopes) ? caller.scopes : ["read"];
    const isAdmin = Boolean(caller.authenticated && scopes.includes("admin"));
    const actor: Principal = {
      id: `mcp:${sanitizeAlias(caller.principalAlias ?? "@mcp")}`,
      alias: sanitizeAlias(caller.principalAlias ?? "@mcp"),
      role: isAdmin ? "owner" : "member",
    };
    const engine = createCellEngine(id, this.store);
    const response = await handleCellMcpJsonRpc(
      engine,
      rpc,
      {
        scopes,
        allowedIntents: caller.allowedIntents,
        lens: caller.lens,
        actor,
        lockedWorkspaceNonAdmin: this.store.getAccessMode() !== "open" && !isAdmin,
      },
      {
        dispatchIntent: async (req) =>
          this.executeIntentInternal(id, {
            intentId: req.intentId,
            payload: req.payload,
            actor: req.actor,
            effectiveDate: req.effectiveDate,
            idempotencyKey: req.idempotencyKey,
            callerIsAdmin: isAdmin,
            expectedSeq: req.expectedSeq,
            expectedHeadHash: req.expectedHeadHash,
            causality: req.causality,
            lens: req.lens ?? caller.lens,
          }),
        federatedQuery: async ({ mounts, lens: reqLens }) => {
          const primaryState = JSON.parse(
            await this.getState(
              id,
              JSON.stringify({
                lens: caller.lens,
                scopes,
                allowedIntents: caller.allowedIntents,
              }),
            ),
          ) as CellStateResponse;
          const slices: Array<{
            cellId: string;
            schema: CompiledCellSchema;
            projection: CellProjection;
            lens?: ScopeLensSpec;
            scopes?: AccessScope[];
            allowedIntents?: string[];
          }> = [
            {
              cellId: id,
              schema: primaryState.schema,
              projection: primaryState.projection,
              lens: caller.lens,
              scopes,
              allowedIntents: caller.allowedIntents,
            },
          ];
          const restrictedCells: Array<{ cellId: string; reason: string }> = [];
          const seen = new Set<string>([id]);
          for (const mount of mounts.slice(0, 8)) {
            const mountId = normalizeTargetCellSlug(mount.cellId);
            if (!mountId || seen.has(mountId)) continue;
            seen.add(mountId);
            if (
              (caller.lens?.peers !== undefined && !matchesCellScopePattern(caller.lens.peers, mountId, id)) ||
              (caller.lens?.cells !== undefined && !matchesCellScopePattern(caller.lens.cells, mountId, id))
            ) {
              restrictedCells.push({ cellId: mountId, reason: "blocked_by_caller_lens" });
              continue;
            }
            const siblingStub = this.env.SOVEREIGN_CELL.getByName(mountId);
            const mAuth = await siblingStub.authorize(mountId, "read", mount.token ?? null);
            if (!mAuth.ok) {
              restrictedCells.push({ cellId: mountId, reason: mAuth.error ?? "unauthorized" });
              continue;
            }
            const mLensJson = JSON.stringify({
              lens: mAuth.lens,
              scopes: mAuth.scopes,
              allowedIntents: mAuth.allowedIntents,
            });
            const mState = JSON.parse(await siblingStub.getState(mountId, mLensJson)) as CellStateResponse;
            slices.push({
              cellId: mountId,
              schema: mState.schema,
              projection: mState.projection,
              lens: mAuth.lens,
              scopes: mAuth.scopes,
              allowedIntents: mAuth.allowedIntents,
            });
          }
          const merged = mergeFederatedCellViews({
            primaryCellId: id,
            cells: slices,
            compositeLens: narrowScopeLens(caller.lens, reqLens),
          });
          const entityCounts: Record<string, number> = {};
          for (const [eid, bucket] of Object.entries(merged.projection.entities)) {
            entityCounts[eid] = Object.keys(bucket).length;
          }
          return {
            ok: true,
            primaryCellId: id,
            includedCells: merged.includedCells,
            excludedByLensCells: merged.excludedByLensCells,
            restrictedCells,
            entityCounts,
            registers: merged.projection.registers,
            entities: merged.projection.entities,
          };
        },
      },
    );
    if (response === null) {
      return { status: 202, body: "" };
    }
    return { status: 200, body: JSON.stringify(response) };
  }

  async seedDemo(cellId: string, actorAlias?: string, actorId?: string): Promise<string> {
    return this.runSerializedWrite(async () => {
      const id = this.resolveCellId(cellId);
      const engine = createCellEngine(id, this.store);
      const seeded = await seedInstalledApps(engine, {
        id: actorId?.trim() || SYSTEM_ACTOR.id,
        alias: sanitizeAlias(actorAlias ?? SYSTEM_ACTOR.alias),
        role: "owner",
      });
      const state = JSON.parse(await this.getState(id)) as CellStateResponse;
      if (seeded > 0) {
        this.broadcastCellStateMessage(id, state.schema, state.projection, {
          type: "cell:sync",
          schema: state.schema,
          installedAppIds: state.installedAppIds,
          installedApps: state.installedApps,
          missingAppIds: state.missingAppIds,
          accessMode: state.accessMode,
          tokens: state.tokens,
          projection: state.projection,
          events: state.events,
          chain: state.chain,
          liveDrafts: state.liveDrafts,
        });
      }
      return JSON.stringify({ seeded, state });
    });
  }

  async installDemoSuite(
    cellId: string,
    actorAlias?: string,
    actorId?: string,
    includeSampleData = true,
  ): Promise<string> {
    return this.runSerializedWrite(async () => {
      const id = this.resolveCellId(cellId);
      const engine = createCellEngine(id, this.store);
      const result = await installDemoSuite(
        engine,
        {
          id: actorId?.trim() || SYSTEM_ACTOR.id,
          alias: sanitizeAlias(actorAlias ?? SYSTEM_ACTOR.alias),
          role: "owner",
        },
        includeSampleData,
      );
      const state = JSON.parse(await this.getState(id)) as CellStateResponse;
      if (result.installed.length > 0 || result.seeded > 0) {
        this.broadcastCellStateMessage(id, state.schema, state.projection, {
          type: "cell:sync",
          schema: state.schema,
          installedAppIds: state.installedAppIds,
          installedApps: state.installedApps,
          missingAppIds: state.missingAppIds,
          accessMode: state.accessMode,
          tokens: state.tokens,
          projection: state.projection,
          events: state.events,
          chain: state.chain,
          liveDrafts: state.liveDrafts,
        });
      }
      return JSON.stringify({ ...result, state });
    });
  }

  async installFamilySuite(
    cellId: string,
    actorAlias?: string,
    actorId?: string,
    includeSampleData = true,
  ): Promise<string> {
    return this.runSerializedWrite(async () => {
      const id = this.resolveCellId(cellId);
      const engine = createCellEngine(id, this.store);
      const result = await installFamilySuite(
        engine,
        {
          id: actorId?.trim() || SYSTEM_ACTOR.id,
          alias: sanitizeAlias(actorAlias ?? SYSTEM_ACTOR.alias),
          role: "owner",
        },
        includeSampleData,
      );
      const state = JSON.parse(await this.getState(id)) as CellStateResponse;
      if (result.installed.length > 0 || result.seeded > 0) {
        this.broadcastCellStateMessage(id, state.schema, state.projection, {
          type: "cell:sync",
          schema: state.schema,
          installedAppIds: state.installedAppIds,
          installedApps: state.installedApps,
          missingAppIds: state.missingAppIds,
          accessMode: state.accessMode,
          tokens: state.tokens,
          projection: state.projection,
          events: state.events,
          chain: state.chain,
          liveDrafts: state.liveDrafts,
        });
        this.emitMcpCellChanges(id, {
          seq: state.projection.lastSeq,
          headHash: state.chain.headHash,
          schemaChanged: result.installed.length > 0,
        });
      }
      return JSON.stringify({ ...result, state });
    });
  }

  async installPack(
    cellId: string,
    packId: string,
    actorAlias?: string,
    actorId?: string,
    includeSampleData = true,
  ): Promise<{ ok: boolean; status: number; body: string }> {
    return this.runSerializedWrite(async () => {
      const id = this.resolveCellId(cellId);
      const engine = createCellEngine(id, this.store);
      try {
        const result = await installAppPack(
          engine,
          packId,
          {
            id: actorId?.trim() || SYSTEM_ACTOR.id,
            alias: sanitizeAlias(actorAlias ?? SYSTEM_ACTOR.alias),
            role: "owner",
          },
          includeSampleData,
        );
        const state = JSON.parse(await this.getState(id)) as CellStateResponse;
        if (result.installed.length > 0 || result.seeded > 0) {
          this.broadcastCellStateMessage(id, state.schema, state.projection, {
            type: "cell:sync",
            schema: state.schema,
            catalog: state.catalog,
            packs: state.packs,
            installedAppIds: state.installedAppIds,
            installedApps: state.installedApps,
            missingAppIds: state.missingAppIds,
            accessMode: state.accessMode,
            tokens: state.tokens,
            projection: state.projection,
            events: state.events,
            chain: state.chain,
            liveDrafts: state.liveDrafts,
          });
          this.emitMcpCellChanges(id, {
            seq: state.projection.lastSeq,
            headHash: state.chain.headHash,
            schemaChanged: result.installed.length > 0,
          });
        }
        return { ok: true, status: 200, body: JSON.stringify({ ...result, state }) };
      } catch (err) {
        return {
          ok: false,
          status: 404,
          body: JSON.stringify({ ok: false, error: err instanceof Error ? err.message : String(err) }),
        };
      }
    });
  }

  async replayRegisters(cellId: string): Promise<string> {
    const id = this.resolveCellId(cellId);
    this.store.clearCheckpoint();
    const engine = createCellEngine(id, this.store);
    const schema = engine.schema;
    const installedApps = engine.getInstalledApps();
    const installedAppIds = installedApps.map((p) => p.appId);
    const missingAppIds = engine.getMissingAppIds();
    const accessMode = this.store.getAccessMode();
    const tokens = this.store.listAccessTokens().map(toPublicAccessToken);
    const projection = engine.computeProjection();
    const events = this.store.getAllEvents();
    const chain = await engine.verifyChain();
    const liveDrafts = this.store.getAllLiveDrafts();

    this.broadcastCellStateMessage(id, schema, projection, {
      type: "cell:sync",
      schema,
      installedAppIds,
      installedApps,
      missingAppIds,
      accessMode,
      tokens,
      projection,
      events,
      chain,
      liveDrafts,
    });

    return JSON.stringify({
      schema,
      installedAppIds,
      installedApps,
      missingAppIds,
      accessMode,
      tokens,
      projection,
      chain,
      replayedCount: events.length,
    });
  }

  async exportBundle(cellId: string): Promise<string> {
    const id = this.resolveCellId(cellId);
    const engine = createCellEngine(id, this.store);
    const bundle: CellExportBundle = await engine.exportBundle();
    return JSON.stringify(bundle, null, 2);
  }

  async getEvents(
    cellId: string,
    optsJson?: string,
    lensJson?: string,
  ): Promise<string> {
    const id = this.resolveCellId(cellId);
    let opts: { afterSeq?: number; beforeSeq?: number; limit?: number } = {};
    if (optsJson) {
      try {
        opts = JSON.parse(optsJson) as typeof opts;
      } catch {
        opts = {};
      }
    }
    let lens: ScopeLensSpec | undefined;
    if (lensJson) {
      try {
        lens = JSON.parse(lensJson) as ScopeLensSpec;
      } catch {
        lens = undefined;
      }
    }

    const page = this.store.getEventsPaginated(opts);
    if (!lens || !hasDataRestrictionOnLens(lens)) {
      return JSON.stringify({
        ok: true,
        cellId: id,
        ...page,
      });
    }

    const engine = createCellEngine(id, this.store);
    const fullSchema = engine.schema;
    const fullProj = engine.computeProjection();
    const lensed = projectCellThroughLens({ schema: fullSchema, projection: fullProj, lens });
    const filteredEvents = filterEventsThroughLens(page.events, {
      fullSchema,
      lensedSchema: lensed.schema,
      lensedProjection: lensed.projection,
      lens,
    });
    return JSON.stringify({
      ok: true,
      cellId: id,
      events: filteredEvents,
      hasMore: page.hasMore,
      nextAfterSeq: page.nextAfterSeq,
      totalCount: page.totalCount,
    });
  }

  async importBundle(
    cellId: string,
    bodyText: string,
  ): Promise<{ ok: boolean; status: number; body: string }> {
    return this.runSerializedWrite(async () => {
      const id = this.resolveCellId(cellId);
      let bundle: CellExportBundle;
      try {
        bundle = JSON.parse(bodyText) as CellExportBundle;
      } catch {
        return {
          ok: false,
          status: 400,
          body: JSON.stringify({ ok: false, error: "Invalid JSON bundle payload." }),
        };
      }
      const engine = createCellEngine(id, this.store);
      const res = await engine.importBundle(bundle);
      if (!res.ok) {
        return {
          ok: false,
          status: 400,
          body: JSON.stringify(res),
        };
      }
      const state = JSON.parse(await this.getState(id)) as CellStateResponse;
      if (res.importedCount > 0) {
        this.broadcastCellStateMessage(id, state.schema, state.projection, {
          type: "cell:sync",
          schema: state.schema,
          catalog: state.catalog,
          packs: state.packs,
          installedAppIds: state.installedAppIds,
          installedApps: state.installedApps,
          missingAppIds: state.missingAppIds,
          accessMode: state.accessMode,
          tokens: state.tokens,
          projection: state.projection,
          events: state.events,
          chain: state.chain,
          liveDrafts: state.liveDrafts,
        });
        this.emitMcpCellChanges(id, {
          seq: state.projection.lastSeq,
          headHash: state.chain.headHash,
          schemaChanged: true,
        });
      }
      return {
        ok: true,
        status: 200,
        body: JSON.stringify({ ...res, state }),
      };
    });
  }

  private resolveArchiveSinks(): ArchiveSink[] {
    const sinks: ArchiveSink[] = [];
    const envAny = this.env as unknown as {
      ARCHIVE_BUCKET?: R2Bucket;
      ARCHIVE_S3_CONFIG_JSON?: string;
    };
    if (envAny.ARCHIVE_BUCKET) {
      sinks.push(new R2ArchiveSink(envAny.ARCHIVE_BUCKET, { id: "r2-primary" }));
    }
    if (envAny.ARCHIVE_S3_CONFIG_JSON) {
      try {
        const parsed = JSON.parse(envAny.ARCHIVE_S3_CONFIG_JSON) as
          | S3ArchiveSinkConfig
          | S3ArchiveSinkConfig[];
        const configs = Array.isArray(parsed) ? parsed : [parsed];
        for (const cfg of configs) {
          if (cfg && cfg.endpoint && cfg.bucket && cfg.region && cfg.accessKeyId && cfg.secretAccessKey) {
            sinks.push(new S3ArchiveSink(cfg));
          }
        }
      } catch {
        // Ignore malformed optional S3 JSON config
      }
    }
    return sinks;
  }

  private scheduleArchiveAlarmIfConfigured(): void {
    if (this.resolveArchiveSinks().length === 0) return;
    // Debounce async segment replication by 15s so hot writes incur zero storage-fabric latency
    void this.ctx.storage.setAlarm(Date.now() + 15_000).catch(() => {});
  }

  async alarm(): Promise<void> {
    const id = this.resolveCellId();
    const sinks = this.resolveArchiveSinks();
    if (sinks.length === 0) return;

    const prevState = this.store.getArchiveState(id);
    const totalEvents = this.store.getEventCount();
    if (totalEvents === 0) return;

    const lastSealedSeq = prevState?.lastSealedSeq ?? 0;
    const lastEv = this.store.getLastEvent();
    const unsealedEvents =
      lastSealedSeq > 0 && this.store.getEventsAfter
        ? this.store.getEventsAfter(lastSealedSeq)
        : this.store.getAllEvents();

    const nowMs = Date.now();
    const lastScrubMs = prevState?.lastScrubAt ? Date.parse(prevState.lastScrubAt) : NaN;
    const shouldScrub = !Number.isFinite(lastScrubMs) || nowMs - lastScrubMs >= ARCHIVE_SCRUB_INTERVAL_MS;

    let sealRes: Awaited<ReturnType<typeof sealAndReplicateSegments>> | null = null;
    if (unsealedEvents.length > 0 || (lastEv && lastEv.seq > lastSealedSeq) || !prevState?.lastManifestCid) {
      sealRes = await sealAndReplicateSegments({
        cellId: id,
        events: unsealedEvents,
        sinks,
      });
    }

    const scrubRes = shouldScrub
      ? await scrubAndHealArchive({
          cellId: id,
          sinks,
          referenceIndex: sealRes?.index ?? undefined,
        })
      : null;

    if (sealRes || scrubRes) {
      const lastSeg = sealRes?.index?.segments[sealRes.index.segments.length - 1];
      this.store.saveArchiveState({
        cellId: id,
        lastSealedSeq: sealRes ? sealRes.lastSealedSeq : lastSealedSeq,
        lastManifestCid: lastSeg?.cid ?? prevState?.lastManifestCid ?? null,
        lastSealedAt:
          sealRes && sealRes.newlySealedSegments.length > 0
            ? new Date(nowMs).toISOString()
            : prevState?.lastSealedAt ?? null,
        lastScrubAt: scrubRes ? scrubRes.scrubbedAt : prevState?.lastScrubAt ?? null,
        lastScrubHealthy: scrubRes ? scrubRes.healthy : prevState?.lastScrubHealthy ?? true,
        quarantinedAt: prevState?.quarantinedAt ?? null,
        quarantinedReason: prevState?.quarantinedReason ?? null,
        sinkWatermarks: sealRes
          ? Object.fromEntries(
              sealRes.sinkStatuses.map((s) => [s.sinkId, { ok: s.ok, kind: s.kind, error: s.error ?? null }]),
            )
          : prevState?.sinkWatermarks ?? {},
      });
    }
  }

  async getArchiveStatus(cellId: string): Promise<string> {
    const id = this.resolveCellId(cellId);
    const sinks = this.resolveArchiveSinks();
    const state = this.store.getArchiveState(id);
    const totalEvents = this.store.getEventCount();
    return JSON.stringify({
      ok: true,
      cellId: id,
      configuredSinks: sinks.map((s) => ({ id: s.id, kind: s.kind })),
      totalEvents,
      archiveState: state ?? {
        cellId: id,
        lastSealedSeq: 0,
        lastManifestCid: null,
        lastSealedAt: null,
        lastScrubAt: null,
        lastScrubHealthy: true,
        quarantinedAt: null,
        quarantinedReason: null,
        sinkWatermarks: {},
      },
    });
  }

  async getAuthStatus(cellId: string): Promise<string> {
    const id = this.resolveCellId(cellId);
    return JSON.stringify({ ok: true, ...getCellAuthStatus(id, this.store) });
  }

  async runAuthOperation(
    cellId: string,
    bodyJson: string,
    rpId: string,
    origin: string,
    canWrite: boolean,
    canAdmin = false,
  ): Promise<{ status: number; body: string }> {
    return this.runSerializedWrite(async () => {
      const id = this.resolveCellId(cellId);
      const parsed = JSON.parse(bodyJson || "{}") as Record<string, unknown>;
      const envRec = this.env as unknown as Record<string, string | undefined>;
      const allowSandboxOtp = envRec.MAIL_SANDBOX_RETURN_OTP === "1";
      const res = await handleCellAuthOperation({
        cellId: id,
        body: parsed,
        store: this.store,
        rpId,
        origin,
        canWrite,
        canAdmin,
        accessMode: this.store.getAccessMode(),
        allowSandboxOtp,
        issueSessionToken: async ({ label, handle, scopes, expiresAt }) => {
          const rawSecret = generateRawAccessToken();
          const tokenHash = await hashAccessToken(rawSecret);
          const rec = {
            id: `tok_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`,
            label,
            scopes,
            tokenHash,
            createdAt: new Date().toISOString(),
            createdBy: handle,
            revokedAt: null,
            expiresAt,
          };
          this.store.createAccessToken(rec);
          return { secret: rawSecret, token: toPublicAccessToken(rec) as unknown as Record<string, unknown> };
        },
      });
      return { status: res.status, body: JSON.stringify(res.body) };
    });
  }

  async runArchiveAction(
    cellId: string,
    op: "seal" | "scrub",
  ): Promise<{ ok: boolean; status: number; body: string }> {
    const id = this.resolveCellId(cellId);
    const sinks = this.resolveArchiveSinks();
    if (sinks.length === 0) {
      return {
        ok: false,
        status: 400,
        body: JSON.stringify({
          ok: false,
          error: "No remote archive sinks configured (bind ARCHIVE_BUCKET or ARCHIVE_S3_CONFIG_JSON).",
        }),
      };
    }
    const prevState = this.store.getArchiveState(id);
    if (op === "seal") {
      const sealRes = await sealAndReplicateSegments({
        cellId: id,
        events: this.store.getAllEvents(),
        sinks,
      });
      const lastSeg = sealRes.index?.segments[sealRes.index.segments.length - 1];
      this.store.saveArchiveState({
        cellId: id,
        lastSealedSeq: sealRes.lastSealedSeq,
        lastManifestCid: lastSeg?.cid ?? prevState?.lastManifestCid ?? null,
        lastSealedAt: new Date().toISOString(),
        lastScrubAt: prevState?.lastScrubAt ?? null,
        lastScrubHealthy: prevState?.lastScrubHealthy ?? true,
        quarantinedAt: prevState?.quarantinedAt ?? null,
        quarantinedReason: prevState?.quarantinedReason ?? null,
        sinkWatermarks: Object.fromEntries(
          sealRes.sinkStatuses.map((s) => [s.sinkId, { ok: s.ok, kind: s.kind, error: s.error ?? null }]),
        ),
      });
      return { ok: true, status: 200, body: JSON.stringify({ ok: true, op: "seal", ...sealRes }) };
    }
    const scrubRes = await scrubAndHealArchive({ cellId: id, sinks });
    this.store.saveArchiveState({
      cellId: id,
      lastSealedSeq: prevState?.lastSealedSeq ?? 0,
      lastManifestCid: prevState?.lastManifestCid ?? null,
      lastSealedAt: prevState?.lastSealedAt ?? null,
      lastScrubAt: scrubRes.scrubbedAt,
      lastScrubHealthy: scrubRes.healthy,
      quarantinedAt: prevState?.quarantinedAt ?? null,
      quarantinedReason: prevState?.quarantinedReason ?? null,
      sinkWatermarks: prevState?.sinkWatermarks ?? {},
    });
    return { ok: true, status: 200, body: JSON.stringify({ ok: true, op: "scrub", ...scrubRes }) };
  }

  async deleteCell(cellId: string): Promise<{ ok: boolean; status: number; body: string }> {
    const id = this.resolveCellId(cellId);
    const rootCell = (this.env as unknown as { ROOT_CELL_ID?: string }).ROOT_CELL_ID;
    const normRoot = rootCell ? rootCell.trim().toLowerCase() : "";
    if (normRoot && id === normRoot) {
      return {
        ok: false,
        status: 403,
        body: JSON.stringify({
          ok: false,
          error: "The configured root Space is protected from deletion.",
        }),
      };
    }
    // Safe-Delete: force a final immutable archive seal across configured sinks before wiping live DO SQLite
    const sinks = this.resolveArchiveSinks();
    let finalArchiveReceipt: { lastSealedSeq: number; manifestCid: string | null } | null = null;
    if (sinks.length > 0 && this.store.getEventCount() > 0) {
      const sealed = await sealAndReplicateSegments({
        cellId: id,
        events: this.store.getAllEvents(),
        sinks,
      });
      const lastSeg = sealed.index?.segments[sealed.index.segments.length - 1];
      finalArchiveReceipt = {
        lastSealedSeq: sealed.lastSealedSeq,
        manifestCid: lastSeg?.cid ?? null,
      };
    }
    this.broadcast({ type: "cell:deleted", cellId: id }, undefined, { allowPending: true });
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.close(1000, "Workspace deleted");
      } catch {
        // Ignore already-closed sockets
      }
    }
    this.recentOps.clear();
    await this.ctx.storage.deleteAll();
    this.store.initSchema();
    console.log(
      JSON.stringify({
        event: "cell_deleted",
        cellId: id,
        ...(finalArchiveReceipt ? { finalArchiveReceipt } : {}),
      }),
    );
    return {
      ok: true,
      status: 200,
      body: JSON.stringify({
        ok: true,
        cellId: id,
        deleted: true,
        ...(finalArchiveReceipt ? { finalArchiveReceipt } : {}),
      }),
    };
  }

  // ---------- Cross-Space Signed Envelopes (Layer 6 Federation) ----------

  async listEnvelopes(cellId: string, lensJson?: string): Promise<string> {
    const id = this.resolveCellId(cellId);
    let envelopes = this.store.listEnvelopes();
    if (lensJson && lensJson.trim()) {
      try {
        const parsed = JSON.parse(lensJson) as {
          lens?: ScopeLensSpec;
          scopes?: AccessScope[];
          allowedIntents?: string[];
        };
        if (parsed.lens) {
          const engine = createCellEngine(id, this.store);
          const lensed = projectCellThroughLens({
            schema: engine.schema,
            projection: engine.computeProjection(),
            lens: parsed.lens,
            scopes: parsed.scopes,
            allowedIntents: parsed.allowedIntents,
          });
          envelopes = filterEnvelopesThroughLens(envelopes, {
            cellId: id,
            lensedSchema: lensed.schema,
            lensedProjection: lensed.projection,
            lens: parsed.lens,
          });
        }
      } catch {
        // Ignore malformed optional lens JSON
      }
    }
    return JSON.stringify({
      ok: true,
      envelopes,
    });
  }

  async prepareAndStoreOutboundEnvelope(
    cellId: string,
    inputJson: string,
    authJson?: string,
  ): Promise<{ ok: boolean; status: number; toCell?: string; wireJson?: string; body: string }> {
    const id = this.resolveCellId(cellId);

    let callerLens: ScopeLensSpec | undefined;
    if (authJson && authJson.trim()) {
      try {
        const parsedAuth = JSON.parse(authJson) as { lens?: ScopeLensSpec };
        callerLens = parsedAuth.lens;
      } catch {
        callerLens = undefined;
      }
    }

    let parsed: {
      wire?: SignedEnvelopeWire;
      toCell?: string;
      toAlias?: string;
      kind?: EnvelopeKind;
      message?: string;
      sourceEntityId?: string;
      sourceRecordId?: string;
      fromAlias?: string;
      fromActorId?: string;
      senderPubKey?: string;
    };
    try {
      parsed = JSON.parse(inputJson) as typeof parsed;
    } catch {
      return { ok: false, status: 400, body: JSON.stringify({ ok: false, error: "Invalid JSON body." }) };
    }

    const engine = createCellEngine(id, this.store);
    const proj = engine.computeProjection();

    let wire: SignedEnvelopeWire;
    if (parsed.wire && typeof parsed.wire === "object") {
      wire = parsed.wire;
      if (wire.fromCell !== id) {
        return {
          ok: false,
          status: 400,
          body: JSON.stringify({ ok: false, error: `Envelope fromCell "${wire.fromCell}" does not match "${id}".` }),
        };
      }
      if (callerLens) {
        const envCheck = checkEnvelopeAgainstLens({
          direction: "send",
          localCellId: id,
          remoteCellId: wire.toCell,
          sourceEntityId: wire.sourceEntityId,
          sourceRecordId: wire.sourceRecordId,
          fullSchema: engine.schema,
          fullProjection: proj,
          lens: callerLens,
        });
        if (!envCheck.ok) {
          return { ok: false, status: 403, body: JSON.stringify({ ok: false, error: envCheck.message }) };
        }
      }
    } else {
      const toCell = normalizeTargetCellSlug(parsed.toCell);
      if (!toCell) {
        return {
          ok: false,
          status: 400,
          body: JSON.stringify({ ok: false, error: "Enter a valid target Space handle (e.g. @northwind-hq)." }),
        };
      }
      if (toCell === id) {
        return {
          ok: false,
          status: 400,
          body: JSON.stringify({ ok: false, error: "Target Space must be different from the sending Space." }),
        };
      }
      const srcEntity = typeof parsed.sourceEntityId === "string" ? parsed.sourceEntityId.trim() : "";
      const srcRecord = typeof parsed.sourceRecordId === "string" ? parsed.sourceRecordId.trim() : "";
      if (callerLens) {
        const envCheck = checkEnvelopeAgainstLens({
          direction: "send",
          localCellId: id,
          remoteCellId: toCell,
          sourceEntityId: srcEntity || undefined,
          sourceRecordId: srcRecord || undefined,
          fullSchema: engine.schema,
          fullProjection: proj,
          lens: callerLens,
        });
        if (!envCheck.ok) {
          return { ok: false, status: 403, body: JSON.stringify({ ok: false, error: envCheck.message }) };
        }
      }
      const recData = srcEntity && srcRecord ? proj.entities[srcEntity]?.[srcRecord]?.data : undefined;
      const fromAlias = sanitizeAlias(parsed.fromAlias ?? `@${id}`);
      const spec = buildCrossSpacePayloadSpec(
        {
          fromCell: id,
          fromAlias,
          senderPubKey: parsed.senderPubKey,
          kind: parsed.kind ?? "message",
          message: parsed.message,
          sourceEntityId: srcEntity || undefined,
          sourceRecordId: srcRecord || undefined,
          recordData: recData,
        },
        APP_REGISTRY.getEnvelopeTranslators(),
      );
      wire = await createSignedEnvelope({
        fromCell: id,
        toCell,
        fromAlias,
        fromActorId: parsed.fromActorId?.trim() || `cell:${id}`,
        ...(parsed.toAlias ? { toAlias: parsed.toAlias } : {}),
        kind: spec.kind,
        summary: spec.summary,
        suggestedIntentId: spec.suggestedIntentId,
        suggestedPayload: spec.suggestedPayload,
        ...(srcEntity ? { sourceEntityId: srcEntity } : {}),
        ...(srcRecord ? { sourceRecordId: srcRecord } : {}),
        ...(parsed.senderPubKey ? { senderPubKey: parsed.senderPubKey } : {}),
      });
    }

    if (wire.toCell === id) {
      return {
        ok: false,
        status: 400,
        body: JSON.stringify({ ok: false, error: "Target Space must be different from the sending Space." }),
      };
    }

    const integrity = await verifyEnvelopeIntegrity(wire);
    if (!integrity.valid) {
      return {
        ok: false,
        status: 400,
        body: JSON.stringify({ ok: false, error: integrity.reason ?? "Invalid envelope integrity." }),
      };
    }

    const outbound: StoredEnvelope = {
      ...wire,
      direction: "outbound",
      status: "pending",
      verifiedSignature: integrity.verifiedSignature,
      acceptedEventId: null,
      resolvedAt: null,
    };
    this.store.upsertEnvelope(outbound);

    const state = JSON.parse(await this.getState(id)) as CellStateResponse;
    this.broadcastCellStateMessage(id, state.schema, state.projection, {
      type: "cell:sync",
      schema: state.schema,
      installedAppIds: state.installedAppIds,
      installedApps: state.installedApps,
      missingAppIds: state.missingAppIds,
      accessMode: state.accessMode,
      tokens: state.tokens,
      projection: state.projection,
      events: state.events,
      chain: state.chain,
      liveDrafts: state.liveDrafts,
      envelopes: state.envelopes,
    });

    return {
      ok: true,
      status: 201,
      toCell: wire.toCell,
      wireJson: JSON.stringify(wire),
      body: JSON.stringify({ ok: true, envelope: outbound, envelopes: state.envelopes }),
    };
  }

  async receiveEnvelope(
    cellId: string,
    wireJson: string,
  ): Promise<{ ok: boolean; status: number; body: string }> {
    const id = this.resolveCellId(cellId);

    let wire: SignedEnvelopeWire;
    try {
      wire = JSON.parse(wireJson) as SignedEnvelopeWire;
    } catch {
      return { ok: false, status: 400, body: JSON.stringify({ ok: false, error: "Invalid Envelope JSON." }) };
    }

    if (wire.toCell !== id) {
      return {
        ok: false,
        status: 400,
        body: JSON.stringify({ ok: false, error: `Envelope addressed to "${wire.toCell}", not "${id}".` }),
      };
    }

    const engine = createCellEngine(id, this.store);
    const contacts = Object.values(engine.computeProjection().entities["core.contact"] ?? {});
    const senderCanon = normalizeHandle(wire.fromAlias);
    const matchingContact = contacts.find(
      (c) =>
        (senderCanon && normalizeHandle(c.data?.alias) === senderCanon) ||
        normalizeTargetCellSlug(c.data?.remoteCell) === wire.fromCell,
    );
    const pinnedKey =
      typeof matchingContact?.data?.signingPubKey === "string"
        ? matchingContact.data.signingPubKey.trim()
        : undefined;

    const integrity = await verifyEnvelopeIntegrity(wire, pinnedKey);
    if (!integrity.valid) {
      return {
        ok: false,
        status: 401,
        body: JSON.stringify({ ok: false, error: integrity.reason ?? "Envelope signature verification failed." }),
      };
    }

    const existing = this.store.getEnvelope(wire.id, "inbound");
    if (!existing) {
      const pendingInbound = this.store
        .listEnvelopes()
        .filter((e) => e.direction === "inbound" && e.status === "pending");
      if (pendingInbound.length >= MAX_PENDING_INBOUND_ENVELOPES) {
        return {
          ok: false,
          status: 429,
          body: JSON.stringify({
            ok: false,
            error: "Inbound envelope queue is full. Resolve pending items before sending more.",
          }),
        };
      }
      if (!integrity.verifiedSignature) {
        const pendingUnsignedCount = pendingInbound.filter((e) => !e.verifiedSignature).length;
        if (pendingUnsignedCount >= MAX_PENDING_UNSIGNED_INBOUND_ENVELOPES) {
          return {
            ok: false,
            status: 429,
            body: JSON.stringify({
              ok: false,
              error: "Inbound unsigned envelope queue is full. Sign envelopes or resolve pending items first.",
            }),
          };
        }
      }
    }
    const stored: StoredEnvelope = {
      ...wire,
      direction: "inbound",
      status: existing?.status ?? "pending",
      verifiedSignature: integrity.verifiedSignature,
      acceptedEventId: existing?.acceptedEventId ?? null,
      resolvedAt: existing?.resolvedAt ?? null,
    };
    this.store.upsertEnvelope(stored);

    const state = JSON.parse(await this.getState(id)) as CellStateResponse;
    this.broadcastCellStateMessage(id, state.schema, state.projection, {
      type: "cell:sync",
      schema: state.schema,
      installedAppIds: state.installedAppIds,
      installedApps: state.installedApps,
      missingAppIds: state.missingAppIds,
      accessMode: state.accessMode,
      tokens: state.tokens,
      projection: state.projection,
      events: state.events,
      chain: state.chain,
      liveDrafts: state.liveDrafts,
      envelopes: state.envelopes,
    });

    return {
      ok: true,
      status: 201,
      body: JSON.stringify({ ok: true, envelope: stored }),
    };
  }

  async resolveEnvelope(
    cellId: string,
    envelopeId: string,
    inputJson: string,
  ): Promise<{ ok: boolean; status: number; body: string }> {
    return this.runSerializedWrite(async () => {
    const id = this.resolveCellId(cellId);

    let parsed: {
      action?: "accept" | "reject";
      isAdmin?: boolean;
      allowedIntents?: string[];
      lens?: ScopeLensSpec;
      actor?: { id?: string; alias?: string };
    };
    try {
      parsed = JSON.parse(inputJson) as typeof parsed;
    } catch {
      return { ok: false, status: 400, body: JSON.stringify({ ok: false, error: "Invalid JSON body." }) };
    }

    const env = this.store.getEnvelope(envelopeId, "inbound");
    if (!env) {
      return { ok: false, status: 404, body: JSON.stringify({ ok: false, error: "Inbound envelope not found." }) };
    }
    if (env.status !== "pending") {
      return {
        ok: false,
        status: 400,
        body: JSON.stringify({ ok: false, error: `Envelope is already ${env.status}.` }),
      };
    }

    const action = parsed.action === "reject" ? "reject" : "accept";
    const resolvedAt = new Date().toISOString();
    const engine = createCellEngine(id, this.store);

    if (parsed.lens) {
      const envCheck = checkEnvelopeAgainstLens({
        direction: "resolve",
        localCellId: id,
        remoteCellId: env.fromCell,
        suggestedIntentId: action === "accept" && env.kind !== "contact-card" ? env.suggestedIntentId : undefined,
        suggestedPayload: env.suggestedPayload,
        fullSchema: engine.schema,
        fullProjection: engine.computeProjection(),
        lens: parsed.lens,
      });
      if (!envCheck.ok) {
        return { ok: false, status: 403, body: JSON.stringify({ ok: false, error: envCheck.message }) };
      }
    }

    if (action === "reject") {
      const rejected: StoredEnvelope = { ...env, status: "rejected", resolvedAt };
      this.store.upsertEnvelope(rejected);
      const state = JSON.parse(await this.getState(id)) as CellStateResponse;
      this.broadcastCellStateMessage(id, state.schema, state.projection, {
        type: "cell:sync",
        schema: state.schema,
        installedAppIds: state.installedAppIds,
        installedApps: state.installedApps,
        missingAppIds: state.missingAppIds,
        accessMode: state.accessMode,
        tokens: state.tokens,
        projection: state.projection,
        events: state.events,
        chain: state.chain,
        liveDrafts: state.liveDrafts,
        envelopes: state.envelopes,
      });
      return {
        ok: true,
        status: 200,
        body: JSON.stringify({ ok: true, envelope: rejected, state }),
      };
    }

    // Accept inbound Envelope: link sender in Directory (if core is installed) & materialize local Fact
    const actor: Principal = {
      id: parsed.actor?.id?.trim() || `peer:${crypto.randomUUID()}`,
      alias: sanitizeAlias(parsed.actor?.alias ?? `@${id}`),
      role: parsed.isAdmin ? "owner" : "member",
    };

    const isIntentAllowedForCaller = (intentId: string): boolean => {
      if (requiredScopeForIntent(intentId) === "admin" && !parsed.isAdmin) return false;
      if (
        Array.isArray(parsed.allowedIntents) &&
        parsed.allowedIntents.length > 0 &&
        !matchesScopePattern(parsed.allowedIntents, intentId)
      ) {
        return false;
      }
      if (parsed.lens?.intents !== undefined && !matchesScopePattern(parsed.lens.intents, intentId)) {
        return false;
      }
      return true;
    };

    try {
      let acceptedEventId: string | null = null;
      const senderNorm = normalizeHandle(env.fromAlias);
      const partnerHandle =
        senderNorm && !["@guest", "@peer", "@bootstrap"].includes(senderNorm)
          ? senderNorm
          : `@${env.fromCell}`;

      let partnerContactId = "";
      if (engine.schema.intents["core.createContact"] && isIntentAllowedForCaller("core.createContact")) {
        const contacts = Object.values(engine.computeProjection().entities["core.contact"] ?? {});
        const existingContact =
          contacts.find((c) => normalizeHandle(c.data?.alias) === partnerHandle) ??
          contacts.find((c) => normalizeTargetCellSlug(c.data?.remoteCell) === env.fromCell);

        if (!existingContact) {
          const createdContact = await engine.dispatchIntent({
            intentId: "core.createContact",
            actor,
            payload: {
              alias: partnerHandle,
              type: "partner",
              remoteCell: `@${env.fromCell}`,
              ...(env.verifiedSignature && env.senderPubKey ? { signingPubKey: env.senderPubKey } : {}),
              notes: `Connected via Envelope from Space @${env.fromCell}.`,
            },
          });
          partnerContactId = createdContact.event.id;
          acceptedEventId = createdContact.event.id;
        } else {
          partnerContactId = existingContact.id;
          const needsLink = !existingContact.data?.remoteCell;
          const existingHasKey = Boolean(existingContact.data?.signingPubKey);
          const needsKey = Boolean(env.verifiedSignature && env.senderPubKey && !existingHasKey);
          if (
            (needsLink || needsKey) &&
            !existingHasKey &&
            engine.schema.intents["core.updateContact"] &&
            isIntentAllowedForCaller("core.updateContact")
          ) {
            const updatedContact = await engine.dispatchIntent({
              intentId: "core.updateContact",
              actor,
              payload: {
                contactId: existingContact.id,
                alias: String(existingContact.data?.alias || partnerHandle),
                type: String(existingContact.data?.type || "partner"),
                ...(existingContact.data?.email ? { email: String(existingContact.data.email) } : {}),
                ...(existingContact.data?.notes ? { notes: String(existingContact.data.notes) } : {}),
                remoteCell: String(existingContact.data?.remoteCell || `@${env.fromCell}`),
                ...(env.verifiedSignature && env.senderPubKey
                  ? { signingPubKey: String(env.senderPubKey) }
                  : {}),
              },
            });
            acceptedEventId = updatedContact.event.id;
          }
        }
      }

      if (env.kind !== "contact-card") {
        const targetIntent = env.suggestedIntentId || "";
        const safeEnvelopeIntents = APP_REGISTRY.getSafeEnvelopeIntents();
        if (targetIntent && !safeEnvelopeIntents.has(targetIntent)) {
          return {
            ok: false,
            status: 403,
            body: JSON.stringify({
              ok: false,
              error: `Inbound envelope suggestedIntentId "${targetIntent}" is not permitted.`,
            }),
          };
        }
        if (targetIntent && !isIntentAllowedForCaller(targetIntent)) {
          return {
            ok: false,
            status: 403,
            body: JSON.stringify({
              ok: false,
              error: `Caller token is not permitted to materialize intent "${targetIntent}".`,
            }),
          };
        }
        let appliedDirect = false;
        if (targetIntent && engine.schema.intents[targetIntent]) {
          const projNow = engine.computeProjection();
          const payload: Record<string, unknown> = { ...(env.suggestedPayload ?? {}) };
          let canDispatchTarget = true;

          if (targetIntent === "business.createOrder" || targetIntent === "business.recordExpense") {
            let units = Object.values(projNow.entities["business.unit"] ?? {});
            if (
              units.length === 0 &&
              engine.schema.intents["business.createUnit"] &&
              isIntentAllowedForCaller("business.createUnit")
            ) {
              await engine.dispatchIntent({
                intentId: "business.createUnit",
                actor,
                payload: {
                  alias: `@${id}-ops`,
                  unitKind: "warehouse",
                  unitCurrency: "USD",
                  stewardAlias: actor.alias,
                },
              });
              units = Object.values(engine.computeProjection().entities["business.unit"] ?? {});
            }
            if (!payload.unitRef && units[0]) {
              payload.unitRef = units[0].id;
            }
            if (targetIntent === "business.createOrder") {
              payload.counterpartyRef = partnerContactId || partnerHandle;
            } else {
              payload.vendorRef = partnerContactId || partnerHandle;
            }
            payload.__autoCreateHandle = true;
          } else if (targetIntent === "trade.createListing") {
            payload.participantRef = partnerContactId || partnerHandle;
            payload.__autoCreateHandle = true;
          } else if (targetIntent === "tour.createBooking") {
            payload.guestRef = partnerContactId || partnerHandle;
            payload.guestAlias = payload.guestAlias || partnerHandle;
            payload.guestCell = payload.guestCell || `@${env.fromCell}`;
            const stops = Object.values(projNow.entities["tour.stop"] ?? {}).filter((s) => s.data?.archived !== true);
            const rawStopRef = typeof payload.stopRef === "string" ? payload.stopRef : "";
            const hasMatchingStop =
              rawStopRef && stops.some((s) => s.id === rawStopRef || normalizeHandle(s.data?.alias, "#") === normalizeHandle(rawStopRef, "#"));
            if (!hasMatchingStop) {
              if (stops[0]) payload.stopRef = stops[0].id;
              else canDispatchTarget = false;
            }
          } else if (targetIntent === "tour.createStop") {
            payload.hostCell = payload.hostCell || `@${env.fromCell}`;
            payload.stewardAlias = payload.stewardAlias || partnerHandle;
            const legs = Object.values(projNow.entities["tour.leg"] ?? {}).filter((l) => l.data?.archived !== true);
            const rawLegRef = typeof payload.legRef === "string" ? payload.legRef : "";
            const hasMatchingLeg =
              rawLegRef && legs.some((l) => l.id === rawLegRef || normalizeHandle(l.data?.alias, "#") === normalizeHandle(rawLegRef, "#"));
            if (!hasMatchingLeg) {
              if (legs[0]) payload.legRef = legs[0].id;
              else canDispatchTarget = false;
            }
          } else if (targetIntent === "tour.createHostInvite") {
            payload.inviterAlias = payload.inviterAlias || partnerHandle;
            payload.targetCell = payload.targetCell || `@${env.fromCell}`;
          }

          if (canDispatchTarget) {
            const applied = await engine.dispatchIntent({
              intentId: targetIntent,
              payload,
              actor,
            });
            acceptedEventId = applied.event.id;
            appliedDirect = true;
          }
        }

        if (!appliedDirect) {
          const sp = env.suggestedPayload ?? {};
          const detailLines = [
            `[Accepted ${env.kind} Envelope from ${partnerHandle} · @${env.fromCell}] ${env.summary}`,
            ...(typeof sp.content === "string" && sp.content.trim() ? [``, sp.content.trim()] : []),
            ...(typeof sp.arrivalSecrets === "string" && sp.arrivalSecrets.trim() ? [`Arrival: ${sp.arrivalSecrets.trim()}`] : []),
            ...(typeof sp.notes === "string" && sp.notes.trim() ? [sp.notes.trim()] : []),
            ...(env.sourceEntityId && env.sourceRecordId
              ? [`[[embed:@${env.fromCell}/${env.sourceEntityId}:${env.sourceRecordId}]]`]
              : []),
          ];
          const fallbackBody = detailLines.join("\n");
          const preferNote = env.kind !== "message";
          const canNote = Boolean(engine.schema.intents["collab.createNote"] && isIntentAllowedForCaller("collab.createNote"));
          const canChat = Boolean(engine.schema.intents["chat.sendMessage"] && isIntentAllowedForCaller("chat.sendMessage"));
          const canComment = Boolean(partnerContactId && engine.schema.intents["core.addComment"] && isIntentAllowedForCaller("core.addComment"));

          if (preferNote && canNote) {
            const noteRes = await engine.dispatchIntent({
              intentId: "collab.createNote",
              actor,
              payload: {
                alias: `#env-${env.kind}-${env.id.slice(-6)}`,
                content: fallbackBody,
              },
            });
            acceptedEventId = noteRes.event.id;
          } else if (canChat) {
            const msgRes = await engine.dispatchIntent({
              intentId: "chat.sendMessage",
              actor,
              payload: {
                roomKey: partnerContactId ? `record:core.contact:${partnerContactId}` : "#general",
                roomLabel: partnerHandle,
                scopeKind: partnerContactId ? "record" : "workspace",
                ...(partnerContactId ? { targetEntityId: "core.contact", targetRecordId: partnerContactId } : {}),
                kind: "message",
                body: fallbackBody,
              },
            });
            acceptedEventId = msgRes.event.id;
          } else if (canNote) {
            const noteRes = await engine.dispatchIntent({
              intentId: "collab.createNote",
              actor,
              payload: {
                alias: `#env-${env.kind}-${env.id.slice(-6)}`,
                content: fallbackBody,
              },
            });
            acceptedEventId = noteRes.event.id;
          } else if (canComment) {
            const cmRes = await engine.dispatchIntent({
              intentId: "core.addComment",
              actor,
              payload: {
                targetEntityId: "core.contact",
                targetRecordId: partnerContactId,
                body: fallbackBody,
              },
            });
            acceptedEventId = cmRes.event.id;
          }
        }
      }

      const accepted: StoredEnvelope = {
        ...env,
        status: "accepted",
        acceptedEventId,
        resolvedAt,
      };
      this.store.upsertEnvelope(accepted);

      const state = JSON.parse(await this.getState(id)) as CellStateResponse;
      this.broadcastCellStateMessage(id, state.schema, state.projection, {
        type: "cell:sync",
        schema: state.schema,
        installedAppIds: state.installedAppIds,
        installedApps: state.installedApps,
        missingAppIds: state.missingAppIds,
        accessMode: state.accessMode,
        tokens: state.tokens,
        projection: state.projection,
        events: state.events,
        chain: state.chain,
        liveDrafts: state.liveDrafts,
        envelopes: state.envelopes,
      });

      return {
        ok: true,
        status: 200,
        body: JSON.stringify({ ok: true, envelope: accepted, state }),
      };
    } catch (err) {
      return {
        ok: false,
        status: 400,
        body: JSON.stringify({
          ok: false,
          error: err instanceof Error ? err.message : "Failed to materialize accepted envelope.",
        }),
      };
    }
    });
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/__mcp_sse") {
      const cellId = this.resolveCellId(url.searchParams.get("cellId") ?? "demo");
      const rawToken = extractBearerToken(
        request.headers.get("Authorization"),
        request.headers.get("X-Cell-Token"),
        url.searchParams.get("token"),
      );
      const auth = await evaluateAccess({
        accessMode: this.store.getAccessMode(),
        requiredScope: "read",
        rawToken,
        tokens: this.store.listAccessTokens(),
        cellId,
        trustedIssuerPubKeys:
          rawToken && rawToken.trim().startsWith("scgrant_")
            ? this.getTrustedGrantIssuerPubKeys(cellId)
            : undefined,
        revokedGrantIds:
          rawToken && rawToken.trim().startsWith("scgrant_")
            ? this.store.listRevokedGrantIds()
            : undefined,
      });
      if (!auth.ok) {
        return new Response(JSON.stringify({ ok: false, error: auth.error }), {
          status: auth.status ?? 401,
          headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
        });
      }
      const enc = new TextEncoder();
      let streamController: ReadableStreamDefaultController<Uint8Array> | null = null;
      const stream = new ReadableStream<Uint8Array>({
        start: (controller) => {
          streamController = controller;
          this.mcpSseControllers.add(controller);
          const engine = createCellEngine(cellId, this.store);
          const last = this.store.getLastEvent();
          const ready = {
            jsonrpc: "2.0",
            method: "notifications/resources/updated",
            params: {
              uri: `cell://${cellId}/state/summary`,
              _meta: {
                seq: last ? last.seq : 0,
                installedAppIds: engine.getInstalledAppIds(),
              },
            },
          };
          controller.enqueue(enc.encode(`event: endpoint\ndata: /api/cells/${cellId}/mcp\n\n`));
          controller.enqueue(enc.encode(`event: message\ndata: ${JSON.stringify(ready)}\n\n`));
        },
        cancel: () => {
          if (streamController) this.mcpSseControllers.delete(streamController);
        },
      });
      return new Response(stream, {
        status: 200,
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
        },
      });
    }

    const upgradeHeader = request.headers.get("Upgrade");
    if (!upgradeHeader || upgradeHeader.toLowerCase() !== "websocket") {
      return new Response("Expected Upgrade: websocket", { status: 426 });
    }
    const cellIdParam = url.searchParams.get("cellId") ?? url.pathname.split("/").pop() ?? "demo";
    const cellId = this.resolveCellId(cellIdParam);

    const rawColo = (request as Request & { cf?: { colo?: unknown } }).cf?.colo;
    const colo =
      typeof rawColo === "string" && /^[A-Z]{2,6}$/.test(rawColo.trim())
        ? rawColo.trim()
        : undefined;
    const deviceId = sanitizeDeviceId(url.searchParams.get("deviceId"));
    const tabId = sanitizeTabId(url.searchParams.get("tabId"));
    const platformLabel = sanitizePlatformLabel(url.searchParams.get("platform"));
    const formFactor = sanitizeFormFactor(url.searchParams.get("form"));
    const activeView = sanitizeView(url.searchParams.get("view"));

    const rawToken = extractBearerToken(
      request.headers.get("Authorization"),
      request.headers.get("X-Cell-Token"),
      url.searchParams.get("token"),
    );
    const auth = await evaluateAccess({
      accessMode: this.store.getAccessMode(),
      requiredScope: "read",
      rawToken,
      tokens: this.store.listAccessTokens(),
      cellId,
      trustedIssuerPubKeys:
        rawToken && rawToken.trim().startsWith("scgrant_")
          ? this.getTrustedGrantIssuerPubKeys(cellId)
          : undefined,
      revokedGrantIds:
        rawToken && rawToken.trim().startsWith("scgrant_")
          ? this.store.listRevokedGrantIds()
          : undefined,
    });
    if (!auth.ok) {
      this.recordAccessLog({
        kind: "auth_fail",
        authKind: rawToken ? (rawToken.trim().startsWith("scgrant_") ? "grant" : "token") : "none",
        claimedAlias: sanitizeAlias(url.searchParams.get("alias")),
        clientKind: url.searchParams.get("mode") === "mcp" ? "script" : "browser",
        platformLabel: platformLabel ?? null,
        colo: colo ?? null,
        outcome: "denied",
        detail: auth.error ?? "ws_unauthorized",
        tier: "unknown",
      });
      return new Response(JSON.stringify({ ok: false, error: auth.error }), {
        status: auth.status ?? 401,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store",
        },
      });
    }

    let pendingApproval = false;
    let isAutomation = url.searchParams.get("mode") === "mcp";
    if (auth.tokenId) {
      const meta = this.store.getTokenPolicyMeta(auth.tokenId);
      if (meta.policy.isAutomation) isAutomation = true;
      const pRes = evaluateCredentialPolicy(meta, { deviceDid: deviceId, isRedeem: false });
      if (!pRes.ok) {
        if (pRes.pendingApproval) {
          pendingApproval = true;
        } else {
          this.recordAccessLog({
            kind: "policy_denied",
            authKind: "token",
            credId: auth.tokenId,
            claimedAlias: auth.principalAlias ?? sanitizeAlias(url.searchParams.get("alias")),
            verifiedDid: deviceId ?? null,
            clientKind: isAutomation ? "script" : "browser",
            platformLabel: platformLabel ?? null,
            colo: colo ?? null,
            outcome: "denied",
            detail: pRes.code ?? "ws_policy_denied",
            tier: "unknown",
          });
          return new Response(JSON.stringify({ ok: false, error: pRes.error, code: pRes.code }), {
            status: pRes.status ?? 403,
            headers: {
              "Content-Type": "application/json; charset=utf-8",
              "Cache-Control": "no-store",
            },
          });
        }
      } else {
        this.store.recordTokenUse(auth.tokenId, { deviceDid: deviceId, colo, incrementUse: false });
      }
    }

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    this.evictSameTabGhostSockets(server, deviceId, tabId, activeView === "mounted");
    this.ctx.acceptWebSocket(server);

    const wsNonce = generateWsChallengeNonce();
    const wsNonceIssuedAt = new Date().toISOString();

    const attachment: WsAttachment = {
      sessionId: crypto.randomUUID(),
      cellId,
      alias: sanitizeAlias(
        auth.authenticated && auth.principalAlias
          ? auth.principalAlias
          : url.searchParams.get("alias") ?? auth.principalAlias ?? null,
      ),
      color: sanitizeColor(url.searchParams.get("color")),
      activeView,
      activeNoteId: null,
      connectedAt: wsNonceIssuedAt,
      ...(deviceId ? { deviceId } : {}),
      ...(tabId ? { tabId } : {}),
      ...(platformLabel ? { platformLabel } : {}),
      ...(formFactor ? { formFactor } : {}),
      ...(colo ? { colo } : {}),
      authenticated: Boolean(auth.authenticated),
      ...(auth.tokenId ? { tokenId: auth.tokenId } : {}),
      ...(auth.grantJti ? { grantJti: auth.grantJti } : {}),
      grantedScopes: auth.scopes,
      allowedIntents: auth.allowedIntents,
      ...(auth.lens ? { lens: auth.lens } : {}),
      mcpClient: url.searchParams.get("mode") === "mcp",
      isAutomation,
      pendingApproval,
      deviceVerified: false,
      wsNonce,
      wsNonceIssuedAt,
    };
    server.serializeAttachment(attachment);

    // Send hibernation-safe ECDSA challenge immediately on connect
    server.send(
      JSON.stringify({
        type: "auth:challenge",
        nonce: wsNonce,
        cellId,
      }),
    );

    this.recordAccessLog({
      kind: "ws_connect",
      authKind: auth.grantJti ? "grant" : auth.tokenId ? "token" : "open",
      credId: auth.tokenId ?? auth.grantJti ?? null,
      claimedAlias: attachment.alias,
      verifiedDid: null,
      deviceVerified: false,
      clientKind: isAutomation ? "script" : "browser",
      platformLabel: platformLabel ?? null,
      colo: colo ?? null,
      outcome: pendingApproval ? "pending" : "ok",
      tier: pendingApproval ? "pending" : isAutomation ? "automation" : "unknown",
    });

    if (pendingApproval) {
      server.send(
        JSON.stringify({
          type: "auth:pending",
          sessionId: attachment.sessionId,
          tokenId: auth.tokenId,
          message: "Waiting for workspace admin approval for this device.",
        }),
      );
    } else {
      const state = JSON.parse(
        await this.getState(cellId, this.buildAttachmentLensJson(attachment)),
      ) as CellStateResponse;
      server.send(
        JSON.stringify({
          type: "cell:init",
          sessionId: attachment.sessionId,
          ...state,
        }),
      );
    }

    this.broadcastPresence();

    return new Response(null, {
      status: 101,
      webSocket: client,
    });
  }

  async webSocketMessage(ws: WebSocket, rawMessage: ArrayBuffer | string): Promise<void> {
    const att = ws.deserializeAttachment() as WsAttachment | null;
    if (!att) return;

    const text = typeof rawMessage === "string" ? rawMessage : new TextDecoder().decode(rawMessage);
    if (text === "ping") {
      ws.send("pong");
      return;
    }

    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(text) as Record<string, unknown>;
    } catch {
      ws.send(JSON.stringify({ type: "error", error: "Invalid JSON message." }));
      return;
    }

    const msgType = String(msg.type ?? "");

    if (msgType === "auth:prove") {
      if (!att.wsNonce) return;
      const proof = await verifyWsDeviceProof({
        cellId: att.cellId,
        nonce: att.wsNonce,
        nonceIssuedAt: att.wsNonceIssuedAt,
        pubKey: String(msg.pubKey ?? ""),
        sig: String(msg.sig ?? ""),
      });
      if (!proof.ok || !proof.did || !proof.pubKey) {
        this.recordAccessLog({
          kind: "auth_fail",
          authKind: "signed_key",
          credId: att.tokenId ?? att.grantJti ?? null,
          claimedAlias: att.alias,
          clientKind: "browser",
          platformLabel: att.platformLabel ?? null,
          colo: att.colo ?? null,
          outcome: "denied",
          detail: "bad_ws_sig",
          tier: "unknown",
        });
        ws.send(JSON.stringify({ type: "auth:verified", ok: false, error: proof.error }));
        return;
      }

      const posture = createCellEngine(att.cellId, this.store).collectSigningKeyPosture();
      const isRevoked = posture.revoked.includes(proof.pubKey);
      const isTrusted = !isRevoked && posture.trusted.includes(proof.pubKey);
      if (isRevoked) {
        this.recordAccessLog({
          kind: "auth_fail",
          authKind: "signed_key",
          credId: att.tokenId ?? att.grantJti ?? null,
          claimedAlias: att.alias,
          verifiedDid: proof.did,
          clientKind: "browser",
          platformLabel: att.platformLabel ?? null,
          colo: att.colo ?? null,
          outcome: "denied",
          detail: "revoked_key",
          tier: "unknown",
        });
        ws.close(4003, "Device key revoked");
        return;
      }

      const nextTabId = sanitizeTabId(msg.tabId) ?? att.tabId;
      const nextPlatform = sanitizePlatformLabel(msg.platformLabel) ?? att.platformLabel;
      const nextForm = sanitizeFormFactor(msg.formFactor) ?? att.formFactor;
      const updated: WsAttachment = {
        ...att,
        deviceId: proof.did,
        verifiedDeviceDid: proof.did,
        verifiedPubKey: proof.pubKey,
        deviceVerified: true,
        wsNonce: undefined,
        wsNonceIssuedAt: undefined,
        ...(nextTabId ? { tabId: nextTabId } : {}),
        ...(nextPlatform ? { platformLabel: nextPlatform } : {}),
        ...(nextForm ? { formFactor: nextForm } : {}),
      };

      // If this socket was using a token with Waiting Room policy, record proof and check approval
      if (updated.tokenId) {
        const meta = this.store.getTokenPolicyMeta(updated.tokenId);
        const pRes = evaluateCredentialPolicy(meta, {
          deviceDid: proof.did,
          isTrustedDevice: isTrusted,
          isRedeem: false,
        });
        if (!pRes.ok && pRes.pendingApproval) {
          updated.pendingApproval = true;
        } else if (pRes.ok && updated.pendingApproval) {
          updated.pendingApproval = false;
          ws.serializeAttachment(updated);
          const initState = JSON.parse(
            await this.getState(att.cellId, this.buildAttachmentLensJson(updated)),
          ) as CellStateResponse;
          ws.send(JSON.stringify({ type: "cell:init", sessionId: updated.sessionId, ...initState }));
        }
      }

      ws.serializeAttachment(updated);
      this.evictSameTabGhostSockets(ws, proof.did, nextTabId, updated.activeView === "mounted");
      ws.send(
        JSON.stringify({
          type: "auth:verified",
          ok: true,
          deviceDid: proof.did,
          trusted: isTrusted,
          pendingApproval: Boolean(updated.pendingApproval),
        }),
      );
      this.broadcastPresence();
      return;
    }

    // Block all state-bearing or mutation WS messages while a socket is in the Waiting Room
    if (att.pendingApproval && msgType !== "presence:set") {
      ws.send(
        JSON.stringify({
          type: "auth:pending",
          sessionId: att.sessionId,
          tokenId: att.tokenId,
          message: "Waiting for workspace admin approval for this device.",
        }),
      );
      return;
    }

    if (msg.jsonrpc === "2.0" && typeof msg.method === "string") {
      if (!this.isWsAttachmentAuthorized(ws, att)) return;
      if (!att.mcpClient) {
        ws.serializeAttachment({ ...att, mcpClient: true });
      }
      const res = await this.handleMcpPost(
        att.cellId,
        JSON.stringify(msg),
        JSON.stringify({
          scopes: att.grantedScopes ?? ["read"],
          allowedIntents: att.allowedIntents,
          lens: att.lens,
          principalAlias: att.alias,
          authenticated: Boolean(att.authenticated),
        }),
      );
      if (res.body) ws.send(res.body);
      return;
    }

    if (msgType === "presence:set") {
      if (!this.isWsAttachmentAuthorized(ws, att)) return;
      const legacyAtt = att as WsAttachment & { userName?: string };
      const nextDeviceId = sanitizeDeviceId(msg.deviceId) ?? att.deviceId;
      const nextTabId = sanitizeTabId(msg.tabId) ?? att.tabId;
      const nextPlatform = sanitizePlatformLabel(msg.platformLabel) ?? att.platformLabel;
      const nextForm = sanitizeFormFactor(msg.formFactor) ?? att.formFactor;
      const nextView = msg.activeView !== undefined ? sanitizeView(String(msg.activeView)) : att.activeView;
      const updated: WsAttachment = {
        ...att,
        alias:
          msg.alias !== undefined
            ? sanitizeAlias(String(msg.alias))
            : sanitizeAlias(legacyAtt.alias ?? legacyAtt.userName ?? null),
        color: msg.color !== undefined ? sanitizeColor(String(msg.color)) : att.color,
        activeView: nextView,
        activeNoteId:
          msg.activeNoteId === null
            ? null
            : typeof msg.activeNoteId === "string"
              ? msg.activeNoteId.slice(0, 64)
              : att.activeNoteId,
        ...(nextDeviceId ? { deviceId: nextDeviceId } : {}),
        ...(nextTabId ? { tabId: nextTabId } : {}),
        ...(nextPlatform ? { platformLabel: nextPlatform } : {}),
        ...(nextForm ? { formFactor: nextForm } : {}),
      };
      ws.serializeAttachment(updated);
      this.evictSameTabGhostSockets(ws, nextDeviceId, nextTabId, nextView === "mounted");
      this.broadcastPresence();
      return;
    }

    if (msgType === "ephemeral:signal") {
      if (!this.isWsAttachmentAuthorized(ws, att)) return;
      const topic = String(msg.topic ?? "").trim().slice(0, 64);
      if (!topic) return;
      const roomKey = String(msg.roomKey ?? "#general").slice(0, 128);
      const payload =
        msg.payload && typeof msg.payload === "object" ? (msg.payload as Record<string, unknown>) : {};
      this.broadcast(
        {
          type: "ephemeral:signal",
          topic,
          roomKey,
          payload,
          sessionId: att.sessionId,
          alias: att.alias,
          color: att.color,
          at: new Date().toISOString(),
        },
        ws,
      );
      return;
    }

    if (msgType === "chat:typing") {
      if (!this.isWsAttachmentAuthorized(ws, att)) return;
      const roomKey = String(msg.roomKey ?? "#general").slice(0, 128);
      const typing = Boolean(msg.typing);
      const at = new Date().toISOString();
      this.broadcast(
        {
          type: "ephemeral:signal",
          topic: "chat:typing",
          roomKey,
          payload: { typing },
          sessionId: att.sessionId,
          alias: att.alias,
          color: att.color,
          at,
        },
        ws,
      );
      this.broadcast(
        {
          type: "chat:typing",
          sessionId: att.sessionId,
          alias: att.alias,
          color: att.color,
          roomKey,
          typing,
          at,
        },
        ws,
      );
      return;
    }

    if (msgType === "collab:signal") {
      if (!this.isWsAttachmentAuthorized(ws, att)) return;
      this.broadcast(
        {
          type: "collab:signal",
          sessionId: att.sessionId,
          alias: att.alias,
          color: att.color,
          noteId: typeof msg.noteId === "string" ? msg.noteId.slice(0, 64) : null,
          field: typeof msg.field === "string" ? msg.field.slice(0, 32) : "content",
          typing: Boolean(msg.typing),
          at: new Date().toISOString(),
        },
        ws,
      );
      return;
    }

    if (msgType === "collab:patch") {
      if (!this.isWsAttachmentAuthorized(ws, att)) return;
      const wsScopes = att.grantedScopes ?? ["read", "write", "admin"];
      if (!hasRequiredScope(wsScopes, "write")) {
        ws.send(JSON.stringify({ type: "error", error: 'Write scope required to edit live notes.' }));
        return;
      }
      const patchEngine = this.getEngine(att.cellId);
      const patchSchema = patchEngine.schema;
      if (!patchSchema.entities["collab.note"]) return;
      let lazyPatchProj: ReturnType<typeof patchEngine.computeProjection> | null = null;
      const getPatchProjection = () => {
        if (!lazyPatchProj) lazyPatchProj = patchEngine.computeProjection();
        return lazyPatchProj;
      };
      const noteId = typeof msg.noteId === "string" ? msg.noteId.trim().slice(0, 64) : "";
      const field: "alias" | "content" = msg.field === "alias" ? "alias" : "content";
      const rawOp = (msg.op ?? {}) as Record<string, unknown>;
      if (!noteId || typeof rawOp.ins !== "string") return;
      if (
        Array.isArray(att.allowedIntents) &&
        att.allowedIntents.length > 0 &&
        !matchesScopePattern(att.allowedIntents, "collab.updateNote")
      ) {
        ws.send(JSON.stringify({ type: "error", error: "Token is not permitted to edit notes." }));
        return;
      }
      if (att.lens) {
        const lensCheck = checkIntentAgainstLens(
          { intentId: "collab.updateNote", payload: { id: noteId } },
          patchSchema,
          getPatchProjection().entities,
          att.lens,
        );
        if (!lensCheck.ok) {
          ws.send(JSON.stringify({ type: "error", error: lensCheck.message }));
          return;
        }
      }

      const baseRev = Number.isFinite(Number(msg.baseRev)) ? Math.max(0, Math.trunc(Number(msg.baseRev))) : 0;
      let op: TextPatchOp = {
        start: Number.isFinite(Number(rawOp.start)) ? Math.max(0, Math.trunc(Number(rawOp.start))) : 0,
        delCount: Number.isFinite(Number(rawOp.delCount)) ? Math.max(0, Math.trunc(Number(rawOp.delCount))) : 0,
        ins: rawOp.ins.slice(0, MAX_CONTENT_CHARS),
      };

      let draft = this.store.getLiveDraft(noteId);
      if (!draft) {
        const committed = getPatchProjection().entities["collab.note"]?.[noteId];
        draft = {
          noteId,
          alias: String(committed?.data.alias ?? "#note"),
          content: String(committed?.data.content ?? ""),
          rev: 0,
          updatedBy: att.alias,
          updatedAt: new Date().toISOString(),
        };
      }

      const history = (this.recentOps.get(noteId) ?? draft.recentOps ?? []).slice();
      for (const item of history) {
        if (item.rev > baseRev && item.field === field) {
          op = transformPatch(op, item.op, att.sessionId < (item.sessionId ?? ""));
        }
      }

      const maxLen = field === "alias" ? MAX_ALIAS_CHARS : MAX_CONTENT_CHARS;
      const rawNextText = applyTextPatch(draft[field], op);
      const nextText = rawNextText.slice(0, maxLen);
      const updatedAt = new Date().toISOString();
      const nextRev = draft.rev + 1;

      history.push({ rev: nextRev, field, op, sessionId: att.sessionId });
      if (history.length > MAX_RECENT_OPS) {
        history.splice(0, history.length - MAX_RECENT_OPS);
      }
      this.recentOps.set(noteId, history);

      const nextDraft: LiveDraftRecord = {
        noteId,
        alias: field === "alias" ? nextText : draft.alias,
        content: field === "content" ? nextText : draft.content,
        rev: nextRev,
        updatedBy: att.alias,
        updatedAt,
        recentOps: history,
      };

      this.store.upsertLiveDraft(nextDraft);

      const rawCaret = (msg.caret ?? null) as Record<string, unknown> | null;
      const caret = rawCaret
        ? {
            pos: Number.isFinite(Number(rawCaret.pos)) ? Math.max(0, Math.trunc(Number(rawCaret.pos))) : 0,
            line: Number.isFinite(Number(rawCaret.line)) ? Math.max(1, Math.trunc(Number(rawCaret.line))) : 1,
            col: Number.isFinite(Number(rawCaret.col)) ? Math.max(1, Math.trunc(Number(rawCaret.col))) : 1,
          }
        : null;

      const patchBroadcastJson = JSON.stringify({
        type: "collab:patch",
        noteId,
        field,
        op,
        rev: nextDraft.rev,
        noteAlias: nextDraft.alias,
        content: nextDraft.content,
        sessionId: att.sessionId,
        alias: att.alias,
        color: att.color,
        caret,
        updatedAt,
      });
      for (const peerWs of this.ctx.getWebSockets()) {
        if (peerWs === ws) continue;
        const peerAtt = peerWs.deserializeAttachment() as WsAttachment | null;
        if (peerAtt?.pendingApproval) continue;
        if (peerAtt?.lens && hasDataRestrictionOnLens(peerAtt.lens)) {
          const peerLensed = projectCellThroughLens({
            schema: patchSchema,
            projection: getPatchProjection(),
            lens: peerAtt.lens,
            scopes: peerAtt.grantedScopes,
            allowedIntents: peerAtt.allowedIntents,
          });
          if (!peerLensed.schema.entities["collab.note"]) continue;
          if (
            (peerAtt.lens.scopeRefs !== undefined || peerAtt.lens.where !== undefined) &&
            !peerLensed.projection.entities["collab.note"]?.[noteId]
          ) {
            continue;
          }
        }
        try {
          peerWs.send(patchBroadcastJson);
        } catch {
          // ignore closing socket
        }
      }

      ws.send(
        JSON.stringify({
          type: "collab:ack",
          noteId,
          rev: nextDraft.rev,
          updatedAt,
        }),
      );
      return;
    }

    if (msgType === "intent:dispatch") {
      const requestId = typeof msg.requestId === "string" ? msg.requestId : undefined;
      if (!this.isWsAttachmentAuthorized(ws, att)) {
        ws.send(
          JSON.stringify({
            type: "intent:ack",
            requestId,
            ok: false,
            error: "Session authorization is no longer valid.",
          }),
        );
        return;
      }
      const intentId = String(msg.intentId ?? "");
      const wsScopes = att.grantedScopes ?? [];
      const needed = requiredScopeForIntent(intentId);
      if (!hasRequiredScope(wsScopes, needed)) {
        ws.send(
          JSON.stringify({
            type: "intent:ack",
            requestId,
            ok: false,
            error: `Token scope insufficient. Requires "${needed}" scope.`,
          }),
        );
        return;
      }
      if (
        att.allowedIntents &&
        att.allowedIntents.length > 0 &&
        !wsScopes.includes("admin") &&
        !matchesScopePattern(att.allowedIntents, intentId)
      ) {
        ws.send(
          JSON.stringify({
            type: "intent:ack",
            requestId,
            ok: false,
            error: `Token is not permitted to dispatch intent "${intentId}".`,
          }),
        );
        return;
      }
      if (
        att.lens?.intents &&
        att.lens.intents.length > 0 &&
        !matchesScopePattern(att.lens.intents, intentId)
      ) {
        ws.send(
          JSON.stringify({
            type: "intent:ack",
            requestId,
            ok: false,
            error: `ScopeLens does not permit intent "${intentId}".`,
          }),
        );
        return;
      }
      const wsActorId =
        typeof msg.actorId === "string" && msg.actorId.trim()
          ? msg.actorId.trim()
          : `session:${att.sessionId}`;
      const isWsAdmin = Boolean(att.authenticated && wsScopes.includes("admin"));
      const result = await this.executeIntentInternal(att.cellId, {
        intentId,
        payload: (msg.payload ?? {}) as Record<string, unknown>,
        effectiveDate: typeof msg.effectiveDate === "string" ? msg.effectiveDate : undefined,
        actorPubKey: typeof msg.actorPubKey === "string" ? msg.actorPubKey : undefined,
        actorSig: typeof msg.actorSig === "string" ? msg.actorSig : undefined,
        idempotencyKey:
          typeof msg.idempotencyKey === "string" && msg.idempotencyKey.trim()
            ? msg.idempotencyKey.trim()
            : undefined,
        ...(att.lens ? { lens: att.lens } : {}),
        callerIsAdmin: isWsAdmin,
        actor: {
          id: wsActorId,
          alias: att.alias,
          role: isWsAdmin ? "owner" : "member",
        },
      });
      ws.send(
        JSON.stringify({
          type: "intent:ack",
          requestId,
          ...result,
        }),
      );
    }
  }

  async webSocketClose(ws: WebSocket, code: number, reason: string): Promise<void> {
    if (code >= 1000 && code < 5000 && ![1004, 1005, 1006, 1015].includes(code)) {
      ws.close(code, reason);
    } else {
      ws.close();
    }
    this.broadcastPresence();
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    try {
      ws.close(1011, "WebSocket error");
    } catch {
      // Ignore already closed sockets
    }
    this.broadcastPresence();
  }
}

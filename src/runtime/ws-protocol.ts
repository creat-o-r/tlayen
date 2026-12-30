/**
 * Layer 6 Shared WebSocket Protocol Core
 *
 * Pure, transport-agnostic WebSocket protocol engine shared by:
 *   - Cloudflare Workers + Hibernatable Durable Objects (`src/runtime/cell-do.ts`)
 *   - Standalone Node 22 & Bun 1.2 hosts (`src/runtime/standalone-host.ts`)
 *
 * Zero Node, Bun, Cloudflare, SQL, or DOM imports.
 */

import {
  hasRequiredScope,
  requiredScopeForIntent,
  type AccessScope,
} from "../kernel/access";
import {
  applyTextPatch,
  transformPatch,
  type LiveDraftOpEntry,
  type LiveDraftRecord,
  type TextPatchOp,
} from "../kernel/collab-text";
import { findLiveDraftEntity, type CellProjection, type CompiledCellSchema } from "../kernel/ir";
import {
  checkIntentAgainstLens,
  hasDataRestrictionOnLens,
  matchesScopePattern,
  projectCellThroughLens,
  type ScopeLensSpec,
} from "../kernel/lens";
import {
  classifyAccessTier,
  evaluateCredentialPolicy,
  generateWsChallengeNonce,
  verifyWsDeviceProof,
  type AccessAuthKind,
  type AccessLogKind,
  type AccessOutcome,
  type TokenPolicyMeta,
  type TrustTier,
} from "./access-policy";

export const MAX_RECENT_OPS = 40;
export const MAX_ALIAS_CHARS = 80;
export const MAX_CONTENT_CHARS = 65536;

export interface WsAccessLogInput {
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

export interface WsSessionRecord extends PresenceEntry {
  cellId: string;
  tabId?: string;
  authenticated?: boolean;
  tokenId?: string;
  grantJti?: string;
  grantChainJtis?: string[];
  grantedScopes?: AccessScope[];
  allowedIntents?: string[];
  lens?: ScopeLensSpec;
  mcpClient?: boolean;
  wsNonce?: string;
  wsNonceIssuedAt?: string;
  verifiedDeviceDid?: string;
  verifiedPubKey?: string;
}

export interface WsTransport {
  send(sessionId: string, json: string): void;
  close(sessionId: string, code?: number, reason?: string): void;
  listSessions(): WsSessionRecord[];
  getSession(sessionId: string): WsSessionRecord | undefined;
  saveSession(session: WsSessionRecord): void;
}

export interface WsDraftStore {
  get(noteId: string): LiveDraftRecord | null;
  upsert(draft: LiveDraftRecord): void;
  getRecentOps(noteId: string): LiveDraftOpEntry[];
  setRecentOps(noteId: string, ops: LiveDraftOpEntry[]): void;
}

export interface WsIntentDispatchInput {
  intentId: string;
  payload: Record<string, unknown>;
  effectiveDate?: string;
  actorPubKey?: string;
  actorSig?: string;
  idempotencyKey?: string;
  lens?: ScopeLensSpec;
  callerIsAdmin: boolean;
  actor: {
    id: string;
    alias: string;
    role: "owner" | "member";
  };
}

export interface WsProtocolDeps {
  cellId: string;
  transport: WsTransport;
  getStateJson(session: WsSessionRecord): Promise<string>;
  isAuthorized(session: WsSessionRecord): { ok: boolean; code?: number; reason?: string };
  getSigningKeyPosture(): { trusted: string[]; revoked: string[] };
  getTokenPolicyMeta?(tokenId: string): TokenPolicyMeta | null;
  recordAccessLog?(entry: WsAccessLogInput): void;
  executeMcp?(msg: Record<string, unknown>, session: WsSessionRecord): Promise<string | null>;
  executeIntent(input: WsIntentDispatchInput, session: WsSessionRecord): Promise<Record<string, unknown>>;
  getSchemaAndProjection(): {
    schema: CompiledCellSchema;
    computeProjection(): CellProjection;
  };
  drafts: WsDraftStore;
}

export interface WsOpenInit {
  sessionId?: string;
  alias: string;
  color: string;
  activeView: string;
  deviceId?: string;
  tabId?: string;
  platformLabel?: string;
  formFactor?: string;
  colo?: string;
  authenticated: boolean;
  tokenId?: string;
  grantJti?: string;
  grantChainJtis?: string[];
  grantedScopes: AccessScope[];
  allowedIntents?: string[];
  lens?: ScopeLensSpec;
  mcpClient?: boolean;
  isAutomation?: boolean;
  pendingApproval?: boolean;
}

export interface WsSessionEvictionRule {
  all?: boolean;
  sessionId?: string;
  deviceId?: string;
  requireAuthenticated?: boolean;
  revokedTokenId?: string;
  revokedGrantJti?: string;
}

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

const ENTITY_VIEW_RE = /^entity:[a-z0-9_.-]{1,56}$/;

export function sanitizeAlias(raw: string | null | undefined): string {
  const cleaned = (raw ?? "").trim().replace(/\s+/g, "-").slice(0, 32);
  if (!cleaned) return "@guest";
  return cleaned.startsWith("@") || cleaned.startsWith("#") ? cleaned : `@${cleaned}`;
}

export function sanitizeColor(raw: string | null | undefined): string {
  if (raw && /^#[0-9a-fA-F]{6}$/.test(raw)) return raw;
  const idx = crypto.getRandomValues(new Uint8Array(1))[0] % PALETTE.length;
  return PALETTE[idx];
}

export function sanitizeView(raw: string | null | undefined): string {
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

export function sanitizeDeviceId(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  return /^[A-Za-z0-9:._-]{4,96}$/.test(trimmed) ? trimmed : undefined;
}

export function sanitizeTabId(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  return /^[A-Za-z0-9._-]{4,64}$/.test(trimmed) ? trimmed : undefined;
}

export function sanitizePlatformLabel(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const cleaned = raw.replace(/[^\x20-\x7E·]/g, "").trim().slice(0, 48);
  return cleaned || undefined;
}

export function sanitizeFormFactor(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const norm = raw.trim().toLowerCase();
  return ["desktop", "mobile", "tablet", "pwa", "cli", "bridge"].includes(norm) ? norm : undefined;
}

export function buildWsAttachmentLensJson(
  att: WsSessionRecord | null | undefined,
): string | undefined {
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

export function shouldEvictWsSession(
  session: WsSessionRecord,
  rule: WsSessionEvictionRule,
): boolean {
  if (rule.all) return true;
  if (rule.sessionId && session.sessionId === rule.sessionId) return true;
  if (
    rule.deviceId &&
    (session.deviceId === rule.deviceId || session.verifiedDeviceDid === rule.deviceId)
  ) {
    return true;
  }
  if (rule.requireAuthenticated && !session.authenticated) return true;
  if (rule.revokedTokenId && session.tokenId === rule.revokedTokenId) return true;
  if (
    rule.revokedGrantJti &&
    (session.grantJti === rule.revokedGrantJti ||
      session.grantChainJtis?.includes(rule.revokedGrantJti))
  ) {
    return true;
  }
  return false;
}

export function buildPresenceList(
  transport: WsTransport,
  trustedKeys: Iterable<string>,
): PresenceEntry[] {
  const trustedSet = trustedKeys instanceof Set ? trustedKeys : new Set(trustedKeys);
  const list: PresenceEntry[] = [];
  for (const att of transport.listSessions()) {
    const legacyAtt = att as WsSessionRecord & { userName?: string };
    const isTrustedKey = Boolean(att.verifiedPubKey && trustedSet.has(att.verifiedPubKey));
    const isAutomation = Boolean(att.isAutomation || att.mcpClient);
    const tier = classifyAccessTier({
      deviceVerified: Boolean(att.deviceVerified),
      isTrustedKey,
      isAutomation,
      isPending: Boolean(att.pendingApproval),
    });
    list.push({
      sessionId: att.sessionId,
      alias: sanitizeAlias(legacyAtt.alias ?? legacyAtt.userName ?? null),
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

export function broadcastWsPayload(
  transport: WsTransport,
  payload: Record<string, unknown>,
  opts?: { excludeSessionId?: string; adminOnly?: boolean; allowPending?: boolean },
): void {
  const json = JSON.stringify(payload);
  for (const att of transport.listSessions()) {
    if (opts?.excludeSessionId && att.sessionId === opts.excludeSessionId) continue;
    if (!opts?.allowPending && att.pendingApproval) continue;
    if (opts?.adminOnly) {
      const isAdmin = Boolean(
        att.authenticated &&
          att.grantedScopes?.includes("admin") &&
          (!att.lens || !hasDataRestrictionOnLens(att.lens)),
      );
      if (!isAdmin) continue;
    }
    try {
      transport.send(att.sessionId, json);
    } catch {
      // ignore closed socket
    }
  }
}

export function broadcastPresence(
  deps: Pick<WsProtocolDeps, "transport" | "getSigningKeyPosture">,
): void {
  const posture = deps.getSigningKeyPosture();
  broadcastWsPayload(deps.transport, {
    type: "presence:update",
    presence: buildPresenceList(deps.transport, posture.trusted),
  });
}

export function evictSameTabGhostSockets(
  transport: WsTransport,
  keepSessionId: string,
  deviceId?: string,
  tabId?: string,
  isMounted = false,
): void {
  if (!deviceId || !tabId) return;
  for (const att of transport.listSessions()) {
    if (att.sessionId === keepSessionId) continue;
    const otherIsMounted = att.activeView === "mounted";
    if (att.deviceId === deviceId && att.tabId === tabId && otherIsMounted === isMounted) {
      try {
        transport.close(att.sessionId, 1000, "Superseded by tab reload");
      } catch {
        // ignore already-closing socket
      }
    }
  }
}

export function createInitialWsSession(cellId: string, init: WsOpenInit): WsSessionRecord {
  const now = new Date().toISOString();
  const wsNonce = generateWsChallengeNonce();
  return {
    sessionId: init.sessionId ?? crypto.randomUUID(),
    cellId,
    alias: sanitizeAlias(init.alias),
    color: sanitizeColor(init.color),
    activeView: sanitizeView(init.activeView),
    activeNoteId: null,
    connectedAt: now,
    ...(init.deviceId ? { deviceId: init.deviceId } : {}),
    ...(init.tabId ? { tabId: init.tabId } : {}),
    ...(init.platformLabel ? { platformLabel: init.platformLabel } : {}),
    ...(init.formFactor ? { formFactor: init.formFactor } : {}),
    ...(init.colo ? { colo: init.colo } : {}),
    authenticated: init.authenticated,
    ...(init.tokenId ? { tokenId: init.tokenId } : {}),
    ...(init.grantJti ? { grantJti: init.grantJti } : {}),
    ...(init.grantChainJtis ? { grantChainJtis: init.grantChainJtis } : {}),
    grantedScopes: init.grantedScopes,
    ...(init.allowedIntents ? { allowedIntents: init.allowedIntents } : {}),
    ...(init.lens ? { lens: init.lens } : {}),
    mcpClient: Boolean(init.mcpClient),
    isAutomation: Boolean(init.isAutomation),
    pendingApproval: Boolean(init.pendingApproval),
    deviceVerified: false,
    wsNonce,
    wsNonceIssuedAt: now,
  };
}

export async function sendWsOpenFrames(
  deps: WsProtocolDeps,
  session: WsSessionRecord,
): Promise<void> {
  if (session.wsNonce) {
    deps.transport.send(
      session.sessionId,
      JSON.stringify({
        type: "auth:challenge",
        nonce: session.wsNonce,
        cellId: deps.cellId,
      }),
    );
  }

  deps.recordAccessLog?.({
    kind: "ws_connect",
    authKind: session.grantJti ? "grant" : session.tokenId ? "token" : "open",
    credId: session.tokenId ?? session.grantJti ?? null,
    claimedAlias: session.alias,
    verifiedDid: null,
    deviceVerified: false,
    clientKind: session.isAutomation ? "script" : "browser",
    platformLabel: session.platformLabel ?? null,
    colo: session.colo ?? null,
    outcome: session.pendingApproval ? "pending" : "ok",
    tier: session.pendingApproval ? "pending" : session.isAutomation ? "automation" : "unknown",
  });

  if (session.pendingApproval) {
    deps.transport.send(
      session.sessionId,
      JSON.stringify({
        type: "auth:pending",
        sessionId: session.sessionId,
        tokenId: session.tokenId,
        message: "Waiting for workspace admin approval for this device.",
      }),
    );
  } else {
    const state = JSON.parse(await deps.getStateJson(session)) as Record<string, unknown>;
    deps.transport.send(
      session.sessionId,
      JSON.stringify({
        type: "cell:init",
        sessionId: session.sessionId,
        ...state,
      }),
    );
  }

  broadcastPresence(deps);
}

function ensureAuthorizedOrClose(deps: WsProtocolDeps, att: WsSessionRecord): boolean {
  const auth = deps.isAuthorized(att);
  if (auth.ok) return true;
  try {
    deps.transport.close(att.sessionId, auth.code ?? 4001, auth.reason ?? "Session unauthorized");
  } catch {
    // ignore
  }
  return false;
}

export async function handleWsMessage(
  deps: WsProtocolDeps,
  sessionId: string,
  rawMessage: ArrayBuffer | string,
): Promise<void> {
  const att = deps.transport.getSession(sessionId);
  if (!att) return;

  const text = typeof rawMessage === "string" ? rawMessage : new TextDecoder().decode(rawMessage);
  if (text === "ping") {
    deps.transport.send(sessionId, "pong");
    return;
  }

  let msg: Record<string, unknown>;
  try {
    msg = JSON.parse(text) as Record<string, unknown>;
  } catch {
    deps.transport.send(sessionId, JSON.stringify({ type: "error", error: "Invalid JSON message." }));
    return;
  }

  const msgType = String(msg.type ?? "");
  if (msgType === "ping") {
    deps.transport.send(sessionId, JSON.stringify({ type: "pong" }));
    return;
  }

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
      deps.recordAccessLog?.({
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
      deps.transport.send(sessionId, JSON.stringify({ type: "auth:verified", ok: false, error: proof.error }));
      return;
    }

    const posture = deps.getSigningKeyPosture();
    const isRevoked = posture.revoked.includes(proof.pubKey);
    const isTrusted = !isRevoked && posture.trusted.includes(proof.pubKey);
    if (isRevoked) {
      deps.recordAccessLog?.({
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
      deps.transport.close(sessionId, 4003, "Device key revoked");
      return;
    }

    const nextTabId = sanitizeTabId(msg.tabId) ?? att.tabId;
    const nextPlatform = sanitizePlatformLabel(msg.platformLabel) ?? att.platformLabel;
    const nextForm = sanitizeFormFactor(msg.formFactor) ?? att.formFactor;
    const updated: WsSessionRecord = {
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

    if (updated.tokenId && deps.getTokenPolicyMeta) {
      const meta = deps.getTokenPolicyMeta(updated.tokenId);
      if (meta) {
        const pRes = evaluateCredentialPolicy(meta, {
          deviceDid: proof.did,
          isTrustedDevice: isTrusted,
          isRedeem: false,
        });
        if (!pRes.ok && pRes.pendingApproval) {
          updated.pendingApproval = true;
        } else if (pRes.ok && updated.pendingApproval) {
          updated.pendingApproval = false;
          deps.transport.saveSession(updated);
          const initState = JSON.parse(await deps.getStateJson(updated)) as Record<string, unknown>;
          deps.transport.send(
            sessionId,
            JSON.stringify({ type: "cell:init", sessionId: updated.sessionId, ...initState }),
          );
        }
      }
    }

    deps.transport.saveSession(updated);
    evictSameTabGhostSockets(deps.transport, sessionId, proof.did, nextTabId, updated.activeView === "mounted");
    deps.transport.send(
      sessionId,
      JSON.stringify({
        type: "auth:verified",
        ok: true,
        deviceDid: proof.did,
        trusted: isTrusted,
        pendingApproval: Boolean(updated.pendingApproval),
      }),
    );
    broadcastPresence(deps);
    return;
  }

  // Block all state-bearing or mutation WS messages while a socket is in the Waiting Room
  if (att.pendingApproval && msgType !== "presence:set") {
    deps.transport.send(
      sessionId,
      JSON.stringify({
        type: "auth:pending",
        sessionId: att.sessionId,
        tokenId: att.tokenId,
        message: "Waiting for workspace admin approval for this device.",
      }),
    );
    return;
  }

  if (msg.jsonrpc === "2.0" && typeof msg.method === "string" && deps.executeMcp) {
    if (!ensureAuthorizedOrClose(deps, att)) return;
    if (!att.mcpClient) {
      deps.transport.saveSession({ ...att, mcpClient: true });
    }
    const body = await deps.executeMcp(msg, att);
    if (body) deps.transport.send(sessionId, body);
    return;
  }

  if (msgType === "presence:set") {
    if (!ensureAuthorizedOrClose(deps, att)) return;
    const legacyAtt = att as WsSessionRecord & { userName?: string };
    const nextDeviceId = sanitizeDeviceId(msg.deviceId) ?? att.deviceId;
    const nextTabId = sanitizeTabId(msg.tabId) ?? att.tabId;
    const nextPlatform = sanitizePlatformLabel(msg.platformLabel) ?? att.platformLabel;
    const nextForm = sanitizeFormFactor(msg.formFactor) ?? att.formFactor;
    const nextView = msg.activeView !== undefined ? sanitizeView(String(msg.activeView)) : att.activeView;
    const updated: WsSessionRecord = {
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
    deps.transport.saveSession(updated);
    evictSameTabGhostSockets(deps.transport, sessionId, nextDeviceId, nextTabId, nextView === "mounted");
    broadcastPresence(deps);
    return;
  }

  if (msgType === "ephemeral:signal") {
    if (!ensureAuthorizedOrClose(deps, att)) return;
    const topic = String(msg.topic ?? "").trim().slice(0, 64);
    if (!topic) return;
    const roomKey = String(msg.roomKey ?? "#general").slice(0, 128);
    const payload =
      msg.payload && typeof msg.payload === "object" ? (msg.payload as Record<string, unknown>) : {};
    broadcastWsPayload(
      deps.transport,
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
      { excludeSessionId: sessionId },
    );
    return;
  }

  if (msgType === "chat:typing") {
    if (!ensureAuthorizedOrClose(deps, att)) return;
    const roomKey = String(msg.roomKey ?? "#general").slice(0, 128);
    const typing = Boolean(msg.typing);
    const at = new Date().toISOString();
    broadcastWsPayload(
      deps.transport,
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
      { excludeSessionId: sessionId },
    );
    broadcastWsPayload(
      deps.transport,
      {
        type: "chat:typing",
        sessionId: att.sessionId,
        alias: att.alias,
        color: att.color,
        roomKey,
        typing,
        at,
      },
      { excludeSessionId: sessionId },
    );
    return;
  }

  if (msgType === "collab:signal") {
    if (!ensureAuthorizedOrClose(deps, att)) return;
    broadcastWsPayload(
      deps.transport,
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
      { excludeSessionId: sessionId },
    );
    return;
  }

  if (msgType === "collab:patch") {
    if (!ensureAuthorizedOrClose(deps, att)) return;
    const wsScopes = att.grantedScopes ?? ["read", "write", "admin"];
    if (!hasRequiredScope(wsScopes, "write")) {
      deps.transport.send(
        sessionId,
        JSON.stringify({ type: "error", error: "Write scope required to edit live notes." }),
      );
      return;
    }
    const { schema: patchSchema, computeProjection } = deps.getSchemaAndProjection();
    const draftEntity = findLiveDraftEntity(patchSchema);
    if (!draftEntity) return;
    let lazyPatchProj: CellProjection | null = null;
    const getPatchProjection = () => {
      if (!lazyPatchProj) lazyPatchProj = computeProjection();
      return lazyPatchProj;
    };
    const noteId = typeof msg.noteId === "string" ? msg.noteId.trim().slice(0, 64) : "";
    const field: "alias" | "content" = msg.field === "alias" ? "alias" : "content";
    const rawOp = (msg.op ?? {}) as Record<string, unknown>;
    if (!noteId || typeof rawOp.ins !== "string") return;
    if (
      Array.isArray(att.allowedIntents) &&
      att.allowedIntents.length > 0 &&
      !matchesScopePattern(att.allowedIntents, draftEntity.updateIntentId)
    ) {
      deps.transport.send(
        sessionId,
        JSON.stringify({ type: "error", error: "Token is not permitted to edit live drafts." }),
      );
      return;
    }
    if (att.lens) {
      const lensCheck = checkIntentAgainstLens(
        { intentId: draftEntity.updateIntentId, payload: { [draftEntity.idField]: noteId } },
        patchSchema,
        getPatchProjection().entities,
        att.lens,
      );
      if (!lensCheck.ok) {
        deps.transport.send(sessionId, JSON.stringify({ type: "error", error: lensCheck.message }));
        return;
      }
    }

    const baseRev = Number.isFinite(Number(msg.baseRev)) ? Math.max(0, Math.trunc(Number(msg.baseRev))) : 0;
    let op: TextPatchOp = {
      start: Number.isFinite(Number(rawOp.start)) ? Math.max(0, Math.trunc(Number(rawOp.start))) : 0,
      delCount: Number.isFinite(Number(rawOp.delCount)) ? Math.max(0, Math.trunc(Number(rawOp.delCount))) : 0,
      ins: rawOp.ins.slice(0, MAX_CONTENT_CHARS),
    };

    let draft = deps.drafts.get(noteId);
    if (!draft) {
      const committed = getPatchProjection().entities[draftEntity.entityId]?.[noteId];
      draft = {
        noteId,
        alias: String(committed?.data[draftEntity.aliasField] ?? "#note"),
        content: String(committed?.data[draftEntity.contentField] ?? ""),
        rev: 0,
        updatedBy: att.alias,
        updatedAt: new Date().toISOString(),
      };
    }

    const storedHistory = deps.drafts.getRecentOps(noteId);
    const history = (storedHistory.length > 0 ? storedHistory : (draft.recentOps ?? [])).slice();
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
    deps.drafts.setRecentOps(noteId, history);

    const nextDraft: LiveDraftRecord = {
      noteId,
      alias: field === "alias" ? nextText : draft.alias,
      content: field === "content" ? nextText : draft.content,
      rev: nextRev,
      updatedBy: att.alias,
      updatedAt,
      recentOps: history,
    };
    deps.drafts.upsert(nextDraft);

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
    for (const peerAtt of deps.transport.listSessions()) {
      if (peerAtt.sessionId === sessionId) continue;
      if (peerAtt.pendingApproval) continue;
      if (peerAtt.lens && hasDataRestrictionOnLens(peerAtt.lens)) {
        const peerLensed = projectCellThroughLens({
          schema: patchSchema,
          projection: getPatchProjection(),
          lens: peerAtt.lens,
          scopes: peerAtt.grantedScopes,
          allowedIntents: peerAtt.allowedIntents,
        });
        if (!peerLensed.schema.entities[draftEntity.entityId]) continue;
        if (
          (peerAtt.lens.scopeRefs !== undefined || peerAtt.lens.where !== undefined) &&
          !peerLensed.projection.entities[draftEntity.entityId]?.[noteId]
        ) {
          continue;
        }
      }
      try {
        deps.transport.send(peerAtt.sessionId, patchBroadcastJson);
      } catch {
        // ignore closing socket
      }
    }

    deps.transport.send(
      sessionId,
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
    if (!ensureAuthorizedOrClose(deps, att)) {
      deps.transport.send(
        sessionId,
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
      deps.transport.send(
        sessionId,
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
      deps.transport.send(
        sessionId,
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
      deps.transport.send(
        sessionId,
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
    const result = await deps.executeIntent(
      {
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
      },
      att,
    );
    deps.transport.send(
      sessionId,
      JSON.stringify({
        type: "intent:ack",
        requestId,
        ...result,
      }),
    );
  }
}

export function handleWsClose(
  deps: Pick<WsProtocolDeps, "transport" | "getSigningKeyPosture">,
): void {
  broadcastPresence(deps);
}

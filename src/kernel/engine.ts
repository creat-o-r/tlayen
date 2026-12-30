/**
 * Layer 4: Deterministic CellEngine & Register Engine
 * Validates intents, appends hash-chained events, and folds projections + registers
 * deterministically ordered by (effectiveDate ASC, seq ASC).
 */

import { composeApps } from "./compose";
import {
  GENESIS_HASH,
  canonicalJson,
  computeEventHash,
  computePayloadDigest,
  createEventId,
  isValidEncryptionPubKeyFormat,
  isValidSigningPubKeyFormat,
  normalizeHandle,
  parseHandleSet,
  verifyIntentClaim,
  type Principal,
} from "./identity";
import {
  DATE_RE,
  HEX_COLOR_RE,
  SLOT_NAME_RE,
  assertOptimisticPreconditions,
  cleanConfigureUiPayload,
  normalizeAndGuardCausality,
  resolveIdempotency,
  verifyIntentActorSignature,
  type DispatchErrorFactory,
} from "./dispatch-pipeline";
import type { ScopeResolver } from "./access";
import type {
  AppDef,
  CellProjection,
  CellUiConfig,
  CompiledCellSchema,
  EntityRecord,
  FieldDef,
  InferFieldsPayload,
  InstalledAppPin,
  IntentDef,
  RegisterEntry,
  RegisterRow,
  SandboxViolation,
  UiDensity,
  WorkbenchLayoutMode,
  WorkspaceMode,
} from "./ir";
import { AppRegistry, type AppPackage } from "./registry";
import { checkIntentAgainstLens, type ScopeLensSpec } from "./lens";
import {
  MemoryFactLogStore,
  type CheckpointInstalledPin,
  type EventCausality,
  type EventEncryptionMeta,
  type FactLogStore,
  type StoredEvent,
  type StoredProjectionCheckpoint,
} from "./storage";

export interface ProjectionContext {
  schema: CompiledCellSchema;
  entities: Record<string, Record<string, EntityRecord>>;
  upsertEntity(
    entityId: string,
    id: string,
    data: Record<string, unknown>,
    event: StoredEvent,
  ): EntityRecord;
  addComment(
    entityId: string,
    recordId: string,
    comment: { id: string; body: string; authorId: string; authorAlias: string; createdAt: string },
  ): void;
  emitRegisterEntry(
    registerId: string,
    groupKey: string,
    event: StoredEvent,
    data: Record<string, unknown>,
  ): void;
}

export interface HandleKeyContribution {
  /** Signing public keys (p256_...) an app vouches for on behalf of the given handles. */
  trusted: string[];
  /** Signing public keys an app has explicitly revoked (blocked for every handle). */
  revoked: string[];
  /** Opaque device identifiers whose live sessions should be severed. */
  revokedDeviceIds?: string[];
}

export interface IntentGuardContext {
  intentId: string;
  payload: Record<string, unknown>;
  actor: Principal;
  actorPubKey?: string;
  actorSig?: string;
  /** True when the hosting Cell is in token-required mode and the caller lacks admin scope. */
  lockedWorkspaceNonAdmin?: boolean;
  /** Canonical handle plus any previousAliases resolved for the acting principal. */
  actorHandles: ReadonlySet<string>;
  entities: Record<string, Record<string, EntityRecord>>;
}

export interface AppRuntimeHandler {
  appId: string;
  applyEvent(event: StoredEvent, ctx: ProjectionContext): void;
  reduceRegister?(
    registerId: string,
    sortedEntries: RegisterEntry[],
    entities: Record<string, Record<string, EntityRecord>>,
  ): RegisterRow[];
  /**
   * Optional: contribute trusted/revoked signing keys for handles. `handles === null` means
   * "every handle" (used for capability-grant issuer trust). Kernel stays app-agnostic.
   */
  contributeHandleKeys?(
    handles: ReadonlySet<string> | null,
    entities: Record<string, Record<string, EntityRecord>>,
  ): HandleKeyContribution;
  /**
   * Optional: let a self-signed bootstrap intent through even when the actor's handle already
   * has bound keys (e.g. a new device asking to be paired). Must only return true for intents
   * that cannot grant trust by themselves.
   */
  isBootstrapRequest?(ctx: IntentGuardContext): boolean;
  /** Optional: app-level authorization/validation; throw IntentValidationError to reject. */
  guardIntent?(ctx: IntentGuardContext): void;
}

export const MAX_AGENT_HOP_DEPTH = 8;

/**
 * Composable Core-level intent guard hook so any stack or scope can enforce
 * custom rules (quotas, approval workflows, domain policies, automation lanes)
 * without forking CellEngine or registering a fake app.
 */
export type IntentGuardHook = (ctx: IntentGuardContext) => void;

/**
 * Stack-agnostic configuration options for CellEngine. All fields are optional
 * so open spaces, zero-trust orgs, CLI tools, and agent sandboxes share one Core.
 */
export interface CellEngineOptions {
  defaultMaxAgentHops?: number;
  requireSignedIntents?: boolean;
  allowAutoCreateHandles?: boolean;
  intentGuardHooks?: readonly IntentGuardHook[];
  scopeResolver?: ScopeResolver;
}

export type TypedStoredEvent<TDef extends AppDef> = TDef["intents"] extends readonly IntentDef[]
  ?
      | {
          [I in TDef["intents"][number] as I["id"]]: Omit<StoredEvent, "intentId" | "payload"> & {
            intentId: I["id"];
            payload: InferFieldsPayload<I["fields"]> & Record<string, unknown>;
          };
        }[TDef["intents"][number]["id"]]
      | (Omit<StoredEvent, "intentId" | "payload"> & {
          intentId: Exclude<string, TDef["intents"][number]["id"]>;
          payload: Record<string, unknown>;
        })
  : StoredEvent;

export type TypedIntentGuardContext<TDef extends AppDef> = TDef["intents"] extends readonly IntentDef[]
  ?
      | {
          [I in TDef["intents"][number] as I["id"]]: Omit<IntentGuardContext, "intentId" | "payload"> & {
            intentId: I["id"];
            payload: InferFieldsPayload<I["fields"]> & Record<string, unknown>;
          };
        }[TDef["intents"][number]["id"]]
      | (Omit<IntentGuardContext, "intentId" | "payload"> & {
          intentId: Exclude<string, TDef["intents"][number]["id"]>;
          payload: Record<string, unknown>;
        })
  : IntentGuardContext;

export interface TypedAppRuntimeHandler<TDef extends AppDef> {
  appId: TDef["id"];
  applyEvent(event: TypedStoredEvent<TDef>, ctx: ProjectionContext): void;
  reduceRegister?(
    registerId: string,
    sortedEntries: RegisterEntry[],
    entities: Record<string, Record<string, EntityRecord>>,
  ): RegisterRow[];
  contributeHandleKeys?(
    handles: ReadonlySet<string> | null,
    entities: Record<string, Record<string, EntityRecord>>,
  ): HandleKeyContribution;
  isBootstrapRequest?(ctx: TypedIntentGuardContext<TDef>): boolean;
  guardIntent?(ctx: TypedIntentGuardContext<TDef>): void;
}

export function defineAppHandler<const TDef extends AppDef>(
  _def: TDef,
  handler: TypedAppRuntimeHandler<TDef>,
): AppRuntimeHandler {
  return handler as unknown as AppRuntimeHandler;
}

export class CausalConflictError extends Error {
  readonly expectedSeq?: number;
  readonly expectedHeadHash?: string;
  readonly currentSeq: number;
  readonly currentHeadHash: string;
  readonly missedEvents: StoredEvent[];

  constructor(
    message: string,
    details: {
      expectedSeq?: number;
      expectedHeadHash?: string;
      currentSeq: number;
      currentHeadHash: string;
      missedEvents: StoredEvent[];
    },
  ) {
    super(message);
    this.name = "CausalConflictError";
    this.expectedSeq = details.expectedSeq;
    this.expectedHeadHash = details.expectedHeadHash;
    this.currentSeq = details.currentSeq;
    this.currentHeadHash = details.currentHeadHash;
    this.missedEvents = details.missedEvents;
  }
}

export interface DispatchIntentRequest {
  intentId: string;
  payload: Record<string, unknown>;
  actor: Principal;
  effectiveDate?: string;
  actorPubKey?: string;
  actorSig?: string;
  idempotencyKey?: string;
  lockedWorkspaceNonAdmin?: boolean;
  expectedSeq?: number;
  expectedHeadHash?: string;
  causality?: EventCausality;
  extraParents?: string[];
  schemaVersion?: number;
  encryption?: EventEncryptionMeta;
  maxAgentHops?: number;
  lens?: ScopeLensSpec;
  /** When false (external HTTP/MCP transports), client-supplied payload.__eventId is ignored. */
  allowExplicitEventId?: boolean;
}

export interface DryRunEntityDiff {
  entityId: string;
  addedIds: string[];
  updatedIds: string[];
}

export interface DryRunRegisterDiff {
  registerId: string;
  beforeCount: number;
  afterCount: number;
  changedRows: RegisterRow[];
}

export interface DryRunSimulationResult {
  ok: boolean;
  dryRun: true;
  baseSeq: number;
  baseHeadHash: string;
  finalSeq?: number;
  headHash?: string;
  simulatedEvents?: StoredEvent[];
  projection?: CellProjection;
  sandboxViolationsDelta?: SandboxViolation[];
  entityDiffs?: DryRunEntityDiff[];
  registerDiffs?: DryRunRegisterDiff[];
  failedAtIndex?: number;
  error?: string;
  issues?: Record<string, string>;
  conflict?: boolean;
  currentSeq?: number;
  currentHeadHash?: string;
  missedEvents?: StoredEvent[];
}

export interface ChainVerificationResult {
  valid: boolean;
  checked: number;
  signedCount?: number;
  fromCheckpointSeq?: number;
  headHash: string;
  brokenAtSeq?: number;
  reason?: string;
}

export interface CellExportBundle {
  format: "sovereign-cell-bundle/v1";
  exportedAt: string;
  cellId: string;
  apps: CompiledCellSchema["apps"];
  installedApps: InstalledAppPin[];
  headHash: string;
  chainValid: boolean;
  eventCount: number;
  events: StoredEvent[];
}

export class IntentValidationError extends Error {
  readonly issues: Record<string, string>;

  constructor(message: string, issues: Record<string, string>) {
    super(message);
    this.name = "IntentValidationError";
    this.issues = issues;
  }
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CHECKPOINT_INTERVAL = 20;

const DISPATCH_ERRORS: DispatchErrorFactory = {
  validation: (message, issues) => new IntentValidationError(message, issues),
  conflict: (message, info) => new CausalConflictError(message, info),
};

function createSandboxedContext(
  appDef: AppDef,
  schema: CompiledCellSchema,
  baseCtx: ProjectionContext,
  event: StoredEvent,
  violations: SandboxViolation[],
): ProjectionContext {
  const ownedEntities = new Set((appDef.entities ?? []).map((e) => e.id));
  const extraWriteEntities = new Set(appDef.capabilities?.writeEntities ?? []);
  const ownedRegisters = new Set((appDef.registers ?? []).map((r) => r.id));
  const extraEmitRegisters = new Set(appDef.capabilities?.emitRegisters ?? []);
  const commentTraits = new Set(appDef.capabilities?.commentTraits ?? []);

  // Build map of targetEntityId -> allowed field keys from this app's traitExtensions
  const extensionFieldsByEntity = new Map<string, Set<string>>();
  for (const ext of appDef.traitExtensions ?? []) {
    const traitDef =
      (appDef.traits ?? []).find((t) => t.id === ext.traitId) ?? schema.traits[ext.traitId];
    if (!traitDef) continue;
    const targetIds =
      ext.targetEntityId === "*"
        ? Object.keys(schema.entities).filter((id) => !(ext.excludeEntityIds ?? []).includes(id))
        : [ext.targetEntityId];
    for (const targetId of targetIds) {
      let allowed = extensionFieldsByEntity.get(targetId);
      if (!allowed) {
        allowed = new Set<string>();
        extensionFieldsByEntity.set(targetId, allowed);
      }
      for (const f of traitDef.fields) {
        allowed.add(f.name);
      }
    }
  }

  const wrapReadOnly = <T extends object>(target: T, path: string): T =>
    new Proxy(target, {
      get(t, prop, receiver) {
        const val = Reflect.get(t, prop, t);
        if (typeof val === "function") {
          return val.bind(receiver);
        }
        if (val !== null && typeof val === "object") {
          return wrapReadOnly(val as object, `${path}.${String(prop)}`);
        }
        return val;
      },
      set(_t, prop) {
        violations.push({
          seq: event.seq,
          eventId: event.id,
          appId: appDef.id,
          action: "mutateEntities",
          target: `${path}.${String(prop)}`,
          reason: `App "${appDef.id}" attempted direct mutation of read-only ctx.entities at "${path}.${String(prop)}".`,
        });
        return true;
      },
      deleteProperty(_t, prop) {
        violations.push({
          seq: event.seq,
          eventId: event.id,
          appId: appDef.id,
          action: "mutateEntities",
          target: `${path}.${String(prop)}`,
          reason: `App "${appDef.id}" attempted direct deletion on read-only ctx.entities at "${path}.${String(prop)}".`,
        });
        return true;
      },
      defineProperty(_t, prop) {
        violations.push({
          seq: event.seq,
          eventId: event.id,
          appId: appDef.id,
          action: "mutateEntities",
          target: `${path}.${String(prop)}`,
          reason: `App "${appDef.id}" attempted direct defineProperty on read-only ctx.entities at "${path}.${String(prop)}".`,
        });
        return true;
      },
    });

  return {
    schema: baseCtx.schema,
    entities: wrapReadOnly(baseCtx.entities, "entities"),
    upsertEntity(entityId, id, data, ev) {
      if (ownedEntities.has(entityId) || extraWriteEntities.has(entityId)) {
        return baseCtx.upsertEntity(entityId, id, data, ev);
      }

      const extFields = extensionFieldsByEntity.get(entityId);
      if (extFields) {
        const permitted: Record<string, unknown> = {};
        const blockedKeys: string[] = [];
        for (const [k, v] of Object.entries(data)) {
          if (extFields.has(k)) {
            permitted[k] = v;
          } else {
            blockedKeys.push(k);
          }
        }
        if (blockedKeys.length > 0) {
          violations.push({
            seq: event.seq,
            eventId: event.id,
            appId: appDef.id,
            action: "upsertEntity",
            target: `${entityId} (${blockedKeys.join(", ")})`,
            reason: `App "${appDef.id}" tried to write unowned field(s) [${blockedKeys.join(", ")}] on "${entityId}".`,
          });
        }
        if (Object.keys(permitted).length > 0) {
          return baseCtx.upsertEntity(entityId, id, permitted, ev);
        }
        return baseCtx.entities[entityId]?.[id] ?? {
          id,
          entityId,
          data: {},
          createdAt: ev.createdAt,
          updatedAt: ev.createdAt,
          createdBy: ev.actorAlias,
          comments: [],
        };
      }

      violations.push({
        seq: event.seq,
        eventId: event.id,
        appId: appDef.id,
        action: "upsertEntity",
        target: entityId,
        reason: `App "${appDef.id}" lacks write capability for entity "${entityId}".`,
      });
      return baseCtx.entities[entityId]?.[id] ?? {
        id,
        entityId,
        data: {},
        createdAt: ev.createdAt,
        updatedAt: ev.createdAt,
        createdBy: ev.actorAlias,
        comments: [],
      };
    },
    addComment(entityId, recordId, comment) {
      if (ownedEntities.has(entityId)) {
        baseCtx.addComment(entityId, recordId, comment);
        return;
      }
      const entitySchema = schema.entities[entityId];
      const hasAllowedTrait = entitySchema?.appliedTraits.some((t) =>
        commentTraits.has(t.traitId),
      );
      if (hasAllowedTrait) {
        baseCtx.addComment(entityId, recordId, comment);
        return;
      }
      violations.push({
        seq: event.seq,
        eventId: event.id,
        appId: appDef.id,
        action: "addComment",
        target: entityId,
        reason: `App "${appDef.id}" lacks comment capability for entity "${entityId}".`,
      });
    },
    emitRegisterEntry(registerId, groupKey, ev, data) {
      if (ownedRegisters.has(registerId) || extraEmitRegisters.has(registerId)) {
        baseCtx.emitRegisterEntry(registerId, groupKey, ev, data);
        return;
      }
      violations.push({
        seq: event.seq,
        eventId: event.id,
        appId: appDef.id,
        action: "emitRegisterEntry",
        target: registerId,
        reason: `App "${appDef.id}" lacks emit capability for register "${registerId}".`,
      });
    },
  };
}

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function resolveEntityRecordByHandle(
  schema: CompiledCellSchema,
  entities: Record<string, Record<string, EntityRecord>>,
  candidateEntityIds: readonly string[],
  rawHandle: string,
): EntityRecord | undefined {
  const target = normalizeHandle(rawHandle, rawHandle.trim().startsWith("#") ? "#" : "@");
  if (!target) return undefined;

  for (const entityId of candidateEntityIds) {
    const def = schema.entities[entityId];
    const titleField = def?.titleField || "alias";
    const bucket = entities[entityId] ?? {};
    for (const rec of Object.values(bucket)) {
      const primary =
        normalizeHandle(rec.data[titleField], target.startsWith("#") ? "#" : "@") ||
        normalizeHandle(rec.data.alias, target.startsWith("#") ? "#" : "@");
      if (primary === target) return rec;
    }
  }

  for (const entityId of candidateEntityIds) {
    const bucket = entities[entityId] ?? {};
    for (const rec of Object.values(bucket)) {
      if (parseHandleSet(rec.data.previousAliases, target.startsWith("#") ? "#" : "@").includes(target)) {
        return rec;
      }
    }
  }
  return undefined;
}

function coerceAndValidateField(
  field: FieldDef,
  rawValue: unknown,
): { value: unknown; error?: string } {
  const isEmpty =
    rawValue === undefined ||
    rawValue === null ||
    (typeof rawValue === "string" && rawValue.trim() === "");

  if (isEmpty) {
    if (field.required) {
      return { value: undefined, error: `${field.label} is required.` };
    }
    return { value: field.defaultValue ?? undefined };
  }

  switch (field.type) {
    case "string":
    case "text":
    case "ref": {
      const str = String(rawValue).trim();
      return { value: str };
    }
    case "email": {
      const str = String(rawValue).trim();
      if (!EMAIL_RE.test(str)) {
        return { value: str, error: `Enter a valid email address (e.g. name@company.com).` };
      }
      return { value: str };
    }
    case "date": {
      const str = String(rawValue).trim();
      if (!DATE_RE.test(str)) {
        return { value: str, error: `Enter a date in YYYY-MM-DD format.` };
      }
      return { value: str };
    }
    case "enum": {
      const str = String(rawValue).trim();
      if (field.options && !field.options.includes(str)) {
        return {
          value: str,
          error: `${field.label} must be one of: ${field.options.join(", ")}.`,
        };
      }
      return { value: str };
    }
    case "boolean": {
      if (typeof rawValue === "boolean") return { value: rawValue };
      if (rawValue === "true") return { value: true };
      if (rawValue === "false") return { value: false };
      return { value: rawValue, error: `${field.label} must be true or false.` };
    }
    case "number":
    case "currency": {
      const num = typeof rawValue === "number" ? rawValue : Number(rawValue);
      if (!Number.isFinite(num)) {
        return { value: rawValue, error: `${field.label} must be a valid number.` };
      }
      if (field.min !== undefined && num < field.min) {
        return { value: num, error: `${field.label} must be at least ${field.min}.` };
      }
      if (field.max !== undefined && num > field.max) {
        return { value: num, error: `${field.label} must be at most ${field.max}.` };
      }
      return { value: num };
    }
    case "integer": {
      const num = typeof rawValue === "number" ? rawValue : Number(rawValue);
      if (!Number.isInteger(num)) {
        return { value: rawValue, error: `${field.label} must be a whole number.` };
      }
      if (field.min !== undefined && num < field.min) {
        return { value: num, error: `${field.label} must be at least ${field.min}.` };
      }
      if (field.max !== undefined && num > field.max) {
        return { value: num, error: `${field.label} must be at most ${field.max}.` };
      }
      return { value: num };
    }
    case "handle": {
      const prefix: "@" | "#" = field.handlePrefix ?? "@";
      if (field.multiple) {
        const list = parseHandleSet(rawValue, prefix);
        if (field.required && list.length === 0) {
          return { value: list, error: `${field.label} requires at least one valid ${prefix}handle.` };
        }
        return { value: list.join(", ") };
      }
      const canon = normalizeHandle(rawValue, prefix);
      if (!canon) {
        return { value: String(rawValue), error: `${field.label} must be a valid ${prefix}handle.` };
      }
      return { value: canon };
    }
    case "blobRef": {
      const str = String(rawValue).trim();
      if (!str) {
        return { value: str, error: `${field.label} must be a non-empty blob reference.` };
      }
      return { value: str };
    }
    case "list": {
      let arr: unknown = rawValue;
      if (typeof rawValue === "string") {
        try {
          arr = JSON.parse(rawValue);
        } catch {
          return { value: rawValue, error: `${field.label} must be a JSON array.` };
        }
      }
      if (!Array.isArray(arr)) {
        return { value: rawValue, error: `${field.label} must be a list.` };
      }
      return { value: arr };
    }
    case "struct": {
      let obj: unknown = rawValue;
      if (typeof rawValue === "string") {
        try {
          obj = JSON.parse(rawValue);
        } catch {
          return { value: rawValue, error: `${field.label} must be a JSON object.` };
        }
      }
      if (!obj || typeof obj !== "object" || Array.isArray(obj)) {
        return { value: rawValue, error: `${field.label} must be an object.` };
      }
      return { value: obj };
    }
  }
}

export class CellEngine {
  private cachedSchema: CompiledCellSchema | null = null;
  private cachedInstalledPins: InstalledAppPin[] | null = null;
  private cachedProjection: CellProjection | null = null;
  private cachedLastSeq = -1;
  private cachedEventCount = -1;
  private cachedHeadHash = "";
  private cachedMutationEpoch = -1;

  constructor(
    readonly cellId: string,
    readonly store: FactLogStore,
    readonly registry: AppRegistry,
    readonly options: CellEngineOptions = {},
  ) {}

  private readCacheKey(): {
    last: StoredEvent | null;
    lastSeq: number;
    eventCount: number;
    headHash: string;
    mutationEpoch: number;
  } {
    const last = this.store.getLastEvent();
    const lastSeq = last ? last.seq : 0;
    const eventCount = this.store.getEventCount();
    const headHash = last ? last.hash : GENESIS_HASH;
    const mutationEpoch = this.store.getMutationEpoch?.() ?? 0;
    return { last, lastSeq, eventCount, headHash, mutationEpoch };
  }

  private matchesCacheKey(key: {
    lastSeq: number;
    eventCount: number;
    headHash: string;
    mutationEpoch: number;
  }): boolean {
    return (
      this.cachedLastSeq === key.lastSeq &&
      this.cachedEventCount === key.eventCount &&
      this.cachedHeadHash === key.headHash &&
      this.cachedMutationEpoch === key.mutationEpoch
    );
  }

  private syncCacheKey(key: {
    lastSeq: number;
    eventCount: number;
    headHash: string;
    mutationEpoch: number;
  }): void {
    if (!this.matchesCacheKey(key)) {
      this.cachedSchema = null;
      this.cachedInstalledPins = null;
      this.cachedProjection = null;
      this.cachedLastSeq = key.lastSeq;
      this.cachedEventCount = key.eventCount;
      this.cachedHeadHash = key.headHash;
      this.cachedMutationEpoch = key.mutationEpoch;
    }
  }

  private invalidateCache(): void {
    this.cachedSchema = null;
    this.cachedInstalledPins = null;
    this.cachedProjection = null;
    this.cachedLastSeq = -1;
    this.cachedEventCount = -1;
    this.cachedHeadHash = "";
    this.cachedMutationEpoch = -1;
  }

  private getInstalledHandlers(): AppRuntimeHandler[] {
    const out: AppRuntimeHandler[] = [];
    for (const id of this.getInstalledAppIds()) {
      const h = this.registry.get(id)?.handler;
      if (h) out.push(h);
    }
    return out;
  }

  /**
   * App-agnostic signing-key posture across all handles: keys pinned on core.contact plus any
   * trusted/revoked keys contributed by installed apps via `contributeHandleKeys`.
   */
  collectSigningKeyPosture(): {
    trusted: string[];
    grantIssuers: string[];
    revoked: string[];
    revokedDeviceIds: string[];
  } {
    const entities = this.computeProjection().entities;
    const trusted = new Set<string>();
    const grantIssuers = new Set<string>();
    const revoked = new Set<string>();
    const revokedDeviceIds = new Set<string>();
    for (const h of this.getInstalledHandlers()) {
      const c = h.contributeHandleKeys?.(null, entities);
      if (!c) continue;
      c.trusted.forEach((k) => {
        trusted.add(k);
        grantIssuers.add(k);
      });
      c.revoked.forEach((k) => revoked.add(k));
      (c.revokedDeviceIds ?? []).forEach((d) => revokedDeviceIds.add(d));
    }
    const externalTypes = new Set(["customer", "supplier", "partner"]);
    for (const rec of Object.values(entities["core.contact"] ?? {})) {
      if (rec.data?.archived === true) continue;
      const pk = typeof rec.data?.signingPubKey === "string" ? rec.data.signingPubKey.trim() : "";
      if (!pk) continue;
      trusted.add(pk);
      const hasRemoteCell =
        typeof rec.data?.remoteCell === "string" && rec.data.remoteCell.trim().length > 0;
      const contactType = String(rec.data?.type ?? "peer").toLowerCase();
      if (!hasRemoteCell && !externalTypes.has(contactType)) {
        grantIssuers.add(pk);
      }
    }
    for (const k of revoked) {
      trusted.delete(k);
      grantIssuers.delete(k);
    }
    return {
      trusted: [...trusted],
      grantIssuers: [...grantIssuers],
      revoked: [...revoked],
      revokedDeviceIds: [...revokedDeviceIds],
    };
  }

  private buildAppsSignature(installedIds: readonly string[]): string {
    return installedIds
      .map((id) => {
        const pkg = this.registry.get(id);
        return `${id}@${pkg ? pkg.def.version : "missing"}`;
      })
      .join(",");
  }

  private findEventById(eventId: string): StoredEvent | null {
    if (this.store.findEventById) {
      return this.store.findEventById(eventId);
    }
    return this.store.getAllEvents().find((e) => e.id === eventId) ?? null;
  }

  private findEventByIdempotencyKey(key: string): StoredEvent | null {
    if (this.store.findEventByIdempotencyKey) {
      return this.store.findEventByIdempotencyKey(key);
    }
    return this.store.getAllEvents().find((e) => e.idempotencyKey === key) ?? null;
  }

  getInstalledApps(): InstalledAppPin[] {
    const cacheKey = this.readCacheKey();
    if (this.cachedInstalledPins && this.matchesCacheKey(cacheKey)) {
      return this.cachedInstalledPins;
    }
    this.syncCacheKey(cacheKey);

    const installed = new Map<
      string,
      { pinnedVersion: string; installedAt: string; installedBy: string }
    >();

    const cp = this.store.getCheckpoint?.() ?? null;
    const last = cacheKey.last;
    const totalCount = cacheKey.eventCount;
    let eventsToScan: StoredEvent[] | null = null;

    if (
      cp &&
      last &&
      this.store.getEventsAfter &&
      cp.seq <= last.seq &&
      cp.eventCount <= totalCount
    ) {
      const tail = cp.seq === last.seq ? [] : this.store.getEventsAfter(cp.seq);
      const linkValid =
        cp.seq === last.seq
          ? last.hash === cp.headHash && totalCount === cp.eventCount
          : tail.length === totalCount - cp.eventCount && tail[0]?.prevHash === cp.headHash;
      if (linkValid) {
        for (const pin of cp.installedPins) {
          installed.set(pin.appId, {
            pinnedVersion: pin.pinnedVersion,
            installedAt: pin.installedAt,
            installedBy: pin.installedBy,
          });
        }
        eventsToScan = tail;
      }
    }

    for (const event of eventsToScan ?? this.store.getAllEvents()) {
      if (event.intentId === "kernel.installApp") {
        const appId = String(event.payload.appId ?? "").trim();
        if (appId) {
          const pkg = this.registry.get(appId);
          installed.set(appId, {
            pinnedVersion: String(event.payload.version ?? pkg?.def.version ?? "0.0.0"),
            installedAt: event.createdAt,
            installedBy: event.actorAlias,
          });
        }
      } else if (event.intentId === "kernel.uninstallApp") {
        const appId = String(event.payload.appId ?? "").trim();
        if (appId) {
          installed.delete(appId);
        }
      }
    }
    const result: InstalledAppPin[] = [];
    for (const [appId, pin] of installed.entries()) {
      const pkg = this.registry.get(appId);
      if (!pkg) {
        result.push({
          appId,
          pinnedVersion: pin.pinnedVersion,
          catalogVersion: "",
          versionMatch: false,
          missingFromCatalog: true,
          installedAt: pin.installedAt,
          installedBy: pin.installedBy,
        });
        continue;
      }
      const catalogVersion = pkg.def.version;
      result.push({
        appId,
        pinnedVersion: pin.pinnedVersion,
        catalogVersion,
        versionMatch: pin.pinnedVersion === catalogVersion,
        installedAt: pin.installedAt,
        installedBy: pin.installedBy,
      });
    }
    this.cachedInstalledPins = result;
    return result;
  }

  getMissingAppIds(): string[] {
    return this.getInstalledApps()
      .filter((p) => p.missingFromCatalog)
      .map((p) => p.appId);
  }

  getInstalledAppIds(): string[] {
    return this.getInstalledApps().map((p) => p.appId);
  }

  get schema(): CompiledCellSchema {
    const cacheKey = this.readCacheKey();
    if (this.cachedSchema && this.matchesCacheKey(cacheKey)) {
      return this.cachedSchema;
    }
    this.syncCacheKey(cacheKey);

    const installedApps = this.getInstalledAppIds()
      .map((id) => this.registry.get(id)?.def)
      .filter((def): def is NonNullable<typeof def> => Boolean(def));

    const compiled = composeApps(installedApps);
    this.cachedSchema = compiled;
    return compiled;
  }

  private async appendChainedEvent(input: {
    eventId?: string;
    intentId: string;
    appId: string;
    schemaVersion?: number;
    effectiveDate: string;
    actor: Principal;
    actorPubKey?: string;
    actorSig?: string;
    signedPayload?: Record<string, unknown>;
    idempotencyKey?: string;
    causality?: EventCausality;
    extraParents?: string[];
    encryption?: EventEncryptionMeta;
    payload: Record<string, unknown>;
  }): Promise<StoredEvent> {
    const createdAt = new Date().toISOString();
    const eventId = input.eventId && input.eventId.length > 0 ? input.eventId : createEventId();
    const last = this.store.getLastEvent();
    const prevHash = last ? last.hash : GENESIS_HASH;
    const extra = (input.extraParents ?? [])
      .map((p) => String(p).trim())
      .filter((p) => p.length > 0 && p !== prevHash);
    const parents = Array.from(new Set([prevHash, ...extra]));
    const schemaVersion =
      typeof input.schemaVersion === "number" && Number.isInteger(input.schemaVersion) && input.schemaVersion >= 1
        ? input.schemaVersion
        : 1;
    const payloadDigest = await computePayloadDigest(input.payload);

    const hashHeader = {
      id: eventId,
      cellId: this.cellId,
      intentId: input.intentId,
      appId: input.appId,
      schemaVersion,
      effectiveDate: input.effectiveDate,
      createdAt,
      actorId: input.actor.id,
      actorAlias: input.actor.alias,
      ...(input.actorPubKey ? { actorPubKey: input.actorPubKey } : {}),
      ...(input.actorSig ? { actorSig: input.actorSig } : {}),
      ...(input.signedPayload ? { signedPayload: input.signedPayload } : {}),
      ...(input.idempotencyKey ? { idempotencyKey: input.idempotencyKey } : {}),
      ...(input.causality ? { causality: input.causality } : {}),
      ...(input.encryption ? { encryption: input.encryption } : {}),
      payloadDigest,
    };

    const hash = await computeEventHash(parents, hashHeader);
    return this.store.appendEvent({
      ...hashHeader,
      payload: input.payload,
      parents,
      prevHash,
      hash,
    });
  }

  validateIntent(
    intentId: string,
    payload: Record<string, unknown>,
  ): { normalized: Record<string, unknown>; effectiveDate?: string } {
    const intent = this.schema.intents[intentId];
    if (!intent) {
      throw new IntentValidationError(`Unknown intent "${intentId}"`, {
        intentId: `Intent "${intentId}" is not installed in this Cell.`,
      });
    }

    const issues: Record<string, string> = {};
    const normalized: Record<string, unknown> = {};

    const isUpdateIntent = /\.update[A-Z]/.test(intentId);
    for (const field of intent.fields) {
      const hasOwn = Object.prototype.hasOwnProperty.call(payload, field.name);
      const rawVal = payload[field.name];
      if (
        hasOwn &&
        !field.required &&
        field.defaultValue === undefined &&
        (rawVal === null ||
          (isUpdateIntent &&
            rawVal === "" &&
            field.type !== "enum" &&
            field.type !== "boolean"))
      ) {
        normalized[field.name] = null;
        continue;
      }
      const { value, error } = coerceAndValidateField(field, rawVal);
      if (error) {
        issues[field.name] = error;
      } else if (value !== undefined) {
        normalized[field.name] = value;
      }
    }

    let effectiveDate: string | undefined;
    if (typeof payload.effectiveDate === "string" && payload.effectiveDate.trim()) {
      const d = payload.effectiveDate.trim();
      if (!DATE_RE.test(d)) {
        issues.effectiveDate = "Effective date must be in YYYY-MM-DD format.";
      } else {
        effectiveDate = d;
      }
    }

    if (Object.keys(issues).length > 0) {
      const firstError = Object.values(issues)[0];
      throw new IntentValidationError(firstError, issues);
    }

    return { normalized, effectiveDate };
  }

  async dispatchIntent(
    req: DispatchIntentRequest,
  ): Promise<{
    event: StoredEvent;
    events: StoredEvent[];
    projection: CellProjection;
    deduplicated?: boolean;
  }> {
    const { idempotencyKey, duplicate } = resolveIdempotency(
      req.idempotencyKey,
      req.intentId,
      (k) => this.findEventByIdempotencyKey(k),
      DISPATCH_ERRORS,
    );
    if (duplicate) {
      return {
        event: duplicate,
        events: [duplicate],
        projection: this.computeProjection(),
        deduplicated: true,
      };
    }

    assertOptimisticPreconditions(req, this.store, DISPATCH_ERRORS);

    const normalizedCausality = normalizeAndGuardCausality(
      req.causality,
      req.maxAgentHops,
      this.options.defaultMaxAgentHops ?? MAX_AGENT_HOP_DEPTH,
      (id) => this.findEventById(id),
      DISPATCH_ERRORS,
    );

    const currentSchema = this.schema;
    const intent = currentSchema.intents[req.intentId];
    if (!intent) {
      throw new IntentValidationError(`Unknown intent "${req.intentId}"`, {
        intentId: `Intent "${req.intentId}" is not installed in this Cell.`,
      });
    }

    // Single lazy projection cache reused across lens, TOFU guard, contact uniqueness, and ref resolution
    let currentEntities: Record<string, Record<string, EntityRecord>> | null = null;
    const getEntities = () => {
      if (!currentEntities) {
        currentEntities = this.computeProjection().entities;
      }
      return currentEntities;
    };

    if (req.lens) {
      const lensCheck = checkIntentAgainstLens(
        {
          intentId: req.intentId,
          payload: req.payload ?? {},
          causality: normalizedCausality,
        },
        currentSchema,
        getEntities(),
        req.lens,
      );
      if (!lensCheck.ok) {
        throw new IntentValidationError(lensCheck.message, lensCheck.issues);
      }
    }

    const { normalized, effectiveDate: payloadDate } = this.validateIntent(
      req.intentId,
      req.payload ?? {},
    );

    const effectiveDate = req.effectiveDate ?? payloadDate ?? todayIsoDate();
    if (!DATE_RE.test(effectiveDate)) {
      throw new IntentValidationError("Effective date must be in YYYY-MM-DD format.", {
        effectiveDate: "Effective date must be in YYYY-MM-DD format.",
      });
    }

    const { actorPubKey, actorSig, verifiedSignedPayload } = await verifyIntentActorSignature({
      cellId: this.cellId,
      intentId: req.intentId,
      effectiveDate,
      actor: req.actor,
      actorPubKey: req.actorPubKey,
      actorSig: req.actorSig,
      requireSigned: this.options.requireSignedIntents === true,
      normalizedPayload: normalized,
      rawPayload: req.payload ?? {},
      store: this.store,
      errors: DISPATCH_ERRORS,
    });

    // Enforce TOFU + app-contributed multi-key pinning, key revocation, and Core intentGuardHooks
    {
      const projEntities = getEntities();
      const projContacts = projEntities["core.contact"] ?? {};
      const handlers = this.getInstalledHandlers();

      const collectAuthorizedKeysForContact = (
        contactRec: EntityRecord | null | undefined,
        seedHandle?: string,
      ): { handleSet: Set<string>; keys: Set<string>; revoked: Set<string> } => {
        const handleSet = new Set<string>();
        if (seedHandle) {
          handleSet.add(normalizeHandle(seedHandle, seedHandle.startsWith("#") ? "#" : "@") || seedHandle);
        }
        if (contactRec) {
          const cur = normalizeHandle(
            contactRec.data?.alias,
            String(contactRec.data?.alias ?? "").trim().startsWith("#") ? "#" : "@",
          );
          if (cur) handleSet.add(cur);
          for (const prior of parseHandleSet(contactRec.data?.previousAliases)) {
            handleSet.add(prior);
          }
        }
        const revoked = new Set<string>();
        const trusted = new Set<string>();
        for (const h of handlers) {
          const contrib = h.contributeHandleKeys?.(handleSet, projEntities);
          if (!contrib) continue;
          for (const k of contrib.revoked) revoked.add(k);
          for (const k of contrib.trusted) trusted.add(k);
        }
        for (const k of revoked) trusted.delete(k);
        const pinned =
          typeof contactRec?.data?.signingPubKey === "string"
            ? contactRec.data.signingPubKey.trim()
            : "";
        if (pinned && !revoked.has(pinned)) {
          trusted.add(pinned);
        }
        return { handleSet, keys: trusted, revoked };
      };

      const actorCanon = normalizeHandle(req.actor.alias, "@") || req.actor.alias;
      const actorContact = currentSchema.entities["core.contact"]
        ? resolveEntityRecordByHandle(
            currentSchema,
            { "core.contact": projContacts },
            ["core.contact"],
            req.actor.alias,
          )
        : null;

      const {
        handleSet: actorHandleSet,
        keys: authorizedKeys,
        revoked: revokedKeys,
      } = collectAuthorizedKeysForContact(actorContact, actorCanon);

      if (actorPubKey && revokedKeys.has(actorPubKey)) {
        throw new IntentValidationError("This signing key has been revoked.", {
          actorSig: "Signing key belongs to a revoked endpoint.",
        });
      }

      const guardCtx: IntentGuardContext = {
        intentId: req.intentId,
        payload: normalized,
        actor: req.actor,
        actorPubKey,
        actorSig,
        lockedWorkspaceNonAdmin: req.lockedWorkspaceNonAdmin === true,
        actorHandles: actorHandleSet,
        entities: projEntities,
      };

      if (authorizedKeys.size > 0) {
        const isBootstrap =
          Boolean(actorPubKey && actorSig) &&
          handlers.some((h) => h.isBootstrapRequest?.(guardCtx) === true);
        if (!isBootstrap && (!actorPubKey || !actorSig || !authorizedKeys.has(actorPubKey))) {
          throw new IntentValidationError(
            `Handle "${req.actor.alias}" is cryptographically bound to authorized key(s); valid signature required.`,
            {
              actorSig: `Handle "${req.actor.alias}" requires a valid signature from a trusted key.`,
            },
          );
        }
      }

      // Protect cryptographically bound core.contact records & require proof-of-possession on local signingPubKey writes
      if (
        req.intentId === "core.createContact" ||
        req.intentId === "core.updateContact" ||
        req.intentId === "core.archiveContact" ||
        req.intentId === "core.restoreContact"
      ) {
        let targetContact: EntityRecord | undefined;
        if (req.intentId !== "core.createContact") {
          const rawCid = String(normalized.contactId ?? "").trim();
          targetContact =
            projContacts[rawCid] ??
            (rawCid.startsWith("@") || rawCid.startsWith("#")
              ? resolveEntityRecordByHandle(
                  currentSchema,
                  { "core.contact": projContacts },
                  ["core.contact"],
                  rawCid,
                )
              : undefined);
        }

        if (targetContact) {
          const targetAuth = collectAuthorizedKeysForContact(targetContact);
          if (targetAuth.keys.size > 0) {
            if (!actorPubKey || !actorSig || !targetAuth.keys.has(actorPubKey)) {
              throw new IntentValidationError(
                `Contact "${String(targetContact.data?.alias ?? targetContact.id)}" is cryptographically bound; valid signature from an authorized key for that handle is required.`,
                {
                  contactId: "Authorized cryptographic signature required to modify a key-bound handle.",
                },
              );
            }
          }
        }

        if (req.intentId === "core.createContact" || req.intentId === "core.updateContact") {
          const incomingSpk =
            typeof normalized.signingPubKey === "string" ? normalized.signingPubKey.trim() : "";
          const existingSpk =
            typeof targetContact?.data?.signingPubKey === "string"
              ? targetContact.data.signingPubKey.trim()
              : "";
          if (incomingSpk && incomingSpk !== existingSpk) {
            const effectiveRemote =
              typeof normalized.remoteCell === "string" && normalized.remoteCell.trim()
                ? normalized.remoteCell.trim()
                : typeof targetContact?.data?.remoteCell === "string"
                  ? targetContact.data.remoteCell.trim()
                  : "";
            const effectiveType = String(
              normalized.type ?? targetContact?.data?.type ?? "peer",
            ).toLowerCase();
            const isExternalFederationPin =
              Boolean(effectiveRemote) &&
              ["partner", "supplier", "customer"].includes(effectiveType);

            if (!isExternalFederationPin) {
              const rawTargetAlias = String(
                normalized.alias ?? targetContact?.data?.alias ?? "",
              ).trim();
              const targetPrefix: "@" | "#" = rawTargetAlias.startsWith("#") ? "#" : "@";
              const targetCanon = normalizeHandle(rawTargetAlias, targetPrefix);
              if (!targetCanon || !actorHandleSet.has(targetCanon)) {
                throw new IntentValidationError(
                  `Only "${targetCanon || rawTargetAlias}" can bind a local signing key to that handle.`,
                  { signingPubKey: "Sign in under this handle to bind its signing key." },
                );
              }
              const targetAuth = collectAuthorizedKeysForContact(targetContact, targetCanon);
              const signedWithNewOrExistingKey = Boolean(
                actorPubKey &&
                  actorSig &&
                  (actorPubKey === incomingSpk || targetAuth.keys.has(actorPubKey)),
              );
              if (!signedWithNewOrExistingKey) {
                throw new IntentValidationError(
                  "Binding a signing key requires a valid ECDSA proof-of-possession signature.",
                  { signingPubKey: "Sign the intent with the signing key being bound." },
                );
              }
              if (req.lockedWorkspaceNonAdmin) {
                const currentGranters = new Set(this.collectSigningKeyPosture().grantIssuers);
                if (!actorPubKey || !currentGranters.has(actorPubKey)) {
                  throw new IntentValidationError(
                    "Admin scope required to register a new signing key in a locked workspace.",
                    { signingPubKey: "Admin scope required in locked workspaces." },
                  );
                }
              }
            }
          }
        }
      }

      const owningHandler = handlers.find((h) => h.appId === intent.appId);
      owningHandler?.guardIntent?.(guardCtx);
      for (const hook of this.options.intentGuardHooks ?? []) {
        hook(guardCtx);
      }
    }

    // Kernel app lifecycle intents
    if (req.intentId === "kernel.installApp") {
      const targetAppId = String(normalized.appId ?? "").trim();
      const targetPkg = this.registry.get(targetAppId);
      if (!targetPkg) {
        throw new IntentValidationError(`App "${targetAppId}" was not found in the catalog.`, {
          appId: `Unknown app "${targetAppId}".`,
        });
      }
      if (
        normalized.version !== undefined &&
        String(normalized.version).trim() !== "" &&
        String(normalized.version).trim() !== targetPkg.def.version
      ) {
        const requested = String(normalized.version).trim();
        throw new IntentValidationError(
          `Version mismatch: requested "${requested}", catalog provides "${targetPkg.def.version}".`,
          { version: `Expected version "${targetPkg.def.version}".` },
        );
      }
      const installed = new Set(this.getInstalledAppIds());
      if (installed.has(targetAppId)) {
        throw new IntentValidationError(`App "${targetAppId}" is already installed.`, {
          appId: `App "${targetAppId}" is already installed.`,
        });
      }
      const toInstall = this.registry.resolveInstallOrder(targetAppId, installed);
      if (normalized.autoInstallDeps === false && toInstall.length > 1) {
        const missing = toInstall.slice(0, -1).join(", ");
        throw new IntentValidationError(
          `App "${targetAppId}" requires prerequisite app(s): ${missing}.`,
          { appId: `Install required app(s) first: ${missing}.` },
        );
      }

      const appended: StoredEvent[] = [];
      for (let i = 0; i < toInstall.length; i += 1) {
        const pkg = this.registry.get(toInstall[i])!;
        appended.push(
          await this.appendChainedEvent({
            intentId: "kernel.installApp",
            appId: "kernel",
            effectiveDate,
            actor: req.actor,
            ...(i === toInstall.length - 1 && idempotencyKey ? { idempotencyKey } : {}),
            ...(normalizedCausality ? { causality: normalizedCausality } : {}),
            payload: { appId: pkg.def.id, version: pkg.def.version },
          }),
        );
      }
      return { event: appended[appended.length - 1], events: appended, projection: this.computeProjection() };
    }

    if (req.intentId === "kernel.uninstallApp") {
      const targetAppId = String(normalized.appId ?? "").trim();
      const installed = new Set(this.getInstalledAppIds());
      if (!installed.has(targetAppId)) {
        throw new IntentValidationError(`App "${targetAppId}" is not installed.`, {
          appId: `App "${targetAppId}" is not currently installed.`,
        });
      }
      const dependents = this.registry.getDependents(targetAppId, installed);
      const cascade = normalized.cascade === true;
      if (dependents.length > 0 && !cascade) {
        const depList = dependents.join(", ");
        throw new IntentValidationError(
          `Cannot uninstall "${targetAppId}" while dependent app(s) are installed: ${depList}.`,
          { appId: `Uninstall dependent app(s) first or enable cascade: ${depList}.` },
        );
      }
      const toUninstall = cascade
        ? this.registry.resolveUninstallOrder(targetAppId, installed)
        : [targetAppId];

      const appended: StoredEvent[] = [];
      for (let i = 0; i < toUninstall.length; i += 1) {
        appended.push(
          await this.appendChainedEvent({
            intentId: "kernel.uninstallApp",
            appId: "kernel",
            effectiveDate,
            actor: req.actor,
            ...(i === toUninstall.length - 1 && idempotencyKey ? { idempotencyKey } : {}),
            ...(normalizedCausality ? { causality: normalizedCausality } : {}),
            payload: { appId: toUninstall[i] },
          }),
        );
      }
      return { event: appended[appended.length - 1], events: appended, projection: this.computeProjection() };
    }

    if (req.intentId === "kernel.configureUi") {
      const cleaned = cleanConfigureUiPayload(normalized, DISPATCH_ERRORS);
      const event = await this.appendChainedEvent({
        intentId: "kernel.configureUi",
        appId: "kernel",
        effectiveDate,
        actor: req.actor,
        ...(idempotencyKey ? { idempotencyKey } : {}),
        ...(normalizedCausality ? { causality: normalizedCausality } : {}),
        payload: cleaned,
      });
      return { event, events: [event], projection: this.computeProjection() };
    }

    // Preserve explicit record id only when permitted (e.g. deterministic seeds/internal tests), else UUID
    const explicitEventId =
      req.allowExplicitEventId !== false &&
      typeof req.payload?.__eventId === "string" &&
      req.payload.__eventId
        ? req.payload.__eventId
        : undefined;
    if (req.allowExplicitEventId === false && "__eventId" in normalized) {
      delete normalized.__eventId;
    }

    // Canonical handle uniqueness & normalization for core.contact
    if (req.intentId === "core.createContact" || req.intentId === "core.updateContact") {
      const rawAlias = String(normalized.alias ?? "");
      const prefix: "@" | "#" = rawAlias.trim().startsWith("#") ? "#" : "@";
      const canon = normalizeHandle(rawAlias, prefix);
      if (!canon) {
        throw new IntentValidationError("Enter a valid @handle using letters or numbers.", {
          alias: "Enter a valid @handle using letters or numbers.",
        });
      }
      normalized.alias = canon;

      if (normalized.signingPubKey !== undefined && String(normalized.signingPubKey).trim() !== "") {
        const pk = String(normalized.signingPubKey).trim();
        if (!isValidSigningPubKeyFormat(pk)) {
          throw new IntentValidationError("Signing key must be a valid p256_... public key token.", {
            signingPubKey: "Invalid ECDSA P-256 public key format.",
          });
        }
        normalized.signingPubKey = pk;
      }
      if (normalized.encryptionPubKey !== undefined && String(normalized.encryptionPubKey).trim() !== "") {
        const epk = String(normalized.encryptionPubKey).trim();
        if (!isValidEncryptionPubKeyFormat(epk)) {
          throw new IntentValidationError("Encryption key must be a valid ep256_... public key token.", {
            encryptionPubKey: "Invalid ECDH P-256 encryption key format.",
          });
        }
        normalized.encryptionPubKey = epk;
      }
      if (normalized.remoteCell !== undefined && String(normalized.remoteCell).trim() !== "") {
        const rawRemote = String(normalized.remoteCell).trim().replace(/^@+/, "").toLowerCase();
        if (!/^[a-z0-9][a-z0-9_-]{0,47}$/.test(rawRemote)) {
          throw new IntentValidationError("Linked Space handle must use lowercase letters, numbers, '-' or '_'.", {
            remoteCell: "Enter a valid Space handle like @northwind-hq.",
          });
        }
        normalized.remoteCell = `@${rawRemote}`;
      }

      if (req.intentId === "core.createContact") {
        const existing = resolveEntityRecordByHandle(currentSchema, getEntities(), ["core.contact"], canon);
        if (existing && existing.id !== explicitEventId) {
          const samePrimary = normalizeHandle(existing.data.alias, prefix) === canon;
          const matchesPrior = parseHandleSet(existing.data.previousAliases, prefix).includes(canon);
          if (samePrimary || matchesPrior) {
            const msg =
              existing.data.archived === true
                ? `Handle "${canon}" belongs to an archived account. Restore it instead of re-adding.`
                : matchesPrior
                  ? `Handle "${canon}" is reserved as a previous alias of "${String(existing.data.alias)}".`
                  : `Handle "${canon}" already exists in Directory.`;
            throw new IntentValidationError(msg, { alias: msg });
          }
        }
      }
    }

    // Protocol-level @handle / #handle resolution on type === "ref" fields (with opt-in __autoCreateHandle)
    const autoCreatedEvents: StoredEvent[] = [];
    const autoCreateHandle =
      this.options.allowAutoCreateHandles !== false && req.payload?.__autoCreateHandle === true;

    for (const field of intent.fields) {
      if (field.type !== "ref") continue;
      const rawRef = normalized[field.name];
      if (typeof rawRef !== "string") continue;
      const trimmedRef = rawRef.trim();
      if (!trimmedRef.startsWith("@") && !trimmedRef.startsWith("#")) continue;

      let candidateEntityIds: string[] = [];
      if (field.refEntity) {
        candidateEntityIds = [field.refEntity];
      } else if (field.refTrait) {
        candidateEntityIds = Object.values(currentSchema.entities)
          .filter(
            (e) =>
              e.appliedTraits.some((t) => t.traitId === field.refTrait) ||
              e.traits.includes(field.refTrait!),
          )
          .map((e) => e.id);
      }
      if (candidateEntityIds.length === 0) continue;

      const hit = resolveEntityRecordByHandle(currentSchema, getEntities(), candidateEntityIds, trimmedRef);
      if (hit) {
        normalized[field.name] = hit.id;
        continue;
      }

      if (
        autoCreateHandle &&
        candidateEntityIds.includes("core.contact") &&
        currentSchema.intents["core.createContact"]
      ) {
        const newHandle = normalizeHandle(trimmedRef, trimmedRef.startsWith("#") ? "#" : "@");
        if (newHandle) {
          const autoEv = await this.appendChainedEvent({
            intentId: "core.createContact",
            appId: "core",
            effectiveDate,
            actor: req.actor,
            payload: {
              alias: newHandle,
              type: newHandle.startsWith("#") ? "group" : "peer",
            },
          });
          autoCreatedEvents.push(autoEv);
          currentEntities = null;
          normalized[field.name] = autoEv.id;
          continue;
        }
      }

      throw new IntentValidationError(`Handle "${trimmedRef}" was not found for ${field.label}.`, {
        [field.name]: `Unknown handle "${trimmedRef}". Add it to Directory first or pass an existing handle.`,
      });
    }

    if (req.intentId === "core.updateContact") {
      const targetId = String(normalized.contactId ?? "");
      const canon = String(normalized.alias ?? "");
      const prefix: "@" | "#" = canon.startsWith("#") ? "#" : "@";
      const contacts = getEntities()["core.contact"] ?? {};
      const resolvedTarget =
        contacts[targetId] ??
        (targetId.startsWith("@") || targetId.startsWith("#")
          ? resolveEntityRecordByHandle(currentSchema, { "core.contact": contacts }, ["core.contact"], targetId)
          : undefined);
      const effectiveTargetId = resolvedTarget?.id ?? targetId;
      for (const other of Object.values(contacts)) {
        if (other.id === effectiveTargetId) continue;
        const collidesPrimary = normalizeHandle(other.data.alias, prefix) === canon;
        const collidesPrior = parseHandleSet(other.data.previousAliases, prefix).includes(canon);
        if (collidesPrimary || collidesPrior) {
          throw new IntentValidationError(
            `Handle "${canon}" is already claimed by another Directory account.`,
            { alias: `Handle "${canon}" is already claimed by another Directory account.` },
          );
        }
      }
    }

    const signedPayloadDiffers =
      Boolean(actorPubKey && actorSig) &&
      canonicalJson(verifiedSignedPayload) !== canonicalJson(normalized);

    const intentSchemaVersion =
      req.schemaVersion ?? this.registry.get(intent.appId)?.intentVersions?.[intent.id] ?? 1;

    const event = await this.appendChainedEvent({
      eventId: explicitEventId,
      intentId: intent.id,
      appId: intent.appId,
      schemaVersion: intentSchemaVersion,
      effectiveDate,
      actor: req.actor,
      actorPubKey,
      actorSig,
      ...(signedPayloadDiffers ? { signedPayload: verifiedSignedPayload } : {}),
      ...(idempotencyKey ? { idempotencyKey } : {}),
      ...(normalizedCausality ? { causality: normalizedCausality } : {}),
      ...(req.extraParents && req.extraParents.length > 0 ? { extraParents: req.extraParents } : {}),
      ...(req.encryption ? { encryption: req.encryption } : {}),
      payload: normalized,
    });

    const projection = this.computeProjection();
    return { event, events: [...autoCreatedEvents, event], projection };
  }

  computeProjection(): CellProjection {
    const cacheKey = this.readCacheKey();
    if (this.cachedProjection && this.matchesCacheKey(cacheKey)) {
      return this.cachedProjection;
    }
    this.syncCacheKey(cacheKey);

    const last = cacheKey.last;
    const totalCount = cacheKey.eventCount;
    const installedPins = this.getInstalledApps();
    const installedIds = installedPins.map((p) => p.appId);
    const appsSignature = this.buildAppsSignature(installedIds);
    const schema = this.schema;

    let entities: Record<string, Record<string, EntityRecord>> = {};
    let registerEntries: Record<string, RegisterEntry[]> = {};
    let uiConfig: CellUiConfig = {};
    let sandboxViolations: SandboxViolation[] = [];
    let eventsToApply: StoredEvent[] = [];
    let baseSignedCount = 0;
    let usedCheckpoint: StoredProjectionCheckpoint | null = null;

    const cp = this.store.getCheckpoint?.() ?? null;
    if (
      cp &&
      last &&
      totalCount > 0 &&
      this.store.getEventsAfter &&
      cp.appsSignature === appsSignature &&
      cp.seq <= last.seq &&
      cp.eventCount <= totalCount
    ) {
      const tail = cp.seq === last.seq ? [] : this.store.getEventsAfter(cp.seq);
      const linkValid =
        cp.seq === last.seq
          ? last.hash === cp.headHash && totalCount === cp.eventCount
          : tail.length === totalCount - cp.eventCount && tail[0]?.prevHash === cp.headHash;
      const hasLifecycleInTail = tail.some(
        (e) => e.intentId === "kernel.installApp" || e.intentId === "kernel.uninstallApp",
      );
      if (linkValid && !hasLifecycleInTail) {
        entities = cp.entities
          ? (structuredClone(cp.entities) as Record<string, Record<string, EntityRecord>>)
          : cp.entitiesJson
            ? (JSON.parse(cp.entitiesJson) as Record<string, Record<string, EntityRecord>>)
            : {};
        registerEntries = cp.registerEntries
          ? (structuredClone(cp.registerEntries) as Record<string, RegisterEntry[]>)
          : cp.registerEntriesJson
            ? (JSON.parse(cp.registerEntriesJson) as Record<string, RegisterEntry[]>)
            : {};
        uiConfig = cp.uiConfig
          ? (structuredClone(cp.uiConfig) as CellUiConfig)
          : cp.uiConfigJson
            ? (JSON.parse(cp.uiConfigJson) as CellUiConfig)
            : {};
        sandboxViolations = cp.sandboxViolations
          ? (structuredClone(cp.sandboxViolations) as SandboxViolation[])
          : cp.sandboxViolationsJson
            ? (JSON.parse(cp.sandboxViolationsJson) as SandboxViolation[])
            : [];
        eventsToApply = tail;
        baseSignedCount = cp.signedCount;
        usedCheckpoint = cp;
      }
    }

    if (!usedCheckpoint) {
      eventsToApply = totalCount > 0 ? this.store.getAllEvents() : [];
    }

    for (const entityId of Object.keys(schema.entities)) {
      if (!entities[entityId]) entities[entityId] = {};
    }
    for (const regId of Object.keys(schema.registers)) {
      if (!registerEntries[regId]) registerEntries[regId] = [];
    }

    const ctx: ProjectionContext = {
      schema,
      entities,
      upsertEntity(entityId, id, data, event) {
        if (!entities[entityId]) entities[entityId] = {};
        const existing = entities[entityId][id];
        if (existing) {
          const nextData: Record<string, unknown> = { ...existing.data };
          for (const [k, v] of Object.entries(data)) {
            if (v === null) {
              delete nextData[k];
            } else {
              nextData[k] = v;
            }
          }
          const updated: EntityRecord = {
            ...existing,
            data: nextData,
            updatedAt: event.createdAt,
          };
          entities[entityId][id] = updated;
          return updated;
        }
        const initialData: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(data)) {
          if (v !== null) initialData[k] = v;
        }
        const created: EntityRecord = {
          id,
          entityId,
          data: initialData,
          createdAt: event.createdAt,
          updatedAt: event.createdAt,
          createdBy: event.actorAlias,
          comments: [],
        };
        entities[entityId][id] = created;
        return created;
      },
      addComment(entityId, recordId, comment) {
        const record = entities[entityId]?.[recordId];
        if (!record) return;
        record.comments.push(comment);
        record.updatedAt = comment.createdAt;
      },
      emitRegisterEntry(registerId, groupKey, event, data) {
        if (!registerEntries[registerId]) registerEntries[registerId] = [];
        registerEntries[registerId].push({
          registerId,
          groupKey,
          effectiveDate: event.effectiveDate,
          seq: event.seq,
          eventId: event.id,
          intentId: event.intentId,
          data,
        });
      },
    };

    const pkgByApp = new Map<string, AppPackage>();
    for (const appId of installedIds) {
      const pkg = this.registry.get(appId);
      if (pkg) {
        pkgByApp.set(appId, pkg);
      }
    }

    let deltaSignedCount = 0;

    // Phase A: materialize entities & collect register entries in append order
    for (const event of eventsToApply) {
      if (event.actorPubKey && event.actorSig) {
        deltaSignedCount += 1;
      }
      if (event.appId === "kernel") {
        if (event.intentId === "kernel.configureUi") {
          const p = event.payload ?? {};
          if (p.reset === true) {
            uiConfig = {};
          }
          if (typeof p.brandLabel === "string") {
            if (p.brandLabel.trim()) uiConfig.brandLabel = p.brandLabel.trim();
            else delete uiConfig.brandLabel;
          }
          if (typeof p.accentColor === "string") {
            if (p.accentColor.trim() && HEX_COLOR_RE.test(p.accentColor.trim())) {
              uiConfig.accentColor = p.accentColor.trim();
            } else {
              delete uiConfig.accentColor;
            }
          }
          if (p.density === "comfortable" || p.density === "compact") {
            uiConfig.density = p.density as UiDensity;
          }
          if (typeof p.activeShell === "string") {
            const rawShell = p.activeShell.trim();
            if (rawShell && rawShell !== "auto" && SLOT_NAME_RE.test(rawShell)) {
              uiConfig.activeShell = rawShell;
            } else {
              delete uiConfig.activeShell;
            }
          }
          if (
            p.workspaceMode === "standard" ||
            p.workspaceMode === "chat-first" ||
            p.workspaceMode === "workbench"
          ) {
            uiConfig.workspaceMode = p.workspaceMode as WorkspaceMode;
          }
          if (
            p.workbenchLayout === "2-col" ||
            p.workbenchLayout === "3-col" ||
            p.workbenchLayout === "grid"
          ) {
            uiConfig.workbenchLayout = p.workbenchLayout as WorkbenchLayoutMode;
          }
          if (typeof p.workbenchPanes === "string") {
            const panes = p.workbenchPanes
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean)
              .slice(0, 8);
            if (panes.length > 0) uiConfig.workbenchPanes = panes;
            else delete uiConfig.workbenchPanes;
          }
          if (typeof p.workbenchSplit === "number" && Number.isInteger(p.workbenchSplit)) {
            if (p.workbenchSplit >= 20 && p.workbenchSplit <= 80) {
              uiConfig.workbenchSplit = p.workbenchSplit;
            }
          }
          if (typeof p.defaultView === "string") {
            if (p.defaultView.trim()) uiConfig.defaultView = p.defaultView.trim();
            else delete uiConfig.defaultView;
          }
          if (typeof p.entityId === "string" && p.entityId.trim()) {
            const eid = p.entityId.trim();
            const nextViews = { ...(uiConfig.entityViews ?? {}) };
            const prev = { ...(nextViews[eid] ?? {}) };
            if (typeof p.entitySlot === "string") {
              if (p.entitySlot.trim()) prev.slot = p.entitySlot.trim();
              else delete prev.slot;
            }
            if (typeof p.groupByField === "string") {
              if (p.groupByField.trim()) prev.groupByField = p.groupByField.trim();
              else delete prev.groupByField;
            }
            if (Object.keys(prev).length > 0) nextViews[eid] = prev;
            else delete nextViews[eid];
            uiConfig.entityViews = nextViews;
          }
        }
        continue;
      }
      if (event.payloadDetached) {
        continue;
      }
      const pkg = pkgByApp.get(event.appId);
      if (pkg) {
        const effectiveEvent = pkg.upcastEvent ? pkg.upcastEvent(event) : event;
        const sandboxedCtx = createSandboxedContext(
          pkg.def,
          schema,
          ctx,
          effectiveEvent,
          sandboxViolations,
        );
        pkg.handler.applyEvent(effectiveEvent, sandboxedCtx);
      }
    }

    if (
      last &&
      totalCount > 0 &&
      this.store.saveCheckpoint &&
      (!usedCheckpoint || eventsToApply.length >= CHECKPOINT_INTERVAL)
    ) {
      const rawPins: CheckpointInstalledPin[] = installedPins.map((p) => ({
        appId: p.appId,
        pinnedVersion: p.pinnedVersion,
        installedAt: p.installedAt,
        installedBy: p.installedBy,
      }));
      this.store.saveCheckpoint({
        seq: last.seq,
        eventCount: totalCount,
        headHash: last.hash,
        signedCount: baseSignedCount + deltaSignedCount,
        appsSignature,
        installedPins: rawPins,
        entities: entities as Record<string, Record<string, unknown>>,
        registerEntries: registerEntries as Record<string, unknown[]>,
        uiConfig: uiConfig as Record<string, unknown>,
        sandboxViolations: sandboxViolations as unknown[],
        ...(usedCheckpoint?.verifiedSeq !== undefined
          ? {
              verifiedSeq: usedCheckpoint.verifiedSeq,
              verifiedEventCount: usedCheckpoint.verifiedEventCount,
              verifiedHeadHash: usedCheckpoint.verifiedHeadHash,
              verifiedSignedCount: usedCheckpoint.verifiedSignedCount,
              verifiedInstalledAppIds: usedCheckpoint.verifiedInstalledAppIds,
            }
          : cp?.verifiedSeq !== undefined && cp.verifiedSeq <= last.seq
            ? {
                verifiedSeq: cp.verifiedSeq,
                verifiedEventCount: cp.verifiedEventCount,
                verifiedHeadHash: cp.verifiedHeadHash,
                verifiedSignedCount: cp.verifiedSignedCount,
                verifiedInstalledAppIds: cp.verifiedInstalledAppIds,
              }
            : {}),
        createdAt: new Date().toISOString(),
      });
    }

    // Phase B: sort every register's entries by (effectiveDate ASC, seq ASC)
    // so backdated events deterministically recalculate running balances & costs.
    const registers: Record<string, RegisterRow[]> = {};
    const registerHistory: Record<string, RegisterEntry[]> = {};

    for (const [regId, regDef] of Object.entries(schema.registers)) {
      const sorted = (registerEntries[regId] ?? []).slice().sort((a, b) => {
        if (a.effectiveDate !== b.effectiveDate) {
          return a.effectiveDate < b.effectiveDate ? -1 : 1;
        }
        return a.seq - b.seq;
      });
      registerHistory[regId] = sorted;
      const handler = pkgByApp.get(regDef.appId)?.handler;
      if (handler?.reduceRegister) {
        registers[regId] = handler.reduceRegister(regId, sorted, entities);
      } else {
        registers[regId] = sorted.map((entry) => ({
          groupKey: entry.groupKey,
          values: {
            effectiveDate: entry.effectiveDate,
            seq: entry.seq,
            ...entry.data,
          },
        }));
      }
    }

    const projection: CellProjection = {
      entities,
      registers,
      registerHistory,
      uiConfig,
      sandboxViolations,
      lastSeq: last ? last.seq : 0,
      eventCount: totalCount,
      replayedAt: new Date().toISOString(),
    };
    this.cachedProjection = projection;
    return projection;
  }

  async verifyChain(opts: { fromCheckpoint?: boolean } = {}): Promise<ChainVerificationResult> {
    const last = this.store.getLastEvent();
    const totalCount = this.store.getEventCount();
    if (!last || totalCount === 0) {
      return {
        valid: true,
        checked: 0,
        signedCount: 0,
        headHash: GENESIS_HASH,
      };
    }

    const cp = this.store.getCheckpoint?.() ?? null;
    let events: StoredEvent[];
    let prevHash = GENESIS_HASH;
    let signedCount = 0;
    let installedAtSeq = new Set<string>();
    let fromCheckpointSeq: number | undefined;

    if (
      opts.fromCheckpoint &&
      cp &&
      this.store.getEventsAfter &&
      cp.verifiedSeq !== undefined &&
      cp.verifiedEventCount !== undefined &&
      cp.verifiedHeadHash &&
      cp.verifiedSeq <= last.seq &&
      cp.verifiedEventCount <= totalCount
    ) {
      const tail = cp.verifiedSeq === last.seq ? [] : this.store.getEventsAfter(cp.verifiedSeq);
      const linkValid =
        cp.verifiedSeq === last.seq
          ? last.hash === cp.verifiedHeadHash && totalCount === cp.verifiedEventCount
          : tail.length === totalCount - cp.verifiedEventCount &&
            tail[0]?.prevHash === cp.verifiedHeadHash;
      if (linkValid) {
        events = tail;
        prevHash = cp.verifiedHeadHash;
        signedCount = cp.verifiedSignedCount ?? 0;
        installedAtSeq = new Set(cp.verifiedInstalledAppIds ?? []);
        fromCheckpointSeq = cp.verifiedSeq;
      } else {
        events = this.store.getAllEvents();
      }
    } else {
      events = this.store.getAllEvents();
    }

    const headHash = last.hash;
    const seenHashes = new Set<string>([GENESIS_HASH, prevHash]);
    const isFullScan = fromCheckpointSeq === undefined;

    for (const event of events) {
      const parents = Array.isArray(event.parents) && event.parents.length > 0 ? event.parents : [event.prevHash];
      if (event.prevHash !== prevHash || parents[0] !== prevHash) {
        return {
          valid: false,
          checked: totalCount,
          signedCount,
          headHash,
          brokenAtSeq: event.seq,
          reason: `Event #${event.seq} prevHash / DAG parent[0] mismatch.`,
        };
      }
      if (isFullScan) {
        for (const parentHash of parents) {
          if (!seenHashes.has(parentHash)) {
            return {
              valid: false,
              checked: totalCount,
              signedCount,
              headHash,
              brokenAtSeq: event.seq,
              reason: `Event #${event.seq} references unknown Merkle DAG parent "${parentHash}".`,
            };
          }
        }
      }
      if (!event.payloadDetached) {
        const actualPayloadDigest = await computePayloadDigest(event.payload);
        if (actualPayloadDigest !== event.payloadDigest) {
          return {
            valid: false,
            checked: totalCount,
            signedCount,
            headHash,
            brokenAtSeq: event.seq,
            reason: `Event #${event.seq} payloadDigest mismatch (possible payload tampering).`,
          };
        }
      }
      const expected = await computeEventHash(parents, {
        id: event.id,
        cellId: event.cellId,
        intentId: event.intentId,
        appId: event.appId,
        schemaVersion: event.schemaVersion ?? 1,
        effectiveDate: event.effectiveDate,
        createdAt: event.createdAt,
        actorId: event.actorId,
        actorAlias: event.actorAlias,
        ...(event.actorPubKey ? { actorPubKey: event.actorPubKey } : {}),
        ...(event.actorSig ? { actorSig: event.actorSig } : {}),
        ...(event.signedPayload ? { signedPayload: event.signedPayload } : {}),
        ...(event.idempotencyKey ? { idempotencyKey: event.idempotencyKey } : {}),
        ...(event.causality ? { causality: event.causality } : {}),
        ...(event.encryption ? { encryption: event.encryption } : {}),
        payloadDigest: event.payloadDigest,
      });
      if (expected !== event.hash) {
        return {
          valid: false,
          checked: totalCount,
          signedCount,
          headHash,
          brokenAtSeq: event.seq,
          reason: `Event #${event.seq} SHA-256 digest mismatch (possible tampering).`,
        };
      }
      seenHashes.add(event.hash);

      if (event.actorPubKey || event.actorSig) {
        if (!event.actorPubKey || !event.actorSig) {
          return {
            valid: false,
            checked: totalCount,
            signedCount,
            headHash,
            brokenAtSeq: event.seq,
            reason: `Event #${event.seq} has incomplete cryptographic signature metadata.`,
          };
        }
        if (!event.payloadDetached) {
          const claimPayload = event.signedPayload ?? event.payload;
          const sigOk = await verifyIntentClaim(
            event.actorPubKey,
            {
              cellId: event.cellId,
              intentId: event.intentId,
              effectiveDate: event.effectiveDate,
              actorId: event.actorId,
              actorAlias: event.actorAlias,
              payload: claimPayload,
            },
            event.actorSig,
          );
          if (!sigOk) {
            return {
              valid: false,
              checked: totalCount,
              signedCount,
              headHash,
              brokenAtSeq: event.seq,
              reason: `Event #${event.seq} ECDSA P-256 signature verification failed.`,
            };
          }
        }
        signedCount += 1;
      }

      if (event.intentId === "kernel.installApp") {
        const appId = String(event.payload.appId ?? "").trim();
        if (!appId) {
          return {
            valid: false,
            checked: totalCount,
            headHash,
            brokenAtSeq: event.seq,
            reason: `Event #${event.seq} causal lifecycle violation: missing appId in kernel.installApp.`,
          };
        }
        if (installedAtSeq.has(appId)) {
          return {
            valid: false,
            checked: totalCount,
            headHash,
            brokenAtSeq: event.seq,
            reason: `Event #${event.seq} causal lifecycle violation: app "${appId}" is already installed.`,
          };
        }
        installedAtSeq.add(appId);
      } else if (event.intentId === "kernel.uninstallApp") {
        const appId = String(event.payload.appId ?? "").trim();
        if (!appId || !installedAtSeq.has(appId)) {
          return {
            valid: false,
            checked: totalCount,
            headHash,
            brokenAtSeq: event.seq,
            reason: `Event #${event.seq} causal lifecycle violation: app "${appId || "(empty)"}" was not installed.`,
          };
        }
        installedAtSeq.delete(appId);
      } else if (event.appId !== "kernel") {
        if (!installedAtSeq.has(event.appId)) {
          return {
            valid: false,
            checked: totalCount,
            headHash,
            brokenAtSeq: event.seq,
            reason: `Event #${event.seq} causal lifecycle violation: app "${event.appId}" was not installed.`,
          };
        }
      }

      prevHash = event.hash;
    }

    const latestCp = this.store.getCheckpoint?.() ?? null;
    if (
      latestCp &&
      this.store.saveCheckpoint &&
      latestCp.seq === last.seq &&
      latestCp.headHash === prevHash &&
      latestCp.verifiedSeq !== last.seq
    ) {
      this.store.saveCheckpoint({
        ...latestCp,
        verifiedSeq: last.seq,
        verifiedEventCount: totalCount,
        verifiedHeadHash: prevHash,
        verifiedSignedCount: signedCount,
        verifiedInstalledAppIds: [...installedAtSeq],
      });
    }

    return {
      valid: true,
      checked: totalCount,
      signedCount,
      ...(fromCheckpointSeq !== undefined ? { fromCheckpointSeq } : {}),
      headHash: prevHash,
    };
  }

  async simulateIntents(input: {
    intents: DispatchIntentRequest[];
    ephemeralPackages?: AppPackage[];
  }): Promise<DryRunSimulationResult> {
    const shadowStore = new MemoryFactLogStore();
    for (const ev of this.store.getAllEvents()) {
      const { seq: _seq, ...rest } = ev;
      shadowStore.appendEvent(rest);
    }
    const existingCp = this.store.getCheckpoint?.() ?? null;
    if (existingCp) {
      shadowStore.saveCheckpoint(existingCp);
    }

    const shadowRegistry = new AppRegistry();
    const overrideIds = new Set((input.ephemeralPackages ?? []).map((p) => p.def.id));
    for (const pkg of this.registry.listPackages()) {
      if (!overrideIds.has(pkg.def.id)) {
        shadowRegistry.register(pkg);
      }
    }
    for (const pkg of input.ephemeralPackages ?? []) {
      shadowRegistry.register(pkg);
    }

    const shadowEngine = new CellEngine(this.cellId, shadowStore, shadowRegistry);
    const baseLast = shadowStore.getLastEvent();
    const baseSeq = baseLast ? baseLast.seq : 0;
    const baseHeadHash = baseLast ? baseLast.hash : GENESIS_HASH;
    const beforeProj = shadowEngine.computeProjection();
    const simulatedEvents: StoredEvent[] = [];

    for (let i = 0; i < input.intents.length; i += 1) {
      try {
        const res = await shadowEngine.dispatchIntent(input.intents[i]);
        if (!res.deduplicated) {
          simulatedEvents.push(...res.events);
        }
      } catch (err) {
        if (err instanceof CausalConflictError) {
          return {
            ok: false,
            dryRun: true,
            baseSeq,
            baseHeadHash,
            failedAtIndex: i,
            error: err.message,
            conflict: true,
            currentSeq: err.currentSeq,
            currentHeadHash: err.currentHeadHash,
            missedEvents: err.missedEvents,
          };
        }
        if (err instanceof IntentValidationError) {
          return {
            ok: false,
            dryRun: true,
            baseSeq,
            baseHeadHash,
            failedAtIndex: i,
            error: err.message,
            issues: err.issues,
          };
        }
        return {
          ok: false,
          dryRun: true,
          baseSeq,
          baseHeadHash,
          failedAtIndex: i,
          error: err instanceof Error ? err.message : String(err),
        };
      }
    }

    const afterProj = shadowEngine.computeProjection();
    const afterLast = shadowStore.getLastEvent();
    const entityDiffs: DryRunEntityDiff[] = [];
    const allEntityIds = new Set([
      ...Object.keys(beforeProj.entities),
      ...Object.keys(afterProj.entities),
    ]);
    for (const entityId of allEntityIds) {
      const beforeMap = beforeProj.entities[entityId] ?? {};
      const afterMap = afterProj.entities[entityId] ?? {};
      const addedIds: string[] = [];
      const updatedIds: string[] = [];
      for (const [rid, rec] of Object.entries(afterMap)) {
        if (!beforeMap[rid]) {
          addedIds.push(rid);
        } else if (canonicalJson(beforeMap[rid].data) !== canonicalJson(rec.data)) {
          updatedIds.push(rid);
        }
      }
      if (addedIds.length > 0 || updatedIds.length > 0) {
        entityDiffs.push({ entityId, addedIds, updatedIds });
      }
    }

    const registerDiffs: DryRunRegisterDiff[] = [];
    const allRegIds = new Set([
      ...Object.keys(beforeProj.registers),
      ...Object.keys(afterProj.registers),
    ]);
    for (const registerId of allRegIds) {
      const beforeRows = beforeProj.registers[registerId] ?? [];
      const afterRows = afterProj.registers[registerId] ?? [];
      const beforeByKey = new Map(beforeRows.map((r) => [r.groupKey, canonicalJson(r.values)]));
      const changedRows = afterRows.filter((r) => beforeByKey.get(r.groupKey) !== canonicalJson(r.values));
      if (changedRows.length > 0 || beforeRows.length !== afterRows.length) {
        registerDiffs.push({
          registerId,
          beforeCount: beforeRows.length,
          afterCount: afterRows.length,
          changedRows,
        });
      }
    }

    return {
      ok: true,
      dryRun: true,
      baseSeq,
      baseHeadHash,
      finalSeq: afterLast ? afterLast.seq : 0,
      headHash: afterLast ? afterLast.hash : GENESIS_HASH,
      simulatedEvents,
      projection: afterProj,
      sandboxViolationsDelta: afterProj.sandboxViolations.slice(beforeProj.sandboxViolations.length),
      entityDiffs,
      registerDiffs,
    };
  }

  async exportBundle(): Promise<CellExportBundle> {
    const events = this.store.getAllEvents();
    const verification = await this.verifyChain();
    return {
      format: "sovereign-cell-bundle/v1",
      exportedAt: new Date().toISOString(),
      cellId: this.cellId,
      apps: this.schema.apps,
      installedApps: this.getInstalledApps(),
      headHash: verification.headHash,
      chainValid: verification.valid,
      eventCount: events.length,
      events,
    };
  }

  /**
   * Cryptographically verifies an exported `sovereign-cell-bundle/v1` in a shadow store
   * (format, sequence continuity, SHA-256 hashes, Merkle DAG parent links, payloadDigest,
   * ECDSA signatures, and causal app install lifecycle) before committing to an empty store
   * or fast-forwarding a strictly matching prefix. Never rewrites or rebases committed history.
   */
  async importBundle(bundle: CellExportBundle): Promise<{
    ok: boolean;
    importedCount: number;
    skippedCount: number;
    headHash: string;
    lastSeq: number;
    error?: string;
    brokenAtSeq?: number;
  }> {
    if (!bundle || bundle.format !== "sovereign-cell-bundle/v1" || !Array.isArray(bundle.events)) {
      return {
        ok: false,
        importedCount: 0,
        skippedCount: 0,
        headHash: this.store.getLastEvent()?.hash ?? GENESIS_HASH,
        lastSeq: this.store.getLastEvent()?.seq ?? 0,
        error: 'Unsupported bundle format. Expected "sovereign-cell-bundle/v1" with events[].',
      };
    }

    const incoming = bundle.events;
    const shadowStore = new MemoryFactLogStore();
    for (let i = 0; i < incoming.length; i += 1) {
      const ev = incoming[i];
      if (!ev || ev.seq !== i + 1 || !ev.id || !ev.hash || !ev.prevHash) {
        return {
          ok: false,
          importedCount: 0,
          skippedCount: 0,
          headHash: this.store.getLastEvent()?.hash ?? GENESIS_HASH,
          lastSeq: this.store.getLastEvent()?.seq ?? 0,
          brokenAtSeq: i + 1,
          error: `Bundle event at index ${i} has invalid sequence or missing hash metadata.`,
        };
      }
      shadowStore.appendEvent({
        id: ev.id,
        cellId: ev.cellId,
        intentId: ev.intentId,
        appId: ev.appId,
        schemaVersion: ev.schemaVersion ?? 1,
        effectiveDate: ev.effectiveDate,
        createdAt: ev.createdAt,
        actorId: ev.actorId,
        actorAlias: ev.actorAlias,
        ...(ev.actorPubKey ? { actorPubKey: ev.actorPubKey } : {}),
        ...(ev.actorSig ? { actorSig: ev.actorSig } : {}),
        ...(ev.signedPayload ? { signedPayload: ev.signedPayload } : {}),
        ...(ev.idempotencyKey ? { idempotencyKey: ev.idempotencyKey } : {}),
        ...(ev.causality ? { causality: ev.causality } : {}),
        ...(ev.encryption ? { encryption: ev.encryption } : {}),
        payloadDigest: ev.payloadDigest,
        ...(ev.payloadDetached ? { payloadDetached: true } : {}),
        payload: ev.payload ?? {},
        parents: Array.isArray(ev.parents) && ev.parents.length > 0 ? [...ev.parents] : [ev.prevHash],
        prevHash: ev.prevHash,
        hash: ev.hash,
      });
    }

    const shadowEngine = new CellEngine(bundle.cellId || this.cellId, shadowStore, this.registry, this.options);
    const verification = await shadowEngine.verifyChain();
    if (!verification.valid) {
      return {
        ok: false,
        importedCount: 0,
        skippedCount: 0,
        headHash: this.store.getLastEvent()?.hash ?? GENESIS_HASH,
        lastSeq: this.store.getLastEvent()?.seq ?? 0,
        brokenAtSeq: verification.brokenAtSeq,
        error: verification.reason ?? "Bundle cryptographic verification failed.",
      };
    }

    if (bundle.headHash && verification.headHash !== bundle.headHash) {
      return {
        ok: false,
        importedCount: 0,
        skippedCount: 0,
        headHash: this.store.getLastEvent()?.hash ?? GENESIS_HASH,
        lastSeq: this.store.getLastEvent()?.seq ?? 0,
        error: "Bundle headHash does not match computed tip hash.",
      };
    }

    const existing = this.store.getAllEvents();
    if (existing.length > incoming.length) {
      return {
        ok: false,
        importedCount: 0,
        skippedCount: 0,
        headHash: this.store.getLastEvent()?.hash ?? GENESIS_HASH,
        lastSeq: this.store.getLastEvent()?.seq ?? 0,
        error: "Cannot import: target Cell already has more events than the bundle.",
      };
    }
    for (let i = 0; i < existing.length; i += 1) {
      if (existing[i].id !== incoming[i].id || existing[i].hash !== incoming[i].hash) {
        return {
          ok: false,
          importedCount: 0,
          skippedCount: 0,
          headHash: this.store.getLastEvent()?.hash ?? GENESIS_HASH,
          lastSeq: this.store.getLastEvent()?.seq ?? 0,
          brokenAtSeq: i + 1,
          error: `Cannot import: target Cell history diverges from bundle at seq #${i + 1}.`,
        };
      }
    }

    let importedCount = 0;
    for (let i = existing.length; i < incoming.length; i += 1) {
      const ev = incoming[i];
      this.store.appendEvent({
        id: ev.id,
        cellId: ev.cellId,
        intentId: ev.intentId,
        appId: ev.appId,
        schemaVersion: ev.schemaVersion ?? 1,
        effectiveDate: ev.effectiveDate,
        createdAt: ev.createdAt,
        actorId: ev.actorId,
        actorAlias: ev.actorAlias,
        ...(ev.actorPubKey ? { actorPubKey: ev.actorPubKey } : {}),
        ...(ev.actorSig ? { actorSig: ev.actorSig } : {}),
        ...(ev.signedPayload ? { signedPayload: ev.signedPayload } : {}),
        ...(ev.idempotencyKey ? { idempotencyKey: ev.idempotencyKey } : {}),
        ...(ev.causality ? { causality: ev.causality } : {}),
        ...(ev.encryption ? { encryption: ev.encryption } : {}),
        payloadDigest: ev.payloadDigest,
        ...(ev.payloadDetached ? { payloadDetached: true } : {}),
        payload: ev.payload ?? {},
        parents: Array.isArray(ev.parents) && ev.parents.length > 0 ? [...ev.parents] : [ev.prevHash],
        prevHash: ev.prevHash,
        hash: ev.hash,
      });
      importedCount += 1;
    }

    if (importedCount > 0) {
      this.store.clearCheckpoint?.();
      this.invalidateCache();
    }

    const last = this.store.getLastEvent();
    return {
      ok: true,
      importedCount,
      skippedCount: existing.length,
      headHash: last ? last.hash : GENESIS_HASH,
      lastSeq: last ? last.seq : 0,
    };
  }
}

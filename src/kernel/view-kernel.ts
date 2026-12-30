/**
 * Layer 1/4: First-Class Multi-Cell ViewKernel
 * Pure, deterministic composition of N mounted Cells through algebraic ScopeLenses,
 * cross-Cell joins, cross-Cell rollups, graceful degraded mounts, and write routing.
 * Zero domain coupling, zero network/SQL/DOM dependencies.
 */

import type { EnvelopeKind } from "./envelope";
import type { CompiledCellSchema, EntityRecord, RegisterRow } from "./ir";
import {
  matchesScopePattern,
  narrowScopeLens,
  projectCellThroughLens,
  type ScopeLensSpec,
} from "./lens";
import {
  formatRecordUri,
  normalizeCellSlug,
  type CrossCellJoinSpec,
  type CrossCellRollupSpec,
  type ExperienceViewSpec,
  type MountedCellSnapshot,
  type MountStatus,
  type RollupOp,
} from "./mount-graph";

export interface MountedRecord extends EntityRecord {
  _uri: string;
  _mountAlias: string;
  _originCell: string;
  _originId: string;
  _joined?: Record<string, MountedRecord | MountedRecord[] | null>;
}

export interface MountedRegisterRow extends RegisterRow {
  _mountAlias: string;
  _originCell: string;
}

export interface MountedMountReport {
  alias: string;
  cellId: string;
  status: MountStatus;
  required: boolean;
  degraded: boolean;
  recordCount: number;
  registerRowCount: number;
  error?: string;
  cachedAt?: string;
}

export interface CrossCellRollupResult {
  id: string;
  op: RollupOp;
  total: number;
  count: number;
  groups?: Record<string, number>;
  contributingMounts: string[];
  missingMounts: string[];
}

export interface ComposedExperienceView {
  viewId: string;
  title: string;
  /** True when at least one declared mount is offline, restricted, or unreachable */
  partial: boolean;
  /** True when all required mounts are live or cached-offline */
  healthy: boolean;
  mounts: Record<string, MountedMountReport>;
  /** Records indexed by mountAlias -> entityId -> recordId -> MountedRecord */
  byMount: Record<string, Record<string, Record<string, MountedRecord>>>;
  /** Unified symmetric URI map: `@cellId::entityId::recordId` -> MountedRecord */
  recordsByUri: Record<string, MountedRecord>;
  /** Unified entity buckets across all available mounts, keyed by symmetric `_uri` */
  entities: Record<string, Record<string, MountedRecord>>;
  /** Unified registers across all available mounts */
  registers: Record<string, MountedRegisterRow[]>;
  /** Merged schema across all available lensed mounts */
  schema: CompiledCellSchema;
  /** Computed cross-Cell rollups */
  rollups: Record<string, CrossCellRollupResult>;
}

export type ResolvedWritePlan =
  | {
      ok: true;
      routeId: string;
      mode: "direct-intent" | "signed-envelope";
      targetMount: string;
      targetCellId: string;
      intentId: string;
      envelopeKind?: EnvelopeKind;
      receiptMount?: string;
      receiptCellId?: string;
      receiptIntentId?: string;
    }
  | {
      ok: false;
      routeId: string;
      reason: string;
    };

function normalizeJoinKey(raw: unknown): string | null {
  if (raw === undefined || raw === null) return null;
  const s = String(raw).trim();
  if (!s) return null;
  return s.toLowerCase();
}

function readRecordField(rec: MountedRecord, field: string): unknown {
  if (field === "id") return rec._originId;
  if (field === "_uri") return rec._uri;
  if (field === "_originCell") return rec._originCell;
  return rec.data?.[field];
}

function computeAggregate(op: RollupOp, values: number[]): number {
  if (op === "count") return values.length;
  if (values.length === 0) return 0;
  if (op === "sum") return values.reduce((acc, v) => acc + v, 0);
  if (op === "avg") return values.reduce((acc, v) => acc + v, 0) / values.length;
  if (op === "min") return Math.min(...values);
  return Math.max(...values);
}

/**
 * Pure multi-Cell view composition kernel:
 * 1. Projects every mounted Cell through its monotonically narrowed ScopeLens.
 * 2. Addresses every record via symmetric `@cellId::entityId::recordId` URIs.
 * 3. Preserves graceful degraded stubs for restricted/offline/unreachable mounts.
 * 4. Executes declarative cross-Cell joins and cross-Cell rollups.
 */
export function composeMountedView(
  spec: ExperienceViewSpec,
  snapshots: readonly MountedCellSnapshot[],
): ComposedExperienceView {
  const snapByAlias = new Map<string, MountedCellSnapshot>();
  for (const snap of snapshots) {
    snapByAlias.set(snap.alias, snap);
  }

  const mounts: Record<string, MountedMountReport> = {};
  const byMount: Record<string, Record<string, Record<string, MountedRecord>>> = {};
  const recordsByUri: Record<string, MountedRecord> = {};
  const entities: Record<string, Record<string, MountedRecord>> = {};
  const registers: Record<string, MountedRegisterRow[]> = {};

  const mergedSchema: CompiledCellSchema = {
    version: "sovereign-cell-ir/v1",
    apps: [],
    traits: {},
    entities: {},
    registers: {},
    uiSurfaces: [],
    intents: {},
    shells: {},
    mcpTools: [],
  };
  const seenApps = new Set<string>();
  const seenSurfaces = new Set<string>();
  const seenTools = new Set<string>();

  let partial = false;
  let healthy = true;

  for (const mountSpec of spec.mounts) {
    const alias = mountSpec.alias;
    const cellId = normalizeCellSlug(mountSpec.cellId);
    const required = mountSpec.required === true;
    const snap = snapByAlias.get(alias);

    if (!snap || snap.status === "unreachable" || snap.status === "restricted" || !snap.schema || !snap.projection) {
      const status: MountStatus = snap?.status ?? "unreachable";
      partial = true;
      if (required) healthy = false;
      mounts[alias] = {
        alias,
        cellId: snap ? normalizeCellSlug(snap.cellId) : cellId,
        status,
        required,
        degraded: true,
        recordCount: 0,
        registerRowCount: 0,
        error: snap?.error ?? `Mount "${alias}" (@${cellId}) is ${status}.`,
        ...(snap?.cachedAt ? { cachedAt: snap.cachedAt } : {}),
      };
      byMount[alias] = {};
      continue;
    }

    if (snap.status !== "live") {
      partial = true;
    }

    const mountLens: ScopeLensSpec | undefined =
      mountSpec.lens || mountSpec.mode
        ? { ...(mountSpec.lens ?? {}), ...(mountSpec.mode ? { mode: mountSpec.mode } : {}) }
        : undefined;
    const effectiveMountLens = narrowScopeLens(
      narrowScopeLens(snap.effectiveLens, mountLens),
      spec.compositeLens,
    );

    const lensed = projectCellThroughLens({
      schema: snap.schema,
      projection: snap.projection,
      lens: effectiveMountLens,
      scopes: snap.scopes,
      allowedIntents: snap.allowedIntents,
    });

    for (const app of lensed.schema.apps ?? []) {
      if (!seenApps.has(app.id)) {
        seenApps.add(app.id);
        mergedSchema.apps.push(app);
      }
    }
    for (const [k, v] of Object.entries(lensed.schema.traits ?? {})) {
      if (!mergedSchema.traits[k]) mergedSchema.traits[k] = v;
    }
    for (const [k, v] of Object.entries(lensed.schema.entities ?? {})) {
      if (!mergedSchema.entities[k]) mergedSchema.entities[k] = v;
    }
    for (const [k, v] of Object.entries(lensed.schema.registers ?? {})) {
      if (!mergedSchema.registers[k]) mergedSchema.registers[k] = v;
    }
    for (const [k, v] of Object.entries(lensed.schema.intents ?? {})) {
      if (!mergedSchema.intents[k]) mergedSchema.intents[k] = v;
    }
    for (const [k, v] of Object.entries(lensed.schema.shells ?? {})) {
      if (!mergedSchema.shells[k]) mergedSchema.shells[k] = v;
    }
    for (const s of lensed.schema.uiSurfaces ?? []) {
      if (!seenSurfaces.has(s.id)) {
        seenSurfaces.add(s.id);
        mergedSchema.uiSurfaces.push(s);
      }
    }
    for (const t of lensed.schema.mcpTools ?? []) {
      if (!seenTools.has(t.name)) {
        seenTools.add(t.name);
        mergedSchema.mcpTools.push(t);
      }
    }

    const mountEntities: Record<string, Record<string, MountedRecord>> = {};
    let recordCount = 0;
    const snapCellId = normalizeCellSlug(snap.cellId || cellId);

    for (const [entityId, bucket] of Object.entries(lensed.projection.entities ?? {})) {
      mountEntities[entityId] = {};
      if (!entities[entityId]) entities[entityId] = {};
      for (const [origId, rec] of Object.entries(bucket ?? {})) {
        const uri = formatRecordUri(snapCellId, entityId, origId);
        const mounted: MountedRecord = {
          ...rec,
          id: origId,
          entityId,
          data: { ...(rec.data ?? {}) },
          _uri: uri,
          _mountAlias: alias,
          _originCell: snapCellId,
          _originId: origId,
        };
        mountEntities[entityId][origId] = mounted;
        recordsByUri[uri] = mounted;
        entities[entityId][uri] = mounted;
        recordCount += 1;
      }
    }
    byMount[alias] = mountEntities;

    let registerRowCount = 0;
    for (const [regId, rows] of Object.entries(lensed.projection.registers ?? {})) {
      if (!registers[regId]) registers[regId] = [];
      for (const row of rows ?? []) {
        registers[regId].push({
          ...row,
          _mountAlias: alias,
          _originCell: snapCellId,
        });
        registerRowCount += 1;
      }
    }

    mounts[alias] = {
      alias,
      cellId: snapCellId,
      status: snap.status,
      required,
      degraded: snap.status !== "live",
      recordCount,
      registerRowCount,
      ...(snap.error ? { error: snap.error } : {}),
      ...(snap.cachedAt ? { cachedAt: snap.cachedAt } : {}),
    };
  }

  // Execute declarative cross-Cell joins
  for (const join of spec.joins ?? []) {
    applyCrossCellJoin(join, byMount);
  }

  // Execute declarative cross-Cell rollups
  const rollups: Record<string, CrossCellRollupResult> = {};
  for (const rollup of spec.rollups ?? []) {
    rollups[rollup.id] = evaluateCrossCellRollup(rollup, spec, mounts, byMount, registers);
  }

  return {
    viewId: spec.id,
    title: spec.title,
    partial,
    healthy,
    mounts,
    byMount,
    recordsByUri,
    entities,
    registers,
    schema: mergedSchema,
    rollups,
  };
}

function applyCrossCellJoin(
  join: CrossCellJoinSpec,
  byMount: Record<string, Record<string, Record<string, MountedRecord>>>,
): void {
  const leftBucket = byMount[join.leftMount]?.[join.leftEntityId];
  const rightBucket = byMount[join.rightMount]?.[join.rightEntityId];
  if (!leftBucket) return;

  const rightIndex = new Map<string, MountedRecord[]>();
  if (rightBucket) {
    for (const rRec of Object.values(rightBucket)) {
      const key = normalizeJoinKey(readRecordField(rRec, join.rightField));
      if (!key) continue;
      let list = rightIndex.get(key);
      if (!list) {
        list = [];
        rightIndex.set(key, list);
      }
      list.push(rRec);
    }
  }

  const cardinality = join.cardinality ?? "one";
  for (const lRec of Object.values(leftBucket)) {
    const key = normalizeJoinKey(readRecordField(lRec, join.leftField));
    const hits = key ? rightIndex.get(key) ?? [] : [];
    if (!lRec._joined) lRec._joined = {};
    lRec._joined[join.asField] = cardinality === "many" ? hits : hits[0] ?? null;
  }
}

function evaluateCrossCellRollup(
  rollup: CrossCellRollupSpec,
  spec: ExperienceViewSpec,
  mounts: Record<string, MountedMountReport>,
  byMount: Record<string, Record<string, Record<string, MountedRecord>>>,
  registers: Record<string, MountedRegisterRow[]>,
): CrossCellRollupResult {
  const targetAliases = rollup.sourceMounts
    ? [...rollup.sourceMounts]
    : spec.mounts.map((m) => m.alias);

  const contributingMounts: string[] = [];
  const missingMounts: string[] = [];
  const allValues: number[] = [];
  const groupedValues = new Map<string, number[]>();

  const pushSample = (val: number, groupKey?: string) => {
    allValues.push(val);
    if (rollup.groupBy) {
      const gk = groupKey || "(none)";
      let arr = groupedValues.get(gk);
      if (!arr) {
        arr = [];
        groupedValues.set(gk, arr);
      }
      arr.push(val);
    }
  };

  for (const alias of targetAliases) {
    const rep = mounts[alias];
    if (!rep || rep.status === "unreachable" || rep.status === "restricted") {
      missingMounts.push(alias);
      continue;
    }
    contributingMounts.push(alias);

    if (rollup.entityId) {
      const bucket = byMount[alias]?.[rollup.entityId] ?? {};
      for (const rec of Object.values(bucket)) {
        const groupKey = rollup.groupBy ? String(rec.data?.[rollup.groupBy] ?? "") : undefined;
        if (rollup.op === "count") {
          pushSample(1, groupKey);
        } else if (rollup.field) {
          const num = Number(rec.data?.[rollup.field]);
          if (Number.isFinite(num)) pushSample(num, groupKey);
        }
      }
    } else if (rollup.registerId) {
      const rows = (registers[rollup.registerId] ?? []).filter((r) => r._mountAlias === alias);
      for (const row of rows) {
        const groupKey = rollup.groupBy
          ? String(row.values?.[rollup.groupBy] ?? row.groupKey ?? "")
          : undefined;
        if (rollup.op === "count") {
          pushSample(1, groupKey);
        } else if (rollup.field) {
          const num = Number(row.values?.[rollup.field]);
          if (Number.isFinite(num)) pushSample(num, groupKey);
        }
      }
    }
  }

  let groups: Record<string, number> | undefined;
  if (rollup.groupBy) {
    groups = {};
    for (const [gk, vals] of groupedValues.entries()) {
      groups[gk] = computeAggregate(rollup.op, vals);
    }
  }

  return {
    id: rollup.id,
    op: rollup.op,
    total: computeAggregate(rollup.op, allValues),
    count: allValues.length,
    ...(groups ? { groups } : {}),
    contributingMounts,
    missingMounts,
  };
}

/**
 * Deterministically selects whether a UI action dispatches a direct Intent on the target Cell
 * (when caller holds write/admin capability + intent allowance on a live mount) or degrades
 * cleanly to a Signed Cross-Cell Envelope (with optional local receipt mount).
 */
export function resolveWriteRoute(
  spec: ExperienceViewSpec,
  routeId: string,
  snapshots: readonly MountedCellSnapshot[],
): ResolvedWritePlan {
  const route = (spec.writeRoutes ?? []).find((r) => r.id === routeId);
  if (!route) {
    return { ok: false, routeId, reason: `Unknown write route "${routeId}".` };
  }
  const targetSpec = spec.mounts.find((m) => m.alias === route.targetMount);
  if (!targetSpec) {
    return {
      ok: false,
      routeId,
      reason: `Write route "${routeId}" references unknown mount "${route.targetMount}".`,
    };
  }
  const targetSnap = snapshots.find((s) => s.alias === route.targetMount);
  const targetCellId = normalizeCellSlug(targetSnap?.cellId || targetSpec.cellId);
  const receiptSpec = route.receiptMount
    ? spec.mounts.find((m) => m.alias === route.receiptMount)
    : undefined;
  const receiptSnap = route.receiptMount
    ? snapshots.find((s) => s.alias === route.receiptMount)
    : undefined;
  const receiptCellId = receiptSpec
    ? normalizeCellSlug(receiptSnap?.cellId || receiptSpec.cellId)
    : undefined;

  const scopes = targetSnap?.scopes ?? [];
  const hasWriteScope = scopes.includes("admin") || scopes.includes("write");
  const intentAllowedByToken =
    !targetSnap?.allowedIntents ||
    targetSnap.allowedIntents.length === 0 ||
    matchesScopePattern(targetSnap.allowedIntents, route.intentId);
  const mergedLens = narrowScopeLens(targetSnap?.effectiveLens, targetSpec.lens);
  const intentAllowedByLens =
    mergedLens?.intents === undefined || matchesScopePattern(mergedLens.intents, route.intentId);
  const intentExistsOnTarget =
    !targetSnap?.schema || Boolean(targetSnap.schema.intents[route.intentId]);

  if (
    targetSnap &&
    targetSnap.status === "live" &&
    hasWriteScope &&
    intentAllowedByToken &&
    intentAllowedByLens &&
    intentExistsOnTarget
  ) {
    return {
      ok: true,
      routeId: route.id,
      mode: "direct-intent",
      targetMount: route.targetMount,
      targetCellId,
      intentId: route.intentId,
      ...(route.receiptMount && receiptCellId
        ? {
            receiptMount: route.receiptMount,
            receiptCellId,
            ...(route.receiptIntentId ? { receiptIntentId: route.receiptIntentId } : {}),
          }
        : {}),
    };
  }

  if (route.envelopeKind) {
    return {
      ok: true,
      routeId: route.id,
      mode: "signed-envelope",
      targetMount: route.targetMount,
      targetCellId,
      intentId: route.intentId,
      envelopeKind: route.envelopeKind,
      ...(route.receiptMount && receiptCellId
        ? {
            receiptMount: route.receiptMount,
            receiptCellId,
            ...(route.receiptIntentId ? { receiptIntentId: route.receiptIntentId } : {}),
          }
        : {}),
    };
  }

  return {
    ok: false,
    routeId: route.id,
    reason: `Caller lacks direct write scope for "${route.intentId}" on mount "${route.targetMount}" (@${targetCellId}) and no envelope fallback is configured.`,
  };
}

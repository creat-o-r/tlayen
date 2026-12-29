/**
 * Layer 1/4: Pure Scope Lens Engine (Virtual Sub-Cells)
 * Zero Cloudflare, HTTP, SQL, or DOM dependencies.
 * Unifies declarative attenuation across scgrant_ chains, MCP tools/resources,
 * browser UI surfaces, <sc-sandbox-frame> embeds, and multi-agent delegations.
 */

import type { CellProjection, CompiledCellSchema, EntityRecord } from "./ir";
import type { EventCausality, StoredEvent } from "./storage";

export type LensAccessScope = "read" | "write" | "admin";

export interface ScopeLensSpec {
  origin?: string;
  cells?: readonly string[];
  peers?: readonly string[];
  entities?: readonly string[];
  withTraits?: readonly string[];
  registers?: readonly string[];
  intents?: readonly string[];
  scopeRefs?: readonly string[];
  where?: Readonly<Record<string, readonly (string | number | boolean)[]>>;
  maxHops?: number;
}

const EMPTY_SENTINEL = "__none__";

function cleanStringList(list: readonly string[] | undefined): string[] | undefined {
  if (!Array.isArray(list)) return undefined;
  return Array.from(new Set(list.map((s) => String(s).trim()).filter(Boolean)));
}

function normalizeCellPatternToken(raw: string, primaryCellId?: string): string {
  const cleaned = String(raw ?? "").trim().replace(/^@+/, "").toLowerCase();
  if (cleaned === "local" && primaryCellId) {
    return primaryCellId.trim().replace(/^@+/, "").toLowerCase();
  }
  return cleaned;
}

function stripShardPrefix(raw: string): string {
  const idx = raw.indexOf("::");
  return raw.startsWith("@") && idx > 1 ? raw.slice(idx + 2) : raw;
}

export function matchesCellScopePattern(
  patterns: readonly string[] | undefined,
  candidateCellId: string,
  primaryCellId?: string,
): boolean {
  if (patterns === undefined) return true;
  if (patterns.length === 0) return false;
  const candidate = normalizeCellPatternToken(candidateCellId, primaryCellId);
  if (!candidate) return false;
  for (const raw of patterns) {
    const pat = normalizeCellPatternToken(raw, primaryCellId);
    if (!pat || pat === EMPTY_SENTINEL) continue;
    if (pat === "*") return true;
    if (pat.endsWith("*")) {
      const prefix = pat.slice(0, -1);
      if (candidate.startsWith(prefix)) return true;
    } else if (pat === candidate) {
      return true;
    }
  }
  return false;
}

export function intersectCellScopePatterns(
  parent?: readonly string[],
  child?: readonly string[],
  primaryCellId?: string,
): string[] | undefined {
  if (parent === undefined && child === undefined) return undefined;
  if (parent === undefined) {
    return Array.from(
      new Set((child ?? []).map((s) => normalizeCellPatternToken(s, primaryCellId)).filter(Boolean)),
    );
  }
  if (child === undefined) {
    return Array.from(
      new Set((parent ?? []).map((s) => normalizeCellPatternToken(s, primaryCellId)).filter(Boolean)),
    );
  }

  const pList = Array.from(
    new Set(parent.map((s) => normalizeCellPatternToken(s, primaryCellId)).filter(Boolean)),
  );
  const cList = Array.from(
    new Set(child.map((s) => normalizeCellPatternToken(s, primaryCellId)).filter(Boolean)),
  );
  if (pList.length === 0 || cList.length === 0) return [EMPTY_SENTINEL];

  const covers = (outer: string, inner: string): boolean => {
    if (outer === "*") return true;
    if (inner === "*") return false;
    if (outer === inner) return true;
    if (outer.endsWith("*")) {
      return inner.startsWith(outer.slice(0, -1));
    }
    return false;
  };

  const result = new Set<string>();
  for (const p of pList) {
    if (p === EMPTY_SENTINEL) continue;
    for (const c of cList) {
      if (c === EMPTY_SENTINEL) continue;
      if (covers(p, c)) result.add(c);
      else if (covers(c, p)) result.add(p);
    }
  }
  return result.size > 0 ? Array.from(result) : [EMPTY_SENTINEL];
}

function lensHasScope(scopes: readonly LensAccessScope[], required: LensAccessScope): boolean {
  if (scopes.includes("admin")) return true;
  if (required === "write") return scopes.includes("write");
  if (required === "read") return scopes.includes("read") || scopes.includes("write");
  return false;
}

function lensRequiredScopeForIntent(intentId: string): LensAccessScope {
  return intentId.startsWith("kernel.") ? "admin" : "write";
}

export function matchesScopePattern(
  patterns: readonly string[] | undefined,
  candidateId: string,
): boolean {
  if (patterns === undefined) return true;
  if (patterns.length === 0) return false;
  for (const raw of patterns) {
    const pat = raw.trim();
    if (!pat || pat === EMPTY_SENTINEL) continue;
    if (pat === "*") return true;
    if (pat.endsWith(".*")) {
      const prefix = pat.slice(0, -1); // includes trailing "."
      if (candidateId.startsWith(prefix)) return true;
    } else if (pat === candidateId) {
      return true;
    }
  }
  return false;
}

export function intersectScopePatterns(
  parent?: readonly string[],
  child?: readonly string[],
): string[] | undefined {
  if (parent === undefined && child === undefined) return undefined;
  if (parent === undefined) return cleanStringList(child);
  if (child === undefined) return cleanStringList(parent);

  const pList = cleanStringList(parent) ?? [];
  const cList = cleanStringList(child) ?? [];
  if (pList.length === 0 || cList.length === 0) return [EMPTY_SENTINEL];

  const result = new Set<string>();
  const patternCovers = (outer: string, inner: string): boolean => {
    if (outer === "*") return true;
    if (inner === "*") return false;
    if (outer === inner) return true;
    if (outer.endsWith(".*")) {
      const prefix = outer.slice(0, -1);
      return inner.startsWith(prefix);
    }
    return false;
  };

  for (const p of pList) {
    if (p === EMPTY_SENTINEL) continue;
    for (const c of cList) {
      if (c === EMPTY_SENTINEL) continue;
      if (patternCovers(p, c)) {
        result.add(c);
      } else if (patternCovers(c, p)) {
        result.add(p);
      }
    }
  }
  return result.size > 0 ? Array.from(result) : [EMPTY_SENTINEL];
}

export function narrowScopeLens(
  parent?: ScopeLensSpec,
  child?: ScopeLensSpec,
): ScopeLensSpec | undefined {
  if (!parent && !child) return undefined;
  if (!parent) return cloneScopeLens(child);
  if (!child) return cloneScopeLens(parent);

  const out: ScopeLensSpec = {};
  const origin = child.origin ?? parent.origin;
  if (origin) out.origin = origin;

  const cells = intersectCellScopePatterns(parent.cells, child.cells);
  if (cells !== undefined) out.cells = cells;

  const peers = intersectCellScopePatterns(parent.peers, child.peers);
  if (peers !== undefined) out.peers = peers;

  const entities = intersectScopePatterns(parent.entities, child.entities);
  if (entities !== undefined) out.entities = entities;

  const withTraits = intersectScopePatterns(parent.withTraits, child.withTraits);
  if (withTraits !== undefined) out.withTraits = withTraits;

  const registers = intersectScopePatterns(parent.registers, child.registers);
  if (registers !== undefined) out.registers = registers;

  const intents = intersectScopePatterns(parent.intents, child.intents);
  if (intents !== undefined) out.intents = intents;

  if (parent.scopeRefs !== undefined || child.scopeRefs !== undefined) {
    if (parent.scopeRefs === undefined) {
      out.scopeRefs = cleanStringList(child.scopeRefs);
    } else if (child.scopeRefs === undefined) {
      out.scopeRefs = cleanStringList(parent.scopeRefs);
    } else {
      const pSet = new Set((cleanStringList(parent.scopeRefs) ?? []).map((x) => x.toLowerCase()));
      const hit = (cleanStringList(child.scopeRefs) ?? []).filter((x) => pSet.has(x.toLowerCase()));
      out.scopeRefs = hit.length > 0 ? hit : [EMPTY_SENTINEL];
    }
  }

  if (parent.where || child.where) {
    const mergedWhere: Record<string, Array<string | number | boolean>> = {};
    const keys = new Set([
      ...Object.keys(parent.where ?? {}),
      ...Object.keys(child.where ?? {}),
    ]);
    for (const k of keys) {
      const pv = parent.where?.[k];
      const cv = child.where?.[k];
      if (pv && cv) {
        const pSet = new Set(pv);
        mergedWhere[k] = cv.filter((v) => pSet.has(v));
      } else if (pv) {
        mergedWhere[k] = [...pv];
      } else if (cv) {
        mergedWhere[k] = [...cv];
      }
    }
    out.where = mergedWhere;
  }

  if (typeof parent.maxHops === "number" && typeof child.maxHops === "number") {
    out.maxHops = Math.min(parent.maxHops, child.maxHops);
  } else if (typeof parent.maxHops === "number") {
    out.maxHops = parent.maxHops;
  } else if (typeof child.maxHops === "number") {
    out.maxHops = child.maxHops;
  }

  return out;
}

export function unionScopeLenses(a: ScopeLensSpec, b: ScopeLensSpec): ScopeLensSpec {
  const out: ScopeLensSpec = {};
  const origin = a.origin && b.origin ? `${a.origin}+${b.origin}` : a.origin ?? b.origin;
  if (origin) out.origin = origin;

  const unionList = (x?: readonly string[], y?: readonly string[]) => {
    if (x === undefined || y === undefined) return undefined;
    return Array.from(new Set([...x, ...y].filter((s) => s !== EMPTY_SENTINEL)));
  };

  const cells = unionList(a.cells, b.cells);
  if (cells !== undefined) out.cells = cells;
  const peers = unionList(a.peers, b.peers);
  if (peers !== undefined) out.peers = peers;
  const entities = unionList(a.entities, b.entities);
  if (entities !== undefined) out.entities = entities;
  const withTraits = unionList(a.withTraits, b.withTraits);
  if (withTraits !== undefined) out.withTraits = withTraits;
  const registers = unionList(a.registers, b.registers);
  if (registers !== undefined) out.registers = registers;
  const intents = unionList(a.intents, b.intents);
  if (intents !== undefined) out.intents = intents;
  const scopeRefs = unionList(a.scopeRefs, b.scopeRefs);
  if (scopeRefs !== undefined) out.scopeRefs = scopeRefs;

  if (a.where && b.where) {
    const mergedWhere: Record<string, Array<string | number | boolean>> = {};
    for (const k of Object.keys(a.where)) {
      if (k in b.where) {
        mergedWhere[k] = Array.from(new Set([...a.where[k], ...b.where[k]]));
      }
    }
    if (Object.keys(mergedWhere).length > 0) out.where = mergedWhere;
  }

  if (typeof a.maxHops === "number" && typeof b.maxHops === "number") {
    out.maxHops = Math.max(a.maxHops, b.maxHops);
  }
  return out;
}

export function cloneScopeLens(lens?: ScopeLensSpec): ScopeLensSpec | undefined {
  if (!lens) return undefined;
  const out: ScopeLensSpec = {};
  if (lens.origin) out.origin = lens.origin;
  if (lens.cells !== undefined) out.cells = [...lens.cells];
  if (lens.peers !== undefined) out.peers = [...lens.peers];
  if (lens.entities !== undefined) out.entities = [...lens.entities];
  if (lens.withTraits !== undefined) out.withTraits = [...lens.withTraits];
  if (lens.registers !== undefined) out.registers = [...lens.registers];
  if (lens.intents !== undefined) out.intents = [...lens.intents];
  if (lens.scopeRefs !== undefined) out.scopeRefs = [...lens.scopeRefs];
  if (lens.where) {
    const w: Record<string, Array<string | number | boolean>> = {};
    for (const [k, v] of Object.entries(lens.where)) {
      w[k] = [...v];
    }
    out.where = w;
  }
  if (typeof lens.maxHops === "number") out.maxHops = lens.maxHops;
  return out;
}

function recordMatchesScopeRefs(rec: EntityRecord, refSet: ReadonlySet<string>): boolean {
  const idLower = rec.id.toLowerCase();
  if (refSet.has(idLower) || refSet.has(stripShardPrefix(rec.id).toLowerCase())) return true;
  for (const val of Object.values(rec.data ?? {})) {
    if (typeof val === "string") {
      const trimmed = val.trim();
      if (refSet.has(trimmed.toLowerCase()) || refSet.has(stripShardPrefix(trimmed).toLowerCase())) {
        return true;
      }
    }
  }
  return false;
}

export function hasDataRestrictionOnLens(lens?: ScopeLensSpec): boolean {
  return Boolean(
    lens &&
      (lens.cells !== undefined ||
        lens.peers !== undefined ||
        lens.entities !== undefined ||
        lens.withTraits !== undefined ||
        lens.registers !== undefined ||
        lens.intents !== undefined ||
        lens.scopeRefs !== undefined ||
        lens.where !== undefined),
  );
}

export function filterEventsThroughLens(
  events: readonly StoredEvent[],
  input: {
    fullSchema: CompiledCellSchema;
    lensedSchema: CompiledCellSchema;
    lensedProjection: CellProjection;
    lens?: ScopeLensSpec;
  },
): StoredEvent[] {
  if (!hasDataRestrictionOnLens(input.lens)) return [...events];
  const { fullSchema, lensedSchema, lensedProjection, lens } = input;
  const hasRecordFilter = lens?.scopeRefs !== undefined || lens?.where !== undefined;
  const visibleAppIds = new Set<string>([
    ...Object.values(lensedSchema.entities).map((e) => e.appId),
    ...Object.values(lensedSchema.registers).map((r) => r.appId),
    ...Object.values(lensedSchema.intents).map((i) => i.appId),
  ]);

  return events.filter((ev) => {
    if (ev.appId === "kernel") {
      return (
        lens?.entities === undefined &&
        lens?.withTraits === undefined &&
        !hasRecordFilter &&
        (lens?.intents === undefined || matchesScopePattern(lens.intents, ev.intentId))
      );
    }
    const idef = fullSchema.intents[ev.intentId];
    if (
      lens?.intents !== undefined &&
      !matchesScopePattern(lens.intents, ev.intentId) &&
      (!idef?.targetEntityId || !lensedSchema.entities[idef.targetEntityId])
    ) {
      return false;
    }
    if (idef?.targetEntityId) {
      if (!lensedSchema.entities[idef.targetEntityId]) return false;
      if (hasRecordFilter) {
        const bucket = lensedProjection.entities[idef.targetEntityId] ?? {};
        if (bucket[ev.id]) return true;
        return Object.values(ev.payload ?? {}).some((v) => typeof v === "string" && Boolean(bucket[v]));
      }
      return true;
    }
    return visibleAppIds.has(ev.appId);
  });
}

export interface LensableEnvelopeLike {
  fromCell: string;
  toCell: string;
  direction?: string;
  sourceEntityId?: string;
  sourceRecordId?: string;
  suggestedIntentId?: string;
}

export function filterEnvelopesThroughLens<T extends LensableEnvelopeLike>(
  envelopes: readonly T[],
  input: {
    cellId: string;
    lensedSchema: CompiledCellSchema;
    lensedProjection: CellProjection;
    lens?: ScopeLensSpec;
  },
): T[] {
  if (!hasDataRestrictionOnLens(input.lens)) return [...envelopes];
  const { cellId, lensedSchema, lensedProjection, lens } = input;
  const hasRecordFilter = lens?.scopeRefs !== undefined || lens?.where !== undefined;

  return envelopes.filter((env) => {
    const otherCell = env.fromCell === cellId ? env.toCell : env.fromCell;
    if (lens?.peers !== undefined && !matchesCellScopePattern(lens.peers, otherCell, cellId)) {
      return false;
    }
    if (
      lens?.cells !== undefined &&
      !matchesCellScopePattern(lens.cells, otherCell, cellId) &&
      !matchesCellScopePattern(lens.cells, cellId, cellId)
    ) {
      return false;
    }
    if (env.sourceEntityId && env.fromCell === cellId) {
      if (
        (lens?.entities !== undefined || lens?.withTraits !== undefined) &&
        !lensedSchema.entities[env.sourceEntityId]
      ) {
        return false;
      }
      if (hasRecordFilter && env.sourceRecordId && !lensedProjection.entities[env.sourceEntityId]?.[env.sourceRecordId]) {
        return false;
      }
    }
    if (env.suggestedIntentId && env.toCell === cellId) {
      if (lens?.intents !== undefined && !matchesScopePattern(lens.intents, env.suggestedIntentId)) {
        return false;
      }
    }
    return true;
  });
}

export function checkEnvelopeAgainstLens(input: {
  direction: "send" | "resolve";
  localCellId: string;
  remoteCellId: string;
  sourceEntityId?: string;
  sourceRecordId?: string;
  suggestedIntentId?: string;
  suggestedPayload?: Record<string, unknown>;
  fullSchema: CompiledCellSchema;
  fullProjection: CellProjection;
  lens?: ScopeLensSpec;
}): { ok: true } | { ok: false; message: string } {
  if (!input.lens) return { ok: true };
  if (
    input.lens.peers !== undefined &&
    !matchesCellScopePattern(input.lens.peers, input.remoteCellId, input.localCellId)
  ) {
    return {
      ok: false,
      message: `Scope lens does not permit cross-Space envelopes with "@${input.remoteCellId}".`,
    };
  }
  if (input.direction === "send") {
    if (input.sourceEntityId) {
      const lensed = projectCellThroughLens({
        schema: input.fullSchema,
        projection: input.fullProjection,
        lens: input.lens,
      });
      if (!lensed.schema.entities[input.sourceEntityId]) {
        return {
          ok: false,
          message: `Scope lens does not permit exporting entity "${input.sourceEntityId}".`,
        };
      }
      if (input.sourceRecordId && !lensed.projection.entities[input.sourceEntityId]?.[input.sourceRecordId]) {
        return {
          ok: false,
          message: `Source record "${input.sourceRecordId}" is outside the active Scope Lens.`,
        };
      }
    }
  }
  if (input.direction === "resolve" && input.suggestedIntentId) {
    const check = checkIntentAgainstLens(
      { intentId: input.suggestedIntentId, payload: input.suggestedPayload ?? {} },
      input.fullSchema,
      input.fullProjection.entities,
      input.lens,
    );
    if (!check.ok) {
      return { ok: false, message: check.message };
    }
  }
  return { ok: true };
}

export interface FederatedCellSliceInput {
  cellId: string;
  schema: CompiledCellSchema;
  projection: CellProjection;
  lens?: ScopeLensSpec;
  scopes?: readonly LensAccessScope[];
  allowedIntents?: readonly string[];
}

export interface ShardedEntityRecord extends EntityRecord {
  _originCell: string;
  _originId: string;
}

export function mergeFederatedCellViews(input: {
  primaryCellId: string;
  cells: readonly FederatedCellSliceInput[];
  compositeLens?: ScopeLensSpec;
}): {
  includedCells: string[];
  excludedByLensCells: string[];
  schema: CompiledCellSchema;
  projection: CellProjection;
} {
  const primary = normalizeCellPatternToken(input.primaryCellId);
  const includedCells: string[] = [];
  const excludedByLensCells: string[] = [];

  const mergedSchema: CompiledCellSchema = {
    version: input.cells[0]?.schema.version ?? "sovereign-cell-ir/v1",
    apps: [],
    traits: {},
    entities: {},
    registers: {},
    uiSurfaces: [],
    intents: {},
    shells: {},
    mcpTools: [],
  };
  const seenAppIds = new Set<string>();
  const seenUiSurfaces = new Set<string>();
  const seenMcpTools = new Set<string>();

  const mergedEntities: CellProjection["entities"] = {};
  const mergedRegisters: CellProjection["registers"] = {};
  const mergedRegisterHistory: CellProjection["registerHistory"] = {};
  let totalEventCount = 0;
  let primaryLastSeq = 0;
  let primaryUiConfig = input.cells[0]?.projection.uiConfig;

  for (const slice of input.cells) {
    const cid = normalizeCellPatternToken(slice.cellId, primary);
    if (!cid) continue;
    if (!matchesCellScopePattern(input.compositeLens?.cells, cid, primary)) {
      excludedByLensCells.push(cid);
      continue;
    }
    includedCells.push(cid);

    const ownLensed = projectCellThroughLens({
      schema: slice.schema,
      projection: slice.projection,
      lens: slice.lens,
      scopes: slice.scopes,
      allowedIntents: slice.allowedIntents,
    });

    if (cid === primary) {
      primaryLastSeq = slice.projection.lastSeq;
      primaryUiConfig = slice.projection.uiConfig;
    }
    totalEventCount += ownLensed.projection.eventCount;

    for (const app of ownLensed.schema.apps ?? []) {
      if (!seenAppIds.has(app.id)) {
        seenAppIds.add(app.id);
        mergedSchema.apps.push(app);
      }
    }
    for (const [tid, tdef] of Object.entries(ownLensed.schema.traits ?? {})) {
      if (!mergedSchema.traits[tid]) mergedSchema.traits[tid] = tdef;
    }
    for (const [eid, edef] of Object.entries(ownLensed.schema.entities ?? {})) {
      if (!mergedSchema.entities[eid]) mergedSchema.entities[eid] = edef;
    }
    for (const [rid, rdef] of Object.entries(ownLensed.schema.registers ?? {})) {
      if (!mergedSchema.registers[rid]) mergedSchema.registers[rid] = rdef;
    }
    for (const [iid, idef] of Object.entries(ownLensed.schema.intents ?? {})) {
      if (!mergedSchema.intents[iid]) mergedSchema.intents[iid] = idef;
    }
    for (const [sid, sdef] of Object.entries(ownLensed.schema.shells ?? {})) {
      if (!mergedSchema.shells[sid]) mergedSchema.shells[sid] = sdef;
    }
    for (const surface of ownLensed.schema.uiSurfaces ?? []) {
      if (!seenUiSurfaces.has(surface.id)) {
        seenUiSurfaces.add(surface.id);
        mergedSchema.uiSurfaces.push(surface);
      }
    }
    for (const tool of ownLensed.schema.mcpTools ?? []) {
      if (!seenMcpTools.has(tool.name)) {
        seenMcpTools.add(tool.name);
        mergedSchema.mcpTools.push(tool);
      }
    }

    const allRemoteIds = new Set<string>();
    if (cid !== primary) {
      for (const bucket of Object.values(ownLensed.projection.entities ?? {})) {
        for (const origId of Object.keys(bucket ?? {})) {
          allRemoteIds.add(origId);
        }
      }
    }

    for (const [eid, bucket] of Object.entries(ownLensed.projection.entities ?? {})) {
      if (!mergedEntities[eid]) mergedEntities[eid] = {};
      for (const [origId, rec] of Object.entries(bucket ?? {})) {
        if (cid === primary) {
          const decorated: ShardedEntityRecord = {
            ...rec,
            _originCell: cid,
            _originId: origId,
          };
          mergedEntities[eid][origId] = decorated;
        } else {
          const shardedId = `@${cid}::${origId}`;
          const clonedData: Record<string, unknown> = { ...(rec.data ?? {}) };
          for (const [fk, fv] of Object.entries(clonedData)) {
            if (typeof fv === "string" && fv && !fv.startsWith("@") && allRemoteIds.has(fv)) {
              clonedData[fk] = `@${cid}::${fv}`;
            }
          }
          const decorated: ShardedEntityRecord = {
            ...rec,
            id: shardedId,
            data: clonedData,
            _originCell: cid,
            _originId: origId,
          };
          mergedEntities[eid][shardedId] = decorated;
        }
      }
    }

    for (const [rid, rows] of Object.entries(ownLensed.projection.registers ?? {})) {
      if (!mergedRegisters[rid]) mergedRegisters[rid] = [];
      for (const row of rows ?? []) {
        const nextRow =
          cid === primary
            ? { ...row, _originCell: cid }
            : { ...row, groupKey: `@${cid}::${row.groupKey}`, _originCell: cid };
        mergedRegisters[rid].push(nextRow as typeof row);
      }
    }
    for (const [rid, hist] of Object.entries(ownLensed.projection.registerHistory ?? {})) {
      if (!mergedRegisterHistory[rid]) mergedRegisterHistory[rid] = [];
      for (const snap of hist ?? []) {
        mergedRegisterHistory[rid].push(snap);
      }
    }
  }

  const mergedProjection: CellProjection = {
    lastSeq: primaryLastSeq,
    eventCount: totalEventCount,
    entities: mergedEntities,
    registers: mergedRegisters,
    registerHistory: mergedRegisterHistory,
    uiConfig: primaryUiConfig ?? {},
    sandboxViolations: [],
    replayedAt: input.cells[0]?.projection.replayedAt ?? new Date().toISOString(),
  };

  if (input.compositeLens) {
    const final = projectCellThroughLens({
      schema: mergedSchema,
      projection: mergedProjection,
      lens: input.compositeLens,
    });
    return {
      includedCells,
      excludedByLensCells,
      schema: final.schema,
      projection: final.projection,
    };
  }

  return {
    includedCells,
    excludedByLensCells,
    schema: mergedSchema,
    projection: mergedProjection,
  };
}

function recordMatchesWhere(
  rec: EntityRecord,
  where: Readonly<Record<string, readonly (string | number | boolean)[]>>,
): boolean {
  for (const [field, allowed] of Object.entries(where)) {
    const value = rec.data?.[field];
    if (!allowed.includes(value as string | number | boolean)) {
      return false;
    }
  }
  return true;
}

export function projectCellThroughLens(input: {
  schema: CompiledCellSchema;
  projection: CellProjection;
  lens?: ScopeLensSpec;
  scopes?: readonly LensAccessScope[];
  allowedIntents?: readonly string[];
}): { schema: CompiledCellSchema; projection: CellProjection } {
  const { schema, projection, lens, scopes, allowedIntents } = input;
  const hasEntityFilter = lens?.entities !== undefined || lens?.withTraits !== undefined;
  const hasRegisterFilter = lens?.registers !== undefined;
  const hasIntentFilter =
    lens?.intents !== undefined ||
    scopes !== undefined ||
    (Array.isArray(allowedIntents) && allowedIntents.length > 0);
  const hasRecordFilter = lens?.scopeRefs !== undefined || lens?.where !== undefined;

  if (!hasEntityFilter && !hasRegisterFilter && !hasIntentFilter && !hasRecordFilter) {
    return { schema, projection };
  }

  const nextEntitiesSchema: CompiledCellSchema["entities"] = {};
  for (const [eid, def] of Object.entries(schema.entities)) {
    const matchName =
      lens?.entities === undefined ? true : matchesScopePattern(lens.entities, eid);
    const matchTrait =
      lens?.withTraits === undefined
        ? true
        : def.traits.some((t) => matchesScopePattern(lens.withTraits, t)) ||
          def.appliedTraits.some((t) => matchesScopePattern(lens.withTraits, t.traitId));
    if (matchName && matchTrait) {
      nextEntitiesSchema[eid] = def;
    }
  }

  const nextRegistersSchema: CompiledCellSchema["registers"] = {};
  for (const [rid, def] of Object.entries(schema.registers)) {
    if (matchesScopePattern(lens?.registers, rid)) {
      nextRegistersSchema[rid] = def;
    }
  }

  const nextIntentsSchema: CompiledCellSchema["intents"] = {};
  for (const [iid, def] of Object.entries(schema.intents)) {
    if (scopes !== undefined && !lensHasScope(scopes, lensRequiredScopeForIntent(iid))) {
      continue;
    }
    if (
      Array.isArray(allowedIntents) &&
      allowedIntents.length > 0 &&
      !matchesScopePattern(allowedIntents, iid)
    ) {
      continue;
    }
    if (lens?.intents !== undefined && !matchesScopePattern(lens.intents, iid)) {
      continue;
    }
    nextIntentsSchema[iid] = def;
  }

  const nextMcpTools = schema.mcpTools.filter((t) => Boolean(nextIntentsSchema[t.intentId]));

  const nextEntitiesProj: CellProjection["entities"] = {};
  const refSet =
    lens?.scopeRefs !== undefined
      ? new Set(lens.scopeRefs.map((r) => r.trim().toLowerCase()))
      : null;

  for (const eid of Object.keys(nextEntitiesSchema)) {
    const bucket = projection.entities[eid] ?? {};
    if (!hasRecordFilter) {
      nextEntitiesProj[eid] = bucket;
      continue;
    }
    const filtered: Record<string, EntityRecord> = {};
    for (const [rid, rec] of Object.entries(bucket)) {
      if (refSet && !recordMatchesScopeRefs(rec, refSet)) continue;
      if (lens?.where && !recordMatchesWhere(rec, lens.where)) continue;
      filtered[rid] = rec;
    }
    nextEntitiesProj[eid] = filtered;
  }

  const nextRegistersProj: CellProjection["registers"] = {};
  const nextRegisterHistory: CellProjection["registerHistory"] = {};
  for (const rid of Object.keys(nextRegistersSchema)) {
    nextRegistersProj[rid] = projection.registers[rid] ?? [];
    nextRegisterHistory[rid] = projection.registerHistory[rid] ?? [];
  }

  return {
    schema: {
      ...schema,
      entities: nextEntitiesSchema,
      registers: nextRegistersSchema,
      intents: nextIntentsSchema,
      mcpTools: nextMcpTools,
    },
    projection: {
      ...projection,
      entities: nextEntitiesProj,
      registers: nextRegistersProj,
      registerHistory: nextRegisterHistory,
    },
  };
}

export function checkIntentAgainstLens(
  input: {
    intentId: string;
    payload: Record<string, unknown>;
    causality?: EventCausality;
  },
  schema: CompiledCellSchema,
  entities: CellProjection["entities"],
  lens?: ScopeLensSpec,
): { ok: true } | { ok: false; message: string; issues: Record<string, string> } {
  if (!lens) return { ok: true };

  if (lens.intents !== undefined && !matchesScopePattern(lens.intents, input.intentId)) {
    return {
      ok: false,
      message: `Scope lens does not permit intent "${input.intentId}".`,
      issues: { intentId: `Intent "${input.intentId}" is outside the active Scope Lens.` },
    };
  }

  if (typeof lens.maxHops === "number") {
    const hop = input.causality?.hopDepth ?? 0;
    if (hop > lens.maxHops) {
      return {
        ok: false,
        message: `Agent hop depth (${hop}) exceeds Scope Lens maxHops (${lens.maxHops}).`,
        issues: { hopDepth: `Exceeded lens maxHops (${lens.maxHops}).` },
      };
    }
  }

  const intentDef = schema.intents[input.intentId];
  const targetEid = intentDef?.targetEntityId;
  if (targetEid && (lens.entities !== undefined || lens.withTraits !== undefined)) {
    const entDef = schema.entities[targetEid];
    if (entDef) {
      const matchName =
        lens.entities === undefined ? true : matchesScopePattern(lens.entities, targetEid);
      const matchTrait =
        lens.withTraits === undefined
          ? true
          : entDef.traits.some((t) => matchesScopePattern(lens.withTraits, t)) ||
            entDef.appliedTraits.some((t) => matchesScopePattern(lens.withTraits, t.traitId));
      if (!matchName || !matchTrait) {
        return {
          ok: false,
          message: `Scope lens does not permit entity "${targetEid}".`,
          issues: { entityId: `Entity "${targetEid}" is outside the active Scope Lens.` },
        };
      }
    }
  }

  if (lens.scopeRefs !== undefined) {
    const refSet = new Set(lens.scopeRefs.map((r) => r.trim().toLowerCase()));
    let matched = false;
    for (const val of Object.values(input.payload ?? {})) {
      if (typeof val === "string" && refSet.has(val.trim().toLowerCase())) {
        matched = true;
        break;
      }
    }
    if (!matched && targetEid) {
      const candidateBucket = entities[targetEid] ?? {};
      for (const val of Object.values(input.payload ?? {})) {
        if (typeof val === "string" && candidateBucket[val]) {
          if (recordMatchesScopeRefs(candidateBucket[val], refSet)) {
            matched = true;
            break;
          }
        }
      }
    }
    if (!matched) {
      return {
        ok: false,
        message: "Intent payload does not target any record or handle inside the active scopeRefs lens.",
        issues: { scopeRefs: "Outside active scopeRefs boundary." },
      };
    }
  }

  if (lens.where) {
    for (const [field, allowed] of Object.entries(lens.where)) {
      if (Object.prototype.hasOwnProperty.call(input.payload ?? {}, field)) {
        const val = input.payload[field];
        if (!allowed.includes(val as string | number | boolean)) {
          return {
            ok: false,
            message: `Field "${field}" value is outside the active Scope Lens policy.`,
            issues: { [field]: `Value must be one of [${allowed.join(", ")}].` },
          };
        }
      }
    }
  }

  return { ok: true };
}

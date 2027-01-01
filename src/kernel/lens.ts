/**
 * Layer 1/4: Pure Scope Lens Engine (Virtual Sub-Cells)
 * Zero Cloudflare, HTTP, SQL, or DOM dependencies.
 * Unifies declarative attenuation across scgrant_ chains, MCP tools/resources,
 * browser UI surfaces, <sc-sandbox-frame> embeds, and multi-agent delegations.
 */

import type { CellProjection, CompiledCellSchema, EntityRecord, RegisterRow } from "./ir";
import type { EventCausality, StoredEvent } from "./storage";

export type LensAccessScope = "read" | "write" | "admin";

export type WherePrimitive = string | number | boolean;

export interface WhereOp {
  eq?: WherePrimitive;
  ne?: WherePrimitive;
  /** Every value excluded by any grant in a delegation chain. */
  notIn?: readonly WherePrimitive[];
  in?: readonly WherePrimitive[];
  gt?: number | string;
  gte?: number | string;
  lt?: number | string;
  lte?: number | string;
  exists?: boolean;
}

export type WhereClause = readonly WherePrimitive[] | WhereOp;

export type MountSliceMode = "full" | "window" | "projection-only" | "register-only";

export interface LensTimeWindow {
  sinceDate?: string;
  untilDate?: string;
  maxEvents?: number;
}

export interface ScopeLensSpec {
  origin?: string;
  mode?: MountSliceMode;
  cells?: readonly string[];
  peers?: readonly string[];
  entities?: readonly string[];
  withTraits?: readonly string[];
  registers?: readonly string[];
  intents?: readonly string[];
  scopeRefs?: readonly string[];
  /** Per-entity field allowlists (supports "*" wildcard key). */
  fields?: Readonly<Record<string, readonly string[]>>;
  /** Per-entity field denylists (supports "*" wildcard key). */
  excludeFields?: Readonly<Record<string, readonly string[]>>;
  where?: Readonly<Record<string, WhereClause>>;
  window?: LensTimeWindow;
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

const SLICE_MODE_RANK: Record<MountSliceMode, number> = {
  full: 0,
  window: 1,
  "projection-only": 2,
  "register-only": 3,
};

function moreRestrictiveMode(a?: MountSliceMode, b?: MountSliceMode): MountSliceMode | undefined {
  if (!a && !b) return undefined;
  if (!a) return b;
  if (!b) return a;
  return SLICE_MODE_RANK[a] >= SLICE_MODE_RANK[b] ? a : b;
}

function lessRestrictiveMode(a?: MountSliceMode, b?: MountSliceMode): MountSliceMode | undefined {
  if (!a || !b) return undefined;
  return SLICE_MODE_RANK[a] <= SLICE_MODE_RANK[b] ? a : b;
}

function cloneWhereClause(clause: WhereClause): WhereClause {
  if (Array.isArray(clause)) return [...clause];
  const op = clause as WhereOp;
  return {
    ...(op.eq !== undefined ? { eq: op.eq } : {}),
    ...(op.ne !== undefined ? { ne: op.ne } : {}),
    ...(op.notIn !== undefined ? { notIn: [...op.notIn] } : {}),
    ...(op.in !== undefined ? { in: [...op.in] } : {}),
    ...(op.gt !== undefined ? { gt: op.gt } : {}),
    ...(op.gte !== undefined ? { gte: op.gte } : {}),
    ...(op.lt !== undefined ? { lt: op.lt } : {}),
    ...(op.lte !== undefined ? { lte: op.lte } : {}),
    ...(op.exists !== undefined ? { exists: op.exists } : {}),
  };
}

function toWhereOp(clause: WhereClause): WhereOp {
  if (Array.isArray(clause)) return { in: [...clause] };
  return cloneWhereClause(clause) as WhereOp;
}

function intersectWhereClauses(parent: WhereClause, child: WhereClause): WhereClause {
  if (Array.isArray(parent) && Array.isArray(child)) {
    const pSet = new Set(parent);
    return child.filter((v) => pSet.has(v));
  }
  const p = toWhereOp(parent);
  const c = toWhereOp(child);
  const out: WhereOp = {};

  if (p.eq !== undefined && c.eq !== undefined) {
    if (p.eq !== c.eq) return { in: [] };
    out.eq = p.eq;
  } else if (p.eq !== undefined) {
    out.eq = p.eq;
  } else if (c.eq !== undefined) {
    out.eq = c.eq;
  }

  if (p.in !== undefined && c.in !== undefined) {
    const pSet = new Set(p.in);
    out.in = c.in.filter((v) => pSet.has(v));
  } else if (p.in !== undefined) {
    out.in = [...p.in];
  } else if (c.in !== undefined) {
    out.in = [...c.in];
  }

  if (out.eq !== undefined && out.in !== undefined) {
    if (!out.in.includes(out.eq)) return { in: [] };
  }

  const excluded = Array.from(
    new Set([p.ne, c.ne, ...(p.notIn ?? []), ...(c.notIn ?? [])].filter((v) => v !== undefined)),
  );
  if (excluded.length === 1) out.ne = excluded[0];
  else if (excluded.length > 1) out.notIn = excluded;
  if (out.eq !== undefined && excluded.includes(out.eq)) return { in: [] };

  if (p.gt !== undefined && c.gt !== undefined) out.gt = p.gt > c.gt ? p.gt : c.gt;
  else if (p.gt !== undefined) out.gt = p.gt;
  else if (c.gt !== undefined) out.gt = c.gt;

  if (p.gte !== undefined && c.gte !== undefined) out.gte = p.gte > c.gte ? p.gte : c.gte;
  else if (p.gte !== undefined) out.gte = p.gte;
  else if (c.gte !== undefined) out.gte = c.gte;

  if (p.lt !== undefined && c.lt !== undefined) out.lt = p.lt < c.lt ? p.lt : c.lt;
  else if (p.lt !== undefined) out.lt = p.lt;
  else if (c.lt !== undefined) out.lt = c.lt;

  if (p.lte !== undefined && c.lte !== undefined) out.lte = p.lte < c.lte ? p.lte : c.lte;
  else if (p.lte !== undefined) out.lte = p.lte;
  else if (c.lte !== undefined) out.lte = c.lte;

  if (p.exists !== undefined && c.exists !== undefined) {
    if (p.exists !== c.exists) return { in: [] };
    out.exists = p.exists;
  } else if (p.exists !== undefined) {
    out.exists = p.exists;
  } else if (c.exists !== undefined) {
    out.exists = c.exists;
  }

  return out;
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

  const mode = moreRestrictiveMode(parent.mode, child.mode);
  if (mode) out.mode = mode;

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

  if (parent.fields || child.fields) {
    const mergedFields: Record<string, string[]> = {};
    const keys = new Set([
      ...Object.keys(parent.fields ?? {}),
      ...Object.keys(child.fields ?? {}),
    ]);
    for (const k of keys) {
      // A kind-specific list replaces "*" when read, so each side's "*" must be folded in here
      // or a child could name a kind and see fields its parent's "*" withheld.
      const pv = cleanStringList(parent.fields?.[k] ?? parent.fields?.["*"]);
      const cv = cleanStringList(child.fields?.[k] ?? child.fields?.["*"]);
      if (pv && cv) {
        const pSet = new Set(pv);
        const inter = cv.filter((f) => pSet.has(f));
        mergedFields[k] = inter.length > 0 ? inter : [EMPTY_SENTINEL];
      } else if (pv) {
        mergedFields[k] = pv;
      } else if (cv) {
        mergedFields[k] = cv;
      }
    }
    out.fields = mergedFields;
  }

  if (parent.excludeFields || child.excludeFields) {
    const mergedExclude: Record<string, string[]> = {};
    const keys = new Set([
      ...Object.keys(parent.excludeFields ?? {}),
      ...Object.keys(child.excludeFields ?? {}),
    ]);
    for (const k of keys) {
      const combined = Array.from(
        new Set([
          ...(cleanStringList(parent.excludeFields?.[k]) ?? []),
          ...(cleanStringList(child.excludeFields?.[k]) ?? []),
        ]),
      );
      if (combined.length > 0) mergedExclude[k] = combined;
    }
    if (Object.keys(mergedExclude).length > 0) out.excludeFields = mergedExclude;
  }

  if (parent.where || child.where) {
    const mergedWhere: Record<string, WhereClause> = {};
    const keys = new Set([
      ...Object.keys(parent.where ?? {}),
      ...Object.keys(child.where ?? {}),
    ]);
    for (const k of keys) {
      const pv = parent.where?.[k];
      const cv = child.where?.[k];
      if (pv && cv) {
        mergedWhere[k] = intersectWhereClauses(pv, cv);
      } else if (pv) {
        mergedWhere[k] = cloneWhereClause(pv);
      } else if (cv) {
        mergedWhere[k] = cloneWhereClause(cv);
      }
    }
    out.where = mergedWhere;
  }

  if (parent.window || child.window) {
    const w: LensTimeWindow = {};
    const pSince = parent.window?.sinceDate;
    const cSince = child.window?.sinceDate;
    if (pSince && cSince) w.sinceDate = pSince > cSince ? pSince : cSince;
    else if (pSince) w.sinceDate = pSince;
    else if (cSince) w.sinceDate = cSince;

    const pUntil = parent.window?.untilDate;
    const cUntil = child.window?.untilDate;
    if (pUntil && cUntil) w.untilDate = pUntil < cUntil ? pUntil : cUntil;
    else if (pUntil) w.untilDate = pUntil;
    else if (cUntil) w.untilDate = cUntil;

    const pMax = parent.window?.maxEvents;
    const cMax = child.window?.maxEvents;
    if (typeof pMax === "number" && typeof cMax === "number") w.maxEvents = Math.min(pMax, cMax);
    else if (typeof pMax === "number") w.maxEvents = pMax;
    else if (typeof cMax === "number") w.maxEvents = cMax;

    if (w.sinceDate !== undefined || w.untilDate !== undefined || w.maxEvents !== undefined) {
      out.window = w;
    }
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

  const mode = lessRestrictiveMode(a.mode, b.mode);
  if (mode) out.mode = mode;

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

  if (a.fields && b.fields) {
    const mergedFields: Record<string, string[]> = {};
    for (const k of Object.keys(a.fields)) {
      if (k in b.fields) {
        mergedFields[k] = Array.from(
          new Set([...a.fields[k], ...b.fields[k]].filter((s) => s !== EMPTY_SENTINEL)),
        );
      }
    }
    if (Object.keys(mergedFields).length > 0) out.fields = mergedFields;
  }

  if (a.excludeFields && b.excludeFields) {
    const mergedExclude: Record<string, string[]> = {};
    for (const k of Object.keys(a.excludeFields)) {
      if (k in b.excludeFields) {
        const bSet = new Set(b.excludeFields[k]);
        const inter = a.excludeFields[k].filter((f) => bSet.has(f));
        if (inter.length > 0) mergedExclude[k] = inter;
      }
    }
    if (Object.keys(mergedExclude).length > 0) out.excludeFields = mergedExclude;
  }

  if (a.where && b.where) {
    const mergedWhere: Record<string, WhereClause> = {};
    for (const k of Object.keys(a.where)) {
      if (k in b.where && Array.isArray(a.where[k]) && Array.isArray(b.where[k])) {
        mergedWhere[k] = Array.from(
          new Set([...(a.where[k] as readonly WherePrimitive[]), ...(b.where[k] as readonly WherePrimitive[])]),
        );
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
  if (lens.mode) out.mode = lens.mode;
  if (lens.cells !== undefined) out.cells = [...lens.cells];
  if (lens.peers !== undefined) out.peers = [...lens.peers];
  if (lens.entities !== undefined) out.entities = [...lens.entities];
  if (lens.withTraits !== undefined) out.withTraits = [...lens.withTraits];
  if (lens.registers !== undefined) out.registers = [...lens.registers];
  if (lens.intents !== undefined) out.intents = [...lens.intents];
  if (lens.scopeRefs !== undefined) out.scopeRefs = [...lens.scopeRefs];
  if (lens.fields) {
    const f: Record<string, string[]> = {};
    for (const [k, v] of Object.entries(lens.fields)) {
      f[k] = [...v];
    }
    out.fields = f;
  }
  if (lens.excludeFields) {
    const ef: Record<string, string[]> = {};
    for (const [k, v] of Object.entries(lens.excludeFields)) {
      ef[k] = [...v];
    }
    out.excludeFields = ef;
  }
  if (lens.where) {
    const w: Record<string, WhereClause> = {};
    for (const [k, v] of Object.entries(lens.where)) {
      w[k] = cloneWhereClause(v);
    }
    out.where = w;
  }
  if (lens.window) {
    out.window = {
      ...(lens.window.sinceDate ? { sinceDate: lens.window.sinceDate } : {}),
      ...(lens.window.untilDate ? { untilDate: lens.window.untilDate } : {}),
      ...(typeof lens.window.maxEvents === "number" ? { maxEvents: lens.window.maxEvents } : {}),
    };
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
      ((lens.mode !== undefined && lens.mode !== "full") ||
        lens.cells !== undefined ||
        lens.peers !== undefined ||
        lens.entities !== undefined ||
        lens.withTraits !== undefined ||
        lens.registers !== undefined ||
        lens.intents !== undefined ||
        lens.scopeRefs !== undefined ||
        lens.fields !== undefined ||
        lens.excludeFields !== undefined ||
        lens.where !== undefined ||
        lens.window !== undefined),
  );
}

function resolveEntityFieldFilter(
  entityId: string | undefined,
  lens?: ScopeLensSpec,
): { allow: ReadonlySet<string> | null; deny: ReadonlySet<string> } {
  const allowRaw =
    entityId && lens?.fields?.[entityId] !== undefined
      ? lens.fields[entityId]
      : lens?.fields?.["*"];
  const allow = allowRaw !== undefined ? new Set(allowRaw) : null;
  const deny = new Set<string>([
    ...(lens?.excludeFields?.["*"] ?? []),
    ...(entityId ? lens?.excludeFields?.[entityId] ?? [] : []),
  ]);
  return { allow, deny };
}

function redactObjectFields(
  obj: Record<string, unknown>,
  allow: ReadonlySet<string> | null,
  deny: ReadonlySet<string>,
): Record<string, unknown> {
  if (!allow && deny.size === 0) return obj;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (allow && !allow.has(k)) continue;
    if (deny.has(k)) continue;
    out[k] = v;
  }
  return out;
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
  // Projection-only and register-only slices NEVER expose raw event log entries.
  if (lens?.mode === "projection-only" || lens?.mode === "register-only") {
    return [];
  }
  const hasRecordFilter = lens?.scopeRefs !== undefined || lens?.where !== undefined;
  const hasFieldRedaction = lens?.fields !== undefined || lens?.excludeFields !== undefined;
  const visibleAppIds = new Set<string>([
    ...Object.values(lensedSchema.entities).map((e) => e.appId),
    ...Object.values(lensedSchema.registers).map((r) => r.appId),
    ...Object.values(lensedSchema.intents).map((i) => i.appId),
  ]);

  let filtered = events.filter((ev) => {
    if (lens?.window?.sinceDate && ev.effectiveDate < lens.window.sinceDate) return false;
    if (lens?.window?.untilDate && ev.effectiveDate > lens.window.untilDate) return false;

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

  if (typeof lens?.window?.maxEvents === "number") {
    const cap = Math.max(0, Math.floor(lens.window.maxEvents));
    filtered = cap === 0 ? [] : filtered.slice(-cap);
  }

  if (hasFieldRedaction) {
    filtered = filtered.map((ev) => {
      const targetEntityId = fullSchema.intents[ev.intentId]?.targetEntityId;
      const { allow, deny } = resolveEntityFieldFilter(targetEntityId, lens);
      if (!allow && deny.size === 0) return ev;
      return {
        ...ev,
        payload: redactObjectFields(ev.payload ?? {}, allow, deny),
        ...(ev.signedPayload
          ? { signedPayload: redactObjectFields(ev.signedPayload, allow, deny) }
          : {}),
      };
    });
  }

  return filtered;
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

function valueMatchesWhereClause(value: unknown, clause: WhereClause): boolean {
  if (Array.isArray(clause)) {
    return clause.includes(value as WherePrimitive);
  }
  const op = clause as WhereOp;
  if (op.exists !== undefined) {
    const present = value !== undefined && value !== null && value !== "";
    if (present !== op.exists) return false;
  }
  if (op.eq !== undefined && value !== op.eq) return false;
  if (op.ne !== undefined && value === op.ne) return false;
  if (op.notIn !== undefined && op.notIn.includes(value as WherePrimitive)) return false;
  if (op.in !== undefined && !op.in.includes(value as WherePrimitive)) return false;
  if (op.gt !== undefined && !(typeof value === typeof op.gt && (value as number | string) > op.gt)) {
    return false;
  }
  if (op.gte !== undefined && !(typeof value === typeof op.gte && (value as number | string) >= op.gte)) {
    return false;
  }
  if (op.lt !== undefined && !(typeof value === typeof op.lt && (value as number | string) < op.lt)) {
    return false;
  }
  if (op.lte !== undefined && !(typeof value === typeof op.lte && (value as number | string) <= op.lte)) {
    return false;
  }
  return true;
}

function recordMatchesWhere(
  rec: EntityRecord,
  where: Readonly<Record<string, WhereClause>>,
): boolean {
  for (const [field, clause] of Object.entries(where)) {
    if (!valueMatchesWhereClause(rec.data?.[field], clause)) {
      return false;
    }
  }
  return true;
}

/**
 * Registers are derived from records, so a row that points at a record the lens hides, or that
 * itself carries a value the lens excludes, would disclose what the record view withholds.
 */
function registerRowFilter(
  projection: CellProjection,
  lens: ScopeLensSpec | undefined,
  refSet: ReadonlySet<string> | null,
): (values: Record<string, unknown>) => boolean {
  const where = lens?.where;
  if (!where && !refSet) return () => true;
  const hidden = new Set<string>();
  const shown = new Set<string>();
  for (const bucket of Object.values(projection.entities)) {
    for (const [id, rec] of Object.entries(bucket)) {
      const visible =
        (!where || recordMatchesWhere(rec, where)) && (!refSet || recordMatchesScopeRefs(rec, refSet));
      (visible ? shown : hidden).add(id);
    }
  }
  return (values) => {
    const refs = Object.values(values).filter((v): v is string => typeof v === "string");
    if (refs.some((v) => hidden.has(v))) return false;
    if (where && Object.entries(where).some(([f, clause]) => f in values && !valueMatchesWhereClause(values[f], clause))) {
      return false;
    }
    return !refSet || refs.some((v) => shown.has(v) || refSet.has(v.trim().toLowerCase()));
  };
}

/** Anything the engine returns about a real or rehearsed write, before a restricted caller sees it. */
export interface LensableDispatchResult {
  projection?: CellProjection;
  entityDiffs?: { entityId: string; addedIds: string[]; updatedIds: string[] }[];
  registerDiffs?: { registerId: string; beforeCount: number; afterCount: number; changedRows: RegisterRow[] }[];
  sandboxViolationsDelta?: unknown;
  event?: StoredEvent;
  events?: StoredEvent[];
  simulatedEvents?: StoredEvent[];
  missedEvents?: StoredEvent[];
}

export function filterDispatchResultThroughLens<T extends LensableDispatchResult>(
  result: T,
  input: {
    schema: CompiledCellSchema;
    projection: CellProjection;
    lens?: ScopeLensSpec;
    scopes?: readonly LensAccessScope[];
    allowedIntents?: readonly string[];
  },
): T {
  if (!hasDataRestrictionOnLens(input.lens)) return result;
  const lensed = projectCellThroughLens({ ...input, projection: result.projection ?? input.projection });
  const filterEvents = (events: readonly StoredEvent[]) =>
    filterEventsThroughLens(events, {
      fullSchema: input.schema,
      lensedSchema: lensed.schema,
      lensedProjection: lensed.projection,
      lens: input.lens,
    });
  const out: T = { ...result };
  delete out.sandboxViolationsDelta;
  if (result.projection) out.projection = { ...lensed.projection, sandboxViolations: [] };
  if (result.event) {
    const [event] = filterEvents([result.event]);
    if (event) out.event = event;
    else delete out.event;
  }
  for (const key of ["events", "simulatedEvents", "missedEvents"] as const) {
    const events = result[key];
    if (events) out[key] = filterEvents(events);
  }
  if (result.entityDiffs) {
    out.entityDiffs = result.entityDiffs.flatMap((d) => {
      const bucket = lensed.projection.entities[d.entityId] ?? {};
      const addedIds = d.addedIds.filter((id) => bucket[id]);
      const updatedIds = d.updatedIds.filter((id) => bucket[id]);
      return addedIds.length + updatedIds.length > 0 ? [{ ...d, addedIds, updatedIds }] : [];
    });
  }
  if (result.registerDiffs) {
    out.registerDiffs = result.registerDiffs.flatMap((d) => {
      const visible = new Map((lensed.projection.registers[d.registerId] ?? []).map((r) => [r.groupKey, r]));
      const changedRows = d.changedRows.flatMap((r) => visible.get(r.groupKey) ?? []);
      if (changedRows.length === 0) return [];
      return [{ registerId: d.registerId, beforeCount: d.beforeCount, afterCount: d.afterCount, changedRows }];
    });
  }
  return out;
}

/**
 * App files and streams are opaque bytes that cannot be masked, so a lens opens an app's storage
 * only when it admits something of that app. Kinds are namespaced `<appId>.*` by the app registry.
 */
export function lensCoversAppStorage(lens: ScopeLensSpec | undefined, appId: string): boolean {
  if (!lens) return true;
  if (lens.mode === "projection-only" || lens.mode === "register-only") return false;
  if (lens.entities === undefined && lens.registers === undefined && lens.withTraits === undefined) return true;
  return [...(lens.entities ?? []), ...(lens.registers ?? [])].some(
    (pattern) => pattern.trim() === "*" || pattern.trim().startsWith(`${appId}.`),
  );
}

export function projectCellThroughLens(input: {
  schema: CompiledCellSchema;
  projection: CellProjection;
  lens?: ScopeLensSpec;
  scopes?: readonly LensAccessScope[];
  allowedIntents?: readonly string[];
}): { schema: CompiledCellSchema; projection: CellProjection } {
  const { schema, projection, lens, scopes, allowedIntents } = input;
  const isRegisterOnly = lens?.mode === "register-only";
  const hasEntityFilter = isRegisterOnly || lens?.entities !== undefined || lens?.withTraits !== undefined;
  const hasRegisterFilter = lens?.registers !== undefined;
  const hasIntentFilter =
    lens?.intents !== undefined ||
    scopes !== undefined ||
    (Array.isArray(allowedIntents) && allowedIntents.length > 0);
  const hasRecordFilter =
    lens?.scopeRefs !== undefined ||
    lens?.where !== undefined ||
    lens?.window?.sinceDate !== undefined ||
    lens?.window?.untilDate !== undefined;
  const hasFieldRedaction = lens?.fields !== undefined || lens?.excludeFields !== undefined;

  if (!hasEntityFilter && !hasRegisterFilter && !hasIntentFilter && !hasRecordFilter && !hasFieldRedaction) {
    return { schema, projection };
  }

  const nextEntitiesSchema: CompiledCellSchema["entities"] = {};
  if (!isRegisterOnly) {
    for (const [eid, def] of Object.entries(schema.entities)) {
      const matchName =
        lens?.entities === undefined ? true : matchesScopePattern(lens.entities, eid);
      const matchTrait =
        lens?.withTraits === undefined
          ? true
          : def.traits.some((t) => matchesScopePattern(lens.withTraits, t)) ||
            def.appliedTraits.some((t) => matchesScopePattern(lens.withTraits, t.traitId));
      if (matchName && matchTrait) {
        if (hasFieldRedaction) {
          const { allow, deny } = resolveEntityFieldFilter(eid, lens);
          const isAllowedField = (name: string) => (!allow || allow.has(name)) && !deny.has(name);
          const visibleFields = def.fields.filter((f) => isAllowedField(f.name));
          const visibleAllFields = (def.allFields ?? []).filter((f) => isAllowedField(f.name));
          nextEntitiesSchema[eid] = { ...def, fields: visibleFields, allFields: visibleAllFields };
        } else {
          nextEntitiesSchema[eid] = def;
        }
      }
    }
  }

  const nextRegistersSchema: CompiledCellSchema["registers"] = {};
  for (const [rid, def] of Object.entries(schema.registers)) {
    if (matchesScopePattern(lens?.registers, rid)) {
      const { allow, deny } = resolveEntityFieldFilter(rid, lens);
      nextRegistersSchema[rid] =
        allow || deny.size > 0
          ? { ...def, columns: def.columns.filter((c) => (!allow || allow.has(c.key)) && !deny.has(c.key)) }
          : def;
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

  if (!isRegisterOnly) {
    for (const eid of Object.keys(nextEntitiesSchema)) {
      const bucket = projection.entities[eid] ?? {};
      const { allow, deny } = hasFieldRedaction
        ? resolveEntityFieldFilter(eid, lens)
        : { allow: null, deny: new Set<string>() };
      const needsRedact = Boolean(allow) || deny.size > 0;

      if (!hasRecordFilter && !needsRedact) {
        nextEntitiesProj[eid] = bucket;
        continue;
      }
      const filtered: Record<string, EntityRecord> = {};
      for (const [rid, rec] of Object.entries(bucket)) {
        if (refSet && !recordMatchesScopeRefs(rec, refSet)) continue;
        if (lens?.where && !recordMatchesWhere(rec, lens.where)) continue;
        if (lens?.window?.sinceDate && rec.updatedAt.slice(0, 10) < lens.window.sinceDate) continue;
        if (lens?.window?.untilDate && rec.updatedAt.slice(0, 10) > lens.window.untilDate) continue;
        filtered[rid] = needsRedact
          ? { ...rec, data: redactObjectFields(rec.data ?? {}, allow, deny) }
          : rec;
      }
      nextEntitiesProj[eid] = filtered;
    }
  }

  const nextRegistersProj: CellProjection["registers"] = {};
  const nextRegisterHistory: CellProjection["registerHistory"] = {};
  const isVisibleRow = registerRowFilter(projection, lens, refSet);
  for (const rid of Object.keys(nextRegistersSchema)) {
    const { allow, deny } = resolveEntityFieldFilter(rid, lens);
    nextRegistersProj[rid] = (projection.registers[rid] ?? [])
      .filter((row) => isVisibleRow(row.values))
      .map((row) => ({ ...row, values: redactObjectFields(row.values, allow, deny) as RegisterRow["values"] }));
    const hist = (projection.registerHistory[rid] ?? [])
      .filter((entry) => isVisibleRow(entry.data))
      .map((entry) => ({ ...entry, data: redactObjectFields(entry.data, allow, deny) }));
    nextRegisterHistory[rid] =
      lens?.window?.sinceDate || lens?.window?.untilDate
        ? hist.filter((entry) => {
            if (lens.window?.sinceDate && entry.effectiveDate < lens.window.sinceDate) return false;
            if (lens.window?.untilDate && entry.effectiveDate > lens.window.untilDate) return false;
            return true;
          })
        : hist;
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
  if (targetEid && (lens.mode === "register-only" || lens.entities !== undefined || lens.withTraits !== undefined)) {
    if (lens.mode === "register-only") {
      return {
        ok: false,
        message: `Scope lens in "register-only" mode does not permit entity intent "${input.intentId}".`,
        issues: { entityId: `Entity "${targetEid}" is not accessible in register-only mode.` },
      };
    }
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
    const targetBucket = (targetEid && entities[targetEid]) || {};
    for (const val of Object.values(input.payload ?? {})) {
      const target = typeof val === "string" ? targetBucket[val] : undefined;
      if (target && !recordMatchesWhere(target, lens.where)) {
        return {
          ok: false,
          message: "Intent targets a record outside the active Scope Lens.",
          issues: { where: "Target record is outside the active Scope Lens." },
        };
      }
    }
    for (const [field, clause] of Object.entries(lens.where)) {
      if (Object.prototype.hasOwnProperty.call(input.payload ?? {}, field)) {
        const val = input.payload[field];
        if (!valueMatchesWhereClause(val, clause)) {
          return {
            ok: false,
            message: `Field "${field}" value is outside the active Scope Lens policy.`,
            issues: {
              [field]: Array.isArray(clause)
                ? `Value must be one of [${clause.join(", ")}].`
                : `Value failed Scope Lens constraint on "${field}".`,
            },
          };
        }
      }
    }
  }

  return { ok: true };
}

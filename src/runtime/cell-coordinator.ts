/**
 * Layer 6 Host-Agnostic Cell Coordinator Core
 *
 * Centralizes read-projection assembly, ScopeLens redaction, bounded event tails,
 * lensed live-draft / envelope filtering, and trusted grant-issuer resolution so
 * Cloudflare Durable Objects (`cell-do.ts`) and Standalone hosts (`standalone-host.ts`:
 * Node 22, Bun 1.2, Deno 2) share one single source of truth with zero drift.
 */

import { APP_PACKS, APP_REGISTRY } from "../apps";
import type { AccessScope, CellAccessMode } from "../kernel/access";
import type { LiveDraftRecord } from "../kernel/collab-text";
import type { CellEngine } from "../kernel/engine";
import type { StoredEnvelope } from "../kernel/envelope";
import { findLiveDraftEntity } from "../kernel/ir";
import { buildJsonLdExport } from "../kernel/indexer";
import { buildParquetSchemaSpec, exportEntityTable, formatEntityCsv } from "../kernel/tabular";
import {
  filterEnvelopesThroughLens,
  filterEventsThroughLens,
  hasDataRestrictionOnLens,
  projectCellThroughLens,
  type ScopeLensSpec,
} from "../kernel/lens";
import type { FactLogStore, StoredEvent } from "../kernel/storage";

export const STATE_EVENTS_TAIL_LIMIT = 120;

export interface CellLensAuthInput {
  lens?: ScopeLensSpec;
  scopes?: AccessScope[];
  allowedIntents?: string[];
  authenticated?: boolean;
}

export interface BuildCellStateSnapshotInput<TToken = unknown, TAlert = unknown> {
  cellId: string;
  engine: CellEngine;
  store: Pick<FactLogStore, "getEventCount" | "getLastEvent" | "getAllEvents" | "getEventsAfter">;
  accessMode: CellAccessMode;
  lensAuth?: CellLensAuthInput | null;
  envelopes: StoredEnvelope[];
  liveDrafts: Record<string, LiveDraftRecord>;
  presence: unknown[];
  getAdminTokens: () => TToken[];
  getAccessAlerts?: () => TAlert | undefined;
  includeActiveLensField?: boolean;
}

/**
 * Trust ONLY workspace-designated `grantIssuers` (never external contacts/partners)
 * when validating delegated `scgrant_` capability tokens.
 */
export function resolveTrustedIssuerPubKeys(engine: CellEngine): string[] {
  return [...new Set(engine.collectSigningKeyPosture().grantIssuers)];
}

/**
 * Builds a complete, ScopeLens-redacted Cell state snapshot with a bounded event tail
 * and admin-only credential/alert gating. Shared by DO, Node, Bun, and Deno hosts.
 */
export async function buildCellStateSnapshot<TToken = unknown, TAlert = unknown>(
  input: BuildCellStateSnapshotInput<TToken, TAlert>,
) {
  const { cellId, engine, store, accessMode, lensAuth } = input;
  const installedApps = engine.getInstalledApps();
  const installedAppIds = installedApps.map((p) => p.appId);
  const missingAppIds = engine.getMissingAppIds();
  const fullSchema = engine.schema;
  const fullProjection = engine.computeProjection();

  const activeLens = lensAuth?.lens;
  const hasRestrictedLens = Boolean(activeLens && hasDataRestrictionOnLens(activeLens));
  const hasIntentRestriction = Boolean(lensAuth?.allowedIntents && lensAuth.allowedIntents.length > 0);
  const isAdminCaller =
    !hasRestrictedLens &&
    (accessMode === "open" ||
      Boolean(
        (lensAuth?.authenticated !== false) &&
          lensAuth?.scopes?.includes("admin"),
      ));

  const allEventsCount = store.getEventCount();
  const lastEv = store.getLastEvent();
  const unlensedTailStart =
    lastEv && allEventsCount > STATE_EVENTS_TAIL_LIMIT
      ? Math.max(0, lastEv.seq - STATE_EVENTS_TAIL_LIMIT)
      : 0;
  let events: StoredEvent[] = hasRestrictedLens
    ? store.getAllEvents()
    : unlensedTailStart > 0 && store.getEventsAfter
      ? store.getEventsAfter(unlensedTailStart)
      : store.getAllEvents();
  let eventsTotal = allEventsCount;

  let schema = fullSchema;
  let projection = fullProjection;
  let envelopes = input.envelopes;
  let liveDrafts = input.liveDrafts;
  let tokens: TToken[] = isAdminCaller ? input.getAdminTokens() : [];
  let accessAlerts: TAlert | undefined = isAdminCaller ? input.getAccessAlerts?.() : undefined;

  if (lensAuth && (hasRestrictedLens || hasIntentRestriction || activeLens)) {
    const lensed = projectCellThroughLens({
      schema: fullSchema,
      projection: fullProjection,
      lens: activeLens ?? {},
      scopes: lensAuth.scopes,
      allowedIntents: lensAuth.allowedIntents,
    });
    schema = lensed.schema;
    projection = lensed.projection;
    events = filterEventsThroughLens(events, {
      fullSchema,
      lensedSchema: schema,
      lensedProjection: projection,
      lens: activeLens,
    });
    if (hasRestrictedLens) {
      eventsTotal = events.length;
    }
    envelopes = filterEnvelopesThroughLens(envelopes, {
      cellId,
      lensedSchema: schema,
      lensedProjection: projection,
      lens: activeLens,
    });
    if (hasRestrictedLens) {
      const draftEntity = findLiveDraftEntity(schema);
      if (!draftEntity) {
        liveDrafts = {};
      } else if (activeLens?.scopeRefs !== undefined || activeLens?.where !== undefined) {
        const noteBucket = projection.entities[draftEntity.entityId] ?? {};
        const filteredDrafts: Record<string, LiveDraftRecord> = {};
        for (const [nid, draft] of Object.entries(liveDrafts)) {
          if (noteBucket[nid]) filteredDrafts[nid] = draft;
        }
        liveDrafts = filteredDrafts;
      }
      tokens = [];
      accessAlerts = undefined;
    }
  }

  const eventsTruncated = eventsTotal > STATE_EVENTS_TAIL_LIMIT || events.length > STATE_EVENTS_TAIL_LIMIT;
  if (events.length > STATE_EVENTS_TAIL_LIMIT) {
    events = events.slice(events.length - STATE_EVENTS_TAIL_LIMIT);
  }
  const eventsBeforeSeq = eventsTruncated && events.length > 0 ? events[0].seq : null;
  const chain = await engine.verifyChain({ fromCheckpoint: true });

  return {
    cellId,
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
    presence: input.presence,
    chain,
    liveDrafts,
    envelopes,
    ...(input.includeActiveLensField && activeLens ? { activeLens } : {}),
  };
}

export interface CellEventsPageOptions {
  afterSeq?: number;
  beforeSeq?: number;
  limit?: number;
}

export interface BuildCellEventsPageInput {
  cellId: string;
  engine: CellEngine;
  store: Pick<FactLogStore, "getAllEvents"> & {
    getEventsPaginated?: (opts?: CellEventsPageOptions) => {
      events: StoredEvent[];
      hasMore: boolean;
      nextAfterSeq: number | null;
      totalCount: number;
    };
  };
  opts?: CellEventsPageOptions;
  lensAuth?: CellLensAuthInput | null;
}

/**
 * Shared paginated, ScopeLens-redacted event query used by both DO and standalone hosts.
 */
export function buildCellEventsPage(input: BuildCellEventsPageInput) {
  const { cellId, engine, store, opts = {}, lensAuth } = input;
  const afterSeq = opts.afterSeq;
  const beforeSeq = opts.beforeSeq;
  const limit = opts.limit ?? 100;

  const page = store.getEventsPaginated
    ? store.getEventsPaginated({ afterSeq, beforeSeq, limit })
    : (() => {
        const all = store.getAllEvents();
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

  const lens = lensAuth?.lens;
  if (!lens || !hasDataRestrictionOnLens(lens)) {
    return {
      ok: true as const,
      cellId,
      ...page,
    };
  }

  const fullSchema = engine.schema;
  const projected = projectCellThroughLens({
    schema: fullSchema,
    projection: engine.computeProjection(),
    lens,
    scopes: lensAuth?.scopes,
    allowedIntents: lensAuth?.allowedIntents,
  });
  const events = filterEventsThroughLens(page.events, {
    fullSchema,
    lensedSchema: projected.schema,
    lensedProjection: projected.projection,
    lens,
  });
  return {
    ok: true as const,
    cellId,
    events,
    hasMore: page.hasMore,
    nextAfterSeq: page.nextAfterSeq,
    totalCount: page.totalCount,
  };
}

/**
 * Shared ScopeLens-aware cross-space envelope filter.
 */
export function filterCellEnvelopesByLens(input: {
  cellId: string;
  engine: CellEngine;
  envelopes: StoredEnvelope[];
  lensAuth?: CellLensAuthInput | null;
}): StoredEnvelope[] {
  const { cellId, engine, envelopes, lensAuth } = input;
  if (!lensAuth?.lens) return envelopes;
  const lensed = projectCellThroughLens({
    schema: engine.schema,
    projection: engine.computeProjection(),
    lens: lensAuth.lens,
    scopes: lensAuth.scopes,
    allowedIntents: lensAuth.allowedIntents,
  });
  return filterEnvelopesThroughLens(envelopes, {
    cellId,
    lensedSchema: lensed.schema,
    lensedProjection: lensed.projection,
    lens: lensAuth.lens,
  });
}

/**
 * Formats a ScopeLens-redacted `buildCellEventsPage()` result as either
 * Server-Sent Events (`text/event-stream`) or NDJSON (`application/x-ndjson`)
 * for cursor-resumable CDC consumers and disposable `AppView` indexers.
 */
export function formatCdcStreamResponse(
  page: ReturnType<typeof buildCellEventsPage>,
  opts: { format?: string; corsHeaders?: Record<string, string> } = {},
): Response {
  const format = opts.format === "ndjson" ? "ndjson" : "sse";
  const lastEvent = page.events.length > 0 ? page.events[page.events.length - 1] : null;
  const cursorHeaders: Record<string, string> = {
    "Cache-Control": "no-store",
    "X-SC-Cell-Id": page.cellId,
    "X-SC-Has-More": page.hasMore ? "1" : "0",
    "X-SC-Next-After-Seq": page.nextAfterSeq !== null ? String(page.nextAfterSeq) : "",
    "X-SC-Head-Hash": lastEvent?.hash ?? "",
    ...(opts.corsHeaders ?? {}),
  };

  if (format === "ndjson") {
    const lines = page.events.map((ev) => JSON.stringify(ev));
    lines.push(
      JSON.stringify({
        type: "cursor",
        cellId: page.cellId,
        hasMore: page.hasMore,
        nextAfterSeq: page.nextAfterSeq,
        totalCount: page.totalCount,
        headHash: lastEvent?.hash ?? null,
      }),
    );
    return new Response(`${lines.join("\n")}\n`, {
      status: 200,
      headers: {
        "Content-Type": "application/x-ndjson; charset=utf-8",
        ...cursorHeaders,
      },
    });
  }

  const frames = page.events.map(
    (ev) => `id: ${ev.seq}\nevent: cell.event\ndata: ${JSON.stringify(ev)}\n\n`,
  );
  frames.push(
    `event: cell.cursor\ndata: ${JSON.stringify({
      cellId: page.cellId,
      hasMore: page.hasMore,
      nextAfterSeq: page.nextAfterSeq,
      totalCount: page.totalCount,
      headHash: lastEvent?.hash ?? null,
    })}\n\n`,
  );
  return new Response(frames.join(""), {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      ...cursorHeaders,
    },
  });
}

export interface TokenPolicyMetaLike {
  policy: unknown;
  useCount: number;
  boundDeviceDid: string | null;
  seenDevices: unknown[];
  approvedDevices: unknown[];
  pendingDevices: unknown[];
  lastUsedAt: string | null;
  lastColo: string | null;
}

/**
 * Decorates a public access token record with runtime device/policy metadata.
 */
export function decoratePublicTokenWithMeta<TBase extends object, TMeta extends TokenPolicyMetaLike>(
  basePublicToken: TBase,
  meta: TMeta,
) {
  return {
    ...basePublicToken,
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

export interface SocketEvictionCheckInput {
  authenticated?: boolean;
  tokenId?: string;
  grantJti?: string;
}

export interface SocketEvictionCheckRule {
  revokedTokenId?: string;
  revokedGrantJti?: string;
  requireAuthenticated?: boolean;
}

/**
 * Returns the WebSocket close reason if the session must be evicted, or null otherwise.
 */
export function getSocketEvictionReason(
  session: SocketEvictionCheckInput,
  rule: SocketEvictionCheckRule,
): string | null {
  if (rule.requireAuthenticated && !session.authenticated) {
    return "Workspace locked — access token required";
  }
  if (rule.revokedTokenId && session.tokenId === rule.revokedTokenId) {
    return "Access token revoked";
  }
  if (rule.revokedGrantJti && session.grantJti === rule.revokedGrantJti) {
    return "Capability grant revoked";
  }
  return null;
}

/**
 * Shared exporter returning raw JSON bundles, streamable NDJSON event logs,
 * or semantic JSON-LD (`@context` / `@graph`) for interoperable consumers.
 */
export function formatCellExportResponse(input: {
  cellId: string;
  bundle: { events?: StoredEvent[] } & Record<string, unknown>;
  projection?: Parameters<typeof buildJsonLdExport>[1];
  schema?: Parameters<typeof buildJsonLdExport>[2];
  entityId?: string;
  baseUrl?: string;
  format?: string;
  corsHeaders?: Record<string, string>;
}): Response {
  const format = (input.format || "json").toLowerCase();
  const baseHeaders: Record<string, string> = {
    "Cache-Control": "no-store",
    ...(input.corsHeaders ?? {}),
  };

  if (format === "ndjson") {
    const events = Array.isArray(input.bundle.events) ? input.bundle.events : [];
    const body = events.map((ev) => JSON.stringify(ev)).join("\n") + (events.length ? "\n" : "");
    return new Response(body, {
      status: 200,
      headers: {
        "Content-Type": "application/x-ndjson; charset=utf-8",
        "Content-Disposition": `attachment; filename="sovereign-cell-${input.cellId}.ndjson"`,
        ...baseHeaders,
      },
    });
  }

  if (format === "jsonld" && input.projection && input.schema) {
    const ld = buildJsonLdExport(input.cellId, input.projection, input.schema, input.baseUrl ?? "");
    return new Response(JSON.stringify(ld, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/ld+json; charset=utf-8",
        "Content-Disposition": `attachment; filename="sovereign-cell-${input.cellId}.jsonld"`,
        ...baseHeaders,
      },
    });
  }

  if (format === "parquet-schema" && input.schema) {
    const schemas = buildParquetSchemaSpec(input.schema);
    return new Response(JSON.stringify({ format: "sovereign-cell-parquet-schema/v1", cellId: input.cellId, schemas }, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        ...baseHeaders,
      },
    });
  }

  if (format === "csv" && input.projection && input.schema) {
    const entityId =
      input.entityId && input.schema.entities[input.entityId]
        ? input.entityId
        : Object.keys(input.schema.entities)[0] || "";
    const table = exportEntityTable(entityId, input.projection, input.schema);
    return new Response(formatEntityCsv(table), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="sovereign-cell-${input.cellId}-${entityId || "empty"}.csv"`,
        ...baseHeaders,
      },
    });
  }

  return new Response(JSON.stringify(input.bundle, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="sovereign-cell-${input.cellId}.json"`,
      ...baseHeaders,
    },
  });
}


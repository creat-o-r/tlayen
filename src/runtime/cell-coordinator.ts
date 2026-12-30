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

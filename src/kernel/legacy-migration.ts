/**
 * Pure Legacy Pre-Kernel Log Reconciliation Helper
 * Reconstructs causal kernel.installApp (and optional kernel.uninstallApp) events
 * for pre-kernel fact logs so SHA-256 chains and causal lifecycle invariants both hold.
 * Zero Cloudflare, HTTP, SQL, or DOM dependencies.
 */

import { GENESIS_HASH, computeEventHash } from "./identity";
import type { AppRegistry } from "./registry";
import type { NewStoredEvent, StoredEvent } from "./storage";

export interface ReconcileLegacyInput {
  cellId: string;
  events: StoredEvent[];
  registry: AppRegistry;
  uninstallAfterLegacy?: boolean;
  uninstallEffectiveDate?: string;
}

export interface ReconcileLegacyResult {
  migrated: boolean;
  installedAppIds: string[];
  uninstalledAppIds: string[];
  events: NewStoredEvent[];
}

function offsetIsoTimestamp(baseIso: string, deltaMs: number): string {
  const parsed = Date.parse(baseIso);
  if (!Number.isFinite(parsed)) return baseIso;
  return new Date(parsed + deltaMs).toISOString();
}

export async function reconcileLegacyPreKernelEvents(
  input: ReconcileLegacyInput,
): Promise<ReconcileLegacyResult> {
  const { cellId, events, registry, uninstallAfterLegacy = false, uninstallEffectiveDate } = input;

  if (events.length === 0 || events.some((e) => e.appId === "kernel")) {
    return {
      migrated: false,
      installedAppIds: [],
      uninstalledAppIds: [],
      events: [],
    };
  }

  // Collect unique non-kernel appIds in order of appearance
  const seenAppIds: string[] = [];
  const seenSet = new Set<string>();
  for (const ev of events) {
    const appId = ev.appId.trim();
    if (appId && !seenSet.has(appId)) {
      seenSet.add(appId);
      seenAppIds.push(appId);
    }
  }

  // Resolve full topological install order (unknown apps appended directly so no legacy event is orphaned)
  const installOrder: string[] = [];
  const installedSet = new Set<string>();
  for (const appId of seenAppIds) {
    if (installedSet.has(appId)) continue;
    if (registry.get(appId)) {
      const batch = registry.resolveInstallOrder(appId, installedSet);
      for (const id of batch) {
        if (!installedSet.has(id)) {
          installedSet.add(id);
          installOrder.push(id);
        }
      }
    } else {
      installedSet.add(appId);
      installOrder.push(appId);
    }
  }

  const firstEvent = events[0];
  const rawBodies: Array<Omit<NewStoredEvent, "prevHash" | "hash">> = [];

  // 1. Prepend kernel.installApp events in topological dependency order
  for (let i = 0; i < installOrder.length; i += 1) {
    const appId = installOrder[i];
    const pkg = registry.get(appId);
    rawBodies.push({
      id: `legacy-install-${appId}`,
      cellId,
      intentId: "kernel.installApp",
      appId: "kernel",
      effectiveDate: firstEvent.effectiveDate,
      createdAt: offsetIsoTimestamp(firstEvent.createdAt, -(installOrder.length - i)),
      actorId: "system:seed",
      actorAlias: "@bootstrap",
      payload: {
        appId,
        version: pkg?.def.version ?? "0.0.0",
      },
    });
  }

  // 2. Preserve all original legacy events verbatim
  for (const ev of events) {
    rawBodies.push({
      id: ev.id,
      cellId: ev.cellId,
      intentId: ev.intentId,
      appId: ev.appId,
      effectiveDate: ev.effectiveDate,
      createdAt: ev.createdAt,
      actorId: ev.actorId,
      actorAlias: ev.actorAlias,
      payload: structuredClone(ev.payload),
    });
  }

  // 3. Optionally append kernel.uninstallApp in reverse topological order (e.g. for @demo)
  const uninstalledAppIds: string[] = [];
  if (uninstallAfterLegacy) {
    const nowIso = new Date().toISOString();
    const effectiveDate = uninstallEffectiveDate ?? nowIso.slice(0, 10);
    const reversed = [...installOrder].reverse();
    for (let i = 0; i < reversed.length; i += 1) {
      const appId = reversed[i];
      uninstalledAppIds.push(appId);
      rawBodies.push({
        id: `legacy-uninstall-${appId}`,
        cellId,
        intentId: "kernel.uninstallApp",
        appId: "kernel",
        effectiveDate,
        createdAt: offsetIsoTimestamp(nowIso, i),
        actorId: "system:migration",
        actorAlias: "@migration",
        payload: { appId },
      });
    }
  }

  // Re-chain from GENESIS_HASH using canonical SHA-256 hashes
  const chained: NewStoredEvent[] = [];
  let prevHash = GENESIS_HASH;
  for (const body of rawBodies) {
    const hash = await computeEventHash(prevHash, {
      id: body.id,
      cellId: body.cellId,
      intentId: body.intentId,
      appId: body.appId,
      effectiveDate: body.effectiveDate,
      createdAt: body.createdAt,
      actorId: body.actorId,
      actorAlias: body.actorAlias,
      payload: body.payload,
    });
    chained.push({
      ...body,
      prevHash,
      hash,
    });
    prevHash = hash;
  }

  return {
    migrated: true,
    installedAppIds: installOrder,
    uninstalledAppIds,
    events: chained,
  };
}

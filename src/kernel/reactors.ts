/**
 * Layer 4 Pure Circle-0 Module: Stigmergic AI Reactors & Semantic Registers
 *
 * Implements the 3-Plane Synchronicity contract for autonomous agent peers:
 *   1. Declarative `ReactorSubscription` specs bounded by `maxAgentHops` and `ScopeLensSpec`.
 *   2. Fail-closed loop prevention (`hopDepth >= maxAgentHops` or self-trigger halts cleanly).
 *   3. Token-compact `buildSemanticRegisterSummary()` for bounded LLM context windows.
 *
 * Zero SQL, HTTP, cloud, DOM, or app-specific dependencies.
 */

import type { EventCausality, StoredEvent } from "./storage";
import type { CellProjection, CompiledCellSchema } from "./ir";
import type { ScopeLensSpec } from "./lens";

export const DEFAULT_MAX_AGENT_HOPS = 3;
export const HARD_MAX_AGENT_HOPS = 12;

export interface ReactorSubscription {
  id: string;
  agentId: string;
  triggerIntents: readonly string[];
  outputIntentId: string;
  maxAgentHops?: number;
  allowSelfTrigger?: boolean;
  lens?: ScopeLensSpec;
}

export interface ReactorDecision {
  shouldFire: boolean;
  reason?: string;
  nextCausality?: EventCausality;
}

export function evaluateReactorTrigger(
  subscription: ReactorSubscription,
  event: StoredEvent,
): ReactorDecision {
  const matchesIntent =
    subscription.triggerIntents.includes("*") ||
    subscription.triggerIntents.includes(event.intentId);
  if (!matchesIntent) {
    return { shouldFire: false, reason: "intent_not_subscribed" };
  }

  const prevCausality = event.causality;
  if (!subscription.allowSelfTrigger && prevCausality?.agentId === subscription.agentId) {
    return { shouldFire: false, reason: "self_loop_prevented" };
  }

  const maxHops = Math.max(
    1,
    Math.min(HARD_MAX_AGENT_HOPS, Math.trunc(subscription.maxAgentHops ?? DEFAULT_MAX_AGENT_HOPS)),
  );
  const currentDepth = Math.max(0, Math.trunc(prevCausality?.hopDepth ?? 0));
  if (currentDepth >= maxHops) {
    return { shouldFire: false, reason: "max_agent_hops_exceeded" };
  }

  const nextCausality: EventCausality = {
    correlationId: prevCausality?.correlationId || event.id,
    parentEventId: event.id,
    hopDepth: currentDepth + 1,
    agentId: subscription.agentId,
  };
  return { shouldFire: true, nextCausality };
}

export interface SemanticRegisterSummary {
  cellId: string;
  generatedAt: string;
  entityCounts: Record<string, number>;
  registers: Array<{
    registerId: string;
    label: string;
    rowCount: number;
    sampleRows: Array<{ groupKey: string; values: Record<string, unknown> }>;
  }>;
  compactText: string;
}

export function buildSemanticRegisterSummary(
  cellId: string,
  projection: CellProjection,
  schema: CompiledCellSchema,
  opts: { maxRowsPerRegister?: number; generatedAt?: string } = {},
): SemanticRegisterSummary {
  const maxRows = Math.max(1, Math.min(20, Math.trunc(opts.maxRowsPerRegister ?? 5)));
  const entityCounts: Record<string, number> = {};
  for (const [eid, bucket] of Object.entries(projection.entities ?? {})) {
    entityCounts[eid] = Object.keys(bucket ?? {}).length;
  }

  const registers: SemanticRegisterSummary["registers"] = [];
  const lines: string[] = [`Cell @${cellId}`];
  const countSummary = Object.entries(entityCounts)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([eid, n]) => `${eid}:${n}`)
    .join(", ");
  if (countSummary) lines.push(`Entities: ${countSummary}`);

  for (const [regId, rows] of Object.entries(projection.registers ?? {}).sort(([a], [b]) =>
    a.localeCompare(b),
  )) {
    const def = schema.registers[regId];
    const sampleRows = (rows ?? []).slice(0, maxRows).map((r) => ({
      groupKey: r.groupKey,
      values: r.values,
    }));
    registers.push({
      registerId: regId,
      label: def?.label ?? regId,
      rowCount: (rows ?? []).length,
      sampleRows,
    });
    const rowPreview = sampleRows
      .map((r) => `${r.groupKey}=${JSON.stringify(r.values)}`)
      .join("; ");
    lines.push(`Register ${regId} (${(rows ?? []).length}): ${rowPreview || "empty"}`);
  }

  return {
    cellId,
    generatedAt: opts.generatedAt ?? new Date().toISOString(),
    entityCounts,
    registers,
    compactText: lines.join("\n"),
  };
}

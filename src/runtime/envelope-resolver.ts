/**
 * Layer 6 Shared Inbound Envelope Materializer
 *
 * Pure, transport-agnostic envelope acceptance pipeline shared by:
 *   - Cloudflare Workers + Durable Objects (`src/runtime/cell-do.ts`)
 *   - Standalone Node 22 & Bun 1.2 hosts (`src/runtime/standalone-host.ts`)
 *
 * Zero app-specific references: all sender linking, intent preparation, and
 * fallback materialization live inside each app's `AppPackage.envelope`.
 */

import { requiredScopeForIntent } from "../kernel/access";
import type { CellEngine } from "../kernel/engine";
import type { StoredEnvelope } from "../kernel/envelope";
import { normalizeHandle, type Principal } from "../kernel/identity";
import { matchesScopePattern, type ScopeLensSpec } from "../kernel/lens";
import type { AppRegistry } from "../kernel/registry";

export interface MaterializeEnvelopeInput {
  cellId: string;
  envelope: StoredEnvelope;
  actor: Principal;
  engine: CellEngine;
  registry: AppRegistry;
  isAdmin: boolean;
  allowedIntents?: readonly string[];
  lens?: ScopeLensSpec;
}

export type MaterializeEnvelopeResult =
  | { ok: true; acceptedEventId: string | null }
  | { ok: false; status: number; error: string };

export async function materializeAcceptedEnvelope(
  input: MaterializeEnvelopeInput,
): Promise<MaterializeEnvelopeResult> {
  const { cellId, envelope: env, actor, engine, registry, isAdmin, allowedIntents, lens } = input;

  const isIntentAllowed = (intentId: string): boolean => {
    if (requiredScopeForIntent(intentId) === "admin" && !isAdmin) return false;
    if (Array.isArray(allowedIntents) && allowedIntents.length > 0 && !matchesScopePattern(allowedIntents, intentId)) {
      return false;
    }
    if (lens?.intents !== undefined && !matchesScopePattern(lens.intents, intentId)) {
      return false;
    }
    return true;
  };

  let acceptedEventId: string | null = null;
  const senderNorm = normalizeHandle(env.fromAlias);
  const partnerHandle =
    senderNorm && !["@guest", "@peer", "@bootstrap"].includes(senderNorm)
      ? senderNorm
      : `@${env.fromCell}`;

  let partnerContactId = "";
  for (const linkSender of registry.getEnvelopeSenderLinkers()) {
    const linked = await linkSender({
      cellId,
      envelope: env,
      partnerHandle,
      actor,
      engine,
      isIntentAllowed,
    });
    if (linked.partnerId && !partnerContactId) {
      partnerContactId = linked.partnerId;
    }
    if (linked.eventId) {
      acceptedEventId = linked.eventId;
    }
  }

  if (env.kind !== "contact-card") {
    const targetIntent = env.suggestedIntentId || "";
    const safeEnvelopeIntents = registry.getSafeEnvelopeIntents();
    if (targetIntent && !safeEnvelopeIntents.has(targetIntent)) {
      return {
        ok: false,
        status: 403,
        error: `Inbound envelope suggestedIntentId "${targetIntent}" is not permitted.`,
      };
    }
    if (targetIntent && !isIntentAllowed(targetIntent)) {
      return {
        ok: false,
        status: 403,
        error: `Caller token is not permitted to materialize intent "${targetIntent}".`,
      };
    }

    const baseCtx = {
      cellId,
      envelope: env,
      partnerHandle,
      partnerContactId,
      actor,
      engine,
      isIntentAllowed,
    };

    let appliedDirect = false;
    if (targetIntent && engine.schema.intents[targetIntent]) {
      let payload: Record<string, unknown> = { ...(env.suggestedPayload ?? {}) };
      let canDispatchTarget = true;
      const preparer = registry.getEnvelopeIntentPreparer(targetIntent);
      if (preparer) {
        const prepRes = await preparer({ ...baseCtx, intentId: targetIntent, payload });
        if (prepRes && "skip" in prepRes && prepRes.skip) {
          canDispatchTarget = false;
        } else if (prepRes && "ok" in prepRes && prepRes.ok) {
          payload = prepRes.payload;
        }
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
        ...(typeof sp.arrivalSecrets === "string" && sp.arrivalSecrets.trim()
          ? [`Arrival: ${sp.arrivalSecrets.trim()}`]
          : []),
        ...(typeof sp.notes === "string" && sp.notes.trim() ? [sp.notes.trim()] : []),
        ...(env.sourceEntityId && env.sourceRecordId
          ? [`[[embed:@${env.fromCell}/${env.sourceEntityId}:${env.sourceRecordId}]]`]
          : []),
      ];
      const fallbackBody = detailLines.join("\n");
      for (const fallback of registry.getEnvelopeFallbackMaterializers()) {
        const eventId = await fallback.materialize({ ...baseCtx, fallbackBody });
        if (eventId) {
          acceptedEventId = eventId;
          break;
        }
      }
    }
  }

  return { ok: true, acceptedEventId };
}

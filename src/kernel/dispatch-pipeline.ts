/**
 * Layer 4 Helper Module: Composable Dispatch Pipeline Stages
 * Pure, stateless validators and guards extracted from `CellEngine.dispatchIntent`
 * so any stack or scope can configure limits, signing requirements, and policy hooks
 * cleanly without duplicating or bloating engine logic.
 */

import { GENESIS_HASH, deriveDidFromPubKey, isValidSigningPubKeyFormat, verifyIntentClaim, type Principal } from "./identity";
import type { EventCausality, FactLogStore, StoredEvent } from "./storage";

export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
export const SLOT_NAME_RE = /^[a-z0-9_-]{1,32}$/i;
export const IDEMPOTENCY_KEY_RE = /^[A-Za-z0-9._:-]{1,128}$/;

export interface DispatchErrorFactory {
  validation(message: string, issues: Record<string, string>): Error;
  conflict(
    message: string,
    info: {
      expectedSeq?: number;
      expectedHeadHash?: string;
      currentSeq: number;
      currentHeadHash: string;
      missedEvents: StoredEvent[];
    },
  ): Error;
}

export function resolveIdempotency(
  rawKey: unknown,
  intentId: string,
  findByKey: (key: string) => StoredEvent | null,
  errors: DispatchErrorFactory,
): { idempotencyKey?: string; duplicate?: StoredEvent } {
  const idempotencyKey =
    typeof rawKey === "string" && rawKey.trim() ? rawKey.trim() : undefined;
  if (!idempotencyKey) return {};
  if (!IDEMPOTENCY_KEY_RE.test(idempotencyKey)) {
    throw errors.validation(
      "Idempotency key must be 1-128 characters using letters, numbers, '.', '_', ':', or '-'.",
      { idempotencyKey: "Invalid idempotency key format." },
    );
  }
  const existing = findByKey(idempotencyKey);
  if (!existing) return { idempotencyKey };
  if (existing.intentId !== intentId) {
    throw errors.validation(
      `Idempotency key "${idempotencyKey}" was already used for intent "${existing.intentId}".`,
      { idempotencyKey: `Already used for "${existing.intentId}".` },
    );
  }
  return { idempotencyKey, duplicate: existing };
}

export function assertOptimisticPreconditions(
  req: { expectedSeq?: number; expectedHeadHash?: string },
  store: FactLogStore,
  errors: DispatchErrorFactory,
): void {
  if (req.expectedSeq === undefined && req.expectedHeadHash === undefined) return;
  const lastEvent = store.getLastEvent();
  const currentSeq = lastEvent ? lastEvent.seq : 0;
  const currentHeadHash = lastEvent ? lastEvent.hash : GENESIS_HASH;
  const seqMismatch = req.expectedSeq !== undefined && req.expectedSeq !== currentSeq;
  const hashMismatch =
    req.expectedHeadHash !== undefined && req.expectedHeadHash.trim() !== currentHeadHash;
  if (!seqMismatch && !hashMismatch) return;

  const afterSeq = Math.max(0, req.expectedSeq ?? 0);
  const allMissed = store.getEventsAfter
    ? store.getEventsAfter(afterSeq)
    : store.getAllEvents().filter((e) => e.seq > afterSeq);
  const reason = seqMismatch
    ? `Stale state: expected seq ${req.expectedSeq}, current seq is ${currentSeq}.`
    : `Stale state: expected headHash "${req.expectedHeadHash}", current headHash is "${currentHeadHash}".`;
  throw errors.conflict(reason, {
    expectedSeq: req.expectedSeq,
    expectedHeadHash: req.expectedHeadHash,
    currentSeq,
    currentHeadHash,
    missedEvents: allMissed.slice(-100),
  });
}

export function normalizeAndGuardCausality(
  raw: EventCausality | undefined,
  maxAgentHops: number | undefined,
  defaultMaxHops: number,
  findById: (eventId: string) => StoredEvent | null,
  errors: DispatchErrorFactory,
): EventCausality | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const maxHops =
    typeof maxAgentHops === "number" && Number.isInteger(maxAgentHops) && maxAgentHops >= 0
      ? maxAgentHops
      : defaultMaxHops;
  const next: EventCausality = {};
  if (typeof raw.correlationId === "string" && raw.correlationId.trim()) {
    next.correlationId = raw.correlationId.trim().slice(0, 128);
  }
  if (typeof raw.agentId === "string" && raw.agentId.trim()) {
    next.agentId = raw.agentId.trim().slice(0, 96);
  }
  let parentEvent: StoredEvent | null = null;
  if (typeof raw.parentEventId === "string" && raw.parentEventId.trim()) {
    const parentId = raw.parentEventId.trim();
    parentEvent = findById(parentId);
    if (!parentEvent) {
      throw errors.validation(`Unknown parentEventId "${parentId}".`, {
        causality: `Parent event "${parentId}" does not exist in this Cell.`,
      });
    }
    next.parentEventId = parentId;
  }
  let hopDepth =
    typeof raw.hopDepth === "number" && Number.isInteger(raw.hopDepth) ? raw.hopDepth : undefined;
  if (hopDepth !== undefined && hopDepth < 0) {
    throw errors.validation("Causality hopDepth must be a non-negative integer.", {
      hopDepth: "hopDepth must be >= 0.",
    });
  }
  if (parentEvent?.causality?.hopDepth !== undefined) {
    const parentHop = parentEvent.causality.hopDepth;
    if (hopDepth === undefined) {
      hopDepth = parentHop + 1;
    } else if (hopDepth <= parentHop) {
      throw errors.validation(
        `Causality hopDepth (${hopDepth}) must exceed parent event hopDepth (${parentHop}).`,
        { hopDepth: `Expected hopDepth > ${parentHop}.` },
      );
    }
  }
  if ((hopDepth ?? 0) > maxHops) {
    throw errors.validation(
      `Agent causality hop depth (${hopDepth}) exceeds maxAgentHops (${maxHops}).`,
      { hopDepth: `Exceeded maximum causal hop limit (${maxHops}).` },
    );
  }
  if (hopDepth !== undefined) next.hopDepth = hopDepth;
  return Object.keys(next).length > 0 ? next : undefined;
}

export async function verifyIntentActorSignature(input: {
  cellId: string;
  intentId: string;
  effectiveDate: string;
  actor: Principal;
  actorPubKey?: string;
  actorSig?: string;
  requireSigned?: boolean;
  normalizedPayload: Record<string, unknown>;
  rawPayload: Record<string, unknown>;
  store: FactLogStore;
  errors: DispatchErrorFactory;
}): Promise<{
  actorPubKey?: string;
  actorSig?: string;
  verifiedSignedPayload: Record<string, unknown>;
}> {
  const actorSig = (input.actorSig ?? "").trim() || undefined;
  const actorPubKey =
    (input.actorPubKey ?? (actorSig ? input.actor.pubKey : "") ?? "").trim() || undefined;
  const preNormalized = structuredClone(input.normalizedPayload);

  if (input.requireSigned && (!actorPubKey || !actorSig)) {
    throw input.errors.validation("Signed intent required by workspace engine policy.", {
      actorSig: "This Cell requires ECDSA P-256 signed intents (actorPubKey + actorSig).",
    });
  }
  if (!actorPubKey && !actorSig) {
    return { verifiedSignedPayload: preNormalized };
  }
  if (!actorPubKey || !actorSig) {
    throw input.errors.validation("Both actorPubKey and actorSig are required for signed intents.", {
      actorSig: "Missing public key or signature.",
    });
  }
  if (!isValidSigningPubKeyFormat(actorPubKey)) {
    throw input.errors.validation("Invalid actorPubKey format.", {
      actorPubKey: "Expected ECDSA P-256 public key token (p256_...).",
    });
  }
  const expectedDid = await deriveDidFromPubKey(actorPubKey);
  if (input.actor.id !== expectedDid) {
    throw input.errors.validation("Actor ID does not match signing public key DID.", {
      actorId: `Expected "${expectedDid}" for supplied signing key.`,
    });
  }

  const baseClaim = {
    cellId: input.cellId,
    intentId: input.intentId,
    effectiveDate: input.effectiveDate,
    actorId: input.actor.id,
    actorAlias: input.actor.alias,
  };
  let verifiedSignedPayload = preNormalized;
  const validNormalized = await verifyIntentClaim(
    actorPubKey,
    { ...baseClaim, payload: preNormalized },
    actorSig,
  );
  if (!validNormalized) {
    const rawSnapshot = structuredClone(input.rawPayload ?? {});
    const validRaw = await verifyIntentClaim(
      actorPubKey,
      { ...baseClaim, payload: rawSnapshot },
      actorSig,
    );
    if (!validRaw) {
      throw input.errors.validation("Cryptographic signature verification failed for intent.", {
        actorSig: "Invalid ECDSA P-256 signature over intent payload.",
      });
    }
    verifiedSignedPayload = rawSnapshot;
  }

  const sigUsed = input.store.hasEventWithSignature
    ? input.store.hasEventWithSignature(actorSig)
    : input.store.getAllEvents().some((e) => e.actorSig === actorSig);
  if (sigUsed) {
    throw input.errors.validation(
      "Signed intent signature has already been used (replay rejected).",
      { actorSig: "Duplicate ECDSA signature detected." },
    );
  }
  return { actorPubKey, actorSig, verifiedSignedPayload };
}

type UiStringRule = {
  key: string;
  maxLen?: number;
  pattern?: RegExp;
  message?: string;
};

const UI_STRING_RULES: readonly UiStringRule[] = [
  { key: "brandLabel", maxLen: 40, message: "Workspace label must be at most 40 characters." },
  { key: "accentColor", pattern: HEX_COLOR_RE, message: "Accent color must be a 6-digit hex color (e.g. #0f766e)." },
  { key: "activeShell", pattern: SLOT_NAME_RE, message: "Active shell ID must use letters, numbers, '-' or '_' (max 32 chars)." },
  { key: "defaultView", maxLen: 64, message: "Default view must be at most 64 characters." },
  { key: "entityId" },
  { key: "entitySlot", pattern: SLOT_NAME_RE, message: "View slot must use letters, numbers, '-' or '_' (max 32 chars)." },
  { key: "groupByField" },
];

export function cleanConfigureUiPayload(
  normalized: Record<string, unknown>,
  errors: DispatchErrorFactory,
): Record<string, unknown> {
  const issues: Record<string, string> = {};
  const cleaned: Record<string, unknown> = {};

  if (normalized.reset === true) cleaned.reset = true;
  for (const key of ["density", "workspaceMode", "workbenchLayout"] as const) {
    if (normalized[key] !== undefined) cleaned[key] = normalized[key];
  }
  for (const rule of UI_STRING_RULES) {
    if (normalized[rule.key] === undefined) continue;
    const raw = String(normalized[rule.key]).trim();
    if (rule.maxLen !== undefined && raw.length > rule.maxLen) {
      issues[rule.key] = rule.message ?? `${rule.key} exceeds max length ${rule.maxLen}.`;
    } else if (rule.pattern && raw && !rule.pattern.test(raw)) {
      issues[rule.key] = rule.message ?? `Invalid ${rule.key}.`;
    } else {
      cleaned[rule.key] = raw;
    }
  }
  if (normalized.workbenchPanes !== undefined) {
    cleaned.workbenchPanes = String(normalized.workbenchPanes)
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 8)
      .join(",");
  }
  if (normalized.workbenchSplit !== undefined) {
    const split = Number(normalized.workbenchSplit);
    if (!Number.isInteger(split) || split < 20 || split > 80) {
      issues.workbenchSplit = "Workbench split must be a whole percentage between 20 and 80.";
    } else {
      cleaned.workbenchSplit = split;
    }
  }
  if (Object.keys(issues).length > 0) {
    throw errors.validation(Object.values(issues)[0], issues);
  }
  return cleaned;
}

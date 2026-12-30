/**
 * Layer 6 Transport-Agnostic Blind-Relay E2EE Epoch Manager
 *
 * Persists rotatable encrypted epoch envelopes inside `cell_meta["e2ee_relay_epochs_json"]`
 * without ever giving the relay host access to plaintext epoch DEKs or payloads.
 * Wraps the pure WebCrypto primitives from `src/kernel/e2ee.ts`.
 *
 * Zero cloud, HTTP, DOM, or app-specific dependencies.
 */

import {
  isBlindRelayPayload,
  rotateRelayEpoch,
  type RelayEpochEnvelope,
} from "../kernel/e2ee";
import { computeEventHash, computePayloadDigest } from "../kernel/identity";
import type { StoredEvent } from "../kernel/storage";

export const RELAY_EPOCHS_META_KEY = "e2ee_relay_epochs_json";

export interface RelayEpochState {
  activeEpochId: string | null;
  epochs: Record<string, RelayEpochEnvelope>;
  updatedAt: string;
}

export function createEmptyRelayEpochState(): RelayEpochState {
  return {
    activeEpochId: null,
    epochs: {},
    updatedAt: new Date(0).toISOString(),
  };
}

export function parseRelayEpochState(raw: string | null | undefined): RelayEpochState {
  if (!raw || !raw.trim()) return createEmptyRelayEpochState();
  try {
    const parsed = JSON.parse(raw) as Partial<RelayEpochState>;
    const epochs =
      parsed.epochs && typeof parsed.epochs === "object" && !Array.isArray(parsed.epochs)
        ? (parsed.epochs as Record<string, RelayEpochEnvelope>)
        : {};
    const activeEpochId =
      typeof parsed.activeEpochId === "string" && epochs[parsed.activeEpochId]
        ? parsed.activeEpochId
        : null;
    return {
      activeEpochId,
      epochs,
      updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : new Date(0).toISOString(),
    };
  } catch {
    return createEmptyRelayEpochState();
  }
}

export function serializeRelayEpochState(state: RelayEpochState): string {
  return JSON.stringify(state);
}

export function upsertRelayEpoch(
  state: RelayEpochState,
  envelope: RelayEpochEnvelope,
  makeActive = true,
): RelayEpochState {
  if (!envelope?.epochId) {
    throw new Error("Relay epoch envelope requires a non-empty epochId.");
  }
  const nextEpochs = {
    ...state.epochs,
    [envelope.epochId]: envelope,
  };
  return {
    activeEpochId: makeActive ? envelope.epochId : state.activeEpochId ?? envelope.epochId,
    epochs: nextEpochs,
    updatedAt: new Date().toISOString(),
  };
}

export function getActiveRelayEpoch(state: RelayEpochState): RelayEpochEnvelope | null {
  if (!state.activeEpochId) return null;
  return state.epochs[state.activeEpochId] ?? null;
}

export async function revokeAndRotateRelayEpoch(input: {
  state: RelayEpochState;
  remainingRecipientEncPubKeys: readonly string[];
  createdAt?: string;
}): Promise<{ state: RelayEpochState; envelope: RelayEpochEnvelope; dekBytes: Uint8Array }> {
  const prev = getActiveRelayEpoch(input.state);
  if (!prev) {
    throw new Error("Cannot rotate relay epoch without an active previous epoch.");
  }
  const rotated = await rotateRelayEpoch({
    previousEpoch: prev,
    remainingRecipientEncPubKeys: input.remainingRecipientEncPubKeys,
    ...(input.createdAt ? { createdAt: input.createdAt } : {}),
  });
  return {
    state: upsertRelayEpoch(input.state, rotated.epoch, true),
    envelope: rotated.epoch,
    dekBytes: rotated.dekBytes,
  };
}

/**
 * Verifies a blind-relay event frame purely over ciphertext + Merkle-DAG header.
 * Zero server decryption keys required.
 */
export async function verifyBlindRelayEventIntegrity(
  event: StoredEvent,
): Promise<{ valid: boolean; reason?: string }> {
  if (!isBlindRelayPayload(event.payload)) {
    return { valid: false, reason: "Event payload is not a blind-relay e2ee:v1 frame." };
  }
  const actualDigest = await computePayloadDigest(event.payload as unknown as Record<string, unknown>);
  if (actualDigest !== event.payloadDigest) {
    return { valid: false, reason: `Blind-relay payloadDigest mismatch on seq ${event.seq}.` };
  }
  const parents = Array.isArray(event.parents) && event.parents.length > 0 ? event.parents : [event.prevHash];
  const expectedHash = await computeEventHash(parents, {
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
    ...(event.idempotencyKey ? { idempotencyKey: event.idempotencyKey } : {}),
    ...(event.causality ? { causality: event.causality } : {}),
    payloadDigest: event.payloadDigest,
  });
  if (expectedHash !== event.hash) {
    return { valid: false, reason: `Blind-relay Merkle-DAG hash mismatch on seq ${event.seq}.` };
  }
  return { valid: true };
}

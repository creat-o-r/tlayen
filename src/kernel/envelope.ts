/**
 * Layer 1/6: Cross-Space Signed Envelopes (`sovereign-cell-envelope/v1`)
 * Pure Web Crypto & Schema IR envelope builder, translator, and signature verifier.
 */

import {
  canonicalJson,
  createEventId,
  deriveDidFromPubKey,
  isValidSigningPubKeyFormat,
  normalizeHandle,
  sha256Hex,
  signCanonicalMaterial,
  verifyCanonicalMaterial,
} from "./identity";

export type EnvelopeKind =
  | "message"
  | "contact-card"
  | "order"
  | "invoice"
  | "trade-offer"
  | "booking"
  | "receipt"
  | "listing"
  | "invite";
export type EnvelopeStatus = "pending" | "accepted" | "rejected";
export type EnvelopeDirection = "inbound" | "outbound";

export interface EnvelopeCoreFields {
  id: string;
  fromCell: string;
  toCell: string;
  fromAlias: string;
  fromActorId: string;
  toAlias?: string;
  kind: EnvelopeKind;
  summary: string;
  suggestedIntentId?: string;
  suggestedPayload?: Record<string, unknown>;
  sourceEntityId?: string;
  sourceRecordId?: string;
  createdAt: string;
  senderPubKey?: string;
}

export interface SignedEnvelopeWire extends EnvelopeCoreFields {
  format: "sovereign-cell-envelope/v1";
  signature?: string;
  hash: string;
}

export interface StoredEnvelope extends SignedEnvelopeWire {
  direction: EnvelopeDirection;
  status: EnvelopeStatus;
  verifiedSignature: boolean;
  acceptedEventId?: string | null;
  resolvedAt?: string | null;
}

const CELL_SLUG_RE = /^[a-z0-9][a-z0-9_-]{0,47}$/;
const VALID_KINDS = new Set<EnvelopeKind>([
  "message",
  "contact-card",
  "order",
  "invoice",
  "trade-offer",
  "booking",
  "receipt",
  "listing",
  "invite",
]);

export function normalizeTargetCellSlug(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw.trim().replace(/^@+/, "").toLowerCase();
  return CELL_SLUG_RE.test(cleaned) ? cleaned : null;
}

export function buildEnvelopeSigningMaterial(fields: EnvelopeCoreFields): string {
  return `sovereign-cell-envelope/v1\n${canonicalJson({
    id: fields.id,
    fromCell: fields.fromCell,
    toCell: fields.toCell,
    fromAlias: fields.fromAlias,
    fromActorId: fields.fromActorId,
    ...(fields.toAlias ? { toAlias: fields.toAlias } : {}),
    kind: fields.kind,
    summary: fields.summary,
    ...(fields.suggestedIntentId ? { suggestedIntentId: fields.suggestedIntentId } : {}),
    ...(fields.suggestedPayload ? { suggestedPayload: fields.suggestedPayload } : {}),
    ...(fields.sourceEntityId ? { sourceEntityId: fields.sourceEntityId } : {}),
    ...(fields.sourceRecordId ? { sourceRecordId: fields.sourceRecordId } : {}),
    createdAt: fields.createdAt,
    ...(fields.senderPubKey ? { senderPubKey: fields.senderPubKey } : {}),
  })}`;
}

export async function computeEnvelopeHash(fields: EnvelopeCoreFields): Promise<string> {
  return sha256Hex(buildEnvelopeSigningMaterial(fields));
}

export async function createSignedEnvelope(
  input: Omit<EnvelopeCoreFields, "id" | "createdAt"> & {
    id?: string;
    createdAt?: string;
  },
  privateKey?: CryptoKey,
): Promise<SignedEnvelopeWire> {
  const fromCell = normalizeTargetCellSlug(input.fromCell);
  const toCell = normalizeTargetCellSlug(input.toCell);
  if (!fromCell || !toCell) {
    throw new Error("Envelope requires valid fromCell and toCell handles.");
  }
  const fromAlias = normalizeHandle(input.fromAlias) || `@${fromCell}`;
  const toAlias = input.toAlias ? normalizeHandle(input.toAlias) || undefined : undefined;
  const core: EnvelopeCoreFields = {
    id: input.id?.trim() || `env_${createEventId().slice(0, 12)}`,
    fromCell,
    toCell,
    fromAlias,
    fromActorId: input.fromActorId.trim() || `cell:${fromCell}`,
    ...(toAlias ? { toAlias } : {}),
    kind: VALID_KINDS.has(input.kind) ? input.kind : "message",
    summary: String(input.summary ?? "").trim().slice(0, 500) || `Envelope from ${fromAlias}`,
    ...(input.suggestedIntentId ? { suggestedIntentId: input.suggestedIntentId } : {}),
    ...(input.suggestedPayload ? { suggestedPayload: input.suggestedPayload } : {}),
    ...(input.sourceEntityId ? { sourceEntityId: input.sourceEntityId } : {}),
    ...(input.sourceRecordId ? { sourceRecordId: input.sourceRecordId } : {}),
    createdAt: input.createdAt || new Date().toISOString(),
    ...(input.senderPubKey ? { senderPubKey: input.senderPubKey.trim() } : {}),
  };

  const material = buildEnvelopeSigningMaterial(core);
  const hash = await sha256Hex(material);
  let signature: string | undefined;
  if (privateKey && core.senderPubKey) {
    signature = await signCanonicalMaterial(privateKey, material);
  }

  return {
    format: "sovereign-cell-envelope/v1",
    ...core,
    ...(signature ? { signature } : {}),
    hash,
  };
}

export async function verifyEnvelopeIntegrity(
  wire: SignedEnvelopeWire,
  pinnedSenderPubKey?: string,
): Promise<{ valid: boolean; verifiedSignature: boolean; reason?: string }> {
  if (!wire || wire.format !== "sovereign-cell-envelope/v1") {
    return { valid: false, verifiedSignature: false, reason: "Unsupported envelope format." };
  }
  const fromCell = normalizeTargetCellSlug(wire.fromCell);
  const toCell = normalizeTargetCellSlug(wire.toCell);
  if (!fromCell || !toCell || fromCell !== wire.fromCell || toCell !== wire.toCell) {
    return { valid: false, verifiedSignature: false, reason: "Invalid envelope cell identifiers." };
  }
  if (!VALID_KINDS.has(wire.kind)) {
    return { valid: false, verifiedSignature: false, reason: `Unknown envelope kind "${String(wire.kind)}".` };
  }
  if (!wire.id || !wire.createdAt || !wire.summary || !wire.hash) {
    return { valid: false, verifiedSignature: false, reason: "Missing required envelope fields." };
  }

  const expectedHash = await computeEnvelopeHash(wire);
  if (expectedHash !== wire.hash) {
    return { valid: false, verifiedSignature: false, reason: "Envelope SHA-256 hash mismatch." };
  }

  const pinned = pinnedSenderPubKey?.trim() || "";
  if (pinned) {
    if (!wire.senderPubKey || !wire.signature || wire.senderPubKey.trim() !== pinned) {
      return {
        valid: false,
        verifiedSignature: false,
        reason: `Sender handle "${wire.fromAlias}" is pinned to a signing key; matching signature required.`,
      };
    }
  }

  if (wire.senderPubKey || wire.signature) {
    if (!wire.senderPubKey || !wire.signature) {
      return {
        valid: false,
        verifiedSignature: false,
        reason: "Envelope has incomplete signature metadata.",
      };
    }
    if (!isValidSigningPubKeyFormat(wire.senderPubKey)) {
      return {
        valid: false,
        verifiedSignature: false,
        reason: "Invalid senderPubKey format.",
      };
    }
    const expectedDid = await deriveDidFromPubKey(wire.senderPubKey);
    if (wire.fromActorId !== expectedDid) {
      return {
        valid: false,
        verifiedSignature: false,
        reason: "Envelope fromActorId does not match senderPubKey DID.",
      };
    }
    const sigOk = await verifyCanonicalMaterial(
      wire.senderPubKey,
      buildEnvelopeSigningMaterial(wire),
      wire.signature,
    );
    if (!sigOk) {
      return {
        valid: false,
        verifiedSignature: false,
        reason: "Envelope ECDSA P-256 signature verification failed.",
      };
    }
    return { valid: true, verifiedSignature: true };
  }

  return { valid: true, verifiedSignature: false };
}

export interface EnvelopeTranslateInput {
  fromCell: string;
  fromAlias: string;
  senderPubKey?: string;
  kind: EnvelopeKind;
  message?: string;
  sourceEntityId?: string;
  sourceRecordId?: string;
  recordData?: Record<string, unknown>;
}

export interface EnvelopePayloadSpec {
  kind: EnvelopeKind;
  summary: string;
  suggestedIntentId: string;
  suggestedPayload: Record<string, unknown>;
}

export type EnvelopeTranslator = (input: EnvelopeTranslateInput) => EnvelopePayloadSpec | null;

/**
 * Pure Circle-0 Envelope translator dispatcher: delegates domain-specific translation
 * to app-registered `AppPackage.envelope.translators` with zero domain coupling in Kernel.
 */
export function buildCrossSpacePayloadSpec(
  input: EnvelopeTranslateInput,
  translators: readonly EnvelopeTranslator[] = [],
): EnvelopePayloadSpec {
  for (const translate of translators) {
    const matched = translate(input);
    if (matched) return matched;
  }
  const senderHandle = normalizeHandle(input.fromAlias) || `@${input.fromCell}`;
  const msgText = String(input.message ?? `Envelope from ${senderHandle} (@${input.fromCell})`).trim();
  return {
    kind: VALID_KINDS.has(input.kind) ? input.kind : "message",
    summary: msgText,
    suggestedIntentId: "",
    suggestedPayload: {},
  };
}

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

/**
 * Translates a local record (Purchase/Sales Order, Invoice, Trade Listing) or direct message
 * into a cross-Space schema-typed Envelope draft ready for signing & delivery.
 */
export function buildCrossSpacePayloadSpec(input: {
  fromCell: string;
  fromAlias: string;
  senderPubKey?: string;
  kind: EnvelopeKind;
  message?: string;
  sourceEntityId?: string;
  sourceRecordId?: string;
  recordData?: Record<string, unknown>;
}): {
  kind: EnvelopeKind;
  summary: string;
  suggestedIntentId: string;
  suggestedPayload: Record<string, unknown>;
} {
  const senderHandle = normalizeHandle(input.fromAlias) || `@${input.fromCell}`;
  const today = new Date().toISOString().slice(0, 10);
  const d = input.recordData ?? {};

  if (input.kind === "order" || input.sourceEntityId === "business.order") {
    const srcDir = String(d.direction ?? "purchase");
    const flippedDir = srcDir === "purchase" ? "sale" : "purchase";
    const orderCode = String(d.orderCode ?? `ORD-${Date.now().toString(36).slice(-4).toUpperCase()}`);
    const totalAmount = Math.max(0, Number(d.totalAmount ?? 0));
    const dueDate = typeof d.dueDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d.dueDate) ? d.dueDate : today;
    const summaryText = String(d.summary ?? input.message ?? `Cross-space ${flippedDir} order ${orderCode}`);
    return {
      kind: "order",
      summary: `${srcDir === "purchase" ? "Purchase Order" : "Sales Order"} ${orderCode}: ${summaryText} (${totalAmount})`,
      suggestedIntentId: "business.createOrder",
      suggestedPayload: {
        orderCode,
        direction: flippedDir,
        counterpartyRef: senderHandle,
        summary: `${summaryText} (from @${input.fromCell})`,
        totalAmount,
        effectiveDate: today,
        dueDate,
        status: "draft",
      },
    };
  }

  if (input.kind === "invoice" || input.sourceEntityId === "invoicing.invoice") {
    const invNo = String(d.invoiceNumber ?? `INV-${Date.now().toString(36).slice(-4).toUpperCase()}`);
    const totalAmount = Math.max(0.01, Number(d.totalAmount ?? 1));
    const dueDate = typeof d.dueDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d.dueDate) ? d.dueDate : today;
    return {
      kind: "invoice",
      summary: `Invoice ${invNo} from ${senderHandle} (@${input.fromCell}) for ${totalAmount}`,
      suggestedIntentId: "business.recordExpense",
      suggestedPayload: {
        expenseCode: `BILL-${invNo}`,
        vendorRef: senderHandle,
        costCategory: "materials",
        amount: totalAmount,
        effectiveDate: today,
        dueDate,
        note: `Inbound invoice ${invNo} from ${senderHandle} (@${input.fromCell})`,
      },
    };
  }

  if (input.kind === "trade-offer" || input.sourceEntityId === "trade.listing") {
    const tag = normalizeHandle(d.alias ?? "#cross-offer", "#") || "#cross-offer";
    const creditValue = Math.max(0, Number(d.creditValue ?? 10));
    return {
      kind: "trade-offer",
      summary: `Trade offer ${tag} from ${senderHandle} (@${input.fromCell}) · ${creditValue} ${String(d.creditUnit ?? "credits")}`,
      suggestedIntentId: "trade.createListing",
      suggestedPayload: {
        alias: tag,
        participantRef: senderHandle,
        listingType: String(d.listingType ?? "offer") === "need" ? "need" : "offer",
        category: String(d.category ?? "goods"),
        quantity: Math.max(1, Number(d.quantity ?? 1)),
        unit: String(d.unit ?? "unit"),
        creditValue,
        creditUnit: String(d.creditUnit ?? "credits"),
        details: String(d.details ?? input.message ?? `Cross-space offer from @${input.fromCell}`),
      },
    };
  }

  if (input.kind === "receipt") {
    const passRef = String(d.alias ?? `RCP-${Date.now().toString(36).slice(-4).toUpperCase()}`);
    const slug = passRef.toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 24) || "pass";
    const summaryText = String(input.message ?? `Receipt ${passRef} from ${senderHandle} (@${input.fromCell})`).trim();
    const lines = [
      `# ${summaryText}`,
      ``,
      `From: ${senderHandle} (@${input.fromCell})`,
      ...(d.arrivalSecrets ? [`Arrival: ${String(d.arrivalSecrets)}`] : []),
      ...(input.sourceEntityId && input.sourceRecordId
        ? [`[[embed:@${input.fromCell}/${input.sourceEntityId}:${input.sourceRecordId}]]`]
        : []),
    ];
    return {
      kind: "receipt",
      summary: summaryText,
      suggestedIntentId: "collab.createNote",
      suggestedPayload: {
        alias: `#receipt-${slug}`,
        content: lines.join("\n"),
      },
    };
  }

  if (input.kind === "booking" || input.sourceEntityId === "tour.booking") {
    const passRef = String(d.alias ?? `PASS-${Date.now().toString(36).slice(-4).toUpperCase()}`);
    const partySize = Math.max(1, Math.round(Number(d.partySize ?? 1)));
    const totalNzdDue = Math.max(0, Number(d.totalNzdDue ?? 0));
    const sumText = input.message || `Booking ${passRef} from ${senderHandle} (@${input.fromCell}) · party ${partySize}${totalNzdDue > 0 ? ` · ${totalNzdDue} NZD` : ""}`;
    return {
      kind: "booking",
      summary: sumText,
      suggestedIntentId: "tour.createBooking",
      suggestedPayload: {
        alias: passRef,
        ...(d.stopRef ? { stopRef: String(d.stopRef) } : {}),
        guestAlias: String(d.guestAlias ?? senderHandle),
        guestCell: `@${input.fromCell}`,
        ...(d.guestEmail ? { guestEmail: String(d.guestEmail) } : {}),
        ...(d.guestPhone ? { guestPhone: String(d.guestPhone) } : {}),
        partySize,
        ...(d.podPayMode ? { podPayMode: String(d.podPayMode) } : {}),
        ...(d.sessionRefsCsv ? { sessionRefsCsv: String(d.sessionRefsCsv) } : {}),
        ...(d.stayRef ? { stayRef: String(d.stayRef) } : {}),
        ...(d.stayNights !== undefined ? { stayNights: Math.max(0, Number(d.stayNights)) } : {}),
        ...(d.dietaryNotes ? { dietaryNotes: String(d.dietaryNotes) } : {}),
        ...(d.swapOfferings ? { swapOfferings: String(d.swapOfferings) } : {}),
        ...(d.paymentMethod ? { paymentMethod: String(d.paymentMethod) } : {}),
        totalNzdDue,
        ...(d.requestedDate ? { requestedDate: String(d.requestedDate) } : {}),
        ...(d.requestedTime ? { requestedTime: String(d.requestedTime) } : {}),
        ...(d.timeRequestNote ? { timeRequestNote: String(d.timeRequestNote) } : {}),
      },
    };
  }

  if (input.kind === "listing" || input.sourceEntityId === "tour.stop") {
    const title = String(d.title ?? input.message ?? `Stop listing from @${input.fromCell}`).trim();
    const slug = String(d.alias ?? `#stop-${input.fromCell}`).trim();
    // Privacy invariant: NEVER forward private settlement or arrival fields from a Host Cell.
    return {
      kind: "listing",
      summary: `Stop listing "${title}" from ${senderHandle} (@${input.fromCell})`,
      suggestedIntentId: "tour.createStop",
      suggestedPayload: {
        alias: slug.startsWith("#") ? slug : `#${slug}`,
        title,
        ...(d.legRef ? { legRef: String(d.legRef) } : {}),
        region: String(d.region ?? ""),
        town: String(d.town ?? ""),
        datesText: String(d.datesText ?? d.startDate ?? today),
        startDate: String(d.startDate ?? today),
        endDate: String(d.endDate ?? d.startDate ?? today),
        ...(d.landScale ? { landScale: String(d.landScale) } : {}),
        ...(d.publicArea ? { publicArea: String(d.publicArea) } : {}),
        ...(d.landVision ? { landVision: String(d.landVision) } : {}),
        ...(d.siteHistory ? { siteHistory: String(d.siteHistory) } : {}),
        ...(d.featuresCsv ? { featuresCsv: String(d.featuresCsv) } : {}),
        ...(d.heroImage ? { heroImage: String(d.heroImage) } : {}),
        stewardAlias: String(d.stewardAlias ?? senderHandle),
        ...(d.hostBio ? { hostBio: String(d.hostBio) } : {}),
        ...(d.hostAvatar ? { hostAvatar: String(d.hostAvatar) } : {}),
        hostCell: `@${input.fromCell}`,
      },
    };
  }

  if (input.kind === "invite" || input.sourceEntityId === "tour.hostInvite") {
    const recipient = normalizeHandle(d.recipientAlias ?? "@grower", "@") || "@grower";
    const note = String(d.inviteNote ?? input.message ?? `You're invited to host from @${input.fromCell}`).trim();
    return {
      kind: "invite",
      summary: `Host invite from ${senderHandle} (@${input.fromCell}) for ${recipient}`,
      suggestedIntentId: "tour.createHostInvite",
      suggestedPayload: {
        ...(d.alias ? { alias: String(d.alias) } : {}),
        inviterAlias: senderHandle,
        recipientAlias: recipient,
        ...(d.suggestedRegion ? { suggestedRegion: String(d.suggestedRegion) } : {}),
        targetCell: `@${input.fromCell}`,
        inviteNote: note,
      },
    };
  }

  if (input.kind === "contact-card") {
    return {
      kind: "contact-card",
      summary: `Handle & key card from ${senderHandle} (Space @${input.fromCell})${input.message ? ` — ${input.message}` : ""}`,
      suggestedIntentId: "core.createContact",
      suggestedPayload: {
        alias: senderHandle,
        type: "partner",
        remoteCell: `@${input.fromCell}`,
        ...(input.senderPubKey ? { signingPubKey: input.senderPubKey } : {}),
        notes: input.message
          ? `${input.message} (Linked Space @${input.fromCell})`
          : `Federated handle linked to Space @${input.fromCell}.`,
      },
    };
  }

  const msgText = String(input.message ?? "Hello from our linked Space!").trim();
  return {
    kind: "message",
    summary: msgText,
    suggestedIntentId: "chat.sendMessage",
    suggestedPayload: {
      roomKey: "#general",
      roomLabel: "#general",
      scopeKind: "workspace",
      kind: "message",
      body: `[Envelope from ${senderHandle} · @${input.fromCell}] ${msgText}`,
    },
  };
}

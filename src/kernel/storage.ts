/**
 * Layer 3: Pluggable Append-Only Fact Log Store
 * Pure storage contract + in-memory implementation for unit tests.
 */

export interface EventCausality {
  correlationId?: string;
  parentEventId?: string;
  hopDepth?: number;
  agentId?: string;
}

export interface StoredEvent {
  seq: number;
  id: string;
  cellId: string;
  intentId: string;
  appId: string;
  effectiveDate: string;
  createdAt: string;
  actorId: string;
  actorAlias: string;
  actorPubKey?: string;
  actorSig?: string;
  signedPayload?: Record<string, unknown>;
  idempotencyKey?: string;
  causality?: EventCausality;
  payload: Record<string, unknown>;
  prevHash: string;
  hash: string;
}

export type NewStoredEvent = Omit<StoredEvent, "seq">;

export interface CheckpointInstalledPin {
  appId: string;
  pinnedVersion: string;
  installedAt: string;
  installedBy: string;
}

export interface StoredProjectionCheckpoint {
  seq: number;
  eventCount: number;
  headHash: string;
  signedCount: number;
  appsSignature: string;
  installedPins: CheckpointInstalledPin[];
  entitiesJson: string;
  registerEntriesJson: string;
  uiConfigJson: string;
  sandboxViolationsJson: string;
  verifiedSeq?: number;
  verifiedEventCount?: number;
  verifiedHeadHash?: string;
  verifiedSignedCount?: number;
  verifiedInstalledAppIds?: string[];
  createdAt: string;
}

export interface FactLogStore {
  getAllEvents(): StoredEvent[];
  getEventsAfter?(afterSeq: number): StoredEvent[];
  getLastEvent(): StoredEvent | null;
  getEventCount(): number;
  findEventById?(eventId: string): StoredEvent | null;
  findEventByIdempotencyKey?(idempotencyKey: string): StoredEvent | null;
  hasEventWithSignature?(actorSig: string): boolean;
  appendEvent(event: NewStoredEvent): StoredEvent;
  getCheckpoint?(): StoredProjectionCheckpoint | null;
  saveCheckpoint?(checkpoint: StoredProjectionCheckpoint): void;
  clearCheckpoint?(): void;
}

function cloneStoredEvent(e: StoredEvent): StoredEvent {
  return {
    ...e,
    ...(e.signedPayload ? { signedPayload: structuredClone(e.signedPayload) } : {}),
    ...(e.causality ? { causality: { ...e.causality } } : {}),
    payload: structuredClone(e.payload),
  };
}

export class MemoryFactLogStore implements FactLogStore {
  private events: StoredEvent[] = [];
  private checkpoint: StoredProjectionCheckpoint | null = null;

  getAllEvents(): StoredEvent[] {
    return this.events.map(cloneStoredEvent);
  }

  getEventsAfter(afterSeq: number): StoredEvent[] {
    return this.events.filter((e) => e.seq > afterSeq).map(cloneStoredEvent);
  }

  getLastEvent(): StoredEvent | null {
    if (this.events.length === 0) return null;
    return cloneStoredEvent(this.events[this.events.length - 1]);
  }

  getEventCount(): number {
    return this.events.length;
  }

  findEventById(eventId: string): StoredEvent | null {
    const id = eventId.trim();
    if (!id) return null;
    const hit = this.events.find((e) => e.id === id);
    return hit ? cloneStoredEvent(hit) : null;
  }

  findEventByIdempotencyKey(idempotencyKey: string): StoredEvent | null {
    const key = idempotencyKey.trim();
    if (!key) return null;
    const hit = this.events.find((e) => e.idempotencyKey === key);
    return hit ? cloneStoredEvent(hit) : null;
  }

  hasEventWithSignature(actorSig: string): boolean {
    const sig = actorSig.trim();
    if (!sig) return false;
    return this.events.some((e) => e.actorSig === sig);
  }

  appendEvent(event: NewStoredEvent): StoredEvent {
    const stored: StoredEvent = {
      ...event,
      seq: this.events.length + 1,
      ...(event.signedPayload ? { signedPayload: structuredClone(event.signedPayload) } : {}),
      ...(event.causality ? { causality: { ...event.causality } } : {}),
      payload: structuredClone(event.payload),
    };
    this.events.push(stored);
    return cloneStoredEvent(stored);
  }

  getCheckpoint(): StoredProjectionCheckpoint | null {
    return this.checkpoint ? { ...this.checkpoint, installedPins: structuredClone(this.checkpoint.installedPins) } : null;
  }

  saveCheckpoint(checkpoint: StoredProjectionCheckpoint): void {
    this.checkpoint = {
      ...checkpoint,
      installedPins: structuredClone(checkpoint.installedPins),
    };
  }

  clearCheckpoint(): void {
    this.checkpoint = null;
  }

  /** Test helper for verifying tamper-detection on the hash chain */
  __tamperEventPayloadForTest(seq: number, payload: Record<string, unknown>): void {
    const idx = this.events.findIndex((e) => e.seq === seq);
    if (idx === -1) throw new Error(`No event with seq ${seq}`);
    this.events[idx] = { ...this.events[idx], payload };
  }
}

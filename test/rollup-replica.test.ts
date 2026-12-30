import { describe, expect, it } from "vitest";
import { createCellEngine } from "../src/apps";
import {
  applyFastForwardSync,
  computeSyncPlan,
  createMemoryReplicaStorage,
  reconcileOfflineQueue,
} from "../src/kernel/replica";
import {
  aggregateRollupRows,
  buildRegisterRollupProof,
  buildRollupIntentPayload,
  verifyRegisterRollupProof,
} from "../src/kernel/rollup";
import { MemoryFactLogStore } from "../src/kernel/storage";

const ACTOR = { id: "actor-rollup", alias: "@steward", role: "owner" as const };

describe("Milestone 4E: Register Checkpoint Rollups & Local-First Replica Sync", () => {
  it("builds, verifies, aggregates, and anchors kernel.recordRollup proofs while rejecting tampering", async () => {
    const proofA = await buildRegisterRollupProof({
      sourceCellId: "store-north",
      sourceHeadHash: "aaaa111122223333",
      sourceSeq: 42,
      registerId: "treasury.balance",
      effectiveDate: "2026-03-31",
      periodLabel: "2026-Q1",
      rows: [
        { groupKey: "NZD", values: { balance: 1250.5, count: 10 } },
        { groupKey: "USD", values: { balance: 300, count: 2 } },
      ],
    });
    expect((await verifyRegisterRollupProof(proofA)).valid).toBe(true);

    // Tampered rows fail verification
    const tampered = {
      ...proofA,
      rows: [{ groupKey: "NZD", values: { balance: 999999, count: 10 } }],
    };
    expect((await verifyRegisterRollupProof(tampered)).valid).toBe(false);

    const proofB = await buildRegisterRollupProof({
      sourceCellId: "store-south",
      sourceHeadHash: "bbbb444455556666",
      sourceSeq: 18,
      registerId: "treasury.balance",
      effectiveDate: "2026-03-31",
      periodLabel: "2026-Q1",
      rows: [{ groupKey: "NZD", values: { balance: 749.5, count: 5 } }],
    });

    const agg = aggregateRollupRows([proofA, proofB]);
    expect(agg).toEqual([
      { groupKey: "NZD", values: { balance: 2000, count: 15 } },
      { groupKey: "USD", values: { balance: 300, count: 2 } },
    ]);

    // End-to-end CellEngine dispatch & chain verification
    const store = new MemoryFactLogStore();
    const hq = createCellEngine("hq-treasury", store);

    await hq.dispatchIntent({
      intentId: "kernel.recordRollup",
      effectiveDate: "2026-03-31",
      actor: ACTOR,
      payload: buildRollupIntentPayload(proofA),
    });
    await hq.dispatchIntent({
      intentId: "kernel.recordRollup",
      effectiveDate: "2026-03-31",
      actor: ACTOR,
      payload: buildRollupIntentPayload(proofB),
    });

    // Tampered digest must be rejected by CellEngine
    await expect(
      hq.dispatchIntent({
        intentId: "kernel.recordRollup",
        effectiveDate: "2026-03-31",
        actor: ACTOR,
        payload: {
          ...buildRollupIntentPayload(proofA),
          rowsJson: JSON.stringify([{ groupKey: "NZD", values: { balance: 0 } }]),
        },
      }),
    ).rejects.toThrow(/digest mismatch/i);

    const checkpoints = hq.getRollupCheckpoints("treasury.balance");
    expect(checkpoints).toHaveLength(2);
    expect(hq.getAggregatedRollupRows("treasury.balance")).toEqual(agg);
    expect((await hq.verifyChain()).valid).toBe(true);

    // A forged kernel.recordRollup event with a recomputed outer Merkle hash must STILL fail verifyChain()
    const { computeEventHash, computePayloadDigest, GENESIS_HASH } = await import("../src/kernel/identity");
    const badStore = new MemoryFactLogStore();
    const badPayload = {
      ...buildRollupIntentPayload(proofA),
      rowsJson: JSON.stringify([{ groupKey: "NZD", values: { balance: 999999 } }]),
    };
    const payloadDigest = await computePayloadDigest(badPayload);
    const body = {
      id: "ev_forged_rollup",
      cellId: "hq-forged",
      intentId: "kernel.recordRollup",
      appId: "kernel",
      schemaVersion: 1,
      effectiveDate: "2026-03-31",
      createdAt: "2026-03-31T00:00:00.000Z",
      actorId: ACTOR.id,
      actorAlias: ACTOR.alias,
      payloadDigest,
    };
    const hash = await computeEventHash([GENESIS_HASH], body);
    badStore.appendEvent({ ...body, payload: badPayload, parents: [GENESIS_HASH], prevHash: GENESIS_HASH, hash });
    const forgedEngine = createCellEngine("hq-forged", badStore);
    const forgedCheck = await forgedEngine.verifyChain();
    expect(forgedCheck.valid).toBe(false);
    expect(forgedCheck.reason).toMatch(/recordRollup/i);
  });

  it("verifies Merkle-DAG hashes on fast-forward sync, detects divergence, and reconciles offline queues", async () => {
    const originStore = new MemoryFactLogStore();
    const origin = createCellEngine("replica-test", originStore);

    await origin.dispatchIntent({
      intentId: "kernel.installApp",
      effectiveDate: "2026-12-30",
      actor: ACTOR,
      idempotencyKey: "k-install-core",
      payload: { appId: "core" },
    });
    await origin.dispatchIntent({
      intentId: "kernel.installApp",
      effectiveDate: "2026-12-30",
      actor: ACTOR,
      idempotencyKey: "k-install-collab",
      payload: { appId: "collab" },
    });

    const allEvents = originStore.getAllEvents();
    const storage = createMemoryReplicaStorage();

    // Initial fast-forward from empty replica
    const first = await applyFastForwardSync(storage, "replica-test", allEvents.slice(0, 1));
    expect(first.mode).toBe("fast-forward");
    expect(first.appended).toBe(1);
    expect(first.lastSeq).toBe(1);

    // Tampered incoming event is rejected before persistence
    const tamperedEv = {
      ...allEvents[1],
      payload: { ...(allEvents[1].payload ?? {}), appId: "tampered" },
    };
    const bad = await applyFastForwardSync(storage, "replica-test", [tamperedEv]);
    expect(bad.mode).toBe("rejected");
    expect(bad.appended).toBe(0);

    // Valid continuation fast-forwards cleanly
    const second = await applyFastForwardSync(storage, "replica-test", allEvents.slice(1));
    expect(second.mode).toBe("fast-forward");
    expect(second.appended).toBe(1);
    expect(second.headHash).toBe(allEvents[1].hash);

    // Duplicate sync is up-to-date
    const dup = await applyFastForwardSync(storage, "replica-test", allEvents);
    expect(dup.mode).toBe("up-to-date");
    expect(dup.appended).toBe(0);

    // Diverged remote branch at seq 2 is flagged
    const divergedPlan = computeSyncPlan(allEvents, [
      { ...allEvents[1], hash: "deadbeef".repeat(8) },
    ]);
    expect(divergedPlan.mode).toBe("diverged");

    // Offline queue reconciliation drops confirmed idempotencyKey and keeps pending items
    const reconciled = reconcileOfflineQueue(
      [
        {
          localId: "off-1",
          idempotencyKey: "k-install-collab",
          intentId: "kernel.installApp",
          effectiveDate: "2026-12-30",
          payload: { appId: "collab" },
          createdAt: "2026-12-30T00:00:00.000Z",
        },
        {
          localId: "off-2",
          idempotencyKey: "k-pending-note",
          intentId: "collab.createNote",
          effectiveDate: "2026-12-30",
          payload: {},
          createdAt: "2026-12-30T00:01:00.000Z",
        },
      ],
      allEvents,
    );
    expect(reconciled.confirmedIds).toEqual(["off-1"]);
    expect(reconciled.remaining.map((r) => r.localId)).toEqual(["off-2"]);
  });
});

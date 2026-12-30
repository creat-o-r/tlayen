import { describe, expect, it } from "vitest";
import { composeApps } from "../src/kernel/compose";
import {
  RGA_ROOT,
  buildDagMergeFrame,
  compareHlc,
  createHlc,
  deleteLwwField,
  formatHlc,
  materializeLwwMap,
  mergeLwwMaps,
  mergeRgaText,
  parseHlc,
  receiveHlc,
  reconcileBranches,
  rgaDelete,
  rgaFromString,
  rgaInsert,
  rgaToString,
  setLwwField,
  tickHlc,
  type LwwMapState,
} from "../src/kernel/crdt";
import { GENESIS_HASH, computeEventHash, computePayloadDigest } from "../src/kernel/identity";
import { defineApp, defineEntity, defineIntent } from "../src/kernel/ir";
import type { StoredEvent } from "../src/kernel/storage";

async function makeEvent(overrides: Partial<StoredEvent> & { id: string; parents: string[]; intentId: string; payload: Record<string, unknown>; seq: number }): Promise<StoredEvent> {
  const payloadDigest = await computePayloadDigest(overrides.payload);
  const body = {
    id: overrides.id,
    cellId: overrides.cellId ?? "cell-a",
    intentId: overrides.intentId,
    appId: overrides.appId ?? "notes",
    schemaVersion: 1,
    effectiveDate: overrides.effectiveDate ?? "2026-12-30",
    createdAt: overrides.createdAt ?? "2026-12-30T10:00:00.000Z",
    actorId: overrides.actorId ?? "did:p256:test",
    actorAlias: overrides.actorAlias ?? "@alice",
    payloadDigest,
  };
  const hash = await computeEventHash(overrides.parents, body);
  return {
    ...body,
    seq: overrides.seq,
    payload: overrides.payload,
    parents: overrides.parents,
    prevHash: overrides.parents[0] ?? GENESIS_HASH,
    hash,
  };
}

describe("Milestone 4A: Pure CRDT Convergence & Merkle-DAG Merge Frames", () => {
  it("maintains monotonic total ordering on Hybrid Logical Clocks under clock skew", () => {
    let a = createHlc("node-a", 1_700_000_000_000, 0);
    const a1 = tickHlc(a, 1_699_999_999_000); // wall clock went backwards
    expect(compareHlc(a1, a)).toBe(1);
    expect(a1.wallMs).toBe(a.wallMs);
    expect(a1.logical).toBe(1);

    const formatted = formatHlc(a1);
    expect(parseHlc(formatted)).toEqual(a1);

    const b = createHlc("node-b", 1_700_000_005_000, 3);
    const a2 = receiveHlc(a1, b, 1_700_000_000_100);
    expect(compareHlc(a2, a1)).toBe(1);
    expect(compareHlc(a2, b)).toBe(1);
    expect(a2.wallMs).toBe(b.wallMs);
    expect(a2.logical).toBe(4);
    expect(a2.nodeId).toBe("node-a");
  });

  it("satisfies LWW-Map CRDT lattice laws (commutative, associative, idempotent, tombstone-wins-tie)", () => {
    const t1 = formatHlc(createHlc("a", 1000, 1));
    const t2 = formatHlc(createHlc("b", 1000, 1)); // later nodeId tie-break
    const t3 = formatHlc(createHlc("a", 2000, 0));

    let mA: LwwMapState<string> = {};
    mA = setLwwField(mA, "title", "Local Title", t1);
    mA = setLwwField(mA, "tag", "draft", t2);
    mA = deleteLwwField(mA, "old", t1);

    let mB: LwwMapState<string> = {};
    mB = setLwwField(mB, "title", "Remote Title", t2);
    mB = setLwwField(mB, "old", "Stale Revive", t1); // exact same HLC as tombstone -> tombstone wins!
    mB = setLwwField(mB, "summary", "Added offline", t3);

    const ab = mergeLwwMaps(mA, mB);
    const ba = mergeLwwMaps(mB, mA);
    const idemp = mergeLwwMaps(ab, ab);
    expect(ab).toEqual(ba);
    expect(idemp).toEqual(ab);

    const view = materializeLwwMap(ab);
    expect(view).toEqual({
      title: "Remote Title",
      tag: "draft",
      summary: "Added offline",
    });

    // Associativity with third peer
    const mC = setLwwField({}, "tag", "final", formatHlc(createHlc("c", 3000, 0)));
    expect(mergeLwwMaps(mergeLwwMaps(mA, mB), mC)).toEqual(mergeLwwMaps(mA, mergeLwwMaps(mB, mC)));
  });

  it("converges RGA sequence text identically across arbitrary 3-way offline merge orders", () => {
    const base = rgaFromString("Hi", "seed", 100);
    const afterH = base.state.nodes[0].id;
    const afterI = base.state.nodes[1].id;

    // Peer A inserts "!" after "i"
    const tA = tickHlc(createHlc("peer-a", 200, 0), 200);
    const branchA = rgaInsert(base.state, afterI, formatHlc(tA), "!");

    // Peer B concurrently inserts "?" after "i"
    const tB = tickHlc(createHlc("peer-b", 200, 0), 200);
    const branchB = rgaInsert(base.state, afterI, formatHlc(tB), "?");

    // Peer C deletes "i" and inserts "e" after "H"
    const tC = tickHlc(createHlc("peer-c", 201, 0), 201);
    const branchC = rgaInsert(rgaDelete(base.state, afterI), afterH, formatHlc(tC), "e");

    const order1 = rgaToString(mergeRgaText(mergeRgaText(branchA, branchB), branchC));
    const order2 = rgaToString(mergeRgaText(mergeRgaText(branchC, branchA), branchB));
    const order3 = rgaToString(mergeRgaText(branchB, mergeRgaText(branchC, branchA)));
    const allMerged = mergeRgaText(mergeRgaText(branchA, branchB), branchC);
    const idemp = rgaToString(mergeRgaText(allMerged, allMerged));

    expect(order1).toBe(order2);
    expect(order2).toBe(order3);
    expect(order1).toBe(idemp);
    // "H" survives, "i" deleted, "e" inserted after "H", both "!" and "?" survive
    expect(order1.startsWith("He")).toBe(true);
    expect(order1).toContain("!");
    expect(order1).toContain("?");
    expect(order1).not.toContain("i");

    // Concurrent inserts at ROOT also commute deterministically
    const r1 = rgaInsert(base.state, RGA_ROOT, formatHlc(createHlc("n1", 300, 0)), "[");
    const r2 = rgaInsert(base.state, RGA_ROOT, formatHlc(createHlc("n2", 300, 0)), "<");
    expect(rgaToString(mergeRgaText(r1, r2))).toBe(rgaToString(mergeRgaText(r2, r1)));
  });

  it("auto-merges divergent CRDT branches into a valid 2-parent DAG frame while quarantining causal conflicts", async () => {
    const schema = composeApps([
      defineApp({
        id: "demo",
        version: "1.0.0",
        label: "Demo",
        description: "Dual-track test app",
        entities: [
          defineEntity({
            id: "demo.note",
            label: "Note",
            pluralLabel: "Notes",
            description: "CRDT note",
            consistency: "crdt",
            titleField: "title",
            traits: [],
            fields: [{ name: "title", label: "Title", type: "string" }],
          }),
          defineEntity({
            id: "demo.ledger",
            label: "Ledger",
            pluralLabel: "Ledgers",
            description: "Causal ledger",
            consistency: "causal",
            titleField: "code",
            traits: [],
            fields: [{ name: "code", label: "Code", type: "string" }],
          }),
        ],
        intents: [
          defineIntent({
            id: "demo.editNote",
            label: "Edit Note",
            description: "Edit CRDT note",
            category: "collab",
            targetEntityId: "demo.note",
            fields: [{ name: "id", label: "ID", type: "string" }],
          }),
          defineIntent({
            id: "demo.updateLedger",
            label: "Update Ledger",
            description: "Update causal ledger",
            category: "entity",
            targetEntityId: "demo.ledger",
            fields: [{ name: "id", label: "ID", type: "string" }],
          }),
        ],
      }),
    ]);

    const genesis = await makeEvent({
      seq: 1,
      id: "ev-0",
      parents: [GENESIS_HASH],
      intentId: "demo.editNote",
      payload: { id: "n1", title: "Root" },
    });

    // Divergent CRDT writes -> zero conflicts, needsMergeFrame: true
    const crdtLocal = await makeEvent({
      seq: 2,
      id: "ev-l1",
      parents: [genesis.hash],
      intentId: "demo.editNote",
      payload: { id: "n1", title: "Local" },
    });
    const crdtRemote = await makeEvent({
      seq: 2,
      id: "ev-r1",
      parents: [genesis.hash],
      intentId: "demo.editNote",
      payload: { id: "n1", title: "Remote" },
    });
    const recCrdt = reconcileBranches([genesis, crdtLocal], [genesis, crdtRemote], schema);
    expect(recCrdt.conflicts).toEqual([]);
    expect(recCrdt.needsMergeFrame).toBe(true);
    expect(recCrdt.crdtEvents).toHaveLength(2);

    const mergeFrame = await buildDagMergeFrame({
      cellId: "cell-a",
      localHead: recCrdt.localHead,
      remoteHead: recCrdt.remoteHead,
      actorId: "did:p256:merge",
      actorAlias: "@alice",
      mergedKeys: ["demo.note::n1"],
      hlc: formatHlc(createHlc("peer-a", 1_700_000_000_000, 1)),
    });
    expect(mergeFrame.parents).toHaveLength(2);
    expect(mergeFrame.parents).toContain(crdtLocal.hash);
    expect(mergeFrame.parents).toContain(crdtRemote.hash);
    expect(mergeFrame.intentId).toBe("kernel.mergeBranch");
    const recomputedHash = await computeEventHash(mergeFrame.parents, {
      id: mergeFrame.id,
      cellId: mergeFrame.cellId,
      intentId: mergeFrame.intentId,
      appId: mergeFrame.appId,
      schemaVersion: mergeFrame.schemaVersion,
      effectiveDate: mergeFrame.effectiveDate,
      createdAt: mergeFrame.createdAt,
      actorId: mergeFrame.actorId,
      actorAlias: mergeFrame.actorAlias,
      payloadDigest: mergeFrame.payloadDigest,
    });
    expect(mergeFrame.hash).toBe(recomputedHash);

    // Divergent CAUSAL writes to same record -> quarantined conflict!
    const causalLocal = await makeEvent({
      seq: 2,
      id: "ev-cl",
      parents: [genesis.hash],
      intentId: "demo.updateLedger",
      payload: { id: "inv-42", amount: 100 },
    });
    const causalRemote = await makeEvent({
      seq: 2,
      id: "ev-cr",
      parents: [genesis.hash],
      intentId: "demo.updateLedger",
      payload: { id: "inv-42", amount: 200 },
    });
    const recCausal = reconcileBranches([genesis, causalLocal], [genesis, causalRemote], schema);
    expect(recCausal.needsMergeFrame).toBe(false);
    expect(recCausal.conflicts).toHaveLength(1);
    expect(recCausal.conflicts[0]).toMatchObject({
      reason: "concurrent_causal_write",
      targetEntityId: "demo.ledger",
      targetRecordId: "inv-42",
      localEventIds: ["ev-cl"],
      remoteEventIds: ["ev-cr"],
    });
  });
});

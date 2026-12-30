/**
 * Layer 4 Pure Circle-0 Module: Register Checkpoint Rollups (`kernel.recordRollup`)
 *
 * Enables time-sharded (`@ops-2026-q1` -> `@ops-2026-q2`) and multi-unit
 * (`@store-*` -> `@hq-treasury`) Cells to carry forward deterministic,
 * hash-committed register balances with intact Merkle-DAG provenance.
 *
 * Zero SQL, HTTP, cloud, DOM, or app-specific dependencies.
 */

import { canonicalJson, sha256Hex } from "./identity";
import type { RegisterRow } from "./ir";

export const ROLLUP_PROTOCOL = "sovereign-cell-rollup/v1";

export interface RegisterRollupProof {
  protocol: typeof ROLLUP_PROTOCOL;
  sourceCellId: string;
  sourceHeadHash: string;
  sourceSeq: number;
  registerId: string;
  effectiveDate: string;
  periodLabel?: string;
  rows: RegisterRow[];
  digest: string;
  createdAt: string;
}

export interface RollupCheckpointRecord {
  eventId: string;
  seq: number;
  sourceCellId: string;
  sourceHeadHash: string;
  sourceSeq: number;
  registerId: string;
  effectiveDate: string;
  periodLabel?: string;
  rows: RegisterRow[];
  digest: string;
  createdAt: string;
}

function normalizeRows(rows: readonly RegisterRow[]): RegisterRow[] {
  return [...rows]
    .map((r) => ({
      groupKey: String(r.groupKey ?? ""),
      values: Object.fromEntries(
        Object.entries(r.values ?? {})
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([k, v]) => [k, typeof v === "number" && Number.isFinite(v) ? v : Number(v) || 0]),
      ),
    }))
    .sort((a, b) => a.groupKey.localeCompare(b.groupKey));
}

export async function computeRollupDigest(input: {
  sourceCellId: string;
  sourceHeadHash: string;
  sourceSeq: number;
  registerId: string;
  effectiveDate: string;
  periodLabel?: string;
  rows: readonly RegisterRow[];
}): Promise<string> {
  return sha256Hex(
    canonicalJson({
      protocol: ROLLUP_PROTOCOL,
      sourceCellId: input.sourceCellId,
      sourceHeadHash: input.sourceHeadHash,
      sourceSeq: Math.trunc(input.sourceSeq),
      registerId: input.registerId,
      effectiveDate: input.effectiveDate,
      ...(input.periodLabel ? { periodLabel: input.periodLabel } : {}),
      rows: normalizeRows(input.rows),
    }),
  );
}

export async function buildRegisterRollupProof(input: {
  sourceCellId: string;
  sourceHeadHash: string;
  sourceSeq: number;
  registerId: string;
  effectiveDate: string;
  periodLabel?: string;
  rows: readonly RegisterRow[];
  createdAt?: string;
}): Promise<RegisterRollupProof> {
  const sourceCellId = input.sourceCellId.trim().replace(/^@+/, "").toLowerCase();
  const sourceHeadHash = input.sourceHeadHash.trim();
  const registerId = input.registerId.trim();
  const sourceSeq = Math.max(0, Math.trunc(input.sourceSeq));
  if (!sourceCellId || !sourceHeadHash || !registerId) {
    throw new Error("Register rollup proof requires sourceCellId, sourceHeadHash, and registerId.");
  }
  const rows = normalizeRows(input.rows);
  const periodLabel = input.periodLabel?.trim() || undefined;
  const digest = await computeRollupDigest({
    sourceCellId,
    sourceHeadHash,
    sourceSeq,
    registerId,
    effectiveDate: input.effectiveDate,
    periodLabel,
    rows,
  });
  return {
    protocol: ROLLUP_PROTOCOL,
    sourceCellId,
    sourceHeadHash,
    sourceSeq,
    registerId,
    effectiveDate: input.effectiveDate,
    ...(periodLabel ? { periodLabel } : {}),
    rows,
    digest,
    createdAt: input.createdAt ?? new Date().toISOString(),
  };
}

export async function verifyRegisterRollupProof(
  proof: Omit<RegisterRollupProof, "protocol" | "createdAt"> & {
    protocol?: string;
  },
): Promise<{ valid: boolean; reason?: string }> {
  if (proof.protocol !== undefined && proof.protocol !== ROLLUP_PROTOCOL) {
    return { valid: false, reason: `Unsupported rollup protocol "${proof.protocol}".` };
  }
  if (!proof.sourceCellId?.trim() || !proof.sourceHeadHash?.trim() || !proof.registerId?.trim()) {
    return { valid: false, reason: "Missing sourceCellId, sourceHeadHash, or registerId." };
  }
  if (!Number.isInteger(proof.sourceSeq) || proof.sourceSeq < 0) {
    return { valid: false, reason: "sourceSeq must be a non-negative integer." };
  }
  if (!Array.isArray(proof.rows)) {
    return { valid: false, reason: "Rollup rows must be an array." };
  }
  const expected = await computeRollupDigest(proof);
  if (proof.digest !== expected) {
    return { valid: false, reason: "Rollup digest mismatch (rows or source provenance tampered)." };
  }
  return { valid: true };
}

export function buildRollupIntentPayload(proof: RegisterRollupProof): Record<string, unknown> {
  return {
    sourceCellId: proof.sourceCellId,
    sourceHeadHash: proof.sourceHeadHash,
    sourceSeq: proof.sourceSeq,
    registerId: proof.registerId,
    ...(proof.periodLabel ? { periodLabel: proof.periodLabel } : {}),
    digest: proof.digest,
    rowsJson: JSON.stringify(proof.rows),
  };
}

/**
 * Deterministically aggregate carry-forward register rows from multiple unit/period rollups.
 */
export function aggregateRollupRows(
  rollups: ReadonlyArray<Pick<RegisterRollupProof, "rows">>,
): RegisterRow[] {
  const byKey = new Map<string, Record<string, number>>();
  for (const rollup of rollups) {
    for (const row of rollup.rows) {
      const existing: Record<string, number> = byKey.get(row.groupKey) ?? {};
      for (const [k, v] of Object.entries(row.values ?? {})) {
        const num = typeof v === "number" && Number.isFinite(v) ? v : Number(v) || 0;
        existing[k] = Number(((existing[k] ?? 0) + num).toFixed(6));
      }
      byKey.set(row.groupKey, existing);
    }
  }
  return Array.from(byKey.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([groupKey, values]) => ({
      groupKey,
      values,
    }));
}

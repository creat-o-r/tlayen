/**
 * Layer 4/6 Pure Utility: Keystroke Text Patch & Operational Transform Engine
 * Zero external dependencies. Used identically across kernel tests and Durable Object.
 */

export interface TextPatchOp {
  start: number;
  delCount: number;
  ins: string;
}

export interface LiveDraftOpEntry {
  rev: number;
  field: "alias" | "content";
  op: TextPatchOp;
  sessionId?: string;
}

export interface LiveDraftRecord {
  noteId: string;
  alias: string;
  content: string;
  rev: number;
  updatedBy: string;
  updatedAt: string;
  recentOps?: LiveDraftOpEntry[];
}

export function computeTextPatch(prev: string, next: string): TextPatchOp | null {
  if (prev === next) return null;

  const prevLen = prev.length;
  const nextLen = next.length;
  let start = 0;

  while (start < prevLen && start < nextLen && prev.charCodeAt(start) === next.charCodeAt(start)) {
    start += 1;
  }

  let prevEnd = prevLen;
  let nextEnd = nextLen;
  while (
    prevEnd > start &&
    nextEnd > start &&
    prev.charCodeAt(prevEnd - 1) === next.charCodeAt(nextEnd - 1)
  ) {
    prevEnd -= 1;
    nextEnd -= 1;
  }

  return {
    start,
    delCount: prevEnd - start,
    ins: next.slice(start, nextEnd),
  };
}

export function applyTextPatch(text: string, op: TextPatchOp): string {
  const start = Math.max(0, Math.min(text.length, Math.trunc(op.start)));
  const delCount = Math.max(0, Math.min(text.length - start, Math.trunc(op.delCount)));
  return text.slice(0, start) + op.ins + text.slice(start + delCount);
}

export function transformIndex(index: number, op: TextPatchOp): number {
  const opEnd = op.start + op.delCount;
  if (index <= op.start) return index;
  if (index >= opEnd) return index + op.ins.length - op.delCount;
  return op.start + op.ins.length;
}

/**
 * Operational transform for an incoming patch against an already-accepted concurrent patch
 * on the same field. Satisfies TP1 convergence across non-overlapping, boundary, and
 * overlapping delete/replace/insert edits using deterministic tie-breaking.
 */
export function transformPatch(
  incoming: TextPatchOp,
  against: TextPatchOp,
  tieBreakIncomingFirst = false,
): TextPatchOp {
  const inStart = incoming.start;
  const inEnd = incoming.start + incoming.delCount;
  const agStart = against.start;
  const agEnd = against.start + against.delCount;
  const delta = against.ins.length - against.delCount;

  // Concurrent pure insertions at the exact same index
  if (inStart === agStart && incoming.delCount === 0 && against.delCount === 0) {
    return {
      start: tieBreakIncomingFirst ? inStart : agStart + against.ins.length,
      delCount: 0,
      ins: incoming.ins,
    };
  }

  // Against happened strictly before incoming
  if (agEnd <= inStart) {
    return {
      start: Math.max(0, inStart + delta),
      delCount: incoming.delCount,
      ins: incoming.ins,
    };
  }

  // Incoming happened strictly before against
  if (inEnd <= agStart) {
    return { ...incoming };
  }

  // Overlapping ranges: replace the union span on post-`against` text and order surviving insertions deterministically
  const uStart = Math.min(inStart, agStart);
  const uEnd = Math.max(inEnd, agEnd);
  const prefixBeforeAgainst = agStart - uStart;
  const suffixAfterAgainst = uEnd - agEnd;
  const delCountOnPostAgainst = Math.max(
    0,
    prefixBeforeAgainst + against.ins.length + suffixAfterAgainst,
  );
  const combinedIns = tieBreakIncomingFirst
    ? incoming.ins + against.ins
    : against.ins + incoming.ins;

  return {
    start: uStart,
    delCount: delCountOnPostAgainst,
    ins: combinedIns,
  };
}

import { describe, expect, it } from "vitest";
import {
  applyTextPatch,
  computeTextPatch,
  transformIndex,
  transformPatch,
} from "../src/kernel/collab-text";

describe("Keystroke text patch & OT engine", () => {
  it("computes minimal patches and round-trips inserts, deletes, replacements, and unicode", () => {
    const cases: Array<[string, string]> = [
      ["hello world", "hello brave world"],
      ["hello brave world", "hello world"],
      ["line 1\nline 2", "line 1\nline two\nline 3"],
      ["🚀 launch", "🚀 live launch!"],
      ["same", "same"],
    ];

    for (const [prev, next] of cases) {
      const op = computeTextPatch(prev, next);
      if (prev === next) {
        expect(op).toBeNull();
      } else {
        expect(op).not.toBeNull();
        expect(applyTextPatch(prev, op!)).toBe(next);
      }
    }
  });

  it("preserves remote collaborator caret positions during concurrent edits", () => {
    // Insert "BIG " at index 0 (delta = +4)
    const insertBefore = { start: 0, delCount: 0, ins: "BIG " };
    expect(transformIndex(0, insertBefore)).toBe(0);
    expect(transformIndex(5, insertBefore)).toBe(9);

    // Replace "world" (6..11) with "edge" (delta = -1)
    const replaceMid = { start: 6, delCount: 5, ins: "edge" };
    expect(transformIndex(3, replaceMid)).toBe(3); // before
    expect(transformIndex(8, replaceMid)).toBe(10); // inside -> snapped to end of insertion
    expect(transformIndex(12, replaceMid)).toBe(11); // after
  });

  it("transforms concurrent non-overlapping patches so both devices converge", () => {
    const base = "alpha beta gamma";
    const opA = computeTextPatch(base, "ALPHA beta gamma")!; // edits start (0..5)
    const opB = computeTextPatch(base, "alpha beta GAMMA!")!; // edits end (11..16)

    // Server applies A first, then transforms B against A
    const afterA = applyTextPatch(base, opA);
    const transformedB = transformPatch(opB, opA);
    expect(applyTextPatch(afterA, transformedB)).toBe("ALPHA beta GAMMA!");

    // Server applies B first, then transforms A against B
    const afterB = applyTextPatch(base, opB);
    const transformedA = transformPatch(opA, opB);
    expect(applyTextPatch(afterB, transformedA)).toBe("ALPHA beta GAMMA!");
  });

  it("satisfies TP1 convergence across overlapping deletes, replacements, pure inserts, and same-offset ties", () => {
    const base = "abcdef";
    const pairs = [
      // Spanning delete over replacement (regression test)
      [
        { start: 1, delCount: 2, ins: "XY" },
        { start: 0, delCount: 4, ins: "" },
      ],
      // Partial overlap with competing insertions
      [
        { start: 1, delCount: 2, ins: "X" },
        { start: 2, delCount: 3, ins: "Y" },
      ],
      // Pure insert strictly inside a deleted span
      [
        { start: 2, delCount: 0, ins: "NEW" },
        { start: 1, delCount: 3, ins: "" },
      ],
      // Identical concurrent delete
      [
        { start: 1, delCount: 3, ins: "" },
        { start: 1, delCount: 3, ins: "" },
      ],
      // Concurrent pure insertions at the exact same index
      [
        { start: 3, delCount: 0, ins: "A" },
        { start: 3, delCount: 0, ins: "B" },
      ],
      // Adjacent boundary splices
      [
        { start: 2, delCount: 0, ins: "X" },
        { start: 2, delCount: 2, ins: "Y" },
      ],
    ] as const;

    for (const [opA, opB] of pairs) {
      // Peer A ("sess-a") < Peer B ("sess-b"): A wins tie-breakers (`tieBreakIncomingFirst = true` when A is incoming)
      const ab = applyTextPatch(applyTextPatch(base, opA), transformPatch(opB, opA, false));
      const ba = applyTextPatch(applyTextPatch(base, opB), transformPatch(opA, opB, true));
      expect(ab).toBe(ba);
    }
    // Specifically verify spanning delete over replacement preserves A's "XY" and deletes both 'a' and 'd'
    const resSpanning = applyTextPatch(
      applyTextPatch(base, { start: 1, delCount: 2, ins: "XY" }),
      transformPatch({ start: 0, delCount: 4, ins: "" }, { start: 1, delCount: 2, ins: "XY" }, false),
    );
    expect(resSpanning).toBe("XYef");
  });
});

import { describe, expect, it } from "vitest";
import { APP_REGISTRY } from "../src/apps";
import {
  evaluateAccess,
  generateRawAccessToken,
  hashAccessToken,
  requiredScopeForIntent,
  type AccessConstraintHook,
  type StoredAccessToken,
} from "../src/kernel/access";
import { CellEngine, IntentValidationError } from "../src/kernel/engine";
import { MemoryFactLogStore } from "../src/kernel/storage";
import {
  createCredentialPolicyHook,
  emptyTokenPolicyMeta,
  type TokenPolicyMeta,
} from "../src/runtime/access-policy";

async function makeToken(id: string, label: string, scopes: Array<"read" | "write" | "admin"> = ["write"]) {
  const raw = generateRawAccessToken();
  const token: StoredAccessToken = {
    id,
    label,
    tokenHash: await hashAccessToken(raw),
    scopes,
    createdAt: "2026-12-27T00:00:00.000Z",
    createdBy: "@owner",
    revokedAt: null,
  };
  return { raw, token };
}

describe("Core composable access abstractions (Layer 1)", () => {
  it("supports custom ScopeResolver overrides in requiredScopeForIntent", () => {
    expect(requiredScopeForIntent("kernel.installApp")).toBe("admin");
    expect(requiredScopeForIntent("notes.create")).toBe("write");

    const customResolver = (intentId: string) =>
      intentId.startsWith("audit.") ? "read" : intentId.startsWith("billing.") ? "admin" : "write";
    expect(requiredScopeForIntent("audit.list", customResolver)).toBe("read");
    expect(requiredScopeForIntent("billing.refund", customResolver)).toBe("admin");
    expect(requiredScopeForIntent("notes.create", customResolver)).toBe("write");
  });

  it("runs composed AccessConstraintHooks in order and merges meta", async () => {
    const { raw, token } = await makeToken("tok_1", "@alice", ["write"]);
    const order: string[] = [];

    const hookA: AccessConstraintHook = (ctx) => {
      order.push(`A:${ctx.authKind}:${ctx.tokenId}`);
      return { ok: true, meta: { tier: "custom-a" } };
    };
    const hookB: AccessConstraintHook = (ctx) => {
      order.push(`B:${String(ctx.attributes?.region ?? "")}`);
      return { ok: true, meta: { verifiedRegion: true } };
    };

    const allowed = await evaluateAccess({
      accessMode: "token-required",
      requiredScope: "write",
      rawToken: raw,
      tokens: [token],
      constraintHooks: [hookA, hookB],
      attributes: { region: "NZ" },
    });
    expect(allowed.ok).toBe(true);
    expect(order).toEqual(["A:token:tok_1", "B:NZ"]);
    expect(allowed.meta).toEqual({ tier: "custom-a", verifiedRegion: true });

    const blocker: AccessConstraintHook = () => ({
      ok: false,
      status: 403,
      code: "geo_blocked",
      error: "Region blocked.",
      anomaly: true,
    });
    const denied = await evaluateAccess({
      accessMode: "token-required",
      requiredScope: "write",
      rawToken: raw,
      tokens: [token],
      constraintHooks: [hookA, blocker, hookB],
    });
    expect(denied).toMatchObject({
      ok: false,
      status: 403,
      code: "geo_blocked",
      anomaly: true,
    });
  });

  it("plugs Layer 6 createCredentialPolicyHook cleanly into Layer 1 evaluateAccess", async () => {
    const { raw, token } = await makeToken("tok_wr", "@guest", ["write"]);
    const metas = new Map<string, TokenPolicyMeta>([
      [
        "tok_wr",
        {
          ...emptyTokenPolicyMeta(),
          policy: { requireApproval: true, bindFirstDevice: true },
        },
      ],
    ]);
    const hook = createCredentialPolicyHook((id) => metas.get(id));

    const pendingRes = await evaluateAccess({
      accessMode: "token-required",
      requiredScope: "write",
      rawToken: raw,
      tokens: [token],
      constraintHooks: [hook],
      attributes: { deviceDid: "did:p256:newdevice" },
    });
    expect(pendingRes).toMatchObject({
      ok: false,
      status: 403,
      code: "approval_required",
      pending: true,
    });

    metas.set("tok_wr", {
      ...metas.get("tok_wr")!,
      approvedDevices: ["did:p256:newdevice"],
    });
    const approvedRes = await evaluateAccess({
      accessMode: "token-required",
      requiredScope: "write",
      rawToken: raw,
      tokens: [token],
      constraintHooks: [hook],
      attributes: { deviceDid: "did:p256:newdevice" },
    });
    expect(approvedRes.ok).toBe(true);
  });
});

describe("CellEngine composable options & intentGuardHooks", () => {
  it("enforces requireSignedIntents when enabled by stack options", async () => {
    const engine = new CellEngine("strict-cell", new MemoryFactLogStore(), APP_REGISTRY, {
      requireSignedIntents: true,
    });
    await expect(
      engine.dispatchIntent({
        intentId: "kernel.installApp",
        actor: { id: "u1", alias: "@admin", role: "owner" },
        payload: { appId: "core" },
      }),
    ).rejects.toThrow(IntentValidationError);
  });

  it("enforces custom defaultMaxAgentHops and intentGuardHooks", async () => {
    const engine = new CellEngine("guarded-cell", new MemoryFactLogStore(), APP_REGISTRY, {
      defaultMaxAgentHops: 1,
      intentGuardHooks: [
        (ctx) => {
          if (ctx.intentId === "kernel.configureUi" && ctx.payload.brandLabel === "Forbidden") {
            throw new IntentValidationError("Blocked by custom stack guard.", {
              brandLabel: "Reserved label.",
            });
          }
        },
      ],
    });

    // Exceeds custom defaultMaxAgentHops: 1
    await expect(
      engine.dispatchIntent({
        intentId: "kernel.configureUi",
        actor: { id: "u1", alias: "@admin", role: "owner" },
        causality: { hopDepth: 2 },
        payload: { brandLabel: "Ok" },
      }),
    ).rejects.toThrow(/maxAgentHops \(1\)/);

    // Blocked by custom intentGuardHook
    await expect(
      engine.dispatchIntent({
        intentId: "kernel.configureUi",
        actor: { id: "u1", alias: "@admin", role: "owner" },
        payload: { brandLabel: "Forbidden" },
      }),
    ).rejects.toThrow(/custom stack guard/);

    // Allowed normally
    const ok = await engine.dispatchIntent({
      intentId: "kernel.configureUi",
      actor: { id: "u1", alias: "@admin", role: "owner" },
      causality: { hopDepth: 1 },
      payload: { brandLabel: "Allowed" },
    });
    expect(ok.event.intentId).toBe("kernel.configureUi");
  });
});

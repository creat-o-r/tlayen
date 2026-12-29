import { describe, expect, it } from "vitest";
import {
  buildWsChallengeMaterial,
  classifyAccessTier,
  emptyTokenPolicyMeta,
  evaluateCredentialPolicy,
  generateWsChallengeNonce,
  isHighSignalAnomaly,
  resolveCredentialPreset,
  sanitizeCredentialPolicy,
  summarizeAccessAlerts,
  verifyWsDeviceProof,
  WS_NONCE_TTL_MS,
  type AccessLogEntry,
} from "../src/runtime/access-policy";

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function generateTestKeyPair() {
  const pair = (await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"],
  )) as CryptoKeyPair;
  const rawPub = new Uint8Array((await crypto.subtle.exportKey("raw", pair.publicKey)) as ArrayBuffer);
  return {
    pair,
    pubKeyToken: `p256_${bytesToBase64Url(rawPub)}`,
  };
}

async function signMaterial(privateKey: CryptoKey, material: string): Promise<string> {
  const sig = new Uint8Array(
    (await crypto.subtle.sign(
      { name: "ECDSA", hash: "SHA-256" },
      privateKey,
      new TextEncoder().encode(material),
    )) as ArrayBuffer,
  );
  return bytesToBase64Url(sig);
}

describe("Layer 6 access-policy presets & policy sanitization", () => {
  it("resolves all 5 presets cleanly with expected flags", () => {
    const now = Date.parse("2026-12-27T00:00:00.000Z");

    const single = resolveCredentialPreset("invite_single", undefined, now);
    expect(single.maxUses).toBe(1);
    expect(single.bindFirstDevice).toBe(true);
    expect(single.requireApproval).toBeUndefined();
    expect(single.expiresAt).toBe("2027-01-03T00:00:00.000Z");

    const group = resolveCredentialPreset("invite_group", undefined, now);
    expect(group.maxUses).toBe(25);
    expect(group.bindFirstDevice).toBe(false);
    expect(group.expiresAt).toBe("2026-12-29T00:00:00.000Z");

    const wr = resolveCredentialPreset("waiting_room", undefined, now);
    expect(wr.bindFirstDevice).toBe(true);
    expect(wr.requireApproval).toBe(true);
    expect(wr.maxUses).toBeUndefined();

    const pair = resolveCredentialPreset("pair_device", undefined, now);
    expect(pair.maxUses).toBe(1);
    expect(pair.bindFirstDevice).toBe(true);
    expect(pair.requireApproval).toBe(true);
    expect(pair.expiresAt).toBe("2026-12-27T00:15:00.000Z");

    const auto = resolveCredentialPreset("automation", undefined, now);
    expect(auto.isAutomation).toBe(true);
    expect(auto.bindFirstDevice).toBe(false);
    expect(auto.expiresAt).toBeUndefined();
  });

  it("sanitizes invalid policy inputs and lets explicit overrides win", () => {
    const sanitized = sanitizeCredentialPolicy({
      expiresAt: "not-a-date",
      maxUses: 0,
      bindFirstDevice: "yes",
      paused: true,
    });
    expect(sanitized).toEqual({ paused: true });

    const overridden = resolveCredentialPreset("invite_group", { maxUses: 10 });
    expect(overridden.maxUses).toBe(10);
    expect(overridden.bindFirstDevice).toBe(false);
  });
});

describe("evaluateCredentialPolicy", () => {
  it("enforces paused and expired states", () => {
    const paused = { ...emptyTokenPolicyMeta(), policy: { paused: true } };
    expect(evaluateCredentialPolicy(paused, { deviceDid: "did:p256:a" })).toMatchObject({
      ok: false,
      status: 403,
      code: "paused",
    });

    const expired = {
      ...emptyTokenPolicyMeta(),
      policy: { expiresAt: "2026-01-01T00:00:00.000Z" },
    };
    expect(
      evaluateCredentialPolicy(expired, {
        deviceDid: "did:p256:a",
        nowIso: "2026-01-02T00:00:00.000Z",
      }),
    ).toMatchObject({
      ok: false,
      status: 401,
      code: "expired",
    });
  });

  it("flags forwarded 1:1 links via bindFirstDevice and maxUses=1", () => {
    const boundMeta = {
      ...emptyTokenPolicyMeta(),
      policy: { maxUses: 1, bindFirstDevice: true },
      useCount: 1,
      boundDeviceDid: "did:p256:alice",
      seenDevices: ["did:p256:alice"],
    };
    expect(evaluateCredentialPolicy(boundMeta, { deviceDid: "did:p256:alice" })).toEqual({ ok: true });
    expect(evaluateCredentialPolicy(boundMeta, { deviceDid: "did:p256:stranger", isRedeem: true })).toMatchObject({
      ok: false,
      status: 403,
      code: "device_bound_mismatch",
      anomaly: true,
    });

    const singleUseUnbound = {
      ...emptyTokenPolicyMeta(),
      policy: { maxUses: 1 },
      useCount: 1,
      seenDevices: ["did:p256:alice"],
    };
    expect(
      evaluateCredentialPolicy(singleUseUnbound, { deviceDid: "did:p256:stranger", isRedeem: true }),
    ).toMatchObject({
      ok: false,
      status: 403,
      code: "max_uses_reached",
      anomaly: true,
    });
  });

  it("supports group invite caps and Waiting Room approval", () => {
    const groupMeta = {
      ...emptyTokenPolicyMeta(),
      policy: { maxUses: 2, bindFirstDevice: false },
      useCount: 1,
      seenDevices: ["did:p256:d1"],
    };
    expect(evaluateCredentialPolicy(groupMeta, { deviceDid: "did:p256:d2", isRedeem: true })).toEqual({
      ok: true,
    });

    const fullGroup = { ...groupMeta, useCount: 2, seenDevices: ["did:p256:d1", "did:p256:d2"] };
    expect(evaluateCredentialPolicy(fullGroup, { deviceDid: "did:p256:d3", isRedeem: true })).toMatchObject({
      ok: false,
      status: 403,
      code: "max_uses_reached",
      anomaly: false,
    });

    const wrMeta = {
      ...emptyTokenPolicyMeta(),
      policy: { requireApproval: true, bindFirstDevice: true },
    };
    expect(evaluateCredentialPolicy(wrMeta, { deviceDid: "did:p256:new" })).toMatchObject({
      ok: false,
      status: 403,
      code: "approval_required",
      pendingApproval: true,
    });
    expect(
      evaluateCredentialPolicy({ ...wrMeta, approvedDevices: ["did:p256:new"] }, { deviceDid: "did:p256:new" }),
    ).toEqual({ ok: true });
    expect(evaluateCredentialPolicy(wrMeta, { deviceDid: "did:p256:admin", isTrustedDevice: true })).toEqual({
      ok: true,
    });
  });
});

describe("verifyWsDeviceProof", () => {
  it("verifies a valid ECDSA P-256 challenge proof and rejects invalid or expired proofs", async () => {
    const { pair, pubKeyToken } = await generateTestKeyPair();
    const nonce = generateWsChallengeNonce();
    const issuedAt = new Date().toISOString();
    const material = buildWsChallengeMaterial("demo", nonce);
    const sig = await signMaterial(pair.privateKey, material);

    const okRes = await verifyWsDeviceProof({
      cellId: "demo",
      nonce,
      nonceIssuedAt: issuedAt,
      pubKey: pubKeyToken,
      sig,
    });
    expect(okRes.ok).toBe(true);
    expect(okRes.did).toMatch(/^did:p256:[a-f0-9]{24}$/);

    // Wrong cellId fails
    const wrongCell = await verifyWsDeviceProof({
      cellId: "other-cell",
      nonce,
      nonceIssuedAt: issuedAt,
      pubKey: pubKeyToken,
      sig,
    });
    expect(wrongCell.ok).toBe(false);

    // Expired nonce fails
    const expired = await verifyWsDeviceProof({
      cellId: "demo",
      nonce,
      nonceIssuedAt: issuedAt,
      pubKey: pubKeyToken,
      sig,
      nowMs: Date.parse(issuedAt) + WS_NONCE_TTL_MS + 1000,
    });
    expect(expired.ok).toBe(false);

    // Bad key format fails
    const badKey = await verifyWsDeviceProof({
      cellId: "demo",
      nonce,
      pubKey: "not-a-p256-key",
      sig,
    });
    expect(badKey.ok).toBe(false);
  });
});

describe("access tier classification & alert summary", () => {
  it("separates trusted, automation, pending, and unknown cleanly without false alarms", () => {
    expect(classifyAccessTier({ deviceVerified: true, isTrustedKey: true })).toBe("trusted");
    expect(classifyAccessTier({ isAutomation: true, deviceVerified: false })).toBe("automation");
    expect(classifyAccessTier({ isPending: true })).toBe("pending");
    expect(classifyAccessTier({ deviceVerified: true, isTrustedKey: false })).toBe("unknown");

    expect(isHighSignalAnomaly({ kind: "state_read", outcome: "ok", tier: "automation" })).toBe(false);
    expect(isHighSignalAnomaly({ kind: "export", outcome: "ok", tier: "unknown" })).toBe(true);
    expect(
      isHighSignalAnomaly({
        kind: "invite_redeem",
        outcome: "denied",
        tier: "unknown",
        detail: "multi_device_reuse",
      }),
    ).toBe(true);

    const nowIso = new Date().toISOString();
    const entries: AccessLogEntry[] = [
      {
        id: 1,
        ts: nowIso,
        kind: "state_read",
        authKind: "token",
        credId: "tok_auto",
        claimedAlias: "mcp-bot",
        verifiedDid: null,
        deviceVerified: false,
        clientKind: "script",
        platformLabel: "MCP",
        colo: "AKL",
        outcome: "ok",
        detail: null,
        tier: "automation",
      },
      {
        id: 2,
        ts: nowIso,
        kind: "export",
        authKind: "token",
        credId: "tok_grp",
        claimedAlias: "@guest",
        verifiedDid: "did:p256:x",
        deviceVerified: false,
        clientKind: "browser",
        platformLabel: "Chrome",
        colo: "SYD",
        outcome: "ok",
        detail: null,
        tier: "unknown",
      },
    ];

    const summary = summarizeAccessAlerts({
      entries,
      liveSessions: [{ tier: "trusted" }, { tier: "automation" }, { tier: "unknown" }],
      pendingApprovalsCount: 2,
    });
    expect(summary.unknownLiveCount).toBe(1);
    expect(summary.pendingCount).toBe(2);
    expect(summary.recentExportUnknown).toBe(1);
    expect(summary.anomalyCount).toBe(1);
    expect(summary.badgeCount).toBe(4);
  });
});

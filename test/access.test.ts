import { describe, expect, it } from "vitest";
import {
  evaluateAccess,
  extractBearerToken,
  generateRawAccessToken,
  hashAccessToken,
  requiredScopeForIntent,
  toPublicAccessToken,
  type StoredAccessToken,
} from "../src/kernel/access";

describe("Pure Access Token & Scope Engine", () => {
  it("generates prefixed tokens and extracts from headers or query", () => {
    const raw = generateRawAccessToken();
    expect(raw).toMatch(/^sc_[0-9a-f]{32}$/);
    expect(extractBearerToken("Bearer abc123", null, null)).toBe("abc123");
    expect(extractBearerToken(null, "xyz789", null)).toBe("xyz789");
    expect(extractBearerToken(null, null, "qtoken")).toBe("qtoken");
    expect(extractBearerToken(null, null, null)).toBeNull();
  });

  it("maps kernel intents to admin scope and domain intents to write scope", () => {
    expect(requiredScopeForIntent("kernel.installApp")).toBe("admin");
    expect(requiredScopeForIntent("kernel.configureUi")).toBe("admin");
    expect(requiredScopeForIntent("inventory.receiveGoods")).toBe("write");
  });

  it("enforces open mode, token-required mode, revocation, scope hierarchy, and allowedIntents", async () => {
    const readSecret = generateRawAccessToken();
    const writeSecret = generateRawAccessToken();
    const adminSecret = generateRawAccessToken();
    const revokedSecret = generateRawAccessToken();

    const tokens: StoredAccessToken[] = [
      {
        id: "t-read",
        label: "@reader",
        tokenHash: await hashAccessToken(readSecret),
        scopes: ["read"],
        createdAt: "2026-01-01T00:00:00.000Z",
        createdBy: "@owner",
        revokedAt: null,
      },
      {
        id: "t-write",
        label: "@scanner",
        tokenHash: await hashAccessToken(writeSecret),
        scopes: ["write"],
        allowedIntents: ["inventory.receiveGoods"],
        createdAt: "2026-01-01T00:00:00.000Z",
        createdBy: "@owner",
        revokedAt: null,
      },
      {
        id: "t-admin",
        label: "@ops-admin",
        tokenHash: await hashAccessToken(adminSecret),
        scopes: ["admin"],
        createdAt: "2026-01-01T00:00:00.000Z",
        createdBy: "@owner",
        revokedAt: null,
      },
      {
        id: "t-revoked",
        label: "@old-bot",
        tokenHash: await hashAccessToken(revokedSecret),
        scopes: ["admin"],
        createdAt: "2026-01-01T00:00:00.000Z",
        createdBy: "@owner",
        revokedAt: "2026-01-02T00:00:00.000Z",
      },
    ];

    // Public projection omits tokenHash
    expect("tokenHash" in toPublicAccessToken(tokens[0])).toBe(false);

    // Open mode permits anonymous admin
    const openAnon = await evaluateAccess({
      accessMode: "open",
      requiredScope: "admin",
      rawToken: null,
      tokens,
    });
    expect(openAnon.ok).toBe(true);

    // Locked mode rejects anonymous
    const lockedAnon = await evaluateAccess({
      accessMode: "token-required",
      requiredScope: "read",
      rawToken: null,
      tokens,
    });
    expect(lockedAnon.ok).toBe(false);
    expect(lockedAnon.status).toBe(401);

    // Revoked token rejected even in open mode
    const revokedRes = await evaluateAccess({
      accessMode: "open",
      requiredScope: "read",
      rawToken: revokedSecret,
      tokens,
    });
    expect(revokedRes.ok).toBe(false);
    expect(revokedRes.status).toBe(401);

    // Read token allowed for read, denied for write
    expect(
      (await evaluateAccess({ accessMode: "token-required", requiredScope: "read", rawToken: readSecret, tokens })).ok,
    ).toBe(true);
    const readWriteDenied = await evaluateAccess({
      accessMode: "token-required",
      requiredScope: "write",
      rawToken: readSecret,
      tokens,
    });
    expect(readWriteDenied.ok).toBe(false);
    expect(readWriteDenied.status).toBe(403);

    // Scoped write token allowed for listed intent, denied for unlisted intent and admin
    expect(
      (
        await evaluateAccess({
          accessMode: "token-required",
          requiredScope: "write",
          intentId: "inventory.receiveGoods",
          rawToken: writeSecret,
          tokens,
        })
      ).ok,
    ).toBe(true);
    expect(
      (
        await evaluateAccess({
          accessMode: "token-required",
          requiredScope: "write",
          intentId: "core.createContact",
          rawToken: writeSecret,
          tokens,
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await evaluateAccess({
          accessMode: "token-required",
          requiredScope: "admin",
          intentId: "kernel.installApp",
          rawToken: writeSecret,
          tokens,
        })
      ).status,
    ).toBe(403);

    // Admin token implies read + write + admin across any intent
    expect(
      (
        await evaluateAccess({
          accessMode: "token-required",
          requiredScope: "admin",
          intentId: "kernel.installApp",
          rawToken: adminSecret,
          tokens,
        })
      ).ok,
    ).toBe(true);
  });
});

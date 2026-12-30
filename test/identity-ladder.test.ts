import { describe, expect, it } from "vitest";
import { bytesToBase64Url, generateHandleSigningKeyPair } from "../src/kernel/identity";
import {
  createEmailOtpChallenge,
  createWebAuthnAssertion,
  derSignatureToRawP256,
  mintHomeCellIdentityClaim,
  rawP256ToDerSignature,
  verifyEmailOtpChallenge,
  verifyHomeCellIdentityClaim,
  verifyWebAuthnAssertion,
} from "../src/kernel/webauthn";
import { getCellAuthStatus, handleCellAuthOperation, type AuthMetaStore } from "../src/runtime/auth-routes";
import {
  buildSiteJsonLd,
  createCompositeDomainResolver,
  createJsonDomainResolver,
  injectSiteHtmlMeta,
  parseRfc7239Forwarded,
  resolveCustomDomainSurfacePath,
  resolvePublicOrigin,
} from "../src/runtime/routing";

class MemoryMetaStore implements AuthMetaStore {
  readonly map = new Map<string, string>();
  getMeta(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setMeta(key: string, value: string): void {
    if (!value) this.map.delete(key);
    else this.map.set(key, value);
  }
}

async function generatePasskeyRawPair() {
  const pair = (await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"],
  )) as CryptoKeyPair;
  const rawPub = new Uint8Array((await crypto.subtle.exportKey("raw", pair.publicKey)) as ArrayBuffer);
  return { privateKey: pair.privateKey, pubKeyB64Url: bytesToBase64Url(rawPub) };
}

describe("Milestone 3: 3-Tier Identity Ladder, Custom-Domain Proxy SSR, JSON-LD & External Web Importer", () => {
  it("verifies ES256 WebAuthn Passkeys (DER <-> raw P1363), enforces anti-replay challenges & monotonic signCount rollback protection", async () => {
    // Round-trip DER <-> raw P1363 conversion with high-bit MSB padding bytes
    const sampleRaw = new Uint8Array(64);
    sampleRaw[0] = 0x8f; // requires 0x00 DER sign pad
    sampleRaw[32] = 0x00; // leading zero byte stripped in DER
    sampleRaw[33] = 0x7a;
    for (let i = 1; i < 32; i += 1) sampleRaw[i] = i;
    for (let i = 34; i < 64; i += 1) sampleRaw[i] = i;
    const der = rawP256ToDerSignature(sampleRaw);
    expect(Array.from(derSignatureToRawP256(der))).toEqual(Array.from(sampleRaw));

    const passkey = await generatePasskeyRawPair();
    const meta = new MemoryMetaStore();

    // 1. Register passkey via /auth route
    const reg = await handleCellAuthOperation({
      cellId: "studio",
      body: {
        op: "passkey.register",
        credentialId: "cred_synced_01",
        pubKeyB64Url: passkey.pubKeyB64Url,
        handle: "@steward",
        label: "iCloud Synced Passkey",
        signCount: 1,
      },
      store: meta,
      rpId: "studio.example",
      origin: "https://studio.example",
      canWrite: true,
    });
    expect(reg.status).toBe(201);
    expect(getCellAuthStatus("studio", meta).passkeyCount).toBe(1);

    // 2. Request challenge
    const chRes = await handleCellAuthOperation({
      cellId: "studio",
      body: { op: "passkey.challenge" },
      store: meta,
      rpId: "studio.example",
      origin: "https://studio.example",
      canWrite: false,
    });
    expect(chRes.status).toBe(200);
    const challengeId = String(chRes.body.challengeId);
    const challenge = String(chRes.body.challenge);

    // 3. Sign real WebAuthn ES256 assertion with signCount = 2 and verify
    const assertion = await createWebAuthnAssertion({
      privateKey: passkey.privateKey,
      rpId: "studio.example",
      origin: "https://studio.example",
      challenge,
      signCount: 2,
      userVerified: true,
      backupState: true,
    });
    const verifyOk = await handleCellAuthOperation({
      cellId: "studio",
      body: {
        op: "passkey.verify",
        challengeId,
        credentialId: "cred_synced_01",
        clientDataJSON: assertion.clientDataJSONB64Url,
        authenticatorData: assertion.authenticatorDataB64Url,
        signature: assertion.signatureB64Url,
      },
      store: meta,
      rpId: "studio.example",
      origin: "https://studio.example",
      canWrite: false,
    });
    expect(verifyOk.status).toBe(200);
    expect(verifyOk.body.verified).toBe(true);
    expect(verifyOk.body.tier).toBe("passkey");
    expect(verifyOk.body.signCount).toBe(2);

    // 4. Replaying the exact same challengeId MUST fail (single-use consumption)
    const replay = await handleCellAuthOperation({
      cellId: "studio",
      body: {
        op: "passkey.verify",
        challengeId,
        credentialId: "cred_synced_01",
        clientDataJSON: assertion.clientDataJSONB64Url,
        authenticatorData: assertion.authenticatorDataB64Url,
        signature: assertion.signatureB64Url,
      },
      store: meta,
      rpId: "studio.example",
      origin: "https://studio.example",
      canWrite: false,
    });
    expect(replay.status).toBe(400);

    // 5. Cloned authenticator signCount rollback (signCount = 2 <= previous 2) MUST fail
    const ch2 = await handleCellAuthOperation({
      cellId: "studio",
      body: { op: "passkey.challenge" },
      store: meta,
      rpId: "studio.example",
      origin: "https://studio.example",
      canWrite: false,
    });
    const rollbackAssertion = await createWebAuthnAssertion({
      privateKey: passkey.privateKey,
      rpId: "studio.example",
      origin: "https://studio.example",
      challenge: String(ch2.body.challenge),
      signCount: 2,
    });
    const rollbackRes = await handleCellAuthOperation({
      cellId: "studio",
      body: {
        op: "passkey.verify",
        challengeId: String(ch2.body.challengeId),
        credentialId: "cred_synced_01",
        clientDataJSON: rollbackAssertion.clientDataJSONB64Url,
        authenticatorData: rollbackAssertion.authenticatorDataB64Url,
        signature: rollbackAssertion.signatureB64Url,
      },
      store: meta,
      rpId: "studio.example",
      origin: "https://studio.example",
      canWrite: false,
    });
    expect(rollbackRes.status).toBe(401);
    expect(String(rollbackRes.body.error)).toMatch(/signCount rollback/i);

    // 6. Wrong origin fails direct verification
    const wrongOrigin = await verifyWebAuthnAssertion({
      pubKeyB64Url: passkey.pubKeyB64Url,
      rpId: "studio.example",
      expectedOrigin: "https://evil.example",
      expectedChallenge: String(ch2.body.challenge),
      clientDataJSONB64Url: rollbackAssertion.clientDataJSONB64Url,
      authenticatorDataB64Url: rollbackAssertion.authenticatorDataB64Url,
      signatureB64Url: rollbackAssertion.signatureB64Url,
    });
    expect(wrongOrigin.ok).toBe(false);
    expect(wrongOrigin.reason).toMatch(/origin mismatch/i);
  });

  it("mints and verifies portable @handle Home Identity Cell claims (scid_v1_) and rejects tampering", async () => {
    const keys = await generateHandleSigningKeyPair();
    const { token, payload } = await mintHomeCellIdentityClaim(keys.privateKey, {
      handle: "@kai",
      pubKeyToken: keys.pubKeyToken,
      homeCellId: "kai-home",
      homeOrigin: "https://kai.example",
      passkeyIds: ["cred_synced_01"],
      ttlSeconds: 3600,
    });
    expect(token.startsWith("scid_v1_")).toBe(true);
    expect(payload.did).toBe(keys.did);

    const verified = await verifyHomeCellIdentityClaim(token);
    expect(verified.ok).toBe(true);
    expect(verified.payload?.handle).toBe("@kai");
    expect(verified.payload?.homeCellId).toBe("kai-home");

    // Verify via /auth route
    const meta = new MemoryMetaStore();
    const routeRes = await handleCellAuthOperation({
      cellId: "other-space",
      body: { op: "home.verify", token },
      store: meta,
      rpId: "other.example",
      origin: "https://other.example",
      canWrite: false,
    });
    expect(routeRes.status).toBe(200);
    expect(routeRes.body.tier).toBe("home-cell");

    // Tampered token rejected
    const tampered = `${token.slice(0, -4)}AAAA`;
    expect((await verifyHomeCellIdentityClaim(tampered)).ok).toBe(false);
  });

  it("runs zero-PII Edge Email OTP storing only salted SHA-256 hashes outside the Fact Log", async () => {
    const meta = new MemoryMetaStore();
    const rawEmail = "Steward.Ops@Example.ORG";

    const reqRes = await handleCellAuthOperation({
      cellId: "vault-cell",
      body: { op: "otp.request", email: rawEmail },
      store: meta,
      rpId: "vault.example",
      origin: "https://vault.example",
      canWrite: false,
      allowSandboxOtp: true,
    });
    expect(reqRes.status).toBe(200);
    const challengeId = String(reqRes.body.challengeId);
    const code = String(reqRes.body.sandboxCode);
    expect(code).toMatch(/^\d{6}$/);

    // Verify ZERO raw email or raw OTP code is stored anywhere in meta!
    const serializedMeta = JSON.stringify(Array.from(meta.map.entries()));
    expect(serializedMeta.toLowerCase()).not.toContain("steward.ops@example.org");
    expect(serializedMeta).not.toContain(code);

    // Wrong code fails
    const badVerify = await handleCellAuthOperation({
      cellId: "vault-cell",
      body: { op: "otp.verify", challengeId, email: rawEmail, code: code === "000000" ? "111111" : "000000" },
      store: meta,
      rpId: "vault.example",
      origin: "https://vault.example",
      canWrite: false,
    });
    expect(badVerify.status).toBe(401);

    // Correct code succeeds (case-insensitive email) and consumes challenge
    const okVerify = await handleCellAuthOperation({
      cellId: "vault-cell",
      body: { op: "otp.verify", challengeId, email: "steward.ops@example.org", code },
      store: meta,
      rpId: "vault.example",
      origin: "https://vault.example",
      canWrite: false,
    });
    expect(okVerify.status).toBe(200);
    expect(okVerify.body.verified).toBe(true);
    expect(meta.getMeta(`auth_otp:${challengeId}`)).toBeNull();

    // Direct expiry test
    const { record, code: c2 } = await createEmailOtpChallenge({ cellId: "vault-cell", email: rawEmail, ttlSeconds: 60 });
    const expired = await verifyEmailOtpChallenge({
      cellId: "vault-cell",
      record,
      email: rawEmail,
      code: c2,
      nowMs: Date.now() + 120_000,
    });
    expect(expired.ok).toBe(false);
    expect(expired.reason).toMatch(/expired/i);
  });

  it("resolves reverse-proxy headers, custom-domain surface routes, Schema.org JSON-LD, and Stage 6 HTML Web Importer intents", async () => {
    const proxied = resolvePublicOrigin(new URL("http://127.0.0.1:8788/about"), {
      "x-forwarded-proto": "https",
      "x-forwarded-host": "orchard.example.org",
    });
    expect(proxied).toEqual({ origin: "https://orchard.example.org", hostname: "orchard.example.org" });

    // TRUST_PROXY=false MUST ignore spoofed Forwarded / X-Forwarded-* headers
    const untrusted = resolvePublicOrigin(
      new URL("http://127.0.0.1:8788/about"),
      {
        host: "127.0.0.1:8788",
        forwarded: 'proto=https;host="evil.spoof"',
        "x-forwarded-proto": "https",
        "x-forwarded-host": "evil.spoof",
      },
      { trustProxy: false },
    );
    expect(untrusted).toEqual({ origin: "http://127.0.0.1:8788", hostname: "127.0.0.1" });

    // RFC 7239 Forwarded header takes priority when trustProxy=true
    expect(parseRfc7239Forwarded('for=192.0.2.1;proto=https;host="custom.rfc.org"')).toEqual({
      proto: "https",
      host: "custom.rfc.org",
    });
    const rfcProxied = resolvePublicOrigin(new URL("http://127.0.0.1:8788/"), {
      forwarded: 'for=203.0.113.5;proto=https;host="custom.rfc.org"',
    });
    expect(rfcProxied).toEqual({ origin: "https://custom.rfc.org", hostname: "custom.rfc.org" });

    // Pluggable async CompositeDomainResolver chains static JSON + async registry lookup
    const composite = createCompositeDomainResolver([
      createJsonDomainResolver(JSON.stringify({ "static.example": "static-cell" })),
      {
        async resolve(host: string) {
          return host === "dynamic.example" ? "dynamic-cell" : null;
        },
      },
    ]);
    expect(await composite.resolve("static.example")).toBe("static-cell");
    expect(await composite.resolve("dynamic.example")).toBe("dynamic-cell");
    expect(await composite.resolve("unknown.example")).toBeNull();

    const domains = JSON.stringify({ "orchard.example.org": "orchard-cell" });
    expect(resolveCustomDomainSurfacePath("/", "orchard.example.org", domains)).toEqual({
      prefix: "/s",
      cellId: "orchard-cell",
      slug: null,
    });
    expect(resolveCustomDomainSurfacePath("/about", "orchard.example.org", domains)).toEqual({
      prefix: "/s",
      cellId: "orchard-cell",
      slug: "about",
    });
    expect(resolveCustomDomainSurfacePath("/sitemap.xml", "orchard.example.org", domains)).toEqual({
      prefix: "/s",
      cellId: "orchard-cell",
      slug: null,
      special: "sitemap.xml",
    });

    const jsonLd = buildSiteJsonLd({
      cellId: "orchard-cell",
      title: "Orchard Collective",
      description: "Community harvest site",
      canonicalUrl: "https://orchard.example.org/",
    });
    const html = injectSiteHtmlMeta(
      '<!doctype html><html><head><title>X</title></head><body><div id="view-root" class="view-root"><div class="empty-state"><p>Opening space…</p></div></div></body></html>',
      {
        title: "Orchard Collective",
        canonicalUrl: "https://orchard.example.org/",
        visitorMode: true,
        ssrFallbackHtml: "<main><h1>Orchard Collective</h1></main>",
        initialStateJson: JSON.stringify({ cellId: "orchard-cell" }),
        jsonLd,
      },
    );
    expect(html).toContain('<script type="application/ld+json">');
    expect(html).toContain('"@type":"WebSite"');
    expect(html).toContain('<script id="sc-initial-state" type="application/json">');
    expect(html).not.toContain("Opening space…");

    // Stage 6 External Web Importer
    const importerPath = "../scripts/import-site.mjs";
    const importer = (await import(/* @vite-ignore */ importerPath)) as {
      extractSiteIntentsFromHtml(html: string, opts?: { slug?: string }): {
        meta: { title: string; slug: string; sectionCount: number };
        intents: Array<{ intentId: string; payload: Record<string, unknown> }>;
      };
    };
    const extracted = importer.extractSiteIntentsFromHtml(
      '<html><head><title>Field Notes</title><meta name="description" content="Open field journal for growers"></head><body><h1>Field Notes</h1><p>Welcome to our shared community field journal for seasonal planting.</p><h2>Spring Plan</h2><p>Seed trays start in August across three beds.</p></body></html>',
      { slug: "home" },
    );
    expect(extracted.meta.title).toBe("Field Notes");
    expect(extracted.meta.sectionCount).toBe(2);
    expect(extracted.intents.map((i) => i.intentId)).toEqual([
      "kernel.installApp",
      "site.createPage",
      "site.createSection",
      "site.createSection",
    ]);
  });
});

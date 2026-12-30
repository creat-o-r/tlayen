// Layer 7 Core Browser Module: 3-Tier Identity Ladder Client
// Supports Tier-1A WebAuthn ES256 Passkeys (`navigator.credentials`),
// Tier-1B Portable Home Identity Cell Claims (`scid_v1_`), and Tier-2 Zero-PII Email OTP.

function bytesToBase64Url(buf) {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlToBytes(b64url) {
  const normalized = String(b64url || "").replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (normalized.length % 4)) % 4;
  const binary = atob(normalized + "=".repeat(padLen));
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

async function postAuth(cellId, body, fetchFn = fetch) {
  const res = await fetchFn(`/api/cells/${encodeURIComponent(cellId)}/auth`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.ok === false) {
    throw new Error(json.error || `Auth request failed (HTTP ${res.status})`);
  }
  return json;
}

export async function registerPasskey({ cellId, handle = "@member", label = "Browser Passkey", cellFetch = fetch }) {
  if (typeof navigator === "undefined" || !navigator.credentials?.create) {
    throw new Error("WebAuthn Passkeys are not supported in this browser.");
  }
  const ch = await postAuth(cellId, { op: "passkey.challenge" }, cellFetch);
  const userId = new TextEncoder().encode(`${cellId}:${handle}`).slice(0, 32);
  const cred = await navigator.credentials.create({
    publicKey: {
      challenge: base64UrlToBytes(ch.challenge),
      rp: { id: ch.rpId, name: `@${cellId}` },
      user: {
        id: userId,
        name: handle,
        displayName: handle,
      },
      pubKeyCredParams: [{ type: "public-key", alg: -7 }], // ES256 (ECDSA P-256)
      authenticatorSelection: {
        residentKey: "preferred",
        userVerification: "preferred",
      },
      timeout: 60000,
    },
  });
  if (!cred || !cred.response || typeof cred.response.getPublicKey !== "function") {
    throw new Error("Authenticator did not return an exportable SPKI public key.");
  }
  const spkiBuf = cred.response.getPublicKey();
  if (!spkiBuf) {
    throw new Error("Passkey public key export unavailable.");
  }
  return postAuth(
    cellId,
    {
      op: "passkey.register",
      credentialId: bytesToBase64Url(cred.rawId),
      pubKeyB64Url: bytesToBase64Url(spkiBuf),
      keyFormat: "spki",
      handle,
      label,
    },
    cellFetch,
  );
}

export async function signInWithPasskey({ cellId, credentialId, cellFetch = fetch, onSessionToken }) {
  if (typeof navigator === "undefined" || !navigator.credentials?.get) {
    throw new Error("WebAuthn Passkeys are not supported in this browser.");
  }
  const ch = await postAuth(cellId, { op: "passkey.challenge" }, cellFetch);
  const allowCredentials = credentialId
    ? [{ type: "public-key", id: base64UrlToBytes(credentialId) }]
    : undefined;
  const assertion = await navigator.credentials.get({
    publicKey: {
      challenge: base64UrlToBytes(ch.challenge),
      rpId: ch.rpId,
      ...(allowCredentials ? { allowCredentials } : {}),
      userVerification: "preferred",
      timeout: 60000,
    },
  });
  if (!assertion || !assertion.response) {
    throw new Error("Passkey sign-in was cancelled.");
  }
  const res = await postAuth(
    cellId,
    {
      op: "passkey.verify",
      challengeId: ch.challengeId,
      credentialId: bytesToBase64Url(assertion.rawId),
      clientDataJSON: bytesToBase64Url(assertion.response.clientDataJSON),
      authenticatorData: bytesToBase64Url(assertion.response.authenticatorData),
      signature: bytesToBase64Url(assertion.response.signature),
    },
    cellFetch,
  );
  if (res.sessionToken && typeof onSessionToken === "function") {
    onSessionToken(res.sessionToken, res);
  }
  return res;
}

export async function verifyHomeIdentityClaim({
  cellId,
  token,
  issueSession = true,
  cellFetch = fetch,
  onSessionToken,
}) {
  const res = await postAuth(cellId, { op: "home.verify", token, issueSession }, cellFetch);
  if (res.sessionToken && typeof onSessionToken === "function") {
    onSessionToken(res.sessionToken, res);
  }
  return res;
}

export async function requestEmailOtp({ cellId, email, cellFetch = fetch }) {
  return postAuth(cellId, { op: "otp.request", email }, cellFetch);
}

export async function verifyEmailOtp({
  cellId,
  challengeId,
  email,
  code,
  cellFetch = fetch,
  onSessionToken,
}) {
  const res = await postAuth(
    cellId,
    { op: "otp.verify", challengeId, email, code },
    cellFetch,
  );
  if (res.sessionToken && typeof onSessionToken === "function") {
    onSessionToken(res.sessionToken, res);
  }
  return res;
}

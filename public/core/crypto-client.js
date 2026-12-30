// Layer 7 Core Browser Module: WebCrypto Handle Keypair, Signing & E2EE Envelope Sealing
// Pure browser WebCrypto + IndexedDB primitives with zero dependency on app shell state.

let cryptoIdentityPromise = null;
let cachedIdentity = null;

export function canonicalJsonClient(value) {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJsonClient(item)).join(",")}]`;
  }
  const keys = Object.keys(value)
    .filter((k) => value[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJsonClient(value[k])}`).join(",")}}`;
}

export function bytesToBase64UrlClient(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function base64UrlToBytesClient(b64url) {
  const normalized = String(b64url || "").replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + "=".repeat(padLen);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export async function sha256HexClient(input) {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function openKeystoreDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open("sc_handle_keystore_v1", 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("keys")) {
        db.createObjectStore("keys");
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("IndexedDB open failed"));
  });
}

export async function getOrCreateCryptoIdentity() {
  if (cachedIdentity) return cachedIdentity;
  if (cryptoIdentityPromise) return cryptoIdentityPromise;
  cryptoIdentityPromise = (async () => {
    if (!globalThis.crypto?.subtle) return null;
    let pair = null;
    let encPair = null;
    let db = null;
    try {
      db = await openKeystoreDb();
      pair = await new Promise((resolve) => {
        const tx = db.transaction("keys", "readonly");
        const getReq = tx.objectStore("keys").get("primary_p256");
        getReq.onsuccess = () => resolve(getReq.result || null);
        getReq.onerror = () => resolve(null);
      });
      encPair = await new Promise((resolve) => {
        const tx = db.transaction("keys", "readonly");
        const getReq = tx.objectStore("keys").get("primary_ecdh_p256");
        getReq.onsuccess = () => resolve(getReq.result || null);
        getReq.onerror = () => resolve(null);
      });
    } catch { /* fallback to ephemeral session keypair */ }

    if (!pair?.privateKey || !pair?.publicKey) {
      pair = await crypto.subtle.generateKey(
        { name: "ECDSA", namedCurve: "P-256" },
        false,
        ["sign", "verify"],
      );
      if (db) {
        try {
          await new Promise((resolve) => {
            const tx = db.transaction("keys", "readwrite");
            tx.objectStore("keys").put(pair, "primary_p256");
            tx.oncomplete = () => resolve(true);
            tx.onerror = () => resolve(false);
          });
        } catch { /* ignore storage quota errors */ }
      }
    }

    if (!encPair?.privateKey || !encPair?.publicKey) {
      encPair = await crypto.subtle.generateKey(
        { name: "ECDH", namedCurve: "P-256" },
        false,
        ["deriveBits"],
      );
      if (db) {
        try {
          await new Promise((resolve) => {
            const tx = db.transaction("keys", "readwrite");
            tx.objectStore("keys").put(encPair, "primary_ecdh_p256");
            tx.oncomplete = () => resolve(true);
            tx.onerror = () => resolve(false);
          });
        } catch { /* ignore storage quota errors */ }
      }
    }

    const rawPub = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
    const pubKeyToken = `p256_${bytesToBase64UrlClient(rawPub)}`;
    const did = `did:p256:${(await sha256HexClient(pubKeyToken)).slice(0, 24)}`;

    const rawEncPub = new Uint8Array(await crypto.subtle.exportKey("raw", encPair.publicKey));
    const encPubKeyToken = `ep256_${bytesToBase64UrlClient(rawEncPub)}`;
    const encKeyId = (await sha256HexClient(encPubKeyToken)).slice(0, 16);

    const identity = {
      did,
      pubKeyToken,
      privateKey: pair.privateKey,
      publicKey: pair.publicKey,
      encPubKeyToken,
      encKeyId,
      encPrivateKey: encPair.privateKey,
      encPublicKey: encPair.publicKey,
    };
    cachedIdentity = identity;
    return identity;
  })().catch(() => null);
  return cryptoIdentityPromise;
}

export function coercePayloadForClientSigning(intentDef, rawPayload) {
  if (!intentDef || !Array.isArray(intentDef.fields)) return null;
  const normalized = {};
  for (const field of intentDef.fields) {
    const rawValue = rawPayload?.[field.name];
    const isEmpty =
      rawValue === undefined ||
      rawValue === null ||
      (typeof rawValue === "string" && rawValue.trim() === "");
    if (isEmpty) {
      if (field.required) return null;
      if (field.defaultValue !== undefined) normalized[field.name] = field.defaultValue;
      continue;
    }
    switch (field.type) {
      case "string":
      case "text":
      case "ref":
      case "email":
      case "date":
      case "enum":
        normalized[field.name] = String(rawValue).trim();
        break;
      case "boolean":
        if (typeof rawValue === "boolean") normalized[field.name] = rawValue;
        else if (rawValue === "true") normalized[field.name] = true;
        else if (rawValue === "false") normalized[field.name] = false;
        else return null;
        break;
      case "number":
      case "currency":
      case "integer": {
        const num = typeof rawValue === "number" ? rawValue : Number(rawValue);
        if (!Number.isFinite(num)) return null;
        normalized[field.name] = num;
        break;
      }
      default:
        normalized[field.name] = rawValue;
    }
  }
  return normalized;
}

export async function signClientMaterial(privateKey, material) {
  const bytes = new TextEncoder().encode(material);
  const sigBuf = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, privateKey, bytes);
  return bytesToBase64UrlClient(new Uint8Array(sigBuf));
}

export async function importClientEncPubKey(token) {
  const rawBytes = base64UrlToBytesClient(String(token).trim().slice("ep256_".length));
  return crypto.subtle.importKey("raw", rawBytes, { name: "ECDH", namedCurve: "P-256" }, true, []);
}

export async function deriveClientWrapKey(privKey, peerPubKey, saltIv, kid) {
  const sharedBits = await crypto.subtle.deriveBits({ name: "ECDH", public: peerPubKey }, privKey, 256);
  const hkdfBase = await crypto.subtle.importKey("raw", sharedBits, "HKDF", false, ["deriveKey"]);
  const info = new TextEncoder().encode(`sovereign-cell-enc-v1:${kid}`);
  return crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: saltIv, info },
    hkdfBase,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

export async function sealEnvelopeBox(plaintext, recipientEncKeys) {
  const keys = Array.from(
    new Set(
      (recipientEncKeys || [])
        .map((k) => String(k || "").trim())
        .filter((k) => k.startsWith("ep256_") && k.length > 80),
    ),
  );
  if (keys.length === 0) {
    throw new Error("Bind an E2EE encryption key first before sealing.");
  }

  const ephPair = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, false, ["deriveBits"]);
  const ephRaw = new Uint8Array(await crypto.subtle.exportKey("raw", ephPair.publicKey));
  const ephToken = `ep256_${bytesToBase64UrlClient(ephRaw)}`;
  const cekBytes = crypto.getRandomValues(new Uint8Array(32));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const aad = new TextEncoder().encode(ephToken);
  const cekKey = await crypto.subtle.importKey("raw", cekBytes, { name: "AES-GCM" }, false, ["encrypt"]);
  const ctBuf = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: aad },
    cekKey,
    new TextEncoder().encode(String(plaintext)),
  );

  const rcpts = [];
  for (const rk of keys) {
    const kid = (await sha256HexClient(rk)).slice(0, 16);
    const peerPub = await importClientEncPubKey(rk);
    const wrapKey = await deriveClientWrapKey(ephPair.privateKey, peerPub, iv, kid);
    const wiv = crypto.getRandomValues(new Uint8Array(12));
    const wBuf = await crypto.subtle.encrypt({ name: "AES-GCM", iv: wiv }, wrapKey, cekBytes);
    rcpts.push({
      kid,
      wiv: bytesToBase64UrlClient(wiv),
      wcek: bytesToBase64UrlClient(new Uint8Array(wBuf)),
    });
  }

  const box = {
    eph: ephToken,
    iv: bytesToBase64UrlClient(iv),
    ct: bytesToBase64UrlClient(new Uint8Array(ctBuf)),
    rcpts,
  };
  return `enc:v1:${bytesToBase64UrlClient(new TextEncoder().encode(JSON.stringify(box)))}`;
}

export async function unsealEnvelopeBox(sealedToken, identity) {
  if (!identity?.encPrivateKey || !identity?.encKeyId) return null;
  const rawBytes = base64UrlToBytesClient(sealedToken.slice("enc:v1:".length));
  const box = JSON.parse(new TextDecoder().decode(rawBytes));
  const entry = (box?.rcpts || []).find((r) => r.kid === identity.encKeyId);
  if (!entry) return null;
  const iv = base64UrlToBytesClient(box.iv);
  const ephPub = await importClientEncPubKey(box.eph);
  const wrapKey = await deriveClientWrapKey(identity.encPrivateKey, ephPub, iv, identity.encKeyId);
  const cekBuf = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: base64UrlToBytesClient(entry.wiv) },
    wrapKey,
    base64UrlToBytesClient(entry.wcek),
  );
  const cekKey = await crypto.subtle.importKey("raw", cekBuf, { name: "AES-GCM" }, false, ["decrypt"]);
  const ptBuf = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv, additionalData: new TextEncoder().encode(box.eph) },
    cekKey,
    base64UrlToBytesClient(box.ct),
  );
  return new TextDecoder().decode(ptBuf);
}

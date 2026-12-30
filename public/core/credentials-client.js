// Layer 7 Core Browser Module: Workspace Credential, Policy & Access Log REST Client
// Zero dependency on global app shell state.

export async function createCredentialRequest({ cellId, alias, spec = {}, cellFetch }) {
  const res = await cellFetch(`/api/cells/${encodeURIComponent(cellId)}/tokens`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      label: spec.label || "@invited-peer",
      scopes: Array.isArray(spec.scopes) && spec.scopes.length ? spec.scopes : ["write"],
      ...(Array.isArray(spec.allowedIntents) && spec.allowedIntents.length ? { allowedIntents: spec.allowedIntents } : {}),
      ...(spec.preset ? { preset: spec.preset } : {}),
      ...(spec.policy ? { policy: spec.policy } : {}),
      actor: { alias },
    }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.ok) {
    throw new Error(json.error || "Could not create credential.");
  }
  return json;
}

export async function updateCredentialPolicyRequest({ cellId, tokenId, patch = {}, cellFetch }) {
  const res = await cellFetch(
    `/api/cells/${encodeURIComponent(cellId)}/tokens/${encodeURIComponent(tokenId)}/policy`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    },
  );
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.ok) {
    throw new Error(json.error || "Could not update credential policy.");
  }
  return json;
}

export async function revokeCredentialRequest({ cellId, tokenId, cellFetch }) {
  const res = await cellFetch(
    `/api/cells/${encodeURIComponent(cellId)}/tokens/${encodeURIComponent(tokenId)}`,
    { method: "DELETE" },
  );
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.ok) {
    throw new Error(json.error || "Could not revoke credential.");
  }
  return json;
}

export async function fetchAccessLogRequest({ cellId, limit = 200, cellFetch }) {
  const res = await cellFetch(
    `/api/cells/${encodeURIComponent(cellId)}/access-log?limit=${encodeURIComponent(String(limit))}`,
  );
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.ok) {
    throw new Error(json.error || "Could not load access log.");
  }
  return json;
}

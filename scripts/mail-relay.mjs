#!/usr/bin/env node
/**
 * Runtime-Agnostic Sovereign Cell Mail Relay (`scripts/mail-relay.mjs`)
 * Zero cloud/vendor lock-in: connects to ANY Sovereign Cell HTTP server, drains queued
 * `mail.dispatch` facts, delivers via sandbox, HMAC-signed webhook (private SMTP/Postfix/Stalwart
 * bridge), JMAP, or standard HTTP API, and records `mail.recordDelivery` idempotently.
 *
 * Usage:
 *   node scripts/mail-relay.mjs --url http://localhost:8787 --cell demo --once
 *   node scripts/mail-relay.mjs --url https://your-cell.example --cell my-space --poll 5000
 */

import { createHmac } from "node:crypto";

const args = process.argv.slice(2);
function getFlag(name, fallback = "") {
  const idx = args.indexOf(name);
  return idx !== -1 && idx + 1 < args.length ? args[idx + 1] : fallback;
}
const ONCE = args.includes("--once");
const BASE_URL = (process.env.CELL_BASE_URL || getFlag("--url", "http://127.0.0.1:8787")).replace(/\/+$/, "");
const CELL_ID = (process.env.CELL_ID || getFlag("--cell", "demo")).trim().toLowerCase();
const CELL_TOKEN = process.env.CELL_TOKEN || getFlag("--token", "");
const POLL_MS = Math.max(1000, Number(getFlag("--poll", "5000")) || 5000);

async function cellFetch(path, options = {}) {
  const headers = {
    "Content-Type": "application/json",
    ...(CELL_TOKEN ? { Authorization: `Bearer ${CELL_TOKEN}` } : {}),
    ...(options.headers || {}),
  };
  const res = await fetch(`${BASE_URL}${path}`, { ...options, headers });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch { /* ignore */ }
  return { ok: res.ok, status: res.status, json, text };
}

async function deliverViaTransport(dispatch, provider) {
  const kind = String(provider?.data?.providerKind || "sandbox");
  const endpointUrl = String(provider?.data?.endpointUrl || "").trim();
  const secretRef = String(provider?.data?.secretRef || "").trim();
  const secretVal = secretRef ? String(process.env[secretRef] || "") : "";

  if (kind === "sandbox" || !endpointUrl) {
    return {
      status: "sent",
      threadMessageId: `<sandbox-${dispatch.id}@${CELL_ID}.local>`,
    };
  }

  const payload = {
    dispatchId: dispatch.id,
    cellId: CELL_ID,
    roomKey: dispatch.data?.roomKey,
    targetEntityId: dispatch.data?.targetEntityId,
    targetRecordId: dispatch.data?.targetRecordId,
    from: dispatch.data?.fromAddress,
    to: dispatch.data?.toAddress,
    subject: dispatch.data?.subject,
    text: dispatch.data?.body,
    inReplyTo: dispatch.data?.inReplyTo || undefined,
  };
  const bodyStr = JSON.stringify(payload);
  const headers = { "Content-Type": "application/json" };
  if (kind === "webhook" || kind === "smtp-relay") {
    if (secretVal) {
      const sig = createHmac("sha256", secretVal).update(bodyStr).digest("hex");
      headers["X-Sovereign-Mail-Signature"] = `sha256=${sig}`;
    }
  } else if (secretVal) {
    headers["Authorization"] = `Bearer ${secretVal}`;
  }

  const res = await fetch(endpointUrl, { method: "POST", headers, body: bodyStr });
  const respText = await res.text();
  if (!res.ok) {
    return { status: "failed", errorNote: `Transport HTTP ${res.status}: ${respText.slice(0, 160)}` };
  }
  let parsed = null;
  try { parsed = JSON.parse(respText); } catch { /* ignore */ }
  return {
    status: "sent",
    threadMessageId: String(parsed?.id || parsed?.messageId || `<relay-${dispatch.id}@${CELL_ID}>`),
  };
}

async function drainOnce() {
  const stateRes = await cellFetch(`/api/cells/${encodeURIComponent(CELL_ID)}/state`);
  if (!stateRes.ok) {
    throw new Error(`State fetch failed (${stateRes.status}): ${stateRes.json?.error || stateRes.text}`);
  }
  const entities = stateRes.json?.projection?.entities || {};
  const providers = entities["mail.provider"] || {};
  const dispatches = Object.values(entities["mail.dispatch"] || {}).filter(
    (d) => d?.data?.archived !== true && d?.data?.direction === "outbound" && d?.data?.status === "queued",
  );

  for (const d of dispatches) {
    const prov = providers[String(d.data?.providerRef || "")] || null;
    const outcome = await deliverViaTransport(d, prov);
    const idemKey = `mail-delivery:${d.id}:${outcome.status}`;
    const commit = await cellFetch(`/api/cells/${encodeURIComponent(CELL_ID)}/intents`, {
      method: "POST",
      headers: { "Idempotency-Key": idemKey },
      body: JSON.stringify({
        intentId: "mail.recordDelivery",
        effectiveDate: new Date().toISOString().slice(0, 10),
        idempotencyKey: idemKey,
        actor: { id: "relay:mail", alias: "@mail-relay" },
        payload: {
          dispatchId: d.id,
          status: outcome.status,
          ...(outcome.threadMessageId ? { threadMessageId: outcome.threadMessageId } : {}),
          ...(outcome.errorNote ? { errorNote: outcome.errorNote } : {}),
        },
      }),
    });
    if (!commit.ok) {
      console.error(`[mail-relay] Failed recording delivery for ${d.id}: ${commit.status} ${commit.text}`);
    } else {
      console.log(`[mail-relay] ${d.id} -> ${outcome.status} (${d.data?.toAddress})`);
    }
  }
  return dispatches.length;
}

async function main() {
  do {
    try {
      const n = await drainOnce();
      if (ONCE) console.log(`[mail-relay] Processed ${n} queued item email(s) on @${CELL_ID}.`);
    } catch (err) {
      console.error(`[mail-relay] ${err instanceof Error ? err.message : String(err)}`);
      if (ONCE) process.exit(1);
    }
    if (!ONCE) await new Promise((r) => setTimeout(r, POLL_MS));
  } while (!ONCE);
}

main();

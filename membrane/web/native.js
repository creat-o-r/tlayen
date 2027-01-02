/**
 * Adapter: one Tlayen cell, seen through one credential.
 *
 * Written against the observable HTTP surface, importing nothing from the native code, so the
 * rest of the membrane never learns what kind of system a source is. Another substrate needs
 * only another module that returns the same `look()` / `rehearse()` / `act()` shapes.
 */

const enc = new TextEncoder();

export function canonical(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  return `{${Object.keys(value)
    .filter((k) => value[k] !== undefined)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`)
    .join(",")}}`;
}

export async function sha256(text) {
  const d = await crypto.subtle.digest("SHA-256", enc.encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const b64u = (bytes) => {
  let s = "";
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

async function sign(privateKey, material) {
  return b64u(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, privateKey, enc.encode(material)));
}

/** @returns a signing identity. `extractable: false` keeps the private half inside the browser. */
export async function makeKey(extractable = false) {
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, extractable, ["sign", "verify"]);
  return describeKey(pair.privateKey, pair.publicKey);
}

async function describeKey(privateKey, publicKey) {
  const pub = `p256_${b64u(await crypto.subtle.exportKey("raw", publicKey))}`;
  return { privateKey, pub, did: `did:p256:${(await sha256(pub)).slice(0, 24)}` };
}

export async function keyToJwk(key) {
  return crypto.subtle.exportKey("jwk", key.privateKey);
}

export async function keyFromJwk(jwk) {
  const alg = { name: "ECDSA", namedCurve: "P-256" };
  const { d: _d, key_ops: _o, ...pubJwk } = jwk;
  return describeKey(
    await crypto.subtle.importKey("jwk", jwk, alg, true, ["sign"]),
    await crypto.subtle.importKey("jwk", { ...pubJwk, key_ops: ["verify"] }, alg, true, ["verify"]),
  );
}

const GRANT = "scgrant_";

/** A steward gives somebody a narrowed view of, and narrowed authority over, one cell. */
export async function mintGrant(steward, { cell, from, to, toKey, scopes, intents, lens, expires, id }) {
  const claims = {
    v: 1,
    jti: id ?? `grt_${crypto.randomUUID().slice(0, 12)}`,
    cellId: cell,
    iss: steward.did,
    issPubKey: steward.pub,
    issAlias: from,
    sub: to,
    ...(toKey ? { subPubKey: toKey } : {}),
    scopes,
    ...(intents ? { allowedIntents: intents } : {}),
    ...(lens ? { lens } : {}),
    iat: new Date().toISOString(),
    ...(expires ? { exp: expires } : {}),
  };
  const sig = await sign(steward.privateKey, `sovereign-cell-grant/v1\n${canonical(claims)}`);
  return `${GRANT}${b64u(enc.encode(JSON.stringify(claims)))}.${sig}`;
}

/** The holder of a grant passes on a part of it. They can only ever pass on less. */
export async function passOn(grant, holder, { to, toKey, scopes, intents, lens, expires, id }) {
  const prev = grant.slice(grant.lastIndexOf(".") + 1);
  const hop = {
    jti: id ?? `grt_${crypto.randomUUID().slice(0, 12)}`,
    ...(to ? { sub: to } : {}),
    ...(toKey ? { subPubKey: toKey } : {}),
    ...(scopes ? { scopes } : {}),
    ...(intents ? { allowedIntents: intents } : {}),
    ...(lens ? { lens } : {}),
    iat: new Date().toISOString(),
    ...(expires ? { exp: expires } : {}),
  };
  const sig = await sign(holder.privateKey, `sovereign-cell-grant-hop/v1\n${prev}\n${canonical(hop)}`);
  return `${grant}~${b64u(enc.encode(JSON.stringify(hop)))}.${sig}`;
}

/** Who a grant says its bearer is. Read from the token, so it is a label and not proof. */
export function readGrant(token) {
  if (!token?.startsWith(GRANT)) return null;
  try {
    const parts = token.slice(GRANT.length).split("~").map((seg) => {
      const raw = atob(seg.slice(0, seg.lastIndexOf(".")).replace(/-/g, "+").replace(/_/g, "/"));
      return JSON.parse(new TextDecoder().decode(Uint8Array.from(raw, (c) => c.charCodeAt(0))));
    });
    const last = parts.filter((p) => p.sub).pop();
    return { alias: last?.sub, from: parts[0].issAlias, passedOnBy: parts.length > 1 ? parts.at(-2).sub : null, hops: parts.length - 1 };
  } catch {
    return null;
  }
}

/** Why a source could not be read. `kind` decides what the membrane may still show. */
export class Unavailable extends Error {
  constructor(kind, message) {
    super(message);
    this.kind = kind; // "unreachable" | "withdrawn"
  }
}

const FORMAT = { currency: "money", badge: "choice", date: "date", number: "number" };
const TYPE = { currency: "money", integer: "number", number: "number", enum: "choice", date: "date", boolean: "yes-no", ref: "link" };

export class NativeSource {
  /**
   * @param {{name?: string, url: string, cell: string, token?: string, alias?: string}} at
   * @param {{key?: object, fetch?: typeof fetch}} [as]
   */
  constructor(at, as = {}) {
    this.url = (at.url ?? "").replace(/\/+$/, "");
    this.cell = at.cell;
    this.id = at.id ?? at.cell;
    this.name = at.name ?? at.cell;
    this.token = at.token ?? "";
    this.grant = readGrant(this.token);
    this.alias = this.grant?.alias ?? at.alias ?? "@guest";
    this.key = as.key ?? null;
    this.fetch = as.fetch ?? ((...a) => fetch(...a));
    this.frozen = at.snapshot ?? null;
    this.readOnly = at.readOnly === true;
  }

  async call(path, body, headers = {}) {
    let res;
    try {
      res = await this.fetch(`${this.url}/api/cells/${encodeURIComponent(this.cell)}/${path}`, {
        method: body === undefined ? "GET" : "POST",
        headers: {
          ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}),
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
          ...headers,
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      });
    } catch {
      throw new Unavailable("unreachable", `${this.name} did not answer.`);
    }
    const json = await res.json().catch(() => ({}));
    if (res.status === 401) throw new Unavailable("withdrawn", json.error ?? "Access refused.");
    return { status: res.status, json };
  }

  /** Cheap check for "has anything happened", including things this credential may not see. */
  async pulse() {
    if (this.frozen) return this.frozen.count ?? -1;
    const { json } = await this.call("events?limit=1");
    return json.totalCount ?? -1;
  }

  async look() {
    if (this.frozen) return structuredClone(this.frozen);
    const { status, json } = await this.call("state");
    if (status !== 200) throw new Unavailable(status === 403 ? "withdrawn" : "unreachable", json.error ?? `HTTP ${status}`);
    return this.shape(json.schema, json.projection, {
      head: json.chain?.headHash ?? "",
      seq: json.projection.lastSeq,
      count: json.chain?.checked ?? json.projection.eventCount,
      whole: !json.activeLens,
    });
  }

  shape(schema, projection, at) {
    const kinds = {};
    for (const [id, def] of Object.entries(schema.entities)) {
      const fields = Object.fromEntries(
        (def.allFields ?? def.fields).map((f) => [f.name, {
          label: f.label,
          type: TYPE[f.type] ?? "text",
          ...(f.options ? { options: f.options } : {}),
          ...(f.refEntity ? { to: f.refEntity } : {}),
        }]),
      );
      kinds[id] = {
        label: def.label,
        plural: def.pluralLabel,
        about: def.description,
        nature: "recorded",
        title: def.titleField,
        fields,
        rows: Object.values(projection.entities[id] ?? {})
          .filter((r) => r.data.archived !== true)
          .map((r) => ({ id: r.id, source: this.id, at: r.updatedAt, by: r.createdBy, values: { id: r.id, ...r.data } })),
      };
    }
    for (const [id, def] of Object.entries(schema.registers)) {
      const fields = Object.fromEntries(def.columns.map((c) => [c.key, { label: c.label, type: FORMAT[c.format] ?? "text" }]));
      const rows = (projection.registers[id] ?? []).map((r) => ({
        id: r.groupKey,
        source: this.id,
        values: { id: r.groupKey, ...r.values },
      }));
      // Registers carry link columns their definition omits; without them nothing can be joined.
      for (const k of new Set(rows.flatMap((r) => Object.keys(r.values)))) {
        if (k !== "id") fields[k] ??= { label: k, type: k.endsWith("Id") ? "link" : "text", undeclared: true };
      }
      kinds[id] = { label: def.label, plural: def.label, about: def.description, nature: "worked out", fields, rows };
      const history = (projection.registerHistory[id] ?? []).map((h) => ({
        id: h.eventId,
        source: this.id,
        at: h.effectiveDate,
        values: { id: h.eventId, when: h.effectiveDate, order: h.seq, key: h.groupKey, ...h.data },
      }));
      if (history.length) {
        kinds[`${id}/history`] = {
          label: `${def.label}, each change`,
          plural: `${def.label}, each change`,
          about: `Every entry behind "${def.label}", in the order it took effect.`,
          nature: "recorded",
          fields: {
            when: { label: "When", type: "date" },
            order: { label: "Order", type: "number" },
            key: { label: "Belongs to", type: "link" },
            ...Object.fromEntries([...new Set(history.flatMap((h) => Object.keys(h.values)))]
              .filter((k) => !["id", "when", "order", "key"].includes(k))
              .map((k) => [k, { label: k, type: typeof history[0].values[k] === "number" ? "number" : "text" }])),
          },
          rows: history,
        };
      }
    }
    const actions = Object.fromEntries(
      Object.values(schema.intents)
        .filter((i) => i.appId !== "kernel")
        .map((i) => [i.id, {
          label: i.label,
          about: i.description,
          on: i.targetEntityId ?? null,
          fields: Object.fromEntries(i.fields.map((f) => [f.name, {
            label: f.label,
            type: TYPE[f.type] ?? "text",
            required: Boolean(f.required),
            ...(f.options ? { options: f.options } : {}),
            ...(f.refEntity ? { to: f.refEntity } : {}),
            ...(f.defaultValue !== undefined ? { usual: f.defaultValue } : {}),
            ...(f.min !== undefined ? { min: f.min } : {}),
            ...(f.max !== undefined ? { max: f.max } : {}),
            ...(f.hint ? { hint: f.hint } : {}),
          }])),
        }]),
    );
    return { source: this.id, name: this.name, cell: this.cell, takenAt: new Date().toISOString(), ...at, kinds, actions };
  }

  /** Ask the authority what would happen, by its own rules, without anything happening. */
  async rehearse(action, values) {
    if (this.frozen) return { ok: false, why: "This is a published snapshot. Nothing can be written from it." };
    if (this.readOnly) return { ok: false, why: "This reading is of a live cell this page is not allowed to change." };
    const { json } = await this.call("dry-run", { intentId: action, payload: values, actor: { id: this.key?.did, alias: this.alias } });
    if (!json.ok) return { ok: false, why: json.error ?? "The source refused.", issues: json.issues ?? {} };
    return { ok: true, projection: json.projection };
  }

  /**
   * @param {{action: string, values: object, head: string, once: string, through?: string, agent?: string}} deed
   * `head` makes the source refuse if anything at all happened since we last looked.
   */
  async act(deed) {
    if (this.frozen) return { ok: false, refused: true, why: "This is a published snapshot. Nothing can be written from it." };
    if (this.readOnly) return { ok: false, refused: true, why: "This reading is of a live cell this page is not allowed to change." };
    const effectiveDate = deed.values.effectiveDate ?? new Date().toISOString().slice(0, 10);
    const signed = this.key
      ? {
          actorPubKey: this.key.pub,
          actorSig: await sign(this.key.privateKey, `sovereign-cell-intent/v1\n${canonical({
            cellId: this.cell,
            intentId: deed.action,
            effectiveDate,
            actorId: this.key.did,
            actorAlias: this.alias,
            payload: deed.values,
          })}`),
        }
      : {};
    const { status, json } = await this.call("intents", {
      intentId: deed.action,
      payload: deed.values,
      effectiveDate,
      actor: { id: this.key?.did ?? "unsigned", alias: this.alias },
      ...signed,
      idempotencyKey: deed.once,
      ...(deed.head ? { expectedHeadHash: deed.head } : {}),
      causality: {
        ...(deed.through ? { correlationId: deed.through } : {}),
        ...(deed.agent ? { agentId: deed.agent } : {}),
      },
    });
    if (status === 409) return { ok: false, moved: true, why: json.error };
    if (!json.ok) return { ok: false, refused: true, why: json.error ?? `HTTP ${status}`, issues: json.issues ?? {} };
    return { ok: true, already: Boolean(json.deduplicated), event: json.event };
  }

  /** The whole log, if this credential may have it. Restricted credentials may not. */
  async log() {
    const { status, json } = await this.call("export");
    return status === 200 ? json : null;
  }
}

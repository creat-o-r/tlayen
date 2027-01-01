/**
 * What an experience may ask and offer, and whether it makes sense against what is connected.
 * Pure: no network, no DOM, no clock except `today()`.
 *
 * A claim is a question about some kind of thing. Answering never guesses: a value is known,
 * not recorded, or withheld, and an answer says what it could not take into account.
 */
import { canonical, sha256 } from "./native.js";

export const CONVENTION = "membrane/1";
export const LIMITS = { bytes: 200_000, claims: 24, offers: 24, rows: 500 };

export const today = (shift = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + shift);
  return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
};

export const identify = (doc) => canonical(doc) && sha256(canonical(doc));

const OPS = {
  is: "is",
  not: "is not",
  under: "is under",
  atMost: "is at most",
  over: "is over",
  atLeast: "is at least",
  has: "contains",
};

const isObject = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
const show = (v) => (v === true ? "yes" : v === false ? "no" : String(v));

// ---------------------------------------------------------------- reading one value

/** @returns {{v: any, state: "known" | "absent" | "withheld", field?: object}} */
export function read(snapshot, kindId, row, path) {
  if (path === "source") return { v: snapshot.name, state: "known", field: { label: "Where", type: "text" } };
  const [name, ...rest] = path.split(".");
  const kind = snapshot.kinds[kindId];
  const field = kind?.fields[name] ?? (name === "id" ? { label: "Id", type: "text" } : undefined);
  const v = row.values[name];
  if (v === undefined || v === null || v === "") {
    const hidden = !snapshot.whole && name !== "id" && kind && !(name in kind.fields);
    return { v: null, state: hidden || kind?.withholds?.(name) ? "withheld" : "absent", field };
  }
  if (rest.length === 0) return { v, state: "known", field };
  const target = snapshot.byId?.get(v);
  if (!target) return { v: null, state: snapshot.whole ? "absent" : "withheld", field };
  return read(snapshot, target.kind, target.row, rest.join("."));
}

/** What a path means, without needing a row. `null` when no such field can be found. */
export function describe(snapshot, kindId, path) {
  if (path === "source") return { label: "Where", type: "text" };
  const [name, ...rest] = path.split(".");
  const field = snapshot.kinds[kindId]?.fields[name] ?? (name === "id" ? { label: "Id", type: "text" } : null);
  if (!field || rest.length === 0) return field;
  return field.to && snapshot.kinds[field.to] ? describe(snapshot, field.to, rest.join(".")) : null;
}

const resolve = (value, knobs) => {
  if (!isObject(value)) return value;
  if ("knob" in value) return knobs[value.knob];
  if ("today" in value) return today(Number(resolve(value.today, knobs)) || 0);
  return undefined;
};

/** @returns true, false, or null when it cannot be judged */
function holds(snapshot, kindId, row, [path, op, raw], knobs) {
  const wanted = isObject(raw) && "field" in raw ? read(snapshot, kindId, row, raw.field) : { v: resolve(raw, knobs), state: "known" };
  if (wanted.v === "" || wanted.v === undefined) return true; // a knob left blank asks for nothing
  const got = read(snapshot, kindId, row, path);
  if (got.state === "withheld" || wanted.state === "withheld") return null;
  if (op === "is") return got.v === wanted.v;
  if (op === "not") return got.v !== wanted.v;
  if (got.v === null || wanted.v === null) return false;
  if (op === "has") return String(got.v).toLowerCase().includes(String(wanted.v).toLowerCase());
  if (typeof got.v !== typeof wanted.v) return null;
  if (op === "under") return got.v < wanted.v;
  if (op === "atMost") return got.v <= wanted.v;
  if (op === "over") return got.v > wanted.v;
  return got.v >= wanted.v;
}

function judge(snapshot, kindId, row, where, knobs) {
  let unsure = false;
  for (const condition of where ?? []) {
    const h = holds(snapshot, kindId, row, condition, knobs);
    if (h === false) return false;
    if (h === null) unsure = true;
  }
  return unsure ? null : true;
}

// ---------------------------------------------------------------- answering a claim

const tidy = (n) => Math.round(n * 1e6) / 1e6;
const order = (a, b) => (a === b ? 0 : a === null ? 1 : b === null ? -1 : a < b ? -1 : 1);

/**
 * @param claim the question
 * @param {{id: string, name: string, snapshot: object | null, state: string, why?: string}[]} places
 */
export function answer(claim, places, knobs = {}) {
  const out = {
    say: claim.say, of: claim.of, fields: {}, rows: [], unjudged: 0, uncounted: 0,
    missing: [], lacking: [], narrowed: [], from: [], mixed: {},
  };
  const found = [];
  for (const place of places) {
    const s = place.snapshot;
    if (!s) {
      out.missing.push({ id: place.id, name: place.name, why: place.why ?? "not read yet" });
      continue;
    }
    if (!s.kinds[claim.of]) {
      (s.whole ? out.lacking : out.missing).push({ id: place.id, name: place.name, why: "does not show you this, or has none" });
      continue;
    }
    if (!s.whole) out.narrowed.push(place.name);
    out.from.push({ id: place.id, name: place.name, head: s.head, seq: s.seq, takenAt: s.takenAt, state: place.state });
    for (const row of s.kinds[claim.of].rows) {
      const verdict = judge(s, claim.of, row, claim.where, knobs);
      if (verdict === null) out.unjudged++;
      if (verdict) found.push({ s, row });
    }
  }
  const snapshots = [...new Set(places.map((p) => p.snapshot).filter((s) => s?.kinds[claim.of]))];
  const meta = (path) => {
    for (const s of snapshots) {
      const f = describe(s, claim.of, path);
      if (f) return f;
    }
    return { label: path, type: "text" };
  };
  const member = ({ s, row }) => ({ source: s.source, id: row.id });

  const total = (list) => {
    let sum = 0;
    let skipped = 0;
    for (const { s, row } of list) {
      const got = read(s, claim.of, row, claim.work.add);
      if (typeof got.v !== "number") {
        skipped++;
        continue;
      }
      const away = claim.work.takeAwayWhen ? judge(s, claim.of, row, claim.work.takeAwayWhen, knobs) : false;
      if (away === null) skipped++;
      else sum += away ? -got.v : got.v;
    }
    return { sum: tidy(sum), skipped, mixed: unlike(list, claim) };
  };

  if (claim.work && !claim.per) {
    const t = claim.work.add ? total(found) : { sum: found.length, skipped: 0, mixed: {} };
    out.value = found.length === 0 && out.from.length === 0 ? null : t.sum;
    out.uncounted = t.skipped;
    out.mixed = t.mixed;
    out.members = found.map(member);
    out.fields.value = claim.work.add ? meta(claim.work.add) : { label: "How many", type: "number" };
  } else if (claim.per) {
    const groups = new Map();
    for (const f of found) {
      const values = claim.per.map((p) => read(f.s, claim.of, f.row, p).v);
      const key = values.map(show).join(" · ");
      if (!groups.has(key)) groups.set(key, { key, values, list: [] });
      groups.get(key).list.push(f);
    }
    for (const g of groups.values()) {
      const t = claim.work?.add ? total(g.list) : { sum: null, skipped: 0, mixed: {} };
      const values = { ...Object.fromEntries(claim.per.map((p, i) => [p, g.values[i]])), rows: g.list.length };
      if (claim.work?.add) values.total = t.sum;
      const sources = [...new Set(g.list.map((f) => f.s.source))];
      out.uncounted += t.skipped;
      out.rows.push({ key: g.key, source: sources.length === 1 ? sources[0] : null, values, unknown: {}, members: g.list.map(member), mixed: t.mixed, skipped: t.skipped });
    }
    for (const p of claim.per) out.fields[p] = meta(p);
    out.fields.rows = { label: "How many", type: "number" };
    if (claim.work?.add) out.fields.total = { ...meta(claim.work.add), label: `Total ${meta(claim.work.add).label}` };
  } else {
    for (const f of found) {
      const values = {};
      const unknown = {};
      for (const p of claim.show) {
        const got = read(f.s, claim.of, f.row, p);
        values[p] = got.v;
        if (got.state !== "known") unknown[p] = got.state === "withheld" ? "withheld from you" : "not recorded";
      }
      out.rows.push({ key: `${f.s.source}/${f.row.id}`, source: f.s.source, values, unknown, members: [member(f)], sortBy: claim.sort && read(f.s, claim.of, f.row, claim.sort[0]).v });
    }
    for (const p of claim.show) out.fields[p] = meta(p);
  }

  const [by, way] = claim.sort ?? [];
  const sign = way === "down" ? -1 : 1;
  const sortValue = (r) => ("sortBy" in r ? r.sortBy : by ? r.values[by] ?? null : null);
  out.rows.sort((a, b) => {
    const [x, y] = [sortValue(a) ?? null, sortValue(b) ?? null];
    return (x === null || y === null ? order(x, y) : sign * order(x, y)) || order(a.key, b.key);
  });
  for (const r of out.rows) delete r.sortBy;
  out.total = out.rows.length;
  const limit = Math.min(Number(resolve(claim.take, knobs)) || LIMITS.rows, LIMITS.rows);
  out.rows = out.rows.slice(0, limit);
  out.cut = out.total - out.rows.length;
  out.complete = out.missing.length === 0 && out.unjudged === 0 && out.uncounted === 0;
  out.reading = inWords(claim, snapshots, knobs);
  return out;
}

/** Adding boxes to kilograms is arithmetic, not sense. Names every choice the added rows disagree on. */
function unlike(list, claim) {
  const used = new Set([...(claim.per ?? []), ...(claim.where ?? []).map((c) => c[0]), ...(claim.work.takeAwayWhen ?? []).map((c) => c[0])]);
  const seen = new Map();
  for (const { s, row } of list) {
    const kind = s.kinds[claim.of];
    const look = (kindId, r, prefix) => {
      for (const [name, f] of Object.entries(s.kinds[kindId].fields)) {
        if (f.type !== "choice" || used.has(prefix + name)) continue;
        const v = r.values[name];
        if (v === undefined || v === null || v === "") continue;
        if (!seen.has(prefix + name)) seen.set(prefix + name, { label: f.label, values: new Set() });
        seen.get(prefix + name).values.add(show(v));
      }
    };
    if (kind.nature === "recorded") look(claim.of, row, "");
    for (const [name, f] of Object.entries(kind.fields)) {
      const linked = f.to && s.byId.get(row.values[name]);
      if (linked) look(linked.kind, linked.row, `${name}.`);
    }
  }
  return Object.fromEntries([...seen.values()].filter((x) => x.values.size > 1).map((x) => [x.label, [...x.values].sort()]));
}

/** The membrane's own account of a derivation, to set beside whatever the author called it. */
export function inWords(claim, snapshots, knobs = {}) {
  const s = snapshots.find((x) => x.kinds[claim.of]);
  const kind = s?.kinds[claim.of];
  const label = (p) => (s && describe(s, claim.of, p)?.label) || p;
  const val = (v) => {
    if (isObject(v) && "field" in v) return label(v.field);
    const r = resolve(v, knobs);
    return r === undefined || r === "" ? "anything" : show(r);
  };
  const conditions = (list) => list.map(([p, op, v]) => `${label(p)} ${OPS[op]} ${val(v)}`).join(" and ");
  const parts = [`Looks at ${kind ? `"${kind.plural ?? kind.label}"` : claim.of}`];
  if (claim.where?.length) parts.push(`keeps only those where ${conditions(claim.where)}`);
  if (claim.work?.add) {
    parts.push(`adds up ${label(claim.work.add)}${claim.work.takeAwayWhen ? `, taking away where ${conditions(claim.work.takeAwayWhen)}` : ""}`);
  } else if (claim.work) parts.push("counts them");
  if (claim.per) parts.push(`separately for each ${claim.per.map(label).join(" and ")}`);
  if (claim.sort) parts.push(`puts the ${claim.sort[1] === "down" ? "highest" : "lowest"} ${label(claim.sort[0])} first`);
  if (claim.take) parts.push(`stops after ${val(claim.take)}`);
  return `${parts.join(", ")}.`;
}

// ---------------------------------------------------------------- may this be admitted?

const ALLOWED = {
  doc: ["convention", "title", "objective", "by", "from", "knobs", "claims", "offers", "body", "adds", "reads"],
  claim: ["say", "of", "where", "per", "work", "sort", "take", "show"],
  offer: ["say", "do", "for", "when", "set"],
  knob: ["say", "type", "start", "min", "max", "options"],
};

/**
 * @returns {{problems: string[], gaps: string[]}}
 * A problem means the document cannot be honest or cannot work, so it is not opened.
 * A gap means you, with what you have connected, will not get that part. It opens, and says so.
 */
export function check(doc, places) {
  const problems = [];
  const gaps = [];
  const bad = (m) => problems.push(m);
  if (!isObject(doc)) return { problems: ["This is not an experience document."], gaps };
  if (doc.convention !== CONVENTION) {
    return { problems: [`This follows "${show(doc.convention ?? "no convention")}". This membrane understands "${CONVENTION}" and will not guess at others.`], gaps, foreign: true };
  }
  if (canonical(doc).length > LIMITS.bytes) bad("It is too large.");
  const extra = (o, allowed, what) => {
    for (const k of Object.keys(o)) if (!allowed.includes(k)) bad(`${what} has "${k}", which means nothing in ${CONVENTION}.`);
  };
  extra(doc, ALLOWED.doc, "The document");
  if (typeof doc.title !== "string" || !doc.title.trim()) bad("It has no title.");
  if (!isObject(doc.by) || !["living", "ai", "rules"].includes(doc.by.kind) || typeof doc.by.name !== "string") {
    bad('It must say who made it: "living", "ai" or "rules", and a name.');
  }
  const claims = doc.claims ?? {};
  const offers = doc.offers ?? {};
  const knobs = doc.knobs ?? {};
  for (const [what, o, max] of [["claims", claims, LIMITS.claims], ["offers", offers, LIMITS.offers], ["knobs", knobs, 12]]) {
    if (!isObject(o)) return { problems: [...problems, `"${what}" must be a set of named entries.`], gaps };
    if (Object.keys(o).length > max) bad(`It has too many ${what}.`);
    for (const n of Object.keys(o)) if (!/^[a-zA-Z][\w-]{0,40}$/.test(n)) bad(`"${n}" cannot be used as a name.`);
  }
  for (const [n, k] of Object.entries(knobs)) {
    if (!isObject(k)) bad(`Knob "${n}" is not described.`);
    else {
      extra(k, ALLOWED.knob, `Knob "${n}"`);
      if (!["number", "text", "choice"].includes(k.type)) bad(`Knob "${n}" must be a number, text or choice.`);
    }
  }

  const snapshots = places.map((p) => p.snapshot).filter(Boolean);
  const value = (v, where) => {
    if (v === null || Array.isArray(v)) return bad(`${where} compares with something that is not a value.`);
    if (!isObject(v)) return;
    const keys = Object.keys(v);
    if (keys.length !== 1 || !["knob", "today", "field"].includes(keys[0])) bad(`${where} uses a value this convention does not have.`);
    const knob = v.knob ?? (isObject(v.today) ? v.today.knob : undefined);
    if (knob !== undefined && !(knob in knobs)) bad(`${where} uses a knob "${knob}" that is not there.`);
  };

  for (const [n, c] of Object.entries(claims)) {
    const where = `Claim "${n}"`;
    if (!isObject(c)) { bad(`${where} is not described.`); continue; }
    extra(c, ALLOWED.claim, where);
    if (typeof c.say !== "string" || !c.say.trim()) bad(`${where} does not say what it claims.`);
    if (typeof c.of !== "string") { bad(`${where} does not say what it is about.`); continue; }
    for (const list of ["where", "per", "show", "sort"]) {
      if (c[list] !== undefined && !Array.isArray(c[list])) { bad(`${where}: "${list}" must be a list.`); c[list] === undefined; }
    }
    const conditions = [...(Array.isArray(c.where) ? c.where : []), ...(Array.isArray(c.work?.takeAwayWhen) ? c.work.takeAwayWhen : [])];
    for (const cond of conditions) {
      if (!Array.isArray(cond) || cond.length !== 3 || typeof cond[0] !== "string" || !Object.hasOwn(OPS, cond[1])) {
        bad(`${where} has a condition that cannot be read: ${JSON.stringify(cond)}. Use [field, ${Object.keys(OPS).join("|")}, value].`);
      } else value(cond[2], where);
    }
    if (c.work !== undefined && !(isObject(c.work) && (c.work.count === true || typeof c.work.add === "string"))) bad(`${where}: "work" must be {"count": true} or {"add": field}.`);
    if (!c.work && !c.per && !(Array.isArray(c.show) && c.show.length)) bad(`${where} does not say which fields to show.`);
    if (c.take !== undefined) value(c.take, where);
    if (c.sort && !["up", "down"].includes(c.sort[1])) bad(`${where}: sort needs "up" or "down".`);

    const keepers = snapshots.filter((s) => s.kinds[c.of]);
    if (snapshots.length && !keepers.length) {
      (snapshots.every((s) => s.whole) ? bad : (m) => gaps.push(m))(`${where} is about "${c.of}", which nothing you have connected ${snapshots.every((s) => s.whole) ? "has" : "shows you"}.`);
      continue;
    }
    const sortFields = c.sort && !(c.per && ["total", "rows"].includes(c.sort[0])) ? [c.sort[0]] : [];
    const paths = [
      ...conditions.filter(Array.isArray).flatMap((k) => [k[0], ...(isObject(k[2]) && k[2].field ? [k[2].field] : [])]),
      ...(Array.isArray(c.per) ? c.per : []), ...(Array.isArray(c.show) ? c.show : []), ...(c.work?.add ? [c.work.add] : []), ...sortFields,
    ];
    for (const p of new Set(paths)) {
      if (typeof p !== "string") { bad(`${where} names a field that is not text.`); continue; }
      const field = keepers.map((s) => describe(s, c.of, p)).find(Boolean);
      if (field || !keepers.length) continue;
      if (keepers.every((s) => s.whole)) bad(`${where} uses "${p}", and ${c.of} has no such field. It has: ${Object.keys(keepers[0].kinds[c.of].fields).join(", ")}.`);
      else gaps.push(`${where} needs "${p}", which is not shown to you.`);
    }
    for (const cond of conditions) {
      if (!Array.isArray(cond) || isObject(cond[2])) continue;
      const f = keepers.map((s) => describe(s, c.of, cond[0])).find(Boolean);
      if (f?.options && ["is", "not"].includes(cond[1]) && !f.options.includes(cond[2])) bad(`${where}: ${f.label} is never "${cond[2]}". It can be: ${f.options.join(", ")}.`);
      if (f?.type === "number" && typeof cond[2] === "string") bad(`${where}: ${f.label} is a number, compared here with the text "${cond[2]}".`);
    }
    if (c.work?.add) {
      const f = keepers.map((s) => describe(s, c.of, c.work.add)).find(Boolean);
      if (f && !["number", "money"].includes(f.type)) bad(`${where} adds up ${f.label}, which is not a number.`);
    }
  }

  for (const [n, o] of Object.entries(offers)) {
    const where = `Offer "${n}"`;
    if (!isObject(o)) { bad(`${where} is not described.`); continue; }
    extra(o, ALLOWED.offer, where);
    if (typeof o.say !== "string" || !o.say.trim()) bad(`${where} does not say what it does.`);
    if (typeof o.do !== "string") { bad(`${where} does not name an action.`); continue; }
    if (o.for !== undefined && !claims[o.for]) bad(`${where} is for "${o.for}", which is not one of its claims.`);
    if (o.for && claims[o.for]?.per && !claims[o.for].per.includes("source")) bad(`${where} acts on rows that may belong to several places at once. Add "source" to "per".`);
    if (o.when && !o.for) bad(`${where} has a condition but no row to judge it by.`);
    const set = isObject(o.set) ? o.set : {};
    const action = snapshots.map((s) => s.actions[o.do]).find(Boolean);
    for (const [f, v] of Object.entries(set)) {
      const way = isObject(v) ? ["row", "ask", "fixed", "text", "today"].filter((k) => k in v) : [];
      if (way.length !== 1) bad(`${where}: "${f}" must be exactly one of row, ask, fixed, text or today.`);
      if ((way[0] === "row" || way[0] === "text") && !o.for) bad(`${where}: "${f}" is taken from a row, but the offer is not for any claim.`);
      if (way[0] === "row" && claims[o.for] && !rowPaths(claims[o.for]).includes(v.row)) bad(`${where}: "${f}" takes "${v.row}", which claim "${o.for}" does not show.`);
    }
    if (!action) {
      if (snapshots.length) gaps.push(`${where} needs "${o.do}", which nothing you have connected lets you do.`);
      continue;
    }
    for (const [f, v] of Object.entries(set)) {
      const field = action.fields[f];
      if (!field) bad(`${where} fills in "${f}", and "${action.label}" has no such thing. It has: ${Object.keys(action.fields).join(", ")}.`);
      else if (field.options && isObject(v) && "fixed" in v && !field.options.includes(v.fixed)) bad(`${where}: ${field.label} can only be ${field.options.join(", ")}.`);
    }
    for (const [f, field] of Object.entries(action.fields)) {
      if (field.required && field.usual === undefined && !(f in set)) bad(`${where} leaves out "${f}" (${field.label}), which "${action.label}" requires.`);
    }
  }

  const bodies = [doc.body?.html, ...(Array.isArray(doc.adds) ? doc.adds.map((a) => a?.html) : [])];
  if (doc.from) {
    if (!/^[0-9a-f]{64}$/.test(doc.from)) bad('"from" must be the fingerprint of the experience it extends.');
    if (doc.body) bad("An extension adds to an experience. It cannot replace its body.");
    if (!Array.isArray(doc.adds) || !doc.adds.length) bad("An extension must add something.");
  } else if (!isObject(doc.body) || (typeof doc.body.html === "string") === (typeof doc.body.program === "string")) {
    bad('It needs a body: either "html" or "program".');
  }
  for (const html of bodies) {
    if (html === undefined) continue;
    if (typeof html !== "string") { bad("Markup must be text."); continue; }
    const names = (attr) => [...html.matchAll(new RegExp(`data-${attr}\\s*=\\s*["']([^"']*)["']`, "g"))].map((m) => m[1]);
    if (!doc.from) {
      for (const attr of ["each", "value", "empty"]) for (const n of names(attr)) if (!claims[n]) bad(`The page points at a claim "${n}" that it does not make.`);
      for (const n of names("offer")) if (!offers[n]) bad(`The page points at an offer "${n}" that it does not make.`);
      const shown = new Set(Object.values(claims).flatMap(rowPaths));
      for (const n of names("field")) if (!shown.has(n)) bad(`The page shows a field "${n}" that none of its claims show.`);
    }
    for (const n of names("knob")) if (!doc.from && !knobs[n]) bad(`The page has a control for "${n}", which is not a knob.`);
  }
  return { problems: [...new Set(problems)], gaps: [...new Set(gaps)] };
}

export const rowPaths = (c) => (c.per ? [...c.per, "rows", ...(c.work?.add ? ["total"] : [])] : c.show ?? []);

/**
 * Adds an extension to an experience. Nothing in the original can be replaced, so whatever it
 * promised still holds: same claims, same offers, same body.
 */
export async function compose(base, extension) {
  const problems = [];
  if ((await identify(base)) !== extension.from) problems.push("This extends a different experience, or another version of this one.");
  for (const part of ["claims", "offers", "knobs"]) {
    for (const n of Object.keys(extension[part] ?? {})) {
      if (base[part]?.[n]) problems.push(`It would replace "${n}", which belongs to the original. An extension may only add.`);
    }
  }
  if (problems.length) return { problems };
  const merged = { ...base };
  for (const part of ["claims", "offers", "knobs"]) merged[part] = { ...base[part], ...extension[part] };
  merged.adds = [...(base.adds ?? []), ...extension.adds.map((a) => ({ ...a, by: extension.by }))];
  return { doc: merged, problems };
}

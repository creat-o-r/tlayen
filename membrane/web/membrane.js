/**
 * The membrane a participant holds.
 *
 * It keeps the credentials, reads each source, answers an experience's claims, and turns an
 * offer into a native intent only after the participant has seen what will happen. An
 * experience never receives a credential, and never writes a fact onto the page itself.
 */
import { answer, check, compose, identify, today } from "./claims.js";
import { NativeSource, Unavailable, canonical, keyFromJwk, sha256 } from "./native.js";

const index = (snapshot) => {
  const byId = new Map();
  for (const [kind, def] of Object.entries(snapshot.kinds)) {
    for (const row of def.rows) if (!byId.has(row.id)) byId.set(row.id, { kind, row });
  }
  snapshot.byId = byId;
  return snapshot;
};

export class Membrane {
  /** @param {{alias: string, being: "living"|"ai", sources: object[], key?: object}} who */
  constructor(who) {
    this.who = who;
    this.places = who.sources.map((at) => ({
      id: at.id,
      name: at.name,
      source: new NativeSource(at, { key: who.key ?? null }),
      snapshot: null,
      state: "unread",
      why: "",
      seen: -1,
    }));
    this.open = null;
    this.held = [];
  }

  place(id) {
    return this.places.find((p) => p.id === id);
  }

  async refresh() {
    await Promise.all(this.places.map((p) => this.read(p)));
    return this.places.map((p) => ({ id: p.id, name: p.name, state: p.state, why: p.why, head: p.snapshot?.head, seq: p.snapshot?.seq }));
  }

  async read(place) {
    try {
      place.snapshot = index(await place.source.look());
      place.state = "current";
      place.why = "";
      place.seen = place.snapshot.count;
    } catch (err) {
      if (!(err instanceof Unavailable)) throw err;
      if (err.kind === "withdrawn") {
        place.snapshot = null;
        place.state = "withdrawn";
        place.why = `${err.message} What was on screen from ${place.name} is no longer backed by access. A copy already seen cannot be taken back.`;
      } else if (place.snapshot) {
        place.state = "offline";
        place.why = `${place.name} cannot be reached. This is the last reading, taken ${place.snapshot.takenAt}, not the current state.`;
      } else {
        place.state = "unreachable";
        place.why = err.message;
      }
    }
  }

  /** True when any source has moved, including changes this credential cannot see. */
  async moved() {
    const pulses = await Promise.all(this.places.map(async (p) => {
      try { return [p, await p.source.pulse()]; }
      catch { return [p, null]; }
    }));
    return pulses.some(([p, n]) => n === null || n !== p.seen);
  }

  views() {
    return this.places.map((p) => ({ id: p.id, name: p.name, snapshot: p.snapshot, state: p.state, why: p.why }));
  }

  /** What an unfamiliar participant can learn before opening anything: shape, not contents. */
  discovery() {
    return this.places.map((p) => ({
      id: p.id,
      name: p.name,
      state: p.state,
      why: p.why,
      whole: p.snapshot?.whole ?? null,
      kinds: Object.entries(p.snapshot?.kinds ?? {}).map(([id, k]) => ({
        id, label: k.label, plural: k.plural, about: k.about, nature: k.nature,
        fields: Object.entries(k.fields).map(([fid, f]) => ({ id: fid, ...f })),
      })),
      actions: Object.entries(p.snapshot?.actions ?? {}).map(([id, a]) => ({
        id, label: a.label, about: a.about, fields: Object.entries(a.fields).map(([fid, f]) => ({ id: fid, ...f })),
      })),
    }));
  }

  async admit(doc, base) {
    const problems = [];
    let opened = doc;
    if (doc?.from) {
      if (!base) return { problems: ["This extends another experience, which was not supplied."] };
      const joined = await compose(base, doc);
      if (joined.problems.length) return { problems: joined.problems };
      opened = joined.doc;
    }
    const verdict = check(opened, this.views());
    return { doc: opened, hash: await identify(doc), problems: verdict.problems, gaps: verdict.gaps, foreign: verdict.foreign };
  }

  answers(doc, knobs) {
    const filled = { ...Object.fromEntries(Object.entries(doc.knobs ?? {}).map(([n, k]) => [n, k.start])), ...knobs };
    return Object.fromEntries(Object.entries(doc.claims ?? {}).map(([n, c]) => [n, answer(c, this.views(), filled)]));
  }

  /**
   * Look again, build the intent, and ask the source what its own rules would do.
   * Nothing is written. `changed` means the row is no longer what the participant was shown.
   */
  async prepare(doc, offerName, rowKey, asked = {}, shown = null) {
    const offer = doc.offers?.[offerName];
    if (!offer) return { ok: false, why: "That offer is not part of this experience." };
    const claim = offer.for ? this.answers(doc, asked.knobs)[offer.for] : null;
    const row = claim?.rows.find((r) => r.key === rowKey) ?? null;
    if (offer.for && !row) return { ok: false, changed: true, why: "That row is no longer in the answer. Look again before acting." };
    if (shown && row && canonical(shown) !== canonical(row.values)) {
      return { ok: false, changed: true, why: "This changed since it was shown.", before: shown, after: row.values };
    }
    const able = this.places.filter((p) => p.snapshot?.actions[offer.do]);
    const sourceId = row?.source ?? (able.length === 1 ? able[0].id : this.places.length === 1 ? this.places[0].id : null);
    const place = sourceId && this.place(sourceId);
    if (!place) return { ok: false, why: able.length ? "This offer does not say which place it acts on." : "Nothing you have connected lets you do this." };
    if (place.state !== "current") return { ok: false, offline: place.state !== "withdrawn", why: place.why || `${place.name} is not current.` };

    await this.read(place);
    if (place.state !== "current") return { ok: false, why: place.why };

    const values = {};
    const questions = [];
    for (const [field, spec] of Object.entries(offer.set ?? {})) {
      if ("fixed" in spec) values[field] = spec.fixed;
      else if ("today" in spec) values[field] = today(Number(spec.today) || 0);
      else if ("row" in spec) values[field] = row?.values[spec.row];
      else if ("text" in spec) values[field] = String(spec.text).replace(/\{([^}]+)\}/g, (_, k) => row?.values[k] ?? "");
      else if ("ask" in spec) {
        questions.push({ field, say: spec.ask });
        if (asked[field] !== undefined && asked[field] !== "") values[field] = asked[field];
      }
    }
    const action = place.snapshot.actions[offer.do];
    if (!action) return { ok: false, denied: true, why: `${place.name} does not let you ${offer.say.toLowerCase()}.` };
    for (const [field, def] of Object.entries(action.fields)) {
      if (values[field] === undefined && def.usual !== undefined) values[field] = def.usual;
    }
    const missing = questions.filter((q) => values[q.field] === undefined || values[q.field] === "");
    if (missing.length) return { ok: false, questions: missing, why: "This offer needs an answer before it can be rehearsed." };

    const rehearsal = await place.source.rehearse(offer.do, values);
    if (!rehearsal.ok) return { ok: false, denied: true, why: rehearsal.why, issues: rehearsal.issues };
    const head = place.snapshot.head;
    const once = (await sha256(canonical({ offer: offerName, values, head, row: rowKey }))).slice(0, 32);
    return {
      ok: true,
      place: place.id,
      name: place.name,
      action: offer.do,
      label: action.label,
      say: offer.say,
      values,
      questions,
      head,
      seq: place.snapshot.seq,
      once,
      row: row?.values ?? null,
      rehearsal: summarise(place.snapshot, rehearsal.projection, values),
    };
  }

  /** The participant agreed. The source still decides, against the head we just showed. */
  async consent(doc, proposal) {
    const place = this.place(proposal.place);
    if (!place || place.state === "withdrawn") return { ok: false, why: place?.why || "That place is gone." };
    await this.read(place);
    if (place.state !== "current") return { ok: false, why: place.why };
    if (place.snapshot.head !== proposal.head) {
      return { ok: false, changed: true, why: `${place.name} moved after you were shown this. Look again.` };
    }
    const agent = this.who.being === "ai" ? this.who.alias : undefined;
    const result = await place.source.act({
      action: proposal.action,
      values: proposal.values,
      head: proposal.head,
      once: proposal.once,
      through: doc.hash,
      agent,
    });
    if (result.moved) return { ok: false, changed: true, why: result.why };
    if (!result.ok) return { ok: false, denied: true, why: result.why, issues: result.issues };
    const drift = incongruent(proposal, result.event);
    await this.refresh();
    if (drift) return { ok: false, incongruent: true, why: drift, event: result.event };
    return { ok: true, already: result.already, event: result.event };
  }

  hold(intention) {
    this.held.push({ ...intention, heldAt: new Date().toISOString() });
  }
}

function summarise(before, projection, values) {
  if (!projection) return null;
  const notes = [];
  for (const [id, rows] of Object.entries(projection.registers ?? {})) {
    const prior = new Map((before.kinds[id]?.rows ?? []).map((r) => [r.id, r.values]));
    for (const row of rows) {
      const was = prior.get(row.groupKey);
      if (!was) continue;
      for (const [k, v] of Object.entries(row.values ?? {})) {
        if (was[k] !== v && typeof v !== "object") notes.push(`${before.kinds[id].fields[k]?.label ?? k}: ${was[k]} → ${v}`);
      }
    }
  }
  return notes.slice(0, 8);
}

/** The baseline can report success for a request it did not carry out. Say so when that happens. */
function incongruent(proposal, event) {
  if (!event) return "The source reported success and returned no event.";
  if (event.intentId !== proposal.action) return `The source recorded "${event.intentId}", not "${proposal.action}".`;
  for (const [k, v] of Object.entries(proposal.values)) {
    if (event.payload?.[k] !== undefined && canonical(event.payload[k]) !== canonical(v) && k !== "effectiveDate") {
      return `The source recorded a different ${k} than the one agreed.`;
    }
  }
  const sent = Object.keys(proposal.values).filter((k) => event.payload && !(k in event.payload) && proposal.values[k] !== "");
  if (sent.length) return `The source accepted the request and dropped ${sent.join(", ")}.`;
  return null;
}

export async function whoFromInvitation(invitation, role) {
  const person = invitation.people[role];
  if (!person) throw new Error(`No invitation for ${role}.`);
  return {
    alias: person.alias,
    being: person.being,
    sources: person.sources,
    key: person.key ? await keyFromJwk(person.key) : null,
  };
}

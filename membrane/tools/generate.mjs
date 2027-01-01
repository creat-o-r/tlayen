/**
 * Two generators. Both return a document. Neither is trusted: the membrane admits or refuses it.
 *
 * "rules" is deterministic synthesis from the schema. It is not AI.
 * "model" asks a local model. If the model is not running, this says so and returns nothing.
 */
import { CONVENTION } from "../web/claims.js";

const words = (text) => new Set(String(text).toLowerCase().match(/[a-z]{3,}/g) ?? []);

export function byRules(discovery, objective) {
  const kinds = discovery.flatMap((p) => p.kinds.map((k) => ({ ...k, place: p.name })));
  const actions = discovery.flatMap((p) => p.actions);
  const want = words(objective);
  const score = (k) => [...words(`${k.label} ${k.plural} ${k.about} ${k.id}`)].filter((w) => want.has(w)).length;
  const kind = [...kinds].sort((a, b) => score(b) - score(a))[0] ?? kinds[0];
  if (!kind) return { error: "Nothing is connected, so there is nothing to ask about." };
  const numeric = kind.fields.filter((f) => f.type === "number" || f.type === "money").map((f) => f.id);
  const shown = kind.fields.filter((f) => !f.undeclared).slice(0, 6).map((f) => f.id);
  if (!shown.includes("source") && kind.fields.some((f) => f.id === "source")) shown.push("source");
  const claim = {
    say: `What "${kind.plural ?? kind.label}" shows`,
    of: kind.id,
    show: shown.length ? shown : ["id"],
  };
  if (numeric[0] && /low|short|least|below|under/.test(objective.toLowerCase())) {
    claim.sort = [numeric[0], "up"];
    claim.take = 5;
  }
  const action = actions.find((a) => [...words(`${a.label} ${a.about} ${a.id}`)].some((w) => want.has(w)));
  const offers = {};
  if (action) {
    const set = {};
    for (const f of action.fields) {
      if (f.required && f.usual === undefined) set[f.id] = f.type === "date" ? { today: 0 } : { ask: f.label };
      else if (shown.includes(f.id) || f.id.endsWith("Id")) set[f.id] = shown.includes(f.id) || f.id === "id" ? { row: f.id === "id" ? "id" : f.id } : { ask: f.label };
    }
    offers.act = { say: action.label, do: action.id, for: "found", set };
  }
  const buttons = offers.act ? `<button data-offer="act">${action.label}</button>` : "";
  return {
    doc: {
      convention: CONVENTION,
      title: objective.slice(0, 80),
      objective,
      by: { kind: "rules", name: "schema rules, not a model" },
      claims: { found: claim },
      offers,
      body: { html: `<article><h2>${escape(objective.slice(0, 80))}</h2><ul data-each="found"><li>${shown.map((f) => `<span data-field="${f}"></span>`).join(" · ")} ${buttons}</li></ul></article>` },
    },
    note: "Made by rules from the schema. This is not AI generation.",
  };
}

const escape = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

export async function byModel(discovery, objective, endpoint = "http://127.0.0.1:8080") {
  const shape = discovery.map((p) => ({
    place: p.name,
    kinds: p.kinds.filter((k) => !k.id.endsWith("/history")).map((k) => ({ id: k.id, fields: k.fields.map((f) => f.id) })),
    actions: p.actions.map((a) => a.id),
  }));
  const example = {
    convention: CONVENTION,
    title: "Short title",
    objective: "the objective",
    by: { kind: "ai", name: "local model" },
    claims: { found: { say: "What this is about", of: "KIND_FROM_THE_LIST", show: ["FIELD", "source"] } },
    offers: {},
    body: { html: "<ul data-each=\"found\"><li><span data-field=\"FIELD\"></span></li></ul>" },
  };
  const ask = async (extra) => {
    const prompt = `Reply with one JSON object and nothing else. It must match this shape exactly. claims and offers are objects keyed by short names, not arrays.
${JSON.stringify(example)}
Use only these kinds, fields and actions. A field that is not listed does not exist:
${JSON.stringify(shape)}
Do not write quantities into the html. The page fills every data-field from the claim.
Objective: ${objective}${extra}`;
    const res = await fetch(`${endpoint}/v1/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ temperature: 0.1, max_tokens: 800, response_format: { type: "json_object" }, messages: [{ role: "user", content: prompt }] }),
      signal: AbortSignal.timeout(300000),
    });
    const json = await res.json();
    return json.choices?.[0]?.message?.content ?? "";
  };
  const parse = (text) => {
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start < 0 || end < start) return null;
    try { return JSON.parse(text.slice(start, end + 1)); } catch { return null; }
  };
  let text;
  try { text = await ask("\nFirst reply with only the claims and the html. Leave offers empty."); }
  catch { return { error: "The local model did not answer in time, or is not running. Nothing was generated." }; }
  const doc = parse(text);
  if (!doc) return { error: "The model did not return a document.", raw: text };
  doc.by = { kind: "ai", name: "local model" };
  doc.convention = CONVENTION;
  doc.offers = {};
  const claimName = Object.keys(doc.claims ?? {})[0];
  const action = shape.flatMap((p) => p.actions)[0];
  if (claimName && action && /record|deliver|receiv|arriv|do|act|let me/i.test(objective)) {
    const offerText = await ask(`\nThe claim is named "${claimName}" and shows: ${JSON.stringify(doc.claims[claimName]?.show ?? [])}.
Reply with one offer object only, not a whole document. It must have exactly: say, do, for, set.
"do" must be an action id from the list. "for" must be "${claimName}".
"set" maps each required action field to one of {"row":"a shown field"}, {"ask":"a question"}, {"fixed": value}, {"today": 0}.
Action: ${action}`).catch(() => "");
    const offer = parse(offerText);
    if (offer?.do) doc.offers.act = offer;
    text += "\n" + offerText;
  }
  return { doc, note: "Made by a local model in two steps: the questions, then any act. The membrane still decides whether it can be opened.", raw: text };
}

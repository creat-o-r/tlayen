import { Membrane, whoFromInvitation } from "./membrane.js";

const $ = (id) => document.getElementById(id);
const notice = (text) => { $("notice").textContent = text ?? ""; };

const TAGS = new Set(["article","section","header","h1","h2","h3","p","ul","ol","li","table","thead","tbody","tr","th","td","span","strong","em","small","button","label","input","select","option","div","br","time","output"]);
const ATTR = /^(data-[a-z0-9-]+|class|type|min|max|step|value|aria-[a-z-]+|title|for|id)$/;

function sanitize(html) {
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
  const root = doc.body.firstElementChild;
  const walk = (node) => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === Node.TEXT_NODE) continue;
      if (child.nodeType !== Node.ELEMENT_NODE || !TAGS.has(child.tagName.toLowerCase())) {
        child.replaceWith(...child.childNodes);
        continue;
      }
      for (const attr of [...child.attributes]) {
        const safeStyle = attr.name === "style" && !/url\s*\(|expression|@import/i.test(attr.value);
        if ((!ATTR.test(attr.name) && !safeStyle) || /^on/i.test(attr.name)) child.removeAttribute(attr.name);
      }
      if (child.tagName === "BUTTON") child.setAttribute("type", "button");
      walk(child);
    }
  };
  walk(root);
  return root;
}

function markAuthorWords(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const hits = [];
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (node.parentElement?.closest("[data-value],[data-field],input,button,option")) continue;
    if (/\d/.test(node.textContent)) hits.push(node);
  }
  for (const node of hits) {
    const mark = document.createElement("span");
    mark.className = "author";
    mark.title = "These words are the author's, not a figure this membrane filled in.";
    mark.textContent = node.textContent;
    node.replaceWith(mark);
  }
}

function drawProgram(program, view) {
  return new Promise((resolve, reject) => {
    const frame = document.createElement("iframe");
    frame.setAttribute("sandbox", "allow-scripts");
    frame.hidden = true;
    frame.src = new URL("frame.html", import.meta.url).href;
    const done = (fn, arg) => { window.removeEventListener("message", onmsg); frame.remove(); fn(arg); };
    const onmsg = (ev) => {
      if (ev.source !== frame.contentWindow) return;
      if (ev.data?.ready) frame.contentWindow.postMessage({ type: "draw", program, view }, "*");
      else if (ev.data?.error) done(reject, new Error(ev.data.error));
      else if (typeof ev.data?.html === "string") done(resolve, ev.data.html);
    };
    window.addEventListener("message", onmsg);
    document.body.append(frame);
    setTimeout(() => done(reject, new Error("This experience stopped answering.")), 2500);
  });
}

const here = new URL("./", import.meta.url);
const experiences = here.pathname.endsWith("/membrane/web/")
  ? new URL("../experiences/", here)
  : new URL("experiences/", here);
const role = new URLSearchParams(location.search).get("as") || "coordinator";
const invitation = await (async () => {
  try {
    const live = await fetch(new URL("invitation", here));
    if (live.ok) return live.json();
  } catch { /* a published copy has no live server */ }
  const liveWorld = await fetch(new URL("live-world.json", here));
  if (liveWorld.ok) return liveWorld.json();
  const published = await fetch(new URL("static-world.json", here));
  if (!published.ok) throw new Error("No invitation, no live reading, and no published snapshot.");
  return published.json();
})();
let membrane = new Membrane(await whoFromInvitation(invitation, role));
let current = null;
let knobs = {};

function showWho() {
  const being = membrane.who.being === "ai" ? "an AI" : "a living participant";
  const grant = membrane.places[0]?.source.grant;
  const via = grant?.passedOnBy ? ` Authority passed on by ${grant.from}.` : "";
  $("who").textContent = `${membrane.who.alias}, ${being}.${via}`;
  $("places").textContent = membrane.places.map((p) => `${p.name}: ${p.state}${p.why ? " — " + p.why : ""}`).join(" · ");
}

function ledger(doc, answers) {
  $("margin").hidden = false;
  $("ledger").replaceChildren(...Object.entries(answers).map(([name, a]) => {
    const box = document.createElement("div");
    box.className = "claim";
    const h = document.createElement("h3");
    h.textContent = a.say;
    const reading = document.createElement("p");
    reading.className = "reading";
    reading.textContent = a.reading;
    const from = document.createElement("p");
    from.className = "reading";
    from.textContent = a.from.map((f) => `${f.name}, as of sequence ${f.seq}, ${f.state}`).join("; ") || "No source answered.";
    box.append(h, reading, from);
    if (!a.complete) {
      const unk = document.createElement("p");
      unk.className = "unknown";
      unk.textContent = [
        a.missing.length ? `Missing: ${a.missing.map((m) => m.name).join(", ")}.` : "",
        a.unjudged ? `${a.unjudged} rows could not be judged.` : "",
        a.uncounted ? `${a.uncounted} values were left out of the total.` : "",
        a.narrowed.length ? `Narrowed view of ${a.narrowed.join(", ")}.` : "",
      ].filter(Boolean).join(" ");
      box.append(unk);
    }
    const rows = a.rows.flatMap((r) => Object.entries(r.unknown ?? {}));
    if (rows.length) {
      const unk = document.createElement("p");
      unk.className = "unknown";
      unk.textContent = rows.map(([f, why]) => `${f}: ${why}`).join("; ");
      box.append(unk);
    }
    return box;
  }));
  if (current?.gaps?.length) {
    const g = document.createElement("p");
    g.className = "gap";
    g.textContent = current.gaps.join(" ");
    $("ledger").append(g);
  }
}

function fill(root, answers) {
  for (const el of root.querySelectorAll("[data-value]")) {
    const a = answers[el.dataset.value];
    el.textContent = a ? (a.value ?? a.rows.length) : "";
  }
  for (const host of root.querySelectorAll("[data-each]")) {
    const a = answers[host.dataset.each];
    const template = host.content ?? host;
    const proto = host.tagName === "TEMPLATE" ? host.content.firstElementChild : host.firstElementChild;
    if (!a || !proto) continue;
    const made = a.rows.map((row) => {
      const node = proto.cloneNode(true);
      node.dataset.row = row.key;
      for (const field of node.querySelectorAll("[data-field]")) {
        const path = field.dataset.field;
        field.textContent = row.unknown?.[path] ? row.unknown[path] : (row.values[path] ?? "");
      }
      for (const button of node.querySelectorAll("[data-offer]")) button.dataset.row = row.key;
      return node;
    });
    if (host.tagName === "TEMPLATE") host.replaceWith(...made);
    else host.replaceChildren(...made);
  }
  for (const el of root.querySelectorAll("[data-empty]")) {
    el.hidden = Boolean(answers[el.dataset.empty]?.rows.length);
  }
  for (const input of root.querySelectorAll("[data-knob]")) {
    const name = input.dataset.knob;
    if (knobs[name] !== undefined) input.value = knobs[name];
    input.addEventListener("change", () => { knobs[name] = input.type === "number" ? Number(input.value) : input.value; show(); });
  }
  for (const button of root.querySelectorAll("[data-offer]")) {
    button.addEventListener("click", () => offer(button.dataset.offer, button.dataset.row));
  }
}

async function show() {
  if (!current) return;
  const answers = membrane.answers(current.doc, knobs);
  ledger(current.doc, answers);
  let html = current.doc.body?.html ?? "";
  if (current.doc.body?.program) {
    html = await drawProgram(current.doc.body.program, { title: current.doc.title, knobs, claims: answers });
  }
  for (const add of current.doc.adds ?? []) html += add.html ?? "";
  const root = sanitize(html);
  fill(root, answers);
  markAuthorWords(root);
  $("stage").replaceChildren(root);
}

async function openDoc(doc, base) {
  knobs = Object.fromEntries(Object.entries(doc.knobs ?? {}).map(([n, k]) => [n, k.start]));
  const admitted = await membrane.admit(doc, base);
  if (admitted.problems.length) {
    current = null;
    $("stage").replaceChildren();
    $("margin").hidden = true;
    notice(admitted.problems.join(" "));
    return;
  }
  current = { doc: admitted.doc, gaps: admitted.gaps, hash: admitted.hash };
  notice(admitted.gaps.join(" "));
  await show();
}

async function offer(name, rowKey) {
  const answers = membrane.answers(current.doc, knobs);
  const claim = current.doc.offers[name]?.for;
  const row = claim ? answers[claim].rows.find((r) => r.key === rowKey) : null;
  let asked = { knobs };
  let prep = await membrane.prepare(current.doc, name, rowKey, asked, row?.values ?? null);
  if (prep.questions) {
    const body = $("consent-body");
    body.replaceChildren();
    const form = document.createElement("div");
    form.className = "ask";
    for (const q of prep.questions) {
      const label = document.createElement("label");
      label.textContent = q.say + " ";
      const input = document.createElement("input");
      input.name = q.field;
      input.required = true;
      label.append(input);
      form.append(label);
    }
    body.append(form);
    $("consent-title").textContent = prep.why;
    $("consent").showModal();
    const choice = await new Promise((resolve) => $("consent").addEventListener("close", () => resolve($("consent").returnValue), { once: true }));
    if (choice !== "yes") return;
    for (const input of body.querySelectorAll("input")) asked[input.name] = input.value;
    prep = await membrane.prepare(current.doc, name, rowKey, asked, row?.values ?? null);
  }
  if (!prep.ok) {
    if (prep.offline) membrane.hold({ offer: name, rowKey, asked });
    notice(prep.why);
    await show();
    return;
  }
  const body = $("consent-body");
  body.replaceChildren();
  const p = document.createElement("p");
  p.textContent = `${prep.say} at ${prep.name}. The source rehearsed it and its own rules accepted.`;
  body.append(p);
  const dl = document.createElement("dl");
  for (const [k, v] of Object.entries(prep.values)) {
    const dt = document.createElement("dt"); dt.textContent = k;
    const dd = document.createElement("dd"); dd.textContent = String(v);
    dl.append(dt, dd);
  }
  body.append(dl);
  if (prep.rehearsal?.length) {
    const after = document.createElement("p");
    after.textContent = "If it happens: " + prep.rehearsal.join("; ");
    body.append(after);
  }
  $("consent-title").textContent = "Before this happens";
  $("consent").showModal();
  const choice = await new Promise((resolve) => $("consent").addEventListener("close", () => resolve($("consent").returnValue), { once: true }));
  if (choice !== "yes") { notice("Nothing was done."); return; }
  const result = await membrane.consent(current, prep);
  notice(result.ok ? (result.already ? "That had already been recorded." : "Recorded.") : result.why);
  await membrane.refresh();
  showWho();
  await show();
}

async function load(name) {
  if (name === "ask") {
    if (invitation.published) { notice("This published copy has no generator. Open a file, or use the live server."); return; }
    const objective = prompt("What do you want to know or do?");
    if (!objective) return;
    const how = confirm("Use the local model? Cancel uses the rules generator, which is not AI.") ? "model" : "rules";
    notice(how === "model" ? "Asking the local model…" : "Working it out from the schema…");
    const res = await fetch(new URL("generate", here), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ objective, how, as: role }) });
    const out = await res.json();
    if (!out.doc) { notice(out.error || "Nothing usable came back."); return; }
    notice(out.note);
    await openDoc(out.doc);
    return;
  }
  const doc = await (await fetch(new URL(`${name}.json`, experiences))).json();
  if (doc.from) {
    const base = await (await fetch(new URL("shelves.json", experiences))).json();
    const { identify } = await import("./claims.js");
    doc.from = await identify(base);
    await openDoc(doc, base);
    return;
  }
  await openDoc(doc);
}

$("file").addEventListener("change", async () => {
  const file = $("file").files[0];
  if (!file) return;
  const doc = JSON.parse(await file.text());
  if (!doc.from) return openDoc(doc);
  const base = await (await fetch(new URL("shelves.json", experiences))).json();
  const { identify } = await import("./claims.js");
  if (doc.from === "REPLACED_AT_OPEN") doc.from = await identify(base);
  await openDoc(doc, base);
});
for (const button of document.querySelectorAll("[data-open]")) button.addEventListener("click", () => load(button.dataset.open));

await membrane.refresh();
if (invitation.live && membrane.places.every((p) => p.state !== "current")) {
  const saved = await fetch(new URL("static-world.json", here));
  if (saved.ok) {
    const snapshot = await saved.json();
    invitation.note = "The live cell could not be reached. This is a saved snapshot, not the current state.";
    invitation.published = true;
    membrane = new Membrane(await whoFromInvitation(snapshot, role in snapshot.people ? role : "coordinator"));
    await membrane.refresh();
  }
}
showWho();
if (invitation.note) {
  $("published").hidden = false;
  $("published").textContent = invitation.note;
}
await load("shelves");
setInterval(async () => {
  if (await membrane.moved()) {
    await membrane.refresh();
    showWho();
    if (current) { notice("A source moved. What you see has been read again."); await show(); }
  }
}, 2000);

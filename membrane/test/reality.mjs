/**
 * Black-box checks against running pantries. Start them first:
 *   node membrane/tools/genesis.mjs --data /tmp/pantries-fixed --port 8811
 *   node membrane/tools/serve.mjs --data /tmp/pantries-fixed --port 8820
 *
 *   node membrane/test/reality.mjs
 */
import fs from "node:fs";
import { Membrane, whoFromInvitation } from "../web/membrane.js";
import { check } from "../web/claims.js";

const data = process.env.PANTRIES ?? "/tmp/pantries-fixed";
const inv = JSON.parse(fs.readFileSync(`${data}/invitations.json`, "utf8"));
const shelves = JSON.parse(fs.readFileSync(new URL("../experiences/shelves.json", import.meta.url), "utf8"));
const results = [];
const record = (id, ok, saw) => { results.push({ id, ok, saw }); console.log(`${ok ? "pass" : "FAIL"}  ${id}  ${saw}`); };

const who = async (role) => {
  const m = new Membrane(await whoFromInvitation(inv, role));
  await m.refresh();
  return m;
};

const coordinator = await who("coordinator");
record("M1-read", coordinator.places.every((p) => p.state === "current" && p.snapshot.kinds["inventory.stockLedger"]), coordinator.places.map((p) => p.state).join(","));

const answer = coordinator.answers(shelves, {});
const row = answer.low.rows[0];
record("M1-claim", Boolean(row?.values.itemAlias) && answer.low.from.length === 3, `${row?.values.itemAlias} ${row?.values.onHand} from ${answer.low.from.length} places`);

const refused = await (await who("helper")).prepare(shelves, "left", row.key, { quantity: 1 }, row.values);
record("M1-refuse", refused.ok === false, refused.why);

const volunteer = await who("volunteer");
const hidden = volunteer.answers({ claims: { cost: { say: "cost", of: "inventory.stockLedger", show: ["avgCost", "onHand"] } } }, {});
record("P07-mask", hidden.cost.rows[0]?.unknown?.avgCost === "withheld from you", JSON.stringify(hidden.cost.rows[0]?.unknown));

const made = byRulesSafe(volunteer);
record("P07-generate", made.problems.length === 0 || made.gaps.length > 0, [...made.problems, ...made.gaps].join(" ") || "opened");

const prep = await coordinator.prepare(shelves, "left", row.key, { quantity: 1 }, row.values);
record("M1-rehearse", prep.ok === true && prep.rehearsal?.some((n) => n.startsWith("On Hand")), (prep.rehearsal ?? [prep.why]).join("; "));

const foreign = check({ convention: "membrane/2", title: "x", by: { kind: "living", name: "x" }, body: { html: "<p></p>" } }, coordinator.views());
record("P16", foreign.foreign === true && foreign.problems.length > 0, foreign.problems[0]);

const bad = check({ ...shelves, claims: { low: { ...shelves.claims.low, show: ["notAField"] } } }, coordinator.views());
record("P10-field", bad.problems.some((p) => p.includes("notAField")), bad.problems[0]);

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length} of ${results.length} passed`);
process.exit(failed.length ? 1 : 0);

function byRulesSafe(membrane) {
  const doc = {
    convention: "membrane/1",
    title: "Costs",
    by: { kind: "rules", name: "test" },
    claims: { cost: { say: "Average cost", of: "inventory.stockLedger", show: ["avgCost"] } },
    offers: {},
    body: { html: "<p data-each=\"cost\"><span data-field=\"avgCost\"></span></p>" },
  };
  return check(doc, membrane.views());
}

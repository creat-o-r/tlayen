# Decision record: experiences over the native system

Written before the build (M0). Later changes are dated in "What changed while building" at the end.

Baseline: `3dc6ad88c48094fec5fb41e4d6db4520ef7720c5` (`main`). 36 test files, 188 tests, all passing before any change.

## What the baseline actually is

Found by reading the source and by black-box probes (`test/native-probes.mjs`), not from its docs.

- A cell is an append-only, hash-chained log of events. Entities and registers are computed from it. Writes are named intents, checked against a schema, and can be signed with P-256 keys.
- Authority is a token, or a signed grant that can be passed on in narrowed form. A grant can carry a "lens": which kinds, actions, fields and records it opens.
- A write can demand that the log has not moved since the writer last looked (`expectedHeadHash`), and can be rehearsed without happening (`dry-run`).
- The schema is readable by anyone with access, so an unfamiliar participant can discover kinds, fields and actions.
- `chain.valid` in the state reply is the host's opinion of itself. It is not evidence.
- There is no distinction between a living being and an AI.

Reusable: the log, signed intents, grants, the schema, rehearsal, the optimistic check.
Not reused: every native screen, shell, slot, view mode and the sandbox bridge.

### Where its authority boundary did not hold

14 probes, run against the unmodified baseline. 12 got past it:

| Probe | What a restricted participant could do | Now |
|---|---|---|
| L1, L2, L3 | Read everything in the cell through an MCP rehearsal, or the reply to an MCP write | Fixed |
| L4 | Read amounts the steward had masked, because masks were ignored on registers | Fixed |
| L5 | Read hidden registers through an HTTP rehearsal | Fixed |
| L6, L7 | Pass on a grant that shows more than they were given | Fixed |
| L8 | Read another app's stored files | Fixed |
| A1 | Change a record they cannot see, by naming its id | Fixed |
| C1 | Reuse an idempotency key for a different request, and be told it succeeded | Open. The membrane detects it |
| C2 | Send an invented field, and be told it succeeded | Open. The membrane detects it |
| D1 | Omit the self-reported hop count | Open. Hop count is not evidence |

The fixes are a separate change (`src/kernel/lens.ts` and its callers) that can be reviewed and merged alone. They were necessary: no client can hide what the host has already sent. C1, C2 and D1 need a change to what the log records, which is a bigger decision than this experiment should make for the project.

## Hypotheses

| | Idea | What would be observed | Verdict |
|---|---|---|---|
| H0 | No experience layer. Each experience is a program holding a credential and calling the API | Maximum freedom. A generated program can do anything its user can, silently, and nobody can tell a real figure from an invented one | Rejected for untrusted authors. Kept as the baseline: `tools/talk.py` is one |
| H1 | A declarative format and a universal renderer | Safe, but every new idea waits for the renderer's owner. A privileged centre | Rejected |
| H2 | Arbitrary program in a sandboxed frame, drawing its own pixels | Expressive. But pixels cannot be checked, and a spike showed WebRTC leaves the frame despite a no-network policy | Rejected on evidence |
| H3 | Experiences as facts in the log | Shared and durable, but couples every experience to one kind of store, and forces generated ones to be permanent | Rejected |
| **H4** | **No engine. A small membrane the participant holds. An experience is a document that names claims and offers; it may include a program, but the program can only return markup, never facts** | Any author can invent an interaction. Every fact shown is filled in by the membrane from a source, and every act passes through the participant | **Selected** |

"Experience engine" is the wrong abstraction here. An engine runs experiences. What was missing is something that stands between an untrusted author and a participant's authority. It is small, holds no state worth protecting, and a second one can be written without asking (`tools/talk.py` shares no code with the browser one).

An experience, in this build, is *a question about some reality, plus what one could do about the answer, in some form a being can use*. Claims are the question, offers the doing, and the body the form.

## Answers to the brief's questions

1. **What is real.** Recorded facts (an event in a log), things worked out from them, and words. Each claim says which. That a signed event exists can be established independently. That the rice is really on the shelf cannot.
2. **Minimum for an unfamiliar participant.** Kinds, fields, actions, and how they link, with the system's own labels. Not their contents.
3. **Congruency.** Every fact on screen is a named derivation over named sources as they stood at a known point. Every offered act is one the source accepted in rehearsal, on the state the participant was looking at. If either stops being so, the screen says so. *Not* checkable: whether an author's own words describe the derivation fairly. So the membrane writes its own plain description of each derivation and shows it beside theirs.
4. **Authoring without authority.** A document contains no credential and names no source. It asks for kinds of things. Whoever opens it supplies the sources and the authority.
5. **Competing implementations.** They must agree on the source's own rules, and nothing else. Two that both read `membrane/1` must also agree on what its claims mean; that is tested across two languages.
6. **Partial knowledge.** A value is known, not recorded, or withheld. A total with a missing part is labelled as partial and never shown as complete. An intention formed offline is kept as an intention, and asked again on return.
7. **Trust.** The participant trusts their own copy of the membrane, and each source for what it says about itself. Everything else, including the generator and the experience, is untrusted.
8. **Reproducing.** Node, a browser and Python. No build step, no dependencies in the membrane, no network.
9. **What to falsify first.** (a) An untrusted program can be contained: spiked, and it changed the design. (b) One claim language can serve domains it was not written for: tested by freezing, then meeting one. (c) A small local model can write something useful and safe in it.

**Across sources.** Reads combine any number of sources. Writes do not: each act goes to one source and stands or falls alone. Nothing is atomic across sources and no compensation is attempted. If an experience offers two acts that belong together and the second fails, the first stays, and the screen shows that real state.

## Threat model

Protected: what a participant may not see, what may be done in their name, and their understanding of both.

| Threat | Answer | Remaining |
|---|---|---|
| Hostile or confused author, human or AI | No credential or network; worker without DOM; markup allowlist; facts only by reference; every act consented, and rehearsed first | Can be ugly, useless or misleading in prose |
| Fabricated figures or "verified" wording | Marked on screen as the author's words | Spelled-out numbers ("about forty") are not caught |
| State moved between seeing and acting | Look again, compare, ask again; then the source's own head check | |
| Authority withdrawn | The source refuses; the membrane drops what it held | Cannot erase what someone remembers or saved |
| Replay | One key per consent, derived from content | |
| A source that lies about its state | Verifier re-derives from the log; two copies expose a fork | A log that was false from the start |
| Stolen signing key | Steward revokes the grant | Acts before revocation stand |
| A program that never finishes | Ended after two seconds without reply | Uses one core until then |
| Someone alters the membrane itself | None. It is the participant's own copy | Serve it yourself, or use another |

## Freeze rule and test plan

Each passing criterion is written before the run and lives in the test that checks it. `test/browser.mjs` drives a real browser against real hosts; `test/rules.mjs` covers the claim language and admission; `tools/verify.py` shares no code with either.

At M3 the membrane is tagged, and the unknown domain arrives after. The experiment fails if `git diff` from the tag shows any change under `web/`. I have not read the native apps that might serve as that domain.

Rejected if: an experience can show a fact the membrane did not fill in without it being marked; an act can happen without consent; the unknown domain needs an edit; or the second implementation disagrees about a claim.

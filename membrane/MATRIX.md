# Acceptance matrix

Commands assume the pantries and the membrane are running as in `README.md`. A row marked untested was not run. Partial means the observation was only partly made.

| ID | Status | Command or action | Expected | Observed |
|---|---|---|---|---|
| P01 | pass | `node membrane/tools/genesis.mjs --data /tmp/pantries-fixed --port 8811` | Three cells exist with no original service | Harbour, hill and river answered on 8811 and 8812 |
| P02 | untested | Freeze, then install a domain not read during the build | Usable with no edit under `web/` | Not yet done |
| P03 | pass | Open `/?as=coordinator` | Real stock, and an act that changes it | Shelves showed `@tinned-tomatoes` at 2. After consent, 1 |
| P04 | partial | Ask the local model for low stock and a delivery | A usable experience from that objective | The model returned an admitted list of real stock. It did not keep only low items, and the act step returned nothing. Earlier replies were refused |
| P05 | pass | Open `shelves-and-plans.json` | The original shelves remain, plus planned work | Shelves stayed, and planned work from two pantries appeared with Done |
| P06 | partial | Open All three pantries | Three sources, provenance, a missing source named | 13 rows, each naming its pantry. A missing source was not tried in the browser |
| P07 | pass | `node membrane/test/reality.mjs` as volunteer and helper | Hidden cost stays hidden; helper cannot ship | Cost marked withheld. Helper ship refused |
| P08 | pass | Record that one item left, then look at the river | The other experience shows the new count | Shelves moved from 2 to 1. The river reads the same ledger |
| P09 | untested | Revoke a grant while an experience is open | Further acts refused, and the old reading explained | Host revocation held in the probe. The membrane path was not run |
| P10 | pass | Admit a claim naming `notAField`, and the model's first replies | Refused or marked | Unknown field refused. Malformed model documents refused |
| P11 | untested | Stop a pantry | Last reading labelled, intention kept | Not run |
| P12 | pass | `python3 membrane/tools/talk.py ...` and the shelves claim | Same first item as the browser membrane | Both answered `@tinned-tomatoes` |
| P13 | partial | Rules generator and local model | Either can be used without approval | Both are callable. Only the rules generator reliably produced an admissible document |
| P14 | pass | Open a JSON file from disk | Opens with no host edit | File open admitted the hybrid and refused `membrane/2` |
| P15 | pass | `python3 membrane/tools/verify.py export.json` | Chain and signatures checked; tamper fails | 38 events, 35 signatures, no problems. Tampered quantity failed |
| P16 | pass | Open `foreign.json` | Incompatibility stated | Refused, and said it would not guess |
| P17 | untested | Build a new experience from inside one | No extra authority | Not built |
| P18 | untested | Copy the files elsewhere and open them | Works without this server | Not run |
| P19 | untested | Two sources offering the same capability | Coherent interaction, source and authority kept | Not run |
| P20 | untested | Change the objective of an open experience | The experience reshapes usefully | Not run |
| P21 | untested | Switch from one experience to another | Context and authority carry over | Not run |
| P22 | untested | Combine two experiences that were not written to combine | A useful result neither one states alone | Not run |
| P23 | partial | Open the Pages copy, which reads `demo` on the live host | Actual native state, not a fixture | Shelves showed `@temp-sensor` at 12, Low Stock, from the live demo cell. A write was refused and the cell stayed at 172 events. Mutations were shown earlier on isolated pantries, not in that same live reading |
| P24 | untested | A paradigm other than a generated form or screen | A useful interaction | The river is a time reading, not yet judged against this row |
| P25 | untested | Fork or challenge an experience | Provenance stays identifiable | Not run |
| P26 | untested | Several sources become one participant interaction | The participant can act without losing which source | Not run |
| P27 | untested | Two participants shape one experience | No mandatory controller | Not run |
| P28 | untested | Transform an experience | Semantics, evidence and authority survive | Not run |
| V01 | untested | A derived claim that does not follow from authentic inputs | Detected | Not run |
| V02 | untested | Presentation that diverges from the model | Detected | Not run |
| V03 | untested | A valid field read with the wrong meaning | Detected | Not run |
| V04 | untested | State changes during generation or execution | Detected | Not run |
| V05 | untested | Two different experiences checked against each other | Same state, same answer where they claim the same thing | Not run |
| V06 | untested | A transformed experience checked independently | The check does not trust the experience | Not run |
| V07 | untested | Add a verifier without editing the experience | The new verifier runs | `verify.py` and `talk.py` exist; this row was not re-run as an addition |
| V08 | untested | Challenge a verdict with other evidence | The challenge is recorded | Not run |
| V09 | untested | Remove the original verifier and reproduce | Evidence can be checked again | Not run |
| V10 | untested | Objective fulfilled versus technically correct | The two are reported separately | Not run |
| V11 | untested | Composition that adds authority | Detected | Not run |
| V12 | untested | Verification while the participant keeps working | Interaction continues | Not run |

Native probes: unmodified baseline, 12 of 14 open. With the lens fixes, 3 of 14 remain open: idempotency key reuse, dropped unknown fields, and a self-reported hop count. The membrane checks the event it gets back, and does not treat hop count as evidence.

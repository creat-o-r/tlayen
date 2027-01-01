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

Native probes: unmodified baseline, 12 of 14 open. With the lens fixes, 3 of 14 remain open: idempotency key reuse, dropped unknown fields, and a self-reported hop count. The membrane checks the event it gets back, and does not treat hop count as evidence.

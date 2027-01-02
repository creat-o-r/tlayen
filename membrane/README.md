# Membrane

A participant holds this. It reads native cells, answers an experience's questions, and asks before anything is written. There is no experience engine and no registry.

Baseline of the native system: `3dc6ad88c48094fec5fb41e4d6db4520ef7720c5`, plus the lens fixes on `cursor/lens-boundary-fixes-b896`.

## Run

Needs Node 22 or later, Python 3.12, and a browser for the participant page. No packages.

```bash
node membrane/tools/genesis.mjs --data /tmp/pantries-fixed --port 8811
node membrane/tools/serve.mjs --data /tmp/pantries-fixed --port 8820
```

Open `http://127.0.0.1:8820/?as=coordinator`. Other invitations: `volunteer`, `helper`.

The three pantries are disposable fixtures. Their credentials open nothing else.

The GitHub Pages copy has no pantry server. It reads the live demo cell at `https://tlayen-sovereign-cell.tlayenplatform.workers.dev` and refuses every write. If that cell cannot be reached, the page says so and falls back to a saved snapshot.

## Check

```bash
node membrane/test/native-probes.mjs --root /tmp/baseline
node membrane/test/native-probes.mjs
node membrane/test/reality.mjs
python3 membrane/tools/talk.py --invitation /tmp/pantries-fixed/invitations.json --as coordinator
python3 membrane/tools/verify.py export.json
```

`talk.py` is a second implementation of the claim language. `verify.py` checks an export without trusting the host's `chain.valid`.

A local model is optional. Without it, "Ask for one" can still use the rules generator, which is not AI. With `llama-server` on port 8080, the same button can ask the model. Both results go through the same admission check.

## What an experience is

A JSON document: questions (`claims`), possible acts (`offers`), and a body that is either markup or a program. The program runs in a worker and may only return markup. Facts appear only where the membrane fills them in. See `DECISIONS.md`.

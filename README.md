# Sovereign Cell Protocol

An open, brand-free, 7-layer operational protocol built with a pure TypeScript micro-kernel, content-addressed **Merkle DAG Fact Logs** (`parents[]`, `schemaVersion`, `payloadDigest`, per-subject **crypto-shredding**, and sealed Merkle segments), deterministic registers, composable apps, and **first-class Experience Views** (websites and workspaces projected across any set of mounted Cells via `MountGraph` or Disposable Network `AppView` indexers).

This repository is intentionally host-agnostic:
- **Git is the source of truth** — no required dependency on any single Git host, CI vendor, or proprietary issue tracker. Any host (GitHub, Codeberg, GitLab, self-hosted Forgejo/Gitea, SSH bare repo, or offline `git bundle`) works identically as a mirror.
- **Storage & deployment are swappable adapters** — SQLite is strictly a local adapter (Cloudflare Durable Objects, local Node.js `scripts/dev-local.mjs`, or browser WASM SQLite), paired with sealed content-addressed segments and multi-provider archives.

## Quick Start

```sh
npm ci
npm run check      # TypeScript typecheck + full Vitest suite (purity & congruency guards)
npm run dev:local  # Local Node.js runtime (no cloud account required)
```

## Common Commands

| Command | Purpose |
| :--- | :--- |
| `npm run check` | Run `tsc --noEmit` and `vitest run` |
| `npm run check:all` | Regenerate Worker binding types, typecheck, and test |
| `npm run dev:local` | Run locally with zero external cloud dependencies |
| `npm run dev` | Run local edge Worker simulation (`wrangler dev`) |
| `npm run deploy` | Deploy Worker + static assets + Durable Object migration |
| `npm run release` | Verify → deploy → smoke-check → idempotently sync target Cell |

## Distributed Git & Mirrors

Enable the portable local pre-push check hook (optional, zero cloud CI needed):

```sh
git config core.hooksPath .githooks
```

Create a single-file offline backup of the entire repository history:

```sh
git bundle create sovereign-cell.bundle --all
```

Add additional mirrors at any time:

```sh
git remote add mirror <git-url>
git push mirror main
```

## Architecture & Docs

- [`WHITEPAPER.md`](WHITEPAPER.md) — Protocol overview, 7-layer separation, dual-consistency model, and roadmap
- [`CORE_NOTES.md`](CORE_NOTES.md) — Non-negotiable Core Boundary Invariant (opaque IDs and `@alias` / `#handle` only)
- [`ARCHITECTURE_RULES.md`](ARCHITECTURE_RULES.md) — Machine-enforced app-first delivery and host-freeze rules
- [`docs/SCOPES.md`](docs/SCOPES.md) — Scope layers and abstraction leak register
- [`docs/UX_CONGRUENCY.md`](docs/UX_CONGRUENCY.md) — All-device UX congruency standards
- [`docs/WEB_MIGRATION.md`](docs/WEB_MIGRATION.md) — Living web surface and migration blueprint

## unliesense

released freely to the commons under [`unliesense`](unliesense): if you benefit from it, share with those who helped; add to the overall and to others' benefit too; if you commercialise any part of it, share.

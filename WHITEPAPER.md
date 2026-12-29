# Sovereign Cell Protocol
### An Open, Gradually Built Operational Protocol & Integrated Post-Website Architecture

---

## 1. Abstract

Modern organizational software is trapped between two silos. **Internal operational suites** solve inventory valuation, accounting, orders, and workflows, while **outward websites** (CMS platforms, storefronts, booking widgets, and community portals) sit as disconnected facades glued together with webhooks, duplicate databases, and dead contact forms. Meanwhile, decentralized and local-first ecosystems solve data sovereignty and collaborative text, but stop short of deterministic financial or inventory invariants.

This paper defines the **Sovereign Cell Protocol**: an open, gradual, brand-free protocol with **unbounded app extensibility** that any software—*inside or outside the network*—can speak, where **even a public website is simply a thin app and mostly a live Layer-7 View** over the Space's real operational truth, powered by strict 7-layer separation, **alias-first identity**, composable **Traits**, declarative **Shell & View Specs**, and deterministic **Registers**.

---

## 2. Problem Statement

1. **Fragmentation vs. Monolith Rigidity:** Organizations either stitch together dozens of disconnected tools (duplicating data across accounts, inventory, billing, notes, and websites) or adopt a monolithic suite where fixed module limits and custom overrides break upgrades and trap data behind vendor infrastructure.
2. **The Siloed Website Facade:** Businesses and communities maintain separate CMS/storefront databases that drift out of sync with real stock and schedules, force visitors through dead email forms and separate account logins, and hand buyers lifeless confirmation emails instead of usable records.
3. **Coupled Abstractions & Missing Economic Primitives:** Tightly coupling storage, rules, auth, and UI forces rewrites when going offline or adding AI tools, while CRDT-only local-first stacks silently corrupt economic invariants like physical stock counts or ledger balances.
4. **Premature Identity Coupling:** Embedding external identity, naming, or statutory assumptions into core schemas poisons every downstream app and integration. Core holds only opaque IDs and `@alias` handles; overlays belong strictly in independent edge apps.

> **Core Boundary Invariant:** Core never uses, defines, ships, or supports statutory, legal, or identity-overlay constructs. See [CORE_NOTES.md](CORE_NOTES.md) for the non-negotiable enforcement rule.

---

## 3. Unbounded Protocol Reach & Continuous Velocity

The goal is not a fixed-feature suite with a static module count—it is an **open, continuously expanding operational protocol**, much like Email, HTTP, or Git, usable by an unbounded ecosystem of native apps and external software:

- **In-Network Apps (Open, Unbounded Catalog):** Every new Space boots completely empty (`0` apps installed) and composes any combination of capability-sandboxed apps and starter packs on demand without forking—spanning core primitives (Directory & Handles, Activities, Chat, Shared Notes, Living Website Views, Multi-Device Key Security), five foundational domain cores (Family, Friends & Crew, Tribal Commons, Mutual-Credit Trade, Business Operations with Inventory & Invoicing), and vertical or operational apps (Social Feeds, Barter, Software Projects & Deployments, Tours & Bookings, and any third-party or custom domain package). Adding a new app immediately expands the live catalog, MCP tool surface, and Website View projections with **zero kernel changes**.
- **Out-of-Network Apps & CI Pipelines (External):** Existing e-commerce stores, accounting packages, warehouse scanners, spreadsheets, CLI release pipelines (`scripts/release.mjs`), webhooks, and AI/MCP agents participate via plain HTTP/JSON Intents (`/api/cells/:id/intents` with `Idempotency-Key`, `X-Expected-Seq`, `If-Match`, `dryRun`, and ECDSA signatures), live WebSocket streams (`/ws/cells/:id`), Streamable Push MCP (`/api/cells/:id/mcp` JSON-RPC + SSE), shadow simulations (`/api/cells/:id/dry-run`), stateless multi-hop `scgrant_` capability grants with Scope Lenses, portable `sovereign-cell-bundle/v1` exports, and signed cross-Space Envelopes (`sovereign-cell-envelope/v1`)—with **zero forced migration**.
- **Live Telemetry Over Static Claims:** Because the catalog, schema ontology, and deployment history evolve continuously, Living Website Views compute and publish **live scope and delivery velocity** directly from the running `AppRegistry` and Cell Fact Log—exposing exact real-time counts of registered apps, starter packs, entities, traits, intents/MCP tools, deterministic registers, verified edge releases, 24h/7d shipping cadence, and roadmap phase completion rather than hardcoded prose numbers.

| Horizon | What It Enables | Who Can Use It |
| :--- | :--- | :--- |
| **Immediate Scope (Live & Expanding)** | Empty-first Spaces, open composable app & starter-pack catalog, declarative `ShellDef` View IR + whole-UI App Shells (all-device parity), disposable `UiScope` Lenses, chromeless `/s/:cellId` Living Website Views, keystroke-live notes, deterministic domain registers, WebCrypto ECDSA P-256 `@handle` keys, multi-device pairing (`devices`), opt-in E2EE sealed boxes (`enc:v1:`), multi-hop `did:p256` `scgrant_` Scope Lenses, optimistic `expectedSeq` / `causality` loop guards, shadow `dryRun`, cross-Space Envelopes, automated CI release recording, & live streamable push MCP tools | Households, friend crews, commons stewards, event & tour organizers, makers, businesses, builders & AI agents |
| **Near-Term Scope (Offline & Bridges)** | Optimistic offline intent queueing with IndexedDB snapshots & conflict quarantine, multi-shard mounted workspaces, independent edge-app overlays outside core, and lightweight bridges to external stores, accounting tools, and spreadsheets | Teams keeping existing tools while unifying operational truth across devices |
| **Long-Term Potential (Open Federation)** | Decentralized app & trait registries, threshold multi-sig recovery shards, WASM SQLite full client replicas, and interoperable trade across completely independent software stacks | Any app inside or outside the network exchanging orders, bookings, invoices, stock handoffs & verified records with zero gatekeeper |

---

## 4. Strict 7-Layer Separation & 3-Tier Declarative View Architecture

```text
┌─────────────────────────────────────────────────────────────────────┐
│ 7. HEADLESS RENDERERS     ShellDef Views · /s/:id Sites · Sandbox   │
├─────────────────────────────────────────────────────────────────────┤
│ 6. SYNC & FEDERATION      Keystroke OT · Offline Queue · Envelopes  │
├─────────────────────────────────────────────────────────────────────┤
│ 5. SANDBOXED APPS         Unbounded Catalog · Capability-Scoped     │
├─────────────────────────────────────────────────────────────────────┤
│ 4. PROJECTION & REGISTERS Checkpointed State · Deterministic Folds  │
├─────────────────────────────────────────────────────────────────────┤
│ 3. APPEND-ONLY FACT LOG   SHA-256 + ECDSA Causal Events (SQLite)    │
├─────────────────────────────────────────────────────────────────────┤
│ 2. SCHEMA / ONTOLOGY IR   Entities · Traits · Intents · ShellDefs   │
├─────────────────────────────────────────────────────────────────────┤
│ 1. IDENTITY & ALIASES     @alias Core · did:p256 · scgrant_ · E2EE  │
└─────────────────────────────────────────────────────────────────────┘
```

- **Storage-agnostic & brand-free apps:** Apps declare pure Schema IR, intents, register folds, and `ShellDef` view blueprints—never SQL queries or hardcoded tenant data.
- **3-Tier Unlimited UI Composition:**
  1. **Tier 1 — Declarative `ShellDef` & View Specs (80%):** Tabs, live badges, KPI metric cards, split layouts, entity tables/cards/lanes, and ledger grids declared as pure JSON in `CompiledCellSchema` so any web, mobile, desktop, or AI client can render them without custom DOM code.
  2. **Tier 2 — Custom Interactive Slots (20%):** Domain-specific visual widgets (keystroke OT editors, vote spectrums, bilateral orderbooks, route timelines, spatial canvases) mount cleanly into `kind: "slot"` and `app-slot` stages.
  3. **Tier 3 — Sandboxed Micro-Frontends (`<sc-sandbox-frame>`):** Full-custom HTTPS WebGL, 3D, or bespoke brand surfaces run isolated with deny-by-default intent allowlists.

---

## 5. Living Website Views & Continuous Delivery Velocity Loop

In Sovereign Cell, **a website is not a separate CMS, database, or isolated landing page—it is simply a thin curation app (`site`) and mostly a Layer-7 View** projecting the Space's real operational state at `/s/:cellId`:

| Today's Siloed Website | Sovereign Cell Living Website View (`site`) |
| :--- | :--- |
| **Duplicate CMS & hardcoded marketing counts** that drift out of sync with real capabilities, stock, or releases | **Zero-duplication live View:** Sections (`hero`, `entity-view`, `register-view`, `note-article`, `bento`, `intent-form`, `app-slot`, `custom-frame`) and live `{{catalog.*}}` / `{{velocity.*}}` tokens project real entities, runtime registry scope, keystroke-synced notes, and deterministic registers directly |
| **Dead web forms** (*"Submit form → sends email → staff re-types into back-office"*) | **Direct Protocol Intents & Envelopes:** Visitor actions dispatch real schema-validated Intents (gated by scoped `scgrant_` capability links on locked Spaces) or forward signed Envelopes to a private back-office Space |
| **Siloed logins** & trapped order history on every website | **Bring your own `@handle` & Two-Sided Receipts:** Visitors act as guests or sign with ECDSA `did:p256`, optionally receiving a signed `sovereign-cell-envelope/v1` receipt straight into their own Space |
| **Manual CMS republishing on every deploy** | **Self-Updating Velocity Loop:** Release pipelines (`npm run release`) run verification gates, deploy to the edge, smoke-check health & chain integrity, sync living docs, and post idempotent HTTP Intents—updating release cadence and `/s/:cellId` over WebSockets instantly |

---

## 6. The 5 Universal Kernel Primitives

1. **Identity & Alias (`Principal`, `scgrant_`):** Core identifies peers, spaces, accounts, and items exclusively via opaque IDs and short `@alias` or `#handle` values, backed by non-extractable WebCrypto ECDSA P-256 signing keys (`did:p256:...`), multi-device endpoint approval/revocation, opt-in ECDH+AES-256-GCM sealed boxes (`enc:v1:`), and stateless multi-hop `scgrant_` capability grants carrying declarative Scope Lenses. **Core Boundary Invariant:** external identity or statutory constructs are never supported in core—they belong strictly in independent edge apps outside core.
2. **Entity & Trait (`Entity`, `Trait`):** Entities represent core records; composable Traits (including wildcard `*` extensions like `activity.trackable`, `chat.discussable`, and `site.publishable`, plus polymorphic `refTrait` pointers like `trade.participant`) let independent apps extend shared entities without forking or colliding.
3. **Intent & Fact (`Intent`, `Event`):** Every state change enters as a validated, idempotent, optionally ECDSA-signed Intent. Accepted Intents append as immutable, SHA-256 hash-chained Events in the Cell's portable append-only log.
4. **Deterministic Register (`Register`):** Pure fold functions ordered by `(effectiveDate ASC, seq ASC)` with incremental 20-event checkpoints maintain operational truth—stock quantities, weighted-average costs, mutual-credit clearing, quorum governance, tour capacity, publication bindings, deployment rollouts, and cashflow balances.
5. **Envelope (`Envelope`):** Signed, schema-typed cross-Space messages (`sovereign-cell-envelope/v1`) translate records across spaces—turning a buyer's order or website action directly into a supplier's validated draft record and returning a verified receipt to the buyer's Space.

---

## 7. Dual-Consistency Model

| Domain | Mechanism | Behavior Across Devices |
| :--- | :--- | :--- |
| **Collaborative Notes & Website Specifications** | **TP1-convergent Keystroke OT patch stream (`live_drafts`)** | Instant keystroke convergence across workspace editors and live Website Views before saving a permanent snapshot |
| **Stock, Mutual Credit, Governance & Rollout Ledgers** | **Single-writer Fact Log + Checkpointed Deterministic Registers** | Exact replay ordered by `(effectiveDate, seq)` with `O(1)` delta event broadcasts |

---

## 8. Gradual 5-Phase Architecture Progression

| Phase | Architectural Capability | Status |
| :--- | :--- | :--- |
| **1. Kernel & Open IR** | Empty-first `const`-generic Schema IR (`Entities`, `Traits`, `Intents`, `Registers`, `ShellDefs`, `AppScopeManifest`), SHA-256 Fact Log, Checkpointed Engine, Scope Lenses & typed capability-sandboxed app registry | Live & Expanding |
| **2. Headless Renderers & Living Sites** | Universal `ShellDef` renderer, whole-UI App Shells (all-device parity), disposable `UiScope` Lenses, chromeless `/s/:cellId` Website Views, `<sc-sandbox-frame>`, keystroke OT & live streamable push MCP | Live & Expanding |
| **3. Multi-Cell, CI & Bridges** | Isolated SQLite-DO-per-Cell hosting, composable Starter Packs, multi-shard mounting, shadow `dryRun`, local Node dev server, protocol-native `npm run release` pipeline & HTTP/WS/SSE APIs | Live & Expanding |
| **4. Local-First Edge Sync** | IndexedDB snapshot cache, optimistic offline Intent queue with `expectedSeq` / `409` conflict quarantine (WASM SQLite full client replica next) | Live (v1) |
| **5. Open Protocol Federation** | WebCrypto ECDSA `did:p256` keys, multi-device trust (`devices`), E2EE `enc:v1:`, multi-hop `scgrant_` attenuation, `causality` loop guards & signed Cross-Space Envelopes | Live (v1) |

---

## 9. Key Engineering Risks & Mitigations

- **Register replay & broadcast cost:** Incremental 20-event SQLite projection checkpoints paired with `O(1)` delta WebSocket broadcasts keep projection, chain verification, and real-time sync fast as histories grow.
- **Schema evolution & app lifecycle:** Causal `kernel.installApp` / `kernel.uninstallApp` events preserve historical facts losslessly across app uninstalls and reinstalls.
- **Key loss & compromised endpoints:** The `devices` app enables multi-device pairing with pending-to-trusted peer approval and one-click endpoint revocation, severing revoked sessions while preserving historical signatures.
- **Capability & boundary isolation:** Kernel field-level sandboxing restricts extension apps strictly to their own `traitExtensions` fields, `scgrant_` tokens scope public website visitors strictly to allowed Intents, and `<sc-sandbox-frame>` enforces HTTPS origins and deny-by-default intent allowlists for custom UIs.

---

## 10. Positioning Against Prior Art & Conclusion

| Category | Strength Adopted | Gap Closed |
| :--- | :--- | :--- |
| **All-in-One & Plugin ERPs** | Composable traits, first-class ledgers & declarative `ShellDef` views | Replaces fixed monoliths with empty-first open protocol, alias-only core, field sandbox & portable Cells |
| **CMS & E-Commerce Website Builders** | Themed pages, storefronts & custom brand embeds | Eliminates separate CMS databases, dead forms, isolated landing pages & login silos—websites are live Layer-7 Cell Views |
| **Local-First Apps** | User-owned data & real-time multi-device UX | Adds deterministic economic & governance Registers across any domain app |
| **Sovereign Nodes & Social Protocols** | Decoupled repos, cryptographic keys & sovereign nodes | Extends open signed federation from posts/notes to storefronts, bookings, orders, invoices & mutual credit |

Ultimately, this is an **open protocol, not a walled garden or fixed-module suite**. Any native app inside the network—or any existing tool, CI pipeline, or visitor outside it—can participate using opaque IDs, `@alias` handles, cryptographically verified events, living Website Views, and deterministic ledgers.

---

## Companion Architecture Documents

- [ARCHITECTURE_RULES.md](ARCHITECTURE_RULES.md) — Machine-enforced anti-collapse, host freeze, and layer-purity rules.
- [CORE_NOTES.md](CORE_NOTES.md) — Non-negotiable Core Boundary Invariant.
- [docs/SCOPES.md](docs/SCOPES.md) — Four-layer scope model, `ScopeLensSpec` attenuation, `UiScope` lifecycle, and tracked abstraction audit.
- [docs/UX_CONGRUENCY.md](docs/UX_CONGRUENCY.md) — All-device UX invariants and prioritized usability roadmap.
- [docs/WEB_MIGRATION.md](docs/WEB_MIGRATION.md) — Living web surface congruency matrix and external site migration playbook.

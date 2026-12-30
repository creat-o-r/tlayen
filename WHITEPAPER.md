# Sovereign Cell Protocol
### A Resilient, Endlessly Functional, Interoperable Operational Protocol & First-Class Multi-Cell View Architecture

---

## 1. Abstract

Modern organizational software is trapped between two silos. **Internal operational suites** solve inventory valuation, accounting, orders, and workflows, while **outward websites** (CMS platforms, storefronts, booking widgets, and community portals) sit as disconnected facades glued together with webhooks, duplicate databases, and dead contact forms. Meanwhile, decentralized and local-first ecosystems solve data sovereignty and collaborative text, but stop short of deterministic financial or inventory invariants—or lock data behind single-provider runtimes.

This paper defines the **Sovereign Cell Protocol**: an open, brand-free, host-agnostic operational protocol built on a **layered, log-first database architecture** that separates *truth*, *durability*, *compute*, *views*, and *exchange*:

- **Cells are sovereign truth & trust boundaries**—each holding an immutable, content-addressed **Merkle DAG Fact Log** (`parents[]`, `schemaVersion`, `payloadDigest`) with deterministic **Registers**, opt-in **CRDT** fields, per-subject **crypto-shredding**, and survivable multi-provider **sealed segments**.
- **Websites and workspaces are first-class Experience Views across *any* set of Cells**—projecting 1 to ~20 Cells directly via a declarative **`MountGraph`**, or 20 to 100,000+ Cells via **Disposable Network `AppView`** indexers, down to **micro-level UX granularity** (individual fields, single derived metrics, single scoped buttons, and live keystrokes).
- **SQLite is a pluggable local adapter, not the protocol**—the pure TypeScript kernel contains zero SQL, cloud, HTTP, or DOM imports, running identically across edge Durable Objects, persistent self-hosted Node SQLite, and browser WASM SQLite.

---

## 2. Core Design Pillars & Problem Statement

No single monolithic database achieves maximum durability, unlimited functionality, and total interoperability simultaneously without trade-offs. Physical latency limits, storage economics, and distributed-systems laws (CAP/PACELC) require separating concerns cleanly:

| Goal | Failure Mode in Traditional Stacks | Sovereign Cell Architectural Countermeasure |
| :--- | :--- | :--- |
| **Indestructible** | Single-region disk loss, silent bit-rot, accidental `DROP`/overwrite, single-vendor lock-in | Content-addressed Merkle DAG Fact Log (`parents[]`, `payloadDigest`) + sealed Merkle segments + multi-provider async replication (`ArchiveSink`) + Reed-Solomon erasure coding + autonomous bit-rot scrubbing |
| **Endlessly functional** | Rigid schemas, downtime migrations, monolithic suites, single-engine bottlenecks | Empty-first composable **Schema IR** (Entities, Traits, Versioned Intents + Upcasters) + deterministic `(effectiveDate, seq)` Registers + opt-in CRDTs + disposable **Projection Indexers** (SQLite FTS5, Parquet/OLAP, Vector, Graph) |
| **Completely interoperable** | Proprietary binary formats, siloed websites, ORM lock-in, brittle ETL | Plain HTTP/JSON Intents, WebSockets, Streamable Push MCP, signed Cross-Space Envelopes, cursor-resumable CDC firehoses, JSON-LD/RDF, and typed Parquet/Arrow/SQLite snapshots |
| **Sovereign & composable UX** | Separate CMS databases, dead forms, all-or-nothing sharing | **Experience Views** over any combination of full or partially-mounted Cells via algebraic `ScopeLens` masks (`fields`/`excludeFields`, `register-only`, `window`) and unified Intent-or-Envelope write routing |

> **Core Boundary Invariant:** Core never uses, defines, ships, or supports statutory, legal, or identity-overlay constructs. Core holds only opaque IDs and `@alias`/`#handle` references; overlays belong strictly in independent edge apps outside core. See [CORE_NOTES.md](CORE_NOTES.md).

---

## 3. Unbounded Protocol Reach & Distribution Topologies

The goal is an **open, continuously expanding operational protocol**—like Email, HTTP, or Git—usable by an unbounded ecosystem of native apps and external software across **any distribution topology**:

| Distribution Pattern | How Sovereign Cell Runs It | Physical Boundary / Trade-Off |
| :--- | :--- | :--- |
| **Single-device / fully offline** | `CellEngine` on local `node:sqlite` or browser WASM SQLite + OPFS; zero cloud required | Survives device loss once synced to a peer device or `ArchiveSink` |
| **Multi-device household / team sync** | Home Identity Cell + paired `did:p256` subkeys syncing over edge DO, self-hosted Node, or relay | Offline `crdt` edits auto-merge via DAG merge frames; offline `causal` ledger edits sync or surface `409` for 1-click resolution |
| **Multi-cloud / multi-jurisdiction survival** | Fast local ACID commits + async `ArchiveSink` fan-out (R2 + S3/B2 + local/cold FS) + Reed-Solomon $k$-of-$n$ shards + scrubber | Small async replication window (seconds) to keep local writes fast |
| **Cross-Cell collaboration (2–20 Cells)** | Direct **`MountGraph`** via `ViewKernel` with partial `ScopeLens`, live lensed WS deltas, cross-Cell joins & rollups, and Intent-or-Envelope writes | No atomic cross-Cell 2PC locks; cross-boundary exchanges are async Sagas (signed Envelope → receipt / compensating intent) |
| **Massive public network / marketplace (20–100k+ Cells)** | **Disposable Network `AppView`** indexers follow Cells' signed lensed CDC firehoses into SQLite/DuckDB/FTS5/Parquet; writes still go directly to authoritative Cells | Eventual index lag (ms–sec), smoothed by client optimistic/read-your-writes overlays and origin signature proofs |
| **Air-gapped / rural / sneakernet mesh** | Move sealed content-addressed segments (`sovereign-cell-segment/v1`) or parity shards over USB/LAN/Git; verify Merkle + ECDSA proofs; CRDT slices auto-merge | Concurrent air-gapped edits to the same economic ledger reconcile explicitly via backorder/adjustment events |
| **Zero-knowledge / blind-relay E2EE** | Events encrypted under rotatable Cell DEK epoch; hashes & signatures verify over ciphertext + `parents[]`; relays never see plaintext | Untrusted cloud `AppView`s cannot index blind ciphertext—private cross-Cell search runs on-device (WASM SQLite) or on a user-trusted bridge |
| **Out-of-network tools & CI** | Read via HTTP/JSON, MCP, JSON-LD, CDC, Parquet/Arrow/SQLite; write via idempotent HTTP Intents (`Idempotency-Key`, `X-Expected-Seq`, `If-Match`, `dryRun`) or signed Envelopes | Legacy systems translate into Intents via lightweight bridges |

- **Live Telemetry Over Static Claims:** Living Website Views compute and publish **live scope and delivery velocity** directly from the running `AppRegistry` and Cell Fact Log—exposing exact real-time counts of registered apps, starter packs, entities, traits, intents/MCP tools, deterministic registers, verified releases, and shipping cadence rather than hardcoded prose numbers.

---

## 4. Strict 7-Layer Separation & 6-Engine Pure Micro-Kernel

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ 7. HEADLESS SURFACES & INTEROP  MountGraph Sites · AppViews · MCP · CDC │
├─────────────────────────────────────────────────────────────────────────┤
│ 6. SYNC, FABRIC & FEDERATION    ArchiveSink · Erasure Shards · Envelopes│
├─────────────────────────────────────────────────────────────────────────┤
│ 5. SANDBOXED APPS               Unbounded Catalog · Upcasters · Transl. │
├─────────────────────────────────────────────────────────────────────────┤
│ 4. COMPUTE & DISPOSABLE INDEXES Causal Registers · CRDTs · FTS5/Parquet │
├─────────────────────────────────────────────────────────────────────────┤
│ 3. IMMUTABLE MERKLE DAG LOG     parents[] · payloadDigest · shred:v1:   │
├─────────────────────────────────────────────────────────────────────────┤
│ 2. SCHEMA / ONTOLOGY IR         Entities · Traits · Intents · ViewSpecs │
├─────────────────────────────────────────────────────────────────────────┤
│ 1. IDENTITY & CAPABILITIES      @alias Core · did:p256 · scgrant_ · E2EE│
└─────────────────────────────────────────────────────────────────────────┘
```

### The 6 Pure Micro-Kernel Engines (`src/kernel/*` — Zero SQL, Cloud, HTTP, or DOM Imports)
1. **`FactLog` (Merkle DAG + Digest + Segments):** Content-addressed signed frames (`parents[]`, `schemaVersion`, `payloadDigest`, optional `enc:v1:` / `shred:v1:` / blind-relay ciphertext) packed into binary Merkle-rooted sealed segments (`sovereign-cell-segment/v1`).
2. **`SchemaIR` (Open Ontology + Upcasters):** Declarative Entities, composable Traits (including `*` wildcards and `refTrait` polymorphism), versioned Intents + pure `upcastEvent` pipelines, per-entity consistency (`causal` vs `crdt`), and declarative `ShellDef` / `ExperienceViewSpec` blueprints.
3. **`CellEngine` (Strictly Sandboxed Reducer):** Write-serialized dispatch pipeline, immutable read sandbox, deterministic `(effectiveDate ASC, seq ASC)` Registers, CRDT merge reducers, shadow `dryRun` simulations, and disposable `ProjectionIndexer` hooks.
4. **`Capability & ScopeLens` (Algebraic Partial-Slice Engine):** Stateless multi-hop `scgrant_` capability chains (`<=4` hops) carrying monotonic `ScopeLensSpec` filters (`cells`, `peers`, `entities`, `withTraits`, `registers`, `intents`, `scopeRefs`, rich `where` predicates, **`fields` / `excludeFields` masks**, and mount modes `full` | `projection-only` | `register-only` | `window`).
5. **`ViewKernel` & `MountGraph` (First-Class Multi-Cell Experience Engine):** Declarative **Experience Views** defined over *any* 1..N mounted Cells using symmetric `@cell::entity::id` URIs, cross-Cell virtual joins & register rollups, graceful per-mount degradation (`live` | `cached-offline` | `restricted` | `unreachable`), unified Intent-vs-Envelope write routing, and seamless scaling from direct `MountGraph` (1–20 Cells) to Disposable Network `AppView` indexers (20–100k+ Cells).
6. **`RuntimePorts` (Zero Lock-In):** Pure interfaces for `FactLogStore`, `ShredKeyStore`, `ArchiveSink`, `ProjectionIndexer`, `EnvelopeTransport`, and `EffectDispatcher` so Cloudflare Durable Objects, Node `node:sqlite`, browser WASM SQLite, R2/S3/B2, Reed-Solomon cold archives, and cross-host HTTPS federation swap cleanly with zero kernel edits.

---

## 5. Living Website Views & Micro-Level UX Granularity

In Sovereign Cell, **a website is never a separate CMS or isolated database—it is a first-class Experience View over one or many mounted Cells**, projecting truth cleanly down to **micro-level UX granularity**:

| Granularity Level | Mechanism | Real-World UX Example |
| :--- | :--- | :--- |
| **Whole Multi-Cell Site** | `ExperienceViewSpec` + Edge SSR `#sc-initial-state` + JSON-LD | One instant-paint URL (`/s/:cellId` or custom domain) seamlessly unifying a tour hub, independent host farm Cells, and the visitor's own Cell |
| **Section / Widget** | Declarative `site.section` + `MountSpec` aliases | Hero from `@brand`, live stock from `@warehouse`, reviews from `@community`, and pass details from `@me` on one page |
| **Single Record** | `scopeRefs` + `[[embed:@cell::entity::id]]` | Live transclusion of one stop, order, or note inline inside any chat, document, or webpage |
| **Individual Field** | `ScopeLensSpec` `fields` / `excludeFields` masks | Public visitors see title, dates, and photo; confirmed guests unlock `arrivalSecrets` and `gateCode` **in-place on the same card**; stewards see settlement fields—zero duplicate tables |
| **Single Derived Metric** | `mode: "register-only"` partial mount | Live `"4 seats left"`, `"In Stock"`, or `"Quorum 7/9"` badge with **zero exposure** of underlying records or raw events |
| **Single Micro-Action** | `WriteRouteSpec` + `intents` lens | One scoped `"Book"` or `"Approve"` button dispatching a direct signed Intent when writable or a signed Envelope + two-sided receipt across trust boundaries |
| **Contextual Record Drawer** | Generic trait & channel provider hooks | Clicking any record opens one quiet drawer unifying Comments + Scoped Chat + Contextual Email (`mail`) + Activities; uninstalling any channel removes it cleanly |
| **Per-Field Keystrokes & Slice Status** | Persisted OT / CRDT + per-mount availability | Character-level live editing with peer carets on collaborative fields; if 1 of 8 mounted Cells goes offline, only that card shows a quiet `cached` / `offline` micro-pill |

- **3-Tier Unlimited UI Composition:**
  1. **Tier 1 — Declarative `ShellDef` & View Specs (80%):** Tabs, live badges, KPI strips, split layouts, entity tables/cards/lanes, and ledger grids declared as pure JSON in `CompiledCellSchema`.
  2. **Tier 2 — Custom Interactive Slots (20%):** Domain widgets (OT/CRDT editors, vote spectrums, route timelines, spatial canvases) mounting cleanly into `kind: "slot"` and `app-slot` stages with `AbortSignal`-disposed `mountUi(scope)`.
  3. **Tier 3 — Sandboxed Micro-Frontends (`<sc-sandbox-frame>`):** Full-custom HTTPS WebGL/3D/brand surfaces isolated with deny-by-default intent allowlists.

---

## 6. Dual-Consistency Model & Unavoidable Trade-Offs

| Domain | Mechanism | Behavior Across Devices & Partitions |
| :--- | :--- | :--- |
| **Collaborative Notes, Drafts & Opt-In Metadata** | **Persisted Keystroke OT / Encrypted CRDTs (`consistency: "crdt"`)** | Instant keystroke convergence and lock-free offline branch merging via Merkle DAG merge frames (`parents: [headA, headB]`) |
| **Stock, Mutual Credit, Governance, Bookings & Rollout Ledgers** | **Causal Fact Log + Checkpointed Deterministic Registers (`consistency: "causal"`)** | Exact replay ordered by `(effectiveDate ASC, seq ASC)`, optimistic `expectedSeq`/`If-Match` preconditions, `409` conflict quarantine, and compensating intents |

### How the 3 Unavoidable Database Trade-Offs Are Addressed
1. **Latency vs. Survival:** Local commits stay fast on the primary host (DO SQLite or local `node:sqlite`), while sealed Merkle segments replicate asynchronously via `ArchiveSink` to independent cloud providers (R2, S3/B2 SigV4) and Reed-Solomon cold archives, healed continuously by an autonomous bit-rot scrubber.
2. **Immutability vs. Compliance (Privacy Erasure):** History is never rewritten or rebased. Legal erasure uses **per-subject crypto-shredding** (`shred:v1:` AES-256-GCM envelopes backed by an external mutable `ShredKeyStore` outside the immutable log) plus `payloadDigest` detachment and append-only tombstoned archive views—destroying the subject's DEK permanently erases plaintext while keeping `verifyChain()` 100% valid.
3. **Schema Drift:** Every event carries an explicit `schemaVersion`, apps pin versions causally via `kernel.installApp`, and pure `upcastEvent` pipelines + automated compatibility checks keep decades-old logs replayable across evolving apps without mutating historical facts.

---

## 7. Clean-Slate 5-Milestone Progression

| Milestone | Architectural Scope | Status |
| :--- | :--- | :--- |
| **M1. Clean-Slate 6-Engine Micro-Kernel** | Canonical Merkle-DAG `FactLog` (`parents[]`, `schemaVersion`, `payloadDigest`), sealed Merkle segments, `shred:v1:` per-subject crypto-shredding, lean sandboxed `CellEngine`, `upcastEvent`, algebraic `ScopeLens` (`fields`/`excludeFields`, `register-only`, `WhereOp`), first-class `ViewKernel` / `MountGraph`, `"public-read"` mode, write-serialized `CellCoordinator`, `POST /import`, and persistent `node:sqlite` local host | **In Progress (Slice 1A Live)** |
| **M2. Survivable Storage Fabric** | `ArchiveSink` async multi-provider fan-out (R2 + S3/B2 SigV4 + local/cold FS), Reed-Solomon $k$-of-$n$ erasure-coding & zero-cloud recovery CLI, autonomous bit-rot scrubber/auto-healer, tombstoned delete guard, and Shamir `M-of-N` key recovery | Planned |
| **M3. Clean-Slate Host, Multi-Cell Web & Identity** | Modular split host shell, mandatory `mountUi(scope)` across UI modules, synchronous `#sc-initial-state` hydration, canonical `/s/:cellId(/:slug)` & custom-domain URLs, JSON-LD SSR, Visual Site Studio & External Web Importer, Home Identity Cell + server-verified WebAuthn Passkeys + `mail` Edge OTP | Partially Live (Edge SSR & `mail` v1 live) |
| **M4. Full WASM Replica, CRDTs, Blind-Relay E2EE & Federation** | Browser WASM SQLite + OPFS running `CellEngine` locally, CRDT DAG merge frames + generic `(entityId, recordId, field)` live collaboration, opt-in whole-log `encrypted-relay` E2EE + MLS/TreeKEM group epochs, Register Checkpoint Rollups, and cross-host `.well-known` HTTPS federation | Foundations Live (OT, `enc:v1:`, Envelopes, Offline Queue v1) |
| **M5. Disposable Indexers, Network `AppView`, Universal Interop & AI** | Pluggable `ProjectionIndexer` (materialized SQLite + FTS5, typed Parquet/Arrow/SQLite snapshots, Vector/Graph via cursor CDC), **Disposable Network `AppView`** firehose aggregators (20–100k+ Cells), JSON-LD/RDF API, durable Effect/Webhook Bridges, declarative Agent Reactors, and content-addressed WASM/Isolate dynamic apps | Foundations Live (Streamable Push MCP, `dryRun`, Causality) |

---

## Companion Architecture Documents

- [ARCHITECTURE_RULES.md](ARCHITECTURE_RULES.md) — Machine-enforced anti-collapse, host freeze, and layer-purity rules.
- [CORE_NOTES.md](CORE_NOTES.md) — Non-negotiable Core Boundary Invariant.
- [docs/SCOPES.md](docs/SCOPES.md) — Four-layer scope model, `ScopeLensSpec` attenuation, `MountGraph` / `AppView` boundaries, and tracked abstraction audit.
- [docs/UX_CONGRUENCY.md](docs/UX_CONGRUENCY.md) — All-device UX invariants and prioritized usability roadmap.
- [docs/WEB_MIGRATION.md](docs/WEB_MIGRATION.md) — Multi-Cell Living Web congruency matrix and external site migration playbook.

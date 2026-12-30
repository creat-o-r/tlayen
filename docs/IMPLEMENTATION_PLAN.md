# Clean-Slate Ultimate Architecture & Implementation Plan
### 6-Engine Pure Micro-Kernel · First-Class Mounted Experience Views · 5-Layer Indestructible Database

> **Clean-Slate Premise:** Zero live users, zero production Cells to migrate. We lock down the **one canonical, zero-debt protocol from genesis** while executing in **5 always-green vertical milestones** (`npm run check` passes at every slice).
>
> **Reconciled Sources:** All 19 sessions in [CHATS_CONTEXT.md](../CHATS_CONTEXT.md), [WHITEPAPER.md](../WHITEPAPER.md), [ARCHITECTURE_RULES.md](../ARCHITECTURE_RULES.md), [CORE_NOTES.md](../CORE_NOTES.md), [docs/SCOPES.md](../docs/SCOPES.md), [docs/UX_CONGRUENCY.md](../docs/UX_CONGRUENCY.md), [docs/WEB_MIGRATION.md](../docs/WEB_MIGRATION.md), and the 5-Layer Resilient, Endlessly Functional, Interoperable Database Architecture.

---

## 1. Non-Negotiable Laws & Explicit Non-Goals

1. **Core Boundary Invariant ([CORE_NOTES.md](../CORE_NOTES.md)):** Opaque IDs and `@alias`/`#handle` only. Zero `person`, `personal`, `name`, `legal`, `legalName`, `citizen`, `resident`, or `corporation` in Core or catalog apps (statutory overlays live strictly in external edge apps).
2. **Cells = Sovereign Truth; Experience Views = First-Class Projections Across *Any* Cells:** Websites, storefronts, portals, dashboards, and workbenches are declarative **View Specs over a `MountGraph`** of 1..N full or partially-mounted Cells. Single-Cell workspaces are simply `mounts.length === 1`.
3. **SQLite Is a Pluggable Local Adapter, Not the Protocol:** `src/kernel/*` has **zero SQL, cloud, HTTP, or DOM imports**. SQLite is used strictly as a local ACID log container (`FactLogStore`), an optional disposable local index (`FTS5`/B-tree), and a read-only export format.
4. **Absolute Fact Log Immutability:** Never rewrite or rebase committed history. Retractions/archives are append-only intents; legal/privacy erasure uses **`payloadDigest` + per-subject crypto-shredding (`shred:v1:`)** with 100% intact Merkle DAG verification.
5. **Dual-Consistency Model:** Economic/inventory/governance ledgers stay strictly causal (`(effectiveDate ASC, seq ASC)` deterministic registers + optimistic preconditions / compensating intents). Collaborative text & metadata opt into CRDTs with automatic DAG merge frames.
6. **Zero Feature Collapse & "Conventions, Not Walls":** Domain features live in Layer-5/7 apps; generic capabilities are extracted as minimal ports/primitives; zero vendor lock-in (Cloudflare DO, Node `node:sqlite`, and Browser WASM SQLite are peers).
7. **Explicit Non-Goals (Never Build):** No browser fingerprinting, no Chrome/OS email snooping, no IP geolocation/impossible-travel tracking, no logging reads/connects into the immutable Fact Log, and no hardcoded app IDs in kernel or runtime.

---

## 2. Clean-Slate Deletions (Zero Legacy Baggage)

Because there are zero live Cells, we cut these immediately in Milestone 1 / Milestone 3 instead of maintaining compatibility shims:

| Legacy Artifact / Coupling | Clean-Slate Replacement |
| :--- | :--- |
| [src/kernel/legacy-migration.ts](../src/kernel/legacy-migration.ts) & `ensureLegacyLogReconciled()` | **Delete.** Every Cell starts on the canonical Event Frame from event #1. |
| SQLite `ALTER TABLE` rename shims (`actor_name`, `title`) in [sqlite-store.ts](../src/runtime/sqlite-store.ts#L536-L594) | **Additive migrations restored (`d057cea`).** Safe `ensureColumn()` guards preserve upgrades for pre-v2 SQLite files before partial-index creation. |
| Hardcoded `core.contact` checks ([engine.ts](../src/kernel/engine.ts#L620-L632), [L1068-L1160](../src/kernel/engine.ts#L1068-L1160), [L1281-L1421](../src/kernel/engine.ts#L1281-L1421)) & `kernel.configureUi` ([L1578-L1654](../src/kernel/engine.ts#L1578-L1654)) | **`core.contact` extracted (Pass 3).** `kernel.configureUi` still remains in `KERNEL_INTENTS` (`ir.ts`/`engine.ts`). |
| Hardcoded domain switch in [envelope.ts](../src/kernel/envelope.ts#L229-L448) & `SAFE_ENVELOPE_INTENTS` in [cell-do.ts](../src/runtime/cell-do.ts#L249-L260) | **Done (Pass 5).** Circle-0 exception deleted; every app declares `AppPackage.envelope` translators/handlers. |
| `"open"` anonymous-admin default & `?token=` query-string auth | **Deferred (compatibility).** `"open"` default (`sqlite-store.ts`, `standalone-host.ts`, `auth-routes.ts`) and 15 `?token=` sites remain active until explicitly flipped. |
| Monolithic 4k-LOC [cell-do.ts](../src/runtime/cell-do.ts) + duplicated [dev-local.mjs](../scripts/dev-local.mjs) | **Partially done.** `dev-local.mjs` is now a thin adapter over `standalone-host.ts` + shared `ws-protocol.ts`; `CellCoordinator` extraction from `cell-do.ts` (`3,825` LOC) / `standalone-host.ts` (`2,721` LOC) remains open. |
| Monolithic 633 KB [public/app.js](../public/app.js), eager globals, `.record-mail-*` in [styles.css](../public/styles.css#L7776-L7805), [public/tour.html](../public/tour.html), and `?cell=` URL resets | **Partially done.** `public/tour.html` deleted (`301` → `/s/tour`), `17/17` app UIs migrated to `mountUi(scope, scopedUi)`; `public/app.js` (`15,658` LOC / `647 KB`, `277` cross-app refs) & `styles.css` (`67` app selectors) remain open. |

---

## 3. The 6-Engine Clean-Slate Micro-Kernel Specification

```mermaid
flowchart TD
    subgraph K["src/kernel/ — 100% Pure TypeScript (Zero SQL, Cloud, HTTP, DOM)"]
        E1["1. FactLog Engine<br/>Merkle DAG · payloadDigest · shred:v1 · Segments"]
        E2["2. SchemaIR Engine<br/>Open Fields · Traits · Versioned Intents · Upcasters"]
        E3["3. CellEngine<br/>Strict Sandbox · Causal Registers · CRDT Reducers"]
        E4["4. ScopeLens & Capability Engine<br/>Multi-Hop scgrant_ · Field Masks · Mount Modes"]
        E5["5. ViewKernel & MountGraph<br/>Multi-Cell Slices · Joins · Rollups · Write Routing"]
        E6["6. RuntimePorts<br/>Store · Archive · ShredKey · Indexer · Transport"]
    end

    subgraph R["src/runtime/ & External Adapters (Swappable, Zero Lock-In)"]
        DO["Cloudflare DO SQLite"]
        NODE["Node 22 node:sqlite"]
        WASM["Browser WASM SQLite + OPFS"]
        ARC["R2 + S3/B2 SigV4 + Local FS + Reed-Solomon"]
        IDX["SQLite FTS5 + Parquet/Arrow + Vector/Graph"]
        FED["HTTPS/DID Envelopes + MCP + Cursor CDC + JSON-LD"]
    end

    E5 --> E4
    E4 --> E3
    E3 --> E2
    E3 --> E1
    E1 --> E6
    E3 --> E6
    E5 --> E6
    E6 --> DO
    E6 --> NODE
    E6 --> WASM
    E6 --> ARC
    E6 --> IDX
    E6 --> FED
```

### Engine 1: Canonical `FactLog` (`src/kernel/fact-log.ts` + `src/kernel/segments.ts`)
One unified, content-addressed Merkle DAG event frame from genesis:

```ts
export interface StoredEvent {
  seq: number;                          // Local monotonic arrival order on this replica
  id: string;                           // Globally unique event ID (UUIDv7 / server-generated)
  cellId: string;
  intentId: string;
  appId: string;
  schemaVersion: number;                // Explicit intent schema version for deterministic upcasting
  effectiveDate: string;                // YYYY-MM-DD (bitemporal economic ordering)
  createdAt: string;                    // ISO-8601 UTC timestamp
  hlc?: string;                         // Hybrid Logical Clock for CRDT tie-breaking
  actorId: string;                      // did:p256:... or opaque system actor
  actorAlias: string;                   // @alias / #handle
  actorPubKey?: string;                 // p256_...
  actorSig?: string;                    // ECDSA P-256 signature over canonical claim
  idempotencyKey?: string;
  causality?: EventCausality;           // correlationId, parentEventId, hopDepth, agentId
  parents: string[];                    // Merkle DAG parent hashes (["GENESIS"] for root; >=2 on merge)
  payloadDigest: string;                // sha256(canonicalJson(payload)) — survives payload shredding/detachment
  payload: Record<string, unknown> | null; // Plaintext, enc:v1:, shred:v1:, or blind-relay ciphertext (null if detached)
  encryption?: {
    mode: "none" | "field-sealed" | "subject-shred" | "blind-relay";
    epoch?: string;
    shredKeyIds?: string[];
  };
  hash: string;                         // sha256(canonicalJson({ ...header, parents, payloadDigest }))
}
```

- **Why `hash` covers `payloadDigest` + `parents[]`:**
  1. Single-writer Cells have `parents: [lastHash]` (O(1) chain); multi-writer offline branches merge naturally via `parents: [headA, headB]`.
  2. Crypto-shredding a `shred:v1:` key or detaching a tombstoned payload **never breaks `verifyChain()`**, because `hash` commits to `payloadDigest`.
  3. Blind-relay E2EE verifies `hash` and `actorSig` over ciphertext with zero server decryption keys.
- **Sealed Content-Addressed Segments (`segments.ts`):** Every $N$ events (e.g., 500–1,000) or on flush, pack immutable event ranges into canonical NDJSON blobs with a binary **Merkle tree root**, SHA-256 `cid`, and signed `SegmentManifest` chaining `prevManifestCid`.

---

### Engine 2: Open `SchemaIR` & Upcasters (`src/kernel/ir.ts` + `src/kernel/compose.ts`)
- **Richer, extensible field types:** Keep existing types + add `"handle"` (with `handlePrefix: "@" | "#"`, `multiple?: boolean`), `"list"` (typed array items), `"struct"` (nested sub-objects, e.g. multi-line invoice items), `"blobRef"` (content-addressed media reference), and `"custom"` (codec-validated).
- **Per-entity consistency declaration:** `consistency?: "causal" | "crdt"` (defaults to `"causal"` so economic/inventory/governance entities remain strictly deterministic; notes/metadata/tags can opt into `"crdt"`).
- **Declarative Schema Evolution:** Every `AppPackage` declares `intentVersions?: Record<string, number>` and pure `upcastEvent?(event: StoredEvent): StoredEvent`, verified by a compile-time/CI **Schema Compatibility Classifier**.
- **Zero UI/Core leakage:** Remove `kernel.configureUi` from `KERNEL_INTENTS` (UI preferences live in a lightweight View/Studio app or Layer-7 `ViewSpec`); keep `KERNEL_INTENTS` strictly to `kernel.installApp`, `kernel.uninstallApp`, and `kernel.recordRollup`.

---

### Engine 3: Lean, Strictly Sandboxed `CellEngine` (`src/kernel/engine.ts`)
- **Shrinks from ~2,100 LOC to ~700 LOC** by removing all hardcoded `core.contact` and `kernel.configureUi` branches:
  - Identity/handle uniqueness & key posture plug in via generic `AppRuntimeHandler` hooks (`contributeHandleKeys`, `resolveHandleRef`, `guardIntent`, `isBootstrapRequest`) and `CellEngineOptions.keyPostureProviders`.
- **Immutable Sandbox Read Context:** `createSandboxedContext` exposes read-only frozen/cloned entity lookups (`getEntity(entityId, id)`, `listEntities(entityId)`) instead of raw mutable `baseCtx.entities`.
- **Blocked Client `__eventId`:** Only trusted internal/seed callers may pass an explicit `eventId` via `DispatchIntentRequest.internalEventId`; external `payload.__eventId` is stripped/rejected.
- **Deterministic Pipeline:** `WriteMutex → Idempotency → Optimistic Preconditions (expectedSeq / expectedHeadHash) → Causality Guard → ScopeLens Check → Schema Validation & Ref Verification → ECDSA Signature Verification → App/Core Guards → Append DAG Frame → Incremental Projection + Disposable Indexers`.

---

### Engine 4: Algebraic `ScopeLens` & Partial-Slice Engine (`src/kernel/lens.ts` + `src/kernel/access.ts`)
Upgrades [`ScopeLensSpec`](../src/kernel/lens.ts#L13-L24) so **any fraction of a Cell**—from a single aggregated counter to a filtered multi-entity subgraph—can be safely mounted and streamed:

```ts
export type WhereOp =
  | { eq: string | number | boolean }
  | { ne: string | number | boolean }
  | { in: readonly (string | number | boolean)[] }
  | { gt?: number | string; gte?: number | string; lt?: number | string; lte?: number | string }
  | { exists: boolean };

export type MountSliceMode =
  | "full"             // Projection + filtered event log tail + live deltas
  | "projection-only"  // Entities + registers only (zero raw events exposed)
  | "register-only"    // Derived register rows ONLY (zero underlying records/events exposed!)
  | "window";          // Bounded time/seq window (e.g., last 30 days or sinceSeq)

export interface ScopeLensSpec {
  origin?: string;
  mode?: MountSliceMode;                           // Defaults to "full"; monotonic narrowing
  cells?: readonly string[];
  peers?: readonly string[];
  entities?: readonly string[];
  withTraits?: readonly string[];
  registers?: readonly string[];
  intents?: readonly string[];
  scopeRefs?: readonly string[];
  where?: Readonly<Record<string, WhereOp | readonly (string | number | boolean)[]>>;
  fields?: Readonly<Record<string, readonly string[]>>;        // Per-entity (or "*") allowlist
  excludeFields?: Readonly<Record<string, readonly string[]>>; // Per-entity (or "*") redaction mask
  window?: { sinceDate?: string; untilDate?: string; maxEvents?: number };
  maxHops?: number;
}
```

- **Monotonic Lattice Algebra:**
  - `narrowScopeLens(parent, child)` intersects `cells`, `entities`, `fields`, unions `excludeFields`, narrows `mode` (`full` → `projection-only` → `register-only`), intersects date windows, and takes `min(maxHops)`.
  - Enforced identically across `/state`, `/events`, **live WebSocket deltas**, SSR prehydration, MCP tools/resources, and Parquet/JSON-LD exports.
- **Access Modes:** `"token-required"` (default private), `"public-read"` (public read, auth required for write/admin), `"open"` (opt-in sandbox only). Tokens bind to opaque `contactId` so they survive `@handle` renames.

---

### Engine 5: First-Class `ViewKernel` & `MountGraph` (`src/kernel/mount-graph.ts` + `src/kernel/view-kernel.ts`)
This is the missing centerpiece that makes **Experience Views (websites, storefronts, dashboards, portals) truly first-class across any set of Cells**:

```ts
export interface CellUri {
  cellId: string;
  host?: string;        // Optional remote origin / .well-known resolved endpoint (local if omitted)
}

export interface MountSpec {
  alias: string;        // Local role name inside the View, e.g. "hub", "stock", "farm_waihi", "me"
  target: CellUri;
  credentialRef?: string; // scgrant_ token, public-read, or viewer's active session grant
  lens?: ScopeLensSpec; // Additional client/view narrowing on top of server-enforced grant lens
  required?: boolean;   // If false, offline/restricted mount degrades gracefully to a status stub
  writeMode?: "none" | "direct-intent" | "envelope-only" | "auto";
}

export interface CrossCellJoinSpec {
  id: string;
  left: { mount: string; entityId: string; field: string };   // e.g. hub / tour.leg / id
  right: { mount: string; entityId: string; field: string };  // e.g. farm_* / tour.stop / legRef
  asField: string;                                            // Attached virtual relation key
}

export interface CrossCellRollupSpec {
  id: string;
  sourceMounts: readonly string[];      // Glob over mount aliases, e.g. ["store_*", "warehouse"]
  registerId: string;                   // e.g. "inventory.stockLedger"
  groupBy: string;                      // Normalized key (e.g. SKU / #handle)
  aggregations: Readonly<Record<string, "sum" | "min" | "max" | "count" | "latest">>;
}

export interface WriteRouteSpec {
  actionId: string;                     // Logical view action, e.g. "book-stop"
  targetMount: string;                  // Target mount alias
  intentId: string;
  fallbackEnvelopeKind?: string;        // Auto-fallback to signed Envelope if caller lacks direct write grant
  receiptMount?: string;                // Optional caller Cell alias ("me") to receive signed two-sided receipt
}

export interface ExperienceViewSpec {
  id: string;
  version: string;
  routePrefix?: string;                 // e.g. "/s", "/", "/v"
  visitorMode?: boolean;
  mounts: readonly MountSpec[];         // 1..N full or partial Cell mounts (symmetric — no privileged "primary")
  joins?: readonly CrossCellJoinSpec[];
  rollups?: readonly CrossCellRollupSpec[];
  writeRoutes?: readonly WriteRouteSpec[];
  surface?: ShellDef | UiLayoutNode;    // Declarative Tier 1/2/3 presentation spec
}
```

#### How `ViewKernel` Solves Every Cross-Cell Challenge
1. **Symmetric Universal URIs:** Every record across all mounted Cells is addressed uniformly as `@<cellId>::<entityId>::<recordId>` (parsed/formatted by pure URI helpers)—no asymmetric bare-ID vs. prefixed-ID bugs.
2. **Schema-Version Safe Composition:** Each mount runs its own app version upcasters before joining by shared **Trait contracts** (`withTraits`), so `@farm-a` on `tour@1.0` and `@farm-b` on `tour@2.0` render seamlessly in the same website.
3. **Zero-Leak Partial Streaming:** Each mount opens its own lensed subscription (`afterSeq` + `ScopeLensSpec`). A Cell mounted with `mode: "register-only"` and `registers: ["tour.capacityLedger"]` **only ever transmits seat-count deltas**—never guest lists, bookings, or bank details.
4. **Unified Write Routing (Direct Intent vs. Signed Envelope):** A button in a website or dashboard invokes a declarative `WriteRouteSpec`:
   - If the viewer has a `write` grant on `targetMount`, `ViewKernel` dispatches a signed Intent directly.
   - Otherwise, `ViewKernel` automatically wraps it in a signed `sovereign-cell-envelope/v1` to `targetMount`'s inbox and routes the confirmed receipt back to `receiptMount` (`"me"`).
5. **Graceful Partial Availability:** Every mount carries live status `{ status: "live" | "cached-offline" | "restricted" | "unreachable", headHash?, syncedAt? }`. If 1 of 6 mounted Cells goes offline or revokes its grant, the other 5 stay live and the missing slice renders an explicit non-crashing stub.
6. **Two Seamless Read Modes (1–20 Cells Live vs. 20–100,000+ Cells Indexed):**
   - **Direct `MountGraph` (1–20 Cells):** Live lensed WebSockets / RPC directly to each mounted Cell (zero extra infrastructure, instant per-Cell freshness).
   - **Disposable Network `AppView` (20–100,000+ Cells):** Independent disposable indexers subscribe to Cells' signed lensed CDC firehoses / sealed segments into SQLite/FTS5/DuckDB/Parquet, serving instant global sites & marketplaces under the **exact same `ExperienceViewSpec` + `ScopeLensSpec` contract** (with signed event/manifest proofs for authenticity, client read-your-writes overlay on writes, and local WASM OPFS personal indexing for private/E2EE Spaces).

#### Micro-Level UX Granularity Achieved
- **Whole-Experience / Multi-Cell Site:** 1..N sovereign Cells rendered as one instant-paint surface (`#sc-initial-state`).
- **Section / Widget:** Different page sections stream from different Cells.
- **Single Record (`scopeRefs`):** Inline live transclusion (`[[embed:@cell::entity::id]]`) anywhere.
- **Individual Field (`fields` / `excludeFields`):** Same record card reveals different fields per viewer's `scgrant_` (e.g. guest unlocks `arrivalSecrets` in-place after booking without duplicating records).
- **Single Derived Metric (`mode: "register-only"`):** Live `"4 seats left"` / `"In Stock"` / `"Quorum 7/9"` pill with zero exposure of underlying records or events.
- **Single Action / Button (`WriteRouteSpec`):** One scoped intent button transparently dispatching direct Intent or signed Envelope + receipt.
- **Contextual Drawer & Per-Field Keystrokes:** Trait-bound Comments + Chat + Mail + Activities per record, plus live OT/CRDT editing & per-slice `offline` / `restricted` micro-pills on any collaborative field.

---

### Engine 6: `RuntimePorts` (`src/kernel/ports.ts`)
Pure interfaces in `src/kernel/` implemented by swappable adapters in `src/runtime/` and standalone CLIs:

- `FactLogStore` — Local ACID log + checkpoint persistence (`SqliteFactLogStore` for Cloudflare DO, `NodeSqliteFactLogStore` for Node 22, `WasmSqliteFactLogStore` for Browser OPFS, `MemoryFactLogStore` for unit tests).
- `ShredKeyStore` — Mutable per-subject DEK lifecycle (`ensureKey`, `getKey`, `destroyKey`) outside the immutable log.
- `ArchiveSink` — Immutable segment storage (`putSegment`, `getSegment`, `getLatestManifest`, `listSegments`, `verifySegment`) for R2, S3/B2 SigV4, and Local/Cold FS.
- `ProjectionIndexer` — Disposable derived query/index engines (`onEvents`, `reset`, `rebuild`, `query`) for Materialized SQLite + FTS5, Parquet/Arrow, Vector, and Graph.
- `EnvelopeTransport` — Local DO RPC or cross-host HTTPS/DID delivery with `.well-known/sovereign-cell.json` verification and durable retry queue.
- `EffectDispatcher` — Out-of-band durable side effects (webhooks, `mail` relay, external e-commerce/accounting bridges).

---

## 4. Clean-Slate 5-Milestone Build Sequence ("Clean Contracts, Sliced Cuts")

Every milestone leaves `npm run check` (`tsc --noEmit && vitest run`) **100% green** with zero broken intermediate states.

```mermaid
flowchart LR
    M1["Milestone 1<br/>Clean-Slate 6-Engine Micro-Kernel,<br/>MountGraph, Shredding & Node SQLite"]
    M2["Milestone 2<br/>Survivable Storage Fabric<br/>(R2/S3/FS, Reed-Solomon, Scrubber, M-of-N)"]
    M3["Milestone 3<br/>Clean-Slate Host Shell, Multi-Cell Web SSR,<br/>JSON-LD, mountUi & Identity Ladder"]
    M4["Milestone 4<br/>WASM SQLite Browser Replica, CRDTs,<br/>Blind-Relay E2EE & Cross-Host Federation"]
    M5["Milestone 5<br/>Disposable Indexers (FTS5, Parquet, Vector/Graph),<br/>Cursor CDC, Agent Reactors & WASM App Runtime"]

    M1 --> M2
    M1 --> M3
    M2 --> M4
    M3 --> M4
    M1 --> M5
    M4 --> M5
```

---

### Milestone 1 — Clean-Slate 6-Engine Micro-Kernel, `MountGraph`, Crypto-Shredding & Local Durable Host
*Locks down the canonical zero-debt core, fixes all live runtime/security bugs, and proves Cloudflare-free durability.*

1. **Canonical Fact Log & Clean Deletions:**
   - Replace `StoredEvent` with the unified Merkle-DAG + `schemaVersion` + `payloadDigest` + `parents[]` frame in `src/kernel/fact-log.ts` / `storage.ts` & `identity.ts`.
   - Delete [`src/kernel/legacy-migration.ts`](../src/kernel/legacy-migration.ts) and SQLite `ALTER TABLE` rename shims in [`src/runtime/sqlite-store.ts`](../src/runtime/sqlite-store.ts).
   - Add `segments.ts` (Merkle-rooted content-addressed sealed segments + signed `SegmentManifest`).
2. **Lean `CellEngine`, Open `SchemaIR`, Upcasters & Zero Circle-0 Leaks:**
   - Extract hardcoded `core.contact` and `kernel.configureUi` out of [`src/kernel/engine.ts`](../src/kernel/engine.ts); freeze read context in `createSandboxedContext`; block external `payload.__eventId`.
   - Add `"handle"`, `"list"`, `"struct"`, `"blobRef"` field types, `consistency: "causal" | "crdt"`, `intentVersions` + `upcastEvent` on `AppPackage`, and Schema Compatibility Classifier test.
   - Move all envelope translators & safe intents out of [`src/kernel/envelope.ts`](../src/kernel/envelope.ts) and [`src/runtime/cell-do.ts`](../src/runtime/cell-do.ts) into `AppPackage.envelope`; remove the `envelope.ts` exemption in [`test/congruency.test.ts`](../test/congruency.test.ts#L791).
3. **Algebraic `ScopeLens` + First-Class `ViewKernel` / `MountGraph`:**
   - Upgrade [`src/kernel/lens.ts`](../src/kernel/lens.ts) with `fields`/`excludeFields` masks, `MountSliceMode` (`full` | `projection-only` | `register-only` | `window`), and rich `WhereOp` predicates.
   - Create `src/kernel/mount-graph.ts` & `src/kernel/view-kernel.ts` implementing `ExperienceViewSpec`, symmetric `@cell::entity::id` URIs, `CrossCellJoinSpec`, `CrossCellRollupSpec`, `WriteRouteSpec`, and graceful partial availability.
   - Add `"public-read"` access mode (`"token-required"` default private; bind tokens to `contactId`; zero `?token=` query auth).
4. **Per-Subject Crypto-Shredding, Write-Serialized `CellCoordinator`, `POST /import` & Persistent Node SQLite:**
   - Implement `shred:v1:` + `ShredKeyStore` + generic Layer-6 table `cell_shred_keys`.
   - Extract shared write-serialized `CellCoordinator` (eliminating the async hash-chain fork race and unifying `cell-do.ts` + `dev-local.mjs`), persist `recent_ops_json` in `live_drafts`, enforce lensed WebSocket delta filtering, add cursor-paginated `GET /api/cells/:id/events`, add inbox rate limiting & Cell creation guard, and implement admin-verified `POST /api/cells/:id/import`.
   - Ship **`NodeSqliteFactLogStore`** (Node 22 built-in `node:sqlite`) in [`scripts/dev-local.mjs`](../scripts/dev-local.mjs).
   - Update frozen SQLite allowlist in [`ARCHITECTURE_RULES.md`](../ARCHITECTURE_RULES.md) and [`test/congruency.test.ts`](../test/congruency.test.ts).

**Milestone 1 Verification Gate:** `npm run check` 100% green; concurrent write stress test (zero chain forks); crypto-shredding round-trip (destroy key → unreadable + `verifyChain()` valid); `MountGraph` partial-mount tests (`register-only`, `excludeFields`, cross-Cell join & rollup, 1-of-3 offline degradation, Intent-vs-Envelope write routing); export → `POST /import` parity across DO and `node:sqlite`.

---

### Milestone 2 — Survivable Storage Fabric (Physical Indestructibility)
*Closes Blueprint Layer 2 with zero write-latency penalty.*

1. **Multi-Provider Async Segment Replication (`ArchiveSink`):**
   - Add Layer-6 table `cell_archive_state` (tracking sealed `seq`, manifest CIDs, per-sink watermarks).
   - Ship adapters under `src/runtime/archive-sinks/`: `r2-sink.ts` (Cloudflare R2), `s3-sink.ts` (pure WebCrypto AWS SigV4 for AWS S3 / Backblaze B2 / MinIO / Garage), and `fs-sink.ts` (local/NAS/cold directory).
   - Debounced DO `alarm()` (and Node timer) seals & fans out segments asynchronously after commits.
2. **Reed-Solomon Erasure Coding & Cold Archive CLI:**
   - `scripts/archive-shards.mjs`: packages sealed segments + signed manifests into $k$-of-$n$ (default 4-of-6) Reed-Solomon shards with per-shard SHA-256 digests + deterministic offline tarballs (WORM/optical/tape).
   - `scripts/recover-cell.mjs`: zero-cloud CLI reconstructing verified segments from any $k$ shards and hydrating any DO or `node:sqlite` Cell.
3. **Autonomous Bit-Rot Scrubber, Safe Delete & Shamir `M-of-N` Recovery:**
   - Periodic DO `alarm()` + `scripts/scrub-archives.mjs` audits live SQLite + remote sinks and auto-heals corrupted objects from healthy mirrors or parity shards.
   - Replace hard-wiping `deleteCell()` with forced final archive seal + tombstoned quarantine + receipt confirmation.
   - Pure Shamir Secret Sharing (`src/kernel/recovery.ts`) for org root keys and `cell_shred_keys` master backup.

**Milestone 2 Verification Gate:** Fault-injection suite corrupts 2 of 6 shards + tampers 1 sink → scrubber detects, reconstructs from parity, heals sink, and restores a fresh Cell with identical `headHash`.

---

### Milestone 3 — Clean-Slate Host Shell, Multi-Cell Living Web, Studio & Mainstream Identity
*Completes Session 16 Identity Ladder + Session 19 Web Congruency & Scope Purity on top of `ViewKernel` / `MountGraph`.*

1. **Clean-Slate Modular Browser Host & Mandatory `mountUi(scope)`:**
   - Split monolithic 633 KB [`public/app.js`](../public/app.js) into a tiny visitor/boot ES module + lazy studio modules + asset minification.
   - Remove all 198 cross-app refs from `app.js`, 40 from `site-ui.js`, and `.record-mail-*` from [`public/styles.css`](../public/styles.css); wire generic provider hooks (`registerDiscussionProvider`, `registerComposerChannel`, `registerActivityProvider`, `registerSiteCardDecorator`, `registerSiteArticleSource`, `registerSiteActionDefault`).
   - Require `export function mountUi(scope)` across all `public/apps/*-ui.js` modules with `AbortSignal` teardown; migrate remaining CRUD/board shells to declarative `ShellDef` IR; complete `mail` (`AppScopeManifest`, `feedVisibility`, `archive`, `registerInboxProvider`, `mail.template`/`route`/`inboundRule`).
2. **Multi-Cell Living Websites, Instant SSR, Canonical URLs & JSON-LD:**
   - Wire Edge SSR in [`src/index.ts`](../src/index.ts) through `ViewKernel` so `/s/:cellId(/:slug)` and custom domains resolve `ExperienceViewSpec` mounts (1..N Cells, strictly lensed), embed `<script id="sc-initial-state">` + `<script type="application/ld+json">` + semantic SSR HTML, and serve `sitemap.xml` & `feed.json`.
   - Hydrate `#sc-initial-state` synchronously in the browser boot core (zero `"Opening space…"` flash), use canonical `<a href>` links, declutter Visitor Mode vs. Steward chrome, fix Session 13 CSS regressions, and **delete [`public/tour.html`](../public/tour.html)** (tightening `public/` root allowlist).
   - Ship split-pane Visual Site Studio, collapsible `<details>` extension fields, interactive **"See What They See"** `ScopeLens` Share Preview, and Stage 6 External Web Importer (`scripts/import-site.mjs` + Studio/MCP).
3. **Mainstream 3-Tier Identity Ladder (Session 16):**
   - **Tier 0:** Zero-login guest (`did:p256` + `scgrant_`).
   - **Tier 1:** **Personal Identity Cell** (portable cross-Space `@handle` Home Cell) + **server-verified synced WebAuthn Passkeys**.
   - **Tier 2:** Device trust graph (`devices`), optional **Edge Email OTP / Magic-Link** via runtime-agnostic `mail` (storing only `sha256(email)` + hashed 10-min OTP outside Fact Log), and closed-tab `cell_access_log` alerts.

**Milestone 3 Verification Gate:** `npm run check` with `0` Circle-0 exceptions and `100%` `mountUi(scope)` disposal verified; `curl` SSR check confirms semantic HTML + JSON-LD + `#sc-initial-state`; multi-viewport browser visual audit (320/390/768/1440px) passes; cross-Space Passkey + Personal Identity Cell sign-in verified.

---

### Milestone 4 — Full WASM Local-First Replica, Multi-Writer CRDTs, Blind-Relay E2EE & Cross-Host Federation
*Completes Blueprint Layer 3 + Session 5/9/12/14 Federation & E2EE roadmaps.*

1. **Browser WASM SQLite + OPFS Full Replica:**
   - Run the exact pure `src/kernel/` engine inside a browser Web Worker backed by WASM SQLite + OPFS `FactLogStore` (replacing the 200-event IndexedDB snapshot), syncing incrementally by `afterSeq` / DAG head exchange with full offline reads, time-travel, and local `dryRun`.
2. **CRDT Convergence Track & Generic Live Fields:**
   - Implement `src/kernel/crdt.ts` (LWW-Map with HLC tie-breaking + sequence CRDT for collaborative text) for `consistency: "crdt"` entities; emit signed Merkle-DAG merge frames (`parents: [remoteHead, localHead]`) automatically on reconnect while keeping economic registers strictly causal (`409` quarantine + compensating intents).
   - Generalize `live_drafts` / `collab:patch` from `collab.note` to any `(entityId, recordId, field)` (and encrypted client-side CRDT sync when E2EE is enabled).
3. **Opt-In Whole-Log Blind-Relay E2EE & Group Epochs:**
   - Add `encrypted-relay` Space mode: AES-256-GCM encrypted payloads under rotatable Cell DEK epochs (MLS / TreeKEM-style re-wrapping on revocation); hash chain & signatures verify over ciphertext + `parents[]` with zero server plaintext access.
4. **True Cross-Host Federation & Register Checkpoint Rollups:**
   - Upgrade outbound Envelopes & `MountGraph` remote mounts to signed HTTPS resolved via `.well-known/sovereign-cell.json`, SSRF allowlists, durable `alarm()` retry/dead-letter queues, and signed delivery receipts.
   - Implement **Register Checkpoint Rollups** (`kernel.recordRollup`) for time-sharded and multi-unit Cells (`@ops-2026-q1` → `@ops-2026-q2`, `@store-*` → `@hq-treasury`).

**Milestone 4 Verification Gate:** Offline partition test proves two replicas diverge, edit CRDT entities/notes concurrently, and auto-converge via valid DAG merge frames while ledger conflicts cleanly raise `409`; blind-relay E2EE verifies chain without server keys; cross-host mock HTTP federation + retry queue verified.

---

### Milestone 5 — Disposable Index Engines, Universal Interop, Stigmergic AI & Dynamic WASM App Runtime
*Completes Blueprint Layers 4 & 5 + Session 14 AI Plane + Session 1/5 Dynamic App Runtime.*

1. **Disposable `ProjectionIndexer` Engines (`src/kernel/indexer.ts`):**
   - **OLTP & Full-Text:** Materialized SQLite entity tables + **FTS5** (`cell_idx_entities`, `cell_idx_fts`) updated incrementally on commit and rebuildable from the log at any time.
   - **OLAP / Lakehouse:** Typed **Parquet / Apache Arrow / NDJSON** lensed exporters (`GET /api/cells/:id/export?format=...` + async R2/S3 snapshot writer) derived directly from `CompiledCellSchema`—queryable in DuckDB/Trino/Spark with zero ETL—plus downloadable **read-only SQLite snapshots**.
   - **Disposable Network `AppView` Indexer (Option E Pattern):** Reference firehose aggregator subscribing to 20–100,000+ Cells' signed lensed CDC streams + sealed segments into SQLite/DuckDB/FTS5/Parquet, serving the exact same `ExperienceViewSpec` read contract with origin Merkle/signature proofs and client read-your-writes overlay (while private/E2EE cross-Cell search runs locally in the Browser WASM OPFS indexer).
   - **Vector & Graph Consumers:** Cursor-resumable signed **CDC stream** (`GET /api/cells/:id/events/stream?afterSeq=...`) feeding disposable Vector (`sqlite-vec` / Vectorize) and Graph (from `ref` / `refTrait`) indexers exposed via MCP tools.
   - **Semantic Exchange & Bridges:** Full `Accept: application/ld+json` / `?format=jsonld` (RDF/JSON-LD `@context` from traits) + durable out-of-band **Effect Worker / Webhook Bridges** (e-commerce, accounting, PDFs).
2. **Stigmergic AI Runtime (3-Plane Synchronicity):**
   - Declarative **Agent Reactor Subscriptions** in `SchemaIR` (bounded by `scgrant_` + `maxAgentHops`), Semantic Registers (token-compact LLM context summaries), and Constrained Generative UI (`UiLayoutNode` bound to live WS deltas).
3. **Content-Addressed Dynamic App Runtime & Conformance Suite:**
   - Load external content-addressed app bundles (`appId@version#sha256`) inside isolated WASM / Dynamic Worker isolates so Cells pin and execute independent app versions simultaneously with hard memory isolation.
   - Ship `@sovereign-cell/conformance` IR-driven property/fuzz test suite certifying any host adapter or third-party app.

**Milestone 5 Verification Gate:** Drop all disposable index tables/files → `rebuild()` from the immutable Fact Log → assert exact parity across FTS5, Parquet (read back & typed), SQLite snapshot, AppView multi-Cell firehose aggregation (with origin signature verification), Vector/Graph queries, JSON-LD `@context`, and `ScopeLensSpec` field redaction; bounded multi-agent loop halts cleanly at `maxAgentHops`.

---

## 5. Frozen SQLite Table Allowlist Progression (Strict Host-Freeze Discipline)

| Milestone | Generic Layer-6 Tables Added to Allowlist | Purpose |
| :---: | :--- | :--- |
| **Baseline** | `events`, `cell_meta`, `live_drafts`, `cell_tokens`, `cell_envelopes`, `cell_checkpoints`, `cell_revoked_grants`, `cell_access_log`, `cell_app_streams`, `cell_app_stream_items`, `cell_app_blobs`, `cell_app_blob_chunks` | Existing generic protocol & app-storage primitives |
| **M1** | `cell_shred_keys` | Mutable per-subject DEK store for chain-safe crypto-shredding (`shred:v1:`) |
| **M2** | `cell_archive_state` | Sealed segment watermarks, manifest CIDs, and per-sink replication/scrub state |
| **M5** | `cell_idx_entities`, `cell_idx_fts` | Disposable materialized entity & FTS5 full-text indexes (rebuildable from `events`) |

---

## 6. Multi-Host & Web Server Distribution Targets Matrix (`npm run test:distributions`)

Every milestone expands the live E2E runner ([`scripts/test-distributions.mjs`](../scripts/test-distributions.mjs)) so **real web servers, JS engines, storage backends, and deployment targets** are continuously verified side-by-side:

| Milestone | Runtime / Web Server Targets Verified Live | What It Proves |
| :---: | :--- | :--- |
| **M1** *(Done — `c5d982e`)* | 1. **Cloudflare Workers + SQLite Durable Objects** (`workerd` / V8 + Edge SSR)<br>2. **Node 22 + `node:sqlite`** (`node:http` + `ws` / V8)<br>3. **Bun 1.2 + `bun:sqlite`** (`Bun.serve()` + native WS + full SSR / JavaScriptCore) | Zero vendor lock-in across **3 web servers, 2 JS/WebCrypto engines (V8 + JSC), and 3 SQLite drivers**, including bidirectional 3-way verified `Export → Import` parity (`Cloudflare DO → Node → Bun → Cloudflare DO`), concurrent write safety, `public-read` SSR, `ScopeLens` redaction, and disk restart durability. |
| **M2** *(Done)* | 4. **Multi-Provider Object & Cold Storage Targets:** Cloudflare R2, S3-compatible (AWS S3 / Backblaze B2 / MinIO / Garage via pure WebCrypto SigV4), Local/NAS FS mirror, and **Air-Gapped Cold Archive CLI** (`k`-of-`n` Reed-Solomon shards + offline recovery & bit-rot scrubber) | Physical indestructibility & bit-rot auto-healing across independent cloud/local/cold tiers with zero write-latency penalty. |
| **M3** *(Done)* | 5. **Reverse-Proxy & Custom-Domain Fronts (Caddy / Nginx / multi-host proxy)** + **Live SSR Parity** across Cloudflare, Bun, and Node | Real `Host`-header custom-domain routing (`CUSTOM_DOMAINS_JSON`), TLS/forwarded headers (`X-Forwarded-Proto`/`Host`), zero-flash `#sc-initial-state` SSR hydration, Schema.org JSON-LD, External Web Importer, and Passkey / Home Identity Cell / Zero-PII Email OTP sign-in. |
| **M4** *(Local-First & Federation)* | 6. **Zero-Backend Pure Static Web Server (`python3 -m http.server` / R2 / S3 / GitHub Pages)** serving Browser WASM SQLite + OPFS offline replicas<br>7. **Docker Self-Hosted Container (`Dockerfile`)** & **Deno (`Deno.serve`)** adapter<br>8. **Multi-Origin Cross-Host Federation Pair** (Cloudflare ↔ Bun ↔ Node over real HTTP + `.well-known/sovereign-cell.json`) | Full offline-first survival with zero running backend, 1-command self-hosted VPS/NAS/Fly.io/Raspberry Pi container deployment, and real cross-origin federated Envelopes & remote `MountGraph` reads. |
| **M5** *(Global Scale & Interop)* | 9. **Disposable Network `AppView` Firehose Aggregator Server** (SQLite FTS5 / DuckDB / Parquet / Arrow)<br>10. **Lightweight Native Edge Relay / Verifier CLI (Go or Rust)** certified by `@sovereign-cell/conformance` | 20–100k+ Cell global read scale with origin Merkle/signature proofs, zero-ETL lakehouse analytics, and independent non-JS cryptographic log verification. |

---

## 7. Execution Status

- **Milestone 1 (Slices 1A–1D + 3-Host Live Distribution Matrix):** **Completed & pushed (`c5d982e`)** — `npm run check` (`24/24` files, `141/141` tests) + `npm run test:distributions` (Cloudflare DO + Node 22 + Bun 1.2) 100% green.
- **Milestone 2 (Survivable Storage Fabric — Slices 2A–2C):** **Completed & pushed (`c801600`)** — Pure $\mathrm{GF}(2^8)$ systematic Cauchy Reed-Solomon (`erasure.ts`), Shamir $M$-of-$N$ secret sharing (`recovery.ts`), `ArchiveSink` orchestrator & bit-rot self-healing scrubber (`archive.ts`), R2 / WebCrypto SigV4 S3 / FS sinks, `cell_archive_state` + debounced DO `alarm()` + Safe-Delete final seal, zero-cloud CLIs (`archive:shards`, `archive:recover`, `archive:scrub`), and live Cloudflare DO → Reed-Solomon chaos recovery → Bun SQLite gate.
- **Milestone 3 (Clean-Slate Host Shell, Multi-Cell Living Web, Studio & 3-Tier Identity Ladder):** **Completed** — Mandatory scoped `export function mountUi(scope)` across all 17 `public/apps/*.js` modules, generic host provider hooks (`registerDiscussionProvider`, `registerComposerChannel`, `registerActivityProvider`, `registerSiteCardDecorator`, `registerSiteArticleSource`, `registerSiteActionDefault`), zero `.record-mail-*` / `mail.*` host leakage, completed `mail` (`scope`, `feedVisibility`, `mail.template`, `mail.inboundRule`, `mail.archiveProvider`), synchronous zero-flash `#sc-initial-state` SSR hydration, Schema.org JSON-LD + `X-Forwarded-*` reverse-proxy custom-domain SSR across Cloudflare DO + Node 22 + Bun 1.2, deleted legacy `public/tour.html` (tightened `public/` root allowlist), `previewLensView` ("See What They See"), Stage 6 External Web Importer (`npm run site:import`), and 3-Tier Identity Ladder (`src/kernel/webauthn.ts` + `src/runtime/auth-routes.ts`: ES256 WebAuthn Passkeys with anti-replay & `signCount` rollback protection, portable `scid_v1_` Home Identity Cell claims, and zero-PII Edge Email OTP).
- **Post-M3 Hardening Passes (Pass 1 / Wave A + Live v2 Migration + Pass 2 / Wave B):**
  - **Pass 1 / Wave A (`c168931`):** Unified Node/Bun/CF SQLite behind 1-method `SqlExecutor` port (deleted drifted 4-table forks), fixed S1–S8, M1–M4, SSR `$`-replacer bug, `signedPayload` lens redaction, and DO broadcast `event` redaction. Deployed to Cloudflare Workers and migrated live `tlayen` to v2 Merkle DAG schema (`383/383` events re-hashed, `chain.valid: true`, `DEP-69` logged at version `4ca292fb-d783-4265-af42-50a2d70af6f2`).
  - **Pass 2 / Wave B (`da6505f`):** Unified `(lastSeq, eventCount, headHash, mutationEpoch)` cache + single-encoded structured checkpoints (legacy `*Json` fallback), `canonicalJson` depth/cycle guards, strict ASN.1 DER checks, unbiased OTP rejection sampling, DO `getEngine()` + token N+1 + WS auth point-lookup fixes, lazy `collab:patch` projection, incremental `alarm()` sealing + 24h scrub cadence, signed inbound envelope cap (`200`), bounded `/state` `events` tail (`120`), slim SSR `#sc-initial-state`, `StandaloneHost` LRU (`64`) + optional `cellExists` 404 guard, admin-gated `GET /tokens|/grants|/sessions|/auth`, server-verified WebAuthn wired into `#alias-dialog` (`state.actorAlias` → `state.alias`), and custom-domain `/:slug` + `/s/:cellId/:slug` routing preserved across `public/app.js` & `public/apps/site-ui.js`.
  - **Companion Audit:** See [docs/AUDIT.md](AUDIT.md) for remaining refactors (`cell-do.ts`/`app.js` decomposition, `scopedUi` migration, and Playwright E2E).
  - **Pass 3 / Wave C (`0c9c493`):** **K1** Circle-0 purity (all 4 `core.contact` blocks moved into `coreContactsHandler` generic hooks; `congruency.test.ts` exemption removed), **B2** `UiScope` disposers (all 32 `register*` APIs + `injectStyle` return identity-guarded idempotent disposers, fixed silent `scope.onSignal(topic, handler)` bug, `scope.trackDisposer` + `createScopedHostApi(scope)` passed to `mountUi(scope, scopedUi)`, uninstalled lifecycle hooks deleted), and **StandaloneHost Layer-6 route parity** (`GET /api/schema`, app blobs w/ `206` Range + `nosniff` + `CSP: sandbox`, app streams incl. `_items`, `GET /access-log`, `POST /tokens/:id/policy`, `GET/POST /sessions` w/ Node/Bun `sessionId`/`deviceId` eviction, `POST /envelopes/send`, 256 KB `readJsonBody` cap).
  - **Pass 4 / Wave D (`ffe447d`):** Extracted pure transport-agnostic [`src/runtime/ws-protocol.ts`](../src/runtime/ws-protocol.ts) unifying `auth:challenge`/`auth:prove`/Waiting Room, `cell:init`, plain-text & JSON `ping`/`pong`, `presence:set`/`presence:update`, `ephemeral:signal`, `chat:typing`, `collab:signal`, OT `collab:patch` (w/ peer `ScopeLens` filtering & `collab:ack`), `intent:dispatch` (fail-closed scope/intent/lens checks & `intent:ack`), MCP JSON-RPC, same-tab ghost eviction, and `deviceId`/`grantChainJtis` eviction across Cloudflare DO (`cell-do.ts`, ~580 duplicated lines removed), `StandaloneHost` (`host.ws`), Node 22 (`dev-local.mjs`), and Bun 1.2 (`dev-bun.ts`). Backfilled `DEP-70`/`DEP-71`, upgraded `scripts/release.mjs` with SHA-256 idempotent multi-doc sync + git-derived `--tag`/`--headline`, and shipped `DEP-72` (`ef135d76-58a7-4ff9-8bb9-1a4664f24d71`).
  - **Pass 5 / Wave E (`3663c33`):** Achieved **zero app-namespace references across both `src/kernel/*` and `src/runtime/*`**. Added declarative `EntityDef.liveDraft` + `findLiveDraftEntity()`, moved all inbound envelope sender linking/prep/fallback handlers into `AppPackage.envelope` (`core-contacts`, `business`, `trade`, `tour`, `collab`, `chat`), extracted shared [`src/runtime/envelope-resolver.ts`](../src/runtime/envelope-resolver.ts) wired into both `cell-do.ts` (~240 lines removed) and `standalone-host.ts` (`POST /envelopes/:id/resolve` parity), generalized pinned sender key lookup, and fixed missing `tag: "guide"` in `collab.createNote` fallback payloads (`DEP-73` / `b2629baf-a288-4850-8390-839791ec5d56`).
  - **Pass 6 / Wave F (`97bb049`):** Migrated **17 / 17** `public/apps/*.js` UI modules from global `window.SovereignCellUI` onto `mountUi(scope, scopedUi)` with identity-guarded teardown and added a permanent congruency guard forbidding global `SovereignCellUI` reads in `public/apps/*.js` (`DEP-74` / `62f9c221-b06e-4513-a5de-ddd69b229bce`).
- **Milestone 4 (Slices 4A–4E — CRDTs, Blind-Relay E2EE, Docker/Deno, Cross-Host Federation, Rollups & Local-First Replica):** **Completed** (`npm run check`: `30/30` files, `166/166` tests; `npm run test:distributions`: all 3 hosts green):
  - **Slice 4A (`15cc44a`):** Pure [`src/kernel/crdt.ts`](../src/kernel/crdt.ts) (monotonic HLC, tombstone LWW-Map CRDT, RGA collaborative sequence text CRDT, dual-track Merkle-DAG branch reconciliation + 2-parent `kernel.mergeBranch` frame builder) + propagated `EntityDef.consistency` in [`src/kernel/compose.ts`](../src/kernel/compose.ts) + [`test/crdt.test.ts`](../test/crdt.test.ts) (`DEP-75` / `4b1c6ceb-6b12-464f-8cca-1074a7365322`).
  - **Slice 4B (`ab00cbb`):** Pure [`src/kernel/e2ee.ts`](../src/kernel/e2ee.ts) (rotatable AES-256-GCM blind-relay epochs reusing ECDH P-256 + HKDF-SHA256 from `identity.ts`, AAD binding `(cellId, epoch, parents[])`, relay-blind Merkle-DAG hash verification, `buildFederationManifest`, SSRF-safe `validateFederationOrigin`), `GET /.well-known/sovereign-cell.json` across Cloudflare Workers ([`wrangler.jsonc`](../wrangler.jsonc) + [`src/index.ts`](../src/index.ts)) and [`StandaloneHost`](../src/runtime/standalone-host.ts) (Node 22 & Bun 1.2), and [`test/e2ee-federation.test.ts`](../test/e2ee-federation.test.ts) (`DEP-76` / `9f0f1c14-5aac-40ff-8e8d-694fdc64ae61`).
  - **Slice 4C (`0f7dfb1`):** Self-hosted [`Dockerfile`](../Dockerfile) + [`.dockerignore`](../.dockerignore) (non-root `node` user, `VOLUME ["/data"]`, fail-closed defaults, `/api/health` check; live-verified `healthy` + `/.well-known/sovereign-cell.json` + graceful `SIGTERM` drain; currently `1.62 GB` pending pre-bundled runtime stage to drop `wrangler`/`vitest` devDeps), graceful `SIGTERM`/`SIGINT` drain on [`scripts/dev-local.mjs`](../scripts/dev-local.mjs) & [`scripts/dev-bun.ts`](../scripts/dev-bun.ts), thin Deno 2 adapter [`scripts/dev-deno.ts`](../scripts/dev-deno.ts) (`npm run dev:deno`, direct `node:sqlite` + `SqliteFactLogStore`, **not executed live** — `deno` not installed in CI VM), and Gate 8e verifying 3-host `/.well-known/sovereign-cell.json` parity in [`scripts/test-distributions.mjs`](../scripts/test-distributions.mjs) (`DEP-77` / `b8683721-453e-477c-a0d7-b763c3247adc`).
  - **Slice 4D (`8618e44`):** Shared SSRF-safe cross-host federation transport [`src/runtime/federation.ts`](../src/runtime/federation.ts) (zero app refs, `validateFederationOrigin`, `redirect: "error"`, same-origin `/.well-known/sovereign-cell.json` pinning, exponential-backoff retry/DLQ persisted in `cell_meta["federation_outbox_json"]`, `sovereign-cell-receipt/v1` receipts, and `fetchRemoteMountSnapshot` with `projectCellThroughLens` attenuation), wired into [`src/runtime/surface-router.ts`](../src/runtime/surface-router.ts), [`src/runtime/cell-do.ts`](../src/runtime/cell-do.ts) (incl. `alarm()` outbox drain), [`src/index.ts`](../src/index.ts), and [`src/runtime/standalone-host.ts`](../src/runtime/standalone-host.ts), plus [`test/federation.test.ts`](../test/federation.test.ts) & Gate 8f (`DEP-78` / `4d9c7adf-b757-4b8c-9ab9-d3d3c6d6f52a`).
  - **Slice 4E (`5f4e673`):** Pure Register Checkpoint Rollups [`src/kernel/rollup.ts`](../src/kernel/rollup.ts) + `kernel.recordRollup` intent in [`src/kernel/ir.ts`](../src/kernel/ir.ts) & [`src/kernel/engine.ts`](../src/kernel/engine.ts) (`getRollupCheckpoints`, `getAggregatedRollupRows`), pure local-first replica sync/verification engine [`src/kernel/replica.ts`](../src/kernel/replica.ts), zero-dep OPFS-backed browser Web Worker [`public/core/replica-worker.js`](../public/core/replica-worker.js) (pluggable `registerSqliteWasmAdapter()` hook — external `@sqlite.org/sqlite-wasm` binary not bundled), and [`test/rollup-replica.test.ts`](../test/rollup-replica.test.ts) (`DEP-79` / `3d39ce9e-16bd-4995-b5f5-8648c1ce3814`).
- **Post-M4 Hardening Pass 1 (`4a12005` / `DEP-80` / `e98d82b7-4a62-4988-9f83-cdb043f8f096`):** Fixed `S3ArchiveSink.listShards` 4-miss early exit ([`s3-sink.ts`](../src/runtime/archive-sinks/s3-sink.ts)), fixed `R2ArchiveSink.listShards` cursor pagination ([`r2-sink.ts`](../src/runtime/archive-sinks/r2-sink.ts)), added shared configurable `ALLOWED_ORIGINS` CORS resolver (`resolveCorsHeaders` in [`routing.ts`](../src/runtime/routing.ts), wired into [`index.ts`](../src/index.ts) & [`standalone-host.ts`](../src/runtime/standalone-host.ts)), slimmed SSR `#sc-initial-state` generically by omitting raw `events` (was 710 KB of live 1.42 MB root SSR) & `registerHistory` ([`surface-router.ts`](../src/runtime/surface-router.ts)), and added [`test/p1-hardening.test.ts`](../test/p1-hardening.test.ts) (`31/31` files, `170/170` tests).
- **Upstream Refactors & UI Fixes (`701af0c..ce915c4`):** Extracted [`src/runtime/cell-coordinator.ts`](../src/runtime/cell-coordinator.ts) (`280` LOC, incl. `buildCellEventsPage`), [`public/core/crypto-client.js`](../public/core/crypto-client.js), [`public/core/offline-cache.js`](../public/core/offline-cache.js), and [`public/core/clipboard.js`](../public/core/clipboard.js); added `npm run test:ui` CDP browser invariant gate ([`scripts/test-browser-invariants.mjs`](../scripts/test-browser-invariants.mjs)); moved SQLite schema versioning into `cell_meta` (replacing `PRAGMA user_version` for DO `SQLITE_AUTH` safety); fixed mobile topbar/pills/dropdown/palette overlaps, `--z-*` tokens, Studio header duplication, Projects deploy pagination, and Protocol Paper inline markdown.
- **Post-M4 Hardening Pass 2 — Review-Fix & Reconcile (`a571488` / `DEP-81` / `44a80a92-1d7a-4a12-859d-7160e9f63435`):** Fixed `federation_outbox_json` lost-update race via `mergeFederationOutboxJobs` (DO `alarm()`/enqueue/drain & StandaloneHost `runSerializedWrite`), added `wire.fromCell === cell.id` parity guard on StandaloneHost `POST /envelopes/send`, added `kernel.recordRollup` digest verification inside `verifyChain()`, guarded malformed JSON + batched 8-wide scans in `S3ArchiveSink.listShards`, added live-verified `301` `/tour.html` → `/s/tour` redirect ([`wrangler.jsonc`](../wrangler.jsonc) + [`surface-router.ts`](../src/runtime/surface-router.ts)), cleaned stale `insights-ui.js` comment, guarded `saveCachedCellSnapshot` against empty SSR `events: []`, and reconciled `ARCHITECTURE_RULES.md`, `SCOPES.md`, `UX_CONGRUENCY.md`, and `WEB_MIGRATION.md` (`31/31` files, `171/171` tests; live root SSR: `~604 KB`).

---

## 8. Remaining Work & Chat-Reconciled Additions (Single Master Backlog)

Reconciled against **all 19 historical sessions in [CHATS_CONTEXT.md](../CHATS_CONTEXT.md)**, [WHITEPAPER.md](../WHITEPAPER.md), [ARCHITECTURE_RULES.md](../ARCHITECTURE_RULES.md), [SCOPES.md](SCOPES.md), [UX_CONGRUENCY.md](UX_CONGRUENCY.md), [WEB_MIGRATION.md](WEB_MIGRATION.md), and the live codebase at `a571488`.

### A. Security Defaults & Explicitly Deferred Changes
- **Flip default access mode (`"open"` → `"token-required"` / `"public-read"`)** — *Deferred by user decision.* Currently `sqlite-store.ts`, `standalone-host.ts`, and `auth-routes.ts` still default to `"open"`.
- **Remove `?token=` query-string auth** — *Deferred by user decision.* 15 live call sites still read `url.searchParams.get("token")` (`src/index.ts` ×12, `cell-do.ts` ×2, `standalone-host.ts` ×1).
- **SSRF DNS rebinding mitigation note:** `validateFederationOrigin` blocks literal private/loopback IPs and `redirect: "error"` blocks redirect bypasses, but pure Web Fetch cannot pin DNS resolution — deploy with `FEDERATION_ALLOWLIST` or egress policy when untrusted destinations are enabled.

### B. End-to-End Wiring of Milestone 4 Libraries
- **CRDT convergence (`src/kernel/crdt.ts`):** *Partially wired (`v0.3.22`).* `kernel.mergeBranch` intent and `CellEngine.reconcileAndMergeBranch()` are now live (auto-anchoring 2-parent DAG merge frames for `consistency: "crdt"` while quarantining `causal` conflicts). Reconnect-time transport auto-trigger remains open.
- **Blind-relay E2EE (`src/kernel/e2ee.ts` + `src/runtime/e2ee-relay.ts`):** *Epoch storage & multi-host HTTP parity shipped (`v0.3.24–v0.3.26`).* `GET/POST /api/cells/:id/e2ee/epochs` live across Cloudflare DO, Worker, and StandaloneHost (zero plaintext DEKs on host). Client revocation rotation UI remains open.
- **Local-first replica & offline queue (`src/kernel/replica.ts` + `public/core/replica-worker.js`):**
  - **Done (`v0.3.22–v0.3.26`):** `payloadDigest` + Merkle-DAG hash + parent-linkage verification, paginated `replica:sync` (100-page cap), lazy `replica-worker.js` RPC client helpers in `public/app.js`, and automatic OPFS queue mirroring from `dispatchIntent()`'s `enqueueOffline()` alongside `localStorage`.
  - **Open:** Optional `@sqlite.org/sqlite-wasm` adapter binary.

### C. Remaining Runtime & Frontend De-Monolithing (Measured at `a571488`)
- **Continue `CellCoordinator` extraction:** `cell-coordinator.ts` now includes `formatCdcStreamResponse()` & `formatCellExportResponse()`, while `cell-do.ts` (`3,735` LOC) and `standalone-host.ts` (`2,680+` LOC) still share auth/token/state/archive orchestration; `engine.ts` is `2,500+` LOC (target `~700` LOC).
- **Continue `public/app.js` modularization & coupling drain:** `15,333+` LOC (`~647 KB` raw unminified), `277` cross-app references, `ENTITY_PRIMARY_SHELL_MAP`, `deriveContextTopic`. *(Done `v0.3.22`: `eventsTruncated`/`eventsBeforeSeq` tracking + `loadOlderEvents()` exposed on `SovereignCellUI`.)*
- **Decouple `public/apps/site-ui.js` (`2,384+` LOC):** Clear remaining non-`site` lines. *(Done `v0.3.22`: `site-ui.js` now invokes `listSiteCardDecorators()`, `listSiteArticleSources()`, and `listSiteActionDefaults()`; `collab-ui.js` registers its article source via `registerSiteArticleSource`.)*
- **Trim host CSS (`public/styles.css`, `7,860` LOC):** Move remaining `67` unique app-specific selectors into `public/apps/<id>-ui.js` via `injectStyle(...)`.
- **Move `kernel.configureUi` out of `KERNEL_INTENTS`** (`src/kernel/ir.ts` & `src/kernel/engine.ts`) into Layer-5/7 view config.
- **Dedupe minor SQLite adapter boilerplate** (`normalizeBinding`, `deleteSqliteDatabaseFiles`, executor wrapper) across `scripts/node-sqlite-store.mjs`, `scripts/bun-sqlite-store.ts`, and `scripts/dev-deno.ts`.
- **Optional file-layout alignment:** `fs-archive-sink.mjs` lives in `scripts/` (plan §4 referenced `src/runtime/archive-sinks/fs-sink.ts`); `ports.ts` / `fact-log.ts` remain folded inside `storage.ts`.

### D. Additional Items Surfaced From All 19 Historical Chats (`CHATS_CONTEXT.md`)
- **Closed-tab outbound push notifications** (*Session 12*): Optional `WebPush` / VAPID or email digest alerts layered on top of `cell_access_log` high-signal events (zero IP/fingerprinting).
- **QR code pairing for mobile onboarding** (*Sessions 12 & 16*): Render `#pair=...` links as scannable QR codes inside `devices-ui.js` to streamline phone/laptop pairing.
- **WebAuthn PRF + Shamir guardian/social recovery UX** (*Session 16*): Layer optional WebAuthn PRF key derivation and guardian share recovery UI on top of `src/kernel/recovery.ts` (M2 Shamir library already exists).
- **Real outbound/inbound mail server integration testing** (*Sessions 16 & 19*): End-to-end verification of `scripts/mail-relay.mjs` against self-hosted/hosted providers (`Stalwart`, `Postal`, `Mailcow`, SMTP/webhook bounce handling) and inbound failure triage via `registerInboxProvider`.
- **AI Copilot / scratchpad plugin in `#workspace-dock`** (*Session 10*): Mount a bounded AI assistant / scratchpad tab into the generic `#workspace-dock` right alongside `chat` (aligns with M5 Stigmergic AI).
- **Open / decentralized third-party App Registry & untrusted iframe micro-frontends** (*Sessions 2 & 10, `WHITEPAPER.md`*): **Shipped (`v0.3.22–v0.3.27`).** Pure `src/kernel/app-registry.ts`, `public/core/sandbox-bridge.js`, and `public/core/app-registry-client.js` (fetches manifest, verifies Web Crypto `sha256:` digest before creating iframe, and mounts with narrowed `allow-scripts` capabilities). Remote marketplace browsing UI remains optional.
- **Per-pack seed scoping audit** (*Sessions 13 & 17*): **Done (`v0.3.25`).** Automated audit in `test/wave-m5-next.test.ts` confirms every `APP_PACKS` app seeds strictly its own apps or declared dependencies.
- **Note on `insights` UX test links** (*Session 18*): Consent/share UI exists (`data-ins-share-link` in `insights-ui.js`); add automated E2E coverage once Playwright lands.
- **Explicitly evaluated & rejected/deferred (do not build silently):**
  - *`kernel.retractEvents`* (*Session 13*): Rejected in favor of append-only app archive intents + `shred:v1:` crypto-shredding so causal history stays immutable.
  - *Logging reads/connects inside the immutable Fact Log* (*Session 12*): Rejected to protect replay speed and backups; keep inside capped `cell_access_log`.

### E. Packaging, Verification & Milestone 5 Remaining
- **Docker image (`~320 MiB` — Done `v0.3.23`):** Multi-stage pre-bundled `Dockerfile` (`standalone-host.mjs` + `sqlite-store.mjs` + `ws`, zero devDeps); live-verified `/api/health`, `/.well-known/sovereign-cell.json`, and clean `SIGTERM` stop (**down ~80% from `1.62 GB`**).
- **Verify `scripts/dev-deno.ts` live**: Requires a CI/host environment with Deno 2 installed (absent in current VM).
- **CI/CD & Browser E2E:** *CI shipped (`v0.3.23`).* `.github/workflows/ci.yml` runs `npm run check`, `npm run test:conformance`, and `npm run test:distributions` on every push/PR to `main`. Expand CDP/Playwright coverage (`test:ui`) across SSR hydration, offline queue, real WebAuthn/OTP UI, custom-domain routing, and all `17` app UIs.
- **Standalone conformance runner:** *Shipped (`v0.3.22–v0.3.26`).* `npm run test:conformance` (`scripts/conformance.mjs`) verifies 7 protocol invariants (incl. `hosts.e2ee_epoch_parity`) + optional `--url <origin>` live probe.
- **Milestone 5 Foundation (*Active `v0.3.23–v0.3.27`*):**
  - **Done (`v0.3.23`):** Pure `ProjectionIndexer` port + `extractIndexDocuments` + `buildJsonLdExport` (`src/kernel/indexer.ts`), disposable `SqliteProjectionIndexer` (`cell_idx_entities`, `cell_idx_fts` FTS5 w/ LIKE fallback in `src/runtime/sqlite-indexer.ts`), and cursor-resumable SSE/NDJSON CDC stream (`GET /api/cells/:id/events/stream?afterSeq=...`).
  - **Done (`v0.3.24`):** HTTP `?format=ndjson` & `?format=jsonld` / `Accept: application/ld+json` exports on `GET /api/cells/:id/export` (CF Workers + StandaloneHost via `formatCellExportResponse()`), reference disposable **`AppView` firehose aggregator** (`scripts/appview-indexer.mjs` / `npm run appview:sync`), and `src/runtime/e2ee-relay.ts`.
  - **Done (`v0.3.25–v0.3.26`):** Pure Stigmergic AI reactor loop guard (`src/kernel/reactors.ts`, `maxAgentHops`), typed tabular/Parquet-schema & CSV exports (`src/kernel/tabular.ts`, `?format=csv` & `?format=parquet-schema`), `GET/POST /api/cells/:id/e2ee/epochs` parity across CF DO, Worker, and StandaloneHost, and OPFS queue mirroring in `public/app.js`.
  - **Done (`v0.3.27`):** Zero-dependency **Go 1.24 standalone Merkle-DAG verifier CLI** (`tools/verify-log/main.go` / `npm run verify:go`, verified byte-for-byte against `identity.ts` incl. `<>&` HTML chars & tamper rejection), **portable read-only FTS5 SQLite snapshot CLI** (`scripts/build-sqlite-snapshot.mjs` / `npm run export:sqlite`), and **verified external app client loader** (`public/core/app-registry-client.js`).
  - **Open:** Parquet binary writer and dynamic WASM app isolate runtime.



# Sovereign Cell Scope Architecture & Abstraction Audit

This document maps all four operational scope layers of the protocol, distinguishes **enforced invariants** from **tracked abstraction leaks**, and defines the target zero-exception contracts. See [ARCHITECTURE_RULES.md](../ARCHITECTURE_RULES.md) for machine-enforced rules and [CORE_NOTES.md](../CORE_NOTES.md) for the non-negotiable Core Boundary Invariant.

> **Live Counts Rule:** Never hardcode catalog totals here. Inspect live scope counts dynamically via `GET /api/catalog`, `APP_REGISTRY` in `src/apps/index.ts`, or `{{catalog.*}}` tokens on Living Website Views.
>
> **Status Reconciliation (Post-M4):** Backend leaks tracked below (`src/kernel/envelope.ts`, `src/runtime/cell-do.ts` domain switches, `src/index.ts` direct `site.page` reads, and `public/apps/*.js` eager global registration) are **closed** (`0` app-namespace refs in `src/kernel/*` and `src/runtime/*`; `17/17` modules on `mountUi(scope, scopedUi)`). Still open: `public/app.js` (`277` cross-app refs, `ENTITY_PRIMARY_SHELL_MAP`, `deriveContextTopic`), `public/apps/site-ui.js` (`38` non-`site` lines, `0` callers of `registerSite*` hooks), `public/styles.css` (`67` app-specific selectors), and `"open"` default / `?token=` query auth (deferred).

---

## 1. The 4 Scope Layers

### Layer A — Domain & Product Scope (`APP_REGISTRY` & `APP_PACKS`)
- Defined in `src/apps/index.ts`.
- **Empty-First Guarantee:** Every new Space boots with `installedAppIds = []` and exposes only `kernel.installApp`, `kernel.uninstallApp`, and `kernel.configureUi`.
- **Capability Bands:**
  1. **Core & Contextual Primitives:** `core` (Directory & `@handle`s), `activity` (Tasks/Schedule), `chat` (Rooms & Record Threads), `mail` (Contextual Item Email & Relay — configured via `src/apps/mail.ts`, `public/apps/mail-ui.js`, and `scripts/mail-relay.mjs`), `collab` (Keystroke-OT Shared Notes), `devices` (Multi-device `did:p256` pairing/revocation).
  2. **Foundational Domain Cores:** `family`, `friends`, `tribal`, `trade`, and `business` (`inventory` + `invoicing`).
  3. **Web & UX Layer:** `site` (Living Website Views & `site.publishable` wildcard trait) and `insights` (Opt-in sanitized DOM session replays, heatmaps & voice UX feedback via Layer-6 App Streams/Blobs).
  4. **Vertical / Operational Suites:** `social`, `barter`, `projects`, and `tour`.
- **Starter Packs:** Curated combinations (`APP_PACKS`) install apps with topological dependency resolution and optional sample seeds.

### Layer B — Access, Partial-Mount & Capability Scope Lenses (`ScopeLensSpec` & `MountGraph`)
- Implemented in `src/kernel/lens.ts` and `src/kernel/access.ts`.
- **Coarse Scopes & Access Modes:** `read` | `write` | `admin` across opaque `sc_` tokens and stateless multi-hop `did:p256` `scgrant_` capability links, paired with `"token-required"`, `"public-read"`, and opt-in `"open"` modes.
- **Declarative Virtual Sub-Cells & Micro-Level Slicing:** `narrowScopeLens()` monotonically attenuates:
  - `cells`, `peers` (cross-Space visibility and mounting)
  - `entities`, `withTraits`, `registers`, `intents`
  - `scopeRefs` (single-record or subgraph anchoring)
  - `where` (exact and range/set predicates)
  - `fields` / `excludeFields` (per-entity read-projection redaction masks enforced uniformly across `/state`, SSR prehydration, live WS deltas, MCP, and exports)
  - `mode` (`full` | `projection-only` | `register-only` | `window`) enabling single-metric partial mounts with zero underlying record exposure
  - `maxHops` (delegation chain depth)
- **Cross-Cell Composition (`MountGraph` & Disposable `AppView`):** Experience Views compose 1–20 Cells directly via symmetric `@cell::entity::id` mounts (`ViewKernel` joins, rollups, and Intent-vs-Envelope write routing) or 20–100k+ Cells via Disposable Network `AppView` firehose indexers honoring the exact same `ScopeLensSpec` contract.

### Layer C — 6-Circle App Isolation Scope (`AppScopeManifest` & `AppCapabilities`)
- Defined in `src/kernel/ir.ts` and guarded by `test/congruency.test.ts`.
- Every app is constrained to:
  - `<appId>.*` namespace for entities, traits, intents, and registers
  - Acyclic `dependencies` DAG (with `core` at `dependencies: []`)
  - Explicit `optionalBridges`, `polymorphicTraits`, and unique `claimedShells`
  - Field-level write sandboxing for wildcard `traitExtensions`
- **Acyclic Layer Rule:** `src/kernel/*` never imports `src/runtime/*`, `src/apps/*`, or `cloudflare:*`. `src/apps/*` never imports `src/runtime/*` or `cloudflare:*`.

### Layer D — Layer-7 Browser `UiScope` & `<sc-sandbox-frame>`
- Implemented in `public/app.js` (`createUiScope()` and `ScSandboxFrame`).
- `createUiScope()` provides `AbortController`-backed disposable lenses (`projectState`, `getState`, `canDispatch`, `dispatchIntent`, `narrow`, `onSignal`).
- `<sc-sandbox-frame>` isolates external HTTPS micro-frontends with deny-by-default `allowed-intents`.
- **Current Gap (Track 3):** UI modules under `public/apps/*.js` still register globals eagerly on import rather than exporting `mountUi(scope)` with automatic disposal of injected `<style data-app-style="...">` tags, widgets, site actions, and lifecycle hooks.

---

## 2. Full Abstraction Leak Register (Verified Backlog)

To reach **strict, zero-exception 7-layer abstraction**, the following verified couplings are tracked for removal via generic primitives:

| Layer / Location | Current Coupling | Target Generic Primitive |
| :--- | :--- | :--- |
| `src/kernel/envelope.ts` | Domain-specific `buildCrossSpacePayloadSpec()` switch (`business.*`, `invoicing.*`, `trade.*`, `tour.*`, `chat.*`, `collab.*`); temporary Circle-0 exception in `test/congruency.test.ts`. | `AppPackage.envelope.translators` registered per app in `APP_REGISTRY`. |
| `src/runtime/cell-do.ts` | `SAFE_ENVELOPE_INTENTS`, `collab.note` OT checks, `business.unit` / `tour.stop` / `tour.leg` envelope setup, and `sanitizeView()` allowlisting `"mounted"` instead of `"cross-space"`. | `AppPackage.envelope.safeIntents`, generic collaborative-text trait/capability check, and synced `STATIC_VIEWS`. |
| `src/index.ts` | Direct `site.page` projection read for `/s/:cellId` OG metadata. | `AppPackage.surfaceAdapter` (`routePrefix`, `resolveMeta`, `renderSsrFallback`, `listPublishedRoutes`, `listFeedItems`). |
| `public/app.js` | Hardcoded domain references (`friends`, `chat`, `business`, `collab`, `devices`, `tribal`, `inventory`, `trade`, `family`, `tour`, `invoicing`, `barter`, `projects`, `social`, `mail`, `site`), `ENTITY_PRIMARY_SHELL_MAP`, `deriveContextTopic()`, `setFocus()` entity branches, `activeShell?.id === "site"` checks, and forced `url.pathname = "/"`. | `ShellDef.routePrefix` / `visitorMode`, dynamic entity-to-shell resolution, and generic host hooks (`registerDiscussionProvider`, `registerComposerChannel`, `registerActivityProvider`, `registerDeviceAdapter`, `registerPrimaryNoteProvider`, `registerFocusAlias`, `registerContextTopic`). |
| `public/styles.css` | Feature-scoped `.record-mail-*` rules in the frozen host stylesheet (violates Anti-Collapse Rule #1). | Move into `public/apps/mail-ui.js` via `ui.injectStyle(...)`. |
| `public/apps/site-ui.js` | Direct reads of other apps' schemas (`PREFERRED_ENTITY_ORDER`, `PREFERRED_ACTION_ORDER`, `inventory.stockLedger`, `tribal.governanceLedger`, `collab.note`, `devices.registerDevice`). | `registerSiteCardDecorator()`, `registerSiteArticleSource()`, `registerSiteActionDefault()`, and `entity.publicPriority` / `site.publishable` metadata. |
| `public/apps/*.js` | No module exports `mountUi(scope)`; cross-app refs remain in domain UIs (`business-ui -> invoicing/inventory`, `social-ui -> family`, `barter-ui -> family`, `core-ui -> multiple domain apps`). | Incremental migration to `export function mountUi(scope)` + `scope.signal` teardown and declared bridge hooks. |

---

## 3. Contextual Integration Checklist (`mail` Example)

New apps that integrate seamlessly across shared records (such as the unified Activity + Chat + Mail record drawer) must satisfy every contract below:
1. Declare `scope: AppScopeManifest` in `src/apps/<id>.ts`.
2. Declare `feedVisibility` on every intent for schema-driven feeds.
3. Declare `archive` lifecycle IR whenever UI/scripts filter `archived !== true`.
4. Register `ui.registerInboxProvider(...)` when failed/pending items need triage.
5. Keep all feature CSS inside `public/apps/<id>-ui.js` via `ui.injectStyle(...)`.
6. Plug into host drawers through generic provider hooks — never rely on accidental field matches (note: `getRecordActivityItems()` in `public/app.js` currently excludes only `chat.message`, so `mail.dispatch` is latently matched even though `renderUnifiedCollabChip()` currently avoids double-counting because `mail.dispatch` has no `"planned"` status).
7. Add app coverage to `APP_PACKS` (where appropriate) and `test/congruency.test.ts`.

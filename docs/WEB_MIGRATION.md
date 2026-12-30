# Entire Web Migration Congruency Blueprint

This blueprint defines how **every website — both internal to this repository and migrated from external CMS, static, or storefront stacks — achieves 100% parity** as a first-class Layer-7 **Experience View over one or many mounted Sovereign Cells** (`/s/:cellId`, multi-Cell `MountGraph`, or mapped custom domain). See [SCOPES.md](SCOPES.md) for isolation contracts and [UX_CONGRUENCY.md](UX_CONGRUENCY.md) for UX acceptance criteria.

> **Core Mental Model:** Cells hold sovereign truth (Merkle DAG Fact Logs + deterministic Registers); websites are **disposable, declarative Experience Views across *any* set of full or partially-mounted Cells**—mounting 1–20 Cells live via `MountGraph`, or scaling to 20–100k+ Cells via **Disposable Network `AppView`** firehose indexers with zero vendor lock-in.
>
> **Status Reconciliation (Post-M4):** Stages 1–6 are implemented across Cloudflare DO, Node 22, and Bun 1.2 (`AppPackage.surfaceAdapter`, canonical `/s/:cellId(/:slug)` & custom-domain routing, `#sc-initial-state` + JSON-LD + `sitemap.xml` + `feed.json`, `public/tour.html` deleted + `301` → `/s/tour`, remote `MountGraph` SSR origins via `fetchRemoteMountSnapshot`, and `scripts/import-site.mjs`). Still open: `site-ui.js` cross-app refs (`38` non-`site` lines), `registerSite*` adoption, `?token=` removal (deferred), and M5 Disposable Network `AppView` indexer.

---

## 1. 6-Stage Congruency Matrix

| Stage | Current State | Target Full-Abstraction State |
| :--- | :--- | :--- |
| **1. Generic Surface Adapter** | `AppPackage.surfaceAdapter` wired in `src/index.ts` for `/s/:cellId` SSR, `sitemap.xml`, and `feed.json`. | Extend `AppSurfaceAdapter` with `ExperienceViewSpec` / `MountGraph` resolution so any website can compose sections from 1..N mounted Cells (full, `projection-only`, or `register-only` slices). |
| **2. Canonical URLs & Visitor Chrome** | `public/app.js` rewrites `/s/:cell/:slug` back to `/?cell=...`; nav uses `<button>` elements. | `ShellDef.routePrefix` + `visitorMode`; real `<a href="/s/:cell/:slug">` links with progressive SPA interception; zero duplicate visitor chrome. |
| **3. Edge Semantic SSR, SEO & Feeds** | Worker embeds `#sc-initial-state` and `renderSsrFallback`; browser does not hydrate `#sc-initial-state` yet; no JSON-LD yet. | Browser hydrates `#sc-initial-state` synchronously on boot; edge emits semantic `<header>`, `<nav>`, `<main>`, `<article>`, `<script type="application/ld+json">`, `/s/:cellId/sitemap.xml`, and `/s/:cellId/feed.json` (strictly auth/lens gated with `fields`/`excludeFields` masks). |
| **4. Retire Standalone HTML Islands** | `public/tour.html` lives directly in `public/` root outside `/s/:cellId`. | Full parity via `/s/tour` (`site` + `tour.*` slots), remove `public/tour.html`, and tighten `public/` root allowlist (`index.html`, `app.js`, `styles.css`). |
| **5. Custom Domain & Multi-Cell / `AppView` Scale** | `resolveCellIdFromHost` resolves `Host` headers to a Space; direct `MountGraph` handles small fan-in. | Custom domains resolve directly to single-Cell or multi-Cell `ExperienceViewSpec`s at `/` and `/:slug`, seamlessly backed by direct live mounts (1–20 Cells) or Disposable Network `AppView` indexers (20–100k+ Cells) with signed origin proofs. |
| **6. 1-Click External Web Importer** | Migrating external pages, catalogs, or media requires manual intents. | Studio UI + CLI/MCP importer converts Markdown/HTML pages, sitemaps, CSV catalogs, and media files into `site.page`, `site.section`, article records, domain entities, and Layer-6 App Blobs via batched idempotent intents (`Idempotency-Key`). |

---

## 2. Structural Abstraction Prerequisites

Achieving true web congruency and micro-level UX slicing (individual fields, single derived register metrics, single scoped action buttons, graceful per-mount offline pills) without collapsing layers requires finishing the remaining host purity steps tracked in [SCOPES.md](SCOPES.md):
- **Field-level `ScopeLensSpec` masks (`fields` / `excludeFields`) & `mode: "register-only"`** so public `/s/` projections, SSR prehydration, live WS deltas, and MCP tools share one authoritative redaction engine.
- **Zero cross-app references in `public/apps/site-ui.js`** via `registerSiteCardDecorator()`, `registerSiteArticleSource()`, and `registerSiteActionDefault()`.
- **App-owned Envelope translators & safe intents** (`AppPackage.envelope`), eliminating Circle-0 and Layer-6 exceptions in `src/kernel/envelope.ts` and `src/runtime/cell-do.ts`.
- **Disposable `mountUi(scope)` lifecycle** across all `public/apps/*-ui.js` modules so installing/uninstalling a web surface leaves zero orphan styles, listeners, or background loops.
- **Declarative `ShellDef` / `ExperienceViewSpec` IR ownership** removing hardcoded `ENTITY_PRIMARY_SHELL_MAP` and `deriveContextTopic()` tables from `public/app.js`.

---

## 3. External Site Migration Playbook

1. **Provision target Space:** Create an empty Space (`installedAppIds = []`) and install the minimum required apps (e.g. `core`, `site`, `collab`, plus any catalog/booking app).
2. **Import content & assets:**
   - Upload static images/media via Layer-6 App Blobs (`/api/cells/:id/apps/site/blobs/:key`) so media travels with the Space and supports HTTP `206` Range streaming.
   - Import Markdown/HTML pages as article records (or `site.page` + `site.section` specs) using deterministic `Idempotency-Key` headers.
   - Import structured catalogs/listings via domain intents rather than duplicating records inside CMS text.
3. **Configure redirects & canonical slugs:** Preserve original URL slugs in `site.page.slug` and map any legacy paths before switching DNS.
4. **Verify public lens & metadata:**
   - Check `/s/:cellId/sitemap.xml`, `/s/:cellId/feed.json`, and raw SSR HTML (`curl`) before JS runs.
   - If the Space is locked, mint a tightly scoped `scgrant_` link with explicit `intents`, `entities`, and `fields`/`excludeFields` masks.
   - Validate all-device targets, keyboard scrollability, and dark/light contrast using `npm run check` and browser inspection.
5. **Switch DNS / custom domain:** Point the domain mapping to the Space once SSR, redirects, and live WebSocket actions pass verification.

---

## 4. Backwards Compatibility Rules

- Existing query-param links (`?cell=...&view=...&tab=...&mode=visit`) must continue to resolve and upgrade cleanly.
- Fragment capability tokens (`#token=scgrant_...` and `#token=sc_...`) must never be logged, leaked in SSR HTML, or sent to origin servers.
- Uninstalling `site` (or any domain app) preserves historical hash-chained events losslessly while immediately removing its routes and public UI surfaces.

# Sovereign Cell Architecture & Anti-Collapse Rules

These rules are **machine-enforced** by [`test/congruency.test.ts`](test/congruency.test.ts) and [`test/kernel.test.ts`](test/kernel.test.ts). Any PR or agent edit that violates them fails `npm run check`.

---

## 1. App-First Feature Delivery (Zero Feature Collapse)
Every user-facing capability MUST be delivered as an opt-in **Layer-5 App** (`src/apps/<id>.ts`) paired with a manifest-loaded **Layer-7 App UI module** (`public/apps/<id>-ui.js` declared via `uiModuleUrl`).

- **Never** add feature-specific endpoints under `/api/cells/:id/<feature>/*` in `src/index.ts` or `scripts/dev-local.mjs`.
- **Never** add feature-specific tables in `src/runtime/sqlite-store.ts`.
- **Never** add feature-specific views to `STATIC_VIEWS` in `public/app.js`, feature `<script>` / `import` statements to `public/app.js`, feature buttons to `public/index.html`, or feature CSS to `public/styles.css` (inject scoped CSS from `public/apps/<id>-ui.js` via `ui.injectStyle(...)`).

---

## 2. Host Freeze (Layer 6 & Host Layer 7)
The runtime host (`src/runtime/*`, `src/index.ts`) and Layer-7 shell host (`public/app.js`, `public/index.html`, `public/styles.css`) are **strictly domain-agnostic**.

- **`public/` root allowlist**: Only `app.js`, `index.html`, and `styles.css` may live directly in `public/` (`tour.html` was retired in favor of `/s/tour`, with a `301` redirect). All app modules live in `public/apps/`, and shared browser core modules live in `public/core/`.
- **`STATIC_VIEWS` allowlist**: Frozen to `["apps", "cross-space", "events", "schema"]`. Every other workspace view is a declarative `ShellDef`, entity view, or `registerStageSlot` owned by an installed app.
- **SQLite table allowlist**: `src/runtime/sqlite-store.ts` may only define generic Cell protocol tables (`events`, `cell_meta`, `cell_shred_keys`, `cell_archive_state`, `live_drafts`, `cell_tokens`, `cell_envelopes`, `cell_checkpoints`, `cell_revoked_grants`, `cell_access_log`) and generic app-scoped storage primitives (`cell_app_streams`, `cell_app_stream_items`, `cell_app_blobs`, `cell_app_blob_chunks`).

---

## 3. The Missing-Primitive Protocol
If an app needs a capability the kernel or host does not yet provide (for example: high-frequency erasable streams, binary media blobs with HTTP `206` Range streaming, lifecycle hooks, or site extension actions):

1. **Extract the smallest generic, domain-agnostic primitive** into Layer 6 (`src/runtime/*`) or Host Layer 7 (`scopedUi` facade passed to `mountUi(scope, scopedUi)`).
2. **Gate every Layer-6 app primitive on installed app membership** (`isAppInstalledInCell(cellId, appId)`). If an app is not installed in a Space, its storage endpoints return `404` and its UI hooks dispose cleanly.
3. **Keep 100% of domain logic, sanitization, aggregation, and UI inside the Layer-5/7 App** (`src/apps/<id>.ts` + `public/apps/<id>-ui.js`).

---

## 4. Empty-First Space Guarantee
A Space with `installedAppIds = []` must have:
- **Zero** background recorders, timers, or polling loops for uninstalled apps.
- **Zero** feature chrome, buttons, overlays, or CSS from uninstalled apps.
- **Clean teardown**: Uninstalling an app disposes its `UiScope`, calls `onDispose` on its lifecycle hooks, removes its topbar/site widgets, and stops all background activity immediately.

---

## 5. Core Purity & 6-Circle Scope Guard
- **Acyclic layers**: `src/kernel/*` never imports `src/runtime/*`, `src/apps/*`, or `cloudflare:*`. `src/apps/*` never imports `src/runtime/*` or `cloudflare:*`.
- **Core Boundary Invariant** (`CORE_NOTES.md`): Zero `person`, `personal`, `citizen`, `legalName`, `corporation`, or `resident` terminology, and no field key named `name`.
- **Brand-Free Protocol**: Zero hardcoded brand strings in protocol docs, host shell, or generic apps.
- **6-Circle `AppScopeManifest`**: Every app declares its `dependencies`, `claimedShells`, and `optionalBridges`, and never references another app's namespace outside that manifest.

---

## 6. Living Docs & Full-Abstraction Contracts
Operational scope audits, UX congruency targets, and web migration blueprints live under `docs/` (kept brand-free, Core-Boundary clean, and free of stale hardcoded catalog counts — enforced by `test/congruency.test.ts`):

- **Scopes & Abstraction Leak Register:** [`docs/SCOPES.md`](docs/SCOPES.md) — maps all 4 scope layers (`APP_REGISTRY`, `ScopeLensSpec`, 6-Circle `AppScopeManifest`, `UiScope`), tracks remaining host/kernel/cross-app couplings, and defines the contextual integration checklist.
- **UX Congruency Standard:** [`docs/UX_CONGRUENCY.md`](docs/UX_CONGRUENCY.md) — captures all-device invariants, immediate UX priorities, and known UX/integration defects.
- **Web Migration Blueprint:** [`docs/WEB_MIGRATION.md`](docs/WEB_MIGRATION.md) — defines the 6-stage congruency matrix and external site migration playbook for `/s/:cellId` and custom domains.

Host layers (`src/index.ts`, `src/runtime/*`, `src/kernel/*`, `public/app.js`, `public/styles.css`) and generic apps (`site`) must integrate cross-app features strictly through generic IR, adapter, and provider hooks rather than hardcoded domain identifiers.

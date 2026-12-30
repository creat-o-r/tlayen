# UX Congruency Standard & Improvement Backlog

This document captures our **enforced all-device UX invariants**, **high-leverage immediate UX improvements**, and **known UX defects** across workspace shells and public Living Website Views. For scope boundaries see [SCOPES.md](SCOPES.md); for full web parity see [WEB_MIGRATION.md](WEB_MIGRATION.md).

> **Status Reconciliation (Post-M4):** `public/tour.html` is **deleted** (with `301` redirect to `/s/tour`), `#sc-initial-state` synchronous hydration is **live** (slimmed to omit raw `events` & `registerHistory` — root `/s/:rootCell` SSR cut from `1.42 MB` → `~596 KB`), `mail-ui.js` registers `registerDiscussionProvider` + `registerComposerChannel`, and `sanitizeView()` lives in shared `src/runtime/ws-protocol.ts`. Still open: `public/app.js` `eventsTruncated` pagination loader, `public/styles.css` app selectors (`67`), and Playwright browser E2E verification.

---

## 1. Enforced All-Device Invariants

Machine-checked on every `npm run check` in `test/congruency.test.ts`:
- **Input-aware target sizes (WCAG 2.5.8 / 2.5.5):** `--target-size: 24px` default, `44px` under `@media (pointer: coarse)`.
- **Safe-area & focus clearance:** `env(safe-area-inset-top)` and `scroll-padding-top`.
- **Fluid viewport & grid discipline:** `100dvh` (zero legacy `100vw` / `100vh`), zero root `overflow-x: hidden|clip`, zero unguarded fixed-pixel `repeat(auto-fit|fill, minmax(Npx, 1fr))`.
- **Accessible data tables:** Every `.table-wrapper` requires `tabindex="0"`, `role="region"`, and `aria-label` or `aria-labelledby`.
- **Mobile navigation parity:** Every registered whole-UI shell renders `.shell-bottom-nav`.
- **Seamless unified record drawer:** Related comments, chat messages, contextual mail, and follow-up activities belong together on the record — wired via generic host provider hooks so uninstalling any channel removes it cleanly.

---

## 2. Prioritized Immediate UX Improvements

| Priority | Improvement | Problem Today | Acceptance Criteria |
| :---: | :--- | :--- | :--- |
| **P1** | **Canonical `/s/:cellId(/:slug)` URLs & `<a>` links** | `syncUrlViewAndSplit()` in `public/app.js` resets `url.pathname = "/"` on navigation; `site-ui.js` uses `<button data-shell-tab="page:...">` instead of `<a href>`. | Clean paths persist on push/pop/reload; Cmd/Ctrl-click and middle-click open real tabs; legacy `?cell=&view=&tab=&mode=visit` links still resolve cleanly. |
| **P1** | **Instant First Paint (Zero Boot Waterfall)** | `src/index.ts` already fetches `stub.getState(cellId)` for `/s/:cellId` OG tags, then discards it — leaving visitors staring at `"Opening space…"`. | Edge embeds `<script id="sc-initial-state" type="application/json">` (escaping `</script`) + semantic SSR fallback HTML; browser hydrates synchronously before WebSocket connect. |
| **P1** | **Clean Visitor Mode vs. Steward Chrome** | Public `/s/:cellId` duplicates controls across masthead, `.sc-site-visitor-float`, and mobile `.shell-bottom-nav`; `tour-ui.js` hides `#switch-workspace-btn` and `Ctrl+K` with `!important` in workspace mode. | Visitor Mode shows a single clean surface with one unobtrusive corner toggle; workspace `#spatial-topbar` navigation (`Spaces` + `Ctrl+K`) remains available across all steward shells. |
| **P2** | **Visual Site Studio & Progressive Forms** | `site.createSection` / `site.updateSection` expose a raw 20-field modal requiring typed internal IDs; wildcard extension traits add fields to unrelated creation modals. | Split-pane composer with schema dropdowns, ↑/↓ section reorder, desktop/mobile preview toggle, App Blob image upload, and collapsible `<details>` disclosure for optional extension-trait fields in `#intent-dialog`. |
| **P2** | **Interactive Scope-Lens Share Preview** | `ScopeLensSpec` and `scgrant_` links lack a visual preview before sharing. | Share / Invite dialog renders a live **"See What They See"** preview via `createUiScope(lens)` showing exactly which tabs, entities, fields, and actions the recipient receives. |

---

## 3. Tracked UX & Integration Defects

- **`sanitizeView()` drift (`src/runtime/cell-do.ts`):** Allowlists `"mounted"` instead of `"cross-space"` (matching `STATIC_VIEWS` in `public/app.js`).
- **Latent `getRecordActivityItems()` coupling (`public/app.js`):** Skips only `chat.message`, so `mail.dispatch` enters `acts`; `renderUnifiedCollabChip()` currently avoids double-counting only because `mail.dispatch` has no `"planned"` status. Replace with an explicit trait/provider registry.
- **Host CSS leak (`public/styles.css`):** `.record-mail-fields`, `.record-mail-head`, `.record-mail-subject` belong in `public/apps/mail-ui.js` via `ui.injectStyle(...)`.
- **`mail` UX completeness:** Add `registerInboxProvider` for failed/bounced deliveries, `archive` lifecycle IR, `feedVisibility` declarations, and `AppScopeManifest`.
- **Standalone `public/tour.html`:** Diverges from `/s/tour` and duplicates theme/layout logic outside the `site` + `tour.*` slot architecture.

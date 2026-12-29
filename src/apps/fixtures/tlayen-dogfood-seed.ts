/**
 * Dogfood Release Fixture for the @tlayen Space (#tlayen)
 * Kept strictly outside the generic projects app module so projects stays 100% brand-free.
 */

import type { SeedIntentSpec } from "../../kernel/registry";

export const TLAYEN_PROJECT_SEED_INTENTS: SeedIntentSpec[] = [
  {
    "intentId": "core.createContact",
    "effectiveDate": "2026-12-25",
    "payload": {
      "__eventId": "acct-tlayen-ops",
      "alias": "@tlayen-ops",
      "type": "unit",
      "notes": "Sovereign Cell release engineering & Cloudflare Workers Durable Objects deployment steward."
    }
  },
  {
    "intentId": "projects.assignContributor",
    "effectiveDate": "2026-12-25",
    "payload": {
      "contactId": "acct-tlayen-ops",
      "projectRole": "steward",
      "deployClearance": "production",
      "primaryStack": "#kernel-ir, #workers-sqlite-do, #ecdsa-p256, #ui-shells"
    }
  },
  {
    "intentId": "projects.createProject",
    "effectiveDate": "2026-12-25",
    "payload": {
      "__eventId": "proj-tlayen",
      "alias": "#tlayen",
      "summary": "Sovereign Cell Protocol — 7-layer alias-first operational engine on Cloudflare Workers + SQLite Durable Objects",
      "stage": "live",
      "runtimeTarget": "cloudflare-workers-do-sqlite",
      "workerSlug": "tlayen-sovereign-cell",
      "currentVersion": "v0.2.3 (05f216d7)",
      "stewardAlias": "@tlayen-ops",
      "stewardRef": "acct-tlayen-ops",
      "repoHandle": "#tlayen-sovereign-cell",
      "linkedCell": "@tlayen",
      "architectureNotes": "7-layer strict separation: (1) @alias/#handle Identity, ECDSA P-256 TOFU signing (did:p256:), ECDH P-256 + AES-256-GCM sealed boxes & signed scgrant_ capability grants, (2) Schema/Ontology IR (Entities, Traits, Intents, Registers), (3) SHA-256 Hash-Chained Fact Log + projection checkpoints + idempotency keys in SQLite Durable Objects (SovereignCellDO v1), (4) Deterministic Registers ordered by (effectiveDate ASC, seq ASC), (5) Capability-Sandboxed Domain Apps (14 apps, 9 packs), (6) Hibernatable WebSocket Keystroke OT Sync, Multi-Shard Mounting & Cross-Space Signed Envelopes, (7) Manifest-Driven Whole-UI Shells & Auto-MCP Tools."
    }
  },
  {
    "intentId": "projects.addFeature",
    "effectiveDate": "2026-12-25",
    "payload": {
      "__eventId": "feat-tlayen-01",
      "projectRef": "proj-tlayen",
      "alias": "#empty-first-kernel",
      "category": "kernel",
      "phaseTag": "phase-1-kernel",
      "status": "verified",
      "summary": "Empty-first CellEngine, Schema/Ontology IR, capability sandbox & auto-generated MCP tools",
      "shippedInVersion": "DEP-09 (76e15da7)",
      "ownerAlias": "@tlayen-ops",
      "details": "Every Cell starts with zero apps installed and exposes only kernel.installApp, kernel.uninstallApp, and kernel.configureUi until packages are opted in via hash-chained events."
    }
  },
  {
    "intentId": "projects.addFeature",
    "effectiveDate": "2026-12-25",
    "payload": {
      "__eventId": "feat-tlayen-02",
      "projectRef": "proj-tlayen",
      "alias": "#core-purity-guard",
      "category": "security",
      "phaseTag": "phase-1-kernel",
      "status": "verified",
      "summary": "Alias-only Core Boundary Invariant with automated purity guard & external traitExtensions",
      "shippedInVersion": "DEP-03 (3f762b18)",
      "ownerAlias": "@tlayen-ops",
      "details": "Enforces opaque IDs and @alias/#handle primitives while blocking statutory identity fields across every catalog entity, trait, intent, and register."
    }
  },
  {
    "intentId": "projects.addFeature",
    "effectiveDate": "2026-12-25",
    "payload": {
      "__eventId": "feat-tlayen-03",
      "projectRef": "proj-tlayen",
      "alias": "#hash-chained-fact-log",
      "category": "protocol",
      "phaseTag": "phase-1-kernel",
      "status": "verified",
      "summary": "Append-only SHA-256 hash-chained causal fact log in SovereignCellDO SQLite (v1 migration)",
      "shippedInVersion": "DEP-01 (34770dba)",
      "ownerAlias": "@tlayen-ops",
      "details": "Persists immutable causal events per Cell shard in Cloudflare Durable Object SQLite with canonical JSON hashing and verifyChain() integrity checks."
    }
  },
  {
    "intentId": "projects.addFeature",
    "effectiveDate": "2026-12-25",
    "payload": {
      "__eventId": "feat-tlayen-04",
      "projectRef": "proj-tlayen",
      "alias": "#deterministic-registers",
      "category": "kernel",
      "phaseTag": "phase-1-kernel",
      "status": "verified",
      "summary": "Chronological (effectiveDate ASC, seq ASC) register folds with lossless backdated replay",
      "shippedInVersion": "DEP-01 (34770dba)",
      "ownerAlias": "@tlayen-ops",
      "details": "Pure fold engine computing stock valuation, AR balances, cashflow, care hours, reciprocity, mutual credit clearing, quorum votes, and rollout ledgers."
    }
  },
  {
    "intentId": "projects.addFeature",
    "effectiveDate": "2026-12-25",
    "payload": {
      "__eventId": "feat-tlayen-05",
      "projectRef": "proj-tlayen",
      "alias": "#keystroke-ot-collab",
      "category": "sync",
      "phaseTag": "phase-2-renderers",
      "status": "verified",
      "summary": "Hibernatable WebSocket live_drafts keystroke OT patch stream, peer carets & presence",
      "shippedInVersion": "DEP-01 (34770dba)",
      "ownerAlias": "@tlayen-ops",
      "details": "Real-time operational-transform text patching over /ws/cells/:cellId with setWebSocketAutoResponse('ping','pong') hibernation and live caret preservation."
    }
  },
  {
    "intentId": "projects.addFeature",
    "effectiveDate": "2026-12-25",
    "payload": {
      "__eventId": "feat-tlayen-06",
      "projectRef": "proj-tlayen",
      "alias": "#access-tokens-scopes",
      "category": "security",
      "phaseTag": "phase-3-cells",
      "status": "verified",
      "summary": "Per-Cell open / token-required access modes with SHA-256 scoped capability tokens & revocation",
      "shippedInVersion": "DEP-10 (6b5a7be9)",
      "ownerAlias": "@tlayen-ops",
      "details": "Enforces read, write, and admin scopes plus per-intent allowlists via Bearer or X-Cell-Token headers, persisting only SHA-256 hashes in cell_tokens."
    }
  },
  {
    "intentId": "projects.addFeature",
    "effectiveDate": "2026-12-25",
    "payload": {
      "__eventId": "feat-tlayen-07",
      "projectRef": "proj-tlayen",
      "alias": "#legacy-causal-migration",
      "category": "runtime",
      "phaseTag": "phase-1-kernel",
      "status": "verified",
      "summary": "Automatic pre-kernel causal log reconciliation & DO SQLite column migration (actor_alias, alias)",
      "shippedInVersion": "DEP-09 (76e15da7)",
      "ownerAlias": "@tlayen-ops",
      "details": "Reconstructs topological kernel.installApp events for pre-kernel logs and migrates legacy actor_name/title SQLite columns inside ctx.storage.transactionSync."
    }
  },
  {
    "intentId": "projects.addFeature",
    "effectiveDate": "2026-12-25",
    "payload": {
      "__eventId": "feat-tlayen-08",
      "projectRef": "proj-tlayen",
      "alias": "#interactive-whitepaper",
      "category": "ui-shell",
      "phaseTag": "phase-2-renderers",
      "status": "verified",
      "summary": "In-app Sovereign Cell Protocol whitepaper renderer (/whitepaper.js) & 7-layer explorer",
      "shippedInVersion": "DEP-02 (0d198b67)",
      "ownerAlias": "@tlayen-ops",
      "details": "Renders the 7-layer protocol architecture, 5 universal kernel primitives, Dual-Consistency table, and Core Boundary Notes directly inside the client shell."
    }
  },
  {
    "intentId": "projects.addFeature",
    "effectiveDate": "2026-12-25",
    "payload": {
      "__eventId": "feat-tlayen-09",
      "projectRef": "proj-tlayen",
      "alias": "#workers-observability",
      "category": "observability",
      "phaseTag": "phase-3-cells",
      "status": "verified",
      "summary": "Cloudflare Workers structured JSON logs (100% sampling), traces (10%) & uploaded source maps",
      "shippedInVersion": "DEP-01 (34770dba)",
      "ownerAlias": "@tlayen-ops",
      "details": "Configured in wrangler.jsonc with compatibility_date 2026-12-25, nodejs_compat, upload_source_maps, observability.logs/traces, and SPA asset routing."
    }
  },
  {
    "intentId": "projects.addFeature",
    "effectiveDate": "2026-12-25",
    "payload": {
      "__eventId": "feat-tlayen-10",
      "projectRef": "proj-tlayen",
      "alias": "#time-travel-bundle-export",
      "category": "protocol",
      "phaseTag": "phase-2-renderers",
      "status": "verified",
      "summary": "Historical asOfSeq fact-log time-travel inspector & sovereign-cell-bundle/v1 JSON exports",
      "shippedInVersion": "DEP-04 (cd9e323c)",
      "ownerAlias": "@tlayen-ops",
      "details": "Allows inspecting workspace projections at any historical sequence number and exporting tamper-evident SHA-256 verified JSON bundles via /api/cells/:id/export."
    }
  },
  {
    "intentId": "projects.addFeature",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "feat-tlayen-11",
      "projectRef": "proj-tlayen",
      "alias": "#ecdsa-p256-handles",
      "category": "security",
      "phaseTag": "phase-5-federation",
      "status": "verified",
      "summary": "Cryptographic @handles via Web Crypto ECDSA P-256 (p256_), did:p256: DIDs & TOFU key pinning",
      "shippedInVersion": "DEP-36 (4936e615)",
      "ownerAlias": "@tlayen-ops",
      "details": "Verifies signed sovereign-cell-intent/v1 claims on dispatch, binds signingPubKey on handle claim (TOFU), and rejects unsigned or forged impersonation."
    }
  },
  {
    "intentId": "projects.addFeature",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "feat-tlayen-12",
      "projectRef": "proj-tlayen",
      "alias": "#deployment-log-cockpit",
      "category": "domain-app",
      "phaseTag": "phase-3-cells",
      "status": "verified",
      "summary": "Projects & Deployment Log app with rollout/feature registers, linked notes & cross-space sync",
      "shippedInVersion": "DEP-37 (74a51d1f)",
      "ownerAlias": "@tlayen-ops",
      "details": "Tracks #tlayen deployments, Cloudflare Workers version UUIDs, feature traceability, structured release notes, and handle-idempotent cross-space sync."
    }
  },
  {
    "intentId": "projects.addFeature",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "feat-tlayen-13",
      "projectRef": "proj-tlayen",
      "alias": "#ecdh-sealed-boxes",
      "category": "security",
      "phaseTag": "phase-5-federation",
      "status": "verified",
      "summary": "Multi-recipient end-to-end sealed boxes (ECDH P-256 + HKDF-SHA256 + AES-256-GCM enc:v1:)",
      "shippedInVersion": "DEP-36 (4936e615)",
      "ownerAlias": "@tlayen-ops",
      "details": "Encrypts sensitive text payloads for multiple ep256_ recipient public keys with per-recipient wrapped CEKs and ephemeral ECDH key agreement."
    }
  },
  {
    "intentId": "projects.addFeature",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "feat-tlayen-14",
      "projectRef": "proj-tlayen",
      "alias": "#signed-capability-grants",
      "category": "security",
      "phaseTag": "phase-5-federation",
      "status": "verified",
      "summary": "Delegable ECDSA-signed Capability Grants (scgrant_) with expiration & SQLite jti revocation",
      "shippedInVersion": "DEP-36 (4936e615)",
      "ownerAlias": "@tlayen-ops",
      "details": "Stateless UCAN-style signed capability tokens scoped to cellId, scopes, allowedIntents, and exp, checked against trusted Cell signers and cell_revoked_grants."
    }
  },
  {
    "intentId": "projects.addFeature",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "feat-tlayen-15",
      "projectRef": "proj-tlayen",
      "alias": "#cross-space-envelopes",
      "category": "protocol",
      "phaseTag": "phase-5-federation",
      "status": "verified",
      "summary": "Signed Cross-Space Envelopes (sovereign-cell-envelope/v1) for orders, invoices, trade & contact cards",
      "shippedInVersion": "DEP-36 (4936e615)",
      "ownerAlias": "@tlayen-ops",
      "details": "Translates local records into signed cross-Cell drafts delivered across Durable Object shards via /api/cells/:id/envelopes/(send|inbox|resolve)."
    }
  },
  {
    "intentId": "projects.addFeature",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "feat-tlayen-16",
      "projectRef": "proj-tlayen",
      "alias": "#sqlite-checkpoints-idempotency",
      "category": "runtime",
      "phaseTag": "phase-3-cells",
      "status": "verified",
      "summary": "Incremental SQLite projection checkpoints (cell_checkpoints) & idempotency_key deduplication",
      "shippedInVersion": "DEP-36 (4936e615)",
      "ownerAlias": "@tlayen-ops",
      "details": "Persists head projection snapshots in DO SQLite for fast replay and enforces idempotent intent retries via idx_events_idempotency_key."
    }
  },
  {
    "intentId": "projects.addFeature",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "feat-tlayen-17",
      "projectRef": "proj-tlayen",
      "alias": "#manifest-ui-shells",
      "category": "ui-shell",
      "phaseTag": "phase-2-renderers",
      "status": "verified",
      "summary": "Manifest-driven dynamic uiModuleUrl loader, 14 whole-UI shells, declarative layoutTree & congruency guard",
      "shippedInVersion": "DEP-15 (f63cc83e)",
      "ownerAlias": "@tlayen-ops",
      "details": "Eliminates static /apps/ imports from host shell; dynamically mounts 12 UI modules, 14 whole-UI experience shells, sandboxed iframes, and keyboard Inbox triage."
    }
  },
  {
    "intentId": "projects.addFeature",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "feat-tlayen-18",
      "projectRef": "proj-tlayen",
      "alias": "#multi-shard-federation",
      "category": "sync",
      "phaseTag": "phase-3-cells",
      "status": "verified",
      "summary": "Multi-shard workspace mounting (?mount=, @cell::id), <sc-record-embed> transclusion & project sync",
      "shippedInVersion": "DEP-35 (d0216b10)",
      "ownerAlias": "@tlayen-ops",
      "details": "Streams mounted secondary Cells over concurrent WebSockets, rewrites cross-shard refs, embeds remote records live, and deduplicates cross-space project merges."
    }
  },
  {
    "intentId": "projects.addFeature",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "feat-tlayen-19",
      "projectRef": "proj-tlayen",
      "alias": "#offline-conflict-quarantine",
      "category": "sync",
      "phaseTag": "phase-4-edge-sync",
      "status": "verified",
      "summary": "Optimistic offline-first intent queue with automatic reconnect flush & conflict quarantine",
      "shippedInVersion": "DEP-34 (f4dd9480)",
      "ownerAlias": "@tlayen-ops",
      "details": "Queues intents in per-Cell localStorage while offline, flushes sequentially on reconnect, and quarantines validation conflicts for review."
    }
  },
  {
    "intentId": "projects.addFeature",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "feat-tlayen-20",
      "projectRef": "proj-tlayen",
      "alias": "#people-activity-chat-docs",
      "category": "domain-app",
      "phaseTag": "phase-2-renderers",
      "status": "verified",
      "summary": "Core collaboration suite: People 360° CRM, Universal Activities & Planner, Scoped Chat & Docs Studio",
      "shippedInVersion": "DEP-24 (d7f5cf74)",
      "ownerAlias": "@tlayen-ops",
      "details": "Includes @handle autocomplete, handle history & key claiming (core), wildcard activity.trackable pulse/agenda/calendar/matrix, record-scoped chat, and live paper studio."
    }
  },
  {
    "intentId": "projects.addFeature",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "feat-tlayen-21",
      "projectRef": "proj-tlayen",
      "alias": "#commerce-inventory-invoicing",
      "category": "domain-app",
      "phaseTag": "phase-2-renderers",
      "status": "verified",
      "summary": "Business Operations, Weighted-Average Inventory & Accounts Receivable Invoicing suite",
      "shippedInVersion": "DEP-19 (fe240b77)",
      "ownerAlias": "@tlayen-ops",
      "details": "Unifies operating units, order conveyor, expenses, cashflow ledger, weighted-average stock valuation steppers, and invoicing-to-cashflow register bridges."
    }
  },
  {
    "intentId": "projects.addFeature",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "feat-tlayen-22",
      "projectRef": "proj-tlayen",
      "alias": "#family-social-barter",
      "category": "domain-app",
      "phaseTag": "phase-2-renderers",
      "status": "verified",
      "summary": "Family Hearth, Social Feed & Stories, Gatherings, and zero-sum Family Barter suite",
      "shippedInVersion": "DEP-15 (f63cc83e)",
      "ownerAlias": "@tlayen-ops",
      "details": "Models households, kinship roles, backdated care-hour ledgers, social posts/stories/RSVPs, and household mutual-credit swaps bridging into family.trustLedger."
    }
  },
  {
    "intentId": "projects.addFeature",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "feat-tlayen-23",
      "projectRef": "proj-tlayen",
      "alias": "#friends-projects-invites",
      "category": "domain-app",
      "phaseTag": "phase-2-renderers",
      "status": "verified",
      "summary": "Friends & Acquaintances circles, collaborative side-projects, 1-click invites, gear loans & tabs",
      "shippedInVersion": "DEP-28 (72a37cfb)",
      "ownerAlias": "@tlayen-ops",
      "details": "Supports ?invite=&peer=&project= 1-click link redemption, auto-provisioned peer handles, idempotent gear loan returns, and zero-sum reciprocity tabs."
    }
  },
  {
    "intentId": "projects.addFeature",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "feat-tlayen-24",
      "projectRef": "proj-tlayen",
      "alias": "#tribal-governance-trade",
      "category": "domain-app",
      "phaseTag": "phase-2-renderers",
      "status": "verified",
      "summary": "Tribal Commons & Quorum Governance + Polymorphic Counterparty-Agnostic Trade Clearing",
      "shippedInVersion": "DEP-19 (fe240b77)",
      "ownerAlias": "@tlayen-ops",
      "details": "Tracks clans, commons contribute/draw pools, vote deduplication/blocks/ratification, and polymorphic trade.participant clearing + dispute resolution across any entity."
    }
  },
  {
    "intentId": "projects.logDeployment",
    "effectiveDate": "2026-12-25",
    "payload": {
      "__eventId": "dep-tlayen-01",
      "deployCode": "DEP-01",
      "projectRef": "proj-tlayen",
      "environment": "production",
      "versionId": "34770dba-0328-4df7-889b-a1c4d6d977a6",
      "releaseTag": "v0.0.1",
      "deployedAtIso": "2026-12-25T00:31:25.003Z",
      "deployerAlias": "@tlayen-ops",
      "trafficPct": 100,
      "status": "superseded",
      "headline": "Genesis Cloudflare Workers + SovereignCellDO SQLite v1 rollout",
      "featuresSummary": "#hash-chained-fact-log, #deterministic-registers, #keystroke-ot-collab, #workers-observability",
      "releaseNotes": "Bundle: 67.66 KiB / gzip: 14.92 KiB · Cold startup: 2 ms. First live Cloudflare Workers deployment with SovereignCellDO SQLite v1 migration, /api/* + /ws/* routing, and SPA assets (/index.html, /styles.css, /app.js)."
    }
  },
  {
    "intentId": "projects.addDeploymentNote",
    "effectiveDate": "2026-12-25",
    "payload": {
      "__eventId": "dnote-tlayen-01",
      "alias": "#note-dep-01-34770dba",
      "projectRef": "proj-tlayen",
      "deploymentRef": "dep-tlayen-01",
      "featureRef": "feat-tlayen-03",
      "noteKind": "migration",
      "authorAlias": "@tlayen-ops",
      "summary": "DEP-01 (v0.0.1) · 67.66 KiB / gzip: 14.92 KiB · 2 ms startup",
      "body": "Cloudflare Version ID 34770dba-0328-4df7-889b-a1c4d6d977a6 deployed at 2026-12-25T00:31:25.003Z. First live Cloudflare Workers deployment with SovereignCellDO SQLite v1 migration, /api/* + /ws/* routing, and SPA assets (/index.html, /styles.css, /app.js)."
    }
  },
  {
    "intentId": "projects.logDeployment",
    "effectiveDate": "2026-12-25",
    "payload": {
      "__eventId": "dep-tlayen-02",
      "deployCode": "DEP-02",
      "projectRef": "proj-tlayen",
      "environment": "production",
      "versionId": "0d198b67-d82e-4485-8515-56fab0ccd627",
      "releaseTag": "v0.0.2",
      "deployedAtIso": "2026-12-25T00:49:59.997Z",
      "deployerAlias": "@tlayen-ops",
      "trafficPct": 100,
      "status": "superseded",
      "headline": "Added in-app Sovereign Cell Protocol whitepaper (/whitepaper.js)",
      "featuresSummary": "#interactive-whitepaper",
      "releaseNotes": "Bundle: 74.27 KiB / gzip: 16.40 KiB · Cold startup: 2 ms. Published interactive /whitepaper.js view presenting the 7-layer protocol architecture, dual-consistency model, and 5-phase roadmap."
    }
  },
  {
    "intentId": "projects.addDeploymentNote",
    "effectiveDate": "2026-12-25",
    "payload": {
      "__eventId": "dnote-tlayen-02",
      "alias": "#note-dep-02-0d198b67",
      "projectRef": "proj-tlayen",
      "deploymentRef": "dep-tlayen-02",
      "featureRef": "feat-tlayen-08",
      "noteKind": "release-note",
      "authorAlias": "@tlayen-ops",
      "summary": "DEP-02 (v0.0.2) · 74.27 KiB / gzip: 16.40 KiB · 2 ms startup",
      "body": "Cloudflare Version ID 0d198b67-d82e-4485-8515-56fab0ccd627 deployed at 2026-12-25T00:49:59.997Z. Published interactive /whitepaper.js view presenting the 7-layer protocol architecture, dual-consistency model, and 5-phase roadmap."
    }
  },
  {
    "intentId": "projects.logDeployment",
    "effectiveDate": "2026-12-25",
    "payload": {
      "__eventId": "dep-tlayen-03",
      "deployCode": "DEP-03",
      "projectRef": "proj-tlayen",
      "environment": "production",
      "versionId": "3f762b18-440c-4c0e-9ede-935887a43724",
      "releaseTag": "v0.0.3",
      "deployedAtIso": "2026-12-25T01:00:59.661Z",
      "deployerAlias": "@tlayen-ops",
      "trafficPct": 100,
      "status": "superseded",
      "headline": "Enforced alias-first Core Boundary Invariant & Core Purity Guard",
      "featuresSummary": "#core-purity-guard",
      "releaseNotes": "Bundle: 74.03 KiB / gzip: 16.42 KiB · Cold startup: 2 ms. Replaced statutory naming fields with neutral @alias/#handle primitives across core schemas and added automated Core Purity Guard assertions."
    }
  },
  {
    "intentId": "projects.addDeploymentNote",
    "effectiveDate": "2026-12-25",
    "payload": {
      "__eventId": "dnote-tlayen-03",
      "alias": "#note-dep-03-3f762b18",
      "projectRef": "proj-tlayen",
      "deploymentRef": "dep-tlayen-03",
      "featureRef": "feat-tlayen-02",
      "noteKind": "architecture",
      "authorAlias": "@tlayen-ops",
      "summary": "DEP-03 (v0.0.3) · 74.03 KiB / gzip: 16.42 KiB · 2 ms startup",
      "body": "Cloudflare Version ID 3f762b18-440c-4c0e-9ede-935887a43724 deployed at 2026-12-25T01:00:59.661Z. Replaced statutory naming fields with neutral @alias/#handle primitives across core schemas and added automated Core Purity Guard assertions."
    }
  },
  {
    "intentId": "projects.logDeployment",
    "effectiveDate": "2026-12-25",
    "payload": {
      "__eventId": "dep-tlayen-04",
      "deployCode": "DEP-04",
      "projectRef": "proj-tlayen",
      "environment": "production",
      "versionId": "cd9e323c-515d-46a5-9e33-40cc50ef25e7",
      "releaseTag": "v0.0.4",
      "deployedAtIso": "2026-12-25T01:07:42.854Z",
      "deployerAlias": "@tlayen-ops",
      "trafficPct": 100,
      "status": "superseded",
      "headline": "Portable sovereign-cell-bundle/v1 JSON export & Fact Log chain inspector",
      "featuresSummary": "#time-travel-bundle-export, #hash-chained-fact-log",
      "releaseNotes": "Bundle: 77.00 KiB / gzip: 16.95 KiB · Cold startup: 4 ms. Added /api/cells/:id/export verified bundle download and audit log hash-chain inspection UI."
    }
  },
  {
    "intentId": "projects.addDeploymentNote",
    "effectiveDate": "2026-12-25",
    "payload": {
      "__eventId": "dnote-tlayen-04",
      "alias": "#note-dep-04-cd9e323c",
      "projectRef": "proj-tlayen",
      "deploymentRef": "dep-tlayen-04",
      "featureRef": "feat-tlayen-10",
      "noteKind": "release-note",
      "authorAlias": "@tlayen-ops",
      "summary": "DEP-04 (v0.0.4) · 77.00 KiB / gzip: 16.95 KiB · 4 ms startup",
      "body": "Cloudflare Version ID cd9e323c-515d-46a5-9e33-40cc50ef25e7 deployed at 2026-12-25T01:07:42.854Z. Added /api/cells/:id/export verified bundle download and audit log hash-chain inspection UI."
    }
  },
  {
    "intentId": "projects.logDeployment",
    "effectiveDate": "2026-12-25",
    "payload": {
      "__eventId": "dep-tlayen-05",
      "deployCode": "DEP-05",
      "projectRef": "proj-tlayen",
      "environment": "production",
      "versionId": "86d1da95-f0a2-4f75-a427-4cc737c65a7f",
      "releaseTag": "v0.0.5",
      "deployedAtIso": "2026-12-25T01:09:50.958Z",
      "deployerAlias": "@tlayen-ops",
      "trafficPct": 100,
      "status": "superseded",
      "headline": "Responsive dark/light color-scheme & topbar presence polish",
      "featuresSummary": "#keystroke-ot-collab",
      "releaseNotes": "Bundle: 77.12 KiB / gzip: 16.99 KiB · Cold startup: 2 ms. Refined light/dark color-scheme tokens and live peer presence indicators in /styles.css and /app.js."
    }
  },
  {
    "intentId": "projects.addDeploymentNote",
    "effectiveDate": "2026-12-25",
    "payload": {
      "__eventId": "dnote-tlayen-05",
      "alias": "#note-dep-05-86d1da95",
      "projectRef": "proj-tlayen",
      "deploymentRef": "dep-tlayen-05",
      "featureRef": "feat-tlayen-05",
      "noteKind": "release-note",
      "authorAlias": "@tlayen-ops",
      "summary": "DEP-05 (v0.0.5) · 77.12 KiB / gzip: 16.99 KiB · 2 ms startup",
      "body": "Cloudflare Version ID 86d1da95-f0a2-4f75-a427-4cc737c65a7f deployed at 2026-12-25T01:09:50.958Z. Refined light/dark color-scheme tokens and live peer presence indicators in /styles.css and /app.js."
    }
  },
  {
    "intentId": "projects.logDeployment",
    "effectiveDate": "2026-12-25",
    "payload": {
      "__eventId": "dep-tlayen-06",
      "deployCode": "DEP-06",
      "projectRef": "proj-tlayen",
      "environment": "production",
      "versionId": "aaa277e8-4cc4-479f-80e1-ea56b4564700",
      "releaseTag": "v0.0.6",
      "deployedAtIso": "2026-12-25T01:13:05.383Z",
      "deployerAlias": "@tlayen-ops",
      "trafficPct": 100,
      "status": "superseded",
      "headline": "Aligned Whitepaper Core Boundary Notes & external overlay guidance",
      "featuresSummary": "#interactive-whitepaper, #core-purity-guard",
      "releaseNotes": "Bundle: 77.12 KiB / gzip: 16.99 KiB · Cold startup: 3 ms. Updated /whitepaper.js and client copy to document external edge-app traitExtensions outside core."
    }
  },
  {
    "intentId": "projects.addDeploymentNote",
    "effectiveDate": "2026-12-25",
    "payload": {
      "__eventId": "dnote-tlayen-06",
      "alias": "#note-dep-06-aaa277e8",
      "projectRef": "proj-tlayen",
      "deploymentRef": "dep-tlayen-06",
      "featureRef": "feat-tlayen-02",
      "noteKind": "release-note",
      "authorAlias": "@tlayen-ops",
      "summary": "DEP-06 (v0.0.6) · 77.12 KiB / gzip: 16.99 KiB · 3 ms startup",
      "body": "Cloudflare Version ID aaa277e8-4cc4-479f-80e1-ea56b4564700 deployed at 2026-12-25T01:13:05.383Z. Updated /whitepaper.js and client copy to document external edge-app traitExtensions outside core."
    }
  },
  {
    "intentId": "projects.logDeployment",
    "effectiveDate": "2026-12-25",
    "payload": {
      "__eventId": "dep-tlayen-07",
      "deployCode": "DEP-07",
      "projectRef": "proj-tlayen",
      "environment": "production",
      "versionId": "d6bda253-e2df-4400-b4b9-e24660394e25",
      "releaseTag": "v0.0.7",
      "deployedAtIso": "2026-12-25T01:16:28.025Z",
      "deployerAlias": "@tlayen-ops",
      "trafficPct": 100,
      "status": "superseded",
      "headline": "Native <dialog> & Popover workspace switcher and handle modal",
      "featuresSummary": "#core-purity-guard",
      "releaseNotes": "Bundle: 77.12 KiB / gzip: 16.99 KiB · Cold startup: 2 ms. Upgraded workspace switcher and @handle editor in /index.html and /app.js to native modal dialogs and popovers."
    }
  },
  {
    "intentId": "projects.addDeploymentNote",
    "effectiveDate": "2026-12-25",
    "payload": {
      "__eventId": "dnote-tlayen-07",
      "alias": "#note-dep-07-d6bda253",
      "projectRef": "proj-tlayen",
      "deploymentRef": "dep-tlayen-07",
      "featureRef": "feat-tlayen-02",
      "noteKind": "release-note",
      "authorAlias": "@tlayen-ops",
      "summary": "DEP-07 (v0.0.7) · 77.12 KiB / gzip: 16.99 KiB · 2 ms startup",
      "body": "Cloudflare Version ID d6bda253-e2df-4400-b4b9-e24660394e25 deployed at 2026-12-25T01:16:28.025Z. Upgraded workspace switcher and @handle editor in /index.html and /app.js to native modal dialogs and popovers."
    }
  },
  {
    "intentId": "projects.logDeployment",
    "effectiveDate": "2026-12-25",
    "payload": {
      "__eventId": "dep-tlayen-08",
      "deployCode": "DEP-08",
      "projectRef": "proj-tlayen",
      "environment": "production",
      "versionId": "9397afcd-d214-4e2b-bf44-2ff4d9ef9919",
      "releaseTag": "v0.0.8",
      "deployedAtIso": "2026-12-25T01:21:24.994Z",
      "deployerAlias": "@tlayen-ops",
      "trafficPct": 100,
      "status": "superseded",
      "headline": "Streamlined brand-free topbar chrome & URL ?cell= routing",
      "featuresSummary": "#empty-first-kernel",
      "releaseNotes": "Bundle: 75.71 KiB / gzip: 16.72 KiB · Cold startup: 3 ms. Removed hardcoded workspace branding from topbar and tightened normalizeCellId routing for per-shard URLs."
    }
  },
  {
    "intentId": "projects.addDeploymentNote",
    "effectiveDate": "2026-12-25",
    "payload": {
      "__eventId": "dnote-tlayen-08",
      "alias": "#note-dep-08-9397afcd",
      "projectRef": "proj-tlayen",
      "deploymentRef": "dep-tlayen-08",
      "featureRef": "feat-tlayen-01",
      "noteKind": "release-note",
      "authorAlias": "@tlayen-ops",
      "summary": "DEP-08 (v0.0.8) · 75.71 KiB / gzip: 16.72 KiB · 3 ms startup",
      "body": "Cloudflare Version ID 9397afcd-d214-4e2b-bf44-2ff4d9ef9919 deployed at 2026-12-25T01:21:24.994Z. Removed hardcoded workspace branding from topbar and tightened normalizeCellId routing for per-shard URLs."
    }
  },
  {
    "intentId": "projects.logDeployment",
    "effectiveDate": "2026-12-25",
    "payload": {
      "__eventId": "dep-tlayen-09",
      "deployCode": "DEP-09",
      "projectRef": "proj-tlayen",
      "environment": "production",
      "versionId": "76e15da7-1a22-4685-8c26-8cf38641a030",
      "releaseTag": "v0.0.9",
      "deployedAtIso": "2026-12-25T01:33:31.414Z",
      "deployerAlias": "@tlayen-ops",
      "trafficPct": 100,
      "status": "superseded",
      "headline": "Empty-first kernel lifecycle (installApp/uninstallApp) & legacy log migration",
      "featuresSummary": "#empty-first-kernel, #legacy-causal-migration",
      "releaseNotes": "Bundle: 92.31 KiB / gzip: 19.72 KiB · Cold startup: 2 ms. Every Cell now starts empty with zero apps installed; added reconcileLegacyPreKernelEvents to migrate pre-kernel DO SQLite logs losslessly."
    }
  },
  {
    "intentId": "projects.addDeploymentNote",
    "effectiveDate": "2026-12-25",
    "payload": {
      "__eventId": "dnote-tlayen-09",
      "alias": "#note-dep-09-76e15da7",
      "projectRef": "proj-tlayen",
      "deploymentRef": "dep-tlayen-09",
      "featureRef": "feat-tlayen-07",
      "noteKind": "migration",
      "authorAlias": "@tlayen-ops",
      "summary": "DEP-09 (v0.0.9) · 92.31 KiB / gzip: 19.72 KiB · 2 ms startup",
      "body": "Cloudflare Version ID 76e15da7-1a22-4685-8c26-8cf38641a030 deployed at 2026-12-25T01:33:31.414Z. Every Cell now starts empty with zero apps installed; added reconcileLegacyPreKernelEvents to migrate pre-kernel DO SQLite logs losslessly."
    }
  },
  {
    "intentId": "projects.logDeployment",
    "effectiveDate": "2026-12-25",
    "payload": {
      "__eventId": "dep-tlayen-10",
      "deployCode": "DEP-10",
      "projectRef": "proj-tlayen",
      "environment": "production",
      "versionId": "6b5a7be9-31a9-46bc-a5bd-bc7bcd807574",
      "releaseTag": "v0.0.10",
      "deployedAtIso": "2026-12-25T02:48:48.546Z",
      "deployerAlias": "@tlayen-ops",
      "trafficPct": 100,
      "status": "superseded",
      "headline": "Capability sandbox, SHA-256 scoped Cell tokens & initial community apps",
      "featuresSummary": "#access-tokens-scopes, #family-social-barter",
      "releaseNotes": "Bundle: 176.45 KiB / gzip: 33.14 KiB · Cold startup: 4 ms. Doubled Worker bundle (176.45 KiB) adding createSandboxedContext capability enforcement, SHA-256 cell_tokens, and Family/Social/Barter domain schemas."
    }
  },
  {
    "intentId": "projects.addDeploymentNote",
    "effectiveDate": "2026-12-25",
    "payload": {
      "__eventId": "dnote-tlayen-10",
      "alias": "#note-dep-10-6b5a7be9",
      "projectRef": "proj-tlayen",
      "deploymentRef": "dep-tlayen-10",
      "featureRef": "feat-tlayen-06",
      "noteKind": "architecture",
      "authorAlias": "@tlayen-ops",
      "summary": "DEP-10 (v0.0.10) · 176.45 KiB / gzip: 33.14 KiB · 4 ms startup",
      "body": "Cloudflare Version ID 6b5a7be9-31a9-46bc-a5bd-bc7bcd807574 deployed at 2026-12-25T02:48:48.546Z. Doubled Worker bundle (176.45 KiB) adding createSandboxedContext capability enforcement, SHA-256 cell_tokens, and Family/Social/Barter domain schemas."
    }
  },
  {
    "intentId": "projects.logDeployment",
    "effectiveDate": "2026-12-25",
    "payload": {
      "__eventId": "dep-tlayen-11",
      "deployCode": "DEP-11",
      "projectRef": "proj-tlayen",
      "environment": "production",
      "versionId": "e427e762-9379-4fed-80b4-f607d11a0c07",
      "releaseTag": "v0.0.11",
      "deployedAtIso": "2026-12-25T22:26:23.048Z",
      "deployerAlias": "@tlayen-ops",
      "trafficPct": 100,
      "status": "superseded",
      "headline": "Command palette (Ctrl/Cmd+K), quick-create (+) & keyboard Inbox triage",
      "featuresSummary": "#manifest-ui-shells",
      "releaseNotes": "Bundle: 176.45 KiB / gzip: 33.14 KiB · Cold startup: 3 ms. Added global search/jump command dialog and J/K/Enter/E keyboard triage shortcuts across Inbox items."
    }
  },
  {
    "intentId": "projects.addDeploymentNote",
    "effectiveDate": "2026-12-25",
    "payload": {
      "__eventId": "dnote-tlayen-11",
      "alias": "#note-dep-11-e427e762",
      "projectRef": "proj-tlayen",
      "deploymentRef": "dep-tlayen-11",
      "featureRef": "feat-tlayen-17",
      "noteKind": "release-note",
      "authorAlias": "@tlayen-ops",
      "summary": "DEP-11 (v0.0.11) · 176.45 KiB / gzip: 33.14 KiB · 3 ms startup",
      "body": "Cloudflare Version ID e427e762-9379-4fed-80b4-f607d11a0c07 deployed at 2026-12-25T22:26:23.048Z. Added global search/jump command dialog and J/K/Enter/E keyboard triage shortcuts across Inbox items."
    }
  },
  {
    "intentId": "projects.logDeployment",
    "effectiveDate": "2026-12-25",
    "payload": {
      "__eventId": "dep-tlayen-12",
      "deployCode": "DEP-12",
      "projectRef": "proj-tlayen",
      "environment": "production",
      "versionId": "cfc4d99e-9cc7-41c6-9859-cc456b864e68",
      "releaseTag": "v0.0.12",
      "deployedAtIso": "2026-12-25T22:37:40.818Z",
      "deployerAlias": "@tlayen-ops",
      "trafficPct": 100,
      "status": "superseded",
      "headline": "Split Workbench & Chat-First layout mode switchers",
      "featuresSummary": "#manifest-ui-shells",
      "releaseNotes": "Bundle: 176.45 KiB / gzip: 33.14 KiB · Cold startup: 3 ms. Added persisted Standard, Chat-First, and 2-col/3-col/grid Split Workbench modes via kernel.configureUi."
    }
  },
  {
    "intentId": "projects.addDeploymentNote",
    "effectiveDate": "2026-12-25",
    "payload": {
      "__eventId": "dnote-tlayen-12",
      "alias": "#note-dep-12-cfc4d99e",
      "projectRef": "proj-tlayen",
      "deploymentRef": "dep-tlayen-12",
      "featureRef": "feat-tlayen-17",
      "noteKind": "release-note",
      "authorAlias": "@tlayen-ops",
      "summary": "DEP-12 (v0.0.12) · 176.45 KiB / gzip: 33.14 KiB · 3 ms startup",
      "body": "Cloudflare Version ID cfc4d99e-9cc7-41c6-9859-cc456b864e68 deployed at 2026-12-25T22:37:40.818Z. Added persisted Standard, Chat-First, and 2-col/3-col/grid Split Workbench modes via kernel.configureUi."
    }
  },
  {
    "intentId": "projects.logDeployment",
    "effectiveDate": "2026-12-25",
    "payload": {
      "__eventId": "dep-tlayen-13",
      "deployCode": "DEP-13",
      "projectRef": "proj-tlayen",
      "environment": "production",
      "versionId": "12399b07-8cd3-4b9b-bd16-169461efbf5a",
      "releaseTag": "v0.0.13",
      "deployedAtIso": "2026-12-25T22:42:33.757Z",
      "deployerAlias": "@tlayen-ops",
      "trafficPct": 100,
      "status": "superseded",
      "headline": "Non-modal side Record Drawer inspector & discussion threads",
      "featuresSummary": "#people-activity-chat-docs",
      "releaseNotes": "Bundle: 176.45 KiB / gzip: 33.14 KiB · Cold startup: 3 ms. Replaced blocking detail modals with a right-docked single-scroll Record Drawer showing details, activities, and comments."
    }
  },
  {
    "intentId": "projects.addDeploymentNote",
    "effectiveDate": "2026-12-25",
    "payload": {
      "__eventId": "dnote-tlayen-13",
      "alias": "#note-dep-13-12399b07",
      "projectRef": "proj-tlayen",
      "deploymentRef": "dep-tlayen-13",
      "featureRef": "feat-tlayen-20",
      "noteKind": "release-note",
      "authorAlias": "@tlayen-ops",
      "summary": "DEP-13 (v0.0.13) · 176.45 KiB / gzip: 33.14 KiB · 3 ms startup",
      "body": "Cloudflare Version ID 12399b07-8cd3-4b9b-bd16-169461efbf5a deployed at 2026-12-25T22:42:33.757Z. Replaced blocking detail modals with a right-docked single-scroll Record Drawer showing details, activities, and comments."
    }
  },
  {
    "intentId": "projects.logDeployment",
    "effectiveDate": "2026-12-25",
    "payload": {
      "__eventId": "dep-tlayen-14",
      "deployCode": "DEP-14",
      "projectRef": "proj-tlayen",
      "environment": "production",
      "versionId": "338ad18c-ad0d-4e20-96c8-c82c381ef471",
      "releaseTag": "v0.0.14",
      "deployedAtIso": "2026-12-25T22:45:24.169Z",
      "deployerAlias": "@tlayen-ops",
      "trafficPct": 100,
      "status": "superseded",
      "headline": "Auto-hiding compact floating topbar & mobile viewport polish",
      "featuresSummary": "#manifest-ui-shells",
      "releaseNotes": "Bundle: 176.45 KiB / gzip: 33.14 KiB · Cold startup: 5 ms. Added scroll-state topbar compaction and safe-area responsive spacing in /styles.css and /app.js."
    }
  },
  {
    "intentId": "projects.addDeploymentNote",
    "effectiveDate": "2026-12-25",
    "payload": {
      "__eventId": "dnote-tlayen-14",
      "alias": "#note-dep-14-338ad18c",
      "projectRef": "proj-tlayen",
      "deploymentRef": "dep-tlayen-14",
      "featureRef": "feat-tlayen-17",
      "noteKind": "release-note",
      "authorAlias": "@tlayen-ops",
      "summary": "DEP-14 (v0.0.14) · 176.45 KiB / gzip: 33.14 KiB · 5 ms startup",
      "body": "Cloudflare Version ID 338ad18c-ad0d-4e20-96c8-c82c381ef471 deployed at 2026-12-25T22:45:24.169Z. Added scroll-state topbar compaction and safe-area responsive spacing in /styles.css and /app.js."
    }
  },
  {
    "intentId": "projects.logDeployment",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "dep-tlayen-15",
      "deployCode": "DEP-15",
      "projectRef": "proj-tlayen",
      "environment": "production",
      "versionId": "f63cc83e-87ef-4928-b2bf-005dcb166d2d",
      "releaseTag": "v0.0.15",
      "deployedAtIso": "2026-12-26T00:08:21.674Z",
      "deployerAlias": "@tlayen-ops",
      "trafficPct": 100,
      "status": "superseded",
      "headline": "Manifest-driven /apps/*.js UI split + Universal Activity & Chat apps",
      "featuresSummary": "#manifest-ui-shells, #people-activity-chat-docs, #family-social-barter",
      "releaseNotes": "Bundle: 218.52 KiB / gzip: 40.47 KiB · Cold startup: 4 ms. First dynamic uiModuleUrl deployment uploading 7 modular UI bundles (activity, chat, collab, business, family, social, barter) with wildcard traitExtensions."
    }
  },
  {
    "intentId": "projects.addDeploymentNote",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "dnote-tlayen-15",
      "alias": "#note-dep-15-f63cc83e",
      "projectRef": "proj-tlayen",
      "deploymentRef": "dep-tlayen-15",
      "featureRef": "feat-tlayen-17",
      "noteKind": "architecture",
      "authorAlias": "@tlayen-ops",
      "summary": "DEP-15 (v0.0.15) · 218.52 KiB / gzip: 40.47 KiB · 4 ms startup",
      "body": "Cloudflare Version ID f63cc83e-87ef-4928-b2bf-005dcb166d2d deployed at 2026-12-26T00:08:21.674Z. First dynamic uiModuleUrl deployment uploading 7 modular UI bundles (activity, chat, collab, business, family, social, barter) with wildcard traitExtensions."
    }
  },
  {
    "intentId": "projects.logDeployment",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "dep-tlayen-16",
      "deployCode": "DEP-16",
      "projectRef": "proj-tlayen",
      "environment": "production",
      "versionId": "72c767d3-782e-4957-852f-fbeecd153f64",
      "releaseTag": "v0.0.16",
      "deployedAtIso": "2026-12-26T00:27:17.376Z",
      "deployerAlias": "@tlayen-ops",
      "trafficPct": 100,
      "status": "superseded",
      "headline": "Dynamic slot switcher (Table / Cards / Board / Custom slots) & board drag lanes",
      "featuresSummary": "#manifest-ui-shells",
      "releaseNotes": "Bundle: 218.52 KiB / gzip: 40.47 KiB · Cold startup: 3 ms. Enabled per-entity view slot overrides and custom registerBoardLaneHandler state transitions."
    }
  },
  {
    "intentId": "projects.addDeploymentNote",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "dnote-tlayen-16",
      "alias": "#note-dep-16-72c767d3",
      "projectRef": "proj-tlayen",
      "deploymentRef": "dep-tlayen-16",
      "featureRef": "feat-tlayen-17",
      "noteKind": "release-note",
      "authorAlias": "@tlayen-ops",
      "summary": "DEP-16 (v0.0.16) · 218.52 KiB / gzip: 40.47 KiB · 3 ms startup",
      "body": "Cloudflare Version ID 72c767d3-782e-4957-852f-fbeecd153f64 deployed at 2026-12-26T00:27:17.376Z. Enabled per-entity view slot overrides and custom registerBoardLaneHandler state transitions."
    }
  },
  {
    "intentId": "projects.logDeployment",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "dep-tlayen-17",
      "deployCode": "DEP-17",
      "projectRef": "proj-tlayen",
      "environment": "production",
      "versionId": "6ef45888-eff1-47ad-9287-e4c3c4d8b6db",
      "releaseTag": "v0.0.17",
      "deployedAtIso": "2026-12-26T00:36:03.316Z",
      "deployerAlias": "@tlayen-ops",
      "trafficPct": 100,
      "status": "superseded",
      "headline": "Live <sc-record-embed> transclusion tokens inside Notes & Chat",
      "featuresSummary": "#keystroke-ot-collab, #people-activity-chat-docs",
      "releaseNotes": "Bundle: 218.52 KiB / gzip: 40.47 KiB · Cold startup: 3 ms. Added [[embed:entity:record]] live card rendering across collaborative notes and chat messages."
    }
  },
  {
    "intentId": "projects.addDeploymentNote",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "dnote-tlayen-17",
      "alias": "#note-dep-17-6ef45888",
      "projectRef": "proj-tlayen",
      "deploymentRef": "dep-tlayen-17",
      "featureRef": "feat-tlayen-05",
      "noteKind": "release-note",
      "authorAlias": "@tlayen-ops",
      "summary": "DEP-17 (v0.0.17) · 218.52 KiB / gzip: 40.47 KiB · 3 ms startup",
      "body": "Cloudflare Version ID 6ef45888-eff1-47ad-9287-e4c3c4d8b6db deployed at 2026-12-26T00:36:03.316Z. Added [[embed:entity:record]] live card rendering across collaborative notes and chat messages."
    }
  },
  {
    "intentId": "projects.logDeployment",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "dep-tlayen-18",
      "deployCode": "DEP-18",
      "projectRef": "proj-tlayen",
      "environment": "production",
      "versionId": "151dc07d-d747-4f20-8836-b45dccb43ed5",
      "releaseTag": "v0.0.18",
      "deployedAtIso": "2026-12-26T00:47:14.690Z",
      "deployerAlias": "@tlayen-ops",
      "trafficPct": 100,
      "status": "superseded",
      "headline": "Intent composer form side-panes & plain-English summaryTemplates",
      "featuresSummary": "#people-activity-chat-docs",
      "releaseNotes": "Bundle: 218.55 KiB / gzip: 40.47 KiB · Cold startup: 3 ms. Added contextual Chat/Activities side-panes inside #intent-dialog and declarative summaryTemplates across catalog intents."
    }
  },
  {
    "intentId": "projects.addDeploymentNote",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "dnote-tlayen-18",
      "alias": "#note-dep-18-151dc07d",
      "projectRef": "proj-tlayen",
      "deploymentRef": "dep-tlayen-18",
      "featureRef": "feat-tlayen-20",
      "noteKind": "verification",
      "authorAlias": "@tlayen-ops",
      "summary": "DEP-18 (v0.0.18) · 218.55 KiB / gzip: 40.47 KiB · 3 ms startup",
      "body": "Cloudflare Version ID 151dc07d-d747-4f20-8836-b45dccb43ed5 deployed at 2026-12-26T00:47:14.690Z. Added contextual Chat/Activities side-panes inside #intent-dialog and declarative summaryTemplates across catalog intents."
    }
  },
  {
    "intentId": "projects.logDeployment",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "dep-tlayen-19",
      "deployCode": "DEP-19",
      "projectRef": "proj-tlayen",
      "environment": "production",
      "versionId": "fe240b77-31f7-419e-a0ba-cfe2876ff5ec",
      "releaseTag": "v0.0.19",
      "deployedAtIso": "2026-12-26T05:21:50.434Z",
      "deployerAlias": "@tlayen-ops",
      "trafficPct": 100,
      "status": "superseded",
      "headline": "5 Domain Cores expansion (Family, Friends, Tribal, Trade, Business) & App Packs",
      "featuresSummary": "#commerce-inventory-invoicing, #tribal-governance-trade, #friends-projects-invites",
      "releaseNotes": "Bundle: 340.54 KiB / gzip: 58.52 KiB · Cold startup: 10 ms. Major expansion (340.54 KiB) shipping friends/tribal/trade UI modules, business.ts, /api/cells/:id/packs/:packId, and polymorphic trade.participant clearing."
    }
  },
  {
    "intentId": "projects.addDeploymentNote",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "dnote-tlayen-19",
      "alias": "#note-dep-19-fe240b77",
      "projectRef": "proj-tlayen",
      "deploymentRef": "dep-tlayen-19",
      "featureRef": "feat-tlayen-24",
      "noteKind": "architecture",
      "authorAlias": "@tlayen-ops",
      "summary": "DEP-19 (v0.0.19) · 340.54 KiB / gzip: 58.52 KiB · 10 ms startup",
      "body": "Cloudflare Version ID fe240b77-31f7-419e-a0ba-cfe2876ff5ec deployed at 2026-12-26T05:21:50.434Z. Major expansion (340.54 KiB) shipping friends/tribal/trade UI modules, business.ts, /api/cells/:id/packs/:packId, and polymorphic trade.participant clearing."
    }
  },
  {
    "intentId": "projects.logDeployment",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "dep-tlayen-20",
      "deployCode": "DEP-20",
      "projectRef": "proj-tlayen",
      "environment": "production",
      "versionId": "86338158-0f87-4b2d-b4d2-9a141571d1e3",
      "releaseTag": "v0.0.20",
      "deployedAtIso": "2026-12-26T05:53:58.069Z",
      "deployerAlias": "@tlayen-ops",
      "trafficPct": 100,
      "status": "superseded",
      "headline": "World Launchpad empty-space setup cards & sample data toggle",
      "featuresSummary": "#manifest-ui-shells",
      "releaseNotes": "Bundle: 340.54 KiB / gzip: 58.52 KiB · Cold startup: 6 ms. Added curated starting setup cards on empty Cells with optional sample-data seeding and whitepaper updates."
    }
  },
  {
    "intentId": "projects.addDeploymentNote",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "dnote-tlayen-20",
      "alias": "#note-dep-20-86338158",
      "projectRef": "proj-tlayen",
      "deploymentRef": "dep-tlayen-20",
      "featureRef": "feat-tlayen-17",
      "noteKind": "release-note",
      "authorAlias": "@tlayen-ops",
      "summary": "DEP-20 (v0.0.20) · 340.54 KiB / gzip: 58.52 KiB · 6 ms startup",
      "body": "Cloudflare Version ID 86338158-0f87-4b2d-b4d2-9a141571d1e3 deployed at 2026-12-26T05:53:58.069Z. Added curated starting setup cards on empty Cells with optional sample-data seeding and whitepaper updates."
    }
  },
  {
    "intentId": "projects.logDeployment",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "dep-tlayen-21",
      "deployCode": "DEP-21",
      "projectRef": "proj-tlayen",
      "environment": "production",
      "versionId": "67d337b1-3a1e-42cd-a946-6617c79b686f",
      "releaseTag": "v0.0.21",
      "deployedAtIso": "2026-12-26T06:04:48.167Z",
      "deployerAlias": "@tlayen-ops",
      "trafficPct": 100,
      "status": "superseded",
      "headline": "Tactile Business Operations conveyor, stock steppers & AR cashflow split",
      "featuresSummary": "#commerce-inventory-invoicing",
      "releaseNotes": "Bundle: 340.54 KiB / gzip: 58.52 KiB · Cold startup: 4 ms. Refined Operations desk with 1-click stock steppers, AR collection, and @container responsive grids."
    }
  },
  {
    "intentId": "projects.addDeploymentNote",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "dnote-tlayen-21",
      "alias": "#note-dep-21-67d337b1",
      "projectRef": "proj-tlayen",
      "deploymentRef": "dep-tlayen-21",
      "featureRef": "feat-tlayen-21",
      "noteKind": "release-note",
      "authorAlias": "@tlayen-ops",
      "summary": "DEP-21 (v0.0.21) · 340.54 KiB / gzip: 58.52 KiB · 4 ms startup",
      "body": "Cloudflare Version ID 67d337b1-3a1e-42cd-a946-6617c79b686f deployed at 2026-12-26T06:04:48.167Z. Refined Operations desk with 1-click stock steppers, AR collection, and @container responsive grids."
    }
  },
  {
    "intentId": "projects.logDeployment",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "dep-tlayen-22",
      "deployCode": "DEP-22",
      "projectRef": "proj-tlayen",
      "environment": "production",
      "versionId": "b0415bbe-8f36-4e2c-a1b7-18bbf7b7fa1b",
      "releaseTag": "v0.0.22",
      "deployedAtIso": "2026-12-26T06:15:58.238Z",
      "deployerAlias": "@tlayen-ops",
      "trafficPct": 100,
      "status": "superseded",
      "headline": "Whole-UI Experience Shells (Social, Family, Crew, Assembly, Market, Barter, Ops)",
      "featuresSummary": "#manifest-ui-shells",
      "releaseNotes": "Bundle: 340.54 KiB / gzip: 58.52 KiB · Cold startup: 4 ms. Registered dedicated whole-UI experience shells via registerShell across all domain UI modules with topbar shell switcher."
    }
  },
  {
    "intentId": "projects.addDeploymentNote",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "dnote-tlayen-22",
      "alias": "#note-dep-22-b0415bbe",
      "projectRef": "proj-tlayen",
      "deploymentRef": "dep-tlayen-22",
      "featureRef": "feat-tlayen-17",
      "noteKind": "architecture",
      "authorAlias": "@tlayen-ops",
      "summary": "DEP-22 (v0.0.22) · 340.54 KiB / gzip: 58.52 KiB · 4 ms startup",
      "body": "Cloudflare Version ID b0415bbe-8f36-4e2c-a1b7-18bbf7b7fa1b deployed at 2026-12-26T06:15:58.238Z. Registered dedicated whole-UI experience shells via registerShell across all domain UI modules with topbar shell switcher."
    }
  },
  {
    "intentId": "projects.logDeployment",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "dep-tlayen-23",
      "deployCode": "DEP-23",
      "projectRef": "proj-tlayen",
      "environment": "production",
      "versionId": "6c071cf1-e7a9-4043-83e2-ba7ca360e0b1",
      "releaseTag": "v0.0.23",
      "deployedAtIso": "2026-12-26T07:04:06.369Z",
      "deployerAlias": "@tlayen-ops",
      "trafficPct": 100,
      "status": "superseded",
      "headline": "Built-in Docs Studio, Messenger, Planner, Treasury & Split Canvas shells",
      "featuresSummary": "#people-activity-chat-docs, #manifest-ui-shells",
      "releaseNotes": "Bundle: 340.54 KiB / gzip: 58.52 KiB · Cold startup: 5 ms. Unified workspace tool shells (Docs, Messenger, Planner, Treasury, Canvas) with single #spatial-topbar chrome."
    }
  },
  {
    "intentId": "projects.addDeploymentNote",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "dnote-tlayen-23",
      "alias": "#note-dep-23-6c071cf1",
      "projectRef": "proj-tlayen",
      "deploymentRef": "dep-tlayen-23",
      "featureRef": "feat-tlayen-20",
      "noteKind": "release-note",
      "authorAlias": "@tlayen-ops",
      "summary": "DEP-23 (v0.0.23) · 340.54 KiB / gzip: 58.52 KiB · 5 ms startup",
      "body": "Cloudflare Version ID 6c071cf1-e7a9-4043-83e2-ba7ca360e0b1 deployed at 2026-12-26T07:04:06.369Z. Unified workspace tool shells (Docs, Messenger, Planner, Treasury, Canvas) with single #spatial-topbar chrome."
    }
  },
  {
    "intentId": "projects.logDeployment",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "dep-tlayen-24",
      "deployCode": "DEP-24",
      "projectRef": "proj-tlayen",
      "environment": "production",
      "versionId": "d7f5cf74-4955-4aff-8189-32f30d5d318f",
      "releaseTag": "v0.0.24",
      "deployedAtIso": "2026-12-26T07:39:39.237Z",
      "deployerAlias": "@tlayen-ops",
      "trafficPct": 100,
      "status": "superseded",
      "headline": "People & 360° CRM UI module (core) & Cross-Layer Congruency Guard",
      "featuresSummary": "#people-activity-chat-docs",
      "releaseNotes": "Bundle: 356.65 KiB / gzip: 59.82 KiB · Cold startup: 5 ms. Shipped core 360° contact timeline & handle claiming UI module plus test/congruency.test.ts verifying all UI hooks and custom elements."
    }
  },
  {
    "intentId": "projects.addDeploymentNote",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "dnote-tlayen-24",
      "alias": "#note-dep-24-d7f5cf74",
      "projectRef": "proj-tlayen",
      "deploymentRef": "dep-tlayen-24",
      "featureRef": "feat-tlayen-20",
      "noteKind": "verification",
      "authorAlias": "@tlayen-ops",
      "summary": "DEP-24 (v0.0.24) · 356.65 KiB / gzip: 59.82 KiB · 5 ms startup",
      "body": "Cloudflare Version ID d7f5cf74-4955-4aff-8189-32f30d5d318f deployed at 2026-12-26T07:39:39.237Z. Shipped core 360° contact timeline & handle claiming UI module plus test/congruency.test.ts verifying all UI hooks and custom elements."
    }
  },
  {
    "intentId": "projects.logDeployment",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "dep-tlayen-25",
      "deployCode": "DEP-25",
      "projectRef": "proj-tlayen",
      "environment": "production",
      "versionId": "e989acdb-01ad-46eb-bca7-01d2e997ac79",
      "releaseTag": "v0.0.25",
      "deployedAtIso": "2026-12-26T08:13:51.849Z",
      "deployerAlias": "@tlayen-ops",
      "trafficPct": 100,
      "status": "superseded",
      "headline": "Cross-shell topic bridges & focus-preserving experience transitions",
      "featuresSummary": "#manifest-ui-shells",
      "releaseNotes": "Bundle: 356.65 KiB / gzip: 59.82 KiB · Cold startup: 9 ms. Added registerShellTopicBridge and crossFocus state so switching experiences keeps the active contact, household, or project in focus."
    }
  },
  {
    "intentId": "projects.addDeploymentNote",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "dnote-tlayen-25",
      "alias": "#note-dep-25-e989acdb",
      "projectRef": "proj-tlayen",
      "deploymentRef": "dep-tlayen-25",
      "featureRef": "feat-tlayen-17",
      "noteKind": "release-note",
      "authorAlias": "@tlayen-ops",
      "summary": "DEP-25 (v0.0.25) · 356.65 KiB / gzip: 59.82 KiB · 9 ms startup",
      "body": "Cloudflare Version ID e989acdb-01ad-46eb-bca7-01d2e997ac79 deployed at 2026-12-26T08:13:51.849Z. Added registerShellTopicBridge and crossFocus state so switching experiences keeps the active contact, household, or project in focus."
    }
  },
  {
    "intentId": "projects.logDeployment",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "dep-tlayen-26",
      "deployCode": "DEP-26",
      "projectRef": "proj-tlayen",
      "environment": "production",
      "versionId": "9974d06e-f63b-4e8b-ae6d-9d69a78b996c",
      "releaseTag": "v0.0.26",
      "deployedAtIso": "2026-12-26T09:23:35.796Z",
      "deployerAlias": "@tlayen-ops",
      "trafficPct": 100,
      "status": "superseded",
      "headline": "Sandbox-safe record update intents across all domain cores",
      "featuresSummary": "#empty-first-kernel, #commerce-inventory-invoicing",
      "releaseNotes": "Bundle: 357.44 KiB / gzip: 59.97 KiB · Cold startup: 6 ms. Added update* intents and registerEntityUpdateSpec hooks across domain cores while preserving hash-chain integrity."
    }
  },
  {
    "intentId": "projects.addDeploymentNote",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "dnote-tlayen-26",
      "alias": "#note-dep-26-9974d06e",
      "projectRef": "proj-tlayen",
      "deploymentRef": "dep-tlayen-26",
      "featureRef": "feat-tlayen-01",
      "noteKind": "verification",
      "authorAlias": "@tlayen-ops",
      "summary": "DEP-26 (v0.0.26) · 357.44 KiB / gzip: 59.97 KiB · 6 ms startup",
      "body": "Cloudflare Version ID 9974d06e-f63b-4e8b-ae6d-9d69a78b996c deployed at 2026-12-26T09:23:35.796Z. Added update* intents and registerEntityUpdateSpec hooks across domain cores while preserving hash-chain integrity."
    }
  },
  {
    "intentId": "projects.logDeployment",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "dep-tlayen-27",
      "deployCode": "DEP-27",
      "projectRef": "proj-tlayen",
      "environment": "production",
      "versionId": "0e7316f4-a09f-42ae-a2f9-1efe33d69f24",
      "releaseTag": "v0.1.0-alpha.1",
      "deployedAtIso": "2026-12-26T09:45:57.315Z",
      "deployerAlias": "@tlayen-ops",
      "trafficPct": 100,
      "status": "superseded",
      "headline": "Friends & Acquaintances collaborative projects, 1-click invites & projectLedger",
      "featuresSummary": "#friends-projects-invites",
      "releaseNotes": "Bundle: 382.85 KiB / gzip: 64.55 KiB · Cold startup: 6 ms. Added friends.project, friends.invite, auto-created invited @alias accounts, record-scoped project chat rooms, and friends.projectLedger."
    }
  },
  {
    "intentId": "projects.addDeploymentNote",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "dnote-tlayen-27",
      "alias": "#note-dep-27-0e7316f4",
      "projectRef": "proj-tlayen",
      "deploymentRef": "dep-tlayen-27",
      "featureRef": "feat-tlayen-23",
      "noteKind": "release-note",
      "authorAlias": "@tlayen-ops",
      "summary": "DEP-27 (v0.1.0-alpha.1) · 382.85 KiB / gzip: 64.55 KiB · 6 ms startup",
      "body": "Cloudflare Version ID 0e7316f4-a09f-42ae-a2f9-1efe33d69f24 deployed at 2026-12-26T09:45:57.315Z. Added friends.project, friends.invite, auto-created invited @alias accounts, record-scoped project chat rooms, and friends.projectLedger."
    }
  },
  {
    "intentId": "projects.logDeployment",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "dep-tlayen-28",
      "deployCode": "DEP-28",
      "projectRef": "proj-tlayen",
      "environment": "production",
      "versionId": "72a37cfb-1515-4622-940f-15f19bda85be",
      "releaseTag": "v0.1.0-alpha.2",
      "deployedAtIso": "2026-12-26T09:55:39.436Z",
      "deployerAlias": "@tlayen-ops",
      "trafficPct": 100,
      "status": "superseded",
      "headline": "1-click ?invite=&peer=&project= URL redemption & Crew chat integration",
      "featuresSummary": "#friends-projects-invites",
      "releaseNotes": "Bundle: 382.85 KiB / gzip: 64.55 KiB · Cold startup: 15 ms. Refined core, chat, and friends UI modules for zero-friction acquaintance invite link adoption."
    }
  },
  {
    "intentId": "projects.addDeploymentNote",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "dnote-tlayen-28",
      "alias": "#note-dep-28-72a37cfb",
      "projectRef": "proj-tlayen",
      "deploymentRef": "dep-tlayen-28",
      "featureRef": "feat-tlayen-23",
      "noteKind": "verification",
      "authorAlias": "@tlayen-ops",
      "summary": "DEP-28 (v0.1.0-alpha.2) · 382.85 KiB / gzip: 64.55 KiB · 15 ms startup",
      "body": "Cloudflare Version ID 72a37cfb-1515-4622-940f-15f19bda85be deployed at 2026-12-26T09:55:39.436Z. Refined core, chat, and friends UI modules for zero-friction acquaintance invite link adoption."
    }
  },
  {
    "intentId": "projects.logDeployment",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "dep-tlayen-29",
      "deployCode": "DEP-29",
      "projectRef": "proj-tlayen",
      "environment": "production",
      "versionId": "094db135-d4fb-4d37-ac5f-a6c510d513fe",
      "releaseTag": "v0.1.0-beta.1",
      "deployedAtIso": "2026-12-26T10:45:47.046Z",
      "deployerAlias": "@tlayen-ops",
      "trafficPct": 100,
      "status": "superseded",
      "headline": "Unified @handle chip renderer, online presence dots & 1-click + Add experience menu",
      "featuresSummary": "#manifest-ui-shells, #people-activity-chat-docs",
      "releaseNotes": "Bundle: 382.85 KiB / gzip: 64.55 KiB · Cold startup: 6 ms. Added clickable @handle chips across all 12 UI modules and + Add experience installer inside the topbar shell popover."
    }
  },
  {
    "intentId": "projects.addDeploymentNote",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "dnote-tlayen-29",
      "alias": "#note-dep-29-094db135",
      "projectRef": "proj-tlayen",
      "deploymentRef": "dep-tlayen-29",
      "featureRef": "feat-tlayen-20",
      "noteKind": "release-note",
      "authorAlias": "@tlayen-ops",
      "summary": "DEP-29 (v0.1.0-beta.1) · 382.85 KiB / gzip: 64.55 KiB · 6 ms startup",
      "body": "Cloudflare Version ID 094db135-d4fb-4d37-ac5f-a6c510d513fe deployed at 2026-12-26T10:45:47.046Z. Added clickable @handle chips across all 12 UI modules and + Add experience installer inside the topbar shell popover."
    }
  },
  {
    "intentId": "projects.logDeployment",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "dep-tlayen-30",
      "deployCode": "DEP-30",
      "projectRef": "proj-tlayen",
      "environment": "production",
      "versionId": "b562d2ea-e3ed-42dc-8328-265df4a584b1",
      "releaseTag": "v0.1.0-beta.2",
      "deployedAtIso": "2026-12-26T10:56:32.512Z",
      "deployerAlias": "@tlayen-ops",
      "trafficPct": 100,
      "status": "superseded",
      "headline": "Social Feed stories/gatherings, Docs Studio tags & Crew project cards polish",
      "featuresSummary": "#family-social-barter, #friends-projects-invites",
      "releaseNotes": "Bundle: 382.85 KiB / gzip: 64.55 KiB · Cold startup: 6 ms. Polished social, collab, and friends UI module layouts and mobile navigation bars."
    }
  },
  {
    "intentId": "projects.addDeploymentNote",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "dnote-tlayen-30",
      "alias": "#note-dep-30-b562d2ea",
      "projectRef": "proj-tlayen",
      "deploymentRef": "dep-tlayen-30",
      "featureRef": "feat-tlayen-22",
      "noteKind": "release-note",
      "authorAlias": "@tlayen-ops",
      "summary": "DEP-30 (v0.1.0-beta.2) · 382.85 KiB / gzip: 64.55 KiB · 6 ms startup",
      "body": "Cloudflare Version ID b562d2ea-e3ed-42dc-8328-265df4a584b1 deployed at 2026-12-26T10:56:32.512Z. Polished social, collab, and friends UI module layouts and mobile navigation bars."
    }
  },
  {
    "intentId": "projects.logDeployment",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "dep-tlayen-31",
      "deployCode": "DEP-31",
      "projectRef": "proj-tlayen",
      "environment": "production",
      "versionId": "649f68d9-1c6c-49ea-bfc6-5dcfe767328e",
      "releaseTag": "v0.1.0-beta.3",
      "deployedAtIso": "2026-12-26T10:59:44.941Z",
      "deployerAlias": "@tlayen-ops",
      "trafficPct": 100,
      "status": "superseded",
      "headline": "High-contrast badge, popover & responsive table CSS refinements",
      "featuresSummary": "#manifest-ui-shells",
      "releaseNotes": "Bundle: 382.85 KiB / gzip: 64.55 KiB · Cold startup: 5 ms. Updated /styles.css spacing, focus-visible rings, and dark-mode contrast tokens."
    }
  },
  {
    "intentId": "projects.addDeploymentNote",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "dnote-tlayen-31",
      "alias": "#note-dep-31-649f68d9",
      "projectRef": "proj-tlayen",
      "deploymentRef": "dep-tlayen-31",
      "featureRef": "feat-tlayen-17",
      "noteKind": "release-note",
      "authorAlias": "@tlayen-ops",
      "summary": "DEP-31 (v0.1.0-beta.3) · 382.85 KiB / gzip: 64.55 KiB · 5 ms startup",
      "body": "Cloudflare Version ID 649f68d9-1c6c-49ea-bfc6-5dcfe767328e deployed at 2026-12-26T10:59:44.941Z. Updated /styles.css spacing, focus-visible rings, and dark-mode contrast tokens."
    }
  },
  {
    "intentId": "projects.logDeployment",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "dep-tlayen-32",
      "deployCode": "DEP-32",
      "projectRef": "proj-tlayen",
      "environment": "production",
      "versionId": "1e205cc2-d2bf-4f2c-af68-aa83b9e4ffb0",
      "releaseTag": "v0.1.0-beta.4",
      "deployedAtIso": "2026-12-26T11:01:27.935Z",
      "deployerAlias": "@tlayen-ops",
      "trafficPct": 100,
      "status": "superseded",
      "headline": "New Space template selector dialog & quick-pack space launcher",
      "featuresSummary": "#manifest-ui-shells",
      "releaseNotes": "Bundle: 383.11 KiB / gzip: 64.60 KiB · Cold startup: 8 ms. Added 1-click starting setup chips in #workspace-dialog backed by launchQuickPackSpace."
    }
  },
  {
    "intentId": "projects.addDeploymentNote",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "dnote-tlayen-32",
      "alias": "#note-dep-32-1e205cc2",
      "projectRef": "proj-tlayen",
      "deploymentRef": "dep-tlayen-32",
      "featureRef": "feat-tlayen-17",
      "noteKind": "release-note",
      "authorAlias": "@tlayen-ops",
      "summary": "DEP-32 (v0.1.0-beta.4) · 383.11 KiB / gzip: 64.60 KiB · 8 ms startup",
      "body": "Cloudflare Version ID 1e205cc2-d2bf-4f2c-af68-aa83b9e4ffb0 deployed at 2026-12-26T11:01:27.935Z. Added 1-click starting setup chips in #workspace-dialog backed by launchQuickPackSpace."
    }
  },
  {
    "intentId": "projects.logDeployment",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "dep-tlayen-33",
      "deployCode": "DEP-33",
      "projectRef": "proj-tlayen",
      "environment": "production",
      "versionId": "8a384c2c-833f-4e7a-a0f9-428af8c30b67",
      "releaseTag": "v0.1.0-rc.1",
      "deployedAtIso": "2026-12-26T11:10:24.016Z",
      "deployerAlias": "@tlayen-ops",
      "trafficPct": 100,
      "status": "superseded",
      "headline": "Contextual topbar Activity Pulse popover tray & quiet inline badges",
      "featuresSummary": "#people-activity-chat-docs",
      "releaseNotes": "Bundle: 383.31 KiB / gzip: 64.65 KiB · Cold startup: 10 ms. Added topbar Activity Pulse button/popover in the activity UI module preserving native popover state across live WebSocket updates."
    }
  },
  {
    "intentId": "projects.addDeploymentNote",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "dnote-tlayen-33",
      "alias": "#note-dep-33-8a384c2c",
      "projectRef": "proj-tlayen",
      "deploymentRef": "dep-tlayen-33",
      "featureRef": "feat-tlayen-20",
      "noteKind": "release-note",
      "authorAlias": "@tlayen-ops",
      "summary": "DEP-33 (v0.1.0-rc.1) · 383.31 KiB / gzip: 64.65 KiB · 10 ms startup",
      "body": "Cloudflare Version ID 8a384c2c-833f-4e7a-a0f9-428af8c30b67 deployed at 2026-12-26T11:10:24.016Z. Added topbar Activity Pulse button/popover in the activity UI module preserving native popover state across live WebSocket updates."
    }
  },
  {
    "intentId": "projects.logDeployment",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "dep-tlayen-34",
      "deployCode": "DEP-34",
      "projectRef": "proj-tlayen",
      "environment": "production",
      "versionId": "f4dd9480-63c4-4e73-8121-035d4e912f47",
      "releaseTag": "v0.1.0-rc.2",
      "deployedAtIso": "2026-12-26T11:29:31.903Z",
      "deployerAlias": "@tlayen-ops",
      "trafficPct": 100,
      "status": "superseded",
      "headline": "Offline-first intent queue with conflict quarantine & IME-safe @handle autocomplete",
      "featuresSummary": "#offline-conflict-quarantine, #people-activity-chat-docs",
      "releaseNotes": "Bundle: 391.58 KiB / gzip: 66.58 KiB · Cold startup: 5 ms. Added offline queue pill, conflict quarantine recovery, and handle-mention-popover autocomplete across inputs."
    }
  },
  {
    "intentId": "projects.addDeploymentNote",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "dnote-tlayen-34",
      "alias": "#note-dep-34-f4dd9480",
      "projectRef": "proj-tlayen",
      "deploymentRef": "dep-tlayen-34",
      "featureRef": "feat-tlayen-19",
      "noteKind": "verification",
      "authorAlias": "@tlayen-ops",
      "summary": "DEP-34 (v0.1.0-rc.2) · 391.58 KiB / gzip: 66.58 KiB · 5 ms startup",
      "body": "Cloudflare Version ID f4dd9480-63c4-4e73-8121-035d4e912f47 deployed at 2026-12-26T11:29:31.903Z. Added offline queue pill, conflict quarantine recovery, and handle-mention-popover autocomplete across inputs."
    }
  },
  {
    "intentId": "projects.logDeployment",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "dep-tlayen-35",
      "deployCode": "DEP-35",
      "projectRef": "proj-tlayen",
      "environment": "production",
      "versionId": "d0216b10-84c9-405e-b620-f9b7818c1bd9",
      "releaseTag": "v0.1.0-rc.3",
      "deployedAtIso": "2026-12-26T11:42:13.080Z",
      "deployerAlias": "@tlayen-ops",
      "trafficPct": 100,
      "status": "superseded",
      "headline": "Multi-shard workspace mounting (?mount=, @cell::id) & cross-shard live embeds",
      "featuresSummary": "#multi-shard-federation",
      "releaseNotes": "Bundle: 405.30 KiB / gzip: 69.54 KiB · Cold startup: 9 ms. Added concurrent secondary Cell WebSocket mounting, @cell::id reference sharding, and [[embed:@cell/entity:id]] transclusion."
    }
  },
  {
    "intentId": "projects.addDeploymentNote",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "dnote-tlayen-35",
      "alias": "#note-dep-35-d0216b10",
      "projectRef": "proj-tlayen",
      "deploymentRef": "dep-tlayen-35",
      "featureRef": "feat-tlayen-18",
      "noteKind": "architecture",
      "authorAlias": "@tlayen-ops",
      "summary": "DEP-35 (v0.1.0-rc.3) · 405.30 KiB / gzip: 69.54 KiB · 9 ms startup",
      "body": "Cloudflare Version ID d0216b10-84c9-405e-b620-f9b7818c1bd9 deployed at 2026-12-26T11:42:13.080Z. Added concurrent secondary Cell WebSocket mounting, @cell::id reference sharding, and [[embed:@cell/entity:id]] transclusion."
    }
  },
  {
    "intentId": "projects.logDeployment",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "dep-tlayen-36",
      "deployCode": "DEP-36",
      "projectRef": "proj-tlayen",
      "environment": "production",
      "versionId": "4936e615-9732-4631-b11c-1d7f7d6686b8",
      "releaseTag": "v0.1.0",
      "deployedAtIso": "2026-12-26T11:42:45.199Z",
      "deployerAlias": "@tlayen-ops",
      "trafficPct": 100,
      "status": "superseded",
      "headline": "ECDSA P-256 TOFU @handles, ECDH Sealed Boxes, Capability Grants, Checkpoints & Envelopes",
      "featuresSummary": "#ecdsa-p256-handles, #ecdh-sealed-boxes, #signed-capability-grants, #cross-space-envelopes, #sqlite-checkpoints-idempotency",
      "releaseNotes": "Bundle: 435.25 KiB / gzip: 75.03 KiB · Cold startup: 11 ms. Shipped ECDSA P-256 signed intents, ECDH P-256 + AES-256-GCM multi-recipient sealed boxes, scgrant_ capability grants + jti revocation, cell_checkpoints, and cross-Cell Envelopes."
    }
  },
  {
    "intentId": "projects.addDeploymentNote",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "dnote-tlayen-36",
      "alias": "#note-dep-36-4936e615",
      "projectRef": "proj-tlayen",
      "deploymentRef": "dep-tlayen-36",
      "featureRef": "feat-tlayen-11",
      "noteKind": "rollback-plan",
      "authorAlias": "@tlayen-ops",
      "summary": "DEP-36 (v0.1.0) · 435.25 KiB / gzip: 75.03 KiB · 11 ms startup",
      "body": "Cloudflare Version ID 4936e615-9732-4631-b11c-1d7f7d6686b8 deployed at 2026-12-26T11:42:45.199Z. Shipped ECDSA P-256 signed intents, ECDH P-256 + AES-256-GCM multi-recipient sealed boxes, scgrant_ capability grants + jti revocation, cell_checkpoints, and cross-Cell Envelopes."
    }
  },
  {
    "intentId": "projects.logDeployment",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "dep-tlayen-37",
      "deployCode": "DEP-37",
      "projectRef": "proj-tlayen",
      "environment": "production",
      "versionId": "74a51d1f-7d34-4769-b953-1f0d5b960374",
      "releaseTag": "v0.2.0",
      "deployedAtIso": "2026-12-26T12:15:37.557Z",
      "deployerAlias": "@tlayen-ops",
      "trafficPct": 100,
      "status": "superseded",
      "headline": "Projects & Deployment Log app & rollout/feature registers",
      "featuresSummary": "#deployment-log-cockpit",
      "releaseNotes": "Bundle: 522.99 KiB / gzip: 91.35 KiB · Cold startup: 7 ms. Shipped projects domain app (522.99 KiB), Projects & Deploys whole-UI shell, container-query responsive deployment log table, and linked deployment notes."
    }
  },
  {
    "intentId": "projects.addDeploymentNote",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "dnote-tlayen-37",
      "alias": "#note-dep-37-74a51d1f",
      "projectRef": "proj-tlayen",
      "deploymentRef": "dep-tlayen-37",
      "featureRef": "feat-tlayen-12",
      "noteKind": "release-note",
      "authorAlias": "@tlayen-ops",
      "summary": "DEP-37 (v0.2.0) · 522.99 KiB / gzip: 91.35 KiB · 7 ms startup",
      "body": "Cloudflare Version ID 74a51d1f-7d34-4769-b953-1f0d5b960374 deployed at 2026-12-26T12:15:37.557Z. Shipped projects domain app (522.99 KiB), Projects & Deploys whole-UI shell, container-query responsive deployment log table, and linked deployment notes."
    }
  },
  {
    "intentId": "projects.logDeployment",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "dep-tlayen-38",
      "deployCode": "DEP-38",
      "projectRef": "proj-tlayen",
      "environment": "production",
      "versionId": "4f8bb25f-f486-4b4f-a293-e9b4ed566b51",
      "releaseTag": "v0.2.1",
      "deployedAtIso": "2026-12-26T12:17:26.191Z",
      "deployerAlias": "@tlayen-ops",
      "trafficPct": 100,
      "status": "superseded",
      "headline": "Provisioned live @tlayen SovereignCellDO shard & synced seed catalog",
      "featuresSummary": "#deployment-log-cockpit",
      "releaseNotes": "Bundle: 535.17 KiB / gzip: 93.66 KiB · Cold startup: 6 ms. Initialized https://tlayen-sovereign-cell.tlayenplatform.workers.dev/?cell=tlayen with Projects & Deployments Pack and verified SHA-256 chain."
    }
  },
  {
    "intentId": "projects.addDeploymentNote",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "dnote-tlayen-38",
      "alias": "#note-dep-38-4f8bb25f",
      "projectRef": "proj-tlayen",
      "deploymentRef": "dep-tlayen-38",
      "featureRef": "feat-tlayen-12",
      "noteKind": "verification",
      "authorAlias": "@tlayen-ops",
      "summary": "DEP-38 (v0.2.1) · 535.17 KiB / gzip: 93.66 KiB · 6 ms startup",
      "body": "Cloudflare Version ID 4f8bb25f-f486-4b4f-a293-e9b4ed566b51 deployed at 2026-12-26T12:17:26.191Z. Initialized https://tlayen-sovereign-cell.tlayenplatform.workers.dev/?cell=tlayen with Projects & Deployments Pack and verified SHA-256 chain."
    }
  },
  {
    "intentId": "projects.logDeployment",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "dep-tlayen-39",
      "deployCode": "DEP-39",
      "projectRef": "proj-tlayen",
      "environment": "production",
      "versionId": "6d0f14ac-73a4-474c-bbc1-f3a3d7fb627f",
      "releaseTag": "v0.2.2",
      "deployedAtIso": "2026-12-26T12:25:27.146Z",
      "deployerAlias": "@tlayen-ops",
      "trafficPct": 100,
      "status": "superseded",
      "headline": "Isolated Projects pack seeding (seedAppIds) & scoped Projects shell activity banner",
      "featuresSummary": "#deployment-log-cockpit, #manifest-ui-shells",
      "releaseNotes": "Bundle: 539.27 KiB / gzip: 94.37 KiB · Cold startup: 6 ms. Added seedAppIds: ['projects'] to exclude generic ERP demo tasks and scoped registerShell('projects').claimedEntities strictly to projects.*."
    }
  },
  {
    "intentId": "projects.addDeploymentNote",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "dnote-tlayen-39",
      "alias": "#note-dep-39-6d0f14ac",
      "projectRef": "proj-tlayen",
      "deploymentRef": "dep-tlayen-39",
      "featureRef": "feat-tlayen-12",
      "noteKind": "release-note",
      "authorAlias": "@tlayen-ops",
      "summary": "DEP-39 (v0.2.2) · 539.27 KiB / gzip: 94.37 KiB · 6 ms startup",
      "body": "Cloudflare Version ID 6d0f14ac-73a4-474c-bbc1-f3a3d7fb627f deployed at 2026-12-26T12:25:27.146Z. Added seedAppIds: ['projects'] to exclude generic ERP demo tasks and scoped registerShell('projects').claimedEntities strictly to projects.*."
    }
  },
  {
    "intentId": "projects.logDeployment",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "dep-tlayen-40",
      "deployCode": "DEP-40",
      "projectRef": "proj-tlayen",
      "environment": "production",
      "versionId": "05f216d7-d5b4-4573-949a-9d4d2f066b48",
      "releaseTag": "v0.2.3",
      "deployedAtIso": "2026-12-26T12:32:34.155Z",
      "deployerAlias": "@tlayen-ops",
      "trafficPct": 100,
      "status": "verified",
      "headline": "Cross-Space Project Link, Live Mount & Deduplicating Pull/Push Sync",
      "featuresSummary": "#multi-shard-federation, #deployment-log-cockpit",
      "releaseNotes": "Bundle: 541.54 KiB / gzip: 94.79 KiB · Cold startup: 8 ms. Added handle/Version-ID idempotent merge rules in projects.ts and 1-click Pull & Merge / Push & Merge / Mount Live bar in the projects UI module."
    }
  },
  {
    "intentId": "projects.addDeploymentNote",
    "effectiveDate": "2026-12-26",
    "payload": {
      "__eventId": "dnote-tlayen-40",
      "alias": "#note-dep-40-05f216d7",
      "projectRef": "proj-tlayen",
      "deploymentRef": "dep-tlayen-40",
      "featureRef": "feat-tlayen-18",
      "noteKind": "verification",
      "authorAlias": "@tlayen-ops",
      "summary": "DEP-40 (v0.2.3) · 541.54 KiB / gzip: 94.79 KiB · 8 ms startup",
      "body": "Cloudflare Version ID 05f216d7-d5b4-4573-949a-9d4d2f066b48 deployed at 2026-12-26T12:32:34.155Z. Added handle/Version-ID idempotent merge rules in projects.ts and 1-click Pull & Merge / Push & Merge / Mount Live bar in the projects UI module."
    }
  }
];

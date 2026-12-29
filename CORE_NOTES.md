# Core Boundary Notes

> **Non-Negotiable Core Invariant**
> Core must never use, define, ship, or support `person`, `personal`, `name`, `legal`, `legalName`, `citizen`, `resident`, `corporation`, or any statutory/legal identity construct. Those may **only** exist externally inside independent **edge apps** completely outside core.

## What Core Models

Core is strictly limited to neutral, operational primitives:

1. **Opaque IDs** — immutable internal identifiers generated for records and events.
2. **`@alias` / `#handle` references** — lightweight routing labels shared across spaces, accounts, items, notes, and peers.
3. **Composable Traits** — pure schema extensions (`core.aliased`, `core.timestamped`, `core.commentable`, `inventory.stockTracked`, `invoicing.billable`) attached without forking core.
4. **Append-Only Facts** — validated intents stored as immutable, SHA-256 hash-chained events.
5. **Deterministic Registers** — pure chronological folds ordered by `(effectiveDate ASC, seq ASC)`.
6. **Neutral Extension Contracts** — optional hooks (`AccessConstraintHook`, `ScopeResolver`, `IntentGuardHook`, `CellEngineOptions`) so any stack or scope can compose custom access, lifecycle, signing, and policy options without baking them into Core.

## Why This Boundary Exists

- **No usurpation at core:** Core never assigns, requires, normalizes, or enforces legal or statutory identity concepts over the one and only.
- **No premature coupling:** Different jurisdictions, communities, and tools impose incompatible naming and legal frameworks. Embedding any of them in core poisons every downstream client and protocol envelope.
- **Clean protocol portability:** Because core carries only opaque IDs, `@alias` handles, traits, facts, and registers, any app inside or outside the network can interoperate without inheriting external legal assumptions.

## Where Overlays Live

If an independent client or workspace chooses to attach external labels, jurisdiction-specific forms, or statutory mappings, those schemas live **strictly outside core** inside an independent **edge app** that extends core records externally via `traitExtensions` (or its own separate sidecar database). Core itself ships **zero** such add-ons, fields, labels, or defaults.

## Automated Enforcement

`test/kernel.test.ts` includes a **Core Purity Guard** test asserting that no entity, trait, intent, or register in `COMPILED_SCHEMA` declares a forbidden field key or uses forbidden terms in its ID or label, while verifying that an inline external edge-app fixture can still extend `core.contact` via `traitExtensions` without modifying core.

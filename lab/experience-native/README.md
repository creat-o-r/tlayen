# Native Experience Lab

Independent experimental execution environment. No mandatory registry, coordinator, composer or verifier.

## Development
Use the existing repository's npm ci and npm run dev:local commands. Run only against disposable local Cells, never production credentials.

## Deployment
First validate locally; then deploy a separate preview instance with isolated storage and credentials. Do not reuse production Durable Object namespaces. Static preview hosting is optional, not a protocol dependency.

## Gates
- Native scoped snapshots and schema discovery
- Fixed and dynamically synthesized interaction models
- Per-source revision evidence and explicit freshness
- Authoritative intent validation and revocation
- Replaceable renderers and independent verification
- Direct model exchange with independent Genesis implementation

This branch is experimental; no production merge is implied.

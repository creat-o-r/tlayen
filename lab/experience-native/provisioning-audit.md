# Provisioning boundary

Source inspection: scripts/release.mjs, scripts/recover-cell.mjs, src/kernel/identity.ts, src/kernel/recovery.ts, repository README.

Reuse native canonical signing, archive reconstruction, verified bundle import and host adapters. Do not introduce a second identity or archive protocol. Recovery CLI already reconstructs and verifies bundles and optionally imports into a running host. Release CLI invokes Wrangler and defaults to production; do not run it for this lab.

Unproven: independently offered compute, signed resource-limited instantiation request, provider-side authorization, endpoint announcements and authority continuity under concurrent replicas. These are investigation targets, not confirmed missing features. Do not add a mandatory coordinator.

First native experience gate: disposable local Cells, actual MountGraph and view-kernel, scoped fixed/generated models, revision invalidation, authoritative intent checks. Deployment experiment must not block this gate. No runtime tests performed by this audit.

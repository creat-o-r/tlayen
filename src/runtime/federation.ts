/**
 * Layer 6 Shared Cross-Host Federation Transport, Retry/Dead-Letter Queue & Remote Mount Loader
 *
 * Runtime-agnostic Web Fetch implementation shared by Cloudflare Workers/DO,
 * Node 22, Bun 1.2, and Deno 2. Enforces SSRF-safe origin validation via
 * `validateFederationOrigin`, `redirect: "error"`, same-origin `.well-known`
 * endpoint pinning, exponential-backoff retries, dead-letter caps, and
 * graceful remote `MountGraph` degradation.
 *
 * Zero app-specific references, zero SQL schema changes (uses `cell_meta`).
 */

import {
  type FederationManifest,
  validateFederationOrigin,
} from "../kernel/e2ee";
import type { SignedEnvelopeWire } from "../kernel/envelope";
import type { CellProjection, CompiledCellSchema } from "../kernel/ir";
import {
  type LensAccessScope,
  type ScopeLensSpec,
  projectCellThroughLens,
  narrowScopeLens,
} from "../kernel/lens";
import type { MountSpec, MountedCellSnapshot } from "../kernel/mount-graph";

export const FEDERATION_OUTBOX_META_KEY = "federation_outbox_json";
export const DEFAULT_MAX_FEDERATION_ATTEMPTS = 5;
export const MAX_FEDERATION_OUTBOX_SIZE = 200;
const DEFAULT_FETCH_TIMEOUT_MS = 8_000;
const MAX_RETRY_DELAY_MS = 15 * 60_000;

export interface FederationConfig {
  /** Allow HTTP loopback/private origins (strictly opt-in for local dev/tests; default false). */
  allowLocalhost?: boolean;
  /** Optional explicit origin allowlist (empty/omitted permits any public HTTPS origin). */
  allowlist?: readonly string[];
  /** Optional injected fetch implementation for tests or custom runtimes. */
  fetchImpl?: typeof fetch;
  /** Per-request timeout in ms (default 8000). */
  timeoutMs?: number;
  /** Max jobs processed per drain tick (default 20). */
  maxDrainBatch?: number;
}

export interface FederationDeliveryReceipt {
  protocol: "sovereign-cell-receipt/v1";
  envelopeId: string;
  envelopeHash: string;
  fromCell: string;
  toCell: string;
  targetOrigin: string;
  status: "delivered" | "dead-letter";
  httpStatus?: number;
  deliveredAt: string;
  error?: string;
}

export interface OutboundFederationJob {
  id: string;
  envelopeId: string;
  fromCell: string;
  toCell: string;
  targetOrigin: string;
  wire: SignedEnvelopeWire;
  attempts: number;
  maxAttempts: number;
  nextRetryAt: string;
  status: "pending" | "delivered" | "dead-letter";
  lastError?: string;
  lastHttpStatus?: number;
  createdAt: string;
  updatedAt: string;
  receipt?: FederationDeliveryReceipt;
}

export interface MetaKeyStore {
  getMeta(key: string): string | null;
  setMeta(key: string, value: string): void;
}

export function parseFederationConfigFromEnv(envRec: {
  FEDERATION_ALLOWLIST?: string;
  FEDERATION_ALLOW_LOCALHOST?: string;
}): FederationConfig {
  const allowlist = String(envRec.FEDERATION_ALLOWLIST ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return {
    allowLocalhost: envRec.FEDERATION_ALLOW_LOCALHOST === "1",
    ...(allowlist.length > 0 ? { allowlist } : {}),
  };
}

export function computeRetryDelayMs(attempts: number): number {
  const exp = Math.max(0, Math.min(attempts - 1, 6));
  return Math.min(1_000 * 4 ** exp, MAX_RETRY_DELAY_MS);
}

export function loadFederationOutbox(store: MetaKeyStore): OutboundFederationJob[] {
  const raw = store.getMeta(FEDERATION_OUTBOX_META_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OutboundFederationJob[]) : [];
  } catch {
    return [];
  }
}

export function saveFederationOutbox(store: MetaKeyStore, jobs: OutboundFederationJob[]): void {
  const trimmed =
    jobs.length > MAX_FEDERATION_OUTBOX_SIZE
      ? jobs.slice(jobs.length - MAX_FEDERATION_OUTBOX_SIZE)
      : jobs;
  store.setMeta(FEDERATION_OUTBOX_META_KEY, JSON.stringify(trimmed));
}

export function mergeFederationOutboxJobs(
  current: readonly OutboundFederationJob[],
  updates: readonly OutboundFederationJob[],
): OutboundFederationJob[] {
  const byId = new Map<string, OutboundFederationJob>();
  for (const job of current) byId.set(job.id, job);
  for (const job of updates) {
    const prev = byId.get(job.id);
    if (!prev || job.attempts >= prev.attempts || job.status !== "pending") {
      byId.set(job.id, job);
    }
  }
  const merged = Array.from(byId.values());
  return merged.length > MAX_FEDERATION_OUTBOX_SIZE
    ? merged.slice(merged.length - MAX_FEDERATION_OUTBOX_SIZE)
    : merged;
}

function assertSameOriginEndpoint(
  baseOrigin: string,
  templateUrl: string,
  fallbackPath: string,
  cellId: string,
): string | null {
  const candidateRaw =
    templateUrl && typeof templateUrl === "string"
      ? templateUrl.replace("{cellId}", encodeURIComponent(cellId))
      : `${baseOrigin}${fallbackPath.replace("{cellId}", encodeURIComponent(cellId))}`;
  let parsed: URL;
  try {
    parsed = new URL(candidateRaw);
  } catch {
    return null;
  }
  if (parsed.origin.toLowerCase() !== baseOrigin.toLowerCase()) {
    return null;
  }
  return parsed.toString();
}

async function fetchWithTimeout(
  fetchImpl: typeof fetch,
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, {
      ...init,
      redirect: "error",
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function discoverFederationManifest(
  targetOrigin: string,
  config?: FederationConfig,
): Promise<{ ok: true; origin: string; manifest: FederationManifest } | { ok: false; error: string }> {
  const validated = validateFederationOrigin(targetOrigin, {
    allowLocalhost: config?.allowLocalhost,
    allowlist: config?.allowlist,
  });
  if (!validated.ok) return validated;

  const fetchImpl = config?.fetchImpl ?? fetch;
  const timeoutMs = config?.timeoutMs ?? DEFAULT_FETCH_TIMEOUT_MS;
  const manifestUrl = `${validated.origin}/.well-known/sovereign-cell.json`;

  let res: Response;
  try {
    res = await fetchWithTimeout(
      fetchImpl,
      manifestUrl,
      { method: "GET", headers: { Accept: "application/json" } },
      timeoutMs,
    );
  } catch (err) {
    return {
      ok: false,
      error: `Manifest fetch failed: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
  if (!res.ok) {
    return { ok: false, error: `Manifest discovery returned HTTP ${res.status}.` };
  }

  let manifest: FederationManifest;
  try {
    manifest = (await res.json()) as FederationManifest;
  } catch {
    return { ok: false, error: "Invalid JSON in /.well-known/sovereign-cell.json." };
  }
  if (!manifest || manifest.protocol !== "sovereign-cell/v1" || !manifest.endpoints) {
    return { ok: false, error: "Unsupported or incomplete federation manifest protocol." };
  }
  return { ok: true, origin: validated.origin, manifest };
}

export function enqueueOutboundFederationJob(
  existing: readonly OutboundFederationJob[],
  input: {
    targetOrigin: string;
    wire: SignedEnvelopeWire;
    maxAttempts?: number;
    nowIso?: string;
  },
): { jobs: OutboundFederationJob[]; job: OutboundFederationJob } {
  const nowIso = input.nowIso ?? new Date().toISOString();
  const job: OutboundFederationJob = {
    id: `fed_${input.wire.id}`,
    envelopeId: input.wire.id,
    fromCell: input.wire.fromCell,
    toCell: input.wire.toCell,
    targetOrigin: input.targetOrigin.replace(/\/+$/, ""),
    wire: input.wire,
    attempts: 0,
    maxAttempts: Math.max(1, input.maxAttempts ?? DEFAULT_MAX_FEDERATION_ATTEMPTS),
    nextRetryAt: nowIso,
    status: "pending",
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  const next = [...existing.filter((j) => j.id !== job.id), job];
  const trimmed =
    next.length > MAX_FEDERATION_OUTBOX_SIZE
      ? next.slice(next.length - MAX_FEDERATION_OUTBOX_SIZE)
      : next;
  return { jobs: trimmed, job };
}

export async function deliverEnvelopeCrossHost(
  job: OutboundFederationJob,
  config?: FederationConfig,
  nowMs = Date.now(),
): Promise<OutboundFederationJob> {
  const nowIso = new Date(nowMs).toISOString();
  const attempts = job.attempts + 1;

  const validated = validateFederationOrigin(job.targetOrigin, {
    allowLocalhost: config?.allowLocalhost,
    allowlist: config?.allowlist,
  });
  if (!validated.ok) {
    return {
      ...job,
      attempts,
      status: "dead-letter",
      lastError: validated.error,
      updatedAt: nowIso,
      receipt: {
        protocol: "sovereign-cell-receipt/v1",
        envelopeId: job.envelopeId,
        envelopeHash: job.wire.hash,
        fromCell: job.fromCell,
        toCell: job.toCell,
        targetOrigin: job.targetOrigin,
        status: "dead-letter",
        deliveredAt: nowIso,
        error: validated.error,
      },
    };
  }

  const discovery = await discoverFederationManifest(validated.origin, config);
  if (!discovery.ok) {
    const terminal = attempts >= job.maxAttempts;
    return {
      ...job,
      attempts,
      status: terminal ? "dead-letter" : "pending",
      nextRetryAt: new Date(nowMs + computeRetryDelayMs(attempts)).toISOString(),
      lastError: discovery.error,
      updatedAt: nowIso,
      ...(terminal
        ? {
            receipt: {
              protocol: "sovereign-cell-receipt/v1" as const,
              envelopeId: job.envelopeId,
              envelopeHash: job.wire.hash,
              fromCell: job.fromCell,
              toCell: job.toCell,
              targetOrigin: validated.origin,
              status: "dead-letter" as const,
              deliveredAt: nowIso,
              error: discovery.error,
            },
          }
        : {}),
    };
  }

  const inboxUrl = assertSameOriginEndpoint(
    discovery.origin,
    discovery.manifest.endpoints.cellEnvelopes,
    "/api/cells/{cellId}/envelopes",
    job.toCell,
  );
  if (!inboxUrl) {
    const err = "Federation manifest cellEnvelopes endpoint violates same-origin policy.";
    return {
      ...job,
      attempts,
      status: "dead-letter",
      lastError: err,
      updatedAt: nowIso,
      receipt: {
        protocol: "sovereign-cell-receipt/v1",
        envelopeId: job.envelopeId,
        envelopeHash: job.wire.hash,
        fromCell: job.fromCell,
        toCell: job.toCell,
        targetOrigin: discovery.origin,
        status: "dead-letter",
        deliveredAt: nowIso,
        error: err,
      },
    };
  }

  const targetEndpoint = inboxUrl.endsWith("/inbox") ? inboxUrl : `${inboxUrl.replace(/\/+$/, "")}/inbox`;
  const fetchImpl = config?.fetchImpl ?? fetch;
  const timeoutMs = config?.timeoutMs ?? DEFAULT_FETCH_TIMEOUT_MS;

  let res: Response;
  try {
    res = await fetchWithTimeout(
      fetchImpl,
      targetEndpoint,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Sovereign-Protocol": "sovereign-cell/v1",
          "X-Sovereign-From-Cell": job.fromCell,
        },
        body: JSON.stringify(job.wire),
      },
      timeoutMs,
    );
  } catch (err) {
    const msg = `Delivery failed: ${err instanceof Error ? err.message : String(err)}`;
    const terminal = attempts >= job.maxAttempts;
    return {
      ...job,
      attempts,
      status: terminal ? "dead-letter" : "pending",
      nextRetryAt: new Date(nowMs + computeRetryDelayMs(attempts)).toISOString(),
      lastError: msg,
      updatedAt: nowIso,
      ...(terminal
        ? {
            receipt: {
              protocol: "sovereign-cell-receipt/v1" as const,
              envelopeId: job.envelopeId,
              envelopeHash: job.wire.hash,
              fromCell: job.fromCell,
              toCell: job.toCell,
              targetOrigin: discovery.origin,
              status: "dead-letter" as const,
              deliveredAt: nowIso,
              error: msg,
            },
          }
        : {}),
    };
  }

  if (res.ok) {
    const receipt: FederationDeliveryReceipt = {
      protocol: "sovereign-cell-receipt/v1",
      envelopeId: job.envelopeId,
      envelopeHash: job.wire.hash,
      fromCell: job.fromCell,
      toCell: job.toCell,
      targetOrigin: discovery.origin,
      status: "delivered",
      httpStatus: res.status,
      deliveredAt: nowIso,
    };
    return {
      ...job,
      attempts,
      status: "delivered",
      lastHttpStatus: res.status,
      lastError: undefined,
      updatedAt: nowIso,
      receipt,
    };
  }

  const retryable = res.status === 429 || res.status >= 500;
  let errorDetail = `Remote inbox returned HTTP ${res.status}.`;
  try {
    const body = (await res.json()) as { error?: string };
    if (body && typeof body.error === "string" && body.error.trim()) {
      errorDetail = body.error.trim();
    }
  } catch {
    // keep HTTP status message
  }

  const terminal = !retryable || attempts >= job.maxAttempts;
  return {
    ...job,
    attempts,
    status: terminal ? "dead-letter" : "pending",
    nextRetryAt: new Date(nowMs + computeRetryDelayMs(attempts)).toISOString(),
    lastHttpStatus: res.status,
    lastError: errorDetail,
    updatedAt: nowIso,
    ...(terminal
      ? {
          receipt: {
            protocol: "sovereign-cell-receipt/v1" as const,
            envelopeId: job.envelopeId,
            envelopeHash: job.wire.hash,
            fromCell: job.fromCell,
            toCell: job.toCell,
            targetOrigin: discovery.origin,
            status: "dead-letter" as const,
            httpStatus: res.status,
            deliveredAt: nowIso,
            error: errorDetail,
          },
        }
      : {}),
  };
}

export async function drainFederationOutbox(
  jobs: readonly OutboundFederationJob[],
  config?: FederationConfig,
  nowMs = Date.now(),
): Promise<{
  updatedQueue: OutboundFederationJob[];
  delivered: number;
  retried: number;
  deadLettered: number;
  nextDueAt: string | null;
}> {
  const maxBatch = Math.max(1, config?.maxDrainBatch ?? 20);
  const updatedQueue: OutboundFederationJob[] = [];
  let delivered = 0;
  let retried = 0;
  let deadLettered = 0;
  let processed = 0;
  let nextDueMs = Infinity;

  for (const job of jobs) {
    if (job.status !== "pending") {
      updatedQueue.push(job);
      continue;
    }
    const dueMs = Date.parse(job.nextRetryAt);
    const isDue = !Number.isFinite(dueMs) || dueMs <= nowMs;
    if (!isDue || processed >= maxBatch) {
      updatedQueue.push(job);
      if (Number.isFinite(dueMs) && dueMs < nextDueMs) nextDueMs = dueMs;
      continue;
    }
    processed += 1;
    const nextJob = await deliverEnvelopeCrossHost(job, config, nowMs);
    updatedQueue.push(nextJob);
    if (nextJob.status === "delivered") {
      delivered += 1;
    } else if (nextJob.status === "dead-letter") {
      deadLettered += 1;
    } else {
      retried += 1;
      const retryMs = Date.parse(nextJob.nextRetryAt);
      if (Number.isFinite(retryMs) && retryMs < nextDueMs) nextDueMs = retryMs;
    }
  }

  return {
    updatedQueue,
    delivered,
    retried,
    deadLettered,
    nextDueAt: Number.isFinite(nextDueMs) ? new Date(nextDueMs).toISOString() : null,
  };
}

export async function fetchRemoteMountSnapshot(
  mount: MountSpec,
  opts?: FederationConfig & { bearerToken?: string },
): Promise<MountedCellSnapshot> {
  if (!mount.origin) {
    return {
      alias: mount.alias,
      cellId: mount.cellId,
      status: "unreachable",
      error: "Remote mount is missing origin.",
    };
  }

  const discovery = await discoverFederationManifest(mount.origin, opts);
  if (!discovery.ok) {
    return {
      alias: mount.alias,
      cellId: mount.cellId,
      status: "unreachable",
      error: discovery.error,
    };
  }

  const stateUrl = assertSameOriginEndpoint(
    discovery.origin,
    discovery.manifest.endpoints.cellState,
    "/api/cells/{cellId}/state",
    mount.cellId,
  );
  if (!stateUrl) {
    return {
      alias: mount.alias,
      cellId: mount.cellId,
      status: "unreachable",
      error: "Remote manifest cellState endpoint violates same-origin policy.",
    };
  }

  const headers: Record<string, string> = {
    Accept: "application/json",
    "X-Sovereign-Protocol": "sovereign-cell/v1",
  };
  if (opts?.bearerToken) {
    headers.Authorization = `Bearer ${opts.bearerToken}`;
  }

  const fetchImpl = opts?.fetchImpl ?? fetch;
  const timeoutMs = opts?.timeoutMs ?? DEFAULT_FETCH_TIMEOUT_MS;

  let res: Response;
  try {
    res = await fetchWithTimeout(fetchImpl, stateUrl, { method: "GET", headers }, timeoutMs);
  } catch (err) {
    return {
      alias: mount.alias,
      cellId: mount.cellId,
      status: "unreachable",
      error: err instanceof Error ? err.message : String(err),
    };
  }

  if (res.status === 401 || res.status === 403) {
    return {
      alias: mount.alias,
      cellId: mount.cellId,
      status: "restricted",
      error: `Remote Cell returned HTTP ${res.status}.`,
    };
  }
  if (!res.ok) {
    return {
      alias: mount.alias,
      cellId: mount.cellId,
      status: "unreachable",
      error: `Remote Cell state returned HTTP ${res.status}.`,
    };
  }

  let body: {
    schema?: CompiledCellSchema;
    projection?: CellProjection;
    scopes?: LensAccessScope[];
    allowedIntents?: string[];
    lens?: ScopeLensSpec;
  };
  try {
    body = (await res.json()) as typeof body;
  } catch {
    return {
      alias: mount.alias,
      cellId: mount.cellId,
      status: "unreachable",
      error: "Invalid JSON from remote Cell state.",
    };
  }

  if (!body?.schema || !body?.projection) {
    return {
      alias: mount.alias,
      cellId: mount.cellId,
      status: "unreachable",
      error: "Remote Cell state missing schema or projection.",
    };
  }

  const requestedLens: ScopeLensSpec | undefined =
    mount.lens || mount.mode ? { ...(mount.lens ?? {}), ...(mount.mode ? { mode: mount.mode } : {}) } : undefined;
  const effectiveLens =
    body.lens && requestedLens
      ? narrowScopeLens(body.lens, requestedLens)
      : requestedLens ?? body.lens;

  const lensed = effectiveLens
    ? projectCellThroughLens({
        schema: body.schema,
        projection: body.projection,
        lens: effectiveLens,
      })
    : { schema: body.schema, projection: body.projection };

  return {
    alias: mount.alias,
    cellId: mount.cellId,
    status: "live",
    schema: lensed.schema,
    projection: lensed.projection,
    ...(effectiveLens ? { effectiveLens } : {}),
    ...(body.scopes ? { scopes: body.scopes } : {}),
    ...(body.allowedIntents ? { allowedIntents: body.allowedIntents } : {}),
    cachedAt: new Date().toISOString(),
  };
}

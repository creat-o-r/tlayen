/**
 * Layer 4/5: Live Streamable Push MCP Server (JSON-RPC 2.0)
 * Pure protocol module — zero Cloudflare, HTTP, SQL, or DOM dependencies.
 * Exposes auto-generated schema MCP tools augmented with causal preconditions
 * (`_expectedSeq`, `_expectedHeadHash`, `_idempotencyKey`, `_dryRun`, `_causality`),
 * token-compact semantic state summaries, shadow dry-run simulations, and live
 * `cell://<cellId>/...` resource reads + push notification builders.
 */

import { hasRequiredScope, requiredScopeForIntent, type AccessScope } from "./access";
import { CausalConflictError, IntentValidationError, type CellEngine, type DispatchIntentRequest } from "./engine";
import { GENESIS_HASH, type Principal } from "./identity";
import {
  checkIntentAgainstLens,
  filterDispatchResultThroughLens,
  filterEventsThroughLens,
  matchesScopePattern,
  projectCellThroughLens,
  type LensableDispatchResult,
  type ScopeLensSpec,
} from "./lens";
import type { EventCausality } from "./storage";

export const MCP_PROTOCOL_VERSION = "2025-06-18";

export interface McpJsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

export interface McpJsonRpcResponse {
  jsonrpc: "2.0";
  id: string | number | null;
  result?: unknown;
  error?: {
    code: number;
    message: string;
    data?: unknown;
  };
}

export interface McpCallerAuth {
  scopes: AccessScope[];
  allowedIntents?: string[];
  lens?: ScopeLensSpec;
  actor: Principal;
  lockedWorkspaceNonAdmin?: boolean;
}

export interface McpFederatedMountRequest {
  cellId: string;
  token?: string;
}

export interface McpDispatchOverride {
  dispatchIntent?: (req: DispatchIntentRequest) => Promise<{
    ok: boolean;
    deduplicated?: boolean;
    conflict?: boolean;
    currentSeq?: number;
    currentHeadHash?: string;
    missedEvents?: unknown[];
    event?: unknown;
    projection?: unknown;
    error?: string;
    issues?: Record<string, string>;
  }>;
  federatedQuery?: (req: {
    mounts: McpFederatedMountRequest[];
    lens?: ScopeLensSpec;
  }) => Promise<unknown>;
}

export function buildMcpToolsChangedNotification(): Record<string, unknown> {
  return {
    jsonrpc: "2.0",
    method: "notifications/tools/list_changed",
  };
}

export function buildMcpResourcesChangedNotification(): Record<string, unknown> {
  return {
    jsonrpc: "2.0",
    method: "notifications/resources/list_changed",
  };
}

export function buildMcpResourceUpdatedNotification(
  uri: string,
  meta?: { seq?: number; headHash?: string; intentId?: string },
): Record<string, unknown> {
  return {
    jsonrpc: "2.0",
    method: "notifications/resources/updated",
    params: {
      uri,
      ...(meta ? { _meta: meta } : {}),
    },
  };
}

function buildCompactStateSummary(
  engine: CellEngine,
  filter?: { entityId?: string; tailLimit?: number },
  caller?: McpCallerAuth,
) {
  const rawProj = engine.computeProjection();
  const lensed = projectCellThroughLens({
    schema: engine.schema,
    projection: rawProj,
    lens: caller?.lens,
    scopes: caller?.scopes,
    allowedIntents: caller?.allowedIntents,
  });
  const proj = lensed.projection;
  const last = engine.store.getLastEvent();
  const tailLimit = Math.max(0, Math.min(50, Number(filter?.tailLimit ?? 10)));
  const allEvents = engine.store.getAllEvents();
  const visibleEvents = filterEventsThroughLens(allEvents, {
    fullSchema: engine.schema,
    lensedSchema: lensed.schema,
    lensedProjection: proj,
    lens: caller?.lens,
  });
  const tailEvents = tailLimit > 0 ? visibleEvents.slice(-tailLimit) : [];
  const entityCounts: Record<string, number> = {};
  for (const [eid, recs] of Object.entries(proj.entities)) {
    entityCounts[eid] = Object.keys(recs).length;
  }
  return {
    cellId: engine.cellId,
    lastSeq: last ? last.seq : 0,
    headHash: last ? last.hash : GENESIS_HASH,
    eventCount: proj.eventCount,
    installedAppIds: engine.getInstalledAppIds(),
    entityCounts,
    registers: proj.registers,
    ...(filter?.entityId ? { entities: { [filter.entityId]: proj.entities[filter.entityId] ?? {} } } : {}),
    tailEvents: tailEvents.map((e) => ({
      seq: e.seq,
      id: e.id,
      intentId: e.intentId,
      appId: e.appId,
      effectiveDate: e.effectiveDate,
      actorAlias: e.actorAlias,
      ...(e.causality ? { causality: e.causality } : {}),
    })),
  };
}

export function buildAugmentedMcpTools(
  engine: CellEngine,
  caller?: McpCallerAuth,
  opts?: { hasFederatedQuery?: boolean },
) {
  const lensedSchema = caller
    ? projectCellThroughLens({
        schema: engine.schema,
        projection: engine.computeProjection(),
        lens: caller.lens,
        scopes: caller.scopes,
        allowedIntents: caller.allowedIntents,
      }).schema
    : engine.schema;
  const dynamicTools = lensedSchema.mcpTools.map((tool) => ({
    name: tool.name,
    description: `${tool.description} Supports optional _expectedSeq, _expectedHeadHash, _idempotencyKey, _dryRun, and _causality guards.`,
    inputSchema: {
      type: "object",
      properties: {
        ...tool.inputSchema.properties,
        _expectedSeq: {
          type: "integer",
          description: "Optional optimistic concurrency guard: required current Cell sequence number.",
        },
        _expectedHeadHash: {
          type: "string",
          description: "Optional optimistic concurrency guard: required current Cell head hash.",
        },
        _idempotencyKey: {
          type: "string",
          description: "Optional idempotency key for safe retries.",
        },
        _dryRun: {
          type: "boolean",
          description: "When true, simulates this intent on a shadow projection without mutating state.",
        },
        _causality: {
          type: "object",
          description: "Optional causal lineage metadata ({ correlationId, parentEventId, hopDepth, agentId }).",
        },
      },
      required: tool.inputSchema.required,
    },
  }));

  const builtinTools: Array<{
    name: string;
    description: string;
    inputSchema: {
      type: "object";
      properties: Record<string, unknown>;
      required: string[];
    };
  }> = [
    {
      name: "cell_get_state",
      description: "Read a token-compact semantic state summary (seq, headHash, installed apps, entity counts, registers, optional entity slice, and recent causal tail).",
      inputSchema: {
        type: "object",
        properties: {
          entityId: { type: "string", description: "Optional entity ID to include full records for." },
          tailLimit: { type: "integer", description: "Number of recent tail events to include (0-50, default 10)." },
        },
        required: [],
      },
    },
    {
      name: "cell_dry_run",
      description: "Simulate a batch of intents against a shadow projection of this Cell and return entity/register diffs without committing any event.",
      inputSchema: {
        type: "object",
        properties: {
          intents: {
            type: "array",
            description: "Ordered list of { intentId, payload, effectiveDate?, expectedSeq?, expectedHeadHash?, causality? } entries.",
          },
        },
        required: ["intents"],
      },
    },
  ];

  if (opts?.hasFederatedQuery) {
    const peersBlocked =
      caller?.lens?.peers !== undefined &&
      caller.lens.peers.filter((p) => p && p !== "__none__").length === 0;
    if (!peersBlocked) {
      builtinTools.push({
        name: "cell_query_federated",
        description:
          "Read a cryptographically lensed cross-Space view merging this Cell with up to 8 mounted sibling Spaces. Each mounted Space independently authorizes and filters its own slice.",
        inputSchema: {
          type: "object",
          properties: {
            mounts: {
              type: "array",
              description: "Sibling Spaces to mount: [{ cellId, token? }].",
            },
            lens: {
              type: "object",
              description:
                "Optional composite ScopeLensSpec ({ cells, entities, withTraits, registers, scopeRefs, where }) to narrow the merged result.",
            },
          },
          required: ["mounts"],
        },
      });
    }
  }

  return [...builtinTools, ...dynamicTools];
}

export function listCellMcpResources(engine: CellEngine, caller?: McpCallerAuth) {
  const schema = caller
    ? projectCellThroughLens({
        schema: engine.schema,
        projection: engine.computeProjection(),
        lens: caller.lens,
        scopes: caller.scopes,
        allowedIntents: caller.allowedIntents,
      }).schema
    : engine.schema;
  const base = `cell://${engine.cellId}`;
  const resources = [
    {
      uri: `${base}/state/summary`,
      name: "Cell State Summary",
      description: "Compact operational summary, head sequence, head hash, and registers.",
      mimeType: "application/json",
    },
    {
      uri: `${base}/schema`,
      name: "Compiled Cell Schema IR",
      description: "Active entities, traits, intents, registers, and tool definitions.",
      mimeType: "application/json",
    },
  ];
  for (const reg of Object.values(schema.registers)) {
    resources.push({
      uri: `${base}/registers/${reg.id}`,
      name: reg.label,
      description: reg.description,
      mimeType: "application/json",
    });
  }
  for (const ent of Object.values(schema.entities)) {
    resources.push({
      uri: `${base}/entities/${ent.id}`,
      name: ent.pluralLabel,
      description: ent.description,
      mimeType: "application/json",
    });
  }
  return resources;
}

function wrapToolResult(id: string | number | null, payload: unknown, isError = false): McpJsonRpcResponse {
  return {
    jsonrpc: "2.0",
    id,
    result: {
      content: [{ type: "text", text: JSON.stringify(payload) }],
      structuredContent: payload,
      isError,
    },
  };
}

export async function handleCellMcpJsonRpc(
  engine: CellEngine,
  request: McpJsonRpcRequest,
  caller: McpCallerAuth,
  hooks?: McpDispatchOverride,
): Promise<McpJsonRpcResponse | null> {
  const method = String(request?.method ?? "").trim();
  const hasId = Object.prototype.hasOwnProperty.call(request ?? {}, "id") && request.id !== undefined;
  const id = hasId ? (request.id as string | number | null) : null;
  const params =
    request?.params && typeof request.params === "object" && !Array.isArray(request.params)
      ? request.params
      : {};

  if (!method) {
    return {
      jsonrpc: "2.0",
      id,
      error: { code: -32600, message: "Invalid Request: missing method." },
    };
  }

  // Notifications without an id require no JSON-RPC response
  if (method.startsWith("notifications/") && !hasId) {
    return null;
  }

  if (method === "initialize") {
    return {
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: MCP_PROTOCOL_VERSION,
        capabilities: {
          tools: { listChanged: true },
          resources: { subscribe: true, listChanged: true },
        },
        serverInfo: {
          name: "sovereign-cell-mcp",
          version: "1.0.0",
        },
      },
    };
  }

  if (method === "ping") {
    return { jsonrpc: "2.0", id, result: {} };
  }

  if (method === "tools/list") {
    return {
      jsonrpc: "2.0",
      id,
      result: {
        tools: buildAugmentedMcpTools(engine, caller, {
          hasFederatedQuery: Boolean(hooks?.federatedQuery),
        }),
      },
    };
  }

  if (method === "resources/list") {
    return {
      jsonrpc: "2.0",
      id,
      result: {
        resources: listCellMcpResources(engine, caller),
      },
    };
  }

  if (method === "resources/subscribe") {
    const uri = typeof params.uri === "string" ? params.uri : "";
    return {
      jsonrpc: "2.0",
      id,
      result: { subscribed: Boolean(uri), uri },
    };
  }

  if (method === "resources/read") {
    const uri = String(params.uri ?? "").trim();
    const base = `cell://${engine.cellId}`;
    const lensed = projectCellThroughLens({
      schema: engine.schema,
      projection: engine.computeProjection(),
      lens: caller.lens,
      scopes: caller.scopes,
      allowedIntents: caller.allowedIntents,
    });
    let data: unknown;
    if (uri === `${base}/state/summary`) {
      data = buildCompactStateSummary(engine, undefined, caller);
    } else if (uri === `${base}/schema`) {
      data = lensed.schema;
    } else if (uri.startsWith(`${base}/registers/`)) {
      const regId = uri.slice(`${base}/registers/`.length);
      if (!lensed.schema.registers[regId]) {
        return { jsonrpc: "2.0", id, error: { code: -32002, message: `Unknown or out-of-scope register "${regId}".` } };
      }
      data = { registerId: regId, rows: lensed.projection.registers[regId] ?? [] };
    } else if (uri.startsWith(`${base}/entities/`)) {
      const entityId = uri.slice(`${base}/entities/`.length);
      if (!lensed.schema.entities[entityId]) {
        return { jsonrpc: "2.0", id, error: { code: -32002, message: `Unknown or out-of-scope entity "${entityId}".` } };
      }
      data = { entityId, records: lensed.projection.entities[entityId] ?? {} };
    } else {
      return { jsonrpc: "2.0", id, error: { code: -32002, message: `Resource not found: "${uri}".` } };
    }
    return {
      jsonrpc: "2.0",
      id,
      result: {
        contents: [{ uri, mimeType: "application/json", text: JSON.stringify(data) }],
      },
    };
  }

  if (method === "tools/call") {
    const toolName = String(params.name ?? "").trim();
    const rawArgs =
      params.arguments && typeof params.arguments === "object" && !Array.isArray(params.arguments)
        ? (params.arguments as Record<string, unknown>)
        : {};
    const throughLens = <T extends LensableDispatchResult>(result: T): T =>
      filterDispatchResultThroughLens(result, {
        schema: engine.schema,
        projection: engine.computeProjection(),
        lens: caller.lens,
        scopes: caller.scopes,
        allowedIntents: caller.allowedIntents,
      });

    if (toolName === "cell_get_state") {
      if (!hasRequiredScope(caller.scopes, "read")) {
        return wrapToolResult(id, { ok: false, error: "Read scope required." }, true);
      }
      const summary = buildCompactStateSummary(
        engine,
        {
          entityId: typeof rawArgs.entityId === "string" && rawArgs.entityId.trim() ? rawArgs.entityId.trim() : undefined,
          tailLimit: typeof rawArgs.tailLimit === "number" ? rawArgs.tailLimit : undefined,
        },
        caller,
      );
      return wrapToolResult(id, { ok: true, ...summary }, false);
    }

    if (toolName === "cell_dry_run") {
      if (!hasRequiredScope(caller.scopes, "read")) {
        return wrapToolResult(id, { ok: false, error: "Read scope required." }, true);
      }
      const rawIntents = Array.isArray(rawArgs.intents) ? rawArgs.intents : [];
      const requests: DispatchIntentRequest[] = rawIntents.map((item) => {
        const entry = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
        return {
          intentId: String(entry.intentId ?? ""),
          payload:
            entry.payload && typeof entry.payload === "object" && !Array.isArray(entry.payload)
              ? (entry.payload as Record<string, unknown>)
              : {},
          actor: caller.actor,
          effectiveDate: typeof entry.effectiveDate === "string" ? entry.effectiveDate : undefined,
          expectedSeq: typeof entry.expectedSeq === "number" ? entry.expectedSeq : undefined,
          expectedHeadHash:
            typeof entry.expectedHeadHash === "string" ? entry.expectedHeadHash : undefined,
          causality:
            entry.causality && typeof entry.causality === "object"
              ? (entry.causality as EventCausality)
              : undefined,
          lens: caller.lens,
          maxAgentHops: caller.lens?.maxHops,
          lockedWorkspaceNonAdmin: caller.lockedWorkspaceNonAdmin,
        };
      });
      const sim = await engine.simulateIntents({ intents: requests });
      return wrapToolResult(id, throughLens(sim), !sim.ok);
    }

    if (toolName === "cell_query_federated") {
      if (!hasRequiredScope(caller.scopes, "read")) {
        return wrapToolResult(id, { ok: false, error: "Read scope required." }, true);
      }
      if (!hooks?.federatedQuery) {
        return wrapToolResult(
          id,
          { ok: false, error: "Federated cross-Space queries are not enabled on this transport." },
          true,
        );
      }
      const rawMounts = Array.isArray(rawArgs.mounts) ? rawArgs.mounts.slice(0, 8) : [];
      const mounts: McpFederatedMountRequest[] = rawMounts
        .map((m) => {
          const entry = (m && typeof m === "object" ? m : {}) as Record<string, unknown>;
          const cid = typeof entry.cellId === "string" ? entry.cellId.trim() : "";
          const tok = typeof entry.token === "string" && entry.token.trim() ? entry.token.trim() : undefined;
          return cid ? { cellId: cid, ...(tok ? { token: tok } : {}) } : null;
        })
        .filter((x): x is McpFederatedMountRequest => x !== null);
      const lensArg =
        rawArgs.lens && typeof rawArgs.lens === "object" && !Array.isArray(rawArgs.lens)
          ? (rawArgs.lens as ScopeLensSpec)
          : undefined;
      try {
        const result = await hooks.federatedQuery({ mounts, lens: lensArg });
        return wrapToolResult(id, result, false);
      } catch (err) {
        return wrapToolResult(
          id,
          { ok: false, error: err instanceof Error ? err.message : String(err) },
          true,
        );
      }
    }

    const matchedTool = engine.schema.mcpTools.find((t) => t.name === toolName || t.intentId === toolName);
    if (!matchedTool) {
      return {
        jsonrpc: "2.0",
        id,
        error: { code: -32602, message: `Unknown tool "${toolName}".` },
      };
    }

    const intentId = matchedTool.intentId;
    const reqScope = requiredScopeForIntent(intentId);
    if (!hasRequiredScope(caller.scopes, reqScope)) {
      return wrapToolResult(id, { ok: false, error: `Scope "${reqScope}" required for intent "${intentId}".` }, true);
    }
    if (
      Array.isArray(caller.allowedIntents) &&
      caller.allowedIntents.length > 0 &&
      !matchesScopePattern(caller.allowedIntents, intentId)
    ) {
      return wrapToolResult(
        id,
        { ok: false, error: `Caller grant does not allow intent "${intentId}".` },
        true,
      );
    }

    const { _expectedSeq, _expectedHeadHash, _idempotencyKey, _dryRun, _causality, ...payload } = rawArgs;
    const parsedCausality =
      _causality && typeof _causality === "object" && !Array.isArray(_causality)
        ? (_causality as EventCausality)
        : undefined;
    const lensCheck = checkIntentAgainstLens(
      { intentId, payload, causality: parsedCausality },
      engine.schema,
      engine.computeProjection().entities,
      caller.lens,
    );
    if (!lensCheck.ok) {
      return wrapToolResult(id, { ok: false, error: lensCheck.message, issues: lensCheck.issues }, true);
    }
    const dispatchReq: DispatchIntentRequest = {
      intentId,
      payload,
      actor: caller.actor,
      effectiveDate: typeof payload.effectiveDate === "string" ? payload.effectiveDate : undefined,
      idempotencyKey: typeof _idempotencyKey === "string" && _idempotencyKey.trim() ? _idempotencyKey.trim() : undefined,
      expectedSeq: typeof _expectedSeq === "number" && Number.isInteger(_expectedSeq) ? _expectedSeq : undefined,
      expectedHeadHash:
        typeof _expectedHeadHash === "string" && _expectedHeadHash.trim() ? _expectedHeadHash.trim() : undefined,
      causality: parsedCausality,
      lens: caller.lens,
      maxAgentHops: caller.lens?.maxHops,
      lockedWorkspaceNonAdmin: caller.lockedWorkspaceNonAdmin,
      allowExplicitEventId: false,
    };

    if (_dryRun === true) {
      const sim = await engine.simulateIntents({ intents: [dispatchReq] });
      return wrapToolResult(id, throughLens(sim), !sim.ok);
    }

    if (hooks?.dispatchIntent) {
      const { projection: _projection, ...res } = await hooks.dispatchIntent(dispatchReq);
      return wrapToolResult(id, throughLens(res as LensableDispatchResult), !res.ok);
    }

    try {
      const res = await engine.dispatchIntent(dispatchReq);
      return wrapToolResult(
        id,
        throughLens({
          ok: true,
          ...(res.deduplicated ? { deduplicated: true } : {}),
          event: res.event,
          lastSeq: res.projection.lastSeq,
          headHash: (await engine.verifyChain({ fromCheckpoint: true })).headHash,
        }),
        false,
      );
    } catch (err) {
      if (err instanceof CausalConflictError) {
        return wrapToolResult(
          id,
          throughLens({
            ok: false,
            conflict: true,
            error: err.message,
            expectedSeq: err.expectedSeq,
            expectedHeadHash: err.expectedHeadHash,
            currentSeq: err.currentSeq,
            currentHeadHash: err.currentHeadHash,
            missedEvents: err.missedEvents,
          }),
          true,
        );
      }
      if (err instanceof IntentValidationError) {
        return wrapToolResult(id, { ok: false, error: err.message, issues: err.issues }, true);
      }
      return wrapToolResult(
        id,
        { ok: false, error: err instanceof Error ? err.message : String(err) },
        true,
      );
    }
  }

  return {
    jsonrpc: "2.0",
    id,
    error: { code: -32601, message: `Method not found: "${method}".` },
  };
}

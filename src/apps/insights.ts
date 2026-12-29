/**
 * Layer 5 App: Sovereign Heatmaps, Session Replays & UX Voice Feedback (`insights`)
 * Opt-in Space capability:
 * - Stores auditable recording policies (`insights.policy`) and curated UX findings (`insights.finding`)
 *   in the SHA-256 hash-chained fact log, folding them into `insights.uxHealthLedger`.
 * - Uses generic Layer-6 App Streams & Binary Blobs (`/api/cells/:id/apps/insights/streams/*` and `/blobs/*`)
 *   for high-frequency DOM replays, heatmap coordinates, and UX Feedback voice audio — zero host collapse.
 * - Strictly honors Core Boundary Invariant (opaque IDs and `@alias` / `#handle` primitives only).
 */

import { IntentValidationError, defineAppHandler } from "../kernel/engine";
import { normalizeHandle } from "../kernel/identity";
import {
  defineApp,
  defineEntity,
  defineIntent,
  defineRegister,
  defineShell,
  type EntityRecord,
  type RegisterEntry,
  type RegisterRow,
} from "../kernel/ir";
import { defineAppPackage } from "../kernel/registry";

export const FINDING_TAGS = ["bug", "confusing", "idea", "love", "note"] as const;
export const FINDING_STATUSES = ["open", "triaged", "resolved"] as const;

export const DEFAULT_INSIGHTS_POLICY = {
  enabled: true,
  recordSite: true,
  recordWorkspace: true,
  captureDom: true,
  captureHeatmap: true,
  allowUxFeedbackAudio: true,
  maskAllInputs: true,
  maxSessions: 60,
} as const;

function sanitizePage(raw: unknown): string {
  const cleaned = String(raw ?? "/")
    .trim()
    .replace(/[\r\n\t\x00-\x1f]/g, "")
    .slice(0, 120);
  if (!cleaned) return "/";
  return cleaned.startsWith("/") ? cleaned : `/${cleaned}`;
}

export const insightsApp = defineApp({
  id: "insights",
  version: "1.0.0",
  label: "Heatmaps, Replays & UX Voice",
  description:
    "Self-hosted sanitized DOM session replays, thermal click/move/scroll heatmaps, rage & dead-click detection, and opt-in think-aloud UX Feedback voice recording.",
  category: "addon",
  scope: {
    claimedShells: ["insights"],
    optionalBridges: ["site", "tour", "devices"],
  },
  dependencies: ["core"],
  uiModuleUrl: "/apps/insights-ui.js",
  entities: [
    defineEntity({
      id: "insights.finding",
      label: "UX Finding",
      pluralLabel: "UX Findings",
      description:
        "A curated usability observation, bug report, or voice-pinned moment linked to a recorded session and page.",
      traits: ["core.aliased", "core.timestamped", "core.commentable"],
      titleField: "alias",
      viewMode: "cards",
      createIntentId: "insights.logFinding",
      actionIntentIds: ["insights.resolveFinding"],
      rowActionIntents: [
        { intentId: "insights.resolveFinding", refField: "findingId", whenField: "status", whenValue: "open" },
      ],
      fields: [
        {
          name: "tag",
          label: "Category",
          type: "enum",
          required: true,
          options: [...FINDING_TAGS],
          defaultValue: "bug",
        },
        {
          name: "pageKey",
          label: "Page / Route",
          type: "string",
          required: true,
          placeholder: "/s/demo or /view/overview",
        },
        {
          name: "summary",
          label: "Observation",
          type: "text",
          required: true,
          placeholder: "Describe the UX friction, bug, or idea",
        },
        {
          name: "sessionRef",
          label: "Session ID",
          type: "string",
          placeholder: "rec_...",
        },
        {
          name: "timestampMs",
          label: "Replay Offset (ms)",
          type: "integer",
          defaultValue: 0,
        },
        {
          name: "status",
          label: "Status",
          type: "enum",
          required: true,
          options: [...FINDING_STATUSES],
          defaultValue: "open",
        },
        {
          name: "resolutionNote",
          label: "Resolution Note",
          type: "string",
        },
      ],
      listColumns: [
        { field: "alias", label: "Finding", format: "text" },
        { field: "tag", label: "Category", format: "badge" },
        { field: "pageKey", label: "Page", format: "text" },
        { field: "status", label: "Status", format: "badge" },
      ],
    }),
    defineEntity({
      id: "insights.policy",
      label: "Recorder Policy",
      pluralLabel: "Recorder Policies",
      description: "Auditable per-space recording, heatmap, and UX Feedback voice audio settings.",
      traits: ["core.aliased", "core.timestamped"],
      titleField: "alias",
      viewMode: "cards",
      navHidden: true,
      createIntentId: "insights.updatePolicy",
      fields: [
        { name: "enabled", label: "Recording Enabled", type: "boolean", defaultValue: true },
        { name: "recordSite", label: "Record /s/ Visitor Sites", type: "boolean", defaultValue: true },
        { name: "recordWorkspace", label: "Record Workspace UI", type: "boolean", defaultValue: true },
        { name: "captureDom", label: "Capture Sanitized DOM", type: "boolean", defaultValue: true },
        { name: "captureHeatmap", label: "Capture Heatmaps", type: "boolean", defaultValue: true },
        { name: "allowUxFeedbackAudio", label: "Allow UX Feedback Voice Audio", type: "boolean", defaultValue: true },
        { name: "maskAllInputs", label: "Mask All Inputs", type: "boolean", defaultValue: true },
        { name: "maxSessions", label: "Retention Cap (Sessions)", type: "integer", defaultValue: 60 },
      ],
      listColumns: [
        { field: "alias", label: "Policy", format: "text" },
        { field: "enabled", label: "Enabled", format: "badge" },
        { field: "allowUxFeedbackAudio", label: "Voice UX", format: "badge" },
        { field: "maxSessions", label: "Cap", format: "number" },
      ],
    }),
  ],
  intents: [
    defineIntent({
      id: "insights.updatePolicy",
      label: "Update Recorder Policy",
      description:
        "Configure per-space heatmap, DOM session replay, and opt-in UX Feedback voice audio recording settings.",
      category: "entity",
      feedVisibility: "quiet",
      targetEntityId: "insights.policy",
      summaryTemplate: "Updated recorder policy (enabled: {enabled}, voice UX: {allowUxFeedbackAudio}, cap: {maxSessions})",
      fields: [
        { name: "enabled", label: "Recording Enabled", type: "boolean", defaultValue: true },
        { name: "recordSite", label: "Record /s/ Visitor Sites", type: "boolean", defaultValue: true },
        { name: "recordWorkspace", label: "Record Workspace UI", type: "boolean", defaultValue: true },
        { name: "captureDom", label: "Capture Sanitized DOM", type: "boolean", defaultValue: true },
        { name: "captureHeatmap", label: "Capture Heatmaps", type: "boolean", defaultValue: true },
        { name: "allowUxFeedbackAudio", label: "Allow UX Feedback Voice Audio", type: "boolean", defaultValue: true },
        { name: "maskAllInputs", label: "Mask All Inputs", type: "boolean", defaultValue: true },
        { name: "maxSessions", label: "Retention Cap (10-200)", type: "integer", defaultValue: 60 },
      ],
    }),
    defineIntent({
      id: "insights.logFinding",
      label: "Log UX Finding",
      description:
        "Record a curated UX finding, bug, or timestamped feedback moment linked to a page and optional replay session.",
      category: "entity",
      targetEntityId: "insights.finding",
      summaryTemplate: "Logged {tag} UX finding {alias} on {pageKey}",
      fields: [
        { name: "alias", label: "Handle", type: "string", required: true, placeholder: "#ux-nav-overlap" },
        { name: "tag", label: "Category", type: "enum", required: true, options: [...FINDING_TAGS], defaultValue: "bug" },
        { name: "pageKey", label: "Page / Route", type: "string", required: true, placeholder: "/s/demo" },
        { name: "summary", label: "Observation", type: "text", required: true, placeholder: "What happened?" },
        { name: "sessionRef", label: "Session ID", type: "string", placeholder: "Optional rec_... session ID" },
        { name: "timestampMs", label: "Replay Offset (ms)", type: "integer", defaultValue: 0 },
      ],
    }),
    defineIntent({
      id: "insights.resolveFinding",
      label: "Resolve UX Finding",
      description: "Update the triage or resolution status of a logged UX finding.",
      category: "entity",
      targetEntityId: "insights.finding",
      summaryTemplate: "Marked UX finding {findingId} as {status}",
      fields: [
        {
          name: "findingId",
          label: "UX Finding",
          type: "ref",
          refEntity: "insights.finding",
          required: true,
        },
        {
          name: "status",
          label: "Status",
          type: "enum",
          required: true,
          options: [...FINDING_STATUSES],
          defaultValue: "resolved",
        },
        {
          name: "resolutionNote",
          label: "Resolution Note",
          type: "string",
          placeholder: "Shipped fix or follow-up note",
        },
      ],
    }),
  ],
  registers: [
    defineRegister({
      id: "insights.uxHealthLedger",
      label: "UX Health by Page",
      description: "Deterministic chronological fold of open bugs, friction reports, ideas, and resolved UX findings per page.",
      columns: [
        { key: "pageKey", label: "Page / Route", format: "text" },
        { key: "openBugs", label: "Open Bugs", format: "number" },
        { key: "confusingCount", label: "Confusing", format: "number" },
        { key: "ideasCount", label: "Ideas", format: "number" },
        { key: "resolvedCount", label: "Resolved", format: "number" },
        { key: "totalFindings", label: "Total", format: "number" },
      ],
    }),
  ],
  shells: [
    defineShell({
      id: "insights",
      label: "Insights & UX Feedback",
      tagline: "Session replays, thermal heatmaps & voice UX testing",
      priority: 65,
      accent: "#ec4899",
      accentDark: "#f472b6",
      claimedEntities: ["insights.finding", "insights.policy"],
      requiredEntities: ["insights.finding"],
      onboarding: {
        headline: "Capture sanitized session replays, heatmaps, and voice UX feedback",
        milestones: [
          {
            id: "policy",
            label: "Configure recorder policy",
            hint: "Choose which surfaces record DOM replays, heatmaps, and opt-in voice UX audio.",
            source: "entityCount",
            entityId: "insights.policy",
            intentId: "insights.updatePolicy",
          },
          {
            id: "finding",
            label: "Log or pin a UX finding",
            hint: "Promote a timestamped UX Feedback voice note or log a friction observation directly.",
            source: "entityCount",
            entityId: "insights.finding",
            intentId: "insights.logFinding",
          },
        ],
      },
      tabs: [
        { id: "replays", label: "Replays", kind: "slot", slot: "insights-replays" },
        { id: "heatmaps", label: "Heatmaps", kind: "slot", slot: "insights-heatmaps" },
        { id: "findings", label: "UX Findings", kind: "entity", entityId: "insights.finding" },
        { id: "ledger", label: "UX Health", kind: "registers", registerIds: ["insights.uxHealthLedger"] },
        { id: "settings", label: "Recorder", kind: "slot", slot: "insights-settings" },
      ],
    }),
  ],
});

function reduceUxHealthLedger(sortedEntries: RegisterEntry[]): RegisterRow[] {
  const buckets = new Map<
    string,
    { pageKey: string; openBugs: number; confusingCount: number; ideasCount: number; resolvedCount: number; totalFindings: number }
  >();
  for (const entry of sortedEntries) {
    const pageKey = String(entry.data.pageKey ?? entry.groupKey ?? "/");
    const cur = buckets.get(pageKey) ?? {
      pageKey,
      openBugs: 0,
      confusingCount: 0,
      ideasCount: 0,
      resolvedCount: 0,
      totalFindings: 0,
    };
    cur.openBugs = Math.max(0, cur.openBugs + Number(entry.data.openBugs ?? 0));
    cur.confusingCount = Math.max(0, cur.confusingCount + Number(entry.data.confusingCount ?? 0));
    cur.ideasCount = Math.max(0, cur.ideasCount + Number(entry.data.ideasCount ?? 0));
    cur.resolvedCount = Math.max(0, cur.resolvedCount + Number(entry.data.resolvedCount ?? 0));
    cur.totalFindings = Math.max(0, cur.totalFindings + Number(entry.data.totalFindings ?? 0));
    buckets.set(pageKey, cur);
  }
  return Array.from(buckets.values())
    .sort((a, b) => b.openBugs - a.openBugs || b.totalFindings - a.totalFindings || a.pageKey.localeCompare(b.pageKey))
    .map((b) => ({
      groupKey: b.pageKey,
      values: {
        pageKey: b.pageKey,
        openBugs: b.openBugs,
        confusingCount: b.confusingCount,
        ideasCount: b.ideasCount,
        resolvedCount: b.resolvedCount,
        totalFindings: b.totalFindings,
      },
    }));
}

const insightsHandler = defineAppHandler(insightsApp, {
  appId: "insights",
  guardIntent(ctx) {
    const p = ctx.payload;
    if (ctx.intentId === "insights.logFinding") {
      const summary = String(p.summary ?? "").trim();
      if (!summary) {
        throw new IntentValidationError("Observation summary is required.", {
          summary: "Describe the UX friction, bug, or idea.",
        });
      }
    } else if (ctx.intentId === "insights.resolveFinding") {
      const findingId = String(p.findingId ?? "").trim();
      if (!ctx.entities["insights.finding"]?.[findingId]) {
        throw new IntentValidationError(`UX finding "${findingId}" not found.`, {
          findingId: "Select an existing UX finding.",
        });
      }
    }
  },
  applyEvent(event, ctx) {
    const p = event.payload;
    if (event.intentId === "insights.updatePolicy") {
      const policyId = "insights.policy:default";
      const existing = ctx.entities["insights.policy"]?.[policyId];
      const prev = existing?.data ?? DEFAULT_INSIGHTS_POLICY;
      const maxRaw = typeof p.maxSessions === "number" ? Math.trunc(p.maxSessions) : Number(prev.maxSessions ?? 60);
      const maxSessions = Math.max(10, Math.min(200, Number.isFinite(maxRaw) ? maxRaw : 60));
      ctx.upsertEntity(
        "insights.policy",
        policyId,
        {
          alias: "#recorder-policy",
          enabled: typeof p.enabled === "boolean" ? p.enabled : Boolean(prev.enabled ?? true),
          recordSite: typeof p.recordSite === "boolean" ? p.recordSite : Boolean(prev.recordSite ?? true),
          recordWorkspace:
            typeof p.recordWorkspace === "boolean" ? p.recordWorkspace : Boolean(prev.recordWorkspace ?? true),
          captureDom: typeof p.captureDom === "boolean" ? p.captureDom : Boolean(prev.captureDom ?? true),
          captureHeatmap:
            typeof p.captureHeatmap === "boolean" ? p.captureHeatmap : Boolean(prev.captureHeatmap ?? true),
          allowUxFeedbackAudio:
            typeof p.allowUxFeedbackAudio === "boolean"
              ? p.allowUxFeedbackAudio
              : Boolean(prev.allowUxFeedbackAudio ?? true),
          maskAllInputs: typeof p.maskAllInputs === "boolean" ? p.maskAllInputs : true,
          maxSessions,
        },
        event,
      );
      return;
    }

    if (event.intentId === "insights.logFinding") {
      const alias = normalizeHandle(p.alias, "#") || `#ux-${event.seq}`;
      const tag = FINDING_TAGS.includes(p.tag as (typeof FINDING_TAGS)[number]) ? String(p.tag) : "note";
      const pageKey = sanitizePage(p.pageKey);
      const summary = String(p.summary ?? "").trim().slice(0, 600);
      ctx.upsertEntity(
        "insights.finding",
        event.id,
        {
          alias,
          tag,
          pageKey,
          summary,
          sessionRef: typeof p.sessionRef === "string" ? p.sessionRef.trim().slice(0, 64) : "",
          timestampMs:
            typeof p.timestampMs === "number" && Number.isFinite(p.timestampMs)
              ? Math.max(0, Math.trunc(p.timestampMs))
              : 0,
          status: "open",
          resolutionNote: "",
        },
        event,
      );
      ctx.emitRegisterEntry("insights.uxHealthLedger", pageKey, event, {
        pageKey,
        openBugs: tag === "bug" ? 1 : 0,
        confusingCount: tag === "confusing" ? 1 : 0,
        ideasCount: tag === "idea" ? 1 : 0,
        resolvedCount: 0,
        totalFindings: 1,
      });
      return;
    }

    if (event.intentId === "insights.resolveFinding") {
      const findingId = String(p.findingId ?? "").trim();
      const existing = ctx.entities["insights.finding"]?.[findingId];
      if (!existing) return;
      const prevStatus = String(existing.data.status ?? "open");
      const nextStatus = FINDING_STATUSES.includes(p.status as (typeof FINDING_STATUSES)[number])
        ? String(p.status)
        : "resolved";
      const prevTag = String(existing.data.tag ?? "note");
      const pageKey = sanitizePage(existing.data.pageKey);
      ctx.upsertEntity(
        "insights.finding",
        findingId,
        {
          status: nextStatus,
          resolutionNote: typeof p.resolutionNote === "string" ? p.resolutionNote.trim().slice(0, 280) : "",
        },
        event,
      );

      if (prevStatus !== "resolved" && nextStatus === "resolved") {
        ctx.emitRegisterEntry("insights.uxHealthLedger", pageKey, event, {
          pageKey,
          openBugs: prevTag === "bug" ? -1 : 0,
          confusingCount: prevTag === "confusing" ? -1 : 0,
          ideasCount: 0,
          resolvedCount: 1,
          totalFindings: 0,
        });
      }
    }
  },
  reduceRegister(registerId, sortedEntries) {
    if (registerId === "insights.uxHealthLedger") {
      return reduceUxHealthLedger(sortedEntries);
    }
    return [];
  },
});

export const insightsPackage = defineAppPackage({
  def: insightsApp,
  handler: insightsHandler,
  seedIntents: [
    {
      intentId: "insights.updatePolicy",
      effectiveDate: "2026-12-28",
      payload: {
        ...DEFAULT_INSIGHTS_POLICY,
      },
    },
  ],
});

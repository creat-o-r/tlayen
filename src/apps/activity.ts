/**
 * App: Core Activities & Schedule
 * Attaches universal `activity.trackable` to every entity via wildcard traitExtensions
 * and maintains the deterministic `activity.workloadLedger` register.
 */

import { defineAppHandler } from "../kernel/engine";
import { parseHandleSet } from "../kernel/identity";
import {
  defineApp,
  defineEntity,
  defineIntent,
  defineRegister,
  defineTrait,
  type EntityRecord,
  type RegisterEntry,
  type RegisterRow,
} from "../kernel/ir";
import { defineAppPackage } from "../kernel/registry";

const ACTIVITY_TYPES = ["todo", "call", "email", "meeting", "review", "deadline"];
const ACTIVITY_PRIORITIES = ["low", "normal", "high", "urgent"];

function normalizeHandle(raw: unknown, fallback = "@team"): string {
  const cleaned = String(raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .slice(0, 32);
  if (!cleaned) return fallback;
  return cleaned.startsWith("@") || cleaned.startsWith("#") ? cleaned : `@${cleaned}`;
}

export const activityApp = defineApp({
  id: "activity",
  version: "0.2.0",
  label: "Activities & Schedule",
  description: "Universal follow-ups, tasks, calls, reminders, and deadlines attached to every entity across your workspace.",
  category: "core",
  scope: {
    claimedShells: ["planner"],
    polymorphicTraits: ["activity.trackable"],
  },
  dependencies: ["core"],
  uiModuleUrl: "/apps/activity-ui.js",
  traits: [
    defineTrait({
      id: "activity.trackable",
      label: "Activity Tracked",
      description: "Enables scheduling follow-ups, calls, reviews, and deadlines on any record.",
      fields: [],
    }),
  ],
  traitExtensions: [
    {
      targetEntityId: "*",
      traitId: "activity.trackable",
      excludeEntityIds: ["activity.task"],
    },
  ],
  entities: [
    defineEntity({
      id: "activity.task",
      label: "Activity",
      pluralLabel: "Activities",
      description: "Scheduled follow-ups, calls, emails, meetings, reviews, and deadlines linked to any record.",
      titleField: "summary",
      viewMode: "agenda",
      traits: ["core.timestamped", "core.commentable"],
      createIntentId: "activity.schedule",
      actionIntentIds: ["activity.complete", "activity.reschedule"],
      rowActionIntents: [
        { intentId: "activity.complete", refField: "activityId", whenField: "status", whenValue: "planned" },
        { intentId: "activity.reschedule", refField: "activityId", whenField: "status", whenValue: "planned" },
      ],
      fields: [
        {
          name: "summary",
          label: "Summary",
          type: "string",
          required: true,
          placeholder: "Confirm delivery window",
        },
        {
          name: "activityType",
          label: "Type",
          type: "enum",
          required: true,
          options: ACTIVITY_TYPES,
          defaultValue: "todo",
        },
        {
          name: "priority",
          label: "Priority",
          type: "enum",
          required: true,
          options: ACTIVITY_PRIORITIES,
          defaultValue: "normal",
        },
        {
          name: "dueDate",
          label: "Due Date",
          type: "date",
          required: true,
        },
        {
          name: "assigneeAlias",
          label: "Assigned To",
          type: "string",
          required: true,
          defaultValue: "@team",
          placeholder: "@ops-lead",
        },
        {
          name: "targetEntityId",
          label: "Linked Entity",
          type: "string",
        },
        {
          name: "targetRecordId",
          label: "Linked Record",
          type: "string",
        },
        {
          name: "status",
          label: "Status",
          type: "enum",
          options: ["planned", "done", "cancelled"],
          defaultValue: "planned",
        },
        {
          name: "note",
          label: "Details",
          type: "text",
          placeholder: "Optional context or prep notes",
        },
        {
          name: "outcome",
          label: "Outcome",
          type: "text",
          placeholder: "Notes recorded when closing this activity",
        },
      ],
      listColumns: [
        { field: "summary", label: "Summary", format: "text" },
        { field: "activityType", label: "Type", format: "badge" },
        { field: "priority", label: "Priority", format: "badge" },
        { field: "dueDate", label: "Due Date", format: "date" },
        { field: "assigneeAlias", label: "Assigned", format: "text" },
        { field: "status", label: "Status", format: "badge" },
      ],
    }),
  ],
  intents: [
    defineIntent({
      id: "activity.schedule",
      label: "Schedule Activity",
      description: "Plan a task, call, email, meeting, review, or deadline linked to any record or workspace.",
      category: "entity",
      feedVisibility: "quiet",
      targetEntityId: "activity.task",
      targetTraitId: "activity.trackable",
      supportsEffectiveDate: true,
      summaryTemplate: "Scheduled {activityType} \"{summary}\" due {dueDate}",
      fields: [
        {
          name: "summary",
          label: "Summary",
          type: "string",
          required: true,
          placeholder: "Follow up on quote",
        },
        {
          name: "activityType",
          label: "Type",
          type: "enum",
          required: true,
          options: ACTIVITY_TYPES,
          defaultValue: "todo",
        },
        {
          name: "priority",
          label: "Priority",
          type: "enum",
          required: true,
          options: ACTIVITY_PRIORITIES,
          defaultValue: "normal",
        },
        {
          name: "dueDate",
          label: "Due Date",
          type: "date",
          required: true,
        },
        {
          name: "assigneeAlias",
          label: "Assigned To",
          type: "string",
          required: true,
          defaultValue: "@team",
          placeholder: "@ops-lead",
        },
        {
          name: "targetEntityId",
          label: "Linked Entity",
          type: "string",
          placeholder: "Optional entity ID",
        },
        {
          name: "targetRecordId",
          label: "Linked Record",
          type: "string",
          placeholder: "Optional record ID",
        },
        {
          name: "note",
          label: "Details",
          type: "text",
          placeholder: "Optional context or agenda",
        },
      ],
    }),
    defineIntent({
      id: "activity.complete",
      label: "Complete Activity",
      description: "Mark an activity done with an outcome and optionally schedule the next follow-up.",
      category: "entity",
      feedVisibility: "milestone",
      targetEntityId: "activity.task",
      supportsEffectiveDate: true,
      summaryTemplate: "Completed activity {activityId}",
      fields: [
        {
          name: "activityId",
          label: "Activity",
          type: "ref",
          refEntity: "activity.task",
          required: true,
        },
        {
          name: "outcome",
          label: "Outcome",
          type: "text",
          placeholder: "What happened or was decided?",
        },
        {
          name: "scheduleNextType",
          label: "Follow-up Type",
          type: "enum",
          options: ["none", ...ACTIVITY_TYPES],
          defaultValue: "none",
        },
        {
          name: "nextSummary",
          label: "Next Activity Summary",
          type: "string",
          placeholder: "Optional next step summary",
        },
        {
          name: "nextDueDate",
          label: "Next Due Date",
          type: "date",
        },
      ],
    }),
    defineIntent({
      id: "activity.reschedule",
      label: "Reschedule Activity",
      description: "Move an activity's due date, reassign ownership, or adjust priority.",
      category: "entity",
      feedVisibility: "quiet",
      targetEntityId: "activity.task",
      supportsEffectiveDate: true,
      summaryTemplate: "Rescheduled {activityId} to {dueDate}",
      fields: [
        {
          name: "activityId",
          label: "Activity",
          type: "ref",
          refEntity: "activity.task",
          required: true,
        },
        {
          name: "dueDate",
          label: "New Due Date",
          type: "date",
          required: true,
        },
        {
          name: "assigneeAlias",
          label: "Reassign To",
          type: "string",
          placeholder: "@ops-lead",
        },
        {
          name: "priority",
          label: "Priority",
          type: "enum",
          options: ACTIVITY_PRIORITIES,
        },
        {
          name: "note",
          label: "Reschedule Note",
          type: "text",
          placeholder: "Optional reason for moving the date",
        },
      ],
    }),
    defineIntent({
      id: "activity.cancel",
      label: "Cancel Activity",
      description: "Cancel a planned activity and record why it is no longer needed.",
      category: "entity",
      feedVisibility: "quiet",
      targetEntityId: "activity.task",
      supportsEffectiveDate: true,
      summaryTemplate: "Cancelled activity {activityId}",
      fields: [
        {
          name: "activityId",
          label: "Activity",
          type: "ref",
          refEntity: "activity.task",
          required: true,
        },
        {
          name: "reason",
          label: "Reason",
          type: "string",
          placeholder: "Superseded or no longer needed",
        },
      ],
    }),
  ],
  registers: [
    defineRegister({
      id: "activity.workloadLedger",
      label: "Activity Workload",
      description: "Deterministic workload, completion rate, and next due date per @alias assignee.",
      columns: [
        { key: "assigneeAlias", label: "Assignee", format: "text" },
        { key: "planned", label: "Planned", format: "number" },
        { key: "done", label: "Done", format: "number" },
        { key: "cancelled", label: "Cancelled", format: "number" },
        { key: "completionRate", label: "Completion %", format: "number" },
        { key: "status", label: "Load", format: "badge" },
        { key: "nextDueDate", label: "Next Due", format: "date" },
      ],
    }),
  ],
  uiSurfaces: [
    { id: "activity.slot.agenda", kind: "entity-slot", label: "Agenda", slot: "agenda" },
    { id: "activity.slot.calendar", kind: "entity-slot", label: "Calendar", slot: "calendar" },
    { id: "activity.slot.matrix", kind: "entity-slot", label: "Activities", slot: "matrix", whenTrait: "activity.trackable" },
    { id: "activity.row.badge", kind: "trait-row-widget", label: "Activity Badge", componentTag: "sc-activity-badge", whenTrait: "activity.trackable" },
    { id: "activity.entity.strip", kind: "trait-entity-banner", label: "Entity Activities", componentTag: "sc-activity-strip", whenTrait: "activity.trackable" },
    { id: "activity.dock", kind: "workspace-dock", label: "Activities", excludeViews: ["entity:activity.task"] },
    { id: "activity.form.pane", kind: "form-pane", label: "Activities" },
    { id: "activity.block", kind: "block", label: "Activities Block", componentTag: "sc-activity-strip" },
  ],
});

export function reduceWorkloadLedger(
  sortedEntries: RegisterEntry[],
  entities?: Record<string, Record<string, EntityRecord>>,
): RegisterRow[] {
  const canonicalByPriorHandle = new Map<string, string>();
  for (const contact of Object.values(entities?.["core.contact"] ?? {})) {
    const currentAlias = normalizeHandle(contact.data?.alias, "");
    if (!currentAlias) continue;
    canonicalByPriorHandle.set(currentAlias, currentAlias);
    for (const prior of parseHandleSet(contact.data?.previousAliases)) {
      if (!canonicalByPriorHandle.has(prior)) {
        canonicalByPriorHandle.set(prior, currentAlias);
      }
    }
  }
  const resolveCanonicalAssignee = (raw: unknown): string => {
    const norm = normalizeHandle(raw);
    return canonicalByPriorHandle.get(norm) ?? norm;
  };

  const byActivity = new Map<
    string,
    { assigneeAlias: string; status: "planned" | "done" | "cancelled"; dueDate: string }
  >();

  for (const entry of sortedEntries) {
    const activityId = String(entry.data.activityId ?? entry.groupKey ?? "").trim();
    if (!activityId) continue;
    const kind = String(entry.data.kind ?? "");
    const existing = byActivity.get(activityId);

    if (kind === "scheduled") {
      byActivity.set(activityId, {
        assigneeAlias: resolveCanonicalAssignee(entry.data.assigneeAlias ?? existing?.assigneeAlias),
        status: "planned",
        dueDate: String(entry.data.dueDate ?? entry.effectiveDate ?? ""),
      });
    } else if (kind === "rescheduled") {
      byActivity.set(activityId, {
        assigneeAlias: resolveCanonicalAssignee(entry.data.assigneeAlias ?? existing?.assigneeAlias),
        status: existing?.status === "done" || existing?.status === "cancelled" ? existing.status : "planned",
        dueDate: String(entry.data.dueDate ?? existing?.dueDate ?? entry.effectiveDate ?? ""),
      });
    } else if (kind === "completed") {
      byActivity.set(activityId, {
        assigneeAlias: resolveCanonicalAssignee(entry.data.assigneeAlias ?? existing?.assigneeAlias),
        status: "done",
        dueDate: existing?.dueDate ?? String(entry.data.dueDate ?? entry.effectiveDate ?? ""),
      });
    } else if (kind === "cancelled") {
      byActivity.set(activityId, {
        assigneeAlias: resolveCanonicalAssignee(entry.data.assigneeAlias ?? existing?.assigneeAlias),
        status: "cancelled",
        dueDate: existing?.dueDate ?? String(entry.data.dueDate ?? entry.effectiveDate ?? ""),
      });
    }
  }

  const buckets = new Map<
    string,
    { assigneeAlias: string; planned: number; done: number; cancelled: number; nextDueDate: string }
  >();

  for (const state of byActivity.values()) {
    const key = state.assigneeAlias;
    const bucket = buckets.get(key) ?? {
      assigneeAlias: key,
      planned: 0,
      done: 0,
      cancelled: 0,
      nextDueDate: "",
    };
    if (state.status === "planned") {
      bucket.planned += 1;
      if (state.dueDate && (!bucket.nextDueDate || state.dueDate < bucket.nextDueDate)) {
        bucket.nextDueDate = state.dueDate;
      }
    } else if (state.status === "done") {
      bucket.done += 1;
    } else if (state.status === "cancelled") {
      bucket.cancelled += 1;
    }
    buckets.set(key, bucket);
  }

  const rows: RegisterRow[] = [];
  for (const bucket of buckets.values()) {
    const activeTotal = bucket.planned + bucket.done;
    const completionRate =
      activeTotal > 0 ? Math.round((bucket.done / activeTotal) * 100) : bucket.done > 0 ? 100 : 0;
    const status = bucket.planned >= 5 ? "Heavy" : bucket.planned >= 1 ? "Active" : "Clear";
    rows.push({
      groupKey: bucket.assigneeAlias,
      values: {
        assigneeAlias: bucket.assigneeAlias,
        planned: bucket.planned,
        done: bucket.done,
        cancelled: bucket.cancelled,
        completionRate,
        status,
        nextDueDate: bucket.nextDueDate,
      },
    });
  }

  return rows.sort((a, b) =>
    String(a.values.assigneeAlias).localeCompare(String(b.values.assigneeAlias)),
  );
}

export const activityHandler = defineAppHandler(activityApp, {
  appId: "activity",
  applyEvent(event, ctx) {
    if (event.intentId === "activity.schedule") {
      const assigneeAlias = normalizeHandle(event.payload.assigneeAlias, "@team");
      const dueDate = String(event.payload.dueDate ?? event.effectiveDate);
      const data: Record<string, unknown> = {
        summary: String(event.payload.summary ?? "").trim(),
        activityType: String(event.payload.activityType ?? "todo"),
        priority: String(event.payload.priority ?? "normal"),
        dueDate,
        assigneeAlias,
        status: "planned",
      };
      if (event.payload.targetEntityId) {
        data.targetEntityId = String(event.payload.targetEntityId).trim();
      }
      if (event.payload.targetRecordId) {
        data.targetRecordId = String(event.payload.targetRecordId).trim();
      }
      if (event.payload.note !== undefined) {
        data.note = String(event.payload.note);
      }

      ctx.upsertEntity("activity.task", event.id, data, event);
      ctx.emitRegisterEntry("activity.workloadLedger", assigneeAlias, event, {
        kind: "scheduled",
        activityId: event.id,
        assigneeAlias,
        dueDate,
      });
    } else if (event.intentId === "activity.complete") {
      const activityId = String(event.payload.activityId ?? "").trim();
      const existing = ctx.entities["activity.task"]?.[activityId];
      if (!existing) return;
      const wasAlreadyDone = existing.data.status === "done";
      const assigneeAlias = normalizeHandle(existing.data.assigneeAlias, "@team");
      const outcome = event.payload.outcome !== undefined ? String(event.payload.outcome).trim() : "";

      ctx.upsertEntity(
        "activity.task",
        activityId,
        {
          status: "done",
          ...(wasAlreadyDone ? {} : { completedAt: event.createdAt, completedBy: event.actorAlias }),
          ...(outcome ? { outcome } : {}),
        },
        event,
      );
      if (wasAlreadyDone) return;
      ctx.emitRegisterEntry("activity.workloadLedger", assigneeAlias, event, {
        kind: "completed",
        activityId,
        assigneeAlias,
      });

      const nextType = String(event.payload.scheduleNextType ?? "none");
      const nextSummary = String(event.payload.nextSummary ?? "").trim();
      if (nextType !== "none" && nextSummary) {
        const nextId = `${event.id}-next`;
        const nextDueDate = String(event.payload.nextDueDate || event.effectiveDate);
        const nextData: Record<string, unknown> = {
          summary: nextSummary,
          activityType: nextType,
          priority: String(existing.data.priority ?? "normal"),
          dueDate: nextDueDate,
          assigneeAlias,
          status: "planned",
        };
        if (existing.data.targetEntityId) {
          nextData.targetEntityId = existing.data.targetEntityId;
        }
        if (existing.data.targetRecordId) {
          nextData.targetRecordId = existing.data.targetRecordId;
        }
        ctx.upsertEntity("activity.task", nextId, nextData, event);
        ctx.emitRegisterEntry("activity.workloadLedger", assigneeAlias, event, {
          kind: "scheduled",
          activityId: nextId,
          assigneeAlias,
          dueDate: nextDueDate,
        });
      }
    } else if (event.intentId === "activity.reschedule") {
      const activityId = String(event.payload.activityId ?? "").trim();
      const existing = ctx.entities["activity.task"]?.[activityId];
      if (!existing) return;
      const prevAssigneeAlias = normalizeHandle(existing.data.assigneeAlias, "@team");
      const nextAssigneeAlias = event.payload.assigneeAlias
        ? normalizeHandle(event.payload.assigneeAlias, prevAssigneeAlias)
        : prevAssigneeAlias;
      const dueDate = String(event.payload.dueDate ?? existing.data.dueDate ?? event.effectiveDate);

      const currentStatus = String(existing.data.status ?? "planned");
      const patch: Record<string, unknown> = {
        dueDate,
        assigneeAlias: nextAssigneeAlias,
        status: currentStatus === "done" || currentStatus === "cancelled" ? currentStatus : "planned",
      };
      if (event.payload.priority) {
        patch.priority = String(event.payload.priority);
      }
      if (event.payload.note !== undefined && String(event.payload.note).trim()) {
        patch.note = String(event.payload.note).trim();
      }

      ctx.upsertEntity("activity.task", activityId, patch, event);
      ctx.emitRegisterEntry("activity.workloadLedger", nextAssigneeAlias, event, {
        kind: "rescheduled",
        activityId,
        prevAssigneeAlias,
        assigneeAlias: nextAssigneeAlias,
        dueDate,
      });
    } else if (event.intentId === "activity.cancel") {
      const activityId = String(event.payload.activityId ?? "").trim();
      const existing = ctx.entities["activity.task"]?.[activityId];
      if (!existing) return;
      const assigneeAlias = normalizeHandle(existing.data.assigneeAlias, "@team");
      const reason = String(event.payload.reason ?? "").trim();

      ctx.upsertEntity(
        "activity.task",
        activityId,
        {
          status: "cancelled",
          ...(reason ? { outcome: reason } : {}),
        },
        event,
      );
      ctx.emitRegisterEntry("activity.workloadLedger", assigneeAlias, event, {
        kind: "cancelled",
        activityId,
        assigneeAlias,
      });
    }
  },
  reduceRegister(registerId, sortedEntries, entities) {
    if (registerId === "activity.workloadLedger") {
      return reduceWorkloadLedger(sortedEntries, entities);
    }
    return [];
  },
});

export const activityPackage = defineAppPackage({
  def: activityApp,
  handler: activityHandler,
  seedIntents: [
    {
      intentId: "activity.schedule",
      effectiveDate: "2026-01-14",
      payload: {
        __eventId: "act-northwind-call",
        summary: "Confirm Q1 delivery schedule with @northwind",
        activityType: "call",
        priority: "high",
        dueDate: "2026-01-18",
        assigneeAlias: "@ops-lead",
        targetEntityId: "core.contact",
        targetRecordId: "acct-northwind",
        note: "Check pallet drop window before dispatching next batch.",
      },
    },
    {
      intentId: "activity.schedule",
      effectiveDate: "2026-01-16",
      payload: {
        __eventId: "act-pacific-review",
        summary: "Review inbound lead times for @pacific",
        activityType: "review",
        priority: "high",
        dueDate: "2026-01-24",
        assigneeAlias: "@ops-lead",
        targetEntityId: "core.contact",
        targetRecordId: "acct-pacific",
        note: "Verify weekly restock cutoff and spare units.",
      },
    },
    {
      intentId: "activity.schedule",
      effectiveDate: "2026-01-19",
      payload: {
        __eventId: "act-weekly-standup",
        summary: "Weekly workspace sync & ledger check",
        activityType: "meeting",
        priority: "normal",
        dueDate: "2026-12-28",
        assigneeAlias: "@team",
        note: "Walk through open follow-ups and blockers together.",
      },
    },
    {
      intentId: "activity.schedule",
      effectiveDate: "2026-01-20",
      payload: {
        __eventId: "act-monthly-close",
        summary: "Close monthly operational checklist",
        activityType: "deadline",
        priority: "urgent",
        dueDate: "2026-12-31",
        assigneeAlias: "@finance",
        note: "Confirm every ledger balances and export a verified backup.",
      },
    },
    {
      intentId: "activity.schedule",
      effectiveDate: "2026-01-10",
      payload: {
        __eventId: "act-onboard-check",
        summary: "Send workspace quick-start link to @northwind",
        activityType: "email",
        priority: "normal",
        dueDate: "2026-01-12",
        assigneeAlias: "@ops-lead",
        targetEntityId: "core.contact",
        targetRecordId: "acct-northwind",
      },
    },
    {
      intentId: "activity.complete",
      effectiveDate: "2026-01-12",
      payload: {
        activityId: "act-onboard-check",
        outcome: "Shared read link and confirmed @northwind alias received access.",
        scheduleNextType: "none",
      },
    },
  ],
});

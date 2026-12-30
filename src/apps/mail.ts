/**
 * Layer 5 App: Contextual Item Email & Transport Relay (`mail`)
 * 100% pure, runtime-agnostic Sovereign Cell app — zero Cloudflare, HTTP, SQL, or DOM dependencies.
 * Emails are anchored directly to Space records (`targetEntityId` + `targetRecordId` + `roomKey`)
 * so outbound emails and inbound replies appear seamlessly inside each item's embedded chat pane.
 * Transport secrets NEVER enter the Fact Log; providers store only non-secret `secretRef` pointers.
 * Strictly honors the Core Boundary Invariant (opaque IDs and `@alias` / `#handle` primitives only).
 */

import { defineAppHandler, type ProjectionContext } from "../kernel/engine";
import { normalizeHandle } from "../kernel/identity";
import {
  defineApp,
  defineEntity,
  defineIntent,
  defineRegister,
  type EntityRecord,
  type RegisterEntry,
  type RegisterRow,
} from "../kernel/ir";
import { defineAppPackage, type SeedIntentSpec } from "../kernel/registry";

export const MAIL_PROVIDER_KINDS = ["sandbox", "smtp-relay", "jmap", "webhook", "http-api"] as const;
export const MAIL_PROVIDER_STATUSES = ["active", "fallback", "paused"] as const;
export const MAIL_DIRECTIONS = ["outbound", "inbound"] as const;
export const MAIL_DISPATCH_STATUSES = [
  "queued",
  "sent",
  "delivered",
  "bounced",
  "failed",
  "received",
] as const;

function normalizeMailTag(raw: unknown, fallback = "#mail"): string {
  return normalizeHandle(raw, "#") || fallback;
}

function normalizeActorHandle(raw: unknown, fallback = "@peer"): string {
  return normalizeHandle(raw, "@") || fallback;
}

function resolveProviderId(ctx: ProjectionContext, raw: unknown): string {
  const val = String(raw ?? "").trim();
  const providers = ctx.entities["mail.provider"] ?? {};
  if (val && providers[val]) return val;
  if (val) {
    const canon = normalizeMailTag(val, "");
    for (const rec of Object.values(providers)) {
      if (canon && normalizeMailTag(rec.data?.alias, "") === canon) return rec.id;
    }
  }
  const active = Object.values(providers)
    .filter((p) => p.data?.archived !== true && p.data?.status === "active")
    .sort((a, b) => Number(a.data?.priority ?? 50) - Number(b.data?.priority ?? 50));
  if (active.length > 0) return active[0].id;
  return val || "#sandbox";
}

export const mailApp = defineApp({
  id: "mail",
  version: "0.2.0",
  label: "Contextual Mail & Relay",
  description:
    "Runtime-agnostic email transport config, reusable templates, inbound routing rules, and item-anchored dispatches embedded directly inside record chat panes alongside activities.",
  category: "collab",
  dependencies: ["core"],
  uiModuleUrl: "/apps/mail-ui.js",
  scope: {
    entities: ["mail.*"],
    registers: ["mail.*"],
    intents: ["mail.*"],
    optionalBridges: ["core", "chat", "activity"],
  },
  entities: [
    defineEntity({
      id: "mail.provider",
      label: "Mail Transport",
      pluralLabel: "Mail Transports",
      description:
        "Hosted API, private SMTP relay, JMAP, webhook, or sandbox mail transport (non-secret config only; credentials stay in env/relay secrets).",
      titleField: "alias",
      traits: ["core.aliased", "core.timestamped"],
      viewMode: "cards",
      createIntentId: "mail.registerProvider",
      fields: [
        {
          name: "providerKind",
          label: "Transport Kind",
          type: "enum",
          required: true,
          options: [...MAIL_PROVIDER_KINDS],
          defaultValue: "sandbox",
        },
        {
          name: "fromAddress",
          label: "From Address",
          type: "email",
          required: true,
          placeholder: "ops@yourdomain.example",
        },
        {
          name: "replyToPattern",
          label: "Reply-To Pattern",
          type: "string",
          placeholder: "reply+{recordRef}@yourdomain.example",
        },
        {
          name: "endpointUrl",
          label: "Relay / API Endpoint URL",
          type: "string",
          placeholder: "https://mail.yourdomain.example/relay",
        },
        {
          name: "secretRef",
          label: "Secret Key Reference",
          type: "string",
          placeholder: "MAIL_RELAY_SECRET (env key only — never paste secrets)",
        },
        {
          name: "priority",
          label: "Priority",
          type: "integer",
          min: 1,
          max: 100,
          defaultValue: 10,
        },
        {
          name: "status",
          label: "Status",
          type: "enum",
          required: true,
          options: [...MAIL_PROVIDER_STATUSES],
          defaultValue: "active",
        },
      ],
      listColumns: [
        { field: "alias", label: "Transport", format: "text" },
        { field: "providerKind", label: "Kind", format: "badge" },
        { field: "fromAddress", label: "From", format: "text" },
        { field: "priority", label: "Priority", format: "number" },
        { field: "status", label: "Status", format: "badge" },
      ],
    }),
    defineEntity({
      id: "mail.dispatch",
      label: "Item Email",
      pluralLabel: "Item Emails",
      description:
        "Outbound or inbound email anchored to a specific item's embedded chat stream.",
      titleField: "subject",
      traits: ["core.aliased", "core.timestamped"],
      viewMode: "table",
      navHidden: true,
      fields: [
        {
          name: "direction",
          label: "Direction",
          type: "enum",
          required: true,
          options: [...MAIL_DIRECTIONS],
          defaultValue: "outbound",
        },
        {
          name: "targetEntityId",
          label: "Target Entity",
          type: "string",
          required: true,
        },
        {
          name: "targetRecordId",
          label: "Target Record",
          type: "string",
          required: true,
        },
        {
          name: "roomKey",
          label: "Item Room Key",
          type: "string",
          required: true,
        },
        {
          name: "toAddress",
          label: "To Address",
          type: "email",
          required: true,
        },
        {
          name: "fromAddress",
          label: "From Address",
          type: "email",
        },
        {
          name: "subject",
          label: "Subject",
          type: "string",
          required: true,
        },
        {
          name: "body",
          label: "Message Body",
          type: "text",
          required: true,
        },
        {
          name: "providerRef",
          label: "Transport",
          type: "string",
        },
        {
          name: "status",
          label: "Delivery Status",
          type: "enum",
          required: true,
          options: [...MAIL_DISPATCH_STATUSES],
          defaultValue: "queued",
        },
        {
          name: "threadMessageId",
          label: "Message ID",
          type: "string",
        },
        {
          name: "inReplyTo",
          label: "In-Reply-To",
          type: "string",
        },
        {
          name: "errorNote",
          label: "Delivery Note",
          type: "string",
        },
        {
          name: "authorAlias",
          label: "Author Handle",
          type: "string",
        },
      ],
      listColumns: [
        { field: "direction", label: "Dir", format: "badge" },
        { field: "toAddress", label: "To", format: "text" },
        { field: "subject", label: "Subject", format: "text" },
        { field: "status", label: "Status", format: "badge" },
        { field: "roomKey", label: "Item", format: "text" },
      ],
    }),
    defineEntity({
      id: "mail.template",
      label: "Mail Template",
      pluralLabel: "Mail Templates",
      description: "Reusable subject and body templates for item-anchored dispatches.",
      titleField: "alias",
      traits: ["core.aliased", "core.timestamped"],
      viewMode: "cards",
      createIntentId: "mail.saveTemplate",
      fields: [
        { name: "subjectTemplate", label: "Subject Template", type: "string", required: true, placeholder: "Update on {alias}" },
        { name: "bodyTemplate", label: "Body Template", type: "text", required: true, placeholder: "Hello, here is the latest update..." },
        { name: "defaultCategory", label: "Category", type: "string", placeholder: "ops" },
      ],
      listColumns: [
        { field: "alias", label: "Template", format: "text" },
        { field: "subjectTemplate", label: "Subject", format: "text" },
        { field: "defaultCategory", label: "Category", format: "badge" },
      ],
    }),
    defineEntity({
      id: "mail.inboundRule",
      label: "Inbound Mail Route",
      pluralLabel: "Inbound Mail Routes",
      description: "Address-pattern routing rule that maps incoming emails onto a target entity type or record room.",
      titleField: "alias",
      traits: ["core.aliased", "core.timestamped"],
      viewMode: "table",
      createIntentId: "mail.saveInboundRule",
      fields: [
        { name: "matchPattern", label: "Address Pattern", type: "string", required: true, placeholder: "reply+*@yourdomain.example" },
        { name: "targetEntityId", label: "Target Entity", type: "string", required: true, placeholder: "core.contact" },
        { name: "defaultTag", label: "Tag", type: "string", placeholder: "inbound" },
        { name: "active", label: "Active", type: "boolean", defaultValue: true },
      ],
      listColumns: [
        { field: "alias", label: "Rule", format: "text" },
        { field: "matchPattern", label: "Pattern", format: "text" },
        { field: "targetEntityId", label: "Target Entity", format: "badge" },
        { field: "active", label: "Active", format: "badge" },
      ],
    }),
  ],
  intents: [
    defineIntent({
      id: "mail.registerProvider",
      label: "Configure Mail Transport",
      description:
        "Register or update a hosted API, private SMTP relay, JMAP, webhook, or sandbox mail transport (non-secret metadata only).",
      category: "entity",
      feedVisibility: "milestone",
      targetEntityId: "mail.provider",
      summaryTemplate: "Configured mail transport {alias} ({providerKind})",
      fields: [
        { name: "providerId", label: "Existing Transport ID", type: "string" },
        { name: "alias", label: "Transport Handle", type: "string", required: true, placeholder: "#primary-smtp" },
        {
          name: "providerKind",
          label: "Transport Kind",
          type: "enum",
          required: true,
          options: [...MAIL_PROVIDER_KINDS],
          defaultValue: "sandbox",
        },
        { name: "fromAddress", label: "From Address", type: "email", required: true, placeholder: "ops@yourdomain.example" },
        { name: "replyToPattern", label: "Reply-To Pattern", type: "string", placeholder: "reply+{recordRef}@yourdomain.example" },
        { name: "endpointUrl", label: "Relay / API Endpoint URL", type: "string", placeholder: "https://mail.yourdomain.example/relay" },
        { name: "secretRef", label: "Secret Key Reference", type: "string", placeholder: "MAIL_RELAY_SECRET" },
        { name: "priority", label: "Priority", type: "integer", min: 1, max: 100, defaultValue: 10 },
        {
          name: "status",
          label: "Status",
          type: "enum",
          required: true,
          options: [...MAIL_PROVIDER_STATUSES],
          defaultValue: "active",
        },
      ],
    }),
    defineIntent({
      id: "mail.archiveProvider",
      label: "Archive Mail Transport",
      description: "Archive or pause a mail transport without deleting historical delivery audit records.",
      category: "entity",
      feedVisibility: "quiet",
      targetEntityId: "mail.provider",
      summaryTemplate: "Archived mail transport {providerId}",
      fields: [
        { name: "providerId", label: "Transport ID", type: "ref", refEntity: "mail.provider", required: true },
        { name: "reason", label: "Reason", type: "string" },
      ],
    }),
    defineIntent({
      id: "mail.saveTemplate",
      label: "Save Mail Template",
      description: "Create or update a reusable email template for item-anchored dispatches.",
      category: "entity",
      feedVisibility: "quiet",
      targetEntityId: "mail.template",
      summaryTemplate: "Saved mail template {alias}",
      fields: [
        { name: "templateId", label: "Template ID", type: "string" },
        { name: "alias", label: "Template Handle", type: "string", required: true, placeholder: "#status-update" },
        { name: "subjectTemplate", label: "Subject Template", type: "string", required: true },
        { name: "bodyTemplate", label: "Body Template", type: "text", required: true },
        { name: "defaultCategory", label: "Category", type: "string" },
      ],
    }),
    defineIntent({
      id: "mail.saveInboundRule",
      label: "Save Inbound Route",
      description: "Create or update an inbound address-pattern route linking replies to target entities.",
      category: "entity",
      feedVisibility: "quiet",
      targetEntityId: "mail.inboundRule",
      summaryTemplate: "Saved inbound mail route {alias} ({matchPattern})",
      fields: [
        { name: "ruleId", label: "Rule ID", type: "string" },
        { name: "alias", label: "Rule Handle", type: "string", required: true, placeholder: "#support-route" },
        { name: "matchPattern", label: "Address Pattern", type: "string", required: true },
        { name: "targetEntityId", label: "Target Entity", type: "string", required: true },
        { name: "defaultTag", label: "Tag", type: "string" },
        { name: "active", label: "Active", type: "boolean", defaultValue: true },
      ],
    }),
    defineIntent({
      id: "mail.queueMessage",
      label: "Queue Item Email",
      description:
        "Queue an outbound email anchored to a specific item's embedded chat pane for delivery by any attached relay or runtime.",
      category: "register",
      feedVisibility: "card",
      targetEntityId: "mail.dispatch",
      supportsEffectiveDate: true,
      summaryTemplate: "Queued email to {toAddress} on {roomKey}",
      fields: [
        { name: "targetEntityId", label: "Target Entity", type: "string", required: true },
        { name: "targetRecordId", label: "Target Record", type: "string", required: true },
        { name: "roomKey", label: "Item Room Key", type: "string" },
        { name: "toAddress", label: "To Address", type: "email", required: true, placeholder: "recipient@example.org" },
        { name: "subject", label: "Subject", type: "string", required: true, placeholder: "Update on item" },
        { name: "body", label: "Message", type: "text", required: true, placeholder: "Write email message..." },
        { name: "providerRef", label: "Transport", type: "string" },
        { name: "fromAddress", label: "From Address", type: "email" },
        { name: "inReplyTo", label: "In-Reply-To", type: "string" },
        { name: "effectiveDate", label: "Effective Date", type: "date" },
      ],
    }),
    defineIntent({
      id: "mail.recordDelivery",
      label: "Record Mail Delivery",
      description:
        "Record delivery confirmation, bounce, or failure reported by an external mail relay or transport driver.",
      category: "register",
      feedVisibility: "quiet",
      targetEntityId: "mail.dispatch",
      supportsEffectiveDate: true,
      summaryTemplate: "Mail dispatch {dispatchId} marked {status}",
      fields: [
        { name: "dispatchId", label: "Dispatch ID", type: "ref", refEntity: "mail.dispatch", required: true },
        {
          name: "status",
          label: "Delivery Status",
          type: "enum",
          required: true,
          options: ["sent", "delivered", "bounced", "failed"],
        },
        { name: "threadMessageId", label: "Message ID", type: "string" },
        { name: "errorNote", label: "Delivery Note", type: "string" },
        { name: "effectiveDate", label: "Effective Date", type: "date" },
      ],
    }),
    defineIntent({
      id: "mail.receiveInbound",
      label: "Receive Inbound Item Reply",
      description:
        "Attach an incoming email reply directly onto its target item's embedded chat pane.",
      category: "register",
      feedVisibility: "milestone",
      targetEntityId: "mail.dispatch",
      supportsEffectiveDate: true,
      summaryTemplate: "Received email reply from {fromAddress} on {roomKey}",
      fields: [
        { name: "targetEntityId", label: "Target Entity", type: "string", required: true },
        { name: "targetRecordId", label: "Target Record", type: "string", required: true },
        { name: "roomKey", label: "Item Room Key", type: "string" },
        { name: "fromAddress", label: "From Address", type: "email", required: true },
        { name: "toAddress", label: "To Address", type: "email", required: true },
        { name: "subject", label: "Subject", type: "string", required: true },
        { name: "body", label: "Message", type: "text", required: true },
        { name: "providerRef", label: "Transport", type: "string" },
        { name: "threadMessageId", label: "Message ID", type: "string" },
        { name: "inReplyTo", label: "In-Reply-To", type: "string" },
        { name: "effectiveDate", label: "Effective Date", type: "date" },
      ],
    }),
  ],
  registers: [
    defineRegister({
      id: "mail.deliveryLedger",
      label: "Mail Delivery Ledger",
      description:
        "Deterministic chronological mail delivery fold per transport: queued, sent, delivered, failed/bounced, and inbound replies.",
      columns: [
        { key: "providerAlias", label: "Transport", format: "text" },
        { key: "queuedCount", label: "Queued", format: "number" },
        { key: "sentCount", label: "Sent", format: "number" },
        { key: "deliveredCount", label: "Delivered", format: "number" },
        { key: "failedCount", label: "Failed / Bounced", format: "number" },
        { key: "inboundCount", label: "Inbound", format: "number" },
        { key: "lastDate", label: "Last Activity", format: "date" },
      ],
    }),
  ],
});

export function reduceMailDeliveryLedger(
  sortedEntries: RegisterEntry[],
  entities: Record<string, Record<string, EntityRecord>>,
): RegisterRow[] {
  const providers = entities["mail.provider"] ?? {};
  const buckets = new Map<
    string,
    {
      providerAlias: string;
      statusByDispatch: Map<string, string>;
      inboundIds: Set<string>;
      lastDate: string;
    }
  >();

  const ensureBucket = (groupKey: string) => {
    let b = buckets.get(groupKey);
    if (!b) {
      const prov = providers[groupKey];
      b = {
        providerAlias: String(prov?.data?.alias ?? groupKey),
        statusByDispatch: new Map(),
        inboundIds: new Set(),
        lastDate: "",
      };
      buckets.set(groupKey, b);
    }
    return b;
  };

  for (const entry of sortedEntries) {
    const b = ensureBucket(entry.groupKey);
    const dispatchId = String(entry.data.dispatchId ?? entry.eventId);
    const status = String(entry.data.status ?? "queued");
    const direction = String(entry.data.direction ?? "outbound");
    if (direction === "inbound") {
      b.inboundIds.add(dispatchId);
    } else {
      b.statusByDispatch.set(dispatchId, status);
    }
    if (entry.effectiveDate > b.lastDate) b.lastDate = entry.effectiveDate;
  }

  return Array.from(buckets.entries())
    .map(([groupKey, b]) => {
      let queuedCount = 0;
      let sentCount = 0;
      let deliveredCount = 0;
      let failedCount = 0;
      for (const st of b.statusByDispatch.values()) {
        if (st === "queued") queuedCount += 1;
        else if (st === "sent") sentCount += 1;
        else if (st === "delivered") deliveredCount += 1;
        else if (st === "failed" || st === "bounced") failedCount += 1;
      }
      return {
        groupKey,
        values: {
          providerAlias: b.providerAlias,
          queuedCount,
          sentCount,
          deliveredCount,
          failedCount,
          inboundCount: b.inboundIds.size,
          lastDate: b.lastDate,
        },
      };
    })
    .sort((a, b) => String(a.values.providerAlias).localeCompare(String(b.values.providerAlias)));
}

export const mailHandler = defineAppHandler(mailApp, {
  appId: "mail",
  applyEvent(event, ctx) {
    if (event.intentId === "mail.registerProvider") {
      const explicitId = String(event.payload.providerId ?? "").trim();
      const alias = normalizeMailTag(event.payload.alias, "#mail-transport");
      const existingByAlias = Object.values(ctx.entities["mail.provider"] ?? {}).find(
        (p) => normalizeMailTag(p.data?.alias, "") === alias,
      );
      const targetId =
        (explicitId && ctx.entities["mail.provider"]?.[explicitId] ? explicitId : "") ||
        existingByAlias?.id ||
        event.id;
      const { providerId: _ignore, ...rest } = event.payload;
      ctx.upsertEntity(
        "mail.provider",
        targetId,
        {
          ...rest,
          alias,
          providerKind: String(event.payload.providerKind ?? "sandbox"),
          status: String(event.payload.status ?? "active"),
          priority: Number(event.payload.priority ?? 10),
        },
        event,
      );
    } else if (event.intentId === "mail.queueMessage") {
      const targetEntityId = String(event.payload.targetEntityId ?? "").trim();
      const targetRecordId = String(event.payload.targetRecordId ?? "").trim();
      const roomKey =
        String(event.payload.roomKey ?? "").trim() || `record:${targetEntityId}:${targetRecordId}`;
      const providerRef = resolveProviderId(ctx, event.payload.providerRef);
      const prov = ctx.entities["mail.provider"]?.[providerRef];
      const fromAddress =
        String(event.payload.fromAddress ?? "").trim() ||
        String(prov?.data?.fromAddress ?? "noreply@sandbox.local");
      const alias = normalizeMailTag(`#mail-${event.id.slice(0, 8)}`, "#mail-msg");
      ctx.upsertEntity(
        "mail.dispatch",
        event.id,
        {
          alias,
          direction: "outbound",
          targetEntityId,
          targetRecordId,
          roomKey,
          toAddress: String(event.payload.toAddress ?? "").trim(),
          fromAddress,
          subject: String(event.payload.subject ?? "").trim(),
          body: String(event.payload.body ?? "").trim(),
          providerRef,
          status: "queued",
          ...(event.payload.inReplyTo ? { inReplyTo: String(event.payload.inReplyTo).trim() } : {}),
          authorAlias: normalizeActorHandle(event.actorAlias, "@peer"),
        },
        event,
      );
      ctx.emitRegisterEntry("mail.deliveryLedger", providerRef, event, {
        dispatchId: event.id,
        direction: "outbound",
        status: "queued",
      });
    } else if (event.intentId === "mail.recordDelivery") {
      const dispatchId = String(event.payload.dispatchId ?? "").trim();
      const existing = ctx.entities["mail.dispatch"]?.[dispatchId];
      if (!dispatchId || !existing) return;
      const nextStatus = String(event.payload.status ?? "sent");
      const providerRef = String(existing.data?.providerRef ?? "#sandbox");
      ctx.upsertEntity(
        "mail.dispatch",
        dispatchId,
        {
          status: nextStatus,
          ...(event.payload.threadMessageId
            ? { threadMessageId: String(event.payload.threadMessageId).trim() }
            : {}),
          ...(event.payload.errorNote ? { errorNote: String(event.payload.errorNote).trim() } : {}),
        },
        event,
      );
      ctx.emitRegisterEntry("mail.deliveryLedger", providerRef, event, {
        dispatchId,
        direction: "outbound",
        status: nextStatus,
      });
    } else if (event.intentId === "mail.receiveInbound") {
      const targetEntityId = String(event.payload.targetEntityId ?? "").trim();
      const targetRecordId = String(event.payload.targetRecordId ?? "").trim();
      const roomKey =
        String(event.payload.roomKey ?? "").trim() || `record:${targetEntityId}:${targetRecordId}`;
      const providerRef = resolveProviderId(ctx, event.payload.providerRef);
      const fromAddress = String(event.payload.fromAddress ?? "").trim();
      const alias = normalizeMailTag(`#reply-${event.id.slice(0, 8)}`, "#mail-reply");
      ctx.upsertEntity(
        "mail.dispatch",
        event.id,
        {
          alias,
          direction: "inbound",
          targetEntityId,
          targetRecordId,
          roomKey,
          fromAddress,
          toAddress: String(event.payload.toAddress ?? "").trim(),
          subject: String(event.payload.subject ?? "").trim(),
          body: String(event.payload.body ?? "").trim(),
          providerRef,
          status: "received",
          ...(event.payload.threadMessageId
            ? { threadMessageId: String(event.payload.threadMessageId).trim() }
            : {}),
          ...(event.payload.inReplyTo ? { inReplyTo: String(event.payload.inReplyTo).trim() } : {}),
          authorAlias: normalizeActorHandle(fromAddress.split("@")[0], "@external"),
        },
        event,
      );
      ctx.emitRegisterEntry("mail.deliveryLedger", providerRef, event, {
        dispatchId: event.id,
        direction: "inbound",
        status: "received",
      });
    } else if (event.intentId === "mail.archiveProvider") {
      const providerId = String(event.payload.providerId ?? "").trim();
      if (!providerId || !ctx.entities["mail.provider"]?.[providerId]) return;
      ctx.upsertEntity(
        "mail.provider",
        providerId,
        {
          archived: true,
          status: "paused",
          ...(event.payload.reason ? { archiveReason: String(event.payload.reason).trim() } : {}),
        },
        event,
      );
    } else if (event.intentId === "mail.saveTemplate") {
      const explicitId = String(event.payload.templateId ?? "").trim();
      const alias = normalizeMailTag(event.payload.alias, "#mail-template");
      const existingByAlias = Object.values(ctx.entities["mail.template"] ?? {}).find(
        (t) => normalizeMailTag(t.data?.alias, "") === alias,
      );
      const targetId =
        (explicitId && ctx.entities["mail.template"]?.[explicitId] ? explicitId : "") ||
        existingByAlias?.id ||
        event.id;
      ctx.upsertEntity(
        "mail.template",
        targetId,
        {
          alias,
          subjectTemplate: String(event.payload.subjectTemplate ?? "").trim(),
          bodyTemplate: String(event.payload.bodyTemplate ?? "").trim(),
          ...(event.payload.defaultCategory
            ? { defaultCategory: String(event.payload.defaultCategory).trim() }
            : {}),
        },
        event,
      );
    } else if (event.intentId === "mail.saveInboundRule") {
      const explicitId = String(event.payload.ruleId ?? "").trim();
      const alias = normalizeMailTag(event.payload.alias, "#inbound-route");
      const existingByAlias = Object.values(ctx.entities["mail.inboundRule"] ?? {}).find(
        (r) => normalizeMailTag(r.data?.alias, "") === alias,
      );
      const targetId =
        (explicitId && ctx.entities["mail.inboundRule"]?.[explicitId] ? explicitId : "") ||
        existingByAlias?.id ||
        event.id;
      ctx.upsertEntity(
        "mail.inboundRule",
        targetId,
        {
          alias,
          matchPattern: String(event.payload.matchPattern ?? "").trim(),
          targetEntityId: String(event.payload.targetEntityId ?? "").trim(),
          ...(event.payload.defaultTag ? { defaultTag: String(event.payload.defaultTag).trim() } : {}),
          active: event.payload.active !== false,
        },
        event,
      );
    }
  },
  reduceRegister(registerId, sortedEntries, entities) {
    if (registerId === "mail.deliveryLedger") {
      return reduceMailDeliveryLedger(sortedEntries, entities);
    }
    return [];
  },
});

export const MAIL_SEED_INTENTS: SeedIntentSpec[] = [
  {
    intentId: "mail.registerProvider",
    effectiveDate: "2026-03-01",
    payload: {
      __eventId: "mail-prov-sandbox",
      alias: "#sandbox",
      providerKind: "sandbox",
      fromAddress: "noreply@sandbox.local",
      replyToPattern: "reply+{recordRef}@sandbox.local",
      priority: 10,
      status: "active",
    },
  },
];

export const mailPackage = defineAppPackage({
  def: mailApp,
  handler: mailHandler,
  seedIntents: MAIL_SEED_INTENTS,
});

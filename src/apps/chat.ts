/**
 * App: Core Chat
 * Provides real-time workspace channels, contextual view/entity/record/form threads,
 * wildcard `chat.discussable` trait attachment, and the deterministic `chat.activityLedger`.
 */

import { defineAppHandler } from "../kernel/engine";
import { normalizeHandle } from "../kernel/identity";
import {
  defineApp,
  defineEntity,
  defineIntent,
  defineRegister,
  defineTrait,
  type RegisterEntry,
  type RegisterRow,
} from "../kernel/ir";
import { defineAppPackage } from "../kernel/registry";

const CHAT_SCOPES = ["workspace", "entity", "view", "record", "form"];
const CHAT_KINDS = ["message", "decision", "question", "handoff"];

function normalizeChannelAlias(raw: unknown): string {
  const cleaned = String(raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9#_-]/g, "")
    .slice(0, 48);
  if (!cleaned) return "#general";
  return cleaned.startsWith("#") ? cleaned : `#${cleaned}`;
}

export const chatApp = defineApp({
  id: "chat",
  version: "0.2.0",
  label: "Core Chat",
  description: "Real-time workspace channels, record threads, and an inbuilt live chat pane across every form and view.",
  category: "core",
  scope: {
    claimedShells: ["messenger"],
    polymorphicTraits: ["chat.discussable"],
    optionalBridges: ["activity","collab","friends"],
  },
  dependencies: ["core"],
  uiModuleUrl: "/apps/chat-ui.js",
  traits: [
    defineTrait({
      id: "chat.discussable",
      label: "Chat Enabled",
      description: "Attaches a live contextual chat thread to any entity or record.",
      fields: [],
    }),
  ],
  traitExtensions: [
    {
      targetEntityId: "*",
      traitId: "chat.discussable",
      excludeEntityIds: ["chat.message"],
    },
  ],
  entities: [
    defineEntity({
      id: "chat.channel",
      label: "Channel",
      pluralLabel: "Chat",
      description: "Shared workspace channels and contextual discussion rooms across every view and record.",
      titleField: "alias",
      viewMode: "chat",
      traits: ["core.aliased", "core.timestamped"],
      createIntentId: "chat.createChannel",
      actionIntentIds: ["chat.sendMessage"],
      archive: { archiveIntentId: "chat.archiveChannel", restoreIntentId: "chat.restoreChannel", refField: "channelId" },
      fields: [
        {
          name: "topic",
          label: "Topic",
          type: "string",
          placeholder: "What this channel coordinates",
        },
        {
          name: "scopeKind",
          label: "Scope",
          type: "enum",
          required: true,
          options: CHAT_SCOPES,
          defaultValue: "workspace",
        },
        {
          name: "scopeKey",
          label: "Scope Key",
          type: "string",
          placeholder: "#general",
        },
        {
          name: "archived",
          label: "Archived",
          type: "boolean",
          defaultValue: false,
        },
      ],
      listColumns: [
        { field: "alias", label: "Channel", format: "text" },
        { field: "scopeKind", label: "Scope", format: "badge" },
        { field: "topic", label: "Topic", format: "text" },
        { field: "messageCount", label: "Messages", format: "number" },
      ],
    }),
    defineEntity({
      id: "chat.message",
      label: "Message",
      pluralLabel: "Chat Messages",
      description: "Immutable chat messages linked to workspace channels, views, entities, records, and forms.",
      titleField: "body",
      navHidden: true,
      traits: ["core.timestamped"],
      createIntentId: "chat.sendMessage",
      fields: [
        {
          name: "roomKey",
          label: "Room Key",
          type: "string",
          required: true,
          defaultValue: "#general",
        },
        {
          name: "roomLabel",
          label: "Room",
          type: "string",
        },
        {
          name: "scopeKind",
          label: "Scope",
          type: "enum",
          required: true,
          options: CHAT_SCOPES,
          defaultValue: "workspace",
        },
        {
          name: "targetEntityId",
          label: "Target Entity",
          type: "string",
        },
        {
          name: "targetRecordId",
          label: "Target Record",
          type: "string",
        },
        {
          name: "intentContext",
          label: "Form Context",
          type: "string",
        },
        {
          name: "body",
          label: "Message",
          type: "text",
          required: true,
          placeholder: "Write a message…",
        },
        {
          name: "kind",
          label: "Kind",
          type: "enum",
          options: CHAT_KINDS,
          defaultValue: "message",
        },
        {
          name: "pinned",
          label: "Pinned",
          type: "boolean",
          defaultValue: false,
        },
        {
          name: "retracted",
          label: "Retracted",
          type: "boolean",
          defaultValue: false,
        },
      ],
      listColumns: [
        { field: "roomLabel", label: "Room", format: "badge" },
        { field: "body", label: "Message", format: "text" },
        { field: "kind", label: "Kind", format: "badge" },
        { field: "scopeKind", label: "Scope", format: "badge" },
      ],
    }),
  ],
  intents: [
    defineIntent({
      id: "chat.createChannel",
      label: "New Channel",
      description: "Create a shared workspace channel for ongoing coordination.",
      category: "collab",
      feedVisibility: "milestone",
      targetEntityId: "chat.channel",
      summaryTemplate: "Created chat channel {alias}",
      fields: [
        {
          name: "alias",
          label: "Channel",
          type: "string",
          required: true,
          placeholder: "#ops",
          hint: "Short channel handle like #ops or #dispatch",
        },
        {
          name: "topic",
          label: "Topic",
          type: "string",
          placeholder: "Daily operations & handoffs",
        },
        {
          name: "scopeKind",
          label: "Scope",
          type: "enum",
          options: CHAT_SCOPES,
          defaultValue: "workspace",
        },
        {
          name: "scopeKey",
          label: "Scope Key",
          type: "string",
          placeholder: "Optional room key override",
        },
      ],
    }),
    defineIntent({
      id: "chat.sendMessage",
      label: "Send Message",
      description: "Post a message into any workspace channel, view room, entity room, record thread, or form pane.",
      category: "collab",
      feedVisibility: "quiet",
      targetEntityId: "chat.message",
      supportsEffectiveDate: true,
      summaryTemplate: "Posted in {roomLabel}",
      fields: [
        {
          name: "roomKey",
          label: "Room Key",
          type: "string",
          required: true,
          defaultValue: "#general",
        },
        {
          name: "roomLabel",
          label: "Room Label",
          type: "string",
        },
        {
          name: "scopeKind",
          label: "Scope",
          type: "enum",
          required: true,
          options: CHAT_SCOPES,
          defaultValue: "workspace",
        },
        {
          name: "targetEntityId",
          label: "Target Entity",
          type: "string",
        },
        {
          name: "targetRecordId",
          label: "Target Record",
          type: "string",
        },
        {
          name: "intentContext",
          label: "Form Context",
          type: "string",
        },
        {
          name: "body",
          label: "Message",
          type: "text",
          required: true,
          placeholder: "Share an update, decision, or question…",
        },
        {
          name: "kind",
          label: "Kind",
          type: "enum",
          options: CHAT_KINDS,
          defaultValue: "message",
        },
      ],
    }),
    defineIntent({
      id: "chat.togglePin",
      label: "Pin or Unpin Message",
      description: "Highlight an important message or decision at the top of its room.",
      category: "collab",
      feedVisibility: "quiet",
      targetEntityId: "chat.message",
      summaryTemplate: "Updated pin on chat message {messageId}",
      fields: [
        {
          name: "messageId",
          label: "Message",
          type: "ref",
          refEntity: "chat.message",
          required: true,
        },
        {
          name: "pinned",
          label: "Pinned",
          type: "boolean",
          required: true,
        },
      ],
    }),
    defineIntent({
      id: "chat.archiveChannel",
      label: "Archive Channel",
      description: "Hide a channel from views. Append-only: its messages stay in the fact log and it can be restored.",
      category: "collab",
      targetEntityId: "chat.channel",
      summaryTemplate: "Archived channel {channelId}",
      fields: [
        { name: "channelId", label: "Channel", type: "ref", refEntity: "chat.channel", required: true },
        { name: "reason", label: "Reason", type: "string", placeholder: "Sample data, no longer used…" },
      ],
    }),
    defineIntent({
      id: "chat.restoreChannel",
      label: "Restore Channel",
      description: "Bring an archived channel back into views.",
      category: "collab",
      targetEntityId: "chat.channel",
      summaryTemplate: "Restored channel {channelId}",
      fields: [{ name: "channelId", label: "Channel", type: "ref", refEntity: "chat.channel", required: true }],
    }),
    defineIntent({
      id: "chat.retractMessage",
      label: "Retract Message",
      description:
        "Author-only. Removes a message from the projection and room counts; the original stays in the hash-chained fact log.",
      category: "collab",
      targetEntityId: "chat.message",
      summaryTemplate: "Retracted chat message {messageId}",
      fields: [
        { name: "messageId", label: "Message", type: "ref", refEntity: "chat.message", required: true },
        { name: "reason", label: "Reason", type: "string" },
      ],
    }),
  ],
  registers: [
    defineRegister({
      id: "chat.activityLedger",
      label: "Chat Pulse",
      description: "Deterministic message, decision, and question totals per chat room.",
      columns: [
        { key: "roomLabel", label: "Room", format: "text" },
        { key: "scopeKind", label: "Scope", format: "badge" },
        { key: "messages", label: "Messages", format: "number" },
        { key: "decisions", label: "Decisions", format: "number" },
        { key: "questions", label: "Questions", format: "number" },
        { key: "lastAuthor", label: "Last Author", format: "text" },
        { key: "lastDate", label: "Last Active", format: "date" },
      ],
    }),
  ],
  uiSurfaces: [
    { id: "chat.slot.full", kind: "entity-slot", label: "Chat", slot: "chat" },
    { id: "chat.dock", kind: "workspace-dock", label: "Chat", componentTag: "sc-chat-pane", excludeViews: ["entity:chat.channel"] },
    { id: "chat.form.pane", kind: "form-pane", label: "Form Chat", componentTag: "sc-chat-pane" },
    { id: "chat.row.btn", kind: "trait-row-widget", label: "Record Chat", whenTrait: "chat.discussable" },
    { id: "chat.block", kind: "block", label: "Live Chat Block", componentTag: "sc-chat-pane" },
  ],
});

export function reduceChatPulseLedger(sortedEntries: RegisterEntry[]): RegisterRow[] {
  const buckets = new Map<
    string,
    {
      roomKey: string;
      roomLabel: string;
      scopeKind: string;
      messages: number;
      decisions: number;
      questions: number;
      lastAuthor: string;
      lastDate: string;
    }
  >();

  for (const entry of sortedEntries) {
    const roomKey = String(entry.data.roomKey ?? entry.groupKey ?? "#general");
    const bucket = buckets.get(roomKey) ?? {
      roomKey,
      roomLabel: String(entry.data.roomLabel ?? roomKey),
      scopeKind: String(entry.data.scopeKind ?? "workspace"),
      messages: 0,
      decisions: 0,
      questions: 0,
      lastAuthor: "",
      lastDate: entry.effectiveDate,
    };

    const kind = String(entry.data.kind ?? "message");
    if (entry.data.retracted === true) {
      // Retraction is an appended entry that reverses the original message's contribution.
      bucket.messages = Math.max(0, bucket.messages - 1);
      if (kind === "decision") bucket.decisions = Math.max(0, bucket.decisions - 1);
      if (kind === "question") bucket.questions = Math.max(0, bucket.questions - 1);
      buckets.set(roomKey, bucket);
      continue;
    }
    bucket.messages += 1;
    if (kind === "decision") bucket.decisions += 1;
    if (kind === "question") bucket.questions += 1;
    if (entry.data.roomLabel) bucket.roomLabel = String(entry.data.roomLabel);
    if (entry.data.scopeKind) bucket.scopeKind = String(entry.data.scopeKind);
    if (entry.data.authorAlias) bucket.lastAuthor = String(entry.data.authorAlias);
    bucket.lastDate = entry.effectiveDate;

    buckets.set(roomKey, bucket);
  }

  return Array.from(buckets.values())
    .filter((b) => b.messages > 0)
    .map((b) => ({
      groupKey: b.roomKey,
      values: {
        roomKey: b.roomKey,
        roomLabel: b.roomLabel,
        scopeKind: b.scopeKind,
        messages: b.messages,
        decisions: b.decisions,
        questions: b.questions,
        lastAuthor: b.lastAuthor,
        lastDate: b.lastDate,
      },
    }))
    .sort((a, b) => Number(b.values.messages) - Number(a.values.messages));
}

export const chatHandler = defineAppHandler(chatApp, {
  appId: "chat",
  applyEvent(event, ctx) {
    if (event.intentId === "chat.createChannel") {
      const alias = normalizeChannelAlias(event.payload.alias);
      const scopeKey = String(event.payload.scopeKey ?? "").trim() || alias;
      ctx.upsertEntity(
        "chat.channel",
        event.id,
        {
          alias,
          topic: String(event.payload.topic ?? "").trim(),
          scopeKind: String(event.payload.scopeKind ?? "workspace"),
          scopeKey,
          archived: false,
          messageCount: 0,
        },
        event,
      );
    } else if (event.intentId === "chat.sendMessage") {
      const roomKey = String(event.payload.roomKey ?? "#general").trim() || "#general";
      const roomLabel = String(event.payload.roomLabel ?? "").trim() || roomKey;
      const scopeKind = String(event.payload.scopeKind ?? "workspace");
      const kind = String(event.payload.kind ?? "message");
      const body = String(event.payload.body ?? "").trim();
      if (!body) return;

      const data: Record<string, unknown> = {
        roomKey,
        roomLabel,
        scopeKind,
        body,
        kind,
        pinned: false,
        authorId: event.actorId,
        authorAlias: event.actorAlias,
      };
      if (event.payload.targetEntityId) {
        data.targetEntityId = String(event.payload.targetEntityId).trim();
      }
      if (event.payload.targetRecordId) {
        data.targetRecordId = String(event.payload.targetRecordId).trim();
      }
      if (event.payload.intentContext) {
        data.intentContext = String(event.payload.intentContext).trim();
      }

      ctx.upsertEntity("chat.message", event.id, data, event);

      // Keep matching channel's message counter in sync
      const channels = ctx.entities["chat.channel"] ?? {};
      for (const ch of Object.values(channels)) {
        if (ch.data.scopeKey === roomKey || ch.data.alias === roomKey) {
          ctx.upsertEntity(
            "chat.channel",
            ch.id,
            {
              messageCount: Number(ch.data.messageCount ?? 0) + 1,
              lastMessageAt: event.createdAt,
            },
            event,
          );
          break;
        }
      }

      ctx.emitRegisterEntry("chat.activityLedger", roomKey, event, {
        roomKey,
        roomLabel,
        scopeKind,
        kind,
        authorAlias: event.actorAlias,
      });
    } else if (event.intentId === "chat.togglePin") {
      const messageId = String(event.payload.messageId ?? "").trim();
      const existing = ctx.entities["chat.message"]?.[messageId];
      if (!existing || existing.data.retracted === true) return;
      ctx.upsertEntity(
        "chat.message",
        messageId,
        { pinned: Boolean(event.payload.pinned) },
        event,
      );
    } else if (event.intentId === "chat.archiveChannel" || event.intentId === "chat.restoreChannel") {
      const channelId = String(event.payload.channelId ?? "").trim();
      if (!ctx.entities["chat.channel"]?.[channelId]) return;
      const archiving = event.intentId === "chat.archiveChannel";
      ctx.upsertEntity(
        "chat.channel",
        channelId,
        archiving
          ? {
              archived: true,
              archivedAt: event.effectiveDate,
              archivedBy: event.actorAlias,
              archivedReason: String(event.payload.reason ?? "").trim(),
            }
          : { archived: false, archivedAt: "", archivedBy: "", archivedReason: "" },
        event,
      );
    } else if (event.intentId === "chat.retractMessage") {
      const messageId = String(event.payload.messageId ?? "").trim();
      const existing = ctx.entities["chat.message"]?.[messageId];
      if (!existing || existing.data.retracted === true) return;
      // Deterministic, replay-safe rule: only the original author can retract their message.
      const authorId = String(existing.data.authorId ?? "");
      const authorAlias = String(existing.data.authorAlias ?? "").toLowerCase();
      const actorLower = event.actorAlias.toLowerCase();
      const actorAliases = new Set<string>([actorLower]);
      for (const c of Object.values(ctx.entities["core.contact"] ?? {})) {
        const cur = String(c.data?.alias ?? "").trim().toLowerCase();
        const priors = String(c.data?.previousAliases ?? "")
          .split(",")
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean);
        if (cur === actorLower || priors.includes(actorLower)) {
          if (cur) actorAliases.add(cur);
          priors.forEach((p) => actorAliases.add(p));
        }
      }
      const isAuthor =
        (authorId && authorId === event.actorId) || (authorAlias && actorAliases.has(authorAlias));
      if (!isAuthor) return;

      const roomKey = String(existing.data.roomKey ?? "#general");
      ctx.upsertEntity(
        "chat.message",
        messageId,
        {
          retracted: true,
          retractedAt: event.effectiveDate,
          retractedReason: String(event.payload.reason ?? "").trim(),
          pinned: false,
          body: "",
        },
        event,
      );
      const channels = ctx.entities["chat.channel"] ?? {};
      for (const ch of Object.values(channels)) {
        if (ch.data.scopeKey === roomKey || ch.data.alias === roomKey) {
          ctx.upsertEntity(
            "chat.channel",
            ch.id,
            { messageCount: Math.max(0, Number(ch.data.messageCount ?? 0) - 1) },
            event,
          );
          break;
        }
      }
      ctx.emitRegisterEntry("chat.activityLedger", roomKey, event, {
        roomKey,
        roomLabel: String(existing.data.roomLabel ?? roomKey),
        scopeKind: String(existing.data.scopeKind ?? "workspace"),
        kind: String(existing.data.kind ?? "message"),
        retracted: true,
      });
    }
  },
  reduceRegister(registerId, sortedEntries) {
    if (registerId === "chat.activityLedger") {
      return reduceChatPulseLedger(sortedEntries);
    }
    return [];
  },
});

export const chatPackage = defineAppPackage({
  def: chatApp,
  handler: chatHandler,
  envelope: {
    safeIntents: ["chat.sendMessage"],
    fallbackTranslators: [
      (input) => {
        const senderHandle = normalizeHandle(input.fromAlias) || `@${input.fromCell}`;
        const msgText = String(input.message ?? "Hello from our linked Space!").trim();
        return {
          kind: "message",
          summary: msgText,
          suggestedIntentId: "chat.sendMessage",
          suggestedPayload: {
            roomKey: "#general",
            roomLabel: "#general",
            scopeKind: "workspace",
            kind: "message",
            body: `[Envelope from ${senderHandle} · @${input.fromCell}] ${msgText}`,
          },
        };
      },
    ],
    fallbackMaterializers: [
      {
        priority: 20,
        materialize: async (ctx) => {
          if (!ctx.engine.schema.intents["chat.sendMessage"] || !ctx.isIntentAllowed("chat.sendMessage")) {
            return null;
          }
          const msgRes = await ctx.engine.dispatchIntent({
            intentId: "chat.sendMessage",
            actor: ctx.actor,
            payload: {
              roomKey: ctx.partnerContactId ? `record:core.contact:${ctx.partnerContactId}` : "#general",
              roomLabel: ctx.partnerHandle,
              scopeKind: ctx.partnerContactId ? "record" : "workspace",
              ...(ctx.partnerContactId
                ? { targetEntityId: "core.contact", targetRecordId: ctx.partnerContactId }
                : {}),
              kind: "message",
              body: ctx.fallbackBody,
            },
          });
          return msgRes.event.id;
        },
      },
    ],
  },
  seedIntents: [
    {
      intentId: "chat.createChannel",
      effectiveDate: "2026-01-02",
      payload: {
        __eventId: "chan-general",
        alias: "#general",
        topic: "Workspace-wide updates, decisions, and quick coordination.",
        scopeKind: "workspace",
        scopeKey: "#general",
      },
    },
    {
      intentId: "chat.createChannel",
      effectiveDate: "2026-01-02",
      payload: {
        __eventId: "chan-ops",
        alias: "#ops",
        topic: "Deliveries, handoffs, and daily blockers.",
        scopeKind: "workspace",
        scopeKey: "#ops",
      },
    },
    {
      intentId: "chat.sendMessage",
      effectiveDate: "2026-01-12",
      payload: {
        __eventId: "msg-welcome",
        roomKey: "#general",
        roomLabel: "#general",
        scopeKind: "workspace",
        kind: "decision",
        body: "Use contextual chat panes right inside forms and views so decisions stay attached to the exact record.",
      },
    },
    {
      intentId: "chat.sendMessage",
      effectiveDate: "2026-01-14",
      payload: {
        __eventId: "msg-ops-checkin",
        roomKey: "#ops",
        roomLabel: "#ops",
        scopeKind: "workspace",
        kind: "question",
        body: "Anyone free to verify the incoming delivery count before Friday afternoon?",
      },
    },
    {
      intentId: "chat.sendMessage",
      effectiveDate: "2026-01-15",
      payload: {
        __eventId: "msg-northwind-thread",
        roomKey: "record:core.contact:acct-northwind",
        roomLabel: "@northwind",
        scopeKind: "record",
        targetEntityId: "core.contact",
        targetRecordId: "acct-northwind",
        kind: "message",
        body: "Preferred drop window is 8–10am Tuesdays; ping @ops-lead if staging runs late.",
      },
    },
    {
      intentId: "chat.sendMessage",
      effectiveDate: "2026-01-16",
      payload: {
        __eventId: "msg-northwind-handoff",
        roomKey: "record:core.contact:acct-northwind",
        roomLabel: "@northwind",
        scopeKind: "record",
        targetEntityId: "core.contact",
        targetRecordId: "acct-northwind",
        kind: "handoff",
        body: "Scheduled Q1 confirmation call in Activities — handoff notes are linked there.",
      },
    },
    {
      intentId: "chat.togglePin",
      effectiveDate: "2026-01-16",
      payload: {
        messageId: "msg-welcome",
        pinned: true,
      },
    },
  ],
});

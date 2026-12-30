/**
 * App: Core Directory & Comments
 * Provides universal core traits (`core.aliased`, `core.timestamped`, `core.commentable`).
 * Core uses short `@alias` handles only — external overlays belong strictly in edge apps.
 */

import { defineAppHandler } from "../kernel/engine";
import { normalizeHandle, parseHandleSet } from "../kernel/identity";
import { defineApp, defineEntity, defineIntent, defineTrait, type EntityRecord } from "../kernel/ir";
import { defineAppPackage } from "../kernel/registry";

function findContactByHandle(
  contacts: Record<string, EntityRecord> | undefined,
  rawHandle: unknown,
): EntityRecord | undefined {
  if (!contacts) return undefined;
  const target = normalizeHandle(rawHandle);
  if (!target) return undefined;
  for (const rec of Object.values(contacts)) {
    if (normalizeHandle(rec.data.alias) === target) return rec;
  }
  for (const rec of Object.values(contacts)) {
    if (parseHandleSet(rec.data.previousAliases).includes(target)) return rec;
  }
  return undefined;
}

export const coreContactsApp = defineApp({
  id: "core",
  version: "0.2.0",
  label: "Directory & Comments",
  description: "Aliased accounts, reusable core traits, and shared comments across every app.",
  category: "core",
  scope: {
    claimedShells: ["people"],
    optionalBridges: ["activity","business","chat","family","friends","invoicing","trade","tribal"],
  },
  dependencies: [],
  uiModuleUrl: "/apps/core-ui.js",
  capabilities: {
    commentTraits: ["core.commentable"],
  },
  traits: [
    defineTrait({
      id: "core.aliased",
      label: "Aliased",
      description: "Universal short handle (@alias) used across core records.",
      fields: [
        {
          name: "alias",
          label: "Alias",
          type: "string",
          required: true,
          placeholder: "@northwind",
          hint: "Short handle like @northwind (core uses aliases only; overlays belong in edge apps)",
        },
      ],
    }),
    defineTrait({
      id: "core.timestamped",
      label: "Timestamped",
      description: "Tracks record creation and update timestamps.",
      fields: [],
    }),
    defineTrait({
      id: "core.commentable",
      label: "Commentable",
      description: "Allows collaborators to attach live discussion comments to any record.",
      fields: [],
    }),
  ],
  entities: [
    defineEntity({
      id: "core.contact",
      label: "Account",
      pluralLabel: "Directory",
      description: "Aliased peers, groups, units, customers, suppliers, and partners shared across every installed app.",
      titleField: "alias",
      traits: ["core.aliased", "core.timestamped", "core.commentable"],
      createIntentId: "core.createContact",
      archive: { archiveIntentId: "core.archiveContact", restoreIntentId: "core.restoreContact", refField: "contactId" },
      fields: [
        {
          name: "email",
          label: "Email",
          type: "email",
          required: false,
          hint: "Optional contact address (format: hello@example.com)",
          placeholder: "hello@example.com",
        },
        {
          name: "type",
          label: "Type",
          type: "enum",
          required: true,
          options: ["peer", "group", "unit", "customer", "supplier", "partner"],
          defaultValue: "peer",
        },
        { name: "notes", label: "Notes", type: "text", placeholder: "Optional context or delivery notes" },
        {
          name: "remoteCell",
          label: "Linked Space",
          type: "string",
          required: false,
          placeholder: "@northwind-hq",
          hint: "Optional remote Space handle (e.g. @northwind-hq) for cross-Space Envelopes",
        },
        {
          name: "signingPubKey",
          label: "Signing Key",
          type: "string",
          required: false,
          placeholder: "p256_...",
          hint: "Optional ECDSA P-256 public key bound to this @handle",
        },
        {
          name: "encryptionPubKey",
          label: "Encryption Key",
          type: "string",
          required: false,
          placeholder: "ep256_...",
          hint: "Optional ECDH P-256 public key for opt-in end-to-end sealed notes & DMs",
        },
        {
          name: "previousAliases",
          label: "Prior Handles",
          type: "string",
          required: false,
          hint: "Comma-separated prior @handles that continue to resolve to this account",
        },
        {
          name: "archived",
          label: "Archived",
          type: "boolean",
          defaultValue: false,
          hint: "Archived accounts stay in the fact log but are hidden from views by default",
        },
      ],
      listColumns: [
        { field: "alias", label: "Alias", format: "text" },
        { field: "type", label: "Type", format: "badge" },
        { field: "email", label: "Email", format: "text" },
      ],
    }),
  ],
  intents: [
    defineIntent({
      id: "core.createContact",
      label: "Add Account",
      description: "Create an aliased peer, group, unit, customer, supplier, or partner handle.",
      category: "entity",
      targetEntityId: "core.contact",
      includeExtensionTraitFields: true,
      summaryTemplate: "Added {type} {alias}",
      fields: [
        {
          name: "alias",
          label: "Alias",
          type: "string",
          required: true,
          placeholder: "@northwind",
          hint: "Short handle like @northwind (core uses aliases only; overlays belong in edge apps)",
        },
        {
          name: "email",
          label: "Email",
          type: "email",
          required: false,
          hint: "Optional contact address (format: hello@example.com)",
          placeholder: "hello@example.com",
        },
        {
          name: "type",
          label: "Type",
          type: "enum",
          required: true,
          options: ["peer", "group", "unit", "customer", "supplier", "partner"],
          defaultValue: "peer",
        },
        { name: "notes", label: "Notes", type: "text", placeholder: "Optional notes" },
        {
          name: "remoteCell",
          label: "Linked Space",
          type: "string",
          required: false,
          placeholder: "@northwind-hq",
          hint: "Optional remote Space handle for cross-Space Envelopes",
        },
        {
          name: "signingPubKey",
          label: "Signing Key",
          type: "string",
          required: false,
          placeholder: "p256_...",
        },
        {
          name: "encryptionPubKey",
          label: "Encryption Key",
          type: "string",
          required: false,
          placeholder: "ep256_...",
        },
      ],
    }),
    defineIntent({
      id: "core.updateContact",
      label: "Update Account",
      description: "Update an aliased account handle, type, contact address, linked space, signing key, encryption key, or notes.",
      category: "entity",
      targetEntityId: "core.contact",
      includeExtensionTraitFields: true,
      summaryTemplate: "Updated account {alias}",
      fields: [
        { name: "contactId", label: "Account", type: "ref", refEntity: "core.contact", required: true },
        {
          name: "alias",
          label: "Alias",
          type: "string",
          required: true,
          placeholder: "@northwind",
        },
        {
          name: "email",
          label: "Email",
          type: "email",
          required: false,
          placeholder: "hello@example.com",
        },
        {
          name: "type",
          label: "Type",
          type: "enum",
          required: true,
          options: ["peer", "group", "unit", "customer", "supplier", "partner"],
          defaultValue: "peer",
        },
        { name: "notes", label: "Notes", type: "text", placeholder: "Optional notes" },
        {
          name: "remoteCell",
          label: "Linked Space",
          type: "string",
          required: false,
          placeholder: "@northwind-hq",
        },
        {
          name: "signingPubKey",
          label: "Signing Key",
          type: "string",
          required: false,
          placeholder: "p256_...",
        },
        {
          name: "encryptionPubKey",
          label: "Encryption Key",
          type: "string",
          required: false,
          placeholder: "ep256_...",
        },
      ],
    }),
    defineIntent({
      id: "core.archiveContact",
      label: "Archive Account",
      description: "Hide an account from views. Append-only: its history stays in the fact log and it can be restored.",
      category: "entity",
      targetEntityId: "core.contact",
      summaryTemplate: "Archived account {contactId}",
      fields: [
        { name: "contactId", label: "Account", type: "ref", refEntity: "core.contact", required: true },
        { name: "reason", label: "Reason", type: "string", required: false, placeholder: "Sample data, duplicate, inactive…" },
      ],
    }),
    defineIntent({
      id: "core.restoreContact",
      label: "Restore Account",
      description: "Bring an archived account back into views.",
      category: "entity",
      targetEntityId: "core.contact",
      summaryTemplate: "Restored account {contactId}",
      fields: [{ name: "contactId", label: "Account", type: "ref", refEntity: "core.contact", required: true }],
    }),
    defineIntent({
      id: "core.addComment",
      label: "Add Comment",
      description: "Attach a discussion comment to any record with the core.commentable trait.",
      category: "collab",
      feedVisibility: "quiet",
      summaryTemplate: "Commented on record {targetRecordId}",
      fields: [
        { name: "targetEntityId", label: "Entity Type", type: "string", required: true },
        { name: "targetRecordId", label: "Record ID", type: "string", required: true },
        { name: "body", label: "Comment", type: "text", required: true, placeholder: "Write an update..." },
      ],
    }),
  ],
});

export const coreContactsHandler = defineAppHandler(coreContactsApp, {
  appId: "core",
  applyEvent(event, ctx) {
    if (event.intentId === "core.createContact") {
      const alias = normalizeHandle(event.payload.alias) || String(event.payload.alias ?? "");
      const existing = alias ? findContactByHandle(ctx.entities["core.contact"], alias) : undefined;
      if (existing && existing.id !== event.id) {
        const patch: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(event.payload)) {
          if (k === "__eventId" || v === undefined || v === null || v === "") continue;
          patch[k] = k === "alias" ? alias : v;
        }
        ctx.upsertEntity("core.contact", existing.id, patch, event);
        return;
      }
      ctx.upsertEntity("core.contact", event.id, { ...event.payload, alias }, event);
    } else if (event.intentId === "core.updateContact") {
      const rawContactId = String(event.payload.contactId ?? "");
      if (!rawContactId) return;
      const contacts = ctx.entities["core.contact"] ?? {};
      const targetRec =
        contacts[rawContactId] ??
        (rawContactId.startsWith("@") || rawContactId.startsWith("#")
          ? findContactByHandle(contacts, rawContactId)
          : undefined);
      if (!targetRec) return;

      const { contactId: _id, ...rawPatch } = event.payload;
      const nextAlias = normalizeHandle(rawPatch.alias) || String(rawPatch.alias ?? targetRec.data.alias ?? "");
      const prevAlias = normalizeHandle(targetRec.data.alias);
      const history = parseHandleSet(targetRec.data.previousAliases).filter((h) => h !== nextAlias);
      if (prevAlias && prevAlias !== nextAlias && !history.includes(prevAlias)) {
        history.unshift(prevAlias);
      }
      const patch: Record<string, unknown> = {
        ...rawPatch,
        alias: nextAlias,
        ...(history.length > 0 || targetRec.data.previousAliases
          ? { previousAliases: history.join(", ") }
          : {}),
      };
      ctx.upsertEntity("core.contact", targetRec.id, patch, event);
    } else if (event.intentId === "core.archiveContact" || event.intentId === "core.restoreContact") {
      const rawContactId = String(event.payload.contactId ?? "");
      const contacts = ctx.entities["core.contact"] ?? {};
      const targetRec =
        contacts[rawContactId] ??
        (rawContactId.startsWith("@") ? findContactByHandle(contacts, rawContactId) : undefined);
      if (!targetRec) return;
      const archiving = event.intentId === "core.archiveContact";
      ctx.upsertEntity(
        "core.contact",
        targetRec.id,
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
    } else if (event.intentId === "core.addComment") {
      const targetEntityId = String(event.payload.targetEntityId ?? "");
      const targetRecordId = String(event.payload.targetRecordId ?? "");
      const body = String(event.payload.body ?? "");
      if (targetEntityId && targetRecordId && body) {
        ctx.addComment(targetEntityId, targetRecordId, {
          id: event.id,
          body,
          authorId: event.actorId,
          authorAlias: event.actorAlias,
          createdAt: event.createdAt,
        });
      }
    }
  },
});

export const coreContactsPackage = defineAppPackage({
  def: coreContactsApp,
  handler: coreContactsHandler,
  envelope: {
    safeIntents: ["core.createContact", "core.addComment"],
    translators: [
      (input) => {
        if (input.kind !== "contact-card") return null;
        const senderHandle = normalizeHandle(input.fromAlias) || `@${input.fromCell}`;
        return {
          kind: "contact-card",
          summary: `Handle & key card from ${senderHandle} (Space @${input.fromCell})${input.message ? ` — ${input.message}` : ""}`,
          suggestedIntentId: "core.createContact",
          suggestedPayload: {
            alias: senderHandle,
            type: "partner",
            remoteCell: `@${input.fromCell}`,
            ...(input.senderPubKey ? { signingPubKey: input.senderPubKey } : {}),
            notes: input.message
              ? `${input.message} (Linked Space @${input.fromCell})`
              : `Federated handle linked to Space @${input.fromCell}.`,
          },
        };
      },
    ],
  },
  seedIntents: [
    {
      intentId: "core.createContact",
      effectiveDate: "2026-01-02",
      payload: {
        __eventId: "acct-northwind",
        alias: "@northwind",
        email: "ap@northwind.example",
        type: "customer",
        creditLimit: 12000,
        paymentTermsDays: 30,
        notes: "Regional wholesale buyer account.",
      },
    },
    {
      intentId: "core.createContact",
      effectiveDate: "2026-01-03",
      payload: {
        __eventId: "acct-pacific",
        alias: "@pacific",
        email: "sales@pacific.example",
        type: "supplier",
        creditLimit: 25000,
        paymentTermsDays: 14,
        notes: "Weekly inbound supplier.",
      },
    },
  ],
});

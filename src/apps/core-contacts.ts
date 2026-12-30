/**
 * App: Core Directory & Comments
 * Provides universal core traits (`core.aliased`, `core.timestamped`, `core.commentable`).
 * Core uses short `@alias` handles only — external overlays belong strictly in edge apps.
 */

import { IntentValidationError, defineAppHandler } from "../kernel/engine";
import {
  isValidEncryptionPubKeyFormat,
  isValidSigningPubKeyFormat,
  normalizeHandle,
  parseHandleSet,
} from "../kernel/identity";
import { normalizeTargetCellSlug } from "../kernel/envelope";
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
  contributeHandleKeys(handles, entities) {
    const trusted: string[] = [];
    const grantIssuers: string[] = [];
    const externalTypes = new Set(["customer", "supplier", "partner"]);
    for (const rec of Object.values(entities["core.contact"] ?? {})) {
      if (rec.data?.archived === true) continue;
      const pk = typeof rec.data?.signingPubKey === "string" ? rec.data.signingPubKey.trim() : "";
      if (!pk) continue;
      if (handles !== null) {
        const prefix: "@" | "#" = String(rec.data?.alias ?? "").trim().startsWith("#") ? "#" : "@";
        const cur = normalizeHandle(rec.data?.alias, prefix);
        const priors = parseHandleSet(rec.data?.previousAliases, prefix);
        const matches = (cur && handles.has(cur)) || priors.some((p) => handles.has(p));
        if (!matches) continue;
      }
      trusted.push(pk);
      const hasRemoteCell =
        typeof rec.data?.remoteCell === "string" && rec.data.remoteCell.trim().length > 0;
      const contactType = String(rec.data?.type ?? "peer").toLowerCase();
      if (!hasRemoteCell && !externalTypes.has(contactType)) {
        grantIssuers.push(pk);
      }
    }
    return { trusted, grantIssuers, revoked: [] };
  },
  resolveHandleAliases(handle, entities) {
    const rec = findContactByHandle(entities["core.contact"], handle);
    if (!rec) return [];
    const prefix: "@" | "#" = String(rec.data?.alias ?? "").trim().startsWith("#") ? "#" : "@";
    const out: string[] = [];
    const cur = normalizeHandle(rec.data?.alias, prefix);
    if (cur) out.push(cur);
    for (const prior of parseHandleSet(rec.data?.previousAliases, prefix)) {
      out.push(prior);
    }
    return out;
  },
  guardIntent(ctx) {
    const { intentId, payload, actorPubKey, actorSig, actorHandles, entities } = ctx;
    if (
      intentId !== "core.createContact" &&
      intentId !== "core.updateContact" &&
      intentId !== "core.archiveContact" &&
      intentId !== "core.restoreContact"
    ) {
      return;
    }
    const projContacts = entities["core.contact"] ?? {};
    let targetContact: EntityRecord | undefined;
    if (intentId !== "core.createContact") {
      const rawCid = String(payload.contactId ?? "").trim();
      targetContact =
        projContacts[rawCid] ??
        (rawCid.startsWith("@") || rawCid.startsWith("#")
          ? findContactByHandle(projContacts, rawCid)
          : undefined);
    }

    if (targetContact && ctx.getAuthorizedKeysForHandle) {
      const targetHandle = String(targetContact.data?.alias ?? "");
      const targetKeys = ctx.getAuthorizedKeysForHandle(targetHandle);
      if (targetKeys.size > 0) {
        if (!actorPubKey || !actorSig || !targetKeys.has(actorPubKey)) {
          throw new IntentValidationError(
            `Contact "${String(targetContact.data?.alias ?? targetContact.id)}" is cryptographically bound; valid signature from an authorized key for that handle is required.`,
            {
              contactId: "Authorized cryptographic signature required to modify a key-bound handle.",
            },
          );
        }
      }
    }

    if (intentId === "core.createContact" || intentId === "core.updateContact") {
      const incomingSpk =
        typeof payload.signingPubKey === "string" ? payload.signingPubKey.trim() : "";
      const existingSpk =
        typeof targetContact?.data?.signingPubKey === "string"
          ? targetContact.data.signingPubKey.trim()
          : "";
      if (incomingSpk && incomingSpk !== existingSpk) {
        const effectiveRemote =
          typeof payload.remoteCell === "string" && payload.remoteCell.trim()
            ? payload.remoteCell.trim()
            : typeof targetContact?.data?.remoteCell === "string"
              ? targetContact.data.remoteCell.trim()
              : "";
        const effectiveType = String(payload.type ?? targetContact?.data?.type ?? "peer").toLowerCase();
        const isExternalFederationPin =
          Boolean(effectiveRemote) && ["partner", "supplier", "customer"].includes(effectiveType);

        if (!isExternalFederationPin) {
          const rawTargetAlias = String(payload.alias ?? targetContact?.data?.alias ?? "").trim();
          const targetPrefix: "@" | "#" = rawTargetAlias.startsWith("#") ? "#" : "@";
          const targetCanon = normalizeHandle(rawTargetAlias, targetPrefix);
          if (!targetCanon || !actorHandles.has(targetCanon)) {
            throw new IntentValidationError(
              `Only "${targetCanon || rawTargetAlias}" can bind a local signing key to that handle.`,
              { signingPubKey: "Sign in under this handle to bind its signing key." },
            );
          }
          const targetKeys = ctx.getAuthorizedKeysForHandle?.(targetCanon) ?? new Set<string>();
          const signedWithNewOrExistingKey = Boolean(
            actorPubKey && actorSig && (actorPubKey === incomingSpk || targetKeys.has(actorPubKey)),
          );
          if (!signedWithNewOrExistingKey) {
            throw new IntentValidationError(
              "Binding a signing key requires a valid ECDSA proof-of-possession signature.",
              { signingPubKey: "Sign the intent with the signing key being bound." },
            );
          }
          if (ctx.lockedWorkspaceNonAdmin && ctx.getGrantIssuers) {
            const currentGranters = ctx.getGrantIssuers();
            if (!actorPubKey || !currentGranters.has(actorPubKey)) {
              throw new IntentValidationError(
                "Admin scope required to register a new signing key in a locked workspace.",
                { signingPubKey: "Admin scope required in locked workspaces." },
              );
            }
          }
        }
      }
    }
  },
  normalizeIntentPayload(ctx) {
    const { intentId, payload, entities, explicitEventId } = ctx;
    if (intentId !== "core.createContact" && intentId !== "core.updateContact") return;
    const next: Record<string, unknown> = { ...payload };
    const rawAlias = String(next.alias ?? "");
    const prefix: "@" | "#" = rawAlias.trim().startsWith("#") ? "#" : "@";
    const canon = normalizeHandle(rawAlias, prefix);
    if (!canon) {
      throw new IntentValidationError("Enter a valid @handle using letters or numbers.", {
        alias: "Enter a valid @handle using letters or numbers.",
      });
    }
    next.alias = canon;

    if (next.signingPubKey !== undefined && String(next.signingPubKey).trim() !== "") {
      const pk = String(next.signingPubKey).trim();
      if (!isValidSigningPubKeyFormat(pk)) {
        throw new IntentValidationError("Signing key must be a valid p256_... public key token.", {
          signingPubKey: "Invalid ECDSA P-256 public key format.",
        });
      }
      next.signingPubKey = pk;
    }
    if (next.encryptionPubKey !== undefined && String(next.encryptionPubKey).trim() !== "") {
      const epk = String(next.encryptionPubKey).trim();
      if (!isValidEncryptionPubKeyFormat(epk)) {
        throw new IntentValidationError("Encryption key must be a valid ep256_... public key token.", {
          encryptionPubKey: "Invalid ECDH P-256 encryption key format.",
        });
      }
      next.encryptionPubKey = epk;
    }
    if (next.remoteCell !== undefined && String(next.remoteCell).trim() !== "") {
      const rawRemote = String(next.remoteCell).trim().replace(/^@+/, "").toLowerCase();
      if (!/^[a-z0-9][a-z0-9_-]{0,47}$/.test(rawRemote)) {
        throw new IntentValidationError("Linked Space handle must use lowercase letters, numbers, '-' or '_'.", {
          remoteCell: "Enter a valid Space handle like @northwind-hq.",
        });
      }
      next.remoteCell = `@${rawRemote}`;
    }

    const contacts = entities["core.contact"] ?? {};
    if (intentId === "core.createContact") {
      const existing = findContactByHandle(contacts, canon);
      if (existing && existing.id !== explicitEventId) {
        const samePrimary = normalizeHandle(existing.data.alias, prefix) === canon;
        const matchesPrior = parseHandleSet(existing.data.previousAliases, prefix).includes(canon);
        if (samePrimary || matchesPrior) {
          const msg =
            existing.data.archived === true
              ? `Handle "${canon}" belongs to an archived account. Restore it instead of re-adding.`
              : matchesPrior
                ? `Handle "${canon}" is reserved as a previous alias of "${String(existing.data.alias)}".`
                : `Handle "${canon}" already exists in Directory.`;
          throw new IntentValidationError(msg, { alias: msg });
        }
      }
    } else if (intentId === "core.updateContact") {
      const targetId = String(next.contactId ?? "");
      const resolvedTarget =
        contacts[targetId] ??
        (targetId.startsWith("@") || targetId.startsWith("#")
          ? findContactByHandle(contacts, targetId)
          : undefined);
      const effectiveTargetId = resolvedTarget?.id ?? targetId;
      for (const other of Object.values(contacts)) {
        if (other.id === effectiveTargetId) continue;
        const collidesPrimary = normalizeHandle(other.data.alias, prefix) === canon;
        const collidesPrior = parseHandleSet(other.data.previousAliases, prefix).includes(canon);
        if (collidesPrimary || collidesPrior) {
          throw new IntentValidationError(
            `Handle "${canon}" is already claimed by another Directory account.`,
            { alias: `Handle "${canon}" is already claimed by another Directory account.` },
          );
        }
      }
    }
    return next;
  },
  autoCreateHandleIntent(handle, targetEntityIds) {
    if (!targetEntityIds.includes("core.contact")) return null;
    const prefix: "@" | "#" = handle.trim().startsWith("#") ? "#" : "@";
    const newHandle = normalizeHandle(handle, prefix);
    if (!newHandle) return null;
    return {
      intentId: "core.createContact",
      appId: "core",
      payload: {
        alias: newHandle,
        type: newHandle.startsWith("#") ? "group" : "peer",
      },
    };
  },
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
    linkSender: async (ctx) => {
      const { engine, envelope, partnerHandle, actor, isIntentAllowed } = ctx;
      if (!engine.schema.intents["core.createContact"] || !isIntentAllowed("core.createContact")) {
        return {};
      }
      const contacts = Object.values(engine.computeProjection().entities["core.contact"] ?? {});
      const existingContact =
        contacts.find((c) => normalizeHandle(c.data?.alias) === partnerHandle) ??
        contacts.find((c) => normalizeTargetCellSlug(c.data?.remoteCell) === envelope.fromCell);

      if (!existingContact) {
        const createdContact = await engine.dispatchIntent({
          intentId: "core.createContact",
          actor,
          payload: {
            alias: partnerHandle,
            type: "partner",
            remoteCell: `@${envelope.fromCell}`,
            ...(envelope.verifiedSignature && envelope.senderPubKey
              ? { signingPubKey: envelope.senderPubKey }
              : {}),
            notes: `Connected via Envelope from Space @${envelope.fromCell}.`,
          },
        });
        return { partnerId: createdContact.event.id, eventId: createdContact.event.id };
      }

      const needsLink = !existingContact.data?.remoteCell;
      const existingHasKey = Boolean(existingContact.data?.signingPubKey);
      const needsKey = Boolean(envelope.verifiedSignature && envelope.senderPubKey && !existingHasKey);
      if (
        (needsLink || needsKey) &&
        !existingHasKey &&
        engine.schema.intents["core.updateContact"] &&
        isIntentAllowed("core.updateContact")
      ) {
        const updatedContact = await engine.dispatchIntent({
          intentId: "core.updateContact",
          actor,
          payload: {
            contactId: existingContact.id,
            alias: String(existingContact.data?.alias || partnerHandle),
            type: String(existingContact.data?.type || "partner"),
            ...(existingContact.data?.email ? { email: String(existingContact.data.email) } : {}),
            ...(existingContact.data?.notes ? { notes: String(existingContact.data.notes) } : {}),
            remoteCell: String(existingContact.data?.remoteCell || `@${envelope.fromCell}`),
            ...(envelope.verifiedSignature && envelope.senderPubKey
              ? { signingPubKey: String(envelope.senderPubKey) }
              : {}),
          },
        });
        return { partnerId: existingContact.id, eventId: updatedContact.event.id };
      }
      return { partnerId: existingContact.id };
    },
    fallbackMaterializers: [
      {
        priority: 40,
        materialize: async (ctx) => {
          if (
            !ctx.partnerContactId ||
            !ctx.engine.schema.intents["core.addComment"] ||
            !ctx.isIntentAllowed("core.addComment")
          ) {
            return null;
          }
          const cmRes = await ctx.engine.dispatchIntent({
            intentId: "core.addComment",
            actor: ctx.actor,
            payload: {
              targetEntityId: "core.contact",
              targetRecordId: ctx.partnerContactId,
              body: ctx.fallbackBody,
            },
          });
          return cmRes.event.id;
        },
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

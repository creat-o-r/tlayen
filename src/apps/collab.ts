/**
 * App: Shared Notes
 * Uses core `alias` handles (e.g. `#welcome`) — zero hardcoded titles in core.
 */

import { defineAppHandler } from "../kernel/engine";
import { normalizeHandle } from "../kernel/identity";
import { defineApp, defineEntity, defineIntent } from "../kernel/ir";
import { defineAppPackage } from "../kernel/registry";

export const collabApp = defineApp({
  id: "collab",
  version: "0.2.0",
  label: "Shared Notes",
  description: "Live shared documents you can type in together from any phone or laptop.",
  category: "collab",
  scope: {
    claimedShells: ["docs"],
  },
  dependencies: ["core"],
  uiModuleUrl: "/apps/collab-ui.js",
  entities: [
    defineEntity({
      id: "collab.note",
      label: "Note",
      pluralLabel: "Notes",
      description: "Live shared notes keyed by a short #alias handle.",
      titleField: "alias",
      traits: ["core.aliased", "core.timestamped", "core.commentable"],
      viewMode: "notes",
      createIntentId: "collab.createNote",
      liveDraft: {
        updateIntentId: "collab.updateNote",
        aliasField: "alias",
        contentField: "content",
        idField: "id",
      },
      fields: [
        {
          name: "tag",
          label: "Tag",
          type: "enum",
          required: true,
          options: ["guide", "ops", "meeting", "roadmap"],
          defaultValue: "guide",
        },
        { name: "content", label: "Content", type: "text", required: true, placeholder: "Write shared notes..." },
      ],
    }),
  ],
  intents: [
    defineIntent({
      id: "collab.createNote",
      label: "New Note",
      description: "Create a shared collaborative note inside this workspace.",
      category: "collab",
      feedVisibility: "milestone",
      targetEntityId: "collab.note",
      summaryTemplate: "Created note {alias}",
      fields: [
        {
          name: "alias",
          label: "Alias",
          type: "string",
          required: true,
          placeholder: "#ops-plan",
          hint: "Short handle like #ops-plan",
        },
        {
          name: "tag",
          label: "Tag",
          type: "enum",
          required: true,
          options: ["guide", "ops", "meeting", "roadmap"],
          defaultValue: "guide",
        },
        { name: "content", label: "Content", type: "text", required: true, placeholder: "Start typing..." },
      ],
    }),
    defineIntent({
      id: "collab.updateNote",
      label: "Save Snapshot",
      description: "Save a permanent checkpoint of a live note to history.",
      category: "collab",
      feedVisibility: "quiet",
      targetEntityId: "collab.note",
      summaryTemplate: "Saved snapshot of {alias}",
      fields: [
        { name: "id", label: "Note ID", type: "string", required: true },
        { name: "alias", label: "Alias", type: "string", required: true },
        {
          name: "tag",
          label: "Tag",
          type: "enum",
          options: ["guide", "ops", "meeting", "roadmap"],
        },
        { name: "content", label: "Content", type: "text", required: true },
      ],
    }),
  ],
});

export const collabHandler = defineAppHandler(collabApp, {
  appId: "collab",
  applyEvent(event, ctx) {
    if (event.intentId === "collab.createNote") {
      ctx.upsertEntity("collab.note", event.id, event.payload, event);
    } else if (event.intentId === "collab.updateNote") {
      const id = String(event.payload.id ?? "");
      if (!id) return;
      ctx.upsertEntity(
        "collab.note",
        id,
        {
          alias: event.payload.alias,
          ...(event.payload.tag ? { tag: event.payload.tag } : {}),
          content: event.payload.content,
        },
        event,
      );
    }
  },
});

export const collabPackage = defineAppPackage({
  def: collabApp,
  handler: collabHandler,
  envelope: {
    safeIntents: ["collab.createNote"],
    translators: [
      (input) => {
        if (input.kind !== "receipt") return null;
        const senderHandle = normalizeHandle(input.fromAlias) || `@${input.fromCell}`;
        const d = input.recordData ?? {};
        const passRef = String(d.alias ?? `RCP-${Date.now().toString(36).slice(-4).toUpperCase()}`);
        const slug = passRef.toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 24) || "pass";
        const summaryText = String(
          input.message ?? `Receipt ${passRef} from ${senderHandle} (@${input.fromCell})`,
        ).trim();
        const lines = [
          `# ${summaryText}`,
          ``,
          `From: ${senderHandle} (@${input.fromCell})`,
          ...(d.arrivalSecrets ? [`Arrival: ${String(d.arrivalSecrets)}`] : []),
          ...(input.sourceEntityId && input.sourceRecordId
            ? [`[[embed:@${input.fromCell}/${input.sourceEntityId}:${input.sourceRecordId}]]`]
            : []),
        ];
        return {
          kind: "receipt",
          summary: summaryText,
          suggestedIntentId: "collab.createNote",
          suggestedPayload: {
            alias: `#receipt-${slug}`,
            content: lines.join("\n"),
          },
        };
      },
    ],
    fallbackMaterializers: [
      {
        priority: 10,
        materialize: async (ctx) => {
          if (ctx.envelope.kind === "message") return null;
          if (!ctx.engine.schema.intents["collab.createNote"] || !ctx.isIntentAllowed("collab.createNote")) {
            return null;
          }
          const noteRes = await ctx.engine.dispatchIntent({
            intentId: "collab.createNote",
            actor: ctx.actor,
            payload: {
              alias: `#env-${ctx.envelope.kind}-${ctx.envelope.id.slice(-6)}`,
              tag: "guide",
              content: ctx.fallbackBody,
            },
          });
          return noteRes.event.id;
        },
      },
      {
        priority: 30,
        materialize: async (ctx) => {
          if (ctx.envelope.kind !== "message") return null;
          if (!ctx.engine.schema.intents["collab.createNote"] || !ctx.isIntentAllowed("collab.createNote")) {
            return null;
          }
          const noteRes = await ctx.engine.dispatchIntent({
            intentId: "collab.createNote",
            actor: ctx.actor,
            payload: {
              alias: `#env-${ctx.envelope.kind}-${ctx.envelope.id.slice(-6)}`,
              tag: "guide",
              content: ctx.fallbackBody,
            },
          });
          return noteRes.event.id;
        },
      },
    ],
  },
  seedIntents: [
    {
      intentId: "collab.createNote",
      effectiveDate: "2026-01-20",
      payload: {
        __eventId: "note-welcome",
        alias: "#welcome",
        tag: "guide",
        content:
          "Welcome! This workspace started empty — every app here was installed as a hash-chained event.\n\n" +
          "1. Open this link on your phone or a second tab and type here — every letter appears live.\n" +
          "2. Open Apps anytime to install or uninstall modules.\n" +
          "3. Check Dashboard or Ledgers to see inventory and balances update automatically.\n" +
          "4. Try Receive Stock with a past date to watch average costs fix themselves automatically.",
      },
    },
  ],
});

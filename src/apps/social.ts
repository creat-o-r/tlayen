/**
 * App: Family Social Feed & Activity Pulse
 * Built on top of `family`: extends `family.household` with `social.presence`,
 * publishes circle-scoped posts & gatherings, and folds `social.pulseLedger`.
 */

import { defineAppHandler } from "../kernel/engine";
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

export const socialApp = defineApp({
  id: "social",
  version: "0.2.0",
  label: "Family Social",
  description: "Circle-scoped updates, gatherings, milestones, and endorsements built on top of Family Circles.",
  category: "community",
  scope: {
    claimedShells: ["social"],
    optionalBridges: ["activity","barter","business","chat","collab","friends","trade","tribal"],
  },
  dependencies: ["core", "family"],
  uiModuleUrl: "/apps/social-ui.js",
  traits: [
    defineTrait({
      id: "social.presence",
      label: "Social Presence",
      description: "Adds a short status line and default sharing audience onto households.",
      fields: [
        {
          name: "statusLine",
          label: "Status Line",
          type: "string",
          placeholder: "Baking loaves on Saturday morning",
        },
        {
          name: "defaultAudience",
          label: "Default Audience",
          type: "enum",
          options: ["inner-family", "extended-kin", "all-circles"],
          defaultValue: "all-circles",
        },
      ],
      listColumns: [{ field: "statusLine", label: "Status", format: "text" }],
    }),
  ],
  traitExtensions: [
    {
      targetEntityId: "family.household",
      traitId: "social.presence",
    },
  ],
  entities: [
    defineEntity({
      id: "social.post",
      label: "Post",
      pluralLabel: "Social Feed",
      description: "Updates, gatherings, milestones, and shoutouts shared across family circles.",
      titleField: "alias",
      viewMode: "feed",
      traits: ["core.aliased", "core.timestamped", "core.commentable"],
      createIntentId: "social.createPost",
      actionIntentIds: ["social.endorsePost"],
      fields: [
        { name: "householdId", label: "Household", type: "ref", refEntity: "family.household", required: true },
        {
          name: "kind",
          label: "Kind",
          type: "enum",
          required: true,
          options: ["update", "gathering", "milestone", "shoutout"],
          defaultValue: "update",
        },
        {
          name: "audience",
          label: "Audience",
          type: "enum",
          required: true,
          options: ["inner-family", "extended-kin", "all-circles"],
          defaultValue: "all-circles",
        },
        { name: "body", label: "Message", type: "text", required: true, placeholder: "Share an update with your circle..." },
        { name: "eventDate", label: "Gathering Date", type: "date" },
        { name: "endorsements", label: "Endorsements", type: "integer", defaultValue: 0 },
      ],
      listColumns: [
        { field: "alias", label: "Topic", format: "text" },
        { field: "householdId", label: "Household", format: "ref" },
        { field: "kind", label: "Kind", format: "badge" },
        { field: "audience", label: "Audience", format: "badge" },
        { field: "endorsements", label: "Endorsements", format: "number" },
      ],
    }),
  ],
  intents: [
    defineIntent({
      id: "social.createPost",
      label: "New Post",
      description: "Share an update, gathering invite, milestone, or shoutout with your circle.",
      category: "collab",
      feedVisibility: "card",
      targetEntityId: "social.post",
      supportsEffectiveDate: true,
      summaryTemplate: "Posted {alias} ({kind}) for {householdId}",
      fields: [
        {
          name: "alias",
          label: "Topic",
          type: "string",
          required: true,
          placeholder: "#sunday-potluck",
          hint: "Short tag like #sunday-potluck",
        },
        { name: "householdId", label: "Household", type: "ref", refEntity: "family.household", required: true },
        {
          name: "kind",
          label: "Kind",
          type: "enum",
          required: true,
          options: ["update", "gathering", "milestone", "shoutout"],
          defaultValue: "update",
        },
        {
          name: "audience",
          label: "Audience",
          type: "enum",
          required: true,
          options: ["inner-family", "extended-kin", "all-circles"],
          defaultValue: "all-circles",
        },
        { name: "body", label: "Message", type: "text", required: true, placeholder: "Write what is happening..." },
        { name: "eventDate", label: "Gathering Date", type: "date" },
        { name: "effectiveDate", label: "Post Date", type: "date", required: true },
      ],
    }),
    defineIntent({
      id: "social.updatePost",
      label: "Update Post",
      description: "Update a circle post topic, kind, audience, message, or gathering date.",
      category: "collab",
      feedVisibility: "quiet",
      targetEntityId: "social.post",
      summaryTemplate: "Updated post {alias}",
      fields: [
        { name: "postId", label: "Post", type: "ref", refEntity: "social.post", required: true },
        { name: "alias", label: "Topic", type: "string", required: true, placeholder: "#sunday-potluck" },
        {
          name: "kind",
          label: "Kind",
          type: "enum",
          required: true,
          options: ["update", "gathering", "milestone", "shoutout"],
          defaultValue: "update",
        },
        {
          name: "audience",
          label: "Audience",
          type: "enum",
          required: true,
          options: ["inner-family", "extended-kin", "all-circles"],
          defaultValue: "all-circles",
        },
        { name: "body", label: "Message", type: "text", required: true, placeholder: "Write what is happening..." },
        { name: "eventDate", label: "Gathering Date", type: "date" },
      ],
    }),
    defineIntent({
      id: "social.endorsePost",
      label: "Endorse Post",
      description: "Respond to a circle post with appreciation, attendance, or celebration.",
      category: "register",
      feedVisibility: "quiet",
      supportsEffectiveDate: true,
      summaryTemplate: "Endorsed {postId} ({reaction})",
      fields: [
        { name: "postId", label: "Post", type: "ref", refEntity: "social.post", required: true },
        {
          name: "reaction",
          label: "Reaction",
          type: "enum",
          required: true,
          options: ["appreciate", "attending", "celebrate", "helpful"],
          defaultValue: "appreciate",
        },
        { name: "effectiveDate", label: "Date", type: "date", required: true },
      ],
    }),
  ],
  registers: [
    defineRegister({
      id: "social.pulseLedger",
      label: "Social Activity",
      description: "Deterministic household posting, gathering, and endorsement totals.",
      columns: [
        { key: "householdAlias", label: "Household", format: "text" },
        { key: "posts", label: "Posts", format: "number" },
        { key: "gatherings", label: "Gatherings", format: "number" },
        { key: "endorsements", label: "Endorsements", format: "number" },
        { key: "status", label: "Pulse", format: "badge" },
        { key: "lastDate", label: "Last Post", format: "date" },
      ],
    }),
  ],
});

export function reducePulseLedger(
  sortedEntries: RegisterEntry[],
  entities: Record<string, Record<string, EntityRecord>>,
): RegisterRow[] {
  const buckets = new Map<
    string,
    { householdId: string; posts: number; gatherings: number; endorsements: number; lastDate: string }
  >();

  for (const entry of sortedEntries) {
    const householdId = String(entry.data.householdId ?? entry.groupKey);
    const kind = String(entry.data.kind ?? "post");

    const state = buckets.get(householdId) ?? {
      householdId,
      posts: 0,
      gatherings: 0,
      endorsements: 0,
      lastDate: entry.effectiveDate,
    };

    if (kind === "post") {
      state.posts += 1;
      if (String(entry.data.postKind ?? "") === "gathering") {
        state.gatherings += 1;
      }
      state.lastDate = entry.effectiveDate;
    } else if (kind === "endorsement") {
      state.endorsements += 1;
      if (!state.lastDate || entry.effectiveDate > state.lastDate) {
        state.lastDate = entry.effectiveDate;
      }
    }

    buckets.set(householdId, state);
  }

  const households = entities["family.household"] ?? {};
  const rows: RegisterRow[] = [];

  for (const [householdId, state] of buckets.entries()) {
    const household = households[householdId];
    const score = state.posts + state.endorsements;
    const status = score >= 3 ? "Active" : state.posts >= 1 ? "Warm" : "Quiet";
    rows.push({
      groupKey: householdId,
      values: {
        householdId,
        householdAlias: String(household?.data.alias ?? householdId),
        posts: state.posts,
        gatherings: state.gatherings,
        endorsements: state.endorsements,
        status,
        lastDate: state.lastDate,
      },
    });
  }

  return rows.sort((a, b) =>
    String(a.values.householdAlias).localeCompare(String(b.values.householdAlias)),
  );
}

export const socialHandler = defineAppHandler(socialApp, {
  appId: "social",
  applyEvent(event, ctx) {
    if (event.intentId === "social.createPost") {
      const householdId = String(event.payload.householdId ?? "");
      ctx.upsertEntity(
        "social.post",
        event.id,
        {
          ...event.payload,
          endorsements: 0,
          postDate: event.effectiveDate,
        },
        event,
      );
      if (householdId) {
        ctx.emitRegisterEntry("social.pulseLedger", householdId, event, {
          kind: "post",
          householdId,
          postKind: String(event.payload.kind ?? "update"),
        });
      }
    } else if (event.intentId === "social.updatePost") {
      const postId = String(event.payload.postId ?? "");
      if (!postId || !ctx.entities["social.post"]?.[postId]) return;
      const { postId: _id, ...patch } = event.payload;
      ctx.upsertEntity("social.post", postId, patch, event);
    } else if (event.intentId === "social.endorsePost") {
      const postId = String(event.payload.postId ?? "");
      const reaction = String(event.payload.reaction ?? "appreciate");
      const post = ctx.entities["social.post"]?.[postId];
      if (!post) return;
      const nextCount = Number(post.data.endorsements ?? 0) + 1;
      ctx.upsertEntity(
        "social.post",
        postId,
        {
          endorsements: nextCount,
          lastReaction: reaction,
        },
        event,
      );
      const householdId = String(post.data.householdId ?? "");
      if (householdId) {
        ctx.emitRegisterEntry("social.pulseLedger", householdId, event, {
          kind: "endorsement",
          householdId,
          postId,
          reaction,
        });
      }
    }
  },
  reduceRegister(registerId, sortedEntries, entities) {
    if (registerId === "social.pulseLedger") {
      return reducePulseLedger(sortedEntries, entities);
    }
    return [];
  },
});

export const socialPackage = defineAppPackage({
  def: socialApp,
  handler: socialHandler,
  seedIntents: [
    {
      intentId: "social.createPost",
      effectiveDate: "2026-01-12",
      payload: {
        __eventId: "post-potluck",
        alias: "#sunday-potluck",
        householdId: "hh-oak",
        kind: "gathering",
        audience: "all-circles",
        body: "Bring a warm dish or extra jars — oven will be hot at 4pm and kids can paint lanterns on the porch.",
        eventDate: "2026-01-25",
        effectiveDate: "2026-01-12",
      },
    },
    {
      intentId: "social.createPost",
      effectiveDate: "2026-01-14",
      payload: {
        __eventId: "post-orchard",
        alias: "#apple-harvest",
        householdId: "hh-river",
        kind: "update",
        audience: "extended-kin",
        body: "Crated four extra baskets of crisp honeycrisp apples this morning. Happy to swap for bread, jars, or mending help.",
        effectiveDate: "2026-01-14",
      },
    },
    {
      intentId: "social.createPost",
      effectiveDate: "2026-01-15",
      payload: {
        __eventId: "post-quilt",
        alias: "#winter-quilt",
        householdId: "hh-cedar",
        kind: "shoutout",
        audience: "all-circles",
        body: "Thank you to everyone who dropped off wool scraps last week — the spare guest quilt is stitched and ready!",
        effectiveDate: "2026-01-15",
      },
    },
    {
      intentId: "social.endorsePost",
      effectiveDate: "2026-01-16",
      payload: {
        postId: "post-potluck",
        reaction: "attending",
        effectiveDate: "2026-01-16",
      },
    },
    {
      intentId: "social.endorsePost",
      effectiveDate: "2026-01-17",
      payload: {
        postId: "post-orchard",
        reaction: "appreciate",
        effectiveDate: "2026-01-17",
      },
    },
  ],
});

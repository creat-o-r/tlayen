/**
 * App: Family Circles & Deterministic Trust Ledger
 * Foundation app for alias-first households, kinship links on core.contact,
 * and vouched trust circles that Social and Barter apps build on top of.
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

export const familyApp = defineApp({
  id: "family",
  version: "0.2.0",
  label: "Family Circles",
  description: "Aliased households, kinship links extending Directory accounts, and a deterministic trust ledger.",
  category: "community",
  scope: {
    claimedShells: ["family"],
    optionalBridges: ["activity","barter","social","trade"],
  },
  dependencies: ["core"],
  uiModuleUrl: "/apps/family-ui.js",
  traits: [
    defineTrait({
      id: "family.kinship",
      label: "Kinship",
      description: "Links Directory accounts to a household and circle role without modifying core.",
      fields: [
        {
          name: "householdRef",
          label: "Household",
          type: "ref",
          refEntity: "family.household",
          hint: "Optional household this account belongs to",
        },
        {
          name: "kinRole",
          label: "Circle Role",
          type: "enum",
          options: ["steward", "elder", "member", "kin", "neighbor"],
          defaultValue: "member",
        },
        {
          name: "generationTag",
          label: "Generation",
          type: "string",
          placeholder: "#gen-1",
          hint: "Optional generation tag like #gen-1",
        },
      ],
      listColumns: [
        { field: "householdRef", label: "Household", format: "ref" },
        { field: "kinRole", label: "Circle Role", format: "badge" },
      ],
    }),
  ],
  traitExtensions: [
    {
      targetEntityId: "core.contact",
      traitId: "family.kinship",
    },
  ],
  entities: [
    defineEntity({
      id: "family.household",
      label: "Household",
      pluralLabel: "Households",
      description: "Shared family and trusted-neighbor households keyed by short @alias handles.",
      titleField: "alias",
      traits: ["core.aliased", "core.timestamped", "core.commentable"],
      createIntentId: "family.createHousehold",
      actionIntentIds: ["family.linkMember", "family.recordVouch", "family.logCare"],
      rowActionIntents: [{ intentId: "family.recordVouch", refField: "toHouseholdId" }],
      fields: [
        {
          name: "circle",
          label: "Circle",
          type: "enum",
          required: true,
          options: ["inner-family", "extended-kin", "chosen-kin", "trusted-neighbors", "village-circle"],
          defaultValue: "inner-family",
        },
        {
          name: "stewardAlias",
          label: "Steward",
          type: "string",
          required: true,
          placeholder: "@maya",
          hint: "Primary @alias steward for this household",
        },
        {
          name: "regionTag",
          label: "Area",
          type: "string",
          placeholder: "#north-valley",
          hint: "Short location tag like #north-valley",
        },
        {
          name: "motto",
          label: "Household Note",
          type: "text",
          placeholder: "What this household loves to share or host",
        },
      ],
      listColumns: [
        { field: "alias", label: "Household", format: "text" },
        { field: "circle", label: "Circle", format: "badge" },
        { field: "stewardAlias", label: "Steward", format: "text" },
        { field: "regionTag", label: "Area", format: "text" },
      ],
    }),
    defineEntity({
      id: "family.careEntry",
      label: "Care Entry",
      pluralLabel: "Care Log",
      description: "Shared household care hours and pooled contributions recorded without invoicing kin.",
      titleField: "careKind",
      navHidden: true,
      traits: ["core.timestamped", "core.commentable"],
      createIntentId: "family.logCare",
      fields: [
        { name: "householdId", label: "Household", type: "ref", refEntity: "family.household", required: true },
        { name: "contributorId", label: "Contributor", type: "ref", refEntity: "core.contact" },
        {
          name: "careKind",
          label: "Care Kind",
          type: "enum",
          required: true,
          options: ["meals", "childcare", "elder-care", "upkeep", "shared-pool"],
          defaultValue: "meals",
        },
        { name: "hours", label: "Hours", type: "number", min: 0, step: 0.5, defaultValue: 1 },
        { name: "poolAmount", label: "Pool Amount", type: "currency", min: 0, step: 1, defaultValue: 0 },
        { name: "note", label: "Note", type: "string", placeholder: "Sunday supper prep or garden upkeep" },
      ],
      listColumns: [
        { field: "householdId", label: "Household", format: "ref" },
        { field: "careKind", label: "Kind", format: "badge" },
        { field: "hours", label: "Hours", format: "number" },
        { field: "poolAmount", label: "Pool", format: "currency" },
      ],
    }),
  ],
  intents: [
    defineIntent({
      id: "family.createHousehold",
      label: "Add Household",
      description: "Register a family, kin, or neighbor household in this circle.",
      category: "entity",
      targetEntityId: "family.household",
      includeExtensionTraitFields: true,
      summaryTemplate: "Added household {alias} ({circle})",
      fields: [
        {
          name: "alias",
          label: "Alias",
          type: "string",
          required: true,
          placeholder: "@oak-house",
          hint: "Short handle like @oak-house",
        },
        {
          name: "circle",
          label: "Circle",
          type: "enum",
          required: true,
          options: ["inner-family", "extended-kin", "chosen-kin", "trusted-neighbors", "village-circle"],
          defaultValue: "inner-family",
        },
        {
          name: "stewardAlias",
          label: "Steward",
          type: "string",
          required: true,
          placeholder: "@maya",
        },
        {
          name: "regionTag",
          label: "Area",
          type: "string",
          placeholder: "#north-valley",
        },
        {
          name: "motto",
          label: "Household Note",
          type: "text",
          placeholder: "Optional shared note",
        },
      ],
    }),
    defineIntent({
      id: "family.updateHousehold",
      label: "Update Household",
      description: "Update a household handle, circle ring, steward, area tag, or shared note.",
      category: "entity",
      targetEntityId: "family.household",
      includeExtensionTraitFields: true,
      summaryTemplate: "Updated household {alias}",
      fields: [
        { name: "householdId", label: "Household", type: "ref", refEntity: "family.household", required: true },
        { name: "alias", label: "Alias", type: "string", required: true, placeholder: "@oak-house" },
        {
          name: "circle",
          label: "Circle",
          type: "enum",
          required: true,
          options: ["inner-family", "extended-kin", "chosen-kin", "trusted-neighbors", "village-circle"],
          defaultValue: "inner-family",
        },
        { name: "stewardAlias", label: "Steward", type: "string", required: true, placeholder: "@maya" },
        { name: "regionTag", label: "Area", type: "string", placeholder: "#north-valley" },
        { name: "motto", label: "Household Note", type: "text", placeholder: "Optional shared note" },
      ],
    }),
    defineIntent({
      id: "family.linkMember",
      label: "Link Account",
      description: "Connect an existing Directory @alias account to a household and role.",
      category: "register",
      supportsEffectiveDate: true,
      summaryTemplate: "Linked {contactId} to {householdId} as {kinRole}",
      fields: [
        { name: "contactId", label: "Account", type: "ref", refEntity: "core.contact", required: true },
        { name: "householdId", label: "Household", type: "ref", refEntity: "family.household", required: true },
        {
          name: "kinRole",
          label: "Circle Role",
          type: "enum",
          required: true,
          options: ["steward", "elder", "member", "kin", "neighbor"],
          defaultValue: "member",
        },
        { name: "effectiveDate", label: "Effective Date", type: "date", required: true },
      ],
    }),
    defineIntent({
      id: "family.recordVouch",
      label: "Vouch Household",
      description: "Record a trust vouch from one household to another to strengthen circle standing.",
      category: "register",
      supportsEffectiveDate: true,
      summaryTemplate: "{fromHouseholdId} vouched for {toHouseholdId} (+{weight})",
      fields: [
        {
          name: "fromHouseholdId",
          label: "From Household",
          type: "ref",
          refEntity: "family.household",
          required: true,
        },
        {
          name: "toHouseholdId",
          label: "To Household",
          type: "ref",
          refEntity: "family.household",
          required: true,
        },
        {
          name: "weight",
          label: "Trust Weight",
          type: "integer",
          required: true,
          min: 1,
          max: 10,
          defaultValue: 5,
        },
        { name: "effectiveDate", label: "Vouch Date", type: "date", required: true },
        { name: "reason", label: "Note", type: "string", placeholder: "Reliable childcare & harvest swaps" },
      ],
    }),
    defineIntent({
      id: "family.logCare",
      label: "Log Care",
      description: "Record shared household care hours or pooled contributions without invoicing kin.",
      category: "register",
      targetEntityId: "family.careEntry",
      supportsEffectiveDate: true,
      summaryTemplate: "Logged {careKind} care ({hours}h) for {householdId}",
      fields: [
        { name: "householdId", label: "Household", type: "ref", refEntity: "family.household", required: true },
        { name: "contributorId", label: "Contributor", type: "ref", refEntity: "core.contact" },
        {
          name: "careKind",
          label: "Care Kind",
          type: "enum",
          required: true,
          options: ["meals", "childcare", "elder-care", "upkeep", "shared-pool"],
          defaultValue: "meals",
        },
        { name: "hours", label: "Hours", type: "number", min: 0, step: 0.5, defaultValue: 1 },
        { name: "poolAmount", label: "Pool Amount", type: "currency", min: 0, step: 1, defaultValue: 0 },
        { name: "effectiveDate", label: "Care Date", type: "date", required: true },
        { name: "note", label: "Note", type: "string", placeholder: "Sunday supper prep or garden upkeep" },
      ],
    }),
  ],
  registers: [
    defineRegister({
      id: "family.trustLedger",
      label: "Family Circle & Trust",
      description: "Deterministic household standing derived from linked accounts, vouches, and verified swaps.",
      columns: [
        { key: "householdAlias", label: "Household", format: "text" },
        { key: "circle", label: "Circle", format: "badge" },
        { key: "linkedAccounts", label: "Linked Accounts", format: "number" },
        { key: "vouchesReceived", label: "Vouches", format: "number" },
        { key: "verifiedSwaps", label: "Verified Swaps", format: "number" },
        { key: "trustScore", label: "Trust Score", format: "number" },
        { key: "standing", label: "Standing", format: "badge" },
        { key: "lastDate", label: "Last Activity", format: "date" },
      ],
    }),
    defineRegister({
      id: "family.careLedger",
      label: "Household Care & Pool",
      description: "Deterministic care hours and pooled household contributions folded chronologically.",
      columns: [
        { key: "householdAlias", label: "Household", format: "text" },
        { key: "entries", label: "Entries", format: "number" },
        { key: "careHours", label: "Care Hours", format: "number" },
        { key: "poolTotal", label: "Shared Pool", format: "currency" },
        { key: "standing", label: "Standing", format: "badge" },
        { key: "lastDate", label: "Last Activity", format: "date" },
      ],
    }),
  ],
});

export function reduceTrustLedger(
  sortedEntries: RegisterEntry[],
  entities: Record<string, Record<string, EntityRecord>>,
): RegisterRow[] {
  const buckets = new Map<
    string,
    {
      householdId: string;
      linkedContacts: Set<string>;
      vouchesReceived: number;
      verifiedSwaps: number;
      trustScore: number;
      lastDate: string;
    }
  >();

  for (const entry of sortedEntries) {
    const householdId = String(entry.data.householdId ?? entry.groupKey);
    const kind = String(entry.data.kind ?? "household");

    const state = buckets.get(householdId) ?? {
      householdId,
      linkedContacts: new Set<string>(),
      vouchesReceived: 0,
      verifiedSwaps: 0,
      trustScore: 0,
      lastDate: entry.effectiveDate,
    };

    if (kind === "member") {
      const contactId = String(entry.data.contactId ?? "").trim();
      if (contactId && !state.linkedContacts.has(contactId)) {
        state.linkedContacts.add(contactId);
        state.trustScore += 1;
      }
    } else if (kind === "vouch") {
      const weight = Math.max(0, Number(entry.data.weight ?? 0));
      state.vouchesReceived += 1;
      state.trustScore += weight;
    } else if (kind === "verifiedSwap") {
      state.verifiedSwaps += 1;
      state.trustScore += 2;
    }

    state.lastDate = entry.effectiveDate;
    buckets.set(householdId, state);
  }

  const households = entities["family.household"] ?? {};
  const rows: RegisterRow[] = [];

  for (const [householdId, state] of buckets.entries()) {
    const household = households[householdId];
    const standing = state.trustScore >= 10 ? "Anchor" : state.trustScore >= 4 ? "Trusted" : "New";
    rows.push({
      groupKey: householdId,
      values: {
        householdId,
        householdAlias: String(household?.data.alias ?? householdId),
        circle: String(household?.data.circle ?? "inner-family"),
        linkedAccounts: state.linkedContacts.size,
        vouchesReceived: state.vouchesReceived,
        verifiedSwaps: state.verifiedSwaps,
        trustScore: state.trustScore,
        standing,
        lastDate: state.lastDate,
      },
    });
  }

  return rows.sort((a, b) =>
    String(a.values.householdAlias).localeCompare(String(b.values.householdAlias)),
  );
}

export function reduceCareLedger(
  sortedEntries: RegisterEntry[],
  entities: Record<string, Record<string, EntityRecord>>,
): RegisterRow[] {
  const buckets = new Map<
    string,
    { householdId: string; entries: number; careHours: number; poolTotal: number; lastDate: string }
  >();

  for (const entry of sortedEntries) {
    const householdId = String(entry.data.householdId ?? entry.groupKey);
    const hours = Math.max(0, Number(entry.data.hours ?? 0));
    const poolAmount = Math.max(0, Number(entry.data.poolAmount ?? 0));

    const state = buckets.get(householdId) ?? {
      householdId,
      entries: 0,
      careHours: 0,
      poolTotal: 0,
      lastDate: entry.effectiveDate,
    };

    state.entries += 1;
    state.careHours = Math.round((state.careHours + hours + Number.EPSILON) * 100) / 100;
    state.poolTotal = Math.round((state.poolTotal + poolAmount + Number.EPSILON) * 100) / 100;
    state.lastDate = entry.effectiveDate;
    buckets.set(householdId, state);
  }

  const households = entities["family.household"] ?? {};
  const rows: RegisterRow[] = [];

  for (const [householdId, state] of buckets.entries()) {
    const household = households[householdId];
    const standing = state.entries >= 2 ? "Active" : "Warm";
    rows.push({
      groupKey: householdId,
      values: {
        householdId,
        householdAlias: String(household?.data.alias ?? householdId),
        entries: state.entries,
        careHours: state.careHours,
        poolTotal: state.poolTotal,
        standing,
        lastDate: state.lastDate,
      },
    });
  }

  return rows.sort((a, b) =>
    String(a.values.householdAlias).localeCompare(String(b.values.householdAlias)),
  );
}

export const familyHandler = defineAppHandler(familyApp, {
  appId: "family",
  applyEvent(event, ctx) {
    if (event.intentId === "family.createHousehold") {
      ctx.upsertEntity("family.household", event.id, event.payload, event);
      ctx.emitRegisterEntry("family.trustLedger", event.id, event, {
        kind: "household",
        householdId: event.id,
      });
    } else if (event.intentId === "family.updateHousehold") {
      const householdId = String(event.payload.householdId ?? "");
      if (!householdId || !ctx.entities["family.household"]?.[householdId]) return;
      const { householdId: _id, ...patch } = event.payload;
      ctx.upsertEntity("family.household", householdId, patch, event);
    } else if (event.intentId === "family.linkMember") {
      const contactId = String(event.payload.contactId ?? "");
      const householdId = String(event.payload.householdId ?? "");
      const kinRole = String(event.payload.kinRole ?? "member");
      if (!contactId || !householdId) return;
      if (ctx.entities["core.contact"]?.[contactId]) {
        ctx.upsertEntity(
          "core.contact",
          contactId,
          { householdRef: householdId, kinRole },
          event,
        );
      }
      ctx.emitRegisterEntry("family.trustLedger", householdId, event, {
        kind: "member",
        householdId,
        contactId,
        kinRole,
      });
    } else if (event.intentId === "family.recordVouch") {
      const fromHouseholdId = String(event.payload.fromHouseholdId ?? "");
      const toHouseholdId = String(event.payload.toHouseholdId ?? "");
      if (!fromHouseholdId || !toHouseholdId || fromHouseholdId === toHouseholdId) return;
      ctx.emitRegisterEntry("family.trustLedger", toHouseholdId, event, {
        kind: "vouch",
        householdId: toHouseholdId,
        fromHouseholdId,
        toHouseholdId,
        weight: Number(event.payload.weight ?? 5),
        reason: String(event.payload.reason ?? ""),
      });
    } else if (event.intentId === "family.logCare") {
      const householdId = String(event.payload.householdId ?? "");
      if (!householdId) return;
      const hours = Math.max(0, Number(event.payload.hours ?? 0));
      const poolAmount = Math.max(0, Number(event.payload.poolAmount ?? 0));
      ctx.upsertEntity(
        "family.careEntry",
        event.id,
        {
          ...event.payload,
          hours,
          poolAmount,
        },
        event,
      );
      ctx.emitRegisterEntry("family.careLedger", householdId, event, {
        householdId,
        contributorId: String(event.payload.contributorId ?? ""),
        careKind: String(event.payload.careKind ?? "meals"),
        hours,
        poolAmount,
      });
    }
  },
  reduceRegister(registerId, sortedEntries, entities) {
    if (registerId === "family.trustLedger") {
      return reduceTrustLedger(sortedEntries, entities);
    }
    if (registerId === "family.careLedger") {
      return reduceCareLedger(sortedEntries, entities);
    }
    return [];
  },
});

export const familyPackage = defineAppPackage({
  def: familyApp,
  handler: familyHandler,
  seedIntents: [
    {
      intentId: "family.createHousehold",
      effectiveDate: "2026-01-05",
      payload: {
        __eventId: "hh-oak",
        alias: "@oak-house",
        circle: "inner-family",
        stewardAlias: "@maya",
        regionTag: "#north-valley",
        motto: "Sourdough oven, tool shed, and Sunday potluck hosts.",
      },
    },
    {
      intentId: "family.createHousehold",
      effectiveDate: "2026-01-05",
      payload: {
        __eventId: "hh-river",
        alias: "@river-house",
        circle: "extended-kin",
        stewardAlias: "@liam",
        regionTag: "#riverbend",
        motto: "Apple orchard, pantry preserves, and seasonal crates.",
      },
    },
    {
      intentId: "family.createHousehold",
      effectiveDate: "2026-01-06",
      payload: {
        __eventId: "hh-cedar",
        alias: "@cedar-house",
        circle: "trusted-neighbors",
        stewardAlias: "@nora",
        regionTag: "#cedar-lane",
        motto: "Sewing, coat mending, and herb garden sharing.",
      },
    },
    {
      intentId: "core.createContact",
      effectiveDate: "2026-01-06",
      payload: {
        __eventId: "acct-maya",
        alias: "@maya",
        email: "maya@oak-house.example",
        type: "partner",
        notes: "Steward of @oak-house.",
      },
    },
    {
      intentId: "core.createContact",
      effectiveDate: "2026-01-06",
      payload: {
        __eventId: "acct-liam",
        alias: "@liam",
        email: "liam@river-house.example",
        type: "partner",
        notes: "Steward of @river-house.",
      },
    },
    {
      intentId: "core.createContact",
      effectiveDate: "2026-01-06",
      payload: {
        __eventId: "acct-nora",
        alias: "@nora",
        email: "nora@cedar-house.example",
        type: "partner",
        notes: "Steward of @cedar-house.",
      },
    },
    {
      intentId: "family.linkMember",
      effectiveDate: "2026-01-07",
      payload: {
        contactId: "acct-maya",
        householdId: "hh-oak",
        kinRole: "steward",
        effectiveDate: "2026-01-07",
      },
    },
    {
      intentId: "family.linkMember",
      effectiveDate: "2026-01-07",
      payload: {
        contactId: "acct-liam",
        householdId: "hh-river",
        kinRole: "steward",
        effectiveDate: "2026-01-07",
      },
    },
    {
      intentId: "family.linkMember",
      effectiveDate: "2026-01-07",
      payload: {
        contactId: "acct-nora",
        householdId: "hh-cedar",
        kinRole: "steward",
        effectiveDate: "2026-01-07",
      },
    },
    {
      intentId: "family.recordVouch",
      effectiveDate: "2026-01-08",
      payload: {
        fromHouseholdId: "hh-oak",
        toHouseholdId: "hh-river",
        weight: 5,
        effectiveDate: "2026-01-08",
        reason: "Always reliable with orchard shares and rides.",
      },
    },
    {
      intentId: "family.recordVouch",
      effectiveDate: "2026-01-09",
      payload: {
        fromHouseholdId: "hh-river",
        toHouseholdId: "hh-oak",
        weight: 5,
        effectiveDate: "2026-01-09",
        reason: "Anchor family hosts for gatherings and shared tools.",
      },
    },
    {
      intentId: "family.recordVouch",
      effectiveDate: "2026-01-10",
      payload: {
        fromHouseholdId: "hh-oak",
        toHouseholdId: "hh-cedar",
        weight: 4,
        effectiveDate: "2026-01-10",
        reason: "Trusted neighbor for winter mending and pet care.",
      },
    },
    {
      intentId: "family.logCare",
      effectiveDate: "2026-01-11",
      payload: {
        __eventId: "care-oak-meals",
        householdId: "hh-oak",
        contributorId: "acct-maya",
        careKind: "meals",
        hours: 3,
        poolAmount: 45,
        effectiveDate: "2026-01-11",
        note: "Shared Sunday supper prep and bulk pantry refill.",
      },
    },
    {
      intentId: "family.logCare",
      effectiveDate: "2026-01-12",
      payload: {
        __eventId: "care-river-upkeep",
        householdId: "hh-river",
        contributorId: "acct-liam",
        careKind: "upkeep",
        hours: 2.5,
        poolAmount: 0,
        effectiveDate: "2026-01-12",
        note: "Orchard winter pruning and shed roof check.",
      },
    },
  ],
});

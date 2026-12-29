/**
 * App: Family Barter & Mutual Credit Ledger
 * Built on top of `family`: extends `family.household` with `barter.trader`,
 * optionally extends `inventory.product` with `barter.tradableItem`,
 * manages offers/wants and swaps, and cross-posts verified swaps into `family.trustLedger`.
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

export const barterApp = defineApp({
  id: "barter",
  version: "0.2.0",
  label: "Family Barter",
  description: "Direct goods/skills swaps and a zero-sum mutual-credit ledger built on top of Family Circles.",
  category: "community",
  scope: {
    claimedShells: ["barter"],
    optionalBridges: ["inventory","chat"],
  },
  dependencies: ["core", "family"],
  uiModuleUrl: "/apps/barter-ui.js",
  capabilities: {
    emitRegisters: ["family.trustLedger"],
  },
  traits: [
    defineTrait({
      id: "barter.trader",
      label: "Barter Trader",
      description: "Adds mutual-credit limit and barter availability onto households.",
      fields: [
        {
          name: "barterCreditLimit",
          label: "Mutual Credit Limit",
          type: "number",
          min: 0,
          step: 1,
          defaultValue: 100,
        },
        {
          name: "barterAvailability",
          label: "Barter Status",
          type: "enum",
          options: ["available", "selective", "paused"],
          defaultValue: "available",
        },
      ],
      listColumns: [
        { field: "barterCreditLimit", label: "Credit Limit", format: "number" },
        { field: "barterAvailability", label: "Barter Status", format: "badge" },
      ],
    }),
    defineTrait({
      id: "barter.tradableItem",
      label: "Tradable Item",
      description: "Optional barter credit valuation for inventory items when Items & Stock is installed.",
      fields: [
        {
          name: "barterPoints",
          label: "Barter Credits",
          type: "number",
          min: 0,
          step: 1,
        },
      ],
      listColumns: [{ field: "barterPoints", label: "Barter Credits", format: "number" }],
    }),
  ],
  traitExtensions: [
    {
      targetEntityId: "family.household",
      traitId: "barter.trader",
    },
    {
      targetEntityId: "inventory.product",
      traitId: "barter.tradableItem",
      optional: true,
    },
  ],
  entities: [
    defineEntity({
      id: "barter.listing",
      label: "Listing",
      pluralLabel: "Barter Board",
      description: "Offers and wants posted by households for direct swaps or mutual credit.",
      titleField: "alias",
      viewMode: "board",
      traits: ["core.aliased", "core.timestamped", "core.commentable"],
      createIntentId: "barter.createListing",
      actionIntentIds: ["barter.proposeSwap"],
      fields: [
        { name: "householdId", label: "Household", type: "ref", refEntity: "family.household", required: true },
        {
          name: "listingType",
          label: "Type",
          type: "enum",
          required: true,
          options: ["offer", "want"],
          defaultValue: "offer",
        },
        {
          name: "category",
          label: "Category",
          type: "enum",
          required: true,
          options: ["produce", "crafts", "tools", "skills", "care"],
          defaultValue: "produce",
        },
        { name: "quantity", label: "Quantity", type: "number", required: true, min: 0.5, step: 0.5, defaultValue: 1 },
        {
          name: "unit",
          label: "Unit",
          type: "enum",
          required: true,
          options: ["basket", "loaf", "hour", "item", "jar", "session"],
          defaultValue: "item",
        },
        {
          name: "creditValue",
          label: "Mutual Credits",
          type: "number",
          required: true,
          min: 0,
          step: 1,
          defaultValue: 10,
        },
        { name: "seekingNote", label: "Seeking / Details", type: "text", placeholder: "Open to honey, preserves, or tool loans" },
        {
          name: "status",
          label: "Status",
          type: "enum",
          options: ["available", "fulfilled", "paused"],
          defaultValue: "available",
        },
      ],
      listColumns: [
        { field: "alias", label: "Listing", format: "text" },
        { field: "listingType", label: "Type", format: "badge" },
        { field: "householdId", label: "Household", format: "ref" },
        { field: "category", label: "Category", format: "badge" },
        { field: "quantity", label: "Qty", format: "number" },
        { field: "creditValue", label: "Credits", format: "number" },
        { field: "status", label: "Status", format: "badge" },
      ],
    }),
    defineEntity({
      id: "barter.swap",
      label: "Swap",
      pluralLabel: "Swaps",
      description: "Proposed and completed exchanges between households, with optional mutual-credit balance.",
      titleField: "swapCode",
      navHidden: true,
      traits: ["core.timestamped", "core.commentable"],
      createIntentId: "barter.proposeSwap",
      actionIntentIds: ["barter.settleSwap"],
      rowActionIntents: [
        {
          intentId: "barter.settleSwap",
          refField: "swapId",
          whenField: "status",
          whenValue: "proposed",
        },
      ],
      fields: [
        { name: "swapCode", label: "Swap #", type: "string", required: true, placeholder: "SWP-103" },
        { name: "listingId", label: "Listing", type: "ref", refEntity: "barter.listing" },
        {
          name: "fromHouseholdId",
          label: "Offering Household",
          type: "ref",
          refEntity: "family.household",
          required: true,
        },
        {
          name: "toHouseholdId",
          label: "Receiving Household",
          type: "ref",
          refEntity: "family.household",
          required: true,
        },
        {
          name: "offeredSummary",
          label: "Offered Goods / Skill",
          type: "string",
          required: true,
          placeholder: "2 loaves sourdough",
        },
        {
          name: "receivedSummary",
          label: "Returned Goods / Skill",
          type: "string",
          placeholder: "1 basket apples",
        },
        {
          name: "creditTransfer",
          label: "Mutual Credits",
          type: "number",
          required: true,
          min: 0,
          step: 1,
          defaultValue: 0,
          hint: "Credits earned by the offering household and spent by the receiving household",
        },
        {
          name: "status",
          label: "Status",
          type: "enum",
          options: ["proposed", "completed", "cancelled"],
          defaultValue: "proposed",
        },
      ],
      listColumns: [
        { field: "swapCode", label: "Swap #", format: "text" },
        { field: "fromHouseholdId", label: "Offering", format: "ref" },
        { field: "toHouseholdId", label: "Receiving", format: "ref" },
        { field: "offeredSummary", label: "Offered", format: "text" },
        { field: "receivedSummary", label: "Returned", format: "text" },
        { field: "creditTransfer", label: "Credits", format: "number" },
        { field: "status", label: "Status", format: "badge" },
      ],
    }),
  ],
  intents: [
    defineIntent({
      id: "barter.createListing",
      label: "Post Listing",
      description: "Share something your household can offer or needs from the circle.",
      category: "entity",
      feedVisibility: "card",
      targetEntityId: "barter.listing",
      summaryTemplate: "Listed {listingType} {alias} ({quantity} {unit}, {creditValue} cr)",
      fields: [
        {
          name: "alias",
          label: "Listing Tag",
          type: "string",
          required: true,
          placeholder: "#sourdough-loaves",
          hint: "Short tag like #sourdough-loaves",
        },
        { name: "householdId", label: "Household", type: "ref", refEntity: "family.household", required: true },
        {
          name: "listingType",
          label: "Type",
          type: "enum",
          required: true,
          options: ["offer", "want"],
          defaultValue: "offer",
        },
        {
          name: "category",
          label: "Category",
          type: "enum",
          required: true,
          options: ["produce", "crafts", "tools", "skills", "care"],
          defaultValue: "produce",
        },
        { name: "quantity", label: "Quantity", type: "number", required: true, min: 0.5, step: 0.5, defaultValue: 1 },
        {
          name: "unit",
          label: "Unit",
          type: "enum",
          required: true,
          options: ["basket", "loaf", "hour", "item", "jar", "session"],
          defaultValue: "item",
        },
        {
          name: "creditValue",
          label: "Mutual Credits",
          type: "number",
          required: true,
          min: 0,
          step: 1,
          defaultValue: 10,
        },
        { name: "seekingNote", label: "Seeking / Details", type: "text", placeholder: "Details or preferred trade" },
      ],
    }),
    defineIntent({
      id: "barter.updateListing",
      label: "Update Listing",
      description: "Update a barter listing tag, type, quantity, credit value, status, or details.",
      category: "entity",
      feedVisibility: "quiet",
      targetEntityId: "barter.listing",
      summaryTemplate: "Updated listing {alias} ({status})",
      fields: [
        { name: "listingId", label: "Listing", type: "ref", refEntity: "barter.listing", required: true },
        { name: "alias", label: "Listing Tag", type: "string", required: true, placeholder: "#sourdough-loaves" },
        {
          name: "listingType",
          label: "Type",
          type: "enum",
          required: true,
          options: ["offer", "want"],
          defaultValue: "offer",
        },
        {
          name: "category",
          label: "Category",
          type: "enum",
          required: true,
          options: ["produce", "crafts", "tools", "skills", "care"],
          defaultValue: "produce",
        },
        { name: "quantity", label: "Quantity", type: "number", required: true, min: 0.5, step: 0.5, defaultValue: 1 },
        {
          name: "unit",
          label: "Unit",
          type: "enum",
          required: true,
          options: ["basket", "loaf", "hour", "item", "jar", "session"],
          defaultValue: "item",
        },
        { name: "creditValue", label: "Mutual Credits", type: "number", required: true, min: 0, step: 1, defaultValue: 10 },
        {
          name: "status",
          label: "Status",
          type: "enum",
          required: true,
          options: ["available", "fulfilled", "paused"],
          defaultValue: "available",
        },
        { name: "seekingNote", label: "Seeking / Details", type: "text", placeholder: "Details or preferred trade" },
      ],
    }),
    defineIntent({
      id: "barter.proposeSwap",
      label: "Propose Swap",
      description: "Propose a direct trade or mutual-credit exchange between two households.",
      category: "entity",
      targetEntityId: "barter.swap",
      supportsEffectiveDate: true,
      summaryTemplate: "Proposed swap {swapCode}: {fromHouseholdId} → {toHouseholdId} ({creditTransfer} cr)",
      fields: [
        { name: "swapCode", label: "Swap #", type: "string", required: true, placeholder: "SWP-103" },
        { name: "listingId", label: "Listing", type: "ref", refEntity: "barter.listing" },
        {
          name: "fromHouseholdId",
          label: "Offering Household",
          type: "ref",
          refEntity: "family.household",
          required: true,
        },
        {
          name: "toHouseholdId",
          label: "Receiving Household",
          type: "ref",
          refEntity: "family.household",
          required: true,
        },
        {
          name: "offeredSummary",
          label: "Offered Goods / Skill",
          type: "string",
          required: true,
          placeholder: "2 crates apples",
        },
        {
          name: "receivedSummary",
          label: "Returned Goods / Skill",
          type: "string",
          placeholder: "1 sourdough loaf (optional)",
        },
        {
          name: "creditTransfer",
          label: "Mutual Credits",
          type: "number",
          required: true,
          min: 0,
          step: 1,
          defaultValue: 0,
        },
        { name: "effectiveDate", label: "Proposal Date", type: "date", required: true },
      ],
    }),
    defineIntent({
      id: "barter.settleSwap",
      label: "Settle Swap",
      description: "Complete or cancel a proposed swap. Completed swaps update both mutual-credit and trust ledgers.",
      category: "register",
      supportsEffectiveDate: true,
      summaryTemplate: "Marked swap {swapId} {outcome}",
      fields: [
        { name: "swapId", label: "Swap", type: "ref", refEntity: "barter.swap", required: true },
        {
          name: "outcome",
          label: "Outcome",
          type: "enum",
          required: true,
          options: ["completed", "cancelled"],
          defaultValue: "completed",
        },
        {
          name: "markListingFulfilled",
          label: "Listing Status",
          type: "enum",
          options: ["keep-open", "mark-fulfilled"],
          defaultValue: "keep-open",
        },
        { name: "effectiveDate", label: "Settlement Date", type: "date", required: true },
        { name: "note", label: "Note", type: "string", placeholder: "Handed off at the porch" },
      ],
    }),
  ],
  registers: [
    defineRegister({
      id: "barter.tradeLedger",
      label: "Mutual Credit & Swaps",
      description: "Zero-sum mutual-credit balance and completed swap counts per household.",
      columns: [
        { key: "householdAlias", label: "Household", format: "text" },
        { key: "completedSwaps", label: "Swaps", format: "number" },
        { key: "creditsEarned", label: "Earned", format: "number" },
        { key: "creditsSpent", label: "Spent", format: "number" },
        { key: "netCredits", label: "Net Balance", format: "number" },
        { key: "creditLimit", label: "Limit", format: "number" },
        { key: "standing", label: "Standing", format: "badge" },
        { key: "lastDate", label: "Last Swap", format: "date" },
      ],
    }),
  ],
});

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function reduceTradeLedger(
  sortedEntries: RegisterEntry[],
  entities: Record<string, Record<string, EntityRecord>>,
): RegisterRow[] {
  const buckets = new Map<
    string,
    {
      householdId: string;
      completedSwaps: number;
      creditsEarned: number;
      creditsSpent: number;
      lastDate: string;
    }
  >();

  for (const entry of sortedEntries) {
    const householdId = String(entry.data.householdId ?? entry.groupKey);
    const earned = Number(entry.data.earned ?? 0);
    const spent = Number(entry.data.spent ?? 0);

    const state = buckets.get(householdId) ?? {
      householdId,
      completedSwaps: 0,
      creditsEarned: 0,
      creditsSpent: 0,
      lastDate: entry.effectiveDate,
    };

    state.completedSwaps += 1;
    state.creditsEarned += earned;
    state.creditsSpent += spent;
    state.lastDate = entry.effectiveDate;
    buckets.set(householdId, state);
  }

  const households = entities["family.household"] ?? {};
  const rows: RegisterRow[] = [];

  for (const [householdId, state] of buckets.entries()) {
    const household = households[householdId];
    const netCredits = round2(state.creditsEarned - state.creditsSpent);
    const rawLimit = household?.data.barterCreditLimit;
    const creditLimit = rawLimit !== undefined && rawLimit !== null ? Number(rawLimit) : 100;

    let standing = "Balanced";
    if (netCredits < -creditLimit) {
      standing = "Over Limit";
    } else if (netCredits > 0) {
      standing = "Surplus";
    } else if (netCredits < 0) {
      standing = "Using Credit";
    }

    rows.push({
      groupKey: householdId,
      values: {
        householdId,
        householdAlias: String(household?.data.alias ?? householdId),
        completedSwaps: state.completedSwaps,
        creditsEarned: round2(state.creditsEarned),
        creditsSpent: round2(state.creditsSpent),
        netCredits,
        creditLimit,
        standing,
        lastDate: state.lastDate,
      },
    });
  }

  return rows.sort((a, b) =>
    String(a.values.householdAlias).localeCompare(String(b.values.householdAlias)),
  );
}

export const barterHandler = defineAppHandler(barterApp, {
  appId: "barter",
  applyEvent(event, ctx) {
    if (event.intentId === "barter.createListing") {
      ctx.upsertEntity(
        "barter.listing",
        event.id,
        { ...event.payload, status: "available" },
        event,
      );
    } else if (event.intentId === "barter.updateListing") {
      const listingId = String(event.payload.listingId ?? "");
      if (!listingId || !ctx.entities["barter.listing"]?.[listingId]) return;
      const { listingId: _id, ...patch } = event.payload;
      ctx.upsertEntity("barter.listing", listingId, patch, event);
    } else if (event.intentId === "barter.proposeSwap") {
      ctx.upsertEntity(
        "barter.swap",
        event.id,
        { ...event.payload, status: "proposed" },
        event,
      );
    } else if (event.intentId === "barter.settleSwap") {
      const swapId = String(event.payload.swapId ?? "");
      const outcome = String(event.payload.outcome ?? "completed");
      const markListingFulfilled = String(event.payload.markListingFulfilled ?? "keep-open");
      const swap = ctx.entities["barter.swap"]?.[swapId];
      if (!swap || swap.data.status !== "proposed") return;

      ctx.upsertEntity(
        "barter.swap",
        swapId,
        {
          status: outcome,
          settledDate: event.effectiveDate,
          ...(event.payload.note ? { note: event.payload.note } : {}),
        },
        event,
      );

      if (outcome === "completed") {
        const listingId = String(swap.data.listingId ?? "");
        if (markListingFulfilled === "mark-fulfilled" && listingId && ctx.entities["barter.listing"]?.[listingId]) {
          ctx.upsertEntity("barter.listing", listingId, { status: "fulfilled" }, event);
        }

        const fromId = String(swap.data.fromHouseholdId ?? "");
        const toId = String(swap.data.toHouseholdId ?? "");
        const credits = Math.max(0, Number(swap.data.creditTransfer ?? 0));
        const swapCode = String(swap.data.swapCode ?? "");

        if (fromId && toId && fromId !== toId) {
          ctx.emitRegisterEntry("barter.tradeLedger", fromId, event, {
            householdId: fromId,
            earned: credits,
            spent: 0,
            swapCode,
          });
          ctx.emitRegisterEntry("barter.tradeLedger", toId, event, {
            householdId: toId,
            earned: 0,
            spent: credits,
            swapCode,
          });

          // Cross-app composition: post verified swap reputation into family.trustLedger
          ctx.emitRegisterEntry("family.trustLedger", fromId, event, {
            kind: "verifiedSwap",
            householdId: fromId,
            swapId,
          });
          ctx.emitRegisterEntry("family.trustLedger", toId, event, {
            kind: "verifiedSwap",
            householdId: toId,
            swapId,
          });
        }
      }
    }
  },
  reduceRegister(registerId, sortedEntries, entities) {
    if (registerId === "barter.tradeLedger") {
      return reduceTradeLedger(sortedEntries, entities);
    }
    return [];
  },
});

export const barterPackage = defineAppPackage({
  def: barterApp,
  handler: barterHandler,
  seedIntents: [
    {
      intentId: "barter.createListing",
      effectiveDate: "2026-01-13",
      payload: {
        __eventId: "list-sourdough",
        alias: "#sourdough-loaves",
        householdId: "hh-oak",
        listingType: "offer",
        category: "produce",
        quantity: 3,
        unit: "loaf",
        creditValue: 12,
        seekingNote: "Fresh country loaves out Saturday morning. Happy to trade for apples, eggs, or mending.",
      },
    },
    {
      intentId: "barter.createListing",
      effectiveDate: "2026-01-14",
      payload: {
        __eventId: "list-apples",
        alias: "#honeycrisp-crates",
        householdId: "hh-river",
        listingType: "offer",
        category: "produce",
        quantity: 4,
        unit: "basket",
        creditValue: 18,
        seekingNote: "Picked crisp from the south row. Open to baked goods or mutual credits.",
      },
    },
    {
      intentId: "barter.createListing",
      effectiveDate: "2026-01-15",
      payload: {
        __eventId: "list-mending",
        alias: "#coat-mending",
        householdId: "hh-cedar",
        listingType: "offer",
        category: "skills",
        quantity: 2,
        unit: "hour",
        creditValue: 20,
        seekingNote: "Heavy denim patches, wool darning, and zipper fixes.",
      },
    },
    {
      intentId: "barter.createListing",
      effectiveDate: "2026-01-16",
      payload: {
        __eventId: "list-ladder",
        alias: "#extension-ladder",
        householdId: "hh-oak",
        listingType: "want",
        category: "tools",
        quantity: 1,
        unit: "session",
        creditValue: 10,
        seekingNote: "Need a 20ft ladder for one afternoon to clear gutters before the rain.",
      },
    },
    {
      intentId: "barter.proposeSwap",
      effectiveDate: "2026-01-17",
      payload: {
        __eventId: "swap-101",
        swapCode: "SWP-101",
        listingId: "list-apples",
        fromHouseholdId: "hh-river",
        toHouseholdId: "hh-oak",
        offeredSummary: "1 basket honeycrisp apples",
        receivedSummary: "1 sourdough loaf",
        creditTransfer: 6,
        effectiveDate: "2026-01-17",
      },
    },
    {
      intentId: "barter.settleSwap",
      effectiveDate: "2026-01-18",
      payload: {
        swapId: "swap-101",
        outcome: "completed",
        markListingFulfilled: "keep-open",
        effectiveDate: "2026-01-18",
        note: "Dropped off at the porch after the weekend bake.",
      },
    },
    {
      intentId: "barter.proposeSwap",
      effectiveDate: "2026-01-19",
      payload: {
        __eventId: "swap-102",
        swapCode: "SWP-102",
        listingId: "list-mending",
        fromHouseholdId: "hh-cedar",
        toHouseholdId: "hh-river",
        offeredSummary: "1 hour wool coat mending",
        receivedSummary: "2 jars apple butter",
        creditTransfer: 10,
        effectiveDate: "2026-01-19",
      },
    },
  ],
});

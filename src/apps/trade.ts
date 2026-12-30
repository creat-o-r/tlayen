/**
 * App: Trade & Mutual Credit Clearing Core
 * Counterparty-agnostic listings, bilateral exchanges, dispute resolution,
 * strict zero-sum mutual-credit clearing, and reliability ledger.
 * Uses polymorphic `refTrait: "trade.participant"` so core.contact, family.household,
 * friends.circle, tribal.clan, and business.unit can all trade with zero hard coupling.
 */

import { defineAppHandler, type AppRuntimeHandler } from "../kernel/engine";
import { normalizeHandle } from "../kernel/identity";
import {
  defineApp,
  defineEntity,
  defineIntent,
  defineRegister,
  defineShell,
  defineTrait,
  type EntityRecord,
  type RegisterEntry,
  type RegisterRow,
} from "../kernel/ir";
import { defineAppPackage } from "../kernel/registry";

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function findParticipantRecord(
  entities: Record<string, Record<string, EntityRecord>>,
  participantId: string,
): EntityRecord | undefined {
  for (const bucket of Object.values(entities)) {
    const rec = bucket[participantId];
    if (rec) return rec;
  }
  return undefined;
}

export const tradeApp = defineApp({
  id: "trade",
  version: "0.2.0",
  label: "Trade & Mutual Credit",
  description: "Counterparty-agnostic listings, swaps, disputes, and a zero-sum clearing ledger across any domain core.",
  category: "trade",
  scope: {
    claimedShells: ["market"],
    polymorphicTraits: ["trade.participant"],
    optionalBridges: ["business","family","friends","inventory","tribal"],
  },
  dependencies: ["core"],
  uiModuleUrl: "/apps/trade-ui.js",
  capabilities: {
    emitRegisters: ["family.trustLedger"],
  },
  traits: [
    defineTrait({
      id: "trade.participant",
      label: "Trade Participant",
      description: "Enables any account, household, circle, clan, or operating unit to trade on the clearing ledger.",
      fields: [
        {
          name: "tradeCreditLimit",
          label: "Trade Credit Limit",
          type: "number",
          min: 0,
          step: 1,
          defaultValue: 100,
        },
        {
          name: "tradeStatus",
          label: "Trade Status",
          type: "enum",
          options: ["available", "selective", "paused"],
          defaultValue: "available",
        },
        {
          name: "preferredUnit",
          label: "Preferred Unit",
          type: "enum",
          options: ["credits", "hours", "goods"],
          defaultValue: "credits",
        },
      ],
      listColumns: [
        { field: "tradeCreditLimit", label: "Trade Limit", format: "number" },
        { field: "tradeStatus", label: "Trade Status", format: "badge" },
      ],
    }),
    defineTrait({
      id: "trade.tradableItem",
      label: "Tradable Valuation",
      description: "Optional mutual-credit or hour valuation for inventory items and shared commons.",
      fields: [
        { name: "tradePoints", label: "Trade Value", type: "number", min: 0, step: 1 },
        { name: "tradeUnit", label: "Trade Unit", type: "enum", options: ["credits", "hours"], defaultValue: "credits" },
      ],
      listColumns: [{ field: "tradePoints", label: "Trade Value", format: "number" }],
    }),
  ],
  traitExtensions: [
    { targetEntityId: "core.contact", traitId: "trade.participant" },
    { targetEntityId: "family.household", traitId: "trade.participant", optional: true },
    { targetEntityId: "friends.circle", traitId: "trade.participant", optional: true },
    { targetEntityId: "tribal.clan", traitId: "trade.participant", optional: true },
    { targetEntityId: "business.unit", traitId: "trade.participant", optional: true },
    { targetEntityId: "inventory.product", traitId: "trade.tradableItem", optional: true },
    { targetEntityId: "tribal.commons", traitId: "trade.tradableItem", optional: true },
  ],
  entities: [
    defineEntity({
      id: "trade.listing",
      label: "Listing",
      pluralLabel: "Trade Board",
      description: "Offers and wants posted by any trade participant across contacts, households, clans, or business units.",
      titleField: "alias",
      viewMode: "board",
      traits: ["core.aliased", "core.timestamped", "core.commentable"],
      createIntentId: "trade.createListing",
      actionIntentIds: ["trade.proposeExchange"],
      fields: [
        {
          name: "participantRef",
          label: "Counterparty",
          type: "ref",
          refTrait: "trade.participant",
          required: true,
        },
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
          options: ["goods", "produce", "crafts", "tools", "skills", "services", "commons"],
          defaultValue: "goods",
        },
        { name: "quantity", label: "Quantity", type: "number", required: true, min: 0.5, step: 0.5, defaultValue: 1 },
        {
          name: "unit",
          label: "Unit",
          type: "enum",
          required: true,
          options: ["unit", "basket", "hour", "session", "lot", "kg"],
          defaultValue: "unit",
        },
        { name: "creditValue", label: "Credit Value", type: "number", required: true, min: 0, step: 1, defaultValue: 10 },
        {
          name: "creditUnit",
          label: "Clearing Unit",
          type: "enum",
          required: true,
          options: ["credits", "hours"],
          defaultValue: "credits",
        },
        { name: "details", label: "Details", type: "text", placeholder: "Terms, availability, or preferred return" },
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
        { field: "participantRef", label: "Counterparty", format: "ref" },
        { field: "category", label: "Category", format: "badge" },
        { field: "creditValue", label: "Value", format: "number" },
        { field: "creditUnit", label: "Unit", format: "badge" },
        { field: "status", label: "Status", format: "badge" },
      ],
    }),
    defineEntity({
      id: "trade.exchange",
      label: "Exchange",
      pluralLabel: "Exchanges",
      description: "Bilateral swaps and mutual-credit transfers with acceptance, settlement, and dispute states.",
      titleField: "exchangeCode",
      navHidden: true,
      traits: ["core.timestamped", "core.commentable"],
      createIntentId: "trade.proposeExchange",
      actionIntentIds: [
        "trade.acceptExchange",
        "trade.settleExchange",
        "trade.flagDispute",
        "trade.resolveDispute",
      ],
      fields: [
        { name: "exchangeCode", label: "Exchange #", type: "string", required: true, placeholder: "TRD-103" },
        { name: "listingRef", label: "Listing", type: "ref", refEntity: "trade.listing" },
        { name: "fromRef", label: "Offering", type: "ref", refTrait: "trade.participant", required: true },
        { name: "toRef", label: "Receiving", type: "ref", refTrait: "trade.participant", required: true },
        { name: "offeredSummary", label: "Offered", type: "string", required: true },
        { name: "returnedSummary", label: "Returned", type: "string" },
        {
          name: "creditUnit",
          label: "Clearing Unit",
          type: "enum",
          required: true,
          options: ["credits", "hours"],
          defaultValue: "credits",
        },
        { name: "creditTransfer", label: "Credit Transfer", type: "number", required: true, min: 0, step: 1, defaultValue: 0 },
        {
          name: "status",
          label: "Status",
          type: "enum",
          options: ["proposed", "accepted", "completed", "disputed", "cancelled"],
          defaultValue: "proposed",
        },
        { name: "disputeReason", label: "Dispute Reason", type: "string" },
        { name: "resolutionNote", label: "Resolution Note", type: "string" },
      ],
      listColumns: [
        { field: "exchangeCode", label: "Exchange #", format: "text" },
        { field: "fromRef", label: "Offering", format: "ref" },
        { field: "toRef", label: "Receiving", format: "ref" },
        { field: "creditTransfer", label: "Transfer", format: "number" },
        { field: "creditUnit", label: "Unit", format: "badge" },
        { field: "status", label: "Status", format: "badge" },
      ],
    }),
  ],
  intents: [
    defineIntent({
      id: "trade.createListing",
      label: "Post Listing",
      description: "Publish an offer or want on the counterparty-agnostic Trade Board.",
      category: "entity",
      feedVisibility: "card",
      targetEntityId: "trade.listing",
      summaryTemplate: "Listed {listingType} {alias} ({creditValue} {creditUnit})",
      fields: [
        { name: "alias", label: "Listing Tag", type: "string", required: true, placeholder: "#cedar-crates" },
        { name: "participantRef", label: "Counterparty", type: "ref", refTrait: "trade.participant", required: true },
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
          options: ["goods", "produce", "crafts", "tools", "skills", "services", "commons"],
          defaultValue: "goods",
        },
        { name: "quantity", label: "Quantity", type: "number", required: true, min: 0.5, step: 0.5, defaultValue: 1 },
        {
          name: "unit",
          label: "Unit",
          type: "enum",
          required: true,
          options: ["unit", "basket", "hour", "session", "lot", "kg"],
          defaultValue: "unit",
        },
        { name: "creditValue", label: "Credit Value", type: "number", required: true, min: 0, step: 1, defaultValue: 10 },
        {
          name: "creditUnit",
          label: "Clearing Unit",
          type: "enum",
          required: true,
          options: ["credits", "hours"],
          defaultValue: "credits",
        },
        { name: "details", label: "Details", type: "text", placeholder: "Terms or preferred trade" },
      ],
    }),
    defineIntent({
      id: "trade.updateListing",
      label: "Update Listing",
      description: "Update a trade listing tag, type, category, quantity, clearing value, status, or details.",
      category: "entity",
      feedVisibility: "quiet",
      targetEntityId: "trade.listing",
      summaryTemplate: "Updated trade listing {alias} ({status})",
      fields: [
        { name: "listingId", label: "Listing", type: "ref", refEntity: "trade.listing", required: true },
        { name: "alias", label: "Listing Tag", type: "string", required: true, placeholder: "#cedar-crates" },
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
          options: ["goods", "produce", "crafts", "tools", "skills", "services", "commons"],
          defaultValue: "goods",
        },
        { name: "quantity", label: "Quantity", type: "number", required: true, min: 0.5, step: 0.5, defaultValue: 1 },
        {
          name: "unit",
          label: "Unit",
          type: "enum",
          required: true,
          options: ["unit", "basket", "hour", "session", "lot", "kg"],
          defaultValue: "unit",
        },
        { name: "creditValue", label: "Credit Value", type: "number", required: true, min: 0, step: 1, defaultValue: 10 },
        {
          name: "creditUnit",
          label: "Clearing Unit",
          type: "enum",
          required: true,
          options: ["credits", "hours"],
          defaultValue: "credits",
        },
        {
          name: "status",
          label: "Status",
          type: "enum",
          required: true,
          options: ["available", "fulfilled", "paused"],
          defaultValue: "available",
        },
        { name: "details", label: "Details", type: "text", placeholder: "Terms or preferred trade" },
      ],
    }),
    defineIntent({
      id: "trade.proposeExchange",
      label: "Propose Exchange",
      description: "Propose a bilateral swap or mutual-credit clearing transfer between two participants.",
      category: "entity",
      targetEntityId: "trade.exchange",
      supportsEffectiveDate: true,
      summaryTemplate: "Proposed exchange {exchangeCode}: {fromRef} → {toRef} ({creditTransfer} {creditUnit})",
      fields: [
        { name: "exchangeCode", label: "Exchange #", type: "string", required: true, placeholder: "TRD-103" },
        { name: "listingRef", label: "Listing", type: "ref", refEntity: "trade.listing" },
        { name: "fromRef", label: "Offering", type: "ref", refTrait: "trade.participant", required: true },
        { name: "toRef", label: "Receiving", type: "ref", refTrait: "trade.participant", required: true },
        { name: "offeredSummary", label: "Offered", type: "string", required: true, placeholder: "2 cedar crates" },
        { name: "returnedSummary", label: "Returned", type: "string", placeholder: "Optional counter-offer" },
        {
          name: "creditUnit",
          label: "Clearing Unit",
          type: "enum",
          required: true,
          options: ["credits", "hours"],
          defaultValue: "credits",
        },
        { name: "creditTransfer", label: "Credit Transfer", type: "number", required: true, min: 0, step: 1, defaultValue: 0 },
        { name: "effectiveDate", label: "Proposal Date", type: "date", required: true },
      ],
    }),
    defineIntent({
      id: "trade.acceptExchange",
      label: "Accept Exchange",
      description: "Confirm terms on a proposed exchange before handoff and settlement.",
      category: "entity",
      feedVisibility: "quiet",
      supportsEffectiveDate: true,
      summaryTemplate: "Accepted exchange {exchangeId}",
      fields: [
        { name: "exchangeId", label: "Exchange", type: "ref", refEntity: "trade.exchange", required: true },
        { name: "effectiveDate", label: "Accept Date", type: "date", required: true },
      ],
    }),
    defineIntent({
      id: "trade.settleExchange",
      label: "Settle Exchange",
      description: "Complete or cancel a proposed/accepted exchange and post zero-sum clearing entries.",
      category: "register",
      supportsEffectiveDate: true,
      summaryTemplate: "Settled exchange {exchangeId} as {outcome}",
      fields: [
        { name: "exchangeId", label: "Exchange", type: "ref", refEntity: "trade.exchange", required: true },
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
        { name: "note", label: "Note", type: "string", placeholder: "Confirmed handoff" },
      ],
    }),
    defineIntent({
      id: "trade.flagDispute",
      label: "Flag Dispute",
      description: "Hold an active exchange in disputed status for resolution.",
      category: "register",
      supportsEffectiveDate: true,
      summaryTemplate: "Disputed exchange {exchangeId}: {disputeReason}",
      fields: [
        { name: "exchangeId", label: "Exchange", type: "ref", refEntity: "trade.exchange", required: true },
        { name: "disputeReason", label: "Reason", type: "string", required: true, placeholder: "Item count mismatch" },
        { name: "effectiveDate", label: "Dispute Date", type: "date", required: true },
      ],
    }),
    defineIntent({
      id: "trade.resolveDispute",
      label: "Resolve Dispute",
      description: "Resolve a disputed exchange as completed or cancelled.",
      category: "register",
      supportsEffectiveDate: true,
      summaryTemplate: "Resolved exchange {exchangeId} as {outcome}",
      fields: [
        { name: "exchangeId", label: "Exchange", type: "ref", refEntity: "trade.exchange", required: true },
        {
          name: "outcome",
          label: "Outcome",
          type: "enum",
          required: true,
          options: ["completed", "cancelled"],
          defaultValue: "completed",
        },
        { name: "resolutionNote", label: "Resolution Note", type: "string", required: true, placeholder: "Agreed partial handoff" },
        { name: "effectiveDate", label: "Resolution Date", type: "date", required: true },
      ],
    }),
  ],
  registers: [
    defineRegister({
      id: "trade.clearingLedger",
      label: "Trade Clearing & Mutual Credit",
      description: "Strict zero-sum clearing balance per counterparty and unit (credits or hours).",
      columns: [
        { key: "participantAlias", label: "Counterparty", format: "text" },
        { key: "creditUnit", label: "Unit", format: "badge" },
        { key: "completedExchanges", label: "Exchanges", format: "number" },
        { key: "creditsEarned", label: "Earned", format: "number" },
        { key: "creditsSpent", label: "Spent", format: "number" },
        { key: "netCredits", label: "Net Balance", format: "number" },
        { key: "creditLimit", label: "Limit", format: "number" },
        { key: "standing", label: "Standing", format: "badge" },
        { key: "lastDate", label: "Last Trade", format: "date" },
      ],
    }),
    defineRegister({
      id: "trade.reliabilityLedger",
      label: "Counterparty Reliability",
      description: "Completed, cancelled, and disputed exchange history with fulfillment rates.",
      columns: [
        { key: "participantAlias", label: "Counterparty", format: "text" },
        { key: "completed", label: "Completed", format: "number" },
        { key: "cancelled", label: "Cancelled", format: "number" },
        { key: "disputed", label: "Disputed", format: "number" },
        { key: "fulfillmentRate", label: "Fulfillment %", format: "number" },
        { key: "standing", label: "Standing", format: "badge" },
        { key: "lastDate", label: "Last Event", format: "date" },
      ],
    }),
  ],
  shells: [
    defineShell({
      id: "market",
      label: "Marketplace",
      tagline: "Two-sided storefront for offers, wants, swaps & mutual-credit clearing",
      priority: 90,
      accent: "#0891b2",
      accentDark: "#22d3ee",
      headerSlot: "trade-participant-header",
      claimedEntities: ["trade.listing", "trade.exchange"],
      requiredEntities: ["trade.listing"],
      onboarding: {
        headline: "Quick start: open your first listing",
        milestones: [
          {
            id: "claim-handle",
            label: "Claim your @handle",
            hint: "Identify your offers, wants, and settlement entries.",
            source: "handleClaimed",
            action: "join",
          },
          {
            id: "first-listing",
            label: "Publish first listing",
            hint: "Post an offer or want to populate the live storefront.",
            source: "entityCount",
            entityId: "trade.listing",
            intentId: "trade.createListing",
          },
          {
            id: "first-exchange",
            label: "Propose a swap",
            hint: "Record a bilateral exchange to verify the clearing ledger.",
            source: "entityCount",
            entityId: "trade.exchange",
            intentId: "trade.proposeExchange",
          },
        ],
      },
      tabs: [
        {
          id: "home",
          label: "Storefront",
          kind: "slot",
          slot: "trade-storefront-home",
          claimedViews: ["entity:trade.listing"],
          kpis: [
            {
              id: "active-offers",
              label: "Active Offers",
              source: "entityCount",
              entityId: "trade.listing",
              filterField: "listingType",
              filterValue: "offer",
            },
            {
              id: "active-wants",
              label: "Active Wants",
              source: "entityCount",
              entityId: "trade.listing",
              filterField: "listingType",
              filterValue: "want",
            },
            {
              id: "open-swaps",
              label: "Open Swaps",
              source: "entityCount",
              entityId: "trade.exchange",
              filterField: "status",
              filterNotValues: ["completed", "cancelled"],
              toneWhenPositive: "warn",
              targetTab: "swaps",
            },
          ],
        },
        {
          id: "swaps",
          label: "Swaps",
          kind: "slot",
          slot: "trade-swaps-stage",
          claimedViews: ["entity:trade.exchange"],
          badge: {
            source: "entityCount",
            entityId: "trade.exchange",
            filterField: "status",
            filterValue: "proposed",
            tone: "warn",
          },
        },
        {
          id: "wallet",
          label: "Wallet",
          kind: "slot",
          slot: "trade-wallet-stage",
        },
      ],
    }),
  ],
});

export function reduceClearingLedger(
  sortedEntries: RegisterEntry[],
  entities: Record<string, Record<string, EntityRecord>>,
): RegisterRow[] {
  const buckets = new Map<
    string,
    {
      participantId: string;
      creditUnit: string;
      completedExchanges: number;
      creditsEarned: number;
      creditsSpent: number;
      lastDate: string;
    }
  >();

  for (const entry of sortedEntries) {
    const participantId = String(entry.data.participantId ?? "");
    const creditUnit = String(entry.data.creditUnit ?? "credits");
    const key = `${participantId}::${creditUnit}`;
    const b = buckets.get(key) ?? {
      participantId,
      creditUnit,
      completedExchanges: 0,
      creditsEarned: 0,
      creditsSpent: 0,
      lastDate: entry.effectiveDate,
    };

    b.completedExchanges += 1;
    b.creditsEarned += Number(entry.data.earned ?? 0);
    b.creditsSpent += Number(entry.data.spent ?? 0);
    b.lastDate = entry.effectiveDate;
    buckets.set(key, b);
  }

  const rows: RegisterRow[] = [];
  for (const [key, b] of buckets.entries()) {
    const rec = findParticipantRecord(entities, b.participantId);
    const alias = String(rec?.data.alias ?? b.participantId);
    const rawLimit = rec?.data.tradeCreditLimit;
    const creditLimit = rawLimit !== undefined && rawLimit !== null ? Number(rawLimit) : 100;
    const netCredits = round2(b.creditsEarned - b.creditsSpent);
    let standing = "Balanced";
    if (netCredits < -creditLimit) standing = "Over Limit";
    else if (netCredits > 0) standing = "Surplus";
    else if (netCredits < 0) standing = "Using Credit";

    rows.push({
      groupKey: key,
      values: {
        participantId: b.participantId,
        participantAlias: alias,
        creditUnit: b.creditUnit,
        completedExchanges: b.completedExchanges,
        creditsEarned: round2(b.creditsEarned),
        creditsSpent: round2(b.creditsSpent),
        netCredits,
        creditLimit,
        standing,
        lastDate: b.lastDate,
      },
    });
  }

  return rows.sort((a, b) =>
    `${a.values.participantAlias}::${a.values.creditUnit}`.localeCompare(
      `${b.values.participantAlias}::${b.values.creditUnit}`,
    ),
  );
}

export function reduceReliabilityLedger(
  sortedEntries: RegisterEntry[],
  entities: Record<string, Record<string, EntityRecord>>,
): RegisterRow[] {
  const buckets = new Map<
    string,
    {
      participantId: string;
      completed: number;
      cancelled: number;
      disputed: number;
      exchanges: Set<string>;
      lastDate: string;
    }
  >();

  for (const entry of sortedEntries) {
    const participantId = String(entry.data.participantId ?? entry.groupKey);
    const outcome = String(entry.data.outcome ?? "");
    const exId = String(entry.data.exchangeId ?? entry.eventId);
    const b = buckets.get(participantId) ?? {
      participantId,
      completed: 0,
      cancelled: 0,
      disputed: 0,
      exchanges: new Set<string>(),
      lastDate: entry.effectiveDate,
    };

    if (outcome === "completed") b.completed += 1;
    else if (outcome === "cancelled") b.cancelled += 1;
    else if (outcome === "disputed") b.disputed += 1;
    if (exId) b.exchanges.add(exId);
    b.lastDate = entry.effectiveDate;
    buckets.set(participantId, b);
  }

  const rows: RegisterRow[] = [];
  for (const b of buckets.values()) {
    const rec = findParticipantRecord(entities, b.participantId);
    const total = Math.max(b.exchanges.size, b.completed + b.cancelled);
    const fulfillmentRate = total > 0 ? Math.min(100, Math.round((b.completed / total) * 100)) : 0;
    let standing = "New";
    if (b.disputed > 0 || (total >= 2 && fulfillmentRate < 60)) standing = "Watch";
    else if (b.completed >= 3 && fulfillmentRate >= 90) standing = "Trusted";
    else if (b.completed >= 1) standing = "Reliable";

    rows.push({
      groupKey: b.participantId,
      values: {
        participantId: b.participantId,
        participantAlias: String(rec?.data.alias ?? b.participantId),
        completed: b.completed,
        cancelled: b.cancelled,
        disputed: b.disputed,
        fulfillmentRate,
        standing,
        lastDate: b.lastDate,
      },
    });
  }

  return rows.sort((a, b) =>
    String(a.values.participantAlias).localeCompare(String(b.values.participantAlias)),
  );
}

function finalizeExchange(
  exchangeId: string,
  outcome: "completed" | "cancelled",
  markListingFulfilled: boolean,
  event: Parameters<AppRuntimeHandler["applyEvent"]>[0],
  ctx: Parameters<AppRuntimeHandler["applyEvent"]>[1],
  extraPatch: Record<string, unknown>,
): void {
  const ex = ctx.entities["trade.exchange"]?.[exchangeId];
  if (!ex) return;

  ctx.upsertEntity(
    "trade.exchange",
    exchangeId,
    {
      status: outcome,
      settledDate: event.effectiveDate,
      ...extraPatch,
    },
    event,
  );

  const fromRef = String(ex.data.fromRef ?? "");
  const toRef = String(ex.data.toRef ?? "");
  const creditUnit = String(ex.data.creditUnit ?? "credits");
  const credits = Math.max(0, Number(ex.data.creditTransfer ?? 0));
  const exchangeCode = String(ex.data.exchangeCode ?? "");

  if (fromRef && toRef && fromRef !== toRef) {
    ctx.emitRegisterEntry("trade.reliabilityLedger", fromRef, event, {
      participantId: fromRef,
      outcome,
      exchangeId,
    });
    ctx.emitRegisterEntry("trade.reliabilityLedger", toRef, event, {
      participantId: toRef,
      outcome,
      exchangeId,
    });

    if (outcome === "completed") {
      const listingRef = String(ex.data.listingRef ?? "");
      if (markListingFulfilled && listingRef && ctx.entities["trade.listing"]?.[listingRef]) {
        ctx.upsertEntity("trade.listing", listingRef, { status: "fulfilled" }, event);
      }

      ctx.emitRegisterEntry("trade.clearingLedger", `${fromRef}::${creditUnit}`, event, {
        participantId: fromRef,
        creditUnit,
        earned: credits,
        spent: 0,
        exchangeCode,
      });
      ctx.emitRegisterEntry("trade.clearingLedger", `${toRef}::${creditUnit}`, event, {
        participantId: toRef,
        creditUnit,
        earned: 0,
        spent: credits,
        exchangeCode,
      });

      // Optional cross-core bridge: credit family.trustLedger ONLY if Family Circles is installed
      // and the counterparty is a real family.household record.
      if (ctx.schema.registers["family.trustLedger"]) {
        if (ctx.entities["family.household"]?.[fromRef]) {
          ctx.emitRegisterEntry("family.trustLedger", fromRef, event, {
            kind: "verifiedSwap",
            householdId: fromRef,
            exchangeId,
          });
        }
        if (ctx.entities["family.household"]?.[toRef]) {
          ctx.emitRegisterEntry("family.trustLedger", toRef, event, {
            kind: "verifiedSwap",
            householdId: toRef,
            exchangeId,
          });
        }
      }
    }
  }
}

export const tradeHandler = defineAppHandler(tradeApp, {
  appId: "trade",
  applyEvent(event, ctx) {
    if (event.intentId === "trade.createListing") {
      ctx.upsertEntity("trade.listing", event.id, { ...event.payload, status: "available" }, event);
    } else if (event.intentId === "trade.updateListing") {
      const listingId = String(event.payload.listingId ?? "");
      if (!listingId || !ctx.entities["trade.listing"]?.[listingId]) return;
      const { listingId: _id, ...patch } = event.payload;
      ctx.upsertEntity("trade.listing", listingId, patch, event);
    } else if (event.intentId === "trade.proposeExchange") {
      ctx.upsertEntity("trade.exchange", event.id, { ...event.payload, status: "proposed" }, event);
    } else if (event.intentId === "trade.acceptExchange") {
      const exchangeId = String(event.payload.exchangeId ?? "");
      const ex = ctx.entities["trade.exchange"]?.[exchangeId];
      if (!ex || ex.data.status !== "proposed") return;
      ctx.upsertEntity(
        "trade.exchange",
        exchangeId,
        { status: "accepted", acceptedDate: event.effectiveDate },
        event,
      );
    } else if (event.intentId === "trade.settleExchange") {
      const exchangeId = String(event.payload.exchangeId ?? "");
      const ex = ctx.entities["trade.exchange"]?.[exchangeId];
      if (!ex || (ex.data.status !== "proposed" && ex.data.status !== "accepted")) return;
      const outcome = event.payload.outcome === "cancelled" ? "cancelled" : "completed";
      const markFulfilled = String(event.payload.markListingFulfilled ?? "keep-open") === "mark-fulfilled";
      finalizeExchange(exchangeId, outcome, markFulfilled, event, ctx, {
        ...(event.payload.note ? { resolutionNote: String(event.payload.note) } : {}),
      });
    } else if (event.intentId === "trade.flagDispute") {
      const exchangeId = String(event.payload.exchangeId ?? "");
      const ex = ctx.entities["trade.exchange"]?.[exchangeId];
      if (!ex || (ex.data.status !== "proposed" && ex.data.status !== "accepted")) return;
      ctx.upsertEntity(
        "trade.exchange",
        exchangeId,
        { status: "disputed", disputeReason: String(event.payload.disputeReason ?? "") },
        event,
      );
      const fromRef = String(ex.data.fromRef ?? "");
      const toRef = String(ex.data.toRef ?? "");
      if (fromRef && toRef && fromRef !== toRef) {
        ctx.emitRegisterEntry("trade.reliabilityLedger", fromRef, event, {
          participantId: fromRef,
          outcome: "disputed",
          exchangeId,
        });
        ctx.emitRegisterEntry("trade.reliabilityLedger", toRef, event, {
          participantId: toRef,
          outcome: "disputed",
          exchangeId,
        });
      }
    } else if (event.intentId === "trade.resolveDispute") {
      const exchangeId = String(event.payload.exchangeId ?? "");
      const ex = ctx.entities["trade.exchange"]?.[exchangeId];
      if (!ex || ex.data.status !== "disputed") return;
      const outcome = event.payload.outcome === "cancelled" ? "cancelled" : "completed";
      finalizeExchange(exchangeId, outcome, false, event, ctx, {
        resolutionNote: String(event.payload.resolutionNote ?? ""),
      });
    }
  },
  reduceRegister(registerId, sortedEntries, entities) {
    if (registerId === "trade.clearingLedger") {
      return reduceClearingLedger(sortedEntries, entities);
    }
    if (registerId === "trade.reliabilityLedger") {
      return reduceReliabilityLedger(sortedEntries, entities);
    }
    return [];
  },
});

export const tradePackage = defineAppPackage({
  def: tradeApp,
  handler: tradeHandler,
  envelope: {
    safeIntents: ["trade.createListing"],
    translators: [
      (input) => {
        if (input.kind !== "trade-offer" && input.sourceEntityId !== "trade.listing") return null;
        const senderHandle = normalizeHandle(input.fromAlias) || `@${input.fromCell}`;
        const d = input.recordData ?? {};
        const tag = normalizeHandle(d.alias ?? "#cross-offer", "#") || "#cross-offer";
        const creditValue = Math.max(0, Number(d.creditValue ?? 10));
        return {
          kind: "trade-offer",
          summary: `Trade offer ${tag} from ${senderHandle} (@${input.fromCell}) · ${creditValue} ${String(d.creditUnit ?? "credits")}`,
          suggestedIntentId: "trade.createListing",
          suggestedPayload: {
            alias: tag,
            participantRef: senderHandle,
            listingType: String(d.listingType ?? "offer") === "need" ? "need" : "offer",
            category: String(d.category ?? "goods"),
            quantity: Math.max(1, Number(d.quantity ?? 1)),
            unit: String(d.unit ?? "unit"),
            creditValue,
            creditUnit: String(d.creditUnit ?? "credits"),
            details: String(d.details ?? input.message ?? `Cross-space offer from @${input.fromCell}`),
          },
        };
      },
    ],
    prepareInboundIntent: async (ctx) => {
      if (ctx.intentId !== "trade.createListing") return null;
      return {
        ok: true,
        payload: {
          ...ctx.payload,
          participantRef: ctx.partnerContactId || ctx.partnerHandle,
          __autoCreateHandle: true,
        },
      };
    },
  },
  seedIntents: [
    {
      intentId: "core.createContact",
      effectiveDate: "2026-01-03",
      payload: {
        __eventId: "acct-atelier",
        alias: "@atelier",
        type: "partner",
        notes: "Local woodwork and crate repair bench.",
      },
    },
    {
      intentId: "core.createContact",
      effectiveDate: "2026-01-03",
      payload: {
        __eventId: "acct-grove",
        alias: "@grove",
        type: "partner",
        notes: "Seasonal honey and orchard surplus producer.",
      },
    },
    {
      intentId: "trade.createListing",
      effectiveDate: "2026-01-10",
      payload: {
        __eventId: "tlist-tools",
        alias: "#cedar-crates",
        participantRef: "acct-atelier",
        listingType: "offer",
        category: "goods",
        quantity: 6,
        unit: "unit",
        creditValue: 18,
        creditUnit: "credits",
        details: "Stackable harvest and storage crates.",
      },
    },
    {
      intentId: "trade.createListing",
      effectiveDate: "2026-01-11",
      payload: {
        __eventId: "tlist-honey",
        alias: "#raw-honey",
        participantRef: "acct-grove",
        listingType: "offer",
        category: "produce",
        quantity: 4,
        unit: "unit",
        creditValue: 12,
        creditUnit: "credits",
        details: "Wildflower jars available for direct swap or clearing credits.",
      },
    },
    {
      intentId: "trade.createListing",
      effectiveDate: "2026-01-12",
      payload: {
        __eventId: "tlist-repair",
        alias: "#tool-sharpening",
        participantRef: "acct-atelier",
        listingType: "offer",
        category: "skills",
        quantity: 2,
        unit: "hour",
        creditValue: 2,
        creditUnit: "hours",
        details: "Hand saws, shears, and chisels tuned.",
      },
    },
    {
      intentId: "trade.proposeExchange",
      effectiveDate: "2026-01-14",
      payload: {
        __eventId: "tex-101",
        exchangeCode: "TRD-101",
        listingRef: "tlist-tools",
        fromRef: "acct-atelier",
        toRef: "acct-grove",
        offeredSummary: "2 cedar crates",
        returnedSummary: "1 jar wildflower honey",
        creditUnit: "credits",
        creditTransfer: 12,
        effectiveDate: "2026-01-14",
      },
    },
    {
      intentId: "trade.acceptExchange",
      effectiveDate: "2026-01-14",
      payload: {
        exchangeId: "tex-101",
        effectiveDate: "2026-01-14",
      },
    },
    {
      intentId: "trade.settleExchange",
      effectiveDate: "2026-01-15",
      payload: {
        exchangeId: "tex-101",
        outcome: "completed",
        markListingFulfilled: "keep-open",
        effectiveDate: "2026-01-15",
        note: "Dropped off at market stall.",
      },
    },
    {
      intentId: "trade.proposeExchange",
      effectiveDate: "2026-01-16",
      payload: {
        __eventId: "tex-102",
        exchangeCode: "TRD-102",
        listingRef: "tlist-repair",
        fromRef: "acct-atelier",
        toRef: "acct-grove",
        offeredSummary: "1 hour orchard shear sharpening",
        creditUnit: "hours",
        creditTransfer: 1,
        effectiveDate: "2026-01-16",
      },
    },
  ],
});

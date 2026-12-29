/**
 * App: Tribal Commons & Polycentric Governance
 * Models clans/bands, shared commons pools, and auditable consensus/quorum proposals.
 * Optionally extends `family.household` when Family Circles is installed.
 */

import { defineAppHandler } from "../kernel/engine";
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

export const tribalApp = defineApp({
  id: "tribal",
  version: "0.2.0",
  label: "Tribal Commons & Governance",
  description: "Clans, shared commons stewardship pools, and auditable quorum proposals.",
  category: "community",
  scope: {
    claimedShells: ["assembly"],
    optionalBridges: ["chat","collab","family","trade"],
  },
  dependencies: ["core"],
  uiModuleUrl: "/apps/tribal-ui.js",
  traits: [
    defineTrait({
      id: "tribal.membership",
      label: "Clan Membership",
      description: "Links Directory accounts to a clan, council role, and stewardship scope.",
      fields: [
        { name: "clanRef", label: "Clan", type: "ref", refEntity: "tribal.clan" },
        {
          name: "tribalRole",
          label: "Clan Role",
          type: "enum",
          options: ["council", "steward", "keeper", "member", "guest"],
          defaultValue: "member",
        },
        { name: "stewardScope", label: "Stewardship Scope", type: "string", placeholder: "#seed-vault" },
      ],
      listColumns: [
        { field: "clanRef", label: "Clan", format: "ref" },
        { field: "tribalRole", label: "Clan Role", format: "badge" },
      ],
    }),
    defineTrait({
      id: "tribal.affiliatedHousehold",
      label: "Federated Household",
      description: "Optional affiliation connecting Family Circles households to a tribal clan.",
      fields: [
        { name: "clanRef", label: "Affiliated Clan", type: "ref", refEntity: "tribal.clan" },
        { name: "seatWeight", label: "Seat Weight", type: "integer", min: 1, max: 10, defaultValue: 1 },
      ],
      listColumns: [{ field: "clanRef", label: "Clan", format: "ref" }],
    }),
  ],
  traitExtensions: [
    {
      targetEntityId: "core.contact",
      traitId: "tribal.membership",
    },
    {
      targetEntityId: "family.household",
      traitId: "tribal.affiliatedHousehold",
      optional: true,
    },
  ],
  entities: [
    defineEntity({
      id: "tribal.clan",
      label: "Clan",
      pluralLabel: "Clans & Bands",
      description: "Federated stewardship groups keyed by @alias handles.",
      titleField: "alias",
      traits: ["core.aliased", "core.timestamped", "core.commentable"],
      createIntentId: "tribal.createClan",
      actionIntentIds: ["tribal.enrollMember", "tribal.registerCommons", "tribal.openProposal"],
      fields: [
        { name: "territoryTag", label: "Territory", type: "string", placeholder: "#north-ridge" },
        { name: "stewardAlias", label: "Steward", type: "string", required: true, placeholder: "@tane" },
        { name: "quorumDefault", label: "Default Quorum", type: "integer", required: true, min: 1, max: 100, defaultValue: 3 },
        { name: "charterNote", label: "Charter Note", type: "text", placeholder: "Shared stewardship commitments" },
      ],
      listColumns: [
        { field: "alias", label: "Clan", format: "text" },
        { field: "territoryTag", label: "Territory", format: "text" },
        { field: "stewardAlias", label: "Steward", format: "text" },
        { field: "quorumDefault", label: "Quorum", format: "number" },
      ],
    }),
    defineEntity({
      id: "tribal.commons",
      label: "Commons",
      pluralLabel: "Shared Commons",
      description: "Collective land, tool pools, seed banks, halls, and treasuries stewarded by a clan.",
      titleField: "alias",
      traits: ["core.aliased", "core.timestamped", "core.commentable"],
      createIntentId: "tribal.registerCommons",
      actionIntentIds: ["tribal.recordCommonsFlow"],
      rowActionIntents: [{ intentId: "tribal.recordCommonsFlow", refField: "commonsRef" }],
      fields: [
        { name: "clanRef", label: "Clan", type: "ref", refEntity: "tribal.clan", required: true },
        {
          name: "commonsKind",
          label: "Kind",
          type: "enum",
          required: true,
          options: ["land", "tool-pool", "seed-bank", "hall", "treasury"],
          defaultValue: "tool-pool",
        },
        { name: "keeperAlias", label: "Keeper", type: "string", required: true, placeholder: "@sara" },
        {
          name: "accessPolicy",
          label: "Access",
          type: "enum",
          required: true,
          options: ["open", "clan-only", "steward-approved"],
          defaultValue: "clan-only",
        },
        { name: "unitLabel", label: "Unit", type: "string", defaultValue: "units" },
        { name: "notes", label: "Notes", type: "text", placeholder: "Usage norms and seasonal maintenance" },
      ],
      listColumns: [
        { field: "alias", label: "Commons", format: "text" },
        { field: "clanRef", label: "Clan", format: "ref" },
        { field: "commonsKind", label: "Kind", format: "badge" },
        { field: "accessPolicy", label: "Access", format: "badge" },
        { field: "keeperAlias", label: "Keeper", format: "text" },
      ],
    }),
    defineEntity({
      id: "tribal.proposal",
      label: "Proposal",
      pluralLabel: "Council Proposals",
      description: "Auditable stewardship, allocation, charter, and admittance proposals with quorum and block tracking.",
      titleField: "alias",
      traits: ["core.aliased", "core.timestamped", "core.commentable"],
      createIntentId: "tribal.openProposal",
      actionIntentIds: ["tribal.castVote", "tribal.closeProposal"],
      rowActionIntents: [
        { intentId: "tribal.castVote", refField: "proposalRef", whenField: "status", whenValue: "open" },
        { intentId: "tribal.closeProposal", refField: "proposalRef", whenField: "status", whenValue: "open" },
      ],
      fields: [
        { name: "clanRef", label: "Clan", type: "ref", refEntity: "tribal.clan", required: true },
        {
          name: "proposalKind",
          label: "Kind",
          type: "enum",
          required: true,
          options: ["stewardship", "allocation", "charter", "admittance"],
          defaultValue: "stewardship",
        },
        { name: "quorumRequired", label: "Quorum Required", type: "integer", required: true, min: 1, defaultValue: 2 },
        { name: "thresholdPct", label: "Threshold (%)", type: "integer", required: true, min: 50, max: 100, defaultValue: 60 },
        { name: "summary", label: "Summary", type: "text", required: true, placeholder: "Proposal details and rationale" },
        {
          name: "status",
          label: "Status",
          type: "enum",
          options: ["open", "ratified", "blocked", "declined", "withdrawn"],
          defaultValue: "open",
        },
      ],
      listColumns: [
        { field: "alias", label: "Proposal", format: "text" },
        { field: "clanRef", label: "Clan", format: "ref" },
        { field: "proposalKind", label: "Kind", format: "badge" },
        { field: "quorumRequired", label: "Quorum", format: "number" },
        { field: "status", label: "Status", format: "badge" },
      ],
    }),
  ],
  intents: [
    defineIntent({
      id: "tribal.createClan",
      label: "New Clan",
      description: "Register a clan or stewardship band in this workspace.",
      category: "entity",
      targetEntityId: "tribal.clan",
      includeExtensionTraitFields: true,
      summaryTemplate: "Registered clan {alias} ({territoryTag})",
      fields: [
        { name: "alias", label: "Alias", type: "string", required: true, placeholder: "@north-ridge-band" },
        { name: "territoryTag", label: "Territory", type: "string", placeholder: "#north-ridge" },
        { name: "stewardAlias", label: "Steward", type: "string", required: true, placeholder: "@tane" },
        { name: "quorumDefault", label: "Default Quorum", type: "integer", required: true, min: 1, max: 100, defaultValue: 3 },
        { name: "charterNote", label: "Charter Note", type: "text", placeholder: "Guiding stewardship principles" },
      ],
    }),
    defineIntent({
      id: "tribal.updateClan",
      label: "Update Clan",
      description: "Update a clan handle, territory tag, steward, default quorum, or charter note.",
      category: "entity",
      targetEntityId: "tribal.clan",
      includeExtensionTraitFields: true,
      summaryTemplate: "Updated clan {alias}",
      fields: [
        { name: "clanId", label: "Clan", type: "ref", refEntity: "tribal.clan", required: true },
        { name: "alias", label: "Alias", type: "string", required: true, placeholder: "@north-ridge-band" },
        { name: "territoryTag", label: "Territory", type: "string", placeholder: "#north-ridge" },
        { name: "stewardAlias", label: "Steward", type: "string", required: true, placeholder: "@tane" },
        { name: "quorumDefault", label: "Default Quorum", type: "integer", required: true, min: 1, max: 100, defaultValue: 3 },
        { name: "charterNote", label: "Charter Note", type: "text", placeholder: "Guiding stewardship principles" },
      ],
    }),
    defineIntent({
      id: "tribal.enrollMember",
      label: "Enroll Member",
      description: "Assign a Directory @alias account to a clan and stewardship role.",
      category: "entity",
      targetEntityId: "core.contact",
      supportsEffectiveDate: true,
      summaryTemplate: "Enrolled {contactId} in {clanRef} as {tribalRole}",
      fields: [
        { name: "contactId", label: "Account", type: "ref", refEntity: "core.contact", required: true },
        { name: "clanRef", label: "Clan", type: "ref", refEntity: "tribal.clan", required: true },
        {
          name: "tribalRole",
          label: "Clan Role",
          type: "enum",
          required: true,
          options: ["council", "steward", "keeper", "member", "guest"],
          defaultValue: "member",
        },
        { name: "stewardScope", label: "Stewardship Scope", type: "string", placeholder: "#seed-vault" },
      ],
    }),
    defineIntent({
      id: "tribal.registerCommons",
      label: "Register Commons",
      description: "Add a shared land parcel, tool pool, seed bank, hall, or treasury.",
      category: "entity",
      targetEntityId: "tribal.commons",
      includeExtensionTraitFields: true,
      summaryTemplate: "Registered commons {alias} ({commonsKind})",
      fields: [
        { name: "alias", label: "Alias", type: "string", required: true, placeholder: "#seed-vault" },
        { name: "clanRef", label: "Clan", type: "ref", refEntity: "tribal.clan", required: true },
        {
          name: "commonsKind",
          label: "Kind",
          type: "enum",
          required: true,
          options: ["land", "tool-pool", "seed-bank", "hall", "treasury"],
          defaultValue: "tool-pool",
        },
        { name: "keeperAlias", label: "Keeper", type: "string", required: true, placeholder: "@sara" },
        {
          name: "accessPolicy",
          label: "Access",
          type: "enum",
          required: true,
          options: ["open", "clan-only", "steward-approved"],
          defaultValue: "clan-only",
        },
        { name: "unitLabel", label: "Unit", type: "string", defaultValue: "units" },
        { name: "notes", label: "Notes", type: "text", placeholder: "Optional stewardship notes" },
      ],
    }),
    defineIntent({
      id: "tribal.updateCommons",
      label: "Update Commons",
      description: "Update a shared commons handle, kind, keeper, access policy, unit label, or notes.",
      category: "entity",
      targetEntityId: "tribal.commons",
      includeExtensionTraitFields: true,
      summaryTemplate: "Updated commons {alias}",
      fields: [
        { name: "commonsId", label: "Commons", type: "ref", refEntity: "tribal.commons", required: true },
        { name: "alias", label: "Alias", type: "string", required: true, placeholder: "#seed-vault" },
        {
          name: "commonsKind",
          label: "Kind",
          type: "enum",
          required: true,
          options: ["land", "tool-pool", "seed-bank", "hall", "treasury"],
          defaultValue: "tool-pool",
        },
        { name: "keeperAlias", label: "Keeper", type: "string", required: true, placeholder: "@sara" },
        {
          name: "accessPolicy",
          label: "Access",
          type: "enum",
          required: true,
          options: ["open", "clan-only", "steward-approved"],
          defaultValue: "clan-only",
        },
        { name: "unitLabel", label: "Unit", type: "string", defaultValue: "units" },
        { name: "notes", label: "Notes", type: "text", placeholder: "Optional stewardship notes" },
      ],
    }),
    defineIntent({
      id: "tribal.recordCommonsFlow",
      label: "Log Commons Flow",
      description: "Record a contribution, draw, or stewardship workday on a shared commons.",
      category: "register",
      supportsEffectiveDate: true,
      summaryTemplate: "Recorded {flowKind} ({quantity}) on {commonsRef}",
      fields: [
        { name: "commonsRef", label: "Commons", type: "ref", refEntity: "tribal.commons", required: true },
        {
          name: "flowKind",
          label: "Flow Kind",
          type: "enum",
          required: true,
          options: ["contribute", "draw", "workday"],
          defaultValue: "contribute",
        },
        { name: "quantity", label: "Quantity", type: "number", required: true, min: 0.5, step: 0.5, defaultValue: 1 },
        { name: "contributorRef", label: "Contributor", type: "ref", refEntity: "core.contact" },
        { name: "effectiveDate", label: "Date", type: "date", required: true },
        { name: "note", label: "Note", type: "string", placeholder: "Winter firewood or seed sorting" },
      ],
    }),
    defineIntent({
      id: "tribal.openProposal",
      label: "Open Proposal",
      description: "Open a new council proposal with explicit quorum and approval threshold.",
      category: "register",
      targetEntityId: "tribal.proposal",
      supportsEffectiveDate: true,
      summaryTemplate: "Opened proposal {alias} ({proposalKind})",
      fields: [
        { name: "alias", label: "Proposal Tag", type: "string", required: true, placeholder: "#kiln-schedule" },
        { name: "clanRef", label: "Clan", type: "ref", refEntity: "tribal.clan", required: true },
        {
          name: "proposalKind",
          label: "Kind",
          type: "enum",
          required: true,
          options: ["stewardship", "allocation", "charter", "admittance"],
          defaultValue: "stewardship",
        },
        { name: "quorumRequired", label: "Quorum Required", type: "integer", required: true, min: 1, defaultValue: 2 },
        { name: "thresholdPct", label: "Threshold (%)", type: "integer", required: true, min: 50, max: 100, defaultValue: 60 },
        { name: "summary", label: "Summary", type: "text", required: true, placeholder: "What the council is deciding" },
        { name: "effectiveDate", label: "Opened Date", type: "date", required: true },
      ],
    }),
    defineIntent({
      id: "tribal.castVote",
      label: "Cast Vote",
      description: "Record an approve, abstain, or block vote on an open proposal (latest vote per account wins).",
      category: "register",
      supportsEffectiveDate: true,
      summaryTemplate: "{voterRef} voted {voteChoice} on {proposalRef}",
      fields: [
        { name: "proposalRef", label: "Proposal", type: "ref", refEntity: "tribal.proposal", required: true },
        { name: "voterRef", label: "Voter", type: "ref", refEntity: "core.contact", required: true },
        {
          name: "voteChoice",
          label: "Vote",
          type: "enum",
          required: true,
          options: ["approve", "abstain", "block"],
          defaultValue: "approve",
        },
        { name: "effectiveDate", label: "Vote Date", type: "date", required: true },
        { name: "note", label: "Note", type: "string", placeholder: "Optional rationale" },
      ],
    }),
    defineIntent({
      id: "tribal.closeProposal",
      label: "Close Proposal",
      description: "Tally deduplicated votes against quorum, block, and threshold rules and close the proposal.",
      category: "register",
      supportsEffectiveDate: true,
      summaryTemplate: "Closed proposal {proposalRef}",
      fields: [
        { name: "proposalRef", label: "Proposal", type: "ref", refEntity: "tribal.proposal", required: true },
        { name: "effectiveDate", label: "Close Date", type: "date", required: true },
        { name: "closingNote", label: "Closing Note", type: "string", placeholder: "Summary of outcome" },
      ],
    }),
  ],
  registers: [
    defineRegister({
      id: "tribal.commonsLedger",
      label: "Commons Pool & Stewardship",
      description: "Deterministic balances of contributions, draws, and workdays per shared commons.",
      columns: [
        { key: "commonsAlias", label: "Commons", format: "text" },
        { key: "clanAlias", label: "Clan", format: "text" },
        { key: "contributed", label: "Contributed", format: "number" },
        { key: "drawn", label: "Drawn", format: "number" },
        { key: "netPool", label: "Net Pool", format: "number" },
        { key: "workdays", label: "Workdays", format: "number" },
        { key: "standing", label: "Standing", format: "badge" },
        { key: "lastDate", label: "Last Flow", format: "date" },
      ],
    }),
    defineRegister({
      id: "tribal.governanceLedger",
      label: "Council Governance",
      description: "Deterministic quorum, block, and ratification tallies with latest-vote-wins per account.",
      columns: [
        { key: "proposalAlias", label: "Proposal", format: "text" },
        { key: "clanAlias", label: "Clan", format: "text" },
        { key: "approvals", label: "Approve", format: "number" },
        { key: "abstentions", label: "Abstain", format: "number" },
        { key: "blocks", label: "Block", format: "number" },
        { key: "totalVotes", label: "Total Votes", format: "number" },
        { key: "quorumRequired", label: "Quorum", format: "number" },
        { key: "outcome", label: "Outcome", format: "badge" },
        { key: "lastDate", label: "Last Activity", format: "date" },
      ],
    }),
  ],
  shells: [
    defineShell({
      id: "assembly",
      label: "Civic Assembly",
      tagline: "Council proposals, 1-click quorum ballots, clans & shared commons pools",
      priority: 93,
      accent: "#15803d",
      accentDark: "#4ade80",
      headerSlot: "tribal-voter-header",
      claimedEntities: [
        "tribal.proposal",
        "tribal.commons",
        "tribal.clan",
        "core.contact",
        "trade.listing",
        "trade.exchange",
        "collab.note",
        "chat.channel",
        "chat.message",
      ],
      requiredEntities: ["tribal.proposal", "tribal.commons"],
      onboarding: {
        headline: "Quick start: open the assembly",
        milestones: [
          {
            id: "claim-handle",
            label: "Claim your @handle",
            hint: "Join discussions and sign ballots with your @handle.",
            source: "handleClaimed",
            action: "join",
          },
          {
            id: "first-commons",
            label: "Register a commons pool",
            hint: "Track shared resources in a deterministic pool ledger.",
            source: "entityCount",
            entityId: "tribal.commons",
            intentId: "tribal.registerCommons",
          },
          {
            id: "first-proposal",
            label: "Open first proposal",
            hint: "Invite quorum voting on a shared decision.",
            source: "entityCount",
            entityId: "tribal.proposal",
            intentId: "tribal.openProposal",
          },
        ],
      },
      tabs: [
        {
          id: "home",
          label: "Assembly Floor",
          mobileLabel: "Floor",
          kind: "slot",
          slot: "tribal-assembly-home",
          kpis: [
            {
              id: "open-proposals",
              label: "Open Proposals",
              source: "entityCount",
              entityId: "tribal.proposal",
              filterField: "status",
              filterValue: "open",
              targetTab: "proposals",
            },
            {
              id: "commons-net",
              label: "Commons Net Pool",
              source: "registerSum",
              registerId: "tribal.commonsLedger",
              column: "netPool",
              toneWhenPositive: "ok",
              toneWhenNegative: "danger",
              targetTab: "commons",
            },
            {
              id: "active-clans",
              label: "Active Clans",
              source: "entityCount",
              entityId: "tribal.clan",
              targetTab: "members",
            },
          ],
        },
        {
          id: "proposals",
          label: "Proposals",
          kind: "entity",
          entityId: "tribal.proposal",
          badge: {
            source: "entityCount",
            entityId: "tribal.proposal",
            filterField: "status",
            filterValue: "open",
          },
        },
        {
          id: "commons",
          label: "Commons",
          kind: "entity",
          entityId: "tribal.commons",
          badge: {
            source: "entityCount",
            entityId: "tribal.commons",
          },
        },
        {
          id: "members",
          label: "Clans & Members",
          mobileLabel: "Clans",
          kind: "slot",
          slot: "tribal-members-stage",
          claimedViews: ["entity:tribal.clan", "entity:core.contact"],
        },
      ],
    }),
  ],
});

function computeProposalOutcome(input: {
  approvals: number;
  abstentions: number;
  blocks: number;
  quorumRequired: number;
  thresholdPct: number;
}): { ledgerOutcome: "Ratified" | "Blocked" | "No Quorum" | "Declined"; entityStatus: "ratified" | "blocked" | "declined" } {
  const totalVotes = input.approvals + input.abstentions + input.blocks;
  if (input.blocks > 0) {
    return { ledgerOutcome: "Blocked", entityStatus: "blocked" };
  }
  if (totalVotes < input.quorumRequired) {
    return { ledgerOutcome: "No Quorum", entityStatus: "declined" };
  }
  const approvalPct = (input.approvals / Math.max(1, input.approvals + input.abstentions)) * 100;
  if (approvalPct >= input.thresholdPct) {
    return { ledgerOutcome: "Ratified", entityStatus: "ratified" };
  }
  return { ledgerOutcome: "Declined", entityStatus: "declined" };
}

export function reduceCommonsLedger(
  sortedEntries: RegisterEntry[],
  entities: Record<string, Record<string, EntityRecord>>,
): RegisterRow[] {
  const buckets = new Map<
    string,
    { commonsRef: string; contributed: number; drawn: number; workdays: number; lastDate: string }
  >();

  for (const entry of sortedEntries) {
    const commonsRef = String(entry.data.commonsRef ?? entry.groupKey);
    const kind = String(entry.data.kind ?? "init");
    const qty = Math.max(0, Number(entry.data.quantity ?? 0));

    const b = buckets.get(commonsRef) ?? {
      commonsRef,
      contributed: 0,
      drawn: 0,
      workdays: 0,
      lastDate: entry.effectiveDate,
    };

    if (kind === "contribute") {
      b.contributed = round2(b.contributed + qty);
    } else if (kind === "draw") {
      b.drawn = round2(b.drawn + qty);
    } else if (kind === "workday") {
      b.workdays = round2(b.workdays + qty);
    }
    b.lastDate = entry.effectiveDate;
    buckets.set(commonsRef, b);
  }

  const commonsMap = entities["tribal.commons"] ?? {};
  const clansMap = entities["tribal.clan"] ?? {};
  const rows: RegisterRow[] = [];

  for (const b of buckets.values()) {
    const rec = commonsMap[b.commonsRef];
    const clanRef = String(rec?.data.clanRef ?? "");
    const netPool = round2(b.contributed - b.drawn);
    const standing = netPool < 0 ? "Overdrawn" : netPool > 0 || b.workdays > 0 ? "Healthy" : "Empty";
    rows.push({
      groupKey: b.commonsRef,
      values: {
        commonsRef: b.commonsRef,
        commonsAlias: String(rec?.data.alias ?? b.commonsRef),
        clanAlias: String(clansMap[clanRef]?.data.alias ?? clanRef),
        contributed: b.contributed,
        drawn: b.drawn,
        netPool,
        workdays: b.workdays,
        standing,
        lastDate: b.lastDate,
      },
    });
  }

  return rows.sort((a, b) =>
    String(a.values.commonsAlias).localeCompare(String(b.values.commonsAlias)),
  );
}

export function reduceGovernanceLedger(
  sortedEntries: RegisterEntry[],
  entities: Record<string, Record<string, EntityRecord>>,
): RegisterRow[] {
  const buckets = new Map<
    string,
    {
      proposalRef: string;
      votes: Map<string, "approve" | "abstain" | "block">;
      closed: boolean;
      lastDate: string;
    }
  >();

  for (const entry of sortedEntries) {
    const proposalRef = String(entry.data.proposalRef ?? entry.groupKey);
    const kind = String(entry.data.kind ?? "open");
    const b = buckets.get(proposalRef) ?? {
      proposalRef,
      votes: new Map<string, "approve" | "abstain" | "block">(),
      closed: false,
      lastDate: entry.effectiveDate,
    };

    if (kind === "vote" && !b.closed) {
      const voterRef = String(entry.data.voterRef ?? "").trim();
      const choice = String(entry.data.voteChoice ?? "approve") as "approve" | "abstain" | "block";
      if (voterRef) {
        b.votes.set(voterRef, choice);
      }
    } else if (kind === "close") {
      b.closed = true;
    }
    b.lastDate = entry.effectiveDate;
    buckets.set(proposalRef, b);
  }

  const proposalsMap = entities["tribal.proposal"] ?? {};
  const clansMap = entities["tribal.clan"] ?? {};
  const rows: RegisterRow[] = [];

  for (const b of buckets.values()) {
    const prop = proposalsMap[b.proposalRef];
    const clanRef = String(prop?.data.clanRef ?? "");
    const quorumRequired = Number(prop?.data.quorumRequired ?? 2);
    const thresholdPct = Number(prop?.data.thresholdPct ?? 60);

    let approvals = 0;
    let abstentions = 0;
    let blocks = 0;
    for (const choice of b.votes.values()) {
      if (choice === "approve") approvals += 1;
      else if (choice === "abstain") abstentions += 1;
      else if (choice === "block") blocks += 1;
    }
    const totalVotes = approvals + abstentions + blocks;
    const outcome = b.closed
      ? computeProposalOutcome({ approvals, abstentions, blocks, quorumRequired, thresholdPct }).ledgerOutcome
      : "Open";

    rows.push({
      groupKey: b.proposalRef,
      values: {
        proposalRef: b.proposalRef,
        proposalAlias: String(prop?.data.alias ?? b.proposalRef),
        clanAlias: String(clansMap[clanRef]?.data.alias ?? clanRef),
        approvals,
        abstentions,
        blocks,
        totalVotes,
        quorumRequired,
        outcome,
        lastDate: b.lastDate,
      },
    });
  }

  return rows.sort((a, b) =>
    String(a.values.proposalAlias).localeCompare(String(b.values.proposalAlias)),
  );
}

export const tribalHandler = defineAppHandler(tribalApp, {
  appId: "tribal",
  applyEvent(event, ctx) {
    if (event.intentId === "tribal.createClan") {
      ctx.upsertEntity("tribal.clan", event.id, event.payload, event);
    } else if (event.intentId === "tribal.updateClan") {
      const clanId = String(event.payload.clanId ?? "");
      if (!clanId || !ctx.entities["tribal.clan"]?.[clanId]) return;
      const { clanId: _id, ...patch } = event.payload;
      ctx.upsertEntity("tribal.clan", clanId, patch, event);
    } else if (event.intentId === "tribal.enrollMember") {
      const contactId = String(event.payload.contactId ?? "");
      const clanRef = String(event.payload.clanRef ?? "");
      if (!contactId || !clanRef) return;
      if (ctx.entities["core.contact"]?.[contactId]) {
        ctx.upsertEntity(
          "core.contact",
          contactId,
          {
            clanRef,
            tribalRole: String(event.payload.tribalRole ?? "member"),
            ...(event.payload.stewardScope ? { stewardScope: String(event.payload.stewardScope) } : {}),
          },
          event,
        );
      }
    } else if (event.intentId === "tribal.registerCommons") {
      ctx.upsertEntity("tribal.commons", event.id, event.payload, event);
      ctx.emitRegisterEntry("tribal.commonsLedger", event.id, event, {
        kind: "init",
        commonsRef: event.id,
      });
    } else if (event.intentId === "tribal.updateCommons") {
      const commonsId = String(event.payload.commonsId ?? "");
      if (!commonsId || !ctx.entities["tribal.commons"]?.[commonsId]) return;
      const { commonsId: _id, ...patch } = event.payload;
      ctx.upsertEntity("tribal.commons", commonsId, patch, event);
    } else if (event.intentId === "tribal.recordCommonsFlow") {
      const commonsRef = String(event.payload.commonsRef ?? "");
      if (!commonsRef) return;
      const flowKind = String(event.payload.flowKind ?? "contribute");
      const quantity = Math.max(0, Number(event.payload.quantity ?? 0));
      ctx.emitRegisterEntry("tribal.commonsLedger", commonsRef, event, {
        kind: flowKind,
        commonsRef,
        quantity,
        contributorRef: String(event.payload.contributorRef ?? ""),
        note: String(event.payload.note ?? ""),
      });
    } else if (event.intentId === "tribal.openProposal") {
      ctx.upsertEntity(
        "tribal.proposal",
        event.id,
        {
          ...event.payload,
          status: "open",
          _votesByVoter: {},
        },
        event,
      );
      ctx.emitRegisterEntry("tribal.governanceLedger", event.id, event, {
        kind: "open",
        proposalRef: event.id,
      });
    } else if (event.intentId === "tribal.castVote") {
      const proposalRef = String(event.payload.proposalRef ?? "");
      const voterRef = String(event.payload.voterRef ?? "");
      const voteChoice = String(event.payload.voteChoice ?? "approve") as "approve" | "abstain" | "block";
      const prop = ctx.entities["tribal.proposal"]?.[proposalRef];
      if (!prop || prop.data.status !== "open" || !voterRef) return;

      const prevVotes =
        typeof prop.data._votesByVoter === "object" && prop.data._votesByVoter !== null
          ? { ...(prop.data._votesByVoter as Record<string, unknown>) }
          : {};
      const existingVote = prevVotes[voterRef];
      const prevDate =
        typeof existingVote === "object" && existingVote !== null && "effectiveDate" in existingVote
          ? String((existingVote as { effectiveDate: string }).effectiveDate)
          : "";
      const prevSeq =
        typeof existingVote === "object" && existingVote !== null && "seq" in existingVote
          ? Number((existingVote as { seq: number }).seq)
          : -1;
      if (!prevDate || event.effectiveDate > prevDate || (event.effectiveDate === prevDate && event.seq >= prevSeq)) {
        prevVotes[voterRef] = {
          choice: voteChoice,
          effectiveDate: event.effectiveDate,
          seq: event.seq,
        };
      }
      ctx.upsertEntity("tribal.proposal", proposalRef, { _votesByVoter: prevVotes }, event);
      ctx.emitRegisterEntry("tribal.governanceLedger", proposalRef, event, {
        kind: "vote",
        proposalRef,
        voterRef,
        voteChoice,
        note: String(event.payload.note ?? ""),
      });
    } else if (event.intentId === "tribal.closeProposal") {
      const proposalRef = String(event.payload.proposalRef ?? "");
      const prop = ctx.entities["tribal.proposal"]?.[proposalRef];
      if (!prop || prop.data.status !== "open") return;

      const votesMap =
        typeof prop.data._votesByVoter === "object" && prop.data._votesByVoter !== null
          ? (prop.data._votesByVoter as Record<string, unknown>)
          : {};
      let approvals = 0;
      let abstentions = 0;
      let blocks = 0;
      for (const entry of Object.values(votesMap)) {
        const choice =
          typeof entry === "string"
            ? entry
            : typeof entry === "object" && entry !== null && "choice" in entry
              ? String((entry as { choice: string }).choice)
              : "";
        if (choice === "approve") approvals += 1;
        else if (choice === "abstain") abstentions += 1;
        else if (choice === "block") blocks += 1;
      }
      const { entityStatus } = computeProposalOutcome({
        approvals,
        abstentions,
        blocks,
        quorumRequired: Number(prop.data.quorumRequired ?? 2),
        thresholdPct: Number(prop.data.thresholdPct ?? 60),
      });

      ctx.upsertEntity(
        "tribal.proposal",
        proposalRef,
        {
          status: entityStatus,
          closedDate: event.effectiveDate,
          ...(event.payload.closingNote ? { closingNote: String(event.payload.closingNote) } : {}),
        },
        event,
      );
      ctx.emitRegisterEntry("tribal.governanceLedger", proposalRef, event, {
        kind: "close",
        proposalRef,
      });
    }
  },
  reduceRegister(registerId, sortedEntries, entities) {
    if (registerId === "tribal.commonsLedger") {
      return reduceCommonsLedger(sortedEntries, entities);
    }
    if (registerId === "tribal.governanceLedger") {
      return reduceGovernanceLedger(sortedEntries, entities);
    }
    return [];
  },
});

export const tribalPackage = defineAppPackage({
  def: tribalApp,
  handler: tribalHandler,
  seedIntents: [
    {
      intentId: "tribal.createClan",
      effectiveDate: "2026-01-03",
      payload: {
        __eventId: "clan-ridge",
        alias: "@north-ridge-band",
        territoryTag: "#north-ridge",
        stewardAlias: "@tane",
        quorumDefault: 2,
        charterNote: "Seasonal commons stewardship and watershed care.",
      },
    },
    {
      intentId: "tribal.createClan",
      effectiveDate: "2026-01-03",
      payload: {
        __eventId: "clan-valley",
        alias: "@valley-circle",
        territoryTag: "#south-valley",
        stewardAlias: "@sara",
        quorumDefault: 2,
        charterNote: "Shared seed bank, kiln, and mutual aid reserve.",
      },
    },
    {
      intentId: "core.createContact",
      effectiveDate: "2026-01-04",
      payload: { __eventId: "acct-tane", alias: "@tane", type: "peer", notes: "Council steward for @north-ridge-band." },
    },
    {
      intentId: "core.createContact",
      effectiveDate: "2026-01-04",
      payload: { __eventId: "acct-sara", alias: "@sara", type: "peer", notes: "Seed vault keeper for @valley-circle." },
    },
    {
      intentId: "core.createContact",
      effectiveDate: "2026-01-04",
      payload: { __eventId: "acct-mira", alias: "@mira", type: "peer", notes: "Tool pool coordinator and council member." },
    },
    {
      intentId: "tribal.enrollMember",
      effectiveDate: "2026-01-05",
      payload: { contactId: "acct-tane", clanRef: "clan-ridge", tribalRole: "council", stewardScope: "#watershed" },
    },
    {
      intentId: "tribal.enrollMember",
      effectiveDate: "2026-01-05",
      payload: { contactId: "acct-sara", clanRef: "clan-valley", tribalRole: "keeper", stewardScope: "#seed-vault" },
    },
    {
      intentId: "tribal.enrollMember",
      effectiveDate: "2026-01-05",
      payload: { contactId: "acct-mira", clanRef: "clan-ridge", tribalRole: "steward", stewardScope: "#community-kiln" },
    },
    {
      intentId: "tribal.registerCommons",
      effectiveDate: "2026-01-06",
      payload: {
        __eventId: "commons-kiln",
        alias: "#community-kiln",
        clanRef: "clan-ridge",
        commonsKind: "tool-pool",
        keeperAlias: "@mira",
        accessPolicy: "open",
        unitLabel: "firings",
        notes: "Shared wood-fired kiln open for scheduled community firings.",
      },
    },
    {
      intentId: "tribal.registerCommons",
      effectiveDate: "2026-01-06",
      payload: {
        __eventId: "commons-seeds",
        alias: "#seed-vault",
        clanRef: "clan-valley",
        commonsKind: "seed-bank",
        keeperAlias: "@sara",
        accessPolicy: "clan-only",
        unitLabel: "packets",
        notes: "Heirloom vegetable and grain seed reserve.",
      },
    },
    {
      intentId: "tribal.recordCommonsFlow",
      effectiveDate: "2026-01-08",
      payload: {
        commonsRef: "commons-seeds",
        flowKind: "contribute",
        quantity: 40,
        contributorRef: "acct-sara",
        effectiveDate: "2026-01-08",
        note: "Autumn harvest seed packets logged.",
      },
    },
    {
      intentId: "tribal.recordCommonsFlow",
      effectiveDate: "2026-01-09",
      payload: {
        commonsRef: "commons-seeds",
        flowKind: "draw",
        quantity: 8,
        contributorRef: "acct-mira",
        effectiveDate: "2026-01-09",
        note: "Spring starter flats for ridge plot.",
      },
    },
    {
      intentId: "tribal.recordCommonsFlow",
      effectiveDate: "2026-01-10",
      payload: {
        commonsRef: "commons-kiln",
        flowKind: "workday",
        quantity: 2,
        contributorRef: "acct-tane",
        effectiveDate: "2026-01-10",
        note: "Firebrick repair and wood stacking.",
      },
    },
    {
      intentId: "tribal.openProposal",
      effectiveDate: "2026-01-11",
      payload: {
        __eventId: "prop-kiln",
        alias: "#kiln-schedule",
        clanRef: "clan-ridge",
        proposalKind: "stewardship",
        quorumRequired: 2,
        thresholdPct: 60,
        summary: "Run community kiln firings every first and third Saturday through autumn.",
        effectiveDate: "2026-01-11",
      },
    },
    {
      intentId: "tribal.castVote",
      effectiveDate: "2026-01-12",
      payload: {
        proposalRef: "prop-kiln",
        voterRef: "acct-tane",
        voteChoice: "approve",
        effectiveDate: "2026-01-12",
      },
    },
    {
      intentId: "tribal.castVote",
      effectiveDate: "2026-01-12",
      payload: {
        proposalRef: "prop-kiln",
        voterRef: "acct-mira",
        voteChoice: "approve",
        effectiveDate: "2026-01-12",
      },
    },
    {
      intentId: "tribal.closeProposal",
      effectiveDate: "2026-01-13",
      payload: {
        proposalRef: "prop-kiln",
        effectiveDate: "2026-01-13",
        closingNote: "Ratified unanimously by council quorum.",
      },
    },
    {
      intentId: "tribal.openProposal",
      effectiveDate: "2026-01-15",
      payload: {
        __eventId: "prop-seeds",
        alias: "#seed-swap-day",
        clanRef: "clan-valley",
        proposalKind: "allocation",
        quorumRequired: 2,
        thresholdPct: 60,
        summary: "Allocate 15 packets of heirloom squash seeds for the spring inter-clan swap.",
        effectiveDate: "2026-01-15",
      },
    },
    {
      intentId: "tribal.castVote",
      effectiveDate: "2026-01-16",
      payload: {
        proposalRef: "prop-seeds",
        voterRef: "acct-sara",
        voteChoice: "approve",
        effectiveDate: "2026-01-16",
      },
    },
  ],
});

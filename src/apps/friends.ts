/**
 * App: Friends & Acquaintances Projects, Circles, Invites, Gear Loans & Shared Tabs
 * Flat, symmetric peer coordination with collaborative side-projects, 1-click invites,
 * lightweight reciprocity, and gear return tracking.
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

const CLOSENESS_OPTIONS = ["inner", "close", "crew", "acquaintance"];
const PROJECT_VISIBILITY_OPTIONS = ["friends-only", "acquaintances-welcome", "open-collab"];
const PROJECT_STAGE_OPTIONS = ["spark", "active", "shipping", "done"];

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function normalizePeerHandle(raw: unknown): string {
  const cleaned = String(raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9@_-]/g, "")
    .replace(/^@+/, "")
    .slice(0, 32);
  return cleaned ? `@${cleaned}` : "@peer";
}

function normalizeProjectHandle(raw: unknown): string {
  const cleaned = String(raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9#_-]/g, "")
    .replace(/^#+/, "")
    .slice(0, 44);
  return cleaned ? `#${cleaned}` : "#project";
}

function parseHandleList(raw: unknown): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of String(raw ?? "").split(",")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const handle = normalizePeerHandle(trimmed);
    if (!seen.has(handle)) {
      seen.add(handle);
      out.push(handle);
    }
  }
  return out;
}

export const friendsApp = defineApp({
  id: "friends",
  version: "0.3.0",
  label: "Friends & Projects",
  description:
    "Friends & acquaintances side-projects, one-click invites, peer circles, borrowed gear loans, and shared tabs.",
  category: "community",
  scope: {
    claimedShells: ["crew"],
    optionalBridges: ["chat"],
  },
  dependencies: ["core"],
  uiModuleUrl: "/apps/friends-ui.js",
  capabilities: {
    writeEntities: ["core.contact"],
  },
  traits: [
    defineTrait({
      id: "friends.peer",
      label: "Friend Peer",
      description: "Connects Directory accounts to a flat friend circle, closeness ring, skills, and invite status.",
      fields: [
        {
          name: "friendCircleRef",
          label: "Friend Circle",
          type: "ref",
          refEntity: "friends.circle",
          hint: "Optional primary circle for this peer",
        },
        {
          name: "closeness",
          label: "Closeness",
          type: "enum",
          options: CLOSENESS_OPTIONS,
          defaultValue: "close",
        },
        {
          name: "vouchedByAlias",
          label: "Vouched By",
          type: "string",
          placeholder: "@kai",
        },
        {
          name: "peerSkills",
          label: "Skills & Interests",
          type: "string",
          placeholder: "#design, #woodwork, #photo",
        },
        {
          name: "inviteStatus",
          label: "Invite Status",
          type: "enum",
          options: ["active", "invited", "joined"],
          defaultValue: "active",
        },
      ],
      listColumns: [
        { field: "friendCircleRef", label: "Friend Circle", format: "ref" },
        { field: "closeness", label: "Closeness", format: "badge" },
        { field: "inviteStatus", label: "Invite", format: "badge" },
      ],
    }),
  ],
  traitExtensions: [
    {
      targetEntityId: "core.contact",
      traitId: "friends.peer",
    },
  ],
  entities: [
    defineEntity({
      id: "friends.project",
      label: "Project",
      pluralLabel: "Projects",
      description: "Shared side-projects, builds, creative jams, and trips across friends and acquaintances.",
      titleField: "alias",
      traits: ["core.aliased", "core.timestamped", "core.commentable"],
      createIntentId: "friends.createProject",
      actionIntentIds: ["friends.joinProject", "friends.sendInvite", "friends.updateProject"],
      fields: [
        {
          name: "summary",
          label: "Goal",
          type: "string",
          required: true,
          placeholder: "Build cedar sauna & weekend plunge",
        },
        {
          name: "visibility",
          label: "Openness",
          type: "enum",
          required: true,
          options: PROJECT_VISIBILITY_OPTIONS,
          defaultValue: "acquaintances-welcome",
        },
        {
          name: "stage",
          label: "Stage",
          type: "enum",
          options: PROJECT_STAGE_OPTIONS,
          defaultValue: "active",
        },
        { name: "circleRef", label: "Circle", type: "ref", refEntity: "friends.circle" },
        { name: "leadRef", label: "Steward", type: "ref", refEntity: "core.contact" },
        {
          name: "lookingFor",
          label: "Looking For",
          type: "string",
          placeholder: "Extra hands, riso ink, UX feedback",
        },
        { name: "targetDate", label: "Target Date", type: "date" },
        { name: "chatRoomKey", label: "Chat Room", type: "string", placeholder: "#proj-zine" },
        { name: "memberAliases", label: "Collaborators", type: "string", placeholder: "@zoe, @maya" },
        { name: "memberCount", label: "Collaborator Count", type: "integer", defaultValue: 0 },
        { name: "inviteCount", label: "Invites Sent", type: "integer", defaultValue: 0 },
      ],
      listColumns: [
        { field: "alias", label: "Project", format: "text" },
        { field: "summary", label: "Goal", format: "text" },
        { field: "visibility", label: "Openness", format: "badge" },
        { field: "stage", label: "Stage", format: "badge" },
        { field: "memberCount", label: "Collaborators", format: "number" },
        { field: "inviteCount", label: "Invites", format: "number" },
      ],
    }),
    defineEntity({
      id: "friends.invite",
      label: "Invite",
      pluralLabel: "Invites",
      description: "One-click friend and acquaintance invitations linked to projects, circles, and chat rooms.",
      titleField: "inviteCode",
      traits: ["core.timestamped", "core.commentable"],
      createIntentId: "friends.sendInvite",
      actionIntentIds: ["friends.acceptInvite"],
      rowActionIntents: [
        { intentId: "friends.acceptInvite", refField: "inviteId", whenField: "status", whenValue: "sent" },
      ],
      fields: [
        { name: "inviteCode", label: "Invite #", type: "string", required: true, placeholder: "INV-101" },
        { name: "recipientAlias", label: "Handle", type: "string", required: true, placeholder: "@maya" },
        { name: "recipientRef", label: "Peer Account", type: "ref", refEntity: "core.contact" },
        {
          name: "closeness",
          label: "Closeness",
          type: "enum",
          required: true,
          options: CLOSENESS_OPTIONS,
          defaultValue: "acquaintance",
        },
        { name: "projectRef", label: "Project", type: "ref", refEntity: "friends.project" },
        { name: "circleRef", label: "Circle", type: "ref", refEntity: "friends.circle" },
        { name: "roomKey", label: "Chat Room", type: "string", placeholder: "#general" },
        { name: "note", label: "Invite Note", type: "string", placeholder: "Hop into our project & chat!" },
        {
          name: "status",
          label: "Status",
          type: "enum",
          options: ["sent", "joined"],
          defaultValue: "sent",
        },
      ],
      listColumns: [
        { field: "inviteCode", label: "Invite #", format: "text" },
        { field: "recipientAlias", label: "Handle", format: "text" },
        { field: "closeness", label: "Closeness", format: "badge" },
        { field: "projectRef", label: "Project", format: "ref" },
        { field: "status", label: "Status", format: "badge" },
      ],
    }),
    defineEntity({
      id: "friends.circle",
      label: "Circle",
      pluralLabel: "Friend Circles",
      description: "Flat, low-friction hangout and mutual-favor circles keyed by #alias handles.",
      titleField: "alias",
      traits: ["core.aliased", "core.timestamped", "core.commentable"],
      createIntentId: "friends.createCircle",
      actionIntentIds: ["friends.connectPeer", "friends.createProject", "friends.logTab"],
      fields: [
        {
          name: "cadence",
          label: "Cadence",
          type: "enum",
          required: true,
          options: ["weekly", "monthly", "seasonal", "ad-hoc"],
          defaultValue: "weekly",
        },
        { name: "areaTag", label: "Area", type: "string", placeholder: "#eastside" },
        { name: "vibeNote", label: "Circle Note", type: "text", placeholder: "Trails, potlucks, and borrowed tools" },
      ],
      listColumns: [
        { field: "alias", label: "Circle", format: "text" },
        { field: "cadence", label: "Cadence", format: "badge" },
        { field: "areaTag", label: "Area", format: "text" },
      ],
    }),
    defineEntity({
      id: "friends.loan",
      label: "Loan",
      pluralLabel: "Gear Loans",
      description: "Tracks who borrowed shared gear, books, or tools and when they are due back.",
      titleField: "itemAlias",
      traits: ["core.timestamped", "core.commentable"],
      createIntentId: "friends.lendItem",
      actionIntentIds: ["friends.returnItem"],
      rowActionIntents: [
        { intentId: "friends.returnItem", refField: "loanId", whenField: "status", whenValue: "out" },
      ],
      fields: [
        { name: "itemAlias", label: "Item Tag", type: "string", required: true, placeholder: "#4p-tent" },
        { name: "lenderRef", label: "Lender", type: "ref", refEntity: "core.contact", required: true },
        { name: "borrowerRef", label: "Borrower", type: "ref", refEntity: "core.contact", required: true },
        { name: "dueDate", label: "Due Date", type: "date", required: true },
        {
          name: "status",
          label: "Status",
          type: "enum",
          options: ["out", "returned"],
          defaultValue: "out",
        },
        { name: "note", label: "Note", type: "string", placeholder: "Check stakes before packing away" },
      ],
      listColumns: [
        { field: "itemAlias", label: "Item", format: "text" },
        { field: "lenderRef", label: "Lender", format: "ref" },
        { field: "borrowerRef", label: "Borrower", format: "ref" },
        { field: "dueDate", label: "Due", format: "date" },
        { field: "status", label: "Status", format: "badge" },
      ],
    }),
    defineEntity({
      id: "friends.tab",
      label: "Tab",
      pluralLabel: "Shared Tabs & Favors",
      description: "Lightweight expense splits, rides, meals, and favors settled informally across peers.",
      titleField: "tabCode",
      traits: ["core.timestamped", "core.commentable"],
      createIntentId: "friends.logTab",
      actionIntentIds: ["friends.settleTab"],
      rowActionIntents: [
        { intentId: "friends.settleTab", refField: "tabId", whenField: "status", whenValue: "open" },
      ],
      fields: [
        { name: "tabCode", label: "Tab #", type: "string", required: true, placeholder: "TAB-101" },
        { name: "circleRef", label: "Circle", type: "ref", refEntity: "friends.circle" },
        { name: "fromContactRef", label: "Covered By", type: "ref", refEntity: "core.contact", required: true },
        { name: "toContactRef", label: "For Peer", type: "ref", refEntity: "core.contact", required: true },
        {
          name: "favorKind",
          label: "Kind",
          type: "enum",
          required: true,
          options: ["split", "favor", "ride", "meal", "tickets"],
          defaultValue: "split",
        },
        { name: "amount", label: "Amount", type: "currency", required: true, min: 0, step: 0.01, defaultValue: 0 },
        { name: "summary", label: "Summary", type: "string", required: true, placeholder: "Cabin groceries split" },
        {
          name: "status",
          label: "Status",
          type: "enum",
          options: ["open", "settled"],
          defaultValue: "open",
        },
      ],
      listColumns: [
        { field: "tabCode", label: "Tab #", format: "text" },
        { field: "fromContactRef", label: "Covered By", format: "ref" },
        { field: "toContactRef", label: "For Peer", format: "ref" },
        { field: "favorKind", label: "Kind", format: "badge" },
        { field: "amount", label: "Amount", format: "currency" },
        { field: "status", label: "Status", format: "badge" },
      ],
    }),
  ],
  intents: [
    defineIntent({
      id: "friends.createProject",
      label: "New Project",
      description: "Start a shared friend or acquaintance project with its own live chat thread.",
      category: "entity",
      targetEntityId: "friends.project",
      includeExtensionTraitFields: true,
      supportsEffectiveDate: true,
      summaryTemplate: "Started project {alias} ({visibility})",
      fields: [
        { name: "alias", label: "Project Handle", type: "string", required: true, placeholder: "#neighborhood-zine" },
        {
          name: "summary",
          label: "Goal",
          type: "string",
          required: true,
          placeholder: "Print a spring community zine & launch hang",
        },
        {
          name: "visibility",
          label: "Openness",
          type: "enum",
          required: true,
          options: PROJECT_VISIBILITY_OPTIONS,
          defaultValue: "acquaintances-welcome",
        },
        {
          name: "stage",
          label: "Stage",
          type: "enum",
          options: PROJECT_STAGE_OPTIONS,
          defaultValue: "active",
        },
        { name: "circleRef", label: "Circle", type: "ref", refEntity: "friends.circle" },
        { name: "leadRef", label: "Steward", type: "ref", refEntity: "core.contact" },
        { name: "lookingFor", label: "Looking For", type: "string", placeholder: "Extra hands, tools, design eyes" },
        { name: "targetDate", label: "Target Date", type: "date" },
      ],
    }),
    defineIntent({
      id: "friends.updateProject",
      label: "Update Project",
      description: "Update a project's goal, stage, openness, target date, or needed skills.",
      category: "entity",
      targetEntityId: "friends.project",
      includeExtensionTraitFields: true,
      supportsEffectiveDate: true,
      summaryTemplate: "Updated project {alias} ({stage})",
      fields: [
        { name: "projectId", label: "Project", type: "ref", refEntity: "friends.project", required: true },
        { name: "alias", label: "Project Handle", type: "string", required: true, placeholder: "#neighborhood-zine" },
        { name: "summary", label: "Goal", type: "string", required: true },
        {
          name: "visibility",
          label: "Openness",
          type: "enum",
          required: true,
          options: PROJECT_VISIBILITY_OPTIONS,
          defaultValue: "acquaintances-welcome",
        },
        {
          name: "stage",
          label: "Stage",
          type: "enum",
          required: true,
          options: PROJECT_STAGE_OPTIONS,
          defaultValue: "active",
        },
        { name: "circleRef", label: "Circle", type: "ref", refEntity: "friends.circle" },
        { name: "leadRef", label: "Steward", type: "ref", refEntity: "core.contact" },
        { name: "lookingFor", label: "Looking For", type: "string" },
        { name: "targetDate", label: "Target Date", type: "date" },
      ],
    }),
    defineIntent({
      id: "friends.joinProject",
      label: "Join Project",
      description: "Add a friend, acquaintance, or yourself as a collaborator on a project.",
      category: "register",
      targetEntityId: "friends.project",
      supportsEffectiveDate: true,
      summaryTemplate: "Joined project {projectId}",
      fields: [
        { name: "projectId", label: "Project", type: "ref", refEntity: "friends.project", required: true },
        { name: "contactRef", label: "Peer Account", type: "ref", refEntity: "core.contact" },
        { name: "memberAlias", label: "Handle", type: "string", placeholder: "@maya" },
        { name: "roleNote", label: "Contribution", type: "string", placeholder: "Weekend build & layout" },
      ],
    }),
    defineIntent({
      id: "friends.sendInvite",
      label: "Invite Friend / Acquaintance",
      description: "Record a one-click invite for a friend or acquaintance into this space, project, or chat.",
      category: "register",
      targetEntityId: "friends.invite",
      supportsEffectiveDate: true,
      summaryTemplate: "Invited {recipientAlias} ({closeness})",
      fields: [
        { name: "recipientAlias", label: "Handle", type: "string", required: true, placeholder: "@maya" },
        {
          name: "closeness",
          label: "Closeness",
          type: "enum",
          required: true,
          options: CLOSENESS_OPTIONS,
          defaultValue: "acquaintance",
        },
        { name: "recipientRef", label: "Existing Peer", type: "ref", refEntity: "core.contact" },
        { name: "projectRef", label: "Project", type: "ref", refEntity: "friends.project" },
        { name: "circleRef", label: "Circle", type: "ref", refEntity: "friends.circle" },
        { name: "roomKey", label: "Chat Room", type: "string", placeholder: "#general" },
        { name: "inviteCode", label: "Invite #", type: "string", placeholder: "INV-101" },
        { name: "note", label: "Invite Note", type: "string", placeholder: "Hop in to collaborate & chat!" },
      ],
    }),
    defineIntent({
      id: "friends.acceptInvite",
      label: "Accept Invite",
      description: "Mark an invitation joined and connect the peer into any linked project.",
      category: "register",
      targetEntityId: "friends.invite",
      supportsEffectiveDate: true,
      summaryTemplate: "Accepted invite {inviteId}",
      fields: [
        { name: "inviteId", label: "Invite", type: "ref", refEntity: "friends.invite", required: true },
        { name: "note", label: "Note", type: "string", placeholder: "Joined via one-click link" },
      ],
    }),
    defineIntent({
      id: "friends.createCircle",
      label: "New Circle",
      description: "Create a flat friend circle for hangouts, trips, or local favors.",
      category: "entity",
      targetEntityId: "friends.circle",
      includeExtensionTraitFields: true,
      summaryTemplate: "Created friend circle {alias} ({cadence})",
      fields: [
        { name: "alias", label: "Alias", type: "string", required: true, placeholder: "#trail-crew" },
        {
          name: "cadence",
          label: "Cadence",
          type: "enum",
          required: true,
          options: ["weekly", "monthly", "seasonal", "ad-hoc"],
          defaultValue: "weekly",
        },
        { name: "areaTag", label: "Area", type: "string", placeholder: "#eastside" },
        { name: "vibeNote", label: "Circle Note", type: "text", placeholder: "What brings this crew together" },
      ],
    }),
    defineIntent({
      id: "friends.updateCircle",
      label: "Update Circle",
      description: "Update a friend circle handle, cadence, area tag, or note.",
      category: "entity",
      targetEntityId: "friends.circle",
      includeExtensionTraitFields: true,
      summaryTemplate: "Updated circle {alias}",
      fields: [
        { name: "circleId", label: "Circle", type: "ref", refEntity: "friends.circle", required: true },
        { name: "alias", label: "Alias", type: "string", required: true, placeholder: "#trail-crew" },
        {
          name: "cadence",
          label: "Cadence",
          type: "enum",
          required: true,
          options: ["weekly", "monthly", "seasonal", "ad-hoc"],
          defaultValue: "weekly",
        },
        { name: "areaTag", label: "Area", type: "string", placeholder: "#eastside" },
        { name: "vibeNote", label: "Circle Note", type: "text", placeholder: "What brings this crew together" },
      ],
    }),
    defineIntent({
      id: "friends.connectPeer",
      label: "Connect Peer",
      description: "Link a Directory @alias account into a friend circle or closeness ring.",
      category: "entity",
      targetEntityId: "core.contact",
      supportsEffectiveDate: true,
      summaryTemplate: "Connected {contactId} ({closeness})",
      fields: [
        { name: "contactId", label: "Peer Account", type: "ref", refEntity: "core.contact", required: true },
        { name: "circleRef", label: "Circle", type: "ref", refEntity: "friends.circle" },
        {
          name: "closeness",
          label: "Closeness",
          type: "enum",
          required: true,
          options: CLOSENESS_OPTIONS,
          defaultValue: "close",
        },
        { name: "vouchedByAlias", label: "Vouched By", type: "string", placeholder: "@kai" },
        { name: "peerSkills", label: "Skills & Interests", type: "string", placeholder: "#design, #solar" },
      ],
    }),
    defineIntent({
      id: "friends.lendItem",
      label: "Lend Gear",
      description: "Record an item lent from one peer to another with a friendly due date.",
      category: "register",
      targetEntityId: "friends.loan",
      supportsEffectiveDate: true,
      summaryTemplate: "Lent {itemAlias} from {lenderRef} to {borrowerRef}",
      fields: [
        { name: "itemAlias", label: "Item Tag", type: "string", required: true, placeholder: "#4p-tent" },
        { name: "lenderRef", label: "Lender", type: "ref", refEntity: "core.contact", required: true },
        { name: "borrowerRef", label: "Borrower", type: "ref", refEntity: "core.contact", required: true },
        { name: "dueDate", label: "Due Date", type: "date", required: true },
        { name: "effectiveDate", label: "Loan Date", type: "date", required: true },
        { name: "note", label: "Note", type: "string", placeholder: "Optional pickup or care note" },
      ],
    }),
    defineIntent({
      id: "friends.returnItem",
      label: "Return Gear",
      description: "Mark a borrowed item returned in good shape.",
      category: "register",
      supportsEffectiveDate: true,
      summaryTemplate: "Returned loaned item {loanId}",
      fields: [
        { name: "loanId", label: "Loan", type: "ref", refEntity: "friends.loan", required: true },
        { name: "effectiveDate", label: "Return Date", type: "date", required: true },
        { name: "note", label: "Return Note", type: "string", placeholder: "Dropped off clean and dry" },
      ],
    }),
    defineIntent({
      id: "friends.logTab",
      label: "Log Tab / Favor",
      description: "Track a shared expense split, ride, meal, or favor between two peers.",
      category: "register",
      targetEntityId: "friends.tab",
      supportsEffectiveDate: true,
      summaryTemplate: "Logged {favorKind} tab {tabCode} ({amount})",
      fields: [
        { name: "tabCode", label: "Tab #", type: "string", required: true, placeholder: "TAB-103" },
        { name: "circleRef", label: "Circle", type: "ref", refEntity: "friends.circle" },
        { name: "fromContactRef", label: "Covered By", type: "ref", refEntity: "core.contact", required: true },
        { name: "toContactRef", label: "For Peer", type: "ref", refEntity: "core.contact", required: true },
        {
          name: "favorKind",
          label: "Kind",
          type: "enum",
          required: true,
          options: ["split", "favor", "ride", "meal", "tickets"],
          defaultValue: "split",
        },
        { name: "amount", label: "Amount", type: "currency", required: true, min: 0, step: 0.01, defaultValue: 0 },
        { name: "summary", label: "Summary", type: "string", required: true, placeholder: "Concert tickets split" },
        { name: "effectiveDate", label: "Date", type: "date", required: true },
      ],
    }),
    defineIntent({
      id: "friends.settleTab",
      label: "Settle Tab",
      description: "Mark an open peer tab or split settled.",
      category: "register",
      supportsEffectiveDate: true,
      summaryTemplate: "Settled tab {tabId}",
      fields: [
        { name: "tabId", label: "Tab", type: "ref", refEntity: "friends.tab", required: true },
        { name: "effectiveDate", label: "Settlement Date", type: "date", required: true },
        { name: "note", label: "Note", type: "string", placeholder: "Covered dinner next round" },
      ],
    }),
  ],
  registers: [
    defineRegister({
      id: "friends.projectLedger",
      label: "Project Momentum",
      description: "Collaborative project stages, openness across friends & acquaintances, and invite conversion.",
      columns: [
        { key: "projectAlias", label: "Project", format: "text" },
        { key: "visibility", label: "Openness", format: "badge" },
        { key: "stage", label: "Stage", format: "badge" },
        { key: "collaborators", label: "Collaborators", format: "number" },
        { key: "invitesSent", label: "Invites", format: "number" },
        { key: "joinedCount", label: "Joined", format: "number" },
        { key: "lastDate", label: "Last Active", format: "date" },
      ],
    }),
    defineRegister({
      id: "friends.reciprocityLedger",
      label: "Peer Tabs & Reciprocity",
      description: "Zero-sum open tab balances and favor counts across friends.",
      columns: [
        { key: "peerAlias", label: "Peer", format: "text" },
        { key: "tabsOpen", label: "Open Tabs", format: "number" },
        { key: "favorsGiven", label: "Favors Given", format: "number" },
        { key: "amountOwed", label: "Owed", format: "currency" },
        { key: "amountOwing", label: "Owing", format: "currency" },
        { key: "netBalance", label: "Net", format: "currency" },
        { key: "standing", label: "Standing", format: "badge" },
        { key: "lastDate", label: "Last Activity", format: "date" },
      ],
    }),
    defineRegister({
      id: "friends.loanLedger",
      label: "Gear Loan Standing",
      description: "Active borrowed gear, lent items, and return reliability per peer.",
      columns: [
        { key: "peerAlias", label: "Peer", format: "text" },
        { key: "lentOut", label: "Lent Out", format: "number" },
        { key: "borrowedOut", label: "Borrowed", format: "number" },
        { key: "returnedCount", label: "Returned", format: "number" },
        { key: "status", label: "Status", format: "badge" },
        { key: "lastDate", label: "Last Move", format: "date" },
      ],
    }),
  ],
});

export function reduceProjectLedger(
  sortedEntries: RegisterEntry[],
  entities: Record<string, Record<string, EntityRecord>>,
): RegisterRow[] {
  const buckets = new Map<
    string,
    {
      projectId: string;
      visibility: string;
      stage: string;
      members: Set<string>;
      invitesSent: number;
      joinedCount: number;
      lastDate: string;
    }
  >();

  const ensure = (projectId: string, effectiveDate: string) => {
    let b = buckets.get(projectId);
    if (!b) {
      b = {
        projectId,
        visibility: "acquaintances-welcome",
        stage: "active",
        members: new Set<string>(),
        invitesSent: 0,
        joinedCount: 0,
        lastDate: effectiveDate,
      };
      buckets.set(projectId, b);
    }
    if (!b.lastDate || effectiveDate >= b.lastDate) {
      b.lastDate = effectiveDate;
    }
    return b;
  };

  for (const entry of sortedEntries) {
    const projectId = String(entry.data.projectId ?? entry.groupKey ?? "").trim();
    if (!projectId) continue;
    const kind = String(entry.data.kind ?? "create");
    const b = ensure(projectId, entry.effectiveDate);

    if (kind === "create" || kind === "update") {
      if (entry.data.visibility) b.visibility = String(entry.data.visibility);
      if (entry.data.stage) b.stage = String(entry.data.stage);
      if (entry.data.leadAlias) b.members.add(normalizePeerHandle(entry.data.leadAlias));
    } else if (kind === "join") {
      if (entry.data.memberAlias) b.members.add(normalizePeerHandle(entry.data.memberAlias));
    } else if (kind === "invite") {
      b.invitesSent += 1;
    } else if (kind === "accept") {
      b.joinedCount += 1;
      if (entry.data.memberAlias) b.members.add(normalizePeerHandle(entry.data.memberAlias));
    }
  }

  const projects = entities["friends.project"] ?? {};
  const rows: RegisterRow[] = [];
  for (const b of buckets.values()) {
    const proj = projects[b.projectId];
    rows.push({
      groupKey: b.projectId,
      values: {
        projectId: b.projectId,
        projectAlias: String(proj?.data.alias ?? b.projectId),
        visibility: String(proj?.data.visibility ?? b.visibility),
        stage: String(proj?.data.stage ?? b.stage),
        collaborators: b.members.size,
        invitesSent: b.invitesSent,
        joinedCount: b.joinedCount,
        lastDate: b.lastDate,
      },
    });
  }

  return rows.sort((a, b) =>
    String(a.values.projectAlias).localeCompare(String(b.values.projectAlias)),
  );
}

export function reduceReciprocityLedger(
  sortedEntries: RegisterEntry[],
  entities: Record<string, Record<string, EntityRecord>>,
): RegisterRow[] {
  const buckets = new Map<
    string,
    {
      contactId: string;
      tabsOpen: number;
      favorsGiven: number;
      amountOwed: number;
      amountOwing: number;
      lastDate: string;
    }
  >();

  const ensure = (contactId: string, effectiveDate: string) => {
    let b = buckets.get(contactId);
    if (!b) {
      b = {
        contactId,
        tabsOpen: 0,
        favorsGiven: 0,
        amountOwed: 0,
        amountOwing: 0,
        lastDate: effectiveDate,
      };
      buckets.set(contactId, b);
    }
    b.lastDate = effectiveDate;
    return b;
  };

  for (const entry of sortedEntries) {
    const contactId = String(entry.data.contactId ?? entry.groupKey);
    const kind = String(entry.data.kind ?? "open");
    const role = String(entry.data.role ?? "from");
    const amount = Math.max(0, Number(entry.data.amount ?? 0));
    const b = ensure(contactId, entry.effectiveDate);

    if (kind === "open") {
      b.tabsOpen += 1;
      if (role === "from") {
        b.favorsGiven += 1;
        b.amountOwed += amount;
      } else {
        b.amountOwing += amount;
      }
    } else if (kind === "settle") {
      b.tabsOpen = Math.max(0, b.tabsOpen - 1);
      if (role === "from") {
        b.amountOwed -= amount;
      } else {
        b.amountOwing -= amount;
      }
    }
  }

  const contacts = entities["core.contact"] ?? {};
  const rows: RegisterRow[] = [];
  for (const b of buckets.values()) {
    const amountOwed = round2(Math.max(0, b.amountOwed));
    const amountOwing = round2(Math.max(0, b.amountOwing));
    const netBalance = round2(amountOwed - amountOwing);
    const standing = netBalance > 0 ? "Owed" : netBalance < 0 ? "Owes" : "Even";
    rows.push({
      groupKey: b.contactId,
      values: {
        contactId: b.contactId,
        peerAlias: String(contacts[b.contactId]?.data.alias ?? b.contactId),
        tabsOpen: b.tabsOpen,
        favorsGiven: b.favorsGiven,
        amountOwed,
        amountOwing,
        netBalance,
        standing,
        lastDate: b.lastDate,
      },
    });
  }

  return rows.sort((a, b) =>
    String(a.values.peerAlias).localeCompare(String(b.values.peerAlias)),
  );
}

export function reduceLoanLedger(
  sortedEntries: RegisterEntry[],
  entities: Record<string, Record<string, EntityRecord>>,
): RegisterRow[] {
  const buckets = new Map<
    string,
    { contactId: string; lentOut: number; borrowedOut: number; returnedCount: number; lastDate: string }
  >();

  const ensure = (contactId: string, effectiveDate: string) => {
    let b = buckets.get(contactId);
    if (!b) {
      b = { contactId, lentOut: 0, borrowedOut: 0, returnedCount: 0, lastDate: effectiveDate };
      buckets.set(contactId, b);
    }
    b.lastDate = effectiveDate;
    return b;
  };

  for (const entry of sortedEntries) {
    const contactId = String(entry.data.contactId ?? entry.groupKey);
    const kind = String(entry.data.kind ?? "lend");
    const role = String(entry.data.role ?? "borrower");
    const b = ensure(contactId, entry.effectiveDate);

    if (kind === "lend") {
      if (role === "lender") b.lentOut += 1;
      else b.borrowedOut += 1;
    } else if (kind === "return") {
      if (role === "lender") b.lentOut = Math.max(0, b.lentOut - 1);
      else b.borrowedOut = Math.max(0, b.borrowedOut - 1);
      b.returnedCount += 1;
    }
  }

  const contacts = entities["core.contact"] ?? {};
  const rows: RegisterRow[] = [];
  for (const b of buckets.values()) {
    const status = b.lentOut > 0 || b.borrowedOut > 0 ? "Items Out" : "All Returned";
    rows.push({
      groupKey: b.contactId,
      values: {
        contactId: b.contactId,
        peerAlias: String(contacts[b.contactId]?.data.alias ?? b.contactId),
        lentOut: b.lentOut,
        borrowedOut: b.borrowedOut,
        returnedCount: b.returnedCount,
        status,
        lastDate: b.lastDate,
      },
    });
  }

  return rows.sort((a, b) =>
    String(a.values.peerAlias).localeCompare(String(b.values.peerAlias)),
  );
}

export const friendsHandler = defineAppHandler(friendsApp, {
  appId: "friends",
  applyEvent(event, ctx) {
    if (event.intentId === "friends.createProject") {
      const alias = normalizeProjectHandle(event.payload.alias);
      const leadRef = String(event.payload.leadRef ?? "").trim();
      const leadContact = leadRef ? ctx.entities["core.contact"]?.[leadRef] : undefined;
      const leadAlias = leadContact
        ? normalizePeerHandle(leadContact.data.alias)
        : normalizePeerHandle(event.actorAlias);
      const initialMembers = [leadAlias];
      const visibility = String(event.payload.visibility ?? "acquaintances-welcome");
      const stage = String(event.payload.stage ?? "active");
      const chatRoomKey = `record:friends.project:${event.id}`;

      ctx.upsertEntity(
        "friends.project",
        event.id,
        {
          ...event.payload,
          alias,
          visibility,
          stage,
          chatRoomKey,
          memberAliases: initialMembers.join(", "),
          memberCount: initialMembers.length,
          inviteCount: 0,
        },
        event,
      );
      ctx.emitRegisterEntry("friends.projectLedger", event.id, event, {
        kind: "create",
        projectId: event.id,
        visibility,
        stage,
        leadAlias,
      });
    } else if (event.intentId === "friends.updateProject") {
      const projectId = String(event.payload.projectId ?? "").trim();
      const existing = ctx.entities["friends.project"]?.[projectId];
      if (!projectId || !existing) return;
      const { projectId: _id, ...patch } = event.payload;
      const alias = patch.alias ? normalizeProjectHandle(patch.alias) : String(existing.data.alias ?? "#project");
      const visibility = String(patch.visibility ?? existing.data.visibility ?? "acquaintances-welcome");
      const stage = String(patch.stage ?? existing.data.stage ?? "active");
      ctx.upsertEntity(
        "friends.project",
        projectId,
        {
          ...patch,
          alias,
          visibility,
          stage,
        },
        event,
      );
      ctx.emitRegisterEntry("friends.projectLedger", projectId, event, {
        kind: "update",
        projectId,
        visibility,
        stage,
      });
    } else if (event.intentId === "friends.joinProject") {
      const projectId = String(event.payload.projectId ?? "").trim();
      const project = ctx.entities["friends.project"]?.[projectId];
      if (!project) return;
      const contactRef = String(event.payload.contactRef ?? "").trim();
      const contact = contactRef ? ctx.entities["core.contact"]?.[contactRef] : undefined;
      const memberAlias = contact
        ? normalizePeerHandle(contact.data.alias)
        : event.payload.memberAlias
          ? normalizePeerHandle(event.payload.memberAlias)
          : normalizePeerHandle(event.actorAlias);
      const members = parseHandleList(project.data.memberAliases);
      if (!members.includes(memberAlias)) {
        members.push(memberAlias);
      }
      ctx.upsertEntity(
        "friends.project",
        projectId,
        {
          memberAliases: members.join(", "),
          memberCount: members.length,
        },
        event,
      );
      if (contact) {
        ctx.upsertEntity("core.contact", contactRef, { inviteStatus: "joined" }, event);
      }
      ctx.emitRegisterEntry("friends.projectLedger", projectId, event, {
        kind: "join",
        projectId,
        memberAlias,
      });
    } else if (event.intentId === "friends.sendInvite") {
      const recipientAlias = normalizePeerHandle(event.payload.recipientAlias);
      const closeness = String(event.payload.closeness ?? "acquaintance");
      const projectRef = String(event.payload.projectRef ?? "").trim();
      const circleRef = String(event.payload.circleRef ?? "").trim();
      const existingInvitesCount = Object.keys(ctx.entities["friends.invite"] ?? {}).length;
      const inviteCode =
        String(event.payload.inviteCode ?? "").trim() || `INV-${101 + existingInvitesCount}`;

      // Match or deterministically create the Directory peer record so 1-click invite + DM works immediately
      let contactId = String(event.payload.recipientRef ?? "").trim();
      const contacts = ctx.entities["core.contact"] ?? {};
      if (!contactId || !contacts[contactId]) {
        const matched = Object.values(contacts).find(
          (c) => normalizePeerHandle(c.data.alias) === recipientAlias,
        );
        if (matched) {
          contactId = matched.id;
        } else {
          contactId = `peer-${event.id}`;
          ctx.upsertEntity(
            "core.contact",
            contactId,
            {
              alias: recipientAlias,
              type: "peer",
              closeness,
              inviteStatus: "invited",
              ...(circleRef && ctx.entities["friends.circle"]?.[circleRef] ? { friendCircleRef: circleRef } : {}),
              ...(event.payload.note ? { notes: String(event.payload.note) } : {}),
            },
            event,
          );
        }
      }

      if (contacts[contactId]) {
        ctx.upsertEntity(
          "core.contact",
          contactId,
          {
            ...(contacts[contactId].data.closeness ? {} : { closeness }),
            inviteStatus: contacts[contactId].data.inviteStatus === "joined" ? "joined" : "invited",
            ...(circleRef && !contacts[contactId].data.friendCircleRef && ctx.entities["friends.circle"]?.[circleRef]
              ? { friendCircleRef: circleRef }
              : {}),
          },
          event,
        );
      }

      const project = projectRef ? ctx.entities["friends.project"]?.[projectRef] : undefined;
      const defaultRoom = project
        ? `record:friends.project:${project.id}`
        : `record:core.contact:${contactId}`;
      const roomKey = String(event.payload.roomKey ?? "").trim() || defaultRoom;

      ctx.upsertEntity(
        "friends.invite",
        event.id,
        {
          inviteCode,
          recipientAlias,
          recipientRef: contactId,
          closeness,
          ...(project ? { projectRef: project.id } : {}),
          ...(circleRef && ctx.entities["friends.circle"]?.[circleRef] ? { circleRef } : {}),
          roomKey,
          ...(event.payload.note ? { note: String(event.payload.note) } : {}),
          status: "sent",
        },
        event,
      );

      if (project) {
        ctx.upsertEntity(
          "friends.project",
          project.id,
          {
            inviteCount: Number(project.data.inviteCount ?? 0) + 1,
          },
          event,
        );
        ctx.emitRegisterEntry("friends.projectLedger", project.id, event, {
          kind: "invite",
          projectId: project.id,
          recipientAlias,
        });
      }
    } else if (event.intentId === "friends.acceptInvite") {
      const inviteId = String(event.payload.inviteId ?? "").trim();
      const invite = ctx.entities["friends.invite"]?.[inviteId];
      if (!invite || invite.data.status !== "sent") return;

      const recipientAlias = normalizePeerHandle(invite.data.recipientAlias);
      const recipientRef = String(invite.data.recipientRef ?? "").trim();
      const projectRef = String(invite.data.projectRef ?? "").trim();

      ctx.upsertEntity(
        "friends.invite",
        inviteId,
        {
          status: "joined",
          joinedDate: event.effectiveDate,
          ...(event.payload.note ? { note: String(event.payload.note) } : {}),
        },
        event,
      );

      if (recipientRef && ctx.entities["core.contact"]?.[recipientRef]) {
        ctx.upsertEntity("core.contact", recipientRef, { inviteStatus: "joined" }, event);
      }

      const project = projectRef ? ctx.entities["friends.project"]?.[projectRef] : undefined;
      if (project) {
        const members = parseHandleList(project.data.memberAliases);
        if (!members.includes(recipientAlias)) {
          members.push(recipientAlias);
        }
        ctx.upsertEntity(
          "friends.project",
          project.id,
          {
            memberAliases: members.join(", "),
            memberCount: members.length,
          },
          event,
        );
        ctx.emitRegisterEntry("friends.projectLedger", project.id, event, {
          kind: "accept",
          projectId: project.id,
          memberAlias: recipientAlias,
        });
      }
    } else if (event.intentId === "friends.createCircle") {
      ctx.upsertEntity("friends.circle", event.id, event.payload, event);
    } else if (event.intentId === "friends.updateCircle") {
      const circleId = String(event.payload.circleId ?? "");
      if (!circleId || !ctx.entities["friends.circle"]?.[circleId]) return;
      const { circleId: _id, ...patch } = event.payload;
      ctx.upsertEntity("friends.circle", circleId, patch, event);
    } else if (event.intentId === "friends.connectPeer") {
      const contactId = String(event.payload.contactId ?? "");
      const circleRef = String(event.payload.circleRef ?? "");
      if (!contactId) return;
      if (ctx.entities["core.contact"]?.[contactId]) {
        ctx.upsertEntity(
          "core.contact",
          contactId,
          {
            ...(circleRef ? { friendCircleRef: circleRef } : {}),
            closeness: String(event.payload.closeness ?? "close"),
            ...(event.payload.vouchedByAlias ? { vouchedByAlias: String(event.payload.vouchedByAlias) } : {}),
            ...(event.payload.peerSkills ? { peerSkills: String(event.payload.peerSkills) } : {}),
          },
          event,
        );
      }
    } else if (event.intentId === "friends.lendItem") {
      const lenderRef = String(event.payload.lenderRef ?? "");
      const borrowerRef = String(event.payload.borrowerRef ?? "");
      if (!lenderRef || !borrowerRef || lenderRef === borrowerRef) return;
      ctx.upsertEntity("friends.loan", event.id, { ...event.payload, status: "out" }, event);
      ctx.emitRegisterEntry("friends.loanLedger", lenderRef, event, {
        kind: "lend",
        role: "lender",
        contactId: lenderRef,
        loanId: event.id,
      });
      ctx.emitRegisterEntry("friends.loanLedger", borrowerRef, event, {
        kind: "lend",
        role: "borrower",
        contactId: borrowerRef,
        loanId: event.id,
      });
    } else if (event.intentId === "friends.returnItem") {
      const loanId = String(event.payload.loanId ?? "");
      const loan = ctx.entities["friends.loan"]?.[loanId];
      if (!loan || loan.data.status !== "out") return;
      ctx.upsertEntity(
        "friends.loan",
        loanId,
        {
          status: "returned",
          returnedDate: event.effectiveDate,
          ...(event.payload.note ? { note: String(event.payload.note) } : {}),
        },
        event,
      );
      const lenderRef = String(loan.data.lenderRef ?? "");
      const borrowerRef = String(loan.data.borrowerRef ?? "");
      if (lenderRef) {
        ctx.emitRegisterEntry("friends.loanLedger", lenderRef, event, {
          kind: "return",
          role: "lender",
          contactId: lenderRef,
          loanId,
        });
      }
      if (borrowerRef) {
        ctx.emitRegisterEntry("friends.loanLedger", borrowerRef, event, {
          kind: "return",
          role: "borrower",
          contactId: borrowerRef,
          loanId,
        });
      }
    } else if (event.intentId === "friends.logTab") {
      const fromRef = String(event.payload.fromContactRef ?? "");
      const toRef = String(event.payload.toContactRef ?? "");
      if (!fromRef || !toRef || fromRef === toRef) return;
      const amount = Math.max(0, Number(event.payload.amount ?? 0));
      ctx.upsertEntity("friends.tab", event.id, { ...event.payload, amount, status: "open" }, event);
      ctx.emitRegisterEntry("friends.reciprocityLedger", fromRef, event, {
        kind: "open",
        role: "from",
        contactId: fromRef,
        tabId: event.id,
        amount,
      });
      ctx.emitRegisterEntry("friends.reciprocityLedger", toRef, event, {
        kind: "open",
        role: "to",
        contactId: toRef,
        tabId: event.id,
        amount,
      });
    } else if (event.intentId === "friends.settleTab") {
      const tabId = String(event.payload.tabId ?? "");
      const tab = ctx.entities["friends.tab"]?.[tabId];
      if (!tab || tab.data.status !== "open") return;
      ctx.upsertEntity(
        "friends.tab",
        tabId,
        {
          status: "settled",
          settledDate: event.effectiveDate,
          ...(event.payload.note ? { note: String(event.payload.note) } : {}),
        },
        event,
      );
      const fromRef = String(tab.data.fromContactRef ?? "");
      const toRef = String(tab.data.toContactRef ?? "");
      const amount = Math.max(0, Number(tab.data.amount ?? 0));
      if (fromRef) {
        ctx.emitRegisterEntry("friends.reciprocityLedger", fromRef, event, {
          kind: "settle",
          role: "from",
          contactId: fromRef,
          tabId,
          amount,
        });
      }
      if (toRef) {
        ctx.emitRegisterEntry("friends.reciprocityLedger", toRef, event, {
          kind: "settle",
          role: "to",
          contactId: toRef,
          tabId,
          amount,
        });
      }
    }
  },
  reduceRegister(registerId, sortedEntries, entities) {
    if (registerId === "friends.projectLedger") {
      return reduceProjectLedger(sortedEntries, entities);
    }
    if (registerId === "friends.reciprocityLedger") {
      return reduceReciprocityLedger(sortedEntries, entities);
    }
    if (registerId === "friends.loanLedger") {
      return reduceLoanLedger(sortedEntries, entities);
    }
    return [];
  },
});

export const friendsPackage = defineAppPackage({
  def: friendsApp,
  handler: friendsHandler,
  seedIntents: [
    {
      intentId: "friends.createCircle",
      effectiveDate: "2026-01-04",
      payload: {
        __eventId: "circle-trail",
        alias: "#trail-crew",
        cadence: "weekly",
        areaTag: "#west-hills",
        vibeNote: "Weekend hikes, camp gear pool, and carpool splits.",
      },
    },
    {
      intentId: "friends.createCircle",
      effectiveDate: "2026-01-04",
      payload: {
        __eventId: "circle-supper",
        alias: "#friday-supper",
        cadence: "monthly",
        areaTag: "#eastside",
        vibeNote: "Rotating dinners, creative side-projects, and spare recipes.",
      },
    },
    {
      intentId: "core.createContact",
      effectiveDate: "2026-01-05",
      payload: {
        __eventId: "acct-kai",
        alias: "@kai",
        type: "peer",
        notes: "Trail maps and extra camp stove.",
      },
    },
    {
      intentId: "core.createContact",
      effectiveDate: "2026-01-05",
      payload: {
        __eventId: "acct-zoe",
        alias: "@zoe",
        type: "peer",
        notes: "Host for winter board game nights & print shop runs.",
      },
    },
    {
      intentId: "core.createContact",
      effectiveDate: "2026-01-05",
      payload: {
        __eventId: "acct-dev",
        alias: "@dev",
        type: "peer",
        notes: "Bike rack and hatchback for trailheads.",
      },
    },
    {
      intentId: "core.createContact",
      effectiveDate: "2026-01-05",
      payload: {
        __eventId: "acct-maya",
        alias: "@maya",
        type: "peer",
        notes: "Met at print workshop; keen on community zines & photo walks.",
      },
    },
    {
      intentId: "core.createContact",
      effectiveDate: "2026-01-05",
      payload: {
        __eventId: "acct-omar",
        alias: "@omar",
        type: "peer",
        notes: "Neighbor two blocks east with table saw and solar battery setup.",
      },
    },
    {
      intentId: "friends.connectPeer",
      effectiveDate: "2026-01-06",
      payload: {
        contactId: "acct-kai",
        circleRef: "circle-trail",
        closeness: "inner",
        vouchedByAlias: "@zoe",
        peerSkills: "#camping, #woodwork",
      },
    },
    {
      intentId: "friends.connectPeer",
      effectiveDate: "2026-01-06",
      payload: {
        contactId: "acct-zoe",
        circleRef: "circle-supper",
        closeness: "inner",
        vouchedByAlias: "@kai",
        peerSkills: "#editorial, #hosting",
      },
    },
    {
      intentId: "friends.connectPeer",
      effectiveDate: "2026-01-06",
      payload: {
        contactId: "acct-dev",
        circleRef: "circle-trail",
        closeness: "close",
        vouchedByAlias: "@kai",
        peerSkills: "#logistics, #audio",
      },
    },
    {
      intentId: "friends.connectPeer",
      effectiveDate: "2026-01-06",
      payload: {
        contactId: "acct-maya",
        circleRef: "circle-supper",
        closeness: "acquaintance",
        vouchedByAlias: "@zoe",
        peerSkills: "#risograph, #illustration",
      },
    },
    {
      intentId: "friends.connectPeer",
      effectiveDate: "2026-01-06",
      payload: {
        contactId: "acct-omar",
        circleRef: "circle-trail",
        closeness: "acquaintance",
        vouchedByAlias: "@kai",
        peerSkills: "#carpentry, #solar",
      },
    },
    {
      intentId: "friends.createProject",
      effectiveDate: "2026-01-07",
      payload: {
        __eventId: "proj-zine",
        alias: "#neighborhood-zine",
        summary: "Print a spring community zine, photo walk & rooftop launch hang",
        visibility: "acquaintances-welcome",
        stage: "active",
        circleRef: "circle-supper",
        leadRef: "acct-zoe",
        lookingFor: "1-page essays, riso ink, layout eyes",
        targetDate: "2026-03-20",
      },
    },
    {
      intentId: "friends.joinProject",
      effectiveDate: "2026-01-07",
      payload: {
        projectId: "proj-zine",
        contactRef: "acct-maya",
        roleNote: "Cover illustration & riso test prints",
      },
    },
    {
      intentId: "friends.createProject",
      effectiveDate: "2026-01-09",
      payload: {
        __eventId: "proj-sauna",
        alias: "#backyard-sauna",
        summary: "Weekend cedar sauna & cold-plunge build using shared tools",
        visibility: "open-collab",
        stage: "spark",
        circleRef: "circle-trail",
        leadRef: "acct-kai",
        lookingFor: "Table saw hands, cedar offcuts, electrical check",
        targetDate: "2026-04-12",
      },
    },
    {
      intentId: "friends.joinProject",
      effectiveDate: "2026-01-09",
      payload: {
        projectId: "proj-sauna",
        contactRef: "acct-dev",
        roleNote: "Lumber pickup & framing",
      },
    },
    {
      intentId: "friends.sendInvite",
      effectiveDate: "2026-01-10",
      payload: {
        __eventId: "inv-omar-sauna",
        inviteCode: "INV-101",
        recipientAlias: "@omar",
        recipientRef: "acct-omar",
        closeness: "acquaintance",
        projectRef: "proj-sauna",
        circleRef: "circle-trail",
        note: "Would love your carpentry & solar eyes on the cedar sauna build!",
      },
    },
    {
      intentId: "friends.lendItem",
      effectiveDate: "2026-01-08",
      payload: {
        __eventId: "loan-stove",
        itemAlias: "#camp-stove",
        lenderRef: "acct-kai",
        borrowerRef: "acct-dev",
        dueDate: "2026-01-14",
        effectiveDate: "2026-01-08",
        note: "Two-burner stove with fuel canister.",
      },
    },
    {
      intentId: "friends.returnItem",
      effectiveDate: "2026-01-13",
      payload: {
        loanId: "loan-stove",
        effectiveDate: "2026-01-13",
        note: "Returned clean after weekend loop.",
      },
    },
    {
      intentId: "friends.lendItem",
      effectiveDate: "2026-01-15",
      payload: {
        __eventId: "loan-tent",
        itemAlias: "#4p-tent",
        lenderRef: "acct-kai",
        borrowerRef: "acct-zoe",
        dueDate: "2026-02-02",
        effectiveDate: "2026-01-15",
        note: "Borrowed for coastal ridge trip.",
      },
    },
    {
      intentId: "friends.logTab",
      effectiveDate: "2026-01-10",
      payload: {
        __eventId: "tab-101",
        tabCode: "TAB-101",
        circleRef: "circle-supper",
        fromContactRef: "acct-zoe",
        toContactRef: "acct-kai",
        favorKind: "meal",
        amount: 24,
        summary: "Takeout dumplings for game night",
        effectiveDate: "2026-01-10",
      },
    },
    {
      intentId: "friends.settleTab",
      effectiveDate: "2026-01-11",
      payload: {
        tabId: "tab-101",
        effectiveDate: "2026-01-11",
        note: "Covered morning coffee and bagels.",
      },
    },
    {
      intentId: "friends.logTab",
      effectiveDate: "2026-01-16",
      payload: {
        __eventId: "tab-102",
        tabCode: "TAB-102",
        circleRef: "circle-trail",
        fromContactRef: "acct-dev",
        toContactRef: "acct-kai",
        favorKind: "ride",
        amount: 18,
        summary: "Trailhead fuel split",
        effectiveDate: "2026-01-16",
      },
    },
  ],
});

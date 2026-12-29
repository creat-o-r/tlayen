/**
 * App: Projects, Features, Deployment Log & Linked Release Notes
 * Tracks software & operational projects (#handle-first), feature roadmaps across build phases,
 * append-only deployment logs (environments, version UUIDs, traffic %, verification/rollback status),
 * structured deployment notes linked to both project and deployment, and deterministic delivery/rollout ledgers.
 * Strictly adheres to the Core Boundary Invariant (opaque IDs and @alias / #handle primitives only).
 */

import { defineAppHandler, type AppRuntimeHandler, type ProjectionContext } from "../kernel/engine";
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
import { defineAppPackage, type SeedIntentSpec } from "../kernel/registry";

const PROJECT_STAGES = ["discovery", "building", "live", "scaling", "archived"];
const FEATURE_CATEGORIES = [
  "kernel",
  "runtime",
  "protocol",
  "domain-app",
  "ui-shell",
  "security",
  "sync",
  "observability",
];
const FEATURE_PHASES = [
  "phase-1-kernel",
  "phase-2-renderers",
  "phase-3-cells",
  "phase-4-edge-sync",
  "phase-5-federation",
];
const FEATURE_STATUSES = ["planned", "in-progress", "shipped", "verified"];
const DEPLOY_ENVIRONMENTS = ["production", "staging", "preview", "local-do"];
const DEPLOY_STATUSES = ["live", "verified", "superseded", "rolled-back", "degraded"];
const DEPLOY_NOTE_KINDS = [
  "release-note",
  "architecture",
  "verification",
  "migration",
  "observability",
  "rollback-plan",
];

function normalizeProjectTag(raw: unknown, fallback = "#project"): string {
  const cleaned = String(raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9#_.-]/g, "")
    .replace(/^#+/, "")
    .replace(/^-+|-+$/g, "")
    .slice(0, 44);
  return cleaned ? `#${cleaned}` : fallback;
}

function normalizePeerAlias(raw: unknown, fallback = "@steward"): string {
  const cleaned = String(raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9@_-]/g, "")
    .replace(/^@+/, "")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
  return cleaned ? `@${cleaned}` : fallback;
}

function resolveProjectId(ctx: ProjectionContext, raw: unknown): string {
  const val = String(raw ?? "").trim();
  if (!val) return "";
  const projects = ctx.entities["projects.project"] ?? {};
  if (projects[val]) return val;
  const targetHandle = normalizeProjectTag(val, "");
  if (targetHandle) {
    for (const rec of Object.values(projects)) {
      if (normalizeProjectTag(rec.data.alias, "") === targetHandle) {
        return rec.id;
      }
    }
  }
  return val;
}

function resolveDeploymentId(ctx: ProjectionContext, raw: unknown): string {
  const val = String(raw ?? "").trim();
  if (!val) return "";
  const deployments = ctx.entities["projects.deployment"] ?? {};
  if (deployments[val]) return val;
  const lower = val.toLowerCase();
  for (const rec of Object.values(deployments)) {
    const code = String(rec.data.deployCode ?? "").trim().toLowerCase();
    const ver = String(rec.data.versionId ?? "").trim().toLowerCase();
    if (code === lower || (ver && (ver === lower || (lower.length >= 4 && ver.startsWith(lower))))) {
      return rec.id;
    }
  }
  return val;
}

function resolveFeatureId(ctx: ProjectionContext, raw: unknown): string {
  const val = String(raw ?? "").trim();
  if (!val) return "";
  const features = ctx.entities["projects.feature"] ?? {};
  if (features[val]) return val;
  const targetHandle = normalizeProjectTag(val, "");
  if (targetHandle) {
    for (const rec of Object.values(features)) {
      if (normalizeProjectTag(rec.data.alias, "") === targetHandle) {
        return rec.id;
      }
    }
  }
  return val;
}

export const projectsApp = defineApp({
  id: "projects",
  version: "0.2.0",
  label: "Projects & Deployments",
  description:
    "Software & operational projects, feature roadmaps, append-only deployment logs, linked deployment notes, and rollout registers.",
  category: "collab",
  scope: {
    claimedShells: ["projects"],
    optionalBridges: ["chat","collab","site"],
  },
  dependencies: ["core"],
  uiModuleUrl: "/apps/projects-ui.js",
  traits: [
    defineTrait({
      id: "projects.contributor",
      label: "Project Contributor",
      description: "Classifies Directory @alias accounts with project engineering role and deployment clearance.",
      fields: [
        {
          name: "projectRole",
          label: "Project Role",
          type: "enum",
          options: ["steward", "builder", "deployer", "reviewer", "observer"],
          defaultValue: "builder",
        },
        {
          name: "deployClearance",
          label: "Deploy Clearance",
          type: "enum",
          options: ["read", "preview", "staging", "production"],
          defaultValue: "preview",
        },
        {
          name: "primaryStack",
          label: "Focus Areas",
          type: "string",
          placeholder: "#kernel, #workers-do, #ui-shells",
        },
      ],
      listColumns: [
        { field: "projectRole", label: "Project Role", format: "badge" },
        { field: "deployClearance", label: "Deploy Access", format: "badge" },
      ],
    }),
  ],
  traitExtensions: [
    {
      targetEntityId: "core.contact",
      traitId: "projects.contributor",
    },
  ],
  entities: [
    defineEntity({
      id: "projects.project",
      label: "Project",
      pluralLabel: "Projects",
      description:
        "Software and operational builds keyed by #handle with linked features, deployment logs, and release notes.",
      titleField: "alias",
      traits: ["core.aliased", "core.timestamped", "core.commentable"],
      createIntentId: "projects.createProject",
      actionIntentIds: [
        "projects.logDeployment",
        "projects.addFeature",
        "projects.addDeploymentNote",
        "projects.updateProject",
      ],
      fields: [
        {
          name: "summary",
          label: "Summary",
          type: "string",
          required: true,
          placeholder: "Sovereign Cell operational protocol on Cloudflare Workers + SQLite DO",
        },
        {
          name: "stage",
          label: "Stage",
          type: "enum",
          required: true,
          options: PROJECT_STAGES,
          defaultValue: "live",
        },
        {
          name: "runtimeTarget",
          label: "Runtime Target",
          type: "string",
          required: true,
          defaultValue: "cloudflare-workers-do-sqlite",
          placeholder: "cloudflare-workers-do-sqlite",
        },
        {
          name: "workerSlug",
          label: "Service / Worker Slug",
          type: "string",
          placeholder: "edge-service",
        },
        {
          name: "currentVersion",
          label: "Active Version",
          type: "string",
          placeholder: "v0.1.0 (4936e615)",
        },
        {
          name: "stewardAlias",
          label: "Steward Handle",
          type: "string",
          required: true,
          placeholder: "@steward",
        },
        {
          name: "stewardRef",
          label: "Steward Account",
          type: "ref",
          refEntity: "core.contact",
        },
        {
          name: "repoHandle",
          label: "Repo / Workspace Tag",
          type: "string",
          placeholder: "#edge-service",
        },
        {
          name: "linkedCell",
          label: "Linked Space",
          type: "string",
          placeholder: "@ops-space",
        },
        {
          name: "architectureNotes",
          label: "Project & Architecture Notes",
          type: "text",
          placeholder: "Core invariants, runtime bindings, and protocol scope",
        },
        { name: "featureCount", label: "Features", type: "integer", defaultValue: 0 },
        { name: "shippedFeatureCount", label: "Shipped Features", type: "integer", defaultValue: 0 },
        { name: "deploymentCount", label: "Deployments", type: "integer", defaultValue: 0 },
        { name: "latestDeploymentCode", label: "Latest Deploy", type: "string", placeholder: "DEP-10" },
      ],
      listColumns: [
        { field: "alias", label: "Project", format: "text" },
        { field: "summary", label: "Summary", format: "text" },
        { field: "stage", label: "Stage", format: "badge" },
        { field: "currentVersion", label: "Active Version", format: "text" },
        { field: "deploymentCount", label: "Deployments", format: "number" },
        { field: "shippedFeatureCount", label: "Shipped Features", format: "number" },
      ],
    }),
    defineEntity({
      id: "projects.deployment",
      label: "Deployment",
      pluralLabel: "Deployment Log",
      description:
        "Immutable chronological record of production, staging, preview, and local Durable Object deployments linked to a project.",
      titleField: "deployCode",
      traits: ["core.timestamped", "core.commentable"],
      createIntentId: "projects.logDeployment",
      actionIntentIds: ["projects.addDeploymentNote", "projects.verifyDeployment", "projects.updateDeployment"],
      rowActionIntents: [
        {
          intentId: "projects.verifyDeployment",
          refField: "deploymentId",
          whenField: "status",
          whenValue: "live",
        },
      ],
      fields: [
        { name: "deployCode", label: "Deploy #", type: "string", required: true, placeholder: "DEP-11" },
        {
          name: "projectRef",
          label: "Project",
          type: "ref",
          refEntity: "projects.project",
          required: true,
        },
        {
          name: "environment",
          label: "Environment",
          type: "enum",
          required: true,
          options: DEPLOY_ENVIRONMENTS,
          defaultValue: "production",
        },
        {
          name: "versionId",
          label: "Version ID / Commit",
          type: "string",
          required: true,
          placeholder: "4936e615-9732-4631-b11c-1d7f7d6686b8",
        },
        { name: "releaseTag", label: "Release Tag", type: "string", placeholder: "v0.1.0" },
        {
          name: "deployedAtIso",
          label: "Deployed Timestamp (UTC)",
          type: "string",
          placeholder: "2026-12-26T11:42:50.652Z",
        },
        {
          name: "deployerAlias",
          label: "Deployed By",
          type: "string",
          required: true,
          placeholder: "@steward",
        },
        {
          name: "trafficPct",
          label: "Traffic %",
          type: "integer",
          min: 0,
          max: 100,
          defaultValue: 100,
        },
        {
          name: "status",
          label: "Status",
          type: "enum",
          required: true,
          options: DEPLOY_STATUSES,
          defaultValue: "live",
        },
        {
          name: "headline",
          label: "Deployment Headline",
          type: "string",
          required: true,
          placeholder: "Ed25519 signing, Cross-Space Envelopes & Congruency Guard",
        },
        {
          name: "featuresSummary",
          label: "Linked Features",
          type: "string",
          placeholder: "#ed25519-envelopes, #core-purity-guard",
        },
        {
          name: "releaseNotes",
          label: "Deployment Summary Notes",
          type: "text",
          placeholder: "Runtime changes, migrations, verification checks, and operational notes",
        },
        { name: "noteCount", label: "Linked Notes", type: "integer", defaultValue: 0 },
      ],
      listColumns: [
        { field: "deployCode", label: "Deploy #", format: "text" },
        { field: "projectRef", label: "Project", format: "ref" },
        { field: "environment", label: "Env", format: "badge" },
        { field: "releaseTag", label: "Release", format: "text" },
        { field: "versionId", label: "Version ID", format: "text" },
        { field: "headline", label: "Headline", format: "text" },
        { field: "status", label: "Status", format: "badge" },
        { field: "noteCount", label: "Notes", format: "number" },
      ],
    }),
    defineEntity({
      id: "projects.feature",
      label: "Feature",
      pluralLabel: "Project Features",
      description:
        "Capabilities, protocol layers, domain modules, and roadmap milestones linked to a project and its deployments.",
      titleField: "alias",
      traits: ["core.aliased", "core.timestamped", "core.commentable"],
      createIntentId: "projects.addFeature",
      actionIntentIds: ["projects.shipFeature", "projects.updateFeature"],
      rowActionIntents: [
        {
          intentId: "projects.shipFeature",
          refField: "featureId",
          whenField: "status",
          whenValue: "in-progress",
        },
        {
          intentId: "projects.shipFeature",
          refField: "featureId",
          whenField: "status",
          whenValue: "planned",
        },
      ],
      fields: [
        {
          name: "projectRef",
          label: "Project",
          type: "ref",
          refEntity: "projects.project",
          required: true,
        },
        {
          name: "category",
          label: "Layer / Area",
          type: "enum",
          required: true,
          options: FEATURE_CATEGORIES,
          defaultValue: "kernel",
        },
        {
          name: "phaseTag",
          label: "Roadmap Phase",
          type: "enum",
          required: true,
          options: FEATURE_PHASES,
          defaultValue: "phase-1-kernel",
        },
        {
          name: "status",
          label: "Status",
          type: "enum",
          required: true,
          options: FEATURE_STATUSES,
          defaultValue: "shipped",
        },
        {
          name: "summary",
          label: "Feature Summary",
          type: "string",
          required: true,
          placeholder: "Empty-first kernel with hash-chained events and MCP tool projection",
        },
        {
          name: "shippedInVersion",
          label: "Shipped In Deploy / Version",
          type: "string",
          placeholder: "DEP-01 (0e7316f4)",
        },
        { name: "ownerAlias", label: "Steward", type: "string", placeholder: "@steward" },
        {
          name: "details",
          label: "Implementation & Invariant Details",
          type: "text",
          placeholder: "Key modules, protocol invariants, and verification tests",
        },
      ],
      listColumns: [
        { field: "alias", label: "Feature", format: "text" },
        { field: "projectRef", label: "Project", format: "ref" },
        { field: "category", label: "Area", format: "badge" },
        { field: "phaseTag", label: "Phase", format: "badge" },
        { field: "status", label: "Status", format: "badge" },
        { field: "shippedInVersion", label: "Shipped In", format: "text" },
        { field: "summary", label: "Summary", format: "text" },
      ],
    }),
    defineEntity({
      id: "projects.note",
      label: "Deployment Note",
      pluralLabel: "Deployment Notes",
      description:
        "Structured release notes, migration logs, architecture memos, and post-deploy verifications linked to a project and deployment.",
      titleField: "alias",
      traits: ["core.aliased", "core.timestamped", "core.commentable"],
      createIntentId: "projects.addDeploymentNote",
      actionIntentIds: ["projects.updateDeploymentNote"],
      fields: [
        {
          name: "projectRef",
          label: "Project",
          type: "ref",
          refEntity: "projects.project",
          required: true,
        },
        {
          name: "deploymentRef",
          label: "Deployment",
          type: "ref",
          refEntity: "projects.deployment",
          required: true,
        },
        {
          name: "featureRef",
          label: "Related Feature",
          type: "ref",
          refEntity: "projects.feature",
        },
        {
          name: "noteKind",
          label: "Note Kind",
          type: "enum",
          required: true,
          options: DEPLOY_NOTE_KINDS,
          defaultValue: "release-note",
        },
        {
          name: "authorAlias",
          label: "Author Handle",
          type: "string",
          required: true,
          placeholder: "@steward",
        },
        {
          name: "summary",
          label: "Headline",
          type: "string",
          required: true,
          placeholder: "Verified v1 SQLite DO migration and observability sampling",
        },
        {
          name: "body",
          label: "Detailed Note",
          type: "text",
          required: true,
          placeholder: "Detailed technical notes, endpoints verified, and rollback caveats",
        },
      ],
      listColumns: [
        { field: "alias", label: "Note Tag", format: "text" },
        { field: "projectRef", label: "Project", format: "ref" },
        { field: "deploymentRef", label: "Deployment", format: "ref" },
        { field: "noteKind", label: "Kind", format: "badge" },
        { field: "summary", label: "Headline", format: "text" },
        { field: "authorAlias", label: "Author", format: "text" },
      ],
    }),
  ],
  intents: [
    defineIntent({
      id: "projects.assignContributor",
      label: "Assign Project Contributor",
      description: "Assign project role, deployment clearance, and focus areas to a Directory @alias.",
      category: "entity",
      targetEntityId: "core.contact",
      summaryTemplate: "Assigned {contactId} as {projectRole} ({deployClearance})",
      fields: [
        { name: "contactId", label: "Account", type: "ref", refEntity: "core.contact", required: true },
        {
          name: "projectRole",
          label: "Project Role",
          type: "enum",
          required: true,
          options: ["steward", "builder", "deployer", "reviewer", "observer"],
          defaultValue: "builder",
        },
        {
          name: "deployClearance",
          label: "Deploy Clearance",
          type: "enum",
          required: true,
          options: ["read", "preview", "staging", "production"],
          defaultValue: "preview",
        },
        {
          name: "primaryStack",
          label: "Focus Areas",
          type: "string",
          placeholder: "#kernel, #workers-do, #ui-shells",
        },
      ],
    }),
    defineIntent({
      id: "projects.createProject",
      label: "New Project",
      description: "Register a project keyed by #handle to track its features, deployments, and release notes.",
      category: "entity",
      targetEntityId: "projects.project",
      includeExtensionTraitFields: true,
      summaryTemplate: "Created project {alias} ({stage}) on {runtimeTarget}",
      fields: [
        { name: "alias", label: "Project Handle", type: "string", required: true, placeholder: "#edge-service" },
        {
          name: "summary",
          label: "Summary",
          type: "string",
          required: true,
          placeholder: "Sovereign Cell Protocol on Cloudflare Workers + SQLite DO",
        },
        {
          name: "stage",
          label: "Stage",
          type: "enum",
          required: true,
          options: PROJECT_STAGES,
          defaultValue: "live",
        },
        {
          name: "runtimeTarget",
          label: "Runtime Target",
          type: "string",
          required: true,
          defaultValue: "cloudflare-workers-do-sqlite",
          placeholder: "cloudflare-workers-do-sqlite",
        },
        { name: "workerSlug", label: "Service / Worker Slug", type: "string", placeholder: "edge-service" },
        { name: "currentVersion", label: "Active Version", type: "string", placeholder: "v0.1.0 (4936e615)" },
        { name: "stewardAlias", label: "Steward Handle", type: "string", required: true, placeholder: "@steward" },
        { name: "stewardRef", label: "Steward Account", type: "ref", refEntity: "core.contact" },
        { name: "repoHandle", label: "Repo / Workspace Tag", type: "string", placeholder: "#edge-service" },
        { name: "linkedCell", label: "Linked Space", type: "string", placeholder: "@ops-space" },
        {
          name: "architectureNotes",
          label: "Project & Architecture Notes",
          type: "text",
          placeholder: "Core boundary rules, architecture layers, and deployment conventions",
        },
      ],
    }),
    defineIntent({
      id: "projects.updateProject",
      label: "Update Project",
      description: "Update a project handle, summary, stage, runtime target, active version, or architecture notes.",
      category: "entity",
      feedVisibility: "quiet",
      targetEntityId: "projects.project",
      includeExtensionTraitFields: true,
      summaryTemplate: "Updated project {alias} ({stage})",
      fields: [
        { name: "projectId", label: "Project", type: "ref", refEntity: "projects.project", required: true },
        { name: "alias", label: "Project Handle", type: "string", required: true, placeholder: "#edge-service" },
        { name: "summary", label: "Summary", type: "string", required: true },
        { name: "stage", label: "Stage", type: "enum", required: true, options: PROJECT_STAGES, defaultValue: "live" },
        {
          name: "runtimeTarget",
          label: "Runtime Target",
          type: "string",
          required: true,
          defaultValue: "cloudflare-workers-do-sqlite",
        },
        { name: "workerSlug", label: "Service / Worker Slug", type: "string" },
        { name: "currentVersion", label: "Active Version", type: "string" },
        { name: "stewardAlias", label: "Steward Handle", type: "string", required: true },
        { name: "stewardRef", label: "Steward Account", type: "ref", refEntity: "core.contact" },
        { name: "repoHandle", label: "Repo / Workspace Tag", type: "string" },
        { name: "linkedCell", label: "Linked Space", type: "string", placeholder: "@ops-space" },
        { name: "architectureNotes", label: "Project & Architecture Notes", type: "text" },
      ],
    }),
    defineIntent({
      id: "projects.addFeature",
      label: "Add Project Feature",
      description: "Link a feature, protocol layer, or roadmap capability to a project.",
      category: "register",
      targetEntityId: "projects.feature",
      supportsEffectiveDate: true,
      summaryTemplate: "Added feature {alias} ({status}) to {projectRef}",
      fields: [
        { name: "projectRef", label: "Project", type: "ref", refEntity: "projects.project", required: true },
        {
          name: "alias",
          label: "Feature Handle",
          type: "string",
          required: true,
          placeholder: "#ed25519-envelopes",
        },
        {
          name: "category",
          label: "Layer / Area",
          type: "enum",
          required: true,
          options: FEATURE_CATEGORIES,
          defaultValue: "kernel",
        },
        {
          name: "phaseTag",
          label: "Roadmap Phase",
          type: "enum",
          required: true,
          options: FEATURE_PHASES,
          defaultValue: "phase-1-kernel",
        },
        {
          name: "status",
          label: "Status",
          type: "enum",
          required: true,
          options: FEATURE_STATUSES,
          defaultValue: "shipped",
        },
        { name: "summary", label: "Feature Summary", type: "string", required: true },
        {
          name: "shippedInVersion",
          label: "Shipped In Deploy / Version",
          type: "string",
          placeholder: "DEP-10 (4936e615)",
        },
        { name: "ownerAlias", label: "Steward", type: "string", placeholder: "@steward" },
        { name: "details", label: "Implementation & Invariant Details", type: "text" },
        { name: "effectiveDate", label: "Effective Date", type: "date" },
      ],
    }),
    defineIntent({
      id: "projects.updateFeature",
      label: "Update Feature",
      description: "Update a linked project feature's status, phase, shipped version, or technical details.",
      category: "register",
      feedVisibility: "quiet",
      targetEntityId: "projects.feature",
      supportsEffectiveDate: true,
      summaryTemplate: "Updated feature {alias} ({status})",
      fields: [
        { name: "featureId", label: "Feature", type: "ref", refEntity: "projects.feature", required: true },
        { name: "projectRef", label: "Project", type: "ref", refEntity: "projects.project", required: true },
        { name: "alias", label: "Feature Handle", type: "string", required: true },
        { name: "category", label: "Layer / Area", type: "enum", required: true, options: FEATURE_CATEGORIES },
        { name: "phaseTag", label: "Roadmap Phase", type: "enum", required: true, options: FEATURE_PHASES },
        { name: "status", label: "Status", type: "enum", required: true, options: FEATURE_STATUSES },
        { name: "summary", label: "Feature Summary", type: "string", required: true },
        { name: "shippedInVersion", label: "Shipped In Deploy / Version", type: "string" },
        { name: "ownerAlias", label: "Steward", type: "string" },
        { name: "details", label: "Implementation & Invariant Details", type: "text" },
        { name: "effectiveDate", label: "Effective Date", type: "date" },
      ],
    }),
    defineIntent({
      id: "projects.shipFeature",
      label: "Mark Feature Shipped",
      description: "Advance a feature to shipped or verified and link the deployment version.",
      category: "register",
      targetEntityId: "projects.feature",
      supportsEffectiveDate: true,
      summaryTemplate: "Marked feature {featureId} as {status}",
      fields: [
        { name: "featureId", label: "Feature", type: "ref", refEntity: "projects.feature", required: true },
        {
          name: "status",
          label: "Status",
          type: "enum",
          required: true,
          options: ["shipped", "verified", "in-progress"],
          defaultValue: "shipped",
        },
        {
          name: "shippedInVersion",
          label: "Shipped In Deploy / Version",
          type: "string",
          placeholder: "DEP-10 (4936e615)",
        },
        { name: "note", label: "Delivery Note", type: "string", placeholder: "Verified in production smoke tests" },
        { name: "effectiveDate", label: "Effective Date", type: "date" },
      ],
    }),
    defineIntent({
      id: "projects.logDeployment",
      label: "Log Deployment",
      description: "Append a deployment entry to a project's deployment log and update its rollout ledger.",
      category: "register",
      targetEntityId: "projects.deployment",
      supportsEffectiveDate: true,
      summaryTemplate: "Logged {environment} deployment {deployCode} ({versionId}) for {projectRef}",
      fields: [
        { name: "deployCode", label: "Deploy #", type: "string", required: true, placeholder: "DEP-11" },
        { name: "projectRef", label: "Project", type: "ref", refEntity: "projects.project", required: true },
        {
          name: "environment",
          label: "Environment",
          type: "enum",
          required: true,
          options: DEPLOY_ENVIRONMENTS,
          defaultValue: "production",
        },
        {
          name: "versionId",
          label: "Version ID / Commit",
          type: "string",
          required: true,
          placeholder: "4936e615-9732-4631-b11c-1d7f7d6686b8",
        },
        { name: "releaseTag", label: "Release Tag", type: "string", placeholder: "v0.1.1" },
        {
          name: "deployedAtIso",
          label: "Deployed Timestamp (UTC)",
          type: "string",
          placeholder: "2026-12-27T01:00:00.000Z",
        },
        { name: "deployerAlias", label: "Deployed By", type: "string", required: true, placeholder: "@steward" },
        { name: "trafficPct", label: "Traffic %", type: "integer", min: 0, max: 100, defaultValue: 100 },
        {
          name: "status",
          label: "Status",
          type: "enum",
          required: true,
          options: DEPLOY_STATUSES,
          defaultValue: "live",
        },
        {
          name: "headline",
          label: "Deployment Headline",
          type: "string",
          required: true,
          placeholder: "Shipped Projects & Deployment Log app for #edge-service",
        },
        {
          name: "featuresSummary",
          label: "Linked Features",
          type: "string",
          placeholder: "#domain-core-suites, #manifest-ui-shells",
        },
        {
          name: "releaseNotes",
          label: "Deployment Summary Notes",
          type: "text",
          placeholder: "What changed, verification checks, and migration impact",
        },
        { name: "effectiveDate", label: "Effective Date", type: "date" },
      ],
    }),
    defineIntent({
      id: "projects.updateDeployment",
      label: "Update Deployment",
      description: "Edit deployment metadata, release tag, linked features, or summary notes.",
      category: "register",
      feedVisibility: "quiet",
      targetEntityId: "projects.deployment",
      supportsEffectiveDate: true,
      summaryTemplate: "Updated deployment {deployCode} ({status})",
      fields: [
        {
          name: "deploymentId",
          label: "Deployment",
          type: "ref",
          refEntity: "projects.deployment",
          required: true,
        },
        { name: "deployCode", label: "Deploy #", type: "string", required: true },
        { name: "projectRef", label: "Project", type: "ref", refEntity: "projects.project", required: true },
        { name: "environment", label: "Environment", type: "enum", required: true, options: DEPLOY_ENVIRONMENTS },
        { name: "versionId", label: "Version ID / Commit", type: "string", required: true },
        { name: "releaseTag", label: "Release Tag", type: "string" },
        { name: "deployedAtIso", label: "Deployed Timestamp (UTC)", type: "string" },
        { name: "deployerAlias", label: "Deployed By", type: "string", required: true },
        { name: "trafficPct", label: "Traffic %", type: "integer", min: 0, max: 100, defaultValue: 100 },
        { name: "status", label: "Status", type: "enum", required: true, options: DEPLOY_STATUSES },
        { name: "headline", label: "Deployment Headline", type: "string", required: true },
        { name: "featuresSummary", label: "Linked Features", type: "string" },
        { name: "releaseNotes", label: "Deployment Summary Notes", type: "text" },
        { name: "effectiveDate", label: "Effective Date", type: "date" },
      ],
    }),
    defineIntent({
      id: "projects.verifyDeployment",
      label: "Verify or Transition Deployment",
      description: "Mark a deployment verified, superseded, degraded, or rolled-back in the rollout register.",
      category: "register",
      targetEntityId: "projects.deployment",
      supportsEffectiveDate: true,
      summaryTemplate: "Marked deployment {deploymentId} as {nextStatus}",
      fields: [
        {
          name: "deploymentId",
          label: "Deployment",
          type: "ref",
          refEntity: "projects.deployment",
          required: true,
        },
        {
          name: "nextStatus",
          label: "Next Status",
          type: "enum",
          required: true,
          options: ["verified", "live", "superseded", "degraded", "rolled-back"],
          defaultValue: "verified",
        },
        {
          name: "verificationNote",
          label: "Verification / Rollback Note",
          type: "text",
          placeholder: "Smoke checks, hash-chain verification, or rollback reason",
        },
        { name: "effectiveDate", label: "Effective Date", type: "date" },
      ],
    }),
    defineIntent({
      id: "projects.addDeploymentNote",
      label: "Add Deployment Note",
      description: "Attach a structured release, migration, verification, or architecture note linked to a deployment and project.",
      category: "entity",
      targetEntityId: "projects.note",
      supportsEffectiveDate: true,
      summaryTemplate: "Added {noteKind} {alias} on {deploymentRef} for {projectRef}",
      fields: [
        { name: "alias", label: "Note Handle", type: "string", required: true, placeholder: "#note-dep-10-crypto" },
        { name: "projectRef", label: "Project", type: "ref", refEntity: "projects.project", required: true },
        {
          name: "deploymentRef",
          label: "Deployment",
          type: "ref",
          refEntity: "projects.deployment",
          required: true,
        },
        { name: "featureRef", label: "Related Feature", type: "ref", refEntity: "projects.feature" },
        {
          name: "noteKind",
          label: "Note Kind",
          type: "enum",
          required: true,
          options: DEPLOY_NOTE_KINDS,
          defaultValue: "release-note",
        },
        { name: "authorAlias", label: "Author Handle", type: "string", required: true, placeholder: "@steward" },
        { name: "summary", label: "Headline", type: "string", required: true },
        { name: "body", label: "Detailed Note", type: "text", required: true },
        { name: "effectiveDate", label: "Effective Date", type: "date" },
      ],
    }),
    defineIntent({
      id: "projects.updateDeploymentNote",
      label: "Update Deployment Note",
      description: "Update an existing structured deployment note.",
      category: "entity",
      feedVisibility: "quiet",
      targetEntityId: "projects.note",
      summaryTemplate: "Updated deployment note {alias}",
      fields: [
        { name: "noteId", label: "Note", type: "ref", refEntity: "projects.note", required: true },
        { name: "alias", label: "Note Handle", type: "string", required: true },
        { name: "projectRef", label: "Project", type: "ref", refEntity: "projects.project", required: true },
        {
          name: "deploymentRef",
          label: "Deployment",
          type: "ref",
          refEntity: "projects.deployment",
          required: true,
        },
        { name: "featureRef", label: "Related Feature", type: "ref", refEntity: "projects.feature" },
        { name: "noteKind", label: "Note Kind", type: "enum", required: true, options: DEPLOY_NOTE_KINDS },
        { name: "authorAlias", label: "Author Handle", type: "string", required: true },
        { name: "summary", label: "Headline", type: "string", required: true },
        { name: "body", label: "Detailed Note", type: "text", required: true },
      ],
    }),
  ],
  registers: [
    defineRegister({
      id: "projects.deploymentLedger",
      label: "Deployment Rollout Register",
      description:
        "Deterministic chronological rollout fold per project: total releases, production rollouts, verified builds, rollbacks, and active version.",
      columns: [
        { key: "projectAlias", label: "Project", format: "text" },
        { key: "totalDeployments", label: "Deployments", format: "number" },
        { key: "prodDeployments", label: "Prod Releases", format: "number" },
        { key: "verifiedCount", label: "Verified", format: "number" },
        { key: "rollbackCount", label: "Rollbacks", format: "number" },
        { key: "activeDeployCode", label: "Active Deploy", format: "text" },
        { key: "activeVersion", label: "Active Version", format: "text" },
        { key: "healthStanding", label: "Health", format: "badge" },
        { key: "lastDeployedDate", label: "Last Deployed", format: "date" },
      ],
    }),
    defineRegister({
      id: "projects.featureLedger",
      label: "Feature Delivery Register",
      description:
        "Deterministic feature delivery fold per project across shipped, verified, in-progress, and planned capabilities.",
      columns: [
        { key: "projectAlias", label: "Project", format: "text" },
        { key: "totalFeatures", label: "Total Features", format: "number" },
        { key: "shippedFeatures", label: "Shipped", format: "number" },
        { key: "inProgressFeatures", label: "In Progress", format: "number" },
        { key: "plannedFeatures", label: "Planned", format: "number" },
        { key: "completionPct", label: "Shipped %", format: "number" },
        { key: "deliveryStanding", label: "Standing", format: "badge" },
        { key: "lastUpdated", label: "Last Updated", format: "date" },
      ],
    }),
  ],
});

function syncProjectFeatureCounts(ctx: ProjectionContext, projectRef: string, event: Parameters<AppRuntimeHandler["applyEvent"]>[0]): void {
  const proj = ctx.entities["projects.project"]?.[projectRef];
  if (!proj) return;
  const features = Object.values(ctx.entities["projects.feature"] ?? {}).filter(
    (f) => String(f.data.projectRef ?? "") === projectRef,
  );
  const shipped = features.filter((f) => {
    const st = String(f.data.status ?? "");
    return st === "shipped" || st === "verified";
  }).length;
  ctx.upsertEntity(
    "projects.project",
    projectRef,
    {
      featureCount: features.length,
      shippedFeatureCount: shipped,
    },
    event,
  );
}

function syncProjectDeploymentCounts(ctx: ProjectionContext, projectRef: string, event: Parameters<AppRuntimeHandler["applyEvent"]>[0]): void {
  const proj = ctx.entities["projects.project"]?.[projectRef];
  if (!proj) return;
  const deployments = Object.values(ctx.entities["projects.deployment"] ?? {}).filter(
    (d) => String(d.data.projectRef ?? "") === projectRef,
  );
  const activeProd = [...deployments]
    .filter((d) => {
      const env = String(d.data.environment ?? "production");
      const st = String(d.data.status ?? "");
      return env === "production" && (st === "live" || st === "verified");
    })
    .sort((a, b) => {
      const isoA = String(a.data.deployedAtIso ?? a.createdAt ?? "");
      const isoB = String(b.data.deployedAtIso ?? b.createdAt ?? "");
      return isoA.localeCompare(isoB);
    })
    .pop();

  const patch: Record<string, unknown> = {
    deploymentCount: deployments.length,
  };
  if (activeProd) {
    const tag = String(activeProd.data.releaseTag ?? "").trim();
    const shortVer = String(activeProd.data.versionId ?? "").slice(0, 8);
    patch.latestDeploymentCode = String(activeProd.data.deployCode ?? "");
    patch.currentVersion = tag && shortVer ? `${tag} (${shortVer})` : tag || shortVer || String(proj.data.currentVersion ?? "");
  }
  ctx.upsertEntity("projects.project", projectRef, patch, event);
}

function syncDeploymentNoteCount(ctx: ProjectionContext, deploymentRef: string, event: Parameters<AppRuntimeHandler["applyEvent"]>[0]): void {
  const dep = ctx.entities["projects.deployment"]?.[deploymentRef];
  if (!dep) return;
  const notes = Object.values(ctx.entities["projects.note"] ?? {}).filter(
    (n) => String(n.data.deploymentRef ?? "") === deploymentRef,
  );
  ctx.upsertEntity("projects.deployment", deploymentRef, { noteCount: notes.length }, event);
}

export function reduceDeploymentLedger(
  sortedEntries: RegisterEntry[],
  entities: Record<string, Record<string, EntityRecord>>,
): RegisterRow[] {
  interface DeploySnap {
    deploymentId: string;
    deployCode: string;
    environment: string;
    versionId: string;
    releaseTag: string;
    status: string;
    trafficPct: number;
    deployedAtIso: string;
    effectiveDate: string;
    seq: number;
  }

  const perProject = new Map<
    string,
    {
      deployments: Map<string, DeploySnap>;
      lastDeployedDate: string;
    }
  >();

  const ownerByDeployment = new Map<string, string>();
  for (const entry of sortedEntries) {
    const projectRef = String(entry.data.projectRef ?? entry.groupKey ?? "");
    if (!projectRef) continue;
    const deploymentId = String(entry.data.deploymentId ?? entry.eventId);
    const priorOwner = ownerByDeployment.get(deploymentId);
    if (priorOwner && priorOwner !== projectRef) {
      perProject.get(priorOwner)?.deployments.delete(deploymentId);
    }
    ownerByDeployment.set(deploymentId, projectRef);
    let bucket = perProject.get(projectRef);
    if (!bucket) {
      bucket = { deployments: new Map(), lastDeployedDate: entry.effectiveDate };
      perProject.set(projectRef, bucket);
    }
    const prev = bucket.deployments.get(deploymentId);
    const depEnt = entities["projects.deployment"]?.[deploymentId];
    bucket.deployments.set(deploymentId, {
      deploymentId,
      deployCode: String(entry.data.deployCode ?? prev?.deployCode ?? deploymentId),
      environment: String(entry.data.environment ?? prev?.environment ?? "production"),
      versionId: String(entry.data.versionId ?? prev?.versionId ?? ""),
      releaseTag: String(entry.data.releaseTag ?? prev?.releaseTag ?? ""),
      status: String(entry.data.status ?? prev?.status ?? "live"),
      trafficPct: Number(entry.data.trafficPct ?? prev?.trafficPct ?? 100),
      deployedAtIso: String(entry.data.deployedAtIso ?? depEnt?.data?.deployedAtIso ?? prev?.deployedAtIso ?? ""),
      effectiveDate: prev?.effectiveDate ?? entry.effectiveDate,
      seq: entry.seq,
    });
    if (entry.effectiveDate >= bucket.lastDeployedDate) {
      bucket.lastDeployedDate = entry.effectiveDate;
    }
  }

  const projects = entities["projects.project"] ?? {};
  const rows: RegisterRow[] = [];

  for (const [projectRef, bucket] of perProject.entries()) {
    const list = Array.from(bucket.deployments.values()).sort((a, b) => {
      if (a.deployedAtIso && b.deployedAtIso && a.deployedAtIso !== b.deployedAtIso) {
        return a.deployedAtIso.localeCompare(b.deployedAtIso);
      }
      const cmp = a.effectiveDate.localeCompare(b.effectiveDate);
      return cmp !== 0 ? cmp : a.seq - b.seq;
    });
    const totalDeployments = list.length;
    const prodList = list.filter((d) => d.environment === "production");
    const prodDeployments = prodList.length;
    const verifiedCount = list.filter((d) => d.status === "verified").length;
    const rollbackCount = list.filter((d) => d.status === "rolled-back").length;
    const degradedCount = list.filter((d) => d.status === "degraded").length;

    const activeCandidate =
      [...prodList].reverse().find((d) => d.status === "verified" || d.status === "live") ??
      [...list].reverse().find((d) => d.status === "verified" || d.status === "live") ??
      list[list.length - 1];

    const shortVer = activeCandidate?.versionId ? activeCandidate.versionId.slice(0, 8) : "";
    const activeVersion = activeCandidate
      ? activeCandidate.releaseTag && shortVer
        ? `${activeCandidate.releaseTag} (${shortVer})`
        : activeCandidate.releaseTag || shortVer || "—"
      : "—";

    let healthStanding = "Healthy";
    if (degradedCount > 0) healthStanding = "Degraded";
    else if (activeCandidate?.status === "rolled-back") healthStanding = "Rolled Back";
    else if (activeCandidate?.status === "verified") healthStanding = "Verified";

    rows.push({
      groupKey: projectRef,
      values: {
        projectRef,
        projectAlias: String(projects[projectRef]?.data.alias ?? projectRef),
        totalDeployments,
        prodDeployments,
        verifiedCount,
        rollbackCount,
        activeDeployCode: activeCandidate?.deployCode ?? "—",
        activeVersion,
        healthStanding,
        lastDeployedDate: bucket.lastDeployedDate,
      },
    });
  }

  return rows.sort((a, b) => String(a.values.projectAlias).localeCompare(String(b.values.projectAlias)));
}

export function reduceFeatureLedger(
  sortedEntries: RegisterEntry[],
  entities: Record<string, Record<string, EntityRecord>>,
): RegisterRow[] {
  const perProject = new Map<
    string,
    {
      features: Map<string, string>;
      lastUpdated: string;
    }
  >();

  const ownerByFeature = new Map<string, string>();
  for (const entry of sortedEntries) {
    const projectRef = String(entry.data.projectRef ?? entry.groupKey ?? "");
    if (!projectRef) continue;
    const featureId = String(entry.data.featureId ?? entry.eventId);
    const priorOwner = ownerByFeature.get(featureId);
    if (priorOwner && priorOwner !== projectRef) {
      perProject.get(priorOwner)?.features.delete(featureId);
    }
    ownerByFeature.set(featureId, projectRef);
    const status = String(entry.data.status ?? "planned");
    let bucket = perProject.get(projectRef);
    if (!bucket) {
      bucket = { features: new Map(), lastUpdated: entry.effectiveDate };
      perProject.set(projectRef, bucket);
    }
    bucket.features.set(featureId, status);
    if (entry.effectiveDate >= bucket.lastUpdated) {
      bucket.lastUpdated = entry.effectiveDate;
    }
  }

  const projects = entities["projects.project"] ?? {};
  const rows: RegisterRow[] = [];

  for (const [projectRef, bucket] of perProject.entries()) {
    const statuses = Array.from(bucket.features.values());
    const totalFeatures = statuses.length;
    const shippedFeatures = statuses.filter((s) => s === "shipped" || s === "verified").length;
    const inProgressFeatures = statuses.filter((s) => s === "in-progress").length;
    const plannedFeatures = statuses.filter((s) => s === "planned").length;
    const completionPct = totalFeatures > 0 ? Math.round((shippedFeatures / totalFeatures) * 100) : 0;
    const deliveryStanding =
      totalFeatures > 0 && shippedFeatures === totalFeatures
        ? "Complete"
        : shippedFeatures > 0
          ? "Shipping"
          : "Building";

    rows.push({
      groupKey: projectRef,
      values: {
        projectRef,
        projectAlias: String(projects[projectRef]?.data.alias ?? projectRef),
        totalFeatures,
        shippedFeatures,
        inProgressFeatures,
        plannedFeatures,
        completionPct,
        deliveryStanding,
        lastUpdated: bucket.lastUpdated,
      },
    });
  }

  return rows.sort((a, b) => String(a.values.projectAlias).localeCompare(String(b.values.projectAlias)));
}

export const projectsHandler = defineAppHandler(projectsApp, {
  appId: "projects",
  applyEvent(event, ctx) {
    if (event.intentId === "projects.assignContributor") {
      const contactId = String(event.payload.contactId ?? "");
      if (!contactId || !ctx.entities["core.contact"]?.[contactId]) return;
      ctx.upsertEntity(
        "core.contact",
        contactId,
        {
          projectRole: String(event.payload.projectRole ?? "builder"),
          deployClearance: String(event.payload.deployClearance ?? "preview"),
          ...(event.payload.primaryStack !== undefined
            ? { primaryStack: String(event.payload.primaryStack ?? "") }
            : {}),
        },
        event,
      );
    } else if (event.intentId === "projects.createProject") {
      const alias = normalizeProjectTag(event.payload.alias, "#project");
      const stewardAlias = normalizePeerAlias(event.payload.stewardAlias || event.actorAlias, "@steward");
      const existingProj = Object.values(ctx.entities["projects.project"] ?? {}).find(
        (p) => normalizeProjectTag(p.data.alias, "") === alias,
      );
      if (existingProj && existingProj.id !== event.id) {
        const patch: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(event.payload)) {
          if (k === "__eventId" || v === undefined || v === null || v === "") continue;
          patch[k] = v;
        }
        patch.alias = alias;
        if (event.payload.stewardAlias) patch.stewardAlias = stewardAlias;
        ctx.upsertEntity("projects.project", existingProj.id, patch, event);
        return;
      }
      ctx.upsertEntity(
        "projects.project",
        event.id,
        {
          ...event.payload,
          alias,
          stewardAlias,
          stage: String(event.payload.stage ?? "live"),
          runtimeTarget: String(event.payload.runtimeTarget ?? "cloudflare-workers-do-sqlite"),
          featureCount: 0,
          shippedFeatureCount: 0,
          deploymentCount: 0,
          latestDeploymentCode: String(event.payload.latestDeploymentCode ?? ""),
        },
        event,
      );
    } else if (event.intentId === "projects.updateProject") {
      const projectId = resolveProjectId(ctx, event.payload.projectId);
      if (!projectId || !ctx.entities["projects.project"]?.[projectId]) return;
      const { projectId: _id, ...rest } = event.payload;
      const patch: Record<string, unknown> = { ...rest };
      if (rest.alias !== undefined) patch.alias = normalizeProjectTag(rest.alias, "#project");
      if (rest.stewardAlias !== undefined) patch.stewardAlias = normalizePeerAlias(rest.stewardAlias, "@steward");
      ctx.upsertEntity("projects.project", projectId, patch, event);
    } else if (event.intentId === "projects.addFeature") {
      const projectRef = resolveProjectId(ctx, event.payload.projectRef);
      if (!projectRef) return;
      const alias = normalizeProjectTag(event.payload.alias, "#feature");
      const status = String(event.payload.status ?? "shipped");
      const category = String(event.payload.category ?? "kernel");
      const phaseTag = String(event.payload.phaseTag ?? "phase-1-kernel");
      const ownerAlias = event.payload.ownerAlias
        ? normalizePeerAlias(event.payload.ownerAlias, "@steward")
        : normalizePeerAlias(event.actorAlias, "@steward");
      const existingFeat = Object.values(ctx.entities["projects.feature"] ?? {}).find(
        (f) =>
          String(f.data.projectRef ?? "") === projectRef &&
          normalizeProjectTag(f.data.alias, "") === alias,
      );
      const targetFeatId = existingFeat ? existingFeat.id : event.id;
      ctx.upsertEntity(
        "projects.feature",
        targetFeatId,
        {
          ...event.payload,
          projectRef,
          alias,
          status,
          category,
          phaseTag,
          ownerAlias,
        },
        event,
      );
      syncProjectFeatureCounts(ctx, projectRef, event);
      ctx.emitRegisterEntry("projects.featureLedger", projectRef, event, {
        featureId: targetFeatId,
        projectRef,
        status,
        category,
        phaseTag,
      });
    } else if (event.intentId === "projects.updateFeature") {
      const featureId = resolveFeatureId(ctx, event.payload.featureId);
      const existing = ctx.entities["projects.feature"]?.[featureId];
      if (!featureId || !existing) return;
      const prevProjectRef = String(existing.data.projectRef ?? "");
      const projectRef = resolveProjectId(ctx, event.payload.projectRef || prevProjectRef);
      const { featureId: _id, ...rest } = event.payload;
      const status = String(rest.status ?? existing.data.status ?? "shipped");
      const patch: Record<string, unknown> = {
        ...rest,
        projectRef,
        status,
        ...(rest.alias !== undefined ? { alias: normalizeProjectTag(rest.alias, "#feature") } : {}),
        ...(rest.ownerAlias !== undefined ? { ownerAlias: normalizePeerAlias(rest.ownerAlias, "@steward") } : {}),
      };
      ctx.upsertEntity("projects.feature", featureId, patch, event);
      syncProjectFeatureCounts(ctx, projectRef, event);
      if (prevProjectRef && prevProjectRef !== projectRef) {
        syncProjectFeatureCounts(ctx, prevProjectRef, event);
      }
      ctx.emitRegisterEntry("projects.featureLedger", projectRef, event, {
        featureId,
        projectRef,
        status,
        category: String(patch.category ?? existing.data.category ?? "kernel"),
        phaseTag: String(patch.phaseTag ?? existing.data.phaseTag ?? "phase-1-kernel"),
      });
    } else if (event.intentId === "projects.shipFeature") {
      const featureId = resolveFeatureId(ctx, event.payload.featureId);
      const existing = ctx.entities["projects.feature"]?.[featureId];
      if (!featureId || !existing) return;
      const projectRef = String(existing.data.projectRef ?? "");
      const status = String(event.payload.status ?? "shipped");
      ctx.upsertEntity(
        "projects.feature",
        featureId,
        {
          status,
          ...(event.payload.shippedInVersion
            ? { shippedInVersion: String(event.payload.shippedInVersion) }
            : {}),
          ...(event.payload.note
            ? {
                details: existing.data.details
                  ? `${String(existing.data.details)}\n[${event.effectiveDate}] ${String(event.payload.note)}`
                  : String(event.payload.note),
              }
            : {}),
        },
        event,
      );
      if (projectRef) {
        syncProjectFeatureCounts(ctx, projectRef, event);
        ctx.emitRegisterEntry("projects.featureLedger", projectRef, event, {
          featureId,
          projectRef,
          status,
          category: String(existing.data.category ?? "kernel"),
          phaseTag: String(existing.data.phaseTag ?? "phase-1-kernel"),
        });
      }
    } else if (event.intentId === "projects.logDeployment") {
      const projectRef = resolveProjectId(ctx, event.payload.projectRef);
      if (!projectRef) return;
      const deployCode = String(event.payload.deployCode ?? "").trim() || "DEP-1";
      const environment = String(event.payload.environment ?? "production");
      const status = String(event.payload.status ?? "live");
      const deployerAlias = normalizePeerAlias(event.payload.deployerAlias || event.actorAlias, "@steward");
      const trafficPct = Math.max(0, Math.min(100, Math.trunc(Number(event.payload.trafficPct ?? 100))));
      const versionId = String(event.payload.versionId ?? "").trim();
      const releaseTag = String(event.payload.releaseTag ?? "").trim();

      const existingDep = Object.values(ctx.entities["projects.deployment"] ?? {}).find((d) => {
        if (String(d.data.projectRef ?? "") !== projectRef) return false;
        const sameVer = versionId && String(d.data.versionId ?? "").trim().toLowerCase() === versionId.toLowerCase();
        const sameCode = String(d.data.deployCode ?? "").trim().toLowerCase() === deployCode.toLowerCase();
        return Boolean(sameVer || sameCode);
      });
      const targetDepId = existingDep ? existingDep.id : event.id;

      // Automatically mark older "live" deployments in the same project+environment as "superseded" when a new 100% live/verified build lands
      if ((status === "live" || status === "verified") && trafficPct === 100) {
        for (const prevDep of Object.values(ctx.entities["projects.deployment"] ?? {})) {
          if (
            prevDep.id !== targetDepId &&
            String(prevDep.data.projectRef ?? "") === projectRef &&
            String(prevDep.data.environment ?? "") === environment &&
            String(prevDep.data.status ?? "") === "live"
          ) {
            ctx.upsertEntity("projects.deployment", prevDep.id, { status: "superseded" }, event);
            ctx.emitRegisterEntry("projects.deploymentLedger", projectRef, event, {
              deploymentId: prevDep.id,
              projectRef,
              deployCode: String(prevDep.data.deployCode ?? prevDep.id),
              environment,
              versionId: String(prevDep.data.versionId ?? ""),
              releaseTag: String(prevDep.data.releaseTag ?? ""),
              status: "superseded",
              trafficPct: 0,
            });
          }
        }
      }

      ctx.upsertEntity(
        "projects.deployment",
        targetDepId,
        {
          ...event.payload,
          deployCode,
          projectRef,
          environment,
          versionId,
          releaseTag,
          deployerAlias,
          trafficPct,
          status,
          deployedAtIso: String(event.payload.deployedAtIso ?? existingDep?.data.deployedAtIso ?? event.createdAt),
          noteCount: Number(existingDep?.data.noteCount ?? 0),
        },
        event,
      );
      syncProjectDeploymentCounts(ctx, projectRef, event);
      ctx.emitRegisterEntry("projects.deploymentLedger", projectRef, event, {
        deploymentId: targetDepId,
        projectRef,
        deployCode,
        environment,
        versionId,
        releaseTag,
        status,
        trafficPct,
      });
    } else if (event.intentId === "projects.updateDeployment") {
      const deploymentId = resolveDeploymentId(ctx, event.payload.deploymentId);
      const existing = ctx.entities["projects.deployment"]?.[deploymentId];
      if (!deploymentId || !existing) return;
      const prevProjectRef = String(existing.data.projectRef ?? "");
      const projectRef = resolveProjectId(ctx, event.payload.projectRef || prevProjectRef);
      const { deploymentId: _id, ...rest } = event.payload;
      const status = String(rest.status ?? existing.data.status ?? "live");
      const environment = String(rest.environment ?? existing.data.environment ?? "production");
      const trafficPct = Math.max(
        0,
        Math.min(100, Math.trunc(Number(rest.trafficPct ?? existing.data.trafficPct ?? 100))),
      );
      const patch: Record<string, unknown> = {
        ...rest,
        projectRef,
        environment,
        status,
        trafficPct,
        ...(rest.deployerAlias !== undefined
          ? { deployerAlias: normalizePeerAlias(rest.deployerAlias, "@steward") }
          : {}),
      };
      ctx.upsertEntity("projects.deployment", deploymentId, patch, event);
      syncProjectDeploymentCounts(ctx, projectRef, event);
      if (prevProjectRef && prevProjectRef !== projectRef) {
        syncProjectDeploymentCounts(ctx, prevProjectRef, event);
      }
      ctx.emitRegisterEntry("projects.deploymentLedger", projectRef, event, {
        deploymentId,
        projectRef,
        deployCode: String(patch.deployCode ?? existing.data.deployCode ?? deploymentId),
        environment,
        versionId: String(patch.versionId ?? existing.data.versionId ?? ""),
        releaseTag: String(patch.releaseTag ?? existing.data.releaseTag ?? ""),
        status,
        trafficPct,
      });
    } else if (event.intentId === "projects.verifyDeployment") {
      const deploymentId = resolveDeploymentId(ctx, event.payload.deploymentId);
      const existing = ctx.entities["projects.deployment"]?.[deploymentId];
      if (!deploymentId || !existing) return;
      const projectRef = String(existing.data.projectRef ?? "");
      const nextStatus = String(event.payload.nextStatus ?? "verified");
      const vNote = String(event.payload.verificationNote ?? "").trim();
      const prevNotes = String(existing.data.releaseNotes ?? "").trim();
      ctx.upsertEntity(
        "projects.deployment",
        deploymentId,
        {
          status: nextStatus,
          ...(nextStatus === "rolled-back" ? { trafficPct: 0 } : {}),
          ...(vNote
            ? {
                releaseNotes: prevNotes
                  ? `${prevNotes}\n[${event.effectiveDate} · ${nextStatus}] ${vNote}`
                  : `[${event.effectiveDate} · ${nextStatus}] ${vNote}`,
              }
            : {}),
        },
        event,
      );
      if (projectRef) {
        syncProjectDeploymentCounts(ctx, projectRef, event);
        ctx.emitRegisterEntry("projects.deploymentLedger", projectRef, event, {
          deploymentId,
          projectRef,
          deployCode: String(existing.data.deployCode ?? deploymentId),
          environment: String(existing.data.environment ?? "production"),
          versionId: String(existing.data.versionId ?? ""),
          releaseTag: String(existing.data.releaseTag ?? ""),
          status: nextStatus,
          trafficPct: nextStatus === "rolled-back" ? 0 : Number(existing.data.trafficPct ?? 100),
        });
      }
    } else if (event.intentId === "projects.addDeploymentNote") {
      const projectRef = resolveProjectId(ctx, event.payload.projectRef);
      const deploymentRef = resolveDeploymentId(ctx, event.payload.deploymentRef);
      if (!projectRef || !deploymentRef) return;
      const featureRef = event.payload.featureRef ? resolveFeatureId(ctx, event.payload.featureRef) : "";
      const alias = normalizeProjectTag(event.payload.alias, "#deploy-note");
      const authorAlias = normalizePeerAlias(event.payload.authorAlias || event.actorAlias, "@steward");
      const existingNote = Object.values(ctx.entities["projects.note"] ?? {}).find(
        (n) =>
          String(n.data.projectRef ?? "") === projectRef &&
          normalizeProjectTag(n.data.alias, "") === alias,
      );
      const targetNoteId = existingNote ? existingNote.id : event.id;
      const prevDep = existingNote ? String(existingNote.data.deploymentRef ?? "") : "";
      ctx.upsertEntity(
        "projects.note",
        targetNoteId,
        {
          ...event.payload,
          alias,
          projectRef,
          deploymentRef,
          ...(featureRef ? { featureRef } : {}),
          noteKind: String(event.payload.noteKind ?? "release-note"),
          authorAlias,
        },
        event,
      );
      syncDeploymentNoteCount(ctx, deploymentRef, event);
      if (prevDep && prevDep !== deploymentRef) {
        syncDeploymentNoteCount(ctx, prevDep, event);
      }
    } else if (event.intentId === "projects.updateDeploymentNote") {
      const noteId = String(event.payload.noteId ?? "");
      const existing = ctx.entities["projects.note"]?.[noteId];
      if (!noteId || !existing) return;
      const prevDep = String(existing.data.deploymentRef ?? "");
      const projectRef = resolveProjectId(ctx, event.payload.projectRef || existing.data.projectRef);
      const deploymentRef = resolveDeploymentId(ctx, event.payload.deploymentRef || prevDep);
      const featureRef = event.payload.featureRef ? resolveFeatureId(ctx, event.payload.featureRef) : "";
      const { noteId: _id, ...rest } = event.payload;
      ctx.upsertEntity(
        "projects.note",
        noteId,
        {
          ...rest,
          alias: normalizeProjectTag(rest.alias ?? existing.data.alias, "#deploy-note"),
          projectRef,
          deploymentRef,
          ...(featureRef ? { featureRef } : {}),
          authorAlias: normalizePeerAlias(rest.authorAlias ?? existing.data.authorAlias, "@steward"),
        },
        event,
      );
      syncDeploymentNoteCount(ctx, deploymentRef, event);
      if (prevDep && prevDep !== deploymentRef) {
        syncDeploymentNoteCount(ctx, prevDep, event);
      }
    }
  },
  reduceRegister(registerId, sortedEntries, entities) {
    if (registerId === "projects.deploymentLedger") {
      return reduceDeploymentLedger(sortedEntries, entities);
    }
    if (registerId === "projects.featureLedger") {
      return reduceFeatureLedger(sortedEntries, entities);
    }
    return [];
  },
});

export const PROJECTS_SAMPLE_SEED_INTENTS: SeedIntentSpec[] = [
  {
    intentId: "core.createContact",
    effectiveDate: "2026-03-01",
    payload: {
      __eventId: "acct-ops-steward",
      alias: "@steward",
      type: "unit",
      notes: "Release & operations steward.",
    },
  },
  {
    intentId: "projects.assignContributor",
    effectiveDate: "2026-03-01",
    payload: {
      contactId: "acct-ops-steward",
      projectRole: "steward",
      deployClearance: "production",
      primaryStack: "#kernel-ir, #sqlite, #views",
    },
  },
  {
    intentId: "projects.createProject",
    effectiveDate: "2026-03-01",
    payload: {
      __eventId: "proj-sample",
      alias: "#edge-service",
      summary: "Modular edge service & operational deployment ledger",
      stage: "live",
      runtimeTarget: "cloudflare-workers-do-sqlite",
      workerSlug: "edge-service",
      currentVersion: "v1.1.0 (b4e91c20)",
      stewardAlias: "@steward",
      stewardRef: "acct-ops-steward",
      repoHandle: "#edge-service",
    },
  },
  {
    intentId: "projects.addFeature",
    effectiveDate: "2026-03-01",
    payload: {
      __eventId: "feat-sample-1",
      alias: "#schema-ir",
      projectRef: "proj-sample",
      category: "kernel",
      phaseTag: "phase-1-kernel",
      status: "verified",
      ownerAlias: "@steward",
      summary: "Declarative schema IR & deterministic register folding.",
    },
  },
  {
    intentId: "projects.addFeature",
    effectiveDate: "2026-03-02",
    payload: {
      __eventId: "feat-sample-2",
      alias: "#living-views",
      projectRef: "proj-sample",
      category: "ui-shell",
      phaseTag: "phase-2-renderers",
      status: "verified",
      ownerAlias: "@steward",
      summary: "Declarative shell views & live public surfaces.",
    },
  },
  {
    intentId: "projects.logDeployment",
    effectiveDate: "2026-03-01",
    payload: {
      __eventId: "dep-sample-01",
      deployCode: "DEP-01",
      projectRef: "proj-sample",
      environment: "production",
      versionId: "a1b2c3d4-0001-4000-8000-000000000001",
      releaseTag: "v1.0.0",
      deployedAtIso: "2026-03-01T09:00:00.000Z",
      deployerAlias: "@steward",
      trafficPct: 100,
      status: "superseded",
      headline: "Initial edge runtime rollout",
    },
  },
  {
    intentId: "projects.logDeployment",
    effectiveDate: "2026-03-02",
    payload: {
      __eventId: "dep-sample-02",
      deployCode: "DEP-02",
      projectRef: "proj-sample",
      environment: "production",
      versionId: "b4e91c20-0002-4000-8000-000000000002",
      releaseTag: "v1.1.0",
      deployedAtIso: "2026-03-02T14:30:00.000Z",
      deployerAlias: "@steward",
      trafficPct: 100,
      status: "verified",
      headline: "Declarative View Specs & live release ledger",
    },
  },
  {
    intentId: "projects.addDeploymentNote",
    effectiveDate: "2026-03-02",
    payload: {
      __eventId: "dnote-sample-02",
      alias: "#note-dep-02",
      projectRef: "proj-sample",
      deploymentRef: "dep-sample-02",
      featureRef: "feat-sample-2",
      noteKind: "verification",
      authorAlias: "@steward",
      summary: "DEP-02 (v1.1.0) verified live",
      body: "Smoke checks and deterministic rollout register verified.",
    },
  },
];

export const projectsPackage = defineAppPackage({
  def: projectsApp,
  handler: projectsHandler,
  seedIntents: PROJECTS_SAMPLE_SEED_INTENTS,
});
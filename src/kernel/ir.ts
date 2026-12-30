/**
 * Layer 2: Schema / Ontology IR + Embedded TypeScript DSL
 * Pure declarative definitions. Zero Cloudflare, HTTP, SQL, or DOM dependencies.
 */

export type FieldType =
  | "string"
  | "text"
  | "number"
  | "integer"
  | "boolean"
  | "date"
  | "email"
  | "currency"
  | "enum"
  | "ref"
  | "handle"
  | "list"
  | "struct"
  | "blobRef";

export type ConsistencyMode = "causal" | "crdt";

export interface FieldDef {
  name: string;
  label: string;
  type: FieldType;
  required?: boolean;
  defaultValue?: string | number | boolean;
  hint?: string;
  placeholder?: string;
  min?: number;
  max?: number;
  step?: number;
  options?: readonly string[];
  /** Default prefix when type === "handle" */
  handlePrefix?: "@" | "#";
  /** Allow comma-separated or array values when type === "handle" or "list" */
  multiple?: boolean;
  /** Target entity ID for type === "ref" */
  refEntity?: string;
  /** Target trait ID for polymorphic type === "ref" across any entity carrying this trait */
  refTrait?: string;
  /** Populated by composeApps() to preserve provenance */
  sourceAppId?: string;
  sourceTraitId?: string;
}

export interface TraitDef {
  id: string;
  appId?: string;
  label: string;
  description: string;
  consistency?: ConsistencyMode;
  fields: readonly FieldDef[];
  listColumns?: readonly EntityViewColumn[];
}

export interface TraitExtensionDef {
  targetEntityId: string;
  traitId: string;
  /** Entity IDs excluded when targetEntityId is "*" */
  excludeEntityIds?: readonly string[];
  /** When true, skip cleanly if targetEntityId is not currently installed */
  optional?: boolean;
}

export interface EntityViewColumn {
  field: string;
  label: string;
  format?: "text" | "currency" | "number" | "date" | "badge" | "ref";
}

export interface EntityRowActionDef {
  intentId: string;
  refField: string;
  whenField?: string;
  whenValue?: string;
}

/**
 * Append-only archive lifecycle. Archiving appends an event that sets `archived: true` on the record;
 * the original facts stay in the hash-chained log. Renderers hide archived records by default.
 */
export interface EntityArchiveDef {
  archiveIntentId: string;
  restoreIntentId?: string;
  /** Intent field that receives the record id (e.g. "contactId") */
  refField: string;
}

export type EntitySlotMode =
  | "table"
  | "cards"
  | "board"
  | "notes"
  | "feed"
  | "agenda"
  | "calendar"
  | "matrix"
  | "chat";
export type UiDensity = "comfortable" | "compact";
export type WorkspaceMode = "standard" | "chat-first" | "workbench";
export type WorkbenchLayoutMode = "2-col" | "3-col" | "grid";
export type UiSurfaceKind =
  | "entity-slot"
  | "workspace-dock"
  | "form-pane"
  | "trait-row-widget"
  | "trait-entity-banner"
  | "inbox-provider"
  | "block";

export interface UiLayoutNode {
  type: "split" | "stack" | "block" | "embed" | "sandbox-iframe";
  direction?: "horizontal" | "vertical";
  ratio?: number;
  blockKind?: string;
  entityId?: string;
  recordId?: string;
  registerId?: string;
  sandboxedUrl?: string;
  title?: string;
  children?: UiLayoutNode[];
}

export interface UiSurfaceDef {
  id: string;
  kind: UiSurfaceKind;
  label: string;
  componentTag?: string;
  slot?: string;
  whenTrait?: string;
  excludeViews?: readonly string[];
  layoutTree?: UiLayoutNode;
  sandboxedUrl?: string;
}

export interface CompiledUiSurface extends UiSurfaceDef {
  appId: string;
  excludeViews?: string[];
}

export interface ShellKpiDef {
  id: string;
  label: string;
  source: "entityCount" | "registerSum" | "registerCount" | "inboxCount";
  entityId?: string;
  filterField?: string;
  filterValue?: string;
  filterNotValues?: string[];
  registerId?: string;
  column?: string;
  format?: "number" | "currency";
  toneWhenPositive?: "ok" | "warn" | "danger" | "neutral";
  toneWhenNegative?: "warn" | "danger";
  targetTab?: string;
  subtitle?: string;
}

export interface ShellBadgeDef {
  source: "entityCount" | "registerCount" | "inboxCount" | "presenceCount";
  entityId?: string;
  filterField?: string;
  filterValue?: string;
  registerId?: string;
  tone?: "neutral" | "warn" | "danger" | "ok";
}

export interface ShellQuickActionDef {
  label: string;
  intentId: string;
  primary?: boolean;
  prefill?: Record<string, unknown>;
}

export interface ShellTabDef {
  id: string;
  label: string;
  mobileLabel?: string;
  navGroup?: string;
  kind: "entity" | "registers" | "inbox" | "layout" | "slot" | "sandbox-iframe";
  entityId?: string;
  claimedViews?: readonly string[];
  registerIds?: readonly string[];
  slot?: string;
  layoutTree?: UiLayoutNode;
  sandboxedUrl?: string;
  allowedIntents?: readonly string[];
  kpis?: readonly ShellKpiDef[];
  quickActions?: readonly ShellQuickActionDef[];
  badge?: ShellBadgeDef;
}

export interface ShellOnboardingMilestoneDef {
  id: string;
  label: string;
  hint?: string;
  source: "entityCount" | "registerCount" | "handleClaimed" | "deviceRegistered";
  entityId?: string;
  filterField?: string;
  filterValue?: string;
  registerId?: string;
  minCount?: number;
  intentId?: string;
  prefill?: Record<string, unknown>;
  targetTab?: string;
  action?: "join" | "share-site";
}

export interface ShellOnboardingDef {
  headline?: string;
  milestones: readonly ShellOnboardingMilestoneDef[];
}

export interface ShellDef {
  id: string;
  label: string;
  tagline: string;
  priority: number;
  accent: string;
  accentDark?: string;
  navStyle?: "subbar" | "sidebar";
  /** Optional path prefix (e.g. "/s") enabling canonical /<prefix>/:cellId(/:slug) URLs */
  routePrefix?: string;
  /** When true, this shell supports chromeless public visitor presentation */
  visitorMode?: boolean;
  claimedEntities: readonly string[];
  requiredEntities?: readonly string[];
  headerSlot?: string;
  onboarding?: ShellOnboardingDef;
  tabs: readonly ShellTabDef[];
}

export interface CompiledShell extends ShellDef {
  appId: string;
  claimedEntities: string[];
  requiredEntities?: string[];
  onboarding?: {
    headline?: string;
    milestones: Array<
      Omit<ShellOnboardingMilestoneDef, "prefill"> & {
        prefill?: Record<string, unknown>;
      }
    >;
  };
  tabs: Array<
    Omit<ShellTabDef, "registerIds" | "allowedIntents" | "kpis" | "quickActions"> & {
      registerIds?: string[];
      allowedIntents?: string[];
      kpis?: ShellKpiDef[];
      quickActions?: ShellQuickActionDef[];
    }
  >;
}

export interface AppCapabilities {
  writeEntities?: readonly string[];
  emitRegisters?: readonly string[];
  commentTraits?: readonly string[];
}

export interface AppScopeManifest {
  optionalBridges?: readonly string[];
  polymorphicTraits?: readonly string[];
  claimedShells?: readonly string[];
}

export interface NormalizedAppScopeManifest {
  optionalBridges: string[];
  polymorphicTraits: string[];
  claimedShells: string[];
}

export interface NormalizedAppCapabilities {
  writeEntities: string[];
  emitRegisters: string[];
  commentTraits: string[];
}

export interface EntityViewOverride {
  slot?: string;
  groupByField?: string;
  label?: string;
}

export interface CellUiConfig {
  brandLabel?: string;
  accentColor?: string;
  density?: UiDensity;
  activeShell?: string;
  workspaceMode?: WorkspaceMode;
  workbenchLayout?: WorkbenchLayoutMode;
  workbenchPanes?: string[];
  workbenchSplit?: number;
  defaultView?: string;
  hiddenViews?: string[];
  entityViews?: Record<string, EntityViewOverride>;
}

export interface InstalledAppPin {
  appId: string;
  pinnedVersion: string;
  catalogVersion: string;
  versionMatch: boolean;
  missingFromCatalog?: boolean;
  installedAt: string;
  installedBy: string;
}

export interface SandboxViolation {
  seq: number;
  eventId: string;
  appId: string;
  action: "upsertEntity" | "addComment" | "emitRegisterEntry" | "mutateEntities";
  target: string;
  reason: string;
}

export interface LiveDraftConfig {
  /** Intent ID whose commit clears the live collaborative draft and OT history */
  updateIntentId: string;
  /** Field storing the record alias/title (default "alias") */
  aliasField?: string;
  /** Field storing the collaborative text body (default "content") */
  contentField?: string;
  /** Payload key identifying the record ID on updateIntentId (default "id") */
  idField?: string;
}

export interface EntityDef {
  id: string;
  appId?: string;
  label: string;
  pluralLabel: string;
  description: string;
  /** Consistency track: "causal" (default for ledgers/invariants) or "crdt" (opt-in multi-writer merge) */
  consistency?: ConsistencyMode;
  /** Record field used as readable title in tables and refs */
  titleField: string;
  traits: readonly string[];
  fields: readonly FieldDef[];
  listColumns?: readonly EntityViewColumn[];
  viewMode?: EntitySlotMode;
  navHidden?: boolean;
  createIntentId?: string;
  actionIntentIds?: readonly string[];
  rowActionIntents?: readonly EntityRowActionDef[];
  archive?: EntityArchiveDef;
  /** Declarative live keystroke draft / OT support (removes hardcoded app names from runtime) */
  liveDraft?: LiveDraftConfig;
}

export type FeedVisibility = "card" | "milestone" | "quiet" | "hidden";

export interface IntentDef {
  id: string;
  appId?: string;
  label: string;
  description: string;
  category: "entity" | "register" | "collab" | "kernel";
  /** Controls how events from this intent appear in Social Feed & Dashboard activity streams */
  feedVisibility?: FeedVisibility;
  targetEntityId?: string;
  /** For intents that operate on any record whose entity carries this trait */
  targetTraitId?: string;
  /** When true, composeApps appends optional non-required fields from viaExtension traits attached to targetEntityId */
  includeExtensionTraitFields?: boolean;
  /** If true, this intent accepts an effectiveDate for deterministic register ordering */
  supportsEffectiveDate?: boolean;
  /** Declarative plain-language summary template using {field} tokens */
  summaryTemplate?: string;
  fields: readonly FieldDef[];
}

export interface RegisterColumnDef {
  key: string;
  label: string;
  format?: "text" | "currency" | "number" | "date" | "badge" | "ref";
}

export interface RegisterEntry {
  registerId: string;
  groupKey: string;
  effectiveDate: string;
  seq: number;
  eventId: string;
  intentId: string;
  data: Record<string, unknown>;
}

export interface RegisterRow {
  groupKey: string;
  values: Record<string, unknown>;
}

export interface RegisterDef {
  id: string;
  appId?: string;
  label: string;
  description: string;
  columns: readonly RegisterColumnDef[];
}

export interface AppDef {
  id: string;
  version: string;
  label: string;
  description: string;
  category?: "core" | "business" | "collab" | "community" | "trade" | "addon";
  dependencies?: readonly string[];
  capabilities?: AppCapabilities;
  scope?: AppScopeManifest;
  /** Optional same-origin ES module URL loaded automatically when this app is installed */
  uiModuleUrl?: string;
  traits?: readonly TraitDef[];
  traitExtensions?: readonly TraitExtensionDef[];
  entities?: readonly EntityDef[];
  intents?: readonly IntentDef[];
  registers?: readonly RegisterDef[];
  uiSurfaces?: readonly UiSurfaceDef[];
  shells?: readonly ShellDef[];
}

export interface CompiledEntity extends EntityDef {
  appId: string;
  traits: string[];
  fields: FieldDef[];
  listColumns?: EntityViewColumn[];
  actionIntentIds?: string[];
  rowActionIntents?: EntityRowActionDef[];
  appliedTraits: Array<{
    traitId: string;
    label: string;
    sourceAppId: string;
    viaExtension: boolean;
  }>;
  allFields: FieldDef[];
  effectiveListColumns: EntityViewColumn[];
}

export interface CompiledTrait extends TraitDef {
  appId: string;
  fields: FieldDef[];
}

export interface CompiledIntent extends IntentDef {
  appId: string;
  fields: FieldDef[];
}

export interface CompiledRegister extends RegisterDef {
  appId: string;
}

export interface McpToolDef {
  name: string;
  intentId: string;
  appId: string;
  description: string;
  inputSchema: {
    type: "object";
    properties: Record<string, unknown>;
    required: string[];
  };
}

export interface CompiledCellSchema {
  version: string;
  apps: Array<{
    id: string;
    version: string;
    label: string;
    description: string;
    uiModuleUrl?: string;
    capabilities: NormalizedAppCapabilities;
    scope: NormalizedAppScopeManifest;
  }>;
  traits: Record<string, CompiledTrait>;
  entities: Record<string, CompiledEntity>;
  intents: Record<string, CompiledIntent>;
  registers: Record<string, CompiledRegister>;
  uiSurfaces: CompiledUiSurface[];
  shells: Record<string, CompiledShell>;
  mcpTools: McpToolDef[];
}

export interface CommentRecord {
  id: string;
  body: string;
  authorId: string;
  authorAlias: string;
  createdAt: string;
}

export interface EntityRecord {
  id: string;
  entityId: string;
  data: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  comments: CommentRecord[];
}

export interface CellProjection {
  entities: Record<string, Record<string, EntityRecord>>;
  registers: Record<string, RegisterRow[]>;
  registerHistory: Record<string, RegisterEntry[]>;
  uiConfig: CellUiConfig;
  sandboxViolations: SandboxViolation[];
  lastSeq: number;
  eventCount: number;
  replayedAt: string;
}

/**
 * Zero-codegen TypeScript inference helpers derived directly from declarative IR definitions.
 */
export type InferFieldValue<F extends FieldDef> = F["type"] extends "number" | "integer" | "currency"
  ? number
  : F["type"] extends "boolean"
    ? boolean
    : F["type"] extends "list"
      ? unknown[]
      : F["type"] extends "struct"
        ? Record<string, unknown>
        : F["type"] extends "enum"
          ? F["options"] extends readonly (infer O)[]
            ? O
            : string
          : string;

export type InferFieldsPayload<TFields extends readonly FieldDef[]> = {
  [F in TFields[number] as F extends { required: true } ? F["name"] : never]: InferFieldValue<F>;
} & {
  [F in TFields[number] as F extends { required: true } ? never : F["name"]]?: InferFieldValue<F>;
};

export type InferAppIntentMap<TApp extends AppDef> = TApp["intents"] extends readonly IntentDef[]
  ? {
      [I in TApp["intents"][number] as I["id"]]: InferFieldsPayload<I["fields"]>;
    }
  : Record<string, never>;

type InferRegisterColumnValue<C extends RegisterColumnDef> = C["format"] extends "number" | "currency"
  ? number
  : string | number | boolean | null | undefined;

export type InferRegisterRowValues<TReg extends RegisterDef> = {
  [C in TReg["columns"][number] as C["key"]]: InferRegisterColumnValue<C>;
};

export function defineTrait<const T extends TraitDef>(def: T): T {
  return def;
}

export function defineEntity<const T extends EntityDef>(def: T): T {
  return def;
}

export function defineIntent<const T extends IntentDef>(def: T): T {
  return def;
}

export function defineRegister<const T extends RegisterDef>(def: T): T {
  return def;
}

export function defineShell<const T extends ShellDef>(def: T): T {
  return def;
}

export const KERNEL_INTENTS: CompiledIntent[] = [
  {
    id: "kernel.installApp",
    appId: "kernel",
    label: "Install App",
    description: "Install an app package (and optionally its dependencies) into this workspace.",
    category: "kernel",
    feedVisibility: "milestone",
    fields: [
      {
        name: "appId",
        label: "App ID",
        type: "string",
        required: true,
        sourceAppId: "kernel",
        placeholder: "core",
      },
      {
        name: "version",
        label: "Version",
        type: "string",
        sourceAppId: "kernel",
      },
      {
        name: "autoInstallDeps",
        label: "Auto-Install Dependencies",
        type: "boolean",
        defaultValue: true,
        sourceAppId: "kernel",
      },
    ],
  },
  {
    id: "kernel.uninstallApp",
    appId: "kernel",
    label: "Uninstall App",
    description: "Remove an installed app package from this workspace (preserving historical log events).",
    category: "kernel",
    feedVisibility: "quiet",
    fields: [
      {
        name: "appId",
        label: "App ID",
        type: "string",
        required: true,
        sourceAppId: "kernel",
        placeholder: "invoicing",
      },
      {
        name: "cascade",
        label: "Also Uninstall Dependent Apps",
        type: "boolean",
        defaultValue: false,
        sourceAppId: "kernel",
      },
    ],
  },
  {
    id: "kernel.configureUi",
    appId: "kernel",
    label: "Configure UI",
    description: "Customize workspace label, accent color, density, default view, or entity view slots.",
    category: "kernel",
    feedVisibility: "hidden",
    fields: [
      {
        name: "brandLabel",
        label: "Workspace Label",
        type: "string",
        placeholder: "@ops-hub",
        sourceAppId: "kernel",
      },
      {
        name: "accentColor",
        label: "Accent Color",
        type: "string",
        placeholder: "#0f766e",
        sourceAppId: "kernel",
      },
      {
        name: "density",
        label: "Layout Density",
        type: "enum",
        options: ["comfortable", "compact"],
        sourceAppId: "kernel",
      },
      {
        name: "activeShell",
        label: "Active App Shell",
        type: "string",
        placeholder: "auto",
        sourceAppId: "kernel",
      },
      {
        name: "workspaceMode",
        label: "Workspace Mode",
        type: "enum",
        options: ["standard", "chat-first", "workbench"],
        sourceAppId: "kernel",
      },
      {
        name: "workbenchLayout",
        label: "Workbench Layout",
        type: "enum",
        options: ["2-col", "3-col", "grid"],
        sourceAppId: "kernel",
      },
      {
        name: "workbenchPanes",
        label: "Workbench Panes",
        type: "string",
        placeholder: "chat,activities,inbox",
        sourceAppId: "kernel",
      },
      {
        name: "workbenchSplit",
        label: "Workbench Split (%)",
        type: "integer",
        min: 20,
        max: 80,
        sourceAppId: "kernel",
      },
      {
        name: "defaultView",
        label: "Default View",
        type: "string",
        placeholder: "overview",
        sourceAppId: "kernel",
      },
      {
        name: "entityId",
        label: "Entity ID",
        type: "string",
        placeholder: "app.entity",
        sourceAppId: "kernel",
      },
      {
        name: "entitySlot",
        label: "View Slot",
        type: "string",
        placeholder: "cards",
        sourceAppId: "kernel",
      },
      {
        name: "groupByField",
        label: "Board Group Field",
        type: "string",
        placeholder: "category",
        sourceAppId: "kernel",
      },
      {
        name: "reset",
        label: "Reset UI Config",
        type: "boolean",
        defaultValue: false,
        sourceAppId: "kernel",
      },
    ],
  },
  {
    id: "kernel.recordRollup",
    appId: "kernel",
    label: "Record Register Rollup",
    description: "Anchor a hash-verified register checkpoint rollup from a prior period or unit Cell.",
    category: "kernel",
    feedVisibility: "milestone",
    fields: [
      {
        name: "sourceCellId",
        label: "Source Cell ID",
        type: "string",
        required: true,
        sourceAppId: "kernel",
        placeholder: "ops-2026-q1",
      },
      {
        name: "sourceHeadHash",
        label: "Source Head Hash",
        type: "string",
        required: true,
        sourceAppId: "kernel",
      },
      {
        name: "sourceSeq",
        label: "Source Seq",
        type: "integer",
        required: true,
        sourceAppId: "kernel",
      },
      {
        name: "registerId",
        label: "Register ID",
        type: "string",
        required: true,
        sourceAppId: "kernel",
      },
      {
        name: "periodLabel",
        label: "Period Label",
        type: "string",
        sourceAppId: "kernel",
        placeholder: "2026-Q1",
      },
      {
        name: "digest",
        label: "Rollup Digest (SHA-256)",
        type: "string",
        required: true,
        sourceAppId: "kernel",
      },
      {
        name: "rowsJson",
        label: "Rollup Rows JSON",
        type: "text",
        required: true,
        sourceAppId: "kernel",
      },
    ],
  },
  {
    id: "kernel.mergeBranch",
    appId: "kernel",
    label: "Merge DAG Branch",
    description: "Anchor a 2-parent Merkle-DAG merge frame reconciling concurrent CRDT edits without rewriting causal history.",
    category: "kernel",
    feedVisibility: "quiet",
    fields: [
      {
        name: "remoteHead",
        label: "Remote Head Hash",
        type: "string",
        required: true,
        sourceAppId: "kernel",
      },
      {
        name: "mergedKeys",
        label: "Merged Entity/Record Keys",
        type: "string",
        sourceAppId: "kernel",
      },
      {
        name: "hlc",
        label: "Hybrid Logical Clock",
        type: "string",
        sourceAppId: "kernel",
      },
    ],
  },
];

export interface ResolvedLiveDraftEntity {
  entityId: string;
  updateIntentId: string;
  aliasField: string;
  contentField: string;
  idField: string;
}

export function findLiveDraftEntity(schema: CompiledCellSchema): ResolvedLiveDraftEntity | null {
  for (const entity of Object.values(schema.entities)) {
    if (!entity.liveDraft) continue;
    return {
      entityId: entity.id,
      updateIntentId: entity.liveDraft.updateIntentId,
      aliasField: entity.liveDraft.aliasField ?? "alias",
      contentField: entity.liveDraft.contentField ?? "content",
      idField: entity.liveDraft.idField ?? "id",
    };
  }
  return null;
}

export function defineApp<const T extends AppDef>(def: T): T {
  return def;
}

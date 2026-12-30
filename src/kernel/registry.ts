/**
 * Layer 5: Unified AppPackage & AppRegistry
 * Pure package catalog + dependency resolution. Zero Cloudflare, HTTP, SQL, or DOM dependencies.
 */

import type { AppRuntimeHandler, CellEngine, TypedAppRuntimeHandler } from "./engine";
import type { EnvelopeTranslator } from "./envelope";
import type { Principal } from "./identity";
import type {
  AppDef,
  CellProjection,
  CompiledCellSchema,
  NormalizedAppCapabilities,
  NormalizedAppScopeManifest,
} from "./ir";
import type { StoredEvent } from "./storage";

export interface EnvelopeMaterializeContext {
  cellId: string;
  envelope: {
    id: string;
    kind: string;
    fromCell: string;
    fromAlias: string;
    summary: string;
    suggestedIntentId?: string;
    suggestedPayload?: Record<string, unknown>;
    sourceEntityId?: string;
    sourceRecordId?: string;
    verifiedSignature?: boolean;
    senderPubKey?: string;
  };
  partnerHandle: string;
  partnerContactId: string;
  actor: Principal;
  engine: CellEngine;
  isIntentAllowed(intentId: string): boolean;
}

export interface EnvelopeFallbackSpec {
  /** Lower numbers run first for matching kinds (default 100) */
  priority: number;
  /** Return null/undefined to decline and let the next fallback run */
  materialize(ctx: EnvelopeMaterializeContext & { fallbackBody: string }): Promise<string | null>;
}

export interface AppEnvelopeConfig {
  safeIntents?: readonly string[];
  translators?: readonly EnvelopeTranslator[];
  fallbackTranslators?: readonly EnvelopeTranslator[];
  /** Optional sender-linking hook invoked before materializing inbound envelopes */
  linkSender?(ctx: Omit<EnvelopeMaterializeContext, "partnerContactId">): Promise<{
    partnerId?: string;
    eventId?: string | null;
  }>;
  /** Optional payload preparation hook executed before dispatching suggestedIntentId */
  prepareInboundIntent?(
    ctx: EnvelopeMaterializeContext & { intentId: string; payload: Record<string, unknown> },
  ): Promise<{ ok: true; payload: Record<string, unknown> } | { skip: true } | null>;
  /** Optional fallback materializers when no direct suggestedIntentId applies */
  fallbackMaterializers?: readonly EnvelopeFallbackSpec[];
}

export interface SurfacePageMeta {
  title?: string;
  description?: string;
  canonicalPath?: string;
  visitorMode?: boolean;
  jsonLd?: Record<string, unknown> | Record<string, unknown>[];
}

export interface SurfaceRouteEntry {
  slug: string;
  path: string;
  title?: string;
  updatedAt?: string;
}

export interface SurfaceFeedItem {
  id: string;
  url: string;
  title: string;
  summary?: string;
  dateModified?: string;
}

/**
 * Pure Layer-5/6 contract allowing any app to expose canonical path routes,
 * edge SSR meta/fallback HTML, sitemap entries, and JSON Feed items without
 * leaking app-specific entity schemas into the Worker or browser host.
 */
export interface AppSurfaceAdapter {
  /** Single-segment URL prefix such as "/s" */
  routePrefix: string;
  /** Shell ID activated when visiting this prefix */
  shellId: string;
  resolveMeta(input: {
    cellId: string;
    slug: string | null;
    projection: CellProjection;
  }): SurfacePageMeta;
  renderSsrFallback?(input: {
    cellId: string;
    slug: string | null;
    schema: CompiledCellSchema;
    projection: CellProjection;
  }): string;
  listPublishedRoutes?(input: {
    cellId: string;
    projection: CellProjection;
  }): SurfaceRouteEntry[];
  listFeedItems?(input: {
    cellId: string;
    projection: CellProjection;
  }): SurfaceFeedItem[];
}

export interface SeedIntentSpec {
  intentId: string;
  effectiveDate: string;
  payload: Record<string, unknown>;
}

export interface AppPackage {
  def: AppDef;
  handler: AppRuntimeHandler;
  seedIntents?: SeedIntentSpec[];
  surfaceAdapter?: AppSurfaceAdapter;
  envelope?: AppEnvelopeConfig;
  /** Optional intent schema versions stamped onto committed events */
  intentVersions?: Readonly<Record<string, number>>;
  /** Pure lossless event upcaster executed during replay before handler.applyEvent */
  upcastEvent?: (event: StoredEvent) => StoredEvent;
}

export function defineAppPackage<const TDef extends AppDef>(pkg: {
  def: TDef;
  handler: TypedAppRuntimeHandler<TDef> | AppRuntimeHandler;
  seedIntents?: SeedIntentSpec[];
  surfaceAdapter?: AppSurfaceAdapter;
  envelope?: AppEnvelopeConfig;
  intentVersions?: Readonly<Record<string, number>>;
  upcastEvent?: (event: StoredEvent) => StoredEvent;
}): AppPackage & { readonly def: TDef } {
  return pkg as AppPackage & { readonly def: TDef };
}

export interface AppCatalogEntry {
  id: string;
  version: string;
  label: string;
  description: string;
  category: NonNullable<AppDef["category"]>;
  dependencies: string[];
  capabilities: NormalizedAppCapabilities;
  scope: NormalizedAppScopeManifest;
  uiModuleUrl?: string;
  entities: Array<{ id: string; label: string; pluralLabel: string }>;
  registers: Array<{ id: string; label: string }>;
  intents: Array<{ id: string; label: string; category: string }>;
  traits: Array<{ id: string; label: string }>;
  traitExtensions: Array<{ targetEntityId: string; traitId: string; optional?: boolean }>;
  hasSeedData: boolean;
}

export class AppRegistry {
  private readonly packages = new Map<string, AppPackage>();

  register(pkg: AppPackage): void {
    if (pkg.def.id !== pkg.handler.appId) {
      throw new Error(
        `AppPackage mismatch: def.id "${pkg.def.id}" does not match handler.appId "${pkg.handler.appId}"`,
      );
    }
    if (this.packages.has(pkg.def.id)) {
      throw new Error(`AppPackage "${pkg.def.id}" is already registered.`);
    }
    this.packages.set(pkg.def.id, pkg);
  }

  get(appId: string): AppPackage | undefined {
    return this.packages.get(appId);
  }

  listPackages(): AppPackage[] {
    return Array.from(this.packages.values());
  }

  getSafeEnvelopeIntents(): Set<string> {
    const safe = new Set<string>();
    for (const pkg of this.packages.values()) {
      for (const intentId of pkg.envelope?.safeIntents ?? []) {
        safe.add(intentId);
      }
    }
    return safe;
  }

  getEnvelopeTranslators(): EnvelopeTranslator[] {
    const primary: EnvelopeTranslator[] = [];
    const fallback: EnvelopeTranslator[] = [];
    for (const pkg of this.packages.values()) {
      if (pkg.envelope?.translators?.length) {
        primary.push(...pkg.envelope.translators);
      }
      if (pkg.envelope?.fallbackTranslators?.length) {
        fallback.push(...pkg.envelope.fallbackTranslators);
      }
    }
    return [...primary, ...fallback];
  }

  getEnvelopeSenderLinkers(): Array<NonNullable<AppEnvelopeConfig["linkSender"]>> {
    const out: Array<NonNullable<AppEnvelopeConfig["linkSender"]>> = [];
    for (const pkg of this.packages.values()) {
      if (pkg.envelope?.linkSender) out.push(pkg.envelope.linkSender);
    }
    return out;
  }

  getEnvelopeIntentPreparer(
    intentId: string,
  ): NonNullable<AppEnvelopeConfig["prepareInboundIntent"]> | undefined {
    for (const pkg of this.packages.values()) {
      if (
        pkg.envelope?.prepareInboundIntent &&
        pkg.def.intents?.some((i) => i.id === intentId)
      ) {
        return pkg.envelope.prepareInboundIntent;
      }
    }
    return undefined;
  }

  getEnvelopeFallbackMaterializers(): EnvelopeFallbackSpec[] {
    const out: EnvelopeFallbackSpec[] = [];
    for (const pkg of this.packages.values()) {
      if (pkg.envelope?.fallbackMaterializers?.length) {
        out.push(...pkg.envelope.fallbackMaterializers);
      }
    }
    out.sort((a, b) => a.priority - b.priority);
    return out;
  }

  listCatalog(): AppCatalogEntry[] {
    return this.listPackages().map((pkg) => ({
      id: pkg.def.id,
      version: pkg.def.version,
      label: pkg.def.label,
      description: pkg.def.description,
      category: pkg.def.category ?? "business",
      dependencies: [...(pkg.def.dependencies ?? [])],
      capabilities: {
        writeEntities: [...(pkg.def.capabilities?.writeEntities ?? [])],
        emitRegisters: [...(pkg.def.capabilities?.emitRegisters ?? [])],
        commentTraits: [...(pkg.def.capabilities?.commentTraits ?? [])],
      },
      scope: {
        optionalBridges: [...(pkg.def.scope?.optionalBridges ?? [])],
        polymorphicTraits: [...(pkg.def.scope?.polymorphicTraits ?? [])],
        claimedShells: [...(pkg.def.scope?.claimedShells ?? [])],
      },
      ...(pkg.def.uiModuleUrl ? { uiModuleUrl: pkg.def.uiModuleUrl } : {}),
      entities: (pkg.def.entities ?? []).map((e) => ({
        id: e.id,
        label: e.label,
        pluralLabel: e.pluralLabel,
      })),
      registers: (pkg.def.registers ?? []).map((r) => ({
        id: r.id,
        label: r.label,
      })),
      intents: (pkg.def.intents ?? []).map((i) => ({
        id: i.id,
        label: i.label,
        category: i.category,
      })),
      traits: (pkg.def.traits ?? []).map((t) => ({
        id: t.id,
        label: t.label,
      })),
      traitExtensions: (pkg.def.traitExtensions ?? []).map((ext) => ({
        targetEntityId: ext.targetEntityId,
        traitId: ext.traitId,
        ...(ext.optional ? { optional: true } : {}),
      })),
      hasSeedData: (pkg.seedIntents?.length ?? 0) > 0,
    }));
  }

  /**
   * Resolves installation order (missing dependencies first, target app last).
   * Returns [] if appId is already installed.
   */
  resolveInstallOrder(appId: string, alreadyInstalled: ReadonlySet<string>): string[] {
    if (!this.packages.has(appId)) {
      throw new Error(`Unknown app "${appId}".`);
    }
    if (alreadyInstalled.has(appId)) {
      return [];
    }

    const order: string[] = [];
    const visiting = new Set<string>();
    const visited = new Set<string>();

    const visit = (id: string) => {
      if (alreadyInstalled.has(id) || visited.has(id)) return;
      if (visiting.has(id)) {
        throw new Error(`Circular app dependency detected involving "${id}".`);
      }
      const pkg = this.packages.get(id);
      if (!pkg) {
        throw new Error(`Missing dependency app "${id}" required during install.`);
      }
      visiting.add(id);
      for (const depId of pkg.def.dependencies ?? []) {
        visit(depId);
      }
      visiting.delete(id);
      visited.add(id);
      order.push(id);
    };

    visit(appId);
    return order;
  }

  /**
   * Returns all currently installed apps that directly or transitively depend on appId.
   */
  getDependents(appId: string, installedIds: ReadonlySet<string>): string[] {
    const result: string[] = [];
    for (const candidateId of installedIds) {
      if (candidateId === appId) continue;
      if (this.dependsTransitivelyOn(candidateId, appId, installedIds)) {
        result.push(candidateId);
      }
    }
    return result;
  }

  /**
   * Returns reverse-dependency uninstall order: installed dependents first, appId last.
   */
  resolveUninstallOrder(appId: string, installedIds: ReadonlySet<string>): string[] {
    if (!installedIds.has(appId)) return [];

    const order: string[] = [];
    const visited = new Set<string>();
    const visiting = new Set<string>();

    const visit = (id: string) => {
      if (!installedIds.has(id) || visited.has(id)) return;
      if (visiting.has(id)) {
        throw new Error(`Circular app dependency detected involving "${id}".`);
      }
      visiting.add(id);
      for (const candidateId of installedIds) {
        if (candidateId === id) continue;
        const pkg = this.packages.get(candidateId);
        if (pkg?.def.dependencies?.includes(id)) {
          visit(candidateId);
        }
      }
      visiting.delete(id);
      visited.add(id);
      order.push(id);
    };

    visit(appId);
    return order;
  }

  private dependsTransitivelyOn(
    candidateId: string,
    targetId: string,
    scope: ReadonlySet<string>,
    seen = new Set<string>(),
  ): boolean {
    if (seen.has(candidateId)) return false;
    seen.add(candidateId);
    const pkg = this.packages.get(candidateId);
    if (!pkg) return false;
    for (const depId of pkg.def.dependencies ?? []) {
      if (depId === targetId) return true;
      if (scope.has(depId) && this.dependsTransitivelyOn(depId, targetId, scope, seen)) {
        return true;
      }
    }
    return false;
  }
}

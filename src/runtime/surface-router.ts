/**
 * Layer 6 Shared Surface, Custom-Domain & Multi-Cell ViewKernel SSR Router
 *
 * ONE runtime-agnostic handler used by Cloudflare Workers, Node 22, Bun 1.2, Deno, and Docker.
 * Eliminates all duplicated SSR/sitemap/feed/JSON-LD/custom-domain logic across hosts.
 */

import type { CellProjection, CompiledCellSchema } from "../kernel/ir";
import type { ExperienceViewSpec, MountedCellSnapshot } from "../kernel/mount-graph";
import type { AppSurfaceAdapter } from "../kernel/registry";
import { composeMountedView } from "../kernel/view-kernel";
import type { FederationConfig } from "./federation";
import { fetchRemoteMountSnapshot } from "./federation";
import {
  buildSiteJsonLd,
  injectSiteHtmlMeta,
  normalizeCellId,
  parseCustomDomainPath,
  parseSurfacePath,
  renderSiteJsonFeed,
  renderSiteSitemapXml,
  resolvePublicOrigin,
  type DomainResolver,
} from "./routing";

export interface SurfaceCellLoadResult {
  authorized: boolean;
  authenticated?: boolean;
  status?: number;
  error?: string;
  state?: Record<string, unknown> & {
    schema?: CompiledCellSchema;
    projection?: CellProjection;
  };
}

export interface SurfaceRouterRequest {
  method: string;
  url: URL;
  headers: { get?(name: string): string | null } | Record<string, string | string[] | undefined>;
  trustProxy?: boolean;
  domainResolver?: DomainResolver;
  rootCellId?: string | null;
  federationConfig?: FederationConfig;
  adapters: ReadonlyArray<{ appId: string; adapter: AppSurfaceAdapter }>;
  loadCellSurface: (cellId: string) => Promise<SurfaceCellLoadResult>;
  readBaseHtml: () => Promise<string | null>;
}

interface MountRefEntry {
  cellId: string;
  origin?: string;
  alias?: string;
  mode?: "full" | "projection-only" | "register-only" | "window";
}

function collectMountEntry(
  raw: unknown,
  primaryCellId: string,
  out: Map<string, MountRefEntry>,
): void {
  const cid = normalizeCellId(
    typeof raw === "string" ? raw : (raw as { cellId?: string })?.cellId,
  );
  if (!cid || cid === primaryCellId) return;
  const obj = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : null;
  const origin = typeof obj?.origin === "string" && obj.origin.trim() ? obj.origin.trim() : undefined;
  const alias = typeof obj?.alias === "string" && obj.alias.trim() ? obj.alias.trim() : undefined;
  const mode =
    obj?.mode === "full" ||
    obj?.mode === "projection-only" ||
    obj?.mode === "register-only" ||
    obj?.mode === "window"
      ? obj.mode
      : undefined;
  const key = origin ? `${origin}::${cid}` : cid;
  if (!out.has(key)) out.set(key, { cellId: cid, origin, alias, mode });
}

/**
 * Extracts optional multi-Cell `ExperienceViewSpec` mounts declared via `cell_ui_config.mountedCells`
 * or any entity record carrying `mountedCellsJson`, composing local and federated remote mounts
 * through the pure Circle-0 `ViewKernel` during Edge SSR with zero app-specific schema coupling.
 */
async function resolveOptionalMountedView(
  primaryCellId: string,
  primaryState: Record<string, unknown> & { schema?: CompiledCellSchema; projection?: CellProjection },
  loadCellSurface: (cellId: string) => Promise<SurfaceCellLoadResult>,
  federationConfig?: FederationConfig,
): Promise<Record<string, unknown> | undefined> {
  const proj = primaryState.projection;
  const schema = primaryState.schema;
  if (!proj || !schema) return undefined;

  const mountedEntries = new Map<string, MountRefEntry>();
  const uiConfig = primaryState.uiConfig as { mountedCells?: unknown } | undefined;
  if (Array.isArray(uiConfig?.mountedCells)) {
    for (const raw of uiConfig.mountedCells) {
      collectMountEntry(raw, primaryCellId, mountedEntries);
    }
  }
  for (const bucket of Object.values(proj.entities ?? {})) {
    for (const rec of Object.values(bucket ?? {})) {
      const rawMount = rec.data?.mountedCellsJson;
      if (typeof rawMount === "string" && rawMount.trim().startsWith("[")) {
        try {
          const list = JSON.parse(rawMount) as unknown[];
          for (const entry of list) {
            collectMountEntry(entry, primaryCellId, mountedEntries);
          }
        } catch {
          // ignore malformed mount list
        }
      }
    }
  }
  if (mountedEntries.size === 0) return undefined;

  const snapshots = new Map<string, MountedCellSnapshot>();
  snapshots.set("primary", {
    alias: "primary",
    cellId: primaryCellId,
    schema,
    projection: proj,
    status: "live",
  });
  const mounts: Array<{
    alias: string;
    cellId: string;
    origin?: string;
    mode: "full" | "projection-only" | "register-only" | "window";
  }> = [{ alias: "primary", cellId: primaryCellId, mode: "full" }];

  const targets = Array.from(mountedEntries.values()).slice(0, 8);
  await Promise.all(
    targets.map(async (entry) => {
      const alias = entry.alias || entry.cellId;
      const mode = entry.mode || "full";
      mounts.push({
        alias,
        cellId: entry.cellId,
        ...(entry.origin ? { origin: entry.origin } : {}),
        mode,
      });
      if (entry.origin) {
        const remoteSnap = await fetchRemoteMountSnapshot(
          { alias, cellId: entry.cellId, origin: entry.origin, mode },
          federationConfig,
        );
        snapshots.set(alias, remoteSnap);
        return;
      }
      try {
        const loaded = await loadCellSurface(entry.cellId);
        if (loaded.authorized && loaded.state?.schema && loaded.state?.projection) {
          snapshots.set(alias, {
            alias,
            cellId: entry.cellId,
            schema: loaded.state.schema,
            projection: loaded.state.projection,
            status: "live",
          });
        } else {
          snapshots.set(alias, {
            alias,
            cellId: entry.cellId,
            status: "restricted",
            error: loaded.error ?? "Access denied",
          });
        }
      } catch (err) {
        snapshots.set(alias, {
          alias,
          cellId: entry.cellId,
          status: "unreachable",
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }),
  );

  const spec: ExperienceViewSpec = {
    id: `ssr:${primaryCellId}`,
    title: `@${primaryCellId}`,
    mounts,
  };
  return composeMountedView(spec, Array.from(snapshots.values())) as unknown as Record<string, unknown>;
}

/**
 * Unified Surface / Custom-Domain / Reverse-Proxy / Multi-Cell SSR handler.
 * Returns a standard Web Fetch `Response` when handled, or `null` to fall through to static assets.
 */
export async function handleSurfaceRequest(input: SurfaceRouterRequest): Promise<Response | null> {
  if (input.method !== "GET") return null;

  const { url, adapters } = input;
  const pathname = url.pathname;
  const defaultAdapter = adapters[0]?.adapter;
  if (!defaultAdapter) return null;

  const { origin: publicOrigin, hostname: publicHostname } = resolvePublicOrigin(
    url,
    input.headers,
    { trustProxy: input.trustProxy },
  );

  // 1. Pluggable async DomainResolver (env JSON / KV / Registry Cell / DNS TXT)
  let customDomainCellId: string | null = null;
  if (input.domainResolver) {
    customDomainCellId = await input.domainResolver.resolve(publicHostname);
  }
  const customDomainRoute = customDomainCellId
    ? parseCustomDomainPath(pathname, customDomainCellId, defaultAdapter.routePrefix)
    : null;

  // 2. Legacy standalone /tour.html -> canonical /s/tour 301 redirect
  if (pathname === "/tour.html") {
    return Response.redirect(`${publicOrigin}${defaultAdapter.routePrefix}/tour`, 301);
  }

  // 2b. Bare-root redirect to ROOT_CELL_ID when not served via a custom domain
  if (!customDomainRoute && pathname === "/" && !url.search) {
    const mappedRoot = normalizeCellId(input.rootCellId ?? "");
    if (mappedRoot) {
      return Response.redirect(`${publicOrigin}${defaultAdapter.routePrefix}/${mappedRoot}`, 302);
    }
  }

  // 3. Match either custom-domain path or explicit `/s/:cellId(/:slug|sitemap.xml|feed.json)`
  const surfaceRoute =
    customDomainRoute ??
    parseSurfacePath(
      pathname,
      adapters.map((entry) => entry.adapter.routePrefix),
    );
  if (!surfaceRoute) return null;

  const matched = adapters.find((entry) => entry.adapter.routePrefix === surfaceRoute.prefix);
  if (!matched) return null;
  const { adapter } = matched;

  const loaded = await input.loadCellSurface(surfaceRoute.cellId);

  // 4. Machine-readable sitemap.xml & JSON Feed 1.1
  if (surfaceRoute.special === "sitemap.xml" || surfaceRoute.special === "feed.json") {
    if (!loaded.authorized) {
      return new Response(JSON.stringify({ ok: false, error: loaded.error ?? "Unauthorized" }), {
        status: loaded.status ?? 401,
        headers: { "Content-Type": "application/json; charset=utf-8" },
      });
    }
    const proj = loaded.state?.projection;
    if (!proj) {
      return new Response(JSON.stringify({ error: "Projection unavailable." }), {
        status: 500,
        headers: { "Content-Type": "application/json; charset=utf-8" },
      });
    }
    const pathRewrite = (routePath: string, slug: string) =>
      customDomainRoute ? (slug ? `/${slug}` : "/") : routePath;

    if (surfaceRoute.special === "sitemap.xml") {
      const rawRoutes = adapter.listPublishedRoutes?.({
        cellId: surfaceRoute.cellId,
        projection: proj,
      }) ?? [{ slug: "", path: `${adapter.routePrefix}/${surfaceRoute.cellId}` }];
      const routes = rawRoutes.map((r) => ({
        ...r,
        path: pathRewrite(r.path, r.slug),
      }));
      return new Response(renderSiteSitemapXml(publicOrigin, routes), {
        status: 200,
        headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "no-store" },
      });
    }

    const meta = adapter.resolveMeta({
      cellId: surfaceRoute.cellId,
      slug: null,
      projection: proj,
    });
    const rawItems = adapter.listFeedItems?.({
      cellId: surfaceRoute.cellId,
      projection: proj,
    }) ?? [];
    const items = customDomainRoute
      ? rawItems.map((it) => ({
          ...it,
          url: it.url.replace(new RegExp(`^${adapter.routePrefix}/${surfaceRoute.cellId}`), "") || "/",
        }))
      : rawItems;
    return new Response(
      renderSiteJsonFeed(publicOrigin, {
        title: meta.title || `@${surfaceRoute.cellId}`,
        description: meta.description,
        homePath: customDomainRoute ? "/" : `${adapter.routePrefix}/${surfaceRoute.cellId}`,
        feedPath: customDomainRoute
          ? "/feed.json"
          : `${adapter.routePrefix}/${surfaceRoute.cellId}/feed.json`,
        items,
      }),
      {
        status: 200,
        headers: { "Content-Type": "application/feed+json; charset=utf-8", "Cache-Control": "no-store" },
      },
    );
  }

  // 5. Full Semantic Edge SSR + JSON-LD + Zero-Flash `#sc-initial-state` (+ optional ViewKernel multi-Cell mount)
  const baseHtml = await input.readBaseHtml();
  if (!baseHtml) return null;

  let title: string | undefined;
  let description: string | undefined;
  let canonicalUrl: string | undefined;
  let visitorMode = true;
  let ssrFallbackHtml: string | undefined;
  let initialStateJson: string | undefined;
  let jsonLd: Record<string, unknown> | undefined;

  if (loaded.authorized && loaded.state) {
    const rawState = loaded.state;
    if (rawState.projection) {
      const meta = adapter.resolveMeta({
        cellId: surfaceRoute.cellId,
        slug: surfaceRoute.slug,
        projection: rawState.projection,
      });
      title = meta.title || `@${surfaceRoute.cellId}`;
      description = meta.description;
      canonicalUrl = customDomainRoute
        ? `${publicOrigin}${surfaceRoute.slug ? `/${surfaceRoute.slug}` : "/"}`
        : meta.canonicalPath
          ? `${publicOrigin}${meta.canonicalPath}`
          : undefined;
      visitorMode = meta.visitorMode ?? true;
      jsonLd = buildSiteJsonLd({
        cellId: surfaceRoute.cellId,
        title,
        description,
        url: `${publicOrigin}${pathname}`,
        canonicalUrl,
        slug: surfaceRoute.slug,
      });
      if (rawState.schema && adapter.renderSsrFallback) {
        ssrFallbackHtml = adapter.renderSsrFallback({
          cellId: surfaceRoute.cellId,
          slug: surfaceRoute.slug,
          schema: rawState.schema,
          projection: rawState.projection,
        });
      }
    }
    const mountedView = await resolveOptionalMountedView(
      surfaceRoute.cellId,
      rawState,
      input.loadCellSurface,
      input.federationConfig,
    );
    const slimMountedView = mountedView
      ? {
          mount: mountedView.mount,
          byMount: Object.fromEntries(
            Object.entries(mountedView.byMount ?? {}).filter(([alias]) => alias !== "primary"),
          ),
          registers: mountedView.registers,
          health: mountedView.health,
          warnings: mountedView.warnings,
        }
      : null;
    const baseSafeState = { ...(rawState as Record<string, unknown>) };
    delete baseSafeState.catalog;
    delete baseSafeState.packs;
    const rawEvents = Array.isArray(baseSafeState.events) ? baseSafeState.events : [];
    if (rawEvents.length > 0 || baseSafeState.eventsTruncated) {
      baseSafeState.eventsTruncated = true;
      baseSafeState.events = [];
    }
    if (baseSafeState.projection && typeof baseSafeState.projection === "object") {
      baseSafeState.projection = {
        ...(baseSafeState.projection as Record<string, unknown>),
        registerHistory: {},
      };
    }
    const safeState = loaded.authenticated
      ? { ...baseSafeState, ...(slimMountedView ? { mountedView: slimMountedView } : {}) }
      : {
          ...baseSafeState,
          tokens: [],
          accessAlerts: undefined,
          ...(slimMountedView ? { mountedView: slimMountedView } : {}),
        };
    initialStateJson = JSON.stringify(safeState);
  } else {
    title = `@${surfaceRoute.cellId}`;
  }

  const enrichedHtml = injectSiteHtmlMeta(baseHtml, {
    title,
    description,
    url: loaded.authorized ? `${publicOrigin}${pathname}` : undefined,
    canonicalUrl,
    visitorMode,
    customDomain: Boolean(customDomainRoute),
    ssrFallbackHtml,
    initialStateJson,
    jsonLd,
  });

  return new Response(enrichedHtml, {
    status: 200,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
  });
}

const CELL_ID_RE = /^[a-z0-9][a-z0-9_-]{0,47}$/;
const SITE_SLUG_RE = /^[a-z0-9][a-z0-9_-]{0,47}$/;

export function normalizeCellId(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const candidate = raw.trim().toLowerCase();
  return CELL_ID_RE.test(candidate) ? candidate : null;
}

export function isProtectedRootCell(
  cellId: string | undefined | null,
  rootCellId: string | undefined | null,
): boolean {
  const target = normalizeCellId(cellId);
  const root = normalizeCellId(rootCellId);
  return Boolean(target && root && target === root);
}

export interface ParsedSurfacePath {
  prefix: string;
  cellId: string;
  slug: string | null;
  special?: "sitemap.xml" | "feed.json";
}

export function parseSurfacePath(
  pathname: string,
  allowedPrefixes: readonly string[],
): ParsedSurfacePath | null {
  for (const rawPrefix of allowedPrefixes) {
    const prefix = rawPrefix.startsWith("/") ? rawPrefix.replace(/\/+$/, "") : `/${rawPrefix.replace(/\/+$/, "")}`;
    if (!prefix || prefix === "/") continue;
    const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const match = new RegExp(`^${escaped}\\/([^/]+)(?:\\/([^/]+))?\\/?$`, "i").exec(pathname);
    if (!match) continue;
    let cellRaw = match[1];
    let slugRaw = match[2] ?? null;
    try {
      cellRaw = decodeURIComponent(cellRaw);
      if (slugRaw !== null) slugRaw = decodeURIComponent(slugRaw);
    } catch {
      return null;
    }
    const cellId = normalizeCellId(cellRaw);
    if (!cellId) return null;
    let slug: string | null = null;
    let special: "sitemap.xml" | "feed.json" | undefined;
    if (slugRaw !== null && slugRaw.trim() !== "") {
      const candidate = slugRaw.trim().toLowerCase();
      if (candidate === "sitemap.xml" || candidate === "feed.json") {
        special = candidate;
      } else {
        if (!SITE_SLUG_RE.test(candidate)) return null;
        slug = candidate;
      }
    }
    return { prefix, cellId, slug, ...(special ? { special } : {}) };
  }
  return null;
}

export function resolveCellIdFromHost(
  hostname: string | undefined | null,
  customDomainsJson?: string | null,
): string | null {
  if (!hostname || !customDomainsJson) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(customDomainsJson);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const host = hostname.trim().toLowerCase().replace(/:\d+$/, "");
  const record = parsed as Record<string, unknown>;
  const target = record[host];
  return typeof target === "string" ? normalizeCellId(target) : null;
}

export function escapeJsonForScript(rawJson: string): string {
  return String(rawJson ?? "")
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

export function renderSiteSitemapXml(
  origin: string,
  routes: ReadonlyArray<{ path: string; updatedAt?: string }>,
): string {
  const cleanOrigin = origin.replace(/\/+$/, "");
  const urls = routes
    .map((r) => {
      const loc = escapeHtmlAttr(`${cleanOrigin}${r.path.startsWith("/") ? r.path : `/${r.path}`}`);
      const lastmod =
        r.updatedAt && /^\d{4}-\d{2}-\d{2}/.test(r.updatedAt)
          ? `<lastmod>${escapeHtmlAttr(r.updatedAt.slice(0, 10))}</lastmod>`
          : "";
      return `  <url><loc>${loc}</loc>${lastmod}</url>`;
    })
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

export function renderSiteJsonFeed(
  origin: string,
  input: {
    title: string;
    description?: string;
    homePath: string;
    feedPath: string;
    items: ReadonlyArray<{
      id: string;
      url: string;
      title: string;
      summary?: string;
      dateModified?: string;
    }>;
  },
): string {
  const cleanOrigin = origin.replace(/\/+$/, "");
  const abs = (p: string) => `${cleanOrigin}${p.startsWith("/") ? p : `/${p}`}`;
  return JSON.stringify(
    {
      version: "https://jsonfeed.org/version/1.1",
      title: input.title,
      home_page_url: abs(input.homePath),
      feed_url: abs(input.feedPath),
      ...(input.description ? { description: input.description } : {}),
      items: input.items.map((item) => ({
        id: item.id,
        url: abs(item.url),
        title: item.title,
        ...(item.summary ? { summary: item.summary } : {}),
        ...(item.dateModified ? { date_modified: item.dateModified } : {}),
      })),
    },
    null,
    2,
  );
}

export function parseSitePath(pathname: string): { cellId: string; slug: string | null } | null {
  const parsed = parseSurfacePath(pathname, ["/s"]);
  if (!parsed || parsed.special) return null;
  return { cellId: parsed.cellId, slug: parsed.slug };
}

export function resolvePublicOrigin(
  url: URL,
  headers?: { get?(name: string): string | null } | Record<string, string | string[] | undefined>,
): { origin: string; hostname: string } {
  const readHeader = (name: string): string => {
    if (!headers) return "";
    if (typeof (headers as { get?: unknown }).get === "function") {
      return String((headers as { get(n: string): string | null }).get(name) ?? "").trim();
    }
    const rec = headers as Record<string, string | string[] | undefined>;
    const raw = rec[name] ?? rec[name.toLowerCase()];
    return Array.isArray(raw) ? String(raw[0] ?? "").trim() : String(raw ?? "").trim();
  };
  const fwdProto = readHeader("x-forwarded-proto").split(",")[0]?.trim().toLowerCase();
  const fwdHost = readHeader("x-forwarded-host").split(",")[0]?.trim();
  const reqHost = fwdHost || readHeader("host").split(",")[0]?.trim() || url.host;
  const proto = fwdProto === "https" || fwdProto === "http" ? `${fwdProto}:` : url.protocol;
  const hostname = reqHost.replace(/:\d+$/, "").toLowerCase();
  return {
    origin: `${proto}//${reqHost}`,
    hostname,
  };
}

export function resolveCustomDomainSurfacePath(
  pathname: string,
  hostname: string | undefined | null,
  customDomainsJson?: string | null,
  defaultPrefix = "/s",
): ParsedSurfacePath | null {
  const mappedCell = resolveCellIdFromHost(hostname, customDomainsJson);
  if (!mappedCell) return null;
  const clean = pathname.replace(/\/+$/, "") || "/";
  if (clean === "/") {
    return { prefix: defaultPrefix, cellId: mappedCell, slug: null };
  }
  const single = /^\/([^/]+)$/.exec(clean);
  if (!single) return null;
  let seg = single[1];
  try {
    seg = decodeURIComponent(seg).trim().toLowerCase();
  } catch {
    return null;
  }
  if (seg === "sitemap.xml" || seg === "feed.json") {
    return { prefix: defaultPrefix, cellId: mappedCell, slug: null, special: seg };
  }
  if (SITE_SLUG_RE.test(seg) && !seg.includes(".")) {
    return { prefix: defaultPrefix, cellId: mappedCell, slug: seg };
  }
  return null;
}

export function buildSiteJsonLd(input: {
  cellId: string;
  title?: string;
  description?: string;
  url?: string;
  canonicalUrl?: string;
  slug?: string | null;
}): Record<string, unknown> {
  const isSubpage = Boolean(input.slug);
  return {
    "@context": "https://schema.org",
    "@type": isSubpage ? "WebPage" : "WebSite",
    name: input.title || `@${input.cellId}`,
    ...(input.description ? { description: input.description } : {}),
    ...(input.canonicalUrl || input.url ? { url: input.canonicalUrl || input.url } : {}),
    identifier: `@${input.cellId}${input.slug ? `/${input.slug}` : ""}`,
  };
}

export function escapeHtmlAttr(raw: string): string {
  return String(raw ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function injectSiteHtmlMeta(
  html: string,
  meta: {
    title?: string;
    description?: string;
    url?: string;
    canonicalUrl?: string;
    visitorMode?: boolean;
    ssrFallbackHtml?: string;
    initialStateJson?: string;
    jsonLd?: Record<string, unknown>;
  },
): string {
  let out = html;
  if (meta.visitorMode) {
    out = out.replace(/<html\b([^>]*)>/i, (full, attrs: string) => {
      if (/\bdata-site-visitor\s*=/i.test(attrs)) return full;
      return `<html${attrs} data-site-visitor="1">`;
    });
  }
  const safeTitle = meta.title ? escapeHtmlAttr(meta.title) : "";
  const safeDesc = meta.description ? escapeHtmlAttr(meta.description) : "";
  const safeUrl = meta.url ? escapeHtmlAttr(meta.url) : "";
  const safeCanonical = meta.canonicalUrl ? escapeHtmlAttr(meta.canonicalUrl) : "";
  if (safeTitle) {
    out = out.replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`);
  }
  const tags: string[] = [];
  if (safeDesc) tags.push(`<meta name="description" content="${safeDesc}">`);
  if (safeTitle) tags.push(`<meta property="og:title" content="${safeTitle}">`);
  if (safeDesc) tags.push(`<meta property="og:description" content="${safeDesc}">`);
  if (safeTitle || safeDesc) tags.push(`<meta property="og:type" content="website">`);
  if (safeUrl) tags.push(`<meta property="og:url" content="${safeUrl}">`);
  if (safeCanonical) tags.push(`<link rel="canonical" href="${safeCanonical}">`);
  if (meta.jsonLd) {
    tags.push(
      `<script type="application/ld+json">${escapeJsonForScript(JSON.stringify(meta.jsonLd))}</script>`,
    );
  }
  if (tags.length > 0) {
    out = out.replace(/<\/head>/i, `    ${tags.join("\n    ")}\n  </head>`);
  }
  if (meta.ssrFallbackHtml) {
    out = out.replace(
      /<div id="view-root" class="view-root">\s*<div class="empty-state">\s*<p>Opening space…<\/p>\s*<\/div>\s*<\/div>/i,
      `<div id="view-root" class="view-root">${meta.ssrFallbackHtml}</div>`,
    );
  }
  if (meta.initialStateJson) {
    const safeScriptJson = escapeJsonForScript(meta.initialStateJson);
    out = out.replace(
      /<\/body>/i,
      `    <script id="sc-initial-state" type="application/json">${safeScriptJson}</script>\n  </body>`,
    );
  }
  return out;
}

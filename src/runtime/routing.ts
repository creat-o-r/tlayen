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

export interface DomainResolver {
  resolve(hostname: string): Promise<string | null> | string | null;
}

/**
 * Parses a static JSON map (`{"example.org":"my-cell"}`) once and exposes it through `DomainResolver`.
 */
export function createJsonDomainResolver(customDomainsJson?: string | null): DomainResolver {
  let parsedMap: Record<string, string> | null = null;
  if (customDomainsJson) {
    try {
      const parsed = JSON.parse(customDomainsJson);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        const next: Record<string, string> = {};
        for (const [rawHost, rawCell] of Object.entries(parsed as Record<string, unknown>)) {
          const cleanHost = rawHost.trim().toLowerCase().replace(/:\d+$/, "");
          const cleanCell = typeof rawCell === "string" ? normalizeCellId(rawCell) : null;
          if (cleanHost && cleanCell) next[cleanHost] = cleanCell;
        }
        parsedMap = next;
      }
    } catch {
      parsedMap = null;
    }
  }
  return {
    resolve(hostname: string): string | null {
      if (!parsedMap) return null;
      const clean = hostname.trim().toLowerCase().replace(/:\d+$/, "");
      return parsedMap[clean] ?? null;
    },
  };
}

/**
 * Chains multiple DomainResolvers (e.g. Env JSON -> KV -> Registry Cell -> DNS TXT).
 * First non-null resolution wins.
 */
export function createCompositeDomainResolver(
  resolvers: readonly DomainResolver[],
): DomainResolver {
  return {
    async resolve(hostname: string): Promise<string | null> {
      for (const resolver of resolvers) {
        const hit = await resolver.resolve(hostname);
        if (hit) return normalizeCellId(hit);
      }
      return null;
    },
  };
}

/**
 * Parses RFC 7239 `Forwarded: for=1.2.3.4;proto=https;host="example.org"` header values.
 */
export function parseRfc7239Forwarded(headerValue: string): { proto?: string; host?: string } {
  const firstHop = String(headerValue ?? "").split(",")[0]?.trim() ?? "";
  if (!firstHop) return {};
  let proto: string | undefined;
  let host: string | undefined;
  for (const part of firstHop.split(";")) {
    const eq = part.indexOf("=");
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim().toLowerCase();
    let val = part.slice(eq + 1).trim();
    if (val.startsWith('"') && val.endsWith('"') && val.length >= 2) {
      val = val.slice(1, -1).replace(/\\"/g, '"');
    }
    if (key === "proto" && !proto) proto = val.toLowerCase();
    if (key === "host" && !host) host = val;
  }
  return { proto, host };
}

const SAFE_HOST_RE = /^[a-z0-9.-]+(?::\d{1,5})?$/i;

function sanitizeHostHeader(raw: string): string {
  const clean = String(raw || "").trim();
  if (!clean || !SAFE_HOST_RE.test(clean) || clean.includes("..")) return "";
  return clean;
}

export function resolvePublicOrigin(
  url: URL,
  headers?: { get?(name: string): string | null } | Record<string, string | string[] | undefined>,
  opts?: { trustProxy?: boolean },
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
  // Fail-closed: only trust proxy headers when explicitly opted in via trustProxy: true
  const trustProxy = opts?.trustProxy === true;
  let fwdProto = "";
  let fwdHost = "";
  if (trustProxy) {
    const rfc = parseRfc7239Forwarded(readHeader("forwarded"));
    fwdProto = rfc.proto || readHeader("x-forwarded-proto").split(",")[0]?.trim().toLowerCase() || "";
    fwdHost = sanitizeHostHeader(rfc.host || readHeader("x-forwarded-host").split(",")[0]?.trim() || "");
  }
  const reqHost = fwdHost || sanitizeHostHeader(readHeader("host").split(",")[0]?.trim() || "") || url.host;
  const proto = fwdProto === "https" || fwdProto === "http" ? `${fwdProto}:` : url.protocol;
  const hostname = reqHost.replace(/:\d+$/, "").toLowerCase();
  return {
    origin: `${proto}//${reqHost}`,
    hostname,
  };
}

export function parseCustomDomainPath(
  pathname: string,
  mappedCellId: string | null | undefined,
  defaultPrefix = "/s",
): ParsedSurfacePath | null {
  const mappedCell = normalizeCellId(mappedCellId);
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

export function resolveCustomDomainSurfacePath(
  pathname: string,
  hostname: string | undefined | null,
  customDomainsJson?: string | null,
  defaultPrefix = "/s",
): ParsedSurfacePath | null {
  const mappedCell = resolveCellIdFromHost(hostname, customDomainsJson);
  return parseCustomDomainPath(pathname, mappedCell, defaultPrefix);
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
    customDomain?: boolean;
    ssrFallbackHtml?: string;
    initialStateJson?: string;
    jsonLd?: Record<string, unknown>;
  },
): string {
  let out = html;
  if (meta.visitorMode || meta.customDomain) {
    out = out.replace(/<html\b([^>]*)>/i, (_full, attrs: string) => {
      let nextAttrs = attrs;
      if (meta.visitorMode && !/\bdata-site-visitor\s*=/i.test(nextAttrs)) {
        nextAttrs += ' data-site-visitor="1"';
      }
      if (meta.customDomain && !/\bdata-custom-domain\s*=/i.test(nextAttrs)) {
        nextAttrs += ' data-custom-domain="1"';
      }
      return `<html${nextAttrs}>`;
    });
  }
  const safeTitle = meta.title ? escapeHtmlAttr(meta.title) : "";
  const safeDesc = meta.description ? escapeHtmlAttr(meta.description) : "";
  const safeUrl = meta.url ? escapeHtmlAttr(meta.url) : "";
  const safeCanonical = meta.canonicalUrl ? escapeHtmlAttr(meta.canonicalUrl) : "";
  if (safeTitle) {
    out = out.replace(/<title>[\s\S]*?<\/title>/i, () => `<title>${safeTitle}</title>`);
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
    const joinedTags = `    ${tags.join("\n    ")}\n  </head>`;
    out = out.replace(/<\/head>/i, () => joinedTags);
  }
  if (meta.ssrFallbackHtml) {
    const fallbackBlock = `<div id="view-root" class="view-root">${meta.ssrFallbackHtml}</div>`;
    out = out.replace(
      /<div id="view-root" class="view-root">\s*<div class="empty-state">\s*<p>Opening space…<\/p>\s*<\/div>\s*<\/div>/i,
      () => fallbackBlock,
    );
  }
  if (meta.initialStateJson) {
    const safeScriptJson = escapeJsonForScript(meta.initialStateJson);
    const scriptTag = `    <script id="sc-initial-state" type="application/json">${safeScriptJson}</script>\n  </body>`;
    out = out.replace(/<\/body>/i, () => scriptTag);
  }
  return out;
}

export function resolveCorsHeaders(
  requestOrigin: string | null | undefined,
  allowedOriginsRaw: string | null | undefined,
  baseHeaders: Record<string, string>,
): Record<string, string> {
  const allowlist = String(allowedOriginsRaw ?? "")
    .split(",")
    .map((entry) => entry.trim().replace(/\/+$/, ""))
    .filter(Boolean);
  if (allowlist.length === 0 || allowlist.includes("*")) {
    return { ...baseHeaders, "Access-Control-Allow-Origin": "*" };
  }
  const normalizedOrigin = String(requestOrigin ?? "").trim().replace(/\/+$/, "");
  const out: Record<string, string> = { ...baseHeaders, Vary: "Origin" };
  delete out["Access-Control-Allow-Origin"];
  if (
    normalizedOrigin &&
    allowlist.some((allowed) => allowed.toLowerCase() === normalizedOrigin.toLowerCase())
  ) {
    out["Access-Control-Allow-Origin"] = normalizedOrigin;
  }
  return out;
}

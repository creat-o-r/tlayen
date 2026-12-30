// Layer 7 Core Browser Module: Custom-Domain & Canonical Surface URL Router
// Handles both shared-origin `/s/:cellId(/:slug)` URLs and custom-domain root-relative `/` + `/:slug` URLs.

export function isCustomDomainMode() {
  return typeof document !== "undefined" && document.documentElement?.dataset?.customDomain === "1";
}

export function formatSurfacePath(cellId, slug = "") {
  const cleanSlug = String(slug || "")
    .trim()
    .toLowerCase()
    .replace(/^\/+|\/+$/g, "");
  if (isCustomDomainMode()) {
    return cleanSlug && cleanSlug !== "home" ? `/${encodeURIComponent(cleanSlug)}` : "/";
  }
  const cleanCell = encodeURIComponent(String(cellId || "demo").trim().toLowerCase());
  return cleanSlug && cleanSlug !== "home"
    ? `/s/${cleanCell}/${encodeURIComponent(cleanSlug)}`
    : `/s/${cleanCell}`;
}

export function formatSurfaceAbsoluteUrl(origin, cellId, slug = "") {
  const cleanOrigin = String(origin || (typeof location !== "undefined" ? location.origin : "")).replace(
    /\/+$/,
    "",
  );
  return `${cleanOrigin}${formatSurfacePath(cellId, slug)}`;
}

export function parseBrowserSurfaceRoute(pathname = "") {
  const clean = String(pathname || "/").replace(/\/+$/, "") || "/";
  if (isCustomDomainMode()) {
    if (clean === "/") return { customDomain: true, cellId: null, slug: null };
    const m = /^\/([a-z0-9][a-z0-9_-]{0,47})$/i.exec(clean);
    if (m) return { customDomain: true, cellId: null, slug: m[1].toLowerCase() };
    return { customDomain: true, cellId: null, slug: null };
  }
  const shared = /^\/s\/([a-z0-9][a-z0-9_-]{0,47})(?:\/([a-z0-9][a-z0-9_-]{0,47}))?$/i.exec(clean);
  if (shared) {
    return {
      customDomain: false,
      cellId: shared[1].toLowerCase(),
      slug: shared[2] ? shared[2].toLowerCase() : null,
    };
  }
  return null;
}

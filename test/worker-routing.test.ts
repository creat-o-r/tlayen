import { describe, expect, it } from "vitest";
import { injectSiteHtmlMeta, isProtectedRootCell, normalizeCellId, parseSitePath } from "../src/runtime/routing";

describe("Worker cellId normalization", () => {
  it("accepts valid lowercase cell ids and rejects invalid ones", () => {
    expect(normalizeCellId("demo")).toBe("demo");
    expect(normalizeCellId("  Team-Alpha_01 ")).toBe("team-alpha_01");
    expect(normalizeCellId("")).toBeNull();
    expect(normalizeCellId("../escape")).toBeNull();
    expect(normalizeCellId("-starts-with-dash")).toBeNull();
    expect(normalizeCellId("a".repeat(49))).toBeNull();
  });

  it("parses /s/:cellId and /s/:cellId/:slug paths safely", () => {
    expect(parseSitePath("/s/my-space")).toEqual({ cellId: "my-space", slug: null });
    expect(parseSitePath("/s/my-space/")).toEqual({ cellId: "my-space", slug: null });
    expect(parseSitePath("/s/My-Space/about-us")).toEqual({ cellId: "my-space", slug: "about-us" });
    expect(parseSitePath("/s/-bad")).toBeNull();
    expect(parseSitePath("/s/my-space/bad slug!")).toBeNull();
    expect(parseSitePath("/api/cells/demo/state")).toBeNull();
  });

  it("injects escaped meta tags and visitor flag into site HTML", () => {
    const base = `<!doctype html><html lang="en"><head><title>Open Space</title></head><body></body></html>`;
    const out = injectSiteHtmlMeta(base, {
      title: `Craft & <Live> "Site"`,
      description: `Zero-silo 'surface' & proof`,
      url: "https://example.com/s/craft",
      visitorMode: true,
    });
    expect(out).toContain('<html lang="en" data-site-visitor="1">');
    expect(out).toContain("<title>Craft &amp; &lt;Live&gt; &quot;Site&quot;</title>");
    expect(out).toContain('<meta property="og:title" content="Craft &amp; &lt;Live&gt; &quot;Site&quot;">');
    expect(out).toContain('<meta property="og:description" content="Zero-silo &#39;surface&#39; &amp; proof">');
    expect(out).toContain('<meta property="og:url" content="https://example.com/s/craft">');

    const lockedOut = injectSiteHtmlMeta(base, { visitorMode: true });
    expect(lockedOut).toContain('data-site-visitor="1"');
    expect(lockedOut).toContain("<title>Open Space</title>");
    expect(lockedOut).not.toContain("og:title");
  });

  it("protects the configured ROOT_CELL_ID from deletion (case-insensitive)", () => {
    expect(isProtectedRootCell("root-space", "root-space")).toBe(true);
    expect(isProtectedRootCell("  Root-Space ", "root-space")).toBe(true);
    expect(isProtectedRootCell("other-space", "root-space")).toBe(false);
    expect(isProtectedRootCell("root-space", "")).toBe(false);
    expect(isProtectedRootCell("root-space", undefined)).toBe(false);
  });
});

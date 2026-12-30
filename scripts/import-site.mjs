#!/usr/bin/env node
/**
 * Stage 6 External Web Importer (`npm run site:import`)
 *
 * Parses an HTML file or live URL into clean, deterministic Sovereign Cell `site` intents
 * (`site.saveSite` + `site.savePage` with structured sections), and optionally dispatches
 * them directly into any live Cloudflare, Node, or Bun Cell.
 *
 * Usage:
 *   node scripts/import-site.mjs --file ./landing.html [--slug home] [--out intents.json]
 *   node scripts/import-site.mjs --source-url https://example.com --target-url http://127.0.0.1:8787 --cell my-site [--token <secret>]
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

function stripHtmlTags(raw) {
  return String(raw || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function extractFirstMatch(html, re) {
  const m = re.exec(html);
  return m ? stripHtmlTags(m[1]) : "";
}

function slugify(raw, fallback = "home") {
  const s = String(raw || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s_-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[-_]+|[-_]+$/g, "")
    .slice(0, 40);
  return s || fallback;
}

/**
 * Pure deterministic HTML -> Sovereign Cell `site` intent extractor.
 */
export function extractSiteIntentsFromHtml(html, opts = {}) {
  const raw = String(html || "");
  const title =
    opts.title ||
    extractFirstMatch(raw, /<title[^>]*>([\s\S]*?)<\/title>/i) ||
    extractFirstMatch(raw, /<h1[^>]*>([\s\S]*?)<\/h1>/i) ||
    "Imported Living Website";
  const description =
    opts.description ||
    extractFirstMatch(
      raw,
      /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["'][^>]*>/i,
    ) ||
    extractFirstMatch(
      raw,
      /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["'][^>]*>/i,
    ) ||
    extractFirstMatch(raw, /<p[^>]*>([\s\S]*?)<\/p>/i).slice(0, 180) ||
    "Imported as a Living Website on Sovereign Cell.";

  const h1 = extractFirstMatch(raw, /<h1[^>]*>([\s\S]*?)<\/h1>/i) || title;
  const paragraphs = [...raw.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)]
    .map((m) => stripHtmlTags(m[1]))
    .filter((p) => p.length >= 16)
    .slice(0, 6);

  const headings = [...raw.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/gi)]
    .map((m) => stripHtmlTags(m[1]))
    .filter(Boolean)
    .slice(0, 6);

  const slug = slugify(opts.slug || "home", "home");
  const pageAlias = `#${slug}`;
  const sections = [
    {
      alias: `#${slug}-hero`,
      sectionKind: "hero",
      sortOrder: 10,
      heading: h1,
      body: paragraphs[0] || description,
    },
    ...headings.map((heading, idx) => ({
      alias: `#${slug}-sec-${idx + 1}`,
      sectionKind: "bento",
      sortOrder: 20 + idx * 10,
      heading,
      body: paragraphs[idx + 1] || description,
    })),
  ];

  return {
    meta: { title, description, slug, sectionCount: sections.length },
    intents: [
      {
        intentId: "kernel.installApp",
        payload: { appId: "site", autoInstallDeps: true },
      },
      {
        intentId: "site.createPage",
        payload: {
          alias: pageAlias,
          slug,
          headline: h1,
          tagline: description.slice(0, 140),
          theme: "editorial",
          navOrder: slug === "home" ? 1 : 10,
          status: "published",
        },
      },
      ...sections.map((sec) => ({
        intentId: "site.createSection",
        payload: {
          ...sec,
          pageRef: "__CREATED_PAGE_ID__",
        },
      })),
    ],
  };
}

export async function importSiteIntoCell({
  html,
  targetUrl,
  cellId,
  token = null,
  slug = "home",
  actor = { id: "u:importer", alias: "@steward", role: "owner" },
}) {
  const extracted = extractSiteIntentsFromHtml(html, { slug });
  const base = String(targetUrl || "").replace(/\/+$/, "");
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;

  const results = [];
  let createdPageId = "";
  for (let i = 0; i < extracted.intents.length; i += 1) {
    const item = extracted.intents[i];
    const payload = { ...item.payload };
    if (payload.pageRef === "__CREATED_PAGE_ID__" && createdPageId) {
      payload.pageRef = createdPageId;
    }
    const res = await fetch(`${base}/api/cells/${encodeURIComponent(cellId)}/intents`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        intentId: item.intentId,
        payload,
        actor,
      }),
    });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = { raw: text };
    }
    if (!res.ok) {
      throw new Error(`Intent ${item.intentId} failed (${res.status}): ${text}`);
    }
    if (item.intentId === "site.createPage") {
      createdPageId =
        json?.event?.id ||
        Object.keys(json?.projection?.entities?.["site.page"] || {}).at(-1) ||
        "";
    }
    results.push({ intentId: item.intentId, status: res.status, seq: json?.event?.seq ?? null });
  }
  return {
    cellId,
    meta: extracted.meta,
    dispatched: results,
  };
}

function parseArgs(argv) {
  const opts = { file: null, sourceUrl: null, targetUrl: null, cell: null, token: null, slug: "home", out: null };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--file" || a === "-f") opts.file = argv[++i];
    else if (a === "--source-url") opts.sourceUrl = argv[++i];
    else if (a === "--target-url") opts.targetUrl = argv[++i];
    else if (a === "--cell" || a === "-c") opts.cell = argv[++i];
    else if (a === "--token" || a === "-t") opts.token = argv[++i];
    else if (a === "--slug") opts.slug = argv[++i];
    else if (a === "--out" || a === "-o") opts.out = argv[++i];
    else if (a === "--help" || a === "-h") opts.help = true;
  }
  return opts;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help || (!opts.file && !opts.sourceUrl)) {
    console.log(
      [
        "Usage:",
        "  node scripts/import-site.mjs --file <page.html> [--slug home] [--out intents.json]",
        "  node scripts/import-site.mjs --file <page.html> --target-url <http://...> --cell <cellId> [--token <secret>]",
      ].join("\n"),
    );
    process.exit(opts.help ? 0 : 1);
  }
  const html = opts.file
    ? fs.readFileSync(path.resolve(opts.file), "utf8")
    : await (await fetch(opts.sourceUrl)).text();

  if (opts.targetUrl && opts.cell) {
    const res = await importSiteIntoCell({
      html,
      targetUrl: opts.targetUrl,
      cellId: opts.cell,
      token: opts.token,
      slug: opts.slug,
    });
    console.log(JSON.stringify(res, null, 2));
    return;
  }
  const extracted = extractSiteIntentsFromHtml(html, { slug: opts.slug });
  if (opts.out) {
    fs.writeFileSync(path.resolve(opts.out), JSON.stringify(extracted, null, 2), "utf8");
  }
  console.log(JSON.stringify(extracted, null, 2));
}

const isDirect = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirect) {
  main().catch((err) => {
    console.error(`[import-site] ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  });
}

/**
 * App: Living Website & View Surfaces (`site`)
 * A thin Layer-5 curation app that works mostly as a Layer-7 View:
 * - Zero duplicated business records: sections project existing Space entities, live `collab.note`
 *   documents, deterministic registers, real app Intents, Cross-Space Envelopes, and `<sc-sandbox-frame>` slots.
 * - Wildcard `site.publishable` trait lets any record in any installed app be featured or hidden on the site.
 * - Strictly honors the Core Boundary Invariant (opaque IDs and `@alias` / `#handle` primitives only).
 */

import { defineAppHandler, type ProjectionContext } from "../kernel/engine";
import { normalizeHandle } from "../kernel/identity";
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

export const SITE_THEMES = ["editorial", "storefront", "obsidian", "organic", "swiss"] as const;
export const SITE_FONTS = ["sans", "serif", "mono"] as const;
export const SITE_WIDTHS = ["standard", "wide", "reading"] as const;
export const SITE_PAGE_STATUSES = ["published", "draft"] as const;
export const SITE_VISIBILITY_MODES = ["default", "featured", "hidden"] as const;

export const SITE_SECTION_KINDS = [
  "hero",
  "entity-view",
  "register-view",
  "note-article",
  "bento",
  "intent-form",
  "app-slot",
  "custom-frame",
] as const;

export const SITE_LAYOUT_STYLES = [
  "cards",
  "storefront",
  "lanes",
  "feed",
  "timeline",
  "table",
  "split",
] as const;

export const SITE_FILTER_MODES = ["all", "featured", "field-match"] as const;

function normalizeSlug(raw: unknown, fallback = "home"): string {
  const cleaned = String(raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/^[@#/]+/, "")
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9_-]/g, "")
    .replace(/^-+|-+$/g, "")
    .slice(0, 36);
  return cleaned || fallback;
}

function normalizeTagHandle(raw: unknown, fallback = "#page"): string {
  return normalizeHandle(raw, "#") || fallback;
}

function resolvePageId(ctx: ProjectionContext, raw: unknown): string {
  const val = String(raw ?? "").trim();
  if (!val) return "";
  const pages = ctx.entities["site.page"] ?? {};
  if (pages[val]) return val;
  const targetHandle = normalizeHandle(val, "#");
  const targetSlug = normalizeSlug(val, "");
  for (const rec of Object.values(pages)) {
    if (targetHandle && normalizeHandle(rec.data.alias, "#") === targetHandle) {
      return rec.id;
    }
    if (targetSlug && String(rec.data.slug ?? "") === targetSlug) {
      return rec.id;
    }
  }
  return val;
}

export const siteApp = defineApp({
  id: "site",
  version: "0.2.0",
  label: "Website & Living Views",
  description:
    "Replaces siloed websites with live multi-page View projections over your Space's real records, notes, deterministic registers, intents, and Cross-Space Envelopes.",
  category: "collab",
  scope: {
    claimedShells: ["site"],
    polymorphicTraits: ["site.publishable"],
    optionalBridges: ["activity","barter","business","chat","collab","devices","family","friends","inventory","social","trade","tribal"],
  },
  dependencies: ["core"],
  uiModuleUrl: "/apps/site-ui.js",
  traits: [
    defineTrait({
      id: "site.publishable",
      label: "Website Visibility",
      description:
        "Composable publishing metadata allowing any record across installed apps to be featured, captioned, or hidden in Website Views.",
      fields: [
        {
          name: "siteVisibility",
          label: "Site Visibility",
          type: "enum",
          options: [...SITE_VISIBILITY_MODES],
          defaultValue: "default",
        },
        {
          name: "siteCaption",
          label: "Public Caption",
          type: "string",
          placeholder: "Optional public highlight or blurb",
        },
      ],
    }),
  ],
  traitExtensions: [
    {
      targetEntityId: "*",
      traitId: "site.publishable",
      excludeEntityIds: ["site.page", "site.section"],
    },
  ],
  entities: [
    defineEntity({
      id: "site.page",
      label: "Website Page",
      pluralLabel: "Website Pages",
      description:
        "Declarative page route, visual theme, and optional back-office Space target for Cross-Space Envelope actions.",
      titleField: "alias",
      traits: ["core.aliased", "core.timestamped", "core.commentable"],
      viewMode: "cards",
      createIntentId: "site.createPage",
      actionIntentIds: ["site.updatePage"],
      archive: {
        archiveIntentId: "site.archivePage",
        restoreIntentId: "site.restorePage",
        refField: "pageId",
      },
      fields: [
        {
          name: "slug",
          label: "Page Slug",
          type: "string",
          required: true,
          placeholder: "home",
        },
        {
          name: "headline",
          label: "Page Title",
          type: "string",
          required: true,
          placeholder: "Open Craft & Commons",
        },
        {
          name: "tagline",
          label: "Subtitle",
          type: "string",
          placeholder: "Live catalog, verified ledgers, and direct protocol actions",
        },
        {
          name: "theme",
          label: "Theme",
          type: "enum",
          required: true,
          options: [...SITE_THEMES],
          defaultValue: "editorial",
        },
        {
          name: "fontStyle",
          label: "Typography",
          type: "enum",
          options: [...SITE_FONTS],
          defaultValue: "serif",
        },
        {
          name: "layoutWidth",
          label: "Page Width",
          type: "enum",
          options: [...SITE_WIDTHS],
          defaultValue: "standard",
        },
        {
          name: "accentColor",
          label: "Accent Color",
          type: "string",
          placeholder: "#0f766e",
        },
        {
          name: "heroBadge",
          label: "Header Pill",
          type: "string",
          placeholder: "Live Sovereign Surface",
        },
        {
          name: "forwardCell",
          label: "Forward Actions to Space",
          type: "string",
          placeholder: "Optional @ops-space for Cross-Space Envelope routing",
        },
        {
          name: "footerText",
          label: "Footer Note",
          type: "string",
          placeholder: "Projected live from verified Space facts",
        },
        {
          name: "navOrder",
          label: "Nav Order",
          type: "integer",
          defaultValue: 1,
        },
        {
          name: "status",
          label: "Status",
          type: "enum",
          required: true,
          options: [...SITE_PAGE_STATUSES],
          defaultValue: "published",
        },
      ],
      listColumns: [
        { field: "alias", label: "Page", format: "text" },
        { field: "slug", label: "Slug", format: "text" },
        { field: "headline", label: "Headline", format: "text" },
        { field: "theme", label: "Theme", format: "badge" },
        { field: "status", label: "Status", format: "badge" },
        { field: "navOrder", label: "Order", format: "number" },
      ],
    }),
    defineEntity({
      id: "site.section",
      label: "Page Section",
      pluralLabel: "Page Sections",
      description:
        "Composable View block projecting live entities, registers, collaborative notes, direct intents, or sandboxed custom frames.",
      titleField: "alias",
      traits: ["core.aliased", "core.timestamped", "core.commentable"],
      viewMode: "cards",
      createIntentId: "site.createSection",
      actionIntentIds: ["site.updateSection"],
      archive: {
        archiveIntentId: "site.archiveSection",
        restoreIntentId: "site.restoreSection",
        refField: "sectionId",
      },
      fields: [
        {
          name: "pageRef",
          label: "Page",
          type: "ref",
          refEntity: "site.page",
          required: true,
        },
        {
          name: "sectionKind",
          label: "Section Kind",
          type: "enum",
          required: true,
          options: [...SITE_SECTION_KINDS],
          defaultValue: "entity-view",
        },
        {
          name: "sortOrder",
          label: "Sort Order",
          type: "integer",
          defaultValue: 10,
        },
        {
          name: "eyebrow",
          label: "Eyebrow",
          type: "string",
          placeholder: "LIVE CATALOG",
        },
        {
          name: "heading",
          label: "Section Heading",
          type: "string",
          required: true,
          placeholder: "Available Now",
        },
        {
          name: "body",
          label: "Copy / Bento Lines",
          type: "text",
          placeholder: "Intro copy, or Title | Summary | Tag lines for bento blocks",
        },
        {
          name: "sourceEntityId",
          label: "Source Entity",
          type: "string",
          placeholder: "auto, inventory.product, trade.listing, tribal.proposal, projects.deployment...",
        },
        {
          name: "sourceRegisterId",
          label: "Source Register",
          type: "string",
          placeholder: "auto, inventory.stockLedger, tribal.commonsPoolLedger...",
        },
        {
          name: "sourceNoteRef",
          label: "Source Note Handle/ID",
          type: "string",
          placeholder: "@welcome-note or auto",
        },
        {
          name: "layoutStyle",
          label: "Layout Style",
          type: "enum",
          options: [...SITE_LAYOUT_STYLES],
          defaultValue: "storefront",
        },
        {
          name: "filterMode",
          label: "Record Filter",
          type: "enum",
          options: [...SITE_FILTER_MODES],
          defaultValue: "all",
        },
        {
          name: "filterField",
          label: "Filter Field",
          type: "string",
          placeholder: "Optional field key (e.g. status)",
        },
        {
          name: "filterValue",
          label: "Filter Value",
          type: "string",
          placeholder: "Optional match value (e.g. open)",
        },
        {
          name: "maxItems",
          label: "Max Items",
          type: "integer",
          defaultValue: 12,
          min: 1,
          max: 100,
        },
        {
          name: "actionIntentId",
          label: "Visitor Action Intent",
          type: "string",
          placeholder: "auto, business.createOrder, trade.createListing, activity.schedule, envelope:order...",
        },
        {
          name: "ctaLabel",
          label: "Action Button Label",
          type: "string",
          placeholder: "Explore / Order / Book",
        },
        {
          name: "ctaTarget",
          label: "Secondary Link / Slug",
          type: "string",
          placeholder: "Page slug or #section-anchor",
        },
        {
          name: "slotName",
          label: "App View Slot",
          type: "string",
          placeholder: "e.g. domain.website, domain.map",
        },
        {
          name: "sandboxUrl",
          label: "Custom Frame URL (HTTPS)",
          type: "string",
          placeholder: "https://example.com/custom-view.html",
        },
      ],
      listColumns: [
        { field: "alias", label: "Section", format: "text" },
        { field: "pageRef", label: "Page", format: "ref" },
        { field: "sectionKind", label: "Kind", format: "badge" },
        { field: "heading", label: "Heading", format: "text" },
        { field: "layoutStyle", label: "Layout", format: "badge" },
        { field: "sortOrder", label: "Order", format: "number" },
      ],
    }),
  ],
  intents: [
    defineIntent({
      id: "site.createPage",
      label: "Create Website Page",
      description: "Add a published or draft page to the Space's Website View.",
      category: "entity",
      targetEntityId: "site.page",
      summaryTemplate: "Created website page {alias} (/{slug})",
      fields: [
        { name: "alias", label: "Page Handle", type: "string", required: true, placeholder: "#home" },
        { name: "slug", label: "URL Slug", type: "string", required: true, placeholder: "home" },
        { name: "headline", label: "Headline", type: "string", required: true, placeholder: "Living Space Surface" },
        { name: "tagline", label: "Subtitle", type: "string" },
        { name: "theme", label: "Theme", type: "enum", required: true, options: [...SITE_THEMES], defaultValue: "editorial" },
        { name: "fontStyle", label: "Typography", type: "enum", options: [...SITE_FONTS], defaultValue: "serif" },
        { name: "layoutWidth", label: "Page Width", type: "enum", options: [...SITE_WIDTHS], defaultValue: "standard" },
        { name: "accentColor", label: "Accent Color", type: "string", placeholder: "#0f766e" },
        { name: "heroBadge", label: "Header Pill", type: "string", placeholder: "Live Sovereign Surface" },
        { name: "forwardCell", label: "Forward Actions to Space", type: "string", placeholder: "Optional @ops-space" },
        { name: "footerText", label: "Footer Note", type: "string" },
        { name: "navOrder", label: "Nav Order", type: "integer", defaultValue: 1 },
        { name: "status", label: "Status", type: "enum", required: true, options: [...SITE_PAGE_STATUSES], defaultValue: "published" },
      ],
    }),
    defineIntent({
      id: "site.updatePage",
      label: "Update Website Page",
      description: "Update a website page's headline, theme, typography, accent, or publishing status.",
      category: "entity",
      feedVisibility: "quiet",
      targetEntityId: "site.page",
      summaryTemplate: "Updated website page {alias}",
      fields: [
        { name: "pageId", label: "Page", type: "ref", refEntity: "site.page", required: true },
        { name: "alias", label: "Page Handle", type: "string", required: true },
        { name: "slug", label: "URL Slug", type: "string", required: true },
        { name: "headline", label: "Headline", type: "string", required: true },
        { name: "tagline", label: "Subtitle", type: "string" },
        { name: "theme", label: "Theme", type: "enum", required: true, options: [...SITE_THEMES] },
        { name: "fontStyle", label: "Typography", type: "enum", options: [...SITE_FONTS] },
        { name: "layoutWidth", label: "Page Width", type: "enum", options: [...SITE_WIDTHS] },
        { name: "accentColor", label: "Accent Color", type: "string" },
        { name: "heroBadge", label: "Header Pill", type: "string" },
        { name: "forwardCell", label: "Forward Actions to Space", type: "string" },
        { name: "footerText", label: "Footer Note", type: "string" },
        { name: "navOrder", label: "Nav Order", type: "integer" },
        { name: "status", label: "Status", type: "enum", required: true, options: [...SITE_PAGE_STATUSES] },
      ],
    }),
    defineIntent({
      id: "site.archivePage",
      label: "Archive Website Page",
      description: "Hide a page from the Website View while preserving its event history.",
      category: "entity",
      targetEntityId: "site.page",
      summaryTemplate: "Archived website page {pageId}",
      fields: [
        { name: "pageId", label: "Page", type: "ref", refEntity: "site.page", required: true },
        { name: "reason", label: "Reason", type: "string" },
      ],
    }),
    defineIntent({
      id: "site.restorePage",
      label: "Restore Website Page",
      description: "Restore a previously archived website page.",
      category: "entity",
      targetEntityId: "site.page",
      summaryTemplate: "Restored website page {pageId}",
      fields: [
        { name: "pageId", label: "Page", type: "ref", refEntity: "site.page", required: true },
      ],
    }),
    defineIntent({
      id: "site.createSection",
      label: "Add Page Section",
      description: "Compose a live view section onto a website page.",
      category: "entity",
      targetEntityId: "site.section",
      summaryTemplate: "Added {sectionKind} section {alias}",
      fields: [
        { name: "alias", label: "Section Handle", type: "string", required: true, placeholder: "#featured-catalog" },
        { name: "pageRef", label: "Page", type: "ref", refEntity: "site.page", required: true },
        { name: "sectionKind", label: "Section Kind", type: "enum", required: true, options: [...SITE_SECTION_KINDS], defaultValue: "entity-view" },
        { name: "sortOrder", label: "Sort Order", type: "integer", defaultValue: 10 },
        { name: "eyebrow", label: "Eyebrow", type: "string" },
        { name: "heading", label: "Section Heading", type: "string", required: true },
        { name: "body", label: "Copy / Bento Lines", type: "text" },
        { name: "sourceEntityId", label: "Source Entity", type: "string", placeholder: "auto" },
        { name: "sourceRegisterId", label: "Source Register", type: "string", placeholder: "auto" },
        { name: "sourceNoteRef", label: "Source Note Handle/ID", type: "string", placeholder: "auto" },
        { name: "layoutStyle", label: "Layout Style", type: "enum", options: [...SITE_LAYOUT_STYLES], defaultValue: "storefront" },
        { name: "filterMode", label: "Record Filter", type: "enum", options: [...SITE_FILTER_MODES], defaultValue: "all" },
        { name: "filterField", label: "Filter Field", type: "string" },
        { name: "filterValue", label: "Filter Value", type: "string" },
        { name: "maxItems", label: "Max Items", type: "integer", defaultValue: 12, min: 1, max: 100 },
        { name: "actionIntentId", label: "Visitor Action Intent", type: "string", placeholder: "auto" },
        { name: "ctaLabel", label: "Action Button Label", type: "string" },
        { name: "ctaTarget", label: "Secondary Link / Slug", type: "string" },
        { name: "slotName", label: "App View Slot", type: "string", placeholder: "e.g. domain.website" },
        { name: "sandboxUrl", label: "Custom Frame URL (HTTPS)", type: "string" },
      ],
    }),
    defineIntent({
      id: "site.updateSection",
      label: "Update Page Section",
      description: "Modify a website section's layout, live source binding, copy, or visitor action intent.",
      category: "entity",
      feedVisibility: "quiet",
      targetEntityId: "site.section",
      summaryTemplate: "Updated section {alias}",
      fields: [
        { name: "sectionId", label: "Section", type: "ref", refEntity: "site.section", required: true },
        { name: "alias", label: "Section Handle", type: "string", required: true },
        { name: "pageRef", label: "Page", type: "ref", refEntity: "site.page", required: true },
        { name: "sectionKind", label: "Section Kind", type: "enum", required: true, options: [...SITE_SECTION_KINDS] },
        { name: "sortOrder", label: "Sort Order", type: "integer" },
        { name: "eyebrow", label: "Eyebrow", type: "string" },
        { name: "heading", label: "Section Heading", type: "string", required: true },
        { name: "body", label: "Copy / Bento Lines", type: "text" },
        { name: "sourceEntityId", label: "Source Entity", type: "string" },
        { name: "sourceRegisterId", label: "Source Register", type: "string" },
        { name: "sourceNoteRef", label: "Source Note Handle/ID", type: "string" },
        { name: "layoutStyle", label: "Layout Style", type: "enum", options: [...SITE_LAYOUT_STYLES] },
        { name: "filterMode", label: "Record Filter", type: "enum", options: [...SITE_FILTER_MODES] },
        { name: "filterField", label: "Filter Field", type: "string" },
        { name: "filterValue", label: "Filter Value", type: "string" },
        { name: "maxItems", label: "Max Items", type: "integer", min: 1, max: 100 },
        { name: "actionIntentId", label: "Visitor Action Intent", type: "string" },
        { name: "ctaLabel", label: "Action Button Label", type: "string" },
        { name: "ctaTarget", label: "Secondary Link / Slug", type: "string" },
        { name: "slotName", label: "App View Slot", type: "string" },
        { name: "sandboxUrl", label: "Custom Frame URL (HTTPS)", type: "string" },
      ],
    }),
    defineIntent({
      id: "site.archiveSection",
      label: "Archive Page Section",
      description: "Remove a section from active rendering without deleting history.",
      category: "entity",
      targetEntityId: "site.section",
      summaryTemplate: "Archived website section {sectionId}",
      fields: [
        { name: "sectionId", label: "Section", type: "ref", refEntity: "site.section", required: true },
      ],
    }),
    defineIntent({
      id: "site.restoreSection",
      label: "Restore Page Section",
      description: "Restore an archived website section.",
      category: "entity",
      targetEntityId: "site.section",
      summaryTemplate: "Restored website section {sectionId}",
      fields: [
        { name: "sectionId", label: "Section", type: "ref", refEntity: "site.section", required: true },
      ],
    }),
    defineIntent({
      id: "site.setVisibility",
      label: "Set Website Visibility",
      description: "Feature, caption, or hide any record carrying site.publishable in Website Views.",
      category: "entity",
      feedVisibility: "quiet",
      targetTraitId: "site.publishable",
      summaryTemplate: "Set {targetEntityId}/{targetRecordId} site visibility to {siteVisibility}",
      fields: [
        { name: "targetEntityId", label: "Entity Type", type: "string", required: true },
        { name: "targetRecordId", label: "Record ID", type: "string", required: true },
        {
          name: "siteVisibility",
          label: "Site Visibility",
          type: "enum",
          required: true,
          options: [...SITE_VISIBILITY_MODES],
          defaultValue: "featured",
        },
        { name: "siteCaption", label: "Public Caption", type: "string" },
      ],
    }),
  ],
  registers: [
    defineRegister({
      id: "site.publicationLedger",
      label: "Website Surface Register",
      description:
        "Deterministic fold per page tracking publish status, active view sections, and live entity/register/note bindings.",
      columns: [
        { key: "pageAlias", label: "Page", format: "text" },
        { key: "slug", label: "Slug", format: "text" },
        { key: "status", label: "Status", format: "badge" },
        { key: "theme", label: "Theme", format: "badge" },
        { key: "sectionCount", label: "Sections", format: "number" },
        { key: "liveBindings", label: "Live Bindings", format: "number" },
        { key: "standing", label: "Standing", format: "badge" },
        { key: "lastUpdated", label: "Last Updated", format: "date" },
      ],
    }),
  ],
});

export function reducePublicationLedger(
  sortedEntries: RegisterEntry[],
  entities: Record<string, Record<string, EntityRecord>>,
): RegisterRow[] {
  const pageDates = new Map<string, string>();
  for (const entry of sortedEntries) {
    const pageId = String(entry.data.pageId ?? entry.groupKey ?? "");
    if (!pageId) continue;
    const prev = pageDates.get(pageId) ?? "";
    if (entry.effectiveDate >= prev) {
      pageDates.set(pageId, entry.effectiveDate);
    }
  }

  const pages = entities["site.page"] ?? {};
  const sections = Object.values(entities["site.section"] ?? {}).filter((s) => s.data?.archived !== true);
  const rows: RegisterRow[] = [];

  for (const [pageId, page] of Object.entries(pages)) {
    if (page.data?.archived === true) continue;
    const pageSections = sections.filter((s) => String(s.data?.pageRef ?? "") === pageId);
    const liveBindings = pageSections.filter((s) => {
      const kind = String(s.data?.sectionKind ?? "");
      return (
        kind === "entity-view" ||
        kind === "register-view" ||
        kind === "note-article" ||
        kind === "intent-form" ||
        kind === "app-slot"
      );
    }).length;
    const status = String(page.data?.status ?? "published");
    const standing =
      status !== "published"
        ? "Draft"
        : pageSections.length === 0
          ? "Auto-Projected"
          : "Live";

    rows.push({
      groupKey: pageId,
      values: {
        pageId,
        pageAlias: String(page.data?.alias ?? pageId),
        slug: `/${String(page.data?.slug ?? "home")}`,
        status,
        theme: String(page.data?.theme ?? "editorial"),
        sectionCount: pageSections.length,
        liveBindings,
        standing,
        lastUpdated: pageDates.get(pageId) ?? page.updatedAt.slice(0, 10),
      },
    });
  }

  return rows.sort((a, b) => String(a.values.slug).localeCompare(String(b.values.slug)));
}

export const siteHandler = defineAppHandler(siteApp, {
  appId: "site",
  applyEvent(event, ctx) {
    const p = event.payload;
    switch (event.intentId) {
      case "site.createPage": {
        const alias = normalizeTagHandle(p.alias, "#home");
        const slug = normalizeSlug(p.slug ?? alias, "home");
        ctx.upsertEntity(
          "site.page",
          event.id,
          {
            alias,
            slug,
            headline: String(p.headline ?? "Living Space Surface").trim(),
            tagline: p.tagline !== undefined ? String(p.tagline ?? "").trim() : "",
            theme: String(p.theme ?? "editorial"),
            fontStyle: String(p.fontStyle ?? "serif"),
            layoutWidth: String(p.layoutWidth ?? "standard"),
            accentColor: p.accentColor !== undefined ? String(p.accentColor ?? "").trim() : "",
            heroBadge: p.heroBadge !== undefined ? String(p.heroBadge ?? "").trim() : "",
            forwardCell: p.forwardCell !== undefined ? String(p.forwardCell ?? "").trim() : "",
            footerText: p.footerText !== undefined ? String(p.footerText ?? "").trim() : "",
            navOrder: Number(p.navOrder ?? 1),
            status: String(p.status ?? "published"),
            archived: false,
          },
          event,
        );
        ctx.emitRegisterEntry("site.publicationLedger", event.id, event, { pageId: event.id });
        break;
      }
      case "site.updatePage": {
        const pageId = resolvePageId(ctx, p.pageId);
        if (!ctx.entities["site.page"]?.[pageId]) break;
        const alias = normalizeTagHandle(p.alias, "#home");
        const slug = normalizeSlug(p.slug ?? alias, "home");
        ctx.upsertEntity(
          "site.page",
          pageId,
          {
            alias,
            slug,
            headline: String(p.headline ?? "Living Space Surface").trim(),
            ...(p.tagline !== undefined ? { tagline: p.tagline === null ? null : String(p.tagline).trim() } : {}),
            theme: String(p.theme ?? "editorial"),
            ...(p.fontStyle !== undefined ? { fontStyle: p.fontStyle } : {}),
            ...(p.layoutWidth !== undefined ? { layoutWidth: p.layoutWidth } : {}),
            ...(p.accentColor !== undefined ? { accentColor: p.accentColor === null ? null : String(p.accentColor).trim() } : {}),
            ...(p.heroBadge !== undefined ? { heroBadge: p.heroBadge === null ? null : String(p.heroBadge).trim() } : {}),
            ...(p.forwardCell !== undefined ? { forwardCell: p.forwardCell === null ? null : String(p.forwardCell).trim() } : {}),
            ...(p.footerText !== undefined ? { footerText: p.footerText === null ? null : String(p.footerText).trim() } : {}),
            ...(p.navOrder !== undefined ? { navOrder: Number(p.navOrder) } : {}),
            status: String(p.status ?? "published"),
          },
          event,
        );
        ctx.emitRegisterEntry("site.publicationLedger", pageId, event, { pageId });
        break;
      }
      case "site.archivePage": {
        const pageId = resolvePageId(ctx, p.pageId);
        if (!ctx.entities["site.page"]?.[pageId]) break;
        ctx.upsertEntity("site.page", pageId, { archived: true }, event);
        ctx.emitRegisterEntry("site.publicationLedger", pageId, event, { pageId });
        break;
      }
      case "site.restorePage": {
        const pageId = resolvePageId(ctx, p.pageId);
        if (!ctx.entities["site.page"]?.[pageId]) break;
        ctx.upsertEntity("site.page", pageId, { archived: false }, event);
        ctx.emitRegisterEntry("site.publicationLedger", pageId, event, { pageId });
        break;
      }
      case "site.createSection": {
        const pageRef = resolvePageId(ctx, p.pageRef);
        const alias = normalizeTagHandle(p.alias, "#section");
        ctx.upsertEntity(
          "site.section",
          event.id,
          {
            alias,
            pageRef,
            sectionKind: String(p.sectionKind ?? "entity-view"),
            sortOrder: Number(p.sortOrder ?? 10),
            eyebrow: p.eyebrow !== undefined ? String(p.eyebrow ?? "").trim() : "",
            heading: String(p.heading ?? "Live Section").trim(),
            body: p.body !== undefined ? String(p.body ?? "") : "",
            sourceEntityId: p.sourceEntityId !== undefined ? String(p.sourceEntityId ?? "auto").trim() : "auto",
            sourceRegisterId: p.sourceRegisterId !== undefined ? String(p.sourceRegisterId ?? "auto").trim() : "auto",
            sourceNoteRef: p.sourceNoteRef !== undefined ? String(p.sourceNoteRef ?? "auto").trim() : "auto",
            layoutStyle: String(p.layoutStyle ?? "storefront"),
            filterMode: String(p.filterMode ?? "all"),
            filterField: p.filterField !== undefined ? String(p.filterField ?? "").trim() : "",
            filterValue: p.filterValue !== undefined ? String(p.filterValue ?? "").trim() : "",
            maxItems: Number(p.maxItems ?? 12),
            actionIntentId: p.actionIntentId !== undefined ? String(p.actionIntentId ?? "auto").trim() : "auto",
            ctaLabel: p.ctaLabel !== undefined ? String(p.ctaLabel ?? "").trim() : "",
            ctaTarget: p.ctaTarget !== undefined ? String(p.ctaTarget ?? "").trim() : "",
            slotName: p.slotName !== undefined ? String(p.slotName ?? "").trim() : "",
            sandboxUrl: p.sandboxUrl !== undefined ? String(p.sandboxUrl ?? "").trim() : "",
            archived: false,
          },
          event,
        );
        if (pageRef) {
          ctx.emitRegisterEntry("site.publicationLedger", pageRef, event, { pageId: pageRef });
        }
        break;
      }
      case "site.updateSection": {
        const sectionId = String(p.sectionId ?? "").trim();
        const existing = ctx.entities["site.section"]?.[sectionId];
        if (!existing) break;
        const prevPageRef = String(existing.data?.pageRef ?? "");
        const pageRef = resolvePageId(ctx, p.pageRef) || prevPageRef;
        ctx.upsertEntity(
          "site.section",
          sectionId,
          {
            alias: normalizeTagHandle(p.alias, String(existing.data?.alias ?? "#section")),
            pageRef,
            sectionKind: String(p.sectionKind ?? existing.data?.sectionKind ?? "entity-view"),
            ...(p.sortOrder !== undefined ? { sortOrder: Number(p.sortOrder) } : {}),
            ...(p.eyebrow !== undefined ? { eyebrow: p.eyebrow === null ? null : String(p.eyebrow).trim() } : {}),
            heading: String(p.heading ?? existing.data?.heading ?? "Live Section").trim(),
            ...(p.body !== undefined ? { body: p.body === null ? null : String(p.body) } : {}),
            ...(p.sourceEntityId !== undefined ? { sourceEntityId: p.sourceEntityId === null ? null : String(p.sourceEntityId).trim() } : {}),
            ...(p.sourceRegisterId !== undefined ? { sourceRegisterId: p.sourceRegisterId === null ? null : String(p.sourceRegisterId).trim() } : {}),
            ...(p.sourceNoteRef !== undefined ? { sourceNoteRef: p.sourceNoteRef === null ? null : String(p.sourceNoteRef).trim() } : {}),
            ...(p.layoutStyle !== undefined ? { layoutStyle: p.layoutStyle } : {}),
            ...(p.filterMode !== undefined ? { filterMode: p.filterMode } : {}),
            ...(p.filterField !== undefined ? { filterField: p.filterField === null ? null : String(p.filterField).trim() } : {}),
            ...(p.filterValue !== undefined ? { filterValue: p.filterValue === null ? null : String(p.filterValue).trim() } : {}),
            ...(p.maxItems !== undefined ? { maxItems: Number(p.maxItems) } : {}),
            ...(p.actionIntentId !== undefined ? { actionIntentId: p.actionIntentId === null ? null : String(p.actionIntentId).trim() } : {}),
            ...(p.ctaLabel !== undefined ? { ctaLabel: p.ctaLabel === null ? null : String(p.ctaLabel).trim() } : {}),
            ...(p.ctaTarget !== undefined ? { ctaTarget: p.ctaTarget === null ? null : String(p.ctaTarget).trim() } : {}),
            ...(p.slotName !== undefined ? { slotName: p.slotName === null ? null : String(p.slotName).trim() } : {}),
            ...(p.sandboxUrl !== undefined ? { sandboxUrl: p.sandboxUrl === null ? null : String(p.sandboxUrl).trim() } : {}),
          },
          event,
        );
        if (prevPageRef && prevPageRef !== pageRef) {
          ctx.emitRegisterEntry("site.publicationLedger", prevPageRef, event, { pageId: prevPageRef });
        }
        if (pageRef) {
          ctx.emitRegisterEntry("site.publicationLedger", pageRef, event, { pageId: pageRef });
        }
        break;
      }
      case "site.archiveSection":
      case "site.restoreSection": {
        const sectionId = String(p.sectionId ?? "").trim();
        const existing = ctx.entities["site.section"]?.[sectionId];
        if (!existing) break;
        ctx.upsertEntity(
          "site.section",
          sectionId,
          { archived: event.intentId === "site.archiveSection" },
          event,
        );
        const pageRef = String(existing.data?.pageRef ?? "");
        if (pageRef) {
          ctx.emitRegisterEntry("site.publicationLedger", pageRef, event, { pageId: pageRef });
        }
        break;
      }
      case "site.setVisibility": {
        const targetEntityId = String(p.targetEntityId ?? "").trim();
        const targetRecordId = String(p.targetRecordId ?? "").trim();
        if (!targetEntityId || !targetRecordId) break;
        if (targetEntityId === "site.page" || targetEntityId === "site.section") break;
        const target = ctx.entities[targetEntityId]?.[targetRecordId];
        if (!target) break;
        const patch: Record<string, unknown> = {
          siteVisibility: String(p.siteVisibility ?? "default"),
        };
        if (p.siteCaption !== undefined) {
          patch.siteCaption = p.siteCaption === null ? null : String(p.siteCaption).trim();
        }
        ctx.upsertEntity(targetEntityId, targetRecordId, patch, event);
        break;
      }
    }
  },
  reduceRegister(registerId, sortedEntries, entities) {
    if (registerId === "site.publicationLedger") {
      return reducePublicationLedger(sortedEntries, entities);
    }
    return [];
  },
});

export const SITE_SEED_INTENTS: SeedIntentSpec[] = [
  {
    intentId: "site.createPage",
    effectiveDate: "2026-03-01",
    payload: {
      __eventId: "site-page-home",
      alias: "#home",
      slug: "home",
      headline: "Open Operations & Direct Exchange",
      tagline:
        "A live Website View projected directly from verified Space records, collaborative notes, deterministic ledgers, and protocol intents — zero separate CMS or login silo.",
      theme: "editorial",
      fontStyle: "serif",
      layoutWidth: "standard",
      accentColor: "#0f766e",
      heroBadge: "Living Sovereign Surface",
      footerText: "Every figure, listing, and note on this page is projected live from hash-chained Space facts.",
      navOrder: 1,
      status: "published",
    },
  },
  {
    intentId: "site.createSection",
    effectiveDate: "2026-03-01",
    payload: {
      __eventId: "site-sec-hero",
      alias: "#hero-welcome",
      pageRef: "site-page-home",
      sectionKind: "hero",
      sortOrder: 10,
      eyebrow: "NO SILOED CMS · LIVE PROTOCOL VIEW",
      heading: "One shared operational truth — inside the workspace and out on the web.",
      body: "Browse live stock, listings, proposals, and collaborative notes in real time, then transact directly with your own @handle or as a guest.",
      ctaLabel: "Explore Live Offerings",
      ctaTarget: "#sec-site-sec-catalog",
    },
  },
  {
    intentId: "site.createSection",
    effectiveDate: "2026-03-01",
    payload: {
      __eventId: "site-sec-catalog",
      alias: "#live-offerings",
      pageRef: "site-page-home",
      sectionKind: "entity-view",
      sortOrder: 20,
      eyebrow: "LIVE SPACE PROJECTION",
      heading: "Current Offerings & Active Records",
      body: "Automatically binds to your installed catalog, trade listings, proposals, projects, or activities.",
      sourceEntityId: "auto",
      layoutStyle: "storefront",
      filterMode: "all",
      maxItems: 9,
      actionIntentId: "auto",
      ctaLabel: "Act Now",
    },
  },
  {
    intentId: "site.createSection",
    effectiveDate: "2026-03-01",
    payload: {
      __eventId: "site-sec-note",
      alias: "#live-story",
      pageRef: "site-page-home",
      sectionKind: "note-article",
      sortOrder: 30,
      eyebrow: "KEYSTROKE-LIVE EDITORIAL",
      heading: "Field Notes & Open Dispatch",
      body: "Linked directly to your primary collaborative note — edits stream live without republishing.",
      sourceNoteRef: "auto",
    },
  },
  {
    intentId: "site.createSection",
    effectiveDate: "2026-03-01",
    payload: {
      __eventId: "site-sec-ledger",
      alias: "#verified-ledgers",
      pageRef: "site-page-home",
      sectionKind: "register-view",
      sortOrder: 40,
      eyebrow: "DETERMINISTIC PROOF",
      heading: "Live Operational Ledgers",
      body: "Real-time totals folded chronologically from the Space's SHA-256 event chain.",
      sourceRegisterId: "auto",
    },
  },
  {
    intentId: "site.createSection",
    effectiveDate: "2026-03-01",
    payload: {
      __eventId: "site-sec-action",
      alias: "#direct-intent",
      pageRef: "site-page-home",
      sectionKind: "intent-form",
      sortOrder: 50,
      eyebrow: "ZERO DEAD WEB FORMS",
      heading: "Transact or Connect Directly",
      body: "Submits a schema-validated Intent or signed Cross-Space Envelope straight into the operational log — with an optional receipt sent back to your own Space.",
      actionIntentId: "auto",
      ctaLabel: "Submit Verified Action",
    },
  },
];

function escapeSsrText(raw: unknown): string {
  return String(raw ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function getPublishedSitePages(projection: {
  entities?: Record<string, Record<string, EntityRecord>>;
}): EntityRecord[] {
  return Object.values(projection.entities?.["site.page"] ?? {})
    .filter((p) => p?.data?.archived !== true && p?.data?.status !== "draft")
    .sort((a, b) => Number(a?.data?.navOrder ?? 99) - Number(b?.data?.navOrder ?? 99));
}

export const siteSurfaceAdapter = {
  routePrefix: "/s",
  shellId: "site",
  resolveMeta({
    cellId,
    slug,
    projection,
  }: {
    cellId: string;
    slug: string | null;
    projection: {
      uiConfig?: { brandLabel?: string };
      entities?: Record<string, Record<string, EntityRecord>>;
    };
  }) {
    const pages = getPublishedSitePages(projection);
    const matched = slug
      ? pages.find((p) => String(p?.data?.slug ?? "").toLowerCase() === slug) ?? pages[0]
      : pages[0];
    const brandLabel = String(projection.uiConfig?.brandLabel ?? "").trim();
    const pageHeadline = String(matched?.data?.headline ?? "").trim();
    const pageTagline = String(matched?.data?.tagline ?? "").trim();
    const pageSlug = String(matched?.data?.slug ?? "").trim().toLowerCase();
    return {
      title: pageHeadline || brandLabel || `@${cellId}`,
      description: pageTagline || (brandLabel ? `${brandLabel} — live surface` : undefined),
      canonicalPath: pageSlug ? `/s/${cellId}/${pageSlug}` : `/s/${cellId}`,
      visitorMode: true,
    };
  },
  renderSsrFallback({
    cellId,
    slug,
    projection,
  }: {
    cellId: string;
    slug: string | null;
    projection: {
      uiConfig?: { brandLabel?: string };
      entities?: Record<string, Record<string, EntityRecord>>;
    };
  }) {
    const pages = getPublishedSitePages(projection);
    const matched = slug
      ? pages.find((p) => String(p?.data?.slug ?? "").toLowerCase() === slug) ?? pages[0]
      : pages[0];
    const brandLabel = String(projection.uiConfig?.brandLabel ?? "").trim() || `@${cellId}`;
    const heading = String(matched?.data?.headline ?? "").trim() || brandLabel;
    const tagline = String(matched?.data?.tagline ?? "").trim();
    const navLinks = pages
      .map((p) => {
        const pSlug = String(p.data?.slug ?? "home").trim().toLowerCase();
        const label = String(p.data?.headline ?? p.data?.alias ?? pSlug);
        const current = matched?.id === p.id ? ' aria-current="page"' : "";
        return `<a href="/s/${escapeSsrText(cellId)}/${escapeSsrText(pSlug)}"${current}>${escapeSsrText(label)}</a>`;
      })
      .join(" ");
    const sections = matched
      ? Object.values(projection.entities?.["site.section"] ?? {})
          .filter((s) => s.data?.archived !== true && String(s.data?.pageRef ?? "") === matched.id)
          .sort((a, b) => Number(a.data?.sortOrder ?? 10) - Number(b.data?.sortOrder ?? 10))
      : [];
    const secHtml = sections
      .map((s) => {
        const secHeading = String(s.data?.heading ?? "").trim();
        const secBody = String(s.data?.body ?? "").trim();
        return `<section>${secHeading ? `<h2>${escapeSsrText(secHeading)}</h2>` : ""}${secBody ? `<p>${escapeSsrText(secBody.slice(0, 500))}</p>` : ""}</section>`;
      })
      .join("");
    return `<div class="sc-ssr-shell"><header><strong>${escapeSsrText(brandLabel)}</strong>${navLinks ? `<nav aria-label="Website pages">${navLinks}</nav>` : ""}</header><main><h1>${escapeSsrText(heading)}</h1>${tagline ? `<p>${escapeSsrText(tagline)}</p>` : ""}${secHtml}</main></div>`;
  },
  listPublishedRoutes({
    cellId,
    projection,
  }: {
    cellId: string;
    projection: {
      entities?: Record<string, Record<string, EntityRecord>>;
    };
  }) {
    const pages = getPublishedSitePages(projection);
    if (pages.length === 0) {
      return [{ slug: "", path: `/s/${cellId}` }];
    }
    return pages.map((p) => {
      const pSlug = String(p.data?.slug ?? "home").trim().toLowerCase();
      return {
        slug: pSlug,
        path: `/s/${cellId}/${pSlug}`,
        title: String(p.data?.headline ?? p.data?.alias ?? pSlug),
        updatedAt: p.updatedAt,
      };
    });
  },
  listFeedItems({
    cellId,
    projection,
  }: {
    cellId: string;
    projection: {
      entities?: Record<string, Record<string, EntityRecord>>;
    };
  }) {
    return getPublishedSitePages(projection).map((p) => {
      const pSlug = String(p.data?.slug ?? "home").trim().toLowerCase();
      return {
        id: p.id,
        url: `/s/${cellId}/${pSlug}`,
        title: String(p.data?.headline ?? p.data?.alias ?? pSlug),
        summary: String(p.data?.tagline ?? "").trim() || undefined,
        dateModified: p.updatedAt,
      };
    });
  },
};

export const sitePackage = defineAppPackage({
  def: siteApp,
  handler: siteHandler,
  seedIntents: SITE_SEED_INTENTS,
  surfaceAdapter: siteSurfaceAdapter,
});

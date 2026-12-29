/**
 * Unified App Package Registry & Opt-In Install/Seed Helpers
 * Every workspace starts with ZERO apps installed — everything is installed via kernel events.
 */

import { CellEngine } from "../kernel/engine";
import { normalizeHandle, type Principal } from "../kernel/identity";
import { AppRegistry, type SeedIntentSpec } from "../kernel/registry";
import type { FactLogStore } from "../kernel/storage";
import { activityPackage } from "./activity";
import { barterPackage } from "./barter";
import { businessPackage } from "./business";
import { chatPackage } from "./chat";
import { collabPackage } from "./collab";
import { coreContactsPackage } from "./core-contacts";
import { devicesPackage } from "./devices";
import { familyPackage } from "./family";
import { KIWI_PERMACULTURE_TOUR_SEED_INTENTS } from "./fixtures/kiwi-permaculture-tour-seed";
import { friendsPackage } from "./friends";
import { insightsPackage } from "./insights";
import { inventoryPackage } from "./inventory";
import { invoicingPackage } from "./invoicing";
import { mailPackage } from "./mail";
import { projectsPackage } from "./projects";
import { sitePackage } from "./site";
import { socialPackage } from "./social";
import { tourPackage } from "./tour";
import { tradePackage } from "./trade";
import { tribalPackage } from "./tribal";

export const APP_REGISTRY = new AppRegistry();
APP_REGISTRY.register(coreContactsPackage);
APP_REGISTRY.register(activityPackage);
APP_REGISTRY.register(chatPackage);
APP_REGISTRY.register(inventoryPackage);
APP_REGISTRY.register(invoicingPackage);
APP_REGISTRY.register(collabPackage);
APP_REGISTRY.register(familyPackage);
APP_REGISTRY.register(friendsPackage);
APP_REGISTRY.register(tribalPackage);
APP_REGISTRY.register(tradePackage);
APP_REGISTRY.register(businessPackage);
APP_REGISTRY.register(socialPackage);
APP_REGISTRY.register(barterPackage);
APP_REGISTRY.register(projectsPackage);
APP_REGISTRY.register(devicesPackage);
APP_REGISTRY.register(sitePackage);
APP_REGISTRY.register(tourPackage);
APP_REGISTRY.register(mailPackage);
APP_REGISTRY.register(insightsPackage);

export interface AppPackDef {
  id: string;
  label: string;
  description: string;
  category:
    | "core"
    | "social"
    | "family"
    | "friends"
    | "tribal"
    | "trade"
    | "business"
    | "projects"
    | "devices"
    | "insights"
    | "site"
    | "tour"
    | "alternative";
  appIds: string[];
  seedAppIds?: string[];
  alternative?: boolean;
}

export const DEMO_SUITE_APP_IDS: string[] = ["core", "activity", "chat", "inventory", "invoicing", "collab"];
export const FAMILY_SUITE_APP_IDS: string[] = ["core", "activity", "chat", "family", "social", "barter"];

export const APP_PACKS: AppPackDef[] = [
  {
    id: "social",
    label: "Social Feed Pack",
    description: "Social-first feed, circle stories, gatherings, household profiles, chat, and local barter.",
    category: "social",
    appIds: ["core", "activity", "chat", "family", "social", "barter"],
  },
  {
    id: "family",
    label: "Family Core Pack",
    description: "Households, kinship roles, care hours, social feed, and counterparty-agnostic trade.",
    category: "family",
    appIds: ["core", "activity", "chat", "family", "social", "trade"],
  },
  {
    id: "friends",
    label: "Friends Core Pack",
    description: "Friends & acquaintances projects, live chats & DMs, one-click invites, gear loans, and shared tabs.",
    category: "friends",
    appIds: ["core", "activity", "chat", "friends", "collab"],
  },
  {
    id: "tribal",
    label: "Tribal Core Pack",
    description: "Clans, shared commons pools, quorum governance proposals, trade, and notes.",
    category: "tribal",
    appIds: ["core", "activity", "chat", "tribal", "trade", "collab"],
  },
  {
    id: "trade",
    label: "Trade Core Pack",
    description: "Counterparty-agnostic listings, swaps, disputes, clearing ledger, and stock tracking.",
    category: "trade",
    appIds: ["core", "activity", "chat", "trade", "inventory"],
  },
  {
    id: "business",
    label: "Business Core Pack",
    description: "Operating units, orders, expenses, cashflow, inventory, invoicing, and notes.",
    category: "business",
    appIds: ["core", "activity", "chat", "business", "inventory", "invoicing", "collab"],
  },
  {
    id: "projects",
    label: "Projects & Deployments Pack",
    description:
      "Projects, service deployment log, 5-phase feature roadmap, linked release notes, and docs.",
    category: "projects",
    appIds: ["core", "activity", "chat", "projects", "collab"],
    seedAppIds: ["projects"],
  },
  {
    id: "devices",
    label: "Device & Key Security Pack",
    description:
      "Multi-device @handle key authorization, pairing approvals, live device session management, and Directory & Handles.",
    category: "devices",
    appIds: ["core", "devices", "activity", "chat"],
    seedAppIds: ["devices"],
  },
  {
    id: "site",
    label: "Living Website & Storefront Pack",
    description:
      "Replaces siloed websites with live multi-page Website Views over catalog items, trade listings, collaborative notes, ledgers, and direct protocol intents.",
    category: "site",
    appIds: ["core", "site", "trade", "inventory", "collab", "activity", "chat"],
  },
  {
    id: "tour",
    label: "Kiwi Permaculture Tour 2027",
    description:
      "Full 2027 Aotearoa permaculture tour: 8 regional rollout legs, stops, multi-mode sessions, off-grid stays, interactive map, roadtrip, community chat, host portal & chromeless /s/ webpage.",
    category: "tour",
    appIds: ["core", "tour", "chat", "site", "collab"],
  },
  {
    id: "insights",
    label: "Heatmaps, Replays & UX Voice Pack",
    description:
      "Opt-in sanitized DOM session replays, thermal click/move/scroll heatmaps, think-aloud UX Feedback voice recording, and UX findings ledger.",
    category: "insights",
    appIds: ["core", "insights", "activity", "chat"],
    seedAppIds: ["insights"],
  },
  {
    id: "family-barter",
    label: "Family Barter Pack",
    description: "Alternative pack using the classic household-scoped Family Barter app.",
    category: "alternative",
    appIds: FAMILY_SUITE_APP_IDS,
    alternative: true,
  },
  {
    id: "demo",
    label: "Classic Business Demo Pack",
    description: "Alternative pack with Items & Stock, Invoices & Payments, and Shared Notes.",
    category: "alternative",
    appIds: DEMO_SUITE_APP_IDS,
    alternative: true,
  },
];

export function getAppPack(packId: string): AppPackDef | undefined {
  return APP_PACKS.find((p) => p.id === packId);
}

const PACK_CUSTOM_SEEDS: Record<string, SeedIntentSpec[]> = {
  tour: KIWI_PERMACULTURE_TOUR_SEED_INTENTS,
};

async function runSeedSpecs(engine: CellEngine, specs: SeedIntentSpec[], actor: Principal): Promise<number> {
  const seenEventIds = new Set<string>();
  const seenContactHandles = new Set<string>();
  let count = 0;
  for (const spec of specs) {
    if (!engine.schema.intents[spec.intentId]) continue;
    const explicitId = typeof spec.payload.__eventId === "string" ? spec.payload.__eventId : "";
    if (explicitId && seenEventIds.has(explicitId)) continue;
    if (spec.intentId === "core.createContact") {
      const canon = normalizeHandle(spec.payload.alias);
      if (canon && seenContactHandles.has(canon)) continue;
      if (canon) seenContactHandles.add(canon);
    }
    if (explicitId) seenEventIds.add(explicitId);
    await engine.dispatchIntent({
      intentId: spec.intentId,
      effectiveDate: spec.effectiveDate,
      payload: spec.payload,
      actor,
    });
    count += 1;
  }
  return count;
}

/**
 * Installs a curated or alternative pack by ID and optionally seeds sample data.
 */
export async function installAppPack(
  engine: CellEngine,
  packId: string,
  actor: Principal,
  includeSampleData = true,
): Promise<{ pack: AppPackDef; installed: string[]; seeded: number }> {
  const pack = getAppPack(packId);
  if (!pack) {
    throw new Error(`Unknown pack "${packId}".`);
  }
  const installed = await installApps(engine, pack.appIds, actor);
  let seeded = 0;
  if (includeSampleData) {
    const customSpecs = PACK_CUSTOM_SEEDS[packId];
    if (customSpecs) {
      const hasDomainEvents = engine.store.getAllEvents().some((e) => e.appId !== "kernel");
      if (!hasDomainEvents) {
        seeded = await runSeedSpecs(engine, customSpecs, actor);
      }
    } else {
      seeded = await seedInstalledApps(engine, actor, pack.seedAppIds);
    }
  }
  return { pack, installed, seeded };
}

export function createCellEngine(cellId: string, store: FactLogStore): CellEngine {
  return new CellEngine(cellId, store, APP_REGISTRY);
}

/**
 * Installs any apps from appIds that are not already installed (respecting dependencies).
 * Returns the list of app IDs newly installed by this call.
 */
export async function installApps(
  engine: CellEngine,
  appIds: string[],
  actor: Principal,
): Promise<string[]> {
  const newlyInstalled: string[] = [];
  for (const appId of appIds) {
    const installed = new Set(engine.getInstalledAppIds());
    if (installed.has(appId)) continue;
    const res = await engine.dispatchIntent({
      intentId: "kernel.installApp",
      payload: { appId, autoInstallDeps: true },
      actor,
    });
    for (const ev of res.events) {
      if (ev.intentId === "kernel.installApp") {
        newlyInstalled.push(String(ev.payload.appId));
      }
    }
  }
  return newlyInstalled;
}

/**
 * Dispatches sample seed intents for currently installed apps ONLY if no non-kernel events exist yet.
 */
export async function seedInstalledApps(
  engine: CellEngine,
  actor: Principal,
  onlyAppIds?: string[],
): Promise<number> {
  const hasDomainEvents = engine.store.getAllEvents().some((e) => e.appId !== "kernel");
  if (hasDomainEvents) return 0;

  const allowedSet = Array.isArray(onlyAppIds) && onlyAppIds.length > 0 ? new Set(onlyAppIds) : null;
  const installedIds = engine.getInstalledAppIds().filter((id) => !allowedSet || allowedSet.has(id));
  const seenEventIds = new Set<string>();
  const seenContactHandles = new Set<string>();
  let count = 0;
  for (const appId of installedIds) {
    const pkg = engine.registry.get(appId);
    for (const spec of pkg?.seedIntents ?? []) {
      if (!engine.schema.intents[spec.intentId]) continue;
      const explicitId = typeof spec.payload.__eventId === "string" ? spec.payload.__eventId : "";
      if (explicitId && seenEventIds.has(explicitId)) continue;
      if (spec.intentId === "core.createContact") {
        const canon = normalizeHandle(spec.payload.alias);
        if (canon && seenContactHandles.has(canon)) continue;
        if (canon) seenContactHandles.add(canon);
      }
      if (explicitId) seenEventIds.add(explicitId);
      await engine.dispatchIntent({
        intentId: spec.intentId,
        effectiveDate: spec.effectiveDate,
        payload: spec.payload,
        actor,
      });
      count += 1;
    }
  }
  return count;
}

/**
 * Installs the demo suite apps and optionally seeds their sample data.
 */
export async function installDemoSuite(
  engine: CellEngine,
  actor: Principal,
  includeSampleData = true,
): Promise<{ installed: string[]; seeded: number }> {
  const installed = await installApps(engine, DEMO_SUITE_APP_IDS, actor);
  const seeded = includeSampleData ? await seedInstalledApps(engine, actor) : 0;
  return { installed, seeded };
}

/**
 * Installs the Family + Social + Barter suite and optionally seeds their sample data.
 */
export async function installFamilySuite(
  engine: CellEngine,
  actor: Principal,
  includeSampleData = true,
): Promise<{ installed: string[]; seeded: number }> {
  const installed = await installApps(engine, FAMILY_SUITE_APP_IDS, actor);
  const seeded = includeSampleData ? await seedInstalledApps(engine, actor) : 0;
  return { installed, seeded };
}

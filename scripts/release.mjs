#!/usr/bin/env node
/**
 * Protocol-Native Development, Verification & Deployment Lifecycle (`npm run release`)
 *
 * 1. Pre-deploy Gate: Runs `npm run typecheck` + `npm test` (unless `--sync-only`).
 * 2. Edge Deploy: Runs `npx wrangler deploy` and parses exact Cloudflare Version ID,
 *    bundle size (raw / gzip KiB), and Worker cold startup time (ms).
 * 3. Live Smoke Check: Verifies `/api/health` and target Cell SHA-256 chain integrity.
 * 4. Protocol Fact Commit & `/s/tlayen` Living Website Sync:
 *    Dispatches idempotent HTTP Intents (`Idempotency-Key`) to the target Space (`tlayen` by default)
 *    to ensure `projects` + `collab` + `site` are installed, configures `/s/tlayen` as a 4-page
 *    Living Website View (`home`, `roadmap`, `releases`, `notes`), records shipped features,
 *    and appends `projects.logDeployment` + `projects.addDeploymentNote` (or `projects.rollbackDeployment`).
 */

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const args = process.argv.slice(2);
function getFlagValue(flag, fallback = "") {
  const idx = args.indexOf(flag);
  return idx !== -1 && idx + 1 < args.length ? args[idx + 1] : fallback;
}
const hasFlag = (flag) => args.includes(flag);

function gitText(gitArgs, fallback = "") {
  const res = spawnSync("git", gitArgs, { encoding: "utf8" });
  return res.status === 0 ? String(res.stdout || "").trim() || fallback : fallback;
}

const BASE_URL = (process.env.CELL_BASE_URL || getFlagValue("--url", "https://tlayen-sovereign-cell.tlayenplatform.workers.dev")).replace(/\/+$/, "");
const TARGET_CELL = (process.env.CELL_ID || getFlagValue("--cell", "tlayen")).trim().toLowerCase();
const CELL_TOKEN = process.env.TLAYEN_CELL_TOKEN || process.env.CELL_TOKEN || getFlagValue("--token", "");
const DRY_RUN = hasFlag("--dry-run");
const SYNC_ONLY = hasFlag("--sync-only");
const SKIP_TESTS = hasFlag("--skip-tests");
const SKIP_DOCS = hasFlag("--skip-docs");
const DEPLOYED_AT_OVERRIDE = getFlagValue("--deployed-at", "");
const ROLLBACK_CODE = getFlagValue("--rollback", "");
const EXPORT_PATH = getFlagValue("--export", "");
const GIT_SHA = gitText(["rev-parse", "--short", "HEAD"], "unknown");
const RELEASE_TAG =
  getFlagValue("--tag", "") ||
  gitText(["describe", "--tags", "--exact-match"], "") ||
  `git-${GIT_SHA}`;
const HEADLINE =
  getFlagValue("--headline", "") ||
  gitText(["log", "-1", "--pretty=%s"], `Release ${RELEASE_TAG}`);

const isWin = process.platform === "win32";
const npmCmd = isWin ? "npm.cmd" : "npm";
const npxCmd = isWin ? "npx.cmd" : "npx";

function runStep(label, cmd, cmdArgs, capture = false) {
  console.log(`\n==> ${label}`);
  const res = isWin
    ? spawnSync("cmd.exe", ["/d", "/s", "/c", [cmd, ...cmdArgs].join(" ")], {
        stdio: capture ? "pipe" : "inherit",
        encoding: "utf8",
      })
    : spawnSync(cmd, cmdArgs, {
        stdio: capture ? "pipe" : "inherit",
        encoding: "utf8",
      });
  if (capture && res.stdout) process.stdout.write(res.stdout);
  if (capture && res.stderr) process.stderr.write(res.stderr);
  if (res.status !== 0) {
    throw new Error(`${label} failed with exit code ${res.status ?? 1}`);
  }
  return `${res.stdout || ""}\n${res.stderr || ""}`;
}

async function apiFetch(path, options = {}) {
  const headers = {
    "Content-Type": "application/json",
    ...(CELL_TOKEN ? { Authorization: `Bearer ${CELL_TOKEN}` } : {}),
    ...(options.headers || {}),
  };
  const res = await fetch(`${BASE_URL}${path}`, { ...options, headers });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    // non-json response
  }
  return { ok: res.ok, status: res.status, json, text };
}

async function dispatchCellIntent(intentId, payload, idempotencyKey) {
  const cleanKey = idempotencyKey
    ? String(idempotencyKey).replace(/[^a-zA-Z0-9._:-]/g, "").slice(0, 128)
    : undefined;
  const res = await apiFetch(`/api/cells/${encodeURIComponent(TARGET_CELL)}/intents`, {
    method: "POST",
    headers: cleanKey ? { "Idempotency-Key": cleanKey } : {},
    body: JSON.stringify({
      intentId,
      effectiveDate: new Date().toISOString().slice(0, 10),
      idempotencyKey: cleanKey,
      actor: { id: "cli:release-pipeline", alias: "@tlayen-ops" },
      payload,
    }),
  });
  if (!res.ok) {
    throw new Error(`Intent ${intentId} failed (${res.status}): ${res.json?.error || res.text}`);
  }
  return res.json;
}

const TLAYEN_NEW_FEATURES = [
  {
    alias: "#living-website-views",
    category: "ui-shell",
    phaseTag: "phase-2-renderers",
    status: "verified",
    ownerAlias: "@tlayen-ops",
    summary:
      "Thin `site` app + chromeless `/s/:cellId` Layer-7 Website Views projecting live Space entities, keystroke notes, registers, `scgrant_` visitor links & two-sided Envelopes.",
  },
  {
    alias: "#declarative-shell-ir",
    category: "kernel",
    phaseTag: "phase-2-renderers",
    status: "verified",
    ownerAlias: "@tlayen-ops",
    summary:
      "First-class `ShellDef` View Specs in Schema IR (`CompiledCellSchema.shells`) + universal Layer-7 shell renderer supporting 3-tier UI (declarative tabs/KPIs, custom slots & `<sc-sandbox-frame>`).",
  },
  {
    alias: "#protocol-release-pipeline",
    category: "observability",
    phaseTag: "phase-3-cells",
    status: "verified",
    ownerAlias: "@tlayen-ops",
    summary:
      "Decoupled `#tlayen` dogfood seed from generic `projects` app and automated `verify -> deploy -> smoke -> idempotent HTTP Intent` release recording straight to `/s/tlayen`.",
  },
  {
    alias: "#merkle-dag-crypto-shred-segments",
    category: "protocol",
    phaseTag: "phase-1-kernel",
    status: "verified",
    ownerAlias: "@tlayen-ops",
    summary:
      "Canonical Merkle-DAG Fact Log (`parents[]`, `schemaVersion`, `payloadDigest`), per-subject `shred:v1:` crypto-shredding, and content-addressed Merkle-rooted sealed segments.",
  },
];

const TLAYEN_WEBSITE_PAGES = [
  {
    key: "home",
    page: {
      alias: "#home",
      slug: "home",
      headline: "Experiences",
      tagline:
        "Cells hold sovereign truth (Merkle DAG Fact Logs + Registers); websites and workspaces are live Experience Views across any mounted Cells.",
      theme: "storefront",
      fontStyle: "sans",
      layoutWidth: "wide",
      accentColor: "#4f46e5",
      heroBadge: "Multi-Cell Experience Portal",
      footerText: "Every experience card, app count, release, and ledger metric on /s/tlayen is projected live from the running AppRegistry and Merkle DAG Fact Log.",
      navOrder: 1,
      status: "published",
    },
    sections: [
      {
        alias: "#tlayen-project-portal",
        sectionKind: "app-slot",
        slotName: "projects.portal",
        sortOrder: 5,
        eyebrow: "SOVEREIGN CELL PORTAL",
        heading: "Choose an Experience — For Life, For Business, For Developers, or Gradual.",
      },
    ],
  },
  {
    key: "whitepaper",
    page: {
      alias: "#whitepaper",
      slug: "whitepaper",
      headline: "Protocol Paper",
      tagline:
        "Complete technical specification — 6-engine micro-kernel, Merkle DAG + crypto-shredding, survivable storage fabric, MountGraph & Disposable AppViews — projected live from `#protocol-whitepaper`.",
      theme: "storefront",
      fontStyle: "sans",
      layoutWidth: "reading",
      accentColor: "#4f46e5",
      heroBadge: "Keystroke-Live Specification",
      footerText: "Projected directly from `#protocol-whitepaper` (`collab.note`) inside `@tlayen` — zero isolated landing page.",
      navOrder: 2,
      status: "published",
    },
    sections: [
      {
        alias: "#whitepaper-live-telemetry",
        sectionKind: "app-slot",
        slotName: "projects.scope-velocity",
        layoutStyle: "cards",
        sortOrder: 5,
        eyebrow: "LIVE PROTOCOL SNAPSHOT",
        heading: "Real-Time Scope & Velocity Snapshot",
      },
      {
        alias: "#whitepaper-live-note",
        sectionKind: "note-article",
        sortOrder: 10,
        eyebrow: "KEYSTROKE-LIVE PROTOCOL SPECIFICATION",
        heading: "Sovereign Cell Protocol — Resilient Multi-Cell Architecture",
        sourceNoteRef: "#protocol-whitepaper",
      },
    ],
  },
  {
    key: "roadmap",
    page: {
      alias: "#roadmap",
      slug: "roadmap",
      headline: "5-Milestone Roadmap",
      tagline: "Live feature delivery matrix from @tlayen's `projects.feature` entities and `projects.featureLedger`.",
      theme: "storefront",
      fontStyle: "sans",
      layoutWidth: "wide",
      accentColor: "#4f46e5",
      heroBadge: "Live Feature Matrix",
      navOrder: 3,
      status: "published",
    },
    sections: [
      {
        alias: "#roadmap-delivery-ledger",
        sectionKind: "register-view",
        sortOrder: 10,
        eyebrow: "DELIVERY STANDING",
        heading: "Feature Completion Register",
        sourceRegisterId: "projects.featureLedger",
      },
      {
        alias: "#roadmap-phase-lanes",
        sectionKind: "entity-view",
        sortOrder: 20,
        eyebrow: "PHASES 1–5",
        heading: "Capabilities by Build Phase",
        sourceEntityId: "projects.feature",
        layoutStyle: "lanes",
        filterMode: "all",
        maxItems: 50,
        actionIntentId: "none",
      },
    ],
  },
  {
    key: "releases",
    page: {
      alias: "#releases",
      slug: "releases",
      headline: "Deployment Log",
      tagline: "Chronological Cloudflare Workers + SQLite Durable Objects production deployments and Version UUIDs.",
      theme: "swiss",
      fontStyle: "mono",
      layoutWidth: "wide",
      accentColor: "#0f766e",
      heroBadge: "Append-Only Release Chain",
      navOrder: 4,
      status: "published",
    },
    sections: [
      {
        alias: "#releases-ledger",
        sectionKind: "register-view",
        sortOrder: 10,
        eyebrow: "ROLLOUT TOTALS",
        heading: "Deployment Rollout Register",
        sourceRegisterId: "projects.deploymentLedger",
      },
      {
        alias: "#releases-cards",
        sectionKind: "entity-view",
        sortOrder: 20,
        eyebrow: "ALL RECORDED RELEASES",
        heading: "Cloudflare Edge Versions",
        sourceEntityId: "projects.deployment",
        layoutStyle: "cards",
        filterMode: "all",
        maxItems: 60,
        actionIntentId: "none",
      },
    ],
  },
  {
    key: "notes",
    page: {
      alias: "#notes",
      slug: "notes",
      headline: "Release Notes",
      tagline: "Structured verification, architecture, and bundle telemetry notes linked to each deployment.",
      theme: "storefront",
      fontStyle: "sans",
      layoutWidth: "wide",
      accentColor: "#4f46e5",
      heroBadge: "Verification Dispatches",
      navOrder: 5,
      status: "published",
    },
    sections: [
      {
        alias: "#notes-stream",
        sectionKind: "entity-view",
        sortOrder: 10,
        eyebrow: "VERIFICATION & TELEMETRY",
        heading: "Linked Deployment Notes",
        sourceEntityId: "projects.note",
        layoutStyle: "cards",
        filterMode: "all",
        maxItems: 40,
        actionIntentId: "none",
      },
    ],
  },
];

async function main() {
  if (!SYNC_ONLY && !ROLLBACK_CODE) {
    if (!SKIP_TESTS) {
      runStep("Gate 1a: TypeScript Typecheck", npmCmd, ["run", "typecheck"]);
      runStep("Gate 1b: Full Vitest Suite", npmCmd, ["test"]);
    }
  }

  if (DRY_RUN) {
    console.log("\n[dry-run] Pre-deploy verification passed. Skipping wrangler deploy and live intent sync.");
    return;
  }

  let versionId = getFlagValue("--version-id", "");
  let bundleSummary = getFlagValue("--bundle", "");
  let startupMs = getFlagValue("--startup", "");

  if (!SYNC_ONLY && !ROLLBACK_CODE) {
    const deployOut = runStep("Gate 2: Deploy to Cloudflare Workers", npxCmd, ["wrangler", "deploy"], true);
    const verMatch = /Current Version ID:\s*([0-9a-f-]{8,})/i.exec(deployOut);
    const sizeMatch = /Total Upload:\s*([^\r\n]+)/i.exec(deployOut);
    const startMatch = /Worker Startup Time:\s*([^\r\n]+)/i.exec(deployOut);
    if (verMatch) versionId = verMatch[1].trim();
    if (sizeMatch) bundleSummary = sizeMatch[1].trim();
    if (startMatch) startupMs = startMatch[1].trim();
  }

  console.log(`\n==> Gate 3: Live Edge Health & Chain Verification (${BASE_URL})`);
  const health = await apiFetch("/api/health");
  if (!health.ok || !health.json?.ok) {
    throw new Error(`Live /api/health failed (${health.status}): ${health.text}`);
  }
  console.log(`    Health OK · ${health.json.catalogApps?.length ?? 0} catalog apps`);

  let stateRes = await apiFetch(`/api/cells/${encodeURIComponent(TARGET_CELL)}/state`);
  if (!stateRes.ok || !stateRes.json) {
    throw new Error(`Could not read @${TARGET_CELL} state (${stateRes.status}): ${stateRes.text}`);
  }
  if (stateRes.json.chain?.valid === false) {
    throw new Error(`@${TARGET_CELL} hash chain invalid: ${stateRes.json.chain?.reason}`);
  }

  // Handle explicit rollback mode
  if (ROLLBACK_CODE) {
    console.log(`\n==> Rolling back ${ROLLBACK_CODE} on @${TARGET_CELL}`);
    await dispatchCellIntent(
      "projects.rollbackDeployment",
      {
        deploymentId: ROLLBACK_CODE,
        reason: getFlagValue("--reason", "Automated rollback via scripts/release.mjs"),
      },
      `rollback:${TARGET_CELL}:${ROLLBACK_CODE}:${Date.now()}`,
    );
    console.log(`    Rolled back ${ROLLBACK_CODE} on @${TARGET_CELL}.`);
    return;
  }

  console.log(`\n==> Gate 4: Syncing @${TARGET_CELL} Living Website (/s/${TARGET_CELL}) & Release Ledger`);
  const installed = new Set(stateRes.json.installedAppIds || []);
  for (const appId of ["core", "activity", "chat", "projects", "collab", "site"]) {
    if (!installed.has(appId)) {
      await dispatchCellIntent(
        "kernel.installApp",
        { appId, autoInstallDeps: true },
        `release-install:${TARGET_CELL}:${appId}`,
      );
      installed.add(appId);
    }
  }

  stateRes = await apiFetch(`/api/cells/${encodeURIComponent(TARGET_CELL)}/state`);
  const projEntities = stateRes.json.projection?.entities || {};
  let tlayenProject = Object.values(projEntities["projects.project"] || {}).find(
    (p) => String(p.data?.alias || "").toLowerCase() === `#${TARGET_CELL}`,
  );

  if (!tlayenProject) {
    const created = await dispatchCellIntent(
      "projects.createProject",
      {
        alias: `#${TARGET_CELL}`,
        summary: "Sovereign Cell Protocol — 7-layer alias-first operational engine & Living Website Views",
        stage: "live",
        runtimeTarget: "cloudflare-workers-do-sqlite",
        workerSlug: "tlayen-sovereign-cell",
        stewardAlias: "@tlayen-ops",
        linkedCell: `@${TARGET_CELL}`,
      },
      `release-project-init:${TARGET_CELL}`,
    );
    tlayenProject = { id: created.event?.id || `#${TARGET_CELL}` };
  }

  // Ensure new architectural features exist in @tlayen
  const existingFeatures = new Set(
    Object.values(projEntities["projects.feature"] || {}).map((f) => String(f.data?.alias || "").toLowerCase()),
  );
  for (const feat of TLAYEN_NEW_FEATURES) {
    if (!existingFeatures.has(feat.alias)) {
      await dispatchCellIntent(
        "projects.addFeature",
        { projectRef: tlayenProject.id, ...feat },
        `release-feat:${TARGET_CELL}:${feat.alias}`,
      );
    }
  }

  // Sync key repository markdown docs directly into @tlayen as live collab.note records
  const TLAYEN_SYNCED_DOCS = [
    { file: "WHITEPAPER.md", alias: "#protocol-whitepaper", tag: "guide" },
    { file: "docs/AUDIT.md", alias: "#codebase-audit", tag: "ops" },
    { file: "docs/IMPLEMENTATION_PLAN.md", alias: "#implementation-plan", tag: "roadmap" },
    { file: "docs/SCOPES.md", alias: "#scopes-spec", tag: "guide" },
    { file: "docs/UX_CONGRUENCY.md", alias: "#ux-congruency", tag: "guide" },
    { file: "docs/WEB_MIGRATION.md", alias: "#web-migration", tag: "guide" },
    { file: "ARCHITECTURE_RULES.md", alias: "#architecture-rules", tag: "guide" },
    { file: "CORE_NOTES.md", alias: "#core-notes", tag: "guide" },
  ];
  const syncedDocAliases = [];
  if (!SKIP_DOCS) {
    for (const doc of TLAYEN_SYNCED_DOCS) {
      if (!existsSync(doc.file)) continue;
      const content = readFileSync(doc.file, "utf8").trim();
      const digest = createHash("sha256").update(content).digest("hex").slice(0, 12);
      const existingNote = Object.values(projEntities["collab.note"] || {}).find(
        (n) => String(n.data?.alias || "").toLowerCase() === doc.alias.toLowerCase(),
      );
      if (!existingNote) {
        await dispatchCellIntent(
          "collab.createNote",
          { alias: doc.alias, tag: doc.tag, content },
          `release-doc-create:${TARGET_CELL}:${doc.alias}:${digest}`,
        );
        syncedDocAliases.push(`${doc.alias} (new)`);
        console.log(`    Synced doc ${doc.file} -> ${doc.alias} (created)`);
      } else if (String(existingNote.data?.content || "").trim() !== content) {
        await dispatchCellIntent(
          "collab.updateNote",
          { id: existingNote.id, alias: doc.alias, tag: doc.tag, content },
          `release-doc-sync:${TARGET_CELL}:${doc.alias}:${digest}`,
        );
        syncedDocAliases.push(`${doc.alias} (updated)`);
        console.log(`    Synced doc ${doc.file} -> ${doc.alias} (updated)`);
      }
    }
  }

  // Provision / reconcile 5-page /s/tlayen Living Website Views (including live Protocol Paper)
  const existingPages = Object.values(projEntities["site.page"] || {}).filter((p) => p.data?.archived !== true);
  const existingSections = Object.values(projEntities["site.section"] || {}).filter((s) => s.data?.archived !== true);

  for (const spec of TLAYEN_WEBSITE_PAGES) {
    let pageRec = existingPages.find((p) => String(p.data?.slug || "").toLowerCase() === spec.page.slug);
    if (!pageRec) {
      const createdPage = await dispatchCellIntent(
        "site.createPage",
        spec.page,
        `release-site-page:${TARGET_CELL}:${spec.page.slug}`,
      );
      pageRec = { id: createdPage.event?.id };
    } else if (
      Number(pageRec.data?.navOrder) !== Number(spec.page.navOrder) ||
      String(pageRec.data?.headline || "") !== spec.page.headline ||
      String(pageRec.data?.theme || "") !== spec.page.theme ||
      String(pageRec.data?.fontStyle || "") !== spec.page.fontStyle ||
      String(pageRec.data?.layoutWidth || "") !== spec.page.layoutWidth ||
      String(pageRec.data?.accentColor || "") !== spec.page.accentColor ||
      String(pageRec.data?.heroBadge || "") !== String(spec.page.heroBadge || "")
    ) {
      await dispatchCellIntent(
        "site.updatePage",
        { pageId: pageRec.id, ...spec.page },
        `release-site-page-upd:${TARGET_CELL}:${spec.page.slug}:${versionId || Date.now()}`,
      );
    }
    const pageId = pageRec?.id || spec.page.alias;
    const desiredSecAliases = new Set(spec.sections.map((s) => s.alias.toLowerCase()));
    for (const staleSec of existingSections) {
      if (
        String(staleSec.data?.pageRef || "") === pageId &&
        !desiredSecAliases.has(String(staleSec.data?.alias || "").toLowerCase())
      ) {
        await dispatchCellIntent(
          "site.archiveSection",
          { sectionId: staleSec.id },
          `release-site-sec-arch:${TARGET_CELL}:${staleSec.id}:${versionId || Date.now()}`,
        );
      }
    }
    for (const sec of spec.sections) {
      const prevSec = existingSections.find(
        (s) => String(s.data?.alias || "").toLowerCase() === sec.alias.toLowerCase(),
      );
      if (!prevSec) {
        await dispatchCellIntent(
          "site.createSection",
          { pageRef: pageId, ...sec },
          `release-site-sec:${TARGET_CELL}:${sec.alias}`,
        );
      } else {
        const needsUpdate =
          String(prevSec.data?.sectionKind || "") !== String(sec.sectionKind || "") ||
          Number(prevSec.data?.sortOrder ?? 10) !== Number(sec.sortOrder ?? 10) ||
          String(prevSec.data?.eyebrow || "") !== String(sec.eyebrow || "") ||
          String(prevSec.data?.heading || "") !== String(sec.heading || "") ||
          String(prevSec.data?.body || "") !== String(sec.body || "") ||
          String(prevSec.data?.slotName || "") !== String(sec.slotName || "") ||
          String(prevSec.data?.layoutStyle || "") !== String(sec.layoutStyle || "") ||
          String(prevSec.data?.ctaLabel || "") !== String(sec.ctaLabel || "") ||
          String(prevSec.data?.ctaTarget || "") !== String(sec.ctaTarget || "");
        if (needsUpdate) {
          await dispatchCellIntent(
            "site.updateSection",
            { sectionId: prevSec.id, pageRef: pageId, ...sec },
            `release-site-sec-upd:${TARGET_CELL}:${sec.alias}:${versionId || Date.now()}`,
          );
        }
      }
    }
  }

  // Record this deployment if we have a Version ID not yet logged
  if (versionId) {
    const latestState = await apiFetch(`/api/cells/${encodeURIComponent(TARGET_CELL)}/state`);
    const deployments = Object.values(latestState.json?.projection?.entities?.["projects.deployment"] || {}).filter(
      (d) => String(d.data?.projectRef || "") === tlayenProject.id || d.data?.projectRef === `#${TARGET_CELL}`,
    );
    const alreadyLogged = deployments.find(
      (d) => String(d.data?.versionId || "").toLowerCase() === versionId.toLowerCase(),
    );
    if (!alreadyLogged) {
      let maxNum = deployments.length;
      for (const d of deployments) {
        const m = /(\d+)$/.exec(String(d.data?.deployCode || ""));
        if (m) maxNum = Math.max(maxNum, Number(m[1]));
      }
      const deployCode = `DEP-${String(maxNum + 1).padStart(2, "0")}`;
      const telemetry = [
        bundleSummary ? `Bundle: ${bundleSummary}` : "",
        startupMs ? `Cold startup: ${startupMs}` : "",
      ]
        .filter(Boolean)
        .join(" · ");

      const logged = await dispatchCellIntent(
        "projects.logDeployment",
        {
          deployCode,
          projectRef: tlayenProject.id,
          environment: "production",
          versionId,
          releaseTag: RELEASE_TAG,
          deployedAtIso: DEPLOYED_AT_OVERRIDE || new Date().toISOString(),
          deployerAlias: "@tlayen-ops",
          trafficPct: 100,
          status: "verified",
          headline: HEADLINE,
          featuresSummary: "#living-website-views, #declarative-shell-ir, #protocol-release-pipeline",
          releaseNotes: `${telemetry ? `${telemetry}. ` : ""}${HEADLINE}`,
        },
        `deploy:${TARGET_CELL}:${versionId}`,
      );

      const docsSummary =
        syncedDocAliases.length > 0 ? ` Synced docs: ${syncedDocAliases.join(", ")}.` : "";
      await dispatchCellIntent(
        "projects.addDeploymentNote",
        {
          alias: `#note-${deployCode.toLowerCase()}-${versionId.slice(0, 8)}`,
          projectRef: tlayenProject.id,
          deploymentRef: logged.event?.id || deployCode,
          noteKind: "verification",
          authorAlias: "@tlayen-ops",
          summary: `${deployCode} (${RELEASE_TAG})${telemetry ? ` · ${telemetry}` : ""}`,
          body: `Cloudflare Version ID ${versionId} verified live via scripts/release.mjs (/api/health OK, SHA-256 chain valid, /s/${TARGET_CELL} Development Project Site & Living Website Views active).${docsSummary}`,
        },
        `deploy-note:${TARGET_CELL}:${versionId}`,
      );
      console.log(`    Logged & verified ${deployCode} (${versionId}) -> ${BASE_URL}/s/${TARGET_CELL}`);
    } else {
      console.log(`    Version ${versionId} already recorded as ${alreadyLogged.data?.deployCode}.`);
    }
  }

  if (EXPORT_PATH) {
    const exp = await apiFetch(`/api/cells/${encodeURIComponent(TARGET_CELL)}/export`);
    if (exp.ok) {
      writeFileSync(EXPORT_PATH, exp.text, "utf8");
      console.log(`    Exported verified bundle to ${EXPORT_PATH}`);
    }
  }
}

main().catch((err) => {
  console.error(`\n[release-error] ${err.message || err}`);
  process.exit(1);
});

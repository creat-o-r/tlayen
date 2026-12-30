import { describe, expect, it } from "vitest";
import { APP_REGISTRY } from "../src/apps";
import { composeApps } from "../src/kernel/compose";

interface FsLike {
  existsSync(p: string): boolean;
  readFileSync(p: string, enc: "utf8"): string;
  readdirSync(p: string): string[];
}

interface PathLike {
  join(...parts: string[]): string;
}

interface ExecFileSyncLike {
  (file: string, args: string[], opts?: { stdio?: "pipe" }): unknown;
}

async function loadNodeModules(): Promise<{
  fs: FsLike;
  path: PathLike;
  execFileSync: ExecFileSyncLike;
}> {
  // @ts-expect-error -- Node built-ins are available in Vitest runner (tsconfig targets Workers types)
  const fsMod = (await import("node:fs")) as FsLike;
  // @ts-expect-error -- Node built-ins are available in Vitest runner
  const pathMod = (await import("node:path")) as PathLike;
  // @ts-expect-error -- Node built-ins are available in Vitest runner
  const cpMod = (await import("node:child_process")) as { execFileSync: ExecFileSyncLike };
  return { fs: fsMod, path: pathMod, execFileSync: cpMod.execFileSync };
}

function readAllPublicSources(fs: FsLike, path: PathLike) {
  const indexHtml = fs.readFileSync(path.join("public", "index.html"), "utf8");
  const appJs = fs.readFileSync(path.join("public", "app.js"), "utf8");
  const appsDir = path.join("public", "apps");
  const appUiFiles = fs
    .readdirSync(appsDir)
    .filter((f) => f.endsWith(".js"))
    .sort()
    .map((name) => ({
      name,
      fullPath: path.join(appsDir, name),
      code: fs.readFileSync(path.join(appsDir, name), "utf8"),
    }));
  return { indexHtml, appJs, appUiFiles };
}

function getExposedUiApi(appJs: string): Set<string> {
  const match = appJs.match(/window\.SovereignCellUI\s*=\s*\{([\s\S]*?)\n\};/);
  if (!match) {
    throw new Error("Could not find window.SovereignCellUI object literal in public/app.js");
  }
  const api = new Set<string>();
  for (const line of match[1].split("\n")) {
    const keyMatch = line.match(/^\s*([a-zA-Z0-9_]+)\s*(?:[:,]|$)/);
    if (keyMatch) api.add(keyMatch[1]);
  }
  return api;
}

describe("Cross-Layer Congruency Guard", () => {
  it("resolves every catalog app uiModuleUrl to an existing valid JS module under public/apps/", async () => {
    const { fs, path, execFileSync } = await loadNodeModules();
    const catalog = APP_REGISTRY.listCatalog();
    expect(catalog.length).toBeGreaterThanOrEqual(13);

    const expectedWithUi = [
      "core",
      "activity",
      "chat",
      "inventory",
      "invoicing",
      "collab",
      "family",
      "friends",
      "tribal",
      "trade",
      "business",
      "social",
      "barter",
      "projects",
      "site",
      "tour",
      "insights",
    ];
    for (const id of expectedWithUi) {
      const entry = catalog.find((a) => a.id === id);
      expect(entry?.uiModuleUrl, `Missing uiModuleUrl on app "${id}"`).toBeTruthy();
    }

    const checkedPaths = new Set<string>();
    for (const entry of catalog) {
      if (!entry.uiModuleUrl) continue;
      const url = entry.uiModuleUrl;
      expect(url.startsWith("/apps/"), `App "${entry.id}" uiModuleUrl must start with /apps/`).toBe(true);
      expect(url.includes(".."), `App "${entry.id}" uiModuleUrl must not traverse paths`).toBe(false);

      const diskPath = path.join("public", url.replace(/^\//, ""));
      expect(fs.existsSync(diskPath), `uiModuleUrl file missing on disk: ${diskPath}`).toBe(true);

      if (!checkedPaths.has(diskPath)) {
        checkedPaths.add(diskPath);
        expect(() => {
          execFileSync("node", ["--check", diskPath], { stdio: "pipe" });
        }, `Syntax check failed for ${diskPath}`).not.toThrow();
      }
    }
    const coreDir = path.join("public", "core");
    const coreJsFiles = fs.existsSync(coreDir)
      ? fs
          .readdirSync(coreDir)
          .filter((f) => f.endsWith(".js"))
          .sort()
          .map((f) => path.join(coreDir, f))
      : [];
    for (const rootJs of [path.join("public", "app.js"), ...coreJsFiles]) {
      expect(() => {
        execFileSync("node", ["--check", rootJs], { stdio: "pipe" });
      }, `Syntax check failed for ${rootJs}`).not.toThrow();
    }
    expect(fs.existsSync(path.join("public", "whitepaper.js"))).toBe(false);
  });

  it("keeps public/app.js free of static /apps/ imports (manifest-driven UI loading)", async () => {
    const { fs, path } = await loadNodeModules();
    const { appJs } = readAllPublicSources(fs, path);
    const staticImports = [...appJs.matchAll(/import\s*(?:[^"']*from\s*)?["']\/apps\/[^"']+["']/g)];
    expect(staticImports).toEqual([]);
  });

  it("ensures every ui.<method> call across public/apps/*.js exists on window.SovereignCellUI", async () => {
    const { fs, path } = await loadNodeModules();
    const { appJs, appUiFiles } = readAllPublicSources(fs, path);
    const exposed = getExposedUiApi(appJs);
    const missing: string[] = [];

    for (const file of appUiFiles) {
      for (const m of file.code.matchAll(/\bui\.([a-zA-Z0-9_]+)/g)) {
        if (!exposed.has(m[1])) {
          missing.push(`${file.name}: ui.${m[1]}`);
        }
      }
      for (const m of file.code.matchAll(/window\.SovereignCellUI\.([a-zA-Z0-9_]+)/g)) {
        if (!exposed.has(m[1])) {
          missing.push(`${file.name}: window.SovereignCellUI.${m[1]}`);
        }
      }
    }

    expect(missing).toEqual([]);
  });

  it("ensures every <sc-*> custom element referenced is defined with customElements.define", async () => {
    const { fs, path } = await loadNodeModules();
    const { appJs, appUiFiles } = readAllPublicSources(fs, path);
    const coreDir = path.join("public", "core");
    const coreFiles = fs.existsSync(coreDir)
      ? fs
          .readdirSync(coreDir)
          .filter((f) => f.endsWith(".js"))
          .map((f) => ({ name: `core/${f}`, code: fs.readFileSync(path.join(coreDir, f), "utf8") }))
      : [];
    const allSources = [{ name: "app.js", code: appJs }, ...appUiFiles, ...coreFiles];

    const defined = new Set<string>();
    const used = new Set<string>();

    for (const src of allSources) {
      for (const m of src.code.matchAll(/customElements\.define\("([^"]+)"/g)) {
        defined.add(m[1]);
      }
      for (const m of src.code.matchAll(/<(sc-[a-z0-9-]+)/g)) {
        used.add(m[1]);
      }
    }

    const missing = [...used].filter((tag) => !defined.has(tag));
    expect(missing).toEqual([]);
  });

  it("ensures every intent summaryTemplate placeholder matches a real field name", () => {
    const issues: string[] = [];
    for (const pkg of APP_REGISTRY.listPackages()) {
      for (const intent of pkg.def.intents ?? []) {
        if (!intent.summaryTemplate) continue;
        const fieldNames = new Set((intent.fields ?? []).map((f) => f.name));
        for (const m of intent.summaryTemplate.matchAll(/\{([a-zA-Z0-9_]+)\}/g)) {
          if (!fieldNames.has(m[1])) {
            issues.push(`${pkg.def.id}/${intent.id}: unknown placeholder "{${m[1]}}"`);
          }
        }
      }
    }
    expect(issues).toEqual([]);
  });

  it("ensures every uiSurfaces entry references valid traits, slots, and custom element tags", async () => {
    const { fs, path } = await loadNodeModules();
    const { appJs, appUiFiles } = readAllPublicSources(fs, path);

    const registeredSlots = new Set(["table", "cards", "board"]);
    const definedElements = new Set<string>();
    for (const src of [{ code: appJs }, ...appUiFiles]) {
      for (const m of src.code.matchAll(/registerSlot\(\s*"([^"]+)"/g)) {
        registeredSlots.add(m[1]);
      }
      for (const m of src.code.matchAll(/customElements\.define\("([^"]+)"/g)) {
        definedElements.add(m[1]);
      }
    }

    const allTraits = new Set<string>();
    for (const pkg of APP_REGISTRY.listPackages()) {
      for (const trait of pkg.def.traits ?? []) {
        allTraits.add(trait.id);
      }
    }

    const issues: string[] = [];
    for (const pkg of APP_REGISTRY.listPackages()) {
      for (const surface of pkg.def.uiSurfaces ?? []) {
        if (surface.whenTrait && !allTraits.has(surface.whenTrait)) {
          issues.push(`${pkg.def.id}/${surface.id}: unknown whenTrait "${surface.whenTrait}"`);
        }
        if (surface.slot && !registeredSlots.has(surface.slot)) {
          issues.push(`${pkg.def.id}/${surface.id}: unregistered slot "${surface.slot}"`);
        }
        if (surface.componentTag && !definedElements.has(surface.componentTag)) {
          issues.push(`${pkg.def.id}/${surface.id}: undefined componentTag "<${surface.componentTag}>"`);
        }
      }
    }

    expect(issues).toEqual([]);
  });

  it("ensures every entity viewMode and registerViewOverride target resolves to a valid slot", async () => {
    const { fs, path } = await loadNodeModules();
    const { appJs, appUiFiles } = readAllPublicSources(fs, path);

    const registeredSlots = new Set(["table", "cards", "board"]);
    const viewOverrides: Array<{ file: string; entityId: string; slot: string }> = [];

    for (const src of [{ name: "app.js", code: appJs }, ...appUiFiles]) {
      for (const m of src.code.matchAll(/registerSlot\(\s*"([^"]+)"/g)) {
        registeredSlots.add(m[1]);
      }
      for (const m of src.code.matchAll(/registerViewOverride\??\.?\(\s*"([^"]+)"\s*,\s*"([^"]+)"\s*\)/g)) {
        viewOverrides.push({ file: src.name, entityId: m[1], slot: m[2] });
      }
    }

    const issues: string[] = [];
    for (const pkg of APP_REGISTRY.listPackages()) {
      for (const entity of pkg.def.entities ?? []) {
        if (entity.viewMode && !registeredSlots.has(entity.viewMode)) {
          issues.push(`${pkg.def.id}/${entity.id}: unregistered viewMode "${entity.viewMode}"`);
        }
      }
    }
    for (const ov of viewOverrides) {
      if (!registeredSlots.has(ov.slot)) {
        issues.push(`${ov.file}: registerViewOverride("${ov.entityId}", "${ov.slot}") references unregistered slot`);
      }
    }

    expect(issues).toEqual([]);
  });

  it("ensures every getElementById reference in public/app.js exists in index.html or JS templates", async () => {
    const { fs, path } = await loadNodeModules();
    const { indexHtml, appJs, appUiFiles } = readAllPublicSources(fs, path);

    const staticIds = new Set([...indexHtml.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
    const allJsText = [appJs, ...appUiFiles.map((f) => f.code)].join("\n");
    const jsIds = new Set([...allJsText.matchAll(/getElementById\("([^"]+)"\)/g)].map((m) => m[1]));

    const allIntentFieldIds = new Set<string>();
    for (const pkg of APP_REGISTRY.listPackages()) {
      for (const intent of pkg.def.intents ?? []) {
        for (const f of intent.fields ?? []) {
          allIntentFieldIds.add(`if-${f.name}`);
        }
      }
    }
    // Optional legacy badge guarded by `if (navAppsCount)`
    const optionalIds = new Set(["nav-count-apps"]);

    const missing = [...jsIds].filter((id) => {
      if (staticIds.has(id) || allIntentFieldIds.has(id) || optionalIds.has(id)) return false;
      if (allJsText.includes(`id="${id}"`) || allJsText.includes(`id='${id}'`)) return false;
      return true;
    });

    expect(missing).toEqual([]);
  });

  it("registers distinct whole-UI app shells via declarative ShellDef IR and registerShell across host and domain UI modules", async () => {
    const { fs, path } = await loadNodeModules();
    const { appJs, appUiFiles } = readAllPublicSources(fs, path);
    const catalogSchema = composeApps(APP_REGISTRY.listPackages().map((p) => p.def));

    const registeredShells = new Map<string, string>();
    const duplicates: string[] = [];

    for (const pkg of APP_REGISTRY.listPackages()) {
      for (const sh of pkg.def.shells ?? []) {
        const origin = `ShellDef:${pkg.def.id}`;
        if (registeredShells.has(sh.id)) {
          duplicates.push(`${sh.id} (${registeredShells.get(sh.id)} & ${origin})`);
        }
        registeredShells.set(sh.id, origin);
      }
    }

    const registeredSlots = new Set<string>();
    for (const file of [{ name: "app.js", code: appJs }, ...appUiFiles]) {
      for (const m of file.code.matchAll(/registerShell\??\.?\(\s*"([^"]+)"/g)) {
        const id = m[1];
        if (registeredShells.has(id)) {
          duplicates.push(`${id} (${registeredShells.get(id)} & ${file.name})`);
        }
        registeredShells.set(id, file.name);
      }
      for (const m of file.code.matchAll(/registerStageSlot\??\.?\(\s*"([^"]+)"/g)) {
        registeredSlots.add(m[1]);
      }
    }

    expect(duplicates).toEqual([]);
    // Data-driven shell parity: every app's claimedShells / ShellDefs (plus generic host shells "canvas" & "treasury") must be registered
    const expectedShells = new Set<string>(["canvas", "treasury"]);
    for (const pkg of APP_REGISTRY.listPackages()) {
      for (const sh of pkg.def.scope?.claimedShells ?? []) expectedShells.add(sh);
      for (const sh of pkg.def.shells ?? []) expectedShells.add(sh.id);
    }
    expect([...registeredShells.keys()].sort()).toEqual([...expectedShells].sort());

    // Validate all declarative ShellDef references against catalog entities, registers, and registered stage slots
    for (const sh of Object.values(catalogSchema.shells)) {
      if (sh.headerSlot) {
        expect(registeredSlots.has(sh.headerSlot), `ShellDef "${sh.id}" references unregistered headerSlot "${sh.headerSlot}"`).toBe(true);
      }
      for (const eid of [...sh.claimedEntities, ...(sh.requiredEntities ?? [])]) {
        expect(Boolean(catalogSchema.entities[eid]), `ShellDef "${sh.id}" references unknown entity "${eid}"`).toBe(true);
      }
      for (const tab of sh.tabs) {
        if (tab.kind === "slot") {
          expect(Boolean(tab.slot && registeredSlots.has(tab.slot)), `ShellDef "${sh.id}" tab "${tab.id}" references unregistered slot "${tab.slot}"`).toBe(true);
        }
        if (tab.entityId) {
          expect(Boolean(catalogSchema.entities[tab.entityId]), `ShellDef "${sh.id}" tab "${tab.id}" references unknown entity "${tab.entityId}"`).toBe(true);
        }
        for (const rid of tab.registerIds ?? []) {
          expect(Boolean(catalogSchema.registers[rid]), `ShellDef "${sh.id}" tab "${tab.id}" references unknown register "${rid}"`).toBe(true);
        }
        if (tab.badge?.entityId) {
          expect(Boolean(catalogSchema.entities[tab.badge.entityId]), `ShellDef "${sh.id}" tab "${tab.id}" badge references unknown entity "${tab.badge.entityId}"`).toBe(true);
        }
        if (tab.badge?.registerId) {
          expect(Boolean(catalogSchema.registers[tab.badge.registerId]), `ShellDef "${sh.id}" tab "${tab.id}" badge references unknown register "${tab.badge.registerId}"`).toBe(true);
        }
        for (const kpi of tab.kpis ?? []) {
          if (kpi.entityId) {
            expect(Boolean(catalogSchema.entities[kpi.entityId]), `ShellDef "${sh.id}" KPI "${kpi.id}" references unknown entity "${kpi.entityId}"`).toBe(true);
          }
          if (kpi.registerId) {
            expect(Boolean(catalogSchema.registers[kpi.registerId]), `ShellDef "${sh.id}" KPI "${kpi.id}" references unknown register "${kpi.registerId}"`).toBe(true);
          }
        }
      }
    }

    const exposed = getExposedUiApi(appJs);
    expect(exposed.has("registerStageSlot")).toBe(true);
    expect(exposed.has("getFocus")).toBe(true);
    expect(exposed.has("setFocus")).toBe(true);
    expect(exposed.has("getMountedWorkspaces")).toBe(true);
    expect(exposed.has("toggleMountWorkspace")).toBe(true);
    expect(exposed.has("parseShardedId")).toBe(true);
    expect(exposed.has("formatEmbedToken")).toBe(true);

    const mapBlock = appJs.match(/const ENTITY_PRIMARY_SHELL_MAP\s*=\s*\{([\s\S]*?)\};/);
    expect(mapBlock).toBeTruthy();
    for (const m of (mapBlock?.[1] || "").matchAll(/shellId:\s*"([^"]+)"/g)) {
      expect(registeredShells.has(m[1]), `ENTITY_PRIMARY_SHELL_MAP references unknown shell "${m[1]}"`).toBe(true);
    }

    // Ensure no registerShell/registerStageSlot template repeats "@${esc(state.cellId)}" workspace chrome beneath #spatial-topbar
    const duplicateCellStamps: string[] = [];
    for (const file of [{ name: "app.js", code: appJs }, ...appUiFiles]) {
      const idx = file.code.search(/\b(?:ui\.)?register(?:Shell|StageSlot)\??\.?\(\s*"/);
      if (idx === -1) continue;
      const shellSection = file.code.slice(idx);
      if (/@\$\{(?:esc|escapeHtml)\(state\.cellId\)\}/.test(shellSection)) {
        duplicateCellStamps.push(file.name);
      }
    }
    expect(duplicateCellStamps).toEqual([]);
  });

  it("keeps activity.* strictly in the app layer (zero hardcoded references in src/kernel/* or public/app.js)", async () => {
    const { fs, path } = await loadNodeModules();
    const activityRefRe = /\bactivity\.(task|trackable|schedule|complete|reschedule|cancel|workloadLedger)\b/g;
    const leaks: string[] = [];

    const kernelDir = path.join("src", "kernel");
    for (const fileName of fs.readdirSync(kernelDir).filter((f) => f.endsWith(".ts")).sort()) {
      const code = fs.readFileSync(path.join(kernelDir, fileName), "utf8");
      const matches = [...code.matchAll(activityRefRe)].map((m) => m[0]);
      if (matches.length > 0) leaks.push(`src/kernel/${fileName}: ${matches.join(", ")}`);
    }

    const { appJs } = readAllPublicSources(fs, path);
    const shellMatches = [...appJs.matchAll(activityRefRe)].map((m) => m[0]);
    if (shellMatches.length > 0) leaks.push(`public/app.js: ${shellMatches.join(", ")}`);

    expect(leaks).toEqual([]);
  });

  it("keeps devices.* strictly in the app layer (zero references in src/kernel/* or src/runtime/*)", async () => {
    const { fs, path } = await loadNodeModules();
    const devicesRefRe = /\bdevices\.(endpoint|registerDevice|approveDevice|updateDevice|revokeDevice|endpointLedger)\b/g;
    const leaks: string[] = [];
    for (const dir of [path.join("src", "kernel"), path.join("src", "runtime")]) {
      for (const fileName of fs.readdirSync(dir).filter((f) => f.endsWith(".ts")).sort()) {
        const code = fs.readFileSync(path.join(dir, fileName), "utf8");
        const matches = [...code.matchAll(devicesRefRe)].map((m) => m[0]);
        if (matches.length > 0) leaks.push(`${dir}/${fileName}: ${matches.join(", ")}`);
      }
    }
    expect(leaks).toEqual([]);
  });

  it("keeps site.* strictly in the app layer and keeps generic site-ui.js 100% decoupled from projects.* development-portal slots", async () => {
    const { fs, path } = await loadNodeModules();
    const siteRefRe = /\bsite\.(page|section|publishable|createPage|updatePage|createSection|updateSection|setVisibility|publicationLedger)\b/g;
    const leaks: string[] = [];
    for (const dir of [path.join("src", "kernel"), path.join("src", "runtime")]) {
      for (const fileName of fs.readdirSync(dir).filter((f) => f.endsWith(".ts")).sort()) {
        const code = fs.readFileSync(path.join(dir, fileName), "utf8");
        const matches = [...code.matchAll(siteRefRe)].map((m) => m[0]);
        if (matches.length > 0) leaks.push(`${dir}/${fileName}: ${matches.join(", ")}`);
      }
    }
    expect(leaks).toEqual([]);

    const siteUi = fs.readFileSync(path.join("public", "apps", "site-ui.js"), "utf8");
    const projectsUi = fs.readFileSync(path.join("public", "apps", "projects-ui.js"), "utf8");
    const releaseScript = fs.readFileSync(path.join("scripts", "release.mjs"), "utf8");

    // Generic Website & Living Views (`site-ui.js`) must contain zero references to `projects.*` or platform-portal angles
    expect(siteUi).not.toMatch(/\bprojects\./);
    expect(siteUi).not.toMatch(/\b(?:site\.experience-chooser|site\.scope-velocity|experienceAngle)\b/);

    // Development Project Site slots belong in `projects-ui.js` via `registerSiteSection`
    const { appUiFiles } = readAllPublicSources(fs, path);
    const registeredSiteSlots = new Set<string>();
    for (const file of appUiFiles) {
      for (const m of file.code.matchAll(/registerSiteSection\??\.?\(\s*"([^"]+)"/g)) {
        registeredSiteSlots.add(m[1]);
      }
    }
    expect(projectsUi).toContain('registerSiteSection?.("projects.portal"');
    expect(projectsUi).toContain('registerSiteSection?.("projects.experience-chooser"');
    expect(projectsUi).toContain('registerSiteSection?.("projects.scope-velocity"');

    // Every slotName configured in scripts/release.mjs must resolve to a registered site section slot
    for (const m of releaseScript.matchAll(/slotName:\s*"([^"]+)"/g)) {
      expect(registeredSiteSlots.has(m[1]), `Unregistered site slotName "${m[1]}" in scripts/release.mjs`).toBe(true);
    }
  });

  it("enforces Core Boundary Invariant across shipped frontend HTML & JS (zero person/citizen/legal/People & CRM labels)", async () => {
    const { fs, path } = await loadNodeModules();
    const { indexHtml, appJs, appUiFiles } = readAllPublicSources(fs, path);
    const forbiddenRe =
      /\b(person|personal|persons|citizen|citizens|legalName|corporation|resident)\b|People\s*&\s*(?:amp;\s*)?CRM|\+\s*Add\s*Person|\+\s*Person\b/g;

    const sources = [
      { name: "public/index.html", code: indexHtml },
      { name: "public/app.js", code: appJs },
      ...appUiFiles.map((f) => ({ name: `public/apps/${f.name}`, code: f.code })),
    ];

    const violations: string[] = [];
    for (const src of sources) {
      const lines = src.code.split(/\r?\n/);
      for (let i = 0; i < lines.length; i += 1) {
        const line = lines[i];
        // Allow explicit invariant documentation statements forbidding these terms
        if (/zero\b.*\bperson|Core Boundary Invariant/i.test(line)) continue;
        const matches = [...line.matchAll(forbiddenRe)].map((m) => m[0]);
        if (matches.length > 0) {
          violations.push(`${src.name}:${i + 1}: ${matches.join(", ")}`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it("ensures zero undeclared identifiers (ReferenceError risks) across public/app.js and public/apps/*.js", async () => {
    const { fs, path, execFileSync } = await loadNodeModules();
    const { appUiFiles } = readAllPublicSources(fs, path);
    const files = [
      path.join("public", "app.js"),
      ...appUiFiles.map((f) => f.fullPath),
    ];
    const tscBin = path.join("node_modules", "typescript", "bin", "tsc");
    let output = "";
    try {
      execFileSync(
        "node",
        [
          tscBin,
          "--ignoreConfig",
          "--noEmit",
          "--allowJs",
          "--checkJs",
          "--target",
          "es2022",
          "--lib",
          "es2023,dom",
          ...files,
        ],
        { stdio: "pipe" },
      );
    } catch (err) {
      const e = err as { stdout?: { toString(): string }; stderr?: { toString(): string } };
      output = `${e.stdout?.toString() ?? ""}\n${e.stderr?.toString() ?? ""}`;
    }
    const undeclared = output
      .split(/\r?\n/)
      .filter((line) => /\berror TS(?:2304|2552)\b/.test(line));
    expect(undeclared).toEqual([]);
  });

  it("keeps WHITEPAPER.md, public/app.js, src/index.ts, src/apps/projects.ts, and public/apps/projects-ui.js 100% brand-free and free of isolated whitepaper views", async () => {
    const { fs, path } = await loadNodeModules();
    const targets = [
      "WHITEPAPER.md",
      path.join("public", "app.js"),
      path.join("src", "index.ts"),
      path.join("src", "apps", "projects.ts"),
      path.join("public", "apps", "projects-ui.js"),
    ];
    const brandLeaks: string[] = [];
    for (const rel of targets) {
      const text = fs.readFileSync(rel, "utf8");
      if (/tlayen/i.test(text)) {
        brandLeaks.push(rel);
      }
    }
    expect(brandLeaks).toEqual([]);
    expect(fs.readFileSync(path.join("public", "app.js"), "utf8")).not.toMatch(/whitepaper/i);
    expect(fs.readFileSync(path.join("public", "index.html"), "utf8")).not.toMatch(/whitepaper/i);

    // Prevent stale fixed-count constraints ("16 apps", "11 App Packs", "21 deterministic ledgers") in WHITEPAPER.md & release.mjs
    const fixedCountRe =
      /\b\d+\s+(?:composable\s+)?(?:catalog\s+|brand-free[, ]+)?apps\b|\b\d+\s+(?:one-click\s+)?(?:app\s+|starter\s+)?packs\b|\b\d+\s+deterministic\s+(?:ledgers|registers|folds)\b|\b\d+\s+(?:whole-ui\s+)?app\s+shells\b/i;
    expect(fs.readFileSync("WHITEPAPER.md", "utf8")).not.toMatch(fixedCountRe);
    expect(fs.readFileSync(path.join("scripts", "release.mjs"), "utf8")).not.toMatch(fixedCountRe);

    // Living companion docs under docs/ must exist, be linked from ARCHITECTURE_RULES.md, stay brand-free,
    // avoid stale fixed counts, and honor the Core Boundary Invariant.
    const companionDocs = [
      path.join("docs", "SCOPES.md"),
      path.join("docs", "UX_CONGRUENCY.md"),
      path.join("docs", "WEB_MIGRATION.md"),
    ];
    const archRules = fs.readFileSync("ARCHITECTURE_RULES.md", "utf8");
    const docForbiddenRe =
      /\b(person|personal|persons|citizen|citizens|legalName|corporation|resident)\b|People\s*&\s*(?:amp;\s*)?CRM/g;
    for (const rel of companionDocs) {
      expect(fs.existsSync(rel), `Missing companion doc: ${rel}`).toBe(true);
      expect(archRules, `ARCHITECTURE_RULES.md must link ${rel}`).toContain(rel.replaceAll("\\", "/"));
      const text = fs.readFileSync(rel, "utf8");
      expect(text, `Brand leak in ${rel}`).not.toMatch(/tlayen/i);
      expect(text, `Stale fixed count in ${rel}`).not.toMatch(fixedCountRe);
      expect([...text.matchAll(docForbiddenRe)].map((m) => m[0]), `Core Boundary leak in ${rel}`).toEqual([]);
    }
  });

  it("enforces acyclic layer import boundaries (kernel pure, apps isolated from runtime/cloudflare)", async () => {
    const { fs, path } = await loadNodeModules();
    const leaks: string[] = [];

    const checkDir = (dir: string, forbidden: RegExp[]) => {
      for (const fileName of fs.readdirSync(dir).filter((f) => f.endsWith(".ts")).sort()) {
        const code = fs.readFileSync(path.join(dir, fileName), "utf8");
        for (const m of code.matchAll(/(?:from\s+|import\s*\()["']([^"']+)["']/g)) {
          if (forbidden.some((re) => re.test(m[1]))) {
            leaks.push(`${dir}/${fileName} -> ${m[1]}`);
          }
        }
      }
    };

    checkDir(path.join("src", "kernel"), [/^\.\.\/runtime\//, /^\.\.\/apps\//, /^cloudflare:/]);
    checkDir(path.join("src", "apps"), [/^\.\.\/runtime\//, /^cloudflare:/]);
    expect(leaks).toEqual([]);
  });

  it("enforces IR-to-handler and capability alignment across every app in src/apps/", async () => {
    const { fs, path } = await loadNodeModules();
    const appsDir = path.join("src", "apps");
    const appFiles = fs.readdirSync(appsDir).filter((f) => f.endsWith(".ts")).sort();
    const issues: string[] = [];

    for (const fileName of appFiles) {
      const src = fs.readFileSync(path.join(appsDir, fileName), "utf8");
      const intents = [...src.matchAll(/defineIntent\(\s*\{[\s\S]*?\bid:\s*"([^"]+)"/g)].map((m) => m[1]);
      const entities = new Set([...src.matchAll(/defineEntity\(\s*\{[\s\S]*?\bid:\s*"([^"]+)"/g)].map((m) => m[1]));
      const registers = new Set([...src.matchAll(/defineRegister\(\s*\{[\s\S]*?\bid:\s*"([^"]+)"/g)].map((m) => m[1]));
      const capBlock = src.match(/capabilities:\s*\{([\s\S]*?)\}/)?.[1] || "";
      const capEntities = new Set(
        [...(capBlock.match(/writeEntities:\s*\[([^\]]*)\]/)?.[1] || "").matchAll(/"([^"]+)"/g)].map((m) => m[1]),
      );
      const capRegs = new Set(
        [...(capBlock.match(/emitRegisters:\s*\[([^\]]*)\]/)?.[1] || "").matchAll(/"([^"]+)"/g)].map((m) => m[1]),
      );
      const extTargets = new Set([...src.matchAll(/targetEntityId:\s*"([^"]+)"/g)].map((m) => m[1]));
      const hasWildcard = extTargets.has("*");

      for (const id of intents) {
        if (src.split(id).length - 1 < 2) {
          issues.push(`${fileName}: declared intent "${id}" is not referenced in handler`);
        }
      }
      for (const m of src.matchAll(/emitRegisterEntry\(\s*"([^"]+)"/g)) {
        const rid = m[1];
        if (!registers.has(rid) && !capRegs.has(rid)) {
          issues.push(`${fileName}: undeclared emitRegisterEntry("${rid}")`);
        }
      }
      for (const m of src.matchAll(/upsertEntity\(\s*"([^"]+)"/g)) {
        const eid = m[1];
        if (!entities.has(eid) && !capEntities.has(eid) && !extTargets.has(eid) && !hasWildcard) {
          issues.push(`${fileName}: undeclared upsertEntity("${eid}")`);
        }
      }
    }

    expect(issues).toEqual([]);
  });

  it("enforces all-device UI congruency (targets, safe areas, zero root overflow clipping, fluid grids, accessible tables)", async () => {
    const { fs, path } = await loadNodeModules();
    const css = fs.readFileSync(path.join("public", "styles.css"), "utf8");
    const { appJs, appUiFiles } = readAllPublicSources(fs, path);

    // Input-aware target sizing (WCAG 2.5.8 / 2.5.5)
    expect(css).toMatch(/--target-size:\s*24px\s*;/);
    expect(css).toMatch(/@media\s*\(\s*pointer:\s*coarse\s*\)[\s\S]*?--target-size:\s*44px\s*;/);

    // Safe-area top clearance & focus-not-obscured scroll padding
    expect(css).toContain("env(safe-area-inset-top");
    expect(css).toContain("scroll-padding-top");

    // Never clip overflow on html/body (prevents hiding wide content from users)
    const rootBlockMatches = [...css.matchAll(/(?:^|\n)\s*html(?:\s*,\s*body)?\s*\{([^}]*)\}/g)];
    for (const m of rootBlockMatches) {
      expect(m[1]).not.toMatch(/overflow-x\s*:\s*(?:hidden|clip)/);
    }

    // Zero unguarded auto-fit/auto-fill fixed-pixel minmax tracks that overflow 320px screens
    const badGrids: string[] = [];
    const badGridRe = /repeat\(\s*auto-(?:fit|fill)\s*,\s*minmax\(\s*\d+px\s*,\s*1fr\s*\)\s*\)/g;
    for (const src of [{ name: "public/styles.css", code: css }, ...appUiFiles.map((f) => ({ name: `public/apps/${f.name}`, code: f.code }))]) {
      const matches = [...src.code.matchAll(badGridRe)].map((m) => m[0]);
      if (matches.length > 0) badGrids.push(`${src.name}: ${matches.join(", ")}`);
    }
    expect(badGrids).toEqual([]);

    // Every .table-wrapper must be keyboard scrollable with an accessible region name
    const badTables: string[] = [];
    const tableWrapperRe = /<div\b[^>]*class="[^"]*\btable-wrapper\b[^"]*"[^>]*>/g;
    for (const src of [{ name: "public/app.js", code: appJs }, ...appUiFiles.map((f) => ({ name: `public/apps/${f.name}`, code: f.code }))]) {
      for (const m of src.code.matchAll(tableWrapperRe)) {
        const tag = m[0];
        const ok =
          tag.includes('tabindex="0"') &&
          tag.includes('role="region"') &&
          (tag.includes("aria-label=") || tag.includes("aria-labelledby="));
        if (!ok) badTables.push(`${src.name}: ${tag}`);
      }
    }
    expect(badTables).toEqual([]);
  });

  it("enforces zero legacy 100vw/100vh units across public styles and app UI modules", async () => {
    const { fs, path } = await loadNodeModules();
    const css = fs.readFileSync(path.join("public", "styles.css"), "utf8");
    const { appJs, appUiFiles } = readAllPublicSources(fs, path);
    const leaks: string[] = [];
    for (const src of [
      { name: "public/styles.css", code: css },
      { name: "public/app.js", code: appJs },
      ...appUiFiles.map((f) => ({ name: `public/apps/${f.name}`, code: f.code })),
    ]) {
      const matches = [...src.code.matchAll(/\b100v[wh]\b/g)].map((m) => m[0]);
      if (matches.length > 0) leaks.push(`${src.name}: ${matches.length}x (${[...new Set(matches)].join(", ")})`);
    }
    expect(leaks).toEqual([]);
  });

  it("enforces mobile .shell-bottom-nav parity across all 17 registered shells", async () => {
    const { fs, path } = await loadNodeModules();
    const { appJs, appUiFiles } = readAllPublicSources(fs, path);
    const missing: string[] = [];

    for (const file of [{ name: "app.js", code: appJs }, ...appUiFiles]) {
      const shellMatches = [...file.code.matchAll(/registerShell\??\.?\(\s*"([^"]+)"/g)];
      for (let i = 0; i < shellMatches.length; i += 1) {
        const id = shellMatches[i][1];
        const start = shellMatches[i].index ?? 0;
        const end = i + 1 < shellMatches.length ? (shellMatches[i + 1].index ?? file.code.length) : file.code.length;
        const slice = file.code.slice(start, end);
        // Declarative shells render .shell-bottom-nav automatically inside app.js registerShell();
        // tour renders it via its helper function in the same file.
        const hasNav =
          slice.includes("shell-bottom-nav") ||
          slice.includes("renderShellBottomNav") ||
          (file.name === "tour-ui.js" && file.code.includes("shell-bottom-nav"));
        if (!hasNav) {
          missing.push(`${id} (${file.name})`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("enforces every static frontend intent reference exists in APP_REGISTRY or KERNEL_INTENTS", async () => {
    const { fs, path } = await loadNodeModules();
    const { appJs, appUiFiles } = readAllPublicSources(fs, path);
    const catalogSchema = composeApps(APP_REGISTRY.listPackages().map((p) => p.def));
    const knownIntents = new Set(Object.keys(catalogSchema.intents));
    const bad: string[] = [];

    for (const src of [{ name: "public/app.js", code: appJs }, ...appUiFiles.map((f) => ({ name: `public/apps/${f.name}`, code: f.code }))]) {
      for (const m of src.code.matchAll(/data-intent="([a-zA-Z0-9_.]+)"/g)) {
        if (!knownIntents.has(m[1])) bad.push(`${src.name}: data-intent="${m[1]}"`);
      }
      for (const m of src.code.matchAll(/\bdispatchIntent\(\s*"([a-zA-Z0-9_.]+)"/g)) {
        if (!knownIntents.has(m[1])) bad.push(`${src.name}: dispatchIntent("${m[1]}")`);
      }
      for (const m of src.code.matchAll(/\bopenIntentDialog\(\s*"([a-zA-Z0-9_.]+)"/g)) {
        if (!knownIntents.has(m[1])) bad.push(`${src.name}: openIntentDialog("${m[1]}")`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("enforces typed defineAppHandler and defineAppPackage usage across every app in src/apps/", async () => {
    const { fs, path } = await loadNodeModules();
    const appsDir = path.join("src", "apps");
    const appFiles = fs.readdirSync(appsDir).filter((f) => f.endsWith(".ts") && f !== "index.ts").sort();
    const missing: string[] = [];

    for (const fileName of appFiles) {
      const src = fs.readFileSync(path.join(appsDir, fileName), "utf8");
      if (!src.includes("defineAppHandler(")) missing.push(`${fileName}: missing defineAppHandler(`);
      if (!src.includes("defineAppPackage(")) missing.push(`${fileName}: missing defineAppPackage(`);
    }
    expect(missing).toEqual([]);
  });

  it("ensures equal first-class visibility for App Stacks and Cross-Space state inside the cell menu with contextual alerts", async () => {
    const { fs, path } = await loadNodeModules();
    const { indexHtml, appJs } = readAllPublicSources(fs, path);
    const exposed = getExposedUiApi(appJs);

    expect(indexHtml).toContain('id="workspace-stack-section"');
    expect(indexHtml).toContain('id="workspace-cross-space-section"');
    expect(indexHtml).toContain('id="cell-alert-btn"');
    expect(indexHtml).toContain('popovertarget="cell-alert-popover"');
    expect(indexHtml).toContain('id="cell-alert-popover" popover="auto"');
    expect(indexHtml).not.toContain('id="app-stack-btn"');
    expect(indexHtml).not.toContain('id="cross-space-btn"');

    expect(appJs).toMatch(/STATIC_VIEWS\s*=\s*new Set\(\[[^\]]*"cross-space"/);
    expect(exposed.has("renderOriginCellPill")).toBe(true);
    expect(exposed.has("collectAppStackSummary")).toBe(true);
    expect(exposed.has("collectCrossSpaceSummary")).toBe(true);
    expect(appJs).toContain("renderOriginCellPill(rec._originCell)");
    expect(appJs).toContain("renderOriginCellPill(row._originCell)");
    expect(appJs).toContain("renderSurfaceShardSummary(records)");
    expect(appJs).toContain("renderSurfaceShardSummary(allRows)");
    expect(appJs).toContain("function renderCrossSpaceView()");
  });

  it("enforces the 6-circle AppScopeManifest ring guard across all 17 apps (backend, frontend, namespaces, DAG & shells)", async () => {
    const { fs, path } = await loadNodeModules();
    const packages = APP_REGISTRY.listPackages();
    const appIds = new Set(packages.map((p) => p.def.id));
    const claimedShellOwners = new Map<string, string>();
    const allTraitIds = new Set(packages.flatMap((p) => (p.def.traits ?? []).map((t) => t.id)));
    const issues: string[] = [];

    // Circle 0 purity: kernel must not reference any catalog app domain IDs (zero exemptions)
    const appPrefixes = [...appIds];
    const kernelDir = path.join("src", "kernel");
    for (const fileName of fs.readdirSync(kernelDir).filter((f) => f.endsWith(".ts")).sort()) {
      const code = fs.readFileSync(path.join(kernelDir, fileName), "utf8");
      for (const id of appPrefixes) {
        const re = new RegExp(`["']${id}\\.[a-zA-Z0-9_]+["']`, "g");
        if (re.test(code)) {
          issues.push(`Circle 0 leak: src/kernel/${fileName} references "${id}.*"`);
        }
      }
    }

    // Circle 1 & 2 validation across every registered app
    for (const pkg of packages) {
      const id = pkg.def.id;
      const prefix = `${id}.`;
      const deps = new Set(pkg.def.dependencies ?? []);
      const scope = pkg.def.scope ?? {};
      const bridges = new Set(scope.optionalBridges ?? []);
      const allowedCrossApps = new Set([...deps, ...bridges]);

      for (const e of pkg.def.entities ?? []) {
        if (!e.id.startsWith(prefix)) issues.push(`${id}: entity "${e.id}" violates namespace "${prefix}"`);
      }
      for (const t of pkg.def.traits ?? []) {
        if (!t.id.startsWith(prefix)) issues.push(`${id}: trait "${t.id}" violates namespace "${prefix}"`);
      }
      for (const i of pkg.def.intents ?? []) {
        if (!i.id.startsWith(prefix)) issues.push(`${id}: intent "${i.id}" violates namespace "${prefix}"`);
      }
      for (const r of pkg.def.registers ?? []) {
        if (!r.id.startsWith(prefix)) issues.push(`${id}: register "${r.id}" violates namespace "${prefix}"`);
      }

      for (const b of bridges) {
        if (!appIds.has(b)) issues.push(`${id}: scope.optionalBridges references unknown app "${b}"`);
      }
      for (const pt of scope.polymorphicTraits ?? []) {
        if (!allTraitIds.has(pt)) issues.push(`${id}: scope.polymorphicTraits references unknown trait "${pt}"`);
      }
      for (const sh of scope.claimedShells ?? []) {
        if (claimedShellOwners.has(sh)) {
          issues.push(`Duplicate claimedShell "${sh}" owned by both "${claimedShellOwners.get(sh)}" and "${id}"`);
        }
        claimedShellOwners.set(sh, id);
      }

      const tsFile = id === "core" ? "core-contacts.ts" : `${id}.ts`;
      const tsPath = path.join("src", "apps", tsFile);
      if (fs.existsSync(tsPath)) {
        const tsCode = fs.readFileSync(tsPath, "utf8");
        for (const other of appPrefixes) {
          if (other === id) continue;
          const re = new RegExp(`["']${other}\\.[a-zA-Z0-9_]+["']`, "g");
          if (re.test(tsCode) && !allowedCrossApps.has(other)) {
            issues.push(`Backend scope leak: ${tsPath} touches undeclared "${other}.*"`);
          }
        }
      }

      const uiPath = path.join("public", "apps", `${id}-ui.js`);
      if (fs.existsSync(uiPath)) {
        const uiCode = fs.readFileSync(uiPath, "utf8");
        for (const other of appPrefixes) {
          if (other === id) continue;
          const re = new RegExp(`["']${other}\\.[a-zA-Z0-9_]+["']`, "g");
          if (re.test(uiCode) && !allowedCrossApps.has(other)) {
            issues.push(`Frontend scope leak: ${uiPath} touches undeclared "${other}.*"`);
          }
        }
        const declaredShells = new Set(scope.claimedShells ?? []);
        for (const m of uiCode.matchAll(/registerShell\??\.?\(\s*"([^"]+)"/g)) {
          if (!declaredShells.has(m[1])) {
            issues.push(`Shell scope leak: ${uiPath} registers undeclared shell "${m[1]}"`);
          }
        }
      }
    }

    const corePkg = packages.find((p) => p.def.id === "core");
    expect(corePkg?.def.dependencies ?? []).toEqual([]);

    // Acyclic dependency DAG check via DFS
    const visiting = new Set<string>();
    const visited = new Set<string>();
    const visit = (id: string) => {
      if (visited.has(id)) return;
      if (visiting.has(id)) {
        issues.push(`Dependency cycle detected involving "${id}"`);
        return;
      }
      visiting.add(id);
      const pkg = packages.find((p) => p.def.id === id);
      for (const dep of pkg?.def.dependencies ?? []) visit(dep);
      visiting.delete(id);
      visited.add(id);
    };
    for (const id of appIds) visit(id);

    expect(issues).toEqual([]);
  });

  it("verifies legacy bespoke public/tour.html has been deleted in favor of canonical /s/:cellId Living Websites", async () => {
    const { fs, path } = await loadNodeModules();
    expect(fs.existsSync(path.join("public", "tour.html"))).toBe(false);
  });

  it("enforces Anti-Collapse Rules (frozen public/ root, STATIC_VIEWS, Layer-6 SQLite tables, and zero feature leakage)", async () => {
    const { fs, path } = await loadNodeModules();
    const { appJs } = readAllPublicSources(fs, path);

    // 1. Frozen public/ root file allowlist (all app UI modules live in public/apps/, core modules in public/core/)
    const publicRootFiles = fs
      .readdirSync("public")
      .filter((entry) => entry !== "apps" && entry !== "assets" && entry !== "core")
      .sort();
    expect(publicRootFiles).toEqual(["app.js", "index.html", "styles.css"]);

    // 2. Zero static import statements in public/app.js (100% manifest-driven dynamic imports)
    const staticImports = [...appJs.matchAll(/^\s*import\s+[^(\n]+$/gm)].map((m) => m[0].trim());
    expect(staticImports).toEqual([]);

    // 3. Frozen STATIC_VIEWS allowlist in public/app.js
    const staticViewsMatch = appJs.match(/const\s+STATIC_VIEWS\s*=\s*new\s+Set\(\[([^\]]*)\]\)/);
    expect(staticViewsMatch).toBeTruthy();
    const staticViews = [...(staticViewsMatch?.[1] || "").matchAll(/"([^"]+)"/g)].map((m) => m[1]).sort();
    expect(staticViews).toEqual(["apps", "cross-space", "events", "schema"]);

    // 4. Frozen Layer-6 SQLite CREATE TABLE allowlist in src/runtime/sqlite-store.ts
    const sqliteStoreSrc = fs.readFileSync(path.join("src", "runtime", "sqlite-store.ts"), "utf8");
    const createdTables = [
      ...sqliteStoreSrc.matchAll(/CREATE\s+TABLE\s+IF\s+NOT\s+EXISTS\s+([a-z0-9_]+)/gi),
    ]
      .map((m) => m[1].toLowerCase())
      .sort();
    expect([...new Set(createdTables)]).toEqual([
      "cell_access_log",
      "cell_app_blob_chunks",
      "cell_app_blobs",
      "cell_app_stream_items",
      "cell_app_streams",
      "cell_archive_state",
      "cell_checkpoints",
      "cell_envelopes",
      "cell_meta",
      "cell_revoked_grants",
      "cell_shred_keys",
      "cell_tokens",
      "events",
      "live_drafts",
    ]);

    // 5. Zero insights / telemetry / heatmap feature leakage in Layer 1-4 (kernel), Layer 6 (runtime/index), or Host Layer 7 (app.js)
    const collapseRe = /\b(insights\.(?:finding|policy|updatePolicy|logFinding|resolveFinding|uxHealthLedger)|telemetry|heatmap)\b/gi;
    const leaks: string[] = [];
    const scanFiles = [
      path.join("src", "index.ts"),
      path.join("public", "app.js"),
      ...fs
        .readdirSync(path.join("src", "kernel"))
        .filter((f) => f.endsWith(".ts"))
        .map((f) => path.join("src", "kernel", f)),
      ...fs
        .readdirSync(path.join("src", "runtime"))
        .filter((f) => f.endsWith(".ts"))
        .map((f) => path.join("src", "runtime", f)),
    ];
    for (const rel of scanFiles) {
      const code = fs.readFileSync(rel, "utf8");
      const matches = [...code.matchAll(collapseRe)].map((m) => m[0]);
      if (matches.length > 0) {
        leaks.push(`${rel}: ${[...new Set(matches)].join(", ")}`);
      }
    }
    expect(leaks).toEqual([]);
  });

  it("enforces declarative feedVisibility IR, schema-driven social feed, and universal inbox/todo coverage", async () => {
    const { fs, path } = await loadNodeModules();
    const { appJs, appUiFiles } = readAllPublicSources(fs, path);

    // 1. Every declared feedVisibility across all catalog apps + kernel intents must be a valid enum value
    const validVis = new Set(["card", "milestone", "quiet", "hidden"]);
    const catalogSchema = composeApps(APP_REGISTRY.listPackages().map((p) => p.def));
    for (const intent of Object.values(catalogSchema.intents)) {
      if (intent.feedVisibility !== undefined) {
        expect(
          validVis.has(intent.feedVisibility),
          `Invalid feedVisibility "${intent.feedVisibility}" on intent "${intent.id}"`,
        ).toBe(true);
      }
    }

    // 2. Host exposes schema-driven feed classification helpers on window.SovereignCellUI
    const exposed = getExposedUiApi(appJs);
    expect(exposed.has("classifyEventFeedVisibility")).toBe(true);
    expect(exposed.has("getFeedActivityEvents")).toBe(true);
    expect(exposed.has("extractEventRecordTarget")).toBe(true);

    // 3. Social feed delegates classification to host IR instead of hardcoded allowlists
    const socialUi = appUiFiles.find((f) => f.name === "social-ui.js");
    expect(socialUi).toBeDefined();
    expect(socialUi!.code).not.toContain("SOCIAL_FEED_MILESTONE_INTENTS");
    expect(socialUi!.code).not.toContain("SOCIAL_FEED_SKIP_INTENTS");
    expect(socialUi!.code).toContain("ui.getFeedActivityEvents");

    // 4. Every operational app registers a dashboard inbox/todo provider
    const uiByApp = new Map(appUiFiles.map((f) => [f.name, f.code]));
    const expectedProviders = [
      "activity-ui.js",
      "barter-ui.js",
      "business-ui.js",
      "chat-ui.js",
      "collab-ui.js",
      "devices-ui.js",
      "family-ui.js",
      "friends-ui.js",
      "insights-ui.js",
      "mail-ui.js",
      "projects-ui.js",
      "site-ui.js",
      "social-ui.js",
      "trade-ui.js",
      "tribal-ui.js",
    ];
    const missingProviders = expectedProviders.filter((file) => !uiByApp.get(file)?.includes("registerInboxProvider"));
    expect(missingProviders).toEqual([]);

    // 5. Mandatory scoped mountUi(scope, scopedUi) across ALL public/apps/*.js modules (zero global SovereignCellUI reads)
    const missingMountUi = appUiFiles
      .filter((f) => !/\bexport\s+(?:async\s+)?function\s+mountUi\s*\(\s*scope\s*,\s*scopedUi\b/.test(f.code))
      .map((f) => f.name);
    expect(missingMountUi).toEqual([]);
    const globalHostReaders = appUiFiles
      .filter((f) => /\b(?:window|globalThis)\.SovereignCellUI\b/.test(f.code))
      .map((f) => f.name);
    expect(globalHostReaders).toEqual([]);

    // 6. Zero app-specific mail composer/timeline hardcoding in generic Layer-7 host or CSS
    expect(appJs).not.toContain("mail.dispatch");
    expect(appJs).not.toContain("mail.queueMessage");
    expect(appJs).not.toContain("record-mail-");
    const stylesCss = fs.readFileSync(path.join("public", "styles.css"), "utf8");
    expect(stylesCss).not.toContain(".record-mail-");
    expect(exposed.has("registerDiscussionProvider")).toBe(true);
    expect(exposed.has("registerComposerChannel")).toBe(true);
    expect(exposed.has("registerActivityProvider")).toBe(true);
    expect(exposed.has("registerSiteCardDecorator")).toBe(true);
    expect(exposed.has("registerSiteArticleSource")).toBe(true);
    expect(exposed.has("registerSiteActionDefault")).toBe(true);
  });
});

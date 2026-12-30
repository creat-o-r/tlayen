// Layer 7 Core Browser Module: Quick Jump Command Palette (Cmd/Ctrl+K)
// Lazy-loaded on first open; zero dependency on global app shell state.

export function buildCommandPaletteItems(ctx) {
  const {
    state,
    listEligibleShells,
    switchShell,
    navigateTo,
    collectCrossSpaceSummary,
    openRecordDrawer,
    openIntentDialog,
    getActiveMountedWorkspaces,
    switchWorkspace,
    toggleMountWorkspace,
    launchQuickPackSpace,
    createRandomWorkspace,
    oneClickInvite,
    copyShareLink,
    getResolvedSystemScheme,
    setColorSchemePreference,
    toast,
  } = ctx;

  const items = [];
  const installedApps = state.schema?.apps || [];
  const entities = Object.values(state.schema?.entities || {}).filter((e) => !e.navHidden);
  const registers = Object.values(state.schema?.registers || {});

  for (const sh of listEligibleShells()) {
    items.push({
      group: "Experiences",
      title: `${sh.label} Experience`,
      desc: sh.tagline || `Switch whole UI to ${sh.label}`,
      hint: "shell",
      run: () => switchShell(sh.id, false),
    });
  }

  if (installedApps.length > 0) {
    items.push({ group: "Views", title: "Inbox", desc: "Prioritized tasks, alerts & updates", hint: "view", run: () => navigateTo("overview") });
  }
  for (const e of entities) {
    items.push({
      group: "Views",
      title: e.pluralLabel,
      desc: e.description,
      hint: e.appId,
      run: () => navigateTo(`entity:${e.id}`),
    });
  }
  items.push({
    group: "Views",
    title: "App Stack",
    desc: `Inspect stack & catalog (${installedApps.length} installed)`,
    hint: "view",
    run: () => navigateTo("apps"),
  });
  const csCmd = collectCrossSpaceSummary();
  items.push({
    group: "Views",
    title: "Cross-Space",
    desc: `${csCmd.activeMounts.length} mounted · ${csCmd.pendingInboundEnvelopes.length} pending envelope(s) · ${csCmd.linkedRemoteSpaces.length} linked`,
    hint: "view",
    run: () => navigateTo("cross-space"),
  });
  if (registers.length > 0) {
    items.push({ group: "Views", title: "Ledgers", desc: `${registers.length} balance sheet(s)`, hint: "view", run: () => navigateTo("registers") });
  }
  items.push(
    { group: "Views", title: "History", desc: `${state.events.length} recorded changes`, hint: "view", run: () => navigateTo("events") },
    { group: "Views", title: "Settings", desc: "Appearance, access & API", hint: "view", run: () => navigateTo("schema") },
  );

  for (const [eid, eDef] of Object.entries(state.schema?.entities || {})) {
    if (eid === "chat.message") continue;
    for (const rec of Object.values(state.projection?.entities?.[eid] || {}).slice(0, 25)) {
      const title = String(rec.data?.[eDef.titleField || "alias"] || rec.id);
      const originSuffix = rec._originCell && rec._originCell !== state.cellId ? ` · @${rec._originCell}` : "";
      items.push({
        group: "Records",
        title,
        desc: `${eDef.label}${originSuffix}`,
        hint: "open",
        run: () => openRecordDrawer(eid, rec.id, "details"),
      });
    }
  }

  for (const intent of Object.values(state.schema?.intents || {})) {
    if (intent.category === "kernel" || intent.id === "core.addComment" || intent.id === "collab.updateNote") continue;
    items.push({
      group: "Actions",
      title: intent.label,
      desc: intent.description,
      hint: intent.appId,
      run: () => openIntentDialog(intent.id),
    });
  }

  const mountedSetForCmd = new Set(getActiveMountedWorkspaces());
  for (const slug of state.workspaces) {
    if (slug === state.cellId) continue;
    const isMounted = mountedSetForCmd.has(slug);
    items.push({
      group: "Spaces",
      title: `@${slug}`,
      desc: isMounted ? "Mounted · Switch space" : "Switch space",
      hint: "space",
      run: () => switchWorkspace(slug),
    });
    if (!isMounted) {
      items.push({
        group: "Spaces",
        title: `Mount @${slug}`,
        desc: `Merge @${slug} live into unified views`,
        hint: "mount",
        run: () => toggleMountWorkspace(slug),
      });
    }
  }
  items.push(
    {
      group: "Spaces",
      title: "Start Social Feed Space",
      desc: "Spin up a fresh Social-first feed, circle stories & local barter space in one click",
      hint: "1-click",
      run: () => launchQuickPackSpace("social"),
    },
    {
      group: "Spaces",
      title: "Start Friends & Projects Space",
      desc: "Spin up a fresh Friends & Acquaintances projects + chats space in one click",
      hint: "1-click",
      run: () => launchQuickPackSpace("friends"),
    },
    {
      group: "Spaces",
      title: "New space",
      desc: "Create a fresh space",
      hint: "new",
      run: () => createRandomWorkspace(),
    },
    {
      group: "Quick",
      title: "One-click invite link",
      desc: "Copy an instant join & chat link for friends or acquaintances",
      hint: "invite",
      run: () => oneClickInvite({ skipIntent: true }),
    },
    {
      group: "Quick",
      title: "Copy link",
      desc: "Copy link to this view",
      hint: "share",
      run: () => copyShareLink(),
    },
    {
      group: "Quick",
      title: "Theme: System",
      desc: `Currently ${getResolvedSystemScheme()}`,
      hint: "theme",
      run: () => { setColorSchemePreference("system"); toast("Theme set to system.", "success"); },
    },
    {
      group: "Quick",
      title: "Theme: Light",
      desc: "Use light appearance",
      hint: "theme",
      run: () => { setColorSchemePreference("light"); toast("Light theme enabled.", "success"); },
    },
    {
      group: "Quick",
      title: "Theme: Dark",
      desc: "Use dark appearance",
      hint: "theme",
      run: () => { setColorSchemePreference("dark"); toast("Dark theme enabled.", "success"); },
    },
  );
  return items;
}

export function createCommandPaletteController({
  commandDialog,
  commandInput,
  commandResults,
  escapeHtml,
  isImeComposing,
  closeTopLayer,
  attachAnimatedCancel,
  getContext,
}) {
  let commandFiltered = [];
  let commandActiveIdx = 0;

  function renderCommandResults() {
    if (!commandResults) return;
    const q = (commandInput?.value || "").trim().toLowerCase();
    const all = buildCommandPaletteItems(getContext());
    commandFiltered = q
      ? all.filter((it) => `${it.group} ${it.title} ${it.desc} ${it.hint}`.toLowerCase().includes(q))
      : all;
    if (commandActiveIdx >= commandFiltered.length) commandActiveIdx = 0;

    if (commandFiltered.length === 0) {
      commandResults.innerHTML = `<div class="command-empty">No matches for "${escapeHtml(commandInput.value)}".</div>`;
      return;
    }

    let lastGroup = "";
    commandResults.innerHTML = commandFiltered
      .map((it, idx) => {
        const groupHtml =
          it.group !== lastGroup
            ? `<div class="command-group-label" role="presentation">${escapeHtml(it.group)}</div>`
            : "";
        lastGroup = it.group;
        return `${groupHtml}
          <button type="button" class="command-item${idx === commandActiveIdx ? " active" : ""}" role="option" aria-selected="${idx === commandActiveIdx}" data-cmd-idx="${idx}">
            <span class="command-item-main">
              <span class="command-item-title">${escapeHtml(it.title)}</span>
              <span class="command-item-desc">${escapeHtml(it.desc)}</span>
            </span>
            <span class="kbd">${escapeHtml(it.hint)}</span>
          </button>`;
      })
      .join("");
  }

  function executeCommandAt(idx) {
    const item = commandFiltered[idx];
    if (!item) return;
    closeTopLayer(commandDialog);
    item.run();
  }

  if (commandDialog) {
    attachAnimatedCancel(commandDialog);
    commandDialog.addEventListener("close", () => { commandDialog.returnValue = ""; });
    document.getElementById("command-dialog-close")?.addEventListener("click", () => closeTopLayer(commandDialog));
    commandInput?.addEventListener("input", () => {
      commandActiveIdx = 0;
      renderCommandResults();
    });
    commandInput?.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        if (commandFiltered.length > 0) {
          commandActiveIdx = (commandActiveIdx + 1) % commandFiltered.length;
          renderCommandResults();
          commandResults.querySelector(`[data-cmd-idx="${commandActiveIdx}"]`)?.scrollIntoView({ block: "nearest" });
        }
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        if (commandFiltered.length > 0) {
          commandActiveIdx = (commandActiveIdx - 1 + commandFiltered.length) % commandFiltered.length;
          renderCommandResults();
          commandResults.querySelector(`[data-cmd-idx="${commandActiveIdx}"]`)?.scrollIntoView({ block: "nearest" });
        }
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (isImeComposing(e)) return;
        executeCommandAt(commandActiveIdx);
      }
    });
    commandResults?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-cmd-idx]");
      if (btn) executeCommandAt(Number(btn.dataset.cmdIdx));
    });
  }

  function toggle() {
    if (!commandDialog) return;
    if (commandDialog.open) {
      closeTopLayer(commandDialog);
      return;
    }
    commandInput.value = "";
    commandActiveIdx = 0;
    renderCommandResults();
    commandDialog.showModal();
    commandInput.focus();
  }

  return { toggle, renderCommandResults, executeCommandAt };
}

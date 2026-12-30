#!/usr/bin/env node
/**
 * Zero-dependency Real-Browser Layout & Interaction Invariant Gate
 *
 * Drives preinstalled headless Chrome/Chromium via Chrome DevTools Protocol (CDP)
 * using Node 22's built-in WebSocket. Checks structural invariants WITHOUT
 * locking apps into rigid pixel aesthetics (100% compatible with custom UIs):
 *   - Zero uncaught page / console errors
 *   - Zero horizontal overflow (scrollWidth <= clientWidth + 2)
 *   - Zero bounding-box overlaps among visible interactive controls in #spatial-topbar
 *   - Zero vertical row overlap inside Command Palette (#command-results .command-item)
 *   - Inline validation feedback on empty Sign In (#alias-form) submit
 *   - At most one visible "Sign in" button in Studio mode
 *
 * Usage:
 *   node scripts/test-browser-invariants.mjs --url https://tlayen-sovereign-cell.tlayenplatform.workers.dev
 *   npm run test:ui
 */

import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

const DEFAULT_URL = "https://tlayen-sovereign-cell.tlayenplatform.workers.dev";
const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
].filter(Boolean);

function parseArgs(argv) {
  let baseUrl = DEFAULT_URL;
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--url" && argv[i + 1]) {
      baseUrl = argv[i + 1].replace(/\/+$/, "");
      i += 1;
    }
  }
  return { baseUrl };
}

function findChrome() {
  for (const bin of CHROME_CANDIDATES) {
    if (fs.existsSync(bin)) return bin;
  }
  throw new Error("No Chrome/Chromium binary found. Set CHROME_PATH.");
}

async function waitForJson(url, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return await res.json();
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = http.createServer();
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      const port = typeof addr === "object" && addr ? addr.port : 0;
      srv.close(() => resolve(port));
    });
    srv.on("error", reject);
  });
}

class CdpSession {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.ws = null;
    this.nextId = 1;
    this.pending = new Map();
    this.events = [];
    this.handlers = new Map();
  }

  async connect() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((resolve, reject) => {
      this.ws.addEventListener("open", () => resolve(), { once: true });
      this.ws.addEventListener("error", (err) => reject(err), { once: true });
    });
    this.ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      } else if (msg.method) {
        this.events.push(msg);
        const list = this.handlers.get(msg.method);
        if (list) for (const fn of list) fn(msg.params);
      }
    });
  }

  on(method, fn) {
    const list = this.handlers.get(method) || [];
    list.push(fn);
    this.handlers.set(method, list);
  }

  send(method, params = {}) {
    const id = this.nextId;
    this.nextId += 1;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async eval(expression) {
    const res = await this.send("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
    }
    return res.result?.value;
  }

  close() {
    try { this.ws?.close(); } catch { /* ignore */ }
  }
}

async function runCheck(name, fn, failures) {
  try {
    const detail = await fn();
    console.log(`  PASS  ${name}${detail ? ` — ${detail}` : ""}`);
  } catch (err) {
    failures.push({ name, error: err?.message || String(err) });
    console.error(`  FAIL  ${name} — ${err?.message || err}`);
  }
}

async function main() {
  const { baseUrl } = parseArgs(process.argv.slice(2));
  const chromeBin = findChrome();
  const debugPort = await getFreePort();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "tlayen-cdp-"));

  const chrome = spawn(
    chromeBin,
    [
      "--headless=new",
      "--no-sandbox",
      "--disable-gpu",
      "--disable-dev-shm-usage",
      "--disable-extensions",
      `--remote-debugging-port=${debugPort}`,
      `--user-data-dir=${userDataDir}`,
      "about:blank",
    ],
    { stdio: ["ignore", "ignore", "pipe"] },
  );

  const failures = [];
  let cdp = null;

  try {
    const targets = await waitForJson(`http://127.0.0.1:${debugPort}/json/list`);
    const pageTarget = targets.find((t) => t.type === "page") || targets[0];
    if (!pageTarget?.webSocketDebuggerUrl) {
      throw new Error("Chrome did not expose a page WebSocket debugger URL.");
    }

    cdp = new CdpSession(pageTarget.webSocketDebuggerUrl);
    await cdp.connect();
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");

    const consoleErrors = [];
    const pageErrors = [];
    cdp.on("Runtime.exceptionThrown", (p) => {
      pageErrors.push(p?.exceptionDetails?.exception?.description || p?.exceptionDetails?.text || "exception");
    });
    cdp.on("Runtime.consoleAPICalled", (p) => {
      if (p?.type === "error") {
        consoleErrors.push((p.args || []).map((a) => a.value ?? a.description ?? "").join(" "));
      }
    });

    const navigate = async (route, width, height) => {
      await cdp.send("Emulation.setDeviceMetricsOverride", {
        width,
        height,
        deviceScaleFactor: 1,
        mobile: width < 700,
      });
      await cdp.send("Page.navigate", { url: `${baseUrl}${route}` });
      await new Promise((r) => setTimeout(r, 2800));
    };

    const checkNoHorizontalOverflow = async () => {
      const m = await cdp.eval(`(() => ({
        scrollW: document.documentElement.scrollWidth,
        clientW: document.documentElement.clientWidth,
        innerW: window.innerWidth,
      }))()`);
      if (m.scrollW > m.clientW + 2) {
        throw new Error(`Horizontal overflow: scrollWidth=${m.scrollW} > clientWidth=${m.clientW}`);
      }
      return `${m.scrollW}/${m.clientW}px`;
    };

    const checkTopbarNoOverlaps = async () => {
      const res = await cdp.eval(`(() => {
        const bar = document.getElementById("spatial-topbar");
        if (!bar) return { skipped: true, overlaps: [] };
        const style = getComputedStyle(bar);
        if (style.display === "none" || style.visibility === "hidden") return { skipped: true, overlaps: [] };
        const items = Array.from(bar.querySelectorAll("button, a, [role='button']"))
          .filter((el) => {
            if (el.hidden) return false;
            const r = el.getBoundingClientRect();
            const cs = getComputedStyle(el);
            return r.width > 1 && r.height > 1 && cs.display !== "none" && cs.visibility !== "hidden" && Number(cs.opacity) > 0;
          })
          .map((el) => {
            const r = el.getBoundingClientRect();
            return {
              id: el.id || el.className || el.tagName,
              text: (el.innerText || "").trim().slice(0, 24),
              left: r.left,
              right: r.right,
              top: r.top,
              bottom: r.bottom,
            };
          });
        const overlaps = [];
        for (let i = 0; i < items.length; i += 1) {
          for (let j = i + 1; j < items.length; j += 1) {
            const a = items[i];
            const b = items[j];
            const ix = Math.min(a.right, b.right) - Math.max(a.left, b.left);
            const iy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
            if (ix > 2 && iy > 2) {
              overlaps.push({ a: a.id || a.text, b: b.id || b.text, ix: Math.round(ix), iy: Math.round(iy) });
            }
          }
        }
        return { skipped: false, count: items.length, overlaps };
      })()`);
      if (res.skipped) return "topbar hidden (visitor mode)";
      if (res.overlaps.length > 0) {
        throw new Error(`Overlapping topbar controls: ${JSON.stringify(res.overlaps)}`);
      }
      return `${res.count} controls, 0 overlaps`;
    };

    console.log(`Running browser invariants against ${baseUrl}...`);

    // 0. API health (catches DO SQLite errors like SQLITE_AUTH / SQLITE_ERROR immediately)
    await runCheck("live /api/cells/tlayen/state returns hydrated cell", async () => {
      const res = await fetch(`${baseUrl}/api/cells/tlayen/state`);
      if (!res.ok) {
        const body = await res.text().catch(() => "");
        throw new Error(`HTTP ${res.status}: ${body.slice(0, 200)}`);
      }
      const data = await res.json();
      if (!data?.cellId || !Array.isArray(data?.installedAppIds) || data.installedAppIds.length === 0) {
        throw new Error(`Unexpected state payload: cellId=${data?.cellId} apps=${data?.installedAppIds?.length ?? 0}`);
      }
      return `${data.cellId} (${data.installedAppIds.length} apps, ${data.eventsTotal ?? data.events?.length ?? 0} events)`;
    }, failures);

    // 1. Mobile /s/tlayen
    await navigate("/s/tlayen", 390, 844);
    await runCheck("mobile /s/tlayen no horizontal overflow", checkNoHorizontalOverflow, failures);
    await runCheck("mobile /s/tlayen balanced 2x2 perspective pills", async () => {
      const m = await cdp.eval(`(() => {
        const pills = Array.from(document.querySelectorAll(".proj-angle-pill-btn"));
        const ys = [...new Set(pills.map((el) => Math.round(el.getBoundingClientRect().top)))];
        return { count: pills.length, rows: ys.length, maxRight: Math.max(0, ...pills.map((p) => p.getBoundingClientRect().right)), vw: window.innerWidth };
      })()`);
      if (m.count === 0) throw new Error("Expected perspective pills on /s/tlayen, got 0 (unhydrated?)");
      if (m.count === 4 && m.rows !== 2) throw new Error(`Expected 2 rows for 4 pills, got ${m.rows}`);
      if (m.maxRight > m.vw + 2) throw new Error(`Pill clips past viewport: ${m.maxRight} > ${m.vw}`);
      return `${m.count} pills in ${m.rows} rows`;
    }, failures);

    // 2. Desktop /s/tlayen
    await navigate("/s/tlayen", 1440, 900);
    await runCheck("desktop /s/tlayen no horizontal overflow", checkNoHorizontalOverflow, failures);

    // 3. Mobile Studio — single visible Sign in
    await navigate("/?cell=tlayen&shell=site&view=overview&tab=studio", 390, 844);
    await runCheck("mobile Studio no horizontal overflow", checkNoHorizontalOverflow, failures);
    await runCheck("mobile Studio topbar zero overlaps", checkTopbarNoOverlaps, failures);
    await runCheck("mobile Studio single visible Sign in trigger", async () => {
      const count = await cdp.eval(`Array.from(document.querySelectorAll("button"))
        .filter((b) => {
          const t = (b.innerText || "").trim();
          if (t !== "Sign in") return false;
          const r = b.getBoundingClientRect();
          const cs = getComputedStyle(b);
          return r.width > 1 && r.height > 1 && cs.display !== "none" && cs.visibility !== "hidden";
        }).length`);
      if (count > 1) throw new Error(`Expected <=1 visible "Sign in" button in Studio, found ${count}`);
      return `${count} visible`;
    }, failures);

    // 4. Mobile Command Palette row overlap + empty Sign In validation
    await runCheck("mobile Command Palette zero row overlaps", async () => {
      await cdp.eval(`document.getElementById("open-command-btn")?.click()`);
      await new Promise((r) => setTimeout(r, 250));
      const res = await cdp.eval(`(() => {
        const items = Array.from(document.querySelectorAll("#command-results .command-item"))
          .map((el) => el.getBoundingClientRect())
          .filter((r) => r.height > 0);
        const overlaps = [];
        for (let i = 0; i < items.length - 1; i += 1) {
          const overlap = items[i].bottom - items[i + 1].top;
          if (overlap > 1) overlaps.push({ i, overlap: Math.round(overlap) });
        }
        document.getElementById("command-dialog-close")?.click();
        return { count: items.length, overlaps };
      })()`);
      if (res.count === 0) throw new Error("Command palette rendered 0 items");
      if (res.overlaps.length > 0) throw new Error(`Vertical overlap: ${JSON.stringify(res.overlaps)}`);
      return `${res.count} rows, 0 overlaps`;
    }, failures);

    await runCheck("mobile Sign In empty submit shows inline error", async () => {
      await cdp.eval(`document.getElementById("topbar-account-btn")?.click()`);
      await new Promise((r) => setTimeout(r, 250));
      const res = await cdp.eval(`(() => {
        const inp = document.getElementById("alias-input");
        if (inp) inp.value = "";
        document.getElementById("alias-submit-btn")?.click();
        const err = document.getElementById("alias-error");
        const visible = err ? getComputedStyle(err).display !== "none" : false;
        document.getElementById("alias-dialog-close")?.click();
        return { visible, text: (err?.innerText || "").trim() };
      })()`);
      if (!res.visible) throw new Error("#alias-error remained hidden on empty submit");
      return res.text;
    }, failures);

    // 5. Mobile @demo Barter
    await navigate("/?cell=demo&shell=barter", 390, 844);
    await runCheck("mobile @demo Barter no horizontal overflow", checkNoHorizontalOverflow, failures);
    await runCheck("mobile @demo Barter topbar zero overlaps", checkTopbarNoOverlaps, failures);

    // 6. Mobile Projects Deploys pagination
    await navigate("/?cell=tlayen&shell=projects", 390, 844);
    await runCheck("mobile Projects Deploys bounded/paginated", async () => {
      const m = await cdp.eval(`({
        cards: document.querySelectorAll(".proj-deploy-card").length,
        hasMore: Boolean(document.querySelector("[data-proj-deploy-more]")),
      })`);
      if (m.cards === 0) throw new Error("Expected hydrated deploy cards, got 0");
      if (m.cards > 25) throw new Error(`Expected paginated <=25 deploy cards, got ${m.cards}`);
      return `${m.cards} cards shown (hasMore=${m.hasMore})`;
    }, failures);

    await runCheck("zero uncaught page/console errors", async () => {
      if (pageErrors.length > 0 || consoleErrors.length > 0) {
        throw new Error(`pageErrors=${JSON.stringify(pageErrors)} consoleErrors=${JSON.stringify(consoleErrors)}`);
      }
      return "clean";
    }, failures);
  } finally {
    cdp?.close();
    chrome.kill("SIGKILL");
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch { /* ignore */ }
  }

  if (failures.length > 0) {
    console.error(`\n${failures.length} browser invariant check(s) failed.`);
    process.exit(1);
  }
  console.log("\nAll browser invariant checks passed.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

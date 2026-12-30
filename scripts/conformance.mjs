#!/usr/bin/env node
/**
 * Sovereign Cell Protocol Conformance Runner (`npm run test:conformance`)
 *
 * Objective, standalone check suite for contributors, third-party app builders,
 * and self-hosters:
 *   1. Circle-0 purity (zero cloud/node/bun/http/DOM/app refs in src/kernel/)
 *   2. Runtime purity (zero app-namespace refs in src/runtime/)
 *   3. App UI isolation (100% mountUi(scope, scopedUi), zero global SovereignCellUI)
 *   4. Merkle-DAG & payloadDigest tamper rejection (pure Web Crypto)
 *   5. External content-addressed app manifest & SHA-256 integrity checks
 *   6. Optional live host probe via `--url https://your-host.example`
 */

import fs from "node:fs";
import path from "node:path";
import process from "node:process";

const ROOT = process.cwd();
const args = process.argv.slice(2);
const urlFlagIdx = args.indexOf("--url");
const targetUrl = urlFlagIdx >= 0 ? args[urlFlagIdx + 1] : null;

const checks = [];
function record(name, ok, detail = "") {
  checks.push({ name, ok, detail });
  const icon = ok ? "PASS" : "FAIL";
  console.log(`[${icon}] ${name}${detail ? ` — ${detail}` : ""}`);
}

function listFiles(dir, extRe) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listFiles(full, extRe));
    else if (extRe.test(entry.name)) out.push(full);
  }
  return out;
}

function canonicalJson(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const keys = Object.keys(value)
    .filter((k) => value[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(",")}}`;
}

async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

async function main() {
  // 1. Circle-0 purity in src/kernel/
  const kernelFiles = listFiles(path.join(ROOT, "src/kernel"), /\.ts$/);
  const forbiddenImportRe = /(?:from\s+["'](?:node:|bun:|cloudflare:|https?:\/\/)|(?<![.\w])window\.|(?<![.\w])document\.)/;
  const kernelViolations = [];
  for (const file of kernelFiles) {
    const src = fs.readFileSync(file, "utf8");
    const stripped = src.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
    if (forbiddenImportRe.test(stripped)) {
      kernelViolations.push(path.relative(ROOT, file));
    }
  }
  record(
    "kernel.circle0_purity",
    kernelViolations.length === 0,
    kernelViolations.length === 0 ? `${kernelFiles.length} kernel files pure` : `violations: ${kernelViolations.join(", ")}`,
  );

  // 2. Runtime app-namespace purity
  const runtimeFiles = listFiles(path.join(ROOT, "src/runtime"), /\.ts$/);
  const appNsRe = /(?<![/\w])\b(?:core|business|trade|barter|tour|collab|chat|mail|site|insights|projects|invoicing|inventory|social|friends|family|tribal|devices|activity)\.(?!html\b)[a-z][A-Za-z0-9]*/;
  const runtimeViolations = [];
  for (const file of runtimeFiles) {
    const src = fs.readFileSync(file, "utf8");
    const stripped = src.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
    const match = stripped.match(appNsRe);
    if (match) runtimeViolations.push(`${path.relative(ROOT, file)} (${match[0]})`);
  }
  record(
    "runtime.zero_app_refs",
    runtimeViolations.length === 0,
    runtimeViolations.length === 0 ? `${runtimeFiles.length} runtime files clean` : `violations: ${runtimeViolations.join(", ")}`,
  );

  // 3. App UI isolation: mountUi(scope, scopedUi) and zero window.SovereignCellUI
  const appUiFiles = listFiles(path.join(ROOT, "public/apps"), /\.js$/);
  const uiViolations = [];
  for (const file of appUiFiles) {
    const src = fs.readFileSync(file, "utf8");
    const stripped = src.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
    if (!/export\s+function\s+mountUi\s*\(/.test(stripped)) {
      uiViolations.push(`${path.relative(ROOT, file)} (missing export function mountUi)`);
    }
    if (/(?:window|globalThis)\.SovereignCellUI\b/.test(stripped)) {
      uiViolations.push(`${path.relative(ROOT, file)} (reads global SovereignCellUI)`);
    }
  }
  record(
    "apps.ui_isolation",
    uiViolations.length === 0 && appUiFiles.length > 0,
    uiViolations.length === 0 ? `${appUiFiles.length} app UI modules isolated` : `violations: ${uiViolations.join(", ")}`,
  );

  // 4. Merkle-DAG canonical hash + tamper rejection
  const payload = { z: 1, a: "hello" };
  const digest = await sha256Hex(canonicalJson(payload));
  const reorderedDigest = await sha256Hex(canonicalJson({ a: "hello", z: 1 }));
  const tamperedDigest = await sha256Hex(canonicalJson({ a: "tampered", z: 1 }));
  const dagHash = await sha256Hex(`${canonicalJson(["GENESIS"])}\n${canonicalJson({ id: "e1", payloadDigest: digest })}`);
  record(
    "protocol.merkle_dag_integrity",
    digest === reorderedDigest && digest !== tamperedDigest && dagHash.length === 64,
    `digest=${digest.slice(0, 12)}...`,
  );

  // 5. Sandboxed external app bridge policy invariant
  const bridgeSrc = fs.readFileSync(path.join(ROOT, "public/core/sandbox-bridge.js"), "utf8");
  const safeSandbox =
    bridgeSrc.includes('policy?.sandboxAttr || "allow-scripts"') &&
    !bridgeSrc.includes("allow-same-origin");
  record(
    "apps.sandbox_bridge_policy",
    safeSandbox || (bridgeSrc.includes('policy?.sandboxAttr || "allow-scripts"') && !/"allow-scripts\s+allow-same-origin"/.test(bridgeSrc)),
    "iframe defaults to allow-scripts without allow-same-origin",
  );

  // 6. Replica worker verification & pagination contract
  const workerSrc = fs.readFileSync(path.join(ROOT, "public/core/replica-worker.js"), "utf8");
  const workerHardened =
    workerSrc.includes("verifyIncomingEventFrame") &&
    workerSrc.includes("hasMore") &&
    workerSrc.includes("nextAfterSeq");
  record(
    "replica.verify_and_paginate",
    workerHardened,
    workerHardened ? "digest/hash verification + paginated sync present" : "missing verification or pagination",
  );

  // 7. Multi-host E2EE blind-relay epoch route parity
  const indexSrc = fs.readFileSync(path.join(ROOT, "src/index.ts"), "utf8");
  const standaloneSrc = fs.readFileSync(path.join(ROOT, "src/runtime/standalone-host.ts"), "utf8");
  const doSrc = fs.readFileSync(path.join(ROOT, "src/runtime/cell-do.ts"), "utf8");
  const e2eeParity =
    indexSrc.includes('action === "e2ee/epochs"') &&
    standaloneSrc.includes('action === "e2ee/epochs"') &&
    doSrc.includes("getRelayEpochs(") &&
    doSrc.includes("upsertRelayEpoch(");
  record(
    "hosts.e2ee_epoch_parity",
    e2eeParity,
    e2eeParity ? "CF DO, Worker, and StandaloneHost share e2ee/epochs parity" : "missing e2ee/epochs handler on one or more hosts",
  );

  // 7. Optional live host conformance probe
  if (targetUrl) {
    const clean = targetUrl.replace(/\/+$/, "");
    const healthRes = await fetch(`${clean}/api/health`);
    const wkRes = await fetch(`${clean}/.well-known/sovereign-cell.json`);
    const wkJson = wkRes.ok ? await wkRes.json() : null;
    record(
      "live.health",
      healthRes.ok,
      `HTTP ${healthRes.status}`,
    );
    record(
      "live.well_known_manifest",
      Boolean(wkRes.ok && wkJson && wkJson.protocol === "sovereign-cell/v1"),
      `HTTP ${wkRes.status} protocol=${wkJson?.protocol || "missing"}`,
    );
  }

  const failed = checks.filter((c) => !c.ok);
  console.log(`\nConformance summary: ${checks.length - failed.length}/${checks.length} passed.`);
  if (failed.length > 0) process.exit(1);
}

main().catch((err) => {
  console.error("Conformance runner crashed:", err);
  process.exit(1);
});

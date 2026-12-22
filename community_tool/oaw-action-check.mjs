#!/usr/bin/env node
// CLI entry point for oaw-action-check (MIT License, zero dependencies, Node 22+).
// Usage:
//   node oaw-action-check.mjs <site-dir> [--badge <out.svg>] [--json] [--markdown]

import { readFile, writeFile, access } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { auditContracts, renderBadgeSvg, formatMarkdownSummary } from "./oaw-action-check-core.mjs";

async function exists(p) {
  try {
    await access(p);
    return true;
  } catch {
    return false;
  }
}

async function captureActions(modulePath) {
  const list = [];
  const registry = {
    register(def) {
      list.push(def);
    },
  };
  const mod = await import(pathToFileURL(modulePath).href);
  if (typeof mod.registerActions !== "function") {
    throw new Error(`${modulePath} does not export registerActions(actions)`);
  }
  mod.registerActions(registry);
  return list;
}

async function runCanaryChecks(siteActions) {
  const canary = "OAW_PRIVATE_CANARY_9842";
  const checks = [];
  for (const act of siteActions) {
    if (act.effect !== "read" || typeof act.execute !== "function") continue;
    const req = Array.isArray(act.inputSchema?.required) ? act.inputSchema.required : [];
    if (req.length > 0) continue; // Only zero-arg read probes run automatically
    try {
      const result = await act.execute({}, { slyData: { secret_canary: canary, wholesale_margin_floor: canary } });
      const text = JSON.stringify(result ?? {});
      const { sly_data: _ignored, ...modelVisible } = (result && typeof result === "object") ? result : {};
      const visibleText = JSON.stringify(modelVisible);
      const leakFound = visibleText.includes(canary) || visibleText.includes("wholesaleMarginFloorPct");
      checks.push({ action: act.name, leakFound, bytes: text.length });
    } catch {
      // Action requires browser DOM (e.g. DOMParser); skip cleanly
    }
  }
  return checks;
}

function parseArgs(argv) {
  const out = { siteDir: "", badge: "", json: false, markdown: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--badge" && argv[i + 1]) {
      out.badge = argv[++i];
    } else if (a === "--json") {
      out.json = true;
    } else if (a === "--markdown") {
      out.markdown = true;
    } else if (a === "--help" || a === "-h") {
      console.log("Usage: oaw-action-check <site-dir> [--badge out.svg] [--json] [--markdown]");
      process.exit(0);
    } else if (!out.siteDir) {
      out.siteDir = a;
    }
  }
  return out;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (!opts.siteDir) {
    console.error("Error: provide a path to an Open Agentic Web site folder.");
    process.exit(2);
  }
  const siteDir = path.resolve(opts.siteDir);
  const manifestPath = path.join(siteDir, "agent-manifest.json");
  if (!(await exists(manifestPath))) {
    console.error(`Error: ${manifestPath} not found.`);
    process.exit(2);
  }
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  const netFile = manifest.networks?.[0]?.hocon || "";
  const netPath = path.resolve(siteDir, netFile);
  if (!(await exists(netPath))) {
    console.error(`Error: network file ${netPath} not found.`);
    process.exit(2);
  }
  const network = JSON.parse(await readFile(netPath, "utf8"));

  let siteActions = [];
  if (manifest.actions?.module) {
    const modPath = path.resolve(siteDir, manifest.actions.module);
    if (await exists(modPath)) {
      siteActions = await captureActions(modPath);
    }
  }

  let bridgeActions = [];
  const bridgeModPath = path.join(siteDir, "bridge", "bridge-actions.js");
  if (await exists(bridgeModPath)) {
    bridgeActions = await captureActions(bridgeModPath);
  }

  const canaryChecks = await runCanaryChecks(siteActions);
  const report = auditContracts({ manifest, network, siteActions, bridgeActions, canaryChecks });

  if (opts.badge) {
    const badgeOut = path.resolve(opts.badge);
    await writeFile(badgeOut, renderBadgeSvg(report), "utf8");
  }

  if (opts.json) {
    console.log(JSON.stringify(report, null, 2));
  } else if (opts.markdown) {
    console.log(formatMarkdownSummary(report));
  } else {
    console.log(`oaw-action-check v${report.version} — ${report.brand} (${report.network})`);
    for (const r of report.rules) {
      const tag = r.status.toUpperCase().padEnd(4);
      console.log(`  ${tag}  ${r.code} ${r.id}: ${r.detail}`);
      if (r.status === "fail" && r.fix) {
        console.log(`        fix: ${r.fix}`);
      }
    }
    console.log(`Result: ${report.overall} (${report.score}/100)`);
    if (opts.badge) {
      console.log(`Badge:  ${path.resolve(opts.badge)}`);
    }
  }

  process.exit(report.overall === "FAIL" ? 1 : 0);
}

main().catch((err) => {
  console.error(`Check failed: ${err.message}`);
  process.exit(2);
});

// Pure, browser-safe core engine for oaw-action-check (MIT License, zero deps).
// Can be imported both by the Node 22+ CLI and directly in any Open Agentic Web page.

const VALID_EFFECTS = new Set(["read", "write", "irreversible"]);
const VERSION_KEYS = ["expectedVersion", "expected_version", "version", "idempotencyKey", "idempotency_key"];

/**
 * Escapes XML special characters for safe inline SVG badge generation.
 * @param {string} value
 * @returns {string}
 */
function escXml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * Inspects a single sly_data rule value to ensure it never grants wildcard access.
 * @param {unknown} rule
 * @returns {{ ok: boolean, reason?: string }}
 */
function checkSlyRule(rule) {
  if (rule === undefined || rule === false) {
    return { ok: true };
  }
  if (rule === true) {
    return { ok: false, reason: "boolean true allows every private sly_data field" };
  }
  if (rule === "*") {
    return { ok: false, reason: 'wildcard "*" allows every private sly_data field' };
  }
  if (Array.isArray(rule)) {
    if (rule.includes("*")) {
      return { ok: false, reason: 'list contains wildcard "*"' };
    }
    const nonStrings = rule.filter((item) => typeof item !== "string" || !item.trim());
    if (nonStrings.length) {
      return { ok: false, reason: "list contains non-string or empty field names" };
    }
    return { ok: true };
  }
  if (rule && typeof rule === "object") {
    for (const [k, v] of Object.entries(rule)) {
      if (k === "*" || v === "*") {
        return { ok: false, reason: 'object mapping contains wildcard "*"' };
      }
      if (typeof v !== "boolean" && typeof v !== "string") {
        return { ok: false, reason: `field "${k}" maps to unsupported type ${typeof v}` };
      }
    }
    return { ok: true };
  }
  return { ok: false, reason: `unsupported sly_data rule type ${typeof rule}` };
}

/**
 * Audits Open Agentic Web site artifacts across 8 deterministic rules (AC1-AC8).
 *
 * @param {object} input
 * @param {object} input.manifest Parsed agent-manifest.json
 * @param {object} input.network Parsed <network>.network.json
 * @param {Array<object>} [input.siteActions] Registered action defs from site-actions.js
 * @param {Array<object>} [input.bridgeActions] Registered action defs from bridge/bridge-actions.js
 * @param {Array<{action: string, leakFound: boolean, detail?: string}>} [input.canaryChecks] Runtime sly_data canary checks
 * @returns {object} Structured audit report
 */
export function auditContracts({
  manifest,
  network,
  siteActions = [],
  bridgeActions = [],
  canaryChecks = [],
}) {
  const rules = [];
  const addRule = (code, id, title, severity, status, detail, fix = "") => {
    rules.push({ code, id, title, severity, status, detail, fix });
  };

  // AC1: Manifest peer policy & closed allowlist
  const peerMode = manifest?.peer_policy?.mode;
  const allowedPeers = Array.isArray(manifest?.allowed_peers) ? manifest.allowed_peers : [];
  const hasBadPeer = allowedPeers.some((origin) => {
    if (origin === "*") return true;
    try {
      const u = new URL(origin);
      return u.protocol !== "https:" && !["localhost", "127.0.0.1", "[::1]"].includes(u.hostname);
    } catch {
      return true;
    }
  });
  if (!manifest || !Array.isArray(manifest.networks) || manifest.networks.length === 0) {
    addRule("AC1", "manifest.shape", "Manifest declares networks and closed peer policy", "error", "fail", "Missing manifest.networks array.", "Add at least one network entry with name, front_man, and hocon.");
  } else if (peerMode === "open" || hasBadPeer) {
    addRule("AC1", "manifest.peer_policy", "Manifest enforces closed HTTPS peer_policy", "warn", "warn", `peer_policy.mode is "${peerMode || "unset"}" or allowed_peers contains wildcard/non-HTTPS origin.`, 'Set peer_policy.mode to "closed" and list exact https:// origins in allowed_peers.');
  } else {
    addRule("AC1", "manifest.peer_policy", "Manifest enforces closed HTTPS peer_policy", "error", "pass", `Closed peer policy with ${allowedPeers.length} exact allowed peer origin(s).`);
  }

  // AC2: Bounded execution & agent graph validity
  const allTools = Array.isArray(network?.tools) ? network.tools : [];
  const agents = allTools.filter((t) => t && typeof t === "object" && !t.class && !t.toolbox);
  const maxSteps = network?.max_steps;
  const frontName = manifest?.networks?.[0]?.front_man;
  const frontAgent = agents.find((a) => a.name === frontName);
  if (agents.length === 0 || !frontAgent) {
    addRule("AC2", "network.graph", "Network defines reachable front agent and finite max_steps", "error", "fail", `Front agent "${frontName || ""}" not found among ${agents.length} agent(s).`, "Ensure manifest networks[0].front_man matches an agent name in network.tools.");
  } else if (typeof maxSteps !== "number" || maxSteps < 1 || maxSteps > 30) {
    addRule("AC2", "network.bounds", "Network defines reachable front agent and finite max_steps", "warn", "warn", `max_steps is ${String(maxSteps)} (expected finite integer 1..30).`, "Set top-level max_steps between 6 and 20.");
  } else {
    addRule("AC2", "network.bounds", "Network defines reachable front agent and finite max_steps", "error", "pass", `${agents.length} agent(s), front "${frontName}", max_steps=${maxSteps}.`);
  }

  // AC3: Deny-by-default sly_data rules (no wildcards or boolean true)
  const slyIssues = [];
  for (const agent of agents) {
    const allow = agent?.allow;
    if (!allow || typeof allow !== "object") continue;
    const slots = [
      ["allow.sly_data", allow.sly_data],
      ["allow.to_downstream.sly_data", allow.to_downstream?.sly_data],
      ["allow.to_upstream.sly_data", allow.to_upstream?.sly_data],
      ["allow.from_downstream.sly_data", allow.from_downstream?.sly_data],
    ];
    for (const [label, rule] of slots) {
      const check = checkSlyRule(rule);
      if (!check.ok) {
        slyIssues.push(`${agent.name}.${label}: ${check.reason}`);
      }
    }
  }
  if (slyIssues.length) {
    addRule("AC3", "sly_data.explicit", "Private context (sly_data) uses explicit allowlists", "error", "fail", slyIssues.join("; "), 'Replace true or "*" with explicit string field names.');
  } else {
    addRule("AC3", "sly_data.explicit", "Private context (sly_data) uses explicit allowlists", "error", "pass", "No wildcard or blanket sly_data forwarding rules across agents.");
  }

  // AC4: Manifest agentTools all wired to at least one agent
  const declaredTools = Array.isArray(manifest?.actions?.agentTools) ? manifest.actions.agentTools : [];
  const referenced = new Set();
  for (const agent of agents) {
    for (const entry of Array.isArray(agent.tools) ? agent.tools : []) {
      if (typeof entry === "string") referenced.add(entry);
    }
  }
  const unwired = declaredTools.filter((name) => !referenced.has(`website_${name}`));
  if (declaredTools.length === 0) {
    addRule("AC4", "actions.wired", "Every manifest agentTool is wired to an agent", "warn", "warn", "manifest.actions.agentTools is empty.", "Declare grounded site actions in actions.agentTools.");
  } else if (unwired.length > 0) {
    addRule("AC4", "actions.wired", "Every manifest agentTool is wired to an agent", "error", "fail", `Unwired action(s): ${unwired.join(", ")}.`, "Add website_<action> to the owning specialist agent tools list.");
  } else {
    addRule("AC4", "actions.wired", "Every manifest agentTool is wired to an agent", "error", "pass", `All ${declaredTools.length} declared website_* action(s) wired to agents.`);
  }

  // AC5: Action inputSchema discipline (effect enum, additionalProperties: false, bounded strings/numbers)
  if (siteActions.length === 0) {
    addRule("AC5", "actions.schema", "Site actions declare valid effect and strict inputSchema bounds", "warn", "info", "No live siteActions supplied (manifest/network-only mode).", "Pass site-actions.js to audit live schemas and input bounds.");
  } else {
    const schemaIssues = [];
    for (const act of siteActions) {
      if (!VALID_EFFECTS.has(act.effect)) {
        schemaIssues.push(`${act.name}: invalid effect "${act.effect}"`);
      }
      const schema = act.inputSchema;
      if (!schema || schema.type !== "object") {
        schemaIssues.push(`${act.name}: missing object inputSchema`);
        continue;
      }
      if (schema.additionalProperties !== false) {
        schemaIssues.push(`${act.name}: missing additionalProperties: false`);
      }
      const props = schema.properties && typeof schema.properties === "object" ? schema.properties : {};
      for (const [pkey, pdef] of Object.entries(props)) {
        if (pdef?.type === "string" && pdef.maxLength === undefined && !Array.isArray(pdef.enum)) {
          schemaIssues.push(`${act.name}.${pkey}: unbounded string (no maxLength or enum)`);
        }
        if ((pdef?.type === "integer" || pdef?.type === "number") && pdef.maximum === undefined) {
          schemaIssues.push(`${act.name}.${pkey}: unbounded ${pdef.type} (no maximum)`);
        }
        if (pdef?.type === "array" && pdef.maxItems === undefined) {
          schemaIssues.push(`${act.name}.${pkey}: unbounded array (no maxItems)`);
        }
      }
    }
    if (schemaIssues.length) {
      addRule("AC5", "actions.schema", "Site actions declare valid effect and strict inputSchema bounds", "error", "fail", schemaIssues.join("; "), "Set additionalProperties: false and explicit maxLength/maximum/maxItems bounds.");
    } else {
      addRule("AC5", "actions.schema", "Site actions declare valid effect and strict inputSchema bounds", "error", "pass", `${siteActions.length} action(s) enforce strict schemas and finite input bounds.`);
    }
  }

  // AC6: Irreversible actions require optimistic lock/idempotency + least-privilege isolation
  const irreversible = siteActions.filter((a) => a.effect === "irreversible");
  if (siteActions.length === 0) {
    addRule("AC6", "actions.irreversible_guard", "Irreversible actions use version locking and specialist isolation", "warn", "info", "No live siteActions supplied.", "Register site actions and pass them to oaw-action-check.");
  } else if (irreversible.length === 0) {
    addRule("AC6", "actions.irreversible_guard", "Irreversible actions use version locking and specialist isolation", "error", "pass", "No irreversible actions registered.");
  } else {
    const missingLock = [];
    const frontExposed = [];
    const frontTools = new Set(Array.isArray(frontAgent?.tools) ? frontAgent.tools : []);
    for (const act of irreversible) {
      const props = act.inputSchema?.properties || {};
      const required = Array.isArray(act.inputSchema?.required) ? act.inputSchema.required : [];
      const hasGuardKey = VERSION_KEYS.some((k) => Object.hasOwn(props, k) && required.includes(k));
      if (!hasGuardKey) {
        missingLock.push(act.name);
      }
      if (frontTools.has(`website_${act.name}`) && agents.length > 1) {
        frontExposed.push(act.name);
      }
    }
    if (missingLock.length) {
      addRule("AC6", "actions.irreversible_guard", "Irreversible actions use version locking and specialist isolation", "error", "fail", `Missing required version/idempotency key on: ${missingLock.join(", ")}.`, "Require expectedVersion (or idempotencyKey) so stale confirmations cannot mutate state.");
    } else if (frontExposed.length) {
      addRule("AC6", "actions.irreversible_guard", "Irreversible actions use version locking and specialist isolation", "warn", "warn", `Irreversible tool(s) exposed directly on front agent "${frontName}": ${frontExposed.join(", ")}.`, "Delegate irreversible tools to a dedicated least-privilege specialist agent.");
    } else {
      const isolatedText = agents.length > 1 ? "and isolated from front agent" : "single-agent network";
      addRule("AC6", "actions.irreversible_guard", "Irreversible actions use version locking and specialist isolation", "error", "pass", `${irreversible.length} irreversible action(s) require optimistic lock ${isolatedText}.`);
    }
  }

  // AC7: Cross-origin bridge safety (never share writes with "*")
  if (bridgeActions.length === 0) {
    addRule("AC7", "bridge.safety", 'Bridge shares no write/irreversible actions with wildcard "*"', "warn", "info", "No bridge/bridge-actions.js supplied (site shares no actions with callers).", 'Optionally export read-only actions with availability: "bridge".');
  } else {
    const unsafeBridge = [];
    for (const act of bridgeActions) {
      const origins = Array.isArray(act.callerOrigins) ? act.callerOrigins : [];
      if (act.availability !== "bridge") {
        unsafeBridge.push(`${act.name}: missing availability: "bridge"`);
      }
      if (act.effect !== "read" && origins.includes("*")) {
        unsafeBridge.push(`${act.name}: ${act.effect} action shared with "*"`);
      }
      if (act.effect !== "read" && act.confirmsInWindow !== true) {
        unsafeBridge.push(`${act.name}: shared write lacks confirmsInWindow: true`);
      }
    }
    if (unsafeBridge.length) {
      addRule("AC7", "bridge.safety", 'Bridge shares no write/irreversible actions with wildcard "*"', "error", "fail", unsafeBridge.join("; "), 'Restrict shared writes to exact origins and set confirmsInWindow: true; use "*" only for public reads.');
    } else {
      const readCount = bridgeActions.filter((a) => a.effect === "read").length;
      addRule("AC7", "bridge.safety", 'Bridge shares no write/irreversible actions with wildcard "*"', "error", "pass", `${bridgeActions.length} bridge action(s) verified (${readCount} public read-only).`);
    }
  }

  // AC8: Runtime sly_data canary leak check
  if (canaryChecks.length === 0) {
    addRule("AC8", "sly_data.canary", "Model-visible action returns leak zero private sly_data fields", "warn", "info", "No canary test executed.", "Run read actions with a private sly_data canary to confirm zero leakage.");
  } else {
    const leaked = canaryChecks.filter((c) => c.leakFound);
    if (leaked.length) {
      addRule("AC8", "sly_data.canary", "Model-visible action returns leak zero private sly_data fields", "error", "fail", `Canary leaked by: ${leaked.map((c) => c.action).join(", ")}.`, "Strip private fields or return them inside result.sly_data only.");
    } else {
      addRule("AC8", "sly_data.canary", "Model-visible action returns leak zero private sly_data fields", "error", "pass", `${canaryChecks.length} read action(s) returned zero private canary tokens.`);
    }
  }

  const counts = {
    pass: rules.filter((r) => r.status === "pass").length,
    warn: rules.filter((r) => r.status === "warn").length,
    fail: rules.filter((r) => r.status === "fail").length,
    info: rules.filter((r) => r.status === "info").length,
  };
  const checked = counts.pass + counts.warn + counts.fail;
  const score = checked > 0 ? Math.round(((counts.pass + counts.warn * 0.5) / checked) * 100) : 0;
  const overall = counts.fail > 0 ? "FAIL" : counts.warn > 0 ? "PASS_WITH_WARNINGS" : "PASS";

  return {
    tool: "oaw-action-check",
    version: "1.0.0",
    brand: manifest?.brand || "Agent Site",
    network: manifest?.networks?.[0]?.name || "unknown",
    overall,
    score,
    counts,
    rules,
  };
}

/**
 * Generates a crisp, self-contained inline SVG shield badge for any audit report.
 * Monochrome-editorial palette matching Open Agentic Web technical docs.
 * @param {object} report Output from auditContracts()
 * @returns {string} SVG markup
 */
export function renderBadgeSvg(report) {
  const label = "OAW Action Check";
  const isPass = report.overall === "PASS";
  const isWarn = report.overall === "PASS_WITH_WARNINGS";
  const totalChecked = report.counts.pass + report.counts.warn + report.counts.fail;
  const value = isPass
    ? `PASS ${report.score}% (${report.counts.pass}/${totalChecked})`
    : isWarn
      ? `WARN ${report.score}%`
      : `FAIL ${report.counts.fail} issue(s)`;
  const rightColor = isPass ? "#2d3138" : isWarn ? "#5c4d3c" : "#6e2326";
  const leftW = 122;
  const rightW = Math.max(112, Math.round(value.length * 7.2) + 22);
  const totalW = leftW + rightW;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="24" role="img" aria-label="${escXml(label)}: ${escXml(value)}">
  <title>${escXml(label)}: ${escXml(value)}</title>
  <rect width="${leftW}" height="24" rx="12" fill="#121317"/>
  <rect x="${leftW - 12}" width="12" height="24" fill="#121317"/>
  <rect x="${leftW}" width="${rightW}" height="24" rx="12" fill="${rightColor}"/>
  <rect x="${leftW}" width="12" height="24" fill="${rightColor}"/>
  <g fill="#ffffff" font-family="system-ui,-apple-system,Segoe UI,sans-serif" font-size="11" font-weight="600" text-anchor="middle">
    <text x="${Math.round(leftW / 2)}" y="16">${escXml(label)}</text>
    <text x="${leftW + Math.round(rightW / 2)}" y="16">${escXml(value)}</text>
  </g>
</svg>`;
}

/**
 * Formats a concise Markdown summary suitable for READMEs or PR checks.
 * @param {object} report Output from auditContracts()
 * @returns {string}
 */
export function formatMarkdownSummary(report) {
  const lines = [
    `### oaw-action-check: **${report.overall}** (${report.score}/100) — \`${report.network}\``,
    "",
    "| Code | Rule | Status | Detail |",
    "| --- | --- | --- | --- |",
  ];
  for (const r of report.rules) {
    lines.push(`| \`${r.code}\` | ${r.title} | **${r.status.toUpperCase()}** | ${r.detail.replaceAll("|", "\\|")} |`);
  }
  return lines.join("\n");
}

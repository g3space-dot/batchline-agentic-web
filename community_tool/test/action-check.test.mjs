import test from "node:test";
import assert from "node:assert/strict";
import { auditContracts, renderBadgeSvg, formatMarkdownSummary } from "../oaw-action-check-core.mjs";

const GOOD_MANIFEST = {
  brand: "Test Kitchen",
  networks: [{ name: "test_desk", front_man: "front", hocon: "./test_desk.network.json" }],
  peer_policy: { mode: "closed", deny_origins: [] },
  allowed_peers: ["https://partner.example"],
  actions: { agentTools: ["read_state", "commit_order"] },
};

const GOOD_NETWORK = {
  max_steps: 12,
  tools: [
    { name: "front", tools: ["website_read_state", "committer"], allow: { to_upstream: { sly_data: ["receipt_hash"] } } },
    { name: "committer", tools: ["website_commit_order"] },
  ],
};

const GOOD_ACTIONS = [
  {
    name: "read_state",
    effect: "read",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "commit_order",
    effect: "irreversible",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["expectedVersion"],
      properties: { expectedVersion: { type: "integer", minimum: 0, maximum: 9999 } },
    },
  },
];

const GOOD_BRIDGE = [
  { name: "read_state", effect: "read", availability: "bridge", callerOrigins: ["*"] },
];

test("passes all 8 checks for a least-privilege site", () => {
  const report = auditContracts({
    manifest: GOOD_MANIFEST,
    network: GOOD_NETWORK,
    siteActions: GOOD_ACTIONS,
    bridgeActions: GOOD_BRIDGE,
    canaryChecks: [{ action: "read_state", leakFound: false }],
  });
  assert.equal(report.overall, "PASS");
  assert.equal(report.score, 100);
  const svg = renderBadgeSvg(report);
  assert.match(svg, /OAW Action Check/);
  assert.match(svg, /PASS 100%/);
  assert.match(formatMarkdownSummary(report), /AC6/);
});

test("fails wildcard sly_data, unlocked irreversible action, and wildcard bridge write", () => {
  const bad = auditContracts({
    manifest: GOOD_MANIFEST,
    network: {
      max_steps: 12,
      tools: [
        { name: "front", tools: ["website_read_state", "website_commit_order"], allow: { to_downstream: { sly_data: "*" } } },
      ],
    },
    siteActions: [
      { name: "read_state", effect: "read", inputSchema: { type: "object", properties: { q: { type: "string" } } } },
      { name: "commit_order", effect: "irreversible", inputSchema: { type: "object", additionalProperties: false, properties: {} } },
    ],
    bridgeActions: [
      { name: "commit_order", effect: "irreversible", availability: "bridge", callerOrigins: ["*"] },
    ],
    canaryChecks: [{ action: "read_state", leakFound: true }],
  });
  assert.equal(bad.overall, "FAIL");
  assert.equal(bad.counts.fail, 5); // AC3, AC5, AC6, AC7, AC8
  const failedIds = new Set(bad.rules.filter((r) => r.status === "fail").map((r) => r.code));
  assert.ok(failedIds.has("AC3"));
  assert.ok(failedIds.has("AC5"));
  assert.ok(failedIds.has("AC6"));
  assert.ok(failedIds.has("AC7"));
  assert.ok(failedIds.has("AC8"));
});

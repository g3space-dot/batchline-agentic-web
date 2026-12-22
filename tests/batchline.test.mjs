import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_ORDER_ITEMS,
  calculateBatchPlan,
  checkAllergenSequence,
  createKitchenStore,
  sha256Hex,
} from "../domain.js";
import { registerActions as registerSiteActions } from "../site-actions.js";
import { registerActions as registerBridgeActions } from "../bridge/bridge-actions.js";

test("allergen-grouped solver saves wash-down minutes vs naive FIFO", () => {
  const plan = calculateBatchPlan(DEFAULT_ORDER_ITEMS, "optimal");
  assert.equal(plan.ok, true);
  assert.ok(plan.comparison.fifoWashMin > plan.comparison.optimalWashMin);
  assert.ok(plan.minutesSavedVsFifo >= 45);
});

test("allergen audit fails closed and never declares allergen-free", () => {
  const res = checkAllergenSequence(["sesame-zaatar-batard", "country-sourdough"]);
  assert.equal(res.ok, true);
  assert.equal(res.totalWashMinutes, 45);
  assert.match(res.labelNotice, /no batch may be labeled 'allergen-free'/i);
});

test("stale expectedVersion refuses commit without mutating ledger", async () => {
  const store = createKitchenStore(DEFAULT_ORDER_ITEMS);
  const bad = await store.commitBatchSheet({ leadBaker: "Minji", expectedVersion: 99 });
  assert.equal(bad.ok, false);
  assert.match(bad.reason, /Stale sheet version/);
  assert.equal(store.getRawState().committedLedger.length, 0);
});

test("confirmed commit creates verifiable SHA-256 receipt and routes private IDs to sly_data", async () => {
  const store = createKitchenStore(DEFAULT_ORDER_ITEMS);
  const res = await store.commitBatchSheet({
    leadBaker: "Minji",
    shiftDate: "2026-12-23",
    expectedVersion: store.getRawState().version,
  });
  assert.equal(res.ok, true);
  assert.equal(res.batchId, "BL-0001");
  assert.equal(res.sly_data.last_batch_id, "BL-0001");
  const entry = store.getRawState().committedLedger[0];
  assert.equal(await sha256Hex(entry.canonical), entry.receiptSha256);
});

test("site actions leak zero private unit costs or margin floors", () => {
  const defs = [];
  registerSiteActions({ register: (d) => defs.push(d) });
  const read = defs.find((d) => d.name === "get_kitchen_state");
  assert.ok(read);
  const payload = JSON.stringify(read.execute({}));
  assert.equal(payload.includes("privateUnitCostUsd"), false);
  assert.equal(payload.includes("wholesaleMarginFloorPct"), false);
});

test("bridge shares only public read-only actions", () => {
  const defs = [];
  registerBridgeActions({ register: (d) => defs.push(d) });
  assert.equal(defs.length, 3);
  for (const d of defs) {
    assert.equal(d.effect, "read");
    assert.equal(d.availability, "bridge");
    assert.deepEqual(d.callerOrigins, ["*"]);
  }
});

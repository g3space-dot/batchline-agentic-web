// Registers BatchLine's operations with the Open Agentic Web browser runtime.
// Loaded via agent-manifest.json ("actions.module"). Each action listed in
// "actions.agentTools" becomes a website_<name> tool scoped strictly to the
// specialist agents that reference it in batchline_desk.hocon.
//
// In Node (unit tests / oaw-action-check CLI) script.js is not loaded unless
// running in a browser; we fall back to a fresh domain store so schema and
// canary contract checks run cleanly without a DOM.

import { SKU_CATALOG, createKitchenStore, calculateBatchPlan, checkAllergenSequence } from "./domain.js";

let fallbackStore = null;

function getPage() {
  if (typeof globalThis.__BATCHLINE_PAGE__ === "object" && globalThis.__BATCHLINE_PAGE__) {
    return globalThis.__BATCHLINE_PAGE__;
  }
  if (!fallbackStore) {
    fallbackStore = createKitchenStore();
  }
  return {
    getState: () => fallbackStore.publicState(),
    calculatePlan: (items, mode) => calculateBatchPlan(items, mode),
    checkAllergens: (skuIds) => checkAllergenSequence(skuIds),
    stageLine: (id, quantity) => fallbackStore.stagePreorderLine(id, quantity),
    setQuantities: (items) => fallbackStore.setBatchQuantities(items),
    commitSheet: (args) => fallbackStore.commitBatchSheet(args),
    clearSheet: (args) => fallbackStore.clearStagedSheet(args),
    catalogIds: () => SKU_CATALOG.map((s) => s.id),
  };
}

const skuIds = SKU_CATALOG.map((s) => s.id);

export function registerActions(actions) {
  actions.register({
    name: "get_kitchen_state",
    description:
      "Read the public SKU catalog (ids, names, oven deck, dough weights, bake/proof/cool minutes, declared allergens, shelf-life hours, wholesale price), staged shift items with current version number, solver summary, oven/mixer facts, unsupported capabilities, and linked partner info. Does NOT include private unit costs or margin floors.",
    effect: "read",
    slyData: { reads: [], writes: [] },
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
    execute: () => getPage().getState(),
  });

  actions.register({
    name: "calculate_batch_plan",
    description:
      "Deterministically compute Deck A/B oven schedules, mixer batch counts, flour/butter totals, earliest finish clock, 07:30 cutoff check, and exact minutes saved comparing allergen-grouped optimal order vs naive FIFO order.",
    effect: "read",
    slyData: { reads: [], writes: [] },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["items"],
      properties: {
        items: {
          type: "array",
          minItems: 1,
          maxItems: SKU_CATALOG.length,
          description: "List of SKU quantities to schedule.",
          items: {
            type: "object",
            additionalProperties: false,
            required: ["id", "quantity"],
            properties: {
              id: { type: "string", enum: skuIds, description: "SKU id from get_kitchen_state." },
              quantity: { type: "integer", minimum: 1, maximum: 400, description: "Units to bake." },
            },
          },
        },
        mode: {
          type: "string",
          enum: ["optimal", "fifo"],
          description: "Scheduling mode. Default optimal clusters allergen tiers.",
        },
      },
    },
    execute: (args) => getPage().calculatePlan(args.items, args.mode || "optimal"),
  });

  actions.register({
    name: "check_allergen_sequence",
    description:
      "Audit a proposed ordered list of SKU ids for allergen wash-down transitions (15–45 min resets). Fail-closed: never declares any batch allergen-free on a shared bakehouse floor.",
    effect: "read",
    slyData: { reads: [], writes: [] },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["skuIds"],
      properties: {
        skuIds: {
          type: "array",
          minItems: 1,
          maxItems: 20,
          description: "Ordered SKU ids to run consecutively on a deck.",
          items: { type: "string", enum: skuIds },
        },
      },
    },
    execute: (args) => getPage().checkAllergens(args.skuIds),
  });

  actions.register({
    name: "stage_preorder_line",
    description:
      "Add units of one SKU to the staged shift sheet (undoable). Returns the updated staged items and new sheet version.",
    effect: "write",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["id", "quantity"],
      properties: {
        id: { type: "string", enum: skuIds, description: "SKU id from get_kitchen_state." },
        quantity: { type: "integer", minimum: 1, maximum: 400, description: "Units to add." },
      },
    },
    execute: (args) => getPage().stageLine(args.id, args.quantity),
  });

  actions.register({
    name: "set_batch_quantities",
    description:
      "Set exact unit quantities for one or more SKUs on the staged shift sheet (0 removes the SKU). Undoable. Returns the new sheet version.",
    effect: "write",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["items"],
      properties: {
        items: {
          type: "array",
          minItems: 1,
          maxItems: SKU_CATALOG.length,
          items: {
            type: "object",
            additionalProperties: false,
            required: ["id", "quantity"],
            properties: {
              id: { type: "string", enum: skuIds },
              quantity: { type: "integer", minimum: 0, maximum: 400 },
            },
          },
        },
      },
    },
    execute: (args) => getPage().setQuantities(args.items),
  });

  actions.register({
    name: "commit_batch_sheet",
    description:
      "Commit the staged batch sheet to the immutable local SHA-256 receipt ledger. Call website_get_kitchen_state first in the same turn to obtain the current version. Browser always asks the human to confirm before running. Refuses stale expectedVersion without writing.",
    effect: "irreversible",
    slyData: { reads: [], writes: ["last_batch_id", "last_receipt_sha256"] },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["leadBaker", "expectedVersion"],
      properties: {
        leadBaker: {
          type: "string",
          maxLength: 80,
          description: "Name of the baker signing off on the shift sheet.",
        },
        shiftDate: {
          type: "string",
          maxLength: 10,
          description: "Shift date as YYYY-MM-DD (optional).",
        },
        expectedVersion: {
          type: "integer",
          minimum: 0,
          maximum: 999999,
          description: "Exact current sheet version from website_get_kitchen_state.",
        },
      },
    },
    execute: (args) => getPage().commitSheet(args),
  });

  actions.register({
    name: "clear_staged_sheet",
    description:
      "Remove all staged lines from the shift sheet. Call website_get_kitchen_state first to get expectedVersion. Browser asks the human to confirm before clearing.",
    effect: "irreversible",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["expectedVersion"],
      properties: {
        expectedVersion: {
          type: "integer",
          minimum: 0,
          maximum: 999999,
          description: "Exact current sheet version from website_get_kitchen_state.",
        },
      },
    },
    execute: (args) => getPage().clearSheet(args),
  });
}

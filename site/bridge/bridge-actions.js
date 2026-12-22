// Public, strictly read-only actions BatchLine shares with any calling agent site
// through bridge/action-bridge.html.
//
// Zero visitor state, zero private unit costs, zero margin floors, zero write actions
// leave this bridge. Every shared action uses effect: "read" and callerOrigins: ["*"].

import {
  KITCHEN_FACTS,
  SKU_CATALOG,
  publicCatalog,
  calculateBatchPlan,
  checkAllergenSequence,
} from "../domain.js";

const skuIds = SKU_CATALOG.map((s) => s.id);

export function registerActions(actions) {
  actions.register({
    name: "get_kitchen_state",
    description:
      "Read BatchLine's public bakehouse SKU catalog, oven deck/mixer specs, allergen floor policy, and shift window. Contains no private costs, margins, or visitor orders.",
    effect: "read",
    availability: "bridge",
    callerOrigins: ["*"],
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
    execute: () => ({
      scope: "public-bridge",
      facts: KITCHEN_FACTS,
      catalog: publicCatalog(),
    }),
  });

  actions.register({
    name: "calculate_batch_plan",
    description:
      "Run BatchLine's deterministic Deck A/B oven & allergen changeover solver for a caller-supplied list of SKUs and quantities.",
    effect: "read",
    availability: "bridge",
    callerOrigins: ["*"],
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
              quantity: { type: "integer", minimum: 1, maximum: 400 },
            },
          },
        },
        mode: { type: "string", enum: ["optimal", "fifo"] },
      },
    },
    execute: (args) => calculateBatchPlan(args.items, args.mode || "optimal"),
  });

  actions.register({
    name: "check_allergen_sequence",
    description:
      "Check allergen wash-down reset minutes and cross-contact warnings for an ordered SKU sequence. Fail-closed: never claims allergen-free.",
    effect: "read",
    availability: "bridge",
    callerOrigins: ["*"],
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["skuIds"],
      properties: {
        skuIds: {
          type: "array",
          minItems: 1,
          maxItems: 20,
          items: { type: "string", enum: skuIds },
        },
      },
    },
    execute: (args) => checkAllergenSequence(args.skuIds),
  });
}

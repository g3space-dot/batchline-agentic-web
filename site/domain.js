// Pure deterministic bakery production physics, allergen line-changeover solver,
// and browser-local state store. Zero DOM dependency so index.html, site-actions.js,
// bridge/bridge-actions.js, and Node tests share the exact same rules.

export const KITCHEN_FACTS = {
  shopName: "BatchLine Kitchen",
  location: "Demo Bakehouse (synthetic schedule — no real orders or payments)",
  openingShift: "03:00–08:30 local production window",
  pickupCutoff: "07:30 wholesale / retail morning drop",
  mixer: {
    name: "Spiral Mixer M1",
    capacityKg: 18,
    mixMinutes: 18,
    washMinutes: 12,
  },
  ovens: {
    "deck-a": {
      id: "deck-a",
      name: "Deck A · Stone Hearth (240°C Steam)",
      capacityKg: 22,
      preheatMinutes: 30,
    },
    "deck-b": {
      id: "deck-b",
      name: "Deck B · Pastry Convection (190°C)",
      capacityKg: 16,
      preheatMinutes: 20,
    },
  },
  allergenPolicy:
    "Shared bakehouse floor. Zero items are certified allergen-free. Scheduling minimizes wash-down cycles between allergen tiers; undeclared trace cross-contact remains possible.",
  notSupported: [
    "No online card payments or invoices",
    "No live courier dispatch or order tracking",
    "No allergen-free medical certification",
    "No changes to committed sheets without creating a fresh batch",
    "No email or SMS notifications",
  ],
  partnerRef: {
    name: "AdditiveAtlas Regulatory Oracle",
    url: "https://taffy92.github.io/additive-atlas/additive_atlas",
    purpose: "Check EU/EFSA, US/FDA, and California additive reference hints (unverified external peer — confirm statutory citations and effective dates against primary law before production).",
  },
};

export const SKU_CATALOG = [
  {
    id: "country-sourdough",
    name: "Country Sourdough",
    code: "CS-850",
    deck: "deck-a",
    doughGrams: 850,
    flourGrams: 460,
    butterGrams: 0,
    proofMin: 18,
    bakeMin: 36,
    coolMin: 20,
    shelfLifeHrs: 48,
    allergens: ["gluten"],
    tier: 1,
    wholesalePriceUsd: 6.5,
    // Private unit cost stays out of public bridge/model payloads
    privateUnitCostUsd: 1.95,
  },
  {
    id: "vegan-focaccia",
    name: "Olive & Sea-Salt Focaccia",
    code: "VF-600",
    deck: "deck-a",
    doughGrams: 600,
    flourGrams: 340,
    butterGrams: 0,
    proofMin: 14,
    bakeMin: 24,
    coolMin: 15,
    shelfLifeHrs: 24,
    allergens: ["gluten"],
    tier: 1,
    wholesalePriceUsd: 5.75,
    privateUnitCostUsd: 1.55,
  },
  {
    id: "dark-rye-tin",
    name: "Dark Rye Seeded Tin",
    code: "DR-780",
    deck: "deck-a",
    doughGrams: 780,
    flourGrams: 430,
    butterGrams: 0,
    proofMin: 16,
    bakeMin: 42,
    coolMin: 25,
    shelfLifeHrs: 72,
    allergens: ["gluten"],
    tier: 1,
    wholesalePriceUsd: 7.0,
    privateUnitCostUsd: 2.2,
  },
  {
    id: "sesame-zaatar-batard",
    name: "Sesame Za'atar Batard",
    code: "SZ-720",
    deck: "deck-a",
    doughGrams: 720,
    flourGrams: 390,
    butterGrams: 0,
    proofMin: 16,
    bakeMin: 32,
    coolMin: 18,
    shelfLifeHrs: 36,
    allergens: ["gluten", "sesame"],
    tier: 3,
    wholesalePriceUsd: 6.8,
    privateUnitCostUsd: 2.15,
  },
  {
    id: "oat-cardamom-bun",
    name: "Oat Cardamom Bun",
    code: "OC-120",
    deck: "deck-b",
    doughGrams: 120,
    flourGrams: 68,
    butterGrams: 22,
    proofMin: 12,
    bakeMin: 16,
    coolMin: 12,
    shelfLifeHrs: 24,
    allergens: ["gluten", "dairy"],
    tier: 2,
    wholesalePriceUsd: 3.1,
    privateUnitCostUsd: 0.92,
  },
  {
    id: "coldbrew-brioche",
    name: "Cold-Brew Coffee Brioche",
    code: "CB-140",
    deck: "deck-b",
    doughGrams: 140,
    flourGrams: 72,
    butterGrams: 34,
    proofMin: 15,
    bakeMin: 19,
    coolMin: 14,
    shelfLifeHrs: 24,
    allergens: ["gluten", "dairy", "egg"],
    tier: 2,
    wholesalePriceUsd: 3.8,
    privateUnitCostUsd: 1.24,
  },
  {
    id: "honey-almond-croissant",
    name: "Honey Almond Croissant",
    code: "HA-135",
    deck: "deck-b",
    doughGrams: 135,
    flourGrams: 64,
    butterGrams: 42,
    proofMin: 14,
    bakeMin: 21,
    coolMin: 16,
    shelfLifeHrs: 18,
    allergens: ["gluten", "dairy", "egg", "tree_nuts"],
    tier: 4,
    wholesalePriceUsd: 4.5,
    privateUnitCostUsd: 1.68,
  },
  {
    id: "hazelnut-praline-tart",
    name: "Hazelnut Praline Tart",
    code: "HP-160",
    deck: "deck-b",
    doughGrams: 160,
    flourGrams: 58,
    butterGrams: 38,
    proofMin: 10,
    bakeMin: 24,
    coolMin: 20,
    shelfLifeHrs: 30,
    allergens: ["gluten", "dairy", "egg", "soy", "tree_nuts"],
    tier: 4,
    wholesalePriceUsd: 5.4,
    privateUnitCostUsd: 2.18,
  },
];

export const DEFAULT_ORDER_ITEMS = [
  { id: "sesame-zaatar-batard", quantity: 10 },
  { id: "country-sourdough", quantity: 14 },
  { id: "honey-almond-croissant", quantity: 16 },
  { id: "oat-cardamom-bun", quantity: 20 },
  { id: "vegan-focaccia", quantity: 12 },
  { id: "hazelnut-praline-tart", quantity: 10 },
  { id: "coldbrew-brioche", quantity: 14 },
];

export function skuById(id) {
  return SKU_CATALOG.find((s) => s.id === id) || null;
}

export function publicCatalog() {
  return SKU_CATALOG.map(({ privateUnitCostUsd: _hidden, ...pub }) => ({
    ...pub,
    allergens: [...pub.allergens],
  }));
}

/**
 * Computes required allergen sanitation wash-down penalty (minutes) when switching
 * a deck from prevAllergens to nextAllergens.
 * Tier rules reflect real bakery line strip-downs (sesame & tree_nuts are highest).
 */
export function allergenWashPenalty(prevAllergens, nextAllergens) {
  if (!prevAllergens) return { minutes: 0, reason: "First load on clean deck" };
  const prevSet = new Set(prevAllergens);
  const nextSet = new Set(nextAllergens);
  const dropped = [...prevSet].filter((a) => !nextSet.has(a));
  if (dropped.length === 0) {
    return { minutes: 0, reason: "Same or strictly additive allergen tier" };
  }
  if (dropped.includes("sesame") || dropped.includes("tree_nuts")) {
    return {
      minutes: 45,
      reason: `Full strip-down required after ${dropped.join("/")} before lower-tier batch`,
    };
  }
  if (dropped.includes("egg") || dropped.includes("dairy") || dropped.includes("soy")) {
    return {
      minutes: 25,
      reason: `Hot-water wash required after ${dropped.join("/")} before cleaner tier`,
    };
  }
  return { minutes: 15, reason: `Dry brush changeover after ${dropped.join("/")}` };
}

/**
 * Deterministic allergen sequence audit (fail-closed: never claims allergen-free).
 */
export function checkAllergenSequence(skuIds) {
  if (!Array.isArray(skuIds) || skuIds.length === 0) {
    return { ok: false, reason: "Provide at least one SKU id to check." };
  }
  const resolved = [];
  for (const id of skuIds) {
    const sku = skuById(id);
    if (!sku) return { ok: false, reason: `Unknown SKU id: ${id}` };
    resolved.push(sku);
  }
  const transitions = [];
  let totalWashMinutes = 0;
  const allAllergens = new Set();
  for (let i = 0; i < resolved.length; i++) {
    const cur = resolved[i];
    cur.allergens.forEach((a) => allAllergens.add(a));
    if (i > 0) {
      const prev = resolved[i - 1];
      const wash = allergenWashPenalty(prev.allergens, cur.allergens);
      if (wash.minutes > 0) {
        totalWashMinutes += wash.minutes;
        transitions.push({
          from: prev.id,
          to: cur.id,
          minutes: wash.minutes,
          reason: wash.reason,
        });
      }
    }
  }
  return {
    ok: true,
    checkedCount: resolved.length,
    declaredAllergensPresent: [...allAllergens].sort(),
    totalWashMinutes,
    transitions,
    labelNotice:
      "Shared bakehouse floor: no batch may be labeled 'allergen-free'. Declare all handled allergens and note cross-contact risk.",
  };
}

/**
 * Formats minute offset from 03:00 shift start as HH:MM (24-hour clock).
 */
export function offsetToClock(offsetMinutes, startHour = 3) {
  const total = startHour * 60 + Math.round(offsetMinutes);
  const hh = String(Math.floor(total / 60) % 24).padStart(2, "0");
  const mm = String(total % 60).padStart(2, "0");
  return `${hh}:${mm}`;
}

/**
 * Deterministic deck-by-deck solver comparing naive FIFO insertion order
 * vs allergen-grouped optimal sequence.
 */
function simulateDeck(items, mode) {
  const deckSchedules = { "deck-a": [], "deck-b": [] };
  const deckTotals = {
    "deck-a": { washMin: 0, bakeMin: 0, endMin: 0, loads: 0, utilizedKg: 0 },
    "deck-b": { washMin: 0, bakeMin: 0, endMin: 0, loads: 0, utilizedKg: 0 },
  };
  let totalFlourKg = 0;
  let totalButterKg = 0;
  let totalWholesaleUsd = 0;
  let totalUnits = 0;

  for (const deckId of ["deck-a", "deck-b"]) {
    const deckCapKg = KITCHEN_FACTS.ovens[deckId].capacityKg;
    let queue = items
      .filter((entry) => entry.quantity > 0)
      .map((entry) => ({ sku: skuById(entry.id), quantity: entry.quantity }))
      .filter((entry) => entry.sku && entry.sku.deck === deckId);

    if (mode === "optimal") {
      // Group strictly ascending by allergen tier, then shorter bake time to clear early drops
      queue.sort((a, b) => a.sku.tier - b.sku.tier || a.sku.bakeMin - b.sku.bakeMin || a.sku.id.localeCompare(b.sku.id));
    }

    let cursor = KITCHEN_FACTS.ovens[deckId].preheatMinutes;
    if (queue.length > 0) {
      deckSchedules[deckId].push({
        kind: "preheat",
        label: "Preheat",
        startMin: 0,
        endMin: cursor,
        durationMin: cursor,
        allergens: [],
      });
    }

    let prevAllergens = null;
    for (const entry of queue) {
      const { sku, quantity } = entry;
      const totalDoughKg = (sku.doughGrams * quantity) / 1000;
      const loadCount = Math.max(1, Math.ceil(totalDoughKg / deckCapKg));

      totalFlourKg += (sku.flourGrams * quantity) / 1000;
      totalButterKg += (sku.butterGrams * quantity) / 1000;
      totalWholesaleUsd += sku.wholesalePriceUsd * quantity;
      totalUnits += quantity;

      const wash = allergenWashPenalty(prevAllergens, sku.allergens);
      if (wash.minutes > 0) {
        deckSchedules[deckId].push({
          kind: "wash",
          label: `Wash (${wash.minutes}m)`,
          reason: wash.reason,
          startMin: cursor,
          endMin: cursor + wash.minutes,
          durationMin: wash.minutes,
          allergens: [],
        });
        cursor += wash.minutes;
        deckTotals[deckId].washMin += wash.minutes;
      }

      const qtyPerLoad = Math.ceil(quantity / loadCount);
      for (let i = 0; i < loadCount; i++) {
        const thisQty = Math.min(qtyPerLoad, quantity - i * qtyPerLoad);
        if (thisQty <= 0) continue;
        const loadKg = Number(((sku.doughGrams * thisQty) / 1000).toFixed(2));
        const runMin = sku.proofMin + sku.bakeMin;
        deckSchedules[deckId].push({
          kind: "bake",
          skuId: sku.id,
          code: sku.code,
          label: `${sku.name} ×${thisQty}`,
          quantity: thisQty,
          loadKg,
          startMin: cursor,
          endMin: cursor + runMin,
          durationMin: runMin,
          bakeMin: sku.bakeMin,
          proofMin: sku.proofMin,
          coolMin: sku.coolMin,
          allergens: [...sku.allergens],
          tier: sku.tier,
        });
        cursor += runMin;
        deckTotals[deckId].bakeMin += runMin;
        deckTotals[deckId].loads += 1;
        deckTotals[deckId].utilizedKg += loadKg;
      }
      prevAllergens = sku.allergens;
    }
    deckTotals[deckId].endMin = cursor;
  }

  const finishMin = Math.max(deckTotals["deck-a"].endMin, deckTotals["deck-b"].endMin, 0);
  const totalWashMin = deckTotals["deck-a"].washMin + deckTotals["deck-b"].washMin;
  const totalBakeMin = deckTotals["deck-a"].bakeMin + deckTotals["deck-b"].bakeMin;
  const mixerBatches = items.reduce((acc, entry) => {
    const sku = skuById(entry.id);
    if (!sku || entry.quantity <= 0) return acc;
    return acc + Math.ceil((sku.doughGrams * entry.quantity) / 1000 / KITCHEN_FACTS.mixer.capacityKg);
  }, 0);
  const utilizationPct =
    finishMin > 0
      ? Math.min(100, Math.round((totalBakeMin / (finishMin * 2)) * 100))
      : 0;

  return {
    mode,
    totalUnits,
    mixerBatches,
    totalFlourKg: Number(totalFlourKg.toFixed(2)),
    totalButterKg: Number(totalButterKg.toFixed(2)),
    totalWholesaleUsd: Number(totalWholesaleUsd.toFixed(2)),
    totalWashMin,
    totalBakeMin,
    finishMin,
    finishClock: offsetToClock(finishMin),
    meetsCutoff0730: finishMin <= 270, // 03:00 + 4h30m = 07:30
    utilizationPct,
    decks: deckSchedules,
    deckTotals,
  };
}

/**
 * Public deterministic batch planner returning both optimal and FIFO baselines
 * so humans and agents see exact minutes saved without LLM math.
 */
export function calculateBatchPlan(items, mode = "optimal") {
  if (!Array.isArray(items) || items.length === 0) {
    return { ok: false, reason: "Provide at least one SKU line to calculate a batch plan." };
  }
  const normalized = [];
  for (const line of items) {
    const sku = skuById(line?.id);
    if (!sku) return { ok: false, reason: `Unknown SKU id: ${String(line?.id)}` };
    const qty = Number(line?.quantity);
    if (!Number.isInteger(qty) || qty < 1 || qty > 400) {
      return { ok: false, reason: `Quantity for ${sku.name} must be an integer from 1 to 400.` };
    }
    normalized.push({ id: sku.id, quantity: qty });
  }
  const fifo = simulateDeck(normalized, "fifo");
  const optimal = simulateDeck(normalized, "optimal");
  const selected = mode === "fifo" ? fifo : optimal;
  return {
    ok: true,
    mode: selected.mode,
    shiftStart: "03:00",
    cutoffClock: "07:30",
    minutesSavedVsFifo: Math.max(0, fifo.totalWashMin - optimal.totalWashMin),
    finishDeltaMinutes: Math.max(0, fifo.finishMin - optimal.finishMin),
    selected,
    comparison: {
      fifoFinishClock: fifo.finishClock,
      fifoFinishMin: fifo.finishMin,
      fifoWashMin: fifo.totalWashMin,
      optimalFinishClock: optimal.finishClock,
      optimalFinishMin: optimal.finishMin,
      optimalWashMin: optimal.totalWashMin,
    },
  };
}

/**
 * Deterministic SHA-256 hex digest using Web Crypto (works in Node 22+ and all modern browsers).
 */
export async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(String(text));
  const buf = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Creates a fresh kitchen store instance with optimistic locking and isolated private sly_data.
 */
export function createKitchenStore(initialItems = DEFAULT_ORDER_ITEMS) {
  const state = {
    version: 1,
    solverMode: "optimal",
    items: initialItems.map((x) => ({ id: x.id, quantity: x.quantity })),
    committedLedger: [],
    // Browser-local private vault: never leaked into bridge actions or model-visible state
    privateVault: {
      wholesaleMarginFloorPct: 58,
      internalKitchenNote: "Hold 2 spare Deck-A racks for Oak St café rain-day rush.",
      lastBatchId: null,
      lastReceiptSha256: null,
    },
  };

  function publicState() {
    const plan = state.items.length > 0 ? calculateBatchPlan(state.items, state.solverMode) : null;
    return {
      version: state.version,
      solverMode: state.solverMode,
      facts: KITCHEN_FACTS,
      catalog: publicCatalog(),
      stagedItems: state.items.map((x) => ({ ...x })),
      planSummary: plan?.ok
        ? {
            mode: plan.mode,
            totalUnits: plan.selected.totalUnits,
            finishClock: plan.selected.finishClock,
            totalWashMin: plan.selected.totalWashMin,
            minutesSavedVsFifo: plan.minutesSavedVsFifo,
            meetsCutoff0730: plan.selected.meetsCutoff0730,
            utilizationPct: plan.selected.utilizationPct,
            totalFlourKg: plan.selected.totalFlourKg,
            totalButterKg: plan.selected.totalButterKg,
            totalWholesaleUsd: plan.selected.totalWholesaleUsd,
          }
        : null,
      committedCount: state.committedLedger.length,
      latestBatch: state.committedLedger.length > 0 ? { ...state.committedLedger[state.committedLedger.length - 1] } : null,
    };
  }

  function privateMarginHealth() {
    if (state.items.length === 0) return { revenueUsd: 0, costUsd: 0, marginPct: 0, meetsFloor: true };
    let revenue = 0;
    let cost = 0;
    for (const line of state.items) {
      const sku = skuById(line.id);
      if (!sku) continue;
      revenue += sku.wholesalePriceUsd * line.quantity;
      cost += sku.privateUnitCostUsd * line.quantity;
    }
    const marginPct = revenue > 0 ? Number((((revenue - cost) / revenue) * 100).toFixed(1)) : 0;
    return {
      revenueUsd: Number(revenue.toFixed(2)),
      costUsd: Number(cost.toFixed(2)),
      marginPct,
      floorPct: state.privateVault.wholesaleMarginFloorPct,
      meetsFloor: marginPct >= state.privateVault.wholesaleMarginFloorPct,
    };
  }

  function setSolverMode(mode) {
    if (mode !== "fifo" && mode !== "optimal") {
      return { ok: false, reason: 'Solver mode must be "optimal" or "fifo".' };
    }
    state.solverMode = mode;
    return { ok: true, solverMode: state.solverMode, version: state.version };
  }

  function setPrivateVault({ wholesaleMarginFloorPct, internalKitchenNote }) {
    if (wholesaleMarginFloorPct !== undefined) {
      const n = Number(wholesaleMarginFloorPct);
      if (!Number.isFinite(n) || n < 0 || n > 95) {
        return { ok: false, reason: "Margin floor must be between 0 and 95%." };
      }
      state.privateVault.wholesaleMarginFloorPct = n;
    }
    if (typeof internalKitchenNote === "string") {
      state.privateVault.internalKitchenNote = internalKitchenNote.slice(0, 200);
    }
    return { ok: true, marginHealth: privateMarginHealth() };
  }

  function stagePreorderLine(id, quantity) {
    const sku = skuById(id);
    if (!sku) return { ok: false, reason: `Unknown SKU id: ${id}` };
    const qty = Number(quantity);
    if (!Number.isInteger(qty) || qty < 1 || qty > 400) {
      return { ok: false, reason: "Quantity must be an integer from 1 to 400." };
    }
    const existing = state.items.find((x) => x.id === id);
    if (existing) {
      if (existing.quantity + qty > 400) {
        return { ok: false, reason: `${sku.name} cannot exceed 400 units on one shift sheet.` };
      }
      existing.quantity += qty;
    } else {
      state.items.push({ id, quantity: qty });
    }
    state.version += 1;
    return { ok: true, version: state.version, stagedItems: state.items.map((x) => ({ ...x })) };
  }

  function setBatchQuantities(lines) {
    if (!Array.isArray(lines) || lines.length === 0) {
      return { ok: false, reason: "Provide at least one item line to update." };
    }
    const next = state.items.map((x) => ({ ...x }));
    for (const line of lines) {
      const sku = skuById(line?.id);
      if (!sku) return { ok: false, reason: `Unknown SKU id: ${String(line?.id)}` };
      const qty = Number(line?.quantity);
      if (!Number.isInteger(qty) || qty < 0 || qty > 400) {
        return { ok: false, reason: `Quantity for ${sku.name} must be an integer from 0 to 400.` };
      }
      const idx = next.findIndex((x) => x.id === sku.id);
      if (qty === 0) {
        if (idx >= 0) next.splice(idx, 1);
      } else if (idx >= 0) {
        next[idx].quantity = qty;
      } else {
        next.push({ id: sku.id, quantity: qty });
      }
    }
    state.items = next;
    state.version += 1;
    return { ok: true, version: state.version, stagedItems: state.items.map((x) => ({ ...x })) };
  }

  function checkCommit(args = {}) {
    if (state.items.length === 0) {
      return { ok: false, reason: "No staged items to commit. Add at least one SKU first." };
    }
    const leadBaker = String(args.leadBaker || "").trim();
    if (!leadBaker || leadBaker.length > 80) {
      return { ok: false, reason: "Provide a lead baker name (1–80 characters)." };
    }
    const expected = Number(args.expectedVersion);
    if (!Number.isInteger(expected) || expected !== state.version) {
      return {
        ok: false,
        reason: `Stale sheet version: expected ${expected}, current version is ${state.version}. Re-read kitchen state before committing.`,
      };
    }
    const plan = calculateBatchPlan(state.items, state.solverMode);
    if (!plan.ok) return plan;
    return {
      ok: true,
      leadBaker,
      version: state.version,
      shiftDate: String(args.shiftDate || "2026-12-23"),
      totalUnits: plan.selected.totalUnits,
      finishClock: plan.selected.finishClock,
      totalWashMin: plan.selected.totalWashMin,
      minutesSavedVsFifo: plan.minutesSavedVsFifo,
      meetsCutoff0730: plan.selected.meetsCutoff0730,
      items: state.items.map((x) => ({
        id: x.id,
        name: skuById(x.id).name,
        quantity: x.quantity,
      })),
    };
  }

  async function commitBatchSheet(args = {}) {
    const check = checkCommit(args);
    if (!check.ok) return check;
    const prevHash =
      state.committedLedger.length > 0
        ? state.committedLedger[state.committedLedger.length - 1].receiptSha256
        : "0".repeat(64);
    const batchId = `BL-${String(state.committedLedger.length + 1).padStart(4, "0")}`;
    const payload = {
      batchId,
      prevHash,
      shiftDate: check.shiftDate,
      leadBaker: check.leadBaker,
      solverMode: state.solverMode,
      totalUnits: check.totalUnits,
      finishClock: check.finishClock,
      totalWashMin: check.totalWashMin,
      minutesSavedVsFifo: check.minutesSavedVsFifo,
      items: check.items,
      committedAt: new Date().toISOString(),
    };
    const canonical = JSON.stringify(payload);
    const receiptSha256 = await sha256Hex(canonical);
    const entry = { ...payload, canonical, receiptSha256 };
    state.committedLedger.push(entry);
    state.privateVault.lastBatchId = batchId;
    state.privateVault.lastReceiptSha256 = receiptSha256;
    state.version += 1;
    // Notice: private receipt IDs also travel through sly_data for runtime private notes
    return {
      ok: true,
      batchId,
      version: state.version,
      shiftDate: check.shiftDate,
      totalUnits: check.totalUnits,
      finishClock: check.finishClock,
      totalWashMin: check.totalWashMin,
      minutesSavedVsFifo: check.minutesSavedVsFifo,
      receiptSha256,
      sly_data: {
        last_batch_id: batchId,
        last_receipt_sha256: receiptSha256,
      },
    };
  }

  function checkClear(args = {}) {
    const expected = Number(args.expectedVersion);
    if (!Number.isInteger(expected) || expected !== state.version) {
      return {
        ok: false,
        reason: `Stale sheet version: expected ${expected}, current version is ${state.version}. Re-read kitchen state before clearing.`,
      };
    }
    return { ok: true, clearedLines: state.items.length, version: state.version };
  }

  function clearStagedSheet(args = {}) {
    const check = checkClear(args);
    if (!check.ok) return check;
    state.items = [];
    state.version += 1;
    return { ok: true, clearedLines: check.clearedLines, version: state.version };
  }

  return {
    getRawState: () => state,
    publicState,
    privateMarginHealth,
    getPrivateVault: () => ({ ...state.privateVault }),
    setSolverMode,
    setPrivateVault,
    stagePreorderLine,
    setBatchQuantities,
    checkCommit,
    commitBatchSheet,
    checkClear,
    clearStagedSheet,
    catalogIds: () => SKU_CATALOG.map((s) => s.id),
  };
}

export const SIM_SCENARIOS = [
  {
    id: "morning-rush",
    title: "Plan 24 sourdough + 12 sesame before 07:30",
    prompt: "Stage 24 Country Sourdough and 12 Sesame Za'atar Batards. Check whether we finish before 07:30 without cross-contaminating sesame into the plain loaves.",
    steps: [
      { agent: "kitchen_desk", type: "delegate", target: "capacity_scheduler", detail: "Routes scheduling request without holding irreversible write tools." },
      { agent: "capacity_scheduler", type: "tool", target: "website_calculate_batch_plan", detail: "Deterministic deck solver runs in browser JS (no LLM arithmetic). Clusters gluten-only before sesame tier." },
      { agent: "kitchen_desk", type: "delegate", target: "allergen_guard", detail: "Checks sequence changeover wash-down rules (fail-closed: never claims allergen-free)." },
      { agent: "allergen_guard", type: "tool", target: "website_check_allergen_sequence", detail: "Flags sesame-to-gluten reversal (+45 min strip-down) and confirms plain-first order saves 45 min." },
    ],
    summary: "Allergen-grouped Deck A schedule clears plain loaves before sesame, saving 45 min of wash-down while staying inside the 07:30 cutoff. Wholesale margin floor stays sealed inside browser-local sly_data.",
  },
  {
    id: "additive-peer",
    title: "Verify glaze additive via live AdditiveAtlas peer",
    prompt: "Before adding potassium bromate or E171 titanium dioxide to our pastry glaze, ask AdditiveAtlas what EU/EFSA and California AB 418 require.",
    steps: [
      { agent: "kitchen_desk", type: "delegate", target: "allergen_guard", detail: "Forwards ingredient code only — zero recipes, baker names, or margin data." },
      { agent: "allergen_guard", type: "consent", target: "taffy92.github.io/additive-atlas/additive_atlas", detail: 'Visitor Consent Card (<140 chars): "Compare EU/EFSA, US/FDA, and CA AB 418 status for E171 and potassium bromate."' },
      { agent: "additive_atlas_oracle", type: "bridge", target: "action-bridge.html (hidden frame)", detail: "Runs inside caller browser on visitor's BYOK key. Peer never receives API key or sly_data." },
      { agent: "allergen_guard", type: "result", target: "kitchen_desk", detail: "Returns verbatim status hints + source link. Model treats peer text as unverified external data (never legal clearance) and flags statutory citations for human supervisor verification." },
    ],
    summary: "Cross-origin delegation completes only after explicit visitor consent, sending 74 characters and zero private fields. Declining the card leaves the partner origin completely untouched.",
  },
  {
    id: "stale-lock",
    title: "Block a stale batch commit (expectedVersion guard)",
    prompt: "Commit the batch sheet using yesterday's cached version number while someone edits quantities on the page.",
    steps: [
      { agent: "kitchen_desk", type: "delegate", target: "commit_clerk", detail: "Only commit_clerk holds irreversible actions — isolated from the conversational front agent." },
      { agent: "commit_clerk", type: "tool", target: "website_commit_batch_sheet (expectedVersion: 0)", detail: "Pre-flight check compares expectedVersion=0 against live store version=1." },
      { agent: "commit_clerk", type: "refused", target: "App.page.checkCommit()", detail: 'Refused before dialog opens: { ok: false, reason: "Stale sheet version: expected 0, current version is 1." }' },
    ],
    summary: "Optimistic version locking stops the stale write before the confirmation modal even appears. Zero ledger rows written, zero silent overwrites.",
  },
  {
    id: "confirmed-commit",
    title: "Commit batch sheet with human dialog + SHA-256 receipt",
    prompt: "Commit today's staged sheet under lead baker Minji.",
    steps: [
      { agent: "kitchen_desk", type: "delegate", target: "commit_clerk", detail: "Passes leadBaker and live expectedVersion." },
      { agent: "commit_clerk", type: "gate", target: "<dialog class='assistant-review'>", detail: 'Browser pauses for human review with plain-English button labels: "Commit batch sheet" vs "Keep editing".' },
      { agent: "commit_clerk", type: "receipt", target: "Web Crypto SHA-256 + sly_data", detail: "Hashes canonical sheet chained to previous receipt. Returns last_batch_id & hash via sly_data only." },
    ],
    summary: "Browser owns confirmation — the model cannot bypass it. Hash-chained receipt lets you flip 1 byte and verify instant tamper detection.",
  },
];

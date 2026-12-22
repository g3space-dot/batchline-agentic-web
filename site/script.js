// Main interactive UI controller for BatchLine Kitchen.
// Shares ONE page object (globalThis.__BATCHLINE_PAGE__) between visible buttons/forms
// and site-actions.js so humans and agents always hit the same deterministic rules.

import {
  SKU_CATALOG,
  DEFAULT_ORDER_ITEMS,
  SIM_SCENARIOS,
  calculateBatchPlan,
  checkAllergenSequence,
  createKitchenStore,
  offsetToClock,
  sha256Hex,
} from "./domain.js";
import { auditContracts, renderBadgeSvg, formatMarkdownSummary } from "./vendor/oaw-action-check-core.mjs";
import { registerActions as registerSiteActions } from "./site-actions.js";
import { registerActions as registerBridgeActions } from "./bridge/bridge-actions.js";

const store = createKitchenStore(DEFAULT_ORDER_ITEMS);
let activeSimId = SIM_SCENARIOS[0].id;
let lastAuditReport = null;
let lastAuditBadgeSvg = "";
let toastTimer = null;

function esc(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function showBanner(msg, isError = false) {
  const el = document.querySelector("#page-feedback");
  if (!el) return;
  el.textContent = msg;
  el.className = isError ? "chip chip-danger" : "chip chip-ok";
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.hidden = true;
  }, 5500);
}

// Authoritative page object shared by UI events and site-actions.js
export const App = {
  page: {
    getState: () => store.publicState(),
    calculatePlan: (items, mode) => calculateBatchPlan(items, mode),
    checkAllergens: (skuIds) => checkAllergenSequence(skuIds),
    stageLine: (id, quantity) => {
      const res = store.stagePreorderLine(id, quantity);
      renderAll();
      return res;
    },
    setQuantities: (items) => {
      const res = store.setBatchQuantities(items);
      renderAll();
      return res;
    },
    checkCommit: (args) => store.checkCommit(args),
    commitSheet: async (args) => {
      const res = await store.commitBatchSheet(args);
      renderAll();
      return res;
    },
    checkClear: (args) => store.checkClear(args),
    clearSheet: (args) => {
      const res = store.clearStagedSheet(args);
      renderAll();
      return res;
    },
    catalogIds: () => store.catalogIds(),
  },
};

globalThis.__BATCHLINE_PAGE__ = App.page;

function getQuantityMap() {
  const map = new Map();
  for (const line of store.getRawState().items) {
    map.set(line.id, line.quantity);
  }
  return map;
}

function renderHeroKpis(plan) {
  const verPill = document.querySelector("#version-pill");
  if (verPill) verPill.textContent = `sheet v${store.getRawState().version}`;

  const finishEl = document.querySelector("#kpi-finish");
  const finishNote = document.querySelector("#kpi-finish-note");
  const savedEl = document.querySelector("#kpi-saved");
  const savedNote = document.querySelector("#kpi-saved-note");
  const utilEl = document.querySelector("#kpi-util");
  const utilNote = document.querySelector("#kpi-util-note");
  const vaultEl = document.querySelector("#kpi-vault");
  const vaultNote = document.querySelector("#kpi-vault-note");

  if (!plan || !plan.ok) {
    if (finishEl) finishEl.textContent = "--:--";
    if (finishNote) finishNote.textContent = "Add at least one SKU to schedule";
    if (savedEl) savedEl.textContent = "0 min";
    if (savedNote) savedNote.textContent = "No active batch queue";
    if (utilEl) utilEl.textContent = "0%";
    if (utilNote) utilNote.textContent = "Deck A + B idle";
  } else {
    const sel = plan.selected;
    if (finishEl) finishEl.textContent = sel.finishClock;
    if (finishNote) {
      finishNote.textContent = sel.meetsCutoff0730
        ? `Meets 07:30 cutoff (FIFO: ${plan.comparison.fifoFinishClock})`
        : `Past 07:30 cutoff — trim loads (FIFO: ${plan.comparison.fifoFinishClock})`;
    }
    if (savedEl) savedEl.textContent = `${plan.minutesSavedVsFifo} min`;
    if (savedNote) {
      savedNote.textContent = `Wash resets: optimal ${plan.comparison.optimalWashMin}m vs FIFO ${plan.comparison.fifoWashMin}m`;
    }
    if (utilEl) utilEl.textContent = `${sel.utilizationPct}%`;
    if (utilNote) utilNote.textContent = `${sel.totalUnits} units · ${sel.mixerBatches} mixer batch(es)`;
  }

  const mh = store.privateMarginHealth();
  if (vaultEl) vaultEl.textContent = `${mh.marginPct.toFixed(1)}%`;
  if (vaultNote) {
    vaultNote.textContent = mh.meetsFloor
      ? `Meets ${mh.floorPct}% floor · Locked in sly_data`
      : `Below ${mh.floorPct}% floor · Locked in sly_data`;
  }
}

function renderSkuList() {
  const container = document.querySelector("#sku-list");
  if (!container) return;
  const qtyMap = getQuantityMap();
  container.innerHTML = SKU_CATALOG.map((sku) => {
    const qty = qtyMap.get(sku.id) || 0;
    const deckLabel = sku.deck === "deck-a" ? "Deck A · 240°C" : "Deck B · 190°C";
    const allergenBadges = sku.allergens
      .map((a) => {
        const high = a === "sesame" || a === "tree_nuts";
        return `<span class="allergen-tag${high ? " high" : ""}">${esc(a)}</span>`;
      })
      .join("");
    return `
      <div class="sku-row" data-sku="${esc(sku.id)}">
        <div>
          <div class="sku-title">
            <span class="chip">${esc(sku.code)}</span>
            <span>${esc(sku.name)}</span>
          </div>
          <div class="sku-meta">
            <span>${esc(deckLabel)}</span>
            <span>·</span>
            <span>${sku.doughGrams}g</span>
            <span>·</span>
            <span>${sku.proofMin + sku.bakeMin}m run</span>
            <span>·</span>
            <span>${sku.shelfLifeHrs}h shelf</span>
            ${allergenBadges}
          </div>
        </div>
        <div class="stepper" aria-label="Quantity for ${esc(sku.name)}">
          <button type="button" data-action="dec" data-id="${esc(sku.id)}" aria-label="Decrease ${esc(sku.name)}">−</button>
          <input type="number" min="0" max="400" step="1" value="${qty}" data-action="set" data-id="${esc(sku.id)}" aria-label="${esc(sku.name)} quantity">
          <button type="button" data-action="inc" data-id="${esc(sku.id)}" aria-label="Increase ${esc(sku.name)}">+</button>
        </div>
      </div>`;
  }).join("");
}

function renderGanttSvg(plan) {
  const box = document.querySelector("#gantt-box");
  if (!box) return;
  if (!plan || !plan.ok) {
    box.innerHTML = `<div class="notice-bar">Stage at least one SKU on the left to compute Deck A and Deck B oven timelines.</div>`;
    return;
  }
  const sel = plan.selected;
  const maxMin = Math.max(300, Math.ceil(Math.max(plan.comparison.fifoFinishMin, sel.finishMin, 270) / 30) * 30);
  const width = 680;
  const leftPad = 82;
  const rightPad = 18;
  const plotW = width - leftPad - rightPad;
  const scaleX = (m) => leftPad + (m / maxMin) * plotW;

  const ticks = [];
  for (let m = 0; m <= maxMin; m += 60) {
    const x = scaleX(m);
    ticks.push(
      `<line x1="${x}" y1="24" x2="${x}" y2="146" stroke="#e5e7ed" stroke-width="1"/>` +
        `<text x="${x}" y="16" font-size="11" fill="#646872" text-anchor="middle" font-family="Cascadia Mono, Consolas, monospace">${offsetToClock(m)}</text>`
    );
  }

  const cutoffX = scaleX(270);
  const rows = [
    { id: "deck-a", label: "Deck A", sub: "240°C", y: 38 },
    { id: "deck-b", label: "Deck B", sub: "190°C", y: 94 },
  ];

  const barParts = [];
  for (const row of rows) {
    barParts.push(
      `<text x="6" y="${row.y + 18}" font-size="12" font-weight="600" fill="#121317" font-family="Segoe UI, system-ui, sans-serif">${row.label}</text>` +
        `<text x="6" y="${row.y + 32}" font-size="11" fill="#646872" font-family="Cascadia Mono, Consolas, monospace">${row.sub}</text>` +
        `<rect x="${leftPad}" y="${row.y}" width="${plotW}" height="38" rx="8" fill="#f3f5f9"/>`
    );
    for (const seg of sel.decks[row.id]) {
      const x = scaleX(seg.startMin);
      const w = Math.max(4, scaleX(seg.endMin) - x);
      let fill = "#121317";
      let textFill = "#ffffff";
      if (seg.kind === "preheat") {
        fill = "#dde1ea";
        textFill = "#45474d";
      } else if (seg.kind === "wash") {
        fill = "#6a3133";
        textFill = "#ffffff";
      } else if (seg.tier >= 3) {
        fill = "#4a372c";
        textFill = "#ffffff";
      }
      const titleText = `${seg.label} · ${offsetToClock(seg.startMin)}–${offsetToClock(seg.endMin)} (${seg.durationMin}m)${seg.reason ? " — " + seg.reason : ""}`;
      const shortLabel =
        seg.kind === "wash"
          ? w > 52 ? `${seg.durationMin}m wash` : w > 24 ? `${seg.durationMin}m` : "W"
          : seg.kind === "preheat"
            ? w > 52 ? "Preheat" : ""
            : w > 54 ? (seg.code || seg.label.slice(0, 7)) : "";
      barParts.push(
        `<g><title>${esc(titleText)}</title>` +
          `<rect x="${x}" y="${row.y + 3}" width="${w}" height="32" rx="6" fill="${fill}"/>` +
          (shortLabel
            ? `<text x="${x + w / 2}" y="${row.y + 23}" font-size="11" fill="${textFill}" text-anchor="middle" font-family="Cascadia Mono, Consolas, monospace">${esc(shortLabel)}</text>`
            : "") +
          `</g>`
      );
    }
  }

  box.innerHTML = `
    <svg viewBox="0 0 ${width} 166" width="100%" role="img" aria-label="Oven Deck A and Deck B production schedule from 03:00">
      ${ticks.join("")}
      ${barParts.join("")}
      <line x1="${cutoffX}" y1="22" x2="${cutoffX}" y2="148" stroke="#6a3133" stroke-width="1.5" stroke-dasharray="4 3"/>
      <text x="${cutoffX}" y="160" font-size="11" fill="#6a3133" font-weight="600" text-anchor="middle" font-family="Cascadia Mono, Consolas, monospace">07:30 Cutoff</text>
    </svg>`;
}

function renderScheduleDetails(plan) {
  const modeOptimal = document.querySelector("#mode-optimal");
  const modeFifo = document.querySelector("#mode-fifo");
  const mode = store.getRawState().solverMode;
  modeOptimal?.classList.toggle("active", mode === "optimal");
  modeFifo?.classList.toggle("active", mode === "fifo");

  const statsEl = document.querySelector("#schedule-stats");
  const transEl = document.querySelector("#wash-transitions");
  if (!plan || !plan.ok) {
    if (statsEl) statsEl.innerHTML = "";
    if (transEl) transEl.innerHTML = `<li>No staged items.</li>`;
    return;
  }
  const s = plan.selected;
  if (statsEl) {
    statsEl.innerHTML = `
      <div class="mini-stat"><span>Flour burn</span><strong>${s.totalFlourKg.toFixed(1)} kg</strong></div>
      <div class="mini-stat"><span>Butter burn</span><strong>${s.totalButterKg.toFixed(1)} kg</strong></div>
      <div class="mini-stat"><span>Wash resets</span><strong>${s.totalWashMin} min</strong></div>
      <div class="mini-stat"><span>Order value</span><strong>$${s.totalWholesaleUsd.toFixed(2)}</strong></div>`;
  }
  const washes = [];
  for (const deckId of ["deck-a", "deck-b"]) {
    for (const seg of s.decks[deckId]) {
      if (seg.kind === "wash") {
        washes.push(`${deckId.toUpperCase()}: ${seg.durationMin} min — ${seg.reason}`);
      }
    }
  }
  if (transEl) {
    transEl.innerHTML = washes.length
      ? washes.map((w) => `<li>${esc(w)}</li>`).join("")
      : `<li>Zero mid-shift wash-down resets needed on either deck.</li>`;
  }
}

function renderPrivacyXray() {
  const mh = store.privateMarginHealth();
  const vault = store.getPrivateVault();
  const pubOut = document.querySelector("#xray-public");
  const privOut = document.querySelector("#xray-private");
  const marginBadge = document.querySelector("#margin-status-badge");

  if (marginBadge) {
    marginBadge.textContent = mh.meetsFloor ? `MEETS FLOOR (${mh.marginPct}%)` : `BELOW FLOOR (${mh.marginPct}%)`;
    marginBadge.className = mh.meetsFloor ? "chip chip-ok" : "chip chip-danger";
  }

  if (pubOut) {
    const pub = store.publicState();
    pubOut.textContent = JSON.stringify(
      {
        version: pub.version,
        solverMode: pub.solverMode,
        stagedCount: pub.stagedItems.length,
        planSummary: pub.planSummary,
        partnerRequestPreview:
          "Compare EU/EFSA, US/FDA, and CA AB 418 status for E171 and potassium bromate.",
      },
      null,
      2
    );
  }
  if (privOut) {
    privOut.textContent = JSON.stringify(
      {
        wholesaleMarginFloorPct: vault.wholesaleMarginFloorPct,
        computedCostUsd: mh.costUsd,
        computedMarginPct: mh.marginPct,
        internalKitchenNote: vault.internalKitchenNote,
        lastBatchId: vault.lastBatchId,
        lastReceiptSha256: vault.lastReceiptSha256
          ? vault.lastReceiptSha256.slice(0, 18) + "..."
          : null,
      },
      null,
      2
    );
  }
}

function renderLedger() {
  const listEl = document.querySelector("#ledger-list");
  if (!listEl) return;
  const ledger = store.getRawState().committedLedger;
  if (ledger.length === 0) {
    listEl.innerHTML = `<div class="notice-bar">No batch sheets committed yet. Enter a lead baker name and commit to test the human confirmation modal + Web Crypto SHA-256 chain.</div>`;
    return;
  }
  listEl.innerHTML = ledger
    .map(
      (entry, idx) => `
      <div class="receipt-card" data-receipt-idx="${idx}">
        <div class="receipt-top">
          <div>
            <span class="chip chip-dark">${esc(entry.batchId)}</span>
            <strong>${esc(entry.leadBaker)}</strong> · ${entry.totalUnits} units · finish ${esc(entry.finishClock)}
          </div>
          <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
            <span class="chip chip-ok" id="verify-status-${idx}">SHA-256 READY</span>
            <button type="button" class="btn btn-sm" data-verify-idx="${idx}">Verify</button>
            <button type="button" class="btn btn-sm btn-danger" data-tamper-idx="${idx}">Tamper 1 byte</button>
          </div>
        </div>
        <div class="receipt-hash">hash: ${esc(entry.receiptSha256)}</div>
      </div>`
    )
    .join("");
}

function renderSimulator() {
  const cardsEl = document.querySelector("#sim-cards");
  const detailEl = document.querySelector("#sim-detail");
  if (!cardsEl || !detailEl) return;

  cardsEl.innerHTML = SIM_SCENARIOS.map(
    (s) => `
      <button type="button" class="sim-card${s.id === activeSimId ? " active" : ""}" data-sim-id="${esc(s.id)}">
        <div class="sim-card-title">${esc(s.title)}</div>
        <div class="sim-card-sub">${s.steps.length} trace steps</div>
      </button>`
  ).join("");

  const scenario = SIM_SCENARIOS.find((s) => s.id === activeSimId) || SIM_SCENARIOS[0];
  detailEl.innerHTML = `
    <div class="audit-head-row">
      <div>
        <span class="chip chip-accent">Simulated Offline Replay · Zero Key</span>
        <strong style="margin-left:8px">${esc(scenario.prompt)}</strong>
      </div>
    </div>
    <div class="trace-steps">
      ${scenario.steps
        .map(
          (st, i) => `
        <div class="trace-step">
          <div>
            <span class="chip${st.type === "refused" ? " chip-danger" : st.type === "consent" || st.type === "gate" ? " chip-accent" : " chip-dark"}">${i + 1}. ${esc(st.agent)}</span>
            <div style="margin-top:4px;font-family:var(--font-mono);font-size:12px;color:var(--ink-3)">${esc(st.type)}</div>
          </div>
          <div>
            <strong style="font-family:var(--font-mono);font-size:12.5px">${esc(st.target)}</strong>
            <div style="color:var(--ink-2);font-size:12.5px;margin-top:2px">${esc(st.detail)}</div>
          </div>
        </div>`
        )
        .join("")}
    </div>
    <div class="notice-bar"><strong>Outcome:</strong> ${esc(scenario.summary)}</div>`;
}

async function runInBrowserActionCheck() {
  const statusEl = document.querySelector("#audit-summary");
  const tbody = document.querySelector("#audit-tbody");
  const badgeEl = document.querySelector("#audit-badge-slot");
  if (!tbody || !statusEl) return;

  try {
    const manifestRes = await fetch("./agent-manifest.json");
    const manifest = await manifestRes.json();
    const netRes = await fetch(manifest.networks[0].hocon);
    const network = await netRes.json();

    const siteActions = [];
    registerSiteActions({ register: (d) => siteActions.push(d) });
    const bridgeActions = [];
    registerBridgeActions({ register: (d) => bridgeActions.push(d) });

    const canary = "OAW_PRIVATE_CANARY_9842";
    const canaryChecks = [];
    for (const act of siteActions) {
      if (act.effect !== "read" || (act.inputSchema?.required || []).length > 0) continue;
      const out = await act.execute({}, { slyData: { secret: canary } });
      const { sly_data: _ignored, ...visible } = out && typeof out === "object" ? out : {};
      const leakFound = JSON.stringify(visible).includes(canary) || JSON.stringify(visible).includes("wholesaleMarginFloorPct");
      canaryChecks.push({ action: act.name, leakFound });
    }

    lastAuditReport = auditContracts({ manifest, network, siteActions, bridgeActions, canaryChecks });
    lastAuditBadgeSvg = renderBadgeSvg(lastAuditReport);

    statusEl.textContent = `${lastAuditReport.overall} · ${lastAuditReport.score}/100 (${lastAuditReport.counts.pass} pass, ${lastAuditReport.counts.warn} warn, ${lastAuditReport.counts.fail} fail)`;
    statusEl.className = lastAuditReport.overall === "PASS" ? "chip chip-ok" : "chip chip-danger";

    if (badgeEl) badgeEl.innerHTML = lastAuditBadgeSvg;

    tbody.innerHTML = lastAuditReport.rules
      .map((r) => {
        const cls = r.status === "pass" ? "chip-ok" : r.status === "fail" ? "chip-danger" : "chip-accent";
        return `
          <tr>
            <td><span class="chip">${esc(r.code)}</span></td>
            <td><strong>${esc(r.title)}</strong><div style="font-family:var(--font-mono);font-size:12px;color:var(--ink-3)">${esc(r.id)}</div></td>
            <td><span class="chip ${cls}">${esc(r.status.toUpperCase())}</span></td>
            <td>${esc(r.detail)}</td>
          </tr>`;
      })
      .join("");
  } catch (err) {
    statusEl.textContent = `Could not run Action Check: ${err.message}`;
    statusEl.className = "chip chip-danger";
  }
}

function renderAll() {
  const st = store.getRawState();
  const plan = st.items.length > 0 ? calculateBatchPlan(st.items, st.solverMode) : null;
  renderHeroKpis(plan);
  renderSkuList();
  renderGanttSvg(plan);
  renderScheduleDetails(plan);
  renderPrivacyXray();
  renderLedger();
  renderSimulator();
}

function bindEvents() {
  document.querySelector("#sku-list")?.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-action]");
    if (!btn) return;
    const id = btn.dataset.id;
    const qty = getQuantityMap().get(id) || 0;
    const next = btn.dataset.action === "inc" ? Math.min(400, qty + 2) : Math.max(0, qty - 2);
    App.page.setQuantities([{ id, quantity: next }]);
  });

  document.querySelector("#sku-list")?.addEventListener("change", (e) => {
    const input = e.target.closest('input[data-action="set"]');
    if (!input) return;
    const id = input.dataset.id;
    const parsed = Math.max(0, Math.min(400, Math.round(Number(input.value) || 0)));
    App.page.setQuantities([{ id, quantity: parsed }]);
  });

  document.querySelector("#mode-optimal")?.addEventListener("click", () => {
    store.setSolverMode("optimal");
    renderAll();
  });

  document.querySelector("#mode-fifo")?.addEventListener("click", () => {
    store.setSolverMode("fifo");
    renderAll();
  });

  document.querySelector("#btn-reset-default")?.addEventListener("click", () => {
    const resetLines = SKU_CATALOG.map((sku) => {
      const def = DEFAULT_ORDER_ITEMS.find((d) => d.id === sku.id);
      return { id: sku.id, quantity: def ? def.quantity : 0 };
    });
    App.page.setQuantities(resetLines);
    showBanner("Restored default morning shift quantities.");
  });

  document.querySelector("#btn-update-vault")?.addEventListener("click", () => {
    const floor = document.querySelector("#vault-floor")?.value;
    const note = document.querySelector("#vault-note")?.value || "";
    const res = store.setPrivateVault({ wholesaleMarginFloorPct: Number(floor), internalKitchenNote: note });
    if (!res.ok) {
      showBanner(res.reason, true);
      return;
    }
    renderHeroKpis(store.getRawState().items.length ? calculateBatchPlan(store.getRawState().items, store.getRawState().solverMode) : null);
    renderPrivacyXray();
    showBanner("Updated browser-local sly_data vault. Outbound payload unchanged.");
  });

  document.querySelector("#btn-commit-sheet")?.addEventListener("click", async () => {
    const baker = (document.querySelector("#lead-baker")?.value || "").trim();
    const args = {
      leadBaker: baker || "Minji",
      shiftDate: "2026-12-23",
      expectedVersion: store.getRawState().version,
    };
    try {
      const confirmed = await globalThis.__BATCHLINE_DIALOG__("commit_batch_sheet", args);
      if (!confirmed) {
        showBanner("Commit declined — sheet remains editable.");
        return;
      }
      const res = await App.page.commitSheet(args);
      if (!res.ok) {
        showBanner(res.reason, true);
        return;
      }
      showBanner(`Committed ${res.batchId} with SHA-256 receipt.`);
    } catch (err) {
      showBanner(err.message, true);
    }
  });

  document.querySelector("#btn-clear-sheet")?.addEventListener("click", async () => {
    const args = { expectedVersion: store.getRawState().version };
    try {
      const confirmed = await globalThis.__BATCHLINE_DIALOG__("clear_staged_sheet", args);
      if (!confirmed) {
        showBanner("Clear declined — staged lines kept.");
        return;
      }
      const res = App.page.clearSheet(args);
      if (!res.ok) showBanner(res.reason, true);
      else showBanner(`Cleared ${res.clearedLines} staged line(s).`);
    } catch (err) {
      showBanner(err.message, true);
    }
  });

  document.querySelector("#btn-export-ledger")?.addEventListener("click", () => {
    const data = JSON.stringify(store.getRawState().committedLedger, null, 2);
    const blob = new Blob([data], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "batchline-ledger-receipts.json";
    a.click();
    URL.revokeObjectURL(url);
    showBanner("Exported local SHA-256 ledger JSON.");
  });

  document.querySelector("#ledger-list")?.addEventListener("click", async (e) => {
    const verifyBtn = e.target.closest("button[data-verify-idx]");
    if (verifyBtn) {
      const idx = Number(verifyBtn.dataset.verifyIdx);
      const entry = store.getRawState().committedLedger[idx];
      const chip = document.querySelector(`#verify-status-${idx}`);
      if (!entry || !chip) return;
      const digest = await sha256Hex(entry.canonical);
      const ok = digest === entry.receiptSha256;
      chip.textContent = ok ? "VERIFIED INTACT" : "TAMPER DETECTED";
      chip.className = ok ? "chip chip-ok" : "chip chip-danger";
      return;
    }
    const tamperBtn = e.target.closest("button[data-tamper-idx]");
    if (tamperBtn) {
      const idx = Number(tamperBtn.dataset.tamperIdx);
      const entry = store.getRawState().committedLedger[idx];
      if (!entry) return;
      entry.canonical = entry.canonical.replace('"totalUnits":', '"totalUnits":999');
      const chip = document.querySelector(`#verify-status-${idx}`);
      if (chip) {
        const digest = await sha256Hex(entry.canonical);
        chip.textContent = digest === entry.receiptSha256 ? "VERIFIED INTACT" : "TAMPER DETECTED";
        chip.className = digest === entry.receiptSha256 ? "chip chip-ok" : "chip chip-danger";
      }
      showBanner("Flipped bytes in canonical receipt payload — verify status updated.");
    }
  });

  document.querySelector("#sim-cards")?.addEventListener("click", (e) => {
    const card = e.target.closest("button[data-sim-id]");
    if (!card) return;
    activeSimId = card.dataset.simId;
    renderSimulator();
  });

  document.querySelector("#btn-rerun-audit")?.addEventListener("click", () => {
    void runInBrowserActionCheck();
  });

  document.querySelector("#btn-copy-badge")?.addEventListener("click", async () => {
    if (!lastAuditBadgeSvg) return;
    try {
      await navigator.clipboard.writeText(lastAuditBadgeSvg);
      showBanner("Copied inline SVG badge markup.");
    } catch {
      showBanner("Clipboard blocked — badge SVG is available in community_tool/badge.svg.");
    }
  });

  document.querySelector("#btn-copy-md")?.addEventListener("click", async () => {
    if (!lastAuditReport) return;
    try {
      await navigator.clipboard.writeText(formatMarkdownSummary(lastAuditReport));
      showBanner("Copied Markdown audit table.");
    } catch {
      showBanner("Clipboard blocked in this browser context.");
    }
  });
}

window.addEventListener("DOMContentLoaded", () => {
  renderAll();
  bindEvents();
  void runInBrowserActionCheck();
});

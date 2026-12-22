// Boots the unmodified Open Agentic Web browser runtime inside #agent-app.
// Owns custom human-readable confirmation dialogs for irreversible actions
// (commit_batch_sheet, clear_staged_sheet) and consent-card accessibility focus.

import { ChatFollow } from "./chat-follow.js";
import { SKU_CATALOG } from "./domain.js";

export class AssistantMount {
  static GREETING =
    "I can plan your morning deck-oven schedule, audit allergen wash-down sequences, ask AdditiveAtlas about food additive rules (after your consent), stage pre-order lines, and hand off batch commits to commit_clerk. I never see your private unit costs or margin floor.";

  static DIALOGS = {
    commit_batch_sheet: {
      title: "Commit this batch sheet to the ledger?",
      sentence:
        "This writes a SHA-256 hash-chained batch receipt to the local demo ledger. Committed entries cannot be edited in place.",
      confirm: "Commit batch sheet",
      decline: "Keep editing",
    },
    clear_staged_sheet: {
      title: "Clear all staged shift lines?",
      sentence:
        "This removes every staged SKU line from the current morning shift sheet. You can re-add items afterward, but the current draft counts will be cleared.",
      confirm: "Clear staged lines",
      decline: "Keep staged lines",
    },
  };

  static async start() {
    const status = document.querySelector("#assistant-status");
    const siteBase = new URL("./", import.meta.url).href;
    try {
      const { boot } = await import("./runtime/index.js");
      const booted = await boot("#agent-app", {
        originUrl: siteBase,
        sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
      });
      AssistantMount.engine = booted.engine;
      AssistantMount.defaultReview = booted.engine.onActionConfirm;
      booted.engine.onActionConfirm = AssistantMount.review;
      AssistantMount.defaultConsent = booted.engine.onConsent;
      booted.engine.onConsent = AssistantMount.consent;
      ChatFollow.start(document.querySelector("#agent-app"));
      const needsKey = AssistantMount.needsKey(booted.engine);
      if (status) {
        status.textContent = needsKey
          ? "Live runtime loaded. Add an Otari or BYOK key in AI model settings below, or explore the zero-key workbench and offline simulation above."
          : "Live runtime connected to BatchLine Kitchen.";
      }
      if (!needsKey) {
        AssistantMount.greet();
      }
      return booted.engine;
    } catch (error) {
      if (status) {
        status.textContent =
          "The live agent runtime could not load. The production workbench, offline simulator, and Action Check lab remain usable.";
      }
      console.error("Assistant startup failed", error);
      return null;
    }
  }

  static needsKey(engine) {
    return !engine.mockLLM && !engine.publisherFundedLLM && (!engine.byokKey || engine.byokKey === "demo");
  }

  static greet() {
    const first = document.querySelector("#ns-msgs .ns-msg.bot");
    if (first) {
      first.textContent = AssistantMount.GREETING;
    }
  }

  static async review(items) {
    let confirmed = false;
    const pageOrigin = new URL(document.URL).origin;
    if (items.length > 1) {
      for (const item of items) {
        if (item.origin === pageOrigin && Object.hasOwn(AssistantMount.DIALOGS, item.action)) {
          throw new Error(
            `Nothing ran. "${AssistantMount.DIALOGS[item.action].confirm}" requires its own dedicated confirmation dialog.`
          );
        }
      }
    }
    const own = items.length === 1 && items[0].origin === pageOrigin;
    if (own && Object.hasOwn(AssistantMount.DIALOGS, items[0].action)) {
      const content = AssistantMount.dialogContent(items[0]);
      if (content.refusal) {
        throw new Error(content.refusal);
      }
      confirmed = await new Promise((resolve) => AssistantMount.openDialog(content, resolve));
    } else {
      confirmed = await AssistantMount.defaultReview(items);
    }
    AssistantMount.keepFocusInChat();
    return confirmed;
  }

  static async consent(info) {
    const answer = AssistantMount.defaultConsent(info);
    AssistantMount.focusConsentCard();
    const decision = await answer;
    AssistantMount.keepFocusInChat();
    return decision;
  }

  static focusConsentCard() {
    const cards = document.querySelectorAll("#ns-msgs .ns-consent");
    const card = cards[cards.length - 1];
    const title = card ? card.querySelector(".ns-consent-title") : null;
    if (!title) return;
    card.setAttribute("role", "group");
    card.setAttribute("aria-label", title.textContent);
    const active = document.activeElement;
    if (active && active !== document.body && !active.closest("#agent-app")) return;
    title.tabIndex = -1;
    title.focus();
  }

  static dialogContent(item) {
    let details = {};
    try {
      details = AssistantMount.reviewDetails(item.action, item.arguments) || {};
    } catch (error) {
      console.error("Could not build review details", error);
    }
    return {
      ...AssistantMount.DIALOGS[item.action],
      details,
      refusal: details.refusal,
      exact: `${item.action} on ${item.origin} (${item.effect})\n${JSON.stringify(item.arguments, null, 2)}`,
    };
  }

  static reviewDetails(action, args) {
    const page = globalThis.__BATCHLINE_PAGE__;
    if (!page) return {};
    if (action === "commit_batch_sheet") {
      const check = page.checkCommit(args);
      if (!check.ok) return { refusal: check.reason };
      const lines = check.items.map((x) => `${x.quantity} × ${x.name}`);
      return {
        "Lead baker": check.leadBaker,
        "Shift date": check.shiftDate,
        "Sheet version": `v${check.version}`,
        "Total units": String(check.totalUnits),
        "Items": lines.join(", "),
        "Finish clock": `${check.finishClock} (${check.meetsCutoff0730 ? "meets 07:30 cutoff" : "past 07:30 cutoff"})`,
        "Wash-down penalty": `${check.totalWashMin} min (saved ${check.minutesSavedVsFifo} min vs FIFO)`,
      };
    }
    if (action === "clear_staged_sheet") {
      const check = page.checkClear(args);
      if (!check.ok) return { refusal: check.reason };
      return {
        "Sheet version": `v${check.version}`,
        "Lines to remove": String(check.clearedLines),
        "Catalog SKUs intact": String(SKU_CATALOG.length),
      };
    }
    return {};
  }

  static openDialog(content, resolve) {
    const dialog = document.createElement("dialog");
    dialog.className = "assistant-review";
    dialog.setAttribute("aria-labelledby", "assistant-review-title");

    const heading = document.createElement("h2");
    heading.id = "assistant-review-title";
    heading.textContent = content.title;
    heading.tabIndex = -1;
    heading.autofocus = true;

    const sentence = document.createElement("p");
    sentence.textContent = content.sentence;
    dialog.append(heading, sentence);

    const exact = document.createElement("details");
    const exactLabel = document.createElement("summary");
    exactLabel.textContent = "Technical details";
    const exactText = document.createElement("pre");
    exactText.textContent = content.exact;
    exact.append(exactLabel, exactText);

    const entries = Object.entries(content.details || {});
    if (entries.length) {
      const list = document.createElement("dl");
      for (const [label, value] of entries) {
        const term = document.createElement("dt");
        term.textContent = label;
        const dd = document.createElement("dd");
        dd.textContent = String(value);
        list.append(term, dd);
      }
      dialog.append(list);
    } else {
      exact.open = true;
    }

    const actionsRow = document.createElement("div");
    actionsRow.className = "assistant-review-actions";

    const confirmButton = document.createElement("button");
    confirmButton.type = "button";
    confirmButton.className = "assistant-confirm";
    confirmButton.textContent = content.confirm;
    confirmButton.addEventListener("click", () => dialog.close("confirm"));

    const declineButton = document.createElement("button");
    declineButton.type = "button";
    declineButton.className = "assistant-decline";
    declineButton.textContent = content.decline;
    declineButton.addEventListener("click", () => dialog.close("decline"));

    actionsRow.append(confirmButton, declineButton);
    dialog.addEventListener("close", () => {
      dialog.remove();
      resolve(dialog.returnValue === "confirm");
    });
    dialog.append(exact, actionsRow);
    document.body.append(dialog);
    dialog.showModal();
  }

  static keepFocusInChat() {
    if (document.activeElement === document.body || document.activeElement === null) {
      document.querySelector("#ns-input")?.focus();
    }
  }
}

// Expose dialog opener so page-level Commit / Clear buttons reuse the exact same confirmation modal.
globalThis.__BATCHLINE_DIALOG__ = (action, args) =>
  new Promise((resolve, reject) => {
    const content = AssistantMount.dialogContent({
      action,
      origin: new URL(document.URL).origin,
      effect: "irreversible",
      arguments: args,
    });
    if (content.refusal) {
      reject(new Error(content.refusal));
      return;
    }
    AssistantMount.openDialog(content, resolve);
  });

if (typeof window !== "undefined") {
  window.addEventListener("DOMContentLoaded", () => {
    // Allow script.js module to attach __BATCHLINE_PAGE__ before boot resolves actions
    queueMicrotask(() => {
      void AssistantMount.start();
    });
  });
}

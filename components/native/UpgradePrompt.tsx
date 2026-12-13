"use client";

// Inline free-tier upgrade prompt (strat-2026-12-05-685b2767). Rendered in
// the tool panel when requestAiGeneration() reports the month's free AI
// generations are used up. Paid plans are open now, so the button goes
// straight to Pro checkout.
//
// The playbook's offer moment: a prominent offer card, the same visual
// treatment as DeckPanel's result-moment paywall card (paywall-card), never
// a small outlined link. Exactly one paid choice per state: DeckPanel hides
// the result-moment card while this prompt shows.

import { useState } from "react";
import { track } from "../../lib/events";
import { formatMessage, type UiStrings } from "../../lib/ui-strings";
import type { AiGateResult } from "../../lib/ai-usage";

export function UpgradePrompt({
  usage,
  strings,
}: {
  usage: AiGateResult;
  strings: UiStrings;
}) {
  const [dismissed, setDismissed] = useState(false);
  if (dismissed) return null;
  return (
    <aside
      className="paywall-card upgrade-prompt"
      role="status"
      data-shipsite-paywall
      data-shipsite-moment="limit"
      data-shipsite-offer="pro"
    >
      <p className="paywall-card__title">{strings.paywallLimitTitle}</p>
      <ul className="paywall-card__list">
        <li>{formatMessage(strings.paywallBulletFree, { used: usage.used, cap: usage.cap })}</li>
        <li>
          Pro: {strings.paywallBulletGenerations}
        </li>
      </ul>
      {/* data-shipsite-cta (moment "limit"): the measurement kit's watcher
          records the cta_click step when this is pressed; upgrade_clicked
          stays as the site's own finer event. */}
      <a
        href="/api/pay/checkout?plan=pro"
        className="btn btn--primary paywall-card__cta"
        data-shipsite-checkout
        data-shipsite-cta
        data-shipsite-moment="limit"
        data-shipsite-offer="pro"
        data-product="pro"
        onClick={() => track("upgrade_clicked", { used: usage.used, cap: usage.cap })}
      >
        {strings.paywallCtaPro}
      </a>
      <p className="paywall-card__fine">{strings.paywallFine}</p>
      <button
        type="button"
        className="upgrade-prompt__dismiss link-quiet"
        onClick={() => setDismissed(true)}
      >
        {strings.paywallDismiss}
      </button>
    </aside>
  );
}

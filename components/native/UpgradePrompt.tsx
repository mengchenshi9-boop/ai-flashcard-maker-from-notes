"use client";

// Inline free-tier upgrade prompt (strat-2026-12-05-685b2767). Rendered in
// the tool panel when requestAiGeneration() reports the month's free AI
// generations are used up. The buy control goes straight to the entry plan's
// checkout (the pricing contract's entry offer: Pro, $8/month) — never to the
// pricing page — and carries the selling funnel's checkout marks.

import { track } from "../../lib/events";
import type { AiGateResult } from "../../lib/ai-usage";

const ENTRY_OFFER = {
  id: "pro-standard",
  tierId: "pro",
  button: "Get Pro — $8/month",
  terms: "Cancel anytime from your account page.",
  href: "/api/pay/checkout?plan=pro",
} as const;

export function UpgradePrompt({ usage }: { usage: AiGateResult }) {
  return (
    <div
      className="upgrade-prompt"
      role="status"
      data-shipsite-paywall=""
      data-shipsite-moment="limit"
      data-shipsite-offer={ENTRY_OFFER.id}
    >
      <p className="upgrade-prompt__text">
        You have used your free AI card generations for this month.
      </p>
      <a
        href={ENTRY_OFFER.href}
        className="btn btn--primary btn--sm upgrade-prompt__cta"
        data-shipsite-checkout=""
        data-product={ENTRY_OFFER.tierId}
        data-shipsite-cta=""
        data-shipsite-moment="limit"
        data-shipsite-offer={ENTRY_OFFER.id}
        onClick={() => {
          track("upgrade_clicked", { used: usage.used, cap: usage.cap });
          track("cta_click", { moment: "limit", offer: ENTRY_OFFER.id, product: ENTRY_OFFER.tierId });
        }}
      >
        {ENTRY_OFFER.button}
      </a>
      <p className="upgrade-prompt__terms">{ENTRY_OFFER.terms}</p>
    </div>
  );
}

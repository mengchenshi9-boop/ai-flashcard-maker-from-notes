"use client";

// Inline free-tier upgrade prompt (strat-2026-12-05-685b2767). Rendered in
// the tool panel when requestAiGeneration() reports the month's free AI
// generations are used up. Paid plans are open now, so the button goes
// straight to Pro checkout.

import Link from "next/link";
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
  return (
    <div
      className="upgrade-prompt"
      role="status"
      data-shipsite-paywall
      data-shipsite-moment="limit"
      data-shipsite-offer="pro"
    >
      <p className="upgrade-prompt__text">
        You have used your free AI card generations for this month.
      </p>
      {/* data-shipsite-cta (moment "limit"): the measurement kit's watcher
          records the cta_click step when this is pressed; upgrade_clicked
          stays as the site's own finer event. */}
      <Link
        href="/api/pay/checkout?plan=pro"
        className="btn btn--outline btn--sm upgrade-prompt__cta"
        data-shipsite-checkout
        data-shipsite-cta
        data-shipsite-moment="limit"
        data-shipsite-offer="pro"
        data-product="pro"
        onClick={() => track("upgrade_clicked", { used: usage.used, cap: usage.cap })}
      >
        {formatMessage(strings.paywallCtaPro, {})}
      </Link>
    </div>
  );
}

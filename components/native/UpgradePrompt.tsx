"use client";

// Inline free-tier upgrade prompt (strat-2026-12-05-685b2767). Rendered in
// the tool panel when requestAiGeneration() reports the month's free AI
// generations are used up. Paid plans are not open yet, so the button goes
// to the pricing page, where plans are shown as coming soon.

import Link from "next/link";
import { track } from "../../lib/events";
import type { AiGateResult } from "../../lib/ai-usage";

export function UpgradePrompt({ usage }: { usage: AiGateResult }) {
  return (
    <div className="upgrade-prompt" role="status">
      <p className="upgrade-prompt__text">
        You have used your free AI card generations for this month.
      </p>
      {/* data-shipsite-cta (moment "limit"): the measurement kit's watcher
          records the cta_click step when this is pressed; upgrade_clicked
          stays as the site's own finer event. */}
      <Link
        href="/pricing/"
        className="btn btn--outline btn--sm upgrade-prompt__cta"
        data-shipsite-cta
        data-shipsite-moment="limit"
        onClick={() => track("upgrade_clicked", { used: usage.used, cap: usage.cap })}
      >
        See plans
      </Link>
    </div>
  );
}

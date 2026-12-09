"use client";

// The free-limit moment in the tool panel, rendered with the standard
// LimitCard from @/components/Paywall (the site's own card, not a hand-built
// paywall). Rendered when requestAiGeneration() reports the month's free AI
// generations are used up. The buy control goes straight to the entry plan's
// checkout (the pricing contract's entry offer: Pro, $8/month) — never to the
// pricing page — and carries the selling funnel's checkout marks. All words
// come from lib/ui-strings.ts.

import { LimitCard } from "@/components/Paywall";
import type { AiGateResult } from "../../lib/ai-usage";
import type { UiStrings } from "../../lib/ui-strings";

const ENTRY_OFFER = {
  id: "pro-standard",
  tierId: "pro",
  button: "Get Pro — $8/month",
  terms: "Cancel anytime from your account page.",
  href: "/api/pay/checkout?plan=pro",
} as const;

export function UpgradePrompt({ usage, strings }: { usage: AiGateResult; strings: UiStrings }) {
  return (
    <LimitCard
      offer={ENTRY_OFFER}
      title={strings.upgradeLimitTitle.replace("{used}", String(usage.used))}
      limit={{ free: 0, paid: 100, unit: "cloud generations" }}
      freeLabel={strings.upgradeFreeLabel}
      paidLabel={strings.upgradePaidLabel}
      workaround={strings.upgradeWorkaround}
    />
  );
}

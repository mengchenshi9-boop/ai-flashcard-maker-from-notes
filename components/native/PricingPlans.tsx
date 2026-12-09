"use client";

import { useState } from "react";
import type { UiStrings } from "../../lib/ui-strings";

export type PlanCard = {
  title: string;
  body: string;
  tierId?: string;
  recommended?: boolean;
};

const TIER_BY_TITLE: Record<string, string> = {
  Free: "",
  "Exam Pass": "exam-pass",
  Pro: "pro",
  "Pro (yearly)": "pro-annual",
  Studio: "studio",
  "Studio (yearly)": "studio-annual",
};

function checkoutHref(tierId: string) {
  return `/api/pay/checkout?plan=${tierId}`;
}

export function PricingPlans({
  plans,
  strings,
}: {
  plans: PlanCard[];
  strings: UiStrings;
}) {
  const [annual, setAnnual] = useState(false);
  const show = annual
    ? plans.filter((p) => p.title.includes("(yearly)"))
    : plans.filter((p) => !p.title.includes("(yearly)"));

  return (
    <div className="plans-block">
      <div
        className="billing-toggle"
        role="group"
        aria-label={strings.pricingLegend}
      >
        <button
          type="button"
          className={`billing-toggle-btn${annual ? "" : " is-on"}`}
          aria-pressed={!annual}
          onClick={() => setAnnual(false)}
        >
          {strings.pricingMonthly}
        </button>
        <button
          type="button"
          className={`billing-toggle-btn${annual ? " is-on" : ""}`}
          aria-pressed={annual}
          onClick={() => setAnnual(true)}
        >
          {strings.pricingAnnual}
        </button>
      </div>

      <div className="plans-grid">
        {show.map((plan) => {
          const tierId = plan.tierId ?? TIER_BY_TITLE[plan.title] ?? "";
          const paid = Boolean(tierId);
          return (
            <article
              key={plan.title}
              className={`plan-card${plan.recommended ? " is-recommended" : ""}`}
            >
              {plan.recommended ? (
                <p className="plan-flag">{strings.planRecommended}</p>
              ) : null}
              <h3 className="plan-name">{plan.title}</h3>
              <div className="plan-body">
                <p>{plan.body}</p>
              </div>
              {paid ? (
                <a
                  className="btn btn--primary plan-buy"
                  href={checkoutHref(tierId)}
                  data-shipsite-checkout
                  data-product={tierId}
                >
                  Choose {plan.title.replace(" (yearly)", " — yearly")}
                </a>
              ) : (
                <a className="btn btn--outline plan-buy" href="/">
                  Make cards free
                </a>
              )}
            </article>
          );
        })}
      </div>

      <p className="plans-note">
        Prices in USD. Subscriptions renew until you cancel; cancel any time on
        the payment provider&apos;s page or through the{" "}
        <a href="/contact/">contact form</a>.
      </p>
    </div>
  );
}

"use client";

import { useState } from "react";
import { formatMessage, type UiStrings } from "../../lib/ui-strings";
import { renderCopy } from "../../lib/copy-render";
const PRO_MONTHLY = 8;
const PRO_ANNUAL = 80;
const STUDIO_MONTHLY = 18;
const STUDIO_ANNUAL = 180;

type PlanItem = { title: string; body: string; includes?: string[]; yearlyNote?: string };

function perMonthPrice(annual: number): string {
  const per = annual / 12;
  return `$${Number.isInteger(per) ? per : per.toFixed(2)}`;
}

function savePercent(monthly: number, annual: number): number {
  const fullYear = monthly * 12;
  return Math.round(((fullYear - annual) / fullYear) * 100);
}

function PlanIncludes({ item }: { item?: PlanItem }) {
  if (item?.includes?.length) {
    return (
      <ul className="plan-includes">
        {item.includes.map((line) => (
          <li key={line}>{renderCopy(line)}</li>
        ))}
      </ul>
    );
  }
  return <p className="plan-body">{renderCopy(item?.body ?? "")}</p>;
}

export function PricingPlans({
  items,
  strings,
  freeHref,
  freeLabel,
}: {
  items: PlanItem[];
  strings: UiStrings;
  freeHref: string;
  freeLabel: string;
}) {
  const [annual, setAnnual] = useState(false);
  const byName = new Map(items.map((item) => [item.title, item]));
  const free = byName.get("Free");
  const pro = byName.get("Pro");
  const studio = byName.get("Studio");

  const billedPro =
    pro?.yearlyNote ?? formatMessage(strings.planBilledYearly, { amount: `$${PRO_ANNUAL}` });
  const billedStudio =
    studio?.yearlyNote ?? formatMessage(strings.planBilledYearly, { amount: `$${STUDIO_ANNUAL}` });

  const proPrice = annual ? perMonthPrice(PRO_ANNUAL) : `$${PRO_MONTHLY}`;
  const studioPrice = annual ? perMonthPrice(STUDIO_ANNUAL) : `$${STUDIO_MONTHLY}`;
  const proSub = annual
    ? `${billedPro} (${formatMessage(strings.planSave, { percent: savePercent(PRO_MONTHLY, PRO_ANNUAL) })})`
    : `${billedPro} (${perMonthPrice(PRO_ANNUAL)} ${strings.planPerMonth})`;
  const studioSub = annual
    ? `${billedStudio} (${formatMessage(strings.planSave, { percent: savePercent(STUDIO_MONTHLY, STUDIO_ANNUAL) })})`
    : `${billedStudio} (${perMonthPrice(STUDIO_ANNUAL)} ${strings.planPerMonth})`;

  // Paid plans checkout: each tier's own call to action, one per tier id, both
  // the monthly and the annual set in the page's HTML — the toggle only
  // switches which set shows (CSS on .plans[data-period]). Checkout itself is
  // the Worker's /api/pay/checkout route: PayPal's hosted page, nothing
  // granted from the browser.
  const buyLabel = (tier: string, period: string) =>
    formatMessage(strings.planCtaBuy, { plan: period === "monthly" ? tier : `${tier} — ${strings.pricingAnnual}` });

  return (
    <div>
      <div className="seg" role="group" aria-label={strings.pricingLegend}>
        <button
          type="button"
          className={annual ? "seg-btn" : "seg-btn seg-btn--on"}
          aria-pressed={!annual}
          onClick={() => setAnnual(false)}
        >
          {strings.pricingMonthly}
        </button>
        <button
          type="button"
          className={annual ? "seg-btn seg-btn--on" : "seg-btn"}
          aria-pressed={annual}
          onClick={() => setAnnual(true)}
        >
          {strings.pricingAnnual}
        </button>
      </div>
      <div className="plans" data-period={annual ? "annual" : "monthly"}>
        <article className="plan-card">
          <h3 className="plan-name">{free?.title ?? "Free"}</h3>
          <p className="plan-price">
            <span className="price-big">$0</span> <span className="price-note">{strings.planFreeForever}</span>
          </p>
          <PlanIncludes item={free} />
          <a className="btn btn--primary plan-cta" href={freeHref}>
            {freeLabel}
          </a>
        </article>

        {/* Selling-funnel marks (owner-accounts "selling funnel"): the paid
            cards are the page's offer, so seeing one is the paywall_shown
            step and pressing its buy link is cta_click — the measurement
            kit's watcher (lib/shipsite-funnel.js) reads these marks. */}
        <article
          className="plan-card plan-card--rec"
          data-shipsite-paywall
          data-shipsite-moment="page"
          data-shipsite-offer="pro"
        >
          <h3 className="plan-name">
            <span className="mark">{pro?.title ?? "Pro"}</span>
          </h3>
          <p className="plan-price">
            <span className="price-big">{proPrice}</span>{" "}
            <span className="price-note">{strings.planPerMonth}</span>
          </p>
          <p className="plan-flag">{strings.planRecommended}</p>
          <p className="plan-sub">{proSub}</p>
          <PlanIncludes item={pro} />
          <a
            className="btn btn--primary plan-cta plan-cta--monthly"
            href="/api/pay/checkout?plan=pro"
            data-shipsite-checkout
            data-shipsite-cta
            data-shipsite-moment="page"
            data-shipsite-offer="pro"
            data-product="pro"
          >
            {buyLabel(pro?.title ?? "Pro", "monthly")}
          </a>
          <a
            className="btn btn--primary plan-cta plan-cta--annual"
            href="/api/pay/checkout?plan=pro-annual"
            data-shipsite-checkout
            data-shipsite-cta
            data-shipsite-moment="page"
            data-shipsite-offer="pro-annual"
            data-product="pro-annual"
          >
            {buyLabel(pro?.title ?? "Pro", "annual")}
          </a>
        </article>

        <article
          className="plan-card"
          data-shipsite-paywall
          data-shipsite-moment="page"
          data-shipsite-offer="studio"
        >
          <h3 className="plan-name">{studio?.title ?? "Studio"}</h3>
          <p className="plan-price">
            <span className="price-big">{studioPrice}</span>{" "}
            <span className="price-note">{strings.planPerMonth}</span>
          </p>
          <p className="plan-sub">{studioSub}</p>
          <PlanIncludes item={studio} />
          <a
            className="btn btn--primary plan-cta plan-cta--monthly"
            href="/api/pay/checkout?plan=studio"
            data-shipsite-checkout
            data-shipsite-cta
            data-shipsite-moment="page"
            data-shipsite-offer="studio"
            data-product="studio"
          >
            {buyLabel(studio?.title ?? "Studio", "monthly")}
          </a>
          <a
            className="btn btn--primary plan-cta plan-cta--annual"
            href="/api/pay/checkout?plan=studio-annual"
            data-shipsite-checkout
            data-shipsite-cta
            data-shipsite-moment="page"
            data-shipsite-offer="studio-annual"
            data-product="studio-annual"
          >
            {buyLabel(studio?.title ?? "Studio", "annual")}
          </a>
        </article>
      </div>
      <p className="plan-sub plan-portal">
        Already subscribed?{" "}
        <a href="/api/pay/portal" data-shipsite-billing-portal>
          Manage or cancel your plan
        </a>{" "}
        — it opens PayPal's own subscription page, so cancelling needs no email to us.
      </p>
    </div>
  );
}

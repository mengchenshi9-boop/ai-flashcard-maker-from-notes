"use client";

import { useState } from "react";
import { formatMessage, type UiStrings } from "../../lib/ui-strings";
import { renderCopy } from "../../lib/copy-render";
const PRO_MONTHLY = 8;
const PRO_ANNUAL = 79;
const STUDIO_MONTHLY = 18;
const STUDIO_ANNUAL = 179;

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
      <div className="plans">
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

        <article className="plan-card plan-card--rec">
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
          {/* Both periods' checkout links stay in the HTML; the toggle only
              switches which one shows. */}
          <a
            className={`btn btn--primary plan-cta${annual ? " plan-cta--off" : ""}`}
            href="/api/pay/checkout?plan=pro"
            data-shipsite-checkout
            data-product="pro"
          >
            {strings.planGetPro}
          </a>
          <a
            className={`btn btn--primary plan-cta${annual ? "" : " plan-cta--off"}`}
            href="/api/pay/checkout?plan=pro-annual"
            data-shipsite-checkout
            data-product="pro-annual"
          >
            {strings.planGetProAnnual}
          </a>
        </article>

        <article className="plan-card">
          <h3 className="plan-name">{studio?.title ?? "Studio"}</h3>
          <p className="plan-price">
            <span className="price-big">{studioPrice}</span>{" "}
            <span className="price-note">{strings.planPerMonth}</span>
          </p>
          <p className="plan-sub">{studioSub}</p>
          <PlanIncludes item={studio} />
          <a
            className={`btn btn--primary plan-cta${annual ? " plan-cta--off" : ""}`}
            href="/api/pay/checkout?plan=studio"
            data-shipsite-checkout
            data-product="studio"
          >
            {strings.planGetStudio}
          </a>
          <a
            className={`btn btn--primary plan-cta${annual ? "" : " plan-cta--off"}`}
            href="/api/pay/checkout?plan=studio-annual"
            data-shipsite-checkout
            data-product="studio-annual"
          >
            {strings.planGetStudioAnnual}
          </a>
        </article>
      </div>
      <p className="plans-manage">
        <a href="/api/pay/portal" data-shipsite-billing-portal>Manage or cancel your plan</a>
      </p>
    </div>
  );
}

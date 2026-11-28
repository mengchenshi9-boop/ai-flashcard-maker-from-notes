"use client";

import { useState } from "react";
import { formatMessage, type UiStrings } from "../../lib/ui-strings";
import { renderCopy } from "../../lib/copy-render";
import { track } from "../../lib/events";

const PRO_MONTHLY = 8;
const PRO_ANNUAL = 80;
const STUDIO_MONTHLY = 18;
const STUDIO_ANNUAL = 180;
const PRO_SAVE = Math.round((1 - PRO_ANNUAL / (PRO_MONTHLY * 12)) * 100);
const STUDIO_SAVE = Math.round((1 - STUDIO_ANNUAL / (STUDIO_MONTHLY * 12)) * 100);

type PlanItem = { title: string; body: string };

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
  const [billing, setBilling] = useState<"monthly" | "annual">("monthly");
  const byName = new Map(items.map((item) => [item.title, item]));
  const free = byName.get("Free");
  const pro = byName.get("Pro");
  const studio = byName.get("Studio");
  const proPrice = billing === "annual" ? `$${(PRO_ANNUAL / 12).toFixed(2)}` : `$${PRO_MONTHLY}`;
  const studioPrice = billing === "annual" ? `$${STUDIO_ANNUAL / 12}` : `$${STUDIO_MONTHLY}`;
  const proYearly = formatMessage(strings.planBilledYearly, { amount: `$${PRO_ANNUAL}` });
  const studioYearly = formatMessage(strings.planBilledYearly, { amount: `$${STUDIO_ANNUAL}` });

  return (
    <>
      <div className="seg" role="group" aria-label={strings.pricingLegend}>
        <button
          type="button"
          className={`seg-btn${billing === "monthly" ? " seg-btn--on" : ""}`}
          aria-pressed={billing === "monthly"}
          onClick={() => setBilling("monthly")}
        >
          {strings.pricingMonthly}
        </button>
        <button
          type="button"
          className={`seg-btn${billing === "annual" ? " seg-btn--on" : ""}`}
          aria-pressed={billing === "annual"}
          onClick={() => setBilling("annual")}
        >
          {strings.pricingAnnual}
        </button>
      </div>

      <div className="plans">
        <article className="plan-card">
          <h3 className="plan-name">Free</h3>
          <p className="plan-price">
            <span className="price-big">$0</span> <span className="price-note">forever</span>
          </p>
          <p className="plan-body">{renderCopy(free?.body ?? "")}</p>
          <a className="btn btn--primary plan-cta" href={freeHref}>
            {freeLabel}
          </a>
        </article>

        <article className="plan-card plan-card--rec">
          <h3 className="plan-name">
            <span className="mark">Pro</span>
          </h3>
          <p className="plan-price">
            <span className="price-big">{proPrice}</span> <span className="price-note">{strings.planPerMonth}</span>
          </p>
          <p className="plan-flag">{strings.planRecommended}</p>
          {billing === "annual" && (
            <p className="plan-sub">
              {formatMessage(strings.planSave, { percent: PRO_SAVE })}, {proYearly}
            </p>
          )}
          <p className="plan-body">{renderCopy(pro?.body ?? "")}</p>
          <button
            type="button"
            className="btn btn--primary plan-cta"
            aria-disabled="true"
            onClick={() => track("ai_lane_click", { lane: "cards", source_step: "pricing" })}
          >
            {strings.planComingSoon}
          </button>
          <p className="plan-note">{strings.planComingSoonNote}</p>
        </article>

        <article className="plan-card">
          <h3 className="plan-name">Studio</h3>
          <p className="plan-price">
            <span className="price-big">{studioPrice}</span> <span className="price-note">{strings.planPerMonth}</span>
          </p>
          {billing === "annual" && (
            <p className="plan-sub">
              {formatMessage(strings.planSave, { percent: STUDIO_SAVE })}, {studioYearly}
            </p>
          )}
          <p className="plan-body">{renderCopy(studio?.body ?? "")}</p>
          <button
            type="button"
            className="btn btn--primary plan-cta"
            aria-disabled="true"
            onClick={() => track("ai_lane_click", { lane: "cards", source_step: "pricing" })}
          >
            {strings.planComingSoon}
          </button>
          <p className="plan-note">{strings.planComingSoonNote}</p>
        </article>
      </div>
    </>
  );
}

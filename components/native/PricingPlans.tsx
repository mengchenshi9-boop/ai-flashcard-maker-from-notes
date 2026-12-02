"use client";

import { formatMessage, type UiStrings } from "../../lib/ui-strings";
import { renderCopy } from "../../lib/copy-render";
import { track } from "../../lib/events";

const PRO_MONTHLY = 8;
const PRO_ANNUAL = 80;
const STUDIO_MONTHLY = 18;
const STUDIO_ANNUAL = 180;

type PlanItem = { title: string; body: string; includes?: string[]; yearlyNote?: string };

function perMonthPrice(annual: number): string {
  const per = annual / 12;
  return `$${Number.isInteger(per) ? per : per.toFixed(2)}`;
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
  const byName = new Map(items.map((item) => [item.title, item]));
  const free = byName.get("Free");
  const pro = byName.get("Pro");
  const studio = byName.get("Studio");
  const proYearly =
    pro?.yearlyNote ??
    `${formatMessage(strings.planBilledYearly, { amount: `$${PRO_ANNUAL}` })} (${perMonthPrice(PRO_ANNUAL)} ${strings.planPerMonth})`;
  const studioYearly =
    studio?.yearlyNote ??
    `${formatMessage(strings.planBilledYearly, { amount: `$${STUDIO_ANNUAL}` })} (${perMonthPrice(STUDIO_ANNUAL)} ${strings.planPerMonth})`;

  return (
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
          <span className="price-big">${PRO_MONTHLY}</span>{" "}
          <span className="price-note">{strings.planPerMonth}</span>
        </p>
        <p className="plan-flag">{strings.planRecommended}</p>
        <p className="plan-sub">{proYearly}</p>
        <PlanIncludes item={pro} />
        <button
          type="button"
          className="btn btn--primary plan-cta"
          aria-disabled="true"
          onClick={() => track("ai_lane_click", { lane: "cards", source_step: "pricing" })}
        >
          {strings.planComingSoon}
        </button>
      </article>

      <article className="plan-card">
        <h3 className="plan-name">{studio?.title ?? "Studio"}</h3>
        <p className="plan-price">
          <span className="price-big">${STUDIO_MONTHLY}</span>{" "}
          <span className="price-note">{strings.planPerMonth}</span>
        </p>
        <p className="plan-sub">{studioYearly}</p>
        <PlanIncludes item={studio} />
        <button
          type="button"
          className="btn btn--primary plan-cta"
          aria-disabled="true"
          onClick={() => track("ai_lane_click", { lane: "cards", source_step: "pricing" })}
        >
          {strings.planComingSoon}
        </button>
      </article>
    </div>
  );
}

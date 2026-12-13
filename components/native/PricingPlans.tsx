"use client";

// The pricing ladder exactly as the contract sells it: Free on the device,
// Pro at $6 a month, Pro yearly at $59 a year (about $4.92 a month), Exam
// Pass at $4.99 once. The billing toggle switches which Pro card shows —
// both stay in the page's HTML, so every tier's checkout link is present in
// either state. Every price word comes from the approved copy: the card
// splits the body into the big figure and the rest, changing no word.
import { useState } from "react";
import { renderCopy } from "../../lib/copy-render";
import { formatMessage, type UiStrings } from "../../lib/ui-strings";

const MONTHLY_USD = 6;
const YEARLY_USD = 59;
const SAVE_USD = `$${MONTHLY_USD * 12 - YEARLY_USD}`;
const SAVE_PERCENT = Math.round(((MONTHLY_USD * 12 - YEARLY_USD) / (MONTHLY_USD * 12)) * 100);

type PlanItem = { title: string; body: string };
type PlanCta = { label: string; href: string; primary?: boolean; action?: string; product?: string };

/** The URL a plan's own call to action charges: that tier's checkout, never a page. */
function checkoutHref(cta: PlanCta): string {
  return cta.action === "checkout" && cta.product
    ? `/api/pay/checkout?plan=${encodeURIComponent(cta.product)}`
    : cta.href;
}

/** Splits a plan body's price clause into the big figure and its note — every word kept. */
function splitPrice(body: string): { price: string; note: string; rest: string } {
  const end = body.indexOf(". ");
  const clause = end === -1 ? body : body.slice(0, end + 1);
  const rest = end === -1 ? "" : body.slice(end + 1).replace(/^ /, "");
  const match = clause.match(/^\$([\d.]+)\s*([\s\S]*)\.$/);
  if (!match) return { price: "", note: "", rest: body };
  return { price: `$${match[1]}`, note: match[2], rest };
}

function PlanCard({
  item,
  cta,
  rec,
  save,
  hidden,
  strings,
}: {
  item: PlanItem;
  cta: PlanCta;
  rec?: boolean;
  save?: string;
  hidden?: boolean;
  strings: UiStrings;
}) {
  const { price, note, rest } = splitPrice(item.body);
  const funnel: Record<string, string> =
    cta.action === "checkout" && cta.product
      ? {
          "data-shipsite-checkout": "",
          "data-product": cta.product,
          "data-shipsite-cta": "",
          "data-shipsite-moment": "page",
          "data-shipsite-offer": cta.product,
        }
      : {};
  return (
    <div className={rec ? "plan-card plan-card--rec" : "plan-card"} hidden={hidden || undefined}>
      {rec ? <span className="plan-flag">{strings.planRecommended}</span> : null}
      <h3 className="plan-name">{renderCopy(item.title)}</h3>
      <p className="plan-price">
        <span className="price-big">{price || renderCopy(item.body)}</span>
        <span className="plan-sub">{note || strings.planFreeForever}</span>
      </p>
      <div className="plan-body">{rest ? <p className="plan-sub">{renderCopy(rest)}</p> : null}</div>
      <a
        className={rec ? "btn btn--primary plan-cta" : "btn btn--outline plan-cta"}
        href={checkoutHref(cta)}
        {...funnel}
      >
        {renderCopy(cta.label)}
      </a>
      {save ? <p className="plan-save">{save}</p> : null}
    </div>
  );
}

export function PricingPlans({ items, ctas, strings }: { items: PlanItem[]; ctas: PlanCta[]; strings: UiStrings }) {
  const [yearly, setYearly] = useState(false);
  const item = (prefix: string) =>
    items.find((i) => i.title === prefix) ?? items.find((i) => i.title.startsWith(`${prefix} —`));
  const free = item("Free");
  const pro = items.find((i) => i.title.startsWith("Pro —"));
  const proYearly = items.find((i) => i.title.startsWith("Pro yearly"));
  const exam = item("Exam Pass");
  const ctaFree = ctas.find((cta) => cta.action !== "checkout") ?? ctas[0];
  const ctaPro = ctas.find((cta) => cta.product === "pro");
  const ctaYearly = ctas.find((cta) => cta.product === "pro-annual");
  const ctaExam = ctas.find((cta) => cta.product === "exam-pass");

  return (
    <div className="plans-block">
      <div className="plans-head">
        <div className="seg" role="group" aria-label={strings.pricingLegend}>
          <button type="button" aria-pressed={!yearly} onClick={() => setYearly(false)}>
            {strings.pricingMonthly}
          </button>
          <button type="button" aria-pressed={yearly} onClick={() => setYearly(true)}>
            {formatMessage(strings.pricingAnnualSave, { percent: String(SAVE_PERCENT) })}
          </button>
        </div>
        <p className="plan-portal">
          <a href="/api/pay/portal">{strings.managePlan}</a>
        </p>
      </div>
      <div className="plans">
        {free && ctaFree ? <PlanCard item={free} cta={ctaFree} strings={strings} /> : null}
        {pro && ctaPro ? (
          <PlanCard
            item={pro}
            cta={ctaPro}
            rec
            strings={strings}
            hidden={yearly}
            save={formatMessage(strings.planYearlyHint, { amount: SAVE_USD })}
          />
        ) : null}
        {proYearly && ctaYearly ? (
          <PlanCard
            item={proYearly}
            cta={ctaYearly}
            strings={strings}
            hidden={!yearly}
            save={formatMessage(strings.planSaveCompared, { amount: SAVE_USD })}
          />
        ) : null}
        {exam && ctaExam ? <PlanCard item={exam} cta={ctaExam} strings={strings} /> : null}
      </div>
      <p className="plans-trust">{strings.pricingTrust}</p>
    </div>
  );
}

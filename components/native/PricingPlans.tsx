"use client";

// The pricing ladder exactly as the contract sells it: Free on the device;
// Pro at $4.99 a month, Pro yearly at $47.99 a year (about $4.00 a month,
// save 20%); Studio at $7.99 a month, Studio yearly at $79.99 a year (about
// $6.67 a month, save 17%). The billing toggle switches which paid set
// shows — both sets stay in the page's HTML, so every tier's checkout link
// is present in either state. Every price word comes from the approved copy:
// the card splits the body into the big figure and the rest, changing no word.
import { useState } from "react";
import { renderCopy } from "../../lib/copy-render";
import { formatMessage, type UiStrings } from "../../lib/ui-strings";
import { CopyDataTable } from "../site/CopyDataTable";
import type { PageTable } from "../../lib/content";

const PRO_MONTHLY_USD = 4.99;
const PRO_YEARLY_USD = 47.99;
const STUDIO_MONTHLY_USD = 7.99;
const STUDIO_YEARLY_USD = 79.99;
const PRO_SAVE_USD = `$${(PRO_MONTHLY_USD * 12 - PRO_YEARLY_USD).toFixed(2)}`;
const STUDIO_SAVE_USD = `$${(STUDIO_MONTHLY_USD * 12 - STUDIO_YEARLY_USD).toFixed(2)}`;
const PRO_YEARLY_LABEL = `$${PRO_YEARLY_USD.toFixed(2)}`;
const STUDIO_YEARLY_LABEL = `$${STUDIO_YEARLY_USD.toFixed(2)}`;
const SAVE_PERCENT_MAX = 20;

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
  const proYearly = items.find((i) => i.title.startsWith("Pro, billed yearly"));
  const studio = items.find((i) => i.title.startsWith("Studio —"));
  const studioYearly = items.find((i) => i.title.startsWith("Studio, billed yearly"));
  const ctaFree = ctas.find((cta) => cta.action !== "checkout") ?? ctas[0];
  const ctaPro = ctas.find((cta) => cta.product === "pro");
  const ctaYearly = ctas.find((cta) => cta.product === "pro-annual");
  const ctaStudio = ctas.find((cta) => cta.product === "studio");
  const ctaStudioYearly = ctas.find((cta) => cta.product === "studio-annual");

  return (
    <div className="plans-block">
      <div className="plans-head">
        <div className="seg" role="group" aria-label={strings.pricingLegend}>
          <button type="button" aria-pressed={!yearly} onClick={() => setYearly(false)}>
            {strings.pricingMonthly}
          </button>
          <button type="button" aria-pressed={yearly} onClick={() => setYearly(true)}>
            {formatMessage(strings.pricingAnnualSave, { percent: String(SAVE_PERCENT_MAX) })}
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
            save={formatMessage(strings.planYearlyHint, { amount: PRO_YEARLY_LABEL })}
          />
        ) : null}
        {studio && ctaStudio ? (
          <PlanCard
            item={studio}
            cta={ctaStudio}
            strings={strings}
            hidden={yearly}
            save={formatMessage(strings.planYearlyHint, { amount: STUDIO_YEARLY_LABEL })}
          />
        ) : null}
        {proYearly && ctaYearly ? (
          <PlanCard
            item={proYearly}
            cta={ctaYearly}
            strings={strings}
            hidden={!yearly}
            save={formatMessage(strings.planSaveCompared, { amount: PRO_SAVE_USD })}
          />
        ) : null}
        {studioYearly && ctaStudioYearly ? (
          <PlanCard
            item={studioYearly}
            cta={ctaStudioYearly}
            strings={strings}
            hidden={!yearly}
            save={formatMessage(strings.planSaveCompared, { amount: STUDIO_SAVE_USD })}
          />
        ) : null}
      </div>
      {/* Monthly-vs-yearly beside the save line: the billing decision gets a
          scannable landing element, every figure the same the cards state. */}
      <CopyDataTable
        table={{
          caption: strings.planCycleCaption,
          labelHeader: strings.planCycleTier,
          columns: [strings.pricingMonthly, strings.pricingAnnual],
          rows: [
            {
              label: pro ? pro.title.split(" — ")[0] : "",
              cells: [
                `$${PRO_MONTHLY_USD.toFixed(2)}`,
                `$${PRO_YEARLY_USD.toFixed(2)} (${formatMessage(strings.planCyclePerMonthNote, { amount: `$${(PRO_YEARLY_USD / 12).toFixed(2)}` })})`,
              ],
            },
            {
              label: studio ? studio.title.split(" — ")[0] : "",
              cells: [
                `$${STUDIO_MONTHLY_USD.toFixed(2)}`,
                `$${STUDIO_YEARLY_USD.toFixed(2)} (${formatMessage(strings.planCyclePerMonthNote, { amount: `$${(STUDIO_YEARLY_USD / 12).toFixed(2)}` })})`,
              ],
            },
          ],
        }}
        fallbackLabel={strings.planCycleTier}
        strings={strings}
      />
      <p className="plans-trust">{strings.pricingTrust}</p>
    </div>
  );
}

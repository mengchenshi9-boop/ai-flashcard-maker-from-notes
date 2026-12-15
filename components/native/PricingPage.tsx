import { SkipLink, SiteFooter, SiteHeader } from "../site/SiteChrome";
import { renderCopy } from "../../lib/copy-render";
import { formatDateLong, SITE_LAST_UPDATED } from "../../lib/dates";
import { PricingPlans } from "./PricingPlans";
import { uiStringsFor } from "../../lib/ui-strings";
import type { PageContent } from "../../lib/content";
import type { Route, SiteConfig } from "../../lib/site-config";

type Section = PageContent["sections"][number];

// Pricing, as the contract sells it: the four plan cards from the approved
// copy with the billing toggle switching which Pro card shows, the copy's own
// comparison table with its checked date beside it, the one-line picker, and
// the billing FAQ collapsed.
export default function PricingPage({
  content,
  config,
  route,
}: {
  content: PageContent;
  config: SiteConfig;
  route: Route;
}) {
  const strings = uiStringsFor(config.language);
  const updated = route.lastModified ?? SITE_LAST_UPDATED;
  const plans = (content.sections ?? []).find((section: Section) => section.id === "plans");
  const comparison = (content.sections ?? []).find((section: Section) => section.id === "comparison");
  const trust = (content.sections ?? []).find((section: Section) => section.id === "trust");
  const faq = content.faq ?? [];
  const table = plans?.table;
  const checkedAt = table?.lastCheckedAt ?? "";

  return (
    <>
      <SkipLink />
      <div className="stage-wrap">
        <SiteHeader config={config} route={{ path: "/pricing/" }} />
        <main id="main">
          <div className="page-body">
            <div className="container">
              <div className="doc-head">
                <h1 className="doc-h1">{renderCopy(content.h1 ?? "")}</h1>
                <p className="lede lede--start">{renderCopy(content.heroText ?? "")}</p>
              </div>
            </div>
            <section className="section" id="plans">
              <div className="container">
                <h2>{renderCopy(plans?.title ?? "")}</h2>
                {plans?.body ? <p className="section-lead">{renderCopy(plans.body)}</p> : null}
                <PricingPlans items={plans?.items ?? []} ctas={content.ctas ?? []} strings={strings} />
                {table ? (
                  <>
                    <div className="compare-table ss-scroll">
                      <table>
                        {table.caption ? <caption>{renderCopy(table.caption)}</caption> : null}
                        <thead>
                          <tr>
                            {table.columns.map((column) => (
                              <th scope="col" key={column}>
                                {renderCopy(column)}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {table.rows.map((row) => {
                            const label = row.cells[0] ?? "";
                            const rec = label === "Pro";
                            return (
                              <tr key={label} className={rec ? "compare-row--rec" : undefined}>
                                <th scope="row">{renderCopy(label)}</th>
                                {row.cells.slice(1).map((cell, index) => (
                                  <td key={`${label}-${index}`}>{renderCopy(cell)}</td>
                                ))}
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                    <span className="table-checked">
                      {strings.tableCheckedPrefix}{" "}
                      <time dateTime={checkedAt}>{checkedAt ? formatDateLong(checkedAt) : ""}</time>
                    </span>
                  </>
                ) : null}
              </div>
            </section>
            {comparison ? (
              <section className="section" id="comparison">
                <div className="container">
                  <div className="section-copy">
                    <h2>{renderCopy(comparison.title)}</h2>
                    {comparison.body ? <p className="section-body">{renderCopy(comparison.body)}</p> : null}
                  </div>
                </div>
              </section>
            ) : null}
            {trust ? (
              <section className="section" id="trust">
                <div className="container">
                  <p className="section-body">
                    <strong>{renderCopy(trust.title)}. </strong>
                    {renderCopy(trust.body)}
                  </p>
                </div>
              </section>
            ) : null}
            <section className="section" id="faq">
              <div className="container">
                <div className="section-copy">
                  <h2>{strings.faqHeading}</h2>
                  <div className="faq">
                    {faq.map((item) => (
                      <details className="faq-item" key={item.question}>
                        <summary>{renderCopy(item.question)}</summary>
                        <p>{renderCopy(item.answer)}</p>
                      </details>
                    ))}
                  </div>
                </div>
              </div>
            </section>
            <div className="container page-end">
              <p className="page-updated">
                <a className="link-quiet link-quiet--ink" href="/flashcards-from-pdf/">
                  {strings.pricingRelatedPdf}
                </a>{" "}
                <a className="link-quiet link-quiet--ink" href="/">
                  {strings.planUseFree}
                </a>
                <span className="page-updated__date">
                  {strings.pricingUpdatedLabel}{" "}
                  <time dateTime={updated}>{formatDateLong(updated)}</time>
                </span>
              </p>
            </div>
          </div>
        </main>
      </div>
      <SiteFooter config={config} />
    </>
  );
}

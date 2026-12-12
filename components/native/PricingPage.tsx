import { SiteFooter, SiteHeader, SkipLink } from "../site/SiteChrome";
import { SitePicture } from "../site/media";
import { renderCopy } from "../../lib/copy-render";
import { CopyDataTable } from "../site/CopyDataTable";
import { PricingPlans } from "./PricingPlans";
import { formatDateLong, SITE_LAST_UPDATED } from "../../lib/dates";
import { formatMessage, uiStringsFor } from "../../lib/ui-strings";
import type { PageContent } from "../../lib/content";
import type { SiteConfig } from "../../lib/site-config";

export default function PricingPage({ content, config }: { content: PageContent; config: SiteConfig }) {
  const strings = uiStringsFor(config.language);
  const plans = content.sections.find((section) => section.id === "plans");
  const comparison = content.sections.find((section) => section.id === "comparison");
  const notes = content.sections.find((section) => section.id === "pricing-notes");
  const freeCta = content.ctas.find((cta) => cta.primary) ?? content.ctas[0];
  const quietCtas = content.ctas.filter((cta) => cta !== freeCta);
  const table = comparison?.table;

  return (
    <>
      <SkipLink />
      <div className="stage-wrap">
        <SiteHeader config={config} route={{ path: "/pricing/" }} />
        <main id="main">
          <div className="stage-pad">
            <div className="container doc-head">
              <h1 className="doc-h1">{renderCopy(content.h1)}</h1>
              <p className="lede lede--doc">{renderCopy(content.heroText)}</p>
              <p className="page-updated">
                {strings.pricingUpdatedLabel}{" "}
                <time dateTime={SITE_LAST_UPDATED}>{formatDateLong(SITE_LAST_UPDATED)}</time>
              </p>
            </div>
          </div>
          <div className="page-body">
            {plans && (
              <section className="section" id={plans.id}>
                <div className="container">
                  <div className="section-copy">
                    <h2>{renderCopy(plans.title)}</h2>
                    {plans.body && <p className="section-body">{renderCopy(plans.body)}</p>}
                  </div>
                  <PricingPlans
                    items={plans.items ?? []}
                    strings={strings}
                    freeHref={freeCta?.href ?? "/"}
                    freeLabel={freeCta?.label ?? ""}
                  />
                  {plans.image && (
                    <figure className="figure figure--43 figure-plan">
                      <SitePicture
                src={plans.image.src}
                alt={plans.image.alt}
                sizes="480px"
                eager
                fetchPriority="high"
              />
                      <figcaption>
                        {renderCopy(plans.image.caption ?? "")}
                        {plans.image.credit && <span className="figure-credit"> {renderCopy(plans.image.credit ?? "")}</span>}
                      </figcaption>
                    </figure>
                  )}
                </div>
              </section>
            )}

            {comparison && (
              <section className="section" id={comparison.id}>
                <div className="container">
                  <div className="section-copy">
                    <h2>{renderCopy(comparison.title)}</h2>
                    {comparison.body && <p className="section-body">{renderCopy(comparison.body)}</p>}
                  </div>
                  {table && (
                    <>
                      {table.lastCheckedAt && (
                        <p className="table-checked">
                          {formatMessage(strings.tableChecked, {
                            date: formatDateLong(table.lastCheckedAt),
                          })}
                        </p>
                      )}
                      <div className="table-wrap">
                      <table className="compare-table">
                        <caption>{renderCopy(table.caption ?? "")}</caption>
                        <thead>
                          <tr>
                            <th scope="col">{strings.compareFeatureLabel}</th>
                            {table.columns.map((column) => (
                              <th scope="col" key={column}>
                                {renderCopy(column)}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {table.rows.map((row) => {
                            const label = row.label ?? row.cells[0];
                            const values = row.label ? row.cells : row.cells.slice(1);
                            return (
                              <tr key={label}>
                                <th scope="row">{renderCopy(label)}</th>
                                {table.columns.map((column, index) => (
                                  <td key={column}>{renderCopy(values[Math.min(index, values.length - 1)])}</td>
                                ))}
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                      </div>
                    </>
                  )}
                </div>
              </section>
            )}

            {notes && (
              <section className="section" id={notes.id}>
                <div className="container">
                  <div className="section-copy">
                    <h2>{renderCopy(notes.title)}</h2>
                    {notes.body && <p className="section-body">{renderCopy(notes.body)}</p>}
                  </div>
                </div>
              </section>
            )}

            {(content.faq ?? []).length > 0 && (
              <section className="section section--faq">
                <div className="container">
                  <div className="section-copy">
                    <h2>{strings.faqHeading}</h2>
                    <div className="table-wrap">
                      <table className="compare-table">
                        <caption>Where each step runs</caption>
                        <thead>
                          <tr>
                            <th scope="col">Step</th>
                            <th scope="col">Runs on</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr>
                            <th scope="row">Reading your file and building the first cards</th>
                            <td>Your browser — parsing and card extraction run on your device</td>
                          </tr>
                          <tr>
                            <th scope="row">Editing, reviewing and exporting the deck</th>
                            <td>Your browser</td>
                          </tr>
                          <tr>
                            <th scope="row">Keeping the deck</th>
                            <td>Your device — nothing is uploaded</td>
                          </tr>
                          <tr>
                            <th scope="row">AI card writing (paid plans, at launch)</th>
                            <td>A cloud model — your note text is sent, and the cards it writes cite the lines they came from</td>
                          </tr>
                          <tr>
                            <th scope="row">Checkout and billing</th>
                            <td>PayPal&apos;s hosted page — payment details never touch this site</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                    <div className="faq">
                      {(content.faq ?? []).map((item) => (
                        <div className="faq-item" key={item.question}>
                          <h3>{renderCopy(item.question)}</h3>
                          <p>{renderCopy(item.answer)}</p>
                          {item.table ? <CopyDataTable table={item.table} fallbackLabel={strings.compareFeatureLabel} /> : null}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </section>
            )}

            <section className="section section--cta">
              <div className="container cta-row">
                {quietCtas.map((cta) => (
                  <a className="link-quiet" key={cta.href} href={cta.href}>
                    {renderCopy(cta.label)}
                  </a>
                ))}
                <a className="link-quiet" href="/flashcards-from-pdf/">
                  Related: Flashcard Maker From PDF — free, works in your browser
                </a>
              </div>
            </section>
          </div>
        </main>
      </div>
      <SiteFooter config={config} />
    </>
  );
}

import { SiteFooter, SiteHeader, SkipLink } from "../site/SiteChrome";
import { SitePicture, inlineMd } from "../site/media";
import { PricingPlans } from "./PricingPlans";
import { uiStringsFor } from "../../lib/ui-strings";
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
              <h1 className="doc-h1">{content.h1}</h1>
              <p className="lede lede--doc">{content.heroText}</p>
            </div>
          </div>
          <div className="page-body">
            {plans && (
              <section className="section" id={plans.id}>
                <div className="container">
                  <div className="section-copy">
                    <h2>{plans.title}</h2>
                    {plans.body && <p className="section-body">{inlineMd(plans.body)}</p>}
                  </div>
                  <PricingPlans
                    items={plans.items ?? []}
                    strings={strings}
                    freeHref={freeCta?.href ?? "/"}
                    freeLabel={freeCta?.label ?? ""}
                  />
                  {plans.image && (
                    <figure className="figure figure--43 figure-plan">
                      <SitePicture src={plans.image.src} alt={plans.image.alt} sizes="480px" />
                      <figcaption>
                        {plans.image.caption}
                        {plans.image.credit && <span className="figure-credit"> {plans.image.credit}</span>}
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
                    <h2>{comparison.title}</h2>
                    {comparison.body && <p className="section-body">{inlineMd(comparison.body)}</p>}
                  </div>
                  {table && (
                    <div className="table-wrap">
                      <table className="compare-table">
                        <caption>{table.caption}</caption>
                        <thead>
                          <tr>
                            <th scope="col">{strings.compareFeatureLabel}</th>
                            {table.columns.map((column) => (
                              <th scope="col" key={column}>
                                {column}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {table.rows.map((row) => {
                            const values = row.cells.slice(1);
                            return (
                              <tr key={row.cells[0]}>
                                <th scope="row">{row.cells[0]}</th>
                                {table.columns.map((column, index) => (
                                  <td key={column}>{values[Math.min(index, values.length - 1)]}</td>
                                ))}
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </section>
            )}

            {notes && (
              <section className="section" id={notes.id}>
                <div className="container">
                  <div className="section-copy">
                    <h2>{notes.title}</h2>
                    {notes.body && <p className="section-body">{inlineMd(notes.body)}</p>}
                  </div>
                </div>
              </section>
            )}

            {(content.faq ?? []).length > 0 && (
              <section className="section section--faq">
                <div className="container">
                  <div className="section-copy">
                    <h2>{strings.faqHeading}</h2>
                    <div className="faq">
                      {(content.faq ?? []).map((item) => (
                        <div className="faq-item" key={item.question}>
                          <h3>{item.question}</h3>
                          <p>{inlineMd(item.answer)}</p>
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
                    {cta.label}
                  </a>
                ))}
              </div>
            </section>
          </div>
        </main>
      </div>
      <SiteFooter config={config} />
    </>
  );
}

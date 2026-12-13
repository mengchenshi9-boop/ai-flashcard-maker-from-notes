import { SkipLink, SiteFooter, SiteHeader } from "../site/SiteChrome";
import { CopyDataTable } from "../site/CopyDataTable";
import { renderCopy } from "../../lib/copy-render";
import { formatDateLong, SITE_LAST_UPDATED } from "../../lib/dates";
import { NotesToDeckTool } from "./NotesToDeckTool";
import { uiStringsFor } from "../../lib/ui-strings";
import type { PageContent } from "../../lib/content";
import type { SiteConfig } from "../../lib/site-config";

type Section = PageContent["sections"][number];

// The how-it-works figure: the product's own result made physical — printed
// cut-out cards from a drafted deck, laid out on the study table (the tool's
// print sheets are section "how-it-works" step 4's subject).
const HOW_FIGURE = {
  src: "/images/notes-to-cards.png",
  alt: "Printed index cards laid out in a grid on a wooden board, two hands arranging the top row",
  caption: "A deck printed as cut-out cards — the tool's print sheets, ready to study.",
};

export default function HomePage({ content, config }: { content: PageContent; config: SiteConfig }) {
  const strings = uiStringsFor(config.language);
  const sections = content.sections ?? [];
  const faq = content.faq ?? [];
  const primaryCta = content.ctas?.find((cta) => cta.primary) ?? content.ctas?.[0];
  const quietCtas = (content.ctas ?? []).filter((cta) => cta !== primaryCta);

  return (
    <>
      <SkipLink />
      <div className="stage-wrap">
        <SiteHeader config={config} route={{ path: "/" }} />
        <main id="main">
          <div className="stage">
            <div className="container">
              <h1 className="hero-h1">{renderCopy(content.h1 ?? "")}</h1>
            </div>
            <div className="container">
              <div className="hero-tool">
                <NotesToDeckTool strings={strings} />
              </div>
            </div>
            <div className="container hero-after">
              <p className="lede">{renderCopy(content.heroText ?? "")}</p>
            </div>
          </div>
          <div className="page-body">
            {sections.map((section: Section) => {
              if (section.id === "how-it-works") {
                return (
                  <section className="section" id="how-it-works" key={section.id}>
                    <div className="container row-6-6">
                      <div>
                        <h2>{renderCopy(section.title)}</h2>
                        {section.body && <p className="section-lead">{renderCopy(section.body)}</p>}
                        <ol className="steps">
                          {(section.steps ?? []).map((step) => (
                            <li key={step.title}>
                              <strong>{renderCopy(step.title)}</strong>
                              <span className="steps__body">{renderCopy(step.body)}</span>
                            </li>
                          ))}
                        </ol>
                      </div>
                      <figure className="figure">
                        <img src={HOW_FIGURE.src} alt={HOW_FIGURE.alt} width={1880} height={1253} loading="lazy" />
                        <figcaption className="figure-caption">{HOW_FIGURE.caption}</figcaption>
                      </figure>
                    </div>
                  </section>
                );
              }
              if (section.id === "formats") {
                return (
                  <section className="section" id="formats" key={section.id}>
                    <div className="container">
                      <h2>{renderCopy(section.title)}</h2>
                      {section.body && <p className="section-body">{renderCopy(section.body)}</p>}
                      <div className="format-grid">
                        {(section.items ?? []).map((item) => (
                          <div className="format-panel" key={item.title}>
                            <h3>{renderCopy(item.title)}</h3>
                            <p>{renderCopy(item.body)}</p>
                          </div>
                        ))}
                      </div>
                      {section.table ? (
                        <div className="section-copy">
                          <CopyDataTable table={section.table} fallbackLabel={strings.compareFeatureLabel} strings={strings} />
                        </div>
                      ) : null}
                    </div>
                  </section>
                );
              }
              if (section.id === "start") {
                return (
                  <section className="section" id="start" key={section.id}>
                    <div className="container">
                      <div className="closing-card">
                        <h2>{renderCopy(section.title)}</h2>
                        {section.body && <p className="section-body">{renderCopy(section.body)}</p>}
                        <div className="cta-row">
                          {primaryCta && (
                            <a className="btn btn--primary" href={primaryCta.href}>
                              {renderCopy(primaryCta.label)}
                            </a>
                          )}
                          {quietCtas.map((cta) => (
                            <a className="link-quiet link-quiet--ink" href={cta.href} key={cta.href}>
                              {renderCopy(cta.label)}
                            </a>
                          ))}
                        </div>
                      </div>
                    </div>
                  </section>
                );
              }
              return (
                <section className="section" id={section.id} key={section.id}>
                  <div className="container">
                    <div className="section-copy">
                      <h2>{renderCopy(section.title)}</h2>
                      {section.body && <p className="section-body">{renderCopy(section.body)}</p>}
                    </div>
                  </div>
                </section>
              );
            })}
            <section className="section" id="faq">
              <div className="container">
                <div className="section-copy">
                  <h2>{strings.faqHeading}</h2>
                  <div className="faq">
                    {faq.map((item) => (
                      <div className="faq-item" key={item.question}>
                        <h3>{renderCopy(item.question)}</h3>
                        <p>{renderCopy(item.answer)}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </section>
            <div className="container page-end">
              <p className="page-updated">
                <a className="link-quiet link-quiet--ink" href="#tool">
                  {strings.backToTool}
                </a>
                <span className="page-updated__date">
                  {strings.pageUpdatedLabel}{" "}
                  <time dateTime={SITE_LAST_UPDATED}>{formatDateLong(SITE_LAST_UPDATED)}</time>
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

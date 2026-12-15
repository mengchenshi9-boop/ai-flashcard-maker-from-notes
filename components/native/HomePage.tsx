import { SkipLink, SiteFooter, SiteHeader } from "../site/SiteChrome";
import { renderCopy } from "../../lib/copy-render";
import { formatDateLong, SITE_LAST_UPDATED } from "../../lib/dates";
import { NotesToDeckTool } from "./NotesToDeckTool";
import { uiStringsFor } from "../../lib/ui-strings";
import { CopyDataTable } from "../site/CopyDataTable";
import type { PageContent } from "../../lib/content";
import type { SiteConfig } from "../../lib/site-config";

type Section = PageContent["sections"][number];
type Step = NonNullable<Section["steps"]>[number];
type SectionItem = NonNullable<Section["items"]>[number];

// The how-it-works figure: the product's own result made physical — printed
// cut-out cards from a drafted deck, laid out on the study table (the tool's
// print sheets are the subject of the row's second group).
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
  const byId = (id: string) => sections.find((s) => s.id === id);
  const howSection = byId("how-it-works");
  const printSection = byId("print");

  const renderSteps = (section: Section) => (
    <ol className="steps">
      {(section.steps ?? []).map((step: Step) => (
        <li key={step.title}>
          <strong>{renderCopy(step.title)}</strong>{" "}
          <span className="steps__body">{renderCopy(step.body)}</span>
        </li>
      ))}
    </ol>
  );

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
              <div className="hero-tool" id="tool">
                <NotesToDeckTool strings={strings} />
              </div>
            </div>
            <div className="container hero-after">
              <p className="lede">{renderCopy(content.heroText ?? "")}</p>
            </div>
          </div>
          <div className="page-body">
            {/* The drawing's row: how the tool works (prose steps and its
                printed result) beside the fold-line cards a deck prints to. */}
            {howSection && (
              <div className="container row-7-5">
                <section className="section" id="how-it-works">
                  <h2>{renderCopy(howSection.title)}</h2>
                  {howSection.body && <p className="section-lead">{renderCopy(howSection.body)}</p>}
                  {renderSteps(howSection)}
                  <figure className="figure">
                    <img
                      src={HOW_FIGURE.src}
                      alt={HOW_FIGURE.alt}
                      width={1880}
                      height={1253}
                      loading="lazy"
                      decoding="async"
                    />
                    <figcaption className="figure-caption">{HOW_FIGURE.caption}</figcaption>
                  </figure>
                </section>
                {printSection && (
                  <section className="section" id="print">
                    <h2>{renderCopy(printSection.title)}</h2>
                    {printSection.body && <p className="section-lead">{renderCopy(printSection.body)}</p>}
                    <div className="fold-cards">
                      {(printSection.items ?? []).map((item: SectionItem) => (
                        <div className="fold-card" key={item.title}>
                          <h3>{renderCopy(item.title)}</h3>
                          <p>{renderCopy(item.body)}</p>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
              </div>
            )}
            {sections.map((section: Section) => {
              // how-it-works and print render together in the row above.
              if (section.id === "how-it-works" || section.id === "print") return null;
              if (section.id === "faq") {
                return (
                  <section className="section" id="faq" key={section.id}>
                    <div className="container">
                      <div className="section-copy">
                        <h2>{renderCopy(section.title)}</h2>
                        {section.body && <p className="section-body">{renderCopy(section.body)}</p>}
                        {section.table ? (
                          <CopyDataTable table={section.table} fallbackLabel={strings.compareFeatureLabel} strings={strings} />
                        ) : null}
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

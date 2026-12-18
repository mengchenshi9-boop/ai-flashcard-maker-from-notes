import { SkipLink, SiteFooter, SiteHeader } from "../site/SiteChrome";
import { renderCopy } from "../../lib/copy-render";
import { formatDateLong, SITE_LAST_UPDATED } from "../../lib/dates";
import { NotesToDeckTool } from "./NotesToDeckTool";
import { uiStringsFor } from "../../lib/ui-strings";
import type { PageContent } from "../../lib/content";
import type { Route, SiteConfig } from "../../lib/site-config";

type Section = PageContent["sections"][number];
type SectionItem = NonNullable<Section["items"]>[number];

type Props = {
  content: PageContent;
  config: SiteConfig;
  route: Route;
};

// The printable page: the same notes-to-deck engine as the home tool (it
// already prints A4/Letter sheets with cut lines and mirrored backs), with
// copy that teaches what comes off the printer. The four steps sit beside
// the sheet's fold-cards in the family's row; every word comes from
// content/printable-flashcard-maker.json and renders as it is, inline links
// included.
export default function PrintableFlashcardMakerPage({ content, config, route }: Props) {
  const strings = uiStringsFor(config.language);
  const sections = content.sections ?? [];
  const faq = content.faq ?? [];
  const byId = (id: string) => sections.find((s) => s.id === id);
  const stepsSection = byId("steps");
  const sheetSection = byId("how-the-sheet-works");
  const closingSection = byId("make-yours");
  const others = sections.filter(
    (s) => s.id !== "steps" && s.id !== "how-the-sheet-works" && s.id !== "make-yours",
  );
  const updated = route.lastModified ?? SITE_LAST_UPDATED;
  const primaryCta = content.ctas?.[0];
  const quietCta = content.ctas?.find((cta) => !cta.primary);

  return (
    <>
      <SkipLink />
      <div className="stage-wrap">
        <SiteHeader config={config} route={{ path: "/printable-flashcard-maker/" }} />
        <main id="main">
          <div className="stage">
            <div className="container">
              <h1 className="hero-h1">{renderCopy(content.h1)}</h1>
            </div>
            <div className="container">
              <div className="hero-tool">
                <NotesToDeckTool strings={strings} />
              </div>
            </div>
            <div className="container hero-after">
              <p className="lede">{renderCopy(content.heroText)}</p>
              <div className="cta-row">
                {primaryCta && (
                  <a className="btn btn--primary" href={primaryCta.href}>
                    {renderCopy(primaryCta.label)}
                  </a>
                )}
              </div>
            </div>
          </div>
          <article className="page-body">
            {/* The drawing's row: the four steps beside how the printed sheet
                is laid out. */}
            {(stepsSection || sheetSection) && (
              <div className="container row-7-5">
                {stepsSection && (
                  <section className="section" id={stepsSection.id}>
                    <h2>{renderCopy(stepsSection.title)}</h2>
                    {stepsSection.body && (
                      <p className="section-lead">{renderCopy(stepsSection.body)}</p>
                    )}
                    {/* Self-numbered titles ("1."–"4.") read as stacked
                        items; an ol.steps badge would double-number them. */}
                    {(stepsSection.items ?? []).map((item: SectionItem) => (
                      <div key={item.title}>
                        <h3>{renderCopy(item.title)}</h3>
                        <p className="section-body">{renderCopy(item.body)}</p>
                      </div>
                    ))}
                  </section>
                )}
                {sheetSection && (
                  <section className="section" id={sheetSection.id}>
                    <h2>{renderCopy(sheetSection.title)}</h2>
                    {sheetSection.body && (
                      <p className="section-lead">{renderCopy(sheetSection.body)}</p>
                    )}
                    <div className="fold-cards">
                      {(sheetSection.items ?? []).map((item: SectionItem) => (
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
            {others.map((section) => (
              <section className="section" id={section.id} key={section.id}>
                <div className="container">
                  <div className="section-copy">
                    <h2>{renderCopy(section.title)}</h2>
                    {section.body && <p className="section-body">{renderCopy(section.body)}</p>}
                  </div>
                </div>
              </section>
            ))}
            {faq.length > 0 && (
              <section className="section" id="faq">
                <div className="container">
                  <div className="section-copy">
                    <h2>{renderCopy(strings.faqHeading)}</h2>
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
            )}
            {closingSection && (
              <section className="section" id={closingSection.id}>
                <div className="container">
                  <div className="closing-card">
                    <h2>{renderCopy(closingSection.title)}</h2>
                    {closingSection.body && (
                      <p className="section-body">{renderCopy(closingSection.body)}</p>
                    )}
                    {quietCta && (
                      <p className="cta-row">
                        <a className="link-quiet" href={quietCta.href}>
                          {renderCopy(quietCta.label)}
                        </a>
                      </p>
                    )}
                  </div>
                </div>
              </section>
            )}
            {/* The page ends with the related PDF route and its own date. */}
            <div className="container page-end">
              <p className="page-updated">
                <a className="link-quiet link-quiet--ink" href="/flashcards-from-pdf/">
                  Working from PDFs? The flashcard maker from PDF is set up for that
                </a>
                <span className="page-updated__date">
                  {strings.pageUpdatedLabel}{" "}
                  <time dateTime={updated}>{formatDateLong(updated)}</time>
                </span>
              </p>
            </div>
          </article>
        </main>
      </div>
      <SiteFooter config={config} />
    </>
  );
}

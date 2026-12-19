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
// copy that teaches what comes off the printer. The sheet's fold-cards sit
// in their own full-width section; every word comes from
// content/printable-flashcard-maker.json and renders as it is, inline links
// included.
export default function PrintableFlashcardMakerPage({ content, config, route }: Props) {
  const strings = uiStringsFor(config.language);
  const sections = content.sections ?? [];
  const faq = content.faq ?? [];
  const byId = (id: string) => sections.find((s) => s.id === id);
  const sheetSection = byId("how-the-sheet-works");
  const others = sections.filter((s) => s.id !== "how-the-sheet-works");
  const updated = route.lastModified ?? SITE_LAST_UPDATED;
  const primaryCta = content.ctas?.[0];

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
            {/* How the printed sheet is laid out, full width: its fold-cards
                are a three-across grid that wants the container. */}
            {sheetSection && (
              <section className="section" id={sheetSection.id}>
                <div className="container">
                  <div className="section-copy">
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
                  </div>
                </div>
              </section>
            )}
            {others.map((section) => (
              <section className="section" id={section.id} key={section.id}>
                <div className="container">
                  <div className="section-copy">
                    <h2>{renderCopy(section.title)}</h2>
                    {section.body && <p className="section-body">{renderCopy(section.body)}</p>}
                    {section.items && (
                      <div className="fold-cards">
                        {section.items.map((item: SectionItem) => (
                          <div className="fold-card" key={item.title}>
                            <h3>{renderCopy(item.title)}</h3>
                            <p>{renderCopy(item.body)}</p>
                          </div>
                        ))}
                      </div>
                    )}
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

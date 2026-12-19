import { SkipLink, SiteFooter, SiteHeader } from "../site/SiteChrome";
import { renderCopy } from "../../lib/copy-render";
import { formatDateLong, SITE_LAST_UPDATED } from "../../lib/dates";
import { uiStringsFor } from "../../lib/ui-strings";
import type { PageContent } from "../../lib/content";
import type { Route, SiteConfig } from "../../lib/site-config";

type Section = PageContent["sections"][number];
type Step = NonNullable<Section["steps"]>[number];
type SectionItem = NonNullable<Section["items"]>[number];

type Props = {
  content: PageContent;
  config: SiteConfig;
  route: Route;
};

// The guide around the PDF job: it teaches the four steps and hands the
// reader to the tool on its own page, already set up for PDFs.
export default function FlashcardsFromPdfPage({ content, config, route }: Props) {
  const strings = uiStringsFor(config.language);
  const sections = content.sections ?? [];
  const faq = content.faq ?? [];
  const byId = (id: string) => sections.find((s) => s.id === id);
  const stepsSection = byId("from-pdf-steps");
  const whichSection = byId("which-pdfs");
  const startSection = byId("start");
  const others = sections.filter(
    (s) => s.id !== "from-pdf-steps" && s.id !== "which-pdfs" && s.id !== "start",
  );
  const updated = route.lastModified ?? SITE_LAST_UPDATED;

  return (
    <>
      <SkipLink />
      <div className="stage-wrap">
        <SiteHeader config={config} route={{ path: "/flashcards-from-pdf/" }} />
        <main id="main">
          <div className="stage">
            <div className="container">
              <h1 className="hero-h1">{renderCopy(content.h1)}</h1>
            </div>
            <div className="container hero-after">
              <p className="lede">{renderCopy(content.heroText)}</p>
              {/* The tool lives on its own page: one call to action hands
                  the reader there, already set up for PDFs. */}
              <div className="cta-row">
                {content.ctas[0] && (
                  <a className="btn btn--primary" href={content.ctas[0].href}>
                    {renderCopy(content.ctas[0].label)}
                  </a>
                )}
              </div>
              {content.toolNote && <p className="tool-note">{renderCopy(content.toolNote)}</p>}
            </div>
          </div>
          <article className="page-body">
            {/* The drawing's row: the four steps beside which PDFs read well. */}
            {(stepsSection || whichSection) && (
              <div className="container row-7-5">
                {stepsSection && (
                  <section className="section" id="from-pdf-steps">
                    <h2>{renderCopy(stepsSection.title)}</h2>
                    {stepsSection.body && <p className="section-lead">{renderCopy(stepsSection.body)}</p>}
                    <ol className="steps">
                      {(stepsSection.steps ?? []).map((step: Step) => (
                        <li key={step.title}>
                          <strong>{renderCopy(step.title)}</strong>{" "}
                          <span className="steps__body">{renderCopy(step.body)}</span>
                        </li>
                      ))}
                    </ol>
                    {/* A code-drawn flow of the four steps: the page's own
                        pipeline, nothing external, every node a fact the
                        steps above state. */}
                    <figure className="flow-figure">
                      <div className="flow-row">
                        <span className="flow-node">PDF or PPTX loaded</span>
                        <span className="flow-arrow" aria-hidden="true">→</span>
                        <span className="flow-node">Text read on your device</span>
                        <span className="flow-arrow" aria-hidden="true">→</span>
                        <span className="flow-node">Cards with page anchors</span>
                        <span className="flow-arrow" aria-hidden="true">→</span>
                        <span className="flow-node">CSV · Anki · Print</span>
                      </div>
                    </figure>
                  </section>
                )}
                {whichSection && (
                  <section className="section" id="which-pdfs">
                    <h2>{renderCopy(whichSection.title)}</h2>
                    {whichSection.body && <p className="section-lead">{renderCopy(whichSection.body)}</p>}
                    <div className="fold-cards">
                      {(whichSection.items ?? []).map((item: SectionItem) => (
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
            {startSection && (
              <section className="section" id="start">
                <div className="container">
                  <div className="closing-card">
                    <h2>{renderCopy(startSection.title)}</h2>
                    {startSection.body && <p className="section-body">{renderCopy(startSection.body)}</p>}
                  </div>
                </div>
              </section>
            )}
            {/* The page ends back at the tool: one action, the tool's own
                verb, on the tool's own page. */}
            <div className="container page-end">
              <p className="page-updated">
                <a className="link-quiet link-quiet--ink" href="/printable-flashcard-maker/">
                  Want the deck on paper? Print it with the printable flashcard maker
                </a>
                <a className="link-quiet link-quiet--ink" href="/#tool">
                  Load your PDF and extract the cards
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

import { SkipLink, SiteFooter, SiteHeader } from "../site/SiteChrome";
import { renderCopy } from "../../lib/copy-render";
import { formatDateLong, SITE_LAST_UPDATED } from "../../lib/dates";
import { uiStringsFor } from "../../lib/ui-strings";
import type { PageContent } from "../../lib/content";
import type { Route, SiteConfig } from "../../lib/site-config";

// The printable-variant page is content in the same family as the PDF flow:
// the same chrome, stage, section components and FAQ block — no tool, no
// upload, no price. Its words come from the frozen copy file as written.
export default function PrintableFlashcardMakerPage({
  content,
  config,
  route,
}: {
  content: PageContent;
  config: SiteConfig;
  route: Route;
}) {
  const strings = uiStringsFor(config.language);
  const primaryCta = content.ctas.find((cta) => cta.primary) ?? content.ctas[0];
  const quietCtas = content.ctas.filter((cta) => cta !== primaryCta);
  const updated = route.lastModified ?? SITE_LAST_UPDATED;

  return (
    <>
      <SkipLink />
      <div className="stage-wrap">
        <SiteHeader config={config} route={{ path: "/printable-flashcard-maker/" }} />
        <main id="main">
          <div className="stage">
            <div className="container">
              <h1 className="hero-h1">{renderCopy(content.h1)}</h1>
              <p className="lede">{renderCopy(content.heroText)}</p>
            </div>
          </div>
          <div className="page-body">
            {content.sections.map((section) => (
              <section className="section" id={section.id} key={section.id}>
                <div className="container">
                  <div className="section-copy">
                    <h2>{renderCopy(section.title)}</h2>
                    {section.body ? <p className="section-body">{renderCopy(section.body)}</p> : null}
                    {section.items && section.items.length > 0 && (
                      <div className="format-grid">
                        {section.items.map((item) => (
                          <div className="format-panel" key={item.title}>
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
            {content.faq && content.faq.length > 0 && (
              <section className="section" id="faq">
                <div className="container">
                  <div className="section-copy">
                    <h2>{strings.faqHeading}</h2>
                    <div className="faq">
                      {content.faq.map((item) => (
                        <div className="faq-item" key={item.question}>
                          <h3>{renderCopy(item.question)}</h3>
                          <p>{renderCopy(item.answer)}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </section>
            )}
            <section className="section section--cta">
              <div className="container">
                <div className="cta-row">
                  {primaryCta && (
                    <a
                      className="btn btn--primary"
                      href={primaryCta.href}
                      data-jtbd-action={primaryCta.href.startsWith("#") ? "" : undefined}
                    >
                      {renderCopy(primaryCta.label)}
                    </a>
                  )}
                  {quietCtas.map((cta) => (
                    <a className="link-quiet" href={cta.href} key={cta.href}>
                      {renderCopy(cta.label)}
                    </a>
                  ))}
                  <a className="link-quiet" href="/flashcards-from-pdf/">
                    Related: Flashcards from PDF — the same flow from PDFs and slides
                  </a>
                </div>
                <p className="page-updated">
                  {strings.pageUpdatedLabel}{" "}
                  <time dateTime={updated}>{formatDateLong(updated)}</time>
                </p>
              </div>
            </section>
          </div>
        </main>
      </div>
      <SiteFooter config={config} />
    </>
  );
}

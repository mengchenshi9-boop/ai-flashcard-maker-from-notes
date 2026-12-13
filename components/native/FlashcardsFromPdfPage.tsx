import { SkipLink, SiteFooter, SiteHeader } from "../site/SiteChrome";
import { CopyDataTable } from "../site/CopyDataTable";
import { renderCopy } from "../../lib/copy-render";
import { formatDateLong, SITE_LAST_UPDATED } from "../../lib/dates";
import { NotesToDeckTool } from "./NotesToDeckTool";
import { uiStringsFor } from "../../lib/ui-strings";
import type { PageContent } from "../../lib/content";
import type { Route, SiteConfig } from "../../lib/site-config";

type Section = PageContent["sections"][number];
type Step = NonNullable<Section["steps"]>[number];
type SectionItem = NonNullable<Section["items"]>[number];

// The one photograph this page carries: the lecture hall the page's PDFs come
// from (the composition intent sets it beside the steps, caption at its left
// edge). Derived sizes are prebuilt from public/images/lecture-hall.png.
function LectureHallPhoto() {
  return (
    <figure className="page-photo">
      <picture>
        <source
          type="image/avif"
          srcSet="/images/derived/lecture-hall.w480.avif 480w, /images/derived/lecture-hall.w960.avif 960w, /images/derived/lecture-hall.w1440.avif 1440w"
          sizes="(min-width: 1080px) 400px, 92vw"
        />
        <source
          type="image/webp"
          srcSet="/images/derived/lecture-hall.w480.webp 480w, /images/derived/lecture-hall.w960.webp 960w, /images/derived/lecture-hall.w1440.webp 1440w"
          sizes="(min-width: 1080px) 400px, 92vw"
        />
        <img
          src="/images/lecture-hall.png"
          alt="Students taking notes in a lecture hall"
          width={1880}
          height={1253}
          loading="lazy"
          decoding="async"
        />
      </picture>
      <figcaption>Students in a lecture hall — the notes this page turns into a deck start here.</figcaption>
    </figure>
  );
}

type Props = {
  content: PageContent;
  config: SiteConfig;
  route: Route;
};

export default function FlashcardsFromPdfPage({ content, config, route }: Props) {
  const strings = uiStringsFor(config.language);
  const primaryCta = content.ctas.find((cta) => cta.primary) ?? content.ctas[0];
  const quietCtas = content.ctas.filter((cta) => cta !== primaryCta);
  const updated = route.lastModified ?? SITE_LAST_UPDATED;

  const renderSection = (section: Section) => {
    if (section.id === "steps") {
      const steps: Step[] = section.steps ?? [];
      return (
        <section className="section" id="steps" key={section.id}>
          <div className="container">
            <div className="split-row">
              <div className="section-copy">
                <h2>{renderCopy(section.title)}</h2>
                {section.body ? <p className="section-body">{renderCopy(section.body)}</p> : null}
                <ol className="steps">
                  {steps.map((step) => (
                    <li key={step.title}>
                      <h3>{renderCopy(step.title)}</h3>
                      <p>{renderCopy(step.body)}</p>
                    </li>
                  ))}
                </ol>
              </div>
              <LectureHallPhoto />
            </div>
          </div>
        </section>
      );
    }
    // The three card types are drawn as the product's own object: index cards
    // with a magenta tab and a cut corner, not a row of generic feature cards.
    if (section.id === "card-types") {
      return (
        <section className="section" id="card-types" key={section.id}>
          <div className="container">
            <div className="section-copy">
              <h2>{renderCopy(section.title)}</h2>
              {section.body ? <p className="section-body">{renderCopy(section.body)}</p> : null}
              <div className="flashcard-tabs">
                {(section.items ?? []).map((item: SectionItem) => (
                  <div className="card-tab" key={item.title}>
                    <h3>{renderCopy(item.title)}</h3>
                    <p>{renderCopy(item.body)}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      );
    }
    // Print sheets: prose and a two-column table — the live preview of
    // these sheets already sits in the tool's result, so this section only
    // explains, and the table gives the settings a shape a visitor can scan.
    if (section.id === "print-sheets") {
      return (
        <section className="section" id="print-sheets" key={section.id}>
          <div className="container">
            <div className="section-copy">
              <h2>{renderCopy(section.title)}</h2>
              {section.body ? <p className="section-body">{renderCopy(section.body)}</p> : null}
              {section.table ? (
                <CopyDataTable table={section.table} fallbackLabel={strings.compareFeatureLabel} strings={strings} />
              ) : (
                <div className="prose-items">
                  {(section.items ?? []).map((item: SectionItem) => (
                    <div key={item.title}>
                      <h3>{renderCopy(item.title)}</h3>
                      <p>{renderCopy(item.body)}</p>
                    </div>
                  ))}
                </div>
              )}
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
            {section.body ? <p className="section-body">{renderCopy(section.body)}</p> : null}
          </div>
        </div>
      </section>
    );
  };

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
            <div className="container hero-row">
              <NotesToDeckTool strings={strings} />
            </div>
            <div className="container hero-after">
              <p className="lede">{renderCopy(content.heroText)}</p>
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
              </div>
            </div>
          </div>
          <article className="page-body">
            {content.sections.map(renderSection)}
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
            {/* The page ends back at the tool: one action, the tool's own
                verb, scrolled to the instrument at the top. */}
            <section className="section" id="back-to-tool">
              <div className="container">
                <p className="closing-action">
                  <a className="link-quiet" href="#tool">
                    Extract cards from your PDF now
                  </a>
                </p>
                <p className="page-updated">
                  {strings.pageUpdatedLabel}{" "}
                  <time dateTime={updated}>{formatDateLong(updated)}</time>
                </p>
              </div>
            </section>
          </article>
        </main>
      </div>
      <SiteFooter config={config} />
    </>
  );
}

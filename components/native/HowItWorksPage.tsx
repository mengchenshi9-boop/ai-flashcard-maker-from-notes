import { SkipLink, SiteFooter, SiteHeader } from "../site/SiteChrome";
import { renderCopy } from "../../lib/copy-render";
import { CopyDataTable } from "../site/CopyDataTable";
import { SitePicture } from "../site/media";
import { formatDateLong, SITE_LAST_UPDATED } from "../../lib/dates";
import { uiStringsFor } from "../../lib/ui-strings";
import type { PageContent } from "../../lib/content";
import type { Route, SiteConfig } from "../../lib/site-config";

type Section = PageContent["sections"][number];
type SectionItem = NonNullable<Section["items"]>[number];

// /how-it-works/: the pipeline explained, in the same doc-page family as
// /how-to-make-flashcards-from-notes/. The steps section renders as the
// site's ol.steps list (5 numbered stages); the FAQ renders the shared
// faq-item pattern; all words come from content/how-it-works.json and print
// through the shared copy renderer.
function StepList({ items }: { items: SectionItem[] }) {
  return (
    <ol className="steps">
      {items.map((item) => (
        <li key={item.title}>
          <strong>{renderCopy(item.title)}</strong>
          <span className="steps__body">{renderCopy(item.body)}</span>
        </li>
      ))}
    </ol>
  );
}

// The one photograph this page carries: the study-night desk the copy's first
// stage is about — notes open beside the browser while the deck is built.
// Derived sizes are prebuilt from public/images/study-night.png.
function StudyNightPhoto() {
  return (
    <figure className="page-photo">
      <SitePicture
        src="/images/study-night.png"
        alt="Someone studying at night at a desk with a laptop, open books, papers and a lit lamp"
        sizes="(min-width: 1080px) 400px, 92vw"
      />
      <figcaption>The moment the tool is for: notes open beside the browser, late at night.</figcaption>
    </figure>
  );
}

function CopySection({ section, strings }: { section: Section; strings: ReturnType<typeof uiStringsFor> }) {
  const items = section.items ?? [];
  const isSteps = section.id === "steps";
  const isParsing = section.id === "from-notes-to-deck";
  const copy = (
    <div className="section-copy">
      <h2>{renderCopy(section.title)}</h2>
      {section.body ? <p className="section-body">{renderCopy(section.body)}</p> : null}
      {isSteps ? (
        <StepList items={items} />
      ) : (
        items.map((item) => (
          <div key={item.title}>
            <h3>{renderCopy(item.title)}</h3>
            <p className="section-body">{renderCopy(item.body)}</p>
          </div>
        ))
      )}
      {section.table ? <CopyDataTable table={section.table} fallbackLabel={strings.compareFeatureLabel} strings={strings} /> : null}
    </div>
  );
  return (
    <section className="section" id={section.id} key={section.id}>
      <div className="container">
        {isParsing ? (
          <div className="row-7-5">
            {copy}
            <StudyNightPhoto />
          </div>
        ) : (
          copy
        )}
      </div>
    </section>
  );
}

export default function HowItWorksPage({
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
        <SiteHeader config={config} route={{ path: "/how-it-works/" }} />
        <main id="main">
          <div className="stage-pad">
            <div className="container doc-head">
              <h1 className="doc-h1">{renderCopy(content.h1)}</h1>
              <p className="lede lede--doc">{renderCopy(content.heroText)}</p>
            </div>
          </div>
          <div className="page-body">
            {content.sections.map((section) => (
              <CopySection section={section} strings={strings} key={section.id} />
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
                    <a className="btn btn--primary" href={primaryCta.href}>
                      {renderCopy(primaryCta.label)}
                    </a>
                  )}
                  {quietCtas.map((cta) => (
                    <a className="link-quiet" href={cta.href} key={cta.href}>
                      {renderCopy(cta.label)}
                    </a>
                  ))}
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

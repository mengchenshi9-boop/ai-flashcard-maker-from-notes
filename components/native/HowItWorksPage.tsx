import { SkipLink, SiteFooter, SiteHeader } from "../site/SiteChrome";
import { renderCopy } from "../../lib/copy-render";
import { formatDateLong, SITE_LAST_UPDATED } from "../../lib/dates";
import { uiStringsFor } from "../../lib/ui-strings";
import type { PageContent } from "../../lib/content";
import type { Route, SiteConfig } from "../../lib/site-config";

type Section = PageContent["sections"][number];
type SectionItem = NonNullable<Section["items"]>[number];

// /how-it-works/: the same doc-page family as /pricing/ and the how-to guide
// (shared header, footer, type, palette, section components); the words come
// from content/how-it-works.json and render as they are, inline links
// included. This page's own mark is the lime eyebrow above the h1. Its five
// steps have plain titles, so they render as the family's ol.steps badge list
// (the badges do the numbering — unlike the how-to guide, whose step titles
// carry their own numbers); the materials section renders as format panels.
function StepGrid({ items }: { items: SectionItem[] }) {
  return (
    <ol className="steps">
      {items.map((item) => (
        <li key={item.title}>
          <h3>{renderCopy(item.title)}</h3>
          <p>{renderCopy(item.body)}</p>
        </li>
      ))}
    </ol>
  );
}

function MaterialGrid({ items }: { items: SectionItem[] }) {
  return (
    <div className="format-grid">
      {items.map((item) => (
        <div className="format-panel" key={item.title}>
          <h3>{renderCopy(item.title)}</h3>
          <p>{renderCopy(item.body)}</p>
        </div>
      ))}
    </div>
  );
}

function CopySection({ section }: { section: Section }) {
  const items = section.items ?? [];
  return (
    <section className="section" id={section.id} key={section.id}>
      <div className="container">
        <div className="section-copy">
          <h2>{renderCopy(section.title)}</h2>
          {section.body ? <p className="section-body">{renderCopy(section.body)}</p> : null}
          {section.id === "steps" && items.length > 0 ? <StepGrid items={items} /> : null}
          {section.id === "materials" && items.length > 0 ? <MaterialGrid items={items} /> : null}
        </div>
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
              <p className="doc-eyebrow">{renderCopy(content.eyebrow ?? "")}</p>
              <h1 className="doc-h1">{renderCopy(content.h1)}</h1>
              <p className="lede lede--doc">{renderCopy(content.heroText)}</p>
            </div>
          </div>
          <div className="page-body">
            {content.sections.map((section) => (
              <CopySection section={section} key={section.id} />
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

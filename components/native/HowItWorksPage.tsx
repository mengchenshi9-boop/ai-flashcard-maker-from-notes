// How it works — the methodology page, in the same doc-page family as the
// step-by-step guide: SiteHeader, doc-head with the h1 and the lede,
// CopySection blocks, FAQ, and a cta-row pointing at the tool on the home
// page. The steps section renders as stacked prose like the sibling guide
// (the titles carry their own numbers, and a card grid right after them would
// read as padding); the other sections here carry no items. The next-steps
// body and the quiet ctas link back to both guide pages, per the site's link
// plan. No new tool surface: this page is content.
import type { PageContent } from "../../lib/content";
import type { Route, SiteConfig } from "../../lib/site-config";

import { renderCopy } from "../../lib/copy-render";
import { SkipLink, SiteFooter, SiteHeader } from "../site/SiteChrome";
import { uiStringsFor } from "../../lib/ui-strings";
import { formatDateLong, SITE_LAST_UPDATED } from "../../lib/dates";

// Same reasoning as the guide page's StepList: one h3 + one paragraph per
// step, no extra chrome — the copy's own numbered titles are the structure.
function StepList({ items }: { items: NonNullable<PageContent["sections"][number]["items"]> }) {
  return (
    <>
      {items.map((item) => (
        <div key={item.title}>
          <h3>{renderCopy(item.title)}</h3>
          <p className="section-body">{renderCopy(item.body)}</p>
        </div>
      ))}
    </>
  );
}

function CopySection({ section }: { section: PageContent["sections"][number] }) {
  const items = section.items ?? [];
  return (
    <section className="section" id={section.id} key={section.id}>
      <div className="container">
        <div className="section-copy">
          <h2>{renderCopy(section.title)}</h2>
          {section.body ? <p className="section-body">{renderCopy(section.body)}</p> : null}
          {section.id === "steps" ? <StepList items={items} /> : null}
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

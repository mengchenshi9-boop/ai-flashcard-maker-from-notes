import { SkipLink, SiteFooter, SiteHeader } from "../site/SiteChrome";
import { CopyFigure } from "../site/media";
import { renderCopy } from "../../lib/copy-render";
import { CopyDataTable } from "../site/CopyDataTable";
import { formatDateLong, SITE_LAST_UPDATED } from "../../lib/dates";
import { uiStringsFor } from "../../lib/ui-strings";
import type { PageContent } from "../../lib/content";
import type { Route, SiteConfig } from "../../lib/site-config";

type Section = PageContent["sections"][number];
type SectionItem = NonNullable<Section["items"]>[number];

// "Does a flashcard app exist, and which kind?" — the pre-tool-choosers'
// page, in the doc-page family (shared header, footer, type, palette). The
// kinds of app render as format panels; the four checks render as the
// family's numbered step list; the paid-plans line stays one stacked
// paragraph, not a grid card. All words come from
// content/is-there-a-flashcard-app.json and render as they are, inline links
// included.
function PanelGrid({ items }: { items: SectionItem[] }) {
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

// One stacked item: title line with its body under it — for the single
// paid-plans paragraph, which reads as padding in a grid of one.
function FlowList({ items }: { items: SectionItem[] }) {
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

function CopySection({ section, strings }: { section: Section; strings: ReturnType<typeof uiStringsFor> }) {
  const items = section.items ?? [];
  return (
    <section className="section" id={section.id} key={section.id}>
      <div className="container">
        <div className="section-copy">
          <h2>{renderCopy(section.title)}</h2>
          {section.body ? <p className="section-body">{renderCopy(section.body)}</p> : null}
          {section.id === "how-to-choose" ? (
            <ol className="steps">
              {items.map((item) => (
                <li key={item.title}>
                  <strong>{renderCopy(item.title)}</strong>{" "}
                  <span className="steps__body">{renderCopy(item.body)}</span>
                </li>
              ))}
            </ol>
          ) : section.id === "free-vs-paid" ? (
            <FlowList items={items} />
          ) : items.length > 0 ? (
            <PanelGrid items={items} />
          ) : null}
          {section.table ? (
            <CopyDataTable table={section.table} fallbackLabel={strings.compareFeatureLabel} strings={strings} />
          ) : null}
          {section.image ? <CopyFigure image={section.image} sizes="(min-width: 1080px) 720px, 92vw" /> : null}
        </div>
      </div>
    </section>
  );
}

export default function IsThereAFlashcardAppPage({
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
        <SiteHeader config={config} route={{ path: "/is-there-a-flashcard-app/" }} />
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

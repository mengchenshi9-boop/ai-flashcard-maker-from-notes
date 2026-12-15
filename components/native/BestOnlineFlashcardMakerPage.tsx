import { SkipLink, SiteFooter, SiteHeader } from "../site/SiteChrome";
import { CopyFigure } from "../site/media";
import { CopyDataTable } from "../site/CopyDataTable";
import { renderCopy } from "../../lib/copy-render";
import { formatDateLong, SITE_LAST_UPDATED } from "../../lib/dates";
import { uiStringsFor } from "../../lib/ui-strings";
import type { PageContent } from "../../lib/content";
import type { Route, SiteConfig } from "../../lib/site-config";
import { NotesToDeckTool } from "./NotesToDeckTool";

type Section = PageContent["sections"][number];
type SectionItem = NonNullable<Section["items"]>[number];

// "Best online flashcard maker" — the comparison landing, in the doc-page
// family (shared header, footer, type, palette). The promise is proven by
// use, so the page carries the site's real working tool (the same component
// the home uses, notes preset), then the five checks and the picks as format
// panels, the comparison through the shared table renderer (checked date and
// source links included), and the closing hands the reader back to the tool
// on this page. All words come from content/best-online-flashcard-maker.json
// and render as they are.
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

function CopySection({ section, strings }: { section: Section; strings: ReturnType<typeof uiStringsFor> }) {
  const items = section.items ?? [];
  return (
    <section className="section" id={section.id} key={section.id}>
      <div className="container">
        <div className="section-copy">
          <h2>{renderCopy(section.title)}</h2>
          {section.body ? <p className="section-body">{renderCopy(section.body)}</p> : null}
          {items.length > 0 ? <PanelGrid items={items} /> : null}
          {section.table ? (
            <CopyDataTable table={section.table} fallbackLabel={strings.compareFeatureLabel} strings={strings} />
          ) : null}
          {section.image ? <CopyFigure image={section.image} sizes="(min-width: 1080px) 720px, 92vw" /> : null}
        </div>
      </div>
    </section>
  );
}

export default function BestOnlineFlashcardMakerPage({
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
        <SiteHeader config={config} route={{ path: "/best-online-flashcard-maker/" }} />
        <main id="main">
          <div className="stage-pad">
            <div className="container doc-head">
              <h1 className="doc-h1">{renderCopy(content.h1)}</h1>
              <p className="lede lede--doc">{renderCopy(content.heroText)}</p>
            </div>
          </div>
          {/* The tool this page argues for, working on this page (id="tool";
              the closing CTA hands back here). */}
          <section className="section" id="tool">
            <div className="container">
              <div className="hero-tool">
                <NotesToDeckTool strings={strings} />
              </div>
            </div>
          </section>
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
                    // The tool sits on this page (#tool above): the closing
                    // action hands back to it here rather than leaving.
                    <a className="btn btn--primary" href="#tool">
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

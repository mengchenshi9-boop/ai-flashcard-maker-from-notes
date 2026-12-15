import { SiteFooter, SiteHeader, SkipLink } from "../site/SiteChrome";
import { renderCopy } from "../../lib/copy-render";
import { CopyDataTable } from "../site/CopyDataTable";
import { formatDateLong } from "../../lib/dates";
import { formatMessage, uiStringsFor } from "../../lib/ui-strings";
import type { PageContent } from "../../lib/content";
import type { SiteConfig } from "../../lib/site-config";

/** The three legal pages share this readable-document layout: the same
 * chrome, an ink stage with the h1 and the lead, then the document itself
 * on paper — no images, one column, headings a visitor can scan. */
export function LegalDocument({
  content,
  config,
  path,
}: {
  content: PageContent;
  config: SiteConfig;
  path: string;
}) {
  const strings = uiStringsFor(config.language);
  const modified =
    typeof content.schema?.dateModified === "string" ? content.schema.dateModified : null;
  return (
    <>
      <SkipLink />
      <div className="stage-wrap">
        <SiteHeader config={config} route={{ path }} />
        <main id="main">
          <div className="stage-pad">
            <div className="container doc-head">
              <h1 className="doc-h1">{renderCopy(content.h1)}</h1>
              <p className="lede lede--doc">{renderCopy(content.heroText)}</p>
              {modified && (
                <p className="doc-date">
                  <time dateTime={modified}>
                    {formatMessage(strings.legalLastUpdated, { date: formatDateLong(modified, config.language) })}
                  </time>
                </p>
              )}
            </div>
          </div>
          <div className="page-body">
            <article className="container doc">
              {content.sections.map((section) => (
                <section className="doc-section" key={section.id} id={section.id}>
                  <h2>{renderCopy(section.title)}</h2>
                  {section.body && <p>{renderCopy(section.body)}</p>}
                  {section.items?.map((item) => (
                    <div className="doc-item" key={item.title}>
                      <h3>{renderCopy(item.title)}</h3>
                      {item.body && <p>{renderCopy(item.body)}</p>}
                    </div>
                  ))}
                  {section.table ? <CopyDataTable table={section.table} fallbackLabel={strings.compareFeatureLabel} strings={strings} /> : null}
                </section>
              ))}
              {content.faq && content.faq.length > 0 ? (
                <section className="doc-section" id="faq">
                  <h2>{strings.faqHeading}</h2>
                  <div className="faq">
                    {content.faq.map((item) => (
                      <div className="faq-item" key={item.question}>
                        <h3>{renderCopy(item.question)}</h3>
                        <p>{renderCopy(item.answer)}</p>
                      </div>
                    ))}
                  </div>
                </section>
              ) : null}
              <p className="doc-back">
                <a className="link-quiet" href="/">
                  {strings.backToTool}
                </a>
              </p>
            </article>
          </div>
        </main>
      </div>
      <SiteFooter config={config} />
    </>
  );
}

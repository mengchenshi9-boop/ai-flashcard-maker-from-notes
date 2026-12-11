import { SiteFooter, SiteHeader, SkipLink } from "../site/SiteChrome";
import { renderCopy } from "../../lib/copy-render";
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
  related,
}: {
  content: PageContent;
  config: SiteConfig;
  path: string;
  /** Optional related-page links for one legal page, beside the back link. */
  related?: { label: string; href: string }[];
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
                  {formatMessage(strings.legalLastUpdated, { date: formatDateLong(modified, config.language) })}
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
                </section>
              ))}
              <p className="doc-back">
                <a className="link-quiet" href="/">
                  {strings.backToTool}
                </a>
                {(related ?? []).map((link) => (
                  <a className="link-quiet" href={link.href} key={link.href}>
                    {link.label}
                  </a>
                ))}
              </p>
            </article>
          </div>
        </main>
      </div>
      <SiteFooter config={config} />
    </>
  );
}

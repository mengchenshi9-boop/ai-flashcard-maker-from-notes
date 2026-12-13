import { SkipLink, SiteFooter, SiteHeader } from "../site/SiteChrome";
import { renderCopy } from "../../lib/copy-render";
import { formatDateLong, SITE_LAST_UPDATED } from "../../lib/dates";
import { formatMessage, uiStringsFor } from "../../lib/ui-strings";
import { tableSources } from "../site/CopyDataTable";
import type { PageContent } from "../../lib/content";
import type { Route, SiteConfig } from "../../lib/site-config";

type Section = PageContent["sections"][number];
type SectionItem = NonNullable<Section["items"]>[number];
type UiStrings = ReturnType<typeof uiStringsFor>;

// The owner-requested comparison page ("Best Online Flashcard Maker — Free vs
// Paid, Compared"): what each provider's own pricing page publishes about its
// free tier, its AI lock-in and its prices. Same doc-page family as /pricing/
// and the guides — shared header, footer, type and section components; the
// words come from content/best-online-flashcard-maker.json and render as they
// are, inline links included. Criteria, paid tiers and the choosing guide
// render as format panels; the published-numbers table reuses the pricing
// page's table markup (checked line, scroll wrap, scope-correct headers).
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

function CopySection({ section, strings }: { section: Section; strings: UiStrings }) {
  const items = section.items ?? [];
  const table = section.table;
  const sources = table ? tableSources(table, true) : [];
  return (
    <section className="section" id={section.id} key={section.id}>
      <div className="container">
        <div className="section-copy">
          <h2>{renderCopy(section.title)}</h2>
          {section.body ? <p className="section-body">{renderCopy(section.body)}</p> : null}
          {table ? (
            <>
              {table.lastCheckedAt ? (
                <p className="table-checked">
                  {formatMessage(strings.tableChecked, { date: formatDateLong(table.lastCheckedAt) })}
                </p>
              ) : null}
              <div className="table-wrap">
                <table className="compare-table">
                  <caption>{renderCopy(table.caption ?? "")}</caption>
                  <thead>
                    <tr>
                      <th scope="col">{strings.compareFeatureLabel}</th>
                      {table.columns.map((column) => (
                        <th scope="col" key={column}>
                          {renderCopy(column)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {table.rows.map((row) => {
                      const label = row.label ?? row.cells[0];
                      const values = row.label ? row.cells : row.cells.slice(1);
                      return (
                        <tr key={label}>
                          <th scope="row">{renderCopy(label)}</th>
                          {table.columns.map((column, index) => (
                            <td key={column}>{renderCopy(values[Math.min(index, values.length - 1)])}</td>
                          ))}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {sources.length ? (
                <p className="table-sources">
                  {strings.tableSourcesLabel}:{" "}
                  {sources.map(([url, label], index) => (
                    <span key={url}>
                      <a href={url} rel="noopener">
                        {label}
                      </a>
                      {index < sources.length - 1 ? ", " : ""}
                    </span>
                  ))}
                </p>
              ) : null}
            </>
          ) : items.length ? (
            <PanelGrid items={items} />
          ) : null}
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
          <div className="page-body">
            {content.sections.map((section) => (
              <CopySection section={section} key={section.id} strings={strings} />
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
                  <a className="link-quiet" href="/how-it-works/">
                    Related: How it works — from notes to flashcards in your browser
                  </a>
                  <a className="link-quiet" href="/is-there-a-flashcard-app/">
                    Related: Is there a flashcard app? Pick the kind that fits your notes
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

import { SkipLink, SiteFooter, SiteHeader } from "../site/SiteChrome";
import { renderCopy } from "../../lib/copy-render";
import { formatDateLong, SITE_LAST_UPDATED } from "../../lib/dates";
import { NotesToDeckTool } from "./NotesToDeckTool";
import { uiStringsFor } from "../../lib/ui-strings";
import type { PageContent } from "../../lib/content";
import type { Route, SiteConfig } from "../../lib/site-config";

type Section = PageContent["sections"][number];
type SectionItem = NonNullable<Section["items"]>[number];

// A source-anchor example's body reads "<answer> — page N: "<quote>"". The
// page renders those words as written; only the anchor half after " — page "
// gets the site's highlight mark — the visual form every exported card's
// source line takes. The characters themselves are never changed.
function splitAnchor(body: string): { answer: string; anchor: string } | null {
  const at = body.indexOf(" — page ");
  if (at < 0) return null;
  return { answer: body.slice(0, at), anchor: body.slice(at + 1) };
}

// The same table markup the comparison page uses, for sections that carry a
// table in their copy (e.g. "which PDFs convert best").
function CopyTable({
  table,
  strings,
  labelHeader,
}: {
  table: PageContent["sections"][number]["table"];
  strings: ReturnType<typeof uiStringsFor>;
  labelHeader?: string;
}) {
  if (!table) return null;
  return (
    <div className="table-wrap">
      <table className="compare-table">
        <caption>{renderCopy(table.caption ?? "")}</caption>
        <thead>
          <tr>
            <th scope="col">{labelHeader ?? strings.compareFeatureLabel}</th>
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
  );
}

function AnchorCard({ item }: { item: SectionItem }) {
  const split = splitAnchor(item.body);
  return (
    <div className="format-panel">
      <h3>{renderCopy(item.title)}</h3>
      <p>
        {split ? (
          <>
            {renderCopy(split.answer)} <span className="mark">{split.anchor}</span>
          </>
        ) : (
          renderCopy(item.body)
        )}
      </p>
    </div>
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
            </div>
          </div>
          <div className="page-body">
            {content.sections.map((section) => {
              if (section.id === "steps") {
                return (
                  <section className="section" id="steps" key={section.id}>
                    <div className="container">
                      <div className="section-copy">
                        <h2>{renderCopy(section.title)}</h2>
                        {section.body ? <p className="section-body">{renderCopy(section.body)}</p> : null}
                        <ol className="steps">
                          {(section.items ?? []).map((item) => (
                            <li key={item.title}>
                              <h3>{renderCopy(item.title)}</h3>
                              <p>{renderCopy(item.body)}</p>
                            </li>
                          ))}
                        </ol>
                      </div>
                    </div>
                  </section>
                );
              }
              if (section.id === "source-anchors") {
                return (
                  <section className="section" id="source-anchors" key={section.id}>
                    <div className="container">
                      <div className="section-copy">
                        <h2>{renderCopy(section.title)}</h2>
                        {section.body ? <p className="section-body">{renderCopy(section.body)}</p> : null}
                        <div className="format-grid">
                          {(section.items ?? []).map((item) => (
                            <AnchorCard item={item} key={item.title} />
                          ))}
                        </div>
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
                      <CopyTable table={section.table} strings={strings} labelHeader={section.table?.labelHeader ?? "The PDF you're holding"} />
                      {section.items && section.items.length > 0 ? (
                        <div className="format-grid">
                          {section.items.map((item) => (
                            <div className="format-panel" key={item.title}>
                              <h3>{renderCopy(item.title)}</h3>
                              <p>{renderCopy(item.body)}</p>
                            </div>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </div>
                </section>
              );
            })}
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
                  <a className="link-quiet" href="/how-to-make-flashcards-from-notes/">
                    Related: How to make flashcards from notes — the step-by-step guide
                  </a>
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

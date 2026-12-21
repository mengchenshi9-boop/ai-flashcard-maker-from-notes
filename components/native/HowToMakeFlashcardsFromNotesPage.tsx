import { SkipLink, SiteFooter, SiteHeader } from "../site/SiteChrome";
import { NotesToDeckTool } from "./NotesToDeckTool";
import { renderCopy } from "../../lib/copy-render";
import { CopyDataTable } from "../site/CopyDataTable";
import { formatDateLong, SITE_LAST_UPDATED } from "../../lib/dates";
import { uiStringsFor } from "../../lib/ui-strings";
import type { PageContent } from "../../lib/content";
import type { Route, SiteConfig } from "../../lib/site-config";

// The closing section ("turn your notes into an Anki deck now") reads after the
// FAQ, where a finished reader is ready to scroll back up to the tool.
const CLOSING_ID = "make-your-anki-deck";

type Section = PageContent["sections"][number];
type SectionItem = NonNullable<Section["items"]>[number];

// How-to guide for the home tool, in the same doc-page family as /pricing/:
// the shared header, footer, type, palette and section components; the words
// come from content/how-to-make-flashcards-from-notes.json and render as they
// are, inline links included. Card types are the family's format panels; the
// steps section renders as stacked prose, because its titles carry their own
// numbers ("1." - "5.") and a second card grid right after the first would
// read as padding (and the site's ol.steps badges would double-number them).
function CardTypeGrid({ items }: { items: SectionItem[] }) {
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

function StepList({ items }: { items: SectionItem[] }) {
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

function CopySection({
  section,
  strings,
  faq,
}: {
  section: Section;
  strings: ReturnType<typeof uiStringsFor>;
  faq: { question: string; answer: string }[];
}) {
  const items = section.items ?? [];
  // The steps section's copy lives in section.steps (the type carries both);
  // reading only items dropped every step body — and the citations inside
  // them — off the built page (post-launch finding 8, 2026-12).
  const steps = section.steps ?? [];
  return (
    <section className="section" id={section.id} key={section.id}>
      <div className="container">
        <div className="section-copy">
          <h2>{renderCopy(section.title)}</h2>
          {section.body ? <p className="section-body">{renderCopy(section.body)}</p> : null}
          {section.id === "steps" && steps.length > 0 ? <StepList items={steps} /> : null}
          {section.id === "steps" && steps.length === 0 ? <StepList items={items} /> : null}
          {section.id === "faq" ? (
            <div className="faq">
              {faq.map((item) => (
                <div className="faq-item" key={item.question}>
                  <h3>{renderCopy(item.question)}</h3>
                  <p>{renderCopy(item.answer)}</p>
                </div>
              ))}
            </div>
          ) : (
            <CardTypeGrid items={items} />
          )}
          {section.table ? <CopyDataTable table={section.table} fallbackLabel={strings.compareFeatureLabel} strings={strings} /> : null}
        </div>
      </div>
    </section>
  );
}

// The guide's Q&A lives in its schema FAQPage (the content file carries no
// separate faq array): render the same questions visibly under the faq
// section heading, so the section never promises questions it does not show.
function faqFromSchema(schema: Record<string, unknown> | undefined): { question: string; answer: string }[] {
  if (!schema) return [];
  const faqPage = schema.faqPage as
    | { mainEntity?: { name?: string; acceptedAnswer?: { text?: string } }[] }
    | undefined;
  return (faqPage?.mainEntity ?? [])
    .map((entry) => ({ question: entry.name ?? "", answer: entry.acceptedAnswer?.text ?? "" }))
    .filter((entry) => entry.question && entry.answer);
}

export default function HowToMakeFlashcardsFromNotesPage({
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
  const faq = content.faq && content.faq.length > 0 ? content.faq : faqFromSchema(content.schema);
  const updated = route.lastModified ?? SITE_LAST_UPDATED;
  const closing = content.sections.find((section) => section.id === CLOSING_ID);

  return (
    <>
      <SkipLink />
      <div className="stage-wrap">
        <SiteHeader config={config} route={{ path: "/how-to-make-flashcards-from-notes/" }} />
        <main id="main">
          {/* The guide's own tool: the same engine as the home page, right under
              the H1 and its one-line hint, so step 2 is something to do, not read. */}
          <div className="stage">
            <div className="container doc-head">
              <h1 className="doc-h1">{renderCopy(content.h1)}</h1>
              <p className="lede lede--doc">{renderCopy(content.heroText)}</p>
            </div>
            <div className="container">
              <div className="hero-tool">
                <NotesToDeckTool strings={strings} />
              </div>
            </div>
          </div>
          <div className="page-body">
            {content.sections
              .filter((section) => section.id !== CLOSING_ID)
              .map((section) => (
              <CopySection section={section} strings={strings} faq={faq} key={section.id} />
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
            {closing && (
              <section className="section" id={closing.id}>
                <div className="container">
                  <div className="section-copy">
                    <h2>{renderCopy(closing.title)}</h2>
                    <p className="section-body">{renderCopy(closing.body)}</p>
                    <div className="cta-row">
                      <a className="btn btn--primary" href="#tool">
                        {strings.toolExtract}
                      </a>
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
                  <a className="link-quiet" href="/printable-flashcard-maker/">
                    Related: Printable Flashcard Maker — print your deck free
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

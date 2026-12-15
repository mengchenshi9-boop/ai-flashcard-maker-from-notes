import { SiteFooter, SiteHeader, SkipLink } from "../site/SiteChrome";
import { renderCopy } from "../../lib/copy-render";
import { ContactForm } from "./ContactForm";
import { formatDateLong, SITE_LAST_UPDATED } from "../../lib/dates";
import { uiStringsFor } from "../../lib/ui-strings";
import type { PageContent } from "../../lib/content";
import type { Route, SiteConfig } from "../../lib/site-config";

// /contact/: the working message form is the page's primary action, first
// thing on the page, with what to include beside it; what the owner cannot
// help with follows; one way back to the tool at the end. All words come from
// content/contact.json and the shared strings. The page commits to showing
// its last-updated date like every other doc page, so it renders the same
// page-updated marker the siblings render.
export default function ContactPage({ content, config, route }: { content: PageContent; config: SiteConfig; route: Route }) {
  const strings = uiStringsFor(config.language);
  const updated = route.lastModified ?? SITE_LAST_UPDATED;
  const topics = content.sections.find((section) => section.id === "what-to-write");
  const cannot = content.sections.find((section) => section.id === "what-we-cannot-help");

  return (
    <>
      <SkipLink />
      <div className="stage-wrap">
        <SiteHeader config={config} route={{ path: "/contact/" }} />
        <main id="main">
          <div className="stage-pad">
            <div className="container contact-head">
              <h1 className="doc-h1">{renderCopy(content.h1)}</h1>
              <p className="lede lede--doc">{renderCopy(content.heroText)}</p>
            </div>
          </div>
          <div className="page-body">
            <article>
              {topics && (
                <section className="section" id={topics.id}>
                  <div className="container">
                    <div className="section-copy">
                      <h2>{renderCopy(topics.title)}</h2>
                      {topics.body && <p className="section-body">{renderCopy(topics.body)}</p>}
                    </div>
                    <div className="row-7-5">
                      <ContactForm strings={strings} />
                      <div className="contact-guide">
                        {topics.items?.map((item) => (
                          <div className="contact-topic" key={item.title}>
                            <h3>{renderCopy(item.title)}</h3>
                            <p>{renderCopy(item.body)}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </section>
              )}

              {cannot && (
                <section className="section" id={cannot.id}>
                  <div className="container">
                    <div className="section-copy">
                      <h2>{renderCopy(cannot.title)}</h2>
                      {cannot.body && <p className="section-body">{renderCopy(cannot.body)}</p>}
                      {cannot.items?.map((item) => (
                        <div className="doc-item" key={item.title}>
                          <h3>{renderCopy(item.title)}</h3>
                          <p>{renderCopy(item.body)}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </section>
              )}

              <section className="section section--cta">
                <div className="container">
                  <div className="cta-row">
                    <a className="btn btn--primary" href="/">
                      {strings.contactCta}
                    </a>
                  </div>
                  <p className="page-updated">
                    {strings.pageUpdatedLabel}{" "}
                    <time dateTime={updated}>{formatDateLong(updated)}</time>
                  </p>
                </div>
              </section>
            </article>
          </div>
        </main>
      </div>
      <SiteFooter config={config} />
    </>
  );
}

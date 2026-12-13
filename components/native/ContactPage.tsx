import { SiteFooter, SiteHeader, SkipLink } from "../site/SiteChrome";
import { renderCopy } from "../../lib/copy-render";
import { ContactForm } from "./ContactForm";
import { uiStringsFor } from "../../lib/ui-strings";
import type { PageContent } from "../../lib/content";
import type { SiteConfig } from "../../lib/site-config";

// /contact/: the working message form is the page's primary action, first
// thing on the page, with what to include beside it; what the owner cannot
// help with follows; one way back to the tool at the end. All words come from
// content/contact.json and the shared strings.
export default function ContactPage({ content, config }: { content: PageContent; config: SiteConfig }) {
  const strings = uiStringsFor(config.language);
  const topics = content.sections.find((section) => section.id === "what-to-write");
  const cannot = content.sections.find((section) => section.id === "what-we-cannot-help");

  return (
    <>
      <SkipLink />
      <div className="stage-wrap">
        <SiteHeader config={config} route={{ path: "/contact/" }} />
        <main id="main">
          <div className="stage-pad">
            <div className="container doc-head">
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
                <div className="container cta-row">
                  <a className="btn btn--primary" href="/">
                    {strings.contactCta}
                  </a>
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

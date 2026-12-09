import { SiteFooter, SiteHeader, SkipLink } from "../site/SiteChrome";
import { SitePicture } from "../site/media";
import { renderCopy } from "../../lib/copy-render";
import { ContactForm } from "./ContactForm";
import { uiStringsFor } from "../../lib/ui-strings";
import type { PageContent } from "../../lib/content";
import type { SiteConfig } from "../../lib/site-config";

export default function ContactPage({ content, config }: { content: PageContent; config: SiteConfig }) {
  const strings = uiStringsFor(config.language);
  const docSections = content.sections.filter((section) => section.id !== "limits");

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
            <section className="section" id="message">
              <div className="container row-7-5">
                <ContactForm strings={strings} />
                {content.sections[0]?.image && (
                  <figure className="figure">
                    <SitePicture src={content.sections[0].image.src} alt={content.sections[0].image.alt} sizes="420px" />
                    <figcaption>
                      {renderCopy(content.sections[0].image.caption ?? "")}
                      {content.sections[0].image.credit && (
                        <span className="figure-credit"> {renderCopy(content.sections[0].image.credit ?? "")}</span>
                      )}
                    </figcaption>
                  </figure>
                )}
              </div>
            </section>

            {docSections.map((section) => (
              <section className="section" id={section.id} key={section.id}>
                <div className="container">
                  <div className="section-copy">
                    <h2>{renderCopy(section.title)}</h2>
                    {section.body && <p className="section-body">{renderCopy(section.body)}</p>}
                  </div>
                  {section.items && (
                    <div className="contact-topics">
                      {section.items.map((item) => (
                        <div className="format-panel" key={item.title}>
                          <h3>{renderCopy(item.title)}</h3>
                          <p>{renderCopy(item.body)}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            ))}

            {content.sections.find((section) => section.id === "limits") && (
              <section className="section" id="limits">
                <div className="container">
                  <div className="section-copy">
                    <h2>{renderCopy(content.sections.find((section) => section.id === "limits")!.title)}</h2>
                    <p className="section-body">
                      {renderCopy(content.sections.find((section) => section.id === "limits")!.body ?? "")}
                    </p>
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

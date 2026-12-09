import { SkipLink, SiteFooter, SiteHeader } from "../site/SiteChrome";
import { SitePicture } from "../site/media";
import { renderCopy } from "../../lib/copy-render";
import { formatDateLong, SITE_LAST_UPDATED } from "../../lib/dates";
import { NotesToDeckTool } from "./NotesToDeckTool";
import { uiStringsFor } from "../../lib/ui-strings";
import type { PageContent } from "../../lib/content";
import type { SiteConfig } from "../../lib/site-config";

type Section = PageContent["sections"][number];
type PageImage = NonNullable<Section["image"]>;

function CaptionedImage({ image, aspect }: { image: PageImage; aspect?: "43" }) {
  return (
    <figure className={aspect === "43" ? "figure figure--43" : "figure"}>
      <SitePicture src={image.src} alt={image.alt} />
      {(image.caption || image.credit) && (
        <figcaption className="figure-caption">
          {image.caption ? renderCopy(image.caption) : null}
          {image.credit && (
            <span className="figure-credit">
              {image.sourceUrl ? <a href={image.sourceUrl}>{renderCopy(image.credit)}</a> : renderCopy(image.credit)}
            </span>
          )}
        </figcaption>
      )}
    </figure>
  );
}

export default function HomePage({ content, config }: { content: PageContent; config: SiteConfig }) {
  const strings = uiStringsFor(config.language);
  const h1 = content.h1 ?? "";
  const heroImage = content.hero;
  const sections = content.sections ?? [];
  const faq = content.faq ?? [];
  const primaryCta = content.ctas?.find((cta) => cta.primary) ?? content.ctas?.[0];
  const quietCtas = (content.ctas ?? []).filter((cta) => cta !== primaryCta);

  return (
    <>
      <SkipLink />
      <div className="stage-wrap">
        <SiteHeader config={config} route={{ path: "/" }} />
        <main id="main">
          <div className="stage">
            <div className="container">
              <h1 className="hero-h1">{renderCopy(h1)}</h1>
              <p className="lede">{strings.homeLede}</p>
            </div>
            <div className="container hero-row">
              <NotesToDeckTool strings={strings} />
              {heroImage && (
                <figure className="hero-figure">
                  <SitePicture src={heroImage.src} alt={heroImage.alt} eager />
                  {heroImage.caption && (
                    <figcaption className="figure-caption">{renderCopy(heroImage.caption)}</figcaption>
                  )}
                  {heroImage.credit && (
                    <figcaption className="figure-credit">
                      {heroImage.sourceUrl ? (
                        <a href={heroImage.sourceUrl}>{renderCopy(heroImage.credit)}</a>
                      ) : (
                        renderCopy(heroImage.credit)
                      )}
                    </figcaption>
                  )}
                </figure>
              )}
            </div>
          </div>
          <div className="page-body">
            {sections.map((section) => {
              if (section.id === "how-it-works") {
                return (
                  <section className="section" id="how-it-works" key={section.id}>
                    <div className="container row-6-6">
                      <div>
                        <h2>{renderCopy(section.title)}</h2>
                        <p className="section-lead">{renderCopy(content.heroText ?? section.body ?? "")}</p>
                        {content.heroText && section.body && (
                          <p className="section-body">{renderCopy(section.body)}</p>
                        )}
                        <ol className="steps">
                          {(section.steps ?? []).map((step) => (
                            <li key={step.title}>
                              <h3>{renderCopy(step.title)}</h3>
                              <p>{renderCopy(step.body)}</p>
                            </li>
                          ))}
                        </ol>
                      </div>
                      {section.image && <CaptionedImage image={section.image} />}
                    </div>
                  </section>
                );
              }
              if (section.id === "formats") {
                return (
                  <section className="section" id="formats" key={section.id}>
                    <div className="container row-7-5">
                      <div>
                        <h2>{renderCopy(section.title)}</h2>
                        <p className="section-body">{renderCopy(section.body ?? "")}</p>
                        <table className="format-table">
                          <tbody>
                            {(section.table?.rows ?? []).map((row) => (
                              <tr key={row.cells[0]}>
                                <th scope="row">{renderCopy(row.cells[0])}</th>
                                <td>
                                  <span
                                    className={`format-dot format-dot--${row.status === "working" ? "ok" : "check"}`}
                                    aria-hidden="true"
                                  />
                                  <span className="format-status">
                                    {row.status === "working"
                                      ? strings.formatWorking
                                      : strings.formatUnconfirmed}
                                  </span>
                                  <span className="format-what">{renderCopy(row.cells[1])}</span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </section>
                );
              }
              if (section.id === "why-free") {
                return (
                  <section className="section" id="why-free" key={section.id}>
                    <div className="container row-7-5">
                      <div>
                        <h2>{renderCopy(section.title)}</h2>
                        <p className="section-body">{renderCopy(section.body ?? "")}</p>
                      </div>
                      {section.image && <CaptionedImage image={section.image} aspect="43" />}
                    </div>
                  </section>
                );
              }
              return (
                <section className="section" id={section.id} key={section.id}>
                  <div className="container">
                    <div className="section-copy">
                      <h2>{renderCopy(section.title)}</h2>
                      {section.body && <p className="section-body">{renderCopy(section.body)}</p>}
                    </div>
                  </div>
                </section>
              );
            })}
            <section className="section" id="faq">
              <div className="container">
                <div className="section-copy">
                  <h2>{strings.faqHeading}</h2>
                  <div className="faq">
                  {faq.map((item) => (
                    <div className="faq-item" key={item.question}>
                      <h3>{renderCopy(item.question)}</h3>
                      <p>{renderCopy(item.answer)}</p>
                    </div>
                  ))}
                </div>
                </div>
              </div>
            </section>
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
                  <time dateTime={SITE_LAST_UPDATED}>{formatDateLong(SITE_LAST_UPDATED)}</time>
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

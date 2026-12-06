import { siteConfig as config } from "../../lib/site-config";
import { uiStringsFor } from "../../lib/ui-strings";
import { SiteChrome } from "../site/SiteChrome";
import { ContactForm } from "./ContactForm";
import { CopySectionView, FaqView, PageHero } from "./PageSections";
import content from "../../content/contact.json";

const strings = uiStringsFor(config.language);

function ContactPage() {
  return (
    <SiteChrome>
      <main id="main"><article className="page-article">
        <PageHero h1={content.h1} heroText={content.heroText} />
        <section className="section tool-card-wrap" aria-label={strings.contactMessageLabel}>
          <div className="tool-card contact-card">
            <ContactForm strings={strings} />
          </div>
        </section>
        {content.sections.map((s) => (
          <CopySectionView key={s.id} section={s} />
        ))}
        <section className="section section--tone">
          <FaqView faq={(content as { faq?: { question: string; answer: string }[] }).faq ?? []} />
        </section>
      </article></main>
    </SiteChrome>
  );
}

export default ContactPage;

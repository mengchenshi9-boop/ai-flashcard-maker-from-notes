import { Container, Section } from "@/components/Layout";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { PageBody } from "./PageBody";
import { ContactForm } from "./ContactForm";
import { uiStringsFor } from "@/lib/ui-strings";

/**
 * The contact page: the form is the page's key element and sits where the eye
 * lands, above the supporting copy. Retention is stated beside the form before
 * anything is submitted.
 */
export function ContactPage({ content }: { content: import("@/lib/content").PageContent }) {
  return (
    <>
      <SiteHeader />
      <main id="main">
        <Section level={1} className="hero">
          <Container>
            <div className="hero-head">
              <h1>{content.h1}</h1>
              <p className="lead">{content.heroText}</p>
            </div>
            <ContactForm strings={uiStringsFor("en")} />
          </Container>
        </Section>
        <PageBody content={content} />
      </main>
      <SiteFooter />
    </>
  );
}

export default ContactPage;

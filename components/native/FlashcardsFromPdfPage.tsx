import { Container, Section, Closing } from "@/components/Layout";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { PageBody } from "./PageBody";
import { NotesToDeckTool } from "./NotesToDeckTool";
import { uiStringsFor } from "@/lib/ui-strings";

/**
 * The PDF landing page: same tool, introduced for lecture slides and report
 * PDFs — drop the file, get the deck. The copy under it answers the questions
 * a PDF-first visitor asks and ends back at the tool.
 */
export function FlashcardsFromPdfPage({ content }: { content: import("@/lib/content").PageContent }) {
  const cta = content.ctas[0]?.label ?? "Make flashcards from your PDF";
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
            <NotesToDeckTool strings={uiStringsFor("en")} />
          </Container>
        </Section>
        <PageBody content={content} />
        <Closing
          id="start"
          title={cta}
          line="Your PDF is read in your browser on the free lane; nothing is uploaded."
          action={
            <a className="btn btn--primary" href="#tool">
              {cta}
            </a>
          }
        />
      </main>
      <SiteFooter />
    </>
  );
}

export default FlashcardsFromPdfPage;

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
              <p className="lead">{renderCopy(content.heroText)}</p>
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


function renderCopy(value: string) {
  const text = String(value ?? "");
  const chunks = text.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\([^)\s]+\))/g);
  return chunks.map((chunk, index) => {
    const bold = /^\*\*([^*]+)\*\*$/.exec(chunk);
    if (bold) return <strong key={index}>{bold[1]}</strong>;
    const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(chunk);
    if (!link) return chunk;
    const label = link[1];
    const href = link[2];
    if (href.startsWith("https://")) {
      return <a key={index} href={href} data-prose-link="" rel="nofollow noopener" target="_blank">{label}</a>;
    }
    return <a key={index} href={href} data-prose-link="">{label}</a>;
  });
}

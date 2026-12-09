import { Container, Section } from "@/components/Layout";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { PageBody, ClosingToTool } from "./PageBody";

/**
 * The guide page: three free methods, written as a guide — it links the reader
 * to the tool rather than carrying the tool again. The body's sections are the
 * methods in the order the reader compares them; the page ends back at the tool.
 */
export function HowToMakeFlashcardsFromNotesPage({ content }: { content: import("@/lib/content").PageContent }) {
  const cta = content.ctas[0]?.label ?? "Make flashcards from your notes";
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
          </Container>
        </Section>
        <PageBody content={content} />
        <ClosingToTool title={cta} line="Method one runs in your browser right now, on your own notes." label={cta} />
      </main>
      <SiteFooter />
    </>
  );
}

export default HowToMakeFlashcardsFromNotesPage;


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

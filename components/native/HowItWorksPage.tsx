import { Container, Section } from "@/components/Layout";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { PageBody, ClosingToTool } from "./PageBody";

/**
 * The how-it-works page: the four steps from notes to flashcards, in the order
 * the visitor performs them. The body's step sections walk the path; the page
 * ends with the tool's own verb.
 */
export function HowItWorksPage({ content }: { content: import("@/lib/content").PageContent }) {
  const cta = content.ctas[0]?.label ?? "Turn your notes into flashcards";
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
        <ClosingToTool title={cta} line="Every step happens on your notes, in your browser." label={cta} />
      </main>
      <SiteFooter />
    </>
  );
}

export default HowItWorksPage;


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

import { Container, Section } from "@/components/Layout";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { PageBody, ClosingToTool } from "./PageBody";

/**
 * The comparison page: four flashcard makers compared. The comparison table is
 * the page's key element, carried by the body's table section; the copy states
 * the approved facts once each and the page ends back at our tool.
 */
export function BestOnlineFlashcardMakerPage({ content }: { content: import("@/lib/content").PageContent }) {
  const cta = content.ctas[0]?.label ?? "Try it free";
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
        <ClosingToTool
          title={cta}
          line="Free, no sign-up: paste your notes and see the deck before any other tool asks you for an account."
          label={cta}
        />
      </main>
      <SiteFooter />
    </>
  );
}

export default BestOnlineFlashcardMakerPage;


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

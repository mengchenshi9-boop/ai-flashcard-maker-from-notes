import { Container, Section, Closing } from "@/components/Layout";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { PageBody } from "./PageBody";
import { NotesToDeckTool } from "./NotesToDeckTool";
import { uiStringsFor } from "@/lib/ui-strings";

/**
 * The home page: the tool first — paste or drop notes, press the one button,
 * get a deck below. The sections under it answer the questions the page's
 * visitors ask, in the order they ask them, and the page ends back at the tool.
 */
export function HomePage({ content }: { content: import("@/lib/content").PageContent }) {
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
          title={content.ctas[0]?.label ?? "Make your flashcards"}
          line="Your notes stay on your device: the free tool runs entirely in your browser."
          action={
            <a className="btn btn--primary" href="#tool">
              {content.ctas[0]?.label ?? "Make flashcards"}
            </a>
          }
        />
      </main>
      <SiteFooter />
    </>
  );
}

export default HomePage;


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

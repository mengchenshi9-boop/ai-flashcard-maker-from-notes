import { Container, Section, Closing } from "@/components/Layout";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { PageBody } from "./PageBody";
import { PricingPlans } from "./PricingPlans";
import { uiStringsFor } from "@/lib/ui-strings";

/**
 * The pricing page: a conventional, scannable pricing page — the plan cards
 * first, then the facts, the comparison and the questions. The approved copy's
 * "plans" section is rendered by PricingPlans (the interactive cards), so it
 * is skipped by PageBody.
 */
export function PricingPage({ content }: { content: import("@/lib/content").PageContent }) {
  const plansSection = content.sections.find((s) => s.id === "plans");
  const plans = (plansSection?.items ?? []).map((item) => ({
    title: item.title,
    body: item.body,
  }));
  const rest = { ...content, sections: content.sections.filter((s) => s.id !== "plans") };
  const cta = content.ctas[0]?.label ?? "Start free";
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
            {plansSection ? (
              <div id={plansSection.id}>
                <PricingPlans strings={uiStringsFor("en")} plans={plans} />
              </div>
            ) : null}
          </Container>
        </Section>
        <PageBody content={rest} />
        <Closing
          id="start"
          title={cta}
          line="The browser tool is free and unlimited: no account, no card, no clock."
          action={
            <a className="btn btn--primary" href="/#tool">
              {cta}
            </a>
          }
        />
      </main>
      <SiteFooter />
    </>
  );
}

export default PricingPage;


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

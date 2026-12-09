import Link from "next/link";
import type { ReactNode } from "react";
import { Container, Section, Points, Cards, Closing, type Point } from "@/components/Layout";
import { renderCopy } from "@/lib/copy-render";
import type { PageContent, PageSection, PageTable } from "@/lib/content";

// Shared section renderer: a page maps its approved sections through this,
// in the array's order, so the owner's Studio order is what renders. The
// page around it is each route's own composition. Sections carry their shape
// in their fields (steps, cards, table), not in a kind field, so the kind is
// inferred here.

function Prose({ text }: { text: string }) {
  return <div className="prose">{renderCopy(text)}</div>;
}

function SectionImage({ image }: { image: { src: string; alt: string; credit?: string; sourceUrl?: string } }) {
  return (
    <figure className="section-figure">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={image.src} alt={image.alt} loading="lazy" />
      <figcaption>
        {image.credit}
        {image.credit && image.sourceUrl ? " · " : null}
        {image.sourceUrl ? <a href={image.sourceUrl}>{new URL(image.sourceUrl).hostname}</a> : null}
      </figcaption>
    </figure>
  );
}

function inferKind(section: PageSection): "steps" | "cards" | "table" | "faq" | "points" | "text" {
  if (section.id === "faq") return "faq";
  const anySection = section as unknown as {
    steps?: unknown[];
    cards?: unknown[];
    items?: unknown[];
    table?: unknown;
  };
  if (anySection.steps?.length) return "steps";
  if (anySection.cards?.length) return "cards";
  if (anySection.table) return "table";
  if (anySection.items?.length) return "points";
  return "text";
}

function renderTable(table: PageTable) {
  if (!table.rows?.length) return null;
  return (
    <div className="table-scroll">
      <table className="compare-table">
        <thead>
          <tr>
            {(table.columns ?? []).map((cell, i) => (
              <th key={i} scope="col">
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, i) => (
            <tr key={i} data-record={row.recordKey}>
              {row.cells.map((cell, j) =>
                j === 0 ? (
                  <th key={j} scope="row">
                    {cell}
                  </th>
                ) : (
                  <td key={j}>{cell}</td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// A drafted page renders its approved sections in the content's order, then
// its FAQ, all through this one renderer.
export function PageBody({ content }: { content: PageContent }) {
  const hasFaqSection = content.sections.some((s) => inferKind(s) === "faq");
  return (
    <>
      {content.sections.map((section) => renderSection(section, 2, content))}
      {content.faq?.length && !hasFaqSection ? (
        <FaqSection title="Questions people ask" faq={content.faq} />
      ) : null}
    </>
  );
}

export function renderSection(section: PageSection, level: 2 | 3 = 2, content?: PageContent): ReactNode {
  const kind = inferKind(section);
  if (kind === "faq" && content?.faq?.length) {
    return <FaqSection key={section.id} title={section.title} faq={content.faq} />;
  }
  if (kind === "table") {
    return (
      <Section key={section.id} id={section.id} title={section.title} lead={section.lead} level={level}>
        {renderTable((section as unknown as { table?: PageTable }).table ?? { columns: [], rows: [] })}
        {section.body ? <Prose text={section.body} /> : null}
      </Section>
    );
  }
  if (section.image && kind === "text") {
    return (
      <Section key={section.id} id={section.id} title={section.title} lead={section.lead} level={level}>
        <Prose text={section.body ?? ""} />
        <SectionImage image={section.image as { src: string; alt: string; credit?: string; sourceUrl?: string }} />
      </Section>
    );
  }
  switch (kind) {
    case "points":
      return (
        <Section key={section.id} id={section.id} title={section.title} lead={section.lead} level={level}>
          <Cards>
            {((section as unknown as { items?: { title?: string; body?: string }[] }).items ?? []).map((item, index) => (
              <div className="index-card" key={item.title ?? index}>
                <div className="ss-point index-card-body">
                  {item.title ? <p className="ss-point-title">{item.title}</p> : null}
                  <Prose text={item.body ?? ""} />
                </div>
              </div>
            ))}
          </Cards>
        </Section>
      );
    case "cards":
      return (
        <Section key={section.id} id={section.id} title={section.title} lead={section.lead} level={level}>
          <Cards>
            {((section as unknown as { cards?: { title: string; body?: string }[] }).cards ?? []).map((card) => (
              <div className="index-card" key={card.title}>
                <div className="ss-point index-card-body">
                  {card.title ? <p className="ss-point-title">{card.title}</p> : null}
                  <Prose text={card.body ?? ""} />
                </div>
              </div>
            ))}
          </Cards>
        </Section>
      );
    case "steps":
      return (
        <Section key={section.id} id={section.id} title={section.title} lead={section.lead} level={level}>
          <Points
            ordered
            items={((section as unknown as { steps?: { title?: string; body?: string }[] }).steps ?? []).map(
              (item, index) => ({
                key: `${section.id}-${index}`,
                title: item.title,
                text: <Prose text={item.body ?? ""} />,
              }),
            )}
          />
        </Section>
      );
    default:
      return (
        <Section key={section.id} id={section.id} title={section.title} lead={section.lead} level={level}>
          <Prose text={section.body ?? ""} />
        </Section>
      );
  }
}

export function FaqSection({ title, faq }: { title: string; faq: NonNullable<PageContent["faq"]> }) {
  return (
    <Section id="faq" title={title}>
      <div className="faq-list">
        {faq.map((item) => (
          <details className="faq-item" key={item.question}>
            <summary>{item.question}</summary>
            <p>{renderCopy(item.answer)}</p>
          </details>
        ))}
      </div>
    </Section>
  );
}

export function ClosingToTool({ title, line, label }: { title: string; line: string; label: string }) {
  return (
    <Closing
      title={title}
      line={line}
      action={
        <Link className="btn btn--primary" href="/#tool">
          {label}
        </Link>
      }
    />
  );
}

export type { Point };

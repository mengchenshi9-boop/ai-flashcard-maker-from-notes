// The page's own copy, rendered. Every frozen string from content/*.json is
// printed through renderCopy, so the inline [links] and **bold** in the
// approved copy become real elements instead of bare brackets.
import Link from "next/link";
import type { ReactNode } from "react";
import { siteConfig } from "../../lib/site-config";
import { uiStringsFor, formatMessage } from "../../lib/ui-strings";
import { renderCopy } from "../../lib/copy-render";

export type CopySection = {
  id: string;
  title: string;
  body?: string;
  items?: { title: string; body: string; includes?: string[] }[];
  steps?: { title: string; body: string }[];
  image?: { src: string; alt: string; credit?: string; sourceUrl?: string };
  table?: {
    caption?: string;
    columns: string[];
    rows: { cells: string[] }[];
  };
};

export function CopySectionView({ section }: { section: CopySection }) {
  return (
    <section className="page-section" id={section.id}>
      <h2>{section.title}</h2>
      <div className="page-section-main">
        {section.body ? <p className="section-body">{renderCopy(section.body)}</p> : null}
        {section.steps ? (
          <ol className="steps">
            {section.steps.map((step) => (
              <li key={step.title}>
                <h3>{step.title}</h3>
                <p>{renderCopy(step.body)}</p>
              </li>
            ))}
          </ol>
        ) : null}
        {section.items ? (
          <ul className="ss-cards">
            {section.items.map((item) => (
              <li className="format-card" key={item.title}>
                <h3>{item.title}</h3>
                <p>{renderCopy(item.body)}</p>
              </li>
            ))}
          </ul>
        ) : null}
        {section.table ? (
          <div className="table-scroll">
            <table className="compare-table">
              {section.table.caption ? <caption>{section.table.caption}</caption> : null}
              <thead>
                <tr>
                  {section.table.columns.map((col) => (
                    <th scope="col" key={col}>
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {section.table.rows.map((row) => {
                  const cells = row.cells.slice(1);
                  const missing = section.table!.columns.length - row.cells.length;
                  return (
                    <tr key={row.cells[0]}>
                      <th scope="row">{row.cells[0]}</th>
                      {cells.map((cell, i) => (
                        <td key={i}>{renderCopy(cell)}</td>
                      ))}
                      {missing > 0
                        ? Array.from({ length: missing }, (_, i) => (
                            <td key={`pad-${i}`} aria-hidden="true" />
                          ))
                        : null}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>
      {section.image ? (
        <figure className="media-fig">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={section.image.src}
            alt={section.image.alt}
            loading="lazy"
            width={640}
            height={480}
          />
          <figcaption>
            {section.image.credit && section.image.sourceUrl ? (
              <>
                {section.image.alt} —{" "}
                <a href={section.image.sourceUrl} rel="noopener">
                  {section.image.credit}
                </a>
              </>
            ) : (
              section.image.alt
            )}
          </figcaption>
        </figure>
      ) : null}
    </section>
  );
}

export function PageHero({ h1, heroText }: { h1: string; heroText: string }) {
  return (
    <header className="page-hero">
      <div className="container">
        <h1>{h1}</h1>
        <p className="lead">{renderCopy(heroText)}</p>
        <UpdatedNote label={uiStringsFor(siteConfig.language).legalLastUpdated} />
      </div>
    </header>
  );
}

export function UpdatedNote({ label }: { label: string }) {  return (
    <p className="updated-note">
      <time dateTime="2026-12-05">{formatMessage(label, { date: "2026-12-05" })}</time>
    </p>
  );
}

export function FaqView({
  faq,
  heading,
  id = "faq",
}: {
  faq: { question: string; answer: string }[];
  heading?: string;
  id?: string;
}) {
  if (!faq.length) return null;
  return (
    <section className="page-section page-section--narrow" id={id}>
      <h2>{heading ?? uiStringsFor(siteConfig.language).faqHeading}</h2>
      {faq.map((item) => (
        <details className="faq-item" key={item.question}>
          <summary>{item.question}</summary>
          <p>{renderCopy(item.answer)}</p>
        </details>
      ))}
    </section>
  );
}

export function ClosingBand({
  title,
  href,
  label,
}: {
  title: string;
  href: string;
  label: string;
}) {
  return (
    <section className="closing-band">
      <div className="container closing-band-inner">
        <h2>{title}</h2>
        <Link className="btn btn--primary" href={href}>
          {label}
        </Link>
      </div>
    </section>
  );
}

export function ToolStage({
  id,
  label,
  children,
}: {
  id: string;
  label: string;
  children: ReactNode;
}) {
  return (
    <section className="section tool-card-wrap" id={id} aria-label={label}>
      <div className="tool-card">{children}</div>
    </section>
  );
}

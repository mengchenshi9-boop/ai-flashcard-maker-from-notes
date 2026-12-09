import type { ReactNode } from "react";

// The approved copy is plain text with light inline markup: [label](href)
// links and `code`. renderCopy turns a string of it into React nodes — no
// dangerouslySetInnerHTML, no HTML from copy ever reaches the page.

const PATTERN = /\[([^\]]+)\]\(([^)\s]+)\)|`([^`]+)`/g;

export function renderCopy(input: string): ReactNode {
  if (!input.includes("[") && !input.includes("`")) return input;
  const nodes: ReactNode[] = [];
  let last = 0;
  let key = 0;
  for (const match of input.matchAll(PATTERN)) {
    const start = match.index ?? 0;
    if (start > last) nodes.push(input.slice(last, start));
    if (match[1] !== undefined) {
      const href = match[2];
      const internal = href.startsWith("/");
      nodes.push(
        internal ? (
          <a key={key++} href={href}>
            {match[1]}
          </a>
        ) : (
          <a key={key++} href={href} target="_blank" rel="noopener noreferrer">
            {match[1]}
          </a>
        )
      );
    } else {
      nodes.push(<code key={key++}>{match[3]}</code>);
    }
    last = start + match[0].length;
  }
  if (last < input.length) nodes.push(input.slice(last));
  return nodes;
}

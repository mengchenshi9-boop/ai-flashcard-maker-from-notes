import type { ReactNode } from "react";

/**
 * The site's one copy renderer. The approved copy in content/*.json carries
 * its own inline markdown — [label](href) links and **bold** — and a frozen
 * string printed as a bare expression would show those brackets on the page.
 * Every page prints frozen copy through this; plain text passes through
 * unchanged.
 */
export function renderCopy(text: string): ReactNode[] {
  // A paragraph that opens with "> " is a quoted example: rendered as a
  // block-styled span (copy sits inside a <p>, so a blockquote element would
  // be reparented by the HTML parser and swallow the text after it) so the
  // sample text reads as something to paste, not as prose.
  if (text.includes("\n") && text.split("\n").some((l) => /^>\s?/.test(l))) {
    const quotedParts: ReactNode[] = [];
    text.split(/(\n+)/).forEach((block, i) => {
      if (!block || /^\n+$/.test(block)) return;
      const quoted = block.split("\n").every((l) => /^>\s?/.test(l));
      const content = renderCopy(quoted ? block.replace(/^>\s?/gm, " ").replace(/\n/g, " ").trim() : block);
      quotedParts.push(quoted ? <span key={`q${i}`} className="copy-quote">{content}</span> : <span key={`p${i}`}>{content}</span>);
    });
    return quotedParts;
  }
  const parts: ReactNode[] = [];
  const re = /\[([^\]]+)\]\(([^)\s]+)\)|\*\*([^*]+)\*\*/g;
  let last = 0;
  let key = 0;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text))) {
    if (match.index > last) parts.push(text.slice(last, match.index));
    if (match[1] !== undefined) {
      parts.push(
        <a key={key++} href={match[2]}>
          {match[1]}
        </a>
      );
    } else {
      parts.push(<strong key={key++}>{match[3]}</strong>);
    }
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

import type { ReactNode } from "react";

/**
 * The site's one copy renderer. The approved copy in content/*.json carries
 * its own inline markdown — [label](href) links and **bold** — and a frozen
 * string printed as a bare expression would show those brackets on the page.
 * Every page prints frozen copy through this; plain text passes through
 * unchanged.
 */
export function renderCopy(text: string): ReactNode[] {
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

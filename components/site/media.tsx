import type { ReactNode } from "react";
import { imageDerivatives } from "../../lib/images";

/** Inline markdown links ([text](url)) rendered as anchors: the approved
 * copy carries its own links; this renders them, it does not rewrite them. */
export function inlineMd(text: string): ReactNode[] {
  const parts: ReactNode[] = [];
  const re = /\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let key = 0;
  while ((match = re.exec(text))) {
    if (match.index > last) parts.push(text.slice(last, match.index));
    parts.push(
      <a key={key++} href={match[2]}>
        {match[1]}
      </a>
    );
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

/** A site image with its derived AVIF/WebP variants when the build made
 * them, falling back to the original file. */
export function SitePicture({
  src,
  alt,
  width,
  height,
  eager,
  sizes,
}: {
  src: string;
  alt: string;
  width?: number;
  height?: number;
  eager?: boolean;
  sizes?: string;
}) {
  const derived = imageDerivatives(src);
  if (!derived) {
    return <img src={src} alt={alt} width={width} height={height} loading={eager ? "eager" : "lazy"} />;
  }
  return (
    <picture>
      {derived.sources.map((source) => (
        <source key={source.type} type={source.type} srcSet={source.srcSet} sizes={sizes} />
      ))}
      <img
        src={src}
        alt={alt}
        width={width ?? derived.width}
        height={height ?? derived.height}
        loading={eager ? "eager" : "lazy"}
      />
    </picture>
  );
}

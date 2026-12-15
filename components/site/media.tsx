import { imageDerivatives } from "../../lib/images";
import type { PageImage } from "../../lib/content";

/** A site image with its derived AVIF/WebP variants when the build made
 * them, falling back to the original file. */
export function SitePicture({
  src,
  alt,
  width,
  height,
  eager,
  sizes,
  fetchPriority,
}: {
  src: string;
  alt: string;
  width?: number;
  height?: number;
  eager?: boolean;
  sizes?: string;
  fetchPriority?: "high" | "low" | "auto";
}) {
  const derived = imageDerivatives(src);
  if (!derived) {
    return <img src={src} alt={alt} width={width} height={height} loading={eager ? "eager" : "lazy"} fetchPriority={fetchPriority} />;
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
        fetchPriority={fetchPriority}
      />
    </picture>
  );
}

/** A copy-carried photo: the section's image with the credit its content
 * names (licence credit with the source link) as the caption. One renderer
 * so every page's figure looks the same and no page keeps a figure rule. */
export function CopyFigure({ image, sizes }: { image: PageImage; sizes?: string }) {
  return (
    <figure className="figure">
      <SitePicture src={image.src} alt={image.alt} sizes={sizes} />
      {image.credit ? (
        <figcaption className="figure-caption">
          Photo:{" "}
          {image.sourceUrl ? (
            <a href={image.sourceUrl} rel="noopener">
              {image.credit}
            </a>
          ) : (
            image.credit
          )}
        </figcaption>
      ) : null}
    </figure>
  );
}

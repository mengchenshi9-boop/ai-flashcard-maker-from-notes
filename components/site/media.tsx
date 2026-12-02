import { imageDerivatives } from "../../lib/images";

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

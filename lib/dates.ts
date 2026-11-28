/** The date the site's content was last meaningfully updated (rendered as the
 * pages' last-updated marker; bump it whenever page copy or plan facts change). */
export const SITE_LAST_UPDATED = "2026-11-28";

/** A date as the site's language writes it ("28 November 2026" for en). */
export function formatDateLong(iso: string, language = "en"): string {
  const normalized = iso.length === 10 ? `${iso}T00:00:00` : iso;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString(language === "en" ? "en-GB" : language, {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

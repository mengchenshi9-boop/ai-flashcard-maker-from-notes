import { LegalDocument } from "./LegalDocument";
import type { PageContent } from "../../lib/content";
import type { SiteConfig } from "../../lib/site-config";

export default function RefundsPage({ content, config }: { content: PageContent; config: SiteConfig }) {
  return (
    <LegalDocument
      content={content}
      config={config}
      path="/refunds/"
      related={[
        {
          label: "Related: Printable flashcard maker — print your deck as A4 or Letter sheets",
          href: "/printable-flashcard-maker/",
        },
      ]}
    />
  );
}

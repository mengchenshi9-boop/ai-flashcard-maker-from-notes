import { LegalDocument } from "./LegalDocument";
import type { PageContent } from "../../lib/content";
import type { SiteConfig } from "../../lib/site-config";

export default function TermsPage({ content, config }: { content: PageContent; config: SiteConfig }) {
  return <LegalDocument content={content} config={config} path="/terms/" />;
}

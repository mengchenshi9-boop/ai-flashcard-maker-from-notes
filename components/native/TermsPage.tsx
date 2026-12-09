import { LegalDocument } from "./LegalDocument";
import { siteConfig } from "@/lib/site-config";

export function TermsPage({ content }: { content: import("@/lib/content").PageContent }) {
  return <LegalDocument config={siteConfig} path={"/terms/"} content={content} />;
}

export default TermsPage;

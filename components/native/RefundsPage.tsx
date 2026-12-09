import { LegalDocument } from "./LegalDocument";
import { siteConfig } from "@/lib/site-config";

export function RefundsPage({ content }: { content: import("@/lib/content").PageContent }) {
  return <LegalDocument config={siteConfig} path={"/refunds/"} content={content} />;
}

export default RefundsPage;

import { LegalDocument } from "./LegalDocument";
import { siteConfig } from "@/lib/site-config";

export function RefundPage({ content }: { content: import("@/lib/content").PageContent }) {
  return <LegalDocument config={siteConfig} path={"/refund/"} content={content} />;
}

export default RefundPage;

import { LegalDocument } from "./LegalDocument";
import { siteConfig } from "@/lib/site-config";

export function CookiesPage({ content }: { content: import("@/lib/content").PageContent }) {
  return <LegalDocument config={siteConfig} path={"/cookies/"} content={content} />;
}

export default CookiesPage;

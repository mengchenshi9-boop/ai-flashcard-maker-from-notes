import { LegalDocument } from "./LegalDocument";
import { siteConfig } from "@/lib/site-config";

export function PrivacyPage({ content }: { content: import("@/lib/content").PageContent }) {
  return <LegalDocument config={siteConfig} path={"/privacy/"} content={content} />;
}

export default PrivacyPage;

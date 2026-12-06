import { siteConfig as config } from "../../lib/site-config";
import { uiStringsFor } from "../../lib/ui-strings";
import { SiteChrome } from "../site/SiteChrome";
import {
  CopySectionView,
  PageHero,
  UpdatedNote,
} from "./PageSections";
import content from "../../content/privacy.json";

const strings = uiStringsFor(config.language);

function PrivacyPage() {
  return (
    <SiteChrome>
      <main id="main"><article className="page-article">
        <PageHero h1={content.h1} heroText={content.heroText} />
        <div className="section legal">
          <UpdatedNote label={strings.legalLastUpdated} />
          {content.sections.map((s) => (
            <CopySectionView key={s.id} section={s} />
          ))}
        </div>
      </article></main>
    </SiteChrome>
  );
}

export default PrivacyPage;

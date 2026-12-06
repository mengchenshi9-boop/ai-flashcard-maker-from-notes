import { siteConfig as config } from "../../lib/site-config";
import { uiStringsFor } from "../../lib/ui-strings";
import { SiteChrome } from "../site/SiteChrome";
import { PricingPlans } from "./PricingPlans";
import {
  CopySectionView,
  FaqView,
  PageHero,
  UpdatedNote,
} from "./PageSections";
import content from "../../content/pricing.json";

const strings = uiStringsFor(config.language);

function PricingPage() {
  const plans = content.sections[0].items ?? [];
  const rest = content.sections.slice(1);
  return (
    <SiteChrome>
      <main id="main"><article className="page-article">
        <PageHero h1={content.h1} heroText={content.heroText} />
        <section className="section" id="plans" aria-label={strings.pricingLegend}>
          <PricingPlans
            items={plans.map((p) => ({ ...p, title: p.title.split(" — ")[0] }))}
            strings={strings}
            freeHref="/"
            freeLabel={strings.planUseFree}
          />
        </section>
        {rest.map((s) => (
          <CopySectionView key={s.id} section={s} />
        ))}
        <section className="section section--tone">
          <div className="container">
            <UpdatedNote label={strings.pricingUpdatedLabel} />
            <FaqView faq={content.faq} />
          </div>
        </section>
      </article></main>
    </SiteChrome>
  );
}

export default PricingPage;

import { siteConfig as config } from "../../lib/site-config";
import { uiStringsFor } from "../../lib/ui-strings";
import { SiteChrome } from "../site/SiteChrome";
import {
  CopySectionView,
  FaqView,
  PageHero,
} from "./PageSections";
import content from "../../content/how-to-make-flashcards-from-notes.json";

const strings = uiStringsFor(config.language);

function HowToMakeFlashcardsFromNotesPage() {
  return (
    <SiteChrome>
      <main id="main"><article className="page-article">
        <PageHero h1={content.h1} heroText={content.heroText} />
        {content.sections.map((s) => (
          <CopySectionView key={s.id} section={s} />
        ))}
        <section className="section section--tone">
          <FaqView faq={content.faq} />
        </section>
        <section className="section closing">
          <div className="container closing-inner">
            <h2>{strings.backToTool}</h2>
            <a className="btn btn--primary" href="/#tool">
              {strings.toolExtract}
            </a>
          </div>
        </section>
      </article></main>
    </SiteChrome>
  );
}

export default HowToMakeFlashcardsFromNotesPage;

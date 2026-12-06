import { siteConfig as config } from "../../lib/site-config";
import { uiStringsFor } from "../../lib/ui-strings";
import { SiteChrome } from "../site/SiteChrome";
import { NotesToDeckTool } from "./NotesToDeckTool";
import {
  CopySectionView,
  FaqView,
  PageHero,
  ToolStage,
} from "./PageSections";
import content from "../../content/flashcards-from-pdf.json";

const strings = uiStringsFor(config.language);

function FlashcardsFromPdfPage() {
  return (
    <SiteChrome>
      <main id="main"><article className="page-article">
        <PageHero h1={content.h1} heroText={content.heroText} />
        <ToolStage id="tool" label={strings.toolAriaLabel}>
          <NotesToDeckTool strings={strings} />
        </ToolStage>
        {content.sections.map((s) => (
          <CopySectionView key={s.id} section={s} />
        ))}
        <section className="section section--tone">
          <FaqView faq={content.faq} />
        </section>
        <section className="section closing">
          <div className="container closing-inner">
            <h2>{strings.backToTool}</h2>
            <a className="btn btn--primary" href="#tool">
              {strings.toolExtract}
            </a>
          </div>
        </section>
      </article></main>
    </SiteChrome>
  );
}

export default FlashcardsFromPdfPage;

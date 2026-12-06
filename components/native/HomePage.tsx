// The home page: the flashcard maker first, then the page's approved
// sections in the order content/home.json gives them, ending back at the tool.
import { SiteChrome } from "../site/SiteChrome";
import { siteConfig as config } from "../../lib/site-config";
import { uiStringsFor } from "../../lib/ui-strings";
import { NotesToDeckTool } from "./NotesToDeckTool";
import { LectureAudioToDeckTool } from "./LectureAudioToDeckTool";
import { ContactForm } from "./ContactForm";
import {
  CopySectionView,
  FaqView,
  ClosingBand,
  UpdatedNote,
  type CopySection,
} from "./PageSections";
import home from "../../content/home.json";

const page = home as unknown as {
  h1: string;
  description: string;
  heroText: string;
  ctas: { label: string; href: string; primary?: boolean }[];
  sections: CopySection[];
  faq?: { question: string; answer: string }[];
};

export function HomePage() {
  const strings = uiStringsFor(config.language);
  return (
    <SiteChrome>
      <main id="main"><article className="page-article">
        <div className="container page-hero">
          <h1>{page.h1}</h1>
          <p className="lead">{page.heroText}</p>
          <UpdatedNote label={strings.legalLastUpdated} />
        </div>
        <section id="tool" className="container tool-stage" aria-label="Flashcard maker">
          <NotesToDeckTool strings={strings} />
          <p className="tool-privacy">{strings.privacyFact}</p>
          <LectureAudioToDeckTool strings={strings} />
        </section>
        {page.sections.map((section) => (
          <CopySectionView section={section} key={section.id} />
        ))}
        <FaqView faq={page.faq ?? []} heading={strings.faqHeading} />
        <section id="contact" className="container section" aria-labelledby="contact-heading">
          <h2 className="section-heading" id="contact-heading">{strings.homeContactHeading}</h2>
          <p className="section-body">{strings.homeContactLead}</p>
          <ContactForm strings={strings} />
        </section>
        <ClosingBand
          title="Ready to turn notes into cards?"
          href="#tool"
          label="Make flashcards from my notes"
        />
      </article></main>
    </SiteChrome>
  );
}

export default HomePage;

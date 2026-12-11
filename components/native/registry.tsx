import type { ComponentType } from "react";

import type { Route, SiteConfig } from "../../lib/site-config";

import type { PageContent } from "../../lib/content";

import HomePage from "./HomePage";
import BestOnlineFlashcardMakerPage from "./BestOnlineFlashcardMakerPage";
import ContactPage from "./ContactPage";
import FlashcardsFromPdfPage from "./FlashcardsFromPdfPage";
import HowItWorksPage from "./HowItWorksPage";
import HowToMakeFlashcardsFromNotesPage from "./HowToMakeFlashcardsFromNotesPage";
import IsThereAFlashcardAppPage from "./IsThereAFlashcardAppPage";
import PricingPage from "./PricingPage";
import PrivacyPage from "./PrivacyPage";
import RefundsPage from "./RefundsPage";
import TermsPage from "./TermsPage";

// AUTO-COMPOSED by the per-route native authoring pass — entries are
// merged per route from each accepted patch; hand edits are overwritten.
// An unregistered route renders the deterministic composition.

export type NativeRouteProps = {
  route: Route;
  content: PageContent;
  config: SiteConfig;
};

export const nativeRoutes: Record<string, ComponentType<NativeRouteProps>> = {
  "/": HomePage,
  "/best-online-flashcard-maker/": BestOnlineFlashcardMakerPage,
  "/contact/": ContactPage,
  "/flashcards-from-pdf/": FlashcardsFromPdfPage,
  "/how-to-make-flashcards-from-notes/": HowToMakeFlashcardsFromNotesPage,
  "/how-it-works/": HowItWorksPage,
  "/is-there-a-flashcard-app/": IsThereAFlashcardAppPage,
  "/pricing/": PricingPage,
  "/privacy/": PrivacyPage,
  "/refunds/": RefundsPage,
  "/terms/": TermsPage,
};


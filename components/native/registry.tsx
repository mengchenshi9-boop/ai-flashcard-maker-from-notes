import type { ComponentType } from "react";

import type { Route, SiteConfig } from "../../lib/site-config";

import type { PageContent } from "../../lib/content";

import HomePage from "./HomePage";
import AccountPage from "./AccountPage";
import BestOnlineFlashcardMakerPage from "./BestOnlineFlashcardMakerPage";
import ContactPage from "./ContactPage";
import CookiesPage from "./CookiesPage";
import FlashcardsFromPdfPage from "./FlashcardsFromPdfPage";
import HowItWorksPage from "./HowItWorksPage";
import HowToMakeFlashcardsFromNotesPage from "./HowToMakeFlashcardsFromNotesPage";
import PrintableFlashcardMakerPage from "./PrintableFlashcardMakerPage";
import PricingPage from "./PricingPage";
import PrivacyPage from "./PrivacyPage";
import RefundPage from "./RefundPage";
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
  "/account/": AccountPage,
  "/best-online-flashcard-maker/": BestOnlineFlashcardMakerPage,
  "/contact/": ContactPage,
  "/cookies/": CookiesPage,
  "/flashcards-from-pdf/": FlashcardsFromPdfPage,
  "/how-it-works/": HowItWorksPage,
  "/how-to-make-flashcards-from-notes/": HowToMakeFlashcardsFromNotesPage,
  "/pricing/": PricingPage,
  "/printable-flashcard-maker/": PrintableFlashcardMakerPage,
  "/privacy/": PrivacyPage,
  "/refund/": RefundPage,
  "/refunds/": RefundsPage,
  "/terms/": TermsPage,
};


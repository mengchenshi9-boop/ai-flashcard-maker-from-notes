// The words the site's own code writes, in every language the site serves.
// Page copy lives in content/*.json; everything else a visitor reads (tool
// labels, buttons, placeholders, progress and result states, error messages,
// aria-labels, the chrome's own words) comes from here by key. A component
// never writes a sentence inline: the page passes uiStringsFor(language) to
// its client tools as props.

/** Every string the site's code uses, in the primary language. */
const primary = {
  // Chrome
  skipToContent: "Skip to content",
  brandWordmark: "AI Flashcard Maker From Notes",
  headerNavLabel: "Site",
  footerNavLabel: "Footer",
  signIn: "Sign in",
  signInGoogle: "Sign in with Google",
  managePlan: "Manage or cancel your plan",

  // notes-to-deck
  toolNotesField: "Your notes",
  toolNotesPlaceholder: "Paste a lecture handout, a summary, or a set of definitions and dates…",
  toolUploadLine1: "Drop a PDF, PPTX, TXT, MD or a photo of the board",
  toolUploadLine2: "or press Choose file",
  toolChooseFile: "Choose file",
  toolFileFieldLabel: "Notes file: PDF, PPTX, TXT, MD or a photo",
  toolFileChosen: "Chosen file",
  toolRemoveFile: "Remove",
  toolExtract: "Extract cards",
  toolExtractWorking: "Extracting cards…",
  toolNotReady: "Add notes or a file first",
  toolErrorEmpty: "Add your notes or choose a file first.",
  toolResultIdle: "Give me your notes or a file, then press Extract cards — your deck appears here.",
  toolBrandLine: "Every card shows where it came from.",
  toolPdfWorking: "Reading the PDF…",
  toolPptxWorking: "Reading the slides…",
  toolPhotoWorking: "Reading the photo with on-device text recognition…",
  toolPhotoNote: "The first photo downloads a text-recognition engine (about 15 MB) to this tab.",
  toolPhotoFail: "Couldn't read text from this photo. Try a sharper photo, or paste the text into the notes box.",
  toolFileUnsupported: "That file type isn't supported here. Choose a PDF, PPTX, TXT, MD file or a photo.",
  toolFileTooBig: "That file is larger than 25 MB. Split it or paste the part you need.",
  toolPdfFail: "Couldn't read that PDF. If it is a scan without a text layer, paste the text instead.",
  toolPptxFail: "Couldn't read that PPTX. Make sure it is a PowerPoint file, not a .ppt.",
  toolNoCards: "No cards came out of this. Lines like “Term — definition”, “What is X? The answer.” or plain sentences work best.",
  deckClear: "Clear deck",
  deckCardsLabel: "The cards in this deck",
  downloadCsv: "Download CSV",
  downloadApkg: "Download Anki deck (.apkg)",
  downloadApkgBuilding: "Preparing .apkg…",
  downloadApkgFail: "The Anki export could not be built in this browser. Try the CSV export.",
  cardOne: "card",
  cardMany: "cards",
  typeQuestion: "question",
  typeDefinition: "definition",
  typeCloze: "cloze",
  tagQuestion: "Question",
  tagDefinition: "Definition",
  tagCloze: "Cloze",
  fromLine: "From line {line}",
  fromLineOf: "From line {line} of {source}",
  fromLinePage: "From line {line} of {source} (page {page})",
  fromLineSlide: "From line {line} of {source} (slide {slide})",
  fromLineTranscript: "From line {line} of the transcript",

  // lecture-audio-to-deck
  toolRecordingField: "A lecture recording",
  toolRecordingAccept: "MP3, M4A, WAV or WebM — up to 10 MB",
  toolRecordingPlaceholder: "No recording chosen yet",
  toolMaxMinutesLabel: "Longest recording to accept",
  toolTranscribe: "Make cards from the recording",
  toolTranscribeWorking: "Working…",
  toolNotReadyRecording: "Add a recording first",
  toolErrorNoRecording: "Add a recording first — choose an audio file to transcribe.",
  toolErrorTooBig: "That recording is larger than 10 MB. Trim it or use a lower-bitrate export.",
  toolErrorTooLong: "This recording is about {minutes} min — above your {limit}-minute limit for on-device transcription. Trim the recording or raise the limit.",
  toolErrorDecode: "Couldn't read this recording in this browser. Try MP3, M4A or WAV.",
  toolErrorRuntime:
    "On-device transcription did not finish this time. Please try again — and if it keeps failing, try Chrome, Edge or Firefox.",
  toolTranscriptUnverified:
    "This recording's timings were unreliable on this device, so the cards cite transcript lines instead of timestamps. Read the transcript over before you study it.",
  stageReading: "Reading the audio",
  stageDownloading: "Downloading the model",
  stageListening: "Listening",
  stageWriting: "Writing cards",
  progressEstimate: "about {minutes} min left",
  modelNote: "The tiny speech model (about 70 MB) downloads once, from this site, into the browser tab. The audio itself is never uploaded.",
  transcriptHeading: "Transcript",
  transcriptEmpty: "No speech was detected in this recording.",

  // Real, credited example inputs (sample material a visitor can run in one click)
  toolExampleNotesLabel: "Try a real example — the opening of “The Gift of the Magi”",
  toolExampleNotesCredit: "Excerpt from “The Gift of the Magi” by O. Henry (1905), public domain. Text: Project Gutenberg, gutenberg.org.",
  toolExampleAudioLabel: "Try a real example — Lincoln’s Gettysburg Address",
  toolExampleAudioCredit: "“The Gettysburg Address”, Abraham Lincoln (1863). Read by Mark F. Smith for LibriVox, librivox.org. Public domain.",

  // Contact form
  contactMessageLabel: "Your message",
  contactCta: "Make flashcards from your notes",
  contactMessagePlaceholder: "What you put in, what you saw, and what you expected.",
  contactEmailLabel: "Your email (for the reply)",
  contactSend: "Send message",
  contactSending: "Sending…",
  contactStatusOk: "Thanks — your message is stored, and it will be read.",
  contactStatusErr: "The message could not be stored. Please try again in a moment.",
  contactStatusRate: "Too many messages right now — please try again later.",
  contactRetention: "Your message and email are kept for up to 12 months so they can be read and answered, then deleted.",

  // Pricing
  pricingMonthly: "Monthly",
  pricingAnnual: "Annual",
  pricingLegend: "Billing period",
  planPerMonth: "per month",
  planBilledYearly: "billed {amount} yearly",
  planSave: "save {percent}%",
  planCtaBuy: "Get {plan}",
  planFreeForever: "forever",
  planRecommended: "Best value",
  planUseFree: "Use it now",
  homeLede: "Turn this week's notes into a review deck in minutes — paste, drop in a PDF or deck, snap the board. Free, nothing uploaded.",
  faqHeading: "Frequently asked questions",
  compareFeatureLabel: "What you get",
  tableChecked: "Checked {date}",
  tableCheckedPrefix: "Checked",
  pageUpdatedLabel: "Page last updated",
  pricingUpdatedLabel: "Prices and plans last updated",
  contactStatusEmpty: "Add a short message first — what you put in, what you saw, and what you expected.",
  toolErrorNone: "I couldn't find question, definition or cloze material in this text. Add lines like “Term — definition”, a question with its answer, or full sentences.",
  toolErrorPdf: "I couldn't read this PDF — it may be encrypted or damaged. If it is a scan, choose it as a photo instead.",
  toolErrorPptx: "I couldn't read this .pptx file — it may be damaged. Try exporting it to PDF and choosing that.",
  toolErrorPhoto: "I couldn't read the text in this photo. Try a sharper, well-lit photo, or paste the text.",
  toolAriaLabel: "Flashcard maker",
  toolResultPlaceholder: "Your deck appears here after Extract cards.",
  toolChooseRecording: "Choose file",
  recordingFileFieldLabel: "Recording file: MP3, M4A, WAV or WebM",
  toolReplaceFile: "Replace file",
  toolRecordingHint: "MP3, M4A, WAV or WebM — at most 10 MB",
  toolAudioPlaceholder: "The transcript and starter deck appear here after Make cards from the recording.",
  toolAudioAriaLabel: "Lecture recording to flashcards",
  toolErrorRecordingTooBig: "That recording is larger than 10 MB. Trim it or compress it to MP3 or M4A.",
  estimateLine: "About {minutes} min left",
  deckReview: "Review these cards",
  deckReviewProgress: "{done} of {total} cards reviewed",
  deckReviewDone: "Reviewed {count} cards — {again} came back for another look.",
  deckShowAnswer: "Show answer",
  deckRateAgain: "Again",
  deckRateHard: "Hard",
  deckRateGood: "Good",
  deckRateEasy: "Easy",
  deckReviewExit: "Back to the deck",
  deckEdit: "Edit",
  deckSave: "Save",
  deckCancel: "Cancel",
  deckDelete: "Delete",
  deckAdd: "Add a card",
  deckEditFrontLabel: "Front of the card",
  deckEditBackLabel: "Back of the card",
  deckAnchorAdded: "Added by you",
  aiLane: "AI-written cards come with the paid plans — coming soon",
  deckSavedNote: "This deck is saved in this browser — come back any time to keep studying or export it again.",

  // Upgrade offers (limit + result moments). The bullets are the paid
  // entitlements from the approved pricing contract, word for word.
  paywallLimitTitle: "You've used your free AI card generations for this month",
  paywallBulletFree: "Free plan: {cap} AI card generations a month — {used} used so far",
  paywallDismiss: "Not now",
  paywallCtaPro: "Get Pro — $8/month",
  paywallResultTitle: "Save hours — let AI make the deck from your notes",
  paywallBulletGenerations: "80 AI flashcard generations per month",
  paywallBulletQuality: "Higher-quality cards with source references back to your notes",
  paywallBulletFaster: "Faster AI lane for lecture recordings",
  paywallFine: "Cancel anytime. Free plan stays free.",

  // Legal pages
  backToTool: "Back to the flashcard maker",
  legalLastUpdated: "Last updated {date}",
} satisfies Record<string, string>;

export type UiStringKey = keyof typeof primary;
export type UiStrings = Record<UiStringKey, string>;

/** Each secondary language, keyed by its locale code. Written for that
 * market, not translated word for word. A key left out shows the primary
 * text. */
const translations: Record<string, Partial<UiStrings>> = {};

/** The strings of one language, the primary text filling any key it lacks. */
export function uiStringsFor(language: string): UiStrings {
  const code = (language || "").trim().toLowerCase();
  const own = translations[code] ?? translations[code.split("-")[0]] ?? {};
  return { ...primary, ...own } as UiStrings;
}

/** Fill "{name}" slots: formatMessage(t.fromLine, { line: 3 }). */
export function formatMessage(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (slot, name: string) => (name in values ? String(values[name]) : slot));
}

/** A number as this language writes it (1,234.5 or 1.234,5). */
export function formatNumber(value: number, language: string, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(language || "en", options).format(value);
}

/** A price in its own currency, as this language writes it. */
export function formatPrice(amount: number, currency: string, language: string): string {
  return new Intl.NumberFormat(language || "en", { style: "currency", currency }).format(amount);
}

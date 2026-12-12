"use client";

import { useMemo, useState } from "react";
import { deckCountLine, deckToCsv, type Flashcard } from "../../lib/cards";
import { buildApkg } from "../../lib/apkg";
import { formatMessage, type UiStrings } from "../../lib/ui-strings";
import { track, trackOnce } from "../../lib/events";
import { requestAiGeneration, type AiGateResult } from "../../lib/ai-usage";
import { UpgradePrompt } from "./UpgradePrompt";

const RATINGS = ["again", "hard", "good", "easy"] as const;
type Rating = (typeof RATINGS)[number];

function downloadBlob(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export function DeckPanel({
  cards,
  strings,
  onClear,
  onCardsChange,
  lane = "cards",
  onJobNext,
}: {
  cards: Flashcard[];
  strings: UiStrings;
  onClear: () => void;
  onCardsChange: (cards: Flashcard[]) => void;
  lane?: "cards" | "transcription";
  onJobNext?: (next: "play" | "download" | "adjust") => void;
}) {
  const [building, setBuilding] = useState(false);
  const [apkgError, setApkgError] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [draftFront, setDraftFront] = useState("");
  const [draftBack, setDraftBack] = useState("");
  const [drill, setDrill] = useState<null | { queue: number[]; seen: number[]; again: number }>(
    null
  );
  const [reveal, setReveal] = useState(false);
  const [stretches, setStretches] = useState<Record<number, number>>({});

  const countLine = useMemo(
    () =>
      deckCountLine(cards.length, cards, {
        card: strings.cardOne,
        cards: strings.cardMany,
        question: strings.typeQuestion,
        definition: strings.typeDefinition,
        cloze: strings.typeCloze,
      }),
    [cards, strings]
  );
  if (cards.length === 0) return null;
  const tags: Record<Flashcard["type"], string> = {
    Question: strings.tagQuestion,
    Definition: strings.tagDefinition,
    Cloze: strings.tagCloze,
  };
  const current = drill ? drill.queue[0] : undefined;

  const downloadCsv = () => {
    downloadBlob("flashcards.csv", new Blob([deckToCsv(cards)], { type: "text/csv;charset=utf-8" }));
    track("export", { format: "csv", cards: cards.length });
    onJobNext?.("download");
  };

  const downloadApkg = async () => {
    setBuilding(true);
    setApkgError(false);
    try {
      const bytes = await buildApkg(
        cards.map((card) => ({ front: card.front, back: card.back, source: card.anchor }))
      );
      downloadBlob("flashcards.apkg", new Blob([bytes as BlobPart], { type: "application/zip" }));
      track("export", { format: "apkg", cards: cards.length });
      onJobNext?.("download");
    } catch {
      setApkgError(true);
    } finally {
      setBuilding(false);
    }
  };

  function startDrill() {
    setDrill({ queue: cards.map((_, index) => index), seen: [], again: 0 });
    setReveal(false);
    setEditing(null);
    onJobNext?.("play");
  }

  function endDrill() {
    setDrill(null);
    setReveal(false);
  }

  function rate(rating: Rating) {
    if (!drill || current === undefined) return;
    track("card_reviewed", { rating, cards_in_session: cards.length });
    const seen = drill.seen.includes(current) ? drill.seen : [...drill.seen, current];
    const again = drill.again + (rating === "again" ? 1 : 0);
    const stretch = stretches[current] ?? 1;
    setStretches({
      ...stretches,
      [current]:
        rating === "again" ? 1 : rating === "hard" ? stretch : stretch + (rating === "good" ? 1 : 2),
    });
    const rest = drill.queue.slice(1);
    let queue: number[];
    if (rating === "again") {
      const at = Math.min(2, rest.length);
      queue = [...rest.slice(0, at), current, ...rest.slice(at)];
    } else if (rating === "hard") {
      queue = [...rest, current];
    } else {
      queue = rest;
    }
    setDrill({ queue, seen, again });
    setReveal(false);
  }

  function startEdit(index: number) {
    setEditing(index);
    setDraftFront(cards[index].front);
    setDraftBack(cards[index].back);
    onJobNext?.("play");
  }

  function saveEdit() {
    if (editing === null) return;
    const index = editing;
    const front = draftFront.trim();
    const back = draftBack.trim();
    const target = cards[index];
    if (!front && !back) {
      // A freshly added card left empty is discarded; an edited one keeps its text.
      if (target.line === 0) onCardsChange(cards.filter((_, i) => i !== index));
      setEditing(null);
      return;
    }
    onCardsChange(
      cards.map((card, i) =>
        i === index ? { ...card, front: front || card.front, back: back || card.back } : card
      )
    );
    setEditing(null);
  }

  function deleteCard(index: number) {
    onCardsChange(cards.filter((_, i) => i !== index));
    if (editing === index) setEditing(null);
    onJobNext?.("play");
  }

  function addCard() {
    const card: Flashcard = {
      type: "Question",
      front: "",
      back: "",
      line: 0,
      anchor: strings.deckAnchorAdded,
    };
    onCardsChange([...cards, card]);
    setEditing(cards.length);
    setDraftFront("");
    setDraftBack("");
    onJobNext?.("play");
  }

  function handleClear() {
    setEditing(null);
    setDrill(null);
    setReveal(false);
    onJobNext?.("adjust");
    onClear();
  }

  // Free-tier AI gate (strat-2026-12-05-685b2767): lib/ai-usage's
  // requestAiGeneration() is the single path an AI card generation takes;
  // when it reports the month's free generations are used up this prompt
  // shows in the tool panel. Nothing calls it yet — AI generation opens with
  // the paid plans — but counter, cap, paywall_shown and upgrade_clicked are
  // wired today.
  const [aiGate, setAiGate] = useState<AiGateResult | null>(null);

  return (
    <div className="deck" data-lane={lane}>
      {aiGate && !aiGate.allowed && <UpgradePrompt usage={aiGate} strings={strings} />}
      {drill ? (
        drill.queue.length === 0 ? (
          <div className="drill">
            <p className="drill-summary">
              {formatMessage(strings.deckReviewDone, { count: drill.seen.length, again: drill.again })}
            </p>
            <div className="drill-actions">
              <button type="button" className="btn btn--outline btn--sm" onClick={endDrill}>
                {strings.deckReviewExit}
              </button>
              <button type="button" className="btn btn--outline btn--sm" onClick={startDrill}>
                {strings.deckReview}
              </button>
            </div>
          </div>
        ) : (
          <div className="drill">
            <p className="drill-meta">
              {formatMessage(strings.deckReviewProgress, {
                done: drill.seen.length,
                total: cards.length,
              })}
            </p>
            <p className="drill-front">{cards[drill.queue[0]].front}</p>
            {reveal ? (
              <>
                <p className="drill-back">{cards[drill.queue[0]].back}</p>
                <p className="drill-anchor">{cards[drill.queue[0]].anchor}</p>
                <div className="rate-row">
                  {RATINGS.map((rating) => (
                    <button
                      key={rating}
                      type="button"
                      className="btn btn--outline btn--sm"
                      onClick={() => rate(rating)}
                    >
                      {rating === "again"
                        ? strings.deckRateAgain
                        : rating === "hard"
                          ? strings.deckRateHard
                          : rating === "good"
                            ? strings.deckRateGood
                            : strings.deckRateEasy}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <button type="button" className="btn btn--outline btn--sm" onClick={() => setReveal(true)}>
                {strings.deckShowAnswer}
              </button>
            )}
            <button type="button" className="link-quiet" onClick={endDrill}>
              {strings.deckReviewExit}
            </button>
          </div>
        )
      ) : (
        <>
          <p className="deck-count">
            <span>{countLine}</span>
            <span className="deck-count__links">
              {/* Plain note, not a control: AI generation is not connected
                  yet (owner decision, orq_r1f5h3z26i), so it must not look
                  clickable or take focus. */}
              <span className="deck-count__plan">{strings.aiLane}</span>
              <button type="button" className="link-quiet" onClick={handleClear}>
                {strings.deckClear}
              </button>
            </span>
          </p>
          {/* The deck scrolls inside a capped box so the whole tool loop
              (input → extract → result) stays in one desktop screen
              (budget: deepest point 871/900, memory mpifn7). */}
          <div className="deck-scroll">
            <ul className="deck-cards" aria-label={strings.deckCardsLabel}>
            {cards.map((card, index) => (
              <li
                key={`${index}-${card.front.slice(0, 24)}`}
                className="deck-card"
                style={{ animationDelay: `${Math.min(index, 8) * 40}ms` }}
              >
                {editing === index ? (
                  <div className="deck-edit">
                    <label className="field-label">
                      {strings.deckEditFrontLabel}
                      <textarea
                        value={draftFront}
                        onChange={(event) => setDraftFront(event.target.value)}
                        rows={2}
                      />
                    </label>
                    <label className="field-label">
                      {strings.deckEditBackLabel}
                      <textarea
                        value={draftBack}
                        onChange={(event) => setDraftBack(event.target.value)}
                        rows={2}
                      />
                    </label>
                    <div className="deck-card-actions">
                      <button type="button" className="btn btn--primary btn--sm" onClick={saveEdit}>
                        {strings.deckSave}
                      </button>
                      <button
                        type="button"
                        className="btn btn--outline btn--sm"
                        onClick={() => setEditing(null)}
                      >
                        {strings.deckCancel}
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="deck-card-top">
                      <span className={`tag tag--${card.type.toLowerCase()}`}>{tags[card.type]}</span>
                      <span className="deck-card-actions">
                        <button type="button" className="link-quiet" onClick={() => startEdit(index)}>
                          {strings.deckEdit}
                        </button>
                        <button type="button" className="link-quiet" onClick={() => deleteCard(index)}>
                          {strings.deckDelete}
                        </button>
                      </span>
                    </div>
                    <p className="deck-front">{card.front}</p>
                    <p className="deck-back">{card.back}</p>
                    <p className="deck-anchor">{card.anchor}</p>
                  </>
                )}
              </li>
            ))}
            </ul>
          </div>
          <div className="capability-actions">
            <button type="button" className="btn btn--outline btn--sm" onClick={downloadCsv}>
              {strings.downloadCsv}
            </button>
            <button
              type="button"
              className="btn btn--outline btn--sm"
              onClick={downloadApkg}
              disabled={building}
            >
              {building ? strings.downloadApkgBuilding : strings.downloadApkg}
            </button>
            <button type="button" className="btn btn--outline btn--sm" onClick={startDrill}>
              {strings.deckReview}
            </button>
            <button type="button" className="btn btn--outline btn--sm" onClick={addCard}>
              {strings.deckAdd}
            </button>
          </div>
          {/* Result-moment paywall (orq_rxevc4s6vw / exp-paywall-instrument-1212):
              one offer after the deck exists, below the deck actions. Hidden
              while the limit-moment prompt shows so exactly one paid choice
              is visible per state. */}
          {!(aiGate && !aiGate.allowed) && (
            <aside className="paywall-card" data-shipsite-paywall data-shipsite-moment="result" data-shipsite-offer="pro">
              <p className="paywall-card__title">{strings.paywallResultTitle}</p>
              <ul className="paywall-card__list">
                <li>{strings.paywallBulletGenerations}</li>
                <li>{strings.paywallBulletQuality}</li>
                <li>{strings.paywallBulletFaster}</li>
              </ul>
              {/* data-shipsite-checkout + data-shipsite-cta (moment "result"):
                  the measurement kit's watcher records the cta_click and
                  checkout steps, same convention as the pricing page's
                  Pro buttons. */}
              <a
                className="btn btn--primary paywall-card__cta"
                href="/api/pay/checkout?plan=pro"
                data-shipsite-checkout
                data-shipsite-cta
                data-shipsite-moment="result"
                data-shipsite-offer="pro"
                data-product="pro"
              >
                {strings.paywallCtaPro}
              </a>
              <p className="paywall-card__fine">{strings.paywallFine}</p>
            </aside>
          )}
          <p className="deck-saved-note">{strings.deckSavedNote}</p>
          {apkgError && (
            <p className="tool-error-line" role="status">
              {strings.downloadApkgFail}
            </p>
          )}
        </>
      )}
    </div>
  );
}

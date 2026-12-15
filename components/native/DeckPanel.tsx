"use client";

// The deck panel both tools share: review, drill, edit, export (CSV, Anki
// .apkg), print sheets, clear. The panel never reads the notes text: cards
// in, cards out — the one exception is the stronger-model pass, which sends
// the source text the tool hands it to the site's backend, a lane the paid
// plans open (backend/api.mjs meters it). Paywall cards come from
// components/Paywall, never hand-built (owner decision, 2026-12-04).
// Deck state lives in lib/deck-storage (per-tool localStorage) so a deck
// survives a reload — the saved-deck note under the actions is only true
// because of that (memory decision 2026-12-07).
import { useEffect, useMemo, useState } from "react";
import { deckCountLine, deckToCsv, type Flashcard } from "../../lib/cards";
import { buildApkg } from "../../lib/apkg";
import { formatMessage, type UiStrings } from "../../lib/ui-strings";
import { attemptId, track, trackOnce } from "../../lib/events";
import { OfferCard } from "../Paywall";
import { paywallOffer } from "../../lib/ai-usage";
import { PrintSheets } from "./PrintSheets";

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
  planPaid = false,
  retain = true,
  sourceText,
}: {
  cards: Flashcard[];
  strings: UiStrings;
  onClear: () => void;
  onCardsChange: (cards: Flashcard[]) => void;
  lane?: "cards" | "transcription";
  onJobNext?: (next: "play" | "download" | "adjust") => void;
  /** The visitor's plan from GET /api/pay/plan: the stronger-model lane opens for paid plans. */
  planPaid?: boolean;
  /** The retain switch beside the upload control (a cloud pass keeps the input at most 7 days while it is on). */
  retain?: boolean;
  /** The cleaned source text the tool read; the stronger-model pass sends it to the backend. */
  sourceText?: string;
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
  const [strength, setStrength] = useState(true);
  const [aiState, setAiState] = useState<"idle" | "working" | "done" | "error">("idle");
  const [aiMessage, setAiMessage] = useState<string | null>(null);

  // The result-moment offer renders beside the stronger-model switch (the
  // pricing contract's moment) once a deck exists, for free-plan visitors.
  useEffect(() => {
    if (lane === "cards" && typeof sourceText === "string" && cards.length > 0 && strength && !planPaid) {
      trackOnce("paywall_shown:result", "paywall_shown", { moment: "result", offer_id: "pro", variant: "" });
    }
  }, [lane, sourceText, cards.length, strength, planPaid]);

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
    setStrength(true);
    setAiState("idle");
    setAiMessage(null);
    onJobNext?.("adjust");
    onClear();
  }

  // The stronger-model pass: POST /api/generate on the site's backend, metered
  // per plan there. The device-made deck stays until sharper cards replace it,
  // and the source text never leaves without this pass.
  const runAi = async () => {
    if (aiState === "working" || !sourceText?.trim()) return;
    setAiState("working");
    setAiMessage(null);
    const key =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `ai-${Date.now()}`;
    try {
      const res = await fetch("/api/generate/cloud", {
        method: "POST",
        headers: { "content-type": "application/json", "idempotency-key": key },
        body: JSON.stringify({
          notes: sourceText.slice(0, 20000),
          mode: "mixed",
          max_cards: 20,
          retain,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        cards?: { kind?: string; type?: string; question?: string; answer?: string; source_anchor?: string; anchor?: string }[];
        remaining?: number;
        error?: string;
      } | null;
      if (!res.ok) {
        const code = data?.error ?? "";
        setAiMessage(
          code === "GEMINI_API_KEY_not_connected" || code === "api_key_missing" || code === "gemini_not_connected"
            ? strings.aiErrorNotConnected
            : code === "quota_exhausted" || code === "quota_exceeded"
              ? strings.aiErrorQuota
              : code === "sign_in_required" || code === "not_signed_in" || code === "plan_required"
                ? strings.aiErrorSignIn
                : strings.aiErrorFail
        );
        setAiState("error");
        track("ai_generation_error", { code: code || "network", attempt_id: attemptId() });
        return;
      }
      const made: Flashcard[] = [];
      for (const raw of data?.cards ?? []) {
        const front = (raw.question ?? "").trim();
        const back = (raw.answer ?? "").trim();
        if (!front || !back) continue;
        const anchor = (raw.source_anchor ?? raw.anchor ?? "").trim();
        made.push({
          type:
            raw.kind === "definition" || raw.type === "definition"
              ? "Definition"
              : raw.kind === "fill-in-blank" || raw.kind === "cloze" || raw.type === "fill-in-blank" || raw.type === "cloze"
                ? "Cloze"
                : "Question",
          front,
          back,
          line: 0,
          anchor: anchor || strings.deckAnchorAdded,
        });
      }
      if (!made.length) {
        setAiMessage(strings.aiErrorFail);
        setAiState("error");
        track("ai_generation_error", { code: "empty", attempt_id: attemptId() });
        return;
      }
      onCardsChange(made);
      setEditing(null);
      setAiState("done");
      track("ai_generation_complete", { cards: made.length, attempt_id: attemptId() });
      onJobNext?.("adjust");
    } catch {
      setAiMessage(strings.aiErrorFail);
      setAiState("error");
      track("ai_generation_error", { code: "network", attempt_id: attemptId() });
    }
  };

  const offer = paywallOffer(strings.paywallCtaPro, strings.paywallTermsPro);
  const paidLaneOpen = lane === "cards" && typeof sourceText === "string";

  return (
    <div className="deck" data-lane={lane}>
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
          </div>
          <details className="deck-more">
            <summary>{strings.deckMoreActions}</summary>
            <div className="deck-more__body">
              <div className="capability-actions capability-actions--more">
                <button type="button" className="btn btn--outline btn--sm" onClick={startDrill}>
                  {strings.deckReview}
                </button>
                <button type="button" className="btn btn--outline btn--sm" onClick={addCard}>
                  {strings.deckAdd}
                </button>
                <button type="button" className="link-quiet" onClick={handleClear}>
                  {strings.deckClear}
                </button>
              </div>
          {paidLaneOpen && (
            <div className="deck-paid">
              <div className="deck-strength">
                <label className="retain-switch retain-switch--inline">
                  <input
                    type="checkbox"
                    checked={strength}
                    onChange={(event) => setStrength(event.target.checked)}
                  />
                  <span>{strings.strengthLabel}</span>
                </label>
                <span className="deck-strength__tag">{strings.strengthTag}</span>
              </div>
              {strength && !planPaid && (
                <OfferCard
                  moment="result"
                  offer={offer}
                  title={strings.paywallResultTitle}
                  bullets={[
                    strings.paywallBulletSharper,
                    strings.paywallBulletGenerations,
                    strings.paywallBulletDocs,
                    strings.paywallBulletCancel,
                  ]}
                  workaround={strings.paywallBulletFree}
                />
              )}
              {strength && planPaid && (
                <div className="deck-strength__run">
                  <button
                    type="button"
                    className="btn btn--primary btn--sm"
                    onClick={runAi}
                    disabled={aiState === "working"}
                    aria-busy={aiState === "working"}
                  >
                    {aiState === "working" ? strings.strengthWorking : strings.strengthRunAi}
                  </button>
                  {aiMessage && (
                    <p className="field-error" role="alert">
                      {aiMessage}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
              <PrintSheets cards={cards} strings={strings} />
            </div>
          </details>
          <p className="deck-saved-note">{strings.deckSavedNote}</p>
          {apkgError && (
            <p className="field-error" role="alert">
              {strings.downloadApkgFail}
            </p>
          )}
        </>
      )}
    </div>
  );
}

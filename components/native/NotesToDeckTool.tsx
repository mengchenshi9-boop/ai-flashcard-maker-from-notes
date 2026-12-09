"use client";

// notes-to-deck: the first-screen instrument. Paste notes or drop a file
// (PDF, PPTX, TXT, MD, photo), press Extract cards, get a deck whose every
// card names the line it came from. Everything runs on the device.
import { useEffect, useRef, useState } from "react";
import { GIFT_OF_THE_MAGI_EXCERPT } from "../../lib/examples";
import {
  capabilityById,
  capabilityRunners,
} from "../../lib/capabilities";
import { extractCards, type AnchorFn, type Flashcard, type SourceLine } from "../../lib/cards";
import { textLines, extractLinesFromFile, ExtractError } from "../../lib/notes-file";
import { formatMessage, type UiStrings } from "../../lib/ui-strings";
import { DeckPanel } from "./DeckPanel";
import { attemptId, createToolJob, track, type ToolJob } from "../../lib/events";
import { clearNotesDeck, loadNotesDeck, saveNotesDeck } from "../../lib/deck-storage";

// The tool's own opening example: the first acceptance sample's notes value,
// so the page opens ready for one press (the DOM hook contract requires every
// input to open filled with the first sample's value).
const OPENING_NOTES =
  "Mitochondria are the powerhouse of the cell\n" +
  "Osmosis moves water across a membrane\n" +
  "A neuron fires when depolarization passes -55 mV";

type ToolState = "idle" | "working" | "success" | "error";

export function NotesToDeckTool({ strings }: { strings: UiStrings }) {
  const [notes, setNotes] = useState(OPENING_NOTES);
  const [file, setFile] = useState<File | null>(null);
  const [state, setState] = useState<ToolState>("idle");
  const [stageLabel, setStageLabel] = useState("");
  const [stageNote, setStageNote] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [deck, setDeck] = useState<Flashcard[] | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  // One job record per run, reported as tool_job at the first thing the
  // visitor does after the result or the failure (never the notes text or a
  // file name — only the extension, the card count and the timing).
  const [job] = useState(() => createToolJob("notes-to-cards"));
  const jobInput = useRef<{ file: File | null; notes: string } | null>(null);

  useEffect(() => job.listen(), []);

  // The deck stays in this browser, so a returning visitor finds the deck they
  // made again (the results panel says so). Restore happens after mount — a
  // client-only store read during render would disagree with the server's
  // HTML — and every later deck change mirrors into the store.
  const storageReady = useRef(false);
  useEffect(() => {
    const saved = loadNotesDeck();
    if (saved) {
      setDeck(saved);
      setState("success");
    }
    storageReady.current = true;
  }, []);
  useEffect(() => {
    if (!storageReady.current) return;
    if (deck && deck.length > 0) saveNotesDeck(deck);
    else clearNotesDeck();
  }, [deck]);

  const hasInput = notes.trim().length > 0 || file !== null;
  const invalid = errorCode === "empty" || errorCode === "none";

  const errorMessage = () => {
    switch (errorCode) {
      case "empty":
        return strings.toolErrorEmpty;
      case "none":
        return strings.toolErrorNone;
      case "unsupported":
        return strings.toolFileUnsupported;
      case "too_big":
        return strings.toolErrorTooBig;
      case "pdf":
        return strings.toolErrorPdf;
      case "pptx":
        return strings.toolErrorPptx;
      case "photo":
        return strings.toolErrorPhoto;
      default:
        return strings.toolErrorRuntime;
    }
  };

  const run = async () => {
    if (state === "working") return;
    if (!hasInput) {
      setErrorCode("empty");
      setState("error");
      track("task_error", { tool: "notes-to-deck", reason: "empty", attempt_id: attemptId() });
      return;
    }
    // The previous job's outcome is reported by whatever the visitor does
    // first with it: the same input again is a retry, other input another job.
    if (job.hasPending() && jobInput.current) {
      const same = jobInput.current.file === file && jobInput.current.notes === notes;
      job.next(same ? "retry" : "another");
    }
    void runWith(file, notes);
  };

  // One click on the example line pastes a real, credited public-domain excerpt
  // and runs the tool on it, exactly as the visitor's own notes would run.
  const runExample = async () => {
    if (state === "working") return;
    if (job.hasPending()) job.next("another");
    setFile(null);
    if (fileRef.current) fileRef.current.value = "";
    setNotes(GIFT_OF_THE_MAGI_EXCERPT);
    setErrorCode(null);
    void runWith(null, GIFT_OF_THE_MAGI_EXCERPT);
  };

  const runWith = async (file: File | null, notes: string) => {
    setState("working");
    track("task_start", { tool: "notes-to-deck", input: file ? "file" : "pasted", attempt_id: attemptId() });
    const ext =
      file && file.name.includes(".") ? (file.name.split(".").pop() as string).toLowerCase() : "";
    job.begin(ext ? { fmt: ext } : {});
    jobInput.current = { file, notes };
    setErrorCode(null);
    setDeck(null);
    setStageLabel(strings.toolExtractWorking);
    setStageNote(null);
    try {
      let lines: SourceLine[];
      let anchor: AnchorFn;
      if (file) {
        lines = await extractLinesFromFile(
          file,
          (label, note) => {
            setStageLabel(label);
            setStageNote(note ?? null);
          },
          {
            pdf: strings.toolPdfWorking,
            pptx: strings.toolPptxWorking,
            photo: strings.toolPhotoWorking,
            photoNote: strings.toolPhotoNote,
          }
        );
        const name = file.name;
        const isPdf = /\.pdf$/i.test(name);
        anchor = (line: SourceLine) =>
          line.context
            ? isPdf
              ? formatMessage(strings.fromLinePage, { line: line.number, source: name, page: line.context })
              : formatMessage(strings.fromLineSlide, { line: line.number, source: name, slide: line.context })
            : formatMessage(strings.fromLineOf, { line: line.number, source: name });
      } else {
        const contract = capabilityById("notes-cleanup")!;
        const result = await capabilityRunners["notes-cleanup"](
          { notes },
          { params: contract.params }
        );
        const cleaned = result.text ?? notes;
        const looksMarkdown = /(^|\n)\s{0,3}#{1,6}\s|\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\)/.test(cleaned);
        lines = textLines(cleaned, looksMarkdown);
        anchor = (line: SourceLine) => formatMessage(strings.fromLine, { line: line.number });
      }
      // One paint so the working state is real before the (usually fast)
      // extraction finishes.
      await new Promise((resolve) => setTimeout(resolve, 150));
      const cards = extractCards(lines, anchor);
      if (!cards.length) {
        setErrorCode("none");
        setState("error");
        track("task_error", { tool: "notes-to-deck", reason: "none", attempt_id: attemptId() });
        job.end("error", "none");
        return;
      }
      setDeck(cards);
      setState("success");
      track("task_complete", { tool: "notes-to-deck", cards: cards.length, attempt_id: attemptId() });
      job.end("ok", undefined, { cards: cards.length });
    } catch (err) {
      const code = err instanceof ExtractError ? err.code : "runtime";
      setErrorCode(code);
      setState("error");
      track("task_error", { tool: "notes-to-deck", reason: code, attempt_id: attemptId() });
      job.end("error", code);
    }
  };

  const reset = () => {
    setDeck(null);
    setState("idle");
    setErrorCode(null);
    setStageNote(null);
  };

  const pickFile = (next: File | null) => {
    setFile(next);
    setErrorCode(null);
    setState("idle");
    setDeck(null);
    job.next("adjust");
  };

  return (
    <section
      id="tool"
      className="tool-card"
      data-capability="notes-to-cards"
      data-operation="tool-spec"
      data-state={state}
      aria-label={strings.toolAriaLabel}
    >
      <div
        className={`dropzone${dragging ? " dropzone--drag" : ""}`}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          const dropped = event.dataTransfer.files?.[0];
          if (dropped) pickFile(dropped);
        }}
      >
        <input
          ref={fileRef}
          id="afm-notes-file"
          type="file"
          data-tool-input="source"
          aria-label={strings.toolFileFieldLabel}
          accept=".pdf,.pptx,.txt,.md,.markdown,.csv,.tsv,.png,.jpg,.jpeg,.webp,.gif,.bmp,image/*,text/plain,text/csv"
          className="visually-hidden-input"
          onChange={(event) => pickFile(event.target.files?.[0] ?? null)}
        />
        <div className="dropzone-main">
          <span className="dropzone-line1">
            {file ? file.name : strings.toolUploadLine1}
          </span>
          {file && (
            <span className="dropzone-line2">
              {`${Math.max(1, Math.round(file.size / 1024))} KB`}
            </span>
          )}
        </div>
        <button
          type="button"
          className="btn btn--outline btn--sm"
          onClick={() => fileRef.current?.click()}
        >
          {file ? strings.toolReplaceFile : strings.toolChooseFile}
        </button>
        {file && (
          <button type="button" className="link-quiet link-quiet--ink" onClick={() => pickFile(null)}>
            {strings.toolRemoveFile}
          </button>
        )}
      </div>

      <label className="field field--notes">
        <span className="field-label">{strings.toolNotesField}</span>
        <textarea
          data-tool-input="notes"
          rows={2}
          value={notes}
          placeholder={strings.toolNotesPlaceholder}
          aria-invalid={invalid ? true : undefined}
          className={invalid ? "field-invalid" : undefined}
          onChange={(event) => {
            setNotes(event.target.value);
            job.next("adjust");
            if (errorCode === "empty" || errorCode === "none") {
              setErrorCode(null);
              if (state === "error") setState("idle");
            }
          }}
        />
      </label>

        <div className="tool-example">
          <button
            type="button"
            className="link-quiet link-quiet--ink"
            data-shipsite-example
            onClick={runExample}
          >
            {strings.toolExampleNotesLabel}
          </button>{" "}
          <span className="tool-example__credit" data-shipsite-example-credit>
            {strings.toolExampleNotesCredit}
          </span>
        </div>
      <div className="capability-actions">
        <button
          type="button"
          className={`btn btn--primary primary${!hasInput && state !== "working" ? " btn--notready" : ""}`}
          data-jtbd-action
          onClick={run}
        >
          {state === "working"
            ? strings.toolExtractWorking
            : !hasInput
              ? strings.toolNotReady
              : strings.toolExtract}
        </button>
      </div>

      <div data-tool-output>
        {state === "working" && (
          <div className="progress-block" role="status">
            <p className="progress-line">{stageLabel}</p>
            {stageNote && <p className="progress-note">{stageNote}</p>}
            <div className="progress" aria-hidden="true">
              <div className="progress-fill progress-fill--run" />
            </div>
          </div>
        )}
        {state === "success" && deck && (
          <DeckPanel
            cards={deck}
            strings={strings}
            onClear={reset}
            onCardsChange={setDeck}
            lane="cards"
            onJobNext={(next) => job.next(next)}
          />
        )}
        {state === "error" && (
          <p className="field-error" role="alert">
            {errorMessage()}
          </p>
        )}
      </div>

      <p className="tool-brandline">{strings.toolBrandLine}</p>
    </section>
  );
}

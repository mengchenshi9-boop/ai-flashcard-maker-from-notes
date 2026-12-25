"use client";

// notes-to-deck: the first-screen instrument. Paste notes or drop a file
// (PDF, PPTX, TXT, MD, photo), press Extract cards, get a deck whose every
// card names the line it came from. Everything runs on the device.
import { useEffect, useRef, useState } from "react";
import { GIFT_OF_THE_MAGI_EXCERPT } from "../../lib/examples";
import { extractCards, type AnchorFn, type Flashcard, type SourceLine } from "../../lib/cards";
import { textLines, extractLinesFromFile, ExtractError } from "../../lib/notes-file";
import { formatMessage, type UiStrings } from "../../lib/ui-strings";
import { DeckPanel } from "./DeckPanel";
import { attemptId, createToolJob, track, trackOnce, type ToolJob } from "../../lib/events";
import { clearNotesDeck, loadNotesDeck, saveNotesDeck } from "../../lib/deck-storage";
import {
  fetchPlanState,
  getDocsUsed,
  recordDocUsed,
  paywallOffer,
  FREE_DOCS_CAP,
  FREE_FILE_MB,
  HARD_FILE_MB,
  type PlanState,
} from "../../lib/ai-usage";
import { LimitCard } from "../Paywall";

// The tool's own opening example: exactly the first acceptance sample's notes
// value, so the page opens ready for one press with the text the tool is
// accepted on.
const OPENING_NOTES =
  "Photosynthesis is the process plants use sunlight to make glucose.\n" +
  "Mitochondria: the powerhouse of the cell.\n" +
  "Chlorophyll ___ is the green pigment that absorbs light.";

type ToolState = "idle" | "working" | "success" | "error";

export function NotesToDeckTool({
  strings,
  preset = "notes",
}: {
  strings: UiStrings;
  preset?: "notes" | "pdf";
}) {
  const pdf = preset === "pdf";
  const [notes, setNotes] = useState(OPENING_NOTES);
  const [files, setFiles] = useState<File[]>([]);
  const [limitFile, setLimitFile] = useState<File | null>(null);
  const [state, setState] = useState<ToolState>("idle");
  const [stageLabel, setStageLabel] = useState("");
  const [stageNote, setStageNote] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [deck, setDeck] = useState<Flashcard[] | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  // The visitor's plan (free limits until the backend says otherwise) and this
  // month's document count from this browser. The retain switch beside the
  // upload control governs the cloud pass only — the device path uploads
  // nothing either way.
  const [plan, setPlan] = useState<PlanState>({ paid: false, maxFileMb: FREE_FILE_MB, docsPerMonth: FREE_DOCS_CAP });
  const [docsUsed, setDocsUsed] = useState(0);
  const [retain, setRetain] = useState(true);
  const [sourceText, setSourceText] = useState("");

  // One job record per run, reported as tool_job at the first thing the
  // visitor does after the result or the failure (never the notes text or a
  // file name — only the extension, the card count and the timing).
  const [job] = useState(() => createToolJob("notes-to-deck"));
  const jobInput = useRef<{ files: File[]; notes: string } | null>(null);

  useEffect(() => job.listen(), []);
  useEffect(() => {
    if (!exampleRun.current || state === "working" || state === "idle") return;
    exampleRun.current = false;
    outputRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [state]);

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
  useEffect(() => {
    void fetchPlanState().then(setPlan);
    setDocsUsed(getDocsUsed());
  }, []);

  const hasInput = notes.trim().length > 0 || files.length > 0;
  const invalid = errorCode === "empty" || errorCode === "none";

  const errorMessage = () => {
    switch (errorCode) {
      case "empty":
        return pdf ? strings.toolErrorEmptyPdf : strings.toolErrorEmpty;
      case "empty":
        return pdf ? strings.toolNotReadyPdf : strings.toolNotReady;
      case "none":
        return strings.toolErrorNone;
      case "unsupported":
        return strings.toolFileUnsupported;
      case "too_big":
        return strings.toolFileTooBig;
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
      const same = jobInput.current.files === files && jobInput.current.notes === notes;
      job.next(same ? "retry" : "another");
    }
    void runWith(files, notes);
  };

  // One click on the example line pastes a real, credited public-domain excerpt
  // and runs the tool on it, exactly as the visitor's own notes would run.
  const outputRef = useRef<HTMLDivElement>(null);
  const exampleRun = useRef(false);
  const runExample = async () => {
    if (state === "working") return;
    if (job.hasPending()) job.next("another");
    setFiles([]);
    setLimitFile(null);
    if (fileRef.current) fileRef.current.value = "";
    setNotes(GIFT_OF_THE_MAGI_EXCERPT);
    setErrorCode(null);
    // The example is a demo: its answer must land in view, so the result
    // (not the inputs) is scrolled to once the deck is ready.
    exampleRun.current = true;
    void runWith([], GIFT_OF_THE_MAGI_EXCERPT);
  };

  // The plan gates (approved pricing contract): the free plan takes 10 MB
  // files and 10 documents a month — over them the LimitCard names the limit
  // beside what the paid plan allows, with the free workaround; over 50 MB
  // even a paid plan's converter can't run.
  const fileMbError = (f: File): "too_big" | "file_limit" | null => {
    const mb = f.size / (1024 * 1024);
    if (mb > HARD_FILE_MB) return "too_big";
    if (!plan.paid && mb > plan.maxFileMb) return "file_limit";
    return null;
  };

  const runWith = async (files: File[], notes: string) => {
    const over = files.find((candidate) => fileMbError(candidate) !== null);
    if (over) {
      const reason = fileMbError(over)!;
      setLimitFile(over);
      setErrorCode(reason);
      setState("error");
      if (reason === "file_limit") {
        trackOnce("paywall_shown:file_limit", "paywall_shown", { moment: "free_limit", offer_id: "pro", variant: "" });
      }
      track("task_error", { tool: "notes-to-deck", reason, attempt_id: attemptId() });
      return;
    }
    if (!plan.paid && docsUsed >= plan.docsPerMonth) {
      setErrorCode("docs_limit");
      setState("error");
      trackOnce("paywall_shown:docs_limit", "paywall_shown", { moment: "free_limit", offer_id: "pro", variant: "" });
      track("task_error", { tool: "notes-to-deck", reason: "docs_limit", attempt_id: attemptId() });
      return;
    }
    setState("working");
    track("task_start", { tool: "notes-to-deck", input: files.length ? "file" : "pasted", attempt_id: attemptId() });
    const ext =
      files[0] && files[0].name.includes(".")
        ? (files[0].name.split(".").pop() as string).toLowerCase()
        : "";
    job.begin(ext ? { fmt: ext } : {});
    jobInput.current = { files, notes };
    setErrorCode(null);
    setDeck(null);
    setStageLabel(strings.toolExtractWorking);
    setStageNote(null);
    try {
      let lines: SourceLine[];
      let anchor: AnchorFn;
      if (files.length) {
        // Several files (photos of every board in a lecture, two PDFs) make one
        // deck: lines are renumbered through the files in the order picked, and
        // each anchor still names the file it came from.
        const meta: { name: string; isPdf: boolean }[] = [];
        lines = [];
        for (const one of files) {
          const part = await extractLinesFromFile(
            one,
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
          for (const line of part) {
            meta.push({ name: one.name, isPdf: /\.pdf$/i.test(one.name) });
            lines.push({ ...line, number: lines.length + 1 });
          }
        }
        anchor = (line: SourceLine) => {
          const from = meta[line.number - 1];
          if (line.context) {
            return from.isPdf
              ? formatMessage(strings.fromLinePage, { line: line.number, source: from.name, page: line.context })
              : formatMessage(strings.fromLineSlide, { line: line.number, source: from.name, slide: line.context });
          }
          return formatMessage(strings.fromLineOf, { line: line.number, source: from.name });
        };
      } else {
        // The notes are read where they are: no model, no upload — the same
        // line-splitting the file path ends at, straight on the pasted text.
        const looksMarkdown = /(^|\n)\s{0,3}#{1,6}\s|\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\)/.test(notes);
        lines = textLines(notes, looksMarkdown);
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
      // Keep the source text for the stronger-model pass, and count the
      // document (the same notes or file again is the same document — free).
      setSourceText(lines.map((line) => line.text).join("\n"));
      if (!plan.paid) {
        // Each picked file (or the pasted notes) counts as one document of the
        // month; the same file again is the same document — free.
        let used = docsUsed;
        if (files.length) for (const one of files) used = recordDocUsed(one, "");
        else used = recordDocUsed(null, notes);
        setDocsUsed(used);
      }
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

  const pickFiles = (next: File[]) => {
    setFiles(next);
    setDeck(null);
    setLimitFile(null);
    if (next.length) {
      const over = next.find((candidate) => fileMbError(candidate) !== null);
      if (over) {
        // Named at the control that met it: the LimitCard renders directly
        // under the dropzone.
        const reason = fileMbError(over)!;
        setLimitFile(over);
        setErrorCode(reason);
        setState("error");
        if (reason === "file_limit") {
          trackOnce("paywall_shown:file_limit", "paywall_shown", { moment: "free_limit", offer_id: "pro", variant: "" });
        }
      } else {
        setErrorCode(null);
        setState("idle");
      }
    } else {
      setErrorCode(null);
      setState("idle");
    }
    job.next("adjust");
  };

  return (
    <section
      id="tool"
      className={`tool-card${pdf ? " tool-card--pdf" : ""}`}
      data-tool="notes-to-deck"
      data-capability="notes-to-deck"
      data-operation="tool-spec"
      data-state={state}
      data-error={errorCode ?? undefined}
      aria-label={strings.toolAriaLabel}
    >
      <label
        className={`dropzone${dragging ? " dropzone--drag" : ""}`}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          const dropped = Array.from(event.dataTransfer.files ?? []);
          if (dropped.length) pickFiles(dropped);
        }}
      >
        <input
          ref={fileRef}
          id="afm-notes-file"
          type="file"
          data-tool-input="files"
          multiple
          aria-label={strings.toolFileFieldLabel}
          accept=".pdf,.pptx,.txt,.md,.markdown,.png,.jpg,.jpeg,.webp,.gif,.bmp,image/*"
          className="visually-hidden-input"
          onChange={(event) => pickFiles(Array.from(event.target.files ?? []))}
        />
        <div className="dropzone-main">
          <span className="dropzone-line1">
            {files.length === 1
              ? files[0].name
              : files.length > 1
                ? formatMessage(strings.toolFilesCount, { count: files.length })
                : pdf ? strings.toolUploadLine1Pdf : strings.toolUploadLine1}
          </span>
          {files.length > 0 && (
            <span className="dropzone-line2">
              {`${Math.max(1, Math.round(files.reduce((sum, one) => sum + one.size, 0) / 1024))} KB`}
            </span>
          )}
        </div>
        <span className="btn btn--outline btn--sm dropzone-choose" aria-hidden="true">
          {files.length ? strings.toolReplaceFile : strings.toolChooseFile}
        </span>
        {files.length > 0 && (
          <button
            type="button"
            className="link-quiet link-quiet--ink"
            onClick={() => {
              if (fileRef.current) fileRef.current.value = "";
              pickFiles([]);
            }}
          >
            {strings.toolRemoveFile}
          </button>
        )}
      </label>

      {/* The retain switch sits beside the upload control (privacy, "Your
          Files"): while it is on, a cloud pass keeps the input at most 7
          days; the device path uploads nothing either way. */}
      <label className="retain-switch">
        <input
          type="checkbox"
          checked={retain}
          onChange={(event) => setRetain(event.target.checked)}
        />
        <span>{strings.retainLabel}</span>
      </label>
      {errorCode === "file_limit" && limitFile && (
        <LimitCard
          offer={paywallOffer(strings.paywallCtaPro, strings.paywallTermsPro)}
          title={formatMessage(strings.limitFileTitle, {
            size: Math.max(1, Math.round(limitFile.size / (1024 * 1024))),
          })}
          limit={{ free: plan.maxFileMb, paid: HARD_FILE_MB, unit: "megabyte" }}
          freeLabel={strings.limitFreeLabel}
          paidLabel={strings.limitPaidLabel}
          workaround={strings.limitFileWorkaround}
          lang="en"
          id="afm-limit-file"
        />
      )}

      <div className="tool-notes-group">
      <label className="field field--notes">
        <span className="field-label">{pdf ? strings.toolNotesFieldPdf : strings.toolNotesField}</span>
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

        <div className="tool-example" data-product-demo="public-sample">
          <button
            type="button"
            className="link-quiet link-quiet--ink"
            data-shipsite-example
            data-demo-sample
            onClick={runExample}
          >
            {strings.toolExampleNotesLabel}
          </button>{" "}
          <span className="tool-example__credit" data-shipsite-example-credit>
            {strings.toolExampleNotesCredit}
          </span>
        </div>
      </div>
      <div className="capability-actions">
        <button
          type="button"
          className={`btn btn--primary primary${!hasInput && state !== "working" ? " btn--notready" : ""}`}
          aria-disabled={!hasInput && state !== "working" ? true : undefined}
          data-jtbd-action
          onClick={run}
        >
          {state === "working"
            ? strings.toolExtractWorking
            : !hasInput
              ? pdf ? strings.toolNotReadyPdf : strings.toolNotReady
              : strings.toolExtract}
        </button>
      </div>
        {errorCode === "docs_limit" && (
          /* The limit card sits directly under the control that met the
             free allowance (the 11th document). The entry offer leads:
             Pro, $4.99 a month — 60 documents and 50 MB files a month, per
             the pricing contract's limit moment (tier "pro"). */
          <LimitCard
            offer={paywallOffer(strings.paywallCtaPro, strings.paywallTermsPro)}
            title={formatMessage(strings.limitDocsTitle, { used: docsUsed })}
            limit={{ free: plan.docsPerMonth, paid: 60, unit: "document" }}
            freeLabel={strings.limitFreeLabel}
            paidLabel={strings.limitPaidLabel}
            formatValue={(value) => `${value} ${value === 1 ? "document" : "documents"}`}
            workaround={strings.limitDocsWorkaround}
            lang="en"
            id="afm-limit-docs"
          />
        )}

      <div ref={outputRef} data-tool-output data-demo-result>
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
              planPaid={plan.paid}
              retain={retain}
              sourceText={sourceText}
            />
          )}
          {state === "error" && errorCode !== "file_limit" && errorCode !== "docs_limit" && (
            <p className="field-error" role="alert">
              {errorMessage()}
            </p>
          )}
      </div>

      <p className="tool-brandline">{strings.toolBrandLine}</p>
    </section>
  );
}

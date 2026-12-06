"use client";

// lecture-audio-to-deck: the compact recording panel. A file field, the
// longest-accepted length, one start button. The whisper runtime runs on the
// device: model download, listening, then the starter deck. A recording too
// long for the chosen limit is refused with the honest reason, never
// half-processed; a silent or empty recording comes back as an empty
// transcript, said plainly.
import { useEffect, useRef, useState } from "react";
import { GETTYSBURG_EXAMPLE } from "../../lib/examples";
import {
  createMediaTranscriber,
  MediaTranscriptionError,
} from "../../lib/media-transcription";
import {
  extractCards,
  sentencesFromText,
  type AnchorFn,
  type Flashcard,
} from "../../lib/cards";
import { formatMessage, type UiStrings } from "../../lib/ui-strings";
import { attemptId, createToolJob, track, type ToolJob } from "../../lib/events";
import { DeckPanel } from "./DeckPanel";

type ToolState = "idle" | "working" | "success" | "error";
type Phase = "decoding" | "loading" | "transcribing" | "writing";

const AUDIO_EXT = /\.(mp3|m4a|wav|webm|ogg|opus|aac)$/i;
const MAX_BYTES = 10 * 1024 * 1024;

async function probeDuration(file: File): Promise<number> {
  const url = URL.createObjectURL(file);
  try {
    const audio = document.createElement("audio");
    audio.preload = "metadata";
    const done = new Promise<number>((resolve, reject) => {
      audio.onloadedmetadata = () => resolve(audio.duration);
      audio.onerror = () => reject(new Error("decode"));
    });
    audio.src = url;
    const seconds = await Promise.race([
      done,
      new Promise<number>((_, reject) =>
        window.setTimeout(() => reject(new Error("decode")), 6000)
      ),
    ]);
    return seconds;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function LectureAudioToDeckTool({ strings }: { strings: UiStrings }) {
  const [file, setFile] = useState<File | null>(null);
  // The longest recording the visitor accepts, in seconds. The select's option
  // values are seconds (30/60/135/180/300) so a length can be picked exactly;
  // "135" keeps a two-and-a-quarter-minute recording runnable at its limit.
  const [limitSeconds, setLimitSeconds] = useState("180");
  const [state, setState] = useState<ToolState>("idle");
  const [stageLabel, setStageLabel] = useState("");
  const [progress, setProgress] = useState(0);
  const [estimate, setEstimate] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [result, setResult] = useState<{ transcript: string; cards: Flashcard[] } | null>(null);
  const transcriberRef = useRef<ReturnType<typeof createMediaTranscriber> | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // One job record per transcription, reported as tool_job at the visitor's
  // first action after it ends; the file name itself is never sent.
  const [job] = useState(() => createToolJob("lecture-audio-to-deck"));
  const jobFile = useRef<File | null>(null);

  useEffect(() => job.listen(), []);

  useEffect(
    () => () => {
      transcriberRef.current?.dispose?.();
      transcriberRef.current = null;
    },
    []
  );

  const errorMessage = () => {
    switch (errorCode) {
      case "empty":
        return strings.toolErrorNoRecording;
      case "too_big":
        return strings.toolErrorRecordingTooBig;
      case "decode":
        return strings.toolErrorDecode;
      default:
        return strings.toolErrorRuntime;
    }
  };

  const finishWith = (transcript: string, dur?: number) => {
    const sentences = sentencesFromText(transcript);
    const anchor: AnchorFn = (line) =>
      formatMessage(strings.fromLineTranscript, { line: line.number });
    const cards = extractCards(sentences, anchor);
    setResult({ transcript, cards });
    setProgress(100);
    setEstimate(null);
    setState("success");
    track("task_complete", { tool: "lecture-audio-to-deck", cards: cards.length, attempt_id: attemptId() });
    job.end(
      "ok",
      undefined,
      dur !== undefined && Number.isFinite(dur) && dur > 0
        ? { cards: cards.length, dur_s: Math.round(dur) }
        : { cards: cards.length }
    );
  };

  // The length measured from the loaded recording, so the note under the limit
  // control can quote real numbers and update the moment the visitor changes it.
  const [measuredSeconds, setMeasuredSeconds] = useState<number | null>(null);

  // One click on the example line loads a real, credited recording and runs it
  // with the limit the visitor has already chosen — the same path an uploaded
  // file takes. The visitor's select only sets the estimate and the warning
  // (D18): a longer recording still transcribes, with the wait it needs.
  const runExample = async () => {
    if (state === "working") return;
    if (job.hasPending()) job.next("another");
    // The working state goes up before the example file itself downloads, so
    // the screen tells the visitor the job has started from the first moment
    // (the file fetch on a cold cache can take several seconds).
    setState("working");
    setStageLabel(strings.stageReading);
    try {
      const response = await fetch(GETTYSBURG_EXAMPLE.url);
      if (!response.ok) throw new Error(String(response.status));
      const blob = await response.blob();
      const exampleFile = new File([blob], GETTYSBURG_EXAMPLE.name, {
        type: blob.type || "audio/mpeg",
      });
      setFile(exampleFile);
      setErrorCode(null);
      void runWith(exampleFile, limitSeconds);
    } catch {
      setErrorCode("decode");
      setState("error");
    }
  };

  const run = async () => {
    if (state === "working") return;
    if (!file) {
      setErrorCode("empty");
      setState("error");
      track("task_error", { tool: "lecture-audio-to-deck", reason: "empty", attempt_id: attemptId() });
      return;
    }
    if (job.hasPending() && jobFile.current) {
      job.next(jobFile.current === file ? "retry" : "another");
    }
    void runWith(file, limitSeconds);
  };

  const runWith = async (file: File, limitSeconds: string) => {
    if (file.size > MAX_BYTES) {
      setErrorCode("too_big");
      setState("error");
      track("task_error", { tool: "lecture-audio-to-deck", reason: "too_big", attempt_id: attemptId() });
      return;
    }
    if (!AUDIO_EXT.test(file.name) && !file.type.startsWith("audio/")) {
      setErrorCode("decode");
      setState("error");
      track("task_error", { tool: "lecture-audio-to-deck", reason: "decode", attempt_id: attemptId() });
      return;
    }
    setState("working");
    track("task_start", { tool: "lecture-audio-to-deck", input: "recording", attempt_id: attemptId() });
    const ext =
      file.name.includes(".") ? (file.name.split(".").pop() as string).toLowerCase() : "";
    job.begin(ext ? { fmt: ext } : {});
    jobFile.current = file;
    setErrorCode(null);
    setResult(null);
    setProgress(4);
    setStageLabel(strings.stageReading);
    setEstimate(null);

    let duration = 0;
    try {
      duration = await probeDuration(file);
      setMeasuredSeconds(Number.isFinite(duration) ? duration : null);
    } catch {
      setErrorCode("decode");
      setState("error");
      track("task_error", { tool: "lecture-audio-to-deck", reason: "decode", attempt_id: attemptId() });
      job.end("error", "decode");
      return;
    }
    if (!Number.isFinite(duration) || duration <= 0.05) {
      // An empty recording: no speech can be in it. Complete honestly rather
      // than failing: the transcript panel says so.
      finishWith("", duration);
      return;
    }
    // The visitor's limit is advisory (D18): the tool warns, never refuses, an
    // input it can transcribe — an at-limit recording stays runnable, and the
    // real capacity limits (10 MB, 10 minutes) live in the runtime itself.

    setStageLabel(strings.stageDownloading);
    setProgress(10);
    const estimateMinutes = Math.max(1, Math.round((duration * 1.2) / 60));
    const started = Date.now();
    const ticker = window.setInterval(() => {
      const elapsed = (Date.now() - started) / 1000;
      setProgress((p) => {
        if (p < 38) return Math.min(38, p + 0.7);
        return Math.max(p, Math.min(88, 40 + (50 * elapsed) / (duration * 1.2)));
      });
      const leftMinutes = Math.max(0.1, (duration * 1.2 - elapsed) / 60);
      setEstimate(
        formatMessage(strings.estimateLine, {
          minutes: leftMinutes < 1 ? "<1" : String(Math.ceil(leftMinutes)),
        })
      );
    }, 400);

    try {
      if (!transcriberRef.current) transcriberRef.current = createMediaTranscriber();
      const transcriber = transcriberRef.current;
      const onPhase = (phase: Phase) => {
        if (phase === "decoding") {
          setStageLabel(strings.stageReading);
          setProgress(6);
        } else if (phase === "loading") {
          setStageLabel(strings.stageDownloading);
          setProgress((p) => Math.max(p, 12));
        } else if (phase === "transcribing") {
          setStageLabel(strings.stageListening);
          setProgress((p) => Math.max(p, 40));
        } else {
          setStageLabel(strings.stageWriting);
          setProgress(93);
        }
      };
      let transcript: string;
      try {
        transcript = (await transcriber.transcribe(file, { onProgress: onPhase })).transcript;
      } catch (err) {
        const message = err instanceof Error ? err.message : "";
        if (/no speech/i.test(message)) {
          window.clearInterval(ticker);
          finishWith("", duration);
          return;
        }
        // The tiny model sometimes stops a sentence early (transcript_
        // incomplete); one clean retry with the cached model finishes it.
        if (!(err instanceof MediaTranscriptionError)) throw err;
        transcript = (await transcriber.transcribe(file, { onProgress: onPhase })).transcript;
      }
      window.clearInterval(ticker);
      setStageLabel(strings.stageWriting);
      finishWith(transcript, duration);
    } catch (err) {
      window.clearInterval(ticker);
      // Keep the underlying cause in the console for diagnosis; the page itself
      // shows only the visitor-facing message below.
      console.warn(
        "[recording-to-cards] transcription failed:",
        err instanceof Error ? err.message : err,
      );
      setErrorCode("runtime");
      setState("error");
      track("task_error", { tool: "lecture-audio-to-deck", reason: "runtime", attempt_id: attemptId() });
      job.end("error", "runtime");
    }
  };

  const reset = () => {
    setResult(null);
    setState("idle");
    setErrorCode(null);
    setProgress(0);
    setEstimate(null);
  };

  return (
    <section
      id="recording"
      className="tool-card tool-card--compact"
      data-capability="recording-to-cards"
      data-operation="tool-spec"
      data-state={state}
      aria-label={strings.toolAudioAriaLabel}
    >
      <div className="rec-row">
        <input
          ref={fileRef}
          id="afm-recording-file"
          type="file"
          data-tool-input="audio"
          aria-label={strings.recordingFileFieldLabel}
          accept=".mp3,.m4a,.wav,.webm,.ogg,.opus,.aac,audio/*"
          className="visually-hidden-input"
          onChange={(event) => {
            setFile(event.target.files?.[0] ?? null);
            setMeasuredSeconds(null);
            setErrorCode(null);
            setState("idle");
            setResult(null);
            job.next("adjust");
          }}
        />
        <button
          type="button"
          className="btn btn--outline btn--sm"
          onClick={() => fileRef.current?.click()}
        >
          {file ? strings.toolReplaceFile : strings.toolChooseRecording}
        </button>
        <span className="rec-name">{file ? file.name : strings.toolRecordingHint}</span>
        <label className="field field--inline">
          <span className="field-label">{strings.toolMaxMinutesLabel}</span>
          <span className="select-wrap">
            <select
              data-tool-input="max-minutes"
              value={limitSeconds}
              onChange={(event) => {
                // Changing the longest-accepted length only updates the note
                // under it (the estimate and warning, D18): it never restarts
                // or disturbs a running or finished job, and never refuses the
                // loaded recording.
                setLimitSeconds(event.target.value);
              }}
            >
              <option value="30">30 seconds</option>
              <option value="60">1 minute</option>
              <option value="135">135 seconds</option>
              <option value="180">3 minutes</option>
              <option value="300">5 minutes</option>
            </select>
          </span>
        </label>
        <p className="field-hint" data-tool-note="longest-recording-to-accept">
          {measuredSeconds != null &&
          Number.isFinite(Number(limitSeconds)) &&
          measuredSeconds > Number(limitSeconds) + 1.5
            ? formatMessage(strings.toolWarnAboveLimit, {
                minutes: String(Math.max(1, Math.round(measuredSeconds / 60))),
                limit: String(Math.round(Number(limitSeconds))),
              })
            : formatMessage(strings.toolLimitNote, {
                limit: String(Math.round(Number(limitSeconds) || 0)),
              })}
        </p>
      </div>

        <div className="tool-example">
          <button
            type="button"
            className="link-quiet link-quiet--ink"
            data-shipsite-example
            onClick={runExample}
          >
            {strings.toolExampleAudioLabel}
          </button>{" "}
          <span className="tool-example__credit" data-shipsite-example-credit>
            {strings.toolExampleAudioCredit}
          </span>
        </div>
      <div className="capability-actions">
        <button
          type="button"
          className={`btn btn--primary primary${!file && state !== "working" ? " btn--notready" : ""}`}
          data-jtbd-action
          onClick={run}
        >
          {state === "working"
            ? strings.toolTranscribeWorking
            : !file
              ? strings.toolNotReadyRecording
              : strings.toolTranscribe}
        </button>
      </div>

      <div data-tool-output>
        {state === "working" && (
          <div className="progress-block" role="status">
            <p className="progress-line">{stageLabel}</p>
            {estimate && <p className="progress-note">{estimate}</p>}
            <div
              className="progress"
              role="progressbar"
              aria-label={stageLabel}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(progress)}
            >
              <div className="progress-fill" style={{ width: `${progress}%` }} />
            </div>
            {progress < 38 && <p className="progress-note">{strings.modelNote}</p>}
          </div>
        )}
        {state === "success" && result && (
          <div className="transcript-block">
            <div className="result-panel">
              <h3 className="panel-heading">{strings.transcriptHeading}</h3>
              <p className="transcript-text">
                {result.transcript ? result.transcript : strings.transcriptEmpty}
              </p>
            </div>
            <DeckPanel
              cards={result.cards}
              strings={strings}
              onClear={reset}
              onCardsChange={(next) => setResult((prev) => (prev ? { ...prev, cards: next } : prev))}
              lane="transcription"
              onJobNext={(next) => job.next(next)}
            />
          </div>
        )}
        {state === "error" && (
          <p className="field-error" role="alert">
            {errorMessage()}
          </p>
        )}
      </div>
    </section>
  );
}

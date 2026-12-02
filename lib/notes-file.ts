// Extraction of lines from the files a visitor brings: plain text and
// Markdown directly, PDFs through pdf.js, PowerPoint decks through the zip of
// XML they are, and photos through on-device text recognition (tesseract.js).
// Everything runs in the visitor's browser tab; the bytes never leave it.
// A file that cannot be read is refused honestly, never half-processed.

import { unzipSync } from "fflate";
import { capabilityById, capabilityRunners } from "./capabilities";
import type { SourceLine } from "./cards";

/** Error codes the tool maps to its own honest messages. */
export type ExtractErrorCode = "unsupported" | "too_big" | "pdf" | "pptx" | "photo" | "decode" | "pdf_scan";

export class ExtractError extends Error {
  code: ExtractErrorCode;
  constructor(code: ExtractErrorCode) {
    super(code);
    this.code = code;
    this.name = "ExtractError";
  }
}

const MAX_FILE_BYTES = 25 * 1024 * 1024;
const MAX_LINES = 4000;

export type StageReporter = (label: string, note?: string) => void;
export type StageLabels = { pdf: string; pptx: string; photo: string; photoNote: string };

export function textLines(raw: string, markdown: boolean): SourceLine[] {
  const lines: SourceLine[] = [];
  const sourceLines = raw.split(/\r\n|\r|\n/);
  for (let index = 0; index < sourceLines.length; index += 1) {
    let line = sourceLines[index];
    if (markdown) {
      line = line.replace(/^\s{0,3}#{1,6}\s+/, "");
      line = line.replace(/\*\*(.+?)\*\*/g, "$1").replace(/__(.+?)__/g, "$1");
      line = line.replace(/`([^`]+)`/g, "$1");
      line = line.replace(/\[\[([^\]]+)\]\]/g, "$1").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1");
    }
    if (!line.trim()) continue;
    // The number is the card's anchor: it must be the line the visitor sees in
    // their own text, so blank lines are skipped but still counted.
    lines.push({ text: line.trim(), number: index + 1 });
    if (lines.length >= MAX_LINES) break;
  }
  return lines;
}

async function pdfLines(file: File, report: StageReporter, labels: StageLabels): Promise<SourceLine[]> {
  report(labels.pdf);
  try {
    const pdfjs = await import("pdfjs-dist");
    pdfjs.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs";
    const data = new Uint8Array(await file.arrayBuffer());
    const loadingTask = pdfjs.getDocument({ data });
    const doc = await loadingTask.promise;
    const lines: SourceLine[] = [];
    for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber += 1) {
      const page = await doc.getPage(pageNumber);
      const content = await page.getTextContent();
      let current = "";
      for (const item of content.items) {
        if (!("str" in item)) continue;
        current += item.str;
        if (item.hasEOL) {
          if (current.trim()) lines.push({ text: current.trim(), number: lines.length + 1, context: String(pageNumber) });
          current = "";
          if (lines.length >= MAX_LINES) break;
        } else if (!current.endsWith(" ")) {
          current += " ";
        }
      }
      if (current.trim() && lines.length < MAX_LINES) {
        lines.push({ text: current.trim(), number: lines.length + 1, context: String(pageNumber) });
      }
      page.cleanup();
      if (lines.length >= MAX_LINES) break;
    }
    await loadingTask.destroy();
    if (lines.length === 0) {
      // No selectable text on any page: this is a scan or image-only export.
      // There is nothing to extract, so refuse it honestly rather than ending
      // in a generic "no cards" error (the tool maps this to toolErrorPdfScan).
      throw new ExtractError("pdf_scan");
    }
    return lines;
  } catch (error) {
    if (error instanceof ExtractError) throw error;
    throw new ExtractError("pdf");
  }
}

async function pptxLines(file: File, report: StageReporter, labels: StageLabels): Promise<SourceLine[]> {
  report(labels.pptx);
  try {
    const files = unzipSync(new Uint8Array(await file.arrayBuffer()));
    const slideNames = Object.keys(files)
      .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
      .sort((a, b) => {
        const na = Number(a.match(/slide(\d+)\.xml/)![1]);
        const nb = Number(b.match(/slide(\d+)\.xml/)![1]);
        return na - nb;
      });
    if (!slideNames.length) throw new ExtractError("pptx");
    const parser = new DOMParser();
    const lines: SourceLine[] = [];
    for (const name of slideNames) {
      const slideNumber = Number(name.match(/slide(\d+)\.xml/)![1]);
      const xml = new TextDecoder().decode(files[name]);
      const doc = parser.parseFromString(xml, "application/xml");
      const paragraphs = doc.getElementsByTagName("a:p");
      for (let p = 0; p < paragraphs.length; p += 1) {
        const texts = paragraphs[p].getElementsByTagName("a:t");
        let text = "";
        for (let t = 0; t < texts.length; t += 1) text += texts[t].textContent ?? "";
        text = text.replace(/\s+/g, " ").trim();
        if (!text) continue;
        lines.push({ text, number: lines.length + 1, context: String(slideNumber) });
        if (lines.length >= MAX_LINES) break;
      }
      if (lines.length >= MAX_LINES) break;
    }
    return lines;
  } catch (error) {
    if (error instanceof ExtractError) throw error;
    throw new ExtractError("pptx");
  }
}

async function photoLines(file: File, report: StageReporter, labels: StageLabels): Promise<SourceLine[]> {
  report(labels.photo, labels.photoNote);
  try {
    // Re-encode to PNG first (the board-photo capability): one predictable
    // format for the recogniser, whatever the visitor's camera produced.
    const contract = capabilityById("board-photo-to-png");
    let input: Blob = file;
    if (contract) {
      const result = await capabilityRunners["board-photo-to-png"]({ source: file }, { params: contract.params });
      if (result.status === "success" && result.file) {
        input = await fetch(result.file.url).then((response) => response.blob());
      }
    }
    const { createWorker } = await import("tesseract.js");
    const worker = await createWorker("eng");
    try {
      const recognition = await worker.recognize(input);
      const text = recognition.data.text ?? "";
      return textLines(text, false);
    } finally {
      await worker.terminate();
    }
  } catch (error) {
    if (error instanceof ExtractError) throw error;
    throw new ExtractError("photo");
  }
}

function classify(file: File): "text" | "markdown" | "pdf" | "pptx" | "photo" | "unsupported" {
  const name = file.name.toLowerCase();
  const type = (file.type || "").toLowerCase();
  if (name.endsWith(".pdf") || type === "application/pdf") return "pdf";
  if (name.endsWith(".pptx") || type === "application/vnd.openxmlformats-officedocument.presentationml.presentation") return "pptx";
  if (name.endsWith(".md") || name.endsWith(".markdown")) return "markdown";
  if (name.endsWith(".txt") || name.endsWith(".text") || type === "text/plain") return "text";
  if (/\.(png|jpe?g|webp|gif|bmp|heic|heif|avif)$/.test(name) || type.startsWith("image/")) return "photo";
  return "unsupported";
}

/** Lines from one file, in reading order, each numbered within the file.
 * PDF and PPTX lines carry their page/slide as context for the anchor. */
export async function extractLinesFromFile(file: File, report: StageReporter, labels: StageLabels): Promise<SourceLine[]> {
  if (file.size > MAX_FILE_BYTES) throw new ExtractError("too_big");
  const kind = classify(file);
  switch (kind) {
    case "text":
      return textLines(await file.text(), false);
    case "markdown":
      return textLines(await file.text(), true);
    case "pdf":
      return pdfLines(file, report, labels);
    case "pptx":
      return pptxLines(file, report, labels);
    case "photo":
      return photoLines(file, report, labels);
    default:
      throw new ExtractError("unsupported");
  }
}

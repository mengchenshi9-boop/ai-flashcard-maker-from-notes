// The small capability layer the extraction pipeline uses: the photo path
// re-encodes whatever the visitor's camera produced into one predictable PNG
// inside this tab, and pasted notes are tidied before extraction. Everything
// runs in the visitor's browser; no bytes leave it.

import type { CapabilityContract, CapabilityRunner } from "./capability-runtime";

const sharedStates = {
  idle: "Waiting for your notes",
  working: "Reading your notes",
  success: "Notes read",
  error: "Something went wrong reading your notes",
  empty: "Nothing to read yet",
};

export const capabilityContracts: CapabilityContract[] = [
  {
    id: "board-photo-to-png",
    title: "Normalise a board photo for recognition",
    summary:
      "Re-encode a JPEG or WebP photo of the board as a clean PNG inside the step that reads it, so the on-device text recogniser gets one predictable format.",
    operation: "image-transcode",
    params: { format: "png" },
    execution: "client",
    privacy: "in-browser",
    privacyNote: "The photo is decoded and re-encoded inside this tab; no bytes leave your device.",
    inputs: [
      {
        id: "source",
        kind: "file",
        label: "Photo of your notes",
        help: "A photo or screenshot of handwritten or printed notes.",
        required: true,
        accept: ["image/jpeg", "image/png", "image/webp"],
      },
    ],
    outputs: [{ kind: "file", label: "Normalised image", mimeType: "image/png" }],
    states: sharedStates,
    validation: [{ id: "file", rule: "input must be an image file", message: "Choose a photo first." }],
    limits: { maxInputBytes: 20 * 1024 * 1024, notes: "Large photos are decoded at full size in this tab." },
    telemetry: ["notes_photo_decode"],
  },
  {
    id: "notes-cleanup",
    title: "Tidy pasted notes",
    summary:
      "Collapse whitespace in pasted notes before extraction, so the same sentence never yields two cards.",
    operation: "text-normalise",
    params: {},
    execution: "client",
    privacy: "in-browser",
    privacyNote: "The text is tidied inside this tab; nothing is uploaded.",
    inputs: [
      {
        id: "notes",
        kind: "text",
        label: "Your notes",
        help: "Paste lecture notes, a transcript or any study text.",
        required: true,
        multiline: true,
      },
    ],
    outputs: [{ kind: "text", label: "Tidied notes" }],
    states: sharedStates,
    validation: [{ id: "text", rule: "input must not be empty", message: "Paste your notes first." }],
    limits: {},
    telemetry: ["notes_text_cleanup"],
  },
];

export const capabilityRunners: Record<string, CapabilityRunner> = {
  "board-photo-to-png": async (values) => {
    const file = values.source;
    if (!(file instanceof File)) {
      return { status: "error" as const, message: "Choose a photo first." };
    }
    const bitmap = await createImageBitmap(file);
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext("2d");
    if (!context) return { status: "error" as const, message: "This browser cannot decode that image." };
    context.drawImage(bitmap, 0, 0);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) return { status: "error" as const, message: "This browser cannot decode that image." };
    const url = URL.createObjectURL(blob);
    return {
      status: "success" as const,
      file: { url, name: file.name.replace(/\.[^.]+$/, "") + ".png", mimeType: "image/png", bytes: blob.size },
    };
  },
  "notes-cleanup": async (values) => {
    const raw = typeof values.notes === "string" ? values.notes : "";
    if (!raw.trim()) return { status: "empty" as const, message: "Paste your notes first." };
    return { status: "success" as const, text: raw.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim() };
  },
};

export function capabilityById(id?: string): CapabilityContract | undefined {
  return id ? capabilityContracts.find((contract) => contract.id === id) : undefined;
}

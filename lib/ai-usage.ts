// The tool's plan state (GET /api/pay/plan; the backend reads the signed-in
// visitor's tier) and the free plan's monthly document allowance.
// Approved pricing contract: Free — 10 documents a month, 10 MB per file, 0
// stronger-AI generations. Pro $6/month — 60 documents, 50 MB, 200
// generations; Pro yearly $59; Exam Pass $4.99 once for 30 days — 100
// generations. Decks made in the browser never leave it, so the monthly
// document count lives only in this browser; the server meters the paid
// cloud generations it serves (backend/api.mjs).
import { trackOnce } from "./events";

export const FREE_DOCS_CAP = 10;
export const FREE_FILE_MB = 10;
export const HARD_FILE_MB = 50; // the paid plan's cap and the converter's backstop

const MONTH_PREFIX = "afm_docs_";
const KEYS_PREFIX = "afm_doc_keys_";

function safeStore(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

function monthKey(now: Date = new Date()): string {
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** One document's identity: the same notes or file run again is the same
 * document, so a retry never burns the monthly allowance twice. */
export function docKey(file: File | null, notes: string): string {
  const basis = file ? `${file.name}:${file.size}` : `notes:${notes.length}:${notes.slice(0, 800)}`;
  let hash = 0;
  for (let i = 0; i < basis.length; i += 1) hash = (hash * 31 + basis.charCodeAt(i)) | 0;
  return String(hash);
}

/** Distinct documents turned into decks this calendar month, from this browser. */
export function getDocsUsed(store: Storage | null = safeStore()): number {
  const used = Number.parseInt(store?.getItem(MONTH_PREFIX + monthKey()) ?? "", 10);
  return Number.isFinite(used) && used > 0 ? used : 0;
}

function seenKeys(store: Storage | null): Set<string> {
  try {
    const raw = JSON.parse(store?.getItem(KEYS_PREFIX + monthKey()) ?? "[]") as unknown;
    return Array.isArray(raw)
      ? new Set(raw.filter((key): key is string => typeof key === "string"))
      : new Set();
  } catch {
    return new Set();
  }
}

/** Record one document made this month; returns the new distinct count. The
 * same document again is free — it was already counted. */
export function recordDocUsed(file: File | null, notes: string, store: Storage | null = safeStore()): number {
  const key = docKey(file, notes);
  const seen = seenKeys(store);
  if (seen.has(key)) return getDocsUsed(store);
  seen.add(key);
  const used = getDocsUsed(store) + 1;
  try {
    store?.setItem(MONTH_PREFIX + monthKey(), String(used));
    store?.setItem(KEYS_PREFIX + monthKey(), JSON.stringify([...seen].slice(-200)));
  } catch {
    /* private mode: the count lives only on this page */
  }
  if (used >= FREE_DOCS_CAP) {
    trackOnce(`free_limit_reached:${monthKey()}`, "free_limit_reached", { used, cap: FREE_DOCS_CAP });
  }
  return used;
}

export type PlanState = { paid: boolean; maxFileMb: number; docsPerMonth: number };

/** The visitor's plan from the site's backend. Anonymous visitors read the
 * free limits; any failure falls back to them (never the other way round). */
export async function fetchPlanState(): Promise<PlanState> {
  const fallback: PlanState = { paid: false, maxFileMb: FREE_FILE_MB, docsPerMonth: FREE_DOCS_CAP };
  if (typeof window === "undefined") return fallback;
  try {
    const res = await fetch("/api/pay/plan", { headers: { accept: "application/json" } });
    if (!res.ok) return fallback;
    const data = (await res.json()) as {
      paid?: boolean;
      plan?: string;
      limits?: { documents_per_month?: number; max_file_mb?: number };
    };
    const paid = data.paid === true || (typeof data.plan === "string" && data.plan !== "free");
    const limits = data.limits ?? {};
    const docs = Number(limits.documents_per_month);
    const mb = Number(limits.max_file_mb);
    return {
      paid,
      docsPerMonth: Number.isFinite(docs) && docs > 0 ? docs : FREE_DOCS_CAP,
      maxFileMb: Number.isFinite(mb) && mb > 0 ? mb : paid ? HARD_FILE_MB : FREE_FILE_MB,
    };
  } catch {
    return fallback;
  }
}

/** The entry offer the pricing contract gives for the tool's paywall
 * moments: Exam Pass, the cheapest paid way in ($4.99 once — the contract
 * has no intro price and no trial) and the one tier whose limits (60
 * documents a month, 50 MB files, 100 generations) meet every moment.
 * Pro stays the comparison on the pricing page. The words come from
 * lib/ui-strings, never a literal here. */
export function examPassOffer(button: string, terms: string) {
  return { id: "exam-pass", tierId: "exam-pass", button, terms, href: "/api/pay/checkout?plan=exam-pass" };
}

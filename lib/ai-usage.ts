// Free-tier AI card generation metering (strat-2026-12-05-685b2767).
//
// The pricing contract: AI card generations are the paid feature
// (Pro 100/mo, Studio 500/mo). The free tier converts files, photos and
// pasted notes in the browser with no daily or monthly count — only the
// AI-generation path is capped, and the free cap for it is 0 until the
// paid plans open. The file/photo/pasted-notes converter is never capped
// here; nothing in this module touches it.
//
// Everything is wrapped so measurement and storage can never break the tool.

import { track, trackOnce } from "./events";

/** The free tier's monthly AI-generation allowance. AI writing is the paid
 * feature, so a free visitor has none until plans open. */
export const FREE_AI_CAP = 0;

function monthKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function storageKey(): string {
  return `afm_ai_gen_${monthKey()}`;
}

/** How many AI generations this browser has attempted this month. */
export function getAiUsage(): number {
  if (typeof window === "undefined") return 0;
  try {
    const raw = window.localStorage.getItem(storageKey());
    const n = Number.parseInt(raw ?? "0", 10);
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

function setAiUsage(used: number) {
  try {
    window.localStorage.setItem(storageKey(), String(used));
  } catch {
    /* storage unavailable (private mode): the cap then simply never trips */
  }
}

export type AiGateResult = {
  allowed: boolean;
  used: number;
  cap: number;
};

/** Called at the top of the AI-generation path, before any generation runs.
 * Counts the attempt, enforces the free cap and reports paywall_shown once
 * per page load when the visitor is out of free generations. */
export function requestAiGeneration(): AiGateResult {
  const used = getAiUsage() + 1;
  setAiUsage(used);
  const allowed = used <= FREE_AI_CAP;
  track("ai_generation_attempt", { used, cap: FREE_AI_CAP, allowed });
  if (!allowed) {
    trackOnce("paywall_shown:free_limit", "paywall_shown", {
      reason: "free_limit",
      used,
      cap: FREE_AI_CAP,
    });
  }
  return { allowed, used, cap: FREE_AI_CAP };
}

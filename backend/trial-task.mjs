// Server-only production measurement for the fixed project: one `trial_task`
// row per logical cloud-generation job in shipsite_events. Nothing here is
// reachable from a browser: the only caller is metered() in backend/api.mjs,
// and handleEvent() rejects the name so a client can never write or forge one.
//
// Row contract:
//   id     = "evs_" + first 16 lowercase hex of SHA-256 of the UTF-8 JSON
//            array ["trial_task", projectId, stableJobId]; INSERT OR IGNORE,
//            so a replayed settlement is a no-op.
//   props  = { access, outcome, cost_micros, allowance, hit, covered_from }
//   access from the entitlement actually reserved for the job (never inferred
//   from the lane, a page claim or the current plan of another account);
//   outcome "ok" only for a usable delivery, else "error"; cost_micros the
//   actual total USD millionths incl. retries (null when there is no cost
//   basis); allowance the entitlement's per-30-day free limit; hit 1 on the
//   one job where the account reaches that allowance, else 0; covered_from an
//   ISO timestamp only since measurement under this policy is continuous and
//   complete (it is not yet — the device lane has no server evidence), so it
//   stays null and the gap is reported rather than invented.

/** Lowercase hex of the SHA-256 of a UTF-8 string. */
async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Stable per logical job: an irreversible hash of the account identity (the
 * address itself is never stored anywhere), the billing period and the
 * client's idempotency key. No key means no replay protection existed for the
 * job, so the id is still stable for that one attempt.
 */
export async function trialTaskStableJobId(email, period, idempotencyKey) {
  const who = email ? (await sha256Hex(String(email))).slice(0, 16) : "anonymous";
  const key = typeof idempotencyKey === "string" && idempotencyKey.trim() ? idempotencyKey.trim() : "no-key";
  return `${who}:${period}:${key}`;
}

/** "evs_" + first 16 lowercase hex of SHA-256(["trial_task", projectId, stableJobId]). */
export async function trialTaskRowId(projectId, stableJobId) {
  const hex = await sha256Hex(JSON.stringify(["trial_task", String(projectId), String(stableJobId)]));
  return "evs_" + hex.slice(0, 16);
}

/**
 * Write one trial_task row. Never throws: measurement must never break the
 * job it measures, and never breaks settlement of later jobs.
 */
export async function settleTrialTask(env, record) {
  try {
    if (!env?.DB) return false;
    const projectId = env.SHIPSITE_PROJECT_ID;
    const stableJobId = record?.stableJobId;
    const access = record?.access;
    const outcome = record?.outcome;
    if (!projectId || !stableJobId || (access !== "free" && access !== "paid")) return false;
    if (outcome !== "ok" && outcome !== "error") return false;
    const props = {
      access,
      outcome,
      cost_micros: typeof record.costMicros === "number" ? record.costMicros : null,
      allowance: typeof record.allowance === "number" && record.allowance > 0 ? record.allowance : null,
      hit: record.hit === 1 ? 1 : 0,
      covered_from: typeof record.coveredFrom === "string" && record.coveredFrom ? record.coveredFrom : null,
    };
    const id = await trialTaskRowId(projectId, stableJobId);
    await env.DB.prepare(
      "INSERT OR IGNORE INTO shipsite_events (id, name, path, props, occurred_at) VALUES (?, ?, ?, ?, ?)",
    )
      .bind(id, "trial_task", "/api/generate/cloud", JSON.stringify(props), new Date().toISOString())
      .run();
    return true;
  } catch {
    return false;
  }
}

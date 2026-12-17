import {
  handlePayCheckout,
  handlePayReturn,
  handlePayPortal,
  handlePayStatus,
  handlePayWebhook,
} from "./payments.mjs";
import { settleTrialTask, trialTaskStableJobId } from "./trial-task.mjs";

// AI Flashcard Maker From Notes — the site's own backend routes.
//
// Every route answers JSON for scripts and a human-readable page when a
// browser opens it directly (no raw JSON or stack traces for visitors).
// Data lives in D1 (binding DB): sessions, usage_counts,
// shipsite_contact_messages, subscription_status (see migrations/0001_init.sql).

const SESSION_COOKIE = "shipsite_session";
const STATE_COOKIE = "shipsite_oauth_state";
const RETURN_COOKIE = "shipsite_return_to";
const SESSION_DAYS = 30;

// The ladder the pricing contract sells (pricing contract 1.3): Free does
// the whole job in the browser (no cloud generations); Pro ($4.99 a month,
// $47.99 a year) adds 30 cloud generations a month and 60 source pages per
// file; Studio ($7.99 a month, $79.99 a year) raises that to 100 a month
// and 150 pages per file.
const TIER_LIMITS = {
  free: { documents_per_month: 10, max_file_mb: 10, cloud_generations_per_month: 0, max_source_pages_per_file: 0 },
  pro: { documents_per_month: 60, max_file_mb: 50, cloud_generations_per_month: 30, max_source_pages_per_file: 60 },
  "pro-annual": { documents_per_month: 60, max_file_mb: 50, cloud_generations_per_month: 30, max_source_pages_per_file: 60 },
  studio: { documents_per_month: 100, max_file_mb: 50, cloud_generations_per_month: 100, max_source_pages_per_file: 150 },
  "studio-annual": { documents_per_month: 100, max_file_mb: 50, cloud_generations_per_month: 100, max_source_pages_per_file: 150 },
};
const PRICES = {
  pro: { monthly: 4.99 },
  "pro-annual": { yearly: 47.99 },
  studio: { monthly: 7.99 },
  "studio-annual": { yearly: 79.99 },
};
// Grants bought before this contract keep their old allowances: every
// provider_purchases row written before the 0005 migration reads contract
// 'pre-1.3' (pre-contract Pro sold at $6/$59 with 200 cloud generations a
// month; the Exam Pass was a one-time 30-day Pro; a retired studio
// subscription kept Pro's 200 too). The Exam Pass tier is no longer sold.
const LEGACY_LIMITS = {
  pro: { documents_per_month: 60, max_file_mb: 50, cloud_generations_per_month: 200, max_source_pages_per_file: 60 },
  "pro-annual": { documents_per_month: 60, max_file_mb: 50, cloud_generations_per_month: 200, max_source_pages_per_file: 60 },
  studio: { documents_per_month: 60, max_file_mb: 50, cloud_generations_per_month: 200, max_source_pages_per_file: 60 },
  "studio-annual": { documents_per_month: 60, max_file_mb: 50, cloud_generations_per_month: 200, max_source_pages_per_file: 60 },
  "exam-pass": { documents_per_month: 60, max_file_mb: 50, cloud_generations_per_month: 100, max_source_pages_per_file: 60 },
};
const CURRENT_CONTRACT = "1.3";
function limitsFor(tier, contract = CURRENT_CONTRACT) {
  if (contract === "pre-1.3" && LEGACY_LIMITS[tier]) return LEGACY_LIMITS[tier];
  return TIER_LIMITS[tier] ?? TIER_LIMITS.free;
}
// The contract a visitor bought under, from their latest provider_purchases
// row (the 0005 migration stamps it; rows pre-dating it default to pre-1.3).
async function grantedContract(env, email) {
  if (!env.DB || !email) return CURRENT_CONTRACT;
  const row = await env.DB
    .prepare("SELECT contract FROM provider_purchases WHERE account_email = ? ORDER BY updated_at DESC LIMIT 1")
    .bind(email)
    .first()
    .catch(() => null);
  return row?.contract ?? CURRENT_CONTRACT;
}
function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });
}

function wantsHtml(request) {
  const accept = request.headers.get("accept") ?? "";
  return accept.includes("text/html");
}

// A JSON API call declares itself: it accepts application/json. A browser
// navigation (sec-fetch-mode: navigate) and a plain fetch (Accept: */* or no
// accept at all) are visitors for sign-in's purposes and must reach Google.
function isJsonApiCall(request) {
  const accept = request.headers.get("accept") ?? "";
  if ((request.headers.get("sec-fetch-mode") ?? "") === "navigate") return false;
  return accept.includes("application/json");
}

function htmlPage(title, body, status = 200) {
  const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>body{margin:0;background:#F1F4EC;color:#0E1A3C;font-family:system-ui,-apple-system,sans-serif}main{max-width:36rem;margin:14vh auto;padding:0 24px}h1{font-size:1.5rem;line-height:1.25}p{line-height:1.6;font-size:17px}a{color:#2447E0}</style></head><body><main>${body}</main></body></html>`;
  return new Response(page, {
    status,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex, nofollow" },
  });
}

// --- rate limiting (per isolate; generous, cheap backstop) -------------------
const rateBuckets = new Map();
export function rateLimit(key, limit, windowMs) {
  const now = Date.now();
  const entry = rateBuckets.get(key);
  if (!entry || now > entry.reset) {
    rateBuckets.set(key, { count: 1, reset: now + windowMs });
    return true;
  }
  entry.count += 1;
  return entry.count <= limit;
}
export function ipKey(request) {
  return request.headers.get("cf-connecting-ip") ?? "unknown";
}

// --- cookies and sessions ----------------------------------------------------
function getCookie(request, name) {
  const header = request.headers.get("cookie") ?? "";
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return null;
}
function cookieFor(name, value, maxAge) {
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}
function newToken() {
  return crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
}

// Exported for backend/payments.mjs (checkout and portal need the session too).
export async function currentSession(request, env) {
  const token = getCookie(request, SESSION_COOKIE);
  if (!token || !env.DB) return null;
  const row = await env.DB.prepare("SELECT id, account_email, expires_at FROM sessions WHERE id = ?").bind(token).first();
  if (!row || row.expires_at < Date.now()) return null;
  return row;
}
async function tierFor(env, email) {
  if (!env.DB || !email) return "free";
  const row = await env.DB.prepare("SELECT tier, period_end FROM subscription_status WHERE account_email = ?").bind(email).first();
  if (!row?.tier || row.tier === "free") return "free";
  // A cancelled or refunded subscription keeps its tier only to the end of the
  // period that was paid; past that the visitor reads free.
  if (row.period_end && Number(row.period_end) < Date.now()) return "free";
  return row.tier;
}

// --- Google sign-in -----------------------------------------------------------
// Sign-in hands off to Google only when the site's launch state has sign-in on
// (wrangler.toml SIGN_IN_ENABLED = "1") AND the owner's client is saved. With
// either missing a browser gets the honest 501 page. Only an explicit JSON API
// call (fetch with Accept: application/json) is refused with 401 — it cannot
// finish a browser OAuth round trip. Anything else that is not clearly a JSON
// call (a browser navigation, a fetch with Accept: */*) is treated as a
// visitor and handed to the provider, because a real sign-in click can arrive
// with either shape.
function signInEnabled(env) {
  return env.SIGN_IN_ENABLED === "1" && !!env.GOOGLE_CLIENT_ID && !!env.GOOGLE_CLIENT_SECRET;
}

async function handleAuthStart(request, env) {
  const origin = new URL(request.url).origin;
  if (isJsonApiCall(request)) return json({ error: "unauthorized" }, 401);
  if (!signInEnabled(env)) {
    const body = "<h1>Sign-in is not set up yet</h1><p>Sign-in comes with the paid plans, which open at launch. The free converter needs no account — <a href=\"/\">start making flashcards</a>.</p>";
    return wantsHtml(request) ? htmlPage("Sign in — AI Flashcard Maker From Notes", body, 501) : json({ error: "google_auth_not_configured", detail: "The site owner has not saved the Google client yet." }, 501);
  }
  const state = newToken();
  // A visitor who reached sign-in from checkout (or the billing portal) comes
  // back to it after Google: only a same-origin path may follow sign-in.
  // The header's control sends the page as ?returnTo=…; the same value under
  // either name is honoured.
  const raw = new URL(request.url).searchParams;
  const rawReturn = raw.get("return") ?? raw.get("returnTo") ?? "";
  const returnTo = rawReturn.startsWith("/") && !rawReturn.startsWith("//") ? rawReturn.slice(0, 300) : "";
  const params = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: `${origin}/api/auth/google/callback`,
    response_type: "code",
    scope: "openid email profile",
    state,
    prompt: "select_account",
  });
  const headers = new Headers({
    location: `https://accounts.google.com/o/oauth2/v2/auth?${params}`,
    "cache-control": "no-store",
  });
  headers.append("set-cookie", cookieFor(STATE_COOKIE, state, 600));
  if (returnTo) headers.append("set-cookie", cookieFor(RETURN_COOKIE, returnTo, 600));
  return new Response(null, { status: 302, headers });
}

async function handleAuthCallback(request, env) {
  const url = new URL(request.url);
  const origin = url.origin;
  if (isJsonApiCall(request)) return json({ error: "unauthorized" }, 401);
  if (!signInEnabled(env)) {
    return htmlPage("Sign-in is not set up yet", "<h1>Sign-in is not set up yet</h1><p>Try again in a moment, or <a href=\"/\">start making flashcards</a>.</p>", 501);
  }
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const expected = getCookie(request, STATE_COOKIE);
  if (!code || !state || state !== expected) {
    const body = "<h1>That sign-in link expired</h1><p>Go back and choose Sign in again.</p>";
    return wantsHtml(request) ? htmlPage("Sign-in failed", body, 401) : json({ error: "invalid_state" }, 401);
  }
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      redirect_uri: `${origin}/api/auth/google/callback`,
      grant_type: "authorization_code",
    }),
  });
  if (!tokenRes.ok) {
    const body = "<h1>Google refused the sign-in</h1><p>Try again in a moment.</p>";
    return wantsHtml(request) ? htmlPage("Sign-in failed", body, 401) : json({ error: "invalid_code" }, 401);
  }
  const tokens = await tokenRes.json();
  let email = "";
  try {
    const payload = String(tokens.id_token ?? "").split(".")[1] ?? "";
    const decoded = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/")));
    email = typeof decoded.email === "string" ? decoded.email : "";
  } catch {
    email = "";
  }
  if (!email) return json({ error: "invalid_id_token" }, 401);
  const token = newToken();
  const expiresAt = Date.now() + SESSION_DAYS * 86_400_000;
  if (env.DB) {
    await env.DB.prepare("INSERT INTO sessions (id, account_email, expires_at) VALUES (?, ?, ?)").bind(token, email, expiresAt).run();
  }
  const storedReturn = getCookie(request, RETURN_COOKIE) ?? "";
  const destination = storedReturn.startsWith("/") && !storedReturn.startsWith("//") ? `${origin}${storedReturn}` : `${origin}/`;
  const headers = new Headers({ location: destination, "cache-control": "no-store" });
  headers.append("set-cookie", cookieFor(SESSION_COOKIE, token, SESSION_DAYS * 86_400));
  headers.append("set-cookie", cookieFor(STATE_COOKIE, "", 0));
  headers.append("set-cookie", cookieFor(RETURN_COOKIE, "", 0));
  return new Response(null, { status: 302, headers });
}

// GET /api/auth/config (backend contract): the sign-in provider this Worker
// is wired to and whether its client id is present. probe_safe: scripts get
// JSON; a browser that opens the address directly is redirected to the home
// page instead of being handed raw JSON.
async function handleAuthConfig(request, env) {
  if (!rateLimit(`authconfig:${ipKey(request)}`, 120, 60_000)) return json({ error: "rate_limited" }, 429);
  const config = { provider: "google", client_id_present: Boolean(env.GOOGLE_CLIENT_ID) };
  const mode = request.headers.get("sec-fetch-mode") ?? "";
  const accept = request.headers.get("accept") ?? "";
  if (mode === "navigate" || (!mode && accept.includes("text/html"))) {
    return Response.redirect(new URL("/", request.url).toString(), 307);
  }
  return json(config);
}

async function handleAuthMe(request, env) {
  if (!rateLimit(`me:${ipKey(request)}`, 60, 60_000)) return json({ error: "rate_limited" }, 429);
  const session = await currentSession(request, env);
  // The contract's anonymous answer is 401 not_signed_in (backend-manifest.json):
  // browsers only call /api/auth/me while a session cookie exists, so a tokenless
  // call is an unauthorized request, not a normal signed-out state.
  if (!session) return json({ signed_in: false, error: "not_signed_in" }, 401);
  const tier = await tierFor(env, session.account_email);
  const limits = limitsFor(tier, await grantedContract(env, session.account_email));
  return json({
    signed_in: true,
    email: session.account_email,
    account: { email: session.account_email, tier },
    tier,
    limits,
    generations_remaining: limits.cloud_generations_per_month,
  });
}

async function handleLogout(request, env) {
  const token = getCookie(request, SESSION_COOKIE);
  if (token && env.DB) await env.DB.prepare("DELETE FROM sessions WHERE id = ?").bind(token).run();
  const headers = new Headers({ "cache-control": "no-store" });
  headers.append("set-cookie", cookieFor(SESSION_COOKIE, "", 0));
  if (wantsHtml(request)) {
    headers.set("location", new URL(request.url).origin + "/");
    return new Response(null, { status: 302, headers });
  }
  return new Response(JSON.stringify({ signed_in: false }), { status: 200, headers: { ...Object.fromEntries(headers), "content-type": "application/json; charset=utf-8" } });
}

// --- plan entitlements ---------------------------------------------------------
async function handlePayPlan(request, env) {
  const url = new URL(request.url);
  const sid = (url.searchParams.get("session_id") ?? "").trim();
  // A question about one known purchase (QA reads the owner's test purchase by
  // its provider reference): the answer comes from the verified record, not
  // from any browser claim.
  if (sid) {
    const row = env.DB
      ? await env.DB.prepare("SELECT tier, period, status, period_end FROM provider_purchases WHERE provider_ref = ?")
          .bind(sid)
          .first()
          .catch(() => null)
      : null;
    if (!row) return json({ ok: true, status: "unknown", plan: "free", paid: false });
    const paid = row.status === "active" && (!row.period_end || Number(row.period_end) > Date.now());
    return json({ ok: true, status: String(row.status), plan: paid ? String(row.tier) : "free", paid });
  }
  const session = await currentSession(request, env);
  const email = session?.account_email ?? "";
  const tier = email ? await tierFor(env, email) : "free";
  const limits = limitsFor(tier, await grantedContract(env, email));
  const plans = {
    free: { tier: "free", price_usd: 0, period: "free", limits: limitsFor("free") },
    pro: { tier: "pro", price_usd: 4.99, period: "monthly", limits: limitsFor("pro") },
    "pro-annual": { tier: "pro-annual", price_usd: 47.99, period: "annual", limits: limitsFor("pro-annual") },
    studio: { tier: "studio", price_usd: 7.99, period: "monthly", limits: limitsFor("studio") },
    "studio-annual": { tier: "studio-annual", price_usd: 79.99, period: "annual", limits: limitsFor("studio-annual") },
  };
  let used = { generations: 0 };
  if (email && env.DB) {
    const rows = await env.DB.prepare("SELECT route, used FROM usage_counts WHERE account_email = ? AND period = ?")
      .bind(email, currentPeriod())
      .all()
      .catch(() => ({ results: [] }));
    for (const r of rows.results ?? []) {
      if (r.route === "generate") used.generations += Number(r.used ?? 0);
    }
  }
  const remaining = Math.max(0, limits.cloud_generations_per_month - used.generations);
  return json({
    paid: tier !== "free",
    plan: tier,
    tier,
    limits,
    used,
    remaining_cloud_generations: remaining,
    generations: { allowance: limits.cloud_generations_per_month, used: used.generations, remaining },
    documents: { per_month: limits.documents_per_month, max_file_mb: limits.max_file_mb },
    plans,
  });
}

// --- paid cloud generation (metered on D1) --------------------------------------
function currentPeriod() {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
}

async function metered(request, env, route, fn) {
  const session = await currentSession(request, env);
  const tier = session ? await tierFor(env, session.account_email) : "free";
  if (!session) {
    return json({
      error: "sign_in_required",
      detail: "Sign in with Google to use the stronger cloud model. The free tools on this site already work without an account.",
    }, 401);
  }
  if (tier === "free") {
    return json({
      error: "plan_required",
      detail: "Cloud card writing is part of the paid plans: Pro ($4.99 a month) or Studio ($7.99 a month). The free tools on this site already work without an account.",
    }, 402);
  }
  // The contract's rate limit: 10 cloud generations a minute per account.
  if (!rateLimit(`generate-acct:${session.account_email}`, 10, 60_000)) {
    return json({ error: "rate_limited", detail: "Too many cloud passes in a minute. Try again in a moment." }, 429);
  }
  const limits = limitsFor(tier);
  const allowance = limits.cloud_generations_per_month;
  const period = currentPeriod();
  const key = request.headers.get("idempotency-key");
  const meterId = key ? `${session.account_email}:${route}:${period}:${key}` : `${session.account_email}:${route}:${period}`;
  if (env.DB) {
    const row = await env.DB.prepare("SELECT used FROM usage_counts WHERE id = ?").bind(meterId).first();
    if (row && row.used >= allowance) return json({ error: "quota_exhausted", detail: "This month's cloud generations are used up. The allowance resets with the new billing month." }, 402);
    if (key && row) {
      return json({ ok: true, replay: true, used: row.used, remaining: Math.max(0, allowance - row.used) });
    }
  }
  const modelKey = env.GEMINI_API_KEY ?? env.LLM_API_KEY;
  if (!modelKey) {
    return json({ error: "gemini_not_connected", detail: "The site owner has not connected the model key yet." }, 503);
  }
  // trial_task measurement (backend/trial-task.mjs): the allowance here is the
  // entitlement actually reserved for this job (contract-aware, packs
  // included); the quota gate above keeps its own behavior untouched, and no
  // browser route can ever settle this event.
  const entitlementAllowance = limitsFor(tier, await grantedContract(env, session.account_email)).cloud_generations_per_month;
  const usedBefore = env.DB ? await usedGenerations(env, session.account_email).catch(() => 0) : 0;
  const settleTrial = async (outcome, usedAfter) => {
    await settleTrialTask(env, {
      stableJobId: await trialTaskStableJobId(session.account_email, period, key),
      access: tier === "free" ? "free" : "paid",
      outcome,
      allowance: entitlementAllowance,
      hit: entitlementAllowance > 0 && usedBefore < entitlementAllowance && usedAfter >= entitlementAllowance ? 1 : 0,
    });
  };
  let result;
  try {
    result = await fn({ env, email: session.account_email, tier, modelKey });
  } catch (err) {
    await settleTrial("error", usedBefore);
    throw err;
  }
  await settleTrial(result.ok ? "ok" : "error", result.ok ? usedBefore + 1 : usedBefore);
  if (result.ok && env.DB) {
    await env.DB.prepare(
      "INSERT INTO usage_counts (id, account_email, visitor_id, route, period, used) VALUES (?, ?, NULL, ?, ?, 1) ON CONFLICT(id) DO UPDATE SET used = used + 1"
    ).bind(meterId, session.account_email, route, period).run();
  }
  return result.response;
}

function parseCards(text) {
  if (!text) return [];
  const start = text.indexOf("[");
  const end = text.lastIndexOf("]");
  if (start === -1 || end <= start) return [];
  try {
    const raw = JSON.parse(text.slice(start, end + 1));
    if (!Array.isArray(raw)) return [];
    const types = new Set(["question", "definition", "cloze", "fill-in-blank"]);
    const cards = [];
    for (const item of raw) {
      const question = (typeof item?.question === "string" ? item.question : typeof item?.front === "string" ? item.front : "").trim();
      const answer = (typeof item?.answer === "string" ? item.answer : typeof item?.back === "string" ? item.back : "").trim();
      if (!question || !answer) continue;
      const typeRaw = types.has(item?.type) ? item.type : types.has(item?.kind) ? item.kind : "question";
      const type = typeRaw === "fill-in-blank" ? "cloze" : typeRaw;
      const anchor = (typeof item?.anchor === "string" ? item.anchor : typeof item?.source_line === "string" ? item.source_line : "")
        .trim()
        .slice(0, 300);
      cards.push({ type, question, answer, anchor });
    }
    return cards.slice(0, 40);
  } catch {
    return [];
  }
}

async function usedGenerations(env, email) {
  const row = await env.DB.prepare(
    "SELECT SUM(used) AS n FROM usage_counts WHERE account_email = ? AND period = ? AND route = 'generate'",
  )
    .bind(email, currentPeriod())
    .first()
    .catch(() => null);
  return Number(row?.n ?? 0);
}

async function handleGenerate(request, env) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  if (!rateLimit(`generate:${ipKey(request)}`, 30, 60_000)) return json({ error: "rate_limited" }, 429);
  return metered(request, env, "generate", async ({ env: e, email, tier, modelKey }) => {
    let body;
    try {
      body = await request.json();
    } catch {
      return { ok: false, response: json({ error: "invalid_json" }, 400) };
    }
    const notes = typeof body?.notes === "string" ? body.notes.slice(0, 20_000) : "";
    if (!notes.trim()) return { ok: false, response: json({ error: "notes_required" }, 400) };
    const mode = body?.mode === "definitions" || body?.mode === "fill-in-blank" || body?.mode === "cloze" ? body.mode : "mixed";
    const maxCards = Math.min(Math.max(Number(body?.max_cards) || 20, 1), 40);
    // The privacy policy's "Your Files" section: the switch beside the
    // upload control is on by default — with it on, the input is kept at
    // most 7 days for quality testing and then deleted automatically; with
    // it off, nothing beyond this job is kept. Either way the site's own
    // record of the job is an anonymous summary (length, kind, success),
    // never the notes' content or a file's name.
    const retain = body?.retain !== false;
    // The browser lane's own draft cards, when the tool sends them: the cloud
    // pass rewrites and sharpens each one against the notes (the request
    // schema's cards: [{question, answer, type, anchor}]).
    const draftCards = Array.isArray(body?.cards) ? body.cards.slice(0, 40) : [];
    const prompt =
      `Turn the student notes below into flashcards. Answer ONLY with a valid JSON array — no markdown fences, no commentary. ` +
      `Each item is {"type","question","answer","anchor"}: type is "question", "definition" or "cloze"; question is the question or term; ` +
      `answer is the answer or definition; anchor quotes the exact sentence from the notes the card came from. ` +
      `At most ${maxCards} cards${mode === "mixed" ? ", mixing question, definition and cloze forms" : mode === "definitions" ? ", all definition cards" : ", all cloze cards"}.` +
      (draftCards.length
        ? ` The notes come with draft cards the browser made; check each against the notes and return the corrected, sharper set in the same shape (fix wording and answers, merge near-duplicates, drop cards the notes do not support, keep at most ${maxCards}).\nDraft cards:\n${JSON.stringify(draftCards.map(({ type, question, answer, anchor }) => ({ type, question, answer, anchor })))}`
        : "") +
      `\nNotes:\n${notes}`;
    const model = typeof e.LLM_MODEL === "string" && e.LLM_MODEL.trim() ? e.LLM_MODEL.trim() : "gemini-flash-latest";
    // LLM_BASE_URL is a local-test override only (never set as a Worker var):
    // the isolated preview points it at a mock so tests make no live calls.
    const modelBase = typeof e.LLM_BASE_URL === "string" && e.LLM_BASE_URL.trim()
      ? e.LLM_BASE_URL.trim().replace(/\/+$/, "")
      : "https://generativelanguage.googleapis.com/v1beta";
    const res = await fetch(`${modelBase}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(modelKey)}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
    });
    if (!res.ok) return { ok: false, response: json({ error: "llm_error" }, 502) };
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    const cards = parseCards(text);
    if (!cards.length) {
      return { ok: false, response: json({ error: "llm_error", detail: "The model returned no usable cards." }, 502) };
    }
    const generationId = "gen_" + crypto.randomUUID().replace(/-/g, "").slice(0, 16);
    if (retain && e.DB) {
      try {
        await e.DB.prepare(
          "INSERT INTO generations (id, account_email, input_text, mode, created_at, purge_after) VALUES (?, ?, ?, ?, ?, ?)",
        )
          .bind(generationId, email, notes, mode, new Date().toISOString(), Date.now() + 7 * 24 * 60 * 60 * 1000)
          .run();
      } catch (err) {
        console.error("generation_input_store_failed", err instanceof Error ? err.message : String(err));
      }
    }
    if (e.DB) {
      try {
        await e.DB.prepare("INSERT INTO shipsite_events (id, name, path, props, occurred_at) VALUES (?, ?, ?, ?, ?)")
          .bind(
            "evt_" + crypto.randomUUID().replace(/-/g, "").slice(0, 16),
            "cloud_generation",
            "/api/generate/cloud",
            JSON.stringify({ chars: notes.length, mode, cards: cards.length, ok: true, retained: Boolean(retain) }),
            new Date().toISOString(),
          )
          .run();
      } catch {
        /* the quality summary must never break the job */
      }
    }
    const used = (await usedGenerations(e, email)) + 1;
    const remaining = Math.max(0, limitsFor(tier, await grantedContract(e, email)).cloud_generations_per_month - used);
    return { ok: true, response: json({ generation_id: generationId, cards, remaining }) };
  });
}

// --- contact form ---------------------------------------------------------------
async function handleContact(request, env) {
  if (request.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  if (!rateLimit(`contact:${ipKey(request)}`, 5, 3_600_000)) {
    return json({ ok: false, error: "rate_limited", detail: "Too many messages from this address in one hour." }, 429);
  }
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "invalid_json" }, 400);
  }
  const message = typeof body?.message === "string" ? body.message.trim() : "";
  const email = typeof body?.email === "string" ? body.email.trim() : "";
  if (!message) return json({ ok: false, error: "message_required" }, 400);
  if (message.length > 5000 || email.length > 200) return json({ ok: false, error: "too_long" }, 400);
  if (!env.DB) {
    return json(
      { ok: false, error: "storage_unavailable", detail: "The contact form has no database binding (DB) in this environment." },
      503,
    );
  }
  // Contract shape (owner-accounts.md): id "msg_" + 16 hex, path, payload JSON
  // with name/email/message, created_at ISO — the shape the owner's Studio
  // inbox reads.
  const id = "msg_" + crypto.randomUUID().replaceAll("-", "").slice(0, 16);
  const path = typeof body?.path === "string" && body.path.startsWith("/") ? body.path.slice(0, 200) : (() => { try { return new URL(request.headers.get("referer") || "").pathname || "/contact/"; } catch { return "/contact/"; } })();
  const payload = JSON.stringify({ ...(typeof body?.name === "string" ? { name: body.name.trim().slice(0, 200) } : {}), email, message });
  try {
    const result = await env.DB.prepare(
      "INSERT INTO shipsite_contact_messages (id, path, payload, created_at) VALUES (?, ?, ?, ?)",
    )
      .bind(id, path, payload, new Date().toISOString())
      .run();
    if (Number(result?.meta?.changes ?? 0) < 1) {
      return json({ ok: false, error: "contact_store_failed", detail: "The INSERT reported no written row." }, 503);
    }
    // Answer ok:true only once the row reads back from the store.
    const stored = await env.DB.prepare("SELECT id FROM shipsite_contact_messages WHERE id = ?").bind(id).first();
    if (!stored) {
      return json(
        { ok: false, error: "contact_store_failed", detail: "The message was not readable after the INSERT." },
        503,
      );
    }
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    const missing = /no such table/i.test(detail);
    console.error("contact_store_failed", missing ? "missing_table" : "", detail);
    return json({ ok: false, error: missing ? "storage_unavailable" : "contact_store_failed", detail }, 503);
  }
  // The retention stated on the page is enforced on every write: anything
  // already past 12 months goes now, on top of the nightly cron. A purge
  // hiccup must never fail a message that is already safely stored.
  try {
    await purgeExpiredContactMessages(env);
  } catch (err) {
    console.error("contact_retention_purge_failed", err instanceof Error ? err.message : String(err));
  }
  return json({ ok: true, status: "received" });
}

/**
 * Same-origin read for checks/verify-live.mjs: how many stored messages carry the
 * caller's own fresh test marker. It answers with a count and nothing else — no
 * message text, address or id — so a submission can be proved stored without
 * exposing anyone's message.
 */
async function handleContactVerify(request, env) {
  const marker = (new URL(request.url).searchParams.get("marker") || "").trim();
  if (!/^[A-Za-z0-9._:-]{6,80}$/.test(marker)) return json({ ok: false, error: "marker_required" }, 400);
  if (!env.DB) return json({ ok: false, error: "storage_unavailable" }, 503);
  try {
    const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM shipsite_contact_messages WHERE payload LIKE ?")
      .bind(`%${marker}%`)
      .first();
    return json({ ok: true, marker, count: Number(row?.n ?? 0) });
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    console.error("contact_verify_failed", detail);
    return json(
      { ok: false, error: /no such table/i.test(detail) ? "storage_unavailable" : "contact_verify_failed", detail },
      503,
    );
  }
}

// --- visitor events (measurement) ------------------------------------------------
const EVENT_NAME = /^[a-z][a-z0-9_]{1,39}$/;

async function handleEvent(request, env) {
  if (request.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  if (!rateLimit(`events:${ipKey(request)}`, 600, 60_000)) {
    return json({ ok: false, error: "rate_limited" }, 429);
  }
  let body;
  try {
    body = JSON.parse(await request.text());
  } catch {
    return json({ ok: false, error: "invalid_json" }, 400);
  }
  const name = typeof body?.name === "string" ? body.name : "";
  if (!EVENT_NAME.test(name)) return json({ ok: false, error: "invalid_name" }, 400);
  // trial_task rows are server-only production measurement (backend/trial-task.mjs):
  // no browser may write, forge or replay one.
  if (name === "trial_task") return json({ ok: false, error: "reserved_name" }, 403);
  const path = typeof body?.path === "string" && body.path ? body.path.slice(0, 300) : "/";
  const props =
    body?.props && typeof body.props === "object" && !Array.isArray(body.props)
      ? JSON.stringify(body.props).slice(0, 4000)
      : "{}";
  if (!env.DB) return json({ ok: false, error: "storage_unavailable" }, 503);
  const id = "evt_" + crypto.randomUUID().replace(/-/g, "").slice(0, 16);
  try {
    await env.DB.prepare("INSERT INTO shipsite_events (id, name, path, props, occurred_at) VALUES (?, ?, ?, ?, ?)")
      .bind(id, name, path, props, new Date().toISOString())
      .run();
  } catch (err) {
    // Analytics must never break the page the event came from. An environment
    // whose migrations have not been applied yet simply drops the event.
    const message = err instanceof Error ? err.message : String(err);
    if (/no such table/i.test(message)) return json({ ok: true, stored: false }, 202);
    return json({ ok: false, error: "storage_unavailable" }, 503);
  }
  return json({ ok: true });
}

// The retention the contact page states: messages are kept for up to 12
// months, then deleted. Runs on every stored message (so the promise holds
// even if the cron is missed) and nightly from worker.mjs's scheduled().
const CONTACT_RETENTION_MS = 365 * 24 * 60 * 60 * 1000;
export async function purgeExpiredContactMessages(env) {
  const cutoff = new Date(Date.now() - CONTACT_RETENTION_MS).toISOString();
  const result = await env.DB.prepare("DELETE FROM shipsite_contact_messages WHERE created_at < ?")
    .bind(cutoff)
    .run();
  return Number(result?.meta?.changes ?? 0);
}

// The privacy policy's "Your Files" retention: a cloud pass's stored input is
// deleted automatically after at most 7 days. Runs nightly from worker.mjs's
// scheduled(); each purge that deletes something is recorded as an anonymous
// event, so the "deleted automatically with the deletion checked" promise is
// verifiable.
export async function purgeExpiredGenerations(env) {
  const result = await env.DB.prepare("DELETE FROM generations WHERE purge_after < ?")
    .bind(Date.now())
    .run();
  const deleted = Number(result?.meta?.changes ?? 0);
  if (deleted > 0 && env.DB) {
    try {
      await env.DB.prepare("INSERT INTO shipsite_events (id, name, path, props, occurred_at) VALUES (?, ?, ?, ?, ?)")
        .bind(
          "evt_" + crypto.randomUUID().replace(/-/g, "").slice(0, 16),
          "generations_purged",
          "/api/generate",
          JSON.stringify({ deleted }),
          new Date().toISOString(),
        )
        .run();
    } catch {
      /* never break the purge */
    }
  }
  return deleted;
}

// The pricing contract's data store list keeps usage counters for 13 months,
// then deletes them. Runs nightly from worker.mjs's scheduled(); each row is
// one (period, visitor/account) counter, and `period` is written as "YYYY-MM".
export async function purgeExpiredUsageCounts(env) {
  if (!env.DB) return 0;
  const cutoff = new Date();
  cutoff.setUTCMonth(cutoff.getUTCMonth() - 13);
  const periodCutoff = cutoff.toISOString().slice(0, 7);
  const result = await env.DB.prepare("DELETE FROM usage_counts WHERE period < ?")
    .bind(periodCutoff)
    .run();
  return Number(result?.meta?.changes ?? 0);
}

export async function handleApi(request, env) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || url.pathname;
  const method = request.method;
  try {
    if (path === "/api/health" && method === "GET") return json({ ok: true });
    if (path === "/api/_site/contact" && method === "GET") return await handleContactVerify(request, env);
    if (path === "/api/_site/contact" && method === "POST") return await handleContact(request, env);
    if (path === "/api/_site/events" && method === "POST") return await handleEvent(request, env);
    if (path === "/api/auth/google/start" && method === "GET") return await handleAuthStart(request, env);
    if (path === "/api/auth/google/callback" && method === "GET") return await handleAuthCallback(request, env);
    if (path === "/api/auth/config" && method === "GET") return await handleAuthConfig(request, env);
    if (path === "/api/auth/me" && method === "GET") return await handleAuthMe(request, env);
    if (path === "/api/auth/logout" && method === "POST") return await handleLogout(request, env);
    if (path === "/api/pay/plan" && method === "GET") return await handlePayPlan(request, env);
    if (path === "/api/pay/status" && method === "GET") return handlePayStatus(env);
    if (path === "/api/pay/checkout" && method === "GET") return await handlePayCheckout(request, env);
    if (path === "/api/pay/return" && method === "GET") return await handlePayReturn(request, env);
    if (path === "/api/pay/portal" && method === "GET") return await handlePayPortal(request, env);
    if (path === "/api/pay/webhook" && method === "POST") return await handlePayWebhook(request, env);
    if ((path === "/api/generate" || path === "/api/generate/cloud") && method === "POST") return await handleGenerate(request, env);
    return json({ error: "not_found" }, 404);
  } catch (err) {
    return json({ error: "internal_error", detail: String(err?.message ?? err) }, 500);
  }
}

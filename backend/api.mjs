// AI Flashcard Maker From Notes — the site's own backend routes.
//
// Every route answers JSON for scripts and a human-readable page when a
// browser opens it directly (no raw JSON or stack traces for visitors).
// Data lives in D1 (binding DB): sessions, usage_counts,
// shipsite_contact_messages, subscription_status (see migrations/0001_init.sql).

const SESSION_COOKIE = "shipsite_session";
const STATE_COOKIE = "shipsite_oauth_state";
const SESSION_DAYS = 30;

// The tiers the pricing contract sells. Free works today; paid plans open at
// launch (publicSalesAllowed is false until the owner connects payments).
const TIER_LIMITS = {
  free: { generations: 0, file_mb: 20 },
  pro: { generations: 100, file_mb: 100 },
  "pro-annual": { generations: 100, file_mb: 100 },
  studio: { generations: 500, file_mb: 500 },
  "studio-annual": { generations: 450, file_mb: 500 },
};
const PRICES = {
  pro: { month: 8 },
  "pro-annual": { year: 79 },
  studio: { month: 18 },
  "studio-annual": { year: 179 },
};
const PAID_TIERS = ["pro", "pro-annual", "studio", "studio-annual"];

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

function htmlPage(title, body, status = 200) {
  const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>body{margin:0;background:#F1F4EC;color:#0E1A3C;font-family:system-ui,-apple-system,sans-serif}main{max-width:36rem;margin:14vh auto;padding:0 24px}h1{font-size:1.5rem;line-height:1.25}p{line-height:1.6;font-size:17px}a{color:#2447E0}</style></head><body><main>${body}</main></body></html>`;
  return new Response(page, {
    status,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex, nofollow" },
  });
}

// --- rate limiting (per isolate; generous, cheap backstop) -------------------
const rateBuckets = new Map();
function rateLimit(key, limit, windowMs) {
  const now = Date.now();
  const entry = rateBuckets.get(key);
  if (!entry || now > entry.reset) {
    rateBuckets.set(key, { count: 1, reset: now + windowMs });
    return true;
  }
  entry.count += 1;
  return entry.count <= limit;
}
function ipKey(request) {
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

async function currentSession(request, env) {
  const token = getCookie(request, SESSION_COOKIE);
  if (!token || !env.DB) return null;
  const row = await env.DB.prepare("SELECT id, account_email, expires_at FROM sessions WHERE id = ?").bind(token).first();
  if (!row || row.expires_at < Date.now()) return null;
  return row;
}
async function tierFor(env, email) {
  if (!env.DB || !email) return "free";
  const row = await env.DB.prepare("SELECT tier, period_end FROM subscription_status WHERE account_email = ?").bind(email).first();
  if (!row) return "free";
  // A past period_end means the subscription lapsed (cancel at period end or
  // a webhook that never renewed): the visitor is back on the free tier.
  if (row.period_end && Date.now() > Number(row.period_end)) return "free";
  return row.tier ?? "free";
}

// --- Google sign-in -----------------------------------------------------------
async function handleAuthStart(request, env) {
  const origin = new URL(request.url).origin;
  // One rule for a signed-out caller: a browser opening the Sign in link is
  // handed to Google (302 when configured, the honest 501 page until the
  // owner's client is saved); a script's call (fetch, Accept application/json)
  // gets 401 with a JSON error — never a redirect it would silently follow.
  if (!wantsHtml(request)) {
    return json({ error: "unauthorized", detail: "Sign-in starts in the browser: use the page's Sign in link." }, 401);
  }
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
    const body = "<h1>Sign-in is not set up yet</h1><p>Sign-in comes with the paid plans, which open at launch. The free converter needs no account — <a href=\"/\">start making flashcards</a>.</p>";
    return wantsHtml(request) ? htmlPage("Sign in — AI Flashcard Maker From Notes", body, 501) : json({ error: "google_auth_not_configured", detail: "The site owner has not saved the Google client yet." }, 501);
  }
  const state = newToken();
  const params = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: `${origin}/api/auth/google/callback`,
    response_type: "code",
    scope: "openid email profile",
    state,
    prompt: "select_account",
  });
  return new Response(null, {
    status: 302,
    headers: {
      location: `https://accounts.google.com/o/oauth2/v2/auth?${params}`,
      "set-cookie": cookieFor(STATE_COOKIE, state, 600),
      "cache-control": "no-store",
    },
  });
}

async function handleAuthCallback(request, env) {
  const url = new URL(request.url);
  const origin = url.origin;
  const notConfigured = () => json({ error: "google_auth_not_configured" }, 501);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const expected = getCookie(request, STATE_COOKIE);
  if (!code || !state || state !== expected) {
    // A script's tokenless call gets 401 with a JSON error; a browser opening
    // the callback link gets the honest 501 until the owner's client is saved,
    // then the 401 expired-link page.
    if (!wantsHtml(request)) return json({ error: "unauthorized", detail: "Sign-in completes in the browser: use the page's Sign in link." }, 401);
    if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return notConfigured();
    const body = "<h1>That sign-in link expired</h1><p>Go back and choose Sign in again.</p>";
    return htmlPage("Sign-in failed", body, 401);
  }
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return notConfigured();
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
  const headers = new Headers({ location: `${origin}/`, "cache-control": "no-store" });
  headers.append("set-cookie", cookieFor(SESSION_COOKIE, token, SESSION_DAYS * 86_400));
  headers.append("set-cookie", cookieFor(STATE_COOKIE, "", 0));
  return new Response(null, { status: 302, headers });
}

async function handleAuthMe(request, env) {
  if (!rateLimit(`me:${ipKey(request)}`, 60, 60_000)) return json({ error: "rate_limited" }, 429);
  const session = await currentSession(request, env);
  if (!session) return json({ signed_in: false, email: null, tier: "free" });
  const tier = await tierFor(env, session.account_email);
  const limits = TIER_LIMITS[tier] ?? TIER_LIMITS.free;
  return json({ signed_in: true, email: session.account_email, tier, plan: tier, generations_remaining: limits.generations });
}

// GET /api/auth/config — probe-safe: whether Google sign-in is set up.
// sign_in_ready is the readiness key owner-accounts.md requires; auth_methods
// names the sign-in method this site's auth-required routes use.
function handleAuthConfig(env) {
  const configured = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
  return json({ sign_in_ready: configured, google_enabled: configured, configured, auth_methods: configured ? ["google"] : [] });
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
// GET /api/pay/plan — read-only (probe_safe, no writes): the visitor's own
// tier, this period's cloud-generation allowance and usage, and the file
// size limit, all from the same numbers the Worker enforces.
async function usedFor(env, email, route, period) {
  if (!env.DB || !email) return 0;
  const row = await env.DB
    .prepare("SELECT COUNT(*) AS n FROM usage_counts WHERE account_email = ? AND route = ? AND period = ?")
    .bind(email, route, period)
    .first();
  return Number(row?.n ?? 0);
}

// GET /api/pay/status — what the payment setup actually is: whether the
// provider keys are bound, which mode the checkout would charge in, the
// project id this site's products carry and the tiers it sells.
function handlePayStatus(request, env) {
  const secretKey = env.PAYMENT_SECRET_KEY ?? env.PAYMENT_KEY ?? "";
  const keysBound = Boolean(env.PAYMENT_PROVIDER && secretKey);
  const mode = /^sk_live_|^rk_live_/.test(secretKey) ? "live" : "test";
  return json({
    keysBound,
    mode: keysBound ? mode : "unbound",
    project: env.SHIPSITE_PROJECT_ID ?? "",
    products: PAID_TIERS,
  });
}

async function handlePayPlan(request, env) {
  const session = await currentSession(request, env);
  const plan = session ? await tierFor(env, session.account_email) : "free";
  const limits = TIER_LIMITS[plan] ?? TIER_LIMITS.free;
  const used = session ? await usedFor(env, session.account_email, "cloud_generate", currentPeriod()) : 0;
  const plans = {};
  for (const [tier, tierLimits] of Object.entries(TIER_LIMITS)) {
    plans[tier] = { limits: tierLimits, prices: PRICES[tier] ?? { month: 0, year: 0 } };
  }
  return json({
    paid: plan !== "free",
    plan,
    tier: plan,
    limits,
    used,
    generations: limits.generations,
    transcription_minutes: limits.transcription_minutes ?? 0,
    plans,
  });
}

// --- paid cloud generation (metered on D1) --------------------------------------
function currentPeriod() {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
}

async function meter(request, env, allowance) {
  const session = await currentSession(request, env);
  // Anonymous and free-tier callers both hit the paid-lane wall (be_t1): the
  // free on-device lane on the page is unaffected and needs no account.
  if (!session) return { blocked: json({ error: "allowance_exhausted", detail: "upgrade to Pro for cloud generations" }, 402) };
  const tier = await tierFor(env, session.account_email);
  if (tier === "free") return { blocked: json({ error: "plan_required", detail: "upgrade to Pro for cloud generations" }, 403) };
  const period = currentPeriod();
  const meterId = `${session.account_email}:cloud_generate:${period}`;
  if (env.DB) {
    const row = await env.DB.prepare("SELECT used FROM usage_counts WHERE id = ?").bind(meterId).first();
    const used = Number(row?.used ?? 0);
    if (used >= allowance) {
      return { blocked: json({ error: "allowance_exhausted", detail: "This period's cloud generations are used up. Upgrade to Pro for more." }, 402), session, tier, used, period, meterId };
    }
    return { blocked: null, session, tier, used, period, meterId };
  }
  return { blocked: null, session, tier, used: 0, period, meterId };
}

async function handleCloudGenerate(request, env) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  if (!rateLimit(`generate:${ipKey(request)}`, 20, 60_000)) return json({ error: "rate_limited" }, 429);
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "invalid_json" }, 400);
  }
  const text = typeof body?.text === "string" ? body.text.slice(0, 120_000) : "";
  if (!text.trim()) return json({ error: "text_required" }, 400);
  const cardCount = Math.min(Math.max(Number(body?.card_count ?? 20) || 20, 1), 80);
  const lang = typeof body?.lang === "string" ? body.lang.slice(0, 10) : "en";
  const session = await currentSession(request, env);
  const tier = session ? await tierFor(env, session.account_email) : "free";
  const allowance = (TIER_LIMITS[tier] ?? TIER_LIMITS.free).generations;
  const m = await meter(request, env, allowance);
  if (m.blocked) return m.blocked;
  // The owner's key gates the lane: without it a paid session gets the honest
  // not-connected answer and the free on-device lane is unaffected (be_t2).
  if (!env.LLM_API_KEY) {
    return json({ error: "google_api_not_connected", detail: "cloud lane not connected yet; the free on-device lane is unaffected" }, 503);
  }
  const prompt = `Turn the study notes below into ${cardCount} flashcards in language code "${lang}". Answer ONLY with a JSON array of objects {"type":"qa"|"definition"|"cloze","front","back","source_anchor"}. Notes:\n${text}`;
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(env.LLM_API_KEY)}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
  });
  if (!res.ok) return json({ error: "llm_error", detail: "The model refused or failed; no allowance was used for this attempt is not guaranteed." }, 502);
  const data = await res.json();
  const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
  let cards = [];
  try {
    const parsed = JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/g, ""));
    if (Array.isArray(parsed)) {
      cards = parsed
        .filter((c) => c && typeof c.front === "string" && typeof c.back === "string")
        .map((c) => ({ type: typeof c.type === "string" ? c.type : "qa", front: c.front, back: c.back, ...(typeof c.source_anchor === "string" ? { source_anchor: c.source_anchor } : {}) }));
    }
  } catch {
    cards = [];
  }
  if (!cards.length) return json({ error: "llm_error", detail: "The model returned no usable cards." }, 502);
  const generationId = "gen_" + crypto.randomUUID().replaceAll("-", "").slice(0, 16);
  const remaining = Math.max(0, allowance - m.used - 1);
  if (env.DB) {
    // Meter +1 (be_t3) and write the metadata row only — never the note text
    // or the cards (be_t6, 7-day retention).
    try {
      await env.DB.batch([
        env.DB.prepare(
          "INSERT INTO usage_counts (id, account_email, visitor_id, route, period, used) VALUES (?, ?, NULL, 'cloud_generate', ?, 1) ON CONFLICT(id) DO UPDATE SET used = used + 1",
        ).bind(m.meterId, m.session.account_email, m.period),
        env.DB.prepare(
          "INSERT INTO cloud_generations (generation_id, account_email, created_at, input_chars, card_count) VALUES (?, ?, ?, ?, ?)",
        ).bind(generationId, m.session.account_email, new Date().toISOString(), text.length, cards.length),
        env.DB.prepare("DELETE FROM cloud_generations WHERE created_at < ?").bind(new Date(Date.now() - 7 * 86_400_000).toISOString()),
      ]);
    } catch (err) {
      console.error("cloud_meter_failed", err instanceof Error ? err.message : String(err));
    }
  }
  return json({ cards, remaining, generation_id: generationId });
}

// --- checkout + cancel ------------------------------------------------------------

// POST /api/pay/checkout — signed-in visitors only; a hosted checkout on the
// owner's payment platform. Before the owner connects payments it answers the
// honest 503 payments_not_connected.
async function handlePayCheckout(request, env) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  if (!rateLimit(`checkout:${ipKey(request)}`, 10, 60_000)) return json({ error: "rate_limited" }, 429);
  const session = await currentSession(request, env);
  if (!session) return json({ error: "sign_in_required" }, 401);
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "invalid_json" }, 400);
  }
  const plan = String(body?.plan ?? "").toLowerCase();
  if (!PAID_TIERS.includes(plan)) return json({ error: "unknown_plan" }, 400);
  const secretKey = env.PAYMENT_SECRET_KEY ?? env.PAYMENT_KEY;
  if (!env.PAYMENT_PROVIDER || !secretKey) {
    return json({ error: "payments_not_connected", detail: "The paid plans open at launch; checkout is not connected yet." }, 503);
  }
  const price = PRICES[plan];
  const annual = "year" in price;
  const origin = new URL(request.url).origin;
  const form = new URLSearchParams({
    mode: annual ? "subscription" : "subscription",
    "line_items[0][price_data][currency]": "usd",
    "line_items[0][price_data][product_data][name]": `AI Flashcard Maker From Notes — ${plan}`,
    "line_items[0][price_data][unit_amount]": String(price[annual ? "year" : "month"] * 100),
    "line_items[0][price_data][recurring][interval]": annual ? "year" : "month",
    "line_items[0][quantity]": "1",
    success_url: `${origin}/api/pay/return?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/pricing/`,
    customer_email: session.account_email,
    "metadata[shipsite_tier_id]": plan,
    "metadata[shipsite_project_id]": env.SHIPSITE_PROJECT_ID ?? "",
    "metadata[shipsite_period]": annual ? "annual" : "monthly",
  });
  const res = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: { authorization: `Bearer ${secretKey}`, "content-type": "application/x-www-form-urlencoded" },
    body: form,
  });
  if (!res.ok) return json({ error: "checkout_failed", detail: `The payment provider refused the session (${res.status}).` }, 502);
  const created = await res.json();
  return json({ checkout_url: created?.url ?? "", payments_enabled: true });
}

// POST /api/pay/cancel — cancel at period end: the tier keeps working until
// the recorded period_end, then tierFor() returns the visitor to free.
async function handlePayCancel(request, env) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  if (!rateLimit(`cancel:${ipKey(request)}`, 10, 60_000)) return json({ error: "rate_limited" }, 429);
  const session = await currentSession(request, env);
  if (!session) return json({ error: "sign_in_required" }, 401);
  if (!env.DB) return json({ error: "storage_unavailable" }, 503);
  const row = await env.DB.prepare("SELECT tier, period_end FROM subscription_status WHERE account_email = ?").bind(session.account_email).first();
  if (!row || !row.tier || row.tier === "free") return json({ error: "no_subscription" }, 400);
  const activeUntil = Number(row.period_end) || Date.now() + 30 * 86_400_000;
  await env.DB.prepare("UPDATE subscription_status SET cancel_at_period_end = 1 WHERE account_email = ?").bind(session.account_email).run();
  return json({ ok: true, active_until: new Date(activeUntil).toISOString().slice(0, 10) });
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
  return json({ ok: true });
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

// --- payments (not live yet) -----------------------------------------------------
function payBrowser(request, what) {
  if (wantsHtml(request)) {
    return new Response(null, { status: 307, headers: { location: new URL(request.url).origin + "/pricing/", "cache-control": "no-store" } });
  }
  return json({ error: "payments_not_ready", detail: `${what} opens when the paid plans go live.` }, 503);
}

/** The real checkout success path (strat-2026-12-05-1c3e04ff): once the
 * payment platform is connected and its webhook carries a verified
 * purchase-completed event, this records checkout_completed with the tier and
 * period into shipsite_events and grants the plan in subscription_status.
 * It is only ever called from handlePayWebhook after signature verification —
 * never from a click, a return redirect or any client path. */
async function recordCheckoutCompleted(env, plan, period, email, periodEnd = null) {
  if (!env.DB) return;
  try {
    await env.DB.prepare(
      "INSERT INTO shipsite_events (id, name, path, props, occurred_at) VALUES (?, ?, ?, ?, ?)",
    )
      .bind(
        "evt_" + crypto.randomUUID().replace(/-/g, "").slice(0, 16),
        "checkout_completed",
        "/api/pay/webhook",
        JSON.stringify({ plan, period, ...(email ? { account_email: email } : {}) }),
        new Date().toISOString(),
      )
      .run();
    if (email) {
      await env.DB.prepare(
        "INSERT INTO subscription_status (account_email, tier, period_end) VALUES (?, ?, ?) ON CONFLICT(account_email) DO UPDATE SET tier = excluded.tier, period_end = excluded.period_end",
      )
        .bind(email, plan, Number(periodEnd) || null)
        .run();
    }
  } catch (err) {
    console.error("checkout_completed_record_failed", err instanceof Error ? err.message : String(err));
  }
}

// Signature check for the payment platform's webhook (Stripe-style
// t=…,v1=… HMAC-SHA256 over `${timestamp}.${rawBody}` with the platform's
// signing secret). The final event shape is confirmed when the owner connects
// the provider; until then no secret exists and the route answers 400
// payments_not_ready, exactly as today.
async function webhookSignatureOk(request, env, rawBody) {
  if (!env.PAYMENT_WEBHOOK_SECRET) return false;
  const header = request.headers.get("stripe-signature") ?? request.headers.get("x-webhook-signature") ?? "";
  const parts = Object.fromEntries(
    header.split(",").map((pair) => pair.split("=").map((s) => s.trim())).filter((p) => p.length === 2),
  );
  if (!parts.t || !parts.v1) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(env.PAYMENT_WEBHOOK_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${parts.t}.${rawBody}`));
  const expected = Array.from(new Uint8Array(mac), (b) => b.toString(16).padStart(2, "0")).join("");
  return expected === parts.v1;
}

// Purchase-completed event names seen across providers; the tier comes from
// the product metadata this site tags every price with (shipsite_tier_id).
const PURCHASE_EVENTS = new Set(["checkout.session.completed", "payment_intent.succeeded", "invoice.paid", "payment.sale", "BILLING.SUBSCRIPTION.ACTIVATED"]);

async function handlePayWebhook(request, env) {
  const rawBody = await request.text();
  if (!env.PAYMENT_PROVIDER || !env.PAYMENT_WEBHOOK_SECRET) {
    return json({ error: "payments_not_ready", detail: "The paid plans open at launch; the payment platform is not connected yet." }, 400);
  }
  if (!(await webhookSignatureOk(request, env, rawBody))) {
    return json({ error: "invalid_signature" }, 400);
  }
  let body;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return json({ error: "invalid_json" }, 400);
  }
  const type = body?.type ?? body?.event_type ?? body?.event_version ?? "";
  if (!PURCHASE_EVENTS.has(type)) return json({ ok: true, ignored: type || "unknown" });
  const obj = body?.data?.object ?? body?.resource ?? body ?? {};
  const meta = obj?.metadata ?? obj?.custom ?? {};
  const plan = String(meta.shipsite_tier_id ?? meta.tier ?? obj?.plan ?? "").toLowerCase();
  const period = String(meta.shipsite_period ?? obj?.period ?? (String(obj?.plan_id ?? "").includes("year") ? "annual" : "monthly"));
  const email = String(obj?.customer_email ?? obj?.payer?.email_address ?? obj?.subscriber?.email_address ?? meta.email ?? "");
  if (!plan || !PAID_TIERS.includes(plan)) return json({ ok: false, error: "unknown_plan" }, 400);
  await recordCheckoutCompleted(env, plan, period === "annual" ? "annual" : "monthly", email, meta.period_end ?? meta.current_period_end ?? null);
  return json({ ok: true });
}

// Browser return from a hosted checkout (client return path). Payments are
// not open: the moment they are, this verifies the checkout's outcome with
// the provider server-to-server before showing the paid state — a returning
// browser's word is never the proof (strat-2026-12-05-1c3e04ff).
async function handlePayReturn(request, env) {
  if (!env.PAYMENT_PROVIDER || !env.PAYMENT_WEBHOOK_SECRET) return payBrowser(request, "Checkout return");
  const sessionId = new URL(request.url).searchParams.get("session_id") ?? "";
  if (!sessionId) return payBrowser(request, "Checkout return");
  const res = await fetch(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`, {
    headers: { authorization: `Bearer ${env.PAYMENT_SECRET_KEY ?? env.PAYMENT_KEY ?? ""}` },
  });
  if (!res.ok) return payBrowser(request, "Checkout return");
  const session = await res.json();
  if (session?.payment_status !== "paid" || session?.status !== "complete") {
    return payBrowser(request, "Checkout return");
  }
  const plan = String(session?.metadata?.shipsite_tier_id ?? "").toLowerCase();
  const period = String(session?.metadata?.shipsite_period ?? "monthly") === "annual" ? "annual" : "monthly";
  if (!PAID_TIERS.includes(plan)) return payBrowser(request, "Checkout return");
  await recordCheckoutCompleted(env, plan, period, String(session?.customer_details?.email ?? ""), session?.current_period_end ?? null);
  return new Response(null, { status: 307, headers: { location: new URL(request.url).origin + "/pricing/", "cache-control": "no-store" } });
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
    if (path === "/api/auth/me" && method === "GET") return await handleAuthMe(request, env);
    if (path === "/api/auth/logout" && method === "POST") return await handleLogout(request, env);
    if (path === "/api/pay/plan" && method === "GET") return await handlePayPlan(request, env);
    if (path === "/api/pay/status" && method === "GET") return await handlePayStatus(request, env);
    if (path === "/api/auth/config" && method === "GET") return handleAuthConfig(env);
    if (path === "/api/pay/checkout" && method === "POST") return await handlePayCheckout(request, env);
    if (path === "/api/pay/checkout" && method === "GET") return payBrowser(request, "Checkout");
    if (path === "/api/pay/cancel" && method === "POST") return await handlePayCancel(request, env);
    if (path === "/api/pay/return" && method === "GET") return await handlePayReturn(request, env);
    if (path === "/api/pay/portal" && method === "GET") return payBrowser(request, "Billing");
    if (path === "/api/pay/webhook" && method === "POST") return await handlePayWebhook(request, env);
    if (path === "/api/cloud/generate" && method === "POST") return await handleCloudGenerate(request, env);
    return json({ error: "not_found" }, 404);
  } catch (err) {
    return json({ error: "internal_error", detail: String(err?.message ?? err) }, 500);
  }
}

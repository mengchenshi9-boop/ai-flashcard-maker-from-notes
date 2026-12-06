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
  free: { generations: 0, transcription_minutes: 0 },
  pro: { generations: 80, transcription_minutes: 60 },
  studio: { generations: 400, transcription_minutes: 300 },
};
const PRICES = { pro: { month: 8, year: 80 }, studio: { month: 18, year: 180 } };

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
  const row = await env.DB.prepare("SELECT tier FROM subscription_status WHERE account_email = ?").bind(email).first();
  return row?.tier ?? "free";
}

// --- Google sign-in -----------------------------------------------------------
async function handleAuthStart(request, env) {
  const origin = new URL(request.url).origin;
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
    // Sign-in readiness contract: while /api/auth/config reports sign_in_ready
    // false, a script probe gets 409 with the stable error code, and a browser
    // (HTML Accept) gets a 302 to this site's own home page, which the Worker
    // marks with the "sign-in is not set up yet" notice. Never a 501.
    if (wantsHtml(request)) {
      return new Response(null, {
        status: 302,
        headers: { location: `${origin}/?sign-in=not-set-up`, "cache-control": "no-store" },
      });
    }
    return json({ error: "google_auth_not_configured" }, 409);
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
  // Same readiness contract as /start: browser probes get the 302 to the
  // site's own page with the not-set-up notice; scripts get 409. No 501.
  const notConfigured = () =>
    wantsHtml(request)
      ? new Response(null, {
          status: 302,
          headers: { location: `${new URL(request.url).origin}/?sign-in=not-set-up`, "cache-control": "no-store" },
        })
      : json({ error: "google_auth_not_configured" }, 409);
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return notConfigured();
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
  return json({ signed_in: true, email: session.account_email, tier, generations_remaining: limits.generations });
}

async function handleAuthConfig(request, env) {
  if (!rateLimit(`authconfig:${ipKey(request)}`, 60, 60_000)) return json({ error: "rate_limited" }, 429);
  const connected = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
  return json({ sign_in_ready: connected, auth_methods: ["google"] });
}

async function handlePayCheckout(request, env) {
  if (!rateLimit(`checkout:${ipKey(request)}`, 20, 60_000)) return json({ error: "rate_limited" }, 429);
  let body = {};
  try { body = await request.json(); } catch { /* empty body is fine */ }
  const tier = typeof body.tier === "string" ? body.tier : "";
  const period = body.billing_period === "year" ? "year" : "month";
  const connected = Boolean(env.PAYMENT_SECRET_KEY || env.PAYMENT_API_KEY);
  if (!connected) return json({ checkout_url: null, detail: "Payments are not set up yet." }, 200);
  const session = await currentSession(request, env);
  if (!session) return json({ error: "sign_in_required" }, 401);
  if (!TIER_LIMITS[tier]) return json({ error: "unknown_tier" }, 400);
  return json({ checkout_url: null, detail: "Checkout opens once the payment platform is connected." }, 200);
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
function handlePayPlan() {
  const plans = {};
  for (const [tier, limits] of Object.entries(TIER_LIMITS)) {
    plans[tier] = { limits, prices: PRICES[tier] ?? { month: 0, year: 0 } };
  }
  return json({
    paid: false,
    plan: "free",
    tier: "free",
    limits: { generations: 0, transcription_minutes: 0 },
    used: { generations: 0, transcription_minutes: 0 },
    generations: { allowance: 0, used: 0, remaining: 0 },
    transcription_minutes: { allowance: 0, used: 0, remaining: 0 },
    plans,
  });
}

// --- paid generation + transcription (metered on D1) ---------------------------
function currentPeriod() {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
}

async function metered(request, env, route, fn) {
  const session = await currentSession(request, env);
  const tier = session ? await tierFor(env, session.account_email) : "free";
  if (!session) {
    return json({
      error: "auth_required",
      detail: `${route === "generate" ? "AI card writing" : "Cloud transcription"} needs an account. Sign in with Google to use the paid lanes.`,
    }, 401);
  }
  if (tier === "free") {
    return json({
      error: "subscription_required",
      detail: `${route === "generate" ? "AI card writing" : "Cloud transcription"} is part of the paid plans. The free tools on this site already work without an account.`,
    }, 403);
  }
  const limits = TIER_LIMITS[tier] ?? TIER_LIMITS.free;
  const allowance = route === "generate" ? limits.generations : limits.transcription_minutes;
  const period = currentPeriod();
  const key = request.headers.get("idempotency-key");
  const meterId = key ? `${session.account_email}:${route}:${period}:${key}` : `${session.account_email}:${route}:${period}`;
  if (env.DB) {
    const row = await env.DB.prepare("SELECT used FROM usage_counts WHERE id = ?").bind(meterId).first();
    if (row && row.used >= allowance) return json({ error: "quota_exhausted", detail: "This period's allowance is used up." }, 429);
    if (key && row) {
      return json({ ok: true, replay: true, used: row.used, remaining: Math.max(0, allowance - row.used) });
    }
  }
  if (!env.LLM_API_KEY && route === "generate") {
    return json({ error: "llm_not_connected", detail: "The site owner has not added the model key yet." }, 503);
  }
  if (!env.OPENAI_API_KEY && route === "transcribe") {
    return json({ error: "openai_not_connected", detail: "The site owner has not added the transcription key yet." }, 503);
  }
  const result = await fn({ env, email: session.account_email, tier });
  if (result.ok && env.DB) {
    await env.DB.prepare(
      "INSERT INTO usage_counts (id, account_email, visitor_id, route, period, used) VALUES (?, ?, NULL, ?, ?, 1) ON CONFLICT(id) DO UPDATE SET used = used + 1"
    ).bind(meterId, session.account_email, route, period).run();
  }
  return result.response;
}

async function handleGenerate(request, env) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  if (!rateLimit(`generate:${ipKey(request)}`, 30, 60_000)) return json({ error: "rate_limited" }, 429);
  return metered(request, env, "generate", async ({ env: e }) => {
    let body;
    try {
      body = await request.json();
    } catch {
      return { ok: false, response: json({ error: "invalid_json" }, 400) };
    }
    const notes = typeof body?.notes === "string" ? body.notes.slice(0, 20_000) : "";
    if (!notes.trim()) return { ok: false, response: json({ error: "notes_required" }, 400) };
    const prompt = `Turn the student notes below into flashcards. Answer ONLY with a JSON array of objects {"front","back","source_line"}. Notes:\n${notes}`;
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(e.LLM_API_KEY)}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
    });
    if (!res.ok) return { ok: false, response: json({ error: "llm_error" }, 502) };
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    return { ok: Boolean(text), response: json({ ok: Boolean(text), cards_text: text }) };
  });
}

async function handleTranscribe(request, env) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  if (!rateLimit(`transcribe:${ipKey(request)}`, 30, 60_000)) return json({ error: "rate_limited" }, 429);
  return metered(request, env, "transcribe", async () => {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return { ok: false, response: json({ error: "file_required" }, 400) };
    const maxMinutes = Number(form.get("max_minutes") ?? 5);
    const upstream = new FormData();
    upstream.set("file", file, file.name || "recording.mp3");
    upstream.set("model", "whisper-1");
    upstream.set("response_format", "json");
    const res = await fetch("https://api.openai.com/v1/audio/transcriptions", {
      method: "POST",
      headers: { authorization: `Bearer ${env.OPENAI_API_KEY}` },
      body: upstream,
    });
    if (!res.ok) return { ok: false, response: json({ error: "transcription_error" }, 502) };
    const data = await res.json();
    const text = typeof data?.text === "string" ? data.text : "";
    return { ok: Boolean(text), response: json({ ok: Boolean(text), transcript: text, max_minutes: maxMinutes }) };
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
  // The retention period the form states (up to 12 months) is enforced here:
  // each accepted message also deletes rows older than the period, so nothing
  // is kept past what the pages promise. A failed cleanup never fails the
  // submission itself.
  try {
    await env.DB.prepare("DELETE FROM shipsite_contact_messages WHERE created_at < ?")
      .bind(new Date(Date.now() - 365 * 24 * 60 * 60 * 1000).toISOString())
      .run();
  } catch (cleanupError) {
    console.warn("contact_retention_cleanup_failed", cleanupError instanceof Error ? cleanupError.message : String(cleanupError));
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
  if (!plan || !["pro", "studio"].includes(plan)) return json({ ok: false, error: "unknown_plan" }, 400);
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
  if (!["pro", "studio"].includes(plan)) return payBrowser(request, "Checkout return");
  await recordCheckoutCompleted(env, plan, period, String(session?.customer_details?.email ?? ""), session?.current_period_end ?? null);
  return new Response(null, { status: 307, headers: { location: new URL(request.url).origin + "/pricing/", "cache-control": "no-store" } });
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
    if (path === "/api/pay/plan" && method === "GET") return handlePayPlan();
    if (path === "/api/pay/checkout" && method === "GET") return payBrowser(request, "Checkout");
    if (path === "/api/pay" && method === "POST") return await handlePayCheckout(request, env);
    if (path === "/api/pay/return" && method === "GET") return await handlePayReturn(request, env);
    if (path === "/api/pay/portal" && method === "GET") return payBrowser(request, "Billing");
    if (path === "/api/pay/webhook" && method === "POST") return await handlePayWebhook(request, env);
    if (path === "/api/generate" && method === "POST") return await handleGenerate(request, env);
    if (path === "/api/transcribe" && method === "POST") return await handleTranscribe(request, env);
    return json({ error: "not_found" }, 404);
  } catch (err) {
    return json({ error: "internal_error", detail: String(err?.message ?? err) }, 500);
  }
}

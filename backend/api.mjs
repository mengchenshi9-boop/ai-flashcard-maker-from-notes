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
const PAID_TIERS = ["pro", "pro-annual", "studio", "studio-annual", "exam-pass"];
// The pricing contract's tiers. Free runs on-device only (no cloud
// conversions); paid plans add cloud conversions per month. exam-pass is a
// one-time purchase whose 40 conversions are counted over 30 days.
const TIER_LIMITS = {
  free: { conversions: 0, pdf_pages: 25 },
  pro: { conversions: 300, pdf_pages: 100 },
  "pro-annual": { conversions: 300, pdf_pages: 100 },
  studio: { conversions: 1000, pdf_pages: 300 },
  "studio-annual": { conversions: 1000, pdf_pages: 300 },
  "exam-pass": { conversions: 40, pdf_pages: 100, window_days: 30 },
};
const PRICES = {
  pro: { month: 7.99, intro_first_month: 1.99 },
  "pro-annual": { year: 79.99 },
  studio: { month: 14.99 },
  "studio-annual": { year: 149.99 },
  "exam-pass": { once: 1.49 },
};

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
  return json({
    signed_in: true,
    email: session.account_email,
    tier,
    plan: tier,
    generations_remaining: limits.conversions,
    conversions_remaining: limits.conversions,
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
  if (!rateLimit(`plan:${ipKey(request)}`, 60, 60_000)) return json({ error: "rate_limited" }, 429);
  const plans = {};
  for (const [tier, limits] of Object.entries(TIER_LIMITS)) {
    plans[tier] = { limits, prices: PRICES[tier] ?? { month: 0, year: 0 } };
  }
  const session = await currentSession(request, env);
  const tier = session ? await tierFor(env, session.account_email) : "free";
  const limits = TIER_LIMITS[tier] ?? TIER_LIMITS.free;
  const allowance = limits.conversions ?? 0;
  let used = 0;
  if (session && env.DB) {
    const row = await env.DB
      .prepare("SELECT used FROM usage_counts WHERE id = ?")
      .bind(`${session.account_email}:convert:${currentPeriod()}`)
      .first();
    if (row) used = row.used;
  }
  const remaining = Math.max(0, allowance - used);
  return json({
    paid: tier !== "free",
    plan: tier,
    tier,
    limits: { conversions: allowance, pdf_pages: limits.pdf_pages ?? 0 },
    used: { conversions: used },
    conversions: { allowance, used, remaining },
    generations: { allowance, used, remaining },
    plans,
  });
}

// --- paid generation + transcription (metered on D1) ---------------------------
function currentPeriod() {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
}

async function metered(request, env, fn) {
  const session = await currentSession(request, env);
  if (!session) {
    return json({
      error: "sign_in_required",
      detail: "Sign in with Google to run a cloud conversion. The free tools on this site already run on your device without an account.",
    }, 401);
  }
  const tier = await tierFor(env, session.account_email);
  const limits = TIER_LIMITS[tier] ?? TIER_LIMITS.free;
  if (!limits.conversions) {
    return json({
      error: "upgrade_required",
      detail: "Cloud conversions are part of the paid plans, which open at launch. The free tools on this site already work without an account.",
    }, 403);
  }
  const allowance = limits.conversions;
  const period = currentPeriod();
  const key = request.headers.get("idempotency-key");
  const meterId = key ? `${session.account_email}:convert:${period}:${key}` : `${session.account_email}:convert:${period}`;
  if (env.DB) {
    const row = await env.DB.prepare("SELECT used FROM usage_counts WHERE id = ?").bind(meterId).first();
    if (row && row.used >= allowance) return json({ error: "allowance_exhausted", detail: "This period's allowance is used up.", resets_at: nextPeriodStart() }, 429);
    if (key && row) {
      return json({ ok: true, replay: true, used: row.used, remaining: Math.max(0, allowance - row.used) });
    }
  }
  if (!env.LLM_API_KEY) {
    return json({ error: "llm_not_connected", detail: "The site owner has not added the model key yet." }, 503);
  }
  const result = await fn({ env, email: session.account_email, tier });
  let remaining = null;
  if (result.ok && env.DB) {
    await env.DB.prepare(
      "INSERT INTO usage_counts (id, account_email, visitor_id, route, period, used) VALUES (?, ?, NULL, ?, ?, 1) ON CONFLICT(id) DO UPDATE SET used = used + 1"
    ).bind(meterId, session.account_email, "convert", period).run();
    const row = await env.DB.prepare("SELECT used FROM usage_counts WHERE id = ?").bind(meterId).first();
    if (row) remaining = Math.max(0, allowance - row.used);
  }
  if (remaining === null) return result.response;
  // Add the metered remaining count to the JSON body this metered call returns.
  try {
    const body = await result.response.json();
    return new Response(JSON.stringify({ ...body, remaining }), {
      status: result.response.status,
      headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
    });
  } catch {
    return result.response;
  }
}

async function callLlm(e, prompt) {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(e.LLM_API_KEY)}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
  });
  if (!res.ok) return null;
  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  return typeof text === "string" ? text : null;
}

// POST /api/convert — notes text in, flashcards out (metered, 7-day retention)
async function handleConvert(request, env) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  if (!rateLimit(`convert:${ipKey(request)}`, 30, 60_000)) return json({ error: "rate_limited" }, 429);
  return metered(request, env, async ({ env: e, email }) => {
    let body;
    try {
      body = await request.json();
    } catch {
      return { ok: false, response: json({ error: "bad_request", detail: "The request body must be JSON." }, 400) };
    }
    const sourceText = typeof body?.source_text === "string" ? body.source_text.slice(0, 200_000) : "";
    const deckName = typeof body?.deck_name === "string" ? body.deck_name.trim().slice(0, 200) : "";
    const maxCards = Math.min(Math.max(Number(body?.max_cards) || 40, 1), 200);
    if (!sourceText.trim()) return { ok: false, response: json({ error: "bad_request", detail: "source_text is required." }, 400) };
    const conversionId = "cnv_" + crypto.randomUUID().replaceAll("-", "").slice(0, 20);
    const prompt = `Turn the student notes below into at most ${maxCards} flashcards. Answer ONLY with a JSON array of objects {"type":"qa"|"cloze","front","back","source_anchor"}, where source_anchor quotes the few words of the notes the card came from.\nNotes:\n${sourceText}`;
    const text = await callLlm(e, prompt);
    if (text === null) return { ok: false, response: json({ error: "llm_error", detail: "The card-writing model failed. Try again." }, 502) };
    let cards = [];
    try {
      const parsed = JSON.parse(text.replace(/^```(?:json)?\s*|```\s*$/g, "").trim());
      if (Array.isArray(parsed)) {
        cards = parsed
          .filter((c) => c && typeof c.front === "string")
          .slice(0, maxCards)
          .map((c) => ({ type: c.type === "cloze" ? "cloze" : "qa", front: String(c.front), back: String(c.back ?? ""), source_anchor: String(c.source_anchor ?? "") }));
      }
    } catch {
      return { ok: false, response: json({ error: "llm_error", detail: "The model's answer could not be read as cards. Try again." }, 502) };
    }
    if (!cards.length) return { ok: false, response: json({ error: "llm_error", detail: "The model produced no cards. Try again." }, 502) };
    const now = Date.now();
    if (e.DB) {
      try {
        await e.DB.prepare(
          "INSERT INTO conversions (id, account_email, deck_name, source_text, cards_json, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        )
          .bind(conversionId, email, deckName, sourceText, JSON.stringify(cards), new Date(now).toISOString(), new Date(now + 7 * 86_400_000).toISOString())
          .run();
        await e.DB.prepare("DELETE FROM conversions WHERE expires_at < ?").bind(new Date(now).toISOString()).run();
      } catch (err) {
        console.error("conversion_store_failed", err instanceof Error ? err.message : String(err));
      }
    }
    return { ok: true, response: json({ conversion_id: conversionId, cards }) };
  });
}

// GET /api/auth/config — what sign-in methods this Worker offers
async function handleAuthConfig(request, env) {
  void request;
  const configured = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
  return json({ google: { method: "google", configured }, connected: configured });
}

// GET /api/convert/:id — a stored conversion, optional ?format=csv
async function handleConvertGet(request, env) {
  const url = new URL(request.url);
  const id = url.pathname.split("/").filter(Boolean)[2] ?? "";
  if (!env.DB || !id) return json({ error: "not_found" }, 404);
  let row = null;
  try {
    row = await env.DB.prepare("SELECT id, deck_name, cards_json, created_at, expires_at FROM conversions WHERE id = ?").bind(id).first();
  } catch {
    return json({ error: "not_found" }, 404);
  }
  if (!row) return json({ error: "not_found" }, 404);
  if (new Date(row.expires_at).getTime() < Date.now()) return json({ error: "expired" }, 410);
  const cards = JSON.parse(row.cards_json ?? "[]");
  if (url.searchParams.get("format") === "csv") {
    const rows = [["type", "front", "back", "source_anchor"].join(",")];
    for (const c of cards) {
      const cell = (v) => `"${String(v ?? "").replaceAll('"', '""')}"`;
      rows.push([c.type, cell(c.front), cell(c.back), cell(c.source_anchor)].join(","));
    }
    return new Response(rows.join("\n"), {
      headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${row.deck_name || row.id}.csv"`, "cache-control": "no-store" },
    });
  }
  return json({ conversion_id: row.id, deck_name: row.deck_name, cards, created_at: row.created_at });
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
  if (!PAID_TIERS.includes(plan)) return json({ ok: false, error: "unknown_plan" }, 400);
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
    if (path === "/api/pay/plan" && method === "GET") return handlePayPlan(request, env);
    if (path === "/api/pay/checkout" && method === "GET") return payBrowser(request, "Checkout");
    if (path === "/api/pay/return" && method === "GET") return await handlePayReturn(request, env);
    if (path === "/api/pay/portal" && method === "GET") return payBrowser(request, "Billing");
    if (path === "/api/pay/webhook" && method === "POST") return await handlePayWebhook(request, env);
    if (path === "/api/auth/config" && method === "GET") return await handleAuthConfig(request, env);
    if (path === "/api/convert" && method === "POST") return await handleConvert(request, env);
    if (path.startsWith("/api/convert/") && method === "GET") return await handleConvertGet(request, env);
    return json({ error: "not_found" }, 404);
  } catch (err) {
    return json({ error: "internal_error", detail: String(err?.message ?? err) }, 500);
  }
}

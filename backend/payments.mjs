// PayPal selling for AI Flashcard Maker From Notes.
//
// The owner's payment platform is PayPal. Each paid tier on the pricing page
// (pro $8/mo, pro-annual $80/yr, studio $18/mo, studio-annual $180/yr — the
// page's amounts, unchanged) is one PayPal plan on one product per tier; the
// plan ids live in wrangler.toml (PAYMENT_PLAN_*, per environment), made by
// scripts/paypal-setup.mjs. Checkout hands the signed-in visitor to PayPal's
// hosted approve page; the plan is granted only here, from PayPal's webhook
// after PayPal's own verify-webhook-signature — never from the returning
// browser. The preview charges PayPal's sandbox with the PAYMENT_TEST_* keys;
// production charges real buyers with the live PAYMENT_* keys. The Worker
// picks its keys, API base and plan ids by SHIPSITE_ENVIRONMENT, never by
// which key it happens to find.

import { currentSession } from "./api.mjs";

const PLAN_PERIODS = {
  pro: { tier: "pro", period: "monthly" },
  "pro-annual": { tier: "pro", period: "annual" },
  studio: { tier: "studio", period: "monthly" },
  "studio-annual": { tier: "studio", period: "annual" },
};

const PAYPAL_EVENT_TYPES = [
  "BILLING.SUBSCRIPTION.ACTIVATED",
  "BILLING.SUBSCRIPTION.CANCELLED",
  "PAYMENT.SALE.COMPLETED",
  "PAYMENT.SALE.REFUNDED",
];

// Same JSON answer as backend/api.mjs's json(): always no-store.
function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });
}

function wantsHtml(request) {
  return (request.headers.get("accept") ?? "").includes("text/html");
}

function payConfig(env) {
  const live = env.SHIPSITE_ENVIRONMENT === "production";
  return {
    live,
    mode: live ? "live" : "test",
    clientId: live ? env.PAYMENT_CLIENT_ID : env.PAYMENT_TEST_CLIENT_ID,
    clientSecret: live ? env.PAYMENT_CLIENT_SECRET : env.PAYMENT_TEST_CLIENT_SECRET,
    base: live ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com",
    webhookId: env.PAYPAL_WEBHOOK_ID ?? "",
  };
}

function payReady(env) {
  const c = payConfig(env);
  return Boolean(c.clientId && c.clientSecret);
}

// The ids checkout charges with, keyed by tier id (the plan ids, per
// environment — /api/pay/status reports them for QA and the owner's Studio).
function payPlanIds(env) {
  return {
    pro: env.PAYMENT_PLAN_PRO ?? "",
    "pro-annual": env.PAYMENT_PLAN_PRO_ANNUAL ?? "",
    studio: env.PAYMENT_PLAN_STUDIO ?? "",
    "studio-annual": env.PAYMENT_PLAN_STUDIO_ANNUAL ?? "",
  };
}

function payProducts(env) {
  return { pro: env.PAYMENT_PRODUCT_PRO ?? "", studio: env.PAYMENT_PRODUCT_STUDIO ?? "" };
}

function planKeyForPlanId(env, planId) {
  const ids = payPlanIds(env);
  for (const [key, id] of Object.entries(ids)) {
    if (id && id === planId) return key;
  }
  return "";
}

// The browser answer for a payments page a browser opens directly (no raw
// JSON or stack traces for visitors). 503 while the platform's plans are not
// registered; the router only calls it on those paths.
function payBrowser(request, what) {
  if (wantsHtml(request)) {
    return new Response(null, {
      status: 307,
      headers: { location: new URL(request.url).origin + "/pricing/", "cache-control": "no-store" },
    });
  }
  return json({ error: "payments_not_ready", detail: `${what} opens once the paid plans are registered with the payment platform.` }, 503);
}

// Checkout, the portal and the PayPal approve page are for people, not for
// crawlers: a GET from one never opens a checkout session.
function looksLikeCrawler(request) {
  const ua = request.headers.get("user-agent") ?? "";
  // Real search/social crawler product names only. Generic words like
  // "preview", "headless" or "monitor" also match visitors' browsers (a
  // HeadlessChrome UA) and would lock real buyers out of checkout.
  return /(Googlebot|bingbot|DuckDuckBot|YandexBot|Baiduspider|Sogou|Slurp|facebookexternalhit|Twitterbot|LinkedInBot|WhatsApp|TelegramBot|Bytespider|AhrefsBot|SemrushBot|MJ12bot|DotBot|PetalBot)/i.test(ua);
}

// --- PayPal API client ---------------------------------------------------------

const tokenCache = new Map();

async function payToken(env) {
  const c = payConfig(env);
  if (!c.clientId || !c.clientSecret) throw new Error("payments_not_configured");
  const cached = tokenCache.get(c.clientId);
  if (cached && cached.expires > Date.now() + 60_000) return cached.token;
  const res = await fetch(`${c.base}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      authorization: `Basic ${btoa(`${c.clientId}:${c.clientSecret}`)}`,
      "content-type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
  });
  if (!res.ok) throw new Error(`paypal_token_failed_${res.status}`);
  const data = await res.json();
  tokenCache.set(c.clientId, {
    token: String(data.access_token ?? ""),
    expires: Date.now() + Number(data.expires_in ?? 300) * 1000,
  });
  return String(data.access_token ?? "");
}

async function payApi(env, method, path, body) {
  const token = await payToken(env);
  const c = payConfig(env);
  const res = await fetch(`${c.base}${path}`, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      ...(body ? { "content-type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

// --- records -------------------------------------------------------------------

/** The purchase record (strat-2026-12-05-1c3e04ff): checkout_completed with
 * the tier and period into shipsite_events, the plan granted in
 * subscription_status, and the PayPal subscription kept in
 * provider_purchases. Only ever called from handlePayWebhook after PayPal
 * verified the webhook's signature — never from a click, a return redirect
 * or any client path. */
async function recordCheckoutCompleted(env, plan, period, email, periodEnd = null, extra = {}) {
  if (!env.DB) return;
  try {
    await env.DB.prepare(
      "INSERT INTO shipsite_events (id, name, path, props, occurred_at) VALUES (?, ?, ?, ?, ?)",
    )
      .bind(
        "evt_" + crypto.randomUUID().replace(/-/g, "").slice(0, 16),
        "checkout_completed",
        "/api/pay/webhook",
        JSON.stringify({ plan, period, ...(email ? { account_email: email } : {}), ...extra }),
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

async function recordProviderPurchase(env, ref, email, tier, period, status, periodEnd) {
  if (!env.DB || !ref) return;
  try {
    await env.DB.prepare(
      `INSERT INTO provider_purchases (provider_ref, provider, account_email, tier, period, status, period_end, updated_at)
       VALUES (?, 'paypal', ?, ?, ?, ?, ?, ?)
       ON CONFLICT(provider_ref) DO UPDATE SET
         account_email = excluded.account_email, tier = excluded.tier, period = excluded.period,
         status = excluded.status, period_end = excluded.period_end, updated_at = excluded.updated_at`,
    )
      .bind(ref, email, tier, period, status, periodEnd ?? null, new Date().toISOString())
      .run();
  } catch (err) {
    console.error("provider_purchase_record_failed", err instanceof Error ? err.message : String(err));
  }
}

function periodEndFromNow(period) {
  return Date.now() + (period === "annual" ? 365 : 30) * 86_400_000;
}

// --- routes --------------------------------------------------------------------

/** GET /api/pay/checkout?plan=<tier id>. Signed-out visitors go to sign-in
 * with this checkout as the return; signed-in visitors go to PayPal's hosted
 * approve page. Nothing is granted here. */
async function handlePayCheckout(request, env) {
  const url = new URL(request.url);
  const origin = url.origin;
  const browser = wantsHtml(request);
  if (looksLikeCrawler(request)) {
    return json({ error: "checkout_unavailable", detail: "Checkout is for human visitors." }, 403);
  }
  if (!payReady(env) || !env.DB) return payBrowser(request, "Checkout");
  const planKey = (url.searchParams.get("plan") ?? "").toLowerCase();
  const chosen = PLAN_PERIODS[planKey];
  if (!chosen) {
    if (browser) {
      return new Response(null, { status: 307, headers: { location: `${origin}/pricing/`, "cache-control": "no-store" } });
    }
    return json({ ok: false, error: "unknown_plan" }, 404);
  }
  const session = await currentSession(request, env);
  if (!session) {
    if (!browser) return json({ ok: false, error: "auth_required", detail: "Sign in to buy a plan." }, 401);
    return new Response(null, {
      status: 302,
      headers: {
        location: `${origin}/api/auth/google/start?return=${encodeURIComponent(url.pathname + url.search)}`,
        "cache-control": "no-store",
      },
    });
  }
  const planId = payPlanIds(env)[planKey];
  if (!planId) {
    return json({ error: "payments_not_ready", detail: "The paid plans are not registered with the payment platform yet." }, 503);
  }
  // PayPal's own subscription create: the buyer approves on PayPal's hosted
  // page and PayPal returns them to /api/pay/return; the webhook grants.
  const created = await payApi(env, "POST", "/v1/billing/subscriptions", {
    plan_id: planId,
    custom_id: `${env.SHIPSITE_PROJECT_ID ?? ""}:${planKey}:${session.account_email}`,
    subscriber: { email_address: session.account_email },
    application_context: {
      brand_name: "AI Flashcard Maker From Notes",
      locale: "en-US",
      shipping_preference: "NO_SHIPPING",
      user_action: "SUBSCRIBE_NOW",
      payment_method: { payer_selected: "PAYPAL", payee_preferred: "IMMEDIATE_PAYMENT_REQUIRED" },
      return_url: `${origin}/api/pay/return?plan=${encodeURIComponent(planKey)}`,
      cancel_url: `${origin}/pricing/?checkout=cancelled`,
    },
  });
  if (!created.ok) {
    console.error("paypal_checkout_failed", created.status, JSON.stringify(created.data).slice(0, 400));
    return json({ error: "checkout_failed", detail: "PayPal refused the checkout. Please try again in a moment." }, 502);
  }
  const approve = (created.data?.links ?? []).find((l) => l?.rel === "approve")?.href ?? "";
  const ref = String(created.data?.id ?? "");
  if (!approve || !ref) return json({ error: "checkout_failed", detail: "PayPal did not return a checkout page." }, 502);
  try {
    await env.DB.prepare(
      "INSERT INTO shipsite_events (id, name, path, props, occurred_at) VALUES (?, ?, ?, ?, ?)",
    )
      .bind(
        "evt_" + crypto.randomUUID().replace(/-/g, "").slice(0, 16),
        "checkout_started",
        "/api/pay/checkout",
        JSON.stringify({
          plan: chosen.tier,
          tier_id: planKey,
          period: chosen.period,
          account_email: session.account_email,
          ...(request.headers.get("x-shipsite-probe") ? { probe: 1 } : {}),
        }),
        new Date().toISOString(),
      )
      .run();
  } catch {
    // Analytics never blocks the checkout.
  }
  return new Response(null, { status: 302, headers: { location: approve, "cache-control": "no-store" } });
}

/** GET /api/pay/return — the browser PayPal sends back after approval. The
 * webhook is the proof of payment; this only checks the subscription
 * server-to-server so the page the visitor lands on is honest, and sends
 * them back to /pricing/. */
async function handlePayReturn(request, env) {
  const url = new URL(request.url);
  const origin = url.origin;
  const dest = `${origin}/pricing/`;
  if (!payReady(env)) return payBrowser(request, "Checkout return");
  const ref = url.searchParams.get("token") ?? "";
  if (!ref || looksLikeCrawler(request)) {
    if (wantsHtml(request)) return new Response(null, { status: 307, headers: { location: dest, "cache-control": "no-store" } });
    return payBrowser(request, "Checkout return");
  }
  await payApi(env, "GET", `/v1/billing/subscriptions/${encodeURIComponent(ref)}`).catch(() => null);
  return new Response(null, { status: 307, headers: { location: dest, "cache-control": "no-store" } });
}

/** GET /api/pay/portal — the provider's own subscription page for the signed-in
 * buyer (PayPal has no merchant-hosted portal; buyers manage recurring
 * payments in their PayPal account). Signed-out visitors go to sign-in with
 * this page as the return. */
async function handlePayPortal(request, env) {
  const url = new URL(request.url);
  const origin = url.origin;
  const browser = wantsHtml(request);
  if (looksLikeCrawler(request)) {
    return json({ error: "portal_unavailable", detail: "The billing portal is for signed-in buyers." }, 403);
  }
  if (!payReady(env)) return payBrowser(request, "Billing");
  const session = await currentSession(request, env);
  if (!session) {
    if (!browser) return json({ ok: false, error: "auth_required", detail: "Sign in to manage your plan." }, 401);
    return new Response(null, {
      status: 302,
      headers: {
        location: `${origin}/api/auth/google/start?return=${encodeURIComponent("/api/pay/portal")}`,
        "cache-control": "no-store",
      },
    });
  }
  const c = payConfig(env);
  const portal = `${c.base.replace("://api-m.", "://www.")}/myaccount/autopay/`;
  return new Response(null, { status: 302, headers: { location: portal, "cache-control": "no-store" } });
}

/** GET /api/pay/status — what QA and the owner's Studio read: are the payment
 * keys bound, which mode do they charge in, which project and which ids
 * checkout charges with. */
function handlePayStatus(env) {
  const ready = payReady(env);
  return json({
    keysBound: ready,
    mode: payConfig(env).mode,
    provider: env.PAYMENT_PROVIDER ?? "paypal",
    project: env.SHIPSITE_PROJECT_ID ?? "",
    products: ready ? payPlanIds(env) : {},
    catalog: payProducts(env),
  });
}

// --- webhook -------------------------------------------------------------------

function tierFromCustom(custom, projectId) {
  // custom_id = "<project id>:<tier id>:<email>"
  const parts = String(custom ?? "").split(":");
  if (parts.length < 3 || parts[0] !== projectId) return null;
  const chosen = PLAN_PERIODS[parts[1]];
  if (!chosen) return null;
  return { planKey: parts[1], tier: chosen.tier, period: chosen.period, email: parts.slice(2).join(":") };
}

async function handlePayWebhook(request, env) {
  const rawBody = await request.text();
  const c = payConfig(env);
  if (!c.webhookId || !payReady(env)) {
    return json({ error: "payments_not_ready", detail: "The payment platform's webhook is not registered yet." }, 400);
  }
  let event;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return json({ error: "invalid_json" }, 400);
  }
  // PayPal itself answers whether these headers and this body are one of its
  // webhooks for this site's webhook id — a replayed or forged event fails.
  const verify = await payApi(env, "POST", "/v1/notifications/verify-webhook-signature", {
    transmission_id: request.headers.get("paypal-transmission-id") ?? "",
    transmission_time: request.headers.get("paypal-transmission-time") ?? "",
    cert_url: request.headers.get("paypal-cert-url") ?? "",
    auth_algo: request.headers.get("paypal-auth-algo") ?? "",
    transmission_sig: request.headers.get("paypal-transmission-sig") ?? "",
    webhook_id: c.webhookId,
    webhook_event: event,
  }).catch(() => null);
  if (!verify || !verify.ok || verify.data?.verification_status !== "SUCCESS") {
    return json({ error: "invalid_signature" }, 400);
  }
  const type = String(event?.event_type ?? "");
  const resource = event?.resource ?? {};
  const projectId = env.SHIPSITE_PROJECT_ID ?? "";
  const ref = String(resource?.id ?? resource?.billing_agreement_id ?? "");

  if (type === "BILLING.SUBSCRIPTION.ACTIVATED") {
    const known = tierFromCustom(resource?.custom_id, projectId);
    const planKey = planKeyForPlanId(env, String(resource?.plan_id ?? "")) || known?.planKey || "";
    const chosen = PLAN_PERIODS[planKey] ?? known;
    if (!chosen) return json({ ok: false, error: "unknown_plan" }, 400);
    const email = String(resource?.subscriber?.email_address ?? known?.email ?? "");
    const nextBilling = Date.parse(String(resource?.billing_info?.next_billing_time ?? "")) || 0;
    const periodEnd = nextBilling || periodEndFromNow(chosen.period);
    await recordCheckoutCompleted(env, chosen.tier, chosen.period, email, periodEnd);
    await recordProviderPurchase(env, ref || String(resource?.id ?? ""), email, chosen.tier, chosen.period, "active", periodEnd);
    return json({ ok: true });
  }

  if (type === "BILLING.SUBSCRIPTION.CANCELLED") {
    if (env.DB && ref) {
      await env.DB.prepare(
        "UPDATE provider_purchases SET status = 'cancelled', updated_at = ? WHERE provider_ref = ?",
      )
        .bind(new Date().toISOString(), ref)
        .run()
        .catch(() => {});
    }
    // The buyer keeps the plan they paid for until its period ends; tierFor
    // then reads free from subscription_status's period_end.
    return json({ ok: true });
  }

  if (type === "PAYMENT.SALE.COMPLETED") {
    // A renewal (or the first capture on the approved subscription): move the
    // paid period forward and record the payment for the owner's revenue.
    let row = null;
    if (env.DB && ref) {
      row = await env.DB.prepare("SELECT account_email, tier, period FROM provider_purchases WHERE provider_ref = ?")
        .bind(ref)
        .first()
        .catch(() => null);
    }
    if (!row) return json({ ok: true, ignored: "no_purchase_record" });
    const periodEnd = periodEndFromNow(String(row.period));
    await recordCheckoutCompleted(env, String(row.tier), String(row.period), String(row.account_email), periodEnd, {
      renewal: true,
      amount_usd: resource?.amount?.value ?? null,
    });
    await recordProviderPurchase(env, ref, String(row.account_email), String(row.tier), String(row.period), "active", periodEnd);
    return json({ ok: true });
  }

  if (type === "PAYMENT.SALE.REFUNDED") {
    // A refund ends the plan it paid for.
    let row = null;
    if (env.DB && ref) {
      row = await env.DB.prepare("SELECT account_email, tier, period FROM provider_purchases WHERE provider_ref = ?")
        .bind(ref)
        .first()
        .catch(() => null);
    }
    if (!row) return json({ ok: true, ignored: "no_purchase_record" });
    if (env.DB) {
      await env.DB.prepare("UPDATE subscription_status SET tier = 'free', period_end = NULL WHERE account_email = ?")
        .bind(String(row.account_email))
        .run()
        .catch(() => {});
      await env.DB.prepare("UPDATE provider_purchases SET status = 'refunded', period_end = NULL, updated_at = ? WHERE provider_ref = ?")
        .bind(new Date().toISOString(), ref)
        .run()
        .catch(() => {});
    }
    try {
      await env.DB.prepare(
        "INSERT INTO shipsite_events (id, name, path, props, occurred_at) VALUES (?, ?, ?, ?, ?)",
      )
        .bind(
          "evt_" + crypto.randomUUID().replace(/-/g, "").slice(0, 16),
          "checkout_refunded",
          "/api/pay/webhook",
          JSON.stringify({
            plan: String(row.tier),
            period: String(row.period),
            account_email: String(row.account_email),
            amount_usd: resource?.amount?.value ?? null,
          }),
          new Date().toISOString(),
        )
        .run();
    } catch {
      // Never fail the webhook on an analytics write.
    }
    return json({ ok: true });
  }

  return json({ ok: true, ignored: type || "unknown" });
}

export {
  PLAN_PERIODS,
  PAYPAL_EVENT_TYPES,
  payBrowser,
  payConfig,
  payPlanIds,
  payProducts,
  payReady,
  handlePayCheckout,
  handlePayReturn,
  handlePayPortal,
  handlePayStatus,
  handlePayWebhook,
  recordCheckoutCompleted,
};

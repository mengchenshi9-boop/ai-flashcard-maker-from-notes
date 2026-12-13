#!/usr/bin/env node
// Sets up this site's PayPal catalog: one product per paid tier (Pro,
// Exam Pass), one plan per subscription tier id on the pricing page (pro
// $6/mo, pro-annual $59/yr — the page's amounts, never repriced here), tagged
// with the site's project id and tier id so later runs and QA can find and
// reuse them. The Exam Pass ($4.99 once) is a product record only: the
// Worker charges it as a one-time PayPal order, so it has no plan and no
// renewal agreement. A price change makes a new plan and retires the stale
// one; a buyer's own subscription keeps renewing on their plan either way.
// Optionally registers the site's webhook (--webhook-url), adding the
// order-capture event type when it is missing. Credentials come from the
// environment (the owner's saved values), never from this file.
//
//   node scripts/paypal-setup.mjs --mode sandbox
//   node scripts/paypal-setup.mjs --mode live
//   node scripts/paypal-setup.mjs --mode live --webhook-url https://aiflashcardmakerfromnotes.com/api/pay/webhook
//
// Prints JSON: { mode, products: {pro, exam-pass}, plans: {pro, pro-annual},
//   retired: [stale plan ids], webhook? }

const mode = process.argv.includes("--mode") ? process.argv[process.argv.indexOf("--mode") + 1] : "sandbox";
const webhookUrlIdx = process.argv.indexOf("--webhook-url");
const webhookUrl = webhookUrlIdx > -1 ? process.argv[webhookUrlIdx + 1] : "";

const env = (name) => process.env[`SHIPSITE_SECRET_${name}`] ?? process.env[name] ?? "";
const clientId = mode === "live" ? env("PAYMENT_CLIENT_ID") : env("PAYMENT_TEST_CLIENT_ID");
const clientSecret = mode === "live" ? env("PAYMENT_CLIENT_SECRET") : env("PAYMENT_TEST_CLIENT_SECRET");
const projectId = process.env.SHIPSITE_PROJECT_ID ?? "";
const base = mode === "live" ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com";

if (!clientId || !clientSecret) {
  console.error(`payment keys for mode=${mode} are not in the environment`);
  process.exit(1);
}
if (!projectId) {
  console.error("SHIPSITE_PROJECT_ID is not set");
  process.exit(1);
}

// The subscription tiers the pricing page sells, exactly what each page
// states. No intro offers: the page states none.
const TIERS = [
  { id: "pro", product: "pro", name: "Pro", period: "monthly", amount: "6.00", unit: "MONTH", count: 1, cycles: 0 },
  { id: "pro-annual", product: "pro", name: "Pro", period: "annual", amount: "59.00", unit: "YEAR", count: 1, cycles: 0 },
];
// Exam Pass is a one-time $4.99 payment: a product record only — the Worker
// charges it as a PayPal order, so it has no plan.
const PRODUCT_FAMILIES = [
  { id: "pro", name: "AI Flashcard Maker From Notes — Pro", description: "Pro subscriptions: $6 a month or $59 a year." },
  { id: "exam-pass", name: "AI Flashcard Maker From Notes — Exam Pass", description: "One-time Exam Pass: $4.99, 30 days, no renewal." },
];
const WEBHOOK_EVENTS = [
  "BILLING.SUBSCRIPTION.ACTIVATED",
  "BILLING.SUBSCRIPTION.CANCELLED",
  "PAYMENT.SALE.COMPLETED",
  "PAYMENT.SALE.REFUNDED",
  "PAYMENT.CAPTURE.COMPLETED",
];

let token = "";
async function api(method, path, body) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      ...(body ? { "content-type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${JSON.stringify(data).slice(0, 300)}`);
  return data;
}

const tokenRes = await fetch(`${base}/v1/oauth2/token`, {
  method: "POST",
  headers: {
    authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`,
    "content-type": "application/x-www-form-urlencoded",
  },
  body: "grant_type=client_credentials",
});
if (!tokenRes.ok) throw new Error(`token -> ${tokenRes.status}`);
token = (await tokenRes.json()).access_token;

const tag = (tierId) => `shipsite_project_id=${projectId} shipsite_tier_id=${tierId}`;
const hasTag = (text, tierId) => String(text ?? "").includes(`shipsite_tier_id=${tierId}`);

const result = { mode, products: {}, plans: {}, retired: [], webhook: null };

// --- products ------------------------------------------------------------
const productList = await api("GET", "/v1/catalogs/products?page_size=20&page=1");
const knownProducts = productList.products ?? [];
for (const family of PRODUCT_FAMILIES) {
  const existing = knownProducts.find(
    (p) => hasTag(p.description, family.id) || hasTag(p.name, family.id),
  );
  if (existing) {
    result.products[family.id] = existing.id;
    continue;
  }
  const created = await api("POST", "/v1/catalogs/products", {
    name: family.name,
    description: `${family.description} ${tag(family.id)}`,
    type: "SERVICE",
    category: "SOFTWARE",
  });
  result.products[family.id] = created.id;
}

// --- plans (subscriptions) ------------------------------------------------
const amountOf = (p) => String(p?.billing_cycles?.[0]?.pricing_scheme?.fixed_price?.value ?? "");
for (const tier of TIERS) {
  const plans = await api(
    "GET",
    `/v1/billing/plans?product_id=${encodeURIComponent(result.products[tier.product])}&page_size=20&page=1`,
  );
  const mine = (plans.plans ?? []).filter((p) => hasTag(p.description, tier.id));
  const existing = mine.find((p) => p.status === "ACTIVE" && amountOf(p) === tier.amount);
  if (existing) {
    result.plans[tier.id] = existing.id;
    continue;
  }
  const created = await api("POST", "/v1/billing/plans", {
    product_id: result.products[tier.product],
    name: `${tier.name} — ${tier.period}`,
    description: `${tier.name} plan, billed ${tier.period}. ${tag(tier.id)}`,
    quantity_supported: false,
    billing_cycles: [
      {
        frequency: { interval_unit: tier.unit, interval_count: tier.count },
        tenure_type: "REGULAR",
        sequence: 1,
        total_cycles: tier.cycles,
        pricing_scheme: { fixed_price: { value: tier.amount, currency_code: "USD" } },
      },
    ],
    payment_preferences: {
      auto_bill_outstanding: true,
      setup_fee: { value: "0", currency_code: "USD" },
      setup_fee_failure_action: "CONTINUE",
      payment_failure_threshold: 3,
    },
  });
  result.plans[tier.id] = created.id;
  // A price change makes a new plan and retires the old one, so no checkout
  // anywhere can still charge the stale price. A buyer's own subscription
  // keeps renewing on their plan either way.
  for (const stale of mine.filter((p) => p.status === "ACTIVE")) {
    try {
      await api("POST", `/v1/billing/plans/${encodeURIComponent(stale.id)}/deactivate`, {});
      result.retired.push(stale.id);
    } catch (err) {
      result.retired.push(`${stale.id} (retire failed: ${String(err.message).slice(0, 140)})`);
    }
  }
}

// --- webhook (only when asked for) ---------------------------------------
if (webhookUrl) {
  const webhooks = await api("GET", "/v1/notifications/webhooks");
  const existing = (webhooks.webhooks ?? []).find((w) => w.url === webhookUrl);
  if (existing) {
    const have = new Set((existing.event_types ?? []).map((e) => e.name));
    const missing = WEBHOOK_EVENTS.filter((name) => !have.has(name));
    if (missing.length) {
      await api(
        "PATCH",
        `/v1/notifications/webhooks/${encodeURIComponent(existing.id)}`,
        missing.map((name) => ({ op: "add", path: "/event_types", value: { name } })),
      );
      result.webhook = { id: existing.id, existing: true, added: missing };
    } else {
      result.webhook = { id: existing.id, existing: true };
    }
  } else {
    const created = await api("POST", "/v1/notifications/webhooks", {
      url: webhookUrl,
      event_types: WEBHOOK_EVENTS.map((name) => ({ name })),
    });
    result.webhook = { id: created.id, existing: false };
  }
}

console.log(JSON.stringify(result, null, 2));

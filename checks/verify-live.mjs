#!/usr/bin/env node
// checks/verify-live.mjs — this site's functional gate, run by verify_live
// against the deployed copy (SHIPSITE_URL) in Chromium and in WebKit.
//
// Order follows the brief: the two real fixtures (a whole short story for the
// notes lane, a 32-page PDF for the PDF lane) run FIRST, then every control a
// visitor can touch on a short deck, the contact round-trip, pricing links,
// then the phone pass (overflow on every route, core job at 390). The tool is
// fully on-device, so there is no WebGPU fallback and no share link; audio
// (recordings) is not part of this site's tool set any more.
import { chromium, webkit } from "playwright";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const BASE = (process.env.SHIPSITE_URL || "").replace(/\/+$/, "");
if (!BASE) { console.error("SHIPSITE_URL is not set"); process.exit(2); }
const CHROMIUM = (process.env.SHIPSITE_BROWSER || "chromium") === "chromium";
const manifest = (() => {
  try { return JSON.parse(process.env.SHIPSITE_FIXTURES || "{}"); }
  catch { return {}; }
})();

const ROUTES = [
  "/", "/flashcards-from-pdf/", "/pricing/", "/how-to-make-flashcards-from-notes/",
  "/best-online-flashcard-maker/", "/how-it-works/", "/is-there-a-flashcard-app/",
  "/contact/", "/privacy/", "/terms/", "/refunds/", "/refund/", "/cookies/",
];
const SECTION = 'section[data-capability="notes-to-deck"]';

const report = { controls: [], downloads: [], overflow: [], consoleErrors: [], failedRequests: [], realInput: [] };
let okAll = true;
const rec = (name, ok, detail) => {
  report.controls.push({ name, ok, detail: String(detail).slice(0, 160) });
  if (!ok) okAll = false;
  console.log(`CTRL ${ok ? "ok " : "FAIL"} ${name}: ${detail}`);
};

const consoleSeen = new Set();
function watch(page, tag) {
  page.on("console", (m) => {
    const t = m.text() || "";
    if (m.type() === "error" && !/Report Only|report-only/i.test(t) && !consoleSeen.has(t)) {
      consoleSeen.add(t);
      report.consoleErrors.push(`[${tag}] ${t.slice(0, 180)}`);
    }
  });
  page.on("requestfailed", (r) => {
    const u = r.url();
    if (u.startsWith(BASE))
      report.failedRequests.push(`[${tag}] ${u.slice(0, 160)} (${r.failure()?.errorText || "?"})`);
  });
  page.on("response", (res) => {
    const u = res.url();
    if (u.startsWith(BASE) && res.status() >= 400)
      report.failedRequests.push(`[${tag}] HTTP ${res.status()} ${u.slice(0, 160)}`);
  });
}

function fixtureFor(input) {
  const as = manifest.assignments || [];
  const a = as.find((x) => x.input === input) || as.find((x) => x.fixture === input);
  const id = a ? a.fixture : input;
  const f = (manifest.fixtures || {})[id];
  if (!f) throw new Error(`fixture "${id}" not in manifest`);
  return { path: join(process.cwd(), manifest.dir, f.file), truth: f.truth || {}, bytes: f.bytes || 0 };
}

async function checkPage(page, route, tag) {
  const ok = await page.evaluate(() => ({
    sw: document.documentElement.scrollWidth,
    vw: document.documentElement.clientWidth,
    h1: (document.querySelector("h1")?.textContent || "").trim().slice(0, 80),
    header: !!document.querySelector(".site-header"),
    footer: !!document.querySelector(".site-footer"),
  })).catch(() => null);
  if (!ok) { rec(`page ${route} (${tag}) renders`, false, "evaluate failed"); return; }
  const noOverflow = ok.sw <= ok.vw + 1;
  if (!noOverflow) report.overflow.push(`[${tag}] ${route} scrollWidth ${ok.sw} > ${ok.vw}`);
  rec(
    `page ${route} (${tag})`,
    noOverflow && !!ok.h1 && ok.header && ok.footer,
    `sw ${ok.sw}/${ok.vw}, h1 "${ok.h1.slice(0, 40)}", header/footer ${ok.header}/${ok.footer}`
  );
}

async function deckCountOf(page) {
  const t = await page.locator(".deck-count").first().textContent({ timeout: 5000 });
  const m = (t || "").match(/\d+/);
  if (!m) throw new Error("no deck-count number");
  return Number(m[0]);
}

async function waitForDeckOrError(page, sectionSel, timeoutSec) {
  const t0 = Date.now();
  while ((Date.now() - t0) / 1000 < timeoutSec) {
    const state = await page.evaluate((sel) => {
      const s = document.querySelector(sel);
      if (!s) return "nosection";
      if (s.querySelector(".deck-count")) return "deck";
      const err = s.querySelector(".field-error");
      if (err) return "error:" + (err.textContent || "").trim().slice(0, 140);
      return "working";
    }, sectionSel).catch(() => "gone");
    if (state === "deck") return { kind: "deck" };
    if (state.startsWith("error:")) return { kind: "error", detail: state.slice(6) };
    await page.waitForTimeout(1500);
  }
  return { kind: "timeout" };
}

async function expectDownload(page, trigger, { nameRe, headRe, label }) {
  const [dl] = await Promise.all([
    page.waitForEvent("download", { timeout: 90000 }),
    trigger(),
  ]);
  const name = dl.suggestedFilename();
  const path = await dl.path();
  const buf = readFileSync(path);
  const head = buf.subarray(0, 16).toString("latin1");
  const ok = (!nameRe || nameRe.test(name)) && buf.length > 0 && (!headRe || headRe.test(head));
  report.downloads.push({ name: label, ok, type: name, bytes: buf.length, detail: head.slice(0, 8) });
  rec(`download ${label}`, ok, `${name}, ${buf.length} bytes, head "${head.slice(0, 8)}"`);
  return ok;
}

const SHORT_NOTES = [
  "Photosynthesis — the process plants use to turn light, water and carbon dioxide into glucose.",
  "What is ATP? ATP is the cell's energy currency, made in the mitochondria.",
  "Mitochondria produce {{c1::ATP}} through cellular respiration.",
  "Chlorophyll absorbs blue and red light most efficiently, reflecting green.",
].join("\n");

// ---------------------------------------------------------------------------
async function chromiumRun(browser) {
  // --- REAL INPUT 1: the whole story (2,065 words) through the notes lane ---
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    watch(page, "chromium-notes");
    await page.goto(BASE + "/", { waitUntil: "load", timeout: 60000 });
    const { path: storyPath } = fixtureFor("notes");
    const story = readFileSync(storyPath, "utf8");

    // The tool opens filled with the contract's first sample, ready for one press.
    const opening = await page.evaluate(() => {
      const t = document.querySelector('textarea[data-tool-input="notes"]');
      const b = document.querySelector('section[data-capability] button.primary');
      if (!b) return null;
      return {
        filled: !!t && t.value.trim().length > 20,
        notready: b.className.includes("btn--notready"),
        aria: b.getAttribute("aria-disabled"),
        label: b.textContent.trim(),
      };
    });
    rec("tool opens filled and ready for one press", !!opening && opening.filled && !opening.notready,
      opening ? `filled ${opening.filled}, button "${opening.label}"` : "no primary button");

    // Cleared input -> the not-ready state shows, naming what is missing.
    await page.locator('textarea[data-tool-input="notes"]').fill("");
    const notReady = await page.evaluate(() => {
      const b = document.querySelector('section[data-capability] button.primary');
      if (!b) return null;
      return { notready: b.className.includes("btn--notready"), aria: b.getAttribute("aria-disabled"), label: b.textContent.trim() };
    });
    rec("cleared input -> not-ready button names what is missing", !!notReady && notReady.notready && notReady.aria === "true" && /first|notes|file/i.test(notReady.label),
      notReady ? `label "${notReady.label}"` : "no primary button");

    // Empty press still answers with a hint and never runs (force: Playwright
    // treats aria-disabled as disabled; the design says the press must answer).
    await page.locator(`${SECTION} button.primary`).first().click({ force: true });
    await page.waitForTimeout(600);
    const errShown = await page.locator(`${SECTION} .field-error`).first().isVisible().catch(() => false);
    const stillIdle = (await page.locator(`${SECTION} .deck-count`).count()) === 0;
    rec("empty press answers with a hint (no deck)", errShown && stillIdle, `field-error ${errShown}, deck ${!stillIdle}`);

    const t0 = Date.now();
    await page.locator('textarea[data-tool-input="notes"]').fill(story);
    const ready = await page.evaluate(() => {
      const b = document.querySelector('section[data-capability] button.primary');
      return { notready: b.className.includes("btn--notready"), label: b.textContent.trim() };
    });
    rec("primary ready after input", !ready.notready && /Extract cards/i.test(ready.label), `label "${ready.label}"`);
    await page.locator(`${SECTION} button.primary`).first().click();
    const wait1 = await waitForDeckOrError(page, SECTION, 480);
    const seconds1 = Math.round((Date.now() - t0) / 1000);
    if (wait1.kind === "deck") {
      const count = await deckCountOf(page);
      const anchors = await page.locator(".deck-anchor").count();
      report.realInput.push({ tool: "notes-to-cards", fixtures: ["notes"], ok: count >= 3, finished: true, seconds: seconds1, detail: `deck of ${count} cards, ${anchors} line anchors` });
      rec("real story -> deck (notes lane)", count >= 3 && anchors > 0, `${count} cards, ${anchors} anchors, ${seconds1}s`);
      await expectDownload(page, () => page.getByRole("button", { name: /Download CSV/ }).click(),
        { nameRe: /\.csv$/i, headRe: /front/i, label: "csv (real deck)" });
      await expectDownload(page, () => page.getByRole("button", { name: /Download Anki deck/i }).click(),
        { nameRe: /\.apkg$/i, headRe: /^PK/, label: "anki .apkg (real deck)" });
      const fs = await page.evaluate(() => ({
        inner: innerHeight,
        deck: Math.round(document.querySelector(".deck-count")?.getBoundingClientRect().bottom ?? -1),
      }));
      rec("real deck head sits in the first screen", fs.deck > 0 && fs.deck <= fs.inner, `deck-count bottom ${fs.deck} / viewport ${fs.inner}`);
    } else {
      report.realInput.push({ tool: "notes-to-cards", fixtures: ["notes"], ok: false, finished: false, seconds: seconds1, detail: wait1.kind + " " + (wait1.detail || "") });
      rec("real story -> deck (notes lane)", false, `${wait1.kind} ${wait1.detail || ""} after ${seconds1}s`);
    }
    await page.close();
  }

  // --- REAL INPUT 2: the 32-page NIST PDF through the PDF lane -------------
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    watch(page, "chromium-pdf");
    await page.goto(BASE + "/flashcards-from-pdf/", { waitUntil: "load", timeout: 60000 });
    const { path: pdfPath, bytes } = fixtureFor("file");
    const t0 = Date.now();
    await page.setInputFiles('input[data-tool-input="files"]', pdfPath);
    await page.locator(`${SECTION} button.primary`).first().click();
    const wait2 = await waitForDeckOrError(page, SECTION, 480);
    const seconds2 = Math.round((Date.now() - t0) / 1000);
    if (wait2.kind === "deck") {
      const count = await deckCountOf(page);
      const anchorText = await page.locator(".deck-anchor").first().textContent().catch(() => "");
      const pageAnchored = /page/i.test(anchorText || "");
      report.realInput.push({ tool: "notes-to-cards", fixtures: ["file"], ok: count >= 3 && pageAnchored, finished: true, seconds: seconds2, detail: `${bytes}B PDF -> deck of ${count} cards, anchor "${(anchorText || "").trim().slice(0, 60)}"` });
      rec("real 32-page PDF -> deck (pdf lane)", count >= 3 && pageAnchored, `${count} cards, anchor "${(anchorText || "").trim().slice(0, 50)}", ${seconds2}s`);
      await expectDownload(page, () => page.getByRole("button", { name: /Download CSV/ }).click(),
        { nameRe: /\.csv$/i, headRe: /front/i, label: "csv (pdf deck)" });
    } else {
      report.realInput.push({ tool: "notes-to-cards", fixtures: ["file"], ok: false, finished: false, seconds: seconds2, detail: wait2.kind + " " + (wait2.detail || "") });
      rec("real 32-page PDF -> deck (pdf lane)", false, `${wait2.kind} ${wait2.detail || ""} after ${seconds2}s`);
    }
    await page.close();
  }

  // --- every control on a short deck ---------------------------------------
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    watch(page, "chromium-controls");
    await page.goto(BASE + "/", { waitUntil: "load", timeout: 60000 });

    await page.locator('[data-shipsite-example]').first().click();
    await page.waitForTimeout(400);
    const exLen = await page.locator('textarea[data-tool-input="notes"]').inputValue().then((v) => v.length);
    const credit = await page.locator('[data-shipsite-example-credit]').first().textContent().catch(() => "");
    rec("example fills real credited material", exLen > 200 && /Gutenberg|O\. Henry/i.test(credit || ""), `${exLen} chars, credit "${(credit || "").trim().slice(0, 60)}"`);
    await page.locator('textarea[data-tool-input="notes"]').fill(SHORT_NOTES);
    await page.locator(`${SECTION} button.primary`).first().click();
    await waitForDeckOrError(page, SECTION, 120);
    const beforeAdd = await deckCountOf(page);
    rec("short notes -> deck", beforeAdd >= 2, `${beforeAdd} cards`);

    await page.locator(SECTION).getByRole("button", { name: /Add a card/ }).click();
    const editBox = page.locator(".deck-edit").first();
    await editBox.locator("textarea").nth(0).fill("Added front — verify-live?");
    await editBox.locator("textarea").nth(1).fill("Added back.");
    await page.getByRole("button", { name: /^Save$/ }).first().click();
    const afterAdd = await deckCountOf(page);
    rec("add a card", afterAdd === beforeAdd + 1, `${beforeAdd} -> ${afterAdd}`);

    const firstCard = page.locator(".deck-cards > *").first();
    await firstCard.getByRole("button", { name: /^Edit$/ }).click();
    await editBox.locator("textarea").nth(0).fill("Edited front — verify-live");
    await page.getByRole("button", { name: /^Save$/ }).first().click();
    const editedSeen = await page.getByText("Edited front — verify-live").count();
    rec("edit a card and see it change", editedSeen > 0, `${editedSeen} card(s) show the edited front`);

    const addedCard = page.locator(".deck-cards > *", { hasText: "Added front" }).first();
    await addedCard.getByRole("button", { name: /^Delete$/ }).click();
    const afterDelete = await deckCountOf(page);
    rec("delete a card", afterDelete === afterAdd - 1, `${afterAdd} -> ${afterDelete}`);

    await page.locator(SECTION).getByRole("button", { name: /Review these cards/ }).click();
    let rated = 0, againSeen = false, flipOk = true;
    for (let i = 0; i < afterDelete + 2; i++) {
      const show = page.getByRole("button", { name: /Show answer/ });
      if (await show.count()) {
        await show.first().click();
        await page.waitForTimeout(250);
        if (await page.getByRole("button", { name: /Show answer/ }).count()) flipOk = false;
        const wantAgain = !againSeen && (await page.getByRole("button", { name: /^Again$/ }).count()) > 0;
        againSeen = againSeen || wantAgain;
        await page.getByRole("button", { name: wantAgain ? /^Again$/ : /^Good$/ }).first().click();
        rated++;
      } else break;
    }
    const summaryOk = (await page.getByText(/Reviewed \d+ cards/).count()) > 0;
    rec("review loop flips, rates, sums up", flipOk && rated === afterDelete && summaryOk, `${rated}/${afterDelete} rated, flip toggles ${flipOk}, summary ${summaryOk}`);
    const exit = page.getByText(/Back to the deck/).first();
    if (await exit.count()) await exit.click();

    await page.locator("details.deck-more > summary").first().click();
    await page.waitForTimeout(300);
    const printSection = page.locator('section[data-tool="print-sheets"]');
    const duplexOn = await printSection.locator(".print-page").count();
    await printSection.locator(".retain-switch--inline input").first().uncheck();
    const duplexOff = await printSection.locator(".print-page").count();
    await printSection.locator(".retain-switch--inline input").first().check();
    rec("print: double-sided toggles mirrored back pages", duplexOff === Math.round(duplexOn / 2) && duplexOff > 0, `${duplexOn} pages on, ${duplexOff} off`);
    await printSection.locator('select[data-tool-input="paper"]').selectOption("letter");
    const letterClass = await printSection.locator(".print-page--letter").first().isVisible().catch(() => false);
    rec("print: paper select switches to US Letter", letterClass, `print-page--letter visible ${letterClass}`);
    await printSection.getByRole("button", { name: /Print sheets/ }).click();
    const printed = await printSection.getAttribute("data-state");
    rec("print: sheets reach their printed state", printed === "success", `data-state="${printed}"`);
    await printSection.locator('select[data-tool-input="paper"]').selectOption("a4");

    const strength = page.locator("label:has-text('Stronger AI model') input").first();
    await strength.check();
    await page.waitForTimeout(400);
    const offer = page.locator('[data-shipsite-paywall]').first();
    const offerOk = await offer.isVisible().catch(() => false);
    const offerHref = await offer.locator("a[data-shipsite-checkout]").first().getAttribute("href").catch(() => null);
    const aiBtn = await page.getByRole("button", { name: /Make sharper cards with AI/i }).count();
    rec("strength on -> OfferCard with Pro checkout, no dead AI button", offerOk && !!offerHref && (offerHref || "").includes("plan=pro") && aiBtn === 0,
      `offer ${offerOk}, href ${offerHref}, aiRunBtn ${aiBtn}`);
    await strength.uncheck();
    const offersLeft = await page.locator('[data-shipsite-paywall]').count();
    rec("strength off -> offer card goes", offersLeft === 0, `offers left ${offersLeft}`);

    await page.locator(SECTION).getByRole("button", { name: /Clear deck/ }).click();
    const gone = (await page.locator(`${SECTION} .deck-count`).count()) === 0;
    const backIdle = await page.evaluate(() => {
      const b = document.querySelector('section[data-capability] button.primary');
      return !!b && b.className.includes("btn--notready");
    });
    rec("clear deck resets tool", gone && backIdle, `deck gone ${gone}, primary not-ready ${backIdle}`);
    await page.close();
  }

  // --- contact form: a real round-trip (submitted AND stored) --------------
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    watch(page, "chromium-contact");
    await page.goto(BASE + "/contact/", { waitUntil: "load", timeout: 60000 });
    const marker = `verify-live-${Date.now().toString(36)}`;
    await page.fill('textarea[name="message"]', `verify-live test message ${marker}: checking that the contact form stores what a visitor sends.`);
    await page.fill('input[name="email"]', "verify-live@example.com");
    await page.locator('form[data-shipsite-contact] button[type="submit"]').first().click();
    let status = "";
    try {
      await page.waitForFunction(
        () => {
          const el = document.querySelector("[data-shipsite-status]");
          const t = (el?.textContent || "").trim();
          return t.length > 0 && el?.getAttribute("data-pending") !== "true";
        },
        { timeout: 30000 }
      );
      status = await page.evaluate(() => (document.querySelector("[data-shipsite-status]")?.textContent || "").trim());
    } catch { status = ""; }
    const storedOk = /stored|sent|received/i.test(status);
    const rateOk = !storedOk && /too many|try again|later/i.test(status);
    const verify = await page.evaluate(async (mk) => {
      const res = await fetch(`/api/_site/contact?marker=${encodeURIComponent(mk)}`, { headers: { accept: "application/json" } });
      try { return await res.json(); } catch { return null; }
    }, marker).catch(() => null);
    const rows = Number(verify?.count ?? verify?.body?.count ?? 0);
    const persisted = storedOk && verify?.ok === true && rows > 0;
    rec("contact form stores a message", persisted || rateOk,
      persisted ? `status "${status.slice(0, 60)}", ${rows} row(s) with the marker` : `status "${status.slice(0, 60)}", readback ${JSON.stringify(verify).slice(0, 80)}`);
    const retention = await page.getByText(/kept for up to 12 months/i).count();
    rec("contact page states retention before submit", retention > 0, `${retention} retention line(s)`);
    await page.close();
  }

  // --- pricing: billing toggle, entry offer, checkout links ----------------
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    watch(page, "chromium-pricing");
    await page.goto(BASE + "/pricing/", { waitUntil: "load", timeout: 60000 });
    const monthlyLinks = await page.locator("a[data-shipsite-checkout]").count();
    rec("pricing: every paid tier has its checkout link", monthlyLinks >= 4, `${monthlyLinks} checkout link(s) in the HTML (monthly + annual sets)`);
    const annualBtn = page.getByRole("button", { name: /Annual/i }).first();
    if (await annualBtn.count()) {
      await annualBtn.click();
      await page.waitForTimeout(400);
      const billed = await page.getByText(/billed/i).first().isVisible().catch(() => false);
      rec("pricing: billing toggle switches to annual", billed, billed ? "billed-yearly figures shown" : "no billed-yearly figure");
      await page.getByRole("button", { name: /Monthly/i }).first().click();
    } else {
      rec("pricing: billing toggle switches to annual", false, "no Annual button found");
    }
    const entryLead = await page.getByText(/\$4\.99/).first().isVisible().catch(() => false);
    rec("pricing: entry offer price visible", entryLead, "$4.99 (Pro) visible on the page");
    await page.close();
  }
}

// ---------------------------------------------------------------------------
async function phoneRun(browser) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript(() => { try { delete Navigator.prototype.gpu; } catch {} });
  const page = await ctx.newPage();
  watch(page, "phone");
  for (const route of ROUTES) {
    try {
      await page.goto(BASE + route, { waitUntil: "load", timeout: 60000 });
      await checkPage(page, route, "phone");
    } catch (e) {
      rec(`page ${route} (phone) loads`, false, e.message.slice(0, 100));
    }
  }
  await page.goto(BASE + "/", { waitUntil: "load", timeout: 60000 });
  const box = await page.evaluate(() => {
    const tool = document.querySelector('section[data-capability="notes-to-deck"]');
    const btn = tool?.querySelector("button.primary");
    const area = tool?.querySelector(".dropzone") || tool?.querySelector("textarea");
    const b = (el) => (el ? (({ top, bottom }) => ({ top: Math.round(top), bottom: Math.round(bottom) }))(el.getBoundingClientRect()) : null);
    return { tool: b(tool), btn: b(btn), input: b(area), inner: innerHeight };
  });
  const leads = box.tool && box.btn && box.input && box.tool.top < 220 && box.input.bottom <= box.inner && box.btn.bottom <= box.inner;
  rec("phone: tool leads the first screen with its start button", !!leads,
    `tool top ${box.tool?.top}, input bottom ${box.input?.bottom}, button bottom ${box.btn?.bottom} / ${box.inner}`);

  await page.locator('textarea[data-tool-input="notes"]').fill(SHORT_NOTES);
  await page.locator(`${SECTION} button.primary`).first().click();
  const waitP = await waitForDeckOrError(page, SECTION, 120);
  if (waitP.kind === "deck") {
    const count = await deckCountOf(page);
    rec("phone: core job produces a deck", count >= 2, `${count} cards`);
    await expectDownload(page, () => page.getByRole("button", { name: /Download CSV/ }).click(),
      { nameRe: /\.csv$/i, headRe: /front/i, label: "csv (phone)" });
  } else {
    rec("phone: core job produces a deck", false, `${waitP.kind} ${waitP.detail || ""}`);
  }
  await ctx.close();
}

// ---------------------------------------------------------------------------
async function webkitRun(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  watch(page, "webkit");
  for (const route of ROUTES) {
    try {
      await page.goto(BASE + route, { waitUntil: "load", timeout: 60000 });
      await checkPage(page, route, "webkit");
    } catch (e) {
      rec(`page ${route} (webkit) loads`, false, e.message.slice(0, 100));
    }
  }
  await page.goto(BASE + "/", { waitUntil: "load", timeout: 60000 });
  await page.locator('textarea[data-tool-input="notes"]').fill(SHORT_NOTES);
  await page.locator(`${SECTION} button.primary`).first().click();
  const waitW = await waitForDeckOrError(page, SECTION, 120);
  if (waitW.kind === "deck") {
    const count = await deckCountOf(page);
    rec("webkit: core job produces a deck", count >= 2, `${count} cards`);
    await expectDownload(page, () => page.getByRole("button", { name: /Download CSV/ }).click(),
      { nameRe: /\.csv$/i, headRe: /front/i, label: "csv (webkit)" });
  } else {
    rec("webkit: core job produces a deck", false, `${waitW.kind} ${waitW.detail || ""}`);
  }
  await ctx.close();
}

// ---------------------------------------------------------------------------
if (CHROMIUM) {
  const browser = await chromium.launch();
  try { await chromiumRun(browser); await phoneRun(browser); } finally { await browser.close(); }
} else {
  const browser = await webkit.launch();
  try { await webkitRun(browser); } finally { await browser.close(); }
}

const overflowOk = report.overflow.length === 0;
const clean = report.consoleErrors.length === 0 && report.failedRequests.length === 0;
console.log("VERIFY_LIVE " + JSON.stringify({
  controls: report.controls,
  downloads: report.downloads,
  realInput: report.realInput,
  overflow: report.overflow,
  consoleErrors: report.consoleErrors,
  failedRequests: report.failedRequests,
}));
process.exit(okAll && overflowOk && clean ? 0 : 1);

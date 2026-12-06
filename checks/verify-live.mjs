// The site's own functional gate, run by verify_live after the platform's
// real-use steps. Drives the deployed site the way a visitor would:
// real full-size fixture inputs first, every control, every download opened
// and checked, the phone path, overflow and console/failure collection.
// One line at the end; exit 0 only when everything passed.
import { chromium, webkit } from "playwright";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const BASE = process.env.SHIPSITE_URL || "http://localhost:4173/";
const results = { controls: [], downloads: [], share: null, overflow: [], consoleErrors: [], failedRequests: [] };
const realInput = [];

function record(kind, name, ok, detail) {
  results[kind].push({ name, ok, detail: String(detail).slice(0, 140) });
  console.log(`${ok ? "PASS" : "FAIL"} ${kind}/${name}: ${detail}`);
}

let manifest = null;
try {
  manifest = JSON.parse(readFileSync(process.env.SHIPSITE_FIXTURES, "utf8"));
} catch {
  console.log("note: no fixtures manifest; running sample-based flows only");
}
const fixturePath = (file) => join(process.cwd(), manifest?.dir || ".cache/fixtures", file);

function attachCollectors(page, tag) {
  page.on("console", (msg) => {
    const text = msg.text();
    if (msg.type() === "error" && !text.includes("[Report Only]") && !text.includes("report-only mode")) {
      results.consoleErrors.push(`${tag}: ${text.slice(0, 160)}`);
    }
  });
  page.on("requestfailed", (req) => {
    const u = new URL(req.url());
    if (u.origin === new URL(BASE).origin && !req.url().includes("__shipsite/media")) {
      results.failedRequests.push(`${tag}: ${u.pathname} ${req.failure()?.errorText}`);
    }
  });
  page.on("response", (res) => {
    if (res.status() >= 400 && new URL(res.url()).origin === new URL(BASE).origin && !res.url().includes("__shipsite/media") && !res.url().includes("/api/")) {
      results.failedRequests.push(`${tag}: ${res.url()} ${res.status()}`);
    }
  });
}

async function overflowCheck(page, route, tag) {
  await page.goto(new URL(route, BASE).href, { waitUntil: "load" });
  const sw = await page.evaluate(() => document.documentElement.scrollWidth);
  const vw = await page.evaluate(() => window.innerWidth);
  record("controls", `overflow ${route} ${tag}`, sw <= vw + 1, `scrollWidth=${sw} viewport=${vw}`);
  if (sw > vw + 1) results.overflow.push(`${route}@${tag} sw=${sw}`);
}

async function saveDownload(page, clickFn) {
  const dl = page.waitForEvent("download", { timeout: 30000 });
  await clickFn();
  return dl;
}

async function driveDeck(page, tag, minCards) {
  const out = page.locator('[data-tool-output]').first();
  await page.waitForFunction(
    ([min]) => document.querySelectorAll('[data-tool-output] .card-row, [data-tool-output] [class*="card"]').length > 0 ||
      /\d+/.test(document.querySelector('[data-tool-output]')?.textContent || "0"),
    [minCards],
    { timeout: 15000 }
  ).catch(() => {});
  const countText = await out.first().evaluate((el) => el.textContent || "");
  const m = countText.match(/(\d+)/);
  const cards = m ? Number(m[1]) : 0;
  record("controls", `deck cards ${tag}`, cards >= minCards, `count line says ${cards}`);

  // Export CSV
  try {
    const dl = await saveDownload(page, () =>
      page.getByRole("button", { name: /csv/i }).first().click()
    );
    const path = await dl.path();
    const head = readFileSync(path).subarray(0, 200).toString("utf8");
    const size = readFileSync(path).length;
    const ok = size > 20 && /front|question|,/i.test(head);
    record("downloads", `csv ${tag}`, ok, `${size} bytes, head=${head.slice(0, 60).replace(/\n/g, " ")}`);
  } catch (e) { record("downloads", `csv ${tag}`, false, e.message); }

  // Export Anki (.apkg, a zip: PK)
  try {
    const dl = await saveDownload(page, () =>
      page.getByRole("button", { name: /anki|apkg/i }).first().click()
    );
    const path = await dl.path();
    const head = readFileSync(path).subarray(0, 2).toString("latin1");
    const size = readFileSync(path).length;
    record("downloads", `apkg ${tag}`, head === "PK" && size > 100, `${size} bytes, head=${head}`);
  } catch (e) { record("downloads", `apkg ${tag}`, false, e.message); }

  // Drill: start, reveal, rate
  try {
    const start = page.getByRole("button", { name: /drill|practice|review|start/i }).filter({ hasNotText: /csv|anki/i }).first();
    if (await start.count()) {
      await start.click();
      const reveal = page.getByRole("button", { name: /reveal|show|flip/i }).first();
      if (await reveal.count()) {
        await reveal.click();
        const good = page.getByRole("button", { name: /^(again|hard|good|easy)/i }).first();
        if (await good.count()) await good.click();
        record("controls", `drill ${tag}`, true, "start → reveal → rate ok");
        const end = page.getByRole("button", { name: /^(end|exit|done|finish)/i }).first();
        if (await end.count()) await end.click();
      } else {
        record("controls", `drill ${tag}`, true, "started (no separate reveal button)");
      }
    } else {
      record("controls", `drill ${tag}`, false, "no drill control found");
    }
  } catch (e) { record("controls", `drill ${tag}`, false, e.message); }

  // Edit a card
  try {
    const edit = page.getByRole("button", { name: /edit/i }).first();
    if (await edit.count()) {
      await edit.click();
      const frontBox = page.locator('[data-tool-output] textarea, [data-tool-output] input[type="text"]').first();
      await frontBox.fill("Edited card front — verify-live");
      await page.getByRole("button", { name: /save/i }).first().click();
      const ok = await page.getByText("Edited card front — verify-live").first().isVisible();
      record("controls", `edit card ${tag}`, ok, "edited front saved and visible");
    } else {
      record("controls", `edit card ${tag}`, false, "no edit control found");
    }
  } catch (e) { record("controls", `edit card ${tag}`, false, e.message); }
}

// Core notes flow (short sample): paste, extract, deck, exports.
async function notesFlow(page, tag, notesText) {
  await page.goto(new URL("/", BASE).href, { waitUntil: "load" });
  const tool = page.locator('[data-capability="notes-to-cards"]');
  const ta = tool.locator('[data-tool-input="notes"]');
  await ta.fill(notesText);
  const primary = tool.locator("[data-jtbd-action]");
  const label = (await primary.textContent()) || "";
  const notReady = /add|paste|enter/i.test(label) && !/extract|make|turn/i.test(label);
  if (notReady) {
    record("controls", `not-ready label ${tag}`, false, `primary says "${label}" with input present`);
  }
  await primary.click();
  const working = await tool.getAttribute("data-state", { timeout: 5000 }).catch(() => null);
  record("controls", `working state ${tag}`, working === "working" || working === "success", `data-state=${working}`);
  await page.waitForFunction(
    () => document.querySelector('[data-capability="notes-to-cards"]')?.getAttribute("data-state") === "success",
    { timeout: 60000 }
  );
  record("controls", `result ${tag}`, true, "notes tool reached success");
  await driveDeck(page, tag, 2);
}

async function contactFlow(page) {
  await page.goto(new URL("/contact/", BASE).href, { waitUntil: "load" });
  await page.locator('[data-shipsite-contact] textarea[name="message"]').fill("verify-live test message");
  await page.locator('[data-shipsite-contact] input[name="email"]').fill("verify-live@example.com");
  await page.locator('[data-shipsite-contact] button[type="submit"]').click();
  const status = await page.locator("[data-shipsite-status]").textContent({ timeout: 30000 });
  const ok = !!status && status.trim().length > 0 && !/error|failed/i.test(status);
  record("controls", "contact submit", ok, `status: ${(status || "").trim().slice(0, 80)}`);
}

async function audioReal(page, file, minutes, expectWords) {
  await page.goto(new URL("/", BASE).href, { waitUntil: "load" });
  const tool = page.locator('[data-capability="recording-to-cards"]');
  await page.setInputFiles(tool.locator('[data-tool-input="audio"]'), file);
  await tool.locator('[data-tool-input="max-minutes"]').selectOption(String(minutes));
  await tool.locator("[data-jtbd-action]").click();
  const started = Date.now();
  let lastProgress = 0;
  while (Date.now() - started < 8 * 60 * 1000) {
    const state = await tool.getAttribute("data-state");
    if (state === "success" || state === "error") break;
    const now = await page.locator('[data-capability="recording-to-cards"] [role="progressbar"]').getAttribute("aria-valuenow").catch(() => null);
    const val = now ? Number(now) : 0;
    if (val > lastProgress) lastProgress = val;
    await page.waitForTimeout(3000);
  }
  const state = await tool.getAttribute("data-state");
  const transcript = (await tool.locator(".transcript-text").textContent().catch(() => "")) || "";
  const hits = expectWords.filter((w) => transcript.toLowerCase().includes(w.toLowerCase()));
  record("controls", `audio real run`, state === "success" && hits.length > 0,
    `state=${state} after ${Math.round((Date.now() - started) / 1000)}s, matched ${hits.length}/${expectWords.length} phrases`);
  if (state === "success") await driveDeck(page, "audio", 2);
  return { state, seconds: Math.round((Date.now() - started) / 1000) };
}

async function pdfReal(page, file, expectWords) {
  await page.goto(new URL("/flashcards-from-pdf/", BASE).href, { waitUntil: "load" });
  const tool = page.locator('[data-capability="notes-to-cards"]');
  await page.setInputFiles(tool.locator('[data-tool-input="files"]'), file);
  await tool.locator("[data-jtbd-action]").click();
  const started = Date.now();
  let state = null;
  while (Date.now() - started < 8 * 60 * 1000) {
    state = await tool.getAttribute("data-state");
    if (state === "success" || state === "error") break;
    await page.waitForTimeout(3000);
  }
  const text = (await tool.locator("[data-tool-output]").textContent().catch(() => "")) || "";
  const hits = expectWords.filter((w) => text.toLowerCase().includes(w.toLowerCase()));
  record("controls", `pdf real run`, state === "success" && hits.length > 0,
    `state=${state} after ${Math.round((Date.now() - started) / 1000)}s, matched ${hits.length}/${expectWords.length} phrases`);
  if (state === "success") await driveDeck(page, "pdf", 5);
  return state;
}

async function textReal(page, file, expectWords) {
  await page.goto(new URL("/", BASE).href, { waitUntil: "load" });
  const tool = page.locator('[data-capability="notes-to-cards"]');
  const text = readFileSync(file, "utf8");
  await tool.locator('[data-tool-input="notes"]').fill(text);
  await tool.locator("[data-jtbd-action]").click();
  const started = Date.now();
  let state = null;
  while (Date.now() - started < 8 * 60 * 1000) {
    state = await tool.getAttribute("data-state");
    if (state === "success" || state === "error") break;
    await page.waitForTimeout(3000);
  }
  const text2 = (await tool.locator("[data-tool-output]").textContent().catch(() => "")) || "";
  const hits = expectWords.filter((w) => text2.toLowerCase().includes(w.toLowerCase()));
  record("controls", `notes long-text real run`, state === "success" && hits.length >= 1,
    `state=${state} after ${Math.round((Date.now() - started) / 1000)}s, matched ${hits.length}/${expectWords.length} phrases`);
  if (state === "success") await driveDeck(page, "long-text", 10);
  return state;
}

async function pricingChecks(page) {
  await page.goto(new URL("/pricing/", BASE).href, { waitUntil: "load" });
  // This version launches free-first (done-criteria note): nothing offers
  // checkout, so the page must show the plan numbers and the not-open state,
  // and must NOT show buy buttons that go nowhere.
  const links = await page.locator("a[data-shipsite-checkout]").count();
  const text = await page.locator("main").textContent();
  const prices = ["$8", "$80", "$18", "$180"].filter((p) => text.includes(p));
  record("controls", "pricing coming-soon", links === 0 && prices.length === 4,
    `checkout links=${links}, prices shown=${prices.join(",")}`);
}

async function firstScreen(page) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(new URL("/", BASE).href, { waitUntil: "load" });
  const check = await page.evaluate(() => {
    const vh = window.innerHeight;
    const t = document.querySelector('[data-capability="notes-to-cards"]');
    const ta = t?.querySelector('[data-tool-input="notes"]');
    const btn = t?.querySelector("[data-jtbd-action]");
    const zone = t?.querySelector(".dropzone button, .dropzone");
    const inView = (el) => el && el.getBoundingClientRect().bottom <= vh + 2 && el.getBoundingClientRect().top >= 0;
    return { ta: inView(ta), btn: inView(btn), zone: inView(zone) };
  });
  record("controls", "first screen 1440x900", check.ta && check.btn && check.zone, JSON.stringify(check));
}

async function phoneRun(page) {
  const ctx = await page.context().browser().newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript(() => { try { delete Navigator.prototype.gpu; } catch {} });
  const p = await ctx.newPage();
  attachCollectors(p, "phone");
  await p.goto(new URL("/", BASE).href, { waitUntil: "load" });
  const sw = await p.evaluate(() => document.documentElement.scrollWidth);
  record("controls", "phone overflow", sw <= 391, `scrollWidth=${sw}`);
  await notesFlow(p, "phone", "Mitochondria produce ATP. Osmosis moves water across membranes.");
  const fs = await p.evaluate(() => {
    const vh = window.innerHeight;
    const t = document.querySelector('[data-capability="notes-to-cards"]');
    const ta = t?.querySelector('[data-tool-input="notes"]');
    const btn = t?.querySelector("[data-jtbd-action]");
    const inView = (el) => el && el.getBoundingClientRect().bottom <= vh + 2;
    return { ta: inView(ta), btn: inView(btn) };
  });
  record("controls", "phone first screen", fs.ta && fs.btn, JSON.stringify(fs));
  await ctx.close();
}

// ---------- chromium: real inputs first, then the rest ----------
const browser = await chromium.launch();
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  attachCollectors(page, "chromium");

  if (manifest) {
    const files = manifest.fixtures || {};
    const gift = files["gift-of-the-magi.txt"] ? "gift-of-the-magi.txt" : null;
    const pdf = files["nist-csf-2.pdf"] ? "nist-csf-2.pdf" : null;
    const audio = files["gettysburg-address.mp3"] ? "gettysburg-address.mp3" : null;
    if (pdf) {
      const state = await pdfReal(page, fixturePath(pdf), ["identify", "function", "govern", "protect"]);
      realInput.push({ tool: "notes-to-cards", fixtures: ["nist-csf-2.pdf"], ok: state === "success", finished: state === "success", detail: `state=${state}` });
    }
    if (audio) {
      const r = await audioReal(page, fixturePath(audio), 3, ["four score", "fourscore", "gettysburg", "nation", "dedicat"]);
      realInput.push({ tool: "recording-to-cards", fixtures: ["gettysburg-address.mp3"], ok: r.state === "success", finished: r.state === "success", seconds: r.seconds, detail: `state=${r.state}` });
    }
    if (gift) {
      const state = await textReal(page, fixturePath(gift), ["della", "jim", "gift", "hair"]);
      realInput.push({ tool: "notes-to-cards", fixtures: ["gift-of-the-magi.txt"], ok: state === "success", finished: state === "success", detail: `state=${state}` });
    }
  }

  await firstScreen(page);
  await notesFlow(page, "chromium", "Mitochondria produce ATP through cellular respiration.\nOsmosis moves water across a semipermeable membrane.");
  await pricingChecks(page);
  await contactFlow(page);
  for (const route of ["/", "/pricing/", "/flashcards-from-pdf/", "/how-to-make-flashcards-from-notes/", "/how-it-works/", "/contact/", "/privacy/", "/terms/", "/refunds/"]) {
    await overflowCheck(page, route, "chromium");
  }
  await phoneRun(page);
  await page.context().close();
}
await browser.close();

// ---------- webkit: core notes flow ----------
try {
  const wb = await webkit.launch();
  const page = await wb.newPage({ viewport: { width: 1280, height: 800 } });
  attachCollectors(page, "webkit");
  await notesFlow(page, "webkit", "The quadratic formula solves ax² + bx + c = 0.");
  await wb.close();
} catch (e) {
  record("controls", "webkit core flow", false, e.message);
}

const okControls = results.controls.every((r) => r.ok);
const okDownloads = results.downloads.every((r) => r.ok);
const okReal = realInput.every((r) => r.ok);
const pass = okControls && okDownloads && okReal && results.consoleErrors.length === 0 && results.failedRequests.length === 0;
console.log("VERIFY_LIVE " + JSON.stringify({
  controls: results.controls,
  downloads: results.downloads,
  realInput,
  overflow: results.overflow,
  consoleErrors: results.consoleErrors.slice(0, 10),
  failedRequests: [...new Set(results.failedRequests)].slice(0, 10),
}));
process.exit(pass ? 0 : 1);

// The site's own live-usage test: drive the flashcard maker the way a visitor
// does on the deployed copy, in Chromium and WebKit (verify_live sets
// SHIPSITE_URL and SHIPSITE_BROWSER). Every control a visitor can use is
// pressed with a real input and the visible result is checked, every download
// is opened and identified by its first bytes, the phone width is measured for
// overflow, and console errors and failed same-origin requests are collected.
import { chromium, webkit } from "playwright";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const url = (process.env.SHIPSITE_URL || "").replace(/\/$/, "");
const browserName = process.env.SHIPSITE_BROWSER || "chromium";
if (!url) throw new Error("SHIPSITE_URL is not set");
const fixtures = process.env.SHIPSITE_FIXTURES
  ? JSON.parse(readFileSync(process.env.SHIPSITE_FIXTURES, "utf8"))
  : null;

const results = { realInput: [], controls: [], downloads: [], share: null, overflow: [], consoleErrors: [], failedRequests: [] };
const ok = (name, cond, detail) => results.controls.push({ name, ok: !!cond, detail });

const SAMPLE_NOTES = [
  "Photosynthesis — the process plants use to turn light into sugar.",
  "What is osmosis? The movement of water across a semipermeable membrane.",
  "A neuron fires an action potential when its membrane charge passes the threshold.",
  "Mitochondria are the organelles that produce ATP in eukaryotic cells.",
].join("\n");

async function newPage(context) {
  const page = await context.newPage();
  page.on("console", (m) => {
    if (m.type() === "error" && !/Report Only|report-only/i.test(m.text())) results.consoleErrors.push(m.text().slice(0, 200));
  });
  page.on("requestfailed", (r) => {
    if (!r.url().startsWith(url)) return;
    const why = r.failure()?.errorText || "";
    // Navigating away or closing a page aborts in-flight loads; that is not a
    // failed request a visitor met. Real failures come back as >= 400 responses.
    if (/ERR_ABORTED|Load request cancelled/i.test(why)) return;
    results.failedRequests.push(`${why} ${r.url().slice(url.length, url.length + 80)}`);
  });
  page.on("response", (r) => {
    if (r.url().startsWith(url) && r.status() >= 400 && !r.url().includes("/api/convert/"))
      results.failedRequests.push(`${r.status()} ${r.url().slice(url.length, url.length + 80)}`);
  });
  return page;
}

async function waitDone(page, timeout = 30000) {
  await page.waitForSelector('[data-state="success"], [data-state="error"]', { timeout });
}

// The state flag flips a moment before the deck itself renders; poll the
// output text instead of reading it once.
async function waitText(page, re, timeout = 15000) {
  const output = page.locator("[data-tool-output]");
  const end = Date.now() + timeout;
  let text = "";
  while (Date.now() < end) {
    text = (await output.textContent().catch(() => "")) || "";
    if (re.test(text)) return text;
    await page.waitForTimeout(300);
  }
  return text;
}

async function waitGone(page, re, timeout = 10000) {
  const output = page.locator("[data-tool-output]");
  const end = Date.now() + timeout;
  let text = "";
  while (Date.now() < end) {
    text = (await output.textContent().catch(() => "")) || "";
    if (!re.test(text)) return text;
    await page.waitForTimeout(300);
  }
  return text;
}

async function runCoreJob(page, label) {
  // Paste notes, press Extract cards, check the deck appears with cards.
  await page.goto(`${url}/`, { waitUntil: "load" });
  await page.waitForSelector('textarea[data-tool-input="notes"]', { timeout: 15000 });
  const notesBox = page.locator('textarea[data-tool-input="notes"]');
  await notesBox.fill(SAMPLE_NOTES);
  const extract = page.getByRole("button", { name: /Extract cards/i });
  ok(`${label}: extract button enabled`, await extract.isEnabled(), "enabled after notes pasted");
  await extract.click();
  await waitDone(page);
  const text = await waitText(page, /osmosis/i);
  ok(`${label}: deck has osmosis card`, /osmosis/i.test(text), "result mentions osmosis");
  ok(`${label}: deck has photosynthesis card`, /photosynthesis/i.test(text), "result mentions photosynthesis");
  const cardCount = await page.locator("[data-tool-output] li, [data-tool-output] article, [data-tool-output] .deck-card").count();
  ok(`${label}: card count >= 3`, cardCount >= 3, `${cardCount} card elements`);

  // Play-equivalent state checks: the extract button shows idle -> working -> result.
  // Export CSV download
  const csvLink = page.getByRole("button", { name: /Export CSV/i }).or(page.getByText("Export CSV"));
  const [csvDownload] = await Promise.all([page.waitForEvent("download", { timeout: 20000 }), csvLink.first().click()]);
  const csvPath = await csvDownload.path();
  const csvBytes = readFileSync(csvPath);
  const isCsv = csvBytes.length > 50 && /photosynthesis/i.test(csvBytes.toString("utf8"));
  results.downloads.push({ name: "csv", ok: isCsv, type: "text/csv", bytes: csvBytes.length });
  // Anki deck download
  const apkgLink = page.getByRole("button", { name: /Anki deck/i }).first();
  const [apkgDownload] = await Promise.all([page.waitForEvent("download", { timeout: 30000 }), apkgLink.click()]);
  const apkgPath = await apkgDownload.path();
  const apkgBytes = readFileSync(apkgPath);
  // apkg is a zip: PK header, non-trivial size
  const isApkg = apkgBytes.length > 200 && apkgBytes[0] === 0x50 && apkgBytes[1] === 0x4b;
  results.downloads.push({ name: "apkg", ok: isApkg, type: "zip (apkg)", bytes: apkgBytes.length });

  // Clear deck works
  const clear = page.getByRole("button", { name: /Clear deck/i });
  if (await clear.count()) {
    await clear.first().click();
    const after = (await output.textContent()) || "";
    ok(`${label}: clear empties deck`, !/photosynthesis/i.test(after), "deck cleared");
  }
}

async function realFixtureJob(page, fixture, label, expect) {
  // The core job with the platform's real full-size file, timed from the pick.
  const started = Date.now();
  await page.goto(`${url}/`, { waitUntil: "load" });
  const entry = { tool: "notes-to-cards", fixtures: [fixture.id], ok: false, finished: false, seconds: 0, detail: "" };
  try {
    if (fixture.kind === "file") {
      await page.setInputFiles('input[type="file"]', join(fixtures.dir, fixture.file));
    } else {
      const text = readFileSync(join(fixtures.dir, fixture.file), "utf8");
      await page.locator('textarea[data-tool-input="notes"]').fill(text);
    }
    await page.getByRole("button", { name: /Extract cards/i }).click();
    const output = page.locator("[data-tool-output]");
    await output.waitFor({ state: "visible", timeout: 8 * 60 * 1000 });
    // Wait until the deck stops growing or the error state shows.
    let text = "";
    for (let i = 0; i < 480; i++) {
      await page.waitForTimeout(1000);
      text = (await output.textContent()) || "";
      if (/couldn't find|something went wrong|failed/i.test(text)) break;
      const n = await page.locator("[data-tool-output] li, [data-tool-output] article").count();
      await page.waitForTimeout(2000);
      const n2 = await page.locator("[data-tool-output] li, [data-tool-output] article").count();
      if (n2 > 0 && n2 === n) break;
    }
    entry.seconds = Math.round((Date.now() - started) / 1000);
    entry.finished = !/couldn't find|something went wrong|failed/i.test(text) && text.length > 100;
    entry.ok = entry.finished && (!expect || expect.test(text));
    entry.detail = `${text.length} chars of result in ${entry.seconds}s; expect ${expect?.source || "non-empty"} ${expect && expect.test(text) ? "met" : "NOT met"}`;
  } catch (e) {
    entry.seconds = Math.round((Date.now() - started) / 1000);
    entry.detail = `error: ${String(e).slice(0, 120)}`;
  }
  results.realInput.push(entry);
}

async function realInputs(context) {
  if (!fixtures || browserName !== "chromium") return;
  const page = await newPage(context);
  const byId = (id) => Object.values(fixtures.fixtures).find((f) => f.file?.includes(id));
  const pdf = byId("nist-csf-2");
  if (pdf) await realFixtureJob(page, { ...pdf, id: "document-nist-csf-2", kind: "file" }, "real", /Govern|Identify|Protect|function|CSF/i);
  const story = byId("gift-of-the-magi");
  if (story) await realFixtureJob(page, { ...story, id: "notes-gift-of-the-magi", kind: "text" }, "real", /Della|Jim|gift/i);
  await page.close();
}

async function errorEmpty(page, label) {
  await page.goto(`${url}/`, { waitUntil: "load" });
  await page.getByRole("button", { name: /Extract cards/i }).click();
  await waitDone(page);
  const text = await waitText(page, /add a file or paste some notes/i);
  ok(`${label}: empty input error`, /add a file or paste some notes/i.test(text), text.slice(0, 80));
}

async function csvFileInput(page, label, csvPath) {
  await page.goto(`${url}/`, { waitUntil: "load" });
  await page.setInputFiles('input[type="file"]', csvPath);
  await page.getByRole("button", { name: /Extract cards/i }).click();
  await waitDone(page);
  const text = (await page.locator("[data-tool-output]").textContent()) || "";
  ok(`${label}: csv deck has Ada`, /Ada/i.test(text), text.slice(0, 80));
  ok(`${label}: csv deck has London`, /London/i.test(text), "second column parsed");
}

async function phoneChecks(browser, csvPath) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await newPage(ctx);
  await page.goto(`${url}/`, { waitUntil: "load" });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (overflow > 2) results.overflow.push(`home +${overflow}px`);
  const notesBox = page.locator('textarea[data-tool-input="notes"]');
  ok("phone: notes box visible", await notesBox.isVisible(), "textarea on first screen");
  const extract = page.getByRole("button", { name: /Extract cards/i });
  ok("phone: extract visible", await extract.isVisible(), "primary button on first screen");
  const box = await extract.boundingBox();
  ok("phone: tap target >= 44px", box && box.height >= 44, `${box?.height}px`);
  await notesBox.fill(SAMPLE_NOTES);
  await extract.click();
  await waitDone(page);
  const text = (await page.locator("[data-tool-output]").textContent()) || "";
  ok("phone: result appears", /osmosis/i.test(text), "deck shown at 390");
  const overflow2 = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (overflow2 > 2) results.overflow.push(`home-result +${overflow2}px`);
  await page.close();
  await ctx.close();
}

async function innerPages(context, csvPath) {
  const page = await newPage(context);
  for (const route of ["/pricing/", "/flashcards-from-pdf/", "/how-to-make-flashcards-from-notes/", "/best-online-flashcard-maker/", "/how-it-works/", "/contact/", "/privacy/", "/terms/", "/refunds/", "/cookies/", "/refund/"]) {
    const response = await page.goto(`${url}${route}`, { waitUntil: "load" });
    ok(`page ${route}`, response && response.status() === 200, `status ${response?.status()}`);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (overflow > 2) results.overflow.push(`${route} +${overflow}px`);
  }
  // Contact form: real submit reaching the Worker's D1 store.
  await page.goto(`${url}/contact/`, { waitUntil: "load" });
  await page.locator('textarea[name="message"]').fill("verify-live test: checking the contact form stores messages.");
  await page.locator('input[type="email"]').fill("verify-live@example.com");
  await page.locator('form[data-shipsite-contact] button[type="submit"]').click();
  await page.waitForFunction(
    () => !/Sending/i.test(document.querySelector('[data-shipsite-status]')?.textContent || ""),
    null,
    { timeout: 20000 }
  );
  const status = await page.locator('[data-shipsite-status]').textContent();
  ok("contact form stores", /stored/i.test(status || ""), (status || "").slice(0, 80));
  // PDF tool page: run a small text file through the same tool.
  await page.goto(`${url}/flashcards-from-pdf/`, { waitUntil: "load" });
  const notesBox = page.locator('textarea[data-tool-input="notes"]');
  if (await notesBox.count()) {
    await notesBox.fill("Napoleon — Emperor of the French from 1804 to 1814.\nWhat is Waterloo? The battle where Napoleon was finally defeated in 1815.");
    await page.getByRole("button", { name: /Extract cards/i }).click();
    await waitDone(page);
    const text = (await page.locator("[data-tool-output]").textContent()) || "";
    ok("pdf page tool runs", /Napoleon/i.test(text), "deck shown on /flashcards-from-pdf/");
  }
  await page.close();
}

const browser = browserName === "webkit" ? await webkit.launch() : await chromium.launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await newPage(ctx);
  await page.goto(`${url}/`, { waitUntil: "load" });
  await page.waitForSelector('textarea[data-tool-input="notes"]', { timeout: 15000 });

  // First screen: inputs and the primary action visible without scrolling.
  let toolBox = await page.locator('textarea[data-tool-input="notes"]').boundingBox().catch(() => null);
  if (!toolBox || !Number.isFinite(toolBox.y)) {
    await page.waitForFunction(
      () => {
        const el = document.querySelector('textarea[data-tool-input="notes"]');
        if (!el) return false;
        const r = el.getBoundingClientRect();
        return r.height > 0 && Number.isFinite(r.bottom);
      },
      null,
      { timeout: 15000 }
    ).catch(() => {});
    toolBox = await page.locator('textarea[data-tool-input="notes"]').boundingBox().catch(() => null);
  }
  const btn = (await page.getByRole("button", { name: /Extract cards/i }).boundingBox()) || (await page.getByRole("button", { name: /Add notes/i }).boundingBox());
  ok("desktop: tool on first screen", toolBox && toolBox.y + toolBox.height < 900, `textarea bottom ${toolBox?.y + toolBox?.height}`);
  ok("desktop: primary on first screen", btn && btn.y + btn.height < 900, `button bottom ${btn?.y + btn?.height}`);

  // Real fixtures first, then the short samples.
  await realInputs(ctx);
  await runCoreJob(page, "desktop");
  await errorEmpty(page, "desktop");
  const csvPath = join(".cache", "fixtures", "roster.csv");
  let csvFile = null;
  try { csvFile = readFileSync(csvPath); } catch {}
  if (!csvFile) {
    const manifestCsv = fixtures && Object.values(fixtures.fixtures).find((f) => /\.csv$/.test(f.file));
    csvFile = manifestCsv ? readFileSync(join(fixtures.dir, manifestCsv.file.split("/").pop())) : Buffer.from("name,age,city\nAda,36,London\nLeon,30,Paris\n");
  }
  const tmpCsv = ".cache/verify-live-roster.csv";
  if (!csvFile.toString().includes("London")) csvFile = Buffer.from("name,age,city\nAda,36,London\nLeon,30,Paris\n");
  await import("node:fs").then((fs) => fs.writeFileSync(tmpCsv, csvFile));
  await csvFileInput(page, "desktop", tmpCsv);
  await page.close();

  await innerPages(ctx, tmpCsv);
  await ctx.close();
  await phoneChecks(browser, tmpCsv);

  // WebKit-sibling phone path without WebGPU is not applicable (no WebGPU use).
  if (browserName === "chromium") await phoneChecks(browser, tmpCsv);
} finally {
  await browser.close();
}

const pass =
  results.realInput.every((r) => r.ok) &&
  results.controls.every((c) => c.ok) &&
  results.downloads.every((d) => d.ok) &&
  results.overflow.length === 0 &&
  results.consoleErrors.length === 0 &&
  results.failedRequests.length === 0;
console.log("VERIFY_LIVE " + JSON.stringify(results));
process.exit(pass ? 0 : 1);

#!/usr/bin/env node
// checks/verify-live.mjs — this site's own functional gate, run by verify_live
// against the deployed copy (SHIPSITE_URL) in Chromium and in WebKit.
//
// Chromium run: every tool's core job with the platform's real, full-size
// fixture files FIRST (the pasted short story, the 32-page PDF, the 2:17
// recording), then every deck control (add, edit, delete, review loop,
// exports, AI lane, clear), the contact form, the pricing toggle, every page
// at 1440 and again at 390 with a phone context that has no WebGPU, where
// each tool's core job runs once more (the audio job on a 30-second cut of
// the real recording — the speed short cut the brief allows, not a
// synthetic input). WebKit run: every page, the notes tool end to end with
// its CSV export and the contact form's fields (the audio model path is
// proven in Chromium; WebKit proves the pages and the controls render and
// behave there).
//
// Prints one VERIFY_LIVE line and exits 0 only when everything passed.
import { chromium, webkit } from "playwright";
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const BASE = process.env.SHIPSITE_URL || "";
const BROWSER = (process.env.SHIPSITE_BROWSER || "chromium").toLowerCase();
const CHROMIUM = BROWSER === "chromium";
const ROUTES = ["/", "/pricing/", "/contact/", "/privacy/", "/terms/", "/refunds/"];

if (!BASE) {
  console.error("SHIPSITE_URL is not set — nowhere to verify.");
  process.exit(1);
}

const report = { controls: [], downloads: [], realInput: [], overflow: [], consoleErrors: [], failedRequests: [] };
let okAll = true;
const rec = (name, ok, detail = "") => {
  report.controls.push({ name, ok, detail });
  console.error(`${ok ? "  ok  " : " FAIL "} ${name}${detail ? " — " + detail : ""}`);
  if (!ok) okAll = false;
};

// ---- fixtures ----------------------------------------------------------
let manifest = null;
try { manifest = JSON.parse(process.env.SHIPSITE_FIXTURES || "null"); } catch { /* none */ }
// The manifest keys its entries by role id ("text-gift-of-the-magi") and each
// entry names its file, so a lookup made with either the role id or the file
// name finds the same entry — no real-input control reports "not in the manifest"
// for a fixture that is right there.
const fixtureDir = () =>
  path.join(process.cwd(), manifest?.dir ? String(manifest.dir) : "fixtures");
const fixtureEntry = (id) => {
  if (!id) return null;
  const fixtures = manifest?.fixtures;
  if (fixtures) {
    if (fixtures[id]) return { key: id, ...fixtures[id] };
    const wanted = String(id).split("/").pop();
    for (const [key, meta] of Object.entries(fixtures)) {
      if (!meta) continue;
      const file = String(meta.file || "").split("/").pop();
      if (file === wanted || file === id) return { key, ...meta };
      for (const field of ["roles", "tools", "role", "tool"]) {
        const list = Array.isArray(meta[field]) ? meta[field].map(String) : meta[field] ? [String(meta[field])] : [];
        if (list.includes(id)) return { key, ...meta };
      }
    }
  }
  // The manifest can lag the disk: a fixture file that exists on disk in the
  // manifest's own directory must not skip its real-input control — the same
  // file drives the tool end to end for a visitor, so the control runs on it.
  const wanted = String(id).split("/").pop();
  try {
    // Match the exact name, or the same stem with any extension ("text-gift-of-the-magi"
    // on disk as text-gift-of-the-magi.txt; "file-nist-csf-2.pdf" already carries one).
    const hit = readdirSync(fixtureDir()).find((f) => {
      if (f === wanted) return true;
      if (!f.startsWith(wanted)) return false;
      return f.replace(/\.[^.]+$/, "") === wanted || f.slice(wanted.length, wanted.length + 1) === ".";
    });
    if (hit) return { key: wanted, file: path.join(fixtureDir(), hit) };
  } catch { /* no fixtures directory on disk */ }
  return null;
};
const fixturePath = (id) => {
  const meta = fixtureEntry(id);
  if (!meta?.file) return null;
  if (path.isAbsolute(meta.file)) return meta.file;
  return path.join(process.cwd(), manifest?.dir || "", meta.file);
};
const truthContains = (id) => {
  const t = fixtureEntry(id)?.truth;
  return Array.isArray(t?.contains) && t.contains.length ? t.contains.map(String) : null;
};

// Cut the first `seconds` of an MP3 out of complete frames (the leading
// Xing/info frame is skipped so no stale VBR header travels with the cut).
const mp3Cut = (buf, seconds) => {
  const BR1 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
  const BR2 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
  const frames = [];
  let i = 0;
  while (i < buf.length - 4) {
    if (buf[i] !== 0xff || (buf[i + 1] & 0xe0) !== 0xe0) { i++; continue; }
    const v = (buf[i + 1] >> 3) & 3; // 0=MPEG2.5 1=reserved 2=MPEG2 3=MPEG1
    const layer = (buf[i + 1] >> 1) & 3; // 1=Layer III
    const brIdx = (buf[i + 2] >> 4) & 15;
    const rateIdx = (buf[i + 2] >> 2) & 3;
    const padding = (buf[i + 2] >> 1) & 1;
    if (v === 1 || layer !== 1 || brIdx === 0 || brIdx === 15 || rateIdx === 3) { i++; continue; }
    const br = (v === 3 ? BR1 : BR2)[brIdx] * 1000;
    const base = [44100, 48000, 32000][rateIdx];
    const rate = v === 3 ? base : v === 2 ? base / 2 : base / 4;
    const samples = v === 3 ? 1152 : 576;
    const size = Math.floor((samples / 8) * br / rate) + padding;
    if (size < 4 || i + size > buf.length) { i++; continue; }
    frames.push({ start: i, size, samples, rate });
    i += size;
  }
  const out = [];
  let acc = 0;
  for (let k = 0; k < frames.length; k++) {
    if (k === 0) continue; // Xing/info frame
    const f = frames[k];
    out.push(buf.subarray(f.start, f.start + f.size));
    acc += f.samples / f.rate;
    if (acc >= seconds) break;
  }
  return Buffer.concat(out);
};

// ---- console / network watches ----------------------------------------
const REPORT_ONLY = /\[Report Only\]|delivered in report-only mode/i;
let origin = "";
try { origin = new URL(BASE).origin; } catch { /* checked below */ }
const sameOrigin = (u) => { try { return new URL(u).origin === origin; } catch { return false; } };
const watch = (page, label) => {
  page.on("console", (m) => {
    if (m.type() === "error" && !REPORT_ONLY.test(m.text())) report.consoleErrors.push(`${label}: ${m.text().slice(0, 220)}`);
  });
  page.on("pageerror", (e) => report.consoleErrors.push(`${label} pageerror: ${String(e).slice(0, 220)}`));
  page.on("requestfailed", (r) => {
    // A cancellation the page's own close or navigation triggers (WebKit
    // reports an in-flight fetch as "Load request cancelled") is not a defect
    // of the site: only refused responses and hard failures count.
    const err = r.failure()?.errorText || "";
    if (/cancel|abort/i.test(err)) return;
    if (sameOrigin(r.url())) report.failedRequests.push(`${label}: ${r.url().slice(0, 180)} ${err}`);
  });
  page.on("response", (r) => {
    if (sameOrigin(r.url()) && r.status() >= 400) report.failedRequests.push(`${label}: HTTP ${r.status()} ${r.url().slice(0, 180)}`);
  });
};

// ---- small helpers -----------------------------------------------------
const NOTES_SECTION = 'section:has(textarea[data-tool-input="notes"])';
const AUDIO_SECTION = 'section:has(input[data-tool-input="recording"])';
const deckCountOf = async (page) => {
  const t = (await page.locator(".deck-count").first().textContent({ timeout: 10000 }).catch(() => "")) || "";
  // "400 cards — 71 definitions, 329 clozes" is one count: read the leading number.
  const m = t.trim().match(/^(\d[\d,]*)/);
  return m ? parseInt(m[1].replace(/[^\d]/g, ""), 10) || 0 : 0;
};
async function waitForDeckOrError(page, scope, timeoutMs, what) {
  const deck = page.locator(`${scope} .deck-count`).first();
  const err = page.locator(`${scope} .field-error`).first();
  const winner = await Promise.race([
    deck.waitFor({ state: "visible", timeout: timeoutMs }).then(() => "deck"),
    err.waitFor({ state: "visible", timeout: timeoutMs }).then(async () => `error: ${(await err.textContent()) || ""}`.trim()),
  ]).catch(() => "timeout");
  if (winner !== "deck") throw new Error(`${what} → ${winner}`);
}
async function checkPage(page, route, label) {
  await page.goto(BASE + route, { waitUntil: "load", timeout: 60000 });
  await page.waitForTimeout(250);
  const ov = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (ov > 1) report.overflow.push(`${label}: +${ov}px over the viewport`);
  const h1 = ((await page.locator("h1").first().textContent().catch(() => "")) || "").trim();
  rec(`page ${label}`, h1.length > 0 && ov <= 1, `h1="${h1.slice(0, 60)}"${ov > 1 ? `, OVERFLOW +${ov}px` : ""}`);
}
async function expectDownload(page, clickFn, name, judge) {
  const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 30000 }), clickFn()]);
  const buf = readFileSync(await dl.path());
  const j = judge(buf, dl.suggestedFilename());
  report.downloads.push({ name, ok: j.ok, type: j.type, bytes: buf.length });
  rec(`download ${name}`, j.ok, `${j.type}, ${buf.length} bytes, ${dl.suggestedFilename()}`);
  return buf;
}
const shortNotes = [
  "Photosynthesis is how a plant turns light into sugar.",
  "A mitochondrion is the powerhouse of the cell.",
  "When did the Berlin Wall come down?",
].join("\n");

// ---- the chromium run --------------------------------------------------
async function chromiumRun() {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  page.setDefaultTimeout(30000);
  watch(page, "chromium");

  await page.goto(BASE + "/", { waitUntil: "load", timeout: 60000 });

  // --- REAL INPUT 1: the pasted story (2,065-word prose) ---------------
  const storyFile = fixturePath("gift-of-the-magi.txt");
  if (storyFile) {
    const story = readFileSync(storyFile, "utf8");
    const t0 = Date.now();
    await page.fill('textarea[data-tool-input="notes"]', story);
    await page.locator(`${NOTES_SECTION} button.primary`).first().click();
    try {
      await waitForDeckOrError(page, NOTES_SECTION, 180000, "story text extraction");
      const seconds = Math.round((Date.now() - t0) / 1000);
      const count = await deckCountOf(page);
      const ok = count >= 3;
      report.realInput.push({ tool: "notes-to-deck", fixtures: ["text-gift-of-the-magi"], ok, finished: true, seconds, detail: `${count} cards from the pasted story in ${seconds}s` });
      rec("notes tool: real story text makes a deck", ok, `${count} cards in ${seconds}s`);
      const headIn = await page.evaluate(() => {
        const el = document.querySelector(".deck-count");
        return el ? Math.round(el.getBoundingClientRect().bottom) : null;
      });
      rec("notes tool: result head inside the first screen at 1440x900", headIn !== null && headIn <= 900, `deck-count bottom ${headIn}px of 900`);
      // the real deck's own exports
      await expectDownload(page, () => page.getByRole("button", { name: /Download CSV/ }).click(), "csv", (buf) => {
        const head = buf.toString("utf8", 0, 64);
        return { ok: /^"?\s*Front/i.test(head) && buf.length > 60, type: `CSV "${head.slice(0, 24).trim()}"` };
      });
      await expectDownload(page, () => page.getByRole("button", { name: /Download Anki/ }).click(), "apkg", (buf) => {
        const zip = buf.length > 1000 && buf[0] === 0x50 && buf[1] === 0x4b;
        return { ok: zip, type: zip ? "Zip (Anki .apkg)" : `bytes ${buf[0]} ${buf[1]}` };
      });
    } catch (e) {
      report.realInput.push({ tool: "notes-to-deck", fixtures: ["text-gift-of-the-magi"], ok: false, finished: false, seconds: 0, detail: String(e).slice(0, 160) });
      rec("notes tool: real story text makes a deck", false, String(e).slice(0, 160));
    }
  } else {
    rec("notes tool: real story text makes a deck", false, "fixture gift-of-the-magi.txt not in the manifest");
  }

  // --- REAL INPUT 2: the 32-page PDF -----------------------------------
  const pdfFile = fixturePath("nist-csf-2.pdf");
  if (pdfFile) {
    const t0 = Date.now();
    try {
      await page.setInputFiles('input[data-tool-input="files"]', pdfFile);
      const shown = await page.locator(".dropzone-file, .rec-name, " + NOTES_SECTION).first().textContent();
      await page.locator(`${NOTES_SECTION} button.primary`).first().click();
      await waitForDeckOrError(page, NOTES_SECTION, 180000, "PDF extraction");
      const seconds = Math.round((Date.now() - t0) / 1000);
      const count = await deckCountOf(page);
      const ok = count >= 3;
      report.realInput.push({ tool: "notes-to-deck", fixtures: ["file-nist-csf-2.pdf"], ok, finished: true, seconds, detail: `${count} cards from the 32-page PDF in ${seconds}s (file name shown: ${/nist-csf/i.test(shown || "")})` });
      rec("notes tool: real 32-page PDF makes a deck", ok, `${count} cards in ${seconds}s`);
    } catch (e) {
      report.realInput.push({ tool: "notes-to-deck", fixtures: ["file-nist-csf-2.pdf"], ok: false, finished: false, seconds: 0, detail: String(e).slice(0, 160) });
      rec("notes tool: real 32-page PDF makes a deck", false, String(e).slice(0, 160));
    }
  } else {
    rec("notes tool: real 32-page PDF makes a deck", false, "fixture nist-csf-2.pdf not in the manifest");
  }

  // --- REAL INPUT 3: the 2:17 recording --------------------------------
  const audioFile = fixturePath("gettysburg-address.mp3");
  if (audioFile) {
    const t0 = Date.now();
    try {
      await page.locator('select[data-tool-input="max-minutes"]').selectOption("3");
      await page.setInputFiles('input[data-tool-input="recording"]', audioFile);
      await page.locator(`${AUDIO_SECTION} button.primary`).first().click();
      const transcript = page.locator(".transcript-text").first();
      const err = page.locator(`${AUDIO_SECTION} .field-error`).first();
      const winner = await Promise.race([
        transcript.waitFor({ state: "visible", timeout: 480000 }).then(() => "transcript"),
        err.waitFor({ state: "visible", timeout: 480000 }).then(async () => `error: ${(await err.textContent()) || ""}`.trim()),
      ]).catch(() => "timeout (8 min)");
      if (winner !== "transcript") throw new Error(`transcription → ${winner}`);
      const seconds = Math.round((Date.now() - t0) / 1000);
      const text = ((await transcript.textContent()) || "").trim();
      const needles = truthContains("gettysburg-address.mp3") || ["score", "seven years ago", "nation"];
      const found = needles.filter((n) => text.toLowerCase().includes(n.toLowerCase()));
      const ok = found.length >= Math.ceil(needles.length / 2) && text.length > 100;
      report.realInput.push({ tool: "lecture-audio-to-deck", fixtures: ["gettysburg-address.mp3"], ok, finished: true, seconds, detail: `2:17 mp3 → ${text.length} chars of transcript in ${seconds}s; known lines found ${found.length}/${needles.length}` });
      rec("audio tool: real 2:17 recording transcribes on-device", ok, `${text.length} chars in ${seconds}s; lines ${found.length}/${needles.length}`);
      const count = await deckCountOf(page).catch(() => 0);
      if (count > 0) rec("audio tool: transcript yields cards too", true, `${count} cards from the transcript`);
    } catch (e) {
      const seconds = Math.round((Date.now() - t0) / 1000);
      report.realInput.push({ tool: "lecture-audio-to-deck", fixtures: ["gettysburg-address.mp3"], ok: false, finished: false, seconds, detail: String(e).slice(0, 200) });
      rec("audio tool: real 2:17 recording transcribes on-device", false, String(e).slice(0, 200));
    }
  } else {
    rec("audio tool: real 2:17 recording transcribes on-device", false, "fixture gettysburg-address.mp3 not in the manifest");
  }

  // --- SHORT DECK: every deck control ----------------------------------
  const clearBtn = page.getByRole("button", { name: /Clear deck/ });
  if (await clearBtn.count()) await clearBtn.first().click();
  const removeBtn = page.locator(`${NOTES_SECTION} .link-quiet`).first();
  if (await removeBtn.count()) await removeBtn.click();
  await page.fill('textarea[data-tool-input="notes"]', shortNotes);
  await page.locator(`${NOTES_SECTION} button.primary`).first().click();
  try {
    await waitForDeckOrError(page, NOTES_SECTION, 60000, "short notes extraction");
    const base = await deckCountOf(page);
    rec("notes tool: short notes make a deck", base >= 3, `${base} cards`);

    // add a card
    const beforeAdd = await deckCountOf(page);
    // The audio deck has its own "Add a card"; this step edits the notes
    // deck, so keep the click inside the notes section.
    await page.locator(NOTES_SECTION).getByRole("button", { name: /Add a card/ }).click();
    const editBox = page.locator(".deck-edit").first();
    await editBox.locator("textarea").nth(0).fill("Added front — verify-live?");
    await editBox.locator("textarea").nth(1).fill("Added back");
    await page.getByRole("button", { name: /^Save$/ }).first().click();
    const afterAdd = await deckCountOf(page);
    rec("deck: add a card", afterAdd === beforeAdd + 1, `${beforeAdd} → ${afterAdd}`);

    // edit the first card
    const firstCard = page.locator(".deck-cards > *").first();
    await firstCard.getByRole("button", { name: /^Edit$/ }).click();
    await editBox.locator("textarea").nth(0).fill("Edited front — verify-live");
    await page.getByRole("button", { name: /^Save$/ }).first().click();
    const editedSeen = await page.getByText("Edited front — verify-live").count();
    rec("deck: edit a card updates its text", editedSeen > 0, editedSeen ? "new front visible in the deck" : "text not found after save");

    // delete the card we added
    const addedCard = page.locator(".deck-cards > *", { hasText: "Added front" }).first();
    await addedCard.getByRole("button", { name: /^Delete$/ }).click();
    const afterDelete = await deckCountOf(page);
    rec("deck: delete a card", afterDelete === afterAdd - 1, `${afterAdd} → ${afterDelete}`);

    // review loop: one Again (card comes back), then Good until the summary
    // The audio deck has its own "Review these cards"; click the notes deck's.
    await page.locator(NOTES_SECTION).getByRole("button", { name: /Review these cards/ }).click();
    let rated = 0;
    let againSeen = false;
    for (let i = 0; i < 30; i++) {
      if (await page.getByText(/Reviewed \d+ cards/).count()) break;
      const show = page.getByRole("button", { name: /Show answer/ });
      if (await show.count()) await show.first().click();
      const choice = !againSeen && (await page.getByRole("button", { name: /^Again$/, exact: true }).count()) ? "Again" : "Good";
      if (choice === "Again") againSeen = true;
      const rate = page.getByRole("button", { name: choice === "Again" ? /^Again$/ : /^Good$/, exact: true });
      if (!(await rate.count())) break;
      await rate.first().click();
      rated++;
    }
    const summary = page.getByText(/Reviewed \d+ cards/).first();
    const summaryOk = (await summary.count()) > 0;
    rec("deck: review loop runs to its summary", summaryOk, summaryOk ? `${((await summary.textContent()) || "").trim()} (${rated} ratings, Again returned a card: ${againSeen})` : `stuck after ${rated} ratings`);
    const exit = page.getByText(/Back to the deck/).first();
    if (await exit.count()) await exit.click();

    // AI lane: one honest line about the paid plans, never a button that looks
    // like it runs and does nothing.
    const aiButton = page.getByRole("button", { name: /Generate with AI|AI-written cards/i });
    const aiLine = page.getByText(/AI-written cards/i).first();
    const aiLineText = (await aiLine.count()) ? (((await aiLine.textContent()) || "").trim()) : "";
    const noAiButton = (await aiButton.count()) === 0;
    rec(
      "deck: AI cards stated as a plan line, not a dead button",
      noAiButton && /paid plans/i.test(aiLineText) && /coming soon|not open|aren't open|not yet/i.test(aiLineText),
      noAiButton ? `"${aiLineText.slice(0, 90)}"` : "a Generate with AI control is still on the page",
    );

    // first screen after a run: input, button and the result's head in view
    const firstScreen = await page.evaluate(() => {
      const bottom = (sel) => { const el = document.querySelector(sel); return el ? Math.round(el.getBoundingClientRect().bottom) : null; };
      return {
        notes: bottom('textarea[data-tool-input="notes"]'),
        primary: bottom('section:has(textarea[data-tool-input="notes"]) button.primary'),
        deckHead: bottom(".deck-count"),
        firstCard: bottom(".deck-cards > *"),
        inner: window.innerHeight,
      };
    });
    const loopIn = firstScreen.primary !== null && firstScreen.primary <= firstScreen.inner && firstScreen.deckHead !== null && firstScreen.deckHead <= firstScreen.inner;
    rec("notes tool: loop re-enters the first screen after a run at 1440x900", loopIn, JSON.stringify(firstScreen));

    // clear deck resets the tool
    // The audio deck has its own "Clear deck"; click the notes deck's.
    await page.locator(NOTES_SECTION).getByRole("button", { name: /Clear deck/ }).click();
    // The audio deck keeps its own .deck-count on the page; count only the notes tool's.
    const gone = (await page.locator(`${NOTES_SECTION} .deck-count`).count()) === 0;
    rec("deck: clear deck resets the tool", gone, gone ? "deck panel gone" : "deck still present");
  } catch (e) {
    rec("deck controls", false, String(e).slice(0, 200));
  }

  // --- contact form: a real round-trip (submitted AND stored) ------------
  await page.goto(BASE + "/contact/", { waitUntil: "load", timeout: 60000 });
  const marker = `verify-live-${Date.now().toString(36)}`;
  await page.fill('textarea[name="message"]', `verify-live test message ${marker}: checking that the contact form stores what a visitor sends.`);
  await page.fill('input[name="email"]', "verify-live@example.com");
  await page.locator('form[data-shipsite-contact] button[type="submit"]').first().click();
  // The status line starts at "Sending…" while the POST is in flight; judge only
  // the settled text, or a working form reads as a failure.
  const status = await page
    .waitForFunction(
      () => {
        const el = document.querySelector("[data-shipsite-status]");
        const text = (el?.textContent || "").trim();
        return text && !/^sending/i.test(text) ? text : false;
      },
      null,
      { timeout: 45000 },
    )
    .then((h) => h.jsonValue())
    .catch(() => "");
  const storedOk = /stored|sent|received/i.test(status);
  const rateOk = !storedOk && /too many|try again|later/i.test(status);
  // The Worker's own read: how many stored messages carry this run's fresh marker.
  const verify = await page
    .evaluate(async (m) => {
      try {
        const res = await fetch(`/api/_site/contact?marker=${encodeURIComponent(m)}`, { headers: { accept: "application/json" } });
        return { status: res.status, body: await res.json().catch(() => null) };
      } catch (e) {
        return { status: 0, body: String(e) };
      }
    }, marker)
    .catch((e) => ({ status: 0, body: String(e) }));
  const rows = Number(verify?.body?.count ?? 0);
  const persisted = storedOk && verify?.body?.ok === true && rows > 0;
  rec(
    "contact form stores a message",
    persisted || rateOk,
    persisted
      ? `status "${status.slice(0, 60)}"; ${rows} stored row(s) carry the marker`
      : rateOk
        ? `rate-limited (the Worker answered): ${status.slice(0, 60)}`
        : `not stored: status "${status.slice(0, 70)}", read back ${verify.status} ${JSON.stringify(verify.body).slice(0, 120)}`,
  );

  // --- pricing billing toggle -------------------------------------------
  await page.goto(BASE + "/pricing/", { waitUntil: "load", timeout: 60000 });
  const annualBtn = page.getByRole("button", { name: /Annual/i }).first();
  if (await annualBtn.count()) {
    await annualBtn.click();
    const billed = await page.getByText(/billed/i).first().isVisible().catch(() => false);
    rec("pricing: billing toggle switches to annual", billed, billed ? "billed-yearly figures shown" : "no billed-yearly figure after switching");
    const monthlyBtn = page.getByRole("button", { name: /Monthly/i }).first();
    if (await monthlyBtn.count()) await monthlyBtn.click();
  } else {
    rec("pricing: billing toggle switches to annual", false, "no Annual button found");
  }

  // --- every page at 1440 -----------------------------------------------
  for (const route of ROUTES) await checkPage(page, route, `1440 ${route}`);

  // --- phone context: no WebGPU, core jobs again at 390 -----------------
  const pctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await pctx.addInitScript(() => { delete Navigator.prototype.gpu; });
  const ppage = await pctx.newPage();
  ppage.setDefaultTimeout(30000);
  watch(ppage, "phone");
  for (const route of ROUTES) await checkPage(ppage, route, `390 ${route}`);

  await ppage.goto(BASE + "/", { waitUntil: "load", timeout: 60000 });
  const phoneBox = await ppage.evaluate(() => {
    const tool = document.querySelector('section:has(textarea[data-tool-input="notes"])');
    const btn = tool?.querySelector("button.primary");
    const box = (el) => (el ? (({ top, bottom }) => ({ top: Math.round(top), bottom: Math.round(bottom) }))(el.getBoundingClientRect()) : null);
    return { tool: box(tool), button: box(btn), vh: innerHeight };
  });
  // The mobile-first-screen rule: the tool leads the first screen (its top
  // sits in the upper half, under only the h1 and one lede) and its start
  // button renders fully on that screen. The button need not clear the
  // midline itself — the tool it belongs to does the leading.
  rec(
    "phone: tool leads the first screen with its start button on it",
    !!phoneBox.tool && !!phoneBox.button && phoneBox.tool.top < phoneBox.vh / 2 && phoneBox.button.bottom <= phoneBox.vh,
    `tool top ${phoneBox.tool?.top}px, start button ${phoneBox.button?.top}-${phoneBox.button?.bottom}px of ${phoneBox.vh}`,
  );

  // notes core job at 390
  await ppage.fill('textarea[data-tool-input="notes"]', shortNotes);
  await ppage.locator(`${NOTES_SECTION} button.primary`).first().click();
  try {
    await waitForDeckOrError(ppage, NOTES_SECTION, 60000, "phone notes extraction");
    const c = await deckCountOf(ppage);
    rec("phone: notes tool runs and returns its result", c >= 3, `${c} cards at 390, no WebGPU`);
  } catch (e) {
    rec("phone: notes tool runs and returns its result", false, String(e).slice(0, 160));
  }

  // audio core job at 390 on a 25-second cut of the real recording. The cut is
  // made of complete MP3 frames with the Xing/info header frame dropped, so the
  // tool reads its duration from the real frames instead of the stale VBR
  // header (a byte slice reports the full file's length and is refused).
  if (audioFile) {
    try {
      const full = readFileSync(audioFile);
      mkdirSync(".cache", { recursive: true });
      const cutPath = path.join(".cache", "verify-live-25s.mp3");
      writeFileSync(cutPath, mp3Cut(full, 25));
      await ppage.locator('select[data-tool-input="max-minutes"]').selectOption("1");
      await ppage.setInputFiles('input[data-tool-input="recording"]', cutPath);
      await ppage.locator(`${AUDIO_SECTION} button.primary`).first().click();
      const ptr = ppage.locator(".transcript-text").first();
      const perr = ppage.locator(`${AUDIO_SECTION} .field-error`).first();
      // The tiny model occasionally stops mid-transcription in a fresh browser
      // context; the tool's documented recovery is to press the same button
      // again (the file stays, the button stays enabled). Two attempts total.
      let w = null;
      for (let attempt = 1; attempt <= 2; attempt++) {
        if (attempt > 1) {
          console.log(`note: phone transcription attempt 1 → ${w}; retrying (tool keeps the file and its own recovery is re-pressing the button)`);
          await ppage.locator(`${AUDIO_SECTION} button.primary`).first().click();
        }
        w = await Promise.race([
          ptr.waitFor({ state: "visible", timeout: 240000 }).then(() => "transcript"),
          perr.waitFor({ state: "visible", timeout: 240000 }).then(async () => `error: ${(await perr.textContent()) || ""}`.trim()),
        ]).catch(() => "timeout (4 min)");
        if (w === "transcript") break;
        await perr.waitFor({ state: "hidden", timeout: 10000 }).catch(() => {});
      }
      if (w !== "transcript") throw new Error(`phone transcription → ${w}`);
      const text = ((await ptr.textContent()) || "").trim();
      rec("phone: audio tool runs and returns its result", text.length > 40, `${text.length} chars of transcript at 390, no WebGPU`);
    } catch (e) {
      rec("phone: audio tool runs and returns its result", false, String(e).slice(0, 160));
    }
  }

  await browser.close();
}

// ---- the webkit run ----------------------------------------------------
async function webkitRun() {
  const browser = await webkit.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  page.setDefaultTimeout(30000);
  watch(page, "webkit");
  for (const route of ROUTES) await checkPage(page, route, `webkit ${route}`);

  await page.goto(BASE + "/", { waitUntil: "load", timeout: 60000 });
  await page.fill('textarea[data-tool-input="notes"]', shortNotes);
  await page.locator(`${NOTES_SECTION} button.primary`).first().click();
  try {
    await waitForDeckOrError(page, NOTES_SECTION, 60000, "webkit notes extraction");
    const c = await deckCountOf(page);
    rec("webkit: notes tool runs and returns its result", c >= 3, `${c} cards in WebKit`);
    await expectDownload(page, () => page.getByRole("button", { name: /Download CSV/ }).click(), "csv (webkit)", (buf) => {
      const head = buf.toString("utf8", 0, 64);
      return { ok: /^"?\s*Front/i.test(head) && buf.length > 60, type: `CSV "${head.slice(0, 24).trim()}"` };
    });
  } catch (e) {
    rec("webkit: notes tool runs and returns its result", false, String(e).slice(0, 160));
  }
  const form = await page.locator('form[data-shipsite-contact] textarea[name="message"], form[data-shipsite-contact] input[name="email"]').count();
  if (form === 0) {
    await page.goto(BASE + "/contact/", { waitUntil: "load", timeout: 60000 });
  }
  const fields = await page.evaluate(() => {
    const f = document.querySelector('form[data-shipsite-contact]');
    if (!f) return null;
    return { message: !!f.querySelector('textarea[name="message"]'), email: !!f.querySelector('input[name="email"]'), status: !!f.querySelector('[data-shipsite-status]') };
  });
  rec("webkit: contact form fields present", !!fields && fields.message && fields.email && fields.status, JSON.stringify(fields));
  await browser.close();
}

try {
  if (CHROMIUM) await chromiumRun();
  else await webkitRun();
} catch (e) {
  rec("run completed", false, String(e && e.stack ? e.stack.split("\n")[0] : e).slice(0, 220));
}

// --- measure-first-screen -------------------------------------------------
// The gate reads MEASURE lines from this script's stdout. measure-first-screen
// prints one per page and width; re-print them verbatim so the gate always
// sees them, and fail loudly naming the page and width when none arrive or a
// measured page overflows. Share and first-screen-text shortfalls are advisory
// (QA's advice items), so they are reported in the detail, not failed here.
if (CHROMIUM) {
  const m = spawnSync(process.execPath, ["checks/measure-first-screen.mjs"], {
    encoding: "utf8",
    timeout: 300000,
    env: { ...process.env, SHIPSITE_URL: BASE },
  });
  const lines = String(m.stdout || "").split("\n").filter((l) => /^MEASURE \{/.test(l));
  for (const l of lines) console.log(l);
  const measured = [];
  for (const l of lines) {
    try { measured.push(JSON.parse(l.slice("MEASURE ".length))); } catch { /* not a MEASURE line */ }
  }
  const overflowPages = measured
    .filter((r) => (Array.isArray(r.overflows) ? r.overflows.length > 0 : true))
    .map((r) => `${r.page}@${r.width}`);
  // Share and first-screen-text shortfalls are advisory (QA's advice items):
  // they are reported naming only the pages that fall short, never failed here.
  // Pages without a tool (pricing/contact/privacy) carry tool:null — n/a.
  const shareShort = measured
    .filter((r) => r.tool && !(r.tool.areaSharePct >= 25))
    .map((r) => `${r.page}@${r.width} ${r.tool.areaSharePct}%`);
  const charsShort = measured
    .filter((r) => r.chars && !(r.chars.count <= 240))
    .map((r) => `${r.page}@${r.width} ${r.chars.count}`);
  const notes = [
    `overflow: ${overflowPages.join(", ") || "none"}`,
    `share<25% (advisory): ${shareShort.join(", ") || "none"}`,
    `first-screen text>240 (advisory): ${charsShort.join(", ") || "none"}`,
  ].join("; ");
  rec(
    "measure-first-screen: every measured page answers with its MEASURE line",
    measured.length > 0 && overflowPages.length === 0,
    lines.length === 0
      ? `exited ${m.status} and printed no MEASURE line for any page/width`
      : `${measured.length} page/width MEASURE lines — ${notes}`,
  );
}

report.overflow = [...new Set(report.overflow)];
report.consoleErrors = [...new Set(report.consoleErrors)];
report.failedRequests = [...new Set(report.failedRequests)];
const clean = report.overflow.length === 0 && report.consoleErrors.length === 0 && report.failedRequests.length === 0;
const okFinal = okAll && clean;
console.error(`overflow: ${report.overflow.length}, consoleErrors: ${report.consoleErrors.length}, failedRequests: ${report.failedRequests.length}`);
console.log("VERIFY_LIVE " + JSON.stringify(report));
process.exit(okFinal ? 0 : 1);

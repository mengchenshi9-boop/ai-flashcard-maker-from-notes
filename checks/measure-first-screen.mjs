// Measurement: overflow at 320/390/1440, the recipe CSS actually reaching the
// page, the header's contrast inputs, nav link boxes, and the tool's share of
// the first screen. Runs against SHIPSITE_URL when set (deployed copy),
// otherwise serves dist/ locally.
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { join, extname } from "node:path";
import { chromium } from "playwright";

const deployed = process.env.SHIPSITE_URL;
const port = 4603;
const MIME = {
  ".html": "text/html", ".css": "text/css", ".js": "text/javascript",
  ".mjs": "text/javascript", ".json": "application/json", ".png": "image/png",
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp",
  ".avif": "image/avif", ".gif": "image/gif", ".svg": "image/svg+xml",
  ".txt": "text/plain", ".xml": "application/xml", ".woff2": "font/woff2",
  ".pdf": "application/pdf",
};

let server = null;
let base = deployed;
if (!base) {
  server = createServer(async (req, res) => {
    try {
      let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
      let file = join("dist", p);
      let s = await stat(file).catch(() => null);
      if ((!s || s.isDirectory()) && p.endsWith("/")) {
        file = join("dist", p, "index.html");
        s = await stat(file).catch(() => null);
      }
      if (!s) { file = join("dist", p + ".html"); s = await stat(file).catch(() => null); }
      if (!s || s.isDirectory()) { res.writeHead(404); res.end("not found"); return; }
      const data = await readFile(file);
      res.writeHead(200, { "content-type": MIME[extname(file).toLowerCase()] || "application/octet-stream" });
      res.end(data);
    } catch { res.writeHead(500); res.end("err"); }
  });
  await new Promise((r) => server.listen(port, r));
  base = `http://localhost:${port}`;
}

const browser = await chromium.launch();
const pages = [
  ["/", 1440, 900], ["/", 390, 844], ["/pricing/", 320, 700],
  ["/contact/", 390, 844], ["/privacy/", 390, 844],
];
const results = [];

for (const [path, width, height] of pages) {
  const page = await browser.newPage({ viewport: { width, height } });
  await page
    .goto(`${base}${path}`, { waitUntil: "networkidle", timeout: 30000 })
    .catch((e) => console.log("NAV-FAIL", path, e.message));
  const info = await page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const label = (el) => {
      let s = el.tagName.toLowerCase();
      if (el.id) s += "#" + el.id;
      const c = (el.getAttribute("class") || "").trim();
      if (c) s += "." + c.split(/\s+/).slice(0, 2).join(".");
      return s;
    };
    const out = { vw, pageScrollW: document.documentElement.scrollWidth, overflows: [], boxes: {}, header: null, navBoxes: [], cssHref: null, tool: null, chars: null };
    const scrollable = (el) => {
      for (let n = el; n && n !== document.body; n = n.parentElement) {
        const o = getComputedStyle(n).overflowX;
        if (o === "auto" || o === "scroll" || o === "hidden") return true;
      }
      return false;
    };
    for (const el of document.querySelectorAll("body *")) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && (r.right > vw + 1 || r.left < -1) && !scrollable(el)) {
        out.overflows.push(`${label(el)} w${Math.round(r.width)} r${Math.round(r.right)}`);
      }
    }
    for (const [name, sel] of [["h1", ".stage h1, .stage-pad h1"], ["lede", ".stage .lede, .stage-pad .lede"], ["toolCard", ".tool-card"], ["textarea", ".tool-card textarea"], ["primary", ".tool-card .btn--primary"], ["dropzone", ".tool-card .dropzone"], ["deckScroll", ".deck-scroll"]]) {
      const el = document.querySelector(sel);
      if (el) { const r = el.getBoundingClientRect(); out.boxes[name] = `${Math.round(r.top)}-${Math.round(r.bottom)} w${Math.round(r.width)}`; }
    }
    const header = document.querySelector(".site-header");
    if (header) {
      out.header = getComputedStyle(header).backgroundColor + " text:" + getComputedStyle(header).color;
    }
    for (const a of document.querySelectorAll(".site-nav a, .brand")) {
      const r = a.getBoundingClientRect();
      out.navBoxes.push(
        `${(a.textContent || "").trim().slice(0, 16) || "[brand]"} ${Math.round(r.width)}x${Math.round(r.height)}`
      );
    }
    const link = document.querySelector('link[href*="recipe"]');
    if (link) out.cssHref = link.getAttribute("href");
    const tool = document.querySelector("[data-capability='notes-to-deck']");
    if (tool) {
      const r = tool.getBoundingClientRect();
      out.tool = {
        top: Math.round(r.top), bottom: Math.round(r.bottom),
        w: Math.round(r.width), h: Math.round(r.height),
        areaSharePct: Math.round(((r.width * r.height) / (innerWidth * innerHeight)) * 1000) / 10,
      };
      let chars = 0;
      const parts = [];
      const stage = document.querySelector(".stage");
      if (stage) {
        const walker = document.createTreeWalker(stage, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
          const node = walker.currentNode;
          const t = node.textContent.replace(/\s+/g, " ").trim();
          if (!t) continue;
          const el = node.parentElement;
          if (!el || el.closest("textarea, h1, h2, h3, h4, label, button, figcaption")) continue;
          const cs = getComputedStyle(el);
          const range = document.createRange();
          range.selectNodeContents(node);
          const rect = range.getBoundingClientRect();
          if (
            rect.top >= 0 && rect.bottom <= r.bottom + 1 &&
            cs.display !== "none" && cs.visibility !== "hidden" &&
            parseFloat(cs.opacity) > 0.05
          ) {
            chars += t.length;
            parts.push(`${t.slice(0, 34)}…${t.length}`);
          }
        }
      }
      out.chars = { count: chars, parts: parts.slice(0, 8) };
    }
    return out;
  });
  if (info.cssHref) {
    info.cssHas = await page.evaluate(async (href) => {
      const css = await (await fetch(href)).text();
      return {
        vhi: css.includes("visually-hidden-input"),
        cmp: css.includes("compare-table"),
        drag: css.includes("dropzone--drag"),
        r66: css.includes("row-6-6"),
        r75: css.includes("row-7-5"),
        fpanel: css.includes("format-panel"),
        spad: css.includes("stage-pad"),
        segbtn: css.includes("seg-btn"),
        deckscroll: css.includes("deck-scroll"),
      };
    }, info.cssHref);
  }
  const overflowOk = info.overflows.length === 0 && info.pageScrollW <= info.vw + 1;
  const shareOk = !info.tool || info.tool.areaSharePct >= 25;
  const charsOk = !info.chars || info.chars.count <= 240;
  console.log(`MEASURE ${JSON.stringify({ name: `page${path}@${width}`, page: path, width, ok: overflowOk && shareOk && charsOk, ...info })}`);
  results.push({ path, width, overflowOk, shareOk, charsOk, overflows: info.overflows.length });
  await page.close();
}
await browser.close();
if (server) server.close();
console.log("MEASURE-SUMMARY", JSON.stringify(results));
process.exit(results.every((r) => r.overflowOk) ? 0 : 1);

import { copyFileSync, existsSync, mkdirSync } from "node:fs";

// Copies the two runtime engines the tools load on demand into public/, so
// they are served from this site's own origin (no third-party host at run
// time): pdf.js's worker for text-PDF reading, and sql.js's browser build for
// real .apkg export. Runs before every build; the copies are .gitignored.
const pdfWorker = "node_modules/pdfjs-dist/build/pdf.worker.min.mjs";
if (!existsSync(pdfWorker)) throw new Error("pdf.worker.min.mjs missing from pdfjs-dist");
mkdirSync("public/pdfjs", { recursive: true });
copyFileSync(pdfWorker, "public/pdfjs/pdf.worker.min.mjs");

// sql.js 1.13+ ships no separate -browser build: sql-wasm.js/.wasm ARE the
// browser build (asm.js/wasm with no Node fs dependency).
const sqlGlue = "node_modules/sql.js/dist/sql-wasm.js";
const sqlWasm = "node_modules/sql.js/dist/sql-wasm.wasm";
if (!existsSync(sqlGlue) || !existsSync(sqlWasm)) throw new Error("sql.js browser build missing");
mkdirSync("public/vendor", { recursive: true });
copyFileSync(sqlGlue, "public/vendor/sql-wasm-browser.js");
copyFileSync(sqlWasm, "public/vendor/sql-wasm-browser.wasm");

console.log("tool runtime assets prepared: pdf.js worker, sql.js wasm");

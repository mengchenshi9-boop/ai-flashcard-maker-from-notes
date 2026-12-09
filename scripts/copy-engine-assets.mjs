// Copies the two browser engines' runtime files the pages load at runtime
// into public/, next to what scripts/copy-pdf-assets.mjs writes:
//  - /pdfjs/pdf.worker.min.mjs   (pdf.js worker; without it PDF text
//    extraction falls back to a fake worker that 404s on the deploy)
//  - /vendor/sql-wasm-browser.js + /vendor/sql-wasm.wasm (sql.js, loaded on
//    the first .apkg export; lib/apkg.ts loads them from this origin)
// Runs as part of the site's prebuild (package.json). Fails loudly when a
// source file is missing so a broken export is caught at build time.
import { copyFileSync, existsSync, mkdirSync, statSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();

function mustCopy(from, to) {
  const source = join(root, from);
  if (!existsSync(source) || !statSync(source).isFile()) {
    throw new Error(`Missing engine file: ${from}`);
  }
  const target = join(root, to);
  mkdirSync(join(root, to, ".."), { recursive: true });
  copyFileSync(source, target);
  console.log(`copied ${from} -> ${to}`);
}

mustCopy(join("node_modules", "pdfjs-dist", "build", "pdf.worker.min.mjs"), join("public", "pdfjs", "pdf.worker.min.mjs"));
mustCopy(join("node_modules", "sql.js", "dist", "sql-wasm.js"), join("public", "vendor", "sql-wasm-browser.js"));
mustCopy(join("node_modules", "sql.js", "dist", "sql-wasm.wasm"), join("public", "vendor", "sql-wasm.wasm"));
mustCopy(join("node_modules", "sql.js", "dist", "sql-wasm-browser.wasm"), join("public", "vendor", "sql-wasm-browser.wasm"));

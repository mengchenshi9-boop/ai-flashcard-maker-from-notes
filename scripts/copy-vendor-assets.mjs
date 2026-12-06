// Copies the sql.js engine (glue script + wasm) into dist/vendor/ for the
// .apkg export (lib/apkg.ts loads /vendor/sql-wasm.js on first export).
import { mkdirSync, copyFileSync } from "node:fs";
import { dirname, join } from "node:path";

const distRoot = process.env.NEXT_DIST_DIR || "dist";
const outDir = join(distRoot, "vendor");
mkdirSync(outDir, { recursive: true });
const srcDir = join(process.cwd(), "node_modules", "sql.js", "dist");
for (const file of ["sql-wasm.js", "sql-wasm.wasm"]) {
  copyFileSync(join(srcDir, file), join(outDir, file));
  console.log("copied", file, "->", join(outDir, file));
}

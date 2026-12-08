// R1.2: fails when the JavaScript a first visit downloads is over budget.
// "First visit" means what dist/index.html loads before any lazy chunk: its module script plus
// every modulepreload link. Sizes are gzipped, in kB of 1000 bytes, the way Vite reports them.
//
// Usage: node scripts/check-size.mjs [--budget-kb <n>]   (run after `vite build`)
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// 260, not the usual 200: react-dom and Base UI alone are over half of what the file browser needs on its
// first render, and the beUI components on the first screen need motion's slim runtime (motion-dom) even with
// their animation features loaded lazily (see PERF.md and the spec's R1.2).
const DEFAULT_BUDGET_KB = 260;

const dist = join(dirname(fileURLToPath(import.meta.url)), "..", "dist");
const budgetArg = process.argv.indexOf("--budget-kb");
const budgetKb = budgetArg > -1 ? Number(process.argv[budgetArg + 1]) : DEFAULT_BUDGET_KB;

const html = readFileSync(join(dist, "index.html"), "utf8");
const urls = [
  ...html.matchAll(/<script[^>]+type="module"[^>]+src="([^"]+\.js)"/g),
  ...html.matchAll(/<link[^>]+rel="modulepreload"[^>]+href="([^"]+\.js)"/g),
].map((m) => m[1]);

if (urls.length === 0) {
  console.error("check-size: no module scripts found in dist/index.html. Run `vite build` first.");
  process.exit(1);
}

let totalBytes = 0;
for (const url of new Set(urls)) {
  const gz = gzipSync(readFileSync(join(dist, url.replace(/^\//, "")))).byteLength;
  totalBytes += gz;
  console.log(`${(gz / 1000).toFixed(2).padStart(8)} kB  ${url}`);
}

const totalKb = totalBytes / 1000;
console.log(`${totalKb.toFixed(2).padStart(8)} kB  first-load JS (gzipped), budget ${budgetKb} kB`);
if (totalKb > budgetKb) {
  console.error(`check-size: first-load JS is ${(totalKb - budgetKb).toFixed(2)} kB over budget.`);
  process.exit(1);
}

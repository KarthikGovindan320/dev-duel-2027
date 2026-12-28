import { readdirSync, readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
const root = "dist/web/assets/";
const html = readFileSync("dist/web/index.html", "utf8");
const totals = { entry: 0, js: 0, css: 0 };
for (const file of readdirSync(root)) {
  const bytes = gzipSync(readFileSync(root + file)).length;
  if (file.endsWith(".js")) {
    totals.js += bytes;
    if (html.includes(file)) totals.entry += bytes;
  }
  if (file.endsWith(".css")) totals.css += bytes;
}
for (const [key, limit] of Object.entries({
  entry: 80000,
  js: 95000,
  css: 12000,
})) {
  console.info(key, totals[key], limit, "gzip bytes");
  if (totals[key] > limit) process.exitCode = 1;
}

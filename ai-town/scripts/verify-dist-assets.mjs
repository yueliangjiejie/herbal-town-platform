import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const distDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../dist");
const indexPath = path.join(distDir, "index.html");

if (!fs.existsSync(indexPath)) {
  console.error(`Missing build entry: ${indexPath}`);
  process.exit(1);
}

const html = fs.readFileSync(indexPath, "utf8");
const references = [...html.matchAll(/(?:src|href)="([^"]+)"/g)]
  .map(([, reference]) => reference)
  .filter((reference) => reference.startsWith("/") && !reference.startsWith("//"))
  .map((reference) => reference.split(/[?#]/, 1)[0])
  .filter((reference) => reference.includes("/assets/") || reference.endsWith("/favicon.ico"));

const missing = references
  .map((reference) => {
    const assetMarker = "/assets/";
    const assetIndex = reference.indexOf(assetMarker);
    const relativePath = assetIndex >= 0
      ? path.join("assets", decodeURIComponent(reference.slice(assetIndex + assetMarker.length)))
      : "favicon.ico";
    return { reference, file: path.join(distDir, relativePath) };
  })
  .filter(({ file }) => !fs.existsSync(file));

if (missing.length > 0) {
  console.error("Build references missing files:");
  for (const { reference, file } of missing) {
    console.error(`- ${reference} -> ${file}`);
  }
  process.exit(1);
}

// These city packs are pending fact/rights review; Vite must never copy them to public output.
const pendingCities = ["fangchenggang", "guilin", "yulin"];
const leaked = pendingCities.flatMap((city) => ["json", "png"].flatMap((extension) =>
  ["", ".br", ".gz"].map((suffix) => path.join(distDir, "canvas-town", "cities", `${city}.${extension}${suffix}`))
)).filter((file) => fs.existsSync(file));
if (leaked.length > 0) {
  console.error("Pending city assets leaked into public build:", leaked);
  process.exit(1);
}

console.log(`Verified ${references.length} local build references in ${indexPath}`);

import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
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

const repoRoot = path.resolve(distDir, "../..");
const manifest = JSON.parse(fs.readFileSync(path.join(repoRoot, "knowledge/raw/manifests/city-map-candidates-2026-10-11.json"), "utf8"));
const selected = manifest.candidates.find((candidate) => candidate.path === manifest.guilin_preferred_candidate);
const previewImage = path.join(distDir, "canvas-town/guilin-preview/guilin-elephant-trunk.webp");
const previewPage = path.join(distDir, "canvas-town/guilin-preview/index.html");
const canvasPage = path.join(distDir, "canvas-town/index.html");
const sha256 = (file) => createHash("sha256").update(fs.readFileSync(file)).digest("hex");
if (!selected || !fs.existsSync(previewImage) || !fs.existsSync(previewPage) ||
    sha256(path.join(repoRoot, selected.path)) !== selected.sha256 ||
    sha256(previewImage) !== selected.public_derivative_sha256 ||
    !fs.readFileSync(previewPage, "utf8").includes('src="guilin-elephant-trunk.webp"') ||
    !fs.readFileSync(canvasPage, "utf8").includes('href="guilin-preview/"')) {
  console.error("Guilin preview does not match the user-selected gallery original or is not linked from Canvas Town");
  process.exit(1);
}

console.log(`Verified ${references.length} local build references in ${indexPath}`);

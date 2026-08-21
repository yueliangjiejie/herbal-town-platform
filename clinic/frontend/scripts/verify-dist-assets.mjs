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
  .filter((reference) => reference.includes("/assets/"));

const missing = references
  .map((reference) => {
    const assetIndex = reference.indexOf("/assets/");
    const relativePath = path.join("assets", decodeURIComponent(reference.slice(assetIndex + "/assets/".length)));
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

console.log(`Verified ${references.length} local build references in ${indexPath}`);

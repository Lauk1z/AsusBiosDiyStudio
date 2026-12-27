import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { parseBundle } from "./ui_bundle.mjs";

const [inputPath, outputDirectory, manifestPath] = process.argv.slice(2);
if (!inputPath || !outputDirectory) {
  console.error("Usage: node unpack_asus_ui_bundle.mjs <bundle> <output-directory>");
  process.exit(2);
}

const records = parseBundle(fs.readFileSync(inputPath));
fs.mkdirSync(outputDirectory, { recursive: true });
const manifest = [];
for (const [index, { bytes, width, height, ext }] of records.entries()) {
  const hash = crypto.createHash("sha256").update(bytes).digest("hex").toUpperCase();
  const name = `${String(index).padStart(4, "0")}_${width}x${height}.${ext}`;
  fs.writeFileSync(path.join(outputDirectory, name), bytes);
  const line = `IMAGE=${index} WIDTH=${width} HEIGHT=${height} SIZE=${bytes.length} SHA256=${hash} FILE=${name}`;
  manifest.push(line);
  if (!manifestPath) console.log(line);
}
if (manifestPath) fs.writeFileSync(manifestPath, manifest.join("\n") + "\n", "utf8");
console.log(`RECORDS=${records.length}`);

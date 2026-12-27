import fs from "node:fs";
import crypto from "node:crypto";
import { imageInfo, parseBundle } from "./ui_bundle.mjs";

const [inputPath, outputPath, ...replacementArgs] = process.argv.slice(2);
if (!inputPath || !outputPath || replacementArgs.length === 0) {
  console.error(
    "Usage: node replace_ui_bundle_images.mjs <input-bundle> <output-bundle> <index=image> [...]",
  );
  process.exit(2);
}

const input = fs.readFileSync(inputPath);
const records = parseBundle(input);
const replacements = new Map();
for (const arg of replacementArgs) {
  const separator = arg.indexOf("=");
  if (separator < 1) throw new Error(`Invalid replacement argument: ${arg}`);
  const index = Number(arg.slice(0, separator));
  const target = records[index];
  if (!target) throw new Error(`Replacement index ${index} is outside the bundle`);
  const file = arg.slice(separator + 1);
  const bytes = fs.readFileSync(file);
  const info = imageInfo(bytes, file);
  if (info.ext !== target.ext || info.width !== target.width || info.height !== target.height) {
    throw new Error(`Record ${index} requires ${target.width}x${target.height} ${target.ext}`);
  }
  replacements.set(index, bytes);
}

const parts = [input.subarray(0, 0x20)];
for (const [index, record] of records.entries()) {
  const bytes = replacements.get(index);
  if (!bytes) {
    parts.push(record.raw);
    continue;
  }
  const header = Buffer.from(record.header);
  header.writeUInt32LE(bytes.length, 0);
  parts.push(header, bytes, Buffer.alloc((4 - bytes.length % 4) % 4));
}

const output = Buffer.concat(parts);
const verified = parseBundle(output);
fs.writeFileSync(outputPath, output);

const sha256 = (data) => crypto.createHash("sha256").update(data).digest("hex").toUpperCase();
console.log(`RECORDS=${verified.length}`);
for (const [index, bytes] of replacements) {
  const { width, height, ext } = verified[index];
  const format = ext === "jpg" ? "JPEG" : "PNG";
  console.log(
    `REPLACED_INDEX=${index} WIDTH=${width} HEIGHT=${height} ` +
      `${format}_SIZE=${bytes.length} ${format}_SHA256=${sha256(bytes)}`,
  );
}
console.log(`OUTPUT_SIZE=${output.length}`);
console.log(`OUTPUT_SHA256=${sha256(output)}`);

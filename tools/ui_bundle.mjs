const pngSignature = Buffer.from("89504e470d0a1a0a", "hex");

function pngInfo(data) {
  if (data.length < 33 || data.readUInt32BE(8) !== 13 || data.toString("latin1", 12, 16) !== "IHDR") return null;
  let cursor = 33;
  while (cursor + 12 <= data.length) {
    const length = data.readUInt32BE(cursor);
    const type = data.toString("latin1", cursor + 4, cursor + 8);
    cursor += 12 + length;
    if (type === "IEND") {
      if (length || cursor !== data.length) return null;
      return { ext: "png", width: data.readUInt32BE(16), height: data.readUInt32BE(20) };
    }
  }
  return null;
}

function jpegInfo(data) {
  let cursor = 2;
  let frame = null;
  let scanning = false;
  while (cursor < data.length) {
    // Scan data escapes FF as FF00 and may contain restart markers.
    if (scanning) cursor = data.indexOf(0xff, cursor);
    if (cursor < 0 || data[cursor++] !== 0xff) return null;
    while (data[cursor] === 0xff) cursor++;
    const marker = data[cursor++];
    if (scanning && (marker === 0 || (marker >= 0xd0 && marker <= 0xd7))) continue;
    if (marker === 0xd9) return scanning && cursor === data.length ? frame : null;
    if (cursor + 2 > data.length || marker === 0xd8 || marker === 0) return null;
    const length = data.readUInt16BE(cursor);
    if (length < 2 || cursor + length > data.length) return null;
    if (marker >= 0xc0 && marker <= 0xc2) {
      if (length < 11 || length !== 8 + 3 * data[cursor + 7]) return null;
      frame = { ext: "jpg", width: data.readUInt16BE(cursor + 5), height: data.readUInt16BE(cursor + 3) };
    }
    scanning = marker === 0xda;
    if (scanning && (!frame || length < 8 || length !== 6 + 2 * data[cursor + 2])) return null;
    cursor += length;
  }
  return null;
}

export function imageInfo(data, label) {
  let info;
  if (data.subarray(0, 8).equals(pngSignature)) info = pngInfo(data);
  else if (data[0] === 0xff && data[1] === 0xd8) info = jpegInfo(data);
  if (!info?.width || !info.height) throw new Error(`Invalid or unsupported PNG/JPEG: ${label}`);
  return info;
}

export function parseBundle(data) {
  const records = [];
  let cursor = 0x20;
  while (cursor < data.length) {
    const header = data.subarray(cursor, cursor + 0x20);
    if (header.length !== 0x20) throw new Error(`Truncated record header ${records.length}`);
    const start = cursor + header.length;
    const end = start + header.readUInt32LE(0);
    if (end > data.length) throw new Error(`Truncated image record ${records.length}`);
    const bytes = data.subarray(start, end);
    const info = imageInfo(bytes, `record ${records.length} at 0x${start.toString(16)}`);
    const next = Math.ceil(end / 4) * 4;
    records.push({ header, bytes, ...info, raw: data.subarray(cursor, next) });
    cursor = next;
  }
  if (cursor !== data.length) throw new Error("Invalid trailing bundle data");
  return records;
}

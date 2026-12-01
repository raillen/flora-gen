export interface ZipEntry {
  name: string;
  data: Uint8Array;
}

const CRC_TABLE = new Uint32Array(256);
for (let index = 0; index < 256; index++) {
  let value = index;
  for (let bit = 0; bit < 8; bit++) {
    value = (value & 1) !== 0 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  }
  CRC_TABLE[index] = value >>> 0;
}

export function computeCrc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let index = 0; index < bytes.length; index++) {
    crc = CRC_TABLE[(crc ^ bytes[index]!) & 0xff]! ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Pure deterministic Store-mode ZIP builder (PKZIP 2.0 compatible) with zero dependencies.
 * PNG/JPG/WebP textures are already compressed, so Store mode avoids double-compression overhead.
 */
export function createZipArchive(entries: readonly ZipEntry[]): Uint8Array {
  const encoder = new TextEncoder();
  const normalized = entries.map(entry => {
    const cleanName = entry.name.replace(/^\/+/, '').replace(/\\/g, '/');
    const nameBytes = encoder.encode(cleanName);
    const crc = computeCrc32(entry.data);
    return { nameBytes, data: entry.data, crc, offset: 0 };
  });

  let localTotalSize = 0;
  let centralTotalSize = 0;
  for (const item of normalized) {
    item.offset = localTotalSize;
    localTotalSize += 30 + item.nameBytes.length + item.data.length;
    centralTotalSize += 46 + item.nameBytes.length;
  }

  const endRecordSize = 22;
  const output = new Uint8Array(localTotalSize + centralTotalSize + endRecordSize);
  const view = new DataView(output.buffer);

  // Local file headers + file data
  let cursor = 0;
  for (const item of normalized) {
    view.setUint32(cursor, 0x04034b50, true); // Local file header signature
    view.setUint16(cursor + 4, 20, true); // Version needed (2.0)
    view.setUint16(cursor + 6, 0x0800, true); // UTF-8 filename flag
    view.setUint16(cursor + 8, 0, true); // Compression: Store (0)
    view.setUint16(cursor + 10, 0, true); // Mod time
    view.setUint16(cursor + 12, 0x21, true); // Mod date
    view.setUint32(cursor + 14, item.crc, true);
    view.setUint32(cursor + 18, item.data.length, true);
    view.setUint32(cursor + 22, item.data.length, true);
    view.setUint16(cursor + 26, item.nameBytes.length, true);
    view.setUint16(cursor + 28, 0, true);
    cursor += 30;
    output.set(item.nameBytes, cursor);
    cursor += item.nameBytes.length;
    output.set(item.data, cursor);
    cursor += item.data.length;
  }

  // Central directory entries
  const centralOffset = cursor;
  for (const item of normalized) {
    view.setUint32(cursor, 0x02014b50, true); // Central file header signature
    view.setUint16(cursor + 4, 20, true); // Version made by
    view.setUint16(cursor + 6, 20, true); // Version needed
    view.setUint16(cursor + 8, 0x0800, true); // UTF-8 filename flag
    view.setUint16(cursor + 10, 0, true); // Compression: Store
    view.setUint16(cursor + 12, 0, true);
    view.setUint16(cursor + 14, 0x21, true);
    view.setUint32(cursor + 16, item.crc, true);
    view.setUint32(cursor + 20, item.data.length, true);
    view.setUint32(cursor + 24, item.data.length, true);
    view.setUint16(cursor + 28, item.nameBytes.length, true);
    view.setUint16(cursor + 30, 0, true);
    view.setUint16(cursor + 32, 0, true);
    view.setUint16(cursor + 34, 0, true);
    view.setUint16(cursor + 36, 0, true);
    view.setUint32(cursor + 38, 0, true);
    view.setUint32(cursor + 42, item.offset, true);
    cursor += 46;
    output.set(item.nameBytes, cursor);
    cursor += item.nameBytes.length;
  }

  // End of central directory record
  view.setUint32(cursor, 0x06054b50, true);
  view.setUint16(cursor + 4, 0, true);
  view.setUint16(cursor + 6, 0, true);
  view.setUint16(cursor + 8, normalized.length, true);
  view.setUint16(cursor + 10, normalized.length, true);
  view.setUint32(cursor + 12, centralTotalSize, true);
  view.setUint32(cursor + 16, centralOffset, true);
  view.setUint16(cursor + 20, 0, true);

  return output;
}

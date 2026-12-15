import { CHUNK_CELLS } from './cell.ts';

const MAX_RUN = 0xffff;
const BYTES_PER_RUN = 6;

/** Raw Uint32Array payload: one format byte followed by the little-endian cells. */
const FORMAT_RAW = 0x00;

/**
 * Encodes a chunk for the session cache, choosing the smaller of the two formats.
 * Wire format is self-tagging:
 *   - raw  : [0x00, then ceil(len/4) * 4 bytes of cell data]
 *   - RLE  : [0x01, then 6-byte runs of [runCount: uint16, cellValue: uint32]]
 * High-entropy chunks would otherwise expand by 50% under RLE, so raw wins there.
 */
export function encodeChunk(buffer: Uint32Array): Uint8Array {
  const rle = encodeChunkRLE(buffer);
  const rawLen = 1 + buffer.byteLength;
  if (rawLen < 1 + rle.byteLength) {
    const out = new Uint8Array(rawLen);
    out[0] = FORMAT_RAW;
    out.set(new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength), 1);
    return out;
  }
  const out = new Uint8Array(rle.byteLength + 1);
  out[0] = 0x01;
  out.set(rle, 1);
  return out;
}

/** Decodes a buffer produced by {@link encodeChunk} back into a Uint32Array. */
export function decodeChunk(bytes: Uint8Array): Uint32Array {
  if (bytes.length === 0) return new Uint32Array(0);
  if (bytes[0] === FORMAT_RAW) {
    const payload = bytes.subarray(1);
    const words = payload.length >>> 2;
    const out = new Uint32Array(words);
    new Uint8Array(out.buffer).set(payload.subarray(0, words << 2));
    return out;
  }
  return decodeChunkRLE(bytes.subarray(1));
}

/**
 * Lossless RLE encoder for chunk cell arrays.
 * Wire format per run (6 bytes, little-endian):
 *   [runCount: uint16 (2 bytes), cellValue: uint32 (4 bytes)]
 */
export function encodeChunkRLE(cells: Uint32Array): Uint8Array {
  const len = cells.length;
  if (len === 0) return new Uint8Array(0);

  // Pass 1: count runs to allocate the exact output size once.
  let runs = 1;
  let prev = cells[0] >>> 0;
  let runLen = 1;

  for (let i = 1; i < len; i++) {
    const cur = cells[i] >>> 0;
    if (cur === prev && runLen < MAX_RUN) {
      runLen++;
    } else {
      runs++;
      prev = cur;
      runLen = 1;
    }
  }

  // Pass 2: write [uint16 runLen, uint32 cellValue] in little-endian order.
  const out = new Uint8Array(runs * BYTES_PER_RUN);
  let offset = 0;
  prev = cells[0] >>> 0;
  runLen = 1;

  for (let i = 1; i < len; i++) {
    const cur = cells[i] >>> 0;
    if (cur === prev && runLen < MAX_RUN) {
      runLen++;
    } else {
      out[offset] = runLen & 0xff;
      out[offset + 1] = (runLen >>> 8) & 0xff;
      out[offset + 2] = prev & 0xff;
      out[offset + 3] = (prev >>> 8) & 0xff;
      out[offset + 4] = (prev >>> 16) & 0xff;
      out[offset + 5] = (prev >>> 24) & 0xff;
      offset += BYTES_PER_RUN;
      prev = cur;
      runLen = 1;
    }
  }

  out[offset] = runLen & 0xff;
  out[offset + 1] = (runLen >>> 8) & 0xff;
  out[offset + 2] = prev & 0xff;
  out[offset + 3] = (prev >>> 8) & 0xff;
  out[offset + 4] = (prev >>> 16) & 0xff;
  out[offset + 5] = (prev >>> 24) & 0xff;

  return out;
}

/**
 * Lossless RLE decoder matching encodeChunkRLE.
 */
export function decodeChunkRLE(bytes: Uint8Array): Uint32Array {
  const byteLen = bytes.length;
  if (byteLen === 0) return new Uint32Array(0);
  if (byteLen % BYTES_PER_RUN !== 0) {
    throw new Error(`Invalid RLE byte length: ${byteLen}`);
  }

  // Pass 1: total decoded cell count.
  let total = 0;
  for (let o = 0; o < byteLen; o += BYTES_PER_RUN) {
    total += bytes[o] | (bytes[o + 1] << 8);
  }

  const out = new Uint32Array(total || CHUNK_CELLS);
  let dst = 0;

  // Pass 2: expand runs.
  for (let o = 0; o < byteLen; o += BYTES_PER_RUN) {
    const count = bytes[o] | (bytes[o + 1] << 8);
    const val =
      (bytes[o + 2] |
        (bytes[o + 3] << 8) |
        (bytes[o + 4] << 16) |
        (bytes[o + 5] << 24)) >>>
      0;
    out.fill(val, dst, dst + count);
    dst += count;
  }

  return out;
}

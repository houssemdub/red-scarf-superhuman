import { describe, expect, it } from 'vitest';
import { packCell } from '../src/sim/cell.ts';
import { Mat } from '../src/sim/materials.ts';
import { decodeChunk, encodeChunk } from '../src/sim/rle.ts';

function chunkOf(make: (i: number) => number): Uint32Array {
  const out = new Uint32Array(128 * 128);
  for (let i = 0; i < out.length; i++) out[i] = make(i);
  return out;
}

describe('tagged chunk codec', () => {
  it('compresses uniform terrain with the RLE format', () => {
    const chunk = chunkOf(() => packCell(Mat.GRANITE, 18.5, 2, 0, 0, 0));
    const encoded = encodeChunk(chunk);

    expect(encoded[0]).toBe(0x01);
    expect(encoded.byteLength).toBe(1 + 6);
    expect(decodeChunk(encoded)).toEqual(chunk);
  });

  it('falls back to raw storage when RLE would expand the chunk', () => {
    // Alternating cells force one 6-byte run per cell: 98304 bytes of RLE.
    const chunk = chunkOf((i) =>
      i & 1 ? packCell(Mat.WATER, 15, 3, 2, 1, 1) : packCell(Mat.SAND, 22, 1, 0, 0, 0)
    );
    const encoded = encodeChunk(chunk);

    expect(encoded[0]).toBe(0x00);
    // Raw format costs exactly one header byte plus the 65536-byte payload.
    expect(encoded.byteLength).toBe(1 + chunk.byteLength);
    expect(decodeChunk(encoded)).toEqual(chunk);
  });

  it('round-trips empty and heterogeneous chunks losslessly', () => {
    expect(decodeChunk(encodeChunk(new Uint32Array(0))).length).toBe(0);

    let seed = 0x9e3779b9;
    const next = () => {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      return seed >>> 0;
    };
    const mixed = chunkOf(() => packCell(next() % 44, -200 + (next() % 3200), next() & 3, next() & 7, next() & 3, next() & 1));

    const encoded = encodeChunk(mixed);
    expect(decodeChunk(encoded)).toEqual(mixed);
  });

  it('honours a Uint32Array view with a non-zero byteOffset', () => {
    const backing = new Uint32Array(64);
    for (let i = 0; i < 64; i++) backing[i] = packCell(i & 1 ? Mat.SAND : Mat.WATER, 20, 0, 0, 0);
    const view = backing.subarray(16, 48);

    const encoded = encodeChunk(view);
    // Force the raw branch so the byteOffset path is the one under test.
    expect(encoded.byteLength).toBe(1 + view.byteLength);
    expect(decodeChunk(encoded)).toEqual(view);
  });
});

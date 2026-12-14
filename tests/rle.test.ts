import { describe, expect, it } from 'vitest';
import { CHUNK_CELLS, packCell } from '../src/sim/cell.ts';
import { Mat } from '../src/sim/materials.ts';
import { decodeChunkRLE, encodeChunkRLE } from '../src/sim/rle.ts';

describe('chunk RLE persistence codec', () => {
  it('round-trips a uniform 16384-cell chunk into a single 6-byte run', () => {
    const chunk = new Uint32Array(CHUNK_CELLS);
    const granite = packCell(Mat.GRANITE, 18.5, 2, 0, 0, 0);
    chunk.fill(granite);

    const encoded = encodeChunkRLE(chunk);
    expect(encoded.byteLength).toBe(6);

    const decoded = decodeChunkRLE(encoded);
    expect(decoded.length).toBe(CHUNK_CELLS);
    expect(decoded).toEqual(chunk);
  });

  it('round-trips a worst-case alternating 16384-cell chunk losslessly', () => {
    const chunk = new Uint32Array(CHUNK_CELLS);
    const a = packCell(Mat.SAND, 22, 1, 0, 0, 0);
    const b = packCell(Mat.WATER, 15, 3, 2, 1, 1);
    for (let i = 0; i < CHUNK_CELLS; i++) {
      chunk[i] = (i & 1) === 0 ? a : b;
    }

    const encoded = encodeChunkRLE(chunk);
    expect(encoded.byteLength).toBe(CHUNK_CELLS * 6);

    const decoded = decodeChunkRLE(encoded);
    expect(decoded.length).toBe(CHUNK_CELLS);
    expect(decoded).toEqual(chunk);
  });

  it('round-trips a pseudo-random heterogeneous 16384-cell chunk losslessly', () => {
    const chunk = new Uint32Array(CHUNK_CELLS);
    let seed = 0x12345678;
    const next = () => {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      return seed >>> 0;
    };

    let i = 0;
    while (i < CHUNK_CELLS) {
      const run = Math.min(CHUNK_CELLS - i, 1 + (next() % 19));
      const val = packCell(
        next() % 44,
        -200 + (next() % 3200),
        next() & 3,
        next() & 7,
        next() & 3,
        next() & 1
      );
      chunk.fill(val, i, i + run);
      i += run;
    }

    const encoded = encodeChunkRLE(chunk);
    expect(encoded.byteLength).toBeLessThan(CHUNK_CELLS * 6);

    const decoded = decodeChunkRLE(encoded);
    expect(decoded).toEqual(chunk);
  });

  it('handles empty arrays and runs exceeding uint16 max cleanly', () => {
    expect(decodeChunkRLE(encodeChunkRLE(new Uint32Array(0))).length).toBe(0);

    const huge = new Uint32Array(70000);
    huge.fill(packCell(Mat.BEDROCK, 20, 3, 0, 0, 0));
    const encoded = encodeChunkRLE(huge);
    expect(encoded.byteLength).toBe(12); // split into 2 uint16 runs
    expect(decodeChunkRLE(encoded)).toEqual(huge);
  });
});

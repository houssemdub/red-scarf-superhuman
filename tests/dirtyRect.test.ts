import { describe, expect, it } from 'vitest';
import { CHUNK_CELLS, CHUNK_SIZE, packCell } from '../src/sim/cell.ts';
import { ChunkManager } from '../src/sim/chunkManager.ts';
import { Mat } from '../src/sim/materials.ts';

function ambientAir(): Uint32Array {
  return new Uint32Array(CHUNK_CELLS).fill(packCell(Mat.AIR, 20));
}

function makeChunks(): ChunkManager {
  const chunks = new ChunkManager(1, 2, ambientAir);
  chunks.updateCenter(64, 64);
  return chunks;
}

function snapshot(chunks: ChunkManager): Uint8Array {
  const { width, height } = chunks.getOrigin();
  const out = new Uint8Array(width * height * 4);
  chunks.packSnapshot(out, 0.5);
  return out;
}

describe('dirty-rectangle snapshot tracking', () => {
  it('reports the whole window on the first pack', () => {
    const chunks = makeChunks();
    snapshot(chunks);

    expect(chunks.getDirtyRect()).toEqual({
      x: 0,
      y: 0,
      w: chunks.getOrigin().width,
      h: chunks.getOrigin().height,
    });
  });

  it('reports nothing when no cell changed between packs', () => {
    const chunks = makeChunks();
    snapshot(chunks);
    snapshot(chunks);

    expect(chunks.getDirtyRect().w).toBe(0);
    expect(chunks.getDirtyRect().h).toBe(0);
  });

  it('bounds a local edit to the edited chunk plus light-bleed padding', () => {
    const chunks = makeChunks();
    snapshot(chunks);

    const wx = 0;
    const wy = 0;
    chunks.setCell(wx, wy, packCell(Mat.SAND, 20));
    snapshot(chunks);

    const rect = chunks.getDirtyRect();
    const { originX, originY } = chunks.getOrigin();
    const lx = Math.floor(wx) - originX;
    const ly = Math.floor(wy) - originY;

    // The rect must cover the edited cell...
    expect(rect.x).toBeLessThanOrEqual(lx);
    expect(rect.y).toBeLessThanOrEqual(ly);
    expect(rect.x + rect.w).toBeGreaterThan(lx);
    expect(rect.y + rect.h).toBeGreaterThan(ly);
    // ...but must stay far smaller than the full 5x5-chunk window.
    const full = chunks.getOrigin().width * chunks.getOrigin().height;
    expect(rect.w * rect.h).toBeLessThan(full);
    expect(rect.w).toBeLessThanOrEqual(CHUNK_SIZE + 2 * 16);
  });

  it('reports the whole window after the window origin moves', () => {
    const chunks = makeChunks();
    snapshot(chunks);

    // Shifting the window re-baselines every column's sky light.
    chunks.updateCenter(64 + CHUNK_SIZE, 64);
    snapshot(chunks);

    const rect = chunks.getDirtyRect();
    expect(rect).toEqual({
      x: 0,
      y: 0,
      w: chunks.getOrigin().width,
      h: chunks.getOrigin().height,
    });
  });

  it('reports the whole window when the time of day steps', () => {
    const chunks = makeChunks();
    const { width, height } = chunks.getOrigin();
    const out = new Uint8Array(width * height * 4);

    chunks.packSnapshot(out, 0.5);
    expect(chunks.getDirtyRect().w).toBe(width);

    // A quarter-day step changes the sun angle enough to re-light every column.
    chunks.packSnapshot(out, 0.75);
    expect(chunks.getDirtyRect()).toEqual({ x: 0, y: 0, w: width, h: height });
  });

  it('incremental packing after edits matches a from-scratch pack', { timeout: 30000 }, () => {
    // Deterministic terrain so two worlds can be built identically.
    const terrain = (): Uint32Array => {
      const cells = new Uint32Array(CHUNK_CELLS);
      let seed = 0x1234abcd;
      for (let i = 0; i < cells.length; i++) {
        seed ^= seed << 13;
        seed ^= seed >>> 17;
        seed ^= seed << 5;
        const r = seed >>> 0;
        const mat = r % 7 === 0 ? Mat.MAGMA : r % 5 === 0 ? Mat.WATER : Mat.GRANITE;
        cells[i] = packCell(mat, 300, r & 3, (r >>> 2) & 7, (r >>> 5) & 3);
      }
      return cells;
    };

    const build = (): ChunkManager => {
      const chunks = new ChunkManager(7, 1, terrain);
      chunks.updateCenter(64, 64);
      return chunks;
    };

    const incremental = build();
    const { width, height } = incremental.getOrigin();
    const actual = new Uint8Array(width * height * 4);

    // First pack is full-window.
    incremental.packSnapshot(actual, 0.5);

    // Change a couple of cells far apart, then pack again over the same buffer.
    incremental.setCell(-20, -20, packCell(Mat.FIRE, 900));
    incremental.setCell(180, 200, packCell(Mat.SPARK, 900));
    incremental.packSnapshot(actual, 0.5);

    // Reference world with the same edits, packed from scratch (full window).
    const reference = build();
    reference.setCell(-20, -20, packCell(Mat.FIRE, 900));
    reference.setCell(180, 200, packCell(Mat.SPARK, 900));
    const expected = new Uint8Array(width * height * 4);
    reference.packSnapshot(expected, 0.5);

    expect(actual).toEqual(expected);
  });

  it('repacking an extra rectangle erases pixels painted by the previous overlay', () => {
    const chunks = makeChunks();
    const { width } = chunks.getOrigin();
    const out = new Uint8Array(chunks.getOrigin().width * chunks.getOrigin().height * 4);
    chunks.packSnapshot(out, 0.5);

    // Simulate an overlay pixel left behind at local (10, 10).
    const painted = (10 * width + 10) << 2;
    out[painted] = Mat.FIRE;
    out[painted + 3] = 210;

    // The next frame must cover the previous overlay rect so the pixel is erased.
    chunks.packSnapshot(out, 0.5, { x: 8, y: 8, w: 6, h: 6 });
    expect(out[painted + 3]).not.toBe(210);
  });

  it('erases a former emissive edit when the dirty rect is packed incrementally', () => {
    const chunks = new ChunkManager(1, 2, ambientAir);
    chunks.updateCenter(64, 640); // deep enough that sky light is heavily attenuated
    const { width, height, originX, originY } = chunks.getOrigin();
    const out = new Uint8Array(width * height * 4);
    chunks.packSnapshot(out, 0.5);

    // Light a fire, pack (incremental now that full-window emissive refreshes are gone).
    chunks.setCell(0, 640, packCell(Mat.FIRE, 900));
    chunks.packSnapshot(out, 0.5);
    const litIdx = ((640 - originY) * width + (0 - originX)) << 2;
    const litGlow = out[litIdx + 3];
    expect(litGlow).toBeGreaterThan(0);

    // Extinguish it; the padded dirty rect must clear the glow from this cell.
    chunks.setCell(0, 640, packCell(Mat.AIR, 20));
    chunks.packSnapshot(out, 0.5);
    expect(out[litIdx + 3]).toBeLessThan(litGlow);
  });
});

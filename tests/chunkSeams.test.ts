import { describe, expect, it } from 'vitest';
import { CHUNK_CELLS, CHUNK_SIZE, getMat, packCell } from '../src/sim/cell.ts';
import { ChunkManager } from '../src/sim/chunkManager.ts';
import { Mat } from '../src/sim/materials.ts';
import { PhysicsEngine } from '../src/sim/physicsStep.ts';

/**
 * Ambient-temperature air. A zero-filled chunk decodes to -200 C, which would
 * freeze the water under test before the seam logic ever runs.
 */
function ambientAir(): Uint32Array {
  return new Uint32Array(CHUNK_CELLS).fill(packCell(Mat.AIR, 20));
}

function blankWorld(radius: 1 | 2 | 3 | 4 | 5 = 2) {
  const chunks = new ChunkManager(1, radius, ambientAir);
  // Center on chunk (0,0) so world x = 0 and world y = 0 are both chunk seams.
  chunks.updateCenter(64, 64);
  const engine = new PhysicsEngine(chunks, true);
  return { chunks, engine };
}

function countMat(chunks: ChunkManager, x0: number, y0: number, x1: number, y1: number, mats: Mat[]): number {
  let count = 0;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (mats.includes(getMat(chunks.getCell(x, y)) as Mat)) count++;
    }
  }
  return count;
}

describe('chunk seam integrity', () => {
  it('preserves total sand falling straight across a vertical chunk seam', () => {
    // Radius 1 (3x3 chunks) is enough to straddle both seams and keeps the test fast.
    const { chunks, engine } = blankWorld(1);

    // Wide bedrock floor straddling the x = 0 chunk boundary, so nothing spills off.
    engine.applyRect(-60, 60, 60, 60, Mat.BEDROCK, true);

    let placed = 0;
    for (let y = 30; y < 60; y++) {
      for (let x = -8; x < 8; x++) {
        chunks.setCell(x, y, packCell(Mat.SAND, 20));
        placed++;
      }
    }
    expect(placed).toBe(480);

    for (let t = 0; t < 40; t++) engine.step();

    // Sand is neither duplicated nor destroyed by crossing the seam.
    expect(countMat(chunks, -60, 10, 60, 59, [Mat.SAND])).toBe(placed);
    // And it actually spread across both sides of the boundary rather than freezing.
    expect(countMat(chunks, 1, 10, 60, 59, [Mat.SAND])).toBeGreaterThan(0);
    expect(countMat(chunks, -60, 10, -1, 59, [Mat.SAND])).toBeGreaterThan(0);
  });

  it('keeps water pooled across a horizontal chunk seam without loss', () => {
    const { chunks, engine } = blankWorld(1);

    // Basin straddling the y = 0 chunk boundary, with a sealed floor and walls.
    engine.applyRect(-20, 20, 20, 20, Mat.BEDROCK, true);
    engine.applyRect(-20, -20, -20, 20, Mat.BEDROCK, true);
    engine.applyRect(20, -20, 20, 20, Mat.BEDROCK, true);

    let placed = 0;
    for (let y = -18; y < 0; y++) {
      for (let x = -19; x <= 19; x++) {
        chunks.setCell(x, y, packCell(Mat.WATER, 20));
        placed++;
      }
    }

    for (let t = 0; t < 30; t++) engine.step();

    // Water neither leaks out of the sealed basin nor vanishes. A few surface
    // cells may freeze to ice (independent of seams), so water + ice is conserved.
    expect(countMat(chunks, -19, -19, 19, 19, [Mat.WATER, Mat.ICE])).toBe(placed);
    // It pooled below the seam after falling instead of hanging at the top.
    expect(countMat(chunks, -19, 1, 19, 19, [Mat.WATER, Mat.ICE])).toBeGreaterThan(0);
  });

  it('keeps the simulation core inside the loaded window at every radius', () => {
    for (const radius of [1, 2, 3, 4, 5] as const) {
      const { chunks } = blankWorld(radius);
      const sb = chunks.getSimBounds();
      const span = (radius * 2 + 1) * CHUNK_SIZE;

      // Simulated rectangle must always sit inside the packed snapshot rectangle.
      expect(sb.x0).toBeGreaterThanOrEqual(0);
      expect(sb.y0).toBeGreaterThanOrEqual(0);
      expect(sb.x1).toBeLessThanOrEqual(span);
      expect(sb.y1).toBeLessThanOrEqual(span);
      // The core is centred, so both margins match.
      expect(sb.x0).toBe(sb.y0);
      expect(span - sb.x1).toBe(sb.x0);
      // Core is 3x3 chunks below radius 2, and capped at 5x5 above it.
      const coreSpan = (Math.min(2, radius) * 2 + 1) * CHUNK_SIZE;
      expect(sb.x1 - sb.x0).toBe(coreSpan);
      expect(sb.y1 - sb.y0).toBe(coreSpan);
    }
  });
});

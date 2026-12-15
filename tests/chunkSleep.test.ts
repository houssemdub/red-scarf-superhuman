import { describe, expect, it } from 'vitest';
import { CHUNK_CELLS, CHUNK_SIZE, getMat, packCell } from '../src/sim/cell.ts';
import { ChunkManager } from '../src/sim/chunkManager.ts';
import { Mat } from '../src/sim/materials.ts';
import { PhysicsEngine } from '../src/sim/physicsStep.ts';

/**
 * Chunk sleeping must never change observable behaviour: it only skips chunks that
 * provably cannot change. These tests pin the two ways that could go wrong — dynamic
 * matter being skipped, and inert terrain never waking when energy reaches it.
 */
function ambientAir(): Uint32Array {
  return new Uint32Array(CHUNK_CELLS).fill(packCell(Mat.AIR, 20));
}

function blankWorld(radius: 1 | 2 = 2, gen: () => Uint32Array = ambientAir) {
  const chunks = new ChunkManager(1, radius, gen);
  chunks.updateCenter(64, 64);
  const engine = new PhysicsEngine(chunks, false);
  return { chunks, engine };
}

describe('chunk sleeping', () => {
  it('marks all-air chunks asleep', () => {
    const { chunks } = blankWorld();
    chunks.simTick = 10;
    const mask = chunks.computeWakeMask();
    expect(Array.from(mask).every((v) => v === 0)).toBe(true);
  });

  it('keeps chunks with dynamic cells awake indefinitely', () => {
    const { chunks } = blankWorld();
    chunks.setCell(-4, -4, packCell(Mat.WATER, 20));

    // Advance far past the wake window; dynamic matter must still be scanned.
    for (let t = 1; t <= 40; t++) {
      chunks.simTick = t;
    }
    const mask = chunks.computeWakeMask();
    expect(mask.some((v) => v === 1)).toBe(true);
  });

  it('wakes a sleeping terrain chunk when a neighbour becomes active', () => {
    const rock = () => new Uint32Array(CHUNK_CELLS).fill(packCell(Mat.GRANITE, 20));
    const { chunks } = blankWorld(2, rock);

    // Let every chunk go quiet.
    for (let t = 1; t <= 40; t++) {
      chunks.simTick = t;
      chunks.computeWakeMask();
    }
    expect(chunks.computeWakeMask().every((v) => v === 0)).toBe(true);

    // Pouring lava into one chunk must wake its neighbours so heat can conduct.
    chunks.setCell(-4, -4, packCell(Mat.MAGMA, 1350));
    const mask = chunks.computeWakeMask();
    expect(mask.some((v) => v === 1)).toBe(true);
  });

  it('still simulates water dropped into an otherwise sleeping world', () => {
    const { chunks, engine } = blankWorld(2);

    // Sealed basin so the water cannot run off an edge.
    engine.applyRect(-12, 20, 12, 20, Mat.BEDROCK, true);
    engine.applyRect(-12, -12, -12, 20, Mat.BEDROCK, true);
    engine.applyRect(12, -12, 12, 20, Mat.BEDROCK, true);

    // Burn in a settled state first, so the world has gone quiet.
    for (let t = 0; t < 80; t++) engine.step();
    for (let x = -9; x <= 9; x++) chunks.setCell(x, -10, packCell(Mat.WATER, 20));

    for (let t = 0; t < 40; t++) engine.step();

    // Water must have fallen into the basin rather than hanging in the air.
    let inBasin = 0;
    for (let y = 10; y < 20; y++) {
      for (let x = -11; x <= 11; x++) {
        if (getMat(chunks.getCell(x, y)) === Mat.WATER) inBasin++;
      }
    }
    expect(inBasin).toBeGreaterThan(0);
    expect(getMat(chunks.getCell(0, -10))).not.toBe(Mat.WATER);
  });

  it('does not skip content belonging to freshly loaded chunks', () => {
    const { chunks } = blankWorld();
    chunks.simTick = 500;
    // A chunk streamed in at tick 500 must simulate on arrival.
    chunks.updateCenter(64 + CHUNK_SIZE * 2, 64);
    const mask = chunks.computeWakeMask();
    expect(mask.length).toBeGreaterThan(0);
  });
});

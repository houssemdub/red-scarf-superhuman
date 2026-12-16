import { describe, it } from 'vitest';
import { CHUNK_CELLS, packCell } from '../../src/sim/cell.ts';
import { ChunkManager } from '../../src/sim/chunkManager.ts';
import { Mat } from '../../src/sim/materials.ts';
import { PhysicsEngine } from '../../src/sim/physicsStep.ts';
import { decodeChunk, encodeChunk } from '../../src/sim/rle.ts';

/**
 * Opt-in benchmark. Reports timings for inspection; makes no wall-clock assertions
 * so CI never flakes on a slow machine.
 *
 *   RUN_BENCH=1 npm test -- tests/bench/perf.bench.ts
 */
const enabled = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.RUN_BENCH === '1';

function stats(samples: number[]): { p50: number; p95: number } {
  const sorted = [...samples].sort((a, b) => a - b);
  const at = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))];
  return { p50: at(0.5), p95: at(0.95) };
}

function time(times: number, fn: () => void): number[] {
  const samples: number[] = [];
  for (let i = 0; i < times; i++) {
    const t0 = performance.now();
    fn();
    samples.push(performance.now() - t0);
  }
  return samples;
}

function ambientWorld(radius: 1 | 2 | 3 | 4 | 5) {
  const chunks = new ChunkManager(1, radius, () => new Uint32Array(CHUNK_CELLS).fill(packCell(Mat.AIR, 20)));
  const center = chunks.beginCenterWindow(64, 64);
  for (let cy = center.centerCy - radius; cy <= center.centerCy + radius; cy++) {
    for (let cx = center.centerCx - radius; cx <= center.centerCx + radius; cx++) {
      chunks.prewarmChunk(cx, cy);
    }
  }
  return chunks;
}

describe.skipIf(!enabled)('performance benchmarks', { timeout: 120000 }, () => {
  it('physics tick and snapshot pack across radii', { timeout: 120000 }, () => {
    for (const radius of [2, 4, 5] as const) {
      const chunks = ambientWorld(radius);
      const engine = new PhysicsEngine(chunks, true);

      // Seed a localized active region so sleeping cannot trivially skip everything.
      engine.applyRect(-6, 0, 6, 0, Mat.BEDROCK, true);
      for (let x = -5; x <= 5; x++) {
        for (let y = -8; y < 0; y++) chunks.setCell(x, y, packCell(Mat.WATER, 20));
      }

      const { width, height } = chunks.getOrigin();
      const snap = new Uint8Array(width * height * 4);

      const tick = stats(time(30, () => engine.step()));
      const pack = stats(time(30, () => chunks.packSnapshot(snap, 0.5)));
      console.log(
        `radius ${radius} (${width}x${height}): tick p50 ${tick.p50.toFixed(2)}ms p95 ${tick.p95.toFixed(2)}ms, ` +
          `pack p50 ${pack.p50.toFixed(2)}ms p95 ${pack.p95.toFixed(2)}ms`
      );
    }
  });

  it('chunk codec throughput on uniform and worst-case terrain', () => {
    const uniform = new Uint32Array(CHUNK_CELLS).fill(packCell(Mat.GRANITE, 20));
    const worst = new Uint32Array(CHUNK_CELLS);
    for (let i = 0; i < worst.length; i++) {
      worst[i] = packCell(i & 1 ? Mat.SAND : Mat.WATER, 20);
    }

    for (const [name, cells] of [
      ['uniform', uniform],
      ['worst-case', worst],
    ] as const) {
      const enc = stats(time(50, () => encodeChunk(cells)));
      const encoded = encodeChunk(cells);
      const dec = stats(time(50, () => decodeChunk(encoded)));
      console.log(
        `${name}: encode p50 ${enc.p50.toFixed(2)}ms p95 ${enc.p95.toFixed(2)}ms, ` +
          `decode p50 ${dec.p50.toFixed(2)}ms p95 ${dec.p95.toFixed(2)}ms, ${encoded.byteLength} bytes`
      );
    }
  });

  it('solid terrain tick cost', { timeout: 120000 }, () => {
    const chunks = new ChunkManager(2, 5, () => new Uint32Array(CHUNK_CELLS).fill(packCell(Mat.GRANITE, 20)));
    chunks.updateCenter(64, 64);
    const engine = new PhysicsEngine(chunks, true);
    // Warm up past the initial all-awake ticks before sampling steady state.
    for (let i = 0; i < 10; i++) engine.step();
    const tick = stats(time(20, () => engine.step()));
    console.log(`solid rock 11x11: tick p50 ${tick.p50.toFixed(2)}ms p95 ${tick.p95.toFixed(2)}ms`);
  });

  it('steady-state tick + rect pack with moving water', { timeout: 120000 }, () => {
    for (const radius of [4, 5] as const) {
      const chunks = new ChunkManager(1, radius, () => new Uint32Array(CHUNK_CELLS).fill(packCell(Mat.AIR, 20)));
      const center = chunks.beginCenterWindow(64, 64);
      for (let cy = center.centerCy - radius; cy <= center.centerCy + radius; cy++) {
        for (let cx = center.centerCx - radius; cx <= center.centerCx + radius; cx++) {
          chunks.prewarmChunk(cx, cy);
        }
      }
      const engine = new PhysicsEngine(chunks, true);
      engine.applyRect(-6, 0, 6, 0, Mat.BEDROCK, true);
      for (let x = -5; x <= 5; x++) {
        for (let y = -8; y < 0; y++) chunks.setCell(x, y, packCell(Mat.WATER, 20));
      }
      const { width, height } = chunks.getOrigin();
      const snap = new Uint8Array(width * height * 4);

      // First pack is full-window; subsequent dynamic ticks pack only the dirty rect.
      chunks.packSnapshot(snap, 0.5);
      const samples: number[] = [];
      for (let i = 0; i < 30; i++) {
        const t0 = performance.now();
        engine.step();
        chunks.packSnapshot(snap, 0.5);
        samples.push(performance.now() - t0);
      }
      const combined = stats(samples);
      const rect = chunks.getDirtyRect();
      console.log(
        `radius ${radius} dynamic tick+pack: p50 ${combined.p50.toFixed(2)}ms p95 ${combined.p95.toFixed(2)}ms ` +
          `(last rect ${rect.w}x${rect.h})`
      );
    }
  });
});

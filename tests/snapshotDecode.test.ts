import { describe, expect, it } from 'vitest';
import { packCell } from '../src/sim/cell.ts';
import { ChunkManager } from '../src/sim/chunkManager.ts';

/**
 * The RGBA8 snapshot packs the B channel as (variant << 6) | (state << 3) | flow.
 * The WebGL fragment shader and SimWorkerBridge.isSolid must read those exact
 * bit positions. A mismatch silently shades fluid flow as material variants and
 * drops electrical charge entirely.
 */
const SOLID = 0x7f;

/** All 128 variant/state/flow combinations, in a stable order. */
const COMBOS: Array<{ variant: number; state: number; flow: number }> = [];
for (let variant = 0; variant < 4; variant++) {
  for (let state = 0; state < 8; state++) {
    for (let flow = 0; flow < 4; flow++) {
      COMBOS.push({ variant, state, flow });
    }
  }
}

/**
 * Writes every combination into one row of a single world, packs once, and returns
 * the B-channel byte for each. One pack keeps the test fast; the bit layout is what
 * is under test, not the packing loop.
 */
function packAllCombos(): number[] {
  const chunks = new ChunkManager(1, 1, () => new Uint32Array(128 * 128));
  chunks.updateCenter(64, 64);

  const baseX = 0;
  const baseY = 0;
  COMBOS.forEach((c, i) => {
    chunks.setCell(baseX + i, baseY, packCell(SOLID, 20, c.variant, c.state, c.flow));
  });

  const { originX, originY, width, height } = chunks.getOrigin();
  const out = new Uint8Array(width * height * 4);
  chunks.packSnapshot(out, 0.5);

  return COMBOS.map((_c, i) => {
    const lx = baseX + i - originX;
    const ly = baseY - originY;
    return out[(ly * width + lx) * 4 + 2];
  });
}

describe('snapshot B-channel bit packing', () => {
  it('round-trips every variant, state, and flow combination', () => {
    const packed = packAllCombos();

    COMBOS.forEach((c, i) => {
      const b = packed[i];
      expect({ ...c, b }).toEqual({
        variant: (b >> 6) & 3,
        state: (b >> 3) & 7,
        flow: b & 3,
        b,
      });
    });
  });

  it('keeps flow out of the variant and state fields', () => {
    // A fast-flowing cell must not change the rendered variant or charge state.
    const packed = packAllCombos();
    const at = (variant: number, state: number, flow: number): number =>
      packed[COMBOS.findIndex((c) => c.variant === variant && c.state === state && c.flow === flow)];

    const still = at(2, 5, 0);
    const flowing = at(2, 5, 3);

    expect((flowing >> 6) & 3).toBe((still >> 6) & 3);
    expect((flowing >> 3) & 7).toBe((still >> 3) & 7);
    expect(flowing & 3).toBe(3);
  });

  it('renders a charged conductor as electric and an uncharged one as inert', () => {
    // Shader gate: matId == SPARK || (electric > 0.1 && cellState > 0)
    const packed = packAllCombos();
    const at = (variant: number, state: number, flow: number): number =>
      packed[COMBOS.findIndex((c) => c.variant === variant && c.state === state && c.flow === flow)];

    expect((at(0, 1, 0) >> 3) & 7).toBeGreaterThan(0);
    expect((at(0, 0, 3) >> 3) & 7).toBe(0);
  });
});

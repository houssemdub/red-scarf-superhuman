import { describe, expect, it } from 'vitest';
import {
  MAX_TEMP_C,
  MIN_TEMP_C,
  decodeTempByte,
  decodeTempRaw,
  encodeTempByte,
  encodeTempRaw,
  getFlow,
  getMat,
  getParity,
  getState,
  getTempC,
  getTempRaw,
  getVariant,
  hashVariant,
  packCell,
  setFlow,
  setParity,
  setState,
  setTempC,
  withMat,
} from '../src/sim/cell.ts';
import { MAT_COUNT, Mat } from '../src/sim/materials.ts';

describe('cell bit-packing', () => {
  it('round-trips all materials, temperatures (-200..3000°C), variant, state, flow, and parity', () => {
    const temps = [-200, -173.4, -40, 0, 20, 99.9, 100, 450.5, 1350, 1650, 2999.9, 3000];

    for (let mat = 0; mat < MAT_COUNT; mat++) {
      for (const temp of temps) {
        const variant = mat & 3;
        const state = mat & 7;
        const flow = (mat >>> 1) & 3;
        const parity = mat & 1;

        const packed = packCell(mat, temp, variant, state, flow, parity);
        expect(getMat(packed)).toBe(mat);
        expect(getTempC(packed)).toBeCloseTo(temp, 1);
        expect(getTempRaw(packed)).toBe(encodeTempRaw(temp));
        expect(decodeTempRaw(getTempRaw(packed))).toBeCloseTo(temp, 1);
        expect(getVariant(packed)).toBe(variant);
        expect(getState(packed)).toBe(state);
        expect(getFlow(packed)).toBe(flow);
        expect(getParity(packed)).toBe(parity);
      }
    }
  });

  it('clamps out-of-range temperatures to [-200, 3000]', () => {
    const tooCold = packCell(Mat.ICE, -500);
    const tooHot = packCell(Mat.MAGMA, 9000);

    expect(getTempC(tooCold)).toBe(MIN_TEMP_C);
    expect(getTempC(tooHot)).toBe(MAX_TEMP_C);
  });

  it('mutates individual fields without corrupting adjacent bitfields', () => {
    let cell = packCell(Mat.SAND, 25.5, 3, 5, 2, 1);

    cell = setTempC(cell, 1680.2);
    expect(getMat(cell)).toBe(Mat.SAND);
    expect(getTempC(cell)).toBeCloseTo(1680.2, 1);
    expect(getVariant(cell)).toBe(3);
    expect(getState(cell)).toBe(5);
    expect(getFlow(cell)).toBe(2);
    expect(getParity(cell)).toBe(1);

    cell = setFlow(cell, 1);
    expect(getFlow(cell)).toBe(1);
    expect(getState(cell)).toBe(5);
    expect(getParity(cell)).toBe(1);

    cell = setState(cell, 7);
    expect(getState(cell)).toBe(7);
    expect(getVariant(cell)).toBe(3);
    expect(getFlow(cell)).toBe(1);

    cell = setParity(cell, 0);
    expect(getParity(cell)).toBe(0);
    expect(getTempC(cell)).toBeCloseTo(1680.2, 1);

    cell = withMat(cell, Mat.MOLTEN_GLASS);
    expect(getMat(cell)).toBe(Mat.MOLTEN_GLASS);
    expect(getTempC(cell)).toBeCloseTo(1680.2, 1);
    expect(getVariant(cell)).toBe(3);
    expect(getState(cell)).toBe(7);
    expect(getFlow(cell)).toBe(1);
  });

  it('encodes and decodes compact RGBA8 temperature bytes accurately', () => {
    expect(encodeTempByte(MIN_TEMP_C)).toBe(0);
    expect(encodeTempByte(MAX_TEMP_C)).toBe(255);
    expect(decodeTempByte(0)).toBe(MIN_TEMP_C);
    expect(decodeTempByte(255)).toBe(MAX_TEMP_C);

    for (const t of [-200, -50, 20, 100, 700, 1650, 3000]) {
      const b = encodeTempByte(t);
      expect(b).toBeGreaterThanOrEqual(0);
      expect(b).toBeLessThanOrEqual(255);
      expect(Math.abs(decodeTempByte(b) - t)).toBeLessThanOrEqual(7);
    }
  });

  it('produces deterministic 2-bit variant hashes', () => {
    for (let y = -10; y <= 10; y++) {
      for (let x = -10; x <= 10; x++) {
        const v = hashVariant(x, y);
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(3);
        expect(hashVariant(x, y)).toBe(v);
      }
    }
  });
});

import { describe, expect, it } from 'vitest';
import { CHUNK_CELLS, getMat, getTempC, packCell } from '../src/sim/cell.ts';
import { ChunkManager } from '../src/sim/chunkManager.ts';
import { Mat } from '../src/sim/materials.ts';
import { PhysicsEngine } from '../src/sim/physicsStep.ts';
import { InputManager } from '../src/input/inputManager.ts';
import { PlayerController } from '../src/player/playerController.ts';
import { PowerSystem } from '../src/powers/powerSystem.ts';
import { POWER_LIST, type WorldGridView } from '../src/types.ts';

function flatWorld(groundY = 40): WorldGridView {
  return {
    originX: -500,
    originY: -2000,
    width: 1000,
    height: 2500,
    getMat: (_wx: number, wy: number) => (wy >= groundY ? 1 : 0),
    getTempC: () => 20,
    isSolid: (_wx: number, wy: number) => wy >= groundY,
    isLiquid: () => false,
    inspect: () => null,
  };
}

function ambientWorld() {
  const chunks = new ChunkManager(1, 1, () => new Uint32Array(CHUNK_CELLS).fill(packCell(Mat.AIR, 20)));
  chunks.updateCenter(0, 0);
  return { chunks, engine: new PhysicsEngine(chunks, false) };
}

describe('composed power archetypes', () => {
  const ids = ['implosion', 'arc_chain', 'thermal_inversion'] as const;

  it('registers all three in POWER_LIST with unique ids', () => {
    const all = POWER_LIST.map((p) => p.id);
    expect(new Set(all).size).toBe(all.length);
    for (const id of ids) expect(all).toContain(id);
  });

  it('emits worker commands and VFX for each new power', () => {
    for (const id of ids) {
      const world = flatWorld(40);
      const input = new InputManager('zqsd', undefined, false);
      const player = new PlayerController(0, 20);
      player.snapToGround(world, 0, 20);
      player.setPowerOutput(80);
      const powers = new PowerSystem();

      powers.selectPower(id);
      input.mouseWorldX = 60;
      input.mouseWorldY = 36;
      input.mouseLeft = true;
      input.mouseLeftPressed = true;
      const out = powers.update(input, player, world, 1 / 60);

      expect(out.commands.length, `${id} emitted no command`).toBeGreaterThan(0);
      expect(out.vfx.length, `${id} emitted no vfx`).toBeGreaterThan(0);
    }
  });

  it('thermal inversion mirrors the local heat gradient', () => {
    const { chunks, engine } = ambientWorld();

    // Hot block on the left, cold block on the right.
    for (let x = -6; x < 0; x++) {
      for (let y = -2; y <= 2; y++) chunks.setCell(x, y, packCell(Mat.GRANITE, 900));
    }
    for (let x = 0; x < 6; x++) {
      for (let y = -2; y <= 2; y++) chunks.setCell(x, y, packCell(Mat.GRANITE, -100));
    }
    const hotBefore = getTempC(chunks.getCell(-3, 0));
    const coldBefore = getTempC(chunks.getCell(3, 0));
    expect(hotBefore).toBeGreaterThan(coldBefore);

    engine.applyThermalInversion(0, 0, 10, 1, 5);

    const hotAfter = getTempC(chunks.getCell(-3, 0));
    const coldAfter = getTempC(chunks.getCell(3, 0));

    // The gradient must invert: the hot side cools, the cold side warms.
    expect(hotAfter).toBeLessThan(hotBefore);
    expect(coldAfter).toBeGreaterThan(coldBefore);
  });

  it('world generation seeds saline pools and lumen crystal', () => {
    // Scan a band of cave chunks; both materials should appear somewhere.
    const chunks = new ChunkManager(7429183, 2);
    let brine = 0;
    let lumen = 0;
    for (let cy = 3; cy <= 6; cy++) {
      for (let cx = -2; cx <= 2; cx++) {
        chunks.updateCenter(cx * 128, cy * 128, undefined, 25);
        const { originX, originY, width, height } = chunks.getOrigin();
        for (let y = originY; y < originY + height; y += 3) {
          for (let x = originX; x < originX + width; x += 3) {
            const m = getMat(chunks.getCell(x, y));
            if (m === Mat.BRINE) brine++;
            else if (m === Mat.LUMEN_CRYSTAL) lumen++;
          }
        }
      }
    }
    expect(brine).toBeGreaterThan(0);
    expect(lumen).toBeGreaterThan(0);
  });
});

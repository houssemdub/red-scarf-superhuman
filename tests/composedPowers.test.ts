import { describe, expect, it } from 'vitest';
import { getMat } from '../src/sim/cell.ts';
import { Mat } from '../src/sim/materials.ts';
import { InputManager } from '../src/input/inputManager.ts';
import { PlayerController } from '../src/player/playerController.ts';
import { PowerSystem } from '../src/powers/powerSystem.ts';
import { POWER_LIST, type WorldGridView } from '../src/types.ts';
import { generateChunk } from '../src/world/worldGen.ts';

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

describe('composed power archetypes', () => {
  const ids = ['implosion', 'arc_chain'] as const;

  it('registers all in POWER_LIST with unique ids', () => {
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

  it('world generation seeds saline pools and lumen crystal', () => {
    // Scan a band of cave chunks; both materials should appear somewhere.
    const seed = 7429183;
    let brine = 0;
    let lumen = 0;
    for (let cy = 3; cy <= 6; cy++) {
      for (let cx = -2; cx <= 2; cx++) {
        const cells = generateChunk(seed, cx, cy);
        for (let i = 0; i < cells.length; i += 3) {
          const m = getMat(cells[i]);
          if (m === Mat.BRINE) brine++;
          else if (m === Mat.LUMEN_CRYSTAL) lumen++;
        }
      }
    }
    expect(brine).toBeGreaterThan(0);
    expect(lumen).toBeGreaterThan(0);
  });
});

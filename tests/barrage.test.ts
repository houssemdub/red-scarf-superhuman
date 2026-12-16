import { describe, expect, it } from 'vitest';
import { InputManager } from '../src/input/inputManager.ts';
import { PlayerController } from '../src/player/playerController.ts';
import { PowerSystem } from '../src/powers/powerSystem.ts';
import type { WorldGridView } from '../src/types.ts';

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

describe('Ki Blast Barrage visuals', () => {
  it('emits layered blasts, muzzle flares, sparks, impacts, and heavy tracers', () => {
    const world = flatWorld(40);
    const input = new InputManager('zqsd', undefined, false);
    const player = new PlayerController(0, 20);
    player.snapToGround(world, 0, 20);
    player.setPowerOutput(80);
    const powers = new PowerSystem();
    powers.selectPower('ki_blast_barrage');

    input.mouseWorldX = 60;
    input.mouseWorldY = 40;
    input.mouseLeft = true;

    const seen = new Set<string>();
    let heavy = false;
    let blastCount = 0;
    for (let f = 0; f < 50; f++) {
      input.mouseLeftPressed = f === 0;
      const out = powers.update(input, player, world, 1 / 60);
      for (const v of out.vfx) {
        seen.add(v.kind);
        if (v.kind === 'ki_blast') {
          blastCount++;
          if (v.heavy) heavy = true;
        }
      }
    }

    expect(seen.has('ki_blast')).toBe(true);
    expect(seen.has('ki_muzzle')).toBe(true);
    expect(seen.has('ki_spark')).toBe(true);
    expect(seen.has('ki_impact')).toBe(true);
    expect(blastCount).toBeGreaterThan(3);
    expect(heavy).toBe(true);
  });

  it('charges the Kamehameha wave, fires a layered beam, and boils sparks off the tip', () => {
    const world = flatWorld(400);
    const input = new InputManager('zqsd', undefined, false);
    const player = new PlayerController(0, 20);
    player.snapToGround(world, 0, 20);
    player.setPowerOutput(90);
    const powers = new PowerSystem();
    powers.selectPower('energy_beam');

    input.mouseWorldX = 300;
    input.mouseWorldY = 20;
    input.mouseLeft = true;

    const charged = new Set<string>();
    for (let f = 0; f < 45; f++) {
      input.mouseLeftPressed = f === 0;
      const out = powers.update(input, player, world, 1 / 60);
      for (const v of out.vfx) charged.add(v.kind);
    }
    expect(charged.has('energy_charge')).toBe(true);

    input.mouseLeft = false;
    input.mouseLeftPressed = false;
    const fired = new Set<string>();
    for (let f = 0; f < 20; f++) {
      const out = powers.update(input, player, world, 1 / 60);
      for (const v of out.vfx) fired.add(v.kind);
    }

    expect(fired.has('energy_beam')).toBe(true);
    expect(fired.has('ki_spark')).toBe(true);
    expect(fired.has('shockwave_ring')).toBe(true);
  });
});

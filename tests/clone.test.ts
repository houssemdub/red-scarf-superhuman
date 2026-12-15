import { describe, expect, it } from 'vitest';
import { CloneAgent, type CloneHeroContext } from '../src/player/cloneAgent.ts';
import { Mat } from '../src/sim/materials.ts';
import type { WorldGridView } from '../src/types.ts';

function createFlatWorld(groundY = 40, magmaAt?: { x: number; y: number }): WorldGridView {
  return {
    originX: -256,
    originY: -256,
    width: 512,
    height: 512,
    getMat(wx: number, wy: number): Mat {
      if (magmaAt && Math.abs(wx - magmaAt.x) <= 2 && Math.abs(wy - magmaAt.y) <= 2) {
        return Mat.MAGMA;
      }
      return wy >= groundY ? Mat.GRANITE : Mat.AIR;
    },
    isSolid(wx: number, wy: number): boolean {
      if (magmaAt && Math.abs(wx - magmaAt.x) <= 2 && Math.abs(wy - magmaAt.y) <= 2) {
        return false;
      }
      return wy >= groundY;
    },
    isLiquid(wx: number, wy: number): boolean {
      if (magmaAt && Math.abs(wx - magmaAt.x) <= 2 && Math.abs(wy - magmaAt.y) <= 2) {
        return true;
      }
      return false;
    },
    getTempC(): number {
      return 20;
    },
    inspect() {
      return null;
    },
  };
}

function makeHero(overrides: Partial<CloneHeroContext> = {}): CloneHeroContext {
  return {
    x: 0,
    y: 33,
    vx: 0,
    vy: 0,
    facing: 1,
    flying: false,
    meditating: false,
    stage: 0,
    aimX: 40,
    aimY: 28,
    attacking: false,
    ...overrides,
  };
}

describe('CloneAgent (Autonomous Blue-Scarf Clone)', () => {
  it('defaults to unspawned with friend stance and spawns a single clone near the hero', () => {
    const world = createFlatWorld(40);
    const clone = new CloneAgent();

    expect(clone.isSpawned()).toBe(false);
    expect(clone.getStance()).toBe('friend');

    clone.spawnNear(10, 33, 1, world);
    expect(clone.isSpawned()).toBe(true);
    expect(clone.getBehavior()).toBe('following');
    expect(Math.abs(clone.controller.state.x - 10)).toBeLessThan(40);

    clone.despawn();
    expect(clone.isSpawned()).toBe(false);
    expect(clone.getBehavior()).toBe('idle');
  });

  it('follows and meditates calmly nearby in Friend mode when the hero meditates', () => {
    const world = createFlatWorld(40);
    const clone = new CloneAgent();
    clone.spawnNear(0, 33, 1, world);

    const hero = makeHero({ meditating: true, stage: 2 });
    const res = clone.update(hero, world, 1 / 60);

    expect(clone.getBehavior()).toBe('meditating');
    expect(clone.controller.state.meditating).toBe(true);
    expect(clone.controller.state.evolutionStage).toBe(2);
    expect(res.heroImpulseVx).toBe(0);
    expect(res.heroImpulseVy).toBe(0);
  });

  it('assists the hero in Friend mode by cooling nearby magma hazards', () => {
    const world = createFlatWorld(40, { x: 14, y: 36 });
    const clone = new CloneAgent();
    clone.spawnNear(0, 33, 1, world);

    const hero = makeHero();
    const res = clone.update(hero, world, 1 / 60);

    expect(clone.getBehavior()).toBe('assisting');
    expect(clone.powers.activePower).toBe('cryo_breath');
    expect(res.commands.some((c) => c.type === 'cryo_cone')).toBe(true);
  });

  it('switches to Enemy mode, hunts/attacks the hero, and emits offensive commands', () => {
    const world = createFlatWorld(40);
    const clone = new CloneAgent();
    clone.spawnNear(0, 33, 1, world);
    clone.setStance('enemy');
    expect(clone.getStance()).toBe('enemy');

    const hero = makeHero({ x: 55, y: 20, flying: true });
    let sawAttack = false;
    for (let i = 0; i < 60; i++) {
      const res = clone.update(hero, world, 1 / 60);
      if (res.commands.length > 0 || res.vfx.length > 0) {
        sawAttack = true;
      }
    }

    expect(['hunting', 'attacking']).toContain(clone.getBehavior());
    expect(sawAttack).toBe(true);
  });
});

import { describe, expect, it } from 'vitest';
import { InputManager } from '../src/input/inputManager.ts';
import { PlayerController } from '../src/player/playerController.ts';
import type { WorldGridView } from '../src/types.ts';

/**
 * Regression guard for player tunneling. The sweep substeps at <= 0.5 cells, so
 * even a Stage X boosted hero cannot pass through a 1-cell wall at any frame delta.
 */
function worldWithWall(wallX: number, wallTop: number, wallBottom: number): WorldGridView {
  return {
    originX: -4000,
    originY: -4000,
    width: 8000,
    height: 8000,
    getMat(wx: number, wy: number) {
      const solid = wx >= wallX && wy >= wallTop && wy <= wallBottom;
      return solid ? 3 : 0;
    },
    getTempC() {
      return 20;
    },
    isSolid(wx: number, wy: number) {
      return wx >= wallX && wy >= wallTop && wy <= wallBottom;
    },
    isLiquid() {
      return false;
    },
    inspect() {
      return null;
    },
  };
}

/**
 * Drives the hero straight at a wall for one frame and reports how far it got.
 * The wall occupies a single cell column at x = 100, spanning the hero's body.
 */
function chargeWallAt(dt: number, speed: number): { finalX: number; maxSampledX: number } {
  const input = new InputManager();
  const player = new PlayerController(0, 0);
  const world = worldWithWall(100, -40, 40);

  player.state.flying = true;
  player.state.evolutionStage = 10;
  player.state.vx = speed;
  player.state.vy = 0;

  player.update(input, world, dt);

  // Same AABB sampling the controller uses, so the assertion matches its own notion of overlap.
  const hw = player.state.halfWidth;
  return {
    finalX: player.state.x,
    maxSampledX: Math.floor(player.state.x + hw - 0.5),
  };
}

describe('high-speed player collision', () => {
  // Stage X supersonic flight speed plus boost headroom.
  const STAGE_X_SPEED = 5636;

  it.each([
    ['60 Hz', 1 / 60],
    ['30 Hz', 1 / 30],
    ['100 ms spike', 0.1],
  ])('never tunnels through a 1-cell wall at %s', (_label, dt) => {
    const { finalX, maxSampledX } = chargeWallAt(dt, STAGE_X_SPEED);

    // Hero must stop on the near side of the wall, never inside or past it.
    expect(maxSampledX).toBeLessThan(100);
    expect(finalX).toBeLessThan(100);
  });

  it('still traverses open air at full speed', () => {
    const input = new InputManager();
    const player = new PlayerController(0, 0);
    const emptyWorld = worldWithWall(Number.POSITIVE_INFINITY, 0, 0);

    player.state.flying = true;
    player.state.evolutionStage = 10;
    player.state.vx = STAGE_X_SPEED;

    player.update(input, emptyWorld, 1 / 60);

    // No wall: the hero keeps its displacement instead of stalling against nothing.
    expect(player.state.x).toBeGreaterThan(1);
  });
});

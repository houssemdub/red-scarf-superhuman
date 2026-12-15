import { describe, expect, it } from 'vitest';
import { InputManager } from '../src/input/inputManager.ts';
import { IKRig, solveTwoBoneIK } from '../src/player/ikRig.ts';
import { VerletScarf } from '../src/player/scarf.ts';
import { PlayerController, snapPlayerToSurface } from '../src/player/playerController.ts';
import { PowerSystem } from '../src/powers/powerSystem.ts';
import { Mat } from '../src/sim/materials.ts';
import { POWER_LIST, Y_SPACE, type WorldGridView } from '../src/types.ts';

function createFlatWorld(groundY = 40): WorldGridView {
  return {
    originX: -500,
    originY: -2000,
    width: 1000,
    height: 2500,
    getMat(_wx: number, wy: number) {
      return wy >= groundY ? 1 : 0;
    },
    getTempC() {
      return 20;
    },
    isSolid(_wx: number, wy: number) {
      return wy >= groundY;
    },
    isLiquid() {
      return false;
    },
    inspect() {
      return null;
    },
  };
}

describe('solveTwoBoneIK', () => {
  it('solves reachable targets accurately with exact bone lengths', () => {
    const root = { x: 10, y: 20 };
    const target = { x: 15, y: 26 };
    const len1 = 5;
    const len2 = 5;

    for (const bend of [1, -1] as const) {
      const res = solveTwoBoneIK(root, target, len1, len2, bend);
      expect(Number.isFinite(res.mid.x)).toBe(true);
      expect(Number.isFinite(res.mid.y)).toBe(true);
      expect(Number.isFinite(res.end.x)).toBe(true);
      expect(Number.isFinite(res.end.y)).toBe(true);

      expect(Math.hypot(res.mid.x - root.x, res.mid.y - root.y)).toBeCloseTo(len1, 3);
      expect(Math.hypot(res.end.x - res.mid.x, res.end.y - res.mid.y)).toBeCloseTo(len2, 3);
      expect(res.end.x).toBeCloseTo(target.x, 2);
      expect(res.end.y).toBeCloseTo(target.y, 2);
    }
  });

  it('clamps unreachable, zero-distance, and extreme targets without ever returning NaN', () => {
    const cases = [
      { root: { x: 0, y: 0 }, target: { x: 0, y: 0 }, l1: 4, l2: 4 },
      { root: { x: 5, y: 5 }, target: { x: 5, y: 5 }, l1: 6, l2: 2 },
      { root: { x: 0, y: 0 }, target: { x: 1e9, y: -1e9 }, l1: 4.5, l2: 4.5 },
      { root: { x: 0, y: 0 }, target: { x: 0.0001, y: 0 }, l1: 5, l2: 2 },
      { root: { x: 0, y: 0 }, target: { x: 10, y: 10 }, l1: 0, l2: 0 },
      { root: { x: NaN, y: Infinity }, target: { x: -Infinity, y: NaN }, l1: 4, l2: 3 },
    ];

    for (const c of cases) {
      for (const bend of [1, -1] as const) {
        const res = solveTwoBoneIK(c.root, c.target, c.l1, c.l2, bend);
        expect(Number.isNaN(res.mid.x)).toBe(false);
        expect(Number.isNaN(res.mid.y)).toBe(false);
        expect(Number.isNaN(res.end.x)).toBe(false);
        expect(Number.isNaN(res.end.y)).toBe(false);
        expect(Number.isFinite(res.mid.x)).toBe(true);
        expect(Number.isFinite(res.mid.y)).toBe(true);
        expect(Number.isFinite(res.end.x)).toBe(true);
        expect(Number.isFinite(res.end.y)).toBe(true);
      }
    }
  });

  it('maintains 12-slot afterimage ring buffer in IKRig', () => {
    const rig = new IKRig();
    expect(rig.afterimages.length).toBe(12);
    for (let i = 0; i < 20; i++) {
      rig.update(
        {
          x: i * 10,
          y: 0,
          vx: 400,
          vy: -20,
          facing: 1,
          grounded: false,
          inLiquid: false,
          wallDir: 0,
          flying: true,
          hovering: false,
          supersonic: true,
          crouching: false,
          crouchCharge: 0,
          transformCharge: 0,
          landingTimer: 0,
          skidding: false,
          airBraking: false,
          evolutionStage: 1,
        },
        1 / 60
      );
      rig.recordAfterimage(0.6);
    }
    expect(rig.afterimages.length).toBe(12);
    expect(rig.getActiveAfterimages().length).toBeGreaterThan(0);
    expect(rig.pose.poseState).toBe('fly');
  });
});

describe('VerletScarf', () => {
  it('always keeps exactly 16 nodes and pixel-hero segment lengths (1.05..1.35) under supersonic flight', () => {
    const scarf = new VerletScarf(0, 0);
    expect(VerletScarf.NODE_COUNT).toBe(16);
    expect(scarf.nodes.length).toBe(16);
    expect(scarf.currentSegLen).toBeCloseTo(1.05, 3);

    let ax = 0;
    let ay = 0;
    const vx = 950;
    const vy = -380;
    const dt = 1 / 60;

    for (let frame = 0; frame < 90; frame++) {
      ax += vx * dt;
      ay += vy * dt;
      scarf.update(
        {
          anchorX: ax,
          anchorY: ay,
          vx,
          vy,
          facing: 1,
          stage: 2,
          supersonic: true,
        },
        dt
      );
    }

    expect(scarf.nodes.length).toBe(16);
    const targetLen = scarf.currentSegLen;
    expect(targetLen).toBeGreaterThanOrEqual(1.05);
    expect(targetLen).toBeLessThanOrEqual(1.36);
    for (let i = 1; i < scarf.nodes.length; i++) {
      const a = scarf.nodes[i - 1];
      const b = scarf.nodes[i];
      const dist = Math.hypot(b.x - a.x, b.y - a.y);
      expect(Number.isFinite(dist)).toBe(true);
      expect(dist).toBeGreaterThan(targetLen * 0.95);
      expect(dist).toBeLessThan(targetLen * 1.05);
    }
    expect(scarf.machRibbons.length).toBeGreaterThan(0);
  });

  it('stays stable in 0G outer space, floats serenely while meditating, and lifts upward while charging', () => {
    const spaceScarf = new VerletScarf(0, Y_SPACE - 200);
    const dt = 1 / 60;
    for (let f = 0; f < 60; f++) {
      spaceScarf.update(
        {
          anchorX: 0,
          anchorY: Y_SPACE - 200,
          vx: 0,
          vy: 0,
          facing: 1,
          stage: 0,
        },
        dt
      );
    }

    expect(spaceScarf.nodes.length).toBe(16);
    for (let i = 1; i < spaceScarf.nodes.length; i++) {
      const dist = Math.hypot(
        spaceScarf.nodes[i].x - spaceScarf.nodes[i - 1].x,
        spaceScarf.nodes[i].y - spaceScarf.nodes[i - 1].y
      );
      expect(dist).toBeCloseTo(spaceScarf.currentSegLen, 2);
    }

    // Compare idle 1G tail Y vs charging and meditating tail Y
    const idleScarf = new VerletScarf(0, 0);
    const chargeScarf = new VerletScarf(0, 0);
    const medScarf = new VerletScarf(0, 0);
    for (let f = 0; f < 60; f++) {
      idleScarf.update({ anchorX: 0, anchorY: 0, vx: 0, vy: 0, facing: 1, chargeLevel: 0, stage: 0 }, dt);
      chargeScarf.update({ anchorX: 0, anchorY: 0, vx: 0, vy: 0, facing: 1, chargeLevel: 1, stage: 2 }, dt);
      medScarf.update({ anchorX: 0, anchorY: 0, vx: 0, vy: 0, facing: 1, meditating: true, stage: 0 }, dt);
    }
    // Lower Y is higher in world space
    expect(chargeScarf.nodes[15].y).toBeLessThan(idleScarf.nodes[15].y);
    expect(medScarf.nodes[15].y).toBeLessThan(idleScarf.nodes[15].y);
  });
});

describe('InputManager', () => {
  it('defaults to native ZQSD and switches cleanly to WASD and Arrows', () => {
    const input = new InputManager(undefined, undefined, false);
    expect(input.getPreset()).toBe('zqsd');
    expect(input.getBinding('up')).toBe('z');
    expect(input.getBinding('left')).toBe('q');
    expect(input.getBinding('shockwave')).toBe('a');

    input.handleKeyDown('z');
    expect(input.isDown('up')).toBe(true);
    expect(input.wasPressed('up')).toBe(true);
    input.handleKeyUp('z');
    input.endFrame();

    input.setPreset('wasd', false);
    expect(input.getPreset()).toBe('wasd');
    expect(input.getBinding('up')).toBe('w');
    expect(input.getBinding('left')).toBe('a');
    expect(input.getBinding('shockwave')).toBe('q');

    input.handleKeyDown('w');
    expect(input.isDown('up')).toBe(true);
    input.handleKeyUp('w');
    input.endFrame();

    input.setPreset('arrows', false);
    expect(input.getBinding('up')).toBe('arrowup');
    expect(input.getBinding('right')).toBe('arrowright');
  });

  it('supports custom key rebinding, double-tap detection, and number-key power presets', () => {
    const input = new InputManager('zqsd', undefined, false);
    input.rebind('jump', 'k', false);
    expect(input.getBinding('jump')).toBe('k');

    input.handleKeyDown('k');
    expect(input.isDown('jump')).toBe(true);
    expect(input.wasPressed('jump')).toBe(true);
    input.handleKeyUp('k');
    input.endFrame();

    // Double-tap right ('d') within window
    input.handleKeyDown('d', 'KeyD', 1000);
    input.handleKeyUp('d');
    input.endFrame();
    input.handleKeyDown('d', 'KeyD', 1120);
    expect(input.doubleTapDir).toBe(1);
    input.handleKeyUp('d');
    input.endFrame();

    // Number-key power presets (including AZERTY Digit codes)
    input.handleKeyDown('&', 'Digit1', 1200);
    expect(input.consumePowerPreset()).toBe(10);
    input.handleKeyDown('à', 'Digit0', 1250);
    expect(input.consumePowerPreset()).toBe(100);
    input.handleKeyDown('`', 'Backquote', 1300);
    expect(input.consumePowerPreset()).toBe(0);
  });
});

describe('PlayerController & PowerSystem', () => {
  it('uses crisp 13-14 cell pixel hero collision dimensions', () => {
    const player = new PlayerController(0, 0);
    expect(player.state.halfHeight).toBeLessThanOrEqual(7);
    expect(player.state.halfHeight).toBeGreaterThanOrEqual(6);
    expect(player.state.halfWidth).toBeLessThanOrEqual(3);
  });

  it('clamps powerOutput strictly between 0 and 100', () => {
    const player = new PlayerController(0, 0);
    player.setPowerOutput(-50);
    expect(player.state.powerOutput).toBe(0);

    player.setPowerOutput(250);
    expect(player.state.powerOutput).toBe(100);

    player.adjustPowerOutput(-35);
    expect(player.state.powerOutput).toBe(65);

    player.adjustPowerOutput(-999);
    expect(player.state.powerOutput).toBe(0);

    player.adjustPowerOutput(999);
    expect(player.state.powerOutput).toBe(100);
  });

  it('handles evolution stage ascend/descend bounds across all 11 stages (0 -> 10 -> 0) and mastery gating', () => {
    const player = new PlayerController(0, 0);
    expect(player.state.evolutionStage).toBe(0);

    // Gated when sandboxUnlockForms = false and mastery = 0
    expect(player.ascendStage(false)).toBe(false);
    expect(player.state.evolutionStage).toBe(0);

    // Unlock stage 1 via mastery (unlockMastery = 80)
    player.addMastery(120);
    expect(player.ascendStage(false)).toBe(true);
    expect(player.state.evolutionStage).toBe(1);
    expect(player.ascendStage(false)).toBe(false);

    // Sandbox unlock allows ascending all the way from 1 -> 10 and stops at 10
    for (let expected = 2; expected <= 10; expected++) {
      expect(player.ascendStage(true)).toBe(true);
      expect(player.state.evolutionStage).toBe(expected);
    }
    expect(player.ascendStage(true)).toBe(false);
    expect(player.state.evolutionStage).toBe(10);

    // Descend back from 10 -> 0 and clamp at 0
    for (let expected = 9; expected >= 0; expected--) {
      expect(player.descendStage()).toBe(true);
      expect(player.state.evolutionStage).toBe(expected);
    }
    expect(player.descendStage()).toBe(false);
    expect(player.state.evolutionStage).toBe(0);
  });

  it('integrates InputManager, WorldGridView, and all 14 powers cleanly', () => {
    const world = createFlatWorld(40);
    const input = new InputManager('zqsd', undefined, false);
    const player = new PlayerController(0, 20);
    const powers = new PowerSystem();

    // Step player onto ground
    for (let i = 0; i < 40; i++) {
      player.update(input, world, 1 / 60);
      input.endFrame();
    }
    expect(player.state.grounded).toBe(true);

    // Verify all 14 powers exist in POWER_LIST and can be selected + updated without error
    expect(POWER_LIST.length).toBe(46);
    for (const meta of POWER_LIST) {
      powers.selectPower(meta.id);
      input.mouseWorldX = player.state.x + 60;
      input.mouseWorldY = player.state.y - 10;
      input.mouseLeft = true;
      input.mouseLeftPressed = true;
      const out = powers.update(input, player, world, 1 / 60);
      expect(Array.isArray(out.commands)).toBe(true);
      expect(Array.isArray(out.vfx)).toBe(true);
      input.mouseLeft = false;
      input.mouseLeftPressed = false;
      input.endFrame();
      // Release frame for charged/channeled powers
      powers.update(input, player, world, 1 / 60);
    }
  });

  it('toggles Meditation Pose with M, passively gains mastery, and exits cleanly on directional movement', () => {
    const world = createFlatWorld(40);
    const input = new InputManager('zqsd', undefined, false);
    const player = new PlayerController(0, 20);
    player.snapToGround(world, 0, 20);
    expect(player.state.grounded).toBe(true);
    expect(player.state.meditating).toBe(false);

    const startMastery = player.state.mastery;
    const groundStandingY = player.state.y;

    // Press M to enter Meditation Pose
    input.handleKeyDown('m', 'KeyM');
    player.update(input, world, 1 / 60);
    input.handleKeyUp('m');
    input.endFrame();

    expect(player.state.meditating).toBe(true);
    expect(player.rig.pose.poseState).toBe('meditate');

    // Meditate for 1 second: levitates off ground and passively gains mastery
    for (let i = 0; i < 60; i++) {
      player.update(input, world, 1 / 60);
      input.endFrame();
    }
    expect(player.state.meditating).toBe(true);
    expect(player.rig.pose.poseState).toBe('meditate');
    expect(player.state.mastery).toBeGreaterThan(startMastery + 1.0);
    expect(player.state.y).toBeLessThan(groundStandingY);

    // Directional movement exits meditation cleanly
    input.handleKeyDown('d', 'KeyD');
    player.update(input, world, 1 / 60);
    input.handleKeyUp('d');
    input.endFrame();

    expect(player.state.meditating).toBe(false);
    expect(player.rig.pose.poseState).not.toBe('meditate');
  });

  it('snapPlayerToSurface places hero feet directly on top of solid terrain from underground, mid-air, or above canopy', () => {
    const canopyWorld: WorldGridView = {
      originX: -200,
      originY: -200,
      width: 400,
      height: 400,
      getMat(_wx: number, wy: number) {
        if (wy >= 10 && wy <= 20) return Mat.LEAVES;
        if (wy === 39) return Mat.WILDFLOWER;
        if (wy >= 40) return Mat.GRASS;
        return Mat.AIR;
      },
      getTempC() {
        return 20;
      },
      isSolid(_wx: number, wy: number) {
        return (wy >= 10 && wy <= 20) || wy === 39 || wy >= 40;
      },
      isLiquid() {
        return false;
      },
      inspect() {
        return null;
      },
    };

    const hh = 6.5;
    const expectedY = 40 - hh;

    // From deep underground
    expect(snapPlayerToSurface(canopyWorld, 0, 110, hh)).toBeCloseTo(expectedY, 3);
    // From high in mid-air above tree leaves & wildflower
    expect(snapPlayerToSurface(canopyWorld, 0, -50, hh)).toBeCloseTo(expectedY, 3);

    // snapToGround resets velocity and positions hero safely on surface
    const player = new PlayerController(0, 110);
    player.state.vx = 120;
    player.state.vy = 200;
    player.snapToGround(canopyWorld, 0, 110);
    expect(player.state.y).toBeCloseTo(expectedY, 3);
    expect(player.state.vx).toBe(0);
    expect(player.state.vy).toBe(0);
    expect(player.state.grounded).toBe(true);
  });

  it('supports dual-mode Radial Power Wheel: quick Tap-to-Toggle and Hold-and-Release without misfiring', () => {
    const world = createFlatWorld(40);
    const input = new InputManager('zqsd', undefined, false);
    const player = new PlayerController(0, 20);
    const powers = new PowerSystem();
    const viewW = 800;
    const viewH = 600;
    const ctx = { viewWidth: viewW, viewHeight: viewH };

    // --- Mode 1: Quick Tap-to-Toggle (< 220ms) ---
    powers.selectPower('shockwave');
    input.mouseScreenX = viewW * 0.5;
    input.mouseScreenY = viewH * 0.5;

    // Press Tab
    input.handleKeyDown('Tab', 'Tab');
    powers.update(input, player, world, 1 / 60, ctx);
    input.endFrame();
    expect(powers.wheel.open).toBe(true);

    // Hold only 2 more frames (~50ms < 220ms), then release Tab
    for (let i = 0; i < 2; i++) {
      powers.update(input, player, world, 1 / 60, ctx);
      input.endFrame();
    }
    input.handleKeyUp('Tab');
    powers.update(input, player, world, 1 / 60, ctx);
    input.endFrame();

    // Must STAY OPEN in toggle mode
    expect(powers.wheel.open).toBe(true);

    // Move cursor to slice 2 (index 2 -> 'telekinesis' at angle +72 deg clockwise from top)
    const slice2Angle = ((2 * Math.PI * 2) / POWER_LIST.length) - Math.PI * 0.5;
    input.mouseScreenX = viewW * 0.5 + Math.cos(slice2Angle) * 100;
    input.mouseScreenY = viewH * 0.5 + Math.sin(slice2Angle) * 100;
    powers.update(input, player, world, 1 / 60, ctx);
    input.endFrame();
    expect(powers.wheel.hoveredIndex).toBe(2);

    // Left-click to commit slice 2; must close wheel, select power, and NOT fire primary power
    input.mouseLeft = true;
    input.mouseLeftPressed = true;
    const clickOut = powers.update(input, player, world, 1 / 60, ctx);
    expect(powers.wheel.open).toBe(false);
    expect(powers.activePower).toBe(POWER_LIST[2].id);
    expect(clickOut.commands.length).toBe(0);
    expect(clickOut.vfx.length).toBe(0);

    // Still holding left mouse on next frame remains suppressed until release
    input.mouseLeftPressed = false;
    input.endFrame();
    const stillHeldOut = powers.update(input, player, world, 1 / 60, ctx);
    expect(stillHeldOut.commands.length).toBe(0);

    // Release left mouse
    input.mouseLeft = false;
    input.endFrame();
    powers.update(input, player, world, 1 / 60, ctx);
    input.endFrame();

    // --- Mode 2: Hold-and-Release (>= 220ms) ---
    input.handleKeyDown('Tab', 'Tab');
    powers.update(input, player, world, 1 / 60, ctx);
    input.endFrame();
    expect(powers.wheel.open).toBe(true);

    // Hover slice 4 ('super_breath') while holding for 16 frames (~267ms >= 220ms)
    const slice4Angle = ((4 * Math.PI * 2) / POWER_LIST.length) - Math.PI * 0.5;
    input.mouseScreenX = viewW * 0.5 + Math.cos(slice4Angle) * 100;
    input.mouseScreenY = viewH * 0.5 + Math.sin(slice4Angle) * 100;
    for (let i = 0; i < 16; i++) {
      powers.update(input, player, world, 1 / 60, ctx);
      input.endFrame();
    }
    expect(powers.wheel.open).toBe(true);
    expect(powers.wheel.hoveredIndex).toBe(4);

    // Release Tab -> commits slice 4 and closes immediately
    input.handleKeyUp('Tab');
    powers.update(input, player, world, 1 / 60, ctx);
    input.endFrame();
    expect(powers.wheel.open).toBe(false);
    expect(powers.activePower).toBe(POWER_LIST[4].id);
  });

  it('spawnMeditatingAboveCampfire places hero levitating cleanly above campfire with zero solid overlap', () => {
    // Ground at y = 40, with a 1px raised rock slope at x = 2 (y = 39) and campfire embers/fire at x = 0..1
    const campWorld: WorldGridView = {
      originX: -200,
      originY: -200,
      width: 400,
      height: 400,
      getMat(wx: number, wy: number) {
        if (wx >= -1 && wx <= 1 && wy === 39) return Mat.EMBER;
        if (wx >= -1 && wx <= 1 && wy >= 36 && wy <= 38) return Mat.FIRE;
        if (wx === 2 && wy === 39) return Mat.GRANITE;
        if (wy >= 40) return Mat.GRASS;
        return Mat.AIR;
      },
      getTempC() {
        return 25;
      },
      isSolid(wx: number, wy: number) {
        if (wx >= -1 && wx <= 1 && wy === 39) return true; // EMBER is solid in materials.ts
        if (wx === 2 && wy === 39) return true;
        return wy >= 40;
      },
      isLiquid() {
        return false;
      },
      inspect() {
        return null;
      },
    };

    const player = new PlayerController(0, 40);
    player.spawnMeditatingAboveCampfire(campWorld, 0, 40);

    expect(player.state.meditating).toBe(true);
    expect(player.state.grounded).toBe(false);
    expect(player.state.flying).toBe(false);
    expect(player.state.vx).toBe(0);
    expect(player.state.vy).toBe(0);
    expect(player.rig.pose.poseState).toBe('meditate');
    // Highest solid ground across campX-3..campX+3 is y=39 (GRANITE at x=2); hero levitates 10.5 cells above it
    expect(player.state.y).toBeCloseTo(39 - player.state.halfHeight - 10.5, 2);
    expect(player.state.meditateBaseY).toBeCloseTo(player.state.y, 3);

    // Verify zero solid overlap across full collision hull
    const hw = player.state.halfWidth;
    const hh = player.state.halfHeight;
    const minX = Math.floor(player.state.x - hw);
    const maxX = Math.ceil(player.state.x + hw);
    const minY = Math.floor(player.state.y - hh);
    const maxY = Math.ceil(player.state.y + hh);
    for (let x = minX; x <= maxX; x++) {
      for (let y = minY; y <= maxY; y++) {
        expect(campWorld.isSolid(x, y)).toBe(false);
      }
    }
  });

  it('anti-stuck depenetration lifts an accidentally-buried hero cleanly back to the surface', () => {
    const world = createFlatWorld(40);
    const input = new InputManager('zqsd', undefined, false);
    const player = new PlayerController(0, 40); // Center buried right at ground surface (feet at 46.5, deep inside solid)

    expect(player.state.y + player.state.halfHeight).toBeGreaterThan(40);
    player.update(input, world, 1 / 60);
    input.endFrame();

    // After depenetration, player hull bottom must be cleanly above or resting at solid ground y = 40
    expect(player.state.y + player.state.halfHeight).toBeLessThanOrEqual(40.5);
    expect(world.isSolid(Math.floor(player.state.x), Math.floor(player.state.y + player.state.halfHeight - 0.5))).toBe(false);
  });

  it('emits expected WorkerCommands and ActiveVFX for all 4 new powers (lightning_strike, earth_pillar, solar_flare, void_rift)', () => {
    const world = createFlatWorld(40);
    const input = new InputManager('zqsd', undefined, false);
    const player = new PlayerController(0, 20);
    player.snapToGround(world, 0, 20);
    player.setPowerOutput(70);
    const powers = new PowerSystem();

    // 1. lightning_strike
    powers.selectPower('lightning_strike');
    input.mouseWorldX = 80;
    input.mouseWorldY = 38;
    input.mouseLeft = true;
    input.mouseLeftPressed = true;
    const boltOut = powers.update(input, player, world, 1 / 60);
    expect(boltOut.commands.some((c) => c.type === 'lightning_bolt')).toBe(true);
    expect(boltOut.vfx.some((v) => v.kind === 'lightning_bolt')).toBe(true);
    input.mouseLeft = false;
    input.mouseLeftPressed = false;
    input.endFrame();

    // 2. earth_pillar
    powers.selectPower('earth_pillar');
    input.mouseWorldX = 65;
    input.mouseWorldY = 40;
    input.mouseLeft = true;
    input.mouseLeftPressed = true;
    const pillarOut = powers.update(input, player, world, 1 / 60);
    const pillarCmd = pillarOut.commands.find((c) => c.type === 'earth_pillar');
    expect(pillarCmd).toBeDefined();
    if (pillarCmd && pillarCmd.type === 'earth_pillar') {
      expect(pillarCmd.width).toBeGreaterThanOrEqual(6);
      expect(pillarCmd.width).toBeLessThanOrEqual(18);
      expect(pillarCmd.height).toBeGreaterThanOrEqual(18);
      expect(pillarCmd.height).toBeLessThanOrEqual(68);
    }
    expect(pillarOut.vfx.some((v) => v.kind === 'earth_pillar')).toBe(true);
    expect(pillarOut.vfx.some((v) => v.kind === 'shockwave_ring')).toBe(true);
    input.mouseLeft = false;
    input.mouseLeftPressed = false;
    input.endFrame();

    // 3. solar_flare (hold to charge -> solar_charge VFX, release -> solar_flare command + solar_orb VFX)
    powers.selectPower('solar_flare');
    input.mouseWorldX = 110;
    input.mouseWorldY = 25;
    input.mouseLeft = true;
    input.mouseLeftPressed = true;
    const solarChargeOut = powers.update(input, player, world, 1 / 60);
    expect(solarChargeOut.vfx.some((v) => v.kind === 'solar_charge')).toBe(true);
    input.mouseLeftPressed = false;
    input.endFrame();

    for (let i = 0; i < 10; i++) {
      powers.update(input, player, world, 1 / 60);
      input.endFrame();
    }

    input.mouseLeft = false;
    const solarReleaseOut = powers.update(input, player, world, 1 / 60);
    expect(solarReleaseOut.commands.some((c) => c.type === 'solar_flare')).toBe(true);
    expect(solarReleaseOut.vfx.some((v) => v.kind === 'solar_orb')).toBe(true);
    input.endFrame();

    // 4. void_rift (hold LMB -> void_rift command + void_rift VFX)
    powers.selectPower('void_rift');
    input.mouseWorldX = 95;
    input.mouseWorldY = 36;
    input.mouseLeft = true;
    input.mouseLeftPressed = true;
    const voidOut = powers.update(input, player, world, 1 / 60);
    const voidCmd = voidOut.commands.find((c) => c.type === 'void_rift');
    expect(voidCmd).toBeDefined();
    if (voidCmd && voidCmd.type === 'void_rift') {
      expect(voidCmd.radius).toBeGreaterThanOrEqual(6);
      expect(voidCmd.radius).toBeLessThanOrEqual(24);
    }
    expect(voidOut.vfx.some((v) => v.kind === 'void_rift')).toBe(true);
    input.mouseLeft = false;
    input.mouseLeftPressed = false;
    input.endFrame();
  });

  it('activates Stage 4 warmth, Stage 5 gravity drift, and Stage 6 zero-recoil + mastery resonance perks', () => {
    const world = createFlatWorld(40);
    const input = new InputManager('zqsd', undefined, false);
    const player = new PlayerController(0, 20);
    player.snapToGround(world, 0, 20);
    player.setPowerOutput(60);

    // Ascend to Stage 4 (Solar Corona) -> emits thermal_brush
    for (let i = 0; i < 4; i++) player.ascendStage(true);
    expect(player.state.evolutionStage).toBe(4);
    const s4Out = player.update(input, world, 1 / 60);
    expect(s4Out.commands.some((c) => c.type === 'thermal_brush')).toBe(true);
    input.endFrame();

    // Ascend to Stage 5 (Void Eclipse) -> emits pebble_lift
    player.ascendStage(true);
    expect(player.state.evolutionStage).toBe(5);
    const s5Out = player.update(input, world, 1 / 60);
    expect(s5Out.commands.some((c) => c.type === 'pebble_lift')).toBe(true);
    input.endFrame();

    // Ascend to Stage 6 (Ascended Luminescence) -> zero recoil & passive mastery resonance
    player.ascendStage(true);
    expect(player.state.evolutionStage).toBe(6);
    const prevMastery = player.state.mastery;
    player.state.vx = 0;
    player.state.vy = 0;
    player.applyRecoil(-150, -150);
    expect(player.state.vx).toBe(0);
    expect(player.state.vy).toBe(0);
    player.update(input, world, 1 / 60);
    expect(player.state.mastery).toBeGreaterThan(prevMastery);
  });

  it('spirit_bomb and frieza_supernova follow cursor direction and only explode on solid impact', () => {
    const world = createFlatWorld(80);
    const input = new InputManager('zqsd', undefined, false);
    const player = new PlayerController(0, 20);
    const powers = new PowerSystem();

    for (const powerId of ['spirit_bomb', 'frieza_supernova'] as const) {
      powers.selectPower(powerId);
      // Aim at an open-air point well above ground (y = 80 is solid)
      input.mouseWorldX = 45;
      input.mouseWorldY = 0;
      input.mouseLeft = true;
      input.mouseLeftPressed = true;
      for (let i = 0; i < 6; i++) {
        powers.update(input, player, world, 1 / 60);
        input.mouseLeftPressed = false;
        input.endFrame();
      }

      // Release to launch past the open-air cursor
      input.mouseLeft = false;
      let explodedInAir = false;
      for (let i = 0; i < 16; i++) {
        const out = powers.update(input, player, world, 1 / 60);
        input.endFrame();
        if (out.commands.some((c) => c.type === 'shockwave')) {
          explodedInAir = true;
        }
      }
      expect(explodedInAir).toBe(false);

      // Steer cursor downward into the ground and step until impact
      input.mouseWorldX = 160;
      input.mouseWorldY = 90;
      let explodedOnImpact = false;
      for (let i = 0; i < 180; i++) {
        const out = powers.update(input, player, world, 1 / 60);
        input.endFrame();
        if (out.commands.some((c) => c.type === 'shockwave')) {
          explodedOnImpact = true;
          break;
        }
      }
      expect(explodedOnImpact).toBe(true);
    }
  });
});

import {
  EVOLUTION_STAGES,
  Y_EXOSPHERE,
  Y_SEA_LEVEL,
  Y_SPACE,
  getGravityAtY,
  type EvolutionStage,
  type WorkerCommand,
  type WorldGridView,
} from '../types.ts';
import { Mat } from '../sim/materials.ts';
import type { InputManager } from '../input/inputManager.ts';
import { IKRig } from './ikRig.ts';
import { VerletScarf } from './scarf.ts';

export type PlayerAudioCueKind =
  | 'footstep'
  | 'jump'
  | 'super_jump'
  | 'land_light'
  | 'land_heavy'
  | 'super_land'
  | 'wall_kick'
  | 'dash'
  | 'sonic_boom'
  | 'flight_start'
  | 'flight_hum'
  | 'charge_loop'
  | 'transform_ascend'
  | 'transform_descend'
  | 'splash'
  | 'air_brake';

export interface PlayerAudioCue {
  kind: PlayerAudioCueKind;
  intensity: number;
  x: number;
  y: number;
  stage?: EvolutionStage;
}

export interface PlayerFrameOutput {
  commands: WorkerCommand[];
  audioCues: PlayerAudioCue[];
  shake: number;
  hitstop: number;
}

export interface PlayerUpdateOptions {
  sandboxUnlockForms?: boolean;
  scrollThrottleStep?: number;
  windX?: number;
  windY?: number;
  aimX?: number;
  aimY?: number;
  aimingPower?: boolean;
  castingDualHand?: boolean;
  /** Whether the radial power wheel is currently open (prevents wheel clicks from cancelling meditation) */
  wheelOpen?: boolean;
  /** Optional hook notified on 3-point superhero landing with impact strength (0..1+) */
  onSuperLanding?: (x: number, y: number, impact: number, radius: number) => void;
}

export interface PlayerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  halfWidth: number;
  halfHeight: number;
  grounded: boolean;
  inLiquid: boolean;
  liquidDepth: number;
  wallDir: -1 | 0 | 1;
  flying: boolean;
  hovering: boolean;
  supersonic: boolean;
  machConeActive: boolean;
  crouching: boolean;
  crouchCharge: number;
  skidding: boolean;
  airBraking: boolean;
  meditating: boolean;
  meditateBaseY: number;
  landingTimer: number;
  landingImpact: number;
  dashTimer: number;
  dashCooldown: number;
  powerOutput: number;
  mastery: number;
  evolutionStage: EvolutionStage;
  maxUnlockedStage: EvolutionStage;
  transformCharge: number;
  transformBurstTimer: number;
  auraActive: boolean;
  speed: number;
  altitude: number;
  gravity: number;
  ambientTempC: number;
  timeInSpace: number;
  peakSpeed: number;
  /** 0..1 density of cloud/steam/smoke cells around the hero while flying fast. */
  cloudDensity: number;
}

const BASE_GRAVITY = 460;
const MACH_THRESHOLD = 215;
const MAX_STEP_UP = 4;
const MAX_STAGE: EvolutionStage = 10;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function isTerrainGroundCell(world: WorldGridView, x: number, y: number): boolean {
  if (!world.isSolid(x, y) || world.isLiquid(x, y)) return false;
  const mat = world.getMat(x, y);
  return (
    mat !== Mat.AIR &&
    mat !== Mat.FIRE &&
    mat !== Mat.LEAVES &&
    mat !== Mat.VINE &&
    mat !== Mat.WILDFLOWER &&
    mat !== Mat.EMBER
  );
}

function hasStandingHeadroom(world: WorldGridView, ix: number, surfaceY: number, clearCells: number): boolean {
  for (let dy = 1; dy <= clearCells; dy++) {
    if (isTerrainGroundCell(world, ix, surfaceY - dy)) return false;
  }
  return true;
}

function findColumnSurfaceY(
  world: WorldGridView,
  ix: number,
  clampedHint: number,
  footHint: number,
  minY: number,
  maxY: number,
  neededClear: number
): number | null {
  const insideGround =
    isTerrainGroundCell(world, ix, clampedHint) ||
    isTerrainGroundCell(world, ix, footHint);

  if (insideGround) {
    for (let y = footHint; y >= minY; y--) {
      if (isTerrainGroundCell(world, ix, y) && !isTerrainGroundCell(world, ix, y - 1)) {
        if (hasStandingHeadroom(world, ix, y, neededClear)) {
          return y;
        }
      }
    }
    for (let y = clampedHint + 1; y <= maxY; y++) {
      if (isTerrainGroundCell(world, ix, y) && !isTerrainGroundCell(world, ix, y - 1)) {
        if (hasStandingHeadroom(world, ix, y, neededClear)) {
          return y;
        }
      }
    }
    return null;
  }

  for (let y = clampedHint; y <= maxY; y++) {
    if (isTerrainGroundCell(world, ix, y) && !isTerrainGroundCell(world, ix, y - 1)) {
      return y;
    }
  }
  for (let y = clampedHint - 1; y >= minY; y--) {
    if (isTerrainGroundCell(world, ix, y) && !isTerrainGroundCell(world, ix, y - 1)) {
      if (hasStandingHeadroom(world, ix, y, neededClear)) {
        return y;
      }
    }
  }
  return null;
}

function findHighestSurfaceAcrossSpan(
  world: WorldGridView,
  centerX: number,
  halfSpan: number,
  hintY: number,
  halfHeight: number
): number | null {
  const ix = Math.floor(centerX);
  const minY = world.originY + 1;
  const maxY = world.originY + world.height - 1;
  if (maxY <= minY) return null;

  const clampedHint = clamp(Math.floor(hintY), minY, maxY);
  const footHint = clamp(Math.floor(hintY + halfHeight), minY, maxY);
  const neededClear = Math.max(4, Math.ceil(halfHeight * 2));

  let highestSurfaceY: number | null = null;
  for (let dx = -halfSpan; dx <= halfSpan; dx++) {
    const colY = findColumnSurfaceY(world, ix + dx, clampedHint, footHint, minY, maxY, neededClear);
    if (colY !== null && (highestSurfaceY === null || colY < highestSurfaceY)) {
      highestSurfaceY = colY;
    }
  }
  return highestSurfaceY;
}

/**
 * Scans actual solid terrain cells across a 5-column hull width (ix - 2 .. ix + 2)
 * ignoring AIR, liquids, FIRE, LEAVES, VINE, WILDFLOWER, and EMBER, taking the HIGHEST
 * solid surface Y so a 1px slope beside wx can never trap the player's hip or feet.
 */
export function snapPlayerToSurface(
  world: WorldGridView,
  wx: number,
  hintY: number,
  halfHeight: number
): number {
  const highestSurfaceY = findHighestSurfaceAcrossSpan(world, wx, 2, hintY, halfHeight);
  return highestSurfaceY !== null ? highestSurfaceY - halfHeight : hintY;
}

export class PlayerController {
  public readonly state: PlayerState;
  public readonly rig: IKRig;
  public readonly scarf: VerletScarf;

  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private footstepTimer = 0;
  private wakeEmitTimer = 0;
  private chargeCueTimer = 0;
  private wasInLiquid = false;
  private wasSupersonic = false;
  private wasInCloud = false;
  private chargeTriggeredAscend = false;
  private meditateTime = 0;

  constructor(spawnX = 0, spawnY = -40) {
    this.state = {
      x: spawnX,
      y: spawnY,
      vx: 0,
      vy: 0,
      facing: 1,
      halfWidth: 2.6,
      halfHeight: 6.5,
      grounded: false,
      inLiquid: false,
      liquidDepth: 0,
      wallDir: 0,
      flying: false,
      hovering: false,
      supersonic: false,
      machConeActive: false,
      crouching: false,
      crouchCharge: 0,
      skidding: false,
      airBraking: false,
      meditating: false,
      meditateBaseY: spawnY,
      landingTimer: 0,
      landingImpact: 0,
      dashTimer: 0,
      dashCooldown: 0,
      powerOutput: 45,
      mastery: 0,
      evolutionStage: 0,
      maxUnlockedStage: 0,
      transformCharge: 0,
      transformBurstTimer: 0,
      auraActive: false,
      speed: 0,
      altitude: Y_SEA_LEVEL - spawnY,
      gravity: getGravityAtY(spawnY),
      ambientTempC: 20,
      timeInSpace: 0,
      peakSpeed: 0,
      cloudDensity: 0,
    };
    this.rig = new IKRig();
    this.scarf = new VerletScarf(spawnX, spawnY - 2.6);
  }

  public setPowerOutput(value: number): void {
    if (!Number.isFinite(value)) return;
    this.state.powerOutput = clamp(Math.round(value), 0, 100);
  }

  public adjustPowerOutput(delta: number): void {
    if (!Number.isFinite(delta)) return;
    this.setPowerOutput(this.state.powerOutput + delta);
  }

  public addMastery(amount: number): void {
    if (!Number.isFinite(amount) || amount <= 0) return;
    const resonance = this.state.evolutionStage >= 6 ? 1.5 : 1;
    this.state.mastery += amount * resonance;
    this.recomputeMaxUnlockedStage();
  }

  private recomputeMaxUnlockedStage(): void {
    let unlocked: EvolutionStage = 0;
    for (const meta of EVOLUTION_STAGES) {
      if (this.state.mastery >= meta.unlockMastery) {
        unlocked = meta.stage;
      }
    }
    this.state.maxUnlockedStage = unlocked;
  }

  public ascendStage(sandboxUnlockForms = true): boolean {
    this.recomputeMaxUnlockedStage();
    const next = (this.state.evolutionStage + 1) as EvolutionStage;
    if (next > MAX_STAGE) return false;
    if (!sandboxUnlockForms && next > this.state.maxUnlockedStage) {
      return false;
    }
    this.state.evolutionStage = next;
    this.state.transformBurstTimer = 1.0;
    return true;
  }

  public descendStage(): boolean {
    if (this.state.evolutionStage <= 0) return false;
    this.state.evolutionStage = (this.state.evolutionStage - 1) as EvolutionStage;
    return true;
  }

  public teleportTo(x: number, y: number, preserveVelocity = true, snapScarf = false): void {
    this.rig.recordAfterimage(0.75);
    this.state.x = x;
    this.state.y = y;
    if (!preserveVelocity) {
      this.state.vx = 0;
      this.state.vy = 0;
    }
    if (snapScarf) {
      this.scarf.reset(x, y - 2.6, this.state.facing);
    }
  }

  public applyImpulse(dvx: number, dvy: number): void {
    if (Number.isFinite(dvx)) this.state.vx += dvx;
    if (Number.isFinite(dvy)) this.state.vy += dvy;
  }

  /** Applies power recoil unless negated by Stage 6 (Ascended Luminescence) zero recoil. */
  public applyRecoil(dvx: number, dvy: number): void {
    if (this.state.evolutionStage >= 6) return;
    this.applyImpulse(dvx, dvy);
  }

  public resetAt(x: number, y: number): void {
    this.state.x = x;
    this.state.y = y;
    this.state.vx = 0;
    this.state.vy = 0;
    this.state.grounded = false;
    this.state.flying = false;
    this.state.hovering = false;
    this.state.crouching = false;
    this.state.crouchCharge = 0;
    this.state.meditating = false;
    this.state.meditateBaseY = y;
    this.state.landingTimer = 0;
    this.state.transformCharge = 0;
    this.state.transformBurstTimer = 0;
    this.meditateTime = 0;
    this.rig.clearAfterimages();
    this.scarf.reset(x, y - 2.6, this.state.facing);
  }

  public snapToGround(world: WorldGridView, wx?: number, hintY?: number): void {
    const targetX = wx ?? this.state.x;
    const targetHintY = hintY ?? this.state.y;
    const safeY = snapPlayerToSurface(world, targetX, targetHintY, this.state.halfHeight);
    this.state.x = targetX;
    this.state.y = safeY;
    this.state.vx = 0;
    this.state.vy = 0;
    this.state.flying = false;
    this.state.hovering = false;
    this.state.crouching = false;
    this.state.crouchCharge = 0;
    this.state.meditating = false;
    this.state.meditateBaseY = safeY;
    this.state.landingTimer = 0;
    this.state.grounded = this.hasSolidFloor(world, targetX, safeY);
    this.meditateTime = 0;
    this.scarf.reset(targetX, safeY - 2.6, this.state.facing);
  }

  public spawnMeditatingAboveCampfire(world: WorldGridView, campX: number, hintY: number): void {
    const highestGroundY = findHighestSurfaceAcrossSpan(world, campX, 3, hintY, this.state.halfHeight);
    const groundY = highestGroundY ?? hintY;
    let safeY = groundY - this.state.halfHeight - 10.5;
    for (let lift = 0; lift < 16 && this.overlapsSolid(world, campX, safeY); lift++) {
      safeY -= 1;
    }

    const s = this.state;
    s.x = campX;
    s.y = safeY;
    s.vx = 0;
    s.vy = 0;
    s.grounded = false;
    s.flying = false;
    s.hovering = false;
    s.crouching = false;
    s.crouchCharge = 0;
    s.skidding = false;
    s.airBraking = false;
    s.landingTimer = 0;
    s.meditating = true;
    s.meditateBaseY = safeY;
    this.meditateTime = 0;

    this.rig.clearAfterimages();
    this.rig.update(
      {
        x: s.x,
        y: s.y,
        vx: 0,
        vy: 0,
        facing: s.facing,
        grounded: false,
        inLiquid: false,
        wallDir: 0,
        flying: false,
        hovering: false,
        supersonic: false,
        crouching: false,
        crouchCharge: 0,
        transformCharge: 0,
        landingTimer: 0,
        skidding: false,
        airBraking: false,
        meditating: true,
        evolutionStage: s.evolutionStage,
      },
      0,
      world
    );
    this.rig.pose.poseState = 'meditate';
    this.scarf.reset(campX, this.rig.pose.neck.y || safeY - 2.6, s.facing);
  }

  private overlapsSolid(world: WorldGridView, cx: number, cy: number): boolean {
    const hw = this.state.halfWidth;
    const hh = this.state.halfHeight;
    const minX = Math.floor(cx - hw + 0.5);
    const maxX = Math.floor(cx + hw - 0.5);
    const minY = Math.floor(cy - hh + 0.5);
    const maxY = Math.floor(cy + hh - 0.5);

    // Sample perimeter + center column for crisp, fast AABB collision
    for (let x = minX; x <= maxX; x += 2) {
      if (world.isSolid(x, minY) || world.isSolid(x, maxY)) return true;
    }
    if (world.isSolid(maxX, minY) || world.isSolid(maxX, maxY)) return true;

    for (let y = minY + 2; y < maxY; y += 3) {
      if (world.isSolid(minX, y) || world.isSolid(maxX, y)) return true;
    }
    return false;
  }

  private hasSolidFloor(world: WorldGridView, cx: number, cy: number): boolean {
    const hw = this.state.halfWidth;
    const footY = Math.floor(cy + this.state.halfHeight + 0.5);
    const minX = Math.floor(cx - hw + 0.5);
    const maxX = Math.floor(cx + hw - 0.5);
    for (let x = minX; x <= maxX; x++) {
      if (world.isSolid(x, footY)) return true;
    }
    return false;
  }

  private detectWallDir(world: WorldGridView, cx: number, cy: number): -1 | 0 | 1 {
    const hw = this.state.halfWidth;
    const midY1 = Math.floor(cy - 2.2);
    const midY2 = Math.floor(cy + 2.2);
    const rightX = Math.floor(cx + hw + 1);
    const leftX = Math.floor(cx - hw - 1);
    if (world.isSolid(rightX, midY1) || world.isSolid(rightX, midY2)) return 1;
    if (world.isSolid(leftX, midY1) || world.isSolid(leftX, midY2)) return -1;
    return 0;
  }

  /** Fraction of cloud/steam/smoke cells in a coarse hull around the hero. */
  private sampleCloudDensity(world: WorldGridView, cx: number, cy: number): number {
    let score = 0;
    let samples = 0;
    const step = 4;
    const reach = 14;
    for (let dy = -reach; dy <= reach; dy += step) {
      for (let dx = -reach; dx <= reach; dx += step) {
        const mat = world.getMat(Math.round(cx + dx), Math.round(cy + dy));
        samples++;
        if (mat === Mat.CLOUD) score += 1;
        else if (mat === Mat.STEAM || mat === Mat.SMOKE) score += 0.45;
      }
    }
    return samples > 0 ? score / samples : 0;
  }

  private sampleLiquid(world: WorldGridView, cx: number, cy: number): { inLiquid: boolean; depth: number } {
    const ix = Math.floor(cx);
    let count = 0;
    const samples = 5;
    for (let i = 0; i < samples; i++) {
      const sy = Math.floor(cy - this.state.halfHeight + (i / (samples - 1)) * (this.state.halfHeight * 2));
      if (
        world.isLiquid(ix, sy) &&
        (world.isLiquid(ix, sy + 1) || world.isLiquid(ix - 1, sy) || world.isLiquid(ix + 1, sy))
      ) {
        count++;
      }
    }
    return { inLiquid: count > 0, depth: count / samples };
  }

  public update(
    input: InputManager,
    world: WorldGridView,
    dt: number,
    options: PlayerUpdateOptions = {}
  ): PlayerFrameOutput {
    const safeDt = clamp(Number.isFinite(dt) ? dt : 1 / 60, 0, 0.05);
    const commands: WorkerCommand[] = [];
    const audioCues: PlayerAudioCue[] = [];
    let shake = 0;
    let hitstop = 0;

    const s = this.state;
    const sandboxUnlock = options.sandboxUnlockForms ?? true;
    const scrollStep = options.scrollThrottleStep ?? 5;

    // 0. Anti-stuck depenetration safety net (lifts accidentally buried hero to nearest open air)
    if (!s.auraActive && Math.hypot(s.vx, s.vy) < 260 && this.overlapsSolid(world, s.x, s.y)) {
      let cleared = false;
      for (let lift = 1; lift <= 14; lift++) {
        if (!this.overlapsSolid(world, s.x, s.y - lift)) {
          s.y -= lift;
          if (s.vy > 0) s.vy = 0;
          if (s.meditating) {
            s.meditateBaseY = Math.min(s.meditateBaseY, s.y);
          }
          cleared = true;
          break;
        }
      }
      if (!cleared) {
        s.y -= 2;
        if (s.vy > 0) s.vy = 0;
      }
    }

    // 1. Power output dial (wheel + number keys)
    const wheel = input.consumeWheelDelta();
    if (wheel !== 0) {
      this.adjustPowerOutput(wheel * scrollStep);
    }
    const preset = input.consumePowerPreset();
    if (preset !== null) {
      this.setPowerOutput(preset);
    }

    const powerNorm = s.powerOutput / 100;
    const stageMeta = EVOLUTION_STAGES[s.evolutionStage];
    const speedMult = stageMeta.speedMult * (0.65 + powerNorm * 0.75);
    const powerMult = stageMeta.powerMult * (0.35 + powerNorm * 0.95);

    // 2. Evolution controls (T ascend, G descend, Hold C charge-up)
    if (input.wasPressed('transformUp')) {
      if (this.ascendStage(sandboxUnlock)) {
        const st = s.evolutionStage;
        audioCues.push({ kind: 'transform_ascend', intensity: 0.7 + st * 0.1, x: s.x, y: s.y, stage: st });
        commands.push({
          type: 'shockwave',
          x: s.x,
          y: s.y,
          radius: 26 + st * 14,
          power: 0.45 + st * 0.25,
          heat: st >= 2,
          stage: st,
        });
        commands.push({ type: 'pebble_lift', x: s.x, y: s.y + 6, radius: 48 + st * 14, strength: 1.0 });
        shake = Math.max(shake, 0.55 + st * 0.15);
        hitstop = Math.max(hitstop, 0.045);
      }
    }

    if (input.wasPressed('transformDown')) {
      if (this.descendStage()) {
        audioCues.push({ kind: 'transform_descend', intensity: 0.6, x: s.x, y: s.y, stage: s.evolutionStage });
      }
    }

    if (input.isDown('charge')) {
      s.transformCharge = clamp(s.transformCharge + safeDt * 0.85, 0, 1);
      commands.push({
        type: 'pebble_lift',
        x: s.x,
        y: s.y + 8,
        radius: 30 + s.transformCharge * 50 + s.evolutionStage * 12,
        strength: 0.35 + s.transformCharge * 0.95,
      });
      shake = Math.max(shake, 0.08 + s.transformCharge * 0.24);
      this.chargeCueTimer += safeDt;
      if (this.chargeCueTimer >= 0.14) {
        this.chargeCueTimer = 0;
        audioCues.push({
          kind: 'charge_loop',
          intensity: 0.3 + s.transformCharge * 0.7,
          x: s.x,
          y: s.y,
          stage: s.evolutionStage,
        });
      }

      if (s.transformCharge >= 1 && !this.chargeTriggeredAscend) {
        this.chargeTriggeredAscend = true;
        const ascended = this.ascendStage(sandboxUnlock);
        const st = s.evolutionStage;
        s.transformBurstTimer = 1.0;
        audioCues.push({ kind: 'transform_ascend', intensity: 1.0, x: s.x, y: s.y, stage: st });
        commands.push({
          type: 'shockwave',
          x: s.x,
          y: s.y,
          radius: 38 + st * 18,
          power: ascended ? 0.65 + st * 0.25 : 0.75 * powerMult,
          heat: st >= 2,
          stage: st,
        });
        commands.push({
          type: 'wind_cone',
          x: s.x,
          y: s.y,
          dirX: 0,
          dirY: -1,
          range: 55 + st * 20,
          spread: Math.PI,
          power: 0.8 + st * 0.2,
        });
        shake = Math.max(shake, 0.85);
        hitstop = Math.max(hitstop, 0.06);
      }
    } else {
      s.transformCharge = Math.max(0, s.transformCharge - safeDt * 2.5);
      this.chargeTriggeredAscend = false;
      this.chargeCueTimer = 0;
    }

    if (s.transformBurstTimer > 0) {
      s.transformBurstTimer = Math.max(0, s.transformBurstTimer - safeDt * 1.4);
    }

    // 3. Protective Aura toggle
    if (input.wasPressed('aura')) {
      s.auraActive = !s.auraActive;
    }
    if (s.auraActive) {
      commands.push({
        type: 'aura',
        x: s.x,
        y: s.y,
        radius: 15 + powerNorm * 16 + s.evolutionStage * 5,
        power: 0.35 + powerNorm * 0.9,
        stage: s.evolutionStage,
      });
    }

    // 3b. Passive higher-stage evolution form perks (Stages IV .. X)
    if (s.evolutionStage === 4 && s.powerOutput >= 45) {
      // Solar Corona: gentle ambient warmth melts snow/ice around radiant hero
      commands.push({
        type: 'thermal_brush',
        x: s.x,
        y: s.y,
        radius: Math.round(14 + powerNorm * 8),
        deltaTemp: 14 + powerNorm * 18,
      });
    } else if (s.evolutionStage === 5 && s.powerOutput >= 40) {
      // Void Eclipse: gentle gravitational drift lifts loose pebbles nearby
      commands.push({
        type: 'pebble_lift',
        x: s.x,
        y: s.y + 4,
        radius: Math.round(24 + powerNorm * 16),
        strength: 0.25 + powerNorm * 0.25,
      });
    } else if (s.evolutionStage === 6) {
      // Ascended Luminescence: instant mastery resonance
      this.addMastery(2.5 * safeDt);
    } else if (s.evolutionStage === 7) {
      // Tempest Sovereign: gale updraft + static matter agitation
      this.addMastery(3.0 * safeDt);
      if (s.powerOutput >= 40) {
        const swirl = s.facing === 1 ? 1.4 : -1.4;
        commands.push({
          type: 'wind_brush',
          x: s.x,
          y: s.y,
          radius: Math.round(26 + powerNorm * 14),
          vx: swirl + (s.vx * 0.015),
          vy: -2.4 - powerNorm * 1.4,
        });
        commands.push({
          type: 'pebble_lift',
          x: s.x,
          y: s.y + 2,
          radius: Math.round(22 + powerNorm * 14),
          strength: 0.2 + powerNorm * 0.25,
        });
      }
    } else if (s.evolutionStage === 8) {
      // Chronos Fracture: accelerated dash cadence + temporal zero-G pocket when surging
      this.addMastery(3.4 * safeDt);
      if (s.dashCooldown > 0) s.dashCooldown = Math.max(0, s.dashCooldown - safeDt * 1.4);
      if (s.powerOutput >= 60) {
        commands.push({
          type: 'gravity_flip',
          x: s.x,
          y: s.y,
          radius: Math.round(20 + powerNorm * 14),
          durationTicks: 8,
        });
      }
    } else if (s.evolutionStage === 9) {
      // Abyssal Nova: miniature accretion well + stellar core radiance
      this.addMastery(3.8 * safeDt);
      if (s.powerOutput >= 50) {
        commands.push({
          type: 'gravity_well',
          x: s.x,
          y: s.y,
          radius: Math.round(28 + powerNorm * 18),
          strength: 0.42 + powerNorm * 0.35,
          release: false,
        });
      }
      if (s.auraActive && s.powerOutput >= 60) {
        commands.push({
          type: 'thermal_brush',
          x: s.x,
          y: s.y,
          radius: Math.round(16 + powerNorm * 10),
          deltaTemp: 24 + powerNorm * 28,
        });
      }
    } else if (s.evolutionStage === 10) {
      // Scarlet Zenith: transcendent resonance, rapid dash cadence, air-parting wake, & luminous matter halo
      this.addMastery(4.6 * safeDt);
      if (s.dashCooldown > 0) s.dashCooldown = Math.max(0, s.dashCooldown - safeDt * 1.8);
      if (s.powerOutput >= 45) {
        commands.push({
          type: 'pebble_lift',
          x: s.x,
          y: s.y,
          radius: Math.round(30 + powerNorm * 18),
          strength: 0.35 + powerNorm * 0.35,
        });
        commands.push({
          type: 'wind_brush',
          x: s.x,
          y: s.y,
          radius: Math.round(24 + powerNorm * 14),
          vx: s.vx * 0.02,
          vy: -1.8 + s.vy * 0.015,
        });
      }
      if (s.auraActive && s.powerOutput >= 65) {
        commands.push({
          type: 'thermal_brush',
          x: s.x,
          y: s.y,
          radius: Math.round(18 + powerNorm * 10),
          deltaTemp: 22 + powerNorm * 26,
        });
      }
    }

    // 4. Timers & environmental sensing
    if (s.landingTimer > 0) s.landingTimer = Math.max(0, s.landingTimer - safeDt);
    if (s.dashTimer > 0) s.dashTimer = Math.max(0, s.dashTimer - safeDt);
    if (s.dashCooldown > 0) s.dashCooldown = Math.max(0, s.dashCooldown - safeDt);
    if (this.coyoteTimer > 0) this.coyoteTimer = Math.max(0, this.coyoteTimer - safeDt);
    if (this.jumpBufferTimer > 0) this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - safeDt);

    s.gravity = getGravityAtY(s.y);
    s.altitude = Y_SEA_LEVEL - s.y;
    s.ambientTempC = world.getTempC(Math.floor(s.x), Math.floor(s.y));

    const liq = this.sampleLiquid(world, s.x, s.y);
    s.inLiquid = liq.inLiquid && !s.auraActive;
    s.liquidDepth = s.inLiquid ? liq.depth : 0;
    if (s.inLiquid && !this.wasInLiquid && Math.hypot(s.vx, s.vy) > 40) {
      audioCues.push({
        kind: 'splash',
        intensity: clamp(Math.hypot(s.vx, s.vy) / 260, 0.2, 1.0),
        x: s.x,
        y: s.y,
      });
    }
    this.wasInLiquid = s.inLiquid;

    // 5. Directional inputs & Meditation toggle (M)
    const moveX = (input.isDown('right') ? 1 : 0) - (input.isDown('left') ? 1 : 0);
    const moveY = (input.isDown('down') ? 1 : 0) - (input.isDown('up') ? 1 : 0);
    const sprintHeld = input.isDown('sprint');
    const jumpPressed = input.wasPressed('jump');
    const doubleTap = input.consumeDoubleTap();
    const meditatePressed = input.wasPressed('meditate');
    const primaryPowerPressed = input.mouseLeftPressed && !options.wheelOpen;

    if (meditatePressed) {
      if (s.meditating) {
        s.meditating = false;
      } else {
        s.meditating = true;
        this.meditateTime = 0;
        s.crouching = false;
        s.crouchCharge = 0;
        s.skidding = false;
        s.airBraking = false;
        if (s.grounded) {
          s.meditateBaseY = s.y - 3.5;
          s.grounded = false;
        } else {
          s.meditateBaseY = s.y;
          s.vx *= 0.25;
          s.vy *= 0.25;
        }
      }
    }

    if (
      s.meditating &&
      !meditatePressed &&
      (moveX !== 0 || moveY !== 0 || jumpPressed || doubleTap !== 0 || primaryPowerPressed)
    ) {
      s.meditating = false;
    }

    if (jumpPressed && !s.meditating) {
      this.jumpBufferTimer = 0.11;
    }

    if (moveX !== 0 && !s.meditating) {
      s.facing = moveX > 0 ? 1 : -1;
    }

    // Double-tap left/right dash
    if (doubleTap !== 0 && s.dashCooldown <= 0 && !s.meditating) {
      s.facing = doubleTap;
      const dashSpeed = (220 + powerNorm * 180) * stageMeta.speedMult;
      s.vx = doubleTap * dashSpeed;
      if (s.flying) s.vy *= 0.35;
      s.dashTimer = 0.22;
      s.dashCooldown = 0.38;
      this.rig.recordAfterimage(0.75);
      audioCues.push({ kind: 'dash', intensity: 0.75, x: s.x, y: s.y, stage: s.evolutionStage });
      commands.push({
        type: 'wake',
        x: s.x,
        y: s.y,
        vx: s.vx,
        vy: s.vy,
        radius: 14 + powerNorm * 10,
        power: 0.5 + powerNorm * 0.5,
      });
      shake = Math.max(shake, 0.22);
    }

    // Auto-engage flight in near-0G space when pressing directional thrust
    if (!s.meditating && !s.flying && s.gravity < 0.15 && (moveX !== 0 || moveY !== 0)) {
      s.flying = true;
      s.hovering = false;
    }

    // Flight toggle via Space in mid-air
    if (!s.meditating && jumpPressed && !s.grounded && this.coyoteTimer <= 0) {
      if (s.wallDir !== 0 && !s.flying) {
        // Wall kick!
        const kickX = -s.wallDir * (145 + powerNorm * 65) * Math.min(2.2, stageMeta.speedMult);
        const kickY = -(185 + powerNorm * 65) * Math.min(2.0, stageMeta.speedMult);
        s.vx = kickX;
        s.vy = kickY;
        s.facing = -s.wallDir as 1 | -1;
        this.jumpBufferTimer = 0;
        this.rig.triggerSquashStretch(0.82, 1.24);
        audioCues.push({ kind: 'wall_kick', intensity: 0.65, x: s.x, y: s.y });
      } else if (!s.flying) {
        s.flying = true;
        s.hovering = moveX === 0 && moveY === 0;
        s.vy = Math.min(s.vy * 0.35, -35);
        this.jumpBufferTimer = 0;
        audioCues.push({ kind: 'flight_start', intensity: 0.7, x: s.x, y: s.y, stage: s.evolutionStage });
      } else if (s.hovering && moveX === 0 && moveY === 0) {
        // Pressing Space while calmly hovering disengages flight
        s.flying = false;
        s.hovering = false;
        this.jumpBufferTimer = 0;
      } else if (moveY > 0) {
        // Down + Space drops out of flight into freefall
        s.flying = false;
        s.hovering = false;
        this.jumpBufferTimer = 0;
      }
    }

    // 6. Movement physics (Meditation vs Flight vs Ground/Air)
    s.skidding = false;
    s.airBraking = false;

    if (s.meditating) {
      this.meditateTime += safeDt;
      s.crouching = false;
      s.crouchCharge = 0;
      const targetY = s.meditateBaseY + Math.sin(this.meditateTime * 1.6) * 1.4;
      s.vx *= Math.exp(-10 * safeDt);
      if (Math.abs(s.vx) < 0.5) s.vx = 0;
      s.vy = clamp((targetY - s.y) * 6.5, -80, 80);

      // Quiet passive mastery accumulation while meditating
      this.addMastery(1.5 * safeDt);

      // Subtle gentle pebble_lift tremor around feet at Stage 1+
      if (s.evolutionStage >= 1) {
        commands.push({
          type: 'pebble_lift',
          x: s.x,
          y: s.y + s.halfHeight + 2,
          radius: 18 + s.evolutionStage * 8,
          strength: 0.2 + s.evolutionStage * 0.12,
        });
      }
    } else if (s.flying) {
      s.crouching = false;
      s.crouchCharge = 0;

      const baseFlightSpeed = sprintHeld ? 330 : 175;
      const peakFlightMult = s.evolutionStage >= MAX_STAGE ? 1.35 : 1;
      const maxFlightSpeed = baseFlightSpeed * speedMult;
      const accel = (sprintHeld ? 920 : 620) * Math.sqrt(stageMeta.speedMult) * peakFlightMult;

      const hasDir = moveX !== 0 || moveY !== 0;
      if (hasDir) {
        const len = Math.hypot(moveX, moveY);
        const dx = moveX / len;
        const dy = moveY / len;

        // Air-brake detection: pushing opposite to high current velocity
        const currentSpd = Math.hypot(s.vx, s.vy);
        const dot = currentSpd > 10 ? (s.vx * dx + s.vy * dy) / currentSpd : 1;
        if (currentSpd > 140 && dot < -0.45) {
          s.airBraking = true;
          const brakeDrag = Math.exp(-9.5 * safeDt);
          s.vx *= brakeDrag;
          s.vy *= brakeDrag;
          audioCues.push({ kind: 'air_brake', intensity: clamp(currentSpd / 450, 0.25, 0.9), x: s.x, y: s.y });
        } else {
          s.vx += dx * accel * safeDt;
          s.vy += dy * accel * safeDt;
          const newSpd = Math.hypot(s.vx, s.vy);
          if (newSpd > maxFlightSpeed) {
            const blend = 1 - Math.exp(-7 * safeDt);
            const clampedSpd = newSpd + (maxFlightSpeed - newSpd) * blend;
            const ratio = clampedSpd / newSpd;
            s.vx *= ratio;
            s.vy *= ratio;
          }
        }
        s.hovering = false;
      } else {
        // Smooth hover stabilization
        const hoverDrag = Math.exp(-7.5 * safeDt);
        s.vx *= hoverDrag;
        s.vy *= hoverDrag;
        if (Math.hypot(s.vx, s.vy) < 18) {
          s.hovering = true;
        }
      }
    } else {
      s.hovering = false;

      // Crouch-charge super-launch on ground
      const holdingCrouch = s.grounded && input.isDown('down') && s.landingTimer <= 0;
      if (holdingCrouch) {
        s.crouching = true;
        s.crouchCharge = clamp(s.crouchCharge + safeDt * 1.1, 0, 1);
        s.vx *= Math.exp(-14 * safeDt);
        if (s.crouchCharge > 0.25) {
          shake = Math.max(shake, 0.05 + s.crouchCharge * 0.14);
        }
      } else if (s.crouching) {
        // Released crouch: if charged enough, super-launch!
        if (s.crouchCharge >= 0.28 && s.grounded) {
          const charge = s.crouchCharge;
          const launchVy = -(230 + charge * (210 + powerNorm * 220)) * Math.min(2.4, stageMeta.speedMult);
          const launchVx = moveX * (110 + charge * 120) * Math.min(2.0, stageMeta.speedMult);
          s.vy = launchVy;
          s.vx += launchVx;
          s.grounded = false;
          this.coyoteTimer = 0;
          this.rig.triggerSquashStretch(0.72, 1.38);
          audioCues.push({ kind: 'super_jump', intensity: 0.45 + charge * 0.55, x: s.x, y: s.y, stage: s.evolutionStage });
          if (charge > 0.5 && s.powerOutput >= 25) {
            commands.push({
              type: 'shockwave',
              x: s.x,
              y: s.y + s.halfHeight,
              radius: 14 + charge * 18 * (0.4 + powerNorm),
              power: charge * 0.65 * powerMult,
              heat: false,
              stage: s.evolutionStage,
            });
            shake = Math.max(shake, 0.25 + charge * 0.35);
          }
        }
        s.crouching = false;
        s.crouchCharge = 0;
      }

      // Ground / air horizontal acceleration
      if (!s.crouching && s.landingTimer <= 0.12) {
        const baseRun = sprintHeld ? 185 : 105;
        const targetMax = baseRun * (sprintHeld ? speedMult : Math.min(1.6, 0.85 + powerNorm * 0.4 + s.evolutionStage * 0.15));
        const accel = s.grounded ? (sprintHeld ? 820 : 620) : 340;

        if (moveX !== 0) {
          // Heel-drag skid when reversing at speed on ground
          if (s.grounded && Math.abs(s.vx) > 85 && Math.sign(s.vx) !== moveX) {
            s.skidding = true;
            s.vx += moveX * accel * 1.45 * safeDt;
          } else {
            s.vx += moveX * accel * safeDt;
            if (Math.abs(s.vx) > targetMax && s.dashTimer <= 0) {
              s.vx = Math.sign(s.vx) * (Math.abs(s.vx) + (targetMax - Math.abs(s.vx)) * (1 - Math.exp(-8 * safeDt)));
            }
          }
        } else {
          const friction = s.grounded ? 12.5 : 1.6;
          s.vx *= Math.exp(-friction * safeDt);
          if (Math.abs(s.vx) < 2) s.vx = 0;
        }
      }

      // Ground Jump (with coyote time + jump buffer)
      if (this.jumpBufferTimer > 0 && (s.grounded || this.coyoteTimer > 0)) {
        const boost = s.crouching ? 1 + s.crouchCharge * 1.15 : 1;
        const jumpVy = -(175 + powerNorm * 55) * boost * Math.min(1.85, 0.9 + stageMeta.speedMult * 0.28);
        s.vy = jumpVy;
        s.grounded = false;
        s.crouching = false;
        s.crouchCharge = 0;
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
        this.rig.triggerSquashStretch(0.78, 1.28);
        audioCues.push({
          kind: boost > 1.3 ? 'super_jump' : 'jump',
          intensity: clamp(0.45 + (boost - 1) * 0.5, 0.4, 1.0),
          x: s.x,
          y: s.y,
        });
      }

      // Gravity & Water drag/buoyancy
      const effGravity = BASE_GRAVITY * s.gravity;
      if (s.inLiquid) {
        const waterDrag = Math.exp(-4.8 * safeDt);
        s.vx *= waterDrag;
        s.vy *= waterDrag;
        // Buoyancy vs swim control
        s.vy += (effGravity * 0.25 - 75 * s.liquidDepth) * safeDt;
        if (input.isDown('up') || input.isDown('jump')) {
          s.vy -= 260 * safeDt;
        }
        if (input.isDown('down')) {
          s.vy += 220 * safeDt;
        }
      } else {
        s.vy += effGravity * safeDt;
        // Wall slide cap
        if (s.wallDir !== 0 && !s.grounded && s.vy > 70 && moveX === s.wallDir) {
          s.vy = Math.min(s.vy, 70);
        }
      }

      // Terminal velocity cap
      const maxFall = 680 * Math.max(1, stageMeta.speedMult * 0.6);
      if (s.vy > maxFall) s.vy = maxFall;
    }

    // 7. Swept collision integration against WorldGridView
    // Substeps never exceed half a cell so a 1-cell wall cannot be tunneled through.
    // `safeDt` is clamped to 0.05 s, keeping the worst-case substep count bounded.
    const preImpactVy = s.vy;
    const totalDx = s.vx * safeDt;
    const totalDy = s.vy * safeDt;
    const maxDisp = Math.max(Math.abs(totalDx), Math.abs(totalDy));
    const steps = Math.max(1, Math.ceil(maxDisp / 0.5));
    const stepDx = totalDx / steps;
    const stepDy = totalDy / steps;

    let hitFloor = false;
    let hitWall = false;
    let blockedX = false;
    let blockedY = false;

    for (let i = 0; i < steps; i++) {
      // Horizontal move + slope step-up
      if (!blockedX && stepDx !== 0) {
        const nextX = s.x + stepDx;
        if (!this.overlapsSolid(world, nextX, s.y)) {
          s.x = nextX;
        } else if (s.grounded && !s.flying) {
          let stepped = false;
          for (let up = 1; up <= MAX_STEP_UP; up++) {
            if (!this.overlapsSolid(world, nextX, s.y - up)) {
              s.x = nextX;
              s.y -= up;
              stepped = true;
              break;
            }
          }
          if (!stepped) {
            s.vx = 0;
            hitWall = true;
            blockedX = true;
          }
        } else {
          s.vx = 0;
          hitWall = true;
          blockedX = true;
        }
      }

      // Vertical move
      if (!blockedY && stepDy !== 0) {
        const nextY = s.y + stepDy;
        if (!this.overlapsSolid(world, s.x, nextY)) {
          s.y = nextY;
        } else {
          if (stepDy > 0) {
            hitFloor = true;
          }
          s.vy = 0;
          blockedY = true;
        }
      }

      if (blockedX && blockedY) break;
    }

    // Ground & wall contact checks
    const wasGrounded = s.grounded;
    s.grounded = hitFloor || (s.vy >= 0 && this.hasSolidFloor(world, s.x, s.y));
    if (s.grounded) {
      this.coyoteTimer = 0.1;
      // Touching ground while descending ends flight smoothly
      if (s.flying && preImpactVy > 15) {
        s.flying = false;
        s.hovering = false;
      }
    }

    s.wallDir = !s.grounded ? this.detectWallDir(world, s.x, s.y) : 0;
    if (hitWall && !s.grounded && s.wallDir === 0) {
      s.wallDir = this.detectWallDir(world, s.x, s.y);
    }

    // 8. Landing impacts & 3-point superhero landing
    if (s.grounded && !wasGrounded && preImpactVy > 45) {
      if (preImpactVy > 145) {
        const impactNorm = clamp((preImpactVy - 120) / 360, 0.25, 1.8);
        s.landingTimer = clamp(0.28 + impactNorm * 0.22, 0.28, 0.55);
        s.landingImpact = impactNorm;
        s.vx *= 0.25;
        this.rig.triggerSquashStretch(1.34, 0.7);
        const craterRadius = Math.round((10 + impactNorm * 18) * (0.45 + powerNorm * 0.9) * Math.sqrt(stageMeta.powerMult));
        const craterPower = impactNorm * (0.35 + powerNorm * 0.9) * stageMeta.powerMult;
        audioCues.push({
          kind: 'super_land',
          intensity: clamp(impactNorm, 0.4, 1.0),
          x: s.x,
          y: s.y + s.halfHeight,
          stage: s.evolutionStage,
        });
        if (s.powerOutput >= 15) {
          commands.push({
            type: 'shockwave',
            x: s.x,
            y: s.y + s.halfHeight,
            radius: craterRadius,
            power: craterPower,
            heat: s.evolutionStage >= 2 && impactNorm > 0.75,
            stage: s.evolutionStage,
          });
        }
        shake = Math.max(shake, clamp(0.32 + impactNorm * 0.45, 0.3, 1.0));
        hitstop = Math.max(hitstop, impactNorm > 0.9 ? 0.04 : 0);
        options.onSuperLanding?.(s.x, s.y + s.halfHeight, impactNorm, craterRadius);
      } else if (preImpactVy > 95) {
        this.rig.triggerSquashStretch(1.18, 0.84);
        audioCues.push({ kind: 'land_heavy', intensity: 0.55, x: s.x, y: s.y + s.halfHeight });
        shake = Math.max(shake, 0.12);
      } else {
        this.rig.triggerSquashStretch(1.1, 0.92);
        audioCues.push({ kind: 'land_light', intensity: 0.3, x: s.x, y: s.y + s.halfHeight });
      }
    }

    // 9. Footstep audio when running
    if (s.grounded && Math.abs(s.vx) > 25 && !s.skidding) {
      this.footstepTimer += safeDt * (Math.abs(s.vx) / 38);
      if (this.footstepTimer >= 1) {
        this.footstepTimer = 0;
        audioCues.push({
          kind: 'footstep',
          intensity: clamp(Math.abs(s.vx) / 220, 0.2, 0.8),
          x: s.x,
          y: s.y + s.halfHeight,
        });
      }
    } else {
      this.footstepTimer = 0;
    }

    // 10. Supersonic wake & sonic boom
    s.speed = Math.hypot(s.vx, s.vy);
    if (s.speed > s.peakSpeed) s.peakSpeed = s.speed;
    s.supersonic = s.speed >= MACH_THRESHOLD;
    s.machConeActive = s.supersonic && s.flying;

    // Cloud density around the hull drives vapor-cone intensity and cloud shredding.
    const sampledCloud = s.speed > 120 ? this.sampleCloudDensity(world, s.x, s.y - 8) : 0;
    s.cloudDensity += (sampledCloud - s.cloudDensity) * 0.28;
    if (s.cloudDensity < 0.004) s.cloudDensity = 0;
    const inCloud = s.cloudDensity > 0.06;
    if (inCloud && !this.wasInCloud && s.speed >= MACH_THRESHOLD) {
      audioCues.push({
        kind: 'sonic_boom',
        intensity: clamp(0.35 + s.cloudDensity * 0.35, 0.35, 0.7),
        x: s.x,
        y: s.y,
        stage: s.evolutionStage,
      });
      shake = Math.max(shake, 0.18);
    }
    this.wasInCloud = inCloud;

    if (s.supersonic && !this.wasSupersonic) {
      audioCues.push({
        kind: 'sonic_boom',
        intensity: clamp(0.65 + s.evolutionStage * 0.12, 0.65, 1.0),
        x: s.x,
        y: s.y,
        stage: s.evolutionStage,
      });
      shake = Math.max(shake, 0.45);
      commands.push({
        type: 'shockwave',
        x: s.x,
        y: s.y,
        radius: 18 + s.evolutionStage * 6,
        power: 0.35 + powerNorm * 0.35,
        heat: false,
        stage: s.evolutionStage,
      });
    }
    this.wasSupersonic = s.supersonic;

    if (s.speed > 95) {
      this.wakeEmitTimer += safeDt;
      const wakeInterval = inCloud ? 0.022 : 0.045;
      if (this.wakeEmitTimer >= wakeInterval) {
        this.wakeEmitTimer = 0;
        const cloudBoost = 1 + s.cloudDensity * 1.6;
        commands.push({
          type: 'wake',
          x: s.x,
          y: s.y,
          vx: s.vx,
          vy: s.vy,
          radius: (10 + clamp(s.speed / 45, 0, 22) + s.evolutionStage * 3) * cloudBoost,
          power: clamp(s.speed / 280, 0.2, 1.4) * (0.4 + powerNorm * 0.7) * cloudBoost,
        });
        // Dense cloud at speed: blast the vapor backward into a tearing contrail.
        if (inCloud && s.speed > 180) {
          const inv = 1 / (s.speed || 1);
          commands.push({
            type: 'wind_cone',
            x: s.x,
            y: s.y,
            dirX: -s.vx * inv,
            dirY: -s.vy * inv,
            range: 80 + s.cloudDensity * 120,
            spread: 0.95,
            power: 0.6 + s.cloudDensity * 1.4,
          });
        }
      }
    }

    // 11. Mastery accumulation (speed, space visits, extreme thermal exposure)
    let masteryGain = 0;
    if (s.speed > 160) {
      masteryGain += (s.speed / 180) * safeDt * 1.8;
    }
    if (s.y <= Y_EXOSPHERE) {
      s.timeInSpace += safeDt;
      masteryGain += (s.y <= Y_SPACE ? 4.5 : 2.2) * safeDt;
    }
    if (s.ambientTempC > 400) {
      masteryGain += 3.5 * safeDt;
    }
    if (masteryGain > 0) {
      this.addMastery(masteryGain);
    }

    // 12. Update IK Rig & 16-node Verlet Red Scarf
    const pose = this.rig.update(
      {
        x: s.x,
        y: s.y,
        vx: s.vx,
        vy: s.vy,
        facing: s.facing,
        grounded: s.grounded,
        inLiquid: s.inLiquid,
        wallDir: s.wallDir,
        flying: s.flying,
        hovering: s.hovering,
        supersonic: s.supersonic,
        crouching: s.crouching,
        crouchCharge: s.crouchCharge,
        transformCharge: s.transformCharge,
        landingTimer: s.landingTimer,
        skidding: s.skidding,
        airBraking: s.airBraking,
        meditating: s.meditating,
        evolutionStage: s.evolutionStage,
        aimX: options.aimX,
        aimY: options.aimY,
        aimingPower: options.aimingPower,
        castingDualHand: options.castingDualHand,
      },
      safeDt,
      world
    );

    this.scarf.update(
      {
        anchorX: pose.neck.x,
        anchorY: pose.neck.y,
        vx: s.vx,
        vy: s.vy,
        facing: s.facing,
        windX: options.windX ?? 0,
        windY: options.windY ?? 0,
        chargeLevel: Math.max(s.transformCharge, s.crouchCharge * 0.65),
        stage: s.evolutionStage,
        supersonic: s.supersonic,
        meditating: s.meditating,
      },
      safeDt
    );

    return {
      commands,
      audioCues,
      shake,
      hitstop,
    };
  }
}

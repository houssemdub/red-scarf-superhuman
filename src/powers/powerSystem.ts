import {
  EVOLUTION_STAGES,
  POWER_LIST,
  type EvolutionStage,
  type PowerId,
  type WorkerCommand,
  type WorldGridView,
} from '../types.ts';
import { Mat } from '../sim/materials.ts';
import type { InputManager } from '../input/inputManager.ts';
import type { PlayerController } from '../player/playerController.ts';

export type ActiveVFX =
  | {
      kind: 'heat_vision';
      x0: number;
      y0: number;
      eye2X: number;
      eye2Y: number;
      x1: number;
      y1: number;
      power: number;
      stage: EvolutionStage;
      intensity: number;
    }
  | {
      kind: 'energy_charge';
      x: number;
      y: number;
      radius: number;
      charge: number;
      color: string;
      stage: EvolutionStage;
    }
  | {
      kind: 'energy_beam';
      x0: number;
      y0: number;
      x1: number;
      y1: number;
      width: number;
      power: number;
      stage: EvolutionStage;
      alpha: number;
      color: string;
    }
  | {
      kind: 'cryo_cone';
      x: number;
      y: number;
      dirX: number;
      dirY: number;
      range: number;
      spread: number;
      power: number;
    }
  | {
      kind: 'wind_cone';
      x: number;
      y: number;
      dirX: number;
      dirY: number;
      range: number;
      spread: number;
      power: number;
    }
  | {
      kind: 'telekinesis';
      originX: number;
      originY: number;
      targetX: number;
      targetY: number;
      radius: number;
      compressed: number;
      active: boolean;
      stage: EvolutionStage;
    }
  | {
      kind: 'gravity_well';
      x: number;
      y: number;
      radius: number;
      strength: number;
      age: number;
      stage: EvolutionStage;
    }
  | {
      kind: 'blink_flash';
      x0: number;
      y0: number;
      x1: number;
      y1: number;
      alpha: number;
      color: string;
    }
  | {
      kind: 'shockwave_ring';
      x: number;
      y: number;
      radius: number;
      maxRadius: number;
      alpha: number;
      heat: boolean;
      color: string;
    }
  | {
      kind: 'aura_bubble';
      x: number;
      y: number;
      radius: number;
      power: number;
      stage: EvolutionStage;
      color: string;
    }
  | {
      kind: 'mach_cone';
      x: number;
      y: number;
      vx: number;
      vy: number;
      intensity: number;
      color: string;
    }
  | {
      kind: 'lightning_bolt';
      x0: number;
      y0: number;
      x1: number;
      y1: number;
      alpha: number;
      color: string;
      stage: EvolutionStage;
    }
  | {
      kind: 'earth_pillar';
      x: number;
      y: number;
      width: number;
      height: number;
      alpha: number;
    }
  | {
      kind: 'solar_charge';
      x: number;
      y: number;
      radius: number;
      charge: number;
      stage: EvolutionStage;
    }
  | {
      kind: 'solar_orb';
      x: number;
      y: number;
      radius: number;
      alpha: number;
    }
  | {
      kind: 'void_rift';
      x: number;
      y: number;
      radius: number;
      age: number;
      stage: EvolutionStage;
    }
  | {
      kind: 'portal';
      x: number;
      y: number;
      radius: number;
      color: string;
      coreColor: string;
    }
  | {
      kind: 'meteor';
      x: number;
      y: number;
      vx: number;
      vy: number;
      radius: number;
      age: number;
    }
  | {
      kind: 'disc';
      x: number;
      y: number;
      radius: number;
      age: number;
    }
  | {
      kind: 'ki_blast';
      x: number;
      y: number;
      vx: number;
      vy: number;
      radius: number;
      color: string;
    }
  | {
      kind: 'frieza_orb';
      x: number;
      y: number;
      radius: number;
      charge: number;
    };

export type PowerAudioCueKind =
  | 'heat_vision'
  | 'beam_charge'
  | 'beam_fire'
  | 'telekinesis_hum'
  | 'telekinesis_throw'
  | 'cryo_breath'
  | 'super_breath'
  | 'shockwave'
  | 'blink_dash'
  | 'gravity_well'
  | 'aura_toggle'
  | 'lightning_strike'
  | 'earth_pillar'
  | 'solar_charge'
  | 'solar_flare'
  | 'void_rift'
  | 'wheel_open'
  | 'wheel_select';

export interface PowerAudioCue {
  kind: PowerAudioCueKind;
  intensity: number;
  x: number;
  y: number;
  stage?: EvolutionStage;
}

export interface RadialWheelState {
  open: boolean;
  hoveredIndex: number;
  selectedPower: PowerId;
  centerX: number;
  centerY: number;
  timeScale: number;
}

export interface PowerUpdateContext {
  viewWidth?: number;
  viewHeight?: number;
  /** Optional unscaled frame delta (seconds) for real-time radial wheel tap/hold timing */
  rawDt?: number;
  /** Disable left-click power firing when sandbox brush drawer is actively painting */
  sandboxToolActive?: boolean;
  /** Latest telekinesis meteor compression progress reported by SimWorker (0..1) */
  tkCompressed?: number;
  /** Latest telekinesis gripped cell count reported by SimWorker */
  tkCount?: number;
}

export interface PowerFrameOutput {
  commands: WorkerCommand[];
  vfx: ActiveVFX[];
  audioCues: PowerAudioCue[];
  shake: number;
  timeScale: number;
  aimingPower: boolean;
  castingDualHand: boolean;
}

interface TransientBeam {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  width: number;
  power: number;
  stage: EvolutionStage;
  color: string;
  age: number;
  maxAge: number;
}

interface TransientRing {
  x: number;
  y: number;
  maxRadius: number;
  heat: boolean;
  color: string;
  age: number;
  maxAge: number;
}

interface TransientBlink {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  color: string;
  age: number;
  maxAge: number;
}

interface TransientLightning {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  color: string;
  stage: EvolutionStage;
  age: number;
  maxAge: number;
}

interface TransientEarthPillar {
  x: number;
  y: number;
  width: number;
  height: number;
  age: number;
  maxAge: number;
}

interface TransientSolarOrb {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  age: number;
  maxAge: number;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function raycastEnd(
  world: WorldGridView,
  x0: number,
  y0: number,
  dirX: number,
  dirY: number,
  maxRange: number,
  stopOnSolid: boolean,
  penetrationCells = 0
): { x: number; y: number; hit: boolean } {
  const step = 2;
  let solidHits = 0;
  let lastFreeX = x0;
  let lastFreeY = y0;

  for (let d = step; d <= maxRange; d += step) {
    const px = x0 + dirX * d;
    const py = y0 + dirY * d;
    if (world.isSolid(Math.floor(px), Math.floor(py))) {
      if (stopOnSolid) {
        if (solidHits >= penetrationCells) {
          return { x: penetrationCells === 0 ? lastFreeX : px, y: penetrationCells === 0 ? lastFreeY : py, hit: true };
        }
        solidHits += step;
      }
    } else {
      lastFreeX = px;
      lastFreeY = py;
    }
  }
  return { x: x0 + dirX * maxRange, y: y0 + dirY * maxRange, hit: false };
}

export class PowerSystem {
  public activePower: PowerId = 'heat_vision';
  public readonly wheel: RadialWheelState = {
    open: false,
    hoveredIndex: 0,
    selectedPower: 'heat_vision',
    centerX: 0,
    centerY: 0,
    timeScale: 1.0,
  };

  private beamCharge = 0;
  private isChargingBeam = false;
  private chargingBeamPower: PowerId | null = null;
  private isHoldingTK = false;
  private tkLocalCompress = 0;
  private lastCursorWorldX = 0;
  private lastCursorWorldY = 0;
  private cursorVelX = 0;
  private cursorVelY = 0;

  private isHoldingGravity = false;
  private isHoldingImplosion = false;
  private implosionX = 0;
  private implosionY = 0;
  private implosionAge = 0;
  private gravityX = 0;
  private gravityY = 0;
  private gravityAge = 0;

  private shockwaveCooldown = 0;
  private blinkCooldown = 0;
  private lightningCooldown = 0;
  private earthPillarCooldown = 0;
  private solarCharge = 0;
  private isChargingSolar = false;
  private voidRiftAge = 0;
  private meteorCooldown = 0;
  private slamCooldown = 0;
  private portalA: { x: number; y: number } | null = null;
  private portalB: { x: number; y: number } | null = null;
  private portalCooldown = 0;
  private isChargingSpiritBomb = false;
  private spiritBombCharge = 0;
  private spiritOrbTick = 0;
  private discCooldown = 0;
  private instantTransCooldown = 0;
  private barrageCooldown = 0;
  private barrageIndex = 0;
  private solarBlindCooldown = 0;
  private stardustCooldown = 0;
  private isChargingFrieza = false;
  private friezaCharge = 0;
  private meteors: Array<{ x: number; y: number; vx: number; vy: number; radius: number; targetY: number; powerMult: number; stage: EvolutionStage; age: number }> = [];
  private discs: Array<{ x: number; y: number; vx: number; vy: number; radius: number; powerMult: number; stage: EvolutionStage; age: number }> = [];
  private spiritBombs: Array<{ x: number; y: number; vx: number; vy: number; radius: number; powerMult: number; stage: EvolutionStage; age: number }> = [];
  private kiBlasts: Array<{ x: number; y: number; vx: number; vy: number; radius: number; powerMult: number; stage: EvolutionStage; age: number }> = [];
  private friezaOrbs: Array<{ x: number; y: number; vx: number; vy: number; radius: number; powerScale: number; stage: EvolutionStage; age: number }> = [];
  private loopCueTimer = 0;
  /** Cadence for the Thermal Inversion pulse, independent of the shared loop cue timer. */
  private thermalPulseCooldown = 0;

  private wheelToggleLocked = false;
  private wheelHeldTime = 0;
  private wheelOpenedBy: 'tab' | 'middle' | 'ui' | null = null;
  private suppressLeftUntilRelease = false;

  private readonly beams: TransientBeam[] = [];
  private readonly rings: TransientRing[] = [];
  private readonly blinks: TransientBlink[] = [];
  private readonly lightningBolts: TransientLightning[] = [];
  private readonly earthPillars: TransientEarthPillar[] = [];
  private readonly solarOrbs: TransientSolarOrb[] = [];

  public selectPower(id: PowerId): void {
    this.activePower = id;
    this.wheel.selectedPower = id;
    const idx = POWER_LIST.findIndex((p) => p.id === id);
    if (idx >= 0) this.wheel.hoveredIndex = idx;
  }

  /**
   * Steers a launched orb toward the live cursor direction (while ahead of the orb)
   * and advances it in substeps until solid impact. Never detonates in empty air.
   */
  private advanceImpactOrb(
    orb: { x: number; y: number; vx: number; vy: number; radius: number; age: number },
    cursorX: number,
    cursorY: number,
    playerX: number,
    playerY: number,
    world: WorldGridView,
    dt: number,
    turnRateRad: number
  ): 'fly' | 'impact' | 'expired' {
    orb.age += dt;
    const spd = Math.hypot(orb.vx, orb.vy) || 1;
    let uvx = orb.vx / spd;
    let uvy = orb.vy / spd;

    if (turnRateRad > 0) {
      const cdx = cursorX - orb.x;
      const cdy = cursorY - orb.y;
      const cDist = Math.hypot(cdx, cdy);
      const cursorPlayerDist = Math.hypot(cursorX - playerX, cursorY - playerY);
      if (cDist > orb.radius + 14 && cursorPlayerDist > 18) {
        const dot = (cdx * uvx + cdy * uvy) / cDist;
        if (dot > -0.25) {
          const curAng = Math.atan2(uvy, uvx);
          const desAng = Math.atan2(cdy, cdx);
          let diff = desAng - curAng;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          const maxStep = turnRateRad * dt;
          const nextAng = curAng + clamp(diff, -maxStep, maxStep);
          uvx = Math.cos(nextAng);
          uvy = Math.sin(nextAng);
          orb.vx = uvx * spd;
          orb.vy = uvy * spd;
        }
      }
    }

    const moveDist = spd * dt;
    const steps = Math.max(1, Math.min(18, Math.ceil(moveDist / 3)));
    const sx = (orb.vx * dt) / steps;
    const sy = (orb.vy * dt) / steps;
    const noseR = orb.radius * 0.45;
    const flankR = orb.radius * 0.35;

    for (let s = 0; s < steps; s++) {
      orb.x += sx;
      orb.y += sy;
      if (
        world.isSolid(orb.x, orb.y) ||
        world.isSolid(orb.x + uvx * noseR, orb.y + uvy * noseR) ||
        world.isSolid(orb.x - uvy * flankR, orb.y + uvx * flankR) ||
        world.isSolid(orb.x + uvy * flankR, orb.y - uvx * flankR)
      ) {
        return 'impact';
      }
    }

    return orb.age > 6.5 ? 'expired' : 'fly';
  }

  public cyclePower(delta: number): void {
    const idx = POWER_LIST.findIndex((p) => p.id === this.activePower);
    const next = (idx + delta + POWER_LIST.length) % POWER_LIST.length;
    this.selectPower(POWER_LIST[next].id);
  }

  public openWheelFromUI(viewW: number, viewH: number): void {
    this.wheel.open = true;
    this.wheel.centerX = viewW > 0 ? viewW * 0.5 : this.wheel.centerX;
    this.wheel.centerY = viewH > 0 ? viewH * 0.5 : this.wheel.centerY;
    this.wheel.timeScale = 0.18;
    this.wheelToggleLocked = true;
    this.wheelHeldTime = 0;
    this.wheelOpenedBy = 'ui';
    const idx = POWER_LIST.findIndex((p) => p.id === this.activePower);
    if (idx >= 0) this.wheel.hoveredIndex = idx;
  }

  public closeWheel(commit: boolean): void {
    if (commit && this.wheel.hoveredIndex >= 0 && this.wheel.hoveredIndex < POWER_LIST.length) {
      const picked = POWER_LIST[this.wheel.hoveredIndex].id;
      this.activePower = picked;
      this.wheel.selectedPower = picked;
    }
    this.wheel.open = false;
    this.wheel.timeScale = 1.0;
    this.wheelToggleLocked = false;
    this.wheelHeldTime = 0;
    this.wheelOpenedBy = null;
  }

  public selectPowerAndClose(id: PowerId): void {
    this.selectPower(id);
    this.closeWheel(false);
    this.suppressLeftUntilRelease = true;
  }

  private commitWheelAndClose(audioCues: PowerAudioCue[], px: number, py: number): void {
    if (this.wheel.hoveredIndex >= 0 && this.wheel.hoveredIndex < POWER_LIST.length) {
      const picked = POWER_LIST[this.wheel.hoveredIndex].id;
      this.activePower = picked;
      this.wheel.selectedPower = picked;
      audioCues.push({ kind: 'wheel_select', intensity: 0.65, x: px, y: py });
    }
    this.closeWheel(false);
  }

  private updateWheelHover(mouseScreenX: number, mouseScreenY: number): void {
    const dx = mouseScreenX - this.wheel.centerX;
    const dy = mouseScreenY - this.wheel.centerY;
    const dist = Math.hypot(dx, dy);
    if (dist > 18) {
      // Slice 0 starts at top (-PI/2) moving clockwise
      let angle = Math.atan2(dy, dx) + Math.PI * 0.5;
      if (angle < 0) angle += Math.PI * 2;
      const slice = (Math.PI * 2) / POWER_LIST.length;
      const index = Math.floor(((angle + slice * 0.5) % (Math.PI * 2)) / slice) % POWER_LIST.length;
      this.wheel.hoveredIndex = index;
    }
  }

  private updateWheel(
    input: InputManager,
    viewW: number,
    viewH: number,
    wheelDt: number,
    audioCues: PowerAudioCue[],
    px: number,
    py: number
  ): void {
    const HOLD_THRESHOLD_S = 0.22;
    const tabPressed = input.wasPressed('radialWheel');
    const tabReleased = input.wasReleased('radialWheel');
    const tabDown = input.isDown('radialWheel');
    const midPressed = input.mouseMiddlePressed;
    const midReleased = input.mouseMiddleReleased;
    const midDown = input.mouseMiddle;

    // 1. Handle opening or toggling closed via Tab / Middle Click
    if (tabPressed) {
      if (this.wheel.open && this.wheelToggleLocked) {
        this.closeWheel(false);
        return;
      }
      if (!this.wheel.open) {
        this.wheel.open = true;
        this.wheel.centerX = viewW > 0 ? viewW * 0.5 : input.mouseScreenX;
        this.wheel.centerY = viewH > 0 ? viewH * 0.5 : input.mouseScreenY;
        this.wheel.timeScale = 0.18;
        this.wheelHeldTime = 0;
        this.wheelToggleLocked = false;
        this.wheelOpenedBy = 'tab';
        audioCues.push({ kind: 'wheel_open', intensity: 0.5, x: px, y: py });
      }
    } else if (midPressed) {
      if (this.wheel.open && this.wheelToggleLocked) {
        this.closeWheel(false);
        return;
      }
      if (!this.wheel.open) {
        this.wheel.open = true;
        this.wheel.centerX = viewW > 0 ? viewW * 0.5 : input.mouseScreenX;
        this.wheel.centerY = viewH > 0 ? viewH * 0.5 : input.mouseScreenY;
        this.wheel.timeScale = 0.18;
        this.wheelHeldTime = 0;
        this.wheelToggleLocked = false;
        this.wheelOpenedBy = 'middle';
        audioCues.push({ kind: 'wheel_open', intensity: 0.5, x: px, y: py });
      }
    }

    if (!this.wheel.open) {
      this.wheel.timeScale = 1.0;
      return;
    }

    this.wheel.timeScale = 0.18;
    this.updateWheelHover(input.mouseScreenX, input.mouseScreenY);

    // 2. Left click while wheel is open commits hovered power & suppresses firing until release
    if (input.mouseLeftPressed) {
      this.commitWheelAndClose(audioCues, px, py);
      this.suppressLeftUntilRelease = true;
      return;
    }

    // 3. Dual-mode release logic: quick tap (< 220ms) locks open; hold (>= 220ms) commits on release
    if (this.wheelOpenedBy === 'tab' && !this.wheelToggleLocked) {
      if (tabReleased || !tabDown) {
        if (this.wheelHeldTime < HOLD_THRESHOLD_S) {
          this.wheelToggleLocked = true;
        } else {
          this.commitWheelAndClose(audioCues, px, py);
        }
      } else {
        this.wheelHeldTime += wheelDt;
      }
    } else if (this.wheelOpenedBy === 'middle' && !this.wheelToggleLocked) {
      if (midReleased || !midDown) {
        if (this.wheelHeldTime < HOLD_THRESHOLD_S) {
          this.wheelToggleLocked = true;
        } else {
          this.commitWheelAndClose(audioCues, px, py);
        }
      } else {
        this.wheelHeldTime += wheelDt;
      }
    }
  }

  private emitShockwave(
    player: PlayerController,
    commands: WorkerCommand[],
    audioCues: PowerAudioCue[],
    powerNorm: number,
    stage: EvolutionStage
  ): number {
    const stageMeta = EVOLUTION_STAGES[stage];
    const radius = Math.round((24 + powerNorm * 58) * Math.sqrt(stageMeta.powerMult));
    const strength = (0.35 + powerNorm * 0.95) * stageMeta.powerMult;
    const heat = stage >= 2 || player.state.powerOutput >= 80;
    commands.push({
      type: 'shockwave',
      x: player.state.x,
      y: player.state.y,
      radius,
      power: strength,
      heat,
      stage,
    });
    this.rings.push({
      x: player.state.x,
      y: player.state.y,
      maxRadius: radius * 1.15,
      heat,
      color: heat ? stageMeta.auraColor : '#ffd966',
      age: 0,
      maxAge: 0.36,
    });
    audioCues.push({
      kind: 'shockwave',
      intensity: clamp(0.45 + powerNorm * 0.55, 0.4, 1.0),
      x: player.state.x,
      y: player.state.y,
      stage,
    });
    player.addMastery(1.8 + powerNorm * 2.5);
    return clamp(0.32 + powerNorm * 0.48, 0.25, 0.95);
  }

  public update(
    input: InputManager,
    player: PlayerController,
    world: WorldGridView,
    dt: number,
    ctx: PowerUpdateContext = {}
  ): PowerFrameOutput {
    const safeDt = clamp(Number.isFinite(dt) ? dt : 1 / 60, 0, 0.05);
    const commands: WorkerCommand[] = [];
    const vfx: ActiveVFX[] = [];
    const audioCues: PowerAudioCue[] = [];
    let shake = 0;
    let aimingPower = false;
    let castingDualHand = false;

    const s = player.state;
    const pose = player.rig.pose;
    const stage = s.evolutionStage;
    const stageMeta = EVOLUTION_STAGES[stage];
    const powerNorm = s.powerOutput / 100;
    const powerMult = stageMeta.powerMult * (0.3 + powerNorm * 0.95);

    // Track cursor world velocity for Telekinesis throws
    if (safeDt > 0) {
      const instVx = (input.mouseWorldX - this.lastCursorWorldX) / safeDt;
      const instVy = (input.mouseWorldY - this.lastCursorWorldY) / safeDt;
      this.cursorVelX = this.cursorVelX * 0.65 + clamp(instVx, -900, 900) * 0.35;
      this.cursorVelY = this.cursorVelY * 0.65 + clamp(instVy, -900, 900) * 0.35;
    }
    this.lastCursorWorldX = input.mouseWorldX;
    this.lastCursorWorldY = input.mouseWorldY;

    // Clear post-wheel click suppression once left mouse is fully released
    if (this.suppressLeftUntilRelease && !input.mouseLeft && !input.mouseLeftPressed) {
      this.suppressLeftUntilRelease = false;
    }

    // Cooldowns
    if (this.shockwaveCooldown > 0) this.shockwaveCooldown = Math.max(0, this.shockwaveCooldown - safeDt);
    if (this.blinkCooldown > 0) this.blinkCooldown = Math.max(0, this.blinkCooldown - safeDt);
    if (this.lightningCooldown > 0) this.lightningCooldown = Math.max(0, this.lightningCooldown - safeDt);
    if (this.earthPillarCooldown > 0) this.earthPillarCooldown = Math.max(0, this.earthPillarCooldown - safeDt);
    if (this.meteorCooldown > 0) this.meteorCooldown = Math.max(0, this.meteorCooldown - safeDt);
    if (this.slamCooldown > 0) this.slamCooldown = Math.max(0, this.slamCooldown - safeDt);
    if (this.portalCooldown > 0) this.portalCooldown = Math.max(0, this.portalCooldown - safeDt);
    if (this.discCooldown > 0) this.discCooldown = Math.max(0, this.discCooldown - safeDt);
    if (this.instantTransCooldown > 0) this.instantTransCooldown = Math.max(0, this.instantTransCooldown - safeDt);
    if (this.barrageCooldown > 0) this.barrageCooldown = Math.max(0, this.barrageCooldown - safeDt);
    if (this.solarBlindCooldown > 0) this.solarBlindCooldown = Math.max(0, this.solarBlindCooldown - safeDt);
    if (this.stardustCooldown > 0) this.stardustCooldown = Math.max(0, this.stardustCooldown - safeDt);
    this.loopCueTimer += safeDt;

    // Radial Power Wheel (Dual-Mode Tap-to-Toggle + Hold-and-Release)
    const wheelDt = clamp(Number.isFinite(ctx.rawDt ?? dt) ? (ctx.rawDt ?? dt) : 1 / 60, 0, 0.05);
    this.updateWheel(input, ctx.viewWidth ?? 0, ctx.viewHeight ?? 0, wheelDt, audioCues, s.x, s.y);

    // Quick hotkey: Sonic Shockwave (A on ZQSD, Q on WASD)
    if (input.wasPressed('shockwave') && this.shockwaveCooldown <= 0 && !this.wheel.open) {
      s.meditating = false;
      this.shockwaveCooldown = 0.45;
      shake = Math.max(shake, this.emitShockwave(player, commands, audioCues, powerNorm, stage));
    }

    // Aura toggle feedback cue
    if (input.wasPressed('aura')) {
      audioCues.push({ kind: 'aura_toggle', intensity: 0.65, x: s.x, y: s.y, stage });
    }

    // Compute aim vector from hero head/hands to mouseWorld
    const headX = pose.head.x || s.x;
    const headY = pose.head.y || s.y - 5;
    const handX = pose.hands[0]?.x || s.x + s.facing * 4.5;
    const handY = pose.hands[0]?.y || s.y - 1;
    const aimDx = input.mouseWorldX - headX;
    const aimDy = input.mouseWorldY - headY;
    const aimDist = Math.max(1e-4, Math.hypot(aimDx, aimDy));
    const dirX = aimDx / aimDist;
    const dirY = aimDy / aimDist;

    const canFirePrimary = !this.wheel.open && !ctx.sandboxToolActive;
    const leftDown = !this.suppressLeftUntilRelease && input.mouseLeft;
    const leftPressed = !this.suppressLeftUntilRelease && input.mouseLeftPressed;

    // Release active channeled powers if player switched power or wheel opened
    if ((!canFirePrimary || this.activePower !== 'telekinesis') && this.isHoldingTK) {
      this.isHoldingTK = false;
      commands.push({
        type: 'telekinesis_release',
        vx: this.cursorVelX * 0.45,
        vy: this.cursorVelY * 0.45,
        isMeteor: (ctx.tkCompressed ?? this.tkLocalCompress) >= 0.75,
        power: powerMult,
      });
      this.tkLocalCompress = 0;
    }
    if ((!canFirePrimary || this.activePower !== 'gravity_well') && this.isHoldingGravity) {
      this.isHoldingGravity = false;
      commands.push({
        type: 'gravity_well',
        x: this.gravityX,
        y: this.gravityY,
        radius: 36 + powerNorm * 44,
        strength: powerMult,
        release: true,
      });
    }
    if ((!canFirePrimary || this.activePower !== 'solar_flare') && this.isChargingSolar) {
      this.isChargingSolar = false;
      this.solarCharge = 0;
    }
    if (!canFirePrimary || this.activePower !== 'void_rift') {
      this.voidRiftAge = 0;
    }

    if (canFirePrimary) {
      if (leftDown || leftPressed) {
        s.meditating = false;
      }
      switch (this.activePower) {
        // 1. Heat Vision
        case 'heat_vision': {
          if (leftDown) {
            const range = 120 + powerNorm * 220 + stage * 55;
            const penetration = Math.round(powerNorm * 20 + stage * 8);
            const hit = raycastEnd(world, headX, headY, dirX, dirY, range, true, penetration);
            const eyeOffX = -dirY * 1.1;
            const eyeOffY = dirX * 1.1;

            commands.push({
              type: 'ray_heat',
              x0: headX,
              y0: headY,
              x1: hit.x,
              y1: hit.y,
              power: powerMult,
              stage,
            });

            vfx.push({
              kind: 'heat_vision',
              x0: headX + eyeOffX,
              y0: headY + eyeOffY,
              eye2X: headX - eyeOffX,
              eye2Y: headY - eyeOffY,
              x1: hit.x,
              y1: hit.y,
              power: powerNorm,
              stage,
              intensity: clamp(0.4 + powerNorm * 0.6, 0.35, 1.0),
            });

            shake = Math.max(shake, 0.04 + powerNorm * 0.14);
            player.addMastery(safeDt * (1.2 + powerNorm * 1.5));
            if (this.loopCueTimer >= 0.1) {
              this.loopCueTimer = 0;
              audioCues.push({ kind: 'heat_vision', intensity: 0.35 + powerNorm * 0.65, x: headX, y: headY, stage });
            }
          }
          break;
        }

        // 2. Charged Energy Beam Waves (Kamehameha / Final Flash / Galick Gun / Special Beam Cannon / Rosé)
        case 'energy_beam':
        case 'final_flash':
        case 'galick_gun':
        case 'special_beam':
        case 'black_kamehameha': {
          const beamCfg =
            this.activePower === 'final_flash'
              ? { color: '#ffd93b', rangeMult: 1.15, widthMult: 1.35, chargeRate: 0.8 }
              : this.activePower === 'galick_gun'
                ? { color: '#b84dff', rangeMult: 1.05, widthMult: 1.1, chargeRate: 0.9 }
                : this.activePower === 'special_beam'
                  ? { color: '#d4ff4d', rangeMult: 1.75, widthMult: 0.52, chargeRate: 0.75 }
                  : this.activePower === 'black_kamehameha'
                    ? { color: '#ff3b9a', rangeMult: 1.1, widthMult: 1.15, chargeRate: 0.85 }
                    : { color: stage >= 2 ? stageMeta.auraColor : '#3bc8ff', rangeMult: 1.0, widthMult: 1.0, chargeRate: 0.85 };

          if (leftDown) {
            this.isChargingBeam = true;
            this.chargingBeamPower = this.activePower;
            aimingPower = true;
            castingDualHand = this.activePower !== 'special_beam';
            this.beamCharge = clamp(this.beamCharge + safeDt * (beamCfg.chargeRate + stage * 0.18), 0, 1);

            const orbX = handX + dirX * (4 + this.beamCharge * 3.5);
            const orbY = handY + dirY * (4 + this.beamCharge * 3.5);

            vfx.push({
              kind: 'energy_charge',
              x: orbX,
              y: orbY,
              radius: 4.5 + this.beamCharge * (9 + stage * 2.8),
              charge: this.beamCharge,
              color: beamCfg.color,
              stage,
            });

            if (this.beamCharge > 0.35) {
              const ang = this.loopCueTimer * 40;
              vfx.push({
                kind: 'lightning_bolt',
                x0: orbX + Math.cos(ang) * 14,
                y0: orbY + Math.sin(ang) * 14,
                x1: orbX,
                y1: orbY,
                alpha: 0.65 * this.beamCharge,
                color: beamCfg.color,
                stage,
              });
            }

            shake = Math.max(shake, 0.06 + this.beamCharge * 0.25);
            if (this.loopCueTimer >= 0.12) {
              this.loopCueTimer = 0;
              audioCues.push({
                kind: 'beam_charge',
                intensity: 0.25 + this.beamCharge * 0.75,
                x: orbX,
                y: orbY,
                stage,
              });
            }
          } else if (this.isChargingBeam && this.chargingBeamPower === this.activePower) {
            this.isChargingBeam = false;
            this.chargingBeamPower = null;
            const charge = Math.max(0.28, this.beamCharge);
            this.beamCharge = 0;

            const range = (210 + powerNorm * 300 + stage * 75) * (0.62 + charge * 0.65) * beamCfg.rangeMult;
            const width = (6 + charge * 15 + stage * 4) * (0.55 + powerNorm * 0.75) * beamCfg.widthMult;
            const endX = handX + dirX * range;
            const endY = handY + dirY * range;

            commands.push({ type: 'beam', x0: handX, y0: handY, x1: endX, y1: endY, width, power: powerMult * (0.7 + charge * 1.15), stage });
            commands.push({ type: 'ray_heat', x0: handX, y0: handY, x1: endX, y1: endY, power: powerMult * (0.85 + charge * 1.15), stage });
            commands.push({ type: 'shockwave', x: handX + dirX * 10, y: handY + dirY * 10, radius: 14 + charge * 16, power: powerMult * 0.65, heat: true, stage });

            this.beams.push({ x0: handX, y0: handY, x1: endX, y1: endY, width, power: powerMult * charge, stage, color: beamCfg.color, age: 0, maxAge: 0.56 + charge * 0.34 });
            vfx.push({ kind: 'shockwave_ring', x: handX + dirX * 8, y: handY + dirY * 8, radius: 4, maxRadius: 24 + charge * 26, alpha: 0.9, color: beamCfg.color, heat: false });

            player.applyRecoil(-dirX * (85 + charge * 145), -dirY * (85 + charge * 145));
            player.addMastery(4.0 + charge * 6.0);
            shake = Math.max(shake, clamp(0.45 + charge * 0.55, 0.4, 1.0));
            audioCues.push({ kind: 'beam_fire', intensity: clamp(0.55 + charge * 0.45, 0.55, 1.0), x: handX, y: handY, stage });
          }
          break;
        }

        // 3. Telekinesis (+ E Meteor Core Compression)
        case 'telekinesis': {
          if (leftDown) {
            this.isHoldingTK = true;
            aimingPower = true;
            const compress = input.isDown('compress');
            if (compress) {
              this.tkLocalCompress = clamp(this.tkLocalCompress + safeDt * 0.65, 0, 1);
            } else {
              this.tkLocalCompress = Math.max(0, this.tkLocalCompress - safeDt * 0.4);
            }
            const radius = 14 + powerNorm * 26 + stage * 6;
            commands.push({
              type: 'telekinesis_grip',
              x: input.mouseWorldX,
              y: input.mouseWorldY,
              radius,
              targetX: input.mouseWorldX,
              targetY: input.mouseWorldY,
              compress,
              power: powerMult,
              stage,
            });

            vfx.push({
              kind: 'telekinesis',
              originX: handX,
              originY: handY,
              targetX: input.mouseWorldX,
              targetY: input.mouseWorldY,
              radius: compress ? Math.max(6, radius * (1 - this.tkLocalCompress * 0.55)) : radius,
              compressed: Math.max(ctx.tkCompressed ?? 0, this.tkLocalCompress),
              active: true,
              stage,
            });

            player.addMastery(safeDt * (compress ? 2.8 : 1.0));
            if (this.loopCueTimer >= 0.16) {
              this.loopCueTimer = 0;
              audioCues.push({
                kind: 'telekinesis_hum',
                intensity: 0.35 + (compress ? 0.5 : powerNorm * 0.4),
                x: input.mouseWorldX,
                y: input.mouseWorldY,
                stage,
              });
            }
          } else if (this.isHoldingTK) {
            this.isHoldingTK = false;
            const isMeteor = Math.max(ctx.tkCompressed ?? 0, this.tkLocalCompress) >= 0.7;
            const throwBoost = 0.65 + powerNorm * 0.9 + stage * 0.25;
            commands.push({
              type: 'telekinesis_release',
              vx: clamp(this.cursorVelX * throwBoost, -750, 750),
              vy: clamp(this.cursorVelY * throwBoost, -750, 750),
              isMeteor,
              power: powerMult,
            });
            audioCues.push({
              kind: 'telekinesis_throw',
              intensity: isMeteor ? 1.0 : 0.65,
              x: input.mouseWorldX,
              y: input.mouseWorldY,
              stage,
            });
            shake = Math.max(shake, isMeteor ? 0.45 : 0.16);
            this.tkLocalCompress = 0;
          }
          break;
        }

        // 4. Cryo Breath
        case 'cryo_breath': {
          if (leftDown) {
            const range = 55 + powerNorm * 95 + stage * 22;
            const spread = 0.34 + powerNorm * 0.2;
            commands.push({
              type: 'cryo_cone',
              x: headX + dirX * 4,
              y: headY + dirY * 4,
              dirX,
              dirY,
              range,
              spread,
              power: powerMult,
            });
            vfx.push({
              kind: 'cryo_cone',
              x: headX + dirX * 4,
              y: headY + dirY * 4,
              dirX,
              dirY,
              range,
              spread,
              power: powerNorm,
            });
            player.addMastery(safeDt * 1.4);
            if (this.loopCueTimer >= 0.12) {
              this.loopCueTimer = 0;
              audioCues.push({ kind: 'cryo_breath', intensity: 0.4 + powerNorm * 0.55, x: headX, y: headY, stage });
            }
          }
          break;
        }

        // 5. Super Breath
        case 'super_breath': {
          if (leftDown) {
            const range = 70 + powerNorm * 130 + stage * 30;
            const spread = 0.38 + powerNorm * 0.22;
            commands.push({
              type: 'wind_cone',
              x: headX + dirX * 4,
              y: headY + dirY * 4,
              dirX,
              dirY,
              range,
              spread,
              power: powerMult,
            });
            vfx.push({
              kind: 'wind_cone',
              x: headX + dirX * 4,
              y: headY + dirY * 4,
              dirX,
              dirY,
              range,
              spread,
              power: powerNorm,
            });
            if (s.flying) {
              player.applyRecoil(-dirX * (45 + powerNorm * 85) * safeDt, -dirY * (45 + powerNorm * 85) * safeDt);
            }
            shake = Math.max(shake, 0.04 + powerNorm * 0.1);
            player.addMastery(safeDt * 1.2);
            if (this.loopCueTimer >= 0.12) {
              this.loopCueTimer = 0;
              audioCues.push({ kind: 'super_breath', intensity: 0.45 + powerNorm * 0.55, x: headX, y: headY, stage });
            }
          }
          break;
        }

        // 6. Sonic Shockwave (primary click)
        case 'shockwave': {
          if (leftPressed && this.shockwaveCooldown <= 0) {
            this.shockwaveCooldown = 0.45;
            shake = Math.max(shake, this.emitShockwave(player, commands, audioCues, powerNorm, stage));
          }
          break;
        }

        // 7. Blink Dash
        case 'blink_dash': {
          if (leftPressed && this.blinkCooldown <= 0) {
            this.blinkCooldown = 0.28;
            const maxRange = 70 + powerNorm * 140 + stage * 45;
            const desiredDist = Math.min(aimDist, maxRange);
            const safeHit = raycastEnd(world, s.x, s.y, dirX, dirY, desiredDist, true, 0);

            const startX = s.x;
            const startY = s.y;
            player.teleportTo(safeHit.x, safeHit.y, true, false);
            player.state.facing = dirX >= 0 ? 1 : -1;
            player.applyImpulse(dirX * 90, dirY * 60);

            // Arrival air-implosion snap
            commands.push({
              type: 'shockwave',
              x: safeHit.x,
              y: safeHit.y,
              radius: 14 + powerNorm * 16 + stage * 5,
              power: 0.35 + powerNorm * 0.45,
              heat: false,
              stage,
            });

            this.blinks.push({
              x0: startX,
              y0: startY,
              x1: safeHit.x,
              y1: safeHit.y,
              color: stage >= 1 ? stageMeta.auraColor : '#ffffff',
              age: 0,
              maxAge: 0.24,
            });
            this.rings.push({
              x: safeHit.x,
              y: safeHit.y,
              maxRadius: 16 + powerNorm * 14,
              heat: false,
              color: '#ffffff',
              age: 0,
              maxAge: 0.22,
            });

            player.addMastery(1.5 + powerNorm);
            shake = Math.max(shake, 0.26);
            audioCues.push({ kind: 'blink_dash', intensity: 0.8, x: safeHit.x, y: safeHit.y, stage });
          }
          break;
        }

        // 8. Gravity Well
        case 'gravity_well': {
          if (leftDown) {
            aimingPower = true;
            this.isHoldingGravity = true;
            this.gravityX = input.mouseWorldX;
            this.gravityY = input.mouseWorldY;
            this.gravityAge += safeDt;
            const radius = 26 + powerNorm * 52 + stage * 14;
            commands.push({
              type: 'gravity_well',
              x: this.gravityX,
              y: this.gravityY,
              radius,
              strength: powerMult,
              release: false,
            });
            vfx.push({
              kind: 'gravity_well',
              x: this.gravityX,
              y: this.gravityY,
              radius,
              strength: powerNorm,
              age: this.gravityAge,
              stage,
            });
            shake = Math.max(shake, 0.06 + powerNorm * 0.14);
            player.addMastery(safeDt * 2.0);
            if (this.loopCueTimer >= 0.16) {
              this.loopCueTimer = 0;
              audioCues.push({
                kind: 'gravity_well',
                intensity: 0.45 + powerNorm * 0.5,
                x: this.gravityX,
                y: this.gravityY,
                stage,
              });
            }
          } else if (this.isHoldingGravity) {
            this.isHoldingGravity = false;
            const radius = 28 + powerNorm * 56 + stage * 14;
            commands.push({
              type: 'gravity_well',
              x: this.gravityX,
              y: this.gravityY,
              radius,
              strength: powerMult * 1.4,
              release: true,
            });
            this.rings.push({
              x: this.gravityX,
              y: this.gravityY,
              maxRadius: radius * 1.25,
              heat: false,
              color: '#9b7dff',
              age: 0,
              maxAge: 0.34,
            });
            this.gravityAge = 0;
            shake = Math.max(shake, 0.38);
            audioCues.push({ kind: 'shockwave', intensity: 0.75, x: this.gravityX, y: this.gravityY, stage });
          }
          break;
        }

        // 9. Protective Aura (primary click toggle / burst)
        case 'protective_aura': {
          if (leftPressed) {
            s.auraActive = !s.auraActive;
            audioCues.push({ kind: 'aura_toggle', intensity: 0.75, x: s.x, y: s.y, stage });
            if (s.auraActive) {
              this.rings.push({
                x: s.x,
                y: s.y,
                maxRadius: 24 + powerNorm * 22 + stage * 6,
                heat: stage >= 2,
                color: stageMeta.auraColor,
                age: 0,
                maxAge: 0.28,
              });
            }
          }
          break;
        }

        // 10. Supersonic Focus (Flight impulse toward cursor)
        case 'flight': {
          if (leftDown) {
            s.flying = true;
            s.hovering = false;
            s.facing = dirX >= 0 ? 1 : -1;
            const thrust = (520 + powerNorm * 680) * stageMeta.speedMult;
            player.applyImpulse(dirX * thrust * safeDt, dirY * thrust * safeDt);
            const maxSpd = (360 + powerNorm * 320) * stageMeta.speedMult;
            const spd = Math.hypot(s.vx, s.vy);
            if (spd > maxSpd) {
              const r = maxSpd / spd;
              s.vx *= r;
              s.vy *= r;
            }
            commands.push({
              type: 'wake',
              x: s.x,
              y: s.y,
              vx: s.vx,
              vy: s.vy,
              radius: 16 + powerNorm * 16 + stage * 5,
              power: 0.7 + powerNorm * 0.9,
            });
            vfx.push({
              kind: 'mach_cone',
              x: s.x,
              y: s.y,
              vx: s.vx,
              vy: s.vy,
              intensity: clamp(0.5 + powerNorm * 0.5, 0.4, 1.0),
              color: stage >= 1 ? stageMeta.auraColor : '#e62e35',
            });
            shake = Math.max(shake, 0.08 + powerNorm * 0.16);
            player.addMastery(safeDt * 2.2);
          }
          break;
        }

        // 11. Sky Lightning (CLICK / HOLD LMB ~6/sec bursts)
        case 'lightning_strike': {
          if (leftDown) {
            aimingPower = true;
          }
          if (leftPressed || (leftDown && this.lightningCooldown <= 0)) {
            this.lightningCooldown = 0.165;
            const targetX = input.mouseWorldX;
            const targetY = input.mouseWorldY;

            // Cast from hero's raised hand if underground or very close; otherwise call down from the sky
            const ix = Math.floor(targetX);
            const roofBlocked =
              world.isSolid(ix, Math.floor(targetY - 28)) ||
              world.isSolid(ix, Math.floor(targetY - 64)) ||
              world.isSolid(ix, Math.floor(targetY - 104));
            const fromHand = aimDist < 42 || roofBlocked;
            const x0 = fromHand ? handX : targetX + Math.sin(targetX * 0.17 + this.loopCueTimer * 30) * 14;
            const y0 = fromHand ? handY - 3 : targetY - 155;
            const boltColor = stage >= 2 ? stageMeta.auraColor : '#63f5ff';

            commands.push({
              type: 'lightning_bolt',
              x0,
              y0,
              x1: targetX,
              y1: targetY,
              power: powerMult,
              stage,
            });

            this.lightningBolts.push({
              x0,
              y0,
              x1: targetX,
              y1: targetY,
              color: boltColor,
              stage,
              age: 0,
              maxAge: 0.22,
            });

            this.rings.push({
              x: targetX,
              y: targetY,
              maxRadius: 12 + powerNorm * 14 + stage * 3,
              heat: false,
              color: boltColor,
              age: 0,
              maxAge: 0.18,
            });

            audioCues.push({
              kind: 'lightning_strike',
              intensity: clamp(0.6 + powerNorm * 0.4, 0.5, 1.0),
              x: targetX,
              y: targetY,
              stage,
            });
            shake = Math.max(shake, clamp(0.28 + powerNorm * 0.35, 0.25, 0.85));
            player.addMastery(1.6 + powerNorm * 1.8);
          }
          break;
        }

        // 12. Tectonic Pillar (CLICK / HOLD LMB raises stone monolith from ground)
        case 'earth_pillar': {
          if (leftDown) {
            aimingPower = true;
          }
          if (leftPressed || (leftDown && this.earthPillarCooldown <= 0)) {
            this.earthPillarCooldown = 0.36;
            const targetX = input.mouseWorldX;
            const targetY = input.mouseWorldY;
            const stageNorm = stage / 6;
            const width = Math.round(clamp(6 + powerNorm * 8 + stageNorm * 4, 6, 18));
            const height = Math.round(clamp(18 + powerNorm * 32 + stageNorm * 18, 18, 68));

            commands.push({
              type: 'earth_pillar',
              x: targetX,
              y: targetY,
              width,
              height,
              power: powerMult,
              stage,
            });

            this.earthPillars.push({
              x: targetX,
              y: targetY,
              width,
              height,
              age: 0,
              maxAge: 0.42,
            });

            this.rings.push({
              x: targetX,
              y: targetY,
              maxRadius: width * 1.9 + 10,
              heat: false,
              color: '#c48f56',
              age: 0,
              maxAge: 0.32,
            });

            audioCues.push({
              kind: 'earth_pillar',
              intensity: clamp(0.55 + powerNorm * 0.45, 0.45, 1.0),
              x: targetX,
              y: targetY,
              stage,
            });
            shake = Math.max(shake, clamp(0.34 + powerNorm * 0.42, 0.3, 0.9));
            player.addMastery(2.0 + powerNorm * 2.2);
          }
          break;
        }

        // 13. Solar Supernova (HOLD & RELEASE LMB miniature sun projectile)
        case 'solar_flare': {
          if (leftDown) {
            this.isChargingSolar = true;
            aimingPower = true;
            castingDualHand = true;
            this.solarCharge = clamp(this.solarCharge + safeDt * (0.72 + stage * 0.14), 0, 1);

            const orbX = headX + dirX * 2;
            const orbY = headY - (10 + this.solarCharge * 8);
            const radius = 4.5 + this.solarCharge * (9 + stage * 2.0) * (0.65 + powerNorm * 0.55);

            vfx.push({
              kind: 'solar_charge',
              x: orbX,
              y: orbY,
              radius,
              charge: this.solarCharge,
              stage,
            });

            shake = Math.max(shake, 0.06 + this.solarCharge * 0.24);
            if (this.loopCueTimer >= 0.12) {
              this.loopCueTimer = 0;
              audioCues.push({
                kind: 'solar_charge',
                intensity: 0.3 + this.solarCharge * 0.7,
                x: orbX,
                y: orbY,
                stage,
              });
            }
          } else if (this.isChargingSolar) {
            this.isChargingSolar = false;
            const charge = Math.max(0.25, this.solarCharge);
            this.solarCharge = 0;

            const startX = headX + dirX * 2;
            const startY = headY - (10 + charge * 8);
            const ldx = input.mouseWorldX - startX;
            const ldy = input.mouseWorldY - startY;
            const lLen = Math.max(1e-4, Math.hypot(ldx, ldy));
            const lDirX = ldx / lLen;
            const lDirY = ldy / lLen;
            const launchSpeed = (140 + charge * 160 + powerNorm * 110) * (1 + stage * 0.12);
            const radius = clamp(5 + charge * 9 + powerNorm * 5 + stage * 1.6, 5, 28);

            commands.push({
              type: 'solar_flare',
              x: startX,
              y: startY,
              vx: lDirX * launchSpeed,
              vy: lDirY * launchSpeed,
              radius,
              power: powerMult * (0.65 + charge * 0.9),
              stage,
            });

            this.solarOrbs.push({
              x: startX,
              y: startY,
              vx: lDirX * launchSpeed,
              vy: lDirY * launchSpeed,
              radius,
              age: 0,
              maxAge: 6.0,
            });

            this.rings.push({
              x: startX,
              y: startY,
              maxRadius: radius * 2.2,
              heat: true,
              color: '#ff8a1f',
              age: 0,
              maxAge: 0.3,
            });

            player.applyRecoil(-lDirX * (65 + charge * 115), -lDirY * (65 + charge * 115));
            player.addMastery(3.2 + charge * 4.8);
            shake = Math.max(shake, clamp(0.42 + charge * 0.5, 0.35, 1.0));
            audioCues.push({
              kind: 'solar_flare',
              intensity: clamp(0.55 + charge * 0.45, 0.5, 1.0),
              x: startX,
              y: startY,
              stage,
            });
          }
          break;
        }

        // 14. Void Annihilation (HOLD LMB swirling disintegration rift)
        case 'void_rift': {
          if (leftDown) {
            aimingPower = true;
            this.voidRiftAge += safeDt;
            const radius = clamp(6 + powerNorm * 11 + (stage / 6) * 7, 6, 24);
            const targetX = input.mouseWorldX;
            const targetY = input.mouseWorldY;

            commands.push({
              type: 'void_rift',
              x: targetX,
              y: targetY,
              radius,
              power: powerMult,
              stage,
            });

            vfx.push({
              kind: 'void_rift',
              x: targetX,
              y: targetY,
              radius,
              age: this.voidRiftAge,
              stage,
            });

            shake = Math.max(shake, 0.08 + powerNorm * 0.18);
            player.addMastery(safeDt * (2.2 + powerNorm * 1.5));
            if (this.loopCueTimer >= 0.14) {
              this.loopCueTimer = 0;
              audioCues.push({
                kind: 'void_rift',
                intensity: clamp(0.4 + powerNorm * 0.55, 0.35, 1.0),
                x: targetX,
                y: targetY,
                stage,
              });
            }
          } else {
            this.voidRiftAge = 0;
          }
          break;
        }

        // 15. Magma Surge
        case 'magma_surge': {
          if (leftDown) {
            aimingPower = true;
            const range = 110 + powerNorm * 140 + stage * 30;
            const hit = raycastEnd(world, handX, handY, dirX, dirY, range, true, 8);
            const r = Math.round(3 + powerNorm * 3.5);
            commands.push({ type: 'ray_heat', x0: handX, y0: handY, x1: hit.x, y1: hit.y, power: powerMult * 0.85, stage });
            commands.push({ type: 'line', x0: hit.x - dirX * 12, y0: hit.y - dirY * 12, x1: hit.x, y1: hit.y, radius: r, mat: Mat.MAGMA });
            commands.push({ type: 'thermal_brush', x: hit.x, y: hit.y, radius: r + 4, deltaTemp: 160 });
            vfx.push({ kind: 'energy_beam', x0: handX, y0: handY, x1: hit.x, y1: hit.y, width: 3.5 + powerNorm * 2.5, power: powerNorm, stage, alpha: 0.85, color: '#ff5e1a' });
            shake = Math.max(shake, 0.08 + powerNorm * 0.08);
            player.addMastery(safeDt * 1.5);
            if (this.loopCueTimer >= 0.12) {
              this.loopCueTimer = 0;
              audioCues.push({ kind: 'heat_vision', intensity: 0.45 + powerNorm * 0.45, x: hit.x, y: hit.y, stage });
            }
          }
          break;
        }

        // 16. Hydro Jet
        case 'hydro_jet': {
          if (leftDown) {
            aimingPower = true;
            const range = 130 + powerNorm * 160 + stage * 35;
            const hit = raycastEnd(world, handX, handY, dirX, dirY, range, true, 6);
            const r = Math.round(3 + powerNorm * 4);
            commands.push({ type: 'line', x0: hit.x - dirX * 16, y0: hit.y - dirY * 16, x1: hit.x, y1: hit.y, radius: r, mat: Mat.WATER });
            commands.push({ type: 'thermal_brush', x: hit.x, y: hit.y, radius: r + 5, deltaTemp: -90 });
            commands.push({ type: 'wind_cone', x: handX, y: handY, dirX, dirY, range, spread: 0.22, power: powerMult * 1.15 });
            vfx.push({ kind: 'energy_beam', x0: handX, y0: handY, x1: hit.x, y1: hit.y, width: 3 + powerNorm * 2, power: powerNorm, stage, alpha: 0.75, color: '#2ea8ff' });
            vfx.push({ kind: 'wind_cone', x: handX, y: handY, dirX, dirY, range: 115, spread: 0.22, power: powerNorm });
            player.addMastery(safeDt * 1.3);
            if (this.loopCueTimer >= 0.12) {
              this.loopCueTimer = 0;
              audioCues.push({ kind: 'super_breath', intensity: 0.45 + powerNorm * 0.4, x: handX, y: handY, stage });
            }
          }
          break;
        }

        // 17. Nature Bloom
        case 'nature_bloom': {
          if (leftDown) {
            aimingPower = true;
            const r = Math.round(6 + powerNorm * 7);
            commands.push({ type: 'brush', x: input.mouseWorldX, y: input.mouseWorldY + 3, radius: r, mat: Mat.GRASS, shape: 'circle', density: 0.3 });
            commands.push({ type: 'brush', x: input.mouseWorldX, y: input.mouseWorldY, radius: r, mat: Mat.SEED, shape: 'circle', density: 0.28 });
            commands.push({ type: 'brush', x: input.mouseWorldX, y: input.mouseWorldY - 1, radius: Math.max(2, r - 2), mat: Mat.WILDFLOWER, shape: 'circle', density: 0.35 });
            commands.push({ type: 'brush', x: input.mouseWorldX, y: input.mouseWorldY - 4, radius: Math.max(2, r - 3), mat: Mat.VINE, shape: 'circle', density: 0.22 });
            vfx.push({ kind: 'aura_bubble', x: input.mouseWorldX, y: input.mouseWorldY, radius: r + 3, power: 0.7, stage, color: '#4cd964' });
            player.addMastery(safeDt * 1.4);
          }
          break;
        }

        // 18. Corrosive Beam
        case 'acid_beam': {
          if (leftDown) {
            aimingPower = true;
            const range = 135 + powerNorm * 190 + stage * 40;
            const hit = raycastEnd(world, headX, headY, dirX, dirY, range, true, 16);
            const r = Math.round(4 + powerNorm * 5);
            commands.push({ type: 'void_rift', x: hit.x, y: hit.y, radius: r, power: powerMult * 0.85, stage });
            commands.push({ type: 'brush', x: hit.x, y: hit.y, radius: Math.max(2, r - 1), mat: Mat.SMOKE, shape: 'circle', density: 0.55 });
            vfx.push({ kind: 'energy_beam', x0: headX, y0: headY, x1: hit.x, y1: hit.y, width: 3.5 + powerNorm * 2, power: powerNorm, stage, alpha: 0.9, color: '#a8ff2e' });
            vfx.push({ kind: 'aura_bubble', x: hit.x, y: hit.y, radius: r + 2, power: powerNorm, stage, color: '#a8ff2e' });
            shake = Math.max(shake, 0.06);
            player.addMastery(safeDt * 1.6);
            if (this.loopCueTimer >= 0.14) {
              this.loopCueTimer = 0;
              audioCues.push({ kind: 'void_rift', intensity: 0.45 + powerNorm * 0.4, x: hit.x, y: hit.y, stage });
            }
          }
          break;
        }

        // 19. Sandstorm Vortex
        case 'sandstorm': {
          if (leftDown) {
            aimingPower = true;
            const rad = 28 + powerNorm * 28;
            const r = Math.round(7 + powerNorm * 9);
            commands.push({ type: 'brush', x: input.mouseWorldX, y: input.mouseWorldY, radius: r, mat: Mat.SAND, shape: 'circle', density: 0.35 });
            commands.push({ type: 'brush', x: input.mouseWorldX, y: input.mouseWorldY, radius: Math.max(3, r - 3), mat: Mat.SPACE_DUST, shape: 'circle', density: 0.2 });
            commands.push({ type: 'gravity_well', x: input.mouseWorldX, y: input.mouseWorldY, radius: rad, strength: 1.6 * powerMult, release: false });
            commands.push({ type: 'wind_brush', x: input.mouseWorldX, y: input.mouseWorldY, radius: rad, vx: Math.cos(this.voidRiftAge * 8) * 18, vy: -14 });
            vfx.push({ kind: 'gravity_well', x: input.mouseWorldX, y: input.mouseWorldY, radius: rad, strength: 1.6 * powerMult, age: safeDt, stage });
            player.addMastery(safeDt * 1.5);
            if (this.loopCueTimer >= 0.14) {
              this.loopCueTimer = 0;
              audioCues.push({ kind: 'super_breath', intensity: 0.55, x: input.mouseWorldX, y: input.mouseWorldY, stage });
            }
          }
          break;
        }

        // 20. Meteor Call
        case 'meteor_call': {
          if ((leftPressed || leftDown) && this.meteorCooldown <= 0) {
            this.meteorCooldown = 0.38;
            aimingPower = true;
            const jitter = (((Math.sin(input.mouseWorldX * 0.7 + this.loopCueTimer * 31) + 1) * 0.5) - 0.5) * 44;
            const startX = input.mouseWorldX - 95 + jitter;
            const startY = input.mouseWorldY - 260;
            const travelTime = 0.54;
            this.meteors.push({
              x: startX,
              y: startY,
              vx: (input.mouseWorldX - startX) / travelTime,
              vy: (input.mouseWorldY - startY) / travelTime,
              radius: 6 + powerNorm * 5,
              targetY: input.mouseWorldY + 18,
              powerMult,
              stage,
              age: 0,
            });
            audioCues.push({ kind: 'solar_charge', intensity: 0.75, x: startX, y: startY, stage });
            player.addMastery(2.5);
          }
          break;
        }

        // 21. Seismic Slam
        case 'seismic_slam': {
          if (leftPressed && this.slamCooldown <= 0) {
            this.slamCooldown = 0.5;
            s.vy = Math.max(s.vy, 340);
            const r = 24 + powerNorm * 24;
            commands.push({ type: 'shockwave', x: s.x, y: s.y + 8, radius: r, power: powerMult * 1.45, heat: false, stage });
            commands.push({ type: 'earth_pillar', x: s.x, y: s.y + 10, width: 7, height: 22, power: powerMult, stage });
            commands.push({ type: 'earth_pillar', x: s.x - 12, y: s.y + 10, width: 5, height: 15, power: powerMult * 0.85, stage });
            commands.push({ type: 'earth_pillar', x: s.x + 12, y: s.y + 10, width: 5, height: 15, power: powerMult * 0.85, stage });
            vfx.push({ kind: 'aura_bubble', x: s.x, y: s.y + 8, radius: r, power: powerNorm, stage, color: '#b5834d' });
            shake = Math.max(shake, 0.52);
            player.addMastery(4.5);
            audioCues.push({ kind: 'shockwave', intensity: 0.9, x: s.x, y: s.y, stage });
          }
          break;
        }

        // 22. Magneto Pulse
        case 'magneto_pulse': {
          if (leftDown) {
            aimingPower = true;
            const rad = 30 + powerNorm * 32;
            commands.push({ type: 'gravity_well', x: input.mouseWorldX, y: input.mouseWorldY, radius: rad, strength: 2.0 * powerMult, release: false });
            commands.push({ type: 'lightning_bolt', x0: input.mouseWorldX - 10, y0: input.mouseWorldY - 10, x1: input.mouseWorldX + 10, y1: input.mouseWorldY + 10, power: powerMult * 0.45, stage });
            commands.push({ type: 'brush', x: input.mouseWorldX, y: input.mouseWorldY, radius: 3, mat: Mat.SPARK, shape: 'circle', density: 0.45 });
            vfx.push({ kind: 'gravity_well', x: input.mouseWorldX, y: input.mouseWorldY, radius: rad, strength: 2.0 * powerMult, age: 0.2, stage });
            vfx.push({ kind: 'lightning_bolt', x0: input.mouseWorldX - 12, y0: input.mouseWorldY - 8, x1: input.mouseWorldX + 12, y1: input.mouseWorldY + 8, alpha: 0.7, color: '#70a1ff', stage });
            player.addMastery(safeDt * 1.6);
            if (this.loopCueTimer >= 0.14) {
              this.loopCueTimer = 0;
              audioCues.push({ kind: 'gravity_well', intensity: 0.65, x: input.mouseWorldX, y: input.mouseWorldY, stage });
            }
          }
          break;
        }

        // 23. Phase Tunneling
        case 'phase_tunnel': {
          if (leftDown) {
            aimingPower = true;
            const phaseSpeed = 270 + powerNorm * 290 + stage * 45;
            const prevX = s.x;
            const prevY = s.y;
            s.x += dirX * phaseSpeed * safeDt;
            s.y += dirY * phaseSpeed * safeDt;
            s.vx = dirX * phaseSpeed * 0.35;
            s.vy = dirY * phaseSpeed * 0.35;
            commands.push({ type: 'brush', x: s.x, y: s.y, radius: 3, mat: Mat.SPACE_DUST, shape: 'circle', density: 0.35 });
            vfx.push({ kind: 'blink_flash', x0: prevX, y0: prevY, x1: s.x + dirX * 12, y1: s.y + dirY * 12, alpha: 0.85, color: '#9cf5ff' });
            vfx.push({ kind: 'aura_bubble', x: s.x, y: s.y, radius: 11, power: 0.8, stage, color: '#9cf5ff' });
            player.addMastery(safeDt * 1.7);
            if (this.loopCueTimer >= 0.16) {
              this.loopCueTimer = 0;
              audioCues.push({ kind: 'blink_dash', intensity: 0.45, x: s.x, y: s.y, stage });
            }
          }
          break;
        }

        // 24. Time Stasis
        case 'time_stasis': {
          if (leftDown) {
            aimingPower = true;
            const rad = 26 + powerNorm * 24;
            commands.push({ type: 'gravity_flip', x: input.mouseWorldX, y: input.mouseWorldY, radius: rad, durationTicks: 16 });
            commands.push({ type: 'wind_brush', x: input.mouseWorldX, y: input.mouseWorldY, radius: rad, vx: 0, vy: -3 });
            vfx.push({ kind: 'aura_bubble', x: input.mouseWorldX, y: input.mouseWorldY, radius: rad, power: powerNorm, stage, color: '#d4b8ff' });
            player.addMastery(safeDt * 1.6);
            if (this.loopCueTimer >= 0.18) {
              this.loopCueTimer = 0;
              audioCues.push({ kind: 'gravity_well', intensity: 0.4, x: input.mouseWorldX, y: input.mouseWorldY, stage });
            }
          }
          break;
        }

        // 25. Portal Gate
        case 'portal_gate': {
          if (leftPressed) {
            this.portalA = { x: input.mouseWorldX, y: input.mouseWorldY };
            audioCues.push({ kind: 'blink_dash', intensity: 0.65, x: this.portalA.x, y: this.portalA.y, stage });
          }
          if (input.mouseRightPressed) {
            this.portalB = { x: input.mouseWorldX, y: input.mouseWorldY };
            audioCues.push({ kind: 'blink_dash', intensity: 0.65, x: this.portalB.x, y: this.portalB.y, stage });
          }
          break;
        }

        // 26. Plasma Arc
        case 'plasma_arc': {
          if (leftDown) {
            aimingPower = true;
            const tx = input.mouseWorldX;
            const ty = input.mouseWorldY;
            commands.push({ type: 'lightning_bolt', x0: handX, y0: handY, x1: tx, y1: ty, power: powerMult, stage });
            commands.push({ type: 'lightning_bolt', x0: tx, y0: ty, x1: tx + 14, y1: ty + 10, power: powerMult * 0.55, stage });
            commands.push({ type: 'thermal_brush', x: tx, y: ty, radius: 8, deltaTemp: 220 });
            vfx.push({ kind: 'lightning_bolt', x0: handX, y0: handY, x1: tx, y1: ty, alpha: 0.95, color: '#45f7ff', stage });
            vfx.push({ kind: 'lightning_bolt', x0: tx, y0: ty, x1: tx + 14, y1: ty + 10, alpha: 0.75, color: '#b3ffff', stage });
            shake = Math.max(shake, 0.12);
            player.addMastery(safeDt * 1.7);
            if (this.loopCueTimer >= 0.12) {
              this.loopCueTimer = 0;
              audioCues.push({ kind: 'lightning_strike', intensity: 0.65, x: tx, y: ty, stage });
            }
          }
          break;
        }

        // 27. Matter Transmute
        case 'matter_transmute': {
          if (leftDown) {
            aimingPower = true;
            const r = Math.round(5 + powerNorm * 6);
            commands.push({ type: 'brush', x: input.mouseWorldX, y: input.mouseWorldY, radius: r, mat: Mat.GOLD, shape: 'circle', density: 0.65 });
            commands.push({ type: 'brush', x: input.mouseWorldX, y: input.mouseWorldY, radius: Math.max(2, r - 2), mat: Mat.QUARTZ, shape: 'circle', density: 0.35 });
            vfx.push({ kind: 'aura_bubble', x: input.mouseWorldX, y: input.mouseWorldY, radius: r + 3, power: powerNorm, stage, color: '#f2c335' });
            player.addMastery(safeDt * 1.5);
            if (this.loopCueTimer >= 0.18) {
              this.loopCueTimer = 0;
              audioCues.push({ kind: 'wheel_select', intensity: 0.4, x: input.mouseWorldX, y: input.mouseWorldY, stage });
            }
          }
          break;
        }

        // 28. Orbital Laser
        case 'orbital_laser': {
          if (leftDown) {
            aimingPower = true;
            const topY = input.mouseWorldY - 240;
            const botY = input.mouseWorldY + 80;
            const w = 7 + powerNorm * 6;
            commands.push({ type: 'beam', x0: input.mouseWorldX, y0: topY, x1: input.mouseWorldX, y1: botY, width: w, power: powerMult * 1.45, stage });
            commands.push({ type: 'ray_heat', x0: input.mouseWorldX, y0: topY, x1: input.mouseWorldX, y1: botY, power: powerMult * 1.65, stage });
            commands.push({ type: 'shockwave', x: input.mouseWorldX, y: input.mouseWorldY, radius: 14 + powerNorm * 10, power: powerMult * 0.7, heat: true, stage });
            vfx.push({ kind: 'energy_beam', x0: input.mouseWorldX, y0: topY, x1: input.mouseWorldX, y1: botY, width: w + 2, power: powerNorm, stage, alpha: 0.95, color: '#ff2b55' });
            vfx.push({ kind: 'energy_beam', x0: input.mouseWorldX, y0: topY, x1: input.mouseWorldX, y1: botY, width: w * 0.4, power: powerNorm, stage, alpha: 0.95, color: '#ffffff' });
            shake = Math.max(shake, 0.24);
            player.addMastery(safeDt * 2.2);
            if (this.loopCueTimer >= 0.14) {
              this.loopCueTimer = 0;
              audioCues.push({ kind: 'beam_fire', intensity: 0.75, x: input.mouseWorldX, y: input.mouseWorldY, stage });
            }
          }
          break;
        }

        // 30. Destructo Disc (Kienzan)
        case 'destructo_disc': {
          if ((leftPressed || leftDown) && this.discCooldown <= 0) {
            this.discCooldown = 0.26;
            aimingPower = true;
            const speed = 380 + powerNorm * 160;
            this.discs.push({ x: handX + dirX * 8, y: handY + dirY * 8, vx: dirX * speed, vy: dirY * speed, radius: 10 + powerNorm * 5, powerMult, stage, age: 0 });
            audioCues.push({ kind: 'shockwave', intensity: 0.6, x: handX, y: handY, stage });
            player.addMastery(2.5);
          }
          break;
        }

        // 31. Spirit Bomb (Genki Dama)
        case 'spirit_bomb': {
          if (leftDown) {
            this.isChargingSpiritBomb = true;
            aimingPower = true;
            castingDualHand = true;
            this.spiritBombCharge = clamp(this.spiritBombCharge + safeDt * 0.32, 0, 1);
            this.spiritOrbTick += safeDt;

            const bombX = s.x;
            const bombY = s.y - 28 - this.spiritBombCharge * 34;
            const bombR = 6 + this.spiritBombCharge * (34 + stage * 5);

            commands.push({ type: 'gravity_well', x: bombX, y: bombY, radius: bombR * 3.2, strength: 0.9 * powerMult, release: false });
            vfx.push({ kind: 'energy_charge', x: bombX, y: bombY, radius: bombR, charge: this.spiritBombCharge, color: '#6de8ff', stage });

            for (let k = 0; k < 6; k++) {
              const seedA = this.spiritOrbTick * 2.6 + k * 1.047;
              const phase = (this.spiritOrbTick * 0.9 + k * 0.17) % 1;
              const srcX = s.x + Math.cos(seedA * 1.7) * (130 - phase * 125);
              const srcY = s.y + 38 - phase * (38 + (bombY - s.y) * -1);
              const toX = bombX - srcX;
              const toY = bombY - srcY;
              const dist = Math.hypot(toX, toY) || 1;
              vfx.push({ kind: 'ki_blast', x: srcX, y: srcY, vx: (toX / dist) * 140, vy: (toY / dist) * 140, radius: 2.2 + (1 - phase) * 1.8, color: k % 2 === 0 ? '#8ef5ff' : '#d8fbff' });
            }

            if (this.spiritBombCharge > 0.35) {
              const ang = this.loopCueTimer * 32;
              vfx.push({ kind: 'lightning_bolt', x0: bombX + Math.cos(ang) * (bombR + 18), y0: bombY + Math.sin(ang) * (bombR + 18), x1: bombX, y1: bombY, alpha: 0.8 * this.spiritBombCharge, color: '#b8f7ff', stage });
            }

            shake = Math.max(shake, 0.05 + this.spiritBombCharge * 0.25);
            if (this.loopCueTimer >= 0.16) {
              this.loopCueTimer = 0;
              audioCues.push({ kind: 'solar_charge', intensity: 0.3 + this.spiritBombCharge * 0.7, x: bombX, y: bombY, stage });
            }
          } else if (this.isChargingSpiritBomb) {
            this.isChargingSpiritBomb = false;
            const charge = Math.max(0.2, this.spiritBombCharge);
            this.spiritBombCharge = 0;
            const startX = s.x;
            const startY = s.y - 28 - charge * 34;
            const dx = input.mouseWorldX - startX;
            const dy = input.mouseWorldY - startY;
            const d = Math.hypot(dx, dy);
            const ux = d > 1e-4 ? dx / d : s.facing || 1;
            const uy = d > 1e-4 ? dy / d : 0;
            const spd = 220 + powerNorm * 110;
            this.spiritBombs.push({ x: startX, y: startY, vx: ux * spd, vy: uy * spd, radius: 8 + charge * (34 + stage * 5), powerMult: powerMult * (0.9 + charge * 1.9), stage, age: 0 });
            vfx.push({ kind: 'shockwave_ring', x: startX, y: startY, radius: 6, maxRadius: 34 + charge * 24, alpha: 0.9, color: '#8ef5ff', heat: false });
            audioCues.push({ kind: 'solar_flare', intensity: 1.0, x: startX, y: startY, stage });
            player.addMastery(4.0 + charge * 6.0);
          }
          break;
        }

        // 32. Instant Transmission
        case 'instant_transmission': {
          if (leftPressed && this.instantTransCooldown <= 0) {
            this.instantTransCooldown = 0.22;
            const oldX = s.x;
            const oldY = s.y;
            const tx = input.mouseWorldX;
            let ty = input.mouseWorldY;
            if (world.isSolid(tx, ty)) {
              for (let step = 0; step < 24; step++) {
                if (!world.isSolid(tx, ty - step)) {
                  ty -= step;
                  break;
                }
              }
            }
            s.x = tx;
            s.y = ty;
            s.vx = 0;
            s.vy = 0;
            vfx.push({ kind: 'blink_flash', x0: oldX, y0: oldY, x1: tx, y1: ty, alpha: 0.95, color: '#8ef0ff' });
            vfx.push({ kind: 'shockwave_ring', x: tx, y: ty, radius: 4, maxRadius: 26, alpha: 0.9, color: '#8ef0ff', heat: false });
            audioCues.push({ kind: 'blink_dash', intensity: 0.95, x: tx, y: ty, stage });
            player.addMastery(2.5);
          }
          break;
        }

        // 33. Hakai (Beerus Destruction)
        case 'hakai': {
          if (leftDown) {
            aimingPower = true;
            const r = 10 + powerNorm * 12;
            commands.push({ type: 'void_rift', x: input.mouseWorldX, y: input.mouseWorldY, radius: r, power: powerMult * 1.65, stage });
            commands.push({ type: 'brush', x: input.mouseWorldX, y: input.mouseWorldY, radius: Math.round(r * 0.5), mat: Mat.SPACE_DUST, shape: 'circle', density: 0.25 });
            vfx.push({ kind: 'energy_charge', x: input.mouseWorldX, y: input.mouseWorldY, radius: r, charge: 1.0, color: '#9b30ff', stage });
            vfx.push({ kind: 'lightning_bolt', x0: handX, y0: handY, x1: input.mouseWorldX, y1: input.mouseWorldY, alpha: 0.6, color: '#c76bff', stage });
            shake = Math.max(shake, 0.14);
            player.addMastery(safeDt * 2.1);
            if (this.loopCueTimer >= 0.14) {
              this.loopCueTimer = 0;
              audioCues.push({ kind: 'void_rift', intensity: 0.8, x: input.mouseWorldX, y: input.mouseWorldY, stage });
            }
          }
          break;
        }

        // 34. Ultra Instinct
        case 'ultra_instinct': {
          if (leftDown) {
            aimingPower = true;
            const spd = 340 + powerNorm * 320;
            const prevX = s.x;
            const prevY = s.y;
            s.x += dirX * spd * safeDt;
            s.y += dirY * spd * safeDt;
            s.vx = dirX * spd * 0.45;
            s.vy = dirY * spd * 0.45;
            commands.push({ type: 'aura', x: s.x, y: s.y, radius: 18 + powerNorm * 14, power: powerMult * 1.25, stage });
            vfx.push({ kind: 'blink_flash', x0: prevX, y0: prevY, x1: s.x, y1: s.y, alpha: 0.9, color: '#d8f3ff' });
            vfx.push({ kind: 'aura_bubble', x: s.x, y: s.y, radius: 16 + powerNorm * 10, power: 1.0, stage, color: '#d8f3ff' });
            player.addMastery(safeDt * 2.0);
            if (this.loopCueTimer >= 0.15) {
              this.loopCueTimer = 0;
              audioCues.push({ kind: 'blink_dash', intensity: 0.55, x: s.x, y: s.y, stage });
            }
          }
          break;
        }

        // 35. Dragon Fist
        case 'dragon_fist': {
          if (leftDown) {
            aimingPower = true;
            const spd = 320 + powerNorm * 280;
            s.x += dirX * spd * safeDt;
            s.y += dirY * spd * safeDt;
            s.vx = dirX * spd * 0.5;
            s.vy = dirY * spd * 0.5;
            commands.push({ type: 'void_rift', x: s.x + dirX * 10, y: s.y + dirY * 10, radius: 11 + powerNorm * 8, power: powerMult * 1.4, stage });
            commands.push({ type: 'shockwave', x: s.x + dirX * 10, y: s.y + dirY * 10, radius: 18, power: powerMult, heat: true, stage });
            vfx.push({ kind: 'energy_charge', x: s.x + dirX * 8, y: s.y + dirY * 8, radius: 14 + powerNorm * 8, charge: 1.0, color: '#ffb82e', stage });
            shake = Math.max(shake, 0.25);
            player.addMastery(safeDt * 2.2);
            if (this.loopCueTimer >= 0.14) {
              this.loopCueTimer = 0;
              audioCues.push({ kind: 'solar_flare', intensity: 0.75, x: s.x, y: s.y, stage });
            }
          }
          break;
        }

        // 36. Ki Blast Barrage
        case 'ki_blast_barrage': {
          if ((leftPressed || leftDown) && this.barrageCooldown <= 0) {
            this.barrageCooldown = 0.065;
            aimingPower = true;
            castingDualHand = true;
            this.barrageIndex++;
            const sideOff = (this.barrageIndex & 1) === 0 ? 4 : -4;
            const spread = (((this.barrageIndex * 37) % 11) - 5) * 0.025;
            const ca = Math.atan2(dirY, dirX) + spread;
            const spd = 500 + powerNorm * 140;
            const bx = handX + -dirY * sideOff + Math.cos(ca) * 6;
            const by = handY + dirX * sideOff + Math.sin(ca) * 6;
            this.kiBlasts.push({ x: bx, y: by, vx: Math.cos(ca) * spd, vy: Math.sin(ca) * spd, radius: 4.5 + powerNorm * 2.5, powerMult: powerMult * 0.75, stage, age: 0 });
            vfx.push({ kind: 'shockwave_ring', x: bx, y: by, radius: 1, maxRadius: 9, alpha: 0.8, color: '#ffe34d', heat: false });
            shake = Math.max(shake, 0.06);
            player.addMastery(0.8);
            audioCues.push({ kind: 'shockwave', intensity: 0.3, x: bx, y: by, stage });
          }
          break;
        }

        // 37. Taiyoken Flash
        case 'solar_flare_blind': {
          if (leftPressed && this.solarBlindCooldown <= 0) {
            this.solarBlindCooldown = 0.5;
            const rad = 42 + powerNorm * 45;
            commands.push({ type: 'wind_cone', x: s.x, y: s.y, dirX: 1, dirY: 0, range: rad, spread: Math.PI, power: powerMult * 1.4 });
            commands.push({ type: 'thermal_brush', x: s.x, y: s.y, radius: Math.round(rad * 0.6), deltaTemp: 45 });
            vfx.push({ kind: 'shockwave_ring', x: s.x, y: s.y, radius: 6, maxRadius: rad * 1.6, alpha: 1.0, color: '#fffbe0', heat: true });
            vfx.push({ kind: 'shockwave_ring', x: s.x, y: s.y, radius: 2, maxRadius: rad, alpha: 0.95, color: '#ffd93b', heat: false });
            shake = Math.max(shake, 0.3);
            player.addMastery(2.5);
            audioCues.push({ kind: 'shockwave', intensity: 0.85, x: s.x, y: s.y, stage });
          }
          break;
        }

        // 38. Mafuba Containment
        case 'evil_containment': {
          if (leftDown) {
            aimingPower = true;
            const rad = 28 + powerNorm * 28;
            commands.push({ type: 'gravity_well', x: input.mouseWorldX, y: input.mouseWorldY, radius: rad, strength: 2.2 * powerMult, release: false });
            commands.push({ type: 'wind_brush', x: input.mouseWorldX, y: input.mouseWorldY, radius: rad, vx: -Math.sin(this.loopCueTimer * 24) * 20, vy: Math.cos(this.loopCueTimer * 24) * 20 });
            vfx.push({ kind: 'gravity_well', x: input.mouseWorldX, y: input.mouseWorldY, radius: rad, strength: 2.2 * powerMult, age: 0.25, stage });
            vfx.push({ kind: 'aura_bubble', x: input.mouseWorldX, y: input.mouseWorldY, radius: rad * 0.65, power: 0.9, stage, color: '#42f59b' });
            player.addMastery(safeDt * 1.6);
            if (this.loopCueTimer >= 0.16) {
              this.loopCueTimer = 0;
              audioCues.push({ kind: 'gravity_well', intensity: 0.6, x: input.mouseWorldX, y: input.mouseWorldY, stage });
            }
          }
          break;
        }

        // 39. Stardust Breaker
        case 'stardust_breaker': {
          if ((leftPressed || leftDown) && this.stardustCooldown <= 0) {
            this.stardustCooldown = 0.45;
            aimingPower = true;
            const tx = input.mouseWorldX;
            const ty = input.mouseWorldY;
            commands.push({ type: 'void_rift', x: tx, y: ty, radius: 14 + powerNorm * 10, power: powerMult * 1.4, stage });
            commands.push({ type: 'shockwave', x: tx, y: ty, radius: 26 + powerNorm * 18, power: powerMult * 1.5, heat: false, stage });
            commands.push({ type: 'brush', x: tx, y: ty, radius: 8, mat: Mat.SPACE_DUST, shape: 'circle', density: 0.7 });
            vfx.push({ kind: 'shockwave_ring', x: tx, y: ty, radius: 4, maxRadius: 46, alpha: 0.95, color: '#ff7af5', heat: false });
            vfx.push({ kind: 'shockwave_ring', x: tx, y: ty, radius: 2, maxRadius: 32, alpha: 0.95, color: '#63f5ff', heat: false });
            vfx.push({ kind: 'shockwave_ring', x: tx, y: ty, radius: 2, maxRadius: 20, alpha: 0.95, color: '#ffe34d', heat: false });
            shake = Math.max(shake, 0.55);
            player.addMastery(4.0);
            audioCues.push({ kind: 'shockwave', intensity: 0.95, x: tx, y: ty, stage });
          }
          break;
        }

        // 40. Frieza Supernova (Death Ball: grows with charge, power level & transformation!)
        case 'frieza_supernova': {
          const transMult = (1 + powerNorm * 1.45) * (1 + stage * 0.42);
          if (leftDown) {
            this.isChargingFrieza = true;
            aimingPower = true;
            this.friezaCharge = clamp(this.friezaCharge + safeDt * (0.36 + stage * 0.05), 0, 1);

            const orbX = handX + (s.facing || 1) * 4;
            const orbY = s.y - 24 - this.friezaCharge * (16 + stage * 5);
            const orbR = (7 + this.friezaCharge * 26) * (0.75 + transMult * 0.42);

            commands.push({ type: 'gravity_well', x: orbX, y: orbY, radius: orbR * 2.4, strength: 1.1 * transMult, release: false });
            commands.push({ type: 'thermal_brush', x: orbX, y: orbY, radius: Math.round(orbR * 1.2), deltaTemp: 45 });
            vfx.push({ kind: 'frieza_orb', x: orbX, y: orbY, radius: orbR, charge: this.friezaCharge });

            if (this.friezaCharge > 0.2) {
              const a = this.loopCueTimer * 44;
              vfx.push({ kind: 'lightning_bolt', x0: orbX + Math.cos(a) * (orbR + 14), y0: orbY + Math.sin(a) * (orbR + 14), x1: orbX, y1: orbY, alpha: 0.85, color: '#ff3824', stage });
            }

            shake = Math.max(shake, 0.08 + this.friezaCharge * 0.32);
            if (this.loopCueTimer >= 0.14) {
              this.loopCueTimer = 0;
              audioCues.push({ kind: 'solar_charge', intensity: 0.35 + this.friezaCharge * 0.65, x: orbX, y: orbY, stage });
            }
          } else if (this.isChargingFrieza) {
            this.isChargingFrieza = false;
            const charge = Math.max(0.2, this.friezaCharge);
            this.friezaCharge = 0;

            const startX = handX + (s.facing || 1) * 4;
            const startY = s.y - 24 - charge * (16 + stage * 5);
            const dx = input.mouseWorldX - startX;
            const dy = input.mouseWorldY - startY;
            const d = Math.hypot(dx, dy);
            const ux = d > 1e-4 ? dx / d : s.facing || 1;
            const uy = d > 1e-4 ? dy / d : 0;
            const spd = 210 + powerNorm * 95 + stage * 18;
            const orbR = (8 + charge * 26) * (0.75 + transMult * 0.42);

            this.friezaOrbs.push({ x: startX, y: startY, vx: ux * spd, vy: uy * spd, radius: orbR, powerScale: powerMult * (0.75 + charge * 1.6) * transMult, stage, age: 0 });
            vfx.push({ kind: 'shockwave_ring', x: startX, y: startY, radius: 5, maxRadius: orbR * 2.2, alpha: 0.95, color: '#ff521c', heat: true });
            audioCues.push({ kind: 'solar_flare', intensity: 1.0, x: startX, y: startY, stage });
            player.addMastery(4.5 + charge * 7.5);
          }
          break;
        }

        // 44. Implosion Singularity — composes gravity_well pull + release blast
        case 'implosion': {
          if (leftDown) {
            aimingPower = true;
            this.isHoldingImplosion = true;
            this.implosionX = input.mouseWorldX;
            this.implosionY = input.mouseWorldY;
            this.implosionAge += safeDt;
            const radius = 22 + powerNorm * 44 + stage * 12;
            commands.push({ type: 'gravity_well', x: this.implosionX, y: this.implosionY, radius, strength: powerMult * 1.25, release: false });
            vfx.push({ kind: 'gravity_well', x: this.implosionX, y: this.implosionY, radius, strength: powerNorm, age: this.implosionAge, stage });
            shake = Math.max(shake, 0.05 + powerNorm * 0.12);
            player.addMastery(safeDt * 2.2);
            if (this.loopCueTimer >= 0.18) {
              this.loopCueTimer = 0;
              audioCues.push({ kind: 'gravity_well', intensity: 0.5 + powerNorm * 0.45, x: this.implosionX, y: this.implosionY, stage });
            }
          } else if (this.isHoldingImplosion) {
            this.isHoldingImplosion = false;
            const radius = 26 + powerNorm * 56 + stage * 14;
            commands.push({ type: 'gravity_well', x: this.implosionX, y: this.implosionY, radius, strength: powerMult * 1.8, release: true });
            commands.push({ type: 'shockwave', x: this.implosionX, y: this.implosionY, radius: radius * 0.7, power: powerMult * 1.3, heat: false, stage });
            vfx.push({ kind: 'shockwave_ring', x: this.implosionX, y: this.implosionY, radius: 4, maxRadius: radius * 1.3, alpha: 0.95, color: '#b96bff', heat: false });
            this.rings.push({ x: this.implosionX, y: this.implosionY, maxRadius: radius * 1.2, heat: false, color: '#c76bff', age: 0, maxAge: 0.55 });
            shake = Math.max(shake, 0.3 + powerNorm * 0.35);
            player.addMastery(2.5 + powerNorm * 2);
            audioCues.push({ kind: 'shockwave', intensity: 0.8, x: this.implosionX, y: this.implosionY, stage });
            this.implosionAge = 0;
          }
          break;
        }

        // 45. Arc Chain — lightning that hops between nearby conductors
        case 'arc_chain': {
          if (leftDown) {
            aimingPower = true;
            const tx = input.mouseWorldX;
            const ty = input.mouseWorldY;
            commands.push({ type: 'lightning_bolt', x0: handX, y0: handY, x1: tx, y1: ty, power: powerMult, stage });
            vfx.push({ kind: 'lightning_bolt', x0: handX, y0: handY, x1: tx, y1: ty, alpha: 0.95, color: '#7df9ff', stage });

            let fromX = tx;
            let fromY = ty;
            const maxHops = 2 + Math.min(2, Math.floor(stage / 4));
            const reach = 18 + powerNorm * 16;
            for (let h = 0; h < maxHops; h++) {
              let bestX = 0;
              let bestY = 0;
              let bestD = reach * reach;
              for (let a = 0; a < 12; a++) {
                const ang = (a / 12) * Math.PI * 2 + h * 0.7;
                for (let dist = 5; dist <= reach; dist += 4) {
                  const nx = Math.round(fromX + Math.cos(ang) * dist);
                  const ny = Math.round(fromY + Math.sin(ang) * dist);
                  const m = world.getMat(nx, ny);
                  const conductive =
                    m === Mat.WATER || m === Mat.BRINE || m === Mat.IRON ||
                    m === Mat.COPPER || m === Mat.GOLD || m === Mat.SPARK || m === Mat.MAGMA;
                  if (!conductive) continue;
                  const d2 = dist * dist;
                  if (d2 < bestD) {
                    bestD = d2;
                    bestX = nx;
                    bestY = ny;
                  }
                  break;
                }
              }
              if (bestD >= reach * reach) break;
              commands.push({ type: 'lightning_bolt', x0: fromX, y0: fromY, x1: bestX, y1: bestY, power: powerMult * 0.75, stage });
              commands.push({ type: 'thermal_brush', x: bestX, y: bestY, radius: 6, deltaTemp: 140 });
              vfx.push({ kind: 'lightning_bolt', x0: fromX, y0: fromY, x1: bestX, y1: bestY, alpha: 0.8, color: '#b3ffff', stage });
              fromX = bestX;
              fromY = bestY;
            }

            commands.push({ type: 'thermal_brush', x: tx, y: ty, radius: 8, deltaTemp: 200 });
            shake = Math.max(shake, 0.1);
            player.addMastery(safeDt * 1.8);
            if (this.loopCueTimer >= 0.13) {
              this.loopCueTimer = 0;
              audioCues.push({ kind: 'lightning_strike', intensity: 0.6, x: tx, y: ty, stage });
            }
          }
          break;
        }

        // 46. Thermal Inversion Pulse — mirrors the local heat gradient
        case 'thermal_inversion': {
          if (leftDown) {
            aimingPower = true;
            const tx = input.mouseWorldX;
            const ty = input.mouseWorldY;
            const radius = 16 + powerNorm * 26 + stage * 7;
            // Fire immediately on press, then on a fixed cadence while held.
            this.thermalPulseCooldown = Math.max(0, this.thermalPulseCooldown - safeDt);
            if (this.thermalPulseCooldown <= 0) {
              this.thermalPulseCooldown = 0.22;
              commands.push({ type: 'thermal_inversion', x: tx, y: ty, radius, power: powerNorm, stage });
              vfx.push({ kind: 'aura_bubble', x: tx, y: ty, radius, power: powerNorm, stage, color: '#9be7ff' });
              vfx.push({ kind: 'shockwave_ring', x: tx, y: ty, radius: radius * 0.4, maxRadius: radius, alpha: 0.8, color: '#d8f3ff', heat: false });
              audioCues.push({ kind: 'cryo_breath', intensity: 0.5 + powerNorm * 0.3, x: tx, y: ty, stage });
            }
            player.addMastery(safeDt * 1.4);
          }
          break;
        }
      }
    }

    // Active spinning Destructo Discs (Kienzan)
    for (let i = this.discs.length - 1; i >= 0; i--) {
      const d = this.discs[i];
      d.x += d.vx * safeDt;
      d.y += d.vy * safeDt;
      d.age += safeDt;
      commands.push({ type: 'void_rift', x: d.x, y: d.y, radius: d.radius * 0.75, power: d.powerMult * 1.15, stage: d.stage });
      commands.push({ type: 'brush', x: d.x, y: d.y, radius: 2, mat: Mat.SPARK, shape: 'circle', density: 0.35 });
      vfx.push({ kind: 'disc', x: d.x, y: d.y, radius: d.radius, age: d.age });
      if (d.age > 1.8) this.discs.splice(i, 1);
    }

    // Active hurled Spirit Bombs (Genki Dama): steers toward cursor ahead & detonates only on impact
    for (let i = this.spiritBombs.length - 1; i >= 0; i--) {
      const sb = this.spiritBombs[i];
      const status = this.advanceImpactOrb(sb, input.mouseWorldX, input.mouseWorldY, s.x, s.y, world, safeDt, 3.6);
      vfx.push({ kind: 'energy_charge', x: sb.x, y: sb.y, radius: sb.radius, charge: 1.0, color: '#6de8ff', stage: sb.stage });
      if (status === 'impact') {
        commands.push({ type: 'void_rift', x: sb.x, y: sb.y, radius: sb.radius * 1.6, power: sb.powerMult * 1.75, stage: sb.stage });
        commands.push({ type: 'shockwave', x: sb.x, y: sb.y, radius: sb.radius * 3.6, power: sb.powerMult * 2.1, heat: false, stage: sb.stage });
        commands.push({ type: 'brush', x: sb.x, y: sb.y, radius: Math.round(sb.radius * 0.75), mat: Mat.SPACE_DUST, shape: 'circle', density: 0.65 });
        vfx.push({ kind: 'shockwave_ring', x: sb.x, y: sb.y, radius: 6, maxRadius: sb.radius * 6.0, alpha: 1.0, color: '#6de8ff', heat: false });
        vfx.push({ kind: 'shockwave_ring', x: sb.x, y: sb.y, radius: 3, maxRadius: sb.radius * 3.8, alpha: 0.95, color: '#ffffff', heat: false });
        shake = Math.max(shake, 1.0);
        audioCues.push({ kind: 'shockwave', intensity: 1.0, x: sb.x, y: sb.y, stage: sb.stage });
        this.spiritBombs.splice(i, 1);
      } else if (status === 'expired') {
        this.spiritBombs.splice(i, 1);
      }
    }

    // Active DBZ Ki Blast Barrage bolts
    for (let i = this.kiBlasts.length - 1; i >= 0; i--) {
      const kb = this.kiBlasts[i];
      kb.x += kb.vx * safeDt;
      kb.y += kb.vy * safeDt;
      kb.age += safeDt;
      vfx.push({ kind: 'ki_blast', x: kb.x, y: kb.y, vx: kb.vx, vy: kb.vy, radius: kb.radius, color: '#ffe34d' });
      if (world.isSolid(kb.x, kb.y) || kb.age > 1.4) {
        if (world.isSolid(kb.x, kb.y)) {
          commands.push({ type: 'void_rift', x: kb.x, y: kb.y, radius: kb.radius * 1.4, power: kb.powerMult, stage: kb.stage });
          commands.push({ type: 'shockwave', x: kb.x, y: kb.y, radius: kb.radius * 3.0, power: kb.powerMult * 1.1, heat: true, stage: kb.stage });
          commands.push({ type: 'brush', x: kb.x, y: kb.y, radius: 2, mat: Mat.FIRE, shape: 'circle', density: 0.7 });
          vfx.push({ kind: 'shockwave_ring', x: kb.x, y: kb.y, radius: 2, maxRadius: kb.radius * 4.2, alpha: 0.92, color: '#ffae33', heat: true });
          shake = Math.max(shake, 0.22);
          audioCues.push({ kind: 'shockwave', intensity: 0.5, x: kb.x, y: kb.y, stage: kb.stage });
        }
        this.kiBlasts.splice(i, 1);
      }
    }

    // Active Frieza Supernova Death Balls: steers toward cursor ahead & detonates only on impact
    for (let i = this.friezaOrbs.length - 1; i >= 0; i--) {
      const fb = this.friezaOrbs[i];
      const status = this.advanceImpactOrb(fb, input.mouseWorldX, input.mouseWorldY, s.x, s.y, world, safeDt, 3.4);
      commands.push({ type: 'brush', x: fb.x, y: fb.y, radius: Math.max(2, Math.round(fb.radius * 0.35)), mat: Mat.FIRE, shape: 'circle', density: 0.55 });
      commands.push({ type: 'thermal_brush', x: fb.x, y: fb.y, radius: Math.round(fb.radius * 1.1), deltaTemp: 180 });
      vfx.push({ kind: 'frieza_orb', x: fb.x, y: fb.y, radius: fb.radius, charge: 1.0 });

      if (status === 'impact') {
        const craterR = Math.min(72, fb.radius * 1.75);
        commands.push({ type: 'void_rift', x: fb.x, y: fb.y, radius: craterR, power: fb.powerScale * 1.6, stage: fb.stage });
        commands.push({ type: 'shockwave', x: fb.x, y: fb.y, radius: craterR * 2.8, power: fb.powerScale * 2.2, heat: true, stage: fb.stage });
        commands.push({ type: 'brush', x: fb.x, y: fb.y + 3, radius: Math.round(craterR * 0.65), mat: Mat.MAGMA, shape: 'circle', density: 0.78 });
        commands.push({ type: 'brush', x: fb.x, y: fb.y - 3, radius: Math.round(craterR * 0.9), mat: Mat.FIRE, shape: 'circle', density: 0.85 });
        commands.push({ type: 'brush', x: fb.x, y: fb.y - 8, radius: Math.round(craterR * 1.15), mat: Mat.SMOKE, shape: 'circle', density: 0.7 });
        commands.push({ type: 'thermal_brush', x: fb.x, y: fb.y, radius: Math.round(craterR * 2.2), deltaTemp: 1100 });
        vfx.push({ kind: 'shockwave_ring', x: fb.x, y: fb.y, radius: 8, maxRadius: craterR * 4.5, alpha: 1.0, color: '#ff4518', heat: true });
        vfx.push({ kind: 'shockwave_ring', x: fb.x, y: fb.y, radius: 4, maxRadius: craterR * 3.0, alpha: 1.0, color: '#ffb82e', heat: true });
        vfx.push({ kind: 'shockwave_ring', x: fb.x, y: fb.y, radius: 2, maxRadius: craterR * 1.8, alpha: 1.0, color: '#ffffff', heat: false });
        shake = Math.max(shake, 1.0);
        audioCues.push({ kind: 'solar_flare', intensity: 1.0, x: fb.x, y: fb.y, stage: fb.stage });
        audioCues.push({ kind: 'shockwave', intensity: 1.0, x: fb.x, y: fb.y, stage: fb.stage });
        this.friezaOrbs.splice(i, 1);
      } else if (status === 'expired') {
        this.friezaOrbs.splice(i, 1);
      }
    }

    // Active streaking Meteors (detonate only on solid impact)
    for (let i = this.meteors.length - 1; i >= 0; i--) {
      const m = this.meteors[i];
      const status = this.advanceImpactOrb(m, input.mouseWorldX, input.mouseWorldY, s.x, s.y, world, safeDt, 0);
      commands.push({ type: 'brush', x: m.x, y: m.y, radius: Math.max(2, Math.round(m.radius * 0.45)), mat: Mat.FIRE, shape: 'circle', density: 0.65 });
      commands.push({ type: 'brush', x: m.x - m.vx * 0.03, y: m.y - m.vy * 0.03, radius: Math.max(3, Math.round(m.radius * 0.65)), mat: Mat.SMOKE, shape: 'circle', density: 0.5 });
      vfx.push({ kind: 'meteor', x: m.x, y: m.y, vx: m.vx, vy: m.vy, radius: m.radius, age: m.age });
      if (status === 'impact') {
        commands.push({ type: 'void_rift', x: m.x, y: m.y, radius: m.radius * 1.45, power: m.powerMult * 1.5, stage: m.stage });
        commands.push({ type: 'shockwave', x: m.x, y: m.y, radius: m.radius * 3.8, power: m.powerMult * 1.85, heat: true, stage: m.stage });
        commands.push({ type: 'brush', x: m.x, y: m.y + 2, radius: Math.round(m.radius * 0.9), mat: Mat.MAGMA, shape: 'circle', density: 0.72 });
        commands.push({ type: 'brush', x: m.x, y: m.y - 2, radius: Math.round(m.radius * 1.3), mat: Mat.FIRE, shape: 'circle', density: 0.8 });
        commands.push({ type: 'brush', x: m.x, y: m.y - 5, radius: Math.round(m.radius * 1.6), mat: Mat.SMOKE, shape: 'circle', density: 0.7 });
        commands.push({ type: 'thermal_brush', x: m.x, y: m.y, radius: Math.round(m.radius * 3), deltaTemp: 680 });
        vfx.push({ kind: 'shockwave_ring', x: m.x, y: m.y, radius: 4, maxRadius: m.radius * 6.5, alpha: 0.95, color: '#ff8a1f', heat: true });
        shake = Math.max(shake, 0.85);
        audioCues.push({ kind: 'solar_flare', intensity: 1.0, x: m.x, y: m.y, stage: m.stage });
        audioCues.push({ kind: 'shockwave', intensity: 0.95, x: m.x, y: m.y, stage: m.stage });
        player.addMastery(4.5);
        this.meteors.splice(i, 1);
      } else if (status === 'expired') {
        this.meteors.splice(i, 1);
      }
    }

    // Persistent active Portals (Electric Light Blue LMB <-> Red RMB)
    if (this.portalA && this.portalB && this.portalCooldown <= 0) {
      const dA = Math.hypot(s.x - this.portalA.x, s.y - this.portalA.y);
      const dB = Math.hypot(s.x - this.portalB.x, s.y - this.portalB.y);
      if (dA < 11) {
        s.x = this.portalB.x;
        s.y = this.portalB.y;
        this.portalCooldown = 0.7;
        vfx.push({ kind: 'blink_flash', x0: this.portalA.x, y0: this.portalA.y, x1: this.portalB.x, y1: this.portalB.y, alpha: 0.95, color: '#38e8ff' });
        audioCues.push({ kind: 'blink_dash', intensity: 0.9, x: s.x, y: s.y, stage });
        player.addMastery(2.5);
      } else if (dB < 11) {
        s.x = this.portalA.x;
        s.y = this.portalA.y;
        this.portalCooldown = 0.7;
        vfx.push({ kind: 'blink_flash', x0: this.portalB.x, y0: this.portalB.y, x1: this.portalA.x, y1: this.portalA.y, alpha: 0.95, color: '#ff2938' });
        audioCues.push({ kind: 'blink_dash', intensity: 0.9, x: s.x, y: s.y, stage });
        player.addMastery(2.5);
      }
    }
    if (this.portalA) vfx.push({ kind: 'portal', x: this.portalA.x, y: this.portalA.y, radius: 11, color: '#38e8ff', coreColor: '#d6fbff' });
    if (this.portalB) vfx.push({ kind: 'portal', x: this.portalB.x, y: this.portalB.y, radius: 11, color: '#ff2938', coreColor: '#ffd6da' });

    // Persistent visual effects: Protective Aura bubble & passive Mach cone
    if (s.auraActive) {
      vfx.push({
        kind: 'aura_bubble',
        x: s.x,
        y: s.y,
        radius: 15 + powerNorm * 16 + stage * 5,
        power: powerNorm,
        stage,
        color: stageMeta.auraColor,
      });
    }

    if (s.machConeActive && this.activePower !== 'flight') {
      vfx.push({
        kind: 'mach_cone',
        x: s.x,
        y: s.y,
        vx: s.vx,
        vy: s.vy,
        intensity: clamp((s.speed - 200) / 360, 0.2, 1.0),
        color: stage >= 1 ? stageMeta.auraColor : '#ffffff',
      });
    }

    // Advance transient beams, rings, and blink flashes
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i];
      b.age += safeDt;
      if (b.age >= b.maxAge) {
        this.beams.splice(i, 1);
      } else {
        vfx.push({
          kind: 'energy_beam',
          x0: b.x0,
          y0: b.y0,
          x1: b.x1,
          y1: b.y1,
          width: b.width * (1 - (b.age / b.maxAge) * 0.35),
          power: b.power,
          stage: b.stage,
          alpha: 1 - b.age / b.maxAge,
          color: b.color,
        });
      }
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.age += safeDt;
      if (r.age >= r.maxAge) {
        this.rings.splice(i, 1);
      } else {
        const t = r.age / r.maxAge;
        vfx.push({
          kind: 'shockwave_ring',
          x: r.x,
          y: r.y,
          radius: r.maxRadius * (0.15 + 0.85 * Math.sqrt(t)),
          maxRadius: r.maxRadius,
          alpha: 1 - t,
          heat: r.heat,
          color: r.color,
        });
      }
    }

    for (let i = this.blinks.length - 1; i >= 0; i--) {
      const bl = this.blinks[i];
      bl.age += safeDt;
      if (bl.age >= bl.maxAge) {
        this.blinks.splice(i, 1);
      } else {
        vfx.push({
          kind: 'blink_flash',
          x0: bl.x0,
          y0: bl.y0,
          x1: bl.x1,
          y1: bl.y1,
          alpha: 1 - bl.age / bl.maxAge,
          color: bl.color,
        });
      }
    }

    for (let i = this.lightningBolts.length - 1; i >= 0; i--) {
      const bolt = this.lightningBolts[i];
      bolt.age += safeDt;
      if (bolt.age >= bolt.maxAge) {
        this.lightningBolts.splice(i, 1);
      } else {
        vfx.push({
          kind: 'lightning_bolt',
          x0: bolt.x0,
          y0: bolt.y0,
          x1: bolt.x1,
          y1: bolt.y1,
          alpha: 1 - bolt.age / bolt.maxAge,
          color: bolt.color,
          stage: bolt.stage,
        });
      }
    }

    for (let i = this.earthPillars.length - 1; i >= 0; i--) {
      const ep = this.earthPillars[i];
      ep.age += safeDt;
      if (ep.age >= ep.maxAge) {
        this.earthPillars.splice(i, 1);
      } else {
        vfx.push({
          kind: 'earth_pillar',
          x: ep.x,
          y: ep.y,
          width: ep.width,
          height: ep.height,
          alpha: 1 - ep.age / ep.maxAge,
        });
      }
    }

    for (let i = this.solarOrbs.length - 1; i >= 0; i--) {
      const orb = this.solarOrbs[i];
      orb.age += safeDt;
      orb.x += orb.vx * safeDt;
      orb.y += orb.vy * safeDt;
      if (world.isSolid(orb.x, orb.y) || orb.age >= orb.maxAge) {
        this.solarOrbs.splice(i, 1);
      } else {
        vfx.push({
          kind: 'solar_orb',
          x: orb.x,
          y: orb.y,
          radius: orb.radius,
          alpha: Math.max(0.25, 1 - (orb.age / orb.maxAge) * 0.65),
        });
      }
    }

    return {
      commands,
      vfx,
      audioCues,
      shake,
      timeScale: this.wheel.timeScale,
      aimingPower,
      castingDualHand,
    };
  }
}

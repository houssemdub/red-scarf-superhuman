import {
  EVOLUTION_STAGES,
  POWER_LIST,
  type EvolutionStage,
  type PowerId,
  type WorkerCommand,
  type WorldGridView,
} from '../types.ts';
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
  private isHoldingTK = false;
  private tkLocalCompress = 0;
  private lastCursorWorldX = 0;
  private lastCursorWorldY = 0;
  private cursorVelX = 0;
  private cursorVelY = 0;

  private isHoldingGravity = false;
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
  private loopCueTimer = 0;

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

        // 2. Charged Energy Beam Wave
        case 'energy_beam': {
          if (leftDown) {
            this.isChargingBeam = true;
            aimingPower = true;
            castingDualHand = true;
            this.beamCharge = clamp(this.beamCharge + safeDt * (0.75 + stage * 0.18), 0, 1);

            const orbX = handX + dirX * (4 + this.beamCharge * 3);
            const orbY = handY + dirY * (4 + this.beamCharge * 3);
            const beamColor = stage >= 2 ? stageMeta.auraColor : '#3bc8ff';

            vfx.push({
              kind: 'energy_charge',
              x: orbX,
              y: orbY,
              radius: 3.5 + this.beamCharge * (7 + stage * 2.5),
              charge: this.beamCharge,
              color: beamColor,
              stage,
            });

            shake = Math.max(shake, 0.05 + this.beamCharge * 0.22);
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
          } else if (this.isChargingBeam) {
            this.isChargingBeam = false;
            const charge = Math.max(0.25, this.beamCharge);
            this.beamCharge = 0;

            const range = (160 + powerNorm * 240 + stage * 65) * (0.55 + charge * 0.65);
            const width = (4 + charge * 11 + stage * 3.5) * (0.5 + powerNorm * 0.75);
            const endX = handX + dirX * range;
            const endY = handY + dirY * range;
            const beamColor = stage >= 2 ? stageMeta.auraColor : '#3bc8ff';

            commands.push({
              type: 'beam',
              x0: handX,
              y0: handY,
              x1: endX,
              y1: endY,
              width,
              power: powerMult * (0.55 + charge * 0.9),
              stage,
            });

            this.beams.push({
              x0: handX,
              y0: handY,
              x1: endX,
              y1: endY,
              width,
              power: powerMult * charge,
              stage,
              color: beamColor,
              age: 0,
              maxAge: 0.34 + charge * 0.16,
            });

            // Recoil impulse (negated at Stage 6 Ascended Luminescence)
            player.applyRecoil(-dirX * (70 + charge * 130), -dirY * (70 + charge * 130));
            player.addMastery(3.0 + charge * 5.0);
            shake = Math.max(shake, clamp(0.4 + charge * 0.55, 0.35, 1.0));
            audioCues.push({ kind: 'beam_fire', intensity: clamp(0.5 + charge * 0.5, 0.5, 1.0), x: handX, y: handY, stage });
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
              maxAge: 0.65,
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
      }
    }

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
      if (orb.age >= orb.maxAge) {
        this.solarOrbs.splice(i, 1);
      } else {
        orb.x += orb.vx * safeDt;
        orb.y += orb.vy * safeDt;
        vfx.push({
          kind: 'solar_orb',
          x: orb.x,
          y: orb.y,
          radius: orb.radius,
          alpha: 1 - orb.age / orb.maxAge,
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

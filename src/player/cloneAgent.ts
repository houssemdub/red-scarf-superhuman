import { Mat } from '../sim/materials.ts';
import type { InputManager } from '../input/inputManager.ts';
import {
  createDefaultCloneConfig,
  type ActionName,
  type CloneBehaviorState,
  type CloneConfig,
  type CloneControlSnapshot,
  type CloneStance,
  type EvolutionStage,
  type PowerId,
  type WorkerCommand,
  type WorldGridView,
} from '../types.ts';
import { PlayerController, type PlayerAudioCue } from './playerController.ts';
import { PowerSystem, type ActiveVFX, type PowerAudioCue } from '../powers/powerSystem.ts';

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function isDangerousLiquidOrFire(mat: Mat): boolean {
  return mat === Mat.MAGMA || mat === Mat.MOLTEN_GLASS || mat === Mat.FIRE;
}

/**
 * Lightweight virtual InputManager surface for driving PlayerController + PowerSystem
 * autonomously without touching browser DOM or real player input state.
 */
class CloneVirtualInput {
  private readonly down = new Set<ActionName>();
  private readonly pressed = new Set<ActionName>();
  private readonly released = new Set<ActionName>();
  private doubleTapDir: -1 | 0 | 1 = 0;

  public mouseScreenX = 0;
  public mouseScreenY = 0;
  public mouseWorldX = 0;
  public mouseWorldY = 0;
  public mouseLeft = false;
  public mouseLeftPressed = false;
  public mouseLeftReleased = false;
  public mouseRight = false;
  public mouseRightPressed = false;
  public mouseRightReleased = false;
  public mouseMiddle = false;
  public mouseMiddlePressed = false;
  public mouseMiddleReleased = false;

  public beginTick(): void {
    this.down.clear();
    this.pressed.clear();
    this.released.clear();
    this.doubleTapDir = 0;
    this.mouseLeft = false;
    this.mouseLeftPressed = false;
    this.mouseLeftReleased = false;
    this.mouseRight = false;
    this.mouseRightPressed = false;
    this.mouseRightReleased = false;
    this.mouseMiddle = false;
    this.mouseMiddlePressed = false;
    this.mouseMiddleReleased = false;
  }

  public hold(action: ActionName): void {
    this.down.add(action);
  }

  public tap(action: ActionName): void {
    this.down.add(action);
    this.pressed.add(action);
  }

  public isDown(action: ActionName): boolean {
    return this.down.has(action);
  }

  public wasPressed(action: ActionName): boolean {
    return this.pressed.has(action);
  }

  public wasReleased(action: ActionName): boolean {
    return this.released.has(action);
  }

  public consumeWheelDelta(): number {
    return 0;
  }

  public consumePowerPreset(): number | null {
    return null;
  }

  public consumeDoubleTap(): -1 | 0 | 1 {
    const d = this.doubleTapDir;
    this.doubleTapDir = 0;
    return d;
  }
}

export interface CloneHeroContext {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  flying: boolean;
  meditating: boolean;
  stage: EvolutionStage;
  aimX: number;
  aimY: number;
  attacking: boolean;
}

export interface CloneFrameResult {
  commands: WorkerCommand[];
  playerAudio: PlayerAudioCue[];
  powerAudio: PowerAudioCue[];
  vfx: ActiveVFX[];
  heroImpulseVx: number;
  heroImpulseVy: number;
  shake: number;
}

const ENEMY_POWERS: readonly PowerId[] = [
  'ki_blast_barrage',
  'heat_vision',
  'lightning_strike',
  'energy_beam',
  'solar_flare',
  'cryo_breath',
  'frieza_supernova',
];

export class CloneAgent {
  public readonly controller: PlayerController;
  public readonly powers: PowerSystem;
  private readonly vInput = new CloneVirtualInput();

  private spawnedState = false;
  private config: CloneConfig = createDefaultCloneConfig();
  private behaviorState: CloneBehaviorState = 'idle';

  private guardAnchorX = 0;
  private guardAnchorY = 0;
  private roamTargetX = 0;
  private roamTargetY = 0;
  private roamTimer = 0;

  private attackHoldTimer = 0;
  private attackCooldown = 0.6;
  private dashCooldown = 0;
  private hitCooldown = 0;
  private forcedAttackTimer = 0;
  private forcedShockwave = false;
  private orbitSign: 1 | -1 = -1;
  private strafePhase = 0;
  private lastAttackHeld = false;
  private prevX = 0;
  private prevY = 0;
  private stuckTimer = 0;

  constructor() {
    this.controller = new PlayerController(0, 0);
    this.powers = new PowerSystem();
    this.powers.selectPower('ki_blast_barrage');
  }

  public isSpawned(): boolean {
    return this.spawnedState;
  }

  public getStance(): CloneStance {
    return this.config.stance;
  }

  public getSyncStage(): boolean {
    return this.config.syncStage;
  }

  public getBehavior(): CloneBehaviorState {
    return this.behaviorState;
  }

  public getConfig(): CloneConfig {
    return { ...this.config };
  }

  public patchConfig(patch: Partial<CloneConfig>): void {
    const prevOrder = this.config.order;
    this.config = {
      ...this.config,
      ...patch,
      powerOutput: clamp(patch.powerOutput ?? this.config.powerOutput, 0, 100),
      followDistance: clamp(patch.followDistance ?? this.config.followDistance, 16, 140),
      manualStage: clamp(patch.manualStage ?? this.config.manualStage, 0, 10) as EvolutionStage,
    };

    if (patch.stance !== undefined) {
      this.attackHoldTimer = 0;
      this.attackCooldown = 0.25;
    }
    if (patch.order === 'guard' && prevOrder !== 'guard') {
      this.guardAnchorX = this.controller.state.x;
      this.guardAnchorY = this.controller.state.y;
    }
    if (patch.preferredPower && patch.preferredPower !== 'auto') {
      this.powers.selectPower(patch.preferredPower);
    }
    if (patch.powerOutput !== undefined) {
      this.controller.setPowerOutput(this.config.powerOutput);
    }
  }

  public resetConfig(): void {
    this.patchConfig(createDefaultCloneConfig());
  }

  public setStance(stance: CloneStance): void {
    this.patchConfig({ stance });
  }

  public setSyncStage(sync: boolean): void {
    this.patchConfig({ syncStage: sync });
  }

  public setAnchorHere(): void {
    this.guardAnchorX = this.controller.state.x;
    this.guardAnchorY = this.controller.state.y;
    this.patchConfig({ order: 'guard' });
  }

  public triggerAttackBurst(): void {
    if (!this.spawnedState) return;
    if (this.config.preferredPower !== 'auto') {
      this.powers.selectPower(this.config.preferredPower);
    }
    this.forcedAttackTimer = 0.75;
  }

  public triggerShockwave(): void {
    if (!this.spawnedState) return;
    this.forcedShockwave = true;
  }

  public spawnNear(heroX: number, heroY: number, facing: 1 | -1, world: WorldGridView): void {
    const offset = -facing * 26;
    const spawnPos = this.findClearSpot(heroX + offset, heroY - 6, world);
    this.controller.resetAt(spawnPos.x, spawnPos.y);
    this.controller.state.flying = this.config.flightMode !== 'grounded';
    this.controller.state.facing = facing;
    this.controller.setPowerOutput(this.config.powerOutput);
    if (this.config.preferredPower !== 'auto') {
      this.powers.selectPower(this.config.preferredPower);
    } else {
      this.powers.selectPower('ki_blast_barrage');
    }

    this.guardAnchorX = spawnPos.x;
    this.guardAnchorY = spawnPos.y;
    this.roamTargetX = spawnPos.x;
    this.roamTargetY = spawnPos.y;
    this.roamTimer = 0;

    this.spawnedState = true;
    this.behaviorState = this.config.stance === 'enemy' ? 'hunting' : 'following';
    this.attackHoldTimer = 0;
    this.attackCooldown = 0.5;
    this.dashCooldown = 0;
    this.hitCooldown = 0;
    this.forcedAttackTimer = 0;
    this.forcedShockwave = false;
    this.lastAttackHeld = false;
    this.prevX = spawnPos.x;
    this.prevY = spawnPos.y;
    this.stuckTimer = 0;
  }

  public despawn(): void {
    this.spawnedState = false;
    this.behaviorState = 'idle';
    this.attackHoldTimer = 0;
    this.forcedAttackTimer = 0;
    this.forcedShockwave = false;
    this.lastAttackHeld = false;
  }

  public recallNear(heroX: number, heroY: number, facing: 1 | -1, world: WorldGridView): void {
    if (!this.spawnedState) {
      this.spawnNear(heroX, heroY, facing, world);
      return;
    }
    const spot = this.findClearSpot(heroX - facing * 24, heroY - 6, world);
    this.controller.state.x = spot.x;
    this.controller.state.y = spot.y;
    this.controller.state.vx = 0;
    this.controller.state.vy = 0;
    this.controller.state.flying = this.config.flightMode !== 'grounded';
    this.controller.scarf.reset(spot.x, spot.y - 2.6);
    this.guardAnchorX = spot.x;
    this.guardAnchorY = spot.y;
    this.stuckTimer = 0;
  }

  public getSnapshot(): CloneControlSnapshot {
    return {
      spawned: this.spawnedState,
      behavior: this.behaviorState,
      stage: this.controller.state.evolutionStage,
      power: this.powers.activePower,
      x: Math.round(this.controller.state.x),
      y: Math.round(this.controller.state.y),
      speed: Math.round(this.controller.state.speed),
      config: { ...this.config },
    };
  }

  private findClearSpot(tx: number, ty: number, world: WorldGridView): { x: number; y: number } {
    for (let dy = 0; dy <= 40; dy += 4) {
      const cy = ty - dy;
      if (!world.isSolid(tx, cy) && !world.isSolid(tx, cy - 6) && !world.isSolid(tx, cy + 5)) {
        return { x: tx, y: cy };
      }
    }
    return { x: tx, y: ty - 16 };
  }

  private scanNearbyHazard(cx: number, cy: number, radius: number, world: WorldGridView): { x: number; y: number } | null {
    for (let r = 4; r <= radius; r += 5) {
      for (let a = 0; a < 8; a++) {
        const ang = (a / 8) * Math.PI * 2;
        const sx = cx + Math.cos(ang) * r;
        const sy = cy + Math.sin(ang) * r;
        if (isDangerousLiquidOrFire(world.getMat(sx, sy))) {
          return { x: sx, y: sy };
        }
      }
    }
    return null;
  }

  private pickPower(fallback: PowerId): PowerId {
    if (this.config.preferredPower !== 'auto') return this.config.preferredPower;
    return fallback;
  }

  private chooseEnemyPower(dist: number): PowerId {
    if (this.config.preferredPower !== 'auto') return this.config.preferredPower;
    if (dist < 28) return Math.random() < 0.5 ? 'shockwave' : 'cryo_breath';
    if (dist > 85 && Math.random() < 0.45) return 'energy_beam';
    return ENEMY_POWERS[Math.floor(Math.random() * ENEMY_POWERS.length)];
  }

  public update(
    hero: CloneHeroContext,
    world: WorldGridView,
    dt: number,
    windX = 0,
    windY = 0
  ): CloneFrameResult {
    if (!this.spawnedState) {
      return {
        commands: [],
        playerAudio: [],
        powerAudio: [],
        vfx: [],
        heroImpulseVx: 0,
        heroImpulseVy: 0,
        shake: 0,
      };
    }

    const safeDt = Math.min(dt, 0.05);
    const s = this.controller.state;
    this.strafePhase += safeDt * 1.8;
    this.attackCooldown = Math.max(0, this.attackCooldown - safeDt);
    this.dashCooldown = Math.max(0, this.dashCooldown - safeDt);
    this.hitCooldown = Math.max(0, this.hitCooldown - safeDt);
    this.forcedAttackTimer = Math.max(0, this.forcedAttackTimer - safeDt);

    // Apply Power Output & Evolution Stage config
    this.controller.setPowerOutput(this.config.powerOutput);
    const targetStage = this.config.syncStage ? hero.stage : this.config.manualStage;
    if (s.evolutionStage !== targetStage) {
      s.maxUnlockedStage = Math.max(s.maxUnlockedStage, targetStage) as EvolutionStage;
      s.evolutionStage = targetStage;
    }

    this.vInput.beginTick();

    // Sync Protective Aura toggle
    if (this.config.auraActive !== s.auraActive) {
      this.vInput.tap('aura');
    }

    if (this.forcedShockwave) {
      this.vInput.tap('shockwave');
      this.forcedShockwave = false;
    }

    const dxHero = hero.x - s.x;
    const dyHero = hero.y - s.y;
    const distHero = Math.hypot(dxHero, dyHero);

    // Stuck detection
    if (Math.hypot(s.x - this.prevX, s.y - this.prevY) < 0.35 && this.behaviorState !== 'meditating') {
      this.stuckTimer += safeDt;
    } else {
      this.stuckTimer = Math.max(0, this.stuckTimer - safeDt * 2);
    }
    this.prevX = s.x;
    this.prevY = s.y;

    let wantAttack = false;
    let aimX = hero.x;
    let aimY = hero.y - 4;
    let moveTargetX = s.x;
    let moveTargetY = s.y;
    let wantMeditate = this.config.forceMeditate;
    let wantSprint = false;
    let wantFly = s.flying;

    const cdMult = this.config.aggression === 'hyper' ? 0.35 : this.config.aggression === 'passive' ? 99 : 1.0;
    const canAutoAttack = this.config.aggression !== 'passive';

    const selfHazard = this.config.avoidHazards ? this.scanNearbyHazard(s.x, s.y + 4, 10, world) : null;
    const maxRange = this.config.stance === 'friend' ? Math.max(190, this.config.followDistance * 4.5) : 360;

    if (this.config.forceMeditate) {
      this.behaviorState = 'meditating';
      moveTargetX = s.x;
      moveTargetY = s.y;
      wantMeditate = true;
    } else if (
      this.config.autoRecover &&
      this.config.order !== 'guard' &&
      this.config.order !== 'roam' &&
      (distHero > maxRange || this.stuckTimer > 2.4)
    ) {
      this.behaviorState = 'recovering';
      if (this.dashCooldown <= 0 && distHero > 90) {
        this.powers.selectPower('instant_transmission');
        const spot = this.findClearSpot(hero.x - hero.facing * 30, hero.y - 10, world);
        aimX = spot.x;
        aimY = spot.y;
        wantAttack = true;
        this.dashCooldown = 2.0;
        this.stuckTimer = 0;
      } else {
        wantFly = true;
        wantSprint = this.config.supersonicRush;
        moveTargetX = hero.x - hero.facing * this.config.followDistance;
        moveTargetY = hero.y - 12;
      }
    } else if (this.config.order === 'guard') {
      // --- GUARD / STAY HERE ORDER ---
      this.behaviorState = 'guarding';
      moveTargetX = this.guardAnchorX;
      moveTargetY = this.guardAnchorY;
      wantFly = Math.abs(moveTargetY - s.y) > 8;
      if (this.config.stance === 'enemy' && canAutoAttack && distHero < 140) {
        this.behaviorState = 'attacking';
        aimX = hero.x + hero.vx * 0.12;
        aimY = hero.y - 4;
        if (this.attackHoldTimer <= 0 && this.attackCooldown <= 0) {
          this.powers.selectPower(this.chooseEnemyPower(distHero));
          this.attackHoldTimer = 0.65;
          this.attackCooldown = 0.8 * cdMult;
        }
      }
    } else if (this.config.order === 'roam') {
      // --- ROAM / EXPLORE ORDER ---
      this.behaviorState = 'roaming';
      this.roamTimer -= safeDt;
      if (this.roamTimer <= 0 || Math.hypot(this.roamTargetX - s.x, this.roamTargetY - s.y) < 14) {
        this.roamTimer = 2.5 + Math.random() * 2.5;
        this.roamTargetX = s.x + (Math.random() - 0.5) * 140;
        this.roamTargetY = hero.y - 12 + (Math.random() - 0.5) * 44;
      }
      moveTargetX = this.roamTargetX;
      moveTargetY = this.roamTargetY;
      wantFly = true;
      wantSprint = this.config.supersonicRush && Math.hypot(moveTargetX - s.x, moveTargetY - s.y) > 65;
      aimX = moveTargetX;
      aimY = moveTargetY;
    } else if (this.config.order === 'mirror') {
      // --- MIRROR HERO ORDER ---
      this.behaviorState = 'mirroring';
      moveTargetX = hero.x - hero.facing * this.config.followDistance;
      moveTargetY = hero.y - 6;
      wantFly = hero.flying;
      wantMeditate = hero.meditating;
      aimX = hero.aimX;
      aimY = hero.aimY;
      if (hero.attacking && canAutoAttack) {
        if (this.config.preferredPower !== 'auto') {
          this.powers.selectPower(this.config.preferredPower);
        }
        wantAttack = true;
      }
    } else if (this.config.stance === 'friend') {
      // --- FRIEND AI (auto / follow / aggressive) ---
      const heroHazard = this.config.avoidHazards ? this.scanNearbyHazard(hero.x, hero.y + 4, 24, world) : null;
      const followDist = this.config.order === 'follow' ? Math.min(28, this.config.followDistance) : this.config.followDistance;

      if (hero.meditating && distHero < 95 && !heroHazard && !hero.attacking && this.config.order !== 'aggressive') {
        this.behaviorState = 'meditating';
        wantMeditate = true;
        moveTargetX = hero.x - hero.facing * Math.min(30, followDist);
        moveTargetY = hero.y;
      } else if (heroHazard && canAutoAttack && this.config.order !== 'follow') {
        this.behaviorState = 'assisting';
        this.powers.selectPower(this.pickPower('cryo_breath'));
        aimX = heroHazard.x;
        aimY = heroHazard.y;
        moveTargetX = heroHazard.x - Math.sign(heroHazard.x - s.x || 1) * 26;
        moveTargetY = heroHazard.y - 18;
        wantFly = true;
        wantAttack = true;
      } else if ((hero.attacking || this.config.order === 'aggressive') && canAutoAttack && distHero < 160) {
        this.behaviorState = 'assisting';
        if (this.attackCooldown <= 0 && this.attackHoldTimer <= 0) {
          this.powers.selectPower(this.pickPower(Math.random() < 0.65 ? 'ki_blast_barrage' : 'heat_vision'));
          this.attackHoldTimer = 0.55;
          this.attackCooldown = 0.45 * cdMult;
        }
        aimX = hero.attacking ? hero.aimX : hero.x + hero.facing * 50;
        aimY = hero.attacking ? hero.aimY : hero.y - 4;
        moveTargetX = hero.x - hero.facing * followDist;
        moveTargetY = hero.y - 14;
        wantFly = hero.flying || Math.abs(dyHero) > 14;
      } else {
        this.behaviorState = 'following';
        const wingX = hero.x - hero.facing * followDist;
        const wingY = hero.flying ? hero.y - 10 + Math.sin(this.strafePhase) * 4 : hero.y - 4;
        moveTargetX = wingX;
        moveTargetY = wingY;
        wantFly = hero.flying || Math.abs(moveTargetY - s.y) > 18 || distHero > followDist + 30;
        wantSprint = this.config.supersonicRush && distHero > followDist + 45;
        aimX = hero.x + hero.facing * 36;
        aimY = hero.y - 4;

        // Clear rock wall blocking path to hero
        const stepDir = Math.sign(moveTargetX - s.x);
        if (canAutoAttack && stepDir !== 0 && world.isSolid(s.x + stepDir * 8, s.y - 2) && distHero > 35) {
          this.powers.selectPower(this.pickPower('heat_vision'));
          aimX = s.x + stepDir * 18;
          aimY = s.y - 2;
          wantAttack = true;
        }
      }
    } else {
      // --- ENEMY AI ---
      const leadX = hero.x + hero.vx * 0.14;
      const leadY = hero.y + hero.vy * 0.14 - 3;
      aimX = leadX;
      aimY = leadY;

      if (Math.random() < 0.012) this.orbitSign = (this.orbitSign * -1) as 1 | -1;

      const desiredDist = this.config.order === 'aggressive' ? 36 : clamp(this.config.followDistance, 30, 95);
      const dirX = distHero > 1 ? dxHero / distHero : 1;

      if (distHero > 95) {
        this.behaviorState = 'hunting';
        wantFly = true;
        wantSprint = this.config.supersonicRush;
        moveTargetX = hero.x - dirX * desiredDist;
        moveTargetY = hero.y - 14;
        if (canAutoAttack && this.dashCooldown <= 0 && distHero > 115) {
          this.powers.selectPower('blink_dash');
          aimX = hero.x + this.orbitSign * 38;
          aimY = hero.y - 10;
          wantAttack = true;
          this.dashCooldown = 2.6 * Math.max(0.5, cdMult);
        }
      } else {
        this.behaviorState = 'attacking';
        wantFly = true;
        const flankX = hero.x - dirX * desiredDist + this.orbitSign * Math.cos(this.strafePhase) * 26;
        const flankY = hero.y - 14 + Math.sin(this.strafePhase * 1.3) * 16;
        moveTargetX = flankX;
        moveTargetY = flankY;
        wantSprint = this.config.supersonicRush && (distHero < 22 || this.config.order === 'aggressive');

        if (canAutoAttack && this.attackHoldTimer <= 0 && this.attackCooldown <= 0) {
          const picked = this.chooseEnemyPower(distHero);
          this.powers.selectPower(picked);
          const isCharge = picked === 'energy_beam' || picked === 'solar_flare' || picked === 'frieza_supernova';
          this.attackHoldTimer = isCharge ? 0.85 : picked === 'shockwave' || picked === 'lightning_strike' ? 0.12 : 0.65;
          this.attackCooldown = (isCharge ? 1.35 : 0.75) * cdMult;
        }
      }

      if (canAutoAttack && hero.attacking && distHero < 80 && this.dashCooldown <= 0 && Math.random() < 0.08) {
        this.powers.selectPower('blink_dash');
        aimX = s.x + this.orbitSign * 42;
        aimY = s.y - 20;
        this.attackHoldTimer = 0.08;
        this.dashCooldown = 2.4;
      }
    }

    // Active or forced attack burst timer
    if (this.attackHoldTimer > 0) {
      this.attackHoldTimer = Math.max(0, this.attackHoldTimer - safeDt);
      wantAttack = true;
    }
    if (this.forcedAttackTimer > 0) {
      wantAttack = true;
      if (this.config.stance === 'friend') {
        aimX = hero.aimX;
        aimY = hero.aimY;
      }
    }

    // Flight mode override
    if (this.config.flightMode === 'always_fly') {
      wantFly = true;
    } else if (this.config.flightMode === 'grounded') {
      wantFly = false;
    }

    // Hazard escape overrides move target
    if (selfHazard) {
      wantFly = true;
      moveTargetY = Math.min(moveTargetY, s.y - 28);
      moveTargetX = s.x + Math.sign(s.x - selfHazard.x || 1) * 24;
    }

    // Meditation toggle
    if (wantMeditate !== s.meditating) {
      this.vInput.tap('meditate');
    }

    // Horizontal & Vertical Steering
    if (!wantMeditate) {
      const steerDx = moveTargetX - s.x;
      const steerDy = moveTargetY - s.y;

      if (Math.abs(steerDx) > 5) {
        this.vInput.hold(steerDx > 0 ? 'right' : 'left');
      }
      if (wantFly && !s.flying) {
        this.vInput.tap('jump');
      } else if (!wantFly && s.flying && (this.config.flightMode === 'grounded' || (Math.abs(steerDy) < 10 && world.isSolid(s.x, s.y + 12)))) {
        this.vInput.tap('jump');
      }

      if (s.flying || wantFly) {
        if (steerDy < -4) this.vInput.hold('up');
        else if (steerDy > 6) this.vInput.hold('down');
      } else if (steerDx !== 0) {
        const lookDir = Math.sign(steerDx);
        if (world.isSolid(s.x + lookDir * 6, s.y + 3) || world.isSolid(s.x + lookDir * 9, s.y)) {
          if (!world.isSolid(s.x + lookDir * 6, s.y - 10)) {
            this.vInput.tap('jump');
          } else if (this.config.flightMode !== 'grounded') {
            this.vInput.tap('jump');
            this.vInput.hold('up');
          }
        }
      }

      if (wantSprint) {
        this.vInput.hold('sprint');
      }
    }

    // Mouse / Power inputs
    this.vInput.mouseWorldX = aimX;
    this.vInput.mouseWorldY = aimY;
    if (wantAttack) {
      this.vInput.mouseLeft = true;
      if (!this.lastAttackHeld) {
        this.vInput.mouseLeftPressed = true;
      }
    } else if (this.lastAttackHeld) {
      this.vInput.mouseLeftReleased = true;
    }
    this.lastAttackHeld = wantAttack;

    const inputAsMgr = this.vInput as unknown as InputManager;
    const pOut = this.powers.update(inputAsMgr, this.controller, world, safeDt);
    const cOut = this.controller.update(inputAsMgr, world, safeDt, {
      sandboxUnlockForms: true,
      windX,
      windY,
      aimX,
      aimY,
      aimingPower: pOut.aimingPower,
      castingDualHand: pOut.castingDualHand,
      wheelOpen: false,
    });

    // Combat knockback check when Enemy clone hits near Hero
    let heroImpulseVx = 0;
    let heroImpulseVy = 0;
    let shake = 0;

    if (this.config.stance === 'enemy' && this.hitCooldown <= 0) {
      let hitStrength = 0;
      for (const cmd of pOut.commands) {
        if (cmd.type === 'shockwave') {
          if (Math.hypot(hero.x - cmd.x, hero.y - cmd.y) <= cmd.radius + 10) {
            hitStrength = Math.max(hitStrength, 1.0);
          }
        } else if (cmd.type === 'beam' || cmd.type === 'ray_heat' || cmd.type === 'lightning_bolt') {
          const distToSeg = pointToSegmentDist(hero.x, hero.y - 4, cmd.x0, cmd.y0, cmd.x1, cmd.y1);
          if (distToSeg <= 10) {
            hitStrength = Math.max(hitStrength, 1.2);
          }
        } else if (cmd.type === 'solar_flare' || cmd.type === 'void_rift') {
          if (Math.hypot(hero.x - cmd.x, hero.y - cmd.y) <= cmd.radius + 10) {
            hitStrength = Math.max(hitStrength, 1.35);
          }
        }
      }

      if (hitStrength > 0) {
        const kx = hero.x - s.x;
        const ky = hero.y - s.y;
        const kLen = Math.hypot(kx, ky) || 1;
        heroImpulseVx = (kx / kLen) * 145 * hitStrength;
        heroImpulseVy = (ky / kLen) * 95 * hitStrength - 45;
        shake = 0.35 * hitStrength;
        this.hitCooldown = 0.35;
      }
    }

    // Check if Hero's attack hit near Enemy clone -> knockback clone
    if (this.config.stance === 'enemy' && hero.attacking) {
      const distHeroAim = pointToSegmentDist(s.x, s.y - 4, hero.x, hero.y - 4, hero.aimX, hero.aimY);
      if (distHeroAim <= 10 && Math.hypot(hero.x - s.x, hero.y - s.y) < 160) {
        const kx = s.x - hero.x;
        const ky = s.y - hero.y;
        const kLen = Math.hypot(kx, ky) || 1;
        s.vx += (kx / kLen) * 180 * safeDt * 12;
        s.vy += (ky / kLen) * 120 * safeDt * 12 - 20 * safeDt * 12;
        s.flying = true;
      }
    }

    return {
      commands: [...cOut.commands, ...pOut.commands],
      playerAudio: cOut.audioCues,
      powerAudio: pOut.audioCues,
      vfx: pOut.vfx,
      heroImpulseVx,
      heroImpulseVy,
      shake,
    };
  }
}

function pointToSegmentDist(px: number, py: number, x0: number, y0: number, x1: number, y1: number): number {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return Math.hypot(px - x0, py - y0);
  const t = clamp(((px - x0) * dx + (py - y0) * dy) / lenSq, 0, 1);
  return Math.hypot(px - (x0 + dx * t), py - (y0 + dy * t));
}

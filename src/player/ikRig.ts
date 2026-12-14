import type { EvolutionStage, WorldGridView } from '../types.ts';

export interface Vec2 {
  x: number;
  y: number;
}

export type PoseState =
  | 'idle'
  | 'run'
  | 'sprint'
  | 'skid'
  | 'jump'
  | 'fall'
  | 'wall_slide'
  | 'crouch_charge'
  | 'fly'
  | 'dive'
  | 'hover'
  | 'air_brake'
  | 'super_land'
  | 'transform_charge'
  | 'meditate'
  | 'swim';

export interface PoseSnapshot {
  head: Vec2;
  neck: Vec2;
  pelvis: Vec2;
  shoulders: [Vec2, Vec2];
  elbows: [Vec2, Vec2];
  hands: [Vec2, Vec2];
  knees: [Vec2, Vec2];
  feet: [Vec2, Vec2];
  bodyAngle: number;
  facing: 1 | -1;
  scaleX: number;
  scaleY: number;
  poseState: PoseState;
  alpha: number;
}

export interface IKRigInput {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  grounded: boolean;
  inLiquid: boolean;
  wallDir: -1 | 0 | 1;
  flying: boolean;
  hovering: boolean;
  supersonic: boolean;
  crouching: boolean;
  crouchCharge: number;
  transformCharge: number;
  landingTimer: number;
  skidding: boolean;
  airBraking: boolean;
  meditating?: boolean;
  evolutionStage: EvolutionStage;
  aimX?: number;
  aimY?: number;
  aimingPower?: boolean;
  castingDualHand?: boolean;
}

const UPPER_ARM_LEN = 2.8;
const LOWER_ARM_LEN = 2.7;
const THIGH_LEN = 3.2;
const SHIN_LEN = 3.2;
const TORSO_LEN = 4.0;
const HEAD_OFFSET = 2.2;

const AFTERIMAGE_SLOTS = 12;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  if (!Number.isFinite(diff)) diff = 0;
  return a + diff * t;
}

function cloneVec(v: Vec2): Vec2 {
  return { x: v.x, y: v.y };
}

function clonePose(p: PoseSnapshot, alphaOverride?: number): PoseSnapshot {
  return {
    head: cloneVec(p.head),
    neck: cloneVec(p.neck),
    pelvis: cloneVec(p.pelvis),
    shoulders: [cloneVec(p.shoulders[0]), cloneVec(p.shoulders[1])],
    elbows: [cloneVec(p.elbows[0]), cloneVec(p.elbows[1])],
    hands: [cloneVec(p.hands[0]), cloneVec(p.hands[1])],
    knees: [cloneVec(p.knees[0]), cloneVec(p.knees[1])],
    feet: [cloneVec(p.feet[0]), cloneVec(p.feet[1])],
    bodyAngle: p.bodyAngle,
    facing: p.facing,
    scaleX: p.scaleX,
    scaleY: p.scaleY,
    poseState: p.poseState,
    alpha: alphaOverride ?? p.alpha,
  };
}

/**
 * Analytic 2-bone inverse kinematics solver with strict clamping.
 * Never returns NaN even for zero-length, unreachable, or non-finite inputs.
 */
export function solveTwoBoneIK(
  root: Vec2,
  target: Vec2,
  len1: number,
  len2: number,
  bendDir: 1 | -1
): { mid: Vec2; end: Vec2 } {
  const rx = Number.isFinite(root.x) ? root.x : 0;
  const ry = Number.isFinite(root.y) ? root.y : 0;
  const tx = Number.isFinite(target.x) ? target.x : rx;
  const ty = Number.isFinite(target.y) ? target.y : ry + 1;

  const l1 = Math.max(1e-4, Number.isFinite(len1) ? Math.abs(len1) : 1);
  const l2 = Math.max(1e-4, Number.isFinite(len2) ? Math.abs(len2) : 1);
  const bend: 1 | -1 = bendDir >= 0 ? 1 : -1;

  const dx = tx - rx;
  const dy = ty - ry;
  const rawDist = Math.hypot(dx, dy);

  const minReach = Math.abs(l1 - l2) + 1e-4;
  const maxReach = Math.max(minReach + 1e-4, l1 + l2 - 1e-4);

  let ux: number;
  let uy: number;
  let dist: number;

  if (!Number.isFinite(rawDist) || rawDist < 1e-5) {
    ux = 0;
    uy = 1;
    dist = minReach;
  } else {
    ux = dx / rawDist;
    uy = dy / rawDist;
    dist = clamp(rawDist, minReach, maxReach);
  }

  const baseAngle = Math.atan2(uy, ux);
  const denom = 2 * l1 * dist;
  const rawCos = denom > 1e-8 ? (l1 * l1 + dist * dist - l2 * l2) / denom : 1;
  const cosAngle = clamp(rawCos, -1, 1);
  const angleA = Math.acos(cosAngle);
  const jointAngle = baseAngle + bend * angleA;

  const midX = rx + Math.cos(jointAngle) * l1;
  const midY = ry + Math.sin(jointAngle) * l1;
  const endX = rx + ux * dist;
  const endY = ry + uy * dist;

  return {
    mid: { x: midX, y: midY },
    end: { x: endX, y: endY },
  };
}

function createZeroPose(): PoseSnapshot {
  const z = (): Vec2 => ({ x: 0, y: 0 });
  return {
    head: z(),
    neck: z(),
    pelvis: z(),
    shoulders: [z(), z()],
    elbows: [z(), z()],
    hands: [z(), z()],
    knees: [z(), z()],
    feet: [z(), z()],
    bodyAngle: 0,
    facing: 1,
    scaleX: 1,
    scaleY: 1,
    poseState: 'idle',
    alpha: 1,
  };
}

export class IKRig {
  public pose: PoseSnapshot = createZeroPose();
  public readonly afterimages: PoseSnapshot[] = Array.from({ length: AFTERIMAGE_SLOTS }, () => {
    const p = createZeroPose();
    p.alpha = 0;
    return p;
  });

  private afterimageHead = 0;
  private afterimageTimer = 0;

  private time = 0;
  private stridePhase = 0;
  private smoothBodyAngle = 0;
  private smoothPelvisOffX = 0;
  private smoothPelvisOffY = 0.85;
  private smoothScaleX = 1;
  private smoothScaleY = 1;

  public triggerSquashStretch(scaleX: number, scaleY: number): void {
    this.smoothScaleX = clamp(scaleX, 0.6, 1.5);
    this.smoothScaleY = clamp(scaleY, 0.6, 1.5);
  }

  public recordAfterimage(alpha = 0.62): void {
    const slot = clonePose(this.pose, clamp(alpha, 0, 1));
    this.afterimages[this.afterimageHead] = slot;
    this.afterimageHead = (this.afterimageHead + 1) % AFTERIMAGE_SLOTS;
  }

  public clearAfterimages(): void {
    for (let i = 0; i < AFTERIMAGE_SLOTS; i++) {
      this.afterimages[i].alpha = 0;
    }
  }

  public getActiveAfterimages(): PoseSnapshot[] {
    const out: PoseSnapshot[] = [];
    for (let i = 0; i < AFTERIMAGE_SLOTS; i++) {
      const idx = (this.afterimageHead + i) % AFTERIMAGE_SLOTS;
      const sample = this.afterimages[idx];
      if (sample.alpha > 0.02) {
        out.push(sample);
      }
    }
    return out;
  }

  private sampleGroundY(world: WorldGridView | undefined, wx: number, approxFootY: number): number {
    if (!world) return approxFootY;
    const ix = Math.floor(wx);
    const startY = Math.floor(approxFootY - 4);
    const endY = Math.floor(approxFootY + 5);
    for (let y = startY; y <= endY; y++) {
      if (world.isSolid(ix, y) && !world.isSolid(ix, y - 1)) {
        return y;
      }
    }
    return approxFootY;
  }

  private determinePoseState(input: IKRigInput): PoseState {
    if (input.landingTimer > 0) return 'super_land';
    if (input.transformCharge > 0.05) return 'transform_charge';
    if (input.meditating) return 'meditate';
    if (input.crouching && input.grounded) return 'crouch_charge';
    if (input.flying) {
      const speed = Math.hypot(input.vx, input.vy);
      if (input.airBraking) return 'air_brake';
      if (input.hovering || speed < 24) return 'hover';
      if (input.vy > 110 && Math.abs(input.vy) > Math.abs(input.vx) * 1.35) return 'dive';
      return 'fly';
    }
    if (input.inLiquid && !input.grounded) return 'swim';
    if (!input.grounded && input.wallDir !== 0 && input.vy > -10) return 'wall_slide';
    if (!input.grounded) {
      return input.vy < 0 ? 'jump' : 'fall';
    }
    if (input.skidding) return 'skid';
    const absVx = Math.abs(input.vx);
    if (absVx > 140) return 'sprint';
    if (absVx > 10) return 'run';
    return 'idle';
  }

  public update(input: IKRigInput, dt: number, world?: WorldGridView): PoseSnapshot {
    const safeDt = clamp(Number.isFinite(dt) ? dt : 1 / 60, 0, 0.05);
    this.time += safeDt;

    // Fade afterimages
    for (let i = 0; i < AFTERIMAGE_SLOTS; i++) {
      if (this.afterimages[i].alpha > 0) {
        this.afterimages[i].alpha = Math.max(0, this.afterimages[i].alpha - safeDt * 2.4);
      }
    }

    // Recover squash & stretch smoothly
    const spring = 1 - Math.exp(-14 * safeDt);
    this.smoothScaleX = lerp(this.smoothScaleX, 1, spring);
    this.smoothScaleY = lerp(this.smoothScaleY, 1, spring);

    const state = this.determinePoseState(input);
    const f = input.facing;
    const speed = Math.hypot(input.vx, input.vy);

    // Advance stride phase proportional to ground velocity
    if (state === 'run' || state === 'sprint') {
      this.stridePhase += (Math.abs(input.vx) * 0.19) * safeDt;
    } else if (state === 'swim') {
      this.stridePhase += 6.0 * safeDt;
    }

    // Target torso angle (0 = upright, positive = clockwise tilt) & pelvis offset relative to (input.x, input.y)
    let targetBodyAngle = 0;
    let targetPelvisOffX = 0;
    let targetPelvisOffY = 0.85;

    switch (state) {
      case 'idle': {
        const breath = Math.sin(this.time * 2.2) * 0.35;
        const shift = Math.sin(this.time * 1.1) * 0.25;
        const regalPoise = input.evolutionStage >= 4 ? 0.35 : 1;
        targetBodyAngle = (0.03 * f + shift * 0.035) * regalPoise;
        targetPelvisOffX = shift * 0.3 * regalPoise;
        targetPelvisOffY = (input.evolutionStage >= 4 ? 0.72 : 0.9) + breath;
        break;
      }
      case 'meditate': {
        const medFreq = input.evolutionStage >= 4 ? 1.45 : 1.6;
        const medAmp = input.evolutionStage >= 4 ? 0.52 : 0.45;
        targetBodyAngle = 0;
        targetPelvisOffX = 0;
        targetPelvisOffY = 1.35 - Math.sin(this.time * medFreq) * medAmp;
        break;
      }
      case 'run': {
        const lean = clamp(Math.abs(input.vx) / 135, 0.16, 0.42);
        targetBodyAngle = lean * f;
        targetPelvisOffY = 1.1 + Math.abs(Math.sin(this.stridePhase)) * -0.7;
        break;
      }
      case 'sprint': {
        targetBodyAngle = 0.56 * f;
        targetPelvisOffY = 1.45 + Math.abs(Math.sin(this.stridePhase)) * -0.85;
        break;
      }
      case 'skid': {
        targetBodyAngle = -0.36 * f;
        targetPelvisOffX = -0.85 * f;
        targetPelvisOffY = 1.75;
        break;
      }
      case 'jump': {
        targetBodyAngle = clamp(input.vx * 0.0022, -0.35, 0.35);
        targetPelvisOffY = 0.5;
        break;
      }
      case 'fall': {
        targetBodyAngle = clamp(input.vx * 0.0018, -0.3, 0.3);
        targetPelvisOffY = 0.7;
        break;
      }
      case 'wall_slide': {
        targetBodyAngle = -0.18 * input.wallDir;
        targetPelvisOffX = input.wallDir * 0.75;
        targetPelvisOffY = 0.95;
        break;
      }
      case 'crouch_charge': {
        const c = clamp(input.crouchCharge, 0, 1);
        const jitter = c > 0.15 ? (Math.sin(this.time * 80) * 0.34 * c) : 0;
        targetBodyAngle = (0.58 + c * 0.24) * f;
        targetPelvisOffX = jitter;
        targetPelvisOffY = 3.2 + c * 0.75;
        break;
      }
      case 'super_land': {
        targetBodyAngle = 0.72 * f;
        targetPelvisOffY = 3.45;
        break;
      }
      case 'transform_charge': {
        const c = clamp(input.transformCharge, 0, 1);
        const jitter = Math.sin(this.time * 96) * 0.42 * (0.35 + c * 0.65);
        targetBodyAngle = c < 0.7 ? (-0.12 - c * 0.1) * f : 0.14 * f;
        targetPelvisOffX = jitter;
        targetPelvisOffY = input.grounded ? 1.85 - c * 0.55 : 0.6 + Math.sin(this.time * 5.5) * 0.35;
        break;
      }
      case 'hover': {
        const stageTilt = input.evolutionStage >= 4 ? -0.04 : input.evolutionStage >= 2 ? -0.06 : -0.08;
        const hoverFreq = Math.max(1.6, 2.3 - input.evolutionStage * 0.1);
        const hoverAmp = 1.5 + Math.min(0.8, input.evolutionStage * 0.13);
        targetBodyAngle = stageTilt * f + clamp(input.vx * 0.0025, -0.14, 0.14);
        targetPelvisOffY = (input.evolutionStage >= 4 ? 0.25 : 0.4) + Math.sin(this.time * hoverFreq) * hoverAmp;
        break;
      }
      case 'air_brake': {
        targetBodyAngle = -0.58 * f;
        targetPelvisOffY = 0.75;
        break;
      }
      case 'dive': {
        const velAngle = Math.atan2(input.vy, input.vx);
        // Align torso head-first along downward velocity
        targetBodyAngle = velAngle + Math.PI * 0.5;
        targetPelvisOffY = -0.35;
        break;
      }
      case 'fly': {
        const velAngle = Math.atan2(input.vy, input.vx);
        // Superhero banking flight: torso tilted forward along velocity vector
        targetBodyAngle = velAngle + Math.PI * 0.5;
        targetPelvisOffX = -Math.cos(velAngle) * 1.0;
        targetPelvisOffY = -Math.sin(velAngle) * 1.0;
        break;
      }
      case 'swim': {
        targetBodyAngle = 0.42 * f;
        targetPelvisOffY = 0.75 + Math.sin(this.time * 4) * 0.38;
        break;
      }
    }

    const blend = 1 - Math.exp(-16 * safeDt);
    this.smoothBodyAngle = lerpAngle(this.smoothBodyAngle, targetBodyAngle, blend);
    this.smoothPelvisOffX = lerp(this.smoothPelvisOffX, targetPelvisOffX, blend);
    this.smoothPelvisOffY = lerp(this.smoothPelvisOffY, targetPelvisOffY, blend);

    const bodyAngle = this.smoothBodyAngle;
    // Up-axis of torso (from pelvis toward neck)
    const upX = Math.sin(bodyAngle);
    const upY = -Math.cos(bodyAngle);
    // Forward-axis perpendicular to torso (pointing toward facing)
    const fwdX = Math.cos(bodyAngle) * f;
    const fwdY = Math.sin(bodyAngle) * f;

    const pelvis: Vec2 = {
      x: input.x + this.smoothPelvisOffX,
      y: input.y + this.smoothPelvisOffY,
    };

    const torsoLen = TORSO_LEN * this.smoothScaleY;
    const neck: Vec2 = {
      x: pelvis.x + upX * torsoLen,
      y: pelvis.y + upY * torsoLen,
    };

    const headBow = state === 'super_land' ? 0.62 : state === 'crouch_charge' ? 0.38 : 0;
    const headPoiseLift =
      state === 'idle'
        ? Math.sin(this.time * 2.2 - 0.5) * 0.14
        : state === 'meditate'
          ? Math.sin(this.time * 1.55 - 0.4) * 0.12
          : 0;
    const head: Vec2 = {
      x: neck.x + upX * (HEAD_OFFSET + headPoiseLift - headBow * 0.45) + fwdX * headBow,
      y: neck.y + upY * (HEAD_OFFSET + headPoiseLift - headBow * 0.45) + fwdY * headBow,
    };

    // Slight shoulder depth offset (front shoulder index 0, back shoulder index 1)
    const shoulderFront: Vec2 =
      state === 'meditate'
        ? { x: neck.x + 0.65, y: neck.y + 0.45 }
        : {
            x: neck.x - upX * 0.45 + fwdX * 0.45,
            y: neck.y - upY * 0.45 + fwdY * 0.45,
          };
    const shoulderBack: Vec2 =
      state === 'meditate'
        ? { x: neck.x - 0.65, y: neck.y + 0.45 }
        : {
            x: neck.x - upX * 0.45 - fwdX * 0.45,
            y: neck.y - upY * 0.45 - fwdY * 0.45,
          };

    // Foot and hand IK targets in world space (scaled to 13-14 cell pixel hero)
    const groundBaseY = input.y + 6.5;
    let frontFootTarget: Vec2;
    let backFootTarget: Vec2;
    let frontHandTarget: Vec2;
    let backHandTarget: Vec2;
    let kneeBendFront: 1 | -1 = f === 1 ? -1 : 1; // knees bend forward
    let kneeBendBack: 1 | -1 = f === 1 ? -1 : 1;
    let elbowBendFront: 1 | -1 = f === 1 ? 1 : -1; // elbows bend backward
    let elbowBendBack: 1 | -1 = f === 1 ? 1 : -1;
    let directLotusLegs = false;

    switch (state) {
      case 'idle': {
        const breath = Math.sin(this.time * 2.2) * 0.35;
        const armSway = Math.sin(this.time * 2.2 - 0.7) * 0.22;
        const fxFront = pelvis.x + 2.1 * f;
        const fxBack = pelvis.x - 2.1 * f;
        frontFootTarget = { x: fxFront, y: this.sampleGroundY(world, fxFront, groundBaseY) };
        backFootTarget = { x: fxBack, y: this.sampleGroundY(world, fxBack, groundBaseY) };
        frontHandTarget = { x: shoulderFront.x + (1.45 + armSway) * f, y: shoulderFront.y + 4.2 + breath * 0.75 };
        backHandTarget = { x: shoulderBack.x - (1.35 - armSway) * f, y: shoulderBack.y + 4.3 - breath * 0.55 };
        break;
      }

      case 'meditate': {
        // Cross-legged lotus silhouette: symmetrical splayed knees, tucked feet under opposite thighs
        directLotusLegs = true;
        frontFootTarget = { x: pelvis.x - 1.35, y: pelvis.y + 2.15 };
        backFootTarget = { x: pelvis.x + 1.35, y: pelvis.y + 2.15 };
        elbowBendFront = -1;
        elbowBendBack = 1;
        if (input.evolutionStage >= 4) {
          // Serene mudra / steepled hands clasped near chest for Stages IV..VI
          const breathMudra = Math.sin(this.time * 1.45) * 0.18;
          frontHandTarget = { x: pelvis.x + 0.35, y: neck.y + 1.55 - breathMudra };
          backHandTarget = { x: pelvis.x - 0.35, y: neck.y + 1.55 - breathMudra };
        } else {
          // Elbows relaxed outward, serene hands resting symmetrically on splayed knees
          const breathRest = Math.sin(this.time * 1.6) * 0.1;
          frontHandTarget = { x: pelvis.x + 2.95, y: pelvis.y + 0.7 + breathRest };
          backHandTarget = { x: pelvis.x - 2.95, y: pelvis.y + 0.7 + breathRest };
        }
        break;
      }

      case 'run':
      case 'sprint': {
        const isSprint = state === 'sprint';
        const strideX = isSprint ? 4.6 : 3.4;
        const liftY = isSprint ? 2.8 : 2.0;
        const p1 = this.stridePhase;
        const p2 = this.stridePhase + Math.PI;

        const f1x = pelvis.x + Math.cos(p1) * strideX * f;
        const f1Lift = Math.max(0, Math.sin(p1)) * liftY;
        const f1Ground = this.sampleGroundY(world, f1x, groundBaseY);
        frontFootTarget = { x: f1x, y: f1Ground - f1Lift };

        const f2x = pelvis.x + Math.cos(p2) * strideX * f;
        const f2Lift = Math.max(0, Math.sin(p2)) * liftY;
        const f2Ground = this.sampleGroundY(world, f2x, groundBaseY);
        backFootTarget = { x: f2x, y: f2Ground - f2Lift };

        const armSwing = isSprint ? 4.1 : 3.1;
        frontHandTarget = {
          x: shoulderFront.x + Math.cos(p2) * armSwing * f + (isSprint ? 1.15 * f : 0.45 * f),
          y: shoulderFront.y + 2.35 - Math.sin(p2) * 1.35,
        };
        backHandTarget = {
          x: shoulderBack.x + Math.cos(p1) * armSwing * f - (isSprint ? 0.9 * f : 0.3 * f),
          y: shoulderBack.y + 2.5 - Math.sin(p1) * 1.35,
        };
        break;
      }

      case 'skid': {
        const fxFront = pelvis.x + 3.7 * f;
        const fxBack = pelvis.x - 1.7 * f;
        frontFootTarget = { x: fxFront, y: this.sampleGroundY(world, fxFront, groundBaseY) };
        backFootTarget = { x: fxBack, y: this.sampleGroundY(world, fxBack, groundBaseY) };
        frontHandTarget = { x: shoulderFront.x + 3.1 * f, y: shoulderFront.y + 1.3 };
        backHandTarget = { x: shoulderBack.x - 3.4 * f, y: shoulderBack.y + 1.7 };
        break;
      }

      case 'wall_slide': {
        const wd = input.wallDir || f;
        kneeBendFront = wd === 1 ? -1 : 1;
        kneeBendBack = kneeBendFront;
        frontFootTarget = { x: pelvis.x + wd * 2.2, y: pelvis.y + 4.0 };
        backFootTarget = { x: pelvis.x + wd * 1.7, y: pelvis.y + 5.7 };
        frontHandTarget = { x: shoulderFront.x + wd * 2.4, y: shoulderFront.y - 1.9 };
        backHandTarget = { x: shoulderBack.x - wd * 2.7, y: shoulderBack.y + 2.5 };
        break;
      }

      case 'crouch_charge': {
        const c = clamp(input.crouchCharge, 0, 1);
        const fxFront = pelvis.x + 2.7 * f;
        const fxBack = pelvis.x - 3.0 * f;
        const gFront = this.sampleGroundY(world, fxFront, groundBaseY);
        const gBack = this.sampleGroundY(world, fxBack, groundBaseY);
        frontFootTarget = { x: fxFront, y: gFront };
        backFootTarget = { x: fxBack, y: gBack };
        // One fist planted firmly into dirt, other arm coiled behind
        frontHandTarget = { x: pelvis.x + 3.0 * f, y: gFront - 0.25 };
        backHandTarget = { x: shoulderBack.x - (2.7 + c * 1.15) * f, y: shoulderBack.y + 0.35 - c * 0.9 };
        break;
      }

      case 'super_land': {
        // Iconic 3-point superhero landing: back knee down, front foot planted, front fist slammed into dirt
        const fxFront = pelvis.x + 3.15 * f;
        const fxBack = pelvis.x - 2.6 * f;
        const gFront = this.sampleGroundY(world, fxFront, groundBaseY);
        const gBack = this.sampleGroundY(world, fxBack, groundBaseY);
        frontFootTarget = { x: fxFront, y: gFront };
        backFootTarget = { x: fxBack - 1.8 * f, y: gBack };
        frontHandTarget = { x: pelvis.x + 2.65 * f, y: gFront - 0.15 };
        backHandTarget = { x: shoulderBack.x - 3.85 * f, y: shoulderBack.y - 1.0 };
        break;
      }

      case 'transform_charge': {
        const c = clamp(input.transformCharge, 0, 1);
        const tremor = Math.sin(this.time * 92) * 0.25 * (0.4 + c * 0.6);
        const fxFront = pelvis.x + 2.5 * f;
        const fxBack = pelvis.x - 2.5 * f;
        frontFootTarget = {
          x: fxFront,
          y: input.grounded ? this.sampleGroundY(world, fxFront, groundBaseY) : pelvis.y + 5.9,
        };
        backFootTarget = {
          x: fxBack,
          y: input.grounded ? this.sampleGroundY(world, fxBack, groundBaseY) : pelvis.y + 5.5,
        };
        // Phase 1 (< 0.7): clenched fists pulled tight at waist; Phase 2 (>= 0.7): arms burst wide in ki eruption!
        if (c < 0.7) {
          frontHandTarget = { x: pelvis.x + (2.5 + tremor) * f, y: pelvis.y + 0.7 };
          backHandTarget = { x: pelvis.x - (2.5 - tremor) * f, y: pelvis.y + 0.7 };
        } else {
          const flare = (c - 0.7) / 0.3;
          frontHandTarget = { x: shoulderFront.x + (4.2 + flare * 2.2 + tremor) * f, y: shoulderFront.y - 1.5 - flare * 2.4 };
          backHandTarget = { x: shoulderBack.x - (4.2 + flare * 2.2 - tremor) * f, y: shoulderBack.y - 1.5 - flare * 2.4 };
        }
        break;
      }

      case 'fly': {
        // Iconic superhero banking flight: leading fist extended cleanly forward, trailing arm swept behind,
        // front leg slightly bent and trailing leg extended streamlined behind
        const vLen = Math.max(1e-4, speed);
        const vxU = input.vx / vLen;
        const vyU = input.vy / vLen;
        // Normal perpendicular to flight direction (pointing "down" relative to hero belly)
        const perpX = -vyU * f;
        const perpY = vxU * f;
        kneeBendFront = f === 1 ? 1 : -1;
        kneeBendBack = kneeBendFront;

        frontHandTarget = {
          x: shoulderFront.x + vxU * 5.4 + perpX * 0.25,
          y: shoulderFront.y + vyU * 5.4 + perpY * 0.25,
        };
        backHandTarget = {
          x: shoulderBack.x - vxU * 3.9 + perpX * 1.65,
          y: shoulderBack.y - vyU * 3.9 + perpY * 1.65,
        };
        // Front leg slightly bent, trailing leg streamlined straight behind
        frontFootTarget = {
          x: pelvis.x - vxU * 4.5 + perpX * 2.1,
          y: pelvis.y - vyU * 4.5 + perpY * 2.1,
        };
        backFootTarget = {
          x: pelvis.x - vxU * 6.3 + perpX * 0.45,
          y: pelvis.y - vyU * 6.3 + perpY * 0.45,
        };
        break;
      }

      case 'dive': {
        // Streamlined tucked high-speed dive
        const vLen = Math.max(1e-4, speed);
        const vxU = input.vx / vLen;
        const vyU = input.vy / vLen;
        const perpX = -vyU * f;
        const perpY = vxU * f;

        frontHandTarget = {
          x: shoulderFront.x - vxU * 4.6 + perpX * 1.0,
          y: shoulderFront.y - vyU * 4.6 + perpY * 1.0,
        };
        backHandTarget = {
          x: shoulderBack.x - vxU * 4.6 - perpX * 1.0,
          y: shoulderBack.y - vyU * 4.6 - perpY * 1.0,
        };
        frontFootTarget = {
          x: pelvis.x - vxU * 6.2 + perpX * 0.5,
          y: pelvis.y - vyU * 6.2 + perpY * 0.5,
        };
        backFootTarget = {
          x: pelvis.x - vxU * 5.9 - perpX * 0.5,
          y: pelvis.y - vyU * 5.9 - perpY * 0.5,
        };
        break;
      }

      case 'hover': {
        // Iconic anime/comic serene hover: crossed arms at Stage 0..1, poised aura-floating arms at Stage 2..6
        const sway = Math.sin(this.time * 2.0) * 0.4;
        if (input.evolutionStage >= 4) {
          // Radiant elevated levitation posture for Stages IV..VI
          const floatWave = Math.sin(this.time * 1.9 - 0.5) * 0.42;
          const armSpread = 2.6 + (input.evolutionStage - 4) * 0.25;
          frontHandTarget = { x: shoulderFront.x + armSpread * f, y: shoulderFront.y + 2.75 + floatWave };
          backHandTarget = { x: shoulderBack.x - armSpread * f, y: shoulderBack.y + 2.85 - floatWave };
        } else if (input.evolutionStage >= 2) {
          const floatWave = Math.sin(this.time * 2.3 - 0.6) * 0.35;
          frontHandTarget = { x: shoulderFront.x + 2.3 * f, y: shoulderFront.y + 3.2 + floatWave };
          backHandTarget = { x: shoulderBack.x - 2.2 * f, y: shoulderBack.y + 3.3 - floatWave };
        } else {
          frontHandTarget = { x: shoulderFront.x - 1.55 * f, y: shoulderFront.y + 2.1 };
          backHandTarget = { x: shoulderBack.x + 1.75 * f, y: shoulderBack.y + 2.25 };
          elbowBendFront = f === 1 ? -1 : 1;
          elbowBendBack = elbowBendFront;
        }
        frontFootTarget = { x: pelvis.x + 1.5 * f + sway * 0.3, y: pelvis.y + 3.9 };
        backFootTarget = { x: pelvis.x - 1.3 * f - sway * 0.35, y: pelvis.y + 6.1 };
        break;
      }

      case 'air_brake': {
        // Flared palms and knees forward against flight direction
        frontHandTarget = { x: shoulderFront.x + 4.6 * f, y: shoulderFront.y - 0.9 };
        backHandTarget = { x: shoulderBack.x + 3.5 * f, y: shoulderBack.y + 1.1 };
        frontFootTarget = { x: pelvis.x + 3.4 * f, y: pelvis.y + 4.6 };
        backFootTarget = { x: pelvis.x + 1.3 * f, y: pelvis.y + 5.6 };
        break;
      }

      case 'jump': {
        frontFootTarget = { x: pelvis.x + 1.9 * f, y: pelvis.y + 4.0 };
        backFootTarget = { x: pelvis.x - 1.7 * f, y: pelvis.y + 6.0 };
        frontHandTarget = { x: shoulderFront.x + 2.7 * f, y: shoulderFront.y - 2.3 };
        backHandTarget = { x: shoulderBack.x - 2.6 * f, y: shoulderBack.y + 1.6 };
        break;
      }

      case 'fall': {
        frontFootTarget = { x: pelvis.x + 1.6 * f, y: pelvis.y + 5.2 };
        backFootTarget = { x: pelvis.x - 1.9 * f, y: pelvis.y + 5.9 };
        frontHandTarget = { x: shoulderFront.x + 3.3 * f, y: shoulderFront.y - 1.4 };
        backHandTarget = { x: shoulderBack.x - 3.1 * f, y: shoulderBack.y - 1.0 };
        break;
      }

      case 'swim': {
        const kick = Math.sin(this.stridePhase);
        frontFootTarget = { x: pelvis.x - 3.2 * f, y: pelvis.y + 4.4 + kick * 1.6 };
        backFootTarget = { x: pelvis.x - 3.7 * f, y: pelvis.y + 4.4 - kick * 1.6 };
        frontHandTarget = { x: shoulderFront.x + 3.9 * f, y: shoulderFront.y + 1.0 + kick * 1.4 };
        backHandTarget = { x: shoulderBack.x + 2.3 * f, y: shoulderBack.y + 1.7 - kick * 1.4 };
        break;
      }
    }

    // Override arm targeting when actively aiming a hand-cast power (Energy Beam / Telekinesis / Gravity Well)
    if (input.aimingPower && input.aimX !== undefined && input.aimY !== undefined) {
      const adx = input.aimX - shoulderFront.x;
      const ady = input.aimY - shoulderFront.y;
      const aLen = Math.max(1e-4, Math.hypot(adx, ady));
      const ax = adx / aLen;
      const ay = ady / aLen;
      frontHandTarget = {
        x: shoulderFront.x + ax * 5.2,
        y: shoulderFront.y + ay * 5.2,
      };
      if (input.castingDualHand) {
        backHandTarget = {
          x: shoulderBack.x + ax * 4.9 - ay * 0.65 * f,
          y: shoulderBack.y + ay * 4.9 + ax * 0.65 * f,
        };
      }
    }

    const arm1 = UPPER_ARM_LEN * this.smoothScaleY;
    const arm2 = LOWER_ARM_LEN * this.smoothScaleY;
    const leg1 = THIGH_LEN * this.smoothScaleY;
    const leg2 = SHIN_LEN * this.smoothScaleY;

    const frontArm = solveTwoBoneIK(shoulderFront, frontHandTarget, arm1, arm2, elbowBendFront);
    const backArm = solveTwoBoneIK(shoulderBack, backHandTarget, arm1, arm2, elbowBendBack);
    const frontLeg = directLotusLegs
      ? { mid: { x: pelvis.x + 3.2, y: pelvis.y + 1.15 }, end: frontFootTarget }
      : solveTwoBoneIK(pelvis, frontFootTarget, leg1, leg2, kneeBendFront);
    const backLeg = directLotusLegs
      ? { mid: { x: pelvis.x - 3.2, y: pelvis.y + 1.15 }, end: backFootTarget }
      : solveTwoBoneIK(pelvis, backFootTarget, leg1, leg2, kneeBendBack);

    this.pose = {
      head,
      neck,
      pelvis,
      shoulders: [shoulderFront, shoulderBack],
      elbows: [frontArm.mid, backArm.mid],
      hands: [frontArm.end, backArm.end],
      knees: [frontLeg.mid, backLeg.mid],
      feet: [frontLeg.end, backLeg.end],
      bodyAngle,
      facing: f,
      scaleX: this.smoothScaleX,
      scaleY: this.smoothScaleY,
      poseState: state,
      alpha: 1,
    };

    // Record supersonic afterimages automatically
    if (input.supersonic || speed > 240) {
      this.afterimageTimer += safeDt;
      const interval = speed > 480 ? 0.02 : 0.035;
      if (this.afterimageTimer >= interval) {
        this.afterimageTimer = 0;
        this.recordAfterimage(0.55);
      }
    } else {
      this.afterimageTimer = 0;
    }

    return this.pose;
  }
}

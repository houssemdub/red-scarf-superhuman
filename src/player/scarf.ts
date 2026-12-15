import { getGravityAtY, type EvolutionStage } from '../types.ts';

export interface ScarfNode {
  x: number;
  y: number;
  oldX: number;
  oldY: number;
  width: number;
}

export interface MachRibbonPoint {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  maxAge: number;
  width: number;
}

export interface ScarfUpdateParams {
  anchorX: number;
  anchorY: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  windX?: number;
  windY?: number;
  chargeLevel?: number;
  stage?: EvolutionStage;
  supersonic?: boolean;
  meditating?: boolean;
  /** Mach number (speed / MACH_SPEED_THRESHOLD) when the caller already knows it. */
  mach?: number;
}

const SUBSTEPS = 3;
const CONSTRAINT_ITERS = 6;
const MACH_SPEED_THRESHOLD = 210;
const MAX_RIBBON_POINTS = 28;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export class VerletScarf {
  public static readonly NODE_COUNT = 16;
  public readonly nodeCount = VerletScarf.NODE_COUNT;
  public readonly nodes: ScarfNode[] = [];
  public readonly machRibbons: MachRibbonPoint[] = [];

  private readonly baseSegLen: number;
  public currentSegLen: number;
  /** Exponentially smoothed speed used for tension, so the ribbon never snaps. */
  private smoothSpeed = 0;
  private time = 0;
  private ribbonTimer = 0;

  constructor(startX = 0, startY = 0, baseSegLen = 1.05) {
    this.baseSegLen = baseSegLen;
    this.currentSegLen = baseSegLen;

    for (let i = 0; i < VerletScarf.NODE_COUNT; i++) {
      const t = i / (VerletScarf.NODE_COUNT - 1);
      // Crisp pixel-hero proportions: slight billow in middle, tapering cleanly to tail tip
      const width = 1.85 + Math.sin(t * Math.PI) * 0.85 - t * 0.9;
      const nx = startX - i * baseSegLen;
      const ny = startY + i * 0.1;
      this.nodes.push({
        x: nx,
        y: ny,
        oldX: nx,
        oldY: ny,
        width: Math.max(0.65, width),
      });
    }
  }

  public reset(x: number, y: number, facing: 1 | -1 = 1): void {
    const sx = Number.isFinite(x) ? x : 0;
    const sy = Number.isFinite(y) ? y : 0;
    for (let i = 0; i < this.nodes.length; i++) {
      const nx = sx - facing * i * this.baseSegLen;
      const ny = sy + i * 0.12;
      this.nodes[i].x = nx;
      this.nodes[i].y = ny;
      this.nodes[i].oldX = nx;
      this.nodes[i].oldY = ny;
    }
    this.currentSegLen = this.baseSegLen;
    this.machRibbons.length = 0;
  }

  public update(params: ScarfUpdateParams, dt: number): void {
    const safeDt = clamp(Number.isFinite(dt) ? dt : 1 / 60, 0, 0.05);
    if (safeDt <= 0) return;

    this.time += safeDt;

    const anchorX = Number.isFinite(params.anchorX) ? params.anchorX : this.nodes[0].x;
    const anchorY = Number.isFinite(params.anchorY) ? params.anchorY : this.nodes[0].y;
    const vx = Number.isFinite(params.vx) ? params.vx : 0;
    const vy = Number.isFinite(params.vy) ? params.vy : 0;
    const facing = params.facing;
    const windX = Number.isFinite(params.windX ?? 0) ? (params.windX ?? 0) : 0;
    const windY = Number.isFinite(params.windY ?? 0) ? (params.windY ?? 0) : 0;
    const chargeLevel = clamp(params.chargeLevel ?? 0, 0, 1);
    const stage = params.stage ?? 0;
    const meditating = Boolean(params.meditating);

    const speed = Math.hypot(vx, vy);
    // Smoothed speed: instantaneous velocity jitters every frame and made the ribbon
    // snap between taut and slack. Ease toward the measured value instead.
    this.smoothSpeed += (speed - this.smoothSpeed) * (1 - Math.exp(-safeDt * 9));
    // Mach number drives tension, damping and stretch continuously. Higher Mach means a
    // tauter, faster-settling ribbon; the old two-step damping table snapped 0.92 <-> 0.945.
    const mach = params.mach !== undefined && Number.isFinite(params.mach)
      ? Math.max(0, params.mach)
      : this.smoothSpeed / MACH_SPEED_THRESHOLD;
    const machNorm = clamp(mach, 0, 1.6) / 1.6;

    // Scale cleanly from baseSegLen (1.05) up to ~1.35 at supersonic speed
    const maxStretchRatio = 1.35 / 1.05 - 1; // ~0.2857
    const energyStretch = clamp(
      this.smoothSpeed * 0.00045 +
        machNorm * 0.05 +
        stage * 0.036 +
        chargeLevel * 0.055 +
        (params.supersonic ? 0.08 : 0),
      0,
      maxStretchRatio
    );
    const segLen = this.baseSegLen * (1 + energyStretch);
    this.currentSegLen = segLen;

    // If anchor teleported a massive distance in one frame, pull nodes safely into range
    const anchorJump = Math.hypot(anchorX - this.nodes[0].x, anchorY - this.nodes[0].y);
    if (anchorJump > segLen * this.nodeCount * 2.2) {
      this.reset(anchorX, anchorY, facing);
    }

    const subDt = safeDt / SUBSTEPS;
    const subDt2 = subDt * subDt;
    const damping = 0.945 - machNorm * 0.055;
    const maxStepMove = segLen * 2.5;

    const gravityScale = getGravityAtY(anchorY);
    const isZeroG = gravityScale < 0.08;
    const auraFloat = chargeLevel > 0.02 || stage > 0;
    const auraLiftStrength = chargeLevel * 290 + stage * 52;

    const prevAnchorX = this.nodes[0].x;
    const prevAnchorY = this.nodes[0].y;

    for (let s = 1; s <= SUBSTEPS; s++) {
      const frac = s / SUBSTEPS;
      const stepAx = prevAnchorX + (anchorX - prevAnchorX) * frac;
      const stepAy = prevAnchorY + (anchorY - prevAnchorY) * frac;

      // Pin collar node
      this.nodes[0].x = stepAx;
      this.nodes[0].y = stepAy;
      this.nodes[0].oldX = stepAx;
      this.nodes[0].oldY = stepAy;

      // Verlet integration on free nodes 1..15
      for (let i = 1; i < this.nodes.length; i++) {
        const n = this.nodes[i];
        const t = i / (this.nodes.length - 1);

        let dx = (n.x - n.oldX) * damping;
        let dy = (n.y - n.oldY) * damping;
        const stepDist = Math.hypot(dx, dy);
        if (stepDist > maxStepMove) {
          const inv = maxStepMove / stepDist;
          dx *= inv;
          dy *= inv;
        }

        n.oldX = n.x;
        n.oldY = n.y;

        // 1. Planetary gravity gradient (greatly reduced during serene meditation)
        const gravityY = 175 * gravityScale * (meditating ? 0.14 : 1.0);

        // 2. Aerodynamic streaming opposite player motion + idle trailing bias
        const streamScale = 0.72 + t * 0.45;
        let fx = -vx * 3.1 * streamScale + windX * (1.2 + t);
        let fy = -vy * 2.4 * streamScale + windY * (1.2 + t) + gravityY;

        if (meditating) {
          // Serene slow horizontal wave so the red scarf floats gracefully around/behind the hero
          const medWave = Math.sin(this.time * 2.0 - i * 0.42);
          const medDrift = Math.cos(this.time * 1.35 - i * 0.32);
          fx += -facing * (18 + t * 14) + medWave * (26 + t * 28);
          fy += medDrift * (16 + t * 14) - (18 + stage * 12) * (0.3 + t * 0.7);
        } else {
          // Gentle rear drape behind facing direction when nearly stationary
          if (speed < 35) {
            fx += -facing * (28 + t * 22);
          }

          // 3. Traveling cloth flutter & aerodynamic lift
          const flutterFreq = 7.5 + Math.min(18, speed * 0.04) + stage * 2.5 + chargeLevel * 6.0;
          const flutterAmp = (24 + Math.min(140, speed * 0.35) + stage * 26 + chargeLevel * 55) * (0.25 + t * 0.9);
          const wave = Math.sin(this.time * flutterFreq - i * 0.58);
          const wave2 = Math.cos(this.time * (flutterFreq * 0.63) - i * 0.37);

          if (speed > 20) {
            // Flutter perpendicular to velocity vector
            const invSpd = 1 / speed;
            const perpX = -vy * invSpd;
            const perpY = vx * invSpd;
            fx += perpX * wave * flutterAmp;
            fy += perpY * wave * flutterAmp;
            // Aerodynamic lift keeps scarf slightly elevated in horizontal flight
            fy -= Math.min(110, Math.abs(vx) * 0.32) * t;
          } else if (isZeroG) {
            // Weightless sweeping ribbons in 0G outer space
            fx += wave2 * (46 + t * 38) - facing * 14;
            fy += wave * (54 + t * 44) - 18 * t;
          } else {
            fx += wave2 * flutterAmp * 0.35;
            fy += wave * flutterAmp * 0.45;
          }
        }

        // 4. Upward anti-gravity float while charging or transformed
        if (auraFloat && !meditating) {
          fy -= auraLiftStrength * (0.4 + t * 0.85);
          fx += Math.sin(this.time * 13 - i * 0.7) * (25 + auraLiftStrength * 0.14) * t;
        }

        const nextX = n.x + dx + fx * subDt2;
        const nextY = n.y + dy + fy * subDt2;
        n.x = Number.isFinite(nextX) ? nextX : stepAx - facing * i * segLen;
        n.y = Number.isFinite(nextY) ? nextY : stepAy;
      }

      // Distance constraint relaxation
      for (let iter = 0; iter < CONSTRAINT_ITERS; iter++) {
        this.nodes[0].x = stepAx;
        this.nodes[0].y = stepAy;

        for (let i = 1; i < this.nodes.length; i++) {
          const prev = this.nodes[i - 1];
          const curr = this.nodes[i];
          const dx = curr.x - prev.x;
          const dy = curr.y - prev.y;
          const dist = Math.hypot(dx, dy);

          if (!Number.isFinite(dist) || dist < 1e-6) {
            curr.x = prev.x - facing * segLen;
            curr.y = prev.y;
            continue;
          }

          const diff = (dist - segLen) / dist;
          if (i === 1) {
            // Node 0 is pinned, apply 100% correction to node 1
            curr.x -= dx * diff;
            curr.y -= dy * diff;
          } else {
            // Forward-biased weighting keeps neck tension crisp under supersonic drag
            const wPrev = 0.25;
            const wCurr = 0.75;
            prev.x += dx * diff * wPrev;
            prev.y += dy * diff * wPrev;
            curr.x -= dx * diff * wCurr;
            curr.y -= dy * diff * wCurr;
          }
        }
      }

      // Final exact forward projection pass from root -> tail guarantees strict segment length invariant
      this.nodes[0].x = stepAx;
      this.nodes[0].y = stepAy;
      for (let i = 1; i < this.nodes.length; i++) {
        const prev = this.nodes[i - 1];
        const curr = this.nodes[i];
        const dx = curr.x - prev.x;
        const dy = curr.y - prev.y;
        const dist = Math.hypot(dx, dy);
        if (!Number.isFinite(dist) || dist < 1e-6) {
          curr.x = prev.x - facing * segLen;
          curr.y = prev.y;
        } else {
          const ratio = segLen / dist;
          curr.x = prev.x + dx * ratio;
          curr.y = prev.y + dy * ratio;
        }
      }
    }

    // Update Mach ribbon trail
    for (let i = this.machRibbons.length - 1; i >= 0; i--) {
      const r = this.machRibbons[i];
      r.age += safeDt;
      r.x += r.vx * safeDt;
      r.y += r.vy * safeDt;
      r.vx *= 0.92;
      r.vy *= 0.92;
      if (r.age >= r.maxAge) {
        this.machRibbons.splice(i, 1);
      }
    }

    const isMach = Boolean(params.supersonic) || speed >= MACH_SPEED_THRESHOLD;
    if (isMach) {
      this.ribbonTimer += safeDt;
      if (this.ribbonTimer >= 0.016) {
        this.ribbonTimer = 0;
        const tail = this.nodes[this.nodes.length - 1];
        const mid = this.nodes[Math.floor(this.nodes.length * 0.6)];
        this.machRibbons.push({
          x: tail.x,
          y: tail.y,
          vx: -vx * 0.05,
          vy: -vy * 0.05,
          age: 0,
          maxAge: 0.28 + stage * 0.06,
          width: 1.65 + stage * 0.35,
        });
        this.machRibbons.push({
          x: mid.x,
          y: mid.y,
          vx: -vx * 0.03,
          vy: -vy * 0.03,
          age: 0,
          maxAge: 0.22 + stage * 0.05,
          width: 1.3 + stage * 0.3,
        });
        while (this.machRibbons.length > MAX_RIBBON_POINTS) {
          this.machRibbons.shift();
        }
      }
    } else {
      this.ribbonTimer = 0;
    }
  }
}

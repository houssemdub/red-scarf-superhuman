import {
  EVOLUTION_STAGES,
  type EvolutionStage,
  type SandboxToolType,
  type WeatherType,
} from '../types.ts';
import {
  drawPixelCircle,
  drawPixelLine,
  drawPixelRing,
  drawPixelSprite,
  fillPixel,
} from './pixelDraw.ts';

// --- Hand-crafted Pixel-Art Wildlife Sprite Frames ---
const BIRD_FRAMES: readonly (readonly string[])[] = [
  // 0: wing-up (5x3)
  ['#...#', '.#b#.', '..#..'],
  // 1: level glide (5x3)
  ['.....', '##b##', '..#..'],
  // 2: wing-down (5x3)
  ['..#..', '.#b#.', '#...#'],
  // 3: perched (5x3)
  ['..##.', '.##b.', '..#..'],
];

const BIRD_PALETTE: Record<string, string> = {
  '#': '#0c0e14',
  b: '#1f2430',
};

const DEER_FRAMES: readonly (readonly string[])[] = [
  // 0: standing alert (7x6)
  ['....a.a', '.....#.', '.####b.', '.#####.', '.#...#.', '.#...#.'],
  // 1: grazing head-down (7x6)
  ['.......', '.......', '.####..', '.#####a', '.#..###', '.#..#.b'],
  // 2: trot stride A (7x6)
  ['....a.a', '.....#.', '.####b.', '.#####.', '#....#.', '#.....#'],
  // 3: trot stride B (7x6)
  ['....a.a', '.....#.', '.####b.', '.#####.', '..#.#..', '.#...#.'],
];

const DEER_PALETTE: Record<string, string> = {
  '#': '#0c0e14',
  a: '#3a3026',
  b: '#1d1a18',
};

const FISH_FRAMES: readonly (readonly string[])[] = [
  // 0: tail up (4x2)
  ['#.h#', '.###'],
  // 1: tail down (4x2)
  ['..h#', '####'],
];

export interface Vec2 {
  x: number;
  y: number;
}

export interface OverlayRigView {
  head: Vec2;
  neck: Vec2;
  pelvis: Vec2;
  shoulderL: Vec2;
  elbowL: Vec2;
  handL: Vec2;
  shoulderR: Vec2;
  elbowR: Vec2;
  handR: Vec2;
  hipL: Vec2;
  kneeL: Vec2;
  footL: Vec2;
  hipR: Vec2;
  kneeR: Vec2;
  footR: Vec2;
  facing?: number;
  eyeDir?: Vec2;
}

export interface OverlayScarfView {
  nodes: readonly Vec2[];
  widthBase?: number;
}

export interface OverlayAfterimage {
  x: number;
  y: number;
  alpha: number;
  rig?: OverlayRigView;
  scarf?: readonly Vec2[];
  stage?: EvolutionStage;
  color?: string;
}

export interface OverlayRingVFX {
  x: number;
  y: number;
  radius: number;
  maxRadius?: number;
  alpha: number;
  color: string;
  lineWidth?: number;
  tiltAngle?: number;
  aspect?: number;
}

export interface OverlayBeamVFX {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  width: number;
  color: string;
  coreColor?: string;
  alpha: number;
  kind?: 'heat_vision' | 'energy_beam';
}

export interface OverlayConeVFX {
  x: number;
  y: number;
  dirX: number;
  dirY: number;
  range: number;
  spread: number;
  alpha: number;
  kind: 'cryo' | 'wind';
}

export interface OverlayParticleVFX {
  x: number;
  y: number;
  vx?: number;
  vy?: number;
  size: number;
  alpha: number;
  color: string;
  kind?: 'spark' | 'dust' | 'ice' | 'wind' | 'debris' | 'ember' | 'blink';
}

export interface OverlayVFX {
  rings?: readonly OverlayRingVFX[];
  beams?: readonly OverlayBeamVFX[];
  cones?: readonly OverlayConeVFX[];
  particles?: readonly OverlayParticleVFX[];
  chargeSphere?: {
    x: number;
    y: number;
    radius: number;
    charge: number; // 0..1
    color?: string;
  } | null;
  telekinesis?: {
    active: boolean;
    x: number;
    y: number;
    radius: number;
    count: number;
    compressed: number; // 0..1 meteor compression progress
  } | null;
  gravityWell?: {
    active: boolean;
    x: number;
    y: number;
    radius: number;
    strength: number;
  } | null;
  protectiveAura?: {
    active: boolean;
    x: number;
    y: number;
    radius: number;
    intensity: number;
  } | null;
  blinkFlash?: {
    x0: number;
    y0: number;
    x1: number;
    y1: number;
    alpha: number;
  } | null;
  heatVisionActive?: boolean;
  heatVisionTarget?: Vec2 | null;
  machCone?: {
    active: boolean;
    x: number;
    y: number;
    dirX: number;
    dirY: number;
    intensity: number;
  } | null;
  lightningBolts?: readonly {
    x0: number;
    y0: number;
    x1: number;
    y1: number;
    alpha: number;
    color: string;
  }[];
  voidRift?: {
    active: boolean;
    x: number;
    y: number;
    radius: number;
    age: number;
  } | null;
  solarCharge?: {
    x: number;
    y: number;
    radius: number;
    charge: number;
  } | null;
}

export interface OverlayWildlife {
  kind: 'bird' | 'deer' | 'fish' | 'firefly' | 'sprite';
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  scale?: number;
  color?: string;
  grazing?: boolean;
  perched?: boolean;
  visible?: boolean;
}

export interface OverlaySandboxPreview {
  active: boolean;
  tool: SandboxToolType;
  worldX: number;
  worldY: number;
  startX?: number;
  startY?: number;
  dragging?: boolean;
  radius: number;
  shape: 'circle' | 'square';
  color?: string;
}

export interface OverlayRenderState {
  cameraX: number;
  cameraY: number;
  zoom: number;
  timeSec: number;
  timeOfDay: number;
  weather?: WeatherType;
  player: {
    x: number;
    y: number;
    vx: number;
    vy: number;
    speed: number;
    facing: number;
    flying: boolean;
    meditating?: boolean;
    stage: EvolutionStage;
    powerOutput: number;
    rig: OverlayRigView;
    scarf: OverlayScarfView;
    afterimages?: readonly OverlayAfterimage[];
    showAfterimages?: boolean;
  };
  vfx?: OverlayVFX;
  wildlife?: readonly OverlayWildlife[];
  sandbox?: OverlaySandboxPreview | null;
}

interface FlightRibbonSample {
  x: number;
  y: number;
  vx: number;
  vy: number;
  speed: number;
  born: number;
}

export class OverlayRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private width = 1;
  private height = 1;
  private dpr = 1;

  // Lightweight rolling history for aerodynamic Mach/airflow ribbons behind hero
  private readonly flightTrail: FlightRibbonSample[] = [];
  private lastTrailTime = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) throw new Error('OverlayRenderer requires 2D canvas context');
    this.ctx = ctx;
  }

  public resize(w: number, h: number, dpr = window.devicePixelRatio || 1): void {
    this.dpr = Math.min(2, Math.max(1, dpr));
    this.width = Math.max(1, Math.floor(w));
    this.height = Math.max(1, Math.floor(h));
    const cw = Math.floor(this.width * this.dpr);
    const ch = Math.floor(this.height * this.dpr);
    if (this.canvas.width !== cw) this.canvas.width = cw;
    if (this.canvas.height !== ch) this.canvas.height = ch;
  }

  public render(state: OverlayRenderState): void {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, this.width, this.height);

    this.updateFlightTrail(state);

    // Subtle weather streaks in screen space behind hero
    if (state.weather && state.weather !== 'clear') {
      this.drawWeatherOverlay(ctx, state.weather, state.timeSec, state.cameraX, state.cameraY);
    }

    // World-to-screen transform
    ctx.save();
    ctx.translate(this.width * 0.5, this.height * 0.5);
    ctx.scale(state.zoom, state.zoom);
    ctx.translate(-state.cameraX, -state.cameraY);
    ctx.imageSmoothingEnabled = false;

    // 1. Tiny animated pixel-art wildlife sprites
    if (state.wildlife && state.wildlife.length > 0) {
      this.drawWildlife(ctx, state.wildlife, state.timeSec);
    }

    // 2. Gravity well & telekinesis backdrop fields
    if (state.vfx?.gravityWell?.active) {
      this.drawGravityWell(ctx, state.vfx.gravityWell, state.timeSec);
    }
    if (state.vfx?.telekinesis?.active) {
      this.drawTelekinesis(ctx, state.vfx.telekinesis, state.timeSec);
    }

    // 3. Pixel-art aerodynamic airflow streaks behind hero & scarf
    this.drawAerodynamicWake(ctx, state);

    // 4. Pixel-rasterized afterimages (supersonic flight / Blink Dash)
    if (state.player.showAfterimages !== false && state.player.afterimages && state.player.afterimages.length > 0) {
      this.drawAfterimages(ctx, state.player.afterimages, state.player.stage);
    }

    // 5. Transformation Auras behind protagonist
    if (state.player.stage > 0) {
      this.drawTransformationAura(ctx, state.player, state.timeSec);
    }

    // 5b. Calm Meditation Pose breath halo & rising pixel motes
    if (state.player.meditating) {
      this.drawMeditationVisual(ctx, state.player, state.timeSec);
    }

    // 6. Protective Aura bubble (back layer)
    if (state.vfx?.protectiveAura?.active) {
      this.drawProtectiveAura(ctx, state.vfx.protectiveAura, state.player.stage, state.timeSec);
    }

    // 7. True Pixel-Art 16-node Crimson Red Scarf
    this.drawRedScarf(ctx, state.player.scarf, state.player.stage, state.player.speed, state.timeSec);

    // 8. True Pixel-Art Stickman Hero
    this.drawStickmanRig(
      ctx,
      state.player.rig,
      state.player.stage,
      Boolean(state.vfx?.heatVisionActive),
      state.vfx?.heatVisionTarget ?? null,
      state.timeSec
    );

    // 9. Mach Cone & Head/Shoulder Pixel Air-Vortex Streaks
    this.drawHeroAirVortexAndMachCone(ctx, state);

    // 10. Active Power VFX (beams, charge sphere, cones, shockwave rings, blink flash, particles)
    if (state.vfx) {
      this.drawPowerVFX(ctx, state.vfx, state.player, state.timeSec);
    }

    // 11. Sandbox brush / geometry preview & Cell Inspector crosshair
    if (state.sandbox?.active) {
      this.drawSandboxPreview(ctx, state.sandbox, state.zoom, state.timeSec);
    }

    ctx.restore();

    // 12. Screen-space supersonic speed lines when flying very fast
    if (state.player.speed > 260) {
      this.drawScreenSpeedLines(ctx, state.player, state.timeSec);
    }
  }

  private updateFlightTrail(state: OverlayRenderState): void {
    const p = state.player;
    const now = state.timeSec;

    if (now - this.lastTrailTime >= 0.016) {
      this.lastTrailTime = now;
      if (p.speed > 55) {
        this.flightTrail.push({
          x: p.rig.pelvis.x,
          y: p.rig.pelvis.y,
          vx: p.vx,
          vy: p.vy,
          speed: p.speed,
          born: now,
        });
        if (this.flightTrail.length > 26) {
          this.flightTrail.shift();
        }
      }
    }

    // Prune expired samples (> 0.42s)
    while (this.flightTrail.length > 0 && now - this.flightTrail[0].born > 0.42) {
      this.flightTrail.shift();
    }
  }

  private drawAerodynamicWake(ctx: CanvasRenderingContext2D, state: OverlayRenderState): void {
    const trail = this.flightTrail;
    if (trail.length < 2) return;

    const now = state.timeSec;
    const p = state.player;
    const stageMeta = EVOLUTION_STAGES[p.stage];
    const isDay = Math.sin((state.timeOfDay - 0.25) * Math.PI * 2) > -0.15;
    const intensity = Math.min(1, Math.max(0, (p.speed - 50) / 220));
    if (intensity <= 0.02) return;

    ctx.save();

    // Crisp 1px pixel airflow streaks streaming behind the hero and scarf
    const offsets = [-4.0, -1.5, 2.0, 4.5];
    for (let k = 0; k < offsets.length; k++) {
      const off = offsets[k];
      const baseAlpha = (k === 1 || k === 2 ? 0.44 : 0.28) * intensity;

      for (let i = 1; i < trail.length; i++) {
        const s0 = trail[i - 1];
        const s1 = trail[i];
        const age = (now - s1.born) / 0.42;
        if (age >= 1) continue;

        const len0 = Math.hypot(s0.vx, s0.vy) || 1;
        const nx0 = -s0.vy / len0;
        const ny0 = s0.vx / len0;
        const len1 = Math.hypot(s1.vx, s1.vy) || 1;
        const nx1 = -s1.vy / len1;
        const ny1 = s1.vx / len1;

        const age0 = Math.min(1, (now - s0.born) / 0.42);
        const spread0 = off * (1 + age0 * 1.15);
        const spread1 = off * (1 + age * 1.15);
        const fade = (1 - age) * baseAlpha;
        if (fade <= 0.04) continue;

        const col =
          p.stage >= 2
            ? stageMeta.secondaryColor
            : isDay
              ? `rgba(218, 226, 236, ${fade.toFixed(3)})`
              : `rgba(232, 242, 255, ${(fade * 1.1).toFixed(3)})`;

        ctx.globalAlpha = p.stage >= 2 ? fade * 0.85 : 1;
        drawPixelLine(
          ctx,
          s0.x + nx0 * spread0,
          s0.y + ny0 * spread0,
          s1.x + nx1 * spread1,
          s1.y + ny1 * spread1,
          1,
          col
        );
      }
    }

    ctx.restore();
  }

  private drawHeroAirVortexAndMachCone(ctx: CanvasRenderingContext2D, state: OverlayRenderState): void {
    const p = state.player;
    const speed = p.speed;
    if (speed < 85 && !state.vfx?.machCone?.active) return;

    const dirX = state.vfx?.machCone?.active ? state.vfx.machCone.dirX : p.vx / (speed || 1);
    const dirY = state.vfx?.machCone?.active ? state.vfx.machCone.dirY : p.vy / (speed || 1);
    const nx = -dirY;
    const ny = dirX;
    const intensity = state.vfx?.machCone?.active
      ? state.vfx.machCone.intensity
      : Math.min(1, (speed - 85) / 240);
    const head = p.rig.head;
    const isDay = Math.sin((state.timeOfDay - 0.25) * Math.PI * 2) > -0.15;

    ctx.save();

    // Crisp 1px pixel airflow streaks whipping off head & shoulders
    const streakCol = isDay
      ? `rgba(228, 234, 242, ${(0.38 + intensity * 0.42).toFixed(3)})`
      : `rgba(242, 248, 255, ${(0.45 + intensity * 0.45).toFixed(3)})`;
    const streakDim = isDay
      ? `rgba(170, 182, 198, ${(0.24 + intensity * 0.28).toFixed(3)})`
      : `rgba(200, 224, 255, ${(0.28 + intensity * 0.3).toFixed(3)})`;

    const streakLen = 8 + intensity * 12;
    for (let side = -1; side <= 1; side += 2) {
      const sx = head.x + dirX * 2 + nx * side * 3;
      const sy = head.y + dirY * 2 + ny * side * 3;
      const ex = sx - dirX * streakLen + nx * side * (1.5 + intensity * 1.5);
      const ey = sy - dirY * streakLen + ny * side * (1.5 + intensity * 1.5);
      drawPixelLine(ctx, sx, sy, ex, ey, 1, streakCol);

      const sx2 = p.rig.pelvis.x + nx * side * 5;
      const sy2 = p.rig.pelvis.y + ny * side * 5;
      const ex2 = sx2 - dirX * (streakLen * 1.25) + nx * side * 2;
      const ey2 = sy2 - dirY * (streakLen * 1.25) + ny * side * 2;
      drawPixelLine(ctx, sx2, sy2, ex2, ey2, 1, streakDim);
    }

    // Supersonic Mach Vapor Cone when exceeding high velocity
    if (intensity > 0.35 || state.vfx?.machCone?.active) {
      const angle = Math.atan2(dirY, dirX);
      const coneAlpha = Math.min(0.58, (intensity - 0.25) * 0.8);
      const coneLen = 16 + intensity * 15;
      const coneHalf = 8 + intensity * 7;

      ctx.translate(head.x + dirX * 3.5, head.y + dirY * 3.5);
      ctx.rotate(angle);

      const grad = ctx.createLinearGradient(5, 0, -coneLen, 0);
      grad.addColorStop(0, `rgba(255, 255, 255, ${(coneAlpha * 0.88).toFixed(3)})`);
      grad.addColorStop(0.55, `rgba(215, 238, 255, ${(coneAlpha * 0.36).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(215, 238, 255, 0)');

      ctx.beginPath();
      ctx.moveTo(5, 0);
      ctx.lineTo(-coneLen, -coneHalf);
      ctx.quadraticCurveTo(-coneLen * 0.68, 0, -coneLen, coneHalf);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();
    }

    ctx.restore();
  }

  private drawAfterimages(
    ctx: CanvasRenderingContext2D,
    afterimages: readonly OverlayAfterimage[],
    currentStage: EvolutionStage
  ): void {
    for (let i = 0; i < afterimages.length; i++) {
      const ghost = afterimages[i];
      if (ghost.alpha <= 0.02) continue;
      const stage = ghost.stage ?? currentStage;
      const stageMeta = EVOLUTION_STAGES[stage];

      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(0.5, ghost.alpha * 0.45));

      if (ghost.scarf && ghost.scarf.length >= 2) {
        const scarfCol = stage > 0 ? stageMeta.auraColor : '#ba121b';
        for (let s = 0; s < ghost.scarf.length - 1; s++) {
          drawPixelLine(
            ctx,
            ghost.scarf[s].x,
            ghost.scarf[s].y,
            ghost.scarf[s + 1].x,
            ghost.scarf[s + 1].y,
            1,
            scarfCol
          );
        }
      }

      const bodyCol = ghost.color ?? (stage > 0 ? stageMeta.auraColor : '#1a1e2b');
      if (ghost.rig) {
        this.drawPixelRigSolid(ctx, ghost.rig, bodyCol, bodyCol);
      } else {
        drawPixelCircle(ctx, ghost.x, ghost.y - 6, 2, bodyCol);
      }

      ctx.restore();
    }
  }

  private drawMeditationVisual(
    ctx: CanvasRenderingContext2D,
    player: OverlayRenderState['player'],
    timeSec: number
  ): void {
    const cx = (player.rig.neck.x + player.rig.pelvis.x) * 0.5;
    const cy = (player.rig.neck.y + player.rig.pelvis.y) * 0.5;
    const breath = 0.5 + 0.5 * Math.sin(timeSec * 2.1);

    ctx.save();

    // Faint pulsing pixel breath ring around meditating hero
    const outerR = 8 + Math.round(breath * 2);
    ctx.globalAlpha = 0.22 + breath * 0.22;
    drawPixelRing(ctx, cx, cy, outerR, '#f6ebd0');

    if (breath > 0.35) {
      ctx.globalAlpha = (breath - 0.35) * 0.24;
      drawPixelRing(ctx, cx, cy, Math.max(5, outerR - 3), '#fff8e3');
    }

    // Calm rising 1x1 pale gold/white pixel motes
    const moteCount = 8;
    for (let i = 0; i < moteCount; i++) {
      const life = (timeSec * 0.42 + i / moteCount) % 1;
      const sway = Math.sin(timeSec * 1.6 + i * 2.1) * 2.2;
      const baseX = cx + ((i % 4) - 1.5) * 4.2 + sway;
      const baseY = cy + 6 - life * 18;
      const fade = Math.sin(life * Math.PI);
      if (fade <= 0.08) continue;
      ctx.globalAlpha = fade * 0.72;
      fillPixel(ctx, baseX, baseY, i % 2 === 0 ? '#fff6d6' : '#ffe394');
    }

    ctx.restore();
  }

  private drawTransformationAura(
    ctx: CanvasRenderingContext2D,
    player: OverlayRenderState['player'],
    timeSec: number
  ): void {
    const cx = Math.floor((player.rig.neck.x + player.rig.pelvis.x) * 0.5);
    const cy = Math.floor((player.rig.neck.y + player.rig.pelvis.y) * 0.5);
    const powerScale = 0.85 + (player.powerOutput / 100) * 0.45;
    const stage = player.stage;

    ctx.save();
    ctx.translate(cx, cy);

    if (stage === 1) {
      // Stage 1 (Awakened Surge): golden-amber flickering flame aura + rising gold 1px pixel sparks
      const r = 18 * powerScale;
      const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, r * 1.45);
      glow.addColorStop(0, 'rgba(255, 240, 160, 0.55)');
      glow.addColorStop(0.45, 'rgba(255, 175, 40, 0.34)');
      glow.addColorStop(1, 'rgba(255, 130, 10, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.45, 0, Math.PI * 2);
      ctx.fill();

      // Flickering upward flame tongues
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 7; i++) {
        const angle = (i / 7) * Math.PI * 2 + Math.sin(timeSec * 8 + i) * 0.2;
        const baseX = Math.cos(angle) * 6.5;
        const baseY = Math.sin(angle) * 8.5;
        const flameH = (11 + 6 * Math.sin(timeSec * 17 + i * 2.3)) * powerScale;
        ctx.beginPath();
        ctx.moveTo(baseX - 2.6, baseY + 2);
        ctx.quadraticCurveTo(
          baseX + Math.sin(timeSec * 14 + i) * 3.5,
          baseY - flameH * 0.55,
          baseX * 0.55,
          baseY - flameH
        );
        ctx.quadraticCurveTo(baseX + 2.8, baseY - flameH * 0.4, baseX + 2.6, baseY + 2);
        ctx.closePath();
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 188, 46, 0.36)' : 'rgba(255, 242, 166, 0.28)';
        ctx.fill();
      }

      // Rising gold 1px pixel sparks
      for (let i = 0; i < 12; i++) {
        const life = (timeSec * 1.65 + i * 0.17) % 1;
        const sx = Math.sin(i * 4.7 + timeSec * 3.2) * 11 * powerScale;
        const sy = 10 - life * 32 * powerScale;
        const alpha = (1 - life) * 0.95;
        if (alpha <= 0.08) continue;
        ctx.globalAlpha = alpha;
        fillPixel(ctx, sx, sy, i % 3 === 0 ? '#fff7c2' : '#ffbf38');
      }
      ctx.globalAlpha = 1;
    } else if (stage === 2) {
      // Stage 2 (Voltaic Tempest): surging electric emerald-cyan plasma aura + jagged branching cyan lightning pixel arcs
      const r = 21 * powerScale;
      const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, r * 1.5);
      glow.addColorStop(0, 'rgba(205, 255, 245, 0.62)');
      glow.addColorStop(0.36, 'rgba(46, 242, 201, 0.44)');
      glow.addColorStop(0.72, 'rgba(18, 175, 196, 0.18)');
      glow.addColorStop(1, 'rgba(18, 175, 196, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalCompositeOperation = 'lighter';
      // Surging electric plasma pixel ring pulse
      const ringR = Math.round((11 + Math.sin(timeSec * 16) * 2) * powerScale);
      ctx.globalAlpha = 0.45;
      drawPixelRing(ctx, 0, -1, ringR, '#2ef2c9');
      ctx.globalAlpha = 1;

      // Jagged branching cyan lightning pixel arcs around body
      const arcSeed = Math.floor(timeSec * 22);
      for (let aIdx = 0; aIdx < 5; aIdx++) {
        const startA = ((arcSeed * 1.37 + aIdx * 1.26) % (Math.PI * 2));
        let lx = Math.cos(startA) * 5;
        let ly = Math.sin(startA) * 7;
        for (let seg = 1; seg <= 4; seg++) {
          const sa = startA + seg * 0.42 * (aIdx % 2 === 0 ? 1 : -1);
          const dist = (5.5 + seg * 3.8) * powerScale;
          const jx = Math.sin(arcSeed * 7 + seg * 13 + aIdx * 5) * 3.2;
          const jy = Math.cos(arcSeed * 11 + seg * 9 + aIdx * 3) * 3.2;
          const nx = Math.cos(sa) * dist + jx;
          const ny = Math.sin(sa) * dist + jy;
          drawPixelLine(ctx, lx, ly, nx, ny, 1, seg % 2 === 0 ? '#e6fffb' : '#2ef2c9');

          // Branching offshoot on mid-segment
          if (seg === 2 && (arcSeed + aIdx) % 2 === 0) {
            const ba = sa + (aIdx % 2 === 0 ? 0.75 : -0.75);
            const bx = nx + Math.cos(ba) * 6 * powerScale;
            const by = ny + Math.sin(ba) * 6 * powerScale;
            drawPixelLine(ctx, nx, ny, bx, by, 1, '#6ef7ff');
          }
          lx = nx;
          ly = ny;
        }
      }

      // Orbiting electric plasma sparks
      for (let i = 0; i < 8; i++) {
        const a = timeSec * 4.5 + (i / 8) * Math.PI * 2;
        const rad = (9 + ((i * 3) % 7)) * powerScale;
        fillPixel(ctx, Math.cos(a) * rad, Math.sin(a) * rad * 1.15, i % 2 === 0 ? '#d6fff6' : '#2ef2c9');
      }
    } else if (stage === 3) {
      // Stage 3 (Crimson Overdrive): blazing jagged crimson-white volcanic aura + static crimson arcs
      const r = 24 * powerScale;
      const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, r * 1.55);
      glow.addColorStop(0, 'rgba(255, 228, 232, 0.68)');
      glow.addColorStop(0.35, 'rgba(255, 36, 54, 0.5)');
      glow.addColorStop(0.72, 'rgba(180, 12, 30, 0.24)');
      glow.addColorStop(1, 'rgba(180, 12, 30, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.55, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalCompositeOperation = 'lighter';
      // Jagged oscillating volcanic energy shell
      const spikes = 16;
      ctx.beginPath();
      for (let i = 0; i <= spikes; i++) {
        const a = (i / spikes) * Math.PI * 2;
        const jitter = 0.72 + 0.52 * Math.abs(Math.sin(timeSec * 22 + i * 3.1));
        const rad = (i % 2 === 0 ? 16 : 9.8) * jitter * powerScale;
        const px = Math.cos(a) * rad * 0.9;
        const py = Math.sin(a) * rad * 1.25 - 2;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.strokeStyle = 'rgba(255, 70, 88, 0.78)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 34, 52, 0.2)';
      ctx.fill();

      // Static crimson pixel arcs
      const arcSeed = Math.floor(timeSec * 24);
      for (let aIdx = 0; aIdx < 5; aIdx++) {
        const startA = ((arcSeed * 1.7 + aIdx * 1.25) % (Math.PI * 2));
        let lx = Math.cos(startA) * 5;
        let ly = Math.sin(startA) * 7;
        for (let seg = 1; seg <= 4; seg++) {
          const sa = startA + seg * 0.45 * (aIdx % 2 === 0 ? 1 : -1);
          const dist = (5 + seg * 4.3) * powerScale;
          const jx = Math.sin(arcSeed * 7 + seg * 11 + aIdx * 5) * 3.4;
          const jy = Math.cos(arcSeed * 9 + seg * 13 + aIdx * 3) * 3.4;
          const nx = Math.cos(sa) * dist + jx;
          const ny = Math.sin(sa) * dist + jy;
          drawPixelLine(ctx, lx, ly, nx, ny, 1, aIdx % 2 === 0 ? '#ffe8ec' : '#ff3044');
          lx = nx;
          ly = ny;
        }
      }

      // Volcanic crimson embers
      for (let i = 0; i < 10; i++) {
        const life = (timeSec * 1.9 + i * 0.13) % 1;
        const sx = Math.sin(i * 5.3 + timeSec * 4) * 14 * powerScale;
        const sy = 12 - life * 36 * powerScale;
        ctx.globalAlpha = (1 - life) * 0.9;
        fillPixel(ctx, sx, sy, i % 2 === 0 ? '#ffd4d8' : '#ff2436');
      }
      ctx.globalAlpha = 1;
    } else if (stage === 4) {
      // Stage 4 (Solar Corona): radiant molten gold-orange corona halo + orbiting solar ember rings & pulsing heat shimmer
      const pulse = 1 + 0.08 * Math.sin(timeSec * 9.5);
      const r = 26 * powerScale * pulse;
      const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, r * 1.55);
      glow.addColorStop(0, 'rgba(255, 250, 210, 0.78)');
      glow.addColorStop(0.32, 'rgba(255, 160, 32, 0.5)');
      glow.addColorStop(0.68, 'rgba(255, 92, 12, 0.22)');
      glow.addColorStop(1, 'rgba(255, 70, 0, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.55, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalCompositeOperation = 'lighter';
      // Pulsing solar corona halo ring & heat shimmer wave
      const haloR = Math.round(14 * powerScale * pulse);
      ctx.globalAlpha = 0.65;
      drawPixelRing(ctx, 0, -1, haloR, '#ffc954');
      const shimmerLife = (timeSec * 1.15) % 1;
      const shimmerR = Math.round((11 + shimmerLife * 14) * powerScale);
      ctx.globalAlpha = (1 - shimmerLife) * 0.35;
      drawPixelRing(ctx, 0, -1, shimmerR, '#ff8c1a');
      ctx.globalAlpha = 1;

      // Corona flare spikes
      const rayCount = 10;
      for (let i = 0; i < rayCount; i++) {
        const a = (i / rayCount) * Math.PI * 2 + timeSec * 0.9;
        const inner = 11 * powerScale;
        const outer = (16 + 4.5 * Math.sin(timeSec * 11 + i * 1.9)) * powerScale;
        drawPixelLine(
          ctx,
          Math.cos(a) * inner,
          Math.sin(a) * inner - 1,
          Math.cos(a) * outer,
          Math.sin(a) * outer - 1,
          1,
          i % 2 === 0 ? '#ffe49e' : '#ff8c1a'
        );
      }

      // Orbiting solar ember rings
      for (let ring = 0; ring < 2; ring++) {
        const tilt = ring === 0 ? 0.38 : -0.46;
        const cosT = Math.cos(tilt);
        const sinT = Math.sin(tilt);
        const rx = (18 + ring * 4) * powerScale;
        const ry = (6.5 + ring * 1.5) * powerScale;
        const dir = ring === 0 ? 1 : -1;
        for (let k = 0; k < 10; k++) {
          const a = timeSec * (2.6 + ring * 0.7) * dir + (k / 10) * Math.PI * 2;
          const ex = Math.cos(a) * rx;
          const ey = Math.sin(a) * ry;
          const px = ex * cosT - ey * sinT;
          const py = ex * sinT + ey * cosT - 1;
          fillPixel(ctx, px, py, k % 2 === 0 ? '#fff2b8' : '#ff7b14');
        }
      }
    } else if (stage === 5) {
      // Stage 5 (Void Eclipse): dark obsidian singularity ring + deep violet-magenta gravitational lensing arcs & inward-drifting dark/violet motes
      const r = 27 * powerScale;
      const glow = ctx.createRadialGradient(0, 0, 3, 0, 0, r * 1.5);
      glow.addColorStop(0, 'rgba(6, 2, 14, 0.76)');
      glow.addColorStop(0.38, 'rgba(130, 42, 235, 0.42)');
      glow.addColorStop(0.72, 'rgba(195, 50, 220, 0.16)');
      glow.addColorStop(1, 'rgba(120, 20, 180, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.5, 0, Math.PI * 2);
      ctx.fill();

      // Dark obsidian singularity ring around body
      const eclipseR = Math.round(13 * powerScale);
      drawPixelRing(ctx, 0, -1, eclipseR, '#08040f');
      drawPixelRing(ctx, 0, -1, eclipseR + 1, '#9d42ff');

      // Deep violet-magenta gravitational lensing arcs
      ctx.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 4; k++) {
        const baseA = timeSec * (k % 2 === 0 ? 2.1 : -1.7) + (k * Math.PI) / 2;
        const arcR = (15.5 + (k % 2) * 4.5) * powerScale;
        const steps = 10;
        let prevX = Math.cos(baseA) * arcR;
        let prevY = Math.sin(baseA) * arcR * 1.1 - 1;
        const col = k % 2 === 0 ? '#e052ff' : '#a64dff';
        for (let s = 1; s <= steps; s++) {
          const a = baseA + (s / steps) * 1.05;
          const nx = Math.cos(a) * arcR;
          const ny = Math.sin(a) * arcR * 1.1 - 1;
          drawPixelLine(ctx, prevX, prevY, nx, ny, 1, s === steps >> 1 ? '#f2d4ff' : col);
          prevX = nx;
          prevY = ny;
        }
      }

      // Inward-drifting dark/violet pixel motes
      ctx.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 14; i++) {
        const life = (timeSec * 1.1 + i / 14) % 1;
        const a = i * 2.39996 + life * 1.6;
        const dist = (24 - life * 18) * powerScale;
        const mx = Math.cos(a) * dist;
        const my = Math.sin(a) * dist * 1.1 - 1;
        ctx.globalAlpha = Math.sin(life * Math.PI) * 0.92;
        const col = i % 3 === 0 ? '#090412' : i % 3 === 1 ? '#b966ff' : '#eb6eff';
        fillPixel(ctx, mx, my, col);
      }
      ctx.globalAlpha = 1;
    } else if (stage === 6) {
      // Stage 6 (Ascended Luminescence): calm radiant silver-white & electric-blue mist + rotating crystalline elliptical rings
      const r = 30 * powerScale;
      const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, r * 1.6);
      glow.addColorStop(0, 'rgba(248, 253, 255, 0.84)');
      glow.addColorStop(0.32, 'rgba(155, 222, 255, 0.46)');
      glow.addColorStop(0.68, 'rgba(92, 168, 255, 0.18)');
      glow.addColorStop(1, 'rgba(80, 150, 255, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.6, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalCompositeOperation = 'lighter';
      // Serene rotating crystalline elliptical rings
      for (let k = 0; k < 3; k++) {
        ctx.save();
        ctx.rotate(timeSec * (k === 0 ? 0.85 : k === 1 ? -0.65 : 0.45) + k * 1.05);
        ctx.scale(1, k === 2 ? 0.3 : 0.44);
        ctx.beginPath();
        ctx.arc(0, 0, (17 + k * 5.2) * powerScale, 0, Math.PI * 2);
        ctx.strokeStyle =
          k === 0
            ? 'rgba(240, 250, 255, 0.78)'
            : k === 1
              ? 'rgba(102, 184, 255, 0.62)'
              : 'rgba(212, 240, 255, 0.48)';
        ctx.lineWidth = 0.95;
        ctx.stroke();
        ctx.restore();
      }

      // Floating luminous silver-white & cyan crystalline pixel motes
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2 + timeSec * 0.72;
        const rad = (12 + 8 * Math.sin(timeSec * 2.1 + i * 1.3)) * powerScale;
        const mx = Math.cos(a) * rad;
        const my = Math.sin(a) * rad * 1.15 - Math.sin(timeSec * 1.5 + i) * 3;
        fillPixel(ctx, mx, my, i % 3 === 0 ? '#ffffff' : i % 3 === 1 ? '#d4f0ff' : '#66b8ff');
      }
    }

    ctx.restore();
  }

  private drawRedScarf(
    ctx: CanvasRenderingContext2D,
    scarf: OverlayScarfView,
    stage: EvolutionStage,
    speed: number,
    timeSec: number
  ): void {
    const nodes = scarf.nodes;
    const n = nodes ? nodes.length : 0;
    if (n < 2) return;

    const stageMeta = EVOLUTION_STAGES[stage];
    const brightEdge = stage === 3 ? '#ff4250' : '#e31c25';
    const coreCrimson = stage === 3 ? '#e61c2b' : '#ba121b';
    const shadowFold = stage === 3 ? '#8f0a16' : '#780910';
    const stageRim = stage > 0 ? stageMeta.secondaryColor : null;

    // Stage 3 (Crimson Overdrive): incandescent red scarf outer glow
    if (stage === 3) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.42 + 0.14 * Math.sin(timeSec * 20);
      for (let i = 0; i < n - 1; i++) {
        const a = nodes[i];
        const b = nodes[i + 1];
        drawPixelLine(ctx, a.x, a.y - 1, b.x, b.y - 1, 2, '#ff2436');
        drawPixelLine(ctx, a.x, a.y + 1, b.x, b.y + 1, 1, '#ff5c6a');
      }
      ctx.restore();
    }

    // 3-pass integer pixel rasterization across the 16 Verlet nodes:
    // Pass 1: lower shadow fold (#780910) along neck/body
    for (let i = 0; i < n - 1; i++) {
      const t = i / (n - 1);
      if (t >= 0.72) break;
      const a = nodes[i];
      const b = nodes[i + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      let nx = -dy / len;
      let ny = dx / len;
      // Keep top-edge normal pointing upward (negative Y) when mostly horizontal
      if (ny > 0 || (Math.abs(ny) < 0.1 && nx < 0)) {
        nx = -nx;
        ny = -ny;
      }
      drawPixelLine(ctx, a.x - nx, a.y - ny, b.x - nx, b.y - ny, 1, shadowFold);
    }

    // Pass 2: core crimson body tapering from 2px near neck/mid to 1px toward tail
    for (let i = 0; i < n - 1; i++) {
      const t = i / (n - 1);
      const a = nodes[i];
      const b = nodes[i + 1];
      const thick: 1 | 2 = t < 0.58 ? 2 : 1;
      drawPixelLine(ctx, a.x, a.y, b.x, b.y, thick, coreCrimson);
    }

    // Pass 3: top bright crimson edge (#e31c25) + optional 1px stage-color rim
    for (let i = 0; i < n - 1; i++) {
      const t = i / (n - 1);
      if (t >= 0.84) break;
      const a = nodes[i];
      const b = nodes[i + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      let nx = -dy / len;
      let ny = dx / len;
      if (ny > 0 || (Math.abs(ny) < 0.1 && nx < 0)) {
        nx = -nx;
        ny = -ny;
      }
      drawPixelLine(ctx, a.x + nx * 0.85, a.y + ny * 0.85, b.x + nx * 0.85, b.y + ny * 0.85, 1, brightEdge);

      if (stageRim && t < 0.72) {
        fillPixel(ctx, a.x + nx * 1.7, a.y + ny * 1.7, stageRim);
      }
    }

    // Crisp forked / notched 1px pixel tail tip
    const tail = nodes[n - 1];
    const prev = nodes[n - 2];
    const tdx = tail.x - prev.x;
    const tdy = tail.y - prev.y;
    const tlen = Math.hypot(tdx, tdy) || 1;
    const ux = tdx / tlen;
    const uy = tdy / tlen;
    const pnx = -uy;
    const pny = ux;
    fillPixel(ctx, tail.x + ux + pnx, tail.y + uy + pny, brightEdge);
    fillPixel(ctx, tail.x + ux - pnx, tail.y + uy - pny, shadowFold);

    // Crisp 1px pixel airflow streaks whipping off the scarf tail at high speed
    if (speed > 130) {
      const streakLen = 3 + Math.min(8, (speed - 130) * 0.03) + Math.sin(timeSec * 22) * 1.2;
      const streakCol = stage > 0 ? stageMeta.secondaryColor : 'rgba(235, 240, 248, 0.72)';
      drawPixelLine(
        ctx,
        tail.x + ux,
        tail.y + uy,
        tail.x + ux * (1 + streakLen),
        tail.y + uy * (1 + streakLen),
        1,
        streakCol
      );
    }
  }

  private drawStickmanRig(
    ctx: CanvasRenderingContext2D,
    rig: OverlayRigView,
    stage: EvolutionStage,
    heatVisionActive: boolean,
    heatVisionTarget: Vec2 | null,
    timeSec: number
  ): void {
    const stageMeta = EVOLUTION_STAGES[stage];
    const facing = rig.facing ?? 1;

    // Crisp 1px stage-color pixel rim highlight when transformed (stage > 0)
    if (stage > 0) {
      const rimCol = stage === 5 ? stageMeta.auraColor : stageMeta.secondaryColor;
      const ox = -Math.sign(facing || 1);
      drawPixelLine(ctx, rig.neck.x + ox, rig.neck.y, rig.pelvis.x + ox, rig.pelvis.y, 1, rimCol);
      drawPixelLine(ctx, rig.shoulderR.x + ox, rig.shoulderR.y, rig.elbowR.x + ox, rig.elbowR.y, 1, rimCol);
      drawPixelLine(ctx, rig.elbowR.x + ox, rig.elbowR.y, rig.handR.x + ox, rig.handR.y, 1, rimCol);
      drawPixelLine(ctx, rig.hipR.x + ox, rig.hipR.y, rig.kneeR.x + ox, rig.kneeR.y, 1, rimCol);
      drawPixelLine(ctx, rig.kneeR.x + ox, rig.kneeR.y, rig.footR.x + ox, rig.footR.y, 1, rimCol);
      drawPixelRing(ctx, rig.head.x, rig.head.y, 3, rimCol);
    }

    // Main pixel-art stickman silhouette with subtle 1-step depth shade on back limbs
    this.drawPixelRigSolid(ctx, rig, '#06070b', '#12141c');

    // Crisp 1x1 pixel eyes + 1px neighbor glow during Heat Vision or Stage 6 (Ascended Luminescence)
    if (heatVisionActive || stage === 6) {
      let ex = rig.eyeDir?.x ?? facing;
      let ey = rig.eyeDir?.y ?? 0;
      if (heatVisionTarget) {
        const dx = heatVisionTarget.x - rig.head.x;
        const dy = heatVisionTarget.y - rig.head.y;
        const l = Math.hypot(dx, dy) || 1;
        ex = dx / l;
        ey = dy / l;
      }
      const eyeX = Math.floor(rig.head.x + ex * 1.4);
      const eyeY = Math.floor(rig.head.y + ey * 1.1 - 0.4);
      const glowCol = heatVisionActive
        ? '#ff382e'
        : Math.sin(timeSec * 5) > 0
          ? '#66d9ff'
          : '#8ce6ff';

      // 1px cross neighbor glow pixels
      fillPixel(ctx, eyeX - 1, eyeY, glowCol);
      fillPixel(ctx, eyeX + 1, eyeY, glowCol);
      fillPixel(ctx, eyeX, eyeY - 1, glowCol);
      fillPixel(ctx, eyeX, eyeY + 1, glowCol);
      // Crisp 1x1 white core eye pixel
      fillPixel(ctx, eyeX, eyeY, '#ffffff');
    }
  }

  private drawPixelRigSolid(
    ctx: CanvasRenderingContext2D,
    rig: OverlayRigView,
    frontColor: string,
    backColor: string
  ): void {
    // Back arm & back leg (1px, subtle 1-step shade depth)
    drawPixelLine(ctx, rig.shoulderL.x, rig.shoulderL.y, rig.elbowL.x, rig.elbowL.y, 1, backColor);
    drawPixelLine(ctx, rig.elbowL.x, rig.elbowL.y, rig.handL.x, rig.handL.y, 1, backColor);
    fillPixel(ctx, rig.handL.x, rig.handL.y, backColor);

    drawPixelLine(ctx, rig.hipL.x, rig.hipL.y, rig.kneeL.x, rig.kneeL.y, 1, backColor);
    drawPixelLine(ctx, rig.kneeL.x, rig.kneeL.y, rig.footL.x, rig.footL.y, 1, backColor);
    fillPixel(ctx, rig.footL.x, rig.footL.y, backColor);

    // Torso spine (2px crisp ink)
    drawPixelLine(ctx, rig.neck.x, rig.neck.y, rig.pelvis.x, rig.pelvis.y, 2, frontColor);

    // Front arm & front leg (1px crisp ink + hand/foot anchors)
    drawPixelLine(ctx, rig.shoulderR.x, rig.shoulderR.y, rig.elbowR.x, rig.elbowR.y, 1, frontColor);
    drawPixelLine(ctx, rig.elbowR.x, rig.elbowR.y, rig.handR.x, rig.handR.y, 1, frontColor);
    fillPixel(ctx, rig.handR.x, rig.handR.y, frontColor);

    drawPixelLine(ctx, rig.hipR.x, rig.hipR.y, rig.kneeR.x, rig.kneeR.y, 1, frontColor);
    drawPixelLine(ctx, rig.kneeR.x, rig.kneeR.y, rig.footR.x, rig.footR.y, 1, frontColor);
    fillPixel(ctx, rig.footR.x, rig.footR.y, frontColor);

    // Crisp 5x5 pixel-art stickman head
    drawPixelCircle(ctx, rig.head.x, rig.head.y, 2, frontColor);
  }

  private drawPowerVFX(
    ctx: CanvasRenderingContext2D,
    vfx: OverlayVFX,
    player: OverlayRenderState['player'],
    timeSec: number
  ): void {
    // 1. Cones (Cryo Breath & Super Breath)
    if (vfx.cones) {
      for (let i = 0; i < vfx.cones.length; i++) {
        this.drawConeVFX(ctx, vfx.cones[i], timeSec);
      }
    }

    // 2. Energy Beam Charging Sphere & Solar Supernova Charge Sphere
    if (vfx.chargeSphere && vfx.chargeSphere.charge > 0.01) {
      this.drawChargeSphere(ctx, vfx.chargeSphere, player.stage, timeSec);
    }
    if (vfx.solarCharge && vfx.solarCharge.charge > 0.01) {
      this.drawSolarCharge(ctx, vfx.solarCharge, timeSec);
    }

    // 2b. Void Rift Annihilation Singularity
    if (vfx.voidRift?.active) {
      this.drawVoidRift(ctx, vfx.voidRift, timeSec);
    }

    // 3. Beams (Heat Vision dual eye lasers & Charged Energy Beam wave)
    if (vfx.beams) {
      for (let i = 0; i < vfx.beams.length; i++) {
        this.drawBeamVFX(ctx, vfx.beams[i], timeSec);
      }
    }

    // 3b. Sky Lightning Bolts
    if (vfx.lightningBolts && vfx.lightningBolts.length > 0) {
      for (let i = 0; i < vfx.lightningBolts.length; i++) {
        this.drawLightningBolt(ctx, vfx.lightningBolts[i], timeSec, i);
      }
    }

    // 4. Expanding Shockwave / Launch / Air-Brake Rings
    if (vfx.rings) {
      for (let i = 0; i < vfx.rings.length; i++) {
        this.drawRingVFX(ctx, vfx.rings[i]);
      }
    }

    // 5. Blink Dash snap flash
    if (vfx.blinkFlash && vfx.blinkFlash.alpha > 0.01) {
      this.drawBlinkFlash(ctx, vfx.blinkFlash);
    }

    // 6. Generic VFX Particles
    if (vfx.particles) {
      this.drawParticles(ctx, vfx.particles);
    }
  }

  private drawBeamVFX(ctx: CanvasRenderingContext2D, beam: OverlayBeamVFX, timeSec: number): void {
    if (beam.alpha <= 0.01) return;
    const dx = beam.x1 - beam.x0;
    const dy = beam.y1 - beam.y0;
    const len = Math.hypot(dx, dy);
    if (len < 0.5) return;

    const pulse = 0.9 + 0.14 * Math.sin(timeSec * 48);
    const w = beam.width * pulse;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';

    if (beam.kind === 'heat_vision') {
      // Dual parallel eye laser rays with scorching outer glow & bright white core
      const nx = -dy / len;
      const ny = dx / len;
      const eyeOffset = 0.85;

      for (let s = -1; s <= 1; s += 2) {
        const sx = beam.x0 + nx * eyeOffset * s;
        const sy = beam.y0 + ny * eyeOffset * s;

        // Outer crimson halo
        ctx.strokeStyle = beam.color;
        ctx.globalAlpha = beam.alpha * 0.38;
        ctx.lineWidth = w * 3.1;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(beam.x1, beam.y1);
        ctx.stroke();

        // Mid intense laser
        ctx.globalAlpha = beam.alpha * 0.82;
        ctx.lineWidth = w * 1.35;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(beam.x1, beam.y1);
        ctx.stroke();

        // White-hot core
        ctx.strokeStyle = beam.coreColor ?? '#fff7ea';
        ctx.globalAlpha = beam.alpha;
        ctx.lineWidth = Math.max(0.65, w * 0.48);
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(beam.x1, beam.y1);
        ctx.stroke();
      }
    } else {
      // Colossal Charged Energy Beam Wave
      ctx.strokeStyle = beam.color;
      ctx.globalAlpha = beam.alpha * 0.28;
      ctx.lineWidth = w * 2.4;
      ctx.beginPath();
      ctx.moveTo(beam.x0, beam.y0);
      ctx.lineTo(beam.x1, beam.y1);
      ctx.stroke();

      ctx.globalAlpha = beam.alpha * 0.72;
      ctx.lineWidth = w * 1.25;
      ctx.beginPath();
      ctx.moveTo(beam.x0, beam.y0);
      ctx.lineTo(beam.x1, beam.y1);
      ctx.stroke();

      ctx.strokeStyle = beam.coreColor ?? '#ffffff';
      ctx.globalAlpha = beam.alpha;
      ctx.lineWidth = w * 0.56;
      ctx.beginPath();
      ctx.moveTo(beam.x0, beam.y0);
      ctx.lineTo(beam.x1, beam.y1);
      ctx.stroke();

      // Origin energy sphere flare
      const flare = ctx.createRadialGradient(beam.x0, beam.y0, 0.5, beam.x0, beam.y0, w * 1.9);
      flare.addColorStop(0, '#ffffff');
      flare.addColorStop(0.4, beam.color);
      flare.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = beam.alpha;
      ctx.fillStyle = flare;
      ctx.beginPath();
      ctx.arc(beam.x0, beam.y0, w * 1.9, 0, Math.PI * 2);
      ctx.fill();
    }

    // Impact thermal flare at endpoint
    const impR = Math.max(4, w * 1.85);
    const imp = ctx.createRadialGradient(beam.x1, beam.y1, 0.4, beam.x1, beam.y1, impR);
    imp.addColorStop(0, '#ffffff');
    imp.addColorStop(0.4, beam.color);
    imp.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = beam.alpha * 0.95;
    ctx.fillStyle = imp;
    ctx.beginPath();
    ctx.arc(beam.x1, beam.y1, impR, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawChargeSphere(
    ctx: CanvasRenderingContext2D,
    sphere: NonNullable<OverlayVFX['chargeSphere']>,
    stage: EvolutionStage,
    timeSec: number
  ): void {
    const col = sphere.color ?? (stage > 0 ? EVOLUTION_STAGES[stage].auraColor : '#3bc8ff');
    const r = sphere.radius * (0.92 + 0.12 * Math.sin(timeSec * 32));

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    const grad = ctx.createRadialGradient(sphere.x, sphere.y, 0.4, sphere.x, sphere.y, r * 2.2);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.32, col);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(sphere.x, sphere.y, r * 2.2, 0, Math.PI * 2);
    ctx.fill();

    // Converging kinetic energy filaments pulling into charge sphere
    ctx.strokeStyle = col;
    ctx.lineWidth = 0.85;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + timeSec * 5.2;
      const outer = r * (2.6 - ((timeSec * 2.4 + i * 0.16) % 1) * 1.7);
      ctx.globalAlpha = 0.72 * sphere.charge;
      ctx.beginPath();
      ctx.moveTo(sphere.x + Math.cos(a) * outer, sphere.y + Math.sin(a) * outer);
      ctx.lineTo(sphere.x + Math.cos(a + 0.25) * r * 0.6, sphere.y + Math.sin(a + 0.25) * r * 0.6);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawLightningBolt(
    ctx: CanvasRenderingContext2D,
    bolt: NonNullable<OverlayVFX['lightningBolts']>[number],
    timeSec: number,
    boltIdx: number
  ): void {
    if (bolt.alpha <= 0.01) return;
    const dx = bolt.x1 - bolt.x0;
    const dy = bolt.y1 - bolt.y0;
    const len = Math.hypot(dx, dy);
    if (len < 1) return;

    const nx = -dy / len;
    const ny = dx / len;
    const segments = Math.max(5, Math.min(18, Math.floor(len / 9)));
    const tick = Math.floor(timeSec * 22);
    const seed = tick * 13 + boltIdx * 31 + Math.floor(bolt.x0 * 0.3 + bolt.y1 * 0.3);
    const haloCol = bolt.color || '#63f5ff';

    const pts: Vec2[] = [{ x: bolt.x0, y: bolt.y0 }];
    for (let i = 1; i < segments; i++) {
      const t = i / segments;
      const env = Math.sin(t * Math.PI);
      const jitter = Math.sin(seed * 1.7 + i * 9.31) * (3.5 + Math.min(7, len * 0.06)) * env;
      pts.push({
        x: bolt.x0 + dx * t + nx * jitter,
        y: bolt.y0 + dy * t + ny * jitter,
      });
    }
    pts.push({ x: bolt.x1, y: bolt.y1 });

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // Outer cyan halo (2px stepped line)
    ctx.globalAlpha = Math.max(0, Math.min(1, bolt.alpha * 0.55));
    for (let i = 0; i < pts.length - 1; i++) {
      drawPixelLine(ctx, pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y, 2, haloCol);
    }

    // Crisp 1px branching sub-bolts
    const branchCount = segments >= 8 ? 3 : 2;
    for (let b = 0; b < branchCount; b++) {
      const nodeIdx = Math.max(1, Math.min(pts.length - 2, Math.floor(((b + 1) / (branchCount + 1)) * (pts.length - 1))));
      const origin = pts[nodeIdx];
      const side = (b + tick) % 2 === 0 ? 1 : -1;
      const bLen = Math.max(5, len * (0.14 + (b % 2) * 0.08));
      const midX = origin.x + (dx / len) * (bLen * 0.45) + nx * side * (bLen * 0.45);
      const midY = origin.y + (dy / len) * (bLen * 0.45) + ny * side * (bLen * 0.45);
      const endX = midX + (dx / len) * (bLen * 0.4) + nx * side * (bLen * 0.55);
      const endY = midY + (dy / len) * (bLen * 0.4) + ny * side * (bLen * 0.55);

      ctx.globalAlpha = Math.max(0, Math.min(1, bolt.alpha * 0.72));
      drawPixelLine(ctx, origin.x, origin.y, midX, midY, 1, haloCol);
      drawPixelLine(ctx, midX, midY, endX, endY, 1, haloCol);
      ctx.globalAlpha = Math.max(0, Math.min(1, bolt.alpha * 0.85));
      drawPixelLine(ctx, origin.x, origin.y, midX, midY, 1, '#e8feff');
    }

    // Razor-sharp 1px white core
    ctx.globalAlpha = Math.max(0, Math.min(1, bolt.alpha));
    for (let i = 0; i < pts.length - 1; i++) {
      drawPixelLine(ctx, pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y, 1, '#ffffff');
    }

    // Impact pixel flash at strike point
    const impR = Math.max(2, Math.round(3.5 * bolt.alpha));
    drawPixelRing(ctx, bolt.x1, bolt.y1, impR, haloCol);
    fillPixel(ctx, bolt.x1, bolt.y1, '#ffffff');

    ctx.restore();
  }

  private drawVoidRift(
    ctx: CanvasRenderingContext2D,
    rift: NonNullable<OverlayVFX['voidRift']>,
    timeSec: number
  ): void {
    if (rift.radius <= 0.4) return;
    const pulse = 0.94 + 0.06 * Math.sin(timeSec * 14 + rift.age * 4);
    const r = rift.radius * pulse;
    const coreR = Math.max(2, Math.round(r * 0.72));

    ctx.save();

    // Subtle deep violet aura rim outside obsidian void
    const aura = ctx.createRadialGradient(rift.x, rift.y, coreR * 0.6, rift.x, rift.y, r * 1.45);
    aura.addColorStop(0, 'rgba(6, 2, 12, 0.95)');
    aura.addColorStop(0.58, 'rgba(148, 42, 230, 0.42)');
    aura.addColorStop(0.84, 'rgba(218, 64, 240, 0.16)');
    aura.addColorStop(1, 'rgba(140, 30, 220, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(rift.x, rift.y, r * 1.45, 0, Math.PI * 2);
    ctx.fill();

    // Stark obsidian dark void core
    drawPixelCircle(ctx, rift.x, rift.y, coreR, '#040208');
    drawPixelRing(ctx, rift.x, rift.y, coreR + 1, '#a64dff');

    // Crisp rotating violet-magenta pixel arcs
    ctx.globalCompositeOperation = 'lighter';
    const arcCount = 4;
    for (let k = 0; k < arcCount; k++) {
      const dir = k % 2 === 0 ? 1 : -1;
      const startA = timeSec * (3.6 + (k % 2) * 1.4) * dir + (k * Math.PI * 2) / arcCount;
      const arcR = r * (k % 2 === 0 ? 0.96 : 1.16);
      const col = k % 2 === 0 ? '#d85eff' : '#f2c2ff';
      const steps = 10;
      let px = rift.x + Math.cos(startA) * arcR;
      let py = rift.y + Math.sin(startA) * arcR;
      for (let s = 1; s <= steps; s++) {
        const a = startA + (s / steps) * 1.1;
        const nx = rift.x + Math.cos(a) * arcR;
        const ny = rift.y + Math.sin(a) * arcR;
        drawPixelLine(ctx, px, py, nx, ny, 1, s === 5 ? '#ffffff' : col);
        px = nx;
        py = ny;
      }
    }

    // Inward-spiraling disintegration motes
    for (let i = 0; i < 8; i++) {
      const life = (timeSec * 1.8 + i / 8) % 1;
      const a = i * 2.1 + life * 2.6;
      const dist = r * (1.5 - life * 0.85);
      ctx.globalAlpha = Math.sin(life * Math.PI) * 0.9;
      fillPixel(
        ctx,
        rift.x + Math.cos(a) * dist,
        rift.y + Math.sin(a) * dist,
        i % 2 === 0 ? '#e68cff' : '#a64dff'
      );
    }

    ctx.restore();
  }

  private drawSolarCharge(
    ctx: CanvasRenderingContext2D,
    solar: NonNullable<OverlayVFX['solarCharge']>,
    timeSec: number
  ): void {
    const ch = Math.max(0, Math.min(1, solar.charge));
    const r = Math.max(2, solar.radius * (0.94 + 0.08 * Math.sin(timeSec * 24)));

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // Radiant solar corona glow
    const grad = ctx.createRadialGradient(solar.x, solar.y, 0.5, solar.x, solar.y, r * 2.4);
    grad.addColorStop(0, '#fffdf0');
    grad.addColorStop(0.28, '#ffc43d');
    grad.addColorStop(0.58, 'rgba(255, 110, 18, 0.62)');
    grad.addColorStop(1, 'rgba(255, 60, 0, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(solar.x, solar.y, r * 2.4, 0, Math.PI * 2);
    ctx.fill();

    // Blazing incandescent pixel-layered miniature sun core
    drawPixelCircle(ctx, solar.x, solar.y, Math.max(2, Math.round(r)), '#ff7714');
    drawPixelCircle(ctx, solar.x, solar.y, Math.max(1, Math.round(r * 0.72)), '#ffd257');
    drawPixelCircle(ctx, solar.x, solar.y, Math.max(1, Math.round(r * 0.42)), '#fffbe8');

    // Crisp rotating solar flare spikes
    const spikeCount = 8;
    for (let i = 0; i < spikeCount; i++) {
      const a = (i / spikeCount) * Math.PI * 2 + timeSec * 2.4;
      const spikeLen = r * (1.35 + ch * 0.85 + 0.25 * Math.sin(timeSec * 18 + i * 2.1));
      const sx = solar.x + Math.cos(a) * (r * 0.75);
      const sy = solar.y + Math.sin(a) * (r * 0.75);
      const ex = solar.x + Math.cos(a) * spikeLen;
      const ey = solar.y + Math.sin(a) * spikeLen;
      drawPixelLine(ctx, sx, sy, ex, ey, 1, i % 2 === 0 ? '#ffe794' : '#ff8a1f');
      if (ch > 0.35) {
        const mx = solar.x + Math.cos(a) * (r * 1.15);
        const my = solar.y + Math.sin(a) * (r * 1.15);
        drawPixelLine(ctx, sx, sy, mx, my, 1, '#ffffff');
      }
    }

    // Orbiting 1px incandescent solar embers
    for (let i = 0; i < 6; i++) {
      const a = -timeSec * 4.2 + (i / 6) * Math.PI * 2;
      const dist = r * (1.55 + 0.35 * Math.sin(timeSec * 8 + i));
      fillPixel(
        ctx,
        solar.x + Math.cos(a) * dist,
        solar.y + Math.sin(a) * dist,
        i % 2 === 0 ? '#fff4bd' : '#ff6b14'
      );
    }

    ctx.restore();
  }

  private drawConeVFX(ctx: CanvasRenderingContext2D, cone: OverlayConeVFX, timeSec: number): void {
    if (cone.alpha <= 0.01) return;
    const baseAngle = Math.atan2(cone.dirY, cone.dirX);
    const halfSpread = cone.spread * 0.5;

    ctx.save();
    ctx.translate(cone.x, cone.y);
    ctx.rotate(baseAngle);

    const grad = ctx.createLinearGradient(0, 0, cone.range, 0);
    if (cone.kind === 'cryo') {
      grad.addColorStop(0, `rgba(210, 248, 255, ${(cone.alpha * 0.55).toFixed(3)})`);
      grad.addColorStop(0.6, `rgba(115, 224, 255, ${(cone.alpha * 0.28).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(115, 224, 255, 0)');
    } else {
      grad.addColorStop(0, `rgba(235, 248, 255, ${(cone.alpha * 0.35).toFixed(3)})`);
      grad.addColorStop(0.7, `rgba(210, 232, 245, ${(cone.alpha * 0.14).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(210, 232, 245, 0)');
    }

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, cone.range, -halfSpread, halfSpread);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // Animated stream ribbons (icy shards for Cryo, sweeping wind lines for Super Breath)
    const count = cone.kind === 'cryo' ? 14 : 9;
    ctx.lineCap = 'round';
    for (let i = 0; i < count; i++) {
      const t = (timeSec * (cone.kind === 'cryo' ? 2.6 : 3.4) + i / count) % 1;
      const ang = (((i * 37) % 100) / 100 - 0.5) * cone.spread * 0.9;
      const dist = t * cone.range;
      const px = Math.cos(ang) * dist;
      const py = Math.sin(ang) * dist;

      if (cone.kind === 'cryo') {
        ctx.fillStyle = `rgba(220, 250, 255, ${((1 - t) * cone.alpha * 0.9).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(px, py, 0.9 + (1 - t) * 1.1, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const segLen = 9 + t * 14;
        ctx.strokeStyle = `rgba(240, 250, 255, ${((1 - t) * cone.alpha * 0.65).toFixed(3)})`;
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.moveTo(px - Math.cos(ang) * segLen * 0.5, py - Math.sin(ang) * segLen * 0.5);
        ctx.quadraticCurveTo(
          px,
          py + Math.sin(timeSec * 16 + i) * 2.2,
          px + Math.cos(ang) * segLen * 0.5,
          py + Math.sin(ang) * segLen * 0.5
        );
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  private drawTelekinesis(
    ctx: CanvasRenderingContext2D,
    tk: NonNullable<OverlayVFX['telekinesis']>,
    timeSec: number
  ): void {
    const comp = Math.max(0, Math.min(1, tk.compressed));
    const r = Math.max(6, tk.radius * (1 - comp * 0.45));

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // Shifts from violet forcefield -> glowing incandescent orange-white Meteor Core!
    const grad = ctx.createRadialGradient(tk.x, tk.y, 1, tk.x, tk.y, r * 1.45);
    if (comp > 0.25) {
      grad.addColorStop(0, `rgba(255, 248, 210, ${(0.45 + comp * 0.5).toFixed(3)})`);
      grad.addColorStop(0.45, `rgba(255, 110, 36, ${(0.35 + comp * 0.45).toFixed(3)})`);
      grad.addColorStop(0.8, `rgba(180, 95, 255, ${(0.28 * (1 - comp * 0.5)).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(180, 95, 255, 0)');
    } else {
      grad.addColorStop(0, 'rgba(212, 165, 255, 0.32)');
      grad.addColorStop(0.65, 'rgba(154, 92, 255, 0.22)');
      grad.addColorStop(1, 'rgba(154, 92, 255, 0)');
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(tk.x, tk.y, r * 1.45, 0, Math.PI * 2);
    ctx.fill();

    // Orbiting containment arcs
    ctx.strokeStyle = comp > 0.5 ? '#ffaa44' : '#c699ff';
    ctx.lineWidth = 1.1;
    for (let i = 0; i < 3; i++) {
      const start = timeSec * (2.8 + comp * 5) + (i * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.arc(tk.x, tk.y, r, start, start + 1.15);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawGravityWell(
    ctx: CanvasRenderingContext2D,
    gw: NonNullable<OverlayVFX['gravityWell']>,
    timeSec: number
  ): void {
    ctx.save();
    // Dark singularity core
    const coreGrad = ctx.createRadialGradient(gw.x, gw.y, 1, gw.x, gw.y, gw.radius);
    coreGrad.addColorStop(0, 'rgba(10, 4, 24, 0.88)');
    coreGrad.addColorStop(0.18, 'rgba(98, 60, 235, 0.42)');
    coreGrad.addColorStop(0.65, 'rgba(126, 92, 255, 0.14)');
    coreGrad.addColorStop(1, 'rgba(126, 92, 255, 0)');
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(gw.x, gw.y, gw.radius, 0, Math.PI * 2);
    ctx.fill();

    // Swirling orbital spiral arms
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgba(158, 130, 255, 0.65)';
    ctx.lineWidth = 1.0;
    for (let k = 0; k < 4; k++) {
      const a0 = timeSec * 3.4 + (k * Math.PI) / 2;
      ctx.beginPath();
      for (let s = 0; s <= 12; s++) {
        const t = s / 12;
        const rad = 3 + t * gw.radius * 0.88;
        const ang = a0 - t * 2.4;
        const px = gw.x + Math.cos(ang) * rad;
        const py = gw.y + Math.sin(ang) * rad;
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawProtectiveAura(
    ctx: CanvasRenderingContext2D,
    aura: NonNullable<OverlayVFX['protectiveAura']>,
    stage: EvolutionStage,
    timeSec: number
  ): void {
    const stageMeta = EVOLUTION_STAGES[stage];
    const pulse = 0.96 + 0.04 * Math.sin(timeSec * 9);
    const r = aura.radius * pulse;

    ctx.save();
    const grad = ctx.createRadialGradient(aura.x, aura.y, r * 0.45, aura.x, aura.y, r);
    grad.addColorStop(0, 'rgba(255, 200, 100, 0.03)');
    grad.addColorStop(0.75, 'rgba(255, 174, 51, 0.14)');
    grad.addColorStop(1, 'rgba(255, 220, 140, 0.45)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(aura.x, aura.y, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = stage > 0 ? stageMeta.auraColor : '#ffae33';
    ctx.globalAlpha = 0.72 * aura.intensity;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(aura.x, aura.y, r, 0, Math.PI * 2);
    ctx.stroke();

    // Secondary rotating shimmer arc
    ctx.strokeStyle = '#fff3d1';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.arc(aura.x, aura.y, r * 0.92, timeSec * 2.2, timeSec * 2.2 + 1.4);
    ctx.stroke();
    ctx.restore();
  }

  private drawRingVFX(ctx: CanvasRenderingContext2D, ring: OverlayRingVFX): void {
    if (ring.alpha <= 0.01 || ring.radius <= 0.2) return;
    ctx.save();
    ctx.translate(ring.x, ring.y);
    if (ring.tiltAngle !== undefined) {
      ctx.rotate(ring.tiltAngle);
    }
    if (ring.aspect !== undefined && ring.aspect !== 1) {
      ctx.scale(ring.aspect, 1);
    }
    ctx.globalAlpha = Math.max(0, Math.min(1, ring.alpha));
    ctx.strokeStyle = ring.color;
    ctx.lineWidth = ring.lineWidth ?? 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, ring.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  private drawBlinkFlash(
    ctx: CanvasRenderingContext2D,
    flash: NonNullable<OverlayVFX['blinkFlash']>
  ): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.strokeStyle = `rgba(215, 240, 255, ${(flash.alpha * 0.55).toFixed(3)})`;
    ctx.lineWidth = 5.5 * flash.alpha;
    ctx.beginPath();
    ctx.moveTo(flash.x0, flash.y0);
    ctx.lineTo(flash.x1, flash.y1);
    ctx.stroke();

    ctx.strokeStyle = `rgba(255, 255, 255, ${flash.alpha.toFixed(3)})`;
    ctx.lineWidth = 1.6 * flash.alpha;
    ctx.beginPath();
    ctx.moveTo(flash.x0, flash.y0);
    ctx.lineTo(flash.x1, flash.y1);
    ctx.stroke();
    ctx.restore();
  }

  private drawParticles(ctx: CanvasRenderingContext2D, particles: readonly OverlayParticleVFX[]): void {
    ctx.save();
    for (let i = 0; i < particles.length; i++) {
      const pt = particles[i];
      if (pt.alpha <= 0.01) continue;
      ctx.globalAlpha = Math.max(0, Math.min(1, pt.alpha));
      ctx.fillStyle = pt.color;
      if (pt.kind === 'spark' || pt.kind === 'wind') {
        ctx.strokeStyle = pt.color;
        ctx.lineWidth = Math.max(0.6, pt.size * 0.6);
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y);
        ctx.lineTo(pt.x - (pt.vx ?? 0) * 0.04, pt.y - (pt.vy ?? 0) * 0.04);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private drawWildlife(
    ctx: CanvasRenderingContext2D,
    wildlife: readonly OverlayWildlife[],
    timeSec: number
  ): void {
    for (let i = 0; i < wildlife.length; i++) {
      const w = wildlife[i];
      if (w.visible === false) continue;

      const flipX = w.vx < 0;

      if (w.kind === 'bird') {
        // 5x3 px pixel-art bird: wing-up, level glide, wing-down, perched
        let frameIdx: number;
        if (w.perched) {
          frameIdx = 3;
        } else {
          const cyc = Math.floor(timeSec * 8 + w.phase * 3) % 4;
          frameIdx = cyc === 0 ? 0 : cyc === 2 ? 2 : 1;
        }
        drawPixelSprite(
          ctx,
          w.x,
          w.y,
          BIRD_FRAMES[frameIdx],
          BIRD_PALETTE,
          flipX,
          2,
          w.perched ? 2 : 1
        );
      } else if (w.kind === 'deer') {
        // 7x6 px pixel-art deer: standing alert, grazing head-down, trot stride A/B
        let frameIdx = 0;
        if (w.grazing) {
          frameIdx = 1;
        } else if (Math.abs(w.vx) > 2) {
          frameIdx = Math.floor(timeSec * 7 + w.phase * 2) % 2 === 0 ? 2 : 3;
        }
        drawPixelSprite(ctx, w.x, w.y, DEER_FRAMES[frameIdx], DEER_PALETTE, flipX, 3, 6);
      } else if (w.kind === 'fish') {
        // 4x2 px tiny animated tail-flick pixel fish
        const frameIdx = Math.floor(timeSec * 9 + w.phase * 3) % 2;
        const fishPal: Record<string, string> = {
          '#': w.color ?? '#0b1829',
          h: '#3d6e8f',
        };
        drawPixelSprite(ctx, w.x, w.y, FISH_FRAMES[frameIdx], fishPal, flipX, 2, 1);
      } else if (w.kind === 'firefly') {
        // Crisp 1x1 world-cell warm yellow-gold pixel + subtle 1px cross ONLY at peak blink
        const blink = Math.sin(timeSec * 4.4 + w.phase);
        const ix = Math.floor(w.x);
        const iy = Math.floor(w.y);
        if (blink > 0.65) {
          const crossCol = 'rgba(255, 230, 110, 0.35)';
          fillPixel(ctx, ix - 1, iy, crossCol);
          fillPixel(ctx, ix + 1, iy, crossCol);
          fillPixel(ctx, ix, iy - 1, crossCol);
          fillPixel(ctx, ix, iy + 1, crossCol);
          fillPixel(ctx, ix, iy, '#fff28a');
        } else if (blink > -0.25) {
          fillPixel(ctx, ix, iy, '#e5d472');
        } else {
          fillPixel(ctx, ix, iy, 'rgba(180, 160, 72, 0.55)');
        }
      } else {
        // Cave Sprite: crisp 2x2 bioluminescent cyan/emerald pixel + 1px trailing sparkle
        const ix = Math.floor(w.x);
        const iy = Math.floor(w.y);
        const col = w.color ?? '#58ffbe';
        const hi = '#e2fff6';
        const pulse = Math.sin(timeSec * 5.2 + w.phase);

        fillPixel(ctx, ix, iy, hi);
        fillPixel(ctx, ix + 1, iy, col);
        fillPixel(ctx, ix, iy + 1, col);
        fillPixel(ctx, ix + 1, iy + 1, pulse > 0 ? '#9affdc' : col);

        // 1px trailing sparkle pixel behind movement direction
        if (pulse > 0.1) {
          const tx = ix - (w.vx >= 0 ? 1 : -2);
          const ty = iy - (w.vy >= 0 ? 1 : -2);
          fillPixel(ctx, tx, ty, 'rgba(150, 255, 220, 0.7)');
        }
      }
    }
  }

  private drawSandboxPreview(
    ctx: CanvasRenderingContext2D,
    sb: OverlaySandboxPreview,
    zoom: number,
    timeSec: number
  ): void {
    const wx = Math.floor(sb.worldX) + 0.5;
    const wy = Math.floor(sb.worldY) + 0.5;
    const invZ = 1 / Math.max(0.5, zoom);

    ctx.save();

    if (sb.tool === 'inspect') {
      // Precision Cell Inspector crosshair
      const sz = 6 * invZ;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.lineWidth = 1.2 * invZ;
      ctx.strokeRect(Math.floor(sb.worldX), Math.floor(sb.worldY), 1, 1);
      ctx.beginPath();
      ctx.moveTo(wx - sz, wy);
      ctx.lineTo(wx - 1.5, wy);
      ctx.moveTo(wx + 1.5, wy);
      ctx.lineTo(wx + sz, wy);
      ctx.moveTo(wx, wy - sz);
      ctx.lineTo(wx, wy - 1.5);
      ctx.moveTo(wx, wy + 1.5);
      ctx.lineTo(wx, wy + sz);
      ctx.stroke();
      ctx.restore();
      return;
    }

    const strokeCol =
      sb.tool === 'heat'
        ? '#ff5a2a'
        : sb.tool === 'cool'
          ? '#6ae6ff'
          : sb.tool === 'wind'
            ? '#dff5ff'
            : sb.tool === 'gravity_flip'
              ? '#b47aff'
              : sb.color ?? '#ffffff';

    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 1.4 * invZ;
    ctx.setLineDash([4 * invZ, 3 * invZ]);
    ctx.lineDashOffset = -timeSec * 12 * invZ;

    if (sb.dragging && sb.startX !== undefined && sb.startY !== undefined) {
      if (sb.tool === 'line') {
        ctx.beginPath();
        ctx.moveTo(sb.startX, sb.startY);
        ctx.lineTo(sb.worldX, sb.worldY);
        ctx.stroke();
      } else if (sb.tool === 'rect_fill' || sb.tool === 'rect_hollow') {
        const rx = Math.min(sb.startX, sb.worldX);
        const ry = Math.min(sb.startY, sb.worldY);
        const rw = Math.abs(sb.worldX - sb.startX);
        const rh = Math.abs(sb.worldY - sb.startY);
        if (sb.tool === 'rect_fill') {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
          ctx.fillRect(rx, ry, rw, rh);
        }
        ctx.strokeRect(rx, ry, rw, rh);
      }
    }

    // Brush outline
    if (sb.tool !== 'flood') {
      if (sb.shape === 'square' && sb.tool === 'brush') {
        const r = sb.radius;
        ctx.strokeRect(wx - r, wy - r, r * 2, r * 2);
      } else {
        ctx.beginPath();
        ctx.arc(wx, wy, Math.max(0.8, sb.radius), 0, Math.PI * 2);
        ctx.stroke();
      }
    } else {
      // Flood fill diamond reticle
      const r = 3.5 * invZ;
      ctx.beginPath();
      ctx.moveTo(wx, wy - r);
      ctx.lineTo(wx + r, wy);
      ctx.lineTo(wx, wy + r);
      ctx.lineTo(wx - r, wy);
      ctx.closePath();
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawWeatherOverlay(
    ctx: CanvasRenderingContext2D,
    weather: WeatherType,
    timeSec: number,
    camX: number,
    _camY: number
  ): void {
    const w = this.width;
    const h = this.height;
    ctx.save();

    if (weather === 'rain' || weather === 'storm') {
      const isStorm = weather === 'storm';
      // Ultra-subtle ambient atmospheric overcast tint so real WebGL2 raindrops stay crisp
      ctx.fillStyle = isStorm ? 'rgba(18, 26, 44, 0.11)' : 'rgba(28, 42, 66, 0.055)';
      ctx.fillRect(0, 0, w, h);

      const mistGrad = ctx.createLinearGradient(0, 0, 0, h * 0.42);
      mistGrad.addColorStop(0, isStorm ? 'rgba(32, 46, 70, 0.14)' : 'rgba(54, 74, 102, 0.07)');
      mistGrad.addColorStop(1, 'rgba(32, 46, 70, 0)');
      ctx.fillStyle = mistGrad;
      ctx.fillRect(0, 0, w, h * 0.42);

      // Faint drifting atmospheric wind mist bands during storm
      if (isStorm) {
        ctx.fillStyle = 'rgba(175, 200, 228, 0.032)';
        for (let i = 0; i < 4; i++) {
          const bandW = w * 0.45;
          const x = (((i * 317 - camX * 0.35 - timeSec * (110 + i * 24)) % (w + bandW)) + (w + bandW)) % (w + bandW) - bandW;
          const y = h * (0.14 + i * 0.21) + Math.sin(timeSec * 0.7 + i) * 14;
          ctx.fillRect(x, y, bandW, 2);
        }
      }
    } else if (weather === 'snow') {
      // Ultra-subtle crisp frost-mist tint so real WebGL2 snowflakes stay crisp
      ctx.fillStyle = 'rgba(175, 208, 240, 0.045)';
      ctx.fillRect(0, 0, w, h);

      const frostGrad = ctx.createLinearGradient(0, 0, 0, h * 0.35);
      frostGrad.addColorStop(0, 'rgba(215, 236, 255, 0.065)');
      frostGrad.addColorStop(1, 'rgba(215, 236, 255, 0)');
      ctx.fillStyle = frostGrad;
      ctx.fillRect(0, 0, w, h * 0.35);
    }

    ctx.restore();
  }

  private drawScreenSpeedLines(
    ctx: CanvasRenderingContext2D,
    player: OverlayRenderState['player'],
    timeSec: number
  ): void {
    const intensity = Math.min(1, (player.speed - 260) / 380);
    if (intensity <= 0.01) return;

    const cx = this.width * 0.5;
    const cy = this.height * 0.5;
    const maxR = Math.hypot(cx, cy);
    const stageMeta = EVOLUTION_STAGES[player.stage];

    ctx.save();
    ctx.strokeStyle = player.stage > 0 ? stageMeta.secondaryColor : '#ffffff';
    ctx.lineCap = 'round';

    const lines = 22;
    for (let i = 0; i < lines; i++) {
      const a = (i / lines) * Math.PI * 2 + Math.sin(Math.floor(timeSec * 24) + i * 3.7) * 0.08;
      const inner = maxR * (0.64 + ((i * 19) % 10) * 0.024);
      const outer = maxR * 1.05;
      ctx.globalAlpha = intensity * (0.12 + ((i * 7) % 5) * 0.035);
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
      ctx.lineTo(cx + Math.cos(a) * outer, cy + Math.sin(a) * outer);
      ctx.stroke();
    }

    ctx.restore();
  }
}
